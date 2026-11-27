/* Normalized asymptotic illustrations for the schedule phase diagram.
   These curves are neither observed SGD runs nor a finite-time Volterra solve.
   They preserve the theorem's powers and the LM theta=1 logarithm. */
(function (root, factory) {
  'use strict';
  const model = factory();
  if (typeof module === 'object' && module.exports) module.exports = model;
  root.ScheduleLawModel = model;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const EPS = 1e-10;
  const AMPLITUDE = 0.35;
  const T_MIN = 1;
  const T_MAX = 1e4;
  const QK = Object.freeze([0.65, 1.45]);

  function checked(state) {
    if (!state || typeof state !== 'object') throw new TypeError('A schedule state is required.');
    const { theta, q0, qK } = state;
    if (!Number.isFinite(theta) || theta < -0.25 || theta > 2.2) throw new RangeError('theta must lie in [-0.25, 2.2].');
    if (!Number.isFinite(q0) || q0 < 0.1 || q0 > 1.8) throw new RangeError('q0 must lie in [0.1, 1.8].');
    if (!QK.includes(qK)) throw new RangeError('qK must be 0.65 (LM) or 1.45 (IM).');
    return { theta, q0, qK };
  }

  function classify(state) {
    const { theta, q0, qK } = checked(state);
    const edge = 1 - Math.min(qK, 1);
    const rawNoise = Math.min(qK, theta - edge);
    const qNoise = Math.abs(rawNoise) <= EPS ? 0 : rawNoise;
    const unstable = theta < edge - EPS;
    let status;
    if (unstable) status = 'unstable';
    else if (qNoise === 0) status = 'destroy';
    else if (Math.abs(qNoise - q0) <= EPS) status = 'critical';
    else status = qNoise > q0 ? 'preserved' : 'changed';
    return {
      edge,
      qNoise,
      qTotal: unstable ? null : Math.min(q0, qNoise),
      status,
      regime: qK < 1 ? 'LM' : 'IM',
      ceiling: theta >= Math.max(qK, 1) - EPS,
      logBoundary: qK < 1 && Math.abs(theta - 1) <= EPS
    };
  }

  // Integral from 1 to T of u^-theta. expm1 avoids cancellation near theta=1.
  function injectionIntegral(theta, logT) {
    const exponent = 1 - theta;
    return exponent === 0 ? logT : Math.expm1(exponent * logT) / exponent;
  }

  function point(T, state) {
    const logT = Math.log(T);
    const clean = Math.exp(-state.q0 * logT);
    let gap;
    if (state.qK < 1) {
      gap = AMPLITUDE * Math.exp(-state.qK * logT) *
        (1 + state.qK * injectionIntegral(state.theta, logT));
    } else {
      gap = AMPLITUDE / 2 *
        (Math.exp(-state.theta * logT) + Math.exp(-state.qK * logT));
    }
    return { T, clean, gap, total: clean + gap };
  }

  function at(T, state) {
    const valid = checked(state);
    if (!Number.isFinite(T) || T < T_MIN || T > 1e100) throw new RangeError('T must lie in [1, 1e100].');
    if (classify(valid).status === 'unstable') return null;
    return point(T, valid);
  }

  function curves(state, count = 241) {
    const valid = checked(state);
    if (!Number.isInteger(count) || count < 2 || count > 10001) throw new RangeError('count must be an integer between 2 and 10001.');
    if (classify(valid).status === 'unstable') return [];
    const result = [];
    for (let i = 0; i < count; i++) {
      const T = i === 0 ? T_MIN : i === count - 1 ? T_MAX : Math.exp(Math.log(T_MAX) * i / (count - 1));
      result.push(point(T, valid));
    }
    return result;
  }

  return Object.freeze({
    classify,
    curves,
    at,
    constants: Object.freeze({ amplitude: AMPLITUDE, tMin: T_MIN, tMax: T_MAX, qK: QK })
  });
});
