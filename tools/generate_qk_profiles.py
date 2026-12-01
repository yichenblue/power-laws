#!/usr/bin/env python3
"""Package audited 124M q_K profiles without fitting or smoothing.

Default generation uses only the bundled files in source/data/qk-profiles.
Refresh them with --refresh-inputs pointing to the completed analysis directory.
From the enclosing research repository, run with ./.venv/bin/python.
This reproduces the visualization data, not the original optimization audit.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
from pathlib import Path


SITE = Path(__file__).resolve().parents[1]
INPUT = SITE / "source/data/qk-profiles"
OUTPUT = SITE / "dist/assets/data/qk-profiles-124m.json"
IDS = ("owt", "fineweb", "pes2o")
GRID = [round(0.4 + 0.025 * index, 3) for index in range(49)]
COLUMNS = {
    "fit": "811_tail_mean_huber_log_ce",
    "wsd_lr": "wsd_lr_tail_mean_huber_log_ce",
    "wsd_batch": "wsd_batch_tail_mean_huber_log_ce",
}
PARAMETERS = ("L_inf", "clean_amplitude", "noise_floor_amplitude",
              "fit_dependent_noise_amplitude", "kernel_scale", "q_F")


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read_json(path):
    return json.loads(path.read_text())


def close(actual, expected):
    assert math.isclose(actual, expected, rel_tol=1e-12, abs_tol=1e-20), (actual, expected)


def refresh_inputs(analysis):
    """Freeze CSV bytes plus compact source identities and audited checks."""
    analysis = analysis.resolve()
    research = analysis.parents[2]
    summary_path, audit_path = analysis / "results_summary.json", analysis / "result_audit.json"
    inventory_path = analysis / "data_inventory.json"
    summary, audit, inventory = map(read_json, (summary_path, audit_path, inventory_path))
    assert audit["status"] == "passed"
    audits = {item["dataset"]: item for item in audit["datasets"]}
    source = {
        "schema": "qk-profiles-124m-source-v1",
        "analysis": analysis.name,
        "source_hashes": {p.name: sha(p) for p in (summary_path, audit_path, inventory_path)},
        "audit_source_sha256": audit["audit_source_sha256"],
        "audit_tolerance": audit["exact_objective_relative_tolerance"],
        "scope": inventory["common"]["claim_boundary"],
        "model": "124M nanoGPT; plain SGD; approximately 2.5B tokens per trajectory",
        "single_seed": True,
        "matched_initialization_seed": inventory["common"]["initialization_seed"],
        "dataset_specific_validation": True,
        "fit_window": {"T_start": 1022.52, "T_end": 10273.7, "rows": 9919},
        "tail_windows": {
            "fit": {"T_start": 9765.6, "T_end": 10273.7, "rows": 4130},
            "wsd_lr": {"T_start": 9765.6, "T_end": 10719.86, "rows": 7755},
            "wsd_batch": {"T_start": 9765.6, "T_end": 10719.86, "rows": 7755},
        },
        "datasets": {},
    }
    snapshots = {}
    for ident in IDS:
        contract_path, profile_path = analysis / ident / "contract.json", analysis / ident / "profile.csv"
        contract, checked = read_json(contract_path), audits[ident]
        assert checked["status"] == "passed" and checked["grid_points"] == len(GRID)
        for key in ("all_selected_converged", "all_selected_original_fft_objectives_recomputed",
                    "all_reported_metrics_recomputed", "source_identity_checked"):
            assert checked[key] is True
        contract_identity = hashlib.sha256(json.dumps(contract, sort_keys=True).encode()).hexdigest()
        assert checked["contract_sha256"] == contract_identity
        assert contract["grid"] == GRID and contract["complete_schedule_history_retained"]
        assert contract["schema"] == "124m-three-dataset-qk-profile-v2"
        assert not summary[ident]["unconverged_points"]
        free_sources = [(path, digest) for path, digest in contract["source"]["source_hashes"].items()
                        if path.endswith("/summary.json")]
        assert len(free_sources) == 1
        free_path, free_digest = free_sources[0]
        assert sha(research / free_path) == free_digest
        freeq = float(read_json(research / free_path)["fit"]["parameters"]["q_K"])
        item = inventory["datasets"][ident]
        source["datasets"][ident] = {
            "title": summary[ident]["title"], "subtitle": item["display_name"],
            "profile_sha256": sha(profile_path), "contract_sha256": sha(contract_path),
            "contract_canonical_sha256": contract_identity,
            "freefitq": freeq, "free_fit_summary_source": free_path,
            "free_fit_summary_sha256": free_digest,
            "reference_minima": summary[ident]["minima"],
            "fit_full_bestq": summary[ident]["full_window_fit_minimum_q_K"],
            "active_bounds": summary[ident]["selected_active_bounds"],
            "audit": {key: checked[key] for key in (
                "status", "grid_points", "stored_candidates_checked", "all_selected_converged",
                "all_selected_original_fft_objectives_recomputed", "all_reported_metrics_recomputed",
                "maximum_relative_cost_error", "source_identity_checked")},
            "observation_hashes": contract["source"]["source_hashes"],
            "raw_npz_hashes": contract["source"]["raw_npz_hashes"],
            "validation_sha256": item["data_artifacts"]["validation"]["manifest_sha256"],
            "selection": contract["selection"],
        }
        assert checked["full_window_fit_minimum_q_K"] == source["datasets"][ident]["fit_full_bestq"]
        source["parameter_bounds"] = {
            "order": contract["source"]["parameter_order"],
            "lower": contract["lower_bounds"], "upper": contract["upper_bounds"],
        }
        snapshots[ident] = profile_path.read_bytes()
    # Only publish the bundled snapshot after all upstream identities pass.
    INPUT.mkdir(parents=True, exist_ok=True)
    for ident, content in snapshots.items():
        (INPUT / f"{ident}.csv").write_bytes(content)
    (INPUT / "provenance.json").write_text(json.dumps(source, indent=2, ensure_ascii=False) + "\n")


FIT_GRID = sorted(set(GRID) | {i / 1000 for i in range(850, 1151, 5)})
REFINEMENT = INPUT / "near-one-fit.json"


def refresh_near_one(analysis):
    audit = read_json(analysis / "result_audit.json")
    assert audit["status"] == "passed"
    added = {"qgrid": sorted(set(FIT_GRID) - set(GRID)), "datasets": {},
             "audit_sha256": sha(analysis / "result_audit.json")}
    for check in audit["datasets"]:
        ident = check["dataset"]
        assert ident in IDS and check["status"] == "passed" and check["grid_points"] == len(FIT_GRID)
        assert check["all_selected_converged"] and check["all_selected_original_fft_objectives_recomputed"]
        assert check["all_reported_metrics_recomputed"] and check["source_identity_checked"]
        contract = read_json(analysis / ident / "contract.json")
        identity = hashlib.sha256(json.dumps(contract, sort_keys=True).encode()).hexdigest()
        assert identity == check["contract_sha256"] and contract["grid"] == FIT_GRID
        coarse_hash = sha(INPUT / f"{ident}.csv")
        assert coarse_hash == contract["refinement"]["coarse_profile_sha256"]
        with (analysis / ident / "profile.csv").open(newline="") as f:
            rows = {float(r["q_K"]): r for r in csv.DictReader(f)}
        assert sorted(rows) == FIT_GRID
        added["datasets"][ident] = {
            "tail_error": [float(rows[q][COLUMNS["fit"]]) for q in added["qgrid"]],
            "full_cost": [float(rows[q]["fit_full_huber_cost"]) for q in added["qgrid"]],
            "tail_bestq": min(rows, key=lambda q: float(rows[q][COLUMNS["fit"]])),
            "full_bestq": check["full_window_fit_minimum_q_K"],
            "max_relative_cost_error": check["maximum_relative_cost_error"],
            "coarse_profile_sha256": coarse_hash,
        }
    assert set(added["datasets"]) == set(IDS)
    REFINEMENT.write_text(json.dumps(added, indent=2, allow_nan=False) + "\n")


def dense_fit_scan(coarse):
    extra = read_json(REFINEMENT)
    assert extra["qgrid"] == sorted(set(FIT_GRID) - set(GRID))
    datasets = []
    for ds in coarse:
        ident = ds["id"]
        added = extra["datasets"][ident]
        path = INPUT / f"{ident}.csv"
        assert added["coarse_profile_sha256"] == sha(path) and added["max_relative_cost_error"] <= 1e-5
        with path.open(newline="") as f:
            full = {float(r["q_K"]): float(r["fit_full_huber_cost"]) for r in csv.DictReader(f)}
        full.update(zip(extra["qgrid"], added["full_cost"], strict=True))
        tail = dict(zip(GRID, ds["curves"]["fit"]["raw"], strict=True))
        tail.update(zip(extra["qgrid"], added["tail_error"], strict=True))
        assert all(math.isfinite(x) and x > 0 for values in (full, tail) for x in values.values())
        bestq = min(FIT_GRID, key=tail.get)
        assert bestq == added["tail_bestq"] and min(FIT_GRID, key=full.get) == added["full_bestq"]
        raw = [tail[q] for q in FIT_GRID]
        curve = {"raw": raw, "normalized": [v/tail[bestq] for v in raw], "bestq": bestq}
        datasets.append({"id": ident, "title": ds["title"], "curves": {"fit": curve},
                         "fit_full_bestq": added["full_bestq"]})
    return {"schema": "qk-fit-scan-v1", "qgrid": FIT_GRID, "datasets": datasets,
            "normalization": "Each 8-1-1 tail error divided by the minimum for its dataset over the complete refined grid.",
            "meta": {"auditpassed": True, "audit_sha256": extra["audit_sha256"],
                     "source_sha256": sha(REFINEMENT)}}


def generate():
    source = read_json(INPUT / "provenance.json")
    assert source["schema"] == "qk-profiles-124m-source-v1"
    datasets = []
    hashes = {"provenance.json": sha(INPUT / "provenance.json")}
    for ident in IDS:
        info = source["datasets"][ident]
        path = INPUT / f"{ident}.csv"
        assert sha(path) == info["profile_sha256"], f"Bundled profile changed: {ident}"
        hashes[path.name] = sha(path)
        assert info["audit"]["status"] == "passed"
        with path.open(newline="") as handle:
            rows = list(csv.DictReader(handle))
        assert [float(row["q_K"]) for row in rows] == GRID
        assert all(row["optimizer_success"] == "True" for row in rows)
        curves = {}
        for name, column in COLUMNS.items():
            raw = [float(row[column]) for row in rows]
            assert all(math.isfinite(value) and value > 0 for value in raw)
            minimum = min(raw)
            bestq = GRID[raw.index(minimum)]
            normalized = [value / minimum for value in raw]
            ref = info["reference_minima"][column]
            assert bestq == ref["q_K"]
            close(minimum, ref["absolute_mean_huber"])
            close(normalized[GRID.index(1.0)], ref["q_K_1_relative_error"])
            within = [q for q, value in zip(GRID, normalized) if value <= 1.05 + 1e-12]
            assert within == ref["within_5_percent_grid"]
            count_column = column.replace("mean_huber_log_ce", "count")
            assert all(int(row[count_column]) == source["tail_windows"][name]["rows"] for row in rows)
            curves[name] = {
                "raw": raw, "normalized": normalized, "bestq": bestq,
                "q1ratio": normalized[GRID.index(1.0)], "minimum": minimum,
                "within5percent": within,
            }
        full = [float(row["fit_full_huber_cost"]) for row in rows]
        assert GRID[full.index(min(full))] == info["fit_full_bestq"]
        for row in rows:
            assert int(row["811_full_count"]) == source["fit_window"]["rows"]
            close(float(row["fit_full_huber_cost"]),
                  float(row["811_full_mean_huber_log_ce"]) * source["fit_window"]["rows"])
        parameters = [{name: float(row[name]) for name in PARAMETERS} for row in rows]
        assert all(math.isfinite(v) for row in parameters for v in row.values())
        datasets.append({
            "id": ident, "title": info["title"], "subtitle": info["subtitle"],
            "curves": curves, "fit_full_bestq": info["fit_full_bestq"],
            "freefitq": info["freefitq"], "parameters": parameters,
            "activebounds": [info["active_bounds"].get(f"{q:.3f}", []) for q in GRID],
        })
    meta = {
        "scope": source["scope"], "model": source["model"],
        "single_seed": source["single_seed"],
        "matched_initialization_seed": source["matched_initialization_seed"],
        "dataset_specific_validation": source["dataset_specific_validation"],
        "metric": "Mean Huber loss of log validation-CE residuals on each post-fork tail, including its anchor.",
        "huber_delta": 0.001,
        "huber_definition": "h(r)=r^2/2 for abs(r)<=delta, else delta*(abs(r)-delta/2); r=log(predicted CE)-log(observed CE).",
        "normalization": "Each curve divided by its own minimum over all 49 computed q values; raw values retained.",
        "fit_window": source["fit_window"], "tail_windows": source["tail_windows"],
        "fit_display_distinction": "For each fixed q, six nuisance parameters are selected by the full 9919-point 8-1-1 LR fitting objective. The displayed fit curve scores only its 4130-point tail. WSD curves use those same parameters without refitting.",
        "freefit_distinction": "freefitq is the earlier continuous free-q estimate, selected by log-residual RSS among Huber-optimized starts. New grid profiles select minimum full-window Huber cost across starts.",
        "full_history_from_T": 0, "smoothing": None,
        "parameter_bounds": source["parameter_bounds"],
        "auditpassed": True, "audit_tolerance": source["audit_tolerance"],
        "audit_maximum_relative_cost_error": max(item["audit"]["maximum_relative_cost_error"] for item in source["datasets"].values()),
        "hashes": hashes, "analysis_hashes": source["source_hashes"],
    }
    payload = {"schema": "qk-profiles-124m-v1", "qgrid": GRID, "datasets": datasets, "meta": meta,
               "fit_scan": dense_fit_scan(datasets)}
    assert "/Users/" not in json.dumps(payload) and "file://" not in json.dumps(payload)
    return payload


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh-inputs", type=Path)
    parser.add_argument("--refresh-near-one", type=Path)
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    if args.refresh_inputs:
        refresh_inputs(args.refresh_inputs)
    if args.refresh_near_one:
        refresh_near_one(args.refresh_near_one)
    encoded = json.dumps(generate(), separators=(",", ":"), ensure_ascii=False, allow_nan=False) + "\n"
    if args.verify:
        assert OUTPUT.read_text() == encoded, "Generated export differs from shipped JSON"
    else:
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        OUTPUT.write_text(encoded)
    print(f"{'Verified' if args.verify else 'Generated'} {OUTPUT.name}: 3 datasets, {len(FIT_GRID)} displayed 8-1-1 fits per dataset, {len(encoded.encode())} bytes")


if __name__ == "__main__":
    main()
