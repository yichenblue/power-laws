#!/usr/bin/env python3
"""Export observed multi-checkpoint 8-1-1 curves, without smoothing or fitting.

Default input is the small, bundled snapshot under source/data/checkpoint-decay.
To refresh it from the verified experiment package, use --refresh-inputs PATH.
From the enclosing research repository, run with ./.venv/bin/python.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np


SITE = Path(__file__).resolve().parents[1]
INPUT = SITE / "source/data/checkpoint-decay"
OUTPUT = SITE / "dist/assets/data/checkpoint-decay.json"


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read_json(path):
    return json.loads(path.read_text())


def refresh_inputs(package):
    """Capture only plot observations, executed LR arrays, and provenance."""
    cfg = read_json(package / "config.json")
    assert cfg["run_id"] == "nanogpt124m-e2e-sgd-horizon-transfer-6p5b-v001"
    assert cfg["attempt_id"] == "a002"
    arrays, provenance, nodes = {}, {}, {}
    for name, spec in cfg["nodes"].items():
        record_path = package / "results" / f"{name}-result.json"
        metric_path = package / "results" / f"{name}-metrics.npz"
        record = read_json(record_path)
        assert record["status"] == "completed" and record["node_id"] == name
        assert record["config_sha256"] == sha(package / "config.json")
        assert record["initialization_sha256"] == cfg["initialization_sha256"]
        assert sha(metric_path) == record["artifact_sha256"]["metrics.npz"]
        if spec["parent"]:
            parent = read_json(package / "results" / f"{spec['parent']}-result.json")
            assert record["parent_checkpoint_sha256"] == parent["artifact_sha256"]["state.pt"]
        with np.load(metric_path, allow_pickle=False) as raw:
            step = raw["global_update"].copy()
            loss = raw["validation_cross_entropy"].copy()
            np.testing.assert_array_equal(raw["tokens_seen"], step * cfg["tokens_per_update"])
            np.testing.assert_array_equal(loss, raw["context_cross_entropy"].mean(axis=1, dtype=np.float64))
            assert np.all(np.isfinite(loss)) and np.all(np.diff(step) > 0)
            assert step[0] == spec["start_update"] and step[-1] == spec["end_update"]
            assert loss[-1] == record["final_validation_ce"]
        nodes[name] = (step, loss)
        provenance[name] = {
            "metricsSha256": sha(metric_path), "resultSha256": sha(record_path),
            "rows": len(step), "parent": spec["parent"],
            "parentCheckpointSha256": record["parent_checkpoint_sha256"],
        }

    # Duplicate checkpoint evaluations agree exactly; retain the child's row.
    steps, losses = [], []
    for i in range(4):
        step, loss = nodes[f"trunk{i}"]
        if steps:
            assert step[0] == steps[-1][-1] and loss[0] == losses[-1][-1]
            steps[-1], losses[-1] = steps[-1][:-1], losses[-1][:-1]
        steps.append(step)
        losses.append(loss)
    arrays["trunk_step"] = np.concatenate(steps)
    arrays["trunk_loss"] = np.concatenate(losses)

    horizons = []
    for i in range(4):
        ident = f"h{i}"
        path = package / f"{ident}_trajectory.npz"
        assert sha(path) == cfg["trajectory_sha256"][ident]
        step, loss = nodes[f"tail{i}"]
        with np.load(path, allow_pickle=False) as profile:
            arrays[f"{ident}_lr"] = profile["learning_rate"].copy()
            second = int(profile["second_drop_update"])
            assert len(arrays[f"{ident}_lr"]) == cfg["horizons"][ident]
            np.testing.assert_array_equal(step, profile["tail_evaluation_update"])
        arrays[f"{ident}_step"], arrays[f"{ident}_loss"] = step, loss
        horizons.append({"id": ident, "forkStep": cfg["forks"][ident],
                         "secondDropStep": second, "endStep": cfg["horizons"][ident],
                         "horizonTokens": cfg["executed_horizon_tokens"][ident],
                         "nominalHorizonTokens": cfg["nominal_horizon_tokens"][i],
                         "trajectorySha256": sha(path)})

    INPUT.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(INPUT / "observations.npz", **arrays)
    manifest = {
        "runId": cfg["run_id"], "attemptId": cfg["attempt_id"],
        "sourcePackage": "iclr2027/experiments/experiments/generated/" + cfg["run_id"] + "/a002",
        "configSha256": sha(package / "config.json"),
        "snapshotSha256": sha(INPUT / "observations.npz"),
        "model": "124M nanoGPT", "parameterCount": cfg["model"]["parameter_count"],
        "dataset": "OpenWebText", "optimizer": "plain SGD",
        "optimizerDetails": "No momentum, weight decay, clipping, or warmup.",
        "seed": cfg["initialization_seed"], "initializationSha256": cfg["initialization_sha256"],
        "batchSize": cfg["global_batch_sequences"], "sequenceLength": cfg["block_size"],
        "tokensPerUpdate": cfg["tokens_per_update"], "peakLR": cfg["peak_learning_rate"],
        "validationContexts": cfg["validation_contexts"],
        "dataSha256": {name: item["sha256"] for name, item in cfg["data"].items()},
        "horizons": horizons, "nodes": provenance,
    }
    (INPUT / "provenance.json").write_text(json.dumps(manifest, indent=2) + "\n")


def points(step, loss, tokens_per_update):
    assert len(step) == len(loss) and np.all(np.diff(step) > 0)
    assert np.all(np.isfinite(loss))
    return [{"step": int(s), "tokens": int(s) * tokens_per_update, "loss": float(y)}
            for s, y in zip(step, loss)]


def generate():
    info = read_json(INPUT / "provenance.json")
    assert sha(INPUT / "observations.npz") == info["snapshotSha256"]
    tpu = info["tokensPerUpdate"]
    with np.load(INPUT / "observations.npz", allow_pickle=False) as data:
        trunk = points(data["trunk_step"], data["trunk_loss"], tpu)
        lookup = {item["step"]: item["loss"] for item in trunk}
        assert len(lookup) == len(trunk)
        branches = []
        for h in info["horizons"]:
            ident = h["id"]
            step, loss, lr = data[f"{ident}_step"], data[f"{ident}_loss"], data[f"{ident}_lr"]
            fork, second, end = (h[key] for key in ("forkStep", "secondDropStep", "endStep"))
            assert step[0] == fork and step[-1] == end == len(lr)
            assert loss[0] == lookup[fork]
            assert 0 < fork < second < end
            assert np.all(lr[:fork] == info["peakLR"])
            assert lr[fork] < lr[fork - 1] and lr[second] < lr[second - 1]
            assert end * tpu == h["horizonTokens"]
            schedule = []
            for start, stop in [(0, fork), (fork, second), (second, end)]:
                values = lr[start:stop]
                schedule.append({"startStep": start, "endStep": stop,
                    "startTokens": start * tpu, "endTokens": stop * tpu,
                    "meanLR": float(values.mean()), "minLR": float(values.min()),
                    "maxLR": float(values.max())})
            branches.append({key: value for key, value in h.items() if key != "trajectorySha256"} | {
                "forkTokens": fork * tpu, "secondDropTokens": second * tpu,
                "endTokens": end * tpu, "forkLoss": float(loss[0]), "endLoss": float(loss[-1]),
                "points": points(step, loss, tpu), "schedule": schedule,
            })
        assert trunk[-1]["step"] == branches[-1]["forkStep"]
    meta = {key: value for key, value in info.items() if key not in ("horizons", "nodes")}
    meta.update({
        "metric": "validation cross-entropy", "lossUnit": "nats per token",
        "xUnit": "tokens", "sharedTrunk": True, "singleSeed": True,
        "overviewStartTokens": 400000000,
        "smoothing": None, "downsampling": None, "fit": None,
        "observationPolicy": "All recorded validation observations; shared checkpoint evaluations retained once in the trunk and at each branch anchor.",
        "schedule": "8-1-1: nominal 80/10/10 update fractions, LR 0.1, 0.1/sqrt(10), 0.01. Executed balanced-integer macro schedules are summarized by exact segment means and ranges.",
        "scheduleBoundaryConvention": "A plotted point at step s is measured after s updates. LR array index s applies to update s+1. A drop at step s therefore affects the next update; segments are [startStep,endStep) in the LR array.",
        "scope": "Single-initialization end-to-end experiment; no independent-seed uncertainty estimate. The constant-LR trunk ends at the last fork; no continuation is extrapolated.",
        "provenance": info["nodes"],
    })
    return {"schema": "checkpoint-decay-v1", "meta": meta, "trunk": trunk, "branches": branches}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh-inputs", type=Path)
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    if args.refresh_inputs:
        refresh_inputs(args.refresh_inputs)
    payload = generate()
    encoded = json.dumps(payload, separators=(",", ":"), allow_nan=False) + "\n"
    if args.verify:
        assert OUTPUT.read_text() == encoded, "Generated export differs from shipped JSON"
    else:
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        OUTPUT.write_text(encoded)
    print(json.dumps({"trunkRows": len(payload["trunk"]), "bytes": len(encoded),
        "branches": [{"id": b["id"], "rows": len(b["points"]), "forkLoss": b["forkLoss"],
                      "endLoss": b["endLoss"], "drop": b["forkLoss"] - b["endLoss"]}
                     for b in payload["branches"]]}, indent=2))


if __name__ == "__main__":
    main()
