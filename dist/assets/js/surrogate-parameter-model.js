/* Seven-parameter surrogate with ideal fixed-batch LR schedules. No measured losses enter evaluation. */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SurrogateParameterModel = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const NODES = [-0.9602898564975363, -0.7966664774136267, -0.525532409916329,
    -0.1834346424956498, 0.1834346424956498, 0.525532409916329,
    0.7966664774136267, 0.9602898564975363];
  const WEIGHTS = [0.1012285362903763, 0.2223810344533745, 0.3137066458778873,
    0.362683783378362, 0.362683783378362, 0.3137066458778873,
    0.2223810344533745, 0.1012285362903763];
  const KEYS = ['L_inf', 'A_F', 'q_F', 'A_0', 'A_1', 'c_K', 'q_K'];

  // Integral of k(age) over [a,b], stable across q_K = 1 and short intervals.
  function kernelIntegral(a, b, c, q) {
    if (b <= a) return 0;
    const logBase = Math.log1p(c * a);
    const width = Math.log1p(c * (b - a) / (1 + c * a));
    const z = (1 - q) * width;
    const exprel = Math.abs(z) < 1e-7 ? 1 + z / 2 + z * z / 6 : Math.expm1(z) / z;
    return Math.exp((1 - q) * logBase) * width * exprel / c;
  }

  function scheduleFor(id, example = {}) {
    const H = example.total_steps || 10000, B = example.batch_size || 1;
    const peak = example.peak_learning_rate || 1, floor = example.final_learning_rate || .1;
    const warm = .8 * H, branch = .9 * H, middle = Math.sqrt(peak * floor);
    const slope = (peak - floor) / (.2 * H), a = (peak + floor) / 2, b = (peak - floor) / 2;
    const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
    let clock, rate, density, segments, boundaries = [];
    if (id === 'constant') {
      clock = t => peak * t;
      rate = () => peak;
      density = () => peak / B;
      segments = [{time_start: 0, time_end: peak * H, inverse_ratio: peak / B}];
    } else if (id === '811') {
      const first = peak * warm, second = first + middle * (branch - warm);
      clock = t => t <= warm ? peak * t : t <= branch ? first + middle * (t - warm) : second + floor * (t - branch);
      rate = t => t < warm ? peak : t < branch ? middle : floor;
      density = u => (u < first ? peak : u < second ? middle : floor) / B;
      boundaries = [first, second];
      segments = [
        {time_start: 0, time_end: first, inverse_ratio: peak / B},
        {time_start: first, time_end: second, inverse_ratio: middle / B},
        {time_start: second, time_end: clock(H), inverse_ratio: floor / B}
      ];
    } else if (id === 'wsd') {
      const first = peak * warm;
      clock = t => t <= warm ? peak * t : first + peak * (t - warm) - .5 * slope * (t - warm) ** 2;
      rate = t => t <= warm ? peak : peak - slope * (t - warm);
      // eta(t(u)) follows directly from the quadratic intrinsic clock.
      density = u => (u <= first ? peak : Math.sqrt(Math.max(floor * floor, peak * peak - 2 * slope * (u - first)))) / B;
      boundaries = [first];
    } else if (id === 'cosine') {
      clock = t => a * t + b * H / Math.PI * Math.sin(Math.PI * t / H);
      rate = t => a + b * Math.cos(Math.PI * t / H);
      density = u => {
        if (u <= 0) return peak / B;
        if (u >= a * H) return floor / B;
        // Invert the strictly increasing clock, not a discretized LR history.
        const target = u / H;
        let lo = 0, hi = 1, p = clamp(target / a, 0, 1);
        for (let i = 0; i < 24; i++) {
          const angle = Math.PI * p;
          const residual = a * p + b / Math.PI * Math.sin(angle) - target;
          const eta = a + b * Math.cos(angle);
          if (Math.abs(residual) < 2e-15) return eta / B;
          if (residual > 0) hi = p; else lo = p;
          const next = p - residual / eta;
          p = next > lo && next < hi ? next : (lo + hi) / 2;
        }
        return rate(p * H) / B;
      };
    } else throw new RangeError('Unknown LR schedule: ' + id);
    return {id, clock, rate, density, boundaries, segments, totalTime: clock(H)};
  }

  function basisAt(t, params, schedule) {
    if (t === 0) return { constant: 0, declining: 0 };
    const c = params.c_K, q = params.q_K, qf = params.q_F;
    const edges = [0, t];
    // Source changes on scale 1+u; kernel changes on scale 1/c + T-u.
    // Geometric partitions resolve both ends without a dense uniform time grid.
    for (let u = 1; u < t; u *= 2) edges.push(u);
    for (let age = 1 / c; age < t; age *= 2) edges.push(t - age);
    let constant = 0;
    for (const edge of schedule.boundaries) if (edge > 0 && edge < t) edges.push(edge);
    for (const seg of schedule.segments || []) {
      const lo = seg.time_start, hi = Math.min(t, seg.time_end);
      if (hi <= lo) continue;
      constant += seg.inverse_ratio * kernelIntegral(t - hi, t - lo, c, q);
      if (lo > 0 && lo < t) edges.push(lo);
      if (hi > 0 && hi < t) edges.push(hi);
    }
    edges.sort((a, b) => a - b);
    let declining = 0;
    for (let j = 1; j < edges.length; j++) {
      const lo = edges[j - 1], hi = edges[j];
      if (hi - lo <= Number.EPSILON * Math.max(1, t)) continue;
      const mid = (lo + hi) / 2, half = (hi - lo) / 2;
      let sum = 0, source = 0;
      for (let n = 0; n < NODES.length; n++) {
        const u = mid + half * NODES[n];
        const kernel = WEIGHTS[n] * schedule.density(u) * Math.exp(-q * Math.log1p(c * Math.max(0, t - u)));
        sum += kernel * Math.exp(-qf * Math.log1p(u));
        source += kernel;
      }
      declining += half * sum;
      if (!schedule.segments) constant += half * source;
    }
    return { constant, declining };
  }

  function create(data) {
    const defaults = Object.freeze(Object.fromEntries(data.parameters.map(p => [p.key, p.default])));
    const step = data.step, progress = step.map(t => t / data.example.total_steps);
    const initialLearningRate = data.example.peak_learning_rate;
    const scheduleIds = new Set(Object.keys(data.schedules));
    const schedules = new Map(), cache = new Map();
    function getSchedule(id, baseLearningRate) {
      if (!scheduleIds.has(id)) throw new RangeError('Unknown LR schedule: ' + id);
      if (!Number.isFinite(baseLearningRate) || baseLearningRate <= 0) {
        throw new RangeError('Base learning rate must be finite and positive');
      }
      const key = [id, baseLearningRate].join(',');
      if (!schedules.has(key)) {
        // Scale the entire LR path, preserving its shape and final/peak ratio.
        // Both the intrinsic clock and source density use this new schedule.
        const example = baseLearningRate === initialLearningRate ? data.example : {
          ...data.example,
          peak_learning_rate: baseLearningRate,
          final_learning_rate: data.example.final_learning_rate * (baseLearningRate / initialLearningRate)
        };
        const s = scheduleFor(id, example);
        if (schedules.size >= 12) schedules.delete(schedules.keys().next().value);
        schedules.set(key, Object.assign(s, {
          time: step.map(s.clock), learning_rate: step.map(s.rate),
          peak_learning_rate: baseLearningRate
        }));
      }
      return schedules.get(key);
    }
    function evaluate(values, scheduleId = 'constant', baseLearningRate = initialLearningRate) {
      const p = Object.assign({}, defaults, values);
      for (const key of KEYS) {
        if (!Number.isFinite(p[key]) || p[key] < 0 ||
            (['c_K', 'q_F', 'q_K'].includes(key) && p[key] === 0)) {
          throw new RangeError('Invalid surrogate parameter: ' + key);
        }
      }
      const schedule = getSchedule(scheduleId, baseLearningRate);
      const time = schedule.time;
      const key = [scheduleId, baseLearningRate, p.c_K, p.q_F, p.q_K].join(',');
      let basisCache = cache.get(key);
      if (!basisCache) {
        const b0 = new Float64Array(time.length), b1 = new Float64Array(time.length), clean = new Float64Array(time.length);
        for (let i = 0; i < time.length; i++) {
          const basis = basisAt(time[i], p, schedule);
          b0[i] = basis.constant; b1[i] = basis.declining;
          clean[i] = Math.exp(-p.q_F * Math.log1p(time[i]));
        }
        basisCache = {b0, b1, clean};
        if (cache.size >= 8) cache.delete(cache.keys().next().value);
        cache.set(key, basisCache);
      }
      const {b0, b1, clean} = basisCache;
      const loss = new Float64Array(time.length), forcing = new Float64Array(time.length),
        memory = new Float64Array(time.length);
      for (let i = 0; i < time.length; i++) {
        forcing[i] = p.A_F * clean[i];
        memory[i] = p.A_0 * b0[i] + p.A_1 * b1[i];
        loss[i] = p.L_inf + forcing[i] + memory[i];
      }
      return { step, progress, time, loss, forcing, memory, learning_rate: schedule.learning_rate,
        peak_learning_rate: schedule.peak_learning_rate,
        final_learning_rate: schedule.learning_rate[schedule.learning_rate.length - 1] };
    }
    return { defaults, evaluate };
  }
  return Object.freeze({ create, basisAt, kernelIntegral, scheduleFor });
});
