"""Export the measured Adam validation losses on the published SGD evaluation grid."""

import argparse
import json
from pathlib import Path

import numpy as np

DATA = Path(__file__).resolve().parents[1] / "dist/assets/data"


def measurements(directory, node):
    with np.load(directory / "results" / f"{node}-metrics.npz", allow_pickle=False) as raw:
        step, loss = raw["global_update"], raw["validation_cross_entropy"]
        assert len(step) == len(loss) and np.all(np.diff(step) > 0)
        assert np.all(np.isfinite(loss))
        return step, loss


def export(directory):
    base = json.loads((DATA / "checkpoint-decay.json").read_text())
    config = json.loads((directory / "config.json").read_text())
    assert config["optimizer"]["name"] == "Adam"
    assert config["tokens_per_update"] == base["meta"]["tokensPerUpdate"]
    assert config["initialization_sha256"] == base["meta"]["initializationSha256"]
    assert config["validation_contexts"] == base["meta"]["validationContexts"]
    assert {k: v["sha256"] for k, v in config["data"].items()} == base["meta"]["dataSha256"]
    peak = config["peak_learning_rate"]
    trunk_steps, trunk_loss, branches = [], [], []
    for i, branch in enumerate(base["branches"]):
        steps, losses = measurements(directory, f"trunk{i}")
        if trunk_steps:
            assert (trunk_steps[-1], trunk_loss[-1]) == (steps[0], losses[0])
            trunk_steps.pop()
            trunk_loss.pop()
        trunk_steps.extend(steps.tolist())
        trunk_loss.extend(losses.tolist())
        steps, losses = measurements(directory, f"tail{i}")
        np.testing.assert_array_equal(steps, [p["step"] for p in branch["points"]])
        assert (steps[0], losses[0]) == (trunk_steps[-1], trunk_loss[-1])
        with np.load(directory / (branch["id"] + "_trajectory.npz"), allow_pickle=False) as raw:
            lr = raw["learning_rate"]
            assert len(lr) == branch["endStep"]
            assert int(raw["second_drop_update"]) == branch["secondDropStep"]
            assert np.all(lr[:branch["forkStep"]] == peak)
            schedule = []
            for segment in branch["schedule"]:
                value = float(lr[segment["startStep"]:segment["endStep"]].mean())
                np.testing.assert_allclose(value / peak, segment["meanLR"] / base["meta"]["peakLR"], rtol=1e-10)
                part = {k: segment[k] for k in ("startStep", "endStep", "startTokens", "endTokens")}
                schedule.append({**part, "meanLR": value})
        branches.append({"id": branch["id"], "schedule": schedule, "loss": losses.tolist()})
    np.testing.assert_array_equal(trunk_steps, [p["step"] for p in base["trunk"]])
    return {"schema": "checkpoint-decay-aligned-v1", "gridFile": "checkpoint-decay.json",
            "meta": {"peakLR": peak}, "trunkLoss": trunk_loss, "branches": branches}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, help="Adam experiment directory with measured results")
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    output = DATA / "checkpoint-decay-adam.json"
    encoded = json.dumps(export(args.directory), separators=(",", ":"), allow_nan=False) + "\n"
    if args.verify:
        assert output.read_text() == encoded, "The shipped Adam series differs from the measured results"
    else:
        output.write_text(encoded)
