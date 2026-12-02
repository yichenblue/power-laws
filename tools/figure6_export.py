"""Export Figure 6 from the paper's 300M SGD observations and frozen fit artifacts.

Run with the enclosing research workspace's ./.venv/bin/python, passing its path
as the argument. The two trajectory panels use the original display windows and
smoothers. RMSE always uses the raw residuals over its original scoring window.
"""

import argparse
import csv
import hashlib
import json
from pathlib import Path
import sys

import numpy as np


OUTPUT = Path(__file__).resolve().parents[1] / "dist/assets/data/figure6-prediction.json"
FIT_PROFILE = "nanogpt300m-e2e-sgd-qk-schedule-profiles-v001/eight_one_one_qk_profile.csv"
TRANSFER = "nanogpt300m-e2e-sgd-qk-zero-refit-transfer-profile-v001/qk_zero_refit_transfer_profile.csv"
ERROR_KEYS = (
    "eight_one_one_fit_tail_mean_huber_log_ce",
    "wsd_fixed_lr_tail_mean_huber_log_ce",
    "wsd_fixed_batch_tail_mean_huber_log_ce",
)


def read_rows(path):
    with path.open(encoding="utf-8", newline="") as stream:
        return list(csv.DictReader(stream))


def export(workspace):
    research = workspace / "iclr2027/experiments"
    sys.path.insert(0, str(research))
    from experiments.nanogpt_local import plot_llm_maintext_surrogate_preview_v001 as original

    analysis = original.analysis
    curves, _, data_hashes = original.profile_analysis._matched_124m_curves(workspace / analysis.SOURCE_RELATIVE)
    results = research / "experiments/results"
    fit_path = results / FIT_PROFILE
    transfer_path = results / TRANSFER
    parameters = original._read_fixed_q_fits(fit_path)[1.0]
    transfer_rows = read_rows(transfer_path)
    fit_row = next(row for row in read_rows(fit_path) if float(row["q_K"]) == 1.0)
    transfer_row = next(row for row in transfer_rows if float(row["q_K"]) == 1.0)
    start = original.VIEW_START
    end = float(curves[analysis.FIT_ARM].intrinsic_time[-1])
    fork = analysis.PREFIX_UPDATES * analysis.BASE_LR

    def trajectory(arm, obs_window, model_window, *, score_tail, expected_rmse):
        curve = curves[arm]
        predicted = analysis._predict(curve, parameters)
        score_start = curve.prefix_rows - 1 if score_tail else 0
        rmse = float(np.sqrt(np.mean(np.square(predicted[score_start:] - curve.loss[score_start:]))))
        np.testing.assert_allclose(rmse, float(expected_rmse), rtol=1e-8, atol=1e-12)
        # The figure renderer smooths the entire post-fork trajectory before
        # cropping at the shared right boundary, including for the longer WSD run.
        mask = curve.intrinsic_time >= start
        t = curve.intrinsic_time[mask]
        measured = curve.loss[mask]
        model = predicted[mask]
        displayed = np.column_stack((
            t, measured, model, original._smooth_post_fork(t, measured, obs_window),
            original._smooth_post_fork(t, model, model_window),
        ))
        displayed = displayed[t <= end].round(9)
        if not np.all(np.diff(displayed[:, 0]) > 0) or not np.any(displayed[:, 0] == fork):
            raise ValueError(f"Invalid time grid for {arm}")
        return {
            "arm": arm,
            "points": displayed.tolist(),
            "rmse": float(expected_rmse),
            "rmseScope": "postfork-including-anchor" if score_tail else "full-fit",
            "scoredObservations": int(curve.loss.size - score_start),
            "hannWindows": [obs_window, model_window],
        }

    q = np.array([float(row["q_K"]) for row in transfer_rows])
    np.testing.assert_allclose(q, np.linspace(0.4, 1.6, 49))
    error = np.array([[float(row[key]) for key in ERROR_KEYS] for row in transfer_rows])
    if not np.all(np.isfinite(error) & (error > 0)):
        raise ValueError("Sensitivity losses must be positive and finite")
    normalized = error / error.min(axis=0)
    visible = q >= 0.5
    return {
        "schema": "figure6-300m-fixed-q-v1",
        "viewT": [start, end],
        "forkT": fork,
        "pointColumns": ["intrinsicTime", "rawValidationLoss", "rawModelLoss", "displayValidationLoss", "displayModelLoss"],
        "fit": trajectory(analysis.FIT_ARM, 0, original.EIGHT_ONE_ONE_SURROGATE_SMOOTHING_WINDOW,
                          score_tail=False, expected_rmse=fit_row["fit_full_rmse_ce"]),
        "wsd": trajectory("wsd_exp_80_20__fixed_batch_lr", original.FIGURE1_VALIDATION_SMOOTHING_WINDOW,
                          original.FIGURE1_SURROGATE_SMOOTHING_WINDOW,
                          score_tail=True, expected_rmse=transfer_row["wsd_fixed_batch_tail_rmse_ce"]),
        "sensitivity": {
            "pointColumns": ["qK", "fit811", "wsdBatchSchedule", "wsdLrSchedule"],
            "metric": "mean Huber loss of postfork log-CE residuals, divided by each series' minimum on the full grid",
            "points": np.column_stack((q, normalized))[visible].round(10).tolist(),
        },
        "sources": {
            "observationsSha256": data_hashes,
            "fitProfileSha256": hashlib.sha256(fit_path.read_bytes()).hexdigest(),
            "transferProfileSha256": hashlib.sha256(transfer_path.read_bytes()).hexdigest(),
            "fixedParameters": parameters,
        },
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workspace", type=Path)
    parser.add_argument("--verify", action="store_true", help="compare the bundled JSON without writing")
    args = parser.parse_args()
    encoded = json.dumps(export(args.workspace.resolve()), separators=(",", ":"), allow_nan=False) + "\n"
    if args.verify:
        if encoded != OUTPUT.read_text(encoding="utf-8"):
            raise SystemExit("Figure 6 differs from the export")
    else:
        OUTPUT.write_text(encoded, encoding="utf-8")
