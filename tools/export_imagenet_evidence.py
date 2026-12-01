#!/usr/bin/env python
"""Export the paper's accepted ImageNet32 8-1-1 fit and raw-pixel spectra.

Run from the research repository root with::

    ./.venv/bin/python output/sites/power-laws-standalone/tools/export_imagenet_evidence.py

This copies the stored measurements, predictions and spectral fit coefficients.
It does not fit a surrogate, recompute a covariance, select a rank window,
smooth a trajectory, or discard observations. ``--check`` verifies the committed
JSON against the same original sources without writing it.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path

import numpy as np


SITE = Path(__file__).resolve().parents[1]
ROOT = next(p for p in SITE.parents if (p / "iclr2027/experiments").is_dir())
EXPERIMENTS = ROOT / "iclr2027/experiments/experiments"
RUN = EXPERIMENTS / "generated/resnet18-gn-sgd-imagenet32-full-v001/full/a002/imagenet32"
FIT = RUN / "surrogate_fit_last90_prefix3193_relaxed_caps_a1_100x"
SPECTRUM = EXPERIMENTS / "results/imagenet32-covariance-spectrum-v001"
RELEASE = ROOT / "output/spectra-to-schedules-code-release-20261123"
PAPER = ROOT / "output/overleaf-67bf3b78232ef64837c4923d/iclr2027"
OUTPUT = SITE / "dist/assets/data/imagenet-evidence.json"


def digest(path: Path) -> str:
    result = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            result.update(chunk)
    return result.hexdigest()


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def relative(path: Path) -> str:
    return path.resolve().relative_to(ROOT).as_posix()


def original_path(stored: str) -> Path:
    """Resolve the original absolute manifest path after a repository move."""
    marker = "iclr2027/"
    if marker not in stored:
        raise ValueError(f"Unexpected source outside research repository: {stored}")
    return ROOT / marker / stored.split(marker, 1)[1]


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ValueError(message)


def export() -> dict:
    contract_path = FIT / "fit_contract.json"
    fit_summary_path = FIT / "fit_summary.json"
    prediction_path = FIT / "predictions.npz"
    spectrum_summary_path = SPECTRUM / "summary.json"
    eigenvalue_path = SPECTRUM / "raw_pixel_eigenvalues.npz"
    sample_path = SPECTRUM / "sample_indices.npy"
    config_path = RUN / "collected/output/package_config.json"
    release_manifest_path = RELEASE / "experiments/vision/imagenet32/source_manifest.json"
    paper_figures_manifest_path = RELEASE / "paper_figures.sha256.json"
    paper_appendix_path = PAPER / "files/appendix_vision_experiments.tex"
    paper_figure_path = PAPER / "figures/imagenet32_surrogate_fit_transfer.pdf"

    contract = read_json(contract_path)
    fitted = read_json(fit_summary_path)
    spectral = read_json(spectrum_summary_path)
    config = read_json(config_path)
    release_manifest = read_json(release_manifest_path)
    paper_figures_manifest = read_json(paper_figures_manifest_path)
    require(release_manifest["accepted_fit"] == FIT.name, "Export must use the paper release's accepted fit")

    provenance = {}

    def source(path: Path, role: str, expected: str | None = None) -> None:
        sha = digest(path)
        if expected is not None:
            require(sha == expected, f"Source checksum mismatch: {relative(path)}")
        name = relative(path)
        if name not in provenance:
            provenance[name] = {"path": name, "sha256": sha, "roles": [role]}
        elif role not in provenance[name]["roles"]:
            provenance[name]["roles"].append(role)

    source(contract_path, "Original surrogate fitting contract", fitted["fit_contract_sha256"])
    source(fit_summary_path, "Stored fitted parameters and validation errors")
    source(prediction_path, "Unmodified stored 8-1-1 measurements and predictions", fitted["prediction_sha256"])
    source(spectrum_summary_path, "Previously specified spectral windows and stored regressions")
    source(eigenvalue_path, "Stored raw-pixel covariance eigenvalues", spectral["representations"]["Raw pixels"]["sha256"])
    source(sample_path, "Frozen class-balanced image sample indices", spectral["sample_sha256"])
    source(config_path, "Original classification experiment configuration", contract["config_sha256"])
    source(release_manifest_path, "Paper code release identifies the accepted image-classification fit")
    source(paper_figures_manifest_path, "Paper code release figure checksums")
    source(paper_appendix_path, "Current paper's image-classification experiment appendix")
    source(paper_figure_path, "Current paper's accepted image-classification figure",
           paper_figures_manifest[paper_figure_path.name])
    for path in [prediction_path, fit_summary_path, contract_path, config_path]:
        key = path.relative_to(EXPERIMENTS.parent).as_posix()
        source(path, "Accepted source in paper release manifest", release_manifest["files_sha256"][key])
    fitting_code = EXPERIMENTS / "chtc/resnet18_gn_sgd_imagenet32_full_v001/fit_surrogate.py"
    source(fitting_code, "Current fitting implementation; recorded fit-time checksum retained separately")
    provenance[relative(fitting_code)]["recorded_fit_time_sha256"] = contract["fit_source_sha256"]
    provenance[relative(fitting_code)]["matches_recorded_fit_time"] = digest(fitting_code) == contract["fit_source_sha256"]
    # Retain and verify the original fit manifest, including unused held-out arms.
    # Their arrays are deliberately not exported into this 8-1-1-only figure.
    for stored, sha in sorted(contract["sources"].items()):
        source(original_path(stored), "Original fit source manifest", sha)
    source(Path(__file__), "Lossless blog data exporter")

    with np.load(prediction_path, allow_pickle=False) as arrays:
        step = arrays["811_update"].copy()
        time = arrays["811_time"].copy()
        observed = arrays["811_observed"].copy()
        predicted = arrays["811_prediction"].copy()
        calibration_mask = arrays["811_calibration_mask"].astype(bool)
        retained_window_mask = arrays["retained_window_mask"].astype(bool)
    expected_count = fitted["metrics"]["811"]["full"]["count"]
    require(expected_count == 10000, "The accepted fit export must retain all 10,000 measurements")
    for name, values in [("step", step), ("time", time), ("observed", observed), ("predicted", predicted)]:
        require(values.ndim == 1 and len(values) == expected_count, f"Unexpected {name} shape")
        require(bool(np.isfinite(values).all()), f"Non-finite {name} values")
    require(bool((np.diff(step) > 0).all()), "Optimizer steps must be strictly increasing")
    require(bool((np.diff(time) > 0).all()), "Intrinsic time must be strictly increasing")
    require(contract["fit_arm"] == "811", "Only the 8-1-1 fit is exported")
    require(contract["smoothing"] == "none", "Source unexpectedly uses smoothing")
    require(len(calibration_mask) == len(retained_window_mask) == expected_count, "Unexpected source mask shapes")
    require(int(calibration_mask.sum()) == contract["fit_observations"] == 5470, "Calibration mask must retain 5,470 actual fit observations")
    require(int(retained_window_mask.sum()) == expected_count - contract["excluded_initial_observations"] == 9000,
            "Retained window must exclude the first 1,000 observations")
    require(bool((~calibration_mask | retained_window_mask).all()), "Calibration observations must lie inside the retained window")
    fit_start_step = int(step[np.flatnonzero(calibration_mask)[0]])
    require(fit_start_step == contract["fit_window_updates"][0] == 52688, "Unexpected actual first calibration step")
    require(bool(np.array_equal(retained_window_mask, step >= fit_start_step)), "Stored retained window must match its documented first step")
    fork = int(contract["fork_update"])
    fork_indices = np.flatnonzero(step == fork)
    require(len(fork_indices) == 1, "Fork must be an actual stored observation")
    metrics = dict(fitted["metrics"]["811"])
    metrics["calibration"] = fitted["calibration_metrics"]
    metrics["retained_window"] = fitted["comparison"]["metrics"]["811"]["retained_window"]["matched_ratio_fit"]
    for key, mask in [
        ("full", np.ones(len(step), dtype=bool)),
        ("before_or_at_fork", step <= fork),
        ("tail", step > fork),
        ("calibration", calibration_mask),
        ("retained_window", retained_window_mask),
    ]:
        require(int(mask.sum()) == metrics[key]["count"], f"Stored {key} count disagrees with observations")
        rmse = float(np.sqrt(np.mean((predicted[mask] - observed[mask]) ** 2)))
        require(math.isclose(rmse, metrics[key]["rmse_ce"], rel_tol=1e-12), f"Stored {key} RMSE disagrees with arrays")
    require(int((calibration_mask & (step <= fork)).sum()) == contract["fit_prefix_observations"] == 3193,
            "Calibration prefix must contain 3,193 measurements")
    require(int((calibration_mask & (step > fork)).sum()) == contract["fit_post_fork_observations"] == 2277,
            "Calibration tail must contain 2,277 measurements")

    representation = spectral["representations"]["Raw pixels"]
    with np.load(eigenvalue_path, allow_pickle=False) as arrays:
        eigenvalues = arrays["eigenvalues_16000"].copy()
    require(len(eigenvalues) == 3072 == representation["dimension"], "Unexpected raw-pixel dimension")
    require(bool(np.isfinite(eigenvalues).all() and (eigenvalues > 0).all()), "Spectrum must be positive and finite")
    require(bool((np.diff(eigenvalues) <= 0).all()), "Eigenvalues must be in decreasing order")
    rank = np.arange(1, len(eigenvalues) + 1)
    samples = representation["samples"]

    def stored_window(window: dict, largest: float) -> dict:
        lo, hi = window["requested_rank_range"]
        exponent = window["p_eigenvalue_rank"]
        return {
            "rank_min": lo,
            "rank_max": hi,
            "rank_count": window["number_of_ranks"],
            "p": exponent,
            "intercept": window["log_intercept"],
            "normalized_intercept": window["log_intercept"] - math.log(largest),
            "intercept_log_base": "e",
            "r2": window["r_squared"],
            "rmse_log": window["rmse_log_eigenvalue"],
            "q_kernel": 2 - 1 / exponent,
            "status": window["status"],
        }

    windows = samples["16000"]["fits"]
    spectrum_fit = stored_window(windows["primary"], float(eigenvalues[0]))
    require([spectrum_fit["rank_min"], spectrum_fit["rank_max"]] == [16, 256], "Primary spectral window must remain ranks 16–256")
    # Check the stored regression against the stored eigenvalues without refitting.
    mask = (rank >= 16) & (rank <= 256)
    log_values = np.log(eigenvalues[mask])
    residual = log_values - (spectrum_fit["intercept"] - spectrum_fit["p"] * np.log(rank[mask]))
    r2 = 1 - float(np.sum(residual**2) / np.sum((log_values - log_values.mean())**2))
    require(math.isclose(r2, spectrum_fit["r2"], rel_tol=1e-12), "Stored spectral regression disagrees with eigenvalues")
    sensitivity = [dict(name=name, **stored_window(windows[name], float(eigenvalues[0])))
                   for name in ["sensitivity_low", "sensitivity_high"]]
    with np.load(eigenvalue_path, allow_pickle=False) as arrays:
        sample_sensitivity = [
            dict(sample_count=int(n), **stored_window(entry["fits"]["primary"], float(arrays[f"eigenvalues_{n}"][0])))
            for n, entry in samples.items()
        ]

    fit_sensitivity = []
    for directory in sorted(RUN.glob("surrogate_fit_last90*")):
        summary_path = directory / "fit_summary.json"
        sensitivity_contract_path = directory / "fit_contract.json"
        if not summary_path.is_file() or not sensitivity_contract_path.is_file():
            continue
        variant = read_json(summary_path)
        variant_contract = read_json(sensitivity_contract_path)
        source(summary_path, "Previously completed loss-fit protocol sensitivity")
        source(sensitivity_contract_path, "Loss-fit sensitivity contract", variant["fit_contract_sha256"])
        fit_sensitivity.append({
            "directory": relative(directory),
            "q_kernel": variant["parameters"]["q_K"],
            "parameters": variant["parameters"],
            "fit_window_steps": variant_contract["fit_window_updates"],
            "excluded_initial_observations": variant_contract["excluded_initial_observations"],
            "fit_observations": variant_contract["fit_observations"],
            "fit_prefix_observations": variant_contract["fit_prefix_observations"],
            "fit_post_fork_observations": variant_contract["fit_post_fork_observations"],
            "retained_prefix_stride": variant_contract["retained_prefix_stride"],
            "prefix_selection": variant_contract.get("prefix_selection", "every fourth retained prefix observation"),
            "parameter_bounds": {"lower": variant_contract["lower"], "upper": variant_contract["upper"]},
            "point_weights": variant_contract["point_weights"],
            "smoothing": variant_contract["smoothing"],
        })

    parameters = fitted["parameters"]
    drop_steps = [config["schedule_contract"]["prefix_updates"],
                  config["schedule_contract"]["eight_one_one_midpoint_update"]]
    drop_epochs = [step / config["steps_per_epoch"] for step in drop_steps]
    learning_rates = [config["peak_lr"], config["peak_lr"] * math.sqrt(config["min_lr_ratio"]),
                      config["peak_lr"] * config["min_lr_ratio"]]
    return {
        "schema_version": 1,
        "experiment": {
            "dataset": "ImageNet32",
            "run_id": config["run_id"],
            "attempt": config["attempt_id"],
            "fit_directory": relative(FIT),
            "selection": "accepted fit in the current paper and its code release",
            "model": config["model"],
            "optimizer": config["optimizer"],
            "batch_size": config["batch_size"],
            "peak_learning_rate": config["peak_lr"],
            "minimum_learning_rate_ratio": config["min_lr_ratio"],
            "schedule": "8-1-1",
            "training_epochs": config["schedule_contract"]["nominal_total_epochs"],
            "epochs": config["schedule_contract"]["nominal_total_epochs"],
            "steps_per_epoch": config["steps_per_epoch"],
            "lr_drop_epochs": drop_epochs,
            "learning_rates": learning_rates,
            "validation_images": config["validation_contract"]["fixed_images"],
            "validation_metric": "cross-entropy loss on a fixed 5,000-image validation probe",
            "initialization_seed": contract["initialization_seed"],
        },
        "loss": {
            "step": step.tolist(),
            "time": time.tolist(),
            "observed": observed.tolist(),
            "predicted": predicted.tolist(),
            "calibration_mask": calibration_mask.tolist(),
            "retained_window_mask": retained_window_mask.tolist(),
            "fit_start_step": fit_start_step,
            "fit_start_epoch": fit_start_step / config["steps_per_epoch"],
            "fork_step": fork,
            "fork_time": float(time[fork_indices[0]]),
            "lr_drop_steps": drop_steps,
            "lr_drop_epochs": drop_epochs,
            "clock": contract["clock"],
            "observation_count": expected_count,
            "smoothing": "none",
            "point_selection": "all stored observations, including initialization",
            "calibration_note": "The first 1,000 measurements are excluded from calibration; rounded equally spaced retained-prefix ranks and all post-fork measurements form the calibration mask.",
        },
        "spectrum": {
            "rank": rank.tolist(),
            "eigenvalue": eigenvalues.tolist(),
            "normalized": (eigenvalues / eigenvalues[0]).tolist(),
            "fit": spectrum_fit,
            "sensitivity": sensitivity,
            "sample_sensitivity": sample_sensitivity,
            "method": {
                "representation": "raw RGB pixels",
                "image_shape": [32, 32, 3],
                "dimension": representation["dimension"],
                "sample_count": spectral["plotted_sample_size"],
                "classes": spectral["classes"],
                "images_per_class": spectral["images_per_class"],
                "class_balanced": spectral["class_balanced"],
                "sample_seed": spectral["sample_seed"],
                "preprocessing": spectral["raw_pixel_preprocessing"],
                "covariance": spectral["covariance"],
                "regression": spectral["regression"],
                "normalization": spectral["eigenvalue_plot_normalization"],
                "fit_evaluation": "stored coefficients; no refitting or window selection during export",
                "fit_line_formula": "exp(normalized_intercept) * rank^(-p)",
            },
        },
        "fit": {
            "q_kernel": parameters["q_K"],
            "parameters": parameters,
            "metrics": {key: metrics[key] for key in ["full", "before_or_at_fork", "tail", "calibration", "retained_window"]},
            "held_out_tail_metrics": {arm: fitted["metrics"][arm]["tail"] for arm in ["wsd", "cosine"]},
            "observation_count": contract["fit_observations"],
            "prefix_observations": contract["fit_prefix_observations"],
            "post_fork_observations": contract["fit_post_fork_observations"],
            "excluded_initial_observations": contract["excluded_initial_observations"],
            "window_start_step": fit_start_step,
            "window_start_epoch": fit_start_step / config["steps_per_epoch"],
            "prefix_selection": contract["prefix_selection"],
            "formula": contract["formula"],
            "objective": contract["objective"],
            "point_weights": contract["point_weights"],
            "fit_window_steps": contract["fit_window_updates"],
            "candidate_selection": contract["candidate_selection"],
            "candidate_count": fitted["candidate_count"],
            "selected_candidate": fitted["selected_fit"]["index"],
            "parameter_bounds": {"lower": contract["lower"], "upper": contract["upper"]},
            "numerical_grid_cells": fitted["grid_cells"],
            "numerical_audit": fitted["numerical_audit"]["811"],
            "refitted_for_blog": False,
            "protocol_sensitivity": fit_sensitivity,
        },
        "comparison": {
            "spectral_mapping": "lambda_j proportional to j^(-p) gives q_K = 2 - 1/p in PLRF",
            "absolute_gap": abs(parameters["q_K"] - spectrum_fit["q_kernel"]),
            "interpretation": "Numerical comparison of an end-to-end classification surrogate exponent and a PLRF-inspired raw-pixel spectral mapping; not an identification of the network's effective spectrum.",
        },
        "paper": {
            "accepted_fit": release_manifest["accepted_fit"],
            "appendix": relative(paper_appendix_path),
            "figure": relative(paper_figure_path),
            "figure_sha256": paper_figures_manifest[paper_figure_path.name],
            "release_source_manifest": relative(release_manifest_path),
            "release_figure_manifest": relative(paper_figures_manifest_path),
            "selection_basis": "Accepted experiment in the current paper and its code release",
        },
        "provenance": list(provenance.values()),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check the existing export without writing")
    args = parser.parse_args()
    data = export()
    encoded = (json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":")) + "\n").encode("utf-8")
    if args.check:
        require(OUTPUT.is_file() and OUTPUT.read_bytes() == encoded, "Export differs from its source files; regenerate it")
        action = "Verified"
    else:
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        OUTPUT.write_bytes(encoded)
        action = "Exported"
    print(f"{action} {relative(OUTPUT)}: {data['loss']['observation_count']} loss points, "
          f"{len(data['spectrum']['rank'])} eigenvalues; q_K={data['fit']['q_kernel']:.9f}, "
          f"2-1/p={data['spectrum']['fit']['q_kernel']:.9f}.")


if __name__ == "__main__":
    main()
