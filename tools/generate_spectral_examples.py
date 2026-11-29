"""Export the six paper constructions from frozen SGD observations.

Run from the research repository root with:
  ./.venv/bin/python output/sites/power-laws-standalone/tools/generate_spectral_examples.py

No training is performed. Loss arrays retain every original observation time.
Forcing and one-injection memory are exact finite-spectrum sums, evaluated at
those same times; neither is an approximation to accumulated memory. Spectral
cutoff curves retain every visible jump, including the final finite-width zero.

To append only the first-128-mode construction spectra while preserving every
existing response, mass, and observed-loss value:
  ./.venv/bin/python output/sites/power-laws-standalone/tools/generate_spectral_examples.py --spectra-only
"""
from __future__ import annotations

import csv
import hashlib
import json
from pathlib import Path
import sys

import numpy as np

SITE = Path(__file__).resolve().parents[1]
ROOT = SITE.parents[2]
EXPERIMENT = ROOT / "iclr2027/experiments/theorem_validation"
ARTIFACTS = EXPERIMENT / "artifacts"
OUTPUT = SITE / "dist/assets/data/spectral-examples.json"
REPORT = SITE / "dist/assets/data/spectral-examples-verification.json"
sys.path.insert(0, str(ROOT))

from iclr2027.experiments.theorem_validation.spectral_loss_sgd import CASES, build_case
from iclr2027.experiments.theorem_validation.spectral_geometric_spacing_sweep import build_geometric_case

CASE_BY_ID = {case.name: case for case in CASES}
ETA = 0.05
BATCH = 16
SOURCES: dict[str, dict] = {}
CHECKS: list[dict] = []
SPECTRUM_MODES = 128


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def register(path: Path) -> str:
    name = str(path.relative_to(ROOT))
    SOURCES[name] = {"path": name, "sha256": sha256(path)}
    return name


def canonical_sha256(value) -> str:
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()).hexdigest()


def spectrum_payload(case: dict) -> tuple[dict, dict]:
    """Literal first-mode-normalized coefficients for the default construction.

    Only the gap has a distinction between the manuscript construction and its
    floating-point implementation: its inactive eigenvalues are theoretically
    zero but stored as float64-tiny padding in build_case. Both arrays are
    retained and explicitly identified; positive geometric values are untouched.
    """
    variant = next(v for v in case["variants"] if v["id"] == case["defaultVariant"])
    case_id, width = case["id"], variant["width"]
    if case_id == "geometric_spectrum":
        eigenvalues, target = build_geometric_case(width, 1.4)
        builder = "spectral_geometric_spacing_sweep.build_geometric_case(width, 1.4)"
    else:
        eigenvalues, target = build_case(CASE_BY_ID[case_id], width)
        builder = "spectral_loss_sgd.build_case"
    count = min(SPECTRUM_MODES, width)
    mode = np.arange(1, count + 1, dtype=np.int64)
    target_squared = np.square(target[:count])
    lambda1, theta1_squared = float(eigenvalues[0]), float(target_squared[0])
    implementation = eigenvalues[:count] / lambda1
    construction = implementation.copy()
    target_energy = target_squared / theta1_squared
    inactive_after = None
    padding = None
    if case_id == "spectral_gap":
        inactive_after = 64
        construction[mode > inactive_after] = 0
        assert np.all(eigenvalues[64:] == np.finfo(np.float64).tiny)
        assert np.all(target_squared[mode > inactive_after] == 0)
        padding = {
            "fromMode": 65, "constructionEigenvalue": 0.0,
            "rawEigenvalue": float(np.finfo(np.float64).tiny),
            "meaning": "The manuscript construction has exact zero eigenvalues after mode 64. The existing numerical implementation stores float64-tiny inactive padding instead; implementationEigenvalue preserves those positive values. Target coefficients are literal zeros there.",
        }
    assert np.all(np.isfinite(construction)) and np.all(construction >= 0)
    assert np.all(np.isfinite(target_energy)) and np.all(target_energy >= 0)
    assert construction[0] == target_energy[0] == 1.0
    assert np.array_equal(target_energy, np.square(target[:count]) / np.square(target[0]))
    if case_id != "spectral_gap":
        assert np.array_equal(construction, eigenvalues[:count] / eigenvalues[0])
        assert np.all(construction > 0)
    if case_id == "polynomial_sparse_target":
        assert np.array_equal(mode[target_energy > 0], np.arange(1, 12)**2)
    elif case_id != "spectral_gap":
        assert np.all(target_energy > 0)
    result = {
        "sourceVariant": variant["id"], "width": width,
        "mode": mode.tolist(), "eigenvalue": construction.tolist(),
        "targetEnergy": target_energy.tolist(),
        "normalization": {"eigenvalue": lambda1, "targetEnergy": theta1_squared},
        "inactiveAfter": inactive_after, "implementationPadding": padding,
    }
    if case_id == "spectral_gap":
        result["implementationEigenvalue"] = implementation.tolist()
    check = {
        "case": case_id, "sourceVariant": variant["id"], "builder": builder,
        "modeCount": count, "modeRange": [1, count],
        "literalTargetCoefficientsMatch": True,
        "literalEigenvaluesMatchExceptDeclaredGapPadding": True,
        "targetZeroCount": int(np.count_nonzero(target_energy == 0)),
        "constructionEigenvalueZeroCount": int(np.count_nonzero(construction == 0)),
        "implementationEigenvalueZeroCount": int(np.count_nonzero(implementation == 0)),
        "minimumPositiveEigenvalue": float(np.min(construction[construction > 0])),
        "minimumPositiveTargetEnergy": float(np.min(target_energy[target_energy > 0])),
        "normalization": result["normalization"],
        "spectralArraysSha256": canonical_sha256(result),
    }
    return result, check


def append_spectra(payload: dict) -> list[dict]:
    checks = []
    for case in payload["cases"]:
        case["spectrum"], check = spectrum_payload(case)
        checks.append(check)
    return checks


def legacy_payload(payload: dict) -> dict:
    """Exclude only the new spectrum fields when checking old payload identity."""
    return {**payload, "cases": [{key: value for key, value in case.items() if key != "spectrum"}
                                 for case in payload["cases"]]}


def append_spectra_only() -> None:
    payload = json.loads(OUTPUT.read_text())
    previous_hash = canonical_sha256(legacy_payload(payload))
    checks = append_spectra(payload)
    assert canonical_sha256(legacy_payload(payload)) == previous_hash
    encoded = json.dumps(payload, separators=(",", ":"), allow_nan=False) + "\n"
    decoded = json.loads(encoded)
    assert canonical_sha256(legacy_payload(decoded)) == previous_hash
    for case in decoded["cases"]:
        expected, _ = spectrum_payload(case)
        assert case["spectrum"] == expected
    OUTPUT.write_text(encoded)
    report = json.loads(REPORT.read_text())
    report.update({
        "outputSha256": sha256(OUTPUT), "outputBytes": OUTPUT.stat().st_size,
        "generatorSha256": sha256(Path(__file__)), "spectrumChecks": checks,
        "existingPayloadPreserved": True, "existingPayloadBeforeSha256": previous_hash,
        "existingPayloadAfterSha256": canonical_sha256(legacy_payload(decoded)),
        "spectraOnlyUpdate": True,
    })
    REPORT.write_text(json.dumps(report, indent=2, allow_nan=False) + "\n")
    print(json.dumps({"output": str(OUTPUT), "bytes": OUTPUT.stat().st_size,
                      "spectrumCount": len(checks), "existingPayloadPreserved": True}))


def observations(paths: list[Path], filters: dict[str, str], column: str):
    """Keep each seed's complete grid and aggregate only across seeds."""
    grouped: dict[int, list[tuple[int, float, float]]] = {}
    for path in paths:
        register(path)
        with path.open(newline="") as stream:
            for row in csv.DictReader(stream):
                if all(row.get(key) == value for key, value in filters.items()):
                    grouped.setdefault(int(row["seed"]), []).append(
                        (int(row["step"]), float(row["intrinsic_time"]), float(row[column]))
                    )
    if not grouped:
        raise ValueError(f"No observations matched {filters}")
    seeds = sorted(grouped)
    reference = sorted(grouped[seeds[0]])
    steps = np.array([row[0] for row in reference], dtype=np.int64)
    times = np.array([row[1] for row in reference], dtype=float)
    assert steps[0] == 0 and np.all(np.diff(steps) > 0)
    assert np.allclose(times, ETA * steps, rtol=0, atol=2e-10)
    traces = []
    for seed in seeds:
        rows = sorted(grouped[seed])
        assert np.array_equal(steps, np.array([row[0] for row in rows]))
        assert np.array_equal(times, np.array([row[1] for row in rows]))
        traces.append([row[2] for row in rows])
    traces = np.asarray(traces)
    assert np.all(np.isfinite(traces)) and np.all(traces > 0)
    assert np.allclose(traces[:, 0], 1, rtol=0, atol=2e-13)
    statistics = {
        "time": times.tolist(),
        "median": np.median(traces, axis=0).tolist(),
        "mean": np.mean(traces, axis=0).tolist(),
        "q25": np.quantile(traces, .25, axis=0).tolist(),
        "q75": np.quantile(traces, .75, axis=0).tolist(),
    }
    return steps, times, seeds, traces, statistics


def components(eigenvalues: np.ndarray, target: np.ndarray, steps: np.ndarray):
    fw = eigenvalues * target**2
    kw = eigenvalues**2
    totals = np.array([fw.sum(), kw.sum()])
    weights = np.column_stack((fw / totals[0], kw / totals[1]))
    # log1p avoids rounding retention to one for very small positive modes.
    increment = -2 * ETA * eigenvalues + (1 + 1 / BATCH) * (ETA * eigenvalues)**2
    assert np.all((increment > -1) & (increment <= 0))
    logq = np.log1p(increment)
    result = np.empty((len(steps), 2))
    for start in range(0, len(steps), 16):
        stop = min(start + 16, len(steps))
        result[start:stop] = np.exp(steps[start:stop, None] * logq[None, :]) @ weights
    # Independent scalar sums and the original paper's retention evaluation.
    probes = np.unique(np.linspace(0, len(steps) - 1, 17, dtype=int))
    direct_error = 0.0
    legacy_error = 0.0
    legacy_logq = np.log(1 + increment)
    for index in probes:
        response = np.exp(float(steps[index]) * logq)
        direct = np.array([np.sum(response * weights[:, j]) for j in (0, 1)])
        legacy = np.array([
            np.sum(np.exp(float(steps[index]) * legacy_logq) * weights[:, j])
            for j in (0, 1)
        ])
        direct_error = max(direct_error, float(np.max(np.abs(result[index] - direct) / np.maximum(direct, 1e-300))))
        legacy_error = max(legacy_error, float(np.max(np.abs(result[index] - legacy) / np.maximum(legacy, 1e-300))))
    assert direct_error < 2e-12
    assert legacy_error < 2e-7
    assert np.all(np.isfinite(result)) and np.all(result >= 0)
    assert np.allclose(result[0], 1, rtol=0, atol=2e-13)
    assert np.all(np.diff(result, axis=0) <= 2e-14)
    return result, weights, totals, direct_error, legacy_error


def cutoff_staircase(eigenvalues: np.ndarray, weights: np.ndarray, times: np.ndarray):
    """Bracket all visible reciprocal eigenvalues without shifting their jumps.

    Each edge gets two nearly coincident x values. A regular SVG polyline then
    draws a vertical jump, while values on both sides remain literal cutoff
    sums. No smoothing or downsampling of spectral events is performed.
    """
    minimum = float(times[times > 0][0])
    maximum = float(times[-1])
    visible = (eigenvalues >= 1 / maximum) & (eigenvalues <= 1 / minimum)
    edge_values = np.unique(1 / eigenvalues[visible])
    before = np.nextafter(np.nextafter(edge_values, 0), 0)
    after = np.nextafter(np.nextafter(edge_values, np.inf), np.inf)
    sample_times = np.unique(np.r_[0.0, minimum, before, after, maximum])
    sample_times = sample_times[(sample_times == 0) | ((sample_times >= minimum) & (sample_times <= maximum))]
    order = np.argsort(eigenvalues)
    ordered = eigenvalues[order]
    cumulative = np.cumsum(weights[order], axis=0)
    cutoffs = np.full_like(sample_times, np.inf)
    np.divide(1.0, sample_times, out=cutoffs, where=sample_times > 0)
    counts = np.searchsorted(ordered, cutoffs, side="right")
    values = np.zeros((len(sample_times), 2))
    valid = counts > 0
    values[valid] = cumulative[counts[valid] - 1]
    probes = np.unique(np.linspace(0, len(sample_times) - 1, 37, dtype=int))
    largest = 0.0
    for index in probes:
        direct = weights[eigenvalues <= cutoffs[index]].sum(axis=0)
        largest = max(largest, float(np.max(np.abs(values[index] - direct))))
    assert largest < 2e-12
    assert np.all(np.diff(values, axis=0) <= 2e-14)
    assert np.allclose(values[0], 1, rtol=0, atol=2e-13)
    # Verify that no visible positive eigenvalue is lost between bracketing points.
    for edges, direction in ((before, "before"), (after, "after")):
        if direction == "before":
            assert np.all(1 / edges >= 1 / edge_values)
        else:
            assert np.all(1 / edges < 1 / edge_values)
    return sample_times, values, len(edge_values), largest


def variant(case_id: str, width: int, paths: list[Path], filters: dict[str, str],
            config: Path, column: str = "population_excess_risk") -> dict:
    config_name = register(config)
    settings = json.loads(config.read_text())
    assert settings["eta"] == ETA
    assert settings.get("batch_size", settings.get("batch_sizes", [None])[0]) == BATCH
    steps, times, seeds, traces, loss = observations(paths, filters, column)
    if case_id == "geometric_spectrum":
        spectrum, target = build_geometric_case(width, 1.4)
    else:
        spectrum, target = build_case(CASE_BY_ID[case_id], width)
    assert np.all(np.diff(spectrum) <= 0)
    response, weights, totals, direct_error, legacy_error = components(spectrum, target, steps)
    mass_time, mass, edges, mass_error = cutoff_staircase(spectrum, weights, times)
    identifier = f"d{width}-b{BATCH}"
    result = {
        "id": identifier, "label": f"d = {width:,}",
        "width": width, "batch": BATCH, "eta": ETA,
        "seedCount": len(seeds), "seeds": seeds,
        "time": times.tolist(), "forcing": response[:, 0].tolist(),
        "kernel": response[:, 1].tolist(),
        "massTime": mass_time.tolist(), "massForcing": mass[:, 0].tolist(),
        "massKernel": mass[:, 1].tolist(), "loss": loss,
        "normalization": {"forcingMass": float(totals[0]), "kernelMass": float(totals[1])},
        "source": {"paths": [str(path.relative_to(ROOT)) for path in paths],
                   "config": config_name, "filters": filters, "lossColumn": column},
    }
    CHECKS.append({
        "case": case_id, "variant": identifier, "seedCount": len(seeds),
        "rawLossRows": int(traces.size), "lossTimeSamples": len(times),
        "componentTimeSamples": len(times), "originalLossGridPreserved": True,
        "allStatisticsEqualRawSeedAggregates": all(np.array_equal(np.asarray(loss[name]), values) for name, values in (
            ("median", np.median(traces, axis=0)), ("mean", np.mean(traces, axis=0)),
            ("q25", np.quantile(traces, .25, axis=0)), ("q75", np.quantile(traces, .75, axis=0)))),
        "componentProbeCount": 17, "componentDirectRelativeError": direct_error,
        "originalPaperRetentionRelativeError": legacy_error,
        "massDirectAbsoluteError": mass_error, "massSamples": len(mass_time),
        "visibleSpectralEdgesRetained": edges, "timeMaximum": float(times[-1]),
        "initialLossMaximumAbsoluteError": float(np.max(np.abs(traces[:, 0] - 1))),
        "normalization": result["normalization"],
    })
    print(json.dumps({"case": case_id, "variant": identifier, "samples": len(times), "massEdges": edges}), flush=True)
    return result


def main() -> None:
    previous_payload = json.loads(OUTPUT.read_text()) if OUTPUT.exists() else None
    previous_hash = canonical_sha256(legacy_payload(previous_payload)) if previous_payload is not None else None
    metadata = [
        ("polynomial_canonical", "Polynomial baseline", "power", "Both spectral weights have power-law tails; forcing sets the loss exponent.", .5, 0, .75, 0),
        ("polynomial_sparse_target", "Sparse target", "power", "A sparse target keeps the same decay when its cumulative spectral weight is preserved.", .5, 0, .75, 0),
        ("stretched_exponential", "Stretched-exponential spectrum", "log-corrected", "A non-power-law spectrum produces power-law time decay with logarithmic corrections.", 1, -2, 2, 1),
        ("geometric_spectrum", "Geometric spectrum", "log-periodic", "Geometric spacing leaves log-periodic modulation around a power-law envelope.", 1.75, 0, 2, 0),
        ("polynomial_rapid_target", "Rapidly decaying target", "memory-dominated", "Forcing dies rapidly while slow spectral modes retain a power-law one-injection memory tail.", None, 0, .75, 0),
        ("spectral_gap", "Spectral gap", "exponential", "Removing arbitrarily slow modes removes the asymptotic power-law mechanism.", None, 0, None, 0),
    ]
    formula = {
        "polynomial_canonical": r"\lambda_j=j^{-0.8},\quad |\theta_j^\star|^2\propto j^{-0.6}",
        "polynomial_sparse_target": r"\lambda_j=j^{-0.8},\quad |\theta_j^\star|^2\propto j^{-0.6}(2k-1)\mathbf{1}_{j=k^2}",
        "stretched_exponential": r"\lambda_j=e^{1-\sqrt{j}},\quad |\theta_j^\star|^2\propto j^{-3/2}",
        "geometric_spectrum": r"\lambda_j=e^{-1.4(j-1)},\quad |\theta_j^\star|^2\propto\lambda_j^{0.75}",
        "polynomial_rapid_target": r"\lambda_j=j^{-0.8},\quad |\theta_j^\star|^2\propto e^{-j}",
        "spectral_gap": r"\lambda_j=10^{-(j-1)/63}\ (j\le64),\quad \lambda_j=0\ (j>64)",
    }
    cases = []
    width_run = "spectral_loss_sgd_width_time_confirmation_v003"
    small_run = "spectral_polynomial_small_width_extension_v001"
    for case_id, title, behavior, takeaway, fp, fl, kp, kl in metadata:
        variants = []
        if case_id in ("polynomial_canonical", "polynomial_sparse_target"):
            for width in (4096, 16384, 65536):
                run = width_run if width == 65536 else small_run
                variants.append(variant(case_id, width, [ARTIFACTS / run / "curves.csv"],
                    {"case": case_id, "width": str(width)}, EXPERIMENT / f"{run}.json"))
        elif case_id == "stretched_exponential":
            run = "spectral_stretched_t1e6_v001"
            variants.append(variant(case_id, 2048, [ARTIFACTS / run / "curves.csv"],
                {"case": case_id, "width": "2048"}, EXPERIMENT / f"{run}.json"))
        elif case_id == "geometric_spectrum":
            run = "spectral_geometric_spacing_sweep_pilot_v001"
            variants.append(variant(case_id, 2048, [ARTIFACTS / run / "curves.csv"],
                {"spacing": "1.4", "width": "2048"}, EXPERIMENT / f"{run}.json"))
        elif case_id == "polynomial_rapid_target":
            runs = [f"spectral_rapid_target_t1e3_w524288_seed{seed}_v001" for seed in range(31501, 31521)]
            for run in runs:
                register(EXPERIMENT / f"{run}.json")
            variants.append(variant(case_id, 524288, [ARTIFACTS / run / "curves.csv" for run in runs],
                {"condition": "sampled_minibatch_sgd", "batch_size": "16"},
                EXPERIMENT / f"{runs[0]}.json", "population_risk"))
        else:
            variants.append(variant(case_id, 65536, [ARTIFACTS / width_run / "curves.csv"],
                {"case": case_id, "width": "65536"}, EXPERIMENT / f"{width_run}.json"))
        cases.append({
            "id": case_id, "title": title, "subtitle": title, "formula": formula[case_id],
            "takeaway": takeaway, "behavior": behavior,
            "defaultVariant": variants[-1]["id"], "variants": variants,
            "reference": {"forcing": {"power": fp, "logPower": fl},
                          "kernel": {"power": kp, "logPower": kl},
                          "loss": {"power": .75 if case_id == "polynomial_rapid_target" else fp, "logPower": fl}},
            "logPeriod": 1.4 if case_id == "geometric_spectrum" else None,
        })
    for script in ("spectral_loss_sgd.py", "spectral_geometric_spacing_sweep.py", "spectral_six_construction_paper_style.py"):
        register(EXPERIMENT / script)
    manuscript = ROOT / "output/overleaf-67bf3b78232ef64837c4923d/arxiv/files/appendix_b_spectral_and_renewal_proofs.tex"
    register(manuscript)
    provenance = {
        "isNewTrainingRun": False, "componentMethod": "Full finite-spectrum sums; no modal binning, fitted surrogate, or spectral downsampling.",
        "retention": "q_j = 1 - 2 eta lambda_j + (1 + 1/B) eta^2 lambda_j^2; T = eta * step",
        "forcing": "sum_j lambda_j |theta_j|^2 q_j^step / sum_j lambda_j |theta_j|^2",
        "kernel": "sum_j lambda_j^2 q_j^step / sum_j lambda_j^2; normalized one-injection kernel, not accumulated memory",
        "mass": "sum_{lambda_j <= 1/T} normalized component weight; paired points bracket every visible eigenvalue cutoff",
        "normalization": "Each temporal component and its cutoff mass share the component's T=0 total. No independent rescaling of cutoff masses.",
        "loss": "Frozen literal minibatch-SGD population excess risk; every observation time retained. Median and interquartile range across seeds; mean also provided. Initial target energy is one.",
        "scope": "Finite-width, noiseless-target Gaussian-covariate experiments. These panels do not assert loss = forcing + one-injection kernel. Fixed-width positive modes ultimately relax exponentially.",
        "floatingPointPadding": "The original gap implementation pads inactive eigenvalues with float64 tiny; those weights underflow to zero. The geometric spectrum also floors underflowed far-tail eigenvalues. Both conventions are retained.",
        "manuscript": str(manuscript.relative_to(ROOT)), "sources": list(SOURCES.values()),
    }
    payload = {"schemaVersion": "spectral-examples-v1", "provenance": provenance, "cases": cases}
    spectrum_checks = append_spectra(payload)
    regenerated_hash = canonical_sha256(legacy_payload(payload))
    if previous_hash is not None:
        assert regenerated_hash == previous_hash, "Existing response/loss/mass payload changed; no output written."
    assert len(cases) == 6 and len(CHECKS) == 10
    assert all(check["allStatisticsEqualRawSeedAggregates"] for check in CHECKS)
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(payload, separators=(",", ":"), allow_nan=False) + "\n")
    # Re-read serialization, including the two-sided staircase abscissas.
    decoded = json.loads(OUTPUT.read_text())
    for case in decoded["cases"]:
        for item in case["variants"]:
            assert np.all(np.diff(item["time"]) > 0)
            assert np.all(np.diff(item["massTime"]) > 0)
            assert len(item["time"]) == len(item["forcing"]) == len(item["kernel"])
            assert len(item["massTime"]) == len(item["massForcing"]) == len(item["massKernel"])
    REPORT.write_text(json.dumps({
        "schemaVersion": "spectral-examples-verification-v1", "isNewTrainingRun": False,
        "outputSha256": sha256(OUTPUT), "outputBytes": OUTPUT.stat().st_size,
        "caseCount": len(cases), "variantCount": len(CHECKS),
        "checks": CHECKS, "sources": list(SOURCES.values()),
        "generatorSha256": sha256(Path(__file__)),
        "spectrumChecks": spectrum_checks, "spectraOnlyUpdate": False,
        "existingPayloadPreserved": previous_hash is not None and regenerated_hash == previous_hash,
        "existingPayloadBeforeSha256": previous_hash,
        "existingPayloadAfterSha256": regenerated_hash,
    }, indent=2, allow_nan=False) + "\n")
    print(json.dumps({"output": str(OUTPUT), "bytes": OUTPUT.stat().st_size,
                      "cases": len(cases), "variants": len(CHECKS), "verification": str(REPORT)}))


if __name__ == "__main__":
    if sys.argv[1:] == ["--spectra-only"]:
        append_spectra_only()
    elif not sys.argv[1:]:
        main()
    else:
        raise SystemExit("Usage: generate_spectral_examples.py [--spectra-only]")
