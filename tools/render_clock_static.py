"""Render the same observed curves as the controlled training-clock figure.

Run from the enclosing research repository with ./.venv/bin/python.
No fitting, smoothing, or coordinate adjustments are performed here.
"""
from pathlib import Path
import argparse
import json
import re

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.lines import Line2D
from static_loss_panels import render_panel

SITE = Path(__file__).resolve().parents[1]
COLORS = {"wsd-lr": "#2166AC", "wsd-batch": "#8DB9D8",
          "811-lr": "#D66A00", "811-batch": "#F2B678"}
LABELS = {"wsd-lr": "WSD · LR schedule, fixed batch size", "wsd-batch": "WSD · Batch size schedule, fixed learning rate",
          "811-lr": "8-1-1 · LR schedule, fixed batch size", "811-batch": "8-1-1 · Batch size schedule, fixed learning rate"}


def render_article_clocks(data):
    branches = {"prefix": data["prefix"], **data["series"]}
    styles = {
        "prefix": ("#8595a2", "#acbac5", 1.9),
        "wsd-batch": ("#8db9d8", "#bdddf3", 3.6),
        "811-batch": ("#efb077", "#ffd3a2", 3.6),
        "wsd-lr": ("#2166ac", "#5e9fd2", 1.9),
        "811-lr": ("#c15c05", "#e58a3b", 1.9),
    }
    step_ticks = [(1_250_000, "1.25M"), (1_400_000, "1.40M"), (1_550_000, "1.55M")]
    time_ticks = [(value, str(value)) for value in (6200, 6500, 6800)]
    clocks = [("step", (1227724.8, 1593971.2), step_ticks),
              ("intrinsic", (6157.9568, 6983.8832), time_ticks)]
    for axis, (name, bounds, ticks) in enumerate(clocks):
        lines = []
        for run, style in styles.items():
            points = branches[run]
            lines.append(([p[axis] for p in points], [p[2] for p in points], *style, False))
        render_panel(SITE / f"dist/assets/images/figure5-{name}.svg",
                     size=(376, 222), margins=(40, 12, 8, 24),
                     xlim=bounds, ylim=(3.615, 3.728), xticks=ticks,
                     yticks=[(y, str(y)) for y in (3.63, 3.67, 3.71)],
                     reference=data["fork"][axis], series=lines)


def render(data, kind, filename, hero=False):
    col = 0 if kind == "step" else 1
    fig, ax = plt.subplots(figsize=(8.0, 4.6) if hero else (4.4, 3.8))
    fig.patch.set_facecolor("white")
    ax.set_facecolor("white")
    for key in ("wsd-batch", "811-batch", "wsd-lr", "811-lr"):
        points = data["series"][key]
        ax.plot([p[col] for p in points], [p[2] for p in points],
                color=COLORS[key], lw=2 if "batch" in key else 1.6,
                label=LABELS[key], zorder=3)
    prefix = data["prefix"]
    ax.plot([p[col] for p in prefix], [p[2] for p in prefix], color="#929DA8", lw=1.5)
    ax.axvline(data["fork"][col], color="#96A1AA", ls=(0,(2,3)), lw=1, zorder=1)
    if kind == "step":
        ax.set_xlim(1227724.8, 1593971.2)
        ax.set_xticks([1250000, 1400000, 1550000], ["1.25M", "1.40M", "1.55M"])
        xlabel = "Optimizer step"
    else:
        ax.set_xlim(6157.9568, 6983.8832)
        ax.set_xticks([6200, 6500, 6800])
        xlabel = "Intrinsic time"
    ax.set_ylim(3.615,3.728)
    ax.set_yticks([3.63,3.67,3.71])
    ax.set_xlabel(xlabel, fontsize=14, labelpad=8)
    ax.set_ylabel("Validation loss", fontsize=13, labelpad=8)
    ax.tick_params(labelsize=12, width=.8, color="#80909D", length=3)
    ax.grid(axis="y", color="#E5EBF0", lw=.8)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    for side in ("left", "bottom"):
        ax.spines[side].set_color("#AAB8C3")
        ax.spines[side].set_linewidth(.8)
    ax.set_title("Different step counts" if kind == "step" else "Each pair nearly overlaps",
                 fontsize=13, loc="left", pad=17, color="#182B3A", weight="medium")
    if hero:
        order = ("wsd-lr", "811-lr", "wsd-batch", "811-batch")
        handles = [Line2D([0], [0], color=COLORS[k], lw=2.4, label=LABELS[k]) for k in order]
        fig.legend(handles=handles,ncol=2,frameon=False,loc="upper center",fontsize=11.5)
        ax.set_title("")
        fig.subplots_adjust(left=.12,right=.98,bottom=.16,top=.85)
    else:
        fig.subplots_adjust(left=.19,right=.97,bottom=.20,top=.85)
    fig.savefig(SITE / "dist/assets/images" / filename, format="svg", metadata={"Date":None})
    plt.close(fig)


if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("source",type=Path,help="Audited clock JSON, or original embedded-data HTML")
    args=parser.parse_args()
    raw=args.source.read_text()
    if args.source.suffix == ".html":
        raw=re.search(r'<script type="application/json" id="layer-observations">(.*?)</script>',raw,re.S).group(1)
    data=json.loads(raw)["observed"]
    plt.rcParams.update({"font.family":"DejaVu Sans","text.color":"#253746",
                         "axes.labelcolor":"#253746","xtick.color":"#607280","ytick.color":"#607280",
                         "svg.fonttype":"none","svg.hashsalt":"power-laws-clock-static"})
    render(data,"step","training-clock-step.svg")
    render(data,"intrinsic","training-clock-intrinsic.svg")
    render(data,"intrinsic","training-clock-static.svg",hero=True)
    render_article_clocks(data)
    print("Rendered the training-clock images and the two Figure 5 panels.")
