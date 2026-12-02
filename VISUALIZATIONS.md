# Interactive figures

## Seven-parameter surrogate explorer

The explorer starts from the saved 2026-12-01 fit to the longest h3 8-1-1
trajectory of the 124M OpenWebText multi-checkpoint plain-SGD experiment.
The original fit and its seven-parameter comparison are bundled in
`source/data/surrogate-defaults/`, with source paths, hashes, and physical
settings in `provenance.json`. The exporter verifies both snapshots and copies
the selected parameters exactly; it performs no fitting or amplitude rescaling.
This is an independent fit to h3, not a joint fit to all four checkpoints.

The initial vector `(L_inf, A_F, q_F, A_0, A_1, c_K, q_K)` is
`(2.820647008200927, 23.65243710875225, 0.34106322871900285,
0, 349.6690027367619, 9.252953305557229, 0.9215687532924511)`.
A_0 was fixed to zero while the other six parameters were fitted to 9,919 raw
validation measurements over intrinsic time 13,292.4–133,555.6; memory retains
the complete history from zero. The CE RMSE is 0.0010551207139116413, versus
0.0010432486323576774 for the seven-parameter free fit (about 1.14% higher).
The free fit has A_0=3.097853984322347: it did not estimate A_0 near zero.
The article therefore states that setting A_0=0 preserves nearly the same fit
quality, rather than claiming that free fitting found a negligible coefficient.
A_0 remains adjustable in the explorer. A_1 is a direct source amplitude and
is not multiplied by A_F.

Slider ranges are exploratory, not fit constraints or confidence intervals.
Every exact fitted value is included in the slider grid. The loss floor spans
2.65–2.95 and the forcing exponent 0.15–0.6 on linear scales. Forcing amplitude
spans 21–26 and kernel scale 0.75–75 on log scales. The source amplitudes use
log1p mappings, with (upper bound, knee) pairs (30, 1) and (1,500, 50) for A_0
and A_1. The tail exponent spans 0.4–1.6, with half the track assigned to
0.9–1.1; its mark at 1 sets the exponent exactly.

The independent exploration uses four ideal schedules with fixed batch size 16
and 1,586,880 updates (6,499,860,480 tokens at sequence length 256).
Base LR starts at the experiment's 0.1 and is adjustable over 0.01–0.1.
Scaling it changes both intrinsic time and eta/B injection; the decay endpoint
remains 10% of base LR. There is no warmup.

- Constant: LR remains 0.1.
- 8-1-1: relative LR is 1 for 80%, 1/sqrt(10) for 10%, and 0.1 for 10%.
- WSD: LR is constant for 80%, then decreases linearly to 0.01.
- Cosine: LR is `0.01 + 0.09*(1+cos(pi*t/H))/2`, with `H=1586880`.

These are surrogate calculations under ideal schedules, not replays of the
recorded balanced-integer experimental path or new experimental measurements.
Every schedule uses its exact clock `T(t)=integral_0^t eta(s) ds` and injection
density `eta(t(T))/B`.
The default comparison overlays 8-1-1 (solid), WSD (dashed) and cosine (dotted) in both panels on a shared optimizer-step grid. The three evaluations share all seven parameters and base LR. A single cursor reports the selected component and actual learning rate for each schedule.
The complete pre-decay history is retained. Switching schedules preserves all
seven current parameters and base LR. In the individual schedule views, after a fitted-parameter change, a dotted
reference uses the initial seven parameters under the current base LR and selected
schedule. Reset restores both the exact fit and base LR 0.1, while keeping the
selected schedule.

`surrogate-parameter-model.js` integrates over geometric source/memory-age
partitions and schedule discontinuities. The exporter uses the same module to
produce default reference curves. Three views show total loss (the default), forcing
`F = L_inf + A_F*(1+T)^(-q_F)`, and accumulated memory `M`, with `L = F + M`.
The model returns forcing above the floor. The figure adds the floor to both
current and reference forcing. Switching views preserves the parameters, base LR,
schedule and pinned step. Each view fits its logarithmic axis to its visible samples
and, in individual schedule views, the same component from the initial h3 fit. The total and forcing axes reserve
space for both extremes of the loss-floor and forcing-amplitude sliders, so
adjusting either or both preserves their ticks at any setting of the other controls. A pinned readout gives
the current value and its difference from that reference. The learning-rate trace
shares the linear optimizer-step axis (1,000–1,586,880) and uses a fixed 0–0.1 range. Both schedule and integral caches include base LR. All calculations are
shared by the bilingual blog and independent preview pages.

Re-export or verify from the enclosing research repository root:

```sh
./.venv/bin/python output/sites/power-laws-standalone/tools/export_surrogate_parameters.py --check
```

## Curvature and gradient updates

`dist/assets/js/curvature-landscape.js` evaluates exact full-gradient updates for
the quadratic loss `(4 x² + 0.5 y²)/2`, with learning rate `0.02`. The two
trajectories start separately at `(1,0)` and `(0,1)`: their directional parameter
errors after step `n` are `0.92ⁿ` and `0.99ⁿ`. The control spans 0–60 updates and
starts paused at update 20. This is a theoretical illustration without SGD noise.

The shared 2D axes and rotatable 3D surface show the same trajectories. Bright,
thick paths follow the quadratic sections from the initial to the current
parameter; every historical iterate has a borderless colored marker. Dense
steps therefore merge into the colored path instead of obscuring it with dark
outlines. Open circles mark the starting points and larger filled dots mark the
current iterates. The remaining section curves stay faint.

Screen-space quaternion rotation has no pitch limits, and leaves the numerical
state and 2D panel unchanged. A fixed center and bounding sphere keep the surface
inside the plot at every orientation. Playback, pause, replay, keyboard step
selection and view reset are native controls. Reduced-motion preference replaces
playback with single-step advancement. English and Chinese labels share one
implementation, article colors follow the system theme, and the original static
illustration remains the no-JavaScript and print fallback.

## Training clocks

`dist/assets/data/training-clock.json` preserves the observed and surrogate arrays
from the previously published GIF. Each observed point contains optimizer step,
intrinsic time, and validation loss. The only change between the first two stages
is the horizontal display coordinate; neither loss nor the paired curves is
adjusted to make them coincide.

- Source: the authors' 300M plain-SGD OpenWebText comparison, 6.5B tokens.
- Shared checkpoint: optimizer update 1,269,536; intrinsic time 6,347.68.
- The original display smoothing is retained: boundary-normalized Hann windows
  of 9 points for observations and 21 for surrogate curves, applied separately
  to the shared prefix and branch tails, with endpoints preserved. The source
  metadata records point selection and hashes.
- Surrogate: the saved seven-parameter 8-1-1 fit, including freely fitted
  `q_K = 0.9890456795873844`; all parameters are frozen for WSD prediction.
  Figure 6 uses a separate fixed-`q_K=1` comparison and reports its RMSE.
  No new fit or experiment was
  performed for the animation.
- Original renderer/data loader:
  `iclr2027/experiments/experiments/nanogpt_local/plot_e2e_sgd_b16_free_q_figure1_panels_300m_v001.py`
  in the enclosing research repository.

The SVG interaction starts paused at the intrinsic-time comparison. Stage
selection changes the view and pauses playback. Replay starts from optimizer
step and ends after the categorical layers unfold; depth encodes curve type,
not another measured variable. Reduced-motion preference replaces animated
transitions with direct stage changes. Hover/keyboard inspection identifies
nearest plotted points rather than inventing interpolated measurements.

Figure 5 compares the optimizer-step and intrinsic-time axes side by side.
Both static panels use the same observations as the
opening animation. The shared prefix is drawn once per panel; each branch
ends at the last observation for its own run.
Reproduce the clock assets from the enclosing research repository:

```sh
./.venv/bin/python output/sites/power-laws-standalone/tools/render_clock_static.py output/sites/power-laws-standalone/dist/assets/data/training-clock.json
```

## Figure 6: fixed-exponent fit, frozen prediction, and sensitivity

`dist/assets/data/figure6-prediction.json` pairs the 300M fixed-batch 8-1-1
and WSD validation records with the surrogate values from the paper. The first
two panels display the original common intrinsic-time window and preserve the
paper's display smoothing. Their model curves both use the same six fitted
parameters and fixed memory exponent of one. RMSE is computed on unsmoothed
losses over the full 8-1-1 fit or the full post-fork WSD tail, including the
checkpoint. These scoring windows extend beyond the displayed comparison.

The sensitivity panel shows the 8-1-1 fit and the two WSD transfers. Each error
is the mean Huber loss on post-fork log cross-entropy residuals. Each series
is divided by its own minimum on the original 49-point scan (0.4–1.6). The
plot shows the paper's 0.5–1.6 window. The exporter verifies both RMSE values
against the saved results and records hashes of its inputs.

The three panels are pre-rendered SVGs. Reproduce the numeric export check
and render the panels from the enclosing research workspace:

```sh
./.venv/bin/python output/sites/power-laws-standalone/tools/figure6_export.py . --verify
./.venv/bin/python output/sites/power-laws-standalone/tools/render_figure6_static.py
```

## ImageNet-32 loss fit and raw-pixel spectrum

`dist/assets/data/imagenet-evidence.json` pairs the paper's accepted ImageNet-32
8-1-1 surrogate fit with the independently computed raw-pixel covariance
spectrum. The accepted fit is `surrogate_fit_last90_prefix3193_relaxed_caps_a1_100x`,
with qF=0.532637584 and qK=1.439739133. It is identified by the current paper's
`appendix_vision_experiments.tex`, the image-classification source manifest in the
public-code release, and the matching paper figure checksum. The earlier
full-window fit with qK=1.14597 is not used in this visualization.

All 10,000 unsmoothed observations and saved predictions remain in the JSON.
They measure cross-entropy on a fixed, class-balanced probe of 5,000 validation
images, not the full 50,000-image validation set. The model is a CIFAR-stem
ResNet-18 with GroupNorm, trained from scratch using plain SGD. The epoch
coordinate is optimizer update / 10,009; the fitted surrogate uses the recorded
cumulative learning-rate clock. Rate drops occur at epochs 40 and 45 of a
50-epoch run. The figure defaults to the paper's 35–50 epoch display interval,
with a full-training view available; displaying another range never refits.

The accepted calibration mask selects 5,470 observations: it excludes the first
1,000, chooses 3,193 equally spaced ranks from the retained shared prefix, and
keeps all 2,277 post-fork 8-1-1 points. The first fitted update is 52,688, about
epoch 5.264. The complete schedule history from step zero is still included in
the integral. Both masks are exported and verified against the fitting contract.
Calibration RMSE is 0.0266795; post-fork 8-1-1 RMSE is 0.00651862. The paper's
frozen WSD prediction has post-fork RMSE 0.0203282; no WSD data enter the fit.
The left chart displays only the 8-1-1 curve and fit.

The right chart retains all 3,072 eigenvalues of centered raw RGB pixels / 255,
computed from 16,000 class-balanced, unaugmented training images with 1/N
covariance normalization. Values are divided by the largest eigenvalue for
plotting. The original, preset rank-16–256 OLS fit gives p=1.31801579; the
spectral model's squared-eigenvalue weighting converts it to
qK(spec)=2−1/p=1.24128375. The spectrum is unchanged by the loss-fit update.
The article distinguishes this input statistic from the network's effective
kernel rather than claiming the two exponents are identical.

Regenerate the data from the enclosing research repository:

```sh
./.venv/bin/python output/sites/power-laws-standalone/tools/export_imagenet_evidence.py
```

The exporter requires saved experiment outputs and provenance, but does not
train or refit a model. The standalone page includes all plotted numbers and
source hashes, so viewing and interacting require no research environment.

## Memory-exponent scans across three 124M datasets

`dist/assets/data/qk-profiles-124m.json` packages the audited OpenWebText,
FineWeb sample-10BT, and peS2o V2 s2orc full-text scans. Each experiment uses a
124M nanoGPT model, plain SGD, and approximately 2.5B tokens per trajectory.
There is one matched initialization seed; validation observations are specific
to each dataset. The bundled input is three complete `profile.csv` snapshots,
named `owt.csv`, `fineweb.csv`, and `pes2o.csv`, plus `provenance.json` in
`source/data/qk-profiles/`. It records source hashes, parameter bounds, the
original free-fit estimates, scan minima, and independent numerical checks.
The three CSV files retain the original 49-point scan. `near-one-fit.json` adds
48 fixed-exponent 8-1-1 fits per dataset. The `fit_scan` object in the shipped
JSON contains the combined grid used by both display ranges.

The 97 fixed values of `q_K` range from 0.4 to 1.6. The grid spacing is 0.005
from 0.85 to 1.15 and 0.025 elsewhere.
At each value, six nuisance parameters are fitted only to the original
9,919-point 8-1-1 fitting window, minimizing Huber loss of log validation-CE
residuals with threshold 0.001 and equal observation weights. The complete
schedule history from `T=0` is retained. The original WSD transfer metrics
remain in the bundled CSV and JSON for provenance, but the interface displays
only the 8-1-1 curve. WSD observations do not participate in fitting or candidate
selection.

The displayed errors evaluate the 8-1-1 post-fork tail, including its checkpoint:
4,130 evaluations per dataset.
Each curve is divided by its own minimum mean Huber loss over all 97 computed
exponents. Raw errors and the full-window fitting objective remain available in
the bundled inputs; no smoothing or new optimization occurs during export.
The orange tail-error minima are 1.020, 0.935, and 0.985 for OpenWebText, FineWeb,
and peS2o respectively. They need not equal the full-window fitting minima,
which are 1.015, 0.950, and 0.995.
These grid profiles also remain distinct from the article's original
seven-parameter free-fit table, whose three 124M results selected starts by
log-residual sum of squares after Huber optimization.

`dist/assets/js/qk-profile.js` and `dist/assets/css/qk-profile.css` render three
aligned panels, each containing one orange 8-1-1 curve, with a shared static
legend and common logarithmic error scale.
`Full range` shows 0.4–1.6; `Near one` shows 0.85–1.15 and adjusts the shared
vertical display range. Zoom never recalculates any curve's normalization.
There are no series-selection buttons. Pointer hover, tap/click, or arrow keys
inspect the nearest computed exponent simultaneously
in all three datasets; click pins or unpins a point, and Escape clears it.
The default has no cursor or numerical overlay. There is no slider or playback.
English and Chinese use the same data and interaction, with system-theme colors.

The displayed minima describe a bounded, finite-window surrogate comparison
rather than an independently measured physical kernel exponent.
The independent audit checks all 291 selected fits against the original FFT
objective and recomputes the reported metrics. The JSON records the largest
relative objective discrepancy.

Reproduce the export from its bundled inputs, from the enclosing repository root:

```sh
./.venv/bin/python output/sites/power-laws-standalone/tools/generate_qk_profiles.py
./.venv/bin/python output/sites/power-laws-standalone/tools/generate_qk_profiles.py --verify
```

Refreshing the bundled inputs additionally requires the completed research
analysis directory and its source identities:

```sh
./.venv/bin/python output/sites/power-laws-standalone/tools/generate_qk_profiles.py --refresh-inputs output/analysis/qk-profile-124m-three-datasets-20261129 --refresh-near-one output/analysis/qk-profile-124m-near-one-20261201
```

The exporter validates the frozen CSV hashes, shared grid, metric populations,
minima, selected-fit convergence, and audit provenance before writing the JSON.
It reproduces the visualization payload, not the original optimization or audit.

## Token rank-frequency curves in the training corpora

`dist/assets/data/corpus-zipf.json` contains exact GPT-2 token counts from the
complete frozen OpenWebText, FineWeb sample-10BT, and peS2o V2 s2orc training
streams used for the 124M experiments. Each stream contains 2,500,000,256 token
positions. These are the experiment's frozen training corpora, not the full
public datasets or the sequence of contexts sampled by the training tape.
End-of-text token ID 50256 is included in the counts and denominator.

`source/data/corpus-zipf/{owt,fineweb,pes2o}.npz` stores the complete 50,257-entry
token-ID count vectors. `provenance.json` records source revisions, corpus and
count-file SHA256 hashes, and count-total checks. The complete input byte streams
were hashed during counting and matched their frozen identities. The observed
type counts are 50,138, 50,068, and 49,949 respectively; zero-count types are
omitted from the logarithmic plot. Frequencies are counts divided by the complete
stream length, sorted by descending count with token ID breaking ties.

`dist/assets/js/corpus-zipf.js` and `dist/assets/css/corpus-zipf.css` render three
panels with shared log–log axes and a static legend. The dashed reference is
`p(r)=1/(H_V*r)`, with `H_V=sum(1/j, j=1..V)` and `V=50257`; its normalization
does not depend on the observed curve. No Zipf exponent is fitted, and these
token frequencies do not identify the surrogate memory exponent.

Hovering, tapping/clicking, or using Left/Right inspects the same integer rank
across all three corpora. A click pins or unpins the rank; Escape or the clear
button resets it. Home/End select the first/last rank, and Shift+Arrow moves by
approximately 10% of the current rank. Narrow screens allow horizontal scrolling.
The plot has no zoom, slider, or playback. The drawn path samples ranks according
to screen resolution, while readouts use the exact count at every integer rank;
no frequency smoothing or interpolation is used for the values.

Rebuild or verify the JSON from the bundled counts, without rereading the large
training streams:

```sh
./.venv/bin/python output/sites/power-laws-standalone/tools/generate_corpus_zipf.py
./.venv/bin/python output/sites/power-laws-standalone/tools/generate_corpus_zipf.py --verify
```

`--refresh` additionally recounts and verifies the original frozen local training
bins; it does not download data or run training.

## Multi-checkpoint 8-1-1 decay

`dist/assets/data/checkpoint-decay.json` contains the authors’ 124M nanoGPT
OpenWebText experiment, plain SGD with learning rate 0.1 and batch size 16.
Four decay branches fork from one shared training trajectory near 0.65, 1.30,
2.60, and 5.20B tokens. The source run is
`nanogpt124m-e2e-sgd-horizon-transfer-6p5b-v001`, attempt `a002`, under
`iclr2027/experiments/experiments/generated/` in the enclosing repository.
The bundled input snapshot lives in `source/data/checkpoint-decay/`; configuration,
metric, initialization, and parent-checkpoint hashes accompany the export.

All 34,516 exported observations retain their raw validation cross-entropy on
1,024 contexts. There is no loss smoothing, fitting, or fabricated continuation.
Shared checkpoint evaluations agree exactly; duplicate trunk-boundary rows are
merged, and each branch retains its checkpoint anchor. The browser reduces only
the drawn path, keeping the first, last, minimum, and maximum observation in each
pixel column; point readings still use the complete measurement arrays.

The nominal 8:1:1 schedule targets LR levels 0.1, 0.1/sqrt(10), and 0.01.
The lower panel shows segment means of the executed LR arrays, averaging their
integer-rounding fluctuations; the export retains each segment’s exact range.
Decay durations vary with the training horizon, so this is not an isolated
causal comparison of decay start time. This single-initialization experiment
provides no independent-seed uncertainty estimate. The constant-LR trunk stops
at the last fork and is never extrapolated beyond it.

The overview starts at 0.4B tokens. Buttons and directly selectable checkpoint
markers zoom to a branch, aligning loss and LR on the same token axis. Dotted
lines connect the two LR drops across panels. The slider and pointer inspection
snap to measured observations; optional replay starts paused, and stops offscreen.
Reduced-motion preference hides playback and retains the slider. English and
Chinese share native HTML/SVG, article typography, and system-driven colors in
`dist/assets/js/checkpoint-decay.js` and `dist/assets/css/checkpoint-decay.css`.
A theme-aware static SVG is used without JavaScript, on data failure, and in print.

Reproduce from the bundled snapshot, from the enclosing repository root:

```sh
./.venv/bin/python output/sites/power-laws-standalone/tools/generate_checkpoint_decay.py
./.venv/bin/python output/sites/power-laws-standalone/tools/generate_checkpoint_decay.py --verify
./.venv/bin/python output/sites/power-laws-standalone/tools/render_checkpoint_decay.py
```

## Spectral weights

This is a theoretical illustration in the small-step/continuous-time
approximation, not a new SGD experiment. It specializes to diagonal fixed
features (`W=I`) with zero initial output weights:

```
N = 262144
lambda_j = j^(-0.8)
theta_j = j^(-0.7)
w_F,j = lambda_j * theta_j^2 = j^(-2.2)
w_K,j = lambda_j^2 = j^(-1.6)
E_a(T) = sum_j w_a,j exp(-2 lambda_j T) / sum_j w_a,j
```

The memory curve describes the normalized response to one injection. It is not
the accumulated memory term or the total SGD loss. Normalizing each family to
one at time zero makes the difference in decay shapes visible without implying
that the two physical amplitudes agree.

`tools/generate_spectral_response.py` computes the finite sums, 32 logarithmic
eigenvalue bands, and 242 time samples (zero plus 241 logarithmic samples from
0.1 to 100). Finite-width corrections are retained. It verifies normalization,
monotonicity, finiteness, agreement between the bands and the total, and local
exponents. At time 10, the local exponents are approximately 1.500 and 0.754.

The figure shows 32 groups and their sum for one selected response.
The time slider reveals the curves in full color up to the selected time;
future portions retain the same hues at 20% opacity, matching the contrast
between initial and remaining weights on the left. The mask covers the
component curves and their sum, leaving the current-time markers clear.
It changes neither path geometry nor response values.
All directions are included; no representative modes replace the exact group
sums. Forcing uses orange and single-injection memory uses blue. Within each
family, increasing log eigenvalue moves from darker to lighter shades across
the bars, component curves, colorbar and composition strip. The thick sum,
marker and legend key use the same response color as the surrogate explorer.
The JSON stores 32 band colors and 65 gradient stops for each family and theme.
The static fallback shows memory in the light theme.

The composition strip shows each group's fraction of the response remaining
at the selected time. Selecting a group highlights its curve and shows its
contribution plus the other 31 groups. The separately reported total and group
contributions are percentages of the initial total. The forcing/memory switch
selects which response is decomposed; there is no separate comparison view.

The slider selects a computed time sample. Switching between weight families
interpolates normalized weights over a short visual transition, so bars,
component curves, the strip and the sum remain consistent. Each group sums
multiple exponential contributions. The continuous color scale identifies
eigenvalue bands in either response.

Reproduce the JSON and static SVG from the enclosing research repository:

```sh
./.venv/bin/python output/sites/power-laws-standalone/tools/generate_spectral_response.py
```

The following Forcing / Memory / Loss experiment uses exponential target
coefficient decay instead of this illustration's power-law target. Its linked
views explain how repeated sampling effects accumulate into loss.

## Forcing, single-injection response, and SGD loss

`dist/assets/data/rapid-target-response.json` retains the original clean-label
Gaussian linear-regression experiment: width 524288, `eta=0.05`, batch size 16,
`lambda_j=j^(-0.8)`, and `theta_j²` proportional to `exp(-j)`, normalized so
`R_0=1`. Label-noise variance is zero. The computed curves use the exact
finite-step expected-risk recurrence, including the diagonal finite-batch
correction:

```
a_j = 1 - 2 eta lambda_j + eta² (1+1/B) lambda_j²
F_t = sum_j lambda_j theta_j² a_j^t
h_l = (eta²/B) sum_j lambda_j² a_j^l
M_t = sum_{s=0}^{t-1} h_{t-1-s} R_s
R_t = F_t + M_t
```

The forcing, single-injection response, and loss panels use three equal columns
in one row. Each of the first two panels always shows its response together
with the corresponding cumulative weighted spectral mass below inverse time.
Each response/mass pair shares normalization by its initial total weight; the
kernel's vertical scale therefore cannot be added to forcing. The right loss
panel uses a common risk scale for `R`, `F`, and accumulated `M`. Visible legends
identify both weighted masses, and the comparison is never hidden behind a
toggle. A narrow screen scrolls the plot row horizontally inside the figure.

Within the right panel, total risk is drawn above the thinner, lower-contrast
components. Small open circles retain the same observed samples and positions;
a single time cursor and the larger current-risk marker establish the reading
order. This styling is scoped to the Loss panel and does not alter either
response/weighted-mass pair or any numerical data.

Observed points are the arithmetic mean of the 20 existing sampled-SGD runs
(seeds 31501–31520), not a new experiment or a curve fitted to the recurrence.
The original static PNGs used the median; the JSON retains both statistics and
the per-time quartiles, with source hashes and the distinction recorded.

The logarithmic time slider and early/crossover/tail shortcuts select computed
samples. The crossover is the first computed time at which `M>=F` (`T=7`).
Optional historical contributions group source updates into up to 16 intervals.
Each bar represents the total contribution of its interval, not a density, and
all bars sum to the selected `M`. Update index `s=0` completes at intrinsic time
`eta`, so its response at update `t` has elapsed time `(t-1)*eta`. More generally,
the plotted completion time `(s+1)*eta` and response lag `(t-1-s)*eta` sum to
the current `T`. Pointer and keyboard selection link an interval to the
corresponding lag range in the single-injection panel.

`tools/generate_rapid_target_response.py` exports the data and
`dist/assets/data/rapid-target-response-verification.json`. It retains fast modes
and compresses the kernel's high-index modes with moment-matched atoms. Direct
full-spectrum kernel comparisons, a doubled-resolution solve, an independent
full-width second-moment recurrence, and additive-history checks verify that
this numerical approximation preserves the stated recurrence. Verification
errors and source provenance are recorded in both exports.

The bilingual component uses `dist/assets/js/rapid-target.js` and
`dist/assets/css/rapid-target.css`, shares the article's system theme and control
styles, and retains the three original images as the no-JavaScript/data-failure
and print fallback. Reproduce data from the enclosing research repository:

```sh
./.venv/bin/python output/sites/power-laws-standalone/tools/generate_rapid_target_response.py
```


## Phase explorer

The clickable 3+3(+2) map illustrates an idealized positive Volterra surrogate,
not measured LLM curves or the full finite-width random-feature dynamics.
Its default view displays the full feedback solution and its two contributions:

```
F(T) = (1+T)^(-q_F)
M(T) = (1/4) integral_0^T k(T-u) [R(u)+1] / (1+u)^2 du
R(T) = F(T) + M(T)
```

All regions share F(0)=k(0)=1, gamma=1/4, label-noise variance 1, and the
injection envelope (1+u)^(-2). No phase-specific normalization is applied.
For LM, IM, and the illustrative LLM-boundary point,
k(v)=(1+v)^(-q_K). FB uses exp(-v/10^6), a nearly constant response over the
displayed interval. Finite-width loss floors and feature-distortion transients
are omitted. This is the original illustrative model, not the later
finite-width comparison used in separate drafts.

Representative points support comparisons with one coordinate fixed. The LM
row holds q_K=0.65; the IM row holds q_K=1.45. LM1, LLM, and IM1 share q_F=0.35;
LM3, IM3, and FB2 share q_F=1.85; LM2 and FB1 share q_F=0.85. IM2 uses q_F=1.2.
LM2 and IM2 lie on opposite sides of q_F=1, so each is compared with its
horizontal neighbors instead of forming a fixed-q_F pair.
The shipped JSON preserves all 321 time samples, from 0.1 to 10^4.
`tools/generate_phase_explorer.py`
contains the complete causal product-integration solver and reproduces these
numeric values exactly; no external draft or parent-module import is needed.
Kernel moments are integrated analytically and the final endpoint is implicit.
The maximum discrete feedback row mass is below 0.251.

The single-response view displays F and k, not accumulated M. The time-integral
view displays their individual integrals, not the solution of the feedback
problem. The tabs keep these different objects separate. The map, curve styles,
and axes stay consistent when switching regions. Region changes use a brief
visual interpolation; reduced-motion preference switches directly. The chart
starts without a time cursor, slider, or numerical ledger. Hovering or tapping
the plot shows a compact readout for the nearest supplied time sample; arrow
keys and Home/End provide the same inspection with screen-reader announcements.
Leaving the plot, pressing Escape, or changing the phase/view hides the readout.
Inspection settles any active transition, so values always come from the selected
phase's original samples rather than intermediate animation values.

The map uses `phase-map-paper.svg`, converted directly from the paper's
`response_phase_map.pdf` (TikZ source in `iclr2027/files/introduction.tex`).
Its original region colors, outlined glyphs, boundaries, and 160.48:120.88 aspect
ratio are preserved. The interactive dark-theme variant, `phase-map-paper-dark.svg`,
removes the full-canvas white rectangle and lightens only exterior labels and
arrowheads. Interior label styles, colored regions, and dividing lines stay unchanged.
CSS selects the variant from the article's system-driven theme without resetting
the selected phase or time. Transparent
SVG polygons match the paper's coordinates and add pointer/keyboard selection;
a white point with a dark outline marks the selected curve's actual qF/qK pair,
with thin dashed projections to the axes. The LM1 and IM1 labels are moved
slightly to avoid covering the points, retaining the original outlined glyphs.
FB has no qK coordinate: its marker is positioned horizontally by qF within the
categorical strip, with only a short vertical guide inside that strip. The
static fallback keeps the original paper layout. Marker coordinates and curve
parameters are read from the same payload; the browser does not refit the curves.

The component is native HTML/SVG with local JS/CSS/JSON and no additional
runtime dependency. It follows the article's fonts, 780px measure and system
theme. Keyboard and touch controls have the same selections as pointer input.
A static SVG remains available without JavaScript, on data-load failure, and
in print. The original paper maps and model definition remain in an adjacent
optional disclosure.

Reproduce or verify from the enclosing research repository:

```sh
./.venv/bin/python output/sites/power-laws-standalone/tools/generate_phase_explorer.py
./.venv/bin/python output/sites/power-laws-standalone/tools/generate_phase_explorer.py --verify
```

## Schedule preservation explorer

`dist/assets/js/schedule-law-model.js` evaluates normalized tail illustrations
for the preserve/change/destroy map. These are asymptotic examples, not observed
SGD losses or a finite-time Volterra solve. With `a=0.35` and `T>=1`, the model is

```
clean(T) = T^(-q0)
J(theta,T) = integral_1^T u^(-theta) du
LM gap(T) = a T^(-qK) [1 + qK J(theta,T)]
IM gap(T) = (a/2) [T^(-theta) + T^(-qK)]
total(T) = clean(T) + gap(T)
```

The three quantities represent `R0-Rapp`, `Rsigma-R0`, and `Rsigma-Rapp`.
The clean curve includes clean-label SGD sampling effects; the gap is the
label-noise contribution, not the entire memory term. All examples share
`clean(1)=1` and `gap(1)=0.35`. The curves preserve the stated asymptotic powers,
with a continuous logarithmic limit at `theta=1` in LM. `expm1` evaluates the
integral without cancellation near that limit. The shared mathematical model
supports `qK=0.65` (LM) and `1.45` (IM), avoiding the separate `qK=1` boundary.
The current article interface fixes and displays `qK=1.45`; it has no memory
selector. The LM formula remains part of the model and its numerical checks.

On stable decaying branches the map uses
`qNoise=min(qK,theta+min(qK,1)-1)` and `qTotal=min(q0,qNoise)`.
The gray region lies below the stability edge `theta=1-min(qK,1)` and shows no
predicted curves. The red edge has no positive-power decay; equality of the
clean and noise exponents is labeled critical, not strict preservation.
At the LM edge the illustrative gap is exactly constant; at the IM edge it
approaches a positive constant. The memory-ceiling annotation concerns the
asymptotic noise exponent, not a finite-window fitted slope.

`dist/assets/js/schedule-explorer.js` links the original paper map to the tail
curves, using `dist/assets/css/schedule-explorer.css` and shared figure styles.
The map is `schedule-map-paper.svg`, cropped as vector artwork from page 8 of
the enclosing repository's current `iclr2027/main.pdf`; its TikZ source is
`iclr2027/files/joint_schedule_laws_0915.tex`. The 179:91 viewBox, original region
colors, glyphs, boundaries, and proportions are retained, rather than redrawn.
`schedule-map-paper-dark.svg` changes only exterior axes and labels for the
dark article background; the region fills and internal diagram remain unchanged.
`dist/assets/data/schedule-map-paper.json` records the source crop, coordinate
transform, exact SVG anchors, and region geometry used by the overlays.

Transparent filled-region and boundary hit areas select six IM representative
examples. Selection adds a white point and projections to the axes without
moving the underlying diagram. The default is the preserved example with
`theta=0.45`, `q0=0.35`, and fixed `qK=1.45`. The region shortcuts use:

| Selected region or boundary | theta | q0 |
| --- | --- | --- |
| Unstable | -0.15 | 0.35 |
| No positive-power decay (red edge) | 0.00 | 0.35 |
| Changed | 0.15 | 0.35 |
| Equal exponents (sloping boundary) | 0.35 | 0.35 |
| Preserved | 0.45 | 0.35 |
| Memory ceiling (horizontal boundary) | 1.70 | 1.45 |

The first five choices share `q0=0.35`. The ceiling example lies on the
horizontal equality boundary: it is critical with `qNoise=q0=qK`, not a
separate sixth loss classification. Two sliders are always visible:
`theta` ranges from `-0.25` to `2.2`, and `q0` from `0.1` to `1.7`.
A region or boundary click loads its representative parameters into both
sliders. Adjusting either slider continuously updates the parameters, point,
curves, and region classification. There is no fixed-clean-exponent checkbox
and no direct point dragging. Holding q0 fixed remains a conditional comparison;
actual schedule changes need not leave it unchanged.

Pointer and touch input on the diagram select the whole region or boundary;
there is no projection of an arbitrary click onto a fixed-q0 line. With a map
example focused, Enter/Space selects it, arrow keys select the adjacent example,
and Home/End select the first/last example. The two native range controls also
support keyboard adjustment of their respective parameters.

The paper axes are symbolic. To place the selected point, theta is
mapped piecewise through the original TikZ x anchors `0.08, 0.35, 1.05, 1.85`,
which correspond to `edge-0.30, edge, max(qK,1), 2.2`, respectively, with
`edge=1-min(qK,1)`. The q0 anchors `0` and `qK` map to TikZ y coordinates
`0.08` and `0.78`. The source affine transform then places the point and its
projections in the SVG. The mapping is unchanged; in the current IM view,
`edge=0` and the bend is at `theta=qK=1.45`. Both representative and
slider-selected parameters therefore remain on the corresponding colored
region or boundary without changing the paper artwork or adding equally
spaced numeric ticks to its symbolic axes.

The model functions and normalization above are unchanged. The graph plots
241 log-spaced points from T=1 to 10^4; its vertical range is shared by all six
region shortcuts. There is no autoplay or autonomous motion.
The two panels stack on narrow screens. Without JavaScript, on initialization
failure, and in print, the original `main-fig4-schedule-map.png` remains the fallback.

Run the mathematical checks from this standalone package with Node.js:

```sh
node tools/check_schedule_law_model.cjs
```

The checks cover classifications, asymptotic powers, the logarithmic limit and
its continuity, positive monotone curves, fixed normalization, additive totals,
and the absence of predicted curves in the unstable region.

## Article integration (2026-11-25)

The three interactive figures share `dist/assets/css/interactive-figures.css`,
loaded after their individual drawing styles. They use the article background,
measure, typefaces, captions, understated view selectors, and one slider style.
Outer cards, panel rules, and separate panel backgrounds are omitted. Diagram
semantics remain local: the original paper phase SVG keeps its exact colors and
aspect ratio, and the spectral map retains all 32 bands. Curve hues and dash
patterns remain consistent; the clock curves use lighter versions of the same
hues in dark mode, matching the other two figures.

The spectral figure has one dynamic reading caption. Its model construction and
approximation scope remain in the model-formula disclosure. Only the duplicated
interaction instructions preceding that figure were condensed in the article;
abstracts, equations, scientific arrays, and figure positions were preserved.


## Additional spectral constructions (2026-11-27)

The closed `spectral-examples-details` disclosure in both source articles mounts
`dist/assets/js/spectral-examples.js` only when opened. It reuses the rapid-target
colors, axes, and three-panel layout, with local styles in `spectral-examples.css`.
The six cases use their existing default width/configuration variants from frozen
observations in `dist/assets/data/spectral-examples.json`. The source JSON retains
all ten variants unchanged; the adjacent verification JSON records source hashes
and numerical checks. Regenerate from the enclosing research root:

```sh
./.venv/bin/python output/sites/power-laws-standalone/tools/generate_spectral_examples.py
```

This requires the enclosing paper's experiment modules and original CSVs, not just
the standalone package. No training is performed. Every original observation time
and every visible weighted-mass jump is retained. Each response and its cumulative
mass use the same normalization; actual SGD loss is shown as a seed median with
an interquartile band (five seeds, or twenty for the rapid-target case). The memory
panel is the normalized single-injection response, not accumulated memory.

Each case always uses its original log-log axes. The width selector and the
logarithmic-correction, power-trend-removal, and exponential-decay view buttons are
removed; the six case switches and linked hover, touch, and arrow-key readouts
remain. No animation or time slider is added. On narrow screens the three panels
scroll horizontally. Failure to initialize preserves the accessible six-case table.
The main rapid-target figure and its experimental data are unchanged.

Each construction also shows its input spectra above the response triptych:
data eigenvalues and squared target coefficients, sampled from the same model
builder as the selected experiment. Both plots show modes 1–128 with a shared
logarithmic mode index and logarithmic positive-value axes. Each spectrum is divided
by its own first entry; target energy is not the forcing weight (which also
contains an eigenvalue factor). Hover or keyboard inspection links the same mode
across both plots. Sparse target coefficients use stems; literal zeros occupy a
separate zero row below an axis break. The spectral-gap construction marks its
64-mode cutoff, with inactive eigenvalues displayed as construction zeros while
the simulation's tiny numerical padding is retained separately in the export.
The small plots stack on mobile and have no width or axis-transform controls.

The case-level `spectrum` object records the normalized arrays, normalization
constants, source variant, and inactive-mode metadata. The generator's
`--spectra-only` option can add or refresh these arrays without recomputing any
existing response, weighted-mass, or experimental loss payload. The verification
report checks all 128 coordinates against the model builders and compares the
canonical hashes of the pre-existing payload before and after export.
