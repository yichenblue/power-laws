"""Export the blog's rapid-target SGD experiment and its history decomposition.

Run from the enclosing research repository:
  ./.venv/bin/python output/sites/power-laws-standalone/tools/generate_rapid_target_response.py

This uses the exact finite-step Gaussian-SGD expected-risk recurrence, numerically
summing its finite spectrum. It does not fit a surrogate to the loss curves.
Kernel evaluation compresses high-index modes with two moment-matched atoms per
bin; direct full-spectrum checks and a doubled-resolution solve bound this
numerical approximation. The output records those errors.
"""
from __future__ import annotations

import csv
import hashlib
import json
from pathlib import Path

import numpy as np

SITE = Path(__file__).resolve().parents[1]
ROOT = SITE.parents[2]
EXPERIMENT = ROOT / 'iclr2027/experiments/theorem_validation'
DATA = SITE / 'dist/assets/data'
SEEDS = list(range(31501, 31521))
CONFIG_PATH = EXPERIMENT / 'spectral_rapid_target_t1e3_w524288_seed31501_v001.json'
CONFIG = json.loads(CONFIG_PATH.read_text())
WIDTH = int(CONFIG['width'])
STEPS = int(CONFIG['steps'])
ETA = float(CONFIG['eta'])
BATCH = int(CONFIG['batch_sizes'][0])


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def spectral_atoms(loga: np.ndarray, weights: np.ndarray, bins: int) -> tuple[np.ndarray, np.ndarray]:
    """Keep fast modes exactly; match log-propagator mean/variance per tail bin."""
    edges = np.unique(np.r_[np.arange(257), np.rint(np.geomspace(256, WIDTH, bins + 1)).astype(int)])
    nodes, atom_weights = [], []
    for left, right in zip(edges[:-1], edges[1:]):
        x, w = loga[left:right], weights[left:right]
        mass = float(w.sum())
        center = float(x @ w / mass)
        if right - left == 1:
            nodes.append(center)
            atom_weights.append(mass)
        else:
            deviation = float(np.sqrt(((x - center)**2 @ w) / mass))
            nodes.extend([center - deviation, center + deviation])
            atom_weights.extend([mass / 2, mass / 2])
    return np.exp(np.array(nodes)), np.array(atom_weights)


def evaluate_kernel(a: np.ndarray, weights: np.ndarray) -> np.ndarray:
    powers = np.ones_like(a)
    output = np.empty(STEPS + 1)
    for t in range(STEPS + 1):
        output[t] = powers @ weights
        powers *= a
    return output


def solve(forcing: np.ndarray, kernel: np.ndarray) -> np.ndarray:
    risk = np.empty_like(forcing)
    risk[0] = forcing[0]
    for t in range(1, len(risk)):
        risk[t] = forcing[t] + kernel[:t] @ risk[t - 1::-1]
    return risk


def read_observations() -> tuple[np.ndarray, np.ndarray, list[dict]]:
    traces, sources = [], []
    reference_steps = None
    for seed in SEEDS:
        path = EXPERIMENT / 'artifacts' / f'spectral_rapid_target_t1e3_w524288_seed{seed}_v001' / 'curves.csv'
        with path.open() as stream:
            rows = [row for row in csv.DictReader(stream)
                    if row['condition'] == 'sampled_minibatch_sgd' and int(row['batch_size']) == BATCH]
        steps = np.array([int(row['step']) for row in rows])
        if reference_steps is None:
            reference_steps = steps
        else:
            assert np.array_equal(steps, reference_steps)
        traces.append([float(row['population_risk']) for row in rows])
        sources.append({'path': str(path.relative_to(ROOT)), 'sha256': sha256(path), 'seed': seed})
    return reference_steps, np.array(traces), sources


def main() -> None:
    index = np.arange(1, WIDTH + 1, dtype=float)
    eigenvalues = index**(-0.8)
    target_squared = np.exp(-index)
    target_squared /= eigenvalues @ target_squared
    forcing_weights = eigenvalues * target_squared
    kernel_weights = eigenvalues**2
    # Gaussian fourth moments: diagonal self-correction remains inside a_j.
    a = 1 - 2 * ETA * eigenvalues + ETA**2 * (1 + 1 / BATCH) * eigenvalues**2
    assert np.all((a > 0) & (a < 1))
    loga = np.log(a)
    injection = ETA**2 / BATCH
    atoms, weights = spectral_atoms(loga, kernel_weights, 3072)
    kernel = injection * evaluate_kernel(atoms, weights)
    # All representable nonzero target weights are kept, without compression.
    active = forcing_weights > 0
    forcing = evaluate_kernel(a[active], forcing_weights[active])
    risk = solve(forcing, kernel)
    memory = risk - forcing
    crossover_step = int(np.flatnonzero(memory >= forcing)[0])

    # Validate against direct full-spectrum kernels, including t=0 and long lags.
    probe = np.unique(np.r_[0, np.rint(np.geomspace(1, STEPS, 160)).astype(int)])
    exact_kernel = injection * np.array([np.exp(float(t) * loga) @ kernel_weights for t in probe])
    kernel_relative_error = float(np.max(np.abs(kernel[probe] / exact_kernel - 1)))
    assert kernel_relative_error < 1e-9
    finer_atoms, finer_weights = spectral_atoms(loga, kernel_weights, 6144)
    refined_kernel = injection * evaluate_kernel(finer_atoms, finer_weights)
    refined_risk = solve(forcing, refined_kernel)
    risk_refinement_error = float(np.max(np.abs(risk / refined_risk - 1)))
    assert risk_refinement_error < 1e-9

    # Independent modal second-moment recursion, all 524288 directions.
    diagonal = target_squared.copy()
    modal_errors = []
    for t in range(401):
        modal_risk = float(eigenvalues @ diagonal)
        modal_errors.append(abs(modal_risk / risk[t] - 1))
        diagonal = a * diagonal + injection * eigenvalues * modal_risk
    modal_error = max(modal_errors)
    assert modal_error < 1e-10

    observation_steps, traces, sources = read_observations()
    selected = np.unique(np.r_[0, np.rint(np.geomspace(1, STEPS, 401)).astype(int),
                               observation_steps, crossover_step, 20, 2000])
    times = ETA * selected
    history, largest_history_error = [], 0.0
    for step, time in zip(selected, times):
        bins = []
        if step:
            # Bins refer to update completion times (s+1)*eta. The propagation
            # lag is consequently exactly T-(s+1)*eta, including zero lag.
            edges = np.unique(np.rint(np.expm1(np.linspace(0, np.log1p(step), 17))).astype(int))
            edges[0], edges[-1] = 0, int(step)
            s = np.arange(step)
            contributions = kernel[step - 1 - s] * risk[s]
            for left, right in zip(edges[:-1], edges[1:]):
                values = contributions[left:right]
                mass = float(values.sum())
                injection_times = ETA * (np.arange(left, right) + 1)
                # Keep a weighted mean inside its interval despite roundoff at a singleton.
                representative = float(np.clip(injection_times @ values / mass,
                                               injection_times[0], injection_times[-1]))
                bins.append({
                    'start': float((left + 1) * ETA), 'end': float(right * ETA),
                    'sourceStartStep': int(left), 'sourceEndStepExclusive': int(right),
                    'contribution': mass, 'representativeTime': representative,
                    'lag': float(time - representative),
                    'lowerLag': float((step - right) * ETA),
                    'upperLag': float((step - left - 1) * ETA),
                })
            history_error = abs(sum(b['contribution'] for b in bins) - memory[step]) / max(memory[step], 1e-300)
            largest_history_error = max(largest_history_error, history_error)
        history.append({'time': float(time), 'step': int(step), 'bins': bins})
    assert largest_history_error < 1e-9

    # The optional staircase is the original spectral cutoff mass, not M(T).
    # It is compared with a discrete propagator here (original PNG used exp(-2λT)).
    forcing_cutoff, kernel_cutoff = [], []
    for time in times:
        keep = np.ones(WIDTH, dtype=bool) if time == 0 else eigenvalues <= 1 / time
        forcing_cutoff.append(float(forcing_weights[keep].sum()))
        kernel_cutoff.append(float(kernel_weights[keep].sum() / kernel_weights.sum()))

    obs_time = observation_steps * ETA
    obs_mean, obs_median = traces.mean(axis=0), np.median(traces, axis=0)
    fit = (obs_time >= 100) & (obs_time <= 800)
    expected_exponent = -float(np.polyfit(np.log(obs_time[fit]), np.log(risk[observation_steps[fit]]), 1)[0])
    observed_exponent = -float(np.polyfit(np.log(obs_time[fit]), np.log(obs_mean[fit]), 1)[0])
    checkpoints = np.array([int(np.argmin(abs(times - t))) for t in [1, crossover_step * ETA, 100]])
    assert np.all(memory >= 0) and np.all(np.diff(risk) < 0)
    assert abs(forcing[0] - 1) < 1e-14
    assert np.allclose(risk[selected], forcing[selected] + memory[selected], atol=1e-15, rtol=1e-14)

    meta = {
        'schema': 1, 'model': 'fresh Gaussian linear regression; diagonal covariance; clean labels',
        'width': WIDTH, 'steps': STEPS, 'eta': ETA, 'batchSize': BATCH, 'labelNoiseVariance': 0,
        'eigenvalues': 'lambda_j = j^(-0.8)',
        'target': 'theta_j^2 proportional to exp(-j), normalized so R_0 = 1',
        'riskDefinition': 'E[(x^T(w-w*))^2]; no factor of 1/2',
        'forcingDefinition': 'F_t = sum_j lambda_j theta_j^2 a_j^t',
        'propagator': 'a_j = 1 - 2 eta lambda_j + eta^2 (1+1/B) lambda_j^2',
        'kernelDefinition': 'h_l = (eta^2/B) sum_j lambda_j^2 a_j^l',
        'recurrence': 'R_t = F_t + sum_{s=0}^{t-1} h_(t-1-s) R_s',
        'historyDefinition': 'A term injected by update s appears at (s+1)*eta. Its propagation lag is (t-1-s)*eta.',
        'historyBinning': 'up to 16 source-time bins, uniform in log(1+s); values are bin masses, not densities',
        'curveScope': 'expected R, F, M evaluated from the exact finite-step recurrence; observational SGD curves are distinct',
        'kernelNormalization': 'kernel.response = h_l/h_0; cannot be added to F',
        'kernelInitialAmplitude': float(kernel[0]), 'initialRisk': float(forcing[0]),
        'spectralCutoff': 'sum_{lambda_j <= 1/T} of the normalized spectral weights; optional asymptotic comparison, not identity',
        'observations': {'runs': len(SEEDS), 'defaultStatistic': 'arithmetic mean',
                         'originalPngStatistic': 'median', 'seeds': SEEDS},
        'numerics': {'retainedFastModes': 256, 'tailBins': 3072, 'compressedAtoms': len(atoms),
                     'method': 'weighted log(a) mean and variance, represented by two equal-mass atoms per tail bin',
                     'verifiedKernelRelativeError': kernel_relative_error,
                     'doubledResolutionRiskRelativeError': risk_refinement_error,
                     'fullModalRecurrenceStepsVerified': 400, 'fullModalRecurrenceRelativeError': modal_error,
                     'historySumRelativeError': largest_history_error,
                     'kernelProbeCount': len(probe),
                     'checks': 'full-spectrum kernel at reported lag count; doubled tail resolution; independent full-width modal recurrence; positive F,M,R; additive history'},
        'diagnostics': {'crossoverTime': float(crossover_step * ETA), 'tailFitWindow': [100, 800],
                        'expectedTailExponent': expected_exponent, 'meanSgdTailExponent': observed_exponent,
                        'finalExpectedRisk': float(risk[-1]), 'finalMeanSgdRisk': float(obs_mean[-1]),
                        'finalMedianSgdRisk': float(obs_median[-1])},
        'sources': sources, 'config': {'path': str(CONFIG_PATH.relative_to(ROOT)), 'sha256': sha256(CONFIG_PATH)},
    }
    payload = {
        'meta': meta, 'time': times.tolist(), 'step': selected.tolist(),
        'forcing': forcing[selected].tolist(), 'memory': memory[selected].tolist(), 'risk': risk[selected].tolist(),
        'forcingNormalized': (forcing[selected] / forcing[0]).tolist(), 'forcingCutoff': forcing_cutoff,
        'kernel': {'time': times.tolist(), 'response': (kernel[selected] / kernel[0]).tolist(),
                   'amplitude': kernel[selected].tolist(), 'cutoff': kernel_cutoff},
        'observations': {'time': obs_time.tolist(), 'mean': obs_mean.tolist(), 'median': obs_median.tolist(),
                         'q25': np.quantile(traces, .25, axis=0).tolist(), 'q75': np.quantile(traces, .75, axis=0).tolist()},
        'history': history,
        'landmarks': {'early': int(checkpoints[0]), 'crossover': int(checkpoints[1]), 'tail': int(checkpoints[2])},
    }
    DATA.mkdir(parents=True, exist_ok=True)
    output = DATA / 'rapid-target-response.json'
    output.write_text(json.dumps(payload, separators=(',', ':'), allow_nan=False) + '\n')
    report = DATA / 'rapid-target-response-verification.json'
    report.write_text(json.dumps({'meta': meta, 'outputSha256': sha256(output),
                                 'displaySamples': len(times), 'kernelProbeCount': len(probe)}, indent=2) + '\n')
    print(json.dumps({'output': str(output), 'bytes': output.stat().st_size,
                      'samples': len(times), 'diagnostics': meta['diagnostics'], 'numerics': meta['numerics']}, indent=2))


if __name__ == '__main__':
    main()
