"""Draw the article's static numerical panels with shared axes and theme colors."""
from math import log10
from xml.etree import ElementTree as ET


def render_panel(output, *, size, margins, xlim, ylim, xticks, yticks,
                 reference, series, log_y=False):
    """Draw each (xs, ys, light, dark, width, dashed) line on the supplied axes."""
    width, height = size
    left, right_margin, top, bottom_margin = margins
    right, bottom = width - right_margin, height - bottom_margin
    ymin, ymax = (map(log10, ylim) if log_y else ylim)

    def x(value):
        return left + (value - xlim[0]) / (xlim[1] - xlim[0]) * (right - left)

    def y(value):
        coordinate = log10(value) if log_y else value
        return bottom - (coordinate - ymin) / (ymax - ymin) * (bottom - top)

    svg = ET.Element("svg", xmlns="http://www.w3.org/2000/svg",
                     viewBox=f"0 0 {width} {height}", width=str(width), height=str(height))
    ET.SubElement(svg, "style").text = """
svg { --muted:#607280; --rule:#dce4eb; }
@media (prefers-color-scheme:dark) { svg { --muted:#aebfcc; --rule:#405565; } }
text { font:12px system-ui,sans-serif; font-variant-numeric:tabular-nums; fill:var(--muted); }
path { fill:none; }
.grid { stroke:var(--rule); }
.axis,.reference { stroke:var(--muted); }
.axis { opacity:.7; }
.reference { stroke-dasharray:2 4; }
.curve { stroke:var(--light); stroke-linejoin:round; stroke-linecap:round; }
@media (prefers-color-scheme:dark) { .curve { stroke:var(--dark); } }
"""
    def path(parent, css_class, commands, **attributes):
        return ET.SubElement(parent, "path", {"class": css_class, "d": commands, **attributes})

    def label(px, py, anchor, value):
        ET.SubElement(svg, "text", {"x": f"{px:.2f}", "y": f"{py:.2f}",
                                    "text-anchor": anchor}).text = str(value)

    for value, text in yticks:
        py = y(value)
        path(svg, "grid", f"M{left} {py:.2f}H{right}")
        label(left - 5, py + 4, "end", text)
    path(svg, "axis", f"M{left} {top}V{bottom}H{right}")
    for value, text in xticks:
        px = x(value)
        path(svg, "axis", f"M{px:.2f} {bottom}v4")
        label(px, bottom + 18, "middle", text)
    path(svg, "reference", f"M{x(reference):.2f} {top}V{bottom}")
    # Keep each saved sample; rounding changes only its position within one hundredth of a pixel.
    for xs, ys, light, dark, stroke_width, dashed in series:
        coords = (f"{x(vx):.2f},{y(vy):.2f}" for vx, vy in zip(xs, ys, strict=True))
        attributes = {"style": f"--light:{light};--dark:{dark}", "stroke-width": str(stroke_width)}
        if dashed:
            attributes["stroke-dasharray"] = "5 4"
        path(svg, "curve", "M" + " ".join(coords), **attributes)
    ET.indent(svg, space="  ")
    output.write_text(ET.tostring(svg, encoding="unicode") + "\n", encoding="utf-8")
