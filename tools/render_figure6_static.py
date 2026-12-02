"""Render Figure 6's three plots from the verified 300M export, without refitting."""
import json
from math import ceil, floor, log10
from pathlib import Path

from static_loss_panels import render_panel


SITE = Path(__file__).resolve().parents[1]
PANELS = {
    # Point column, light and dark colors, stroke width, dashed.
    "fit": [(3, "#ed9958", "#e9893d", 2.2, False), (4, "#ab510a", "#ffc78e", 1.9, True)],
    "wsd": [(3, "#78a9cf", "#5291ba", 2.2, False), (4, "#215f96", "#80bced", 1.9, True)],
    "profile": [(1, "#ab510a", "#ffc78e", 2.2, False), (2, "#8db9d8", "#bdddf3", 3.6, False),
                (3, "#2166ac", "#5e9fd2", 2.2, False)],
}


def linear_ticks(bounds, count, minimum_precision=0):
    low, high = bounds
    target = (high - low) / count
    scale = 10 ** floor(log10(target))
    step = min((base * scale for base in (1, 2, 2.5, 5, 10)), key=lambda v: abs(v - target))
    precision = max(minimum_precision, len(f"{step:g}".partition(".")[2]))
    return [(i * step, f"{i * step:.{precision}f}")
            for i in range(ceil(low / step - 1e-9), floor(high / step + 1e-9) + 1)]


def main():
    data = json.loads((SITE / "dist/assets/data/figure6-prediction.json").read_text())
    for name, styles in PANELS.items():
        profile = name == "profile"
        points = data["sensitivity" if profile else name]["points"]
        xs = [point[0] for point in points]
        curves = [(xs, [point[col] for point in points], *style) for col, *style in styles]
        low = min(min(ys) for _, ys, *_ in curves)
        high = max(max(ys) for _, ys, *_ in curves)
        if profile:
            low, high = log10(low), log10(high)
        pad = max((high - low) * .07, 1e-5)
        bounds = low - pad, high + pad
        if profile:
            bounds = tuple(10 ** limit for limit in bounds)
            yticks = [(v, str(v)) for v in (1, 2, 5, 10, 20, 50, 100) if bounds[0] <= v <= bounds[1]]
            xticks = [(v, str(v)) for v in (0.6, 1, 1.4, 1.6)]
        else:
            yticks = linear_ticks(bounds, 4, minimum_precision=2)
            xticks = linear_ticks(data["viewT"], 3)
        render_panel(SITE / f"dist/assets/images/figure6-{name}.svg",
                     size=(248, 168), margins=(30 if profile else 40, 13, 5, 22),
                     xlim=(xs[0], xs[-1]) if profile else data["viewT"], ylim=bounds,
                     xticks=xticks, yticks=yticks, reference=1 if profile else data["forkT"],
                     series=curves, log_y=profile)


if __name__ == "__main__":
    main()
