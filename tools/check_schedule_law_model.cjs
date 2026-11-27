/* Numerical checks of the diagram's claims, independent of DOM rendering. */
'use strict';
const assert = require('node:assert/strict');
const model = require('../dist/assets/js/schedule-law-model.js');
let checks = 0;
function close(actual, expected, tolerance = 1e-10) {
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)), `${actual} != ${expected}`);
  checks++;
}
function classification(theta, q0, qK, expected, exponent) {
  const result = model.classify({ theta, q0, qK });
  assert.equal(result.status, expected);
  if (exponent !== null) close(result.qTotal, exponent);
  else assert.equal(result.qTotal, null);
  checks++;
}

// The red edge, the gray region, equality, restoration, and ceiling are distinct.
classification(0.30, 0.35, 0.65, 'unstable', null);
classification(0.35, 0.35, 0.65, 'destroy', 0);
classification(0.50, 0.35, 0.65, 'changed', 0.15);
classification(0.70, 0.35, 0.65, 'critical', 0.35);
classification(0.80, 0.35, 0.65, 'preserved', 0.35);
classification(1.20, 0.90, 0.65, 'changed', 0.65);
classification(2.20, 0.65, 0.65, 'critical', 0.65);
classification(-0.10, 0.70, 1.45, 'unstable', null);
classification(0, 0.70, 1.45, 'destroy', 0);
classification(0.40, 0.70, 1.45, 'changed', 0.40);
classification(0.70, 0.70, 1.45, 'critical', 0.70);
classification(1.20, 0.70, 1.45, 'preserved', 0.70);
classification(1.80, 1.70, 1.45, 'changed', 1.45);
assert.equal(model.classify({ theta: 1, q0: 0.35, qK: 0.65 }).logBoundary, true);
assert.equal(model.classify({ theta: 1, q0: 0.35, qK: 1.45 }).logBoundary, false);

// Compare wide-tail slope estimates with independently stated theorem branches.
function slope(state, key) {
  const a = model.at(1e60, state)[key];
  const b = model.at(1e80, state)[key];
  return -Math.log(b / a) / Math.log(1e20);
}
for (const [theta, qK, expected] of [
  [0.50, 0.65, 0.15], [0.80, 0.65, 0.45], [1.20, 0.65, 0.65],
  [1.80, 0.65, 0.65], [0.40, 1.45, 0.40], [1, 1.45, 1],
  [1.20, 1.45, 1.20], [1.45, 1.45, 1.45], [1.80, 1.45, 1.45]
]) {
  const state = { theta, qK, q0: 0.9 };
  close(slope(state, 'gap'), expected, 1e-7);
  close(slope(state, 'total'), Math.min(0.9, expected), 1e-7);
}

// The logarithmic factor exists without a visual jump at theta=1.
for (const T of [1, 10, 1e4, 1e20]) {
  const critical = { theta: 1, q0: 0.35, qK: 0.65 };
  close(model.at(T, critical).gap / (0.35 * T ** -0.65), 1 + 0.65 * Math.log(T));
  const center = model.at(T, critical).gap;
  for (const theta of [1 - 1e-8, 1 + 1e-8]) {
    const nearby = model.at(T, { ...critical, theta }).gap;
    close(nearby / center, 1, 3e-7);
  }
}

// Red-edge examples do not have positive-power decay; gray has no prediction.
for (const T of [1, 10, 1e4, 1e20]) {
  close(model.at(T, { theta: 0.35, q0: 0.35, qK: 0.65 }).gap, 0.35);
}
close(model.at(1e20, { theta: 0, q0: 0.7, qK: 1.45 }).gap, 0.175);
assert.deepEqual(model.curves({ theta: 0.3, q0: 0.35, qK: 0.65 }), []);
assert.equal(model.at(10, { theta: -0.1, q0: 0.7, qK: 1.45 }), null);

// Sweep displayed stable states: positivity, normalization, monotonicity, addition.
let samples = 0;
for (const qK of [0.65, 1.45]) {
  const edge = qK < 1 ? 0.35 : 0;
  for (let i = 0; i <= 40; i++) {
    const theta = edge + (2.2 - edge) * i / 40;
    for (const q0 of [0.1, 0.35, 0.9, 1.8]) {
      const points = model.curves({ theta, q0, qK });
      assert.equal(points.length, 241);
      close(points[0].T, 1);
      close(points.at(-1).T, 1e4);
      close(points[0].clean, 1);
      close(points[0].gap, 0.35);
      for (let j = 0; j < points.length; j++) {
        const p = points[j];
        for (const key of ['clean', 'gap', 'total']) assert.ok(Number.isFinite(p[key]) && p[key] > 0);
        close(p.total, p.clean + p.gap);
        if (j) {
          assert.ok(p.T > points[j - 1].T);
          for (const key of ['clean', 'gap', 'total']) assert.ok(p[key] <= points[j - 1][key] * (1 + 1e-12));
        }
        samples++;
      }
    }
  }
}
assert.throws(() => model.curves({ theta: 0.5, q0: 0.35, qK: 1 }), RangeError);
assert.throws(() => model.curves({ theta: NaN, q0: 0.35, qK: 0.65 }), RangeError);
console.log(`Schedule-law model verified: ${samples} display samples; ${checks} numerical comparisons; classification, tail powers, logarithm, and stable addition passed.`);
