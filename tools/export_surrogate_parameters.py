#!/usr/bin/env python
"""Build a seven-parameter explorer initialized from the saved 6.5B-token fit.

Run from the research root using ./.venv/bin/python. The seven initial values
come from the bundled 124M OpenWebText h3 8-1-1 fit with A_0 fixed to zero.
All curves are computed under ideal schedules, without new fitting or training.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess

import numpy as np

SITE = Path(__file__).resolve().parents[1]
ROOT = next((p for p in SITE.parents if (p / 'iclr2027/experiments').is_dir()), SITE)
MODEL = SITE / 'dist/assets/js/surrogate-parameter-model.js'
OUTPUT = SITE / 'dist/assets/data/surrogate-parameters.json'
FIT_DIR = SITE / 'source/data/surrogate-defaults'
FIT_SNAPSHOT = FIT_DIR / 'h3-a0-zero-fit.json'
FREE_FIT_SNAPSHOT = FIT_DIR / 'h3-free-fit.json'
FIT_PROVENANCE = FIT_DIR / 'provenance.json'
PARAMETER_MAPPING = {key: key for key in ('L_inf', 'A_F', 'q_F', 'A_0', 'A_1', 'c_K', 'q_K')}


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def export() -> dict:
    provenance = json.loads(FIT_PROVENANCE.read_text())
    saved = json.loads(FIT_SNAPSHOT.read_text())
    for record in provenance['files']:
        assert digest(FIT_DIR / record['snapshot']) == record['sha256']
        raw_path = ROOT / record['source']
        if raw_path.is_file():
            assert digest(raw_path) == record['sha256'], 'The saved source fit has changed.'
    fitted = saved['selected']['parameters']
    assert saved['A_0_fixed'] == fitted['A_0'] == 0
    assert saved['numerical_gate_passed'] and saved['source_optimizer_converged']
    assert saved['selected']['fit_rmse_ce'] == provenance['fit_rmse_ce']
    assert json.loads(FREE_FIT_SNAPSHOT.read_text())['fit_rmse_ce'] == provenance['free_fit_rmse_ce']
    defaults = {key: fitted[source] for key, source in PARAMETER_MAPPING.items()}
    params = [
        dict(key='L_inf', default=defaults['L_inf'], min=2.65, max=2.95, scale='linear'),
        dict(key='A_F', default=defaults['A_F'], min=21., max=26., scale='log'),
        dict(key='q_F', default=defaults['q_F'], min=.15, max=.6, scale='linear'),
        dict(key='A_0', default=defaults['A_0'], min=0., max=30., scale='log1p', knee=1.),
        dict(key='A_1', default=defaults['A_1'], min=0., max=1500., scale='log1p', knee=50.),
        dict(key='c_K', default=defaults['c_K'], min=.75, max=75., scale='log'),
        dict(key='q_K', default=defaults['q_K'], min=.4, max=1.6, scale='piecewise-linear',
             stops=[[250, .9], [500, 1.], [750, 1.1]]),
    ]
    assert all(p['min'] <= p['default'] <= p['max'] for p in params)
    horizon = float(provenance['updates'])
    display_start = 20_000
    peak = provenance['peak_learning_rate']
    final = peak / 10
    first_drop, second_drop = .8 * horizon, .9 * horizon
    # A shared step grid resolves early-time bends and late schedule changes.
    # Adjacent samples around each discontinuity draw the LR jumps vertically;
    # the convolution is integrated independently of these display samples.
    steps = np.unique(np.round(np.r_[0., display_start, np.geomspace(.01 / peak, .1 * horizon, 251),
                                    np.linspace(.1 * horizon, horizon, 451),
                                    first_drop - 1e-6, first_drop, first_drop + 1e-6,
                                    second_drop - 1e-6, second_drop, second_drop + 1e-6], 8))
    schedules = {
        'constant': dict(id='constant', label='Constant', definition='eta(t)=eta0 throughout.'),
        '811': dict(id='811', label='8-1-1', definition='eta(t)=eta0 for t<0.8H, eta0/sqrt(10) for 0.8H<=t<0.9H, and eta0/10 thereafter.'),
        'wsd': dict(id='wsd', label='WSD', definition='eta(t)=eta0 through t=0.8H, then decreases linearly to eta0/10 at t=H.'),
        'cosine': dict(id='cosine', label='Cosine', definition='eta(t)=eta0*(0.1+0.9*(1+cos(pi*t/H))/2).'),
    }
    data = {
        'schema_version': 6,
        'base_learning_rate_control': {
            'default': peak, 'min': .01, 'max': .1, 'scale': 'log',
            'final_ratio': final / peak,
            'description': 'Scale the entire selected schedule at fixed batch size and update count. Update both intrinsic time and eta/B injection; fitted parameters stay unchanged.',
        },
        'example': {
            'kind': 'ideal-schedule simulation initialized from a saved fit',
            'total_steps': horizon,
            'display_start_step': display_start,
            'batch_size': 16.,
            'peak_learning_rate': peak,
            'final_learning_rate': final,
            'warmup': False,
            'formula': 'L_inf + A_F*(1+T)^(-q_F) + integral_0^T (A_0+A_1*(1+u)^(-q_F))/r(u)*(1+c_K*(T-u))^(-q_K) du',
            'clock': 'T(t)=integral_0^t eta(s) ds; r(u)=B/eta(t(u)); B=16.',
            'description': 'Saved 124M OpenWebText 6.5B-token h3 8-1-1 parameters with A_0 fixed to zero, evaluated under ideal LR schedules. Curves are model calculations, not measured training trajectories.',
        },
        'initial_fit': {
            'model': provenance['model'],
            'dataset': 'OpenWebText',
            'optimizer': 'plain SGD',
            'schedule': '8-1-1, fixed batch size',
            'fit_kind': 'six-parameter fit, including q_K, with A_0 fixed to zero',
            'source_file': provenance['files'][0]['source'],
            'source_sha256': provenance['files'][0]['sha256'],
            'parameter_mapping': PARAMETER_MAPPING,
            'saved_parameters': fitted,
            'scope': provenance['scope'],
            'fit_points': saved['fit_points'],
            'fit_time_range': saved['fit_time_range'],
            'fit_rmse_ce': provenance['fit_rmse_ce'],
            'free_fit_rmse_ce': provenance['free_fit_rmse_ce'],
            'A_0_fixed': 0.,
            'tokens': provenance['tokens'],
            'batch_size': 16,
            'peak_learning_rate': peak,
            'canonical_updates': int(horizon),
            'note': provenance['note'] + ' Defaults are copied exactly, without refitting or amplitude rescaling. Slider ranges are exploratory, not confidence intervals; A_0 remains adjustable in the explorer.',
        },
        'parameters': params,
        'step': steps.tolist(),
        'schedules': schedules,
        'numerics': {
            'method': 'Eight-point Gauss-Legendre integration, split at geometric source and memory-age scales and LR discontinuities.',
            'constant_source': 'Analytic kernel integral for constant and 8-1-1; continuous at q_K=1. Continuous weighted quadrature for WSD and cosine.',
            'schedule_clock': 'Exact clock integrals; analytic WSD inverse density and safeguarded Newton inversion of the cosine clock.',
            'display_grid': 'Common step grid with logarithmic early samples, linear late samples and both sides of 8-1-1 jumps; quadrature begins at zero and is independent of this grid.',
            'reference': 'Saved arrays use the initial base LR. In the UI, the reference is recomputed at the current base LR and selected schedule, with all seven parameters fixed to the saved h3 A_0=0 fit.',
            'note': 'No new fitting, training, experimental observations, or offset correction.',
        },
    }
    node = shutil.which('node')
    if not node:
        raise RuntimeError('Node.js is required to evaluate the shared browser model.')
    code = """const fs=require('fs');
const model=require(process.argv[1]);
const data=JSON.parse(fs.readFileSync(0,'utf8'));
const instance=model.create(data);
const refs={};
for(const id of Object.keys(data.schedules)) {
  const result=instance.evaluate(instance.defaults,id);
  refs[id]=Object.fromEntries(['step','progress','time','learning_rate','loss'].map(key=>[key,Array.from(result[key])]));
}
process.stdout.write(JSON.stringify(refs));
"""
    output = subprocess.check_output([node, '-e', code, str(MODEL)], input=json.dumps(data).encode())
    for sid, reference in json.loads(output).items():
        loss = np.asarray(reference['loss'])
        assert loss.shape == steps.shape and np.isfinite(loss).all() and (loss > 0).all()
        assert reference['step'] == steps.tolist()
        assert np.all(np.diff(reference['time']) > 0)
        data['schedules'][sid]['reference'] = reference
    data['provenance'] = [
        {'path': str(path.relative_to(ROOT)), 'sha256': digest(path)}
        for path in (Path(__file__), MODEL, FIT_SNAPSHOT, FREE_FIT_SNAPSHOT, FIT_PROVENANCE)
    ]
    return data


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    data = export()
    if args.check:
        assert json.loads(OUTPUT.read_text()) == data, 'Illustration data differs from its definition or shared numerical module.'
        print(f'Verified 6.5B-token h3 surrogate explorer: {len(data["step"])} shared steps, four ideal fixed-batch LR schedules, seven exact saved values including A_0=0.')
    else:
        OUTPUT.write_text(json.dumps(data, separators=(',', ':'), ensure_ascii=False, allow_nan=False) + '\n')
        print(f'Wrote {OUTPUT.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
