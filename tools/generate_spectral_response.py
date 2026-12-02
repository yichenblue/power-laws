"""Generate the blog's finite spectral-sum illustration.

Run from the enclosing research repository:
  ./.venv/bin/python output/sites/power-laws-standalone/tools/generate_spectral_response.py

The 32-band explorer uses the small-step spectral approximation. The eight-
direction example propagates a single injection with the finite-batch Gaussian
SGD multiplier. The two examples have independent parameters and spectra.
"""
from pathlib import Path
import json
from io import StringIO
import numpy as np

SITE = Path(__file__).resolve().parents[1]
N = 262144
BINS = 32
j = np.arange(1, N + 1, dtype=np.float64)
eigenvalues = j ** -0.8
target_squared = j ** -1.4
weights = {"forcing": eigenvalues * target_squared, "memory": eigenvalues ** 2}
weights = {name: w / w.sum() for name, w in weights.items()}
# 80 samples per decade; index 161 is exactly T=10 after prepending zero.
times = np.concatenate(([0.0], np.geomspace(0.1, 100.0, 241)))
edges = np.geomspace(eigenvalues.min(), 1.0, BINS + 1)
bin_index = np.clip(np.searchsorted(edges, eigenvalues, side="right") - 1, 0, BINS - 1)
# Each response has a hue family matching the loss decomposition.
# Luminance increases with log eigenvalue; dark mode lifts the same hues so
# small-eigenvalue curves remain readable. Opacity separately encodes time.
COLOR_ANCHORS = ['#285d87', '#47789d', '#6b93b0', '#92afc4', '#b6cbd9']
DARK_COLOR_ANCHORS = ['#517da3', '#7198b9', '#91b1ca', '#b1c9dc', '#d0e0eb']
anchor_offsets = np.linspace(0, 1, len(COLOR_ANCHORS))
def spectral_color(offset, anchors=COLOR_ANCHORS):
    anchor_rgb = np.array([[int(h[k:k+2], 16) for k in (1, 3, 5)] for h in anchors])
    rgb = np.array([np.interp(offset, anchor_offsets, anchor_rgb[:, channel]) for channel in range(3)])
    return '#' + ''.join(f'{int(np.floor(channel + .5)):02x}' for channel in rgb)
group_colors = [spectral_color((band + .5) / BINS) for band in range(BINS)]
# Include every anchor as a stop, so interpolation retains all slope changes.
color_offsets = sorted(set(np.linspace(0, 1, 65).tolist() + anchor_offsets.tolist()))
def palette(anchors):
    return {'bandColors': [spectral_color((b + .5) / BINS, anchors) for b in range(BINS)],
            'stops': [{'offset': t, 'color': spectral_color(t, anchors)} for t in color_offsets]}


color_scale = {'mapping': 'log10 eigenvalue', **palette(COLOR_ANCHORS),
               'dark': palette(DARK_COLOR_ANCHORS),
               'forcing': {**palette(['#914400', '#ac5610', '#ca732b', '#db9353', '#e7b381']),
                           'dark': palette(['#ac642e', '#c6793b', '#df9452', '#edab71', '#f6c79b'])}}
responses = {}
for name, weight in weights.items():
    band_values, totals, slopes = [], [], []
    for t in times:
        surviving = weight * np.exp(-2 * eigenvalues * t)
        bands = np.bincount(bin_index, weights=surviving, minlength=BINS)
        total = float(surviving.sum())
        band_values.append(bands.tolist())
        totals.append(total)
        slopes.append(float(np.dot(2 * t * eigenvalues, surviving) / total))
        assert abs(float(bands.sum()) - total) < 5e-13
    responses[name] = {"bands": band_values, "total": totals, "localExponent": slopes}
    assert abs(totals[0] - 1) < 1e-13
    assert all(np.diff(totals) < 0)
assert np.isfinite(np.array(responses['forcing']['bands'])).all()
assert np.isfinite(np.array(responses['memory']['bands'])).all()
# A readable intermediate range, without erasing the finite-width correction.
t10 = int(np.argmin(abs(times - 10)))
assert 1.49 < responses['forcing']['localExponent'][t10] < 1.51
assert .74 < responses['memory']['localExponent'][t10] < .77

# Normalize the eight indicated shares using λ₁=1. These rounded input labels
# determine relative eigenvalues; the step size and batch size are illustrative.
initial_percent = np.array([69.8, 19.0, 6.4, 2.7, 1.3, 0.5, 0.2, 0.1])
single_eigenvalues = np.sqrt(initial_percent / initial_percent[0])
eta, batch, max_lag = 0.15, 16, 20
step_sizes = eta * single_eigenvalues
amplitudes = step_sizes ** 2 / batch
retention = (1 - step_sizes) ** 2 + amplitudes
lags = np.arange(max_lag + 1)
contributions = (amplitudes / amplitudes.sum())[:, None] * retention[:, None] ** lags
single_total = contributions.sum(axis=0)
np.testing.assert_allclose(100 * contributions[:, 0], initial_percent, rtol=1e-14)
assert np.all((retention > 0) & (retention < 1))
assert np.all(np.diff(single_total) < 0)

payload = {
    "schema": 1,
    "model": {"directions": N, "lambdaExponent": .8, "thetaExponent": .7,
              "normalization": "Each family's weights sum to one at T=0.",
              "propagator": "exp(-2*lambda*T)", "approximation": "continuous-time / small-step",
              "not": "total SGD loss or accumulated memory", "bins": BINS},
    "times": times.tolist(), "eigenvalueEdges": edges.tolist(), "defaultIndex": t10,
    "responses": responses, "colorScale": color_scale,
    "singleInjection": {
        "eta": eta, "batch": batch, "maxLag": max_lag,
        "eigenvalues": single_eigenvalues.tolist(), "retention": retention.tolist(),
        "initialPercent": initial_percent.tolist(),
        "provenance": (
            "Theoretical reconstruction from the eight rounded initial percentages p_j. "
            "Relative eigenvalues satisfy lambda_j=sqrt(p_j/p_1), with lambda_1=1. "
            "The illustrative parameters eta=0.15 and B=16 determine attenuation via "
            "q_j=(1-eta*lambda_j)^2+(eta*lambda_j)^2/B. "
            "Each contribution a_j*q_j^lag uses the same denominator K(0)=sum_j a_j, "
            "where a_j=(eta*lambda_j)^2/B."
        ),
    },
}
# Sixteen significant digits keep numerical comparisons reproducible; values are
# finite exact sums up to floating-point error, not an integral approximation.
out = SITE / 'dist/assets/data/spectral-response.json'
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(payload, separators=(',', ':'), allow_nan=False) + '\n')

# Script-free / print fallback for the default single-injection view.
import os
import tempfile
os.environ.setdefault('MPLCONFIGDIR', str(Path(tempfile.gettempdir()) / 'power-laws-spectral-matplotlib'))
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.colors import to_rgb
from matplotlib.ticker import PercentFormatter

plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 12,
                     'svg.fonttype': 'none', 'svg.hashsalt': 'power-laws-spectral'})
fig, (left, right) = plt.subplots(1, 2, figsize=(10.4, 4),
                                  gridspec_kw={'width_ratios': [1, 1.4]})
fig.subplots_adjust(left=.07, right=.97, bottom=.17, top=.84, wspace=.32)
ink, muted = '#173b58', '#486174'
colors = np.linspace(to_rgb('#17548a'), to_rgb('#a7d9ef'), len(amplitudes))
positions = np.arange(len(amplitudes))

left.set_title(r'$a_j/K(0)$', loc='left', pad=14, fontsize=16, color=ink)
left.barh(positions, 100, color='#eff4f7', height=.44)
left.barh(positions, 100 * contributions[:, 0], color=colors, height=.44)
left.scatter(np.full(len(positions), -17), positions, marker='s', s=42,
             color=colors, clip_on=False)
for i, share in enumerate(contributions[:, 0]):
    left.text(-3.5, i, rf'$\hat{{u}}_{{{i+1}}}$', ha='right', va='center', color=ink)
    left.text(103, i, f'{100 * share:g}%', ha='left', va='center', color=ink)
left.set(xlim=(-21, 131), ylim=(len(positions) - .5, -.5))
left.axis('off')

right.set_title(r'$K(ℓ)/K(0)$', loc='left', pad=14, fontsize=16, color=ink)
# Fill bottom-up, placing the first (largest initial) mode at the top.
right.stackplot(lags, contributions[::-1], colors=colors[::-1], linewidth=0)
right.plot(lags, single_total, color=ink, lw=1.9)
right.scatter([max_lag], [single_total[-1]], color=ink, s=17, clip_on=False, zorder=3)
right.annotate(f'{100 * single_total[-1]:.1f}%', (max_lag, single_total[-1]),
               xytext=(-1, 7), textcoords='offset points', ha='right', color=ink)
right.set(xlim=(0, max_lag), ylim=(0, 1), xlabel='ℓ', xticks=range(0, max_lag + 1, 5),
          yticks=np.linspace(0, 1, 5))
right.yaxis.set_major_formatter(PercentFormatter(xmax=1, decimals=0))
right.spines[['top', 'right']].set_visible(False)
for side in ['left', 'bottom']:
    right.spines[side].set_color('#9aadb9')
right.tick_params(colors=muted, length=3)
right.xaxis.label.set_color(ink)
right.set_axisbelow(True)
right.grid(axis='y', color='#dce5eb', linewidth=.8)
image = SITE / 'dist/assets/images/spectral-response-static.svg'
svg = StringIO()
fig.savefig(svg, format='svg', facecolor='white', metadata={'Date': None})
image.write_text('\n'.join(line.rstrip() for line in svg.getvalue().splitlines()) + '\n')
plt.close(fig)
print(f'Wrote {out}; {out.stat().st_size:,} bytes')
print(f'Wrote {image}')
print(f'K({max_lag}) / K(0) = {single_total[-1]:.12g}')
print('T=10: normalized F, K =', responses['forcing']['total'][t10],responses['memory']['total'][t10])
print('T=10: local exponents =', responses['forcing']['localExponent'][t10],responses['memory']['localExponent'][t10])

print('Eigenvalue group boundaries:', edges.tolist())
print('Maximum group-sum discrepancy:', max(abs(sum(row)-total) for family in responses.values() for row,total in zip(family['bands'],family['total'])))
