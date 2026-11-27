#!/usr/bin/env python3
"""Render the multi-checkpoint experiment's static, theme-aware SVG fallback."""
from pathlib import Path
import argparse
import json
import os
import re
import tempfile

os.environ.setdefault("MPLCONFIGDIR", str(Path(tempfile.gettempdir()) / "power-laws-matplotlib"))
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.lines import Line2D
from matplotlib.ticker import MaxNLocator, FuncFormatter
import numpy as np


SITE = Path(__file__).resolve().parents[1]
ORANGE = "#d66a00"
TRUNK = "#607280"
GRID = "#dce4eb"
INK = "#304553"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--preview-png", type=Path)
    args = parser.parse_args()
    data = json.loads((SITE / "dist/assets/data/checkpoint-decay.json").read_text())
    assert data["schema"] == "checkpoint-decay-v1"
    plt.rcParams.update({
        "font.family": "DejaVu Sans", "font.size": 9.0,
        "svg.fonttype": "none", "svg.hashsalt": "checkpoint-decay-v1",
        "path.simplify": False, "axes.edgecolor": GRID, "axes.labelcolor": INK,
        "xtick.color": TRUNK, "ytick.color": TRUNK, "text.color": INK,
        "axes.linewidth": .65,
    })
    fig = plt.figure(figsize=(7.8, 4.8), dpi=100)
    loss = fig.add_axes([.083, .35, .897, .575])
    lr = fig.add_axes([.083, .10, .897, .15], sharex=loss)
    xmin, xmax = data["meta"]["overviewStartTokens"] / 1e9, 6.65
    raw = data["trunk"]
    tx = np.array([p["tokens"] / 1e9 for p in raw])
    ty = np.array([p["loss"] for p in raw])
    visible = [ty[(tx >= xmin) & (tx <= xmax)]]
    trunk_line, = loss.plot(tx, ty, color=TRUNK, lw=1.25, zorder=2)
    trunk_line.set_gid("checkpoint-trunk-loss")
    baseline, = lr.plot([xmin, tx[-1]], [data["meta"]["peakLR"]] * 2,
                        color=TRUNK, lw=1.2, zorder=2)
    baseline.set_gid("checkpoint-trunk-lr")
    for branch in data["branches"]:
        x = np.array([p["tokens"] / 1e9 for p in branch["points"]])
        y = np.array([p["loss"] for p in branch["points"]])
        visible.append(y[(x >= xmin) & (x <= xmax)])
        line, = loss.plot(x, y, color=ORANGE, lw=1.25, zorder=3)
        line.set_gid("checkpoint-tail-" + branch["id"])
        fork, second, end = [branch[k] / 1e9 for k in ("forkTokens", "secondDropTokens", "endTokens")]
        marker, = loss.plot([fork], [branch["forkLoss"]], marker="o", markersize=4.5,
                           markerfacecolor="white", markeredgecolor=ORANGE, markeredgewidth=1.2,
                           linestyle="none", zorder=5)
        marker.set_gid("checkpoint-fork-" + branch["id"])
        loss.annotate(f"{fork:.2f}B", (fork, branch["forkLoss"]), xytext=(0, 16),
                      textcoords="offset points", ha="center", va="bottom", color=INK,
                      fontsize=8.8, arrowprops={"arrowstyle": "-", "color": TRUNK, "lw": .55,
                                              "shrinkA": 2, "shrinkB": 6})
        a, b = branch["schedule"][1:]
        schedule, = lr.plot([fork, fork, second, second, end],
            [data["meta"]["peakLR"], a["meanLR"], a["meanLR"], b["meanLR"], b["meanLR"]],
            color=ORANGE, lw=1.2, zorder=3)
        schedule.set_gid("checkpoint-tail-lr-" + branch["id"])
    lo, hi = min(v.min() for v in visible), max(v.max() for v in visible)
    span = hi - lo
    loss.set_ylim(lo - span * .10, hi + span * .19)
    loss.set_xlim(xmin, xmax)
    loss.yaxis.set_major_locator(MaxNLocator(5))
    loss.tick_params(axis="x", labelbottom=False, bottom=False)
    loss.set_title("Validation loss", loc="left", pad=8, fontsize=10)
    loss.legend(handles=[Line2D([], [], color=TRUNK, lw=1.5, label="Shared constant-LR run"),
                         Line2D([], [], color=ORANGE, lw=1.5, label="8-1-1 branches")],
                loc="upper right", frameon=False, fontsize=8.5, handlelength=2.3,
                ncol=2, columnspacing=1.6, borderpad=.3)
    lr.set_ylim(-.003, .111)
    lr.set_yticks([0, .05, .1], ["0", "0.05", "0.10"])
    lr.set_xticks([1, 2, 3, 4, 5, 6])
    lr.xaxis.set_major_formatter(FuncFormatter(lambda x, _: f"{x:g}"))
    lr.set_title("Learning rate", loc="left", pad=8, fontsize=10)
    lr.set_xlabel("Tokens (B)", loc="right", labelpad=7, fontsize=10)
    for ax in [loss, lr]:
        ax.spines[["top", "right", "left"]].set_visible(False)
        ax.grid(axis="y", color=GRID, linewidth=.65, alpha=.75)
        ax.tick_params(axis="y", length=0, pad=5)
        ax.tick_params(axis="x", length=3, width=.65, pad=4)
        ax.set_axisbelow(True)
        for i, line in enumerate(ax.get_ygridlines()):
            line.set_gid(f"checkpoint-grid-{ax.get_title(loc='left').replace(' ', '-')}-{i}")
    dest = SITE / "dist/assets/images/checkpoint-decay-static.svg"
    fig.savefig(dest, format="svg", transparent=True, metadata={"Date": None})
    if args.preview_png:
        fig.savefig(args.preview_png, format="png", dpi=200, facecolor="white")
    plt.close(fig)
    svg = dest.read_text()
    svg = re.sub(r'width="[^"]+" height="[^"]+"', 'width="780" height="480"', svg, count=1)
    theme = """<style>
@media (prefers-color-scheme: dark) {
  text { fill: #b8c7d2 !important; }
  g[id^="checkpoint-trunk"] path { stroke: #99adbc !important; }
  g[id^="checkpoint-tail"] path { stroke: #f3a253 !important; }
  g[id^="checkpoint-fork"] use { fill: #1f2c36 !important; stroke: #f3a253 !important; }
  g[id^="checkpoint-grid"] path { stroke: #415563 !important; }
  g[id^="patch_"] path { stroke: #415563 !important; }
}
</style>
"""
    svg = svg.replace("<defs>", "<defs>\n" + theme, 1)
    dest.write_text(svg)
    print(f"Wrote {dest.relative_to(SITE)} ({dest.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
