/* Figure 5 uses the observed [optimizer step, intrinsic time, loss] triples
   from the opening figure. Both panels and the readings share those triples. */
(() => {
  'use strict';
  const svgNS = 'http://www.w3.org/2000/svg';
  const labels = {
    zh: {
      all: '全部', select: '选择训练方案', step: '更新步数', time: '内在时间 T',
      loss: '验证 loss', lr: '调学习率，固定 batch size', batch: '调 batch size，固定学习率',
      schedule: '训练方案', end: '已结束', prefix: '共同训练阶段',
      inspect: '移动或轻点任一曲线，另一幅图会标出相同内在时间附近的观测点。',
      keyboard: '左右方向键移动，Home 和 End 跳到两端。',
      values: '验证 loss / 更新步数', fork: '分支起点'
    },
    en: {
      all: 'All', select: 'Select a schedule', step: 'Optimizer step', time: 'Intrinsic time T',
      loss: 'Validation loss', lr: 'LR schedule, fixed batch size', batch: 'Batch size schedule, fixed learning rate',
      schedule: 'Schedule', end: 'Run ended', prefix: 'Shared prefix',
      inspect: 'Hover or tap a curve to locate observations near the same intrinsic time in both panels.',
      keyboard: 'Use the arrow keys to move, or Home and End to jump to either end.',
      values: 'Validation loss / optimizer step', fork: 'Shared checkpoint'
    }
  };
  const schedules = [['wsd', 'WSD'], ['811', '8-1-1']];
  const plot = {left: 44, right: 364, top: 18, bottom: 205, width: 376, height: 252};
  const yDomain = [3.615, 3.728];
  const yTicks = [3.63, 3.67, 3.71];
  // Use the exact coordinate windows of the two published static panels.
  const clocks = [
    {domain: [1227724.8, 1593971.2], ticks: [1250000, 1400000, 1550000]},
    {domain: [6157.9568, 6983.8832], ticks: [6200, 6500, 6800]}
  ];
  function node(name, attrs = {}, content, isSvg = false) {
    const element = isSvg ? document.createElementNS(svgNS, name) : document.createElement(name);
    for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
    if (content !== undefined) element.textContent = content;
    return element;
  }
  const svg = (name, attrs, content) => node(name, attrs, content, true);
  const projectX = (value, axis) => {
    const [min, max] = clocks[axis].domain;
    return plot.left + (value - min) / (max - min) * (plot.right - plot.left);
  };
  const projectY = value => plot.bottom - (value - yDomain[0]) / (yDomain[1] - yDomain[0]) * (plot.bottom - plot.top);
  function nearest(points, value, axis) {
    let low = 0, high = points.length - 1;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (points[mid][axis] < value) low = mid + 1;
      else high = mid;
    }
    if (low > 0 && value - points[low - 1][axis] <= points[low][axis] - value) return points[low - 1];
    return points[low];
  }
  function init(root, data) {
    const t = labels[root.dataset.lang === 'zh' ? 'zh' : 'en'];
    const language = root.dataset.lang === 'zh' ? 'zh-CN' : 'en-US';
    const formatStep = new Intl.NumberFormat(language);
    const formatTime = new Intl.NumberFormat(language, {maximumFractionDigits: 2});
    const {prefix, series, fork} = data.observed;
    const rows = new Map();
    const runs = new Map([['prefix', prefix], ...Object.entries(series)]);
    const mount = root.querySelector('.figure5__mount');
    let filter = 'all', time = 6620;
    const visible = id => id === 'prefix' || filter === 'all' || id.startsWith(filter + '-');
    const lastTime = () => Math.max(...Array.from(runs, ([id, pts]) => visible(id) ? pts.at(-1)[1] : -Infinity));
    const toolbar = node('div', {class: 'figure5__toolbar'});
    const buttons = node('div', {class: 'figure5__buttons', role: 'group', 'aria-label': t.select});
    const filters = new Map();
    for (const [id, name] of [['all', t.all], ...schedules]) {
      const button = node('button', {type: 'button', 'aria-pressed': String(id === filter)}, name);
      button.addEventListener('click', () => {
        filter = id;
        time = Math.min(time, lastTime());
        for (const [key, b] of filters) b.setAttribute('aria-pressed', String(filter === key));
        for (const panel of panels) for (const [key, curve] of panel.curves) curve.style.display = visible(key) ? '' : 'none';
        update();
      });
      filters.set(id, button);
      buttons.append(button);
    }
    toolbar.append(node('span', {class: 'figure5__metric'}, t.loss), buttons);

    const charts = node('div', {class: 'figure5__charts'});
    const panels = clocks.map((clock, axis) => {
      const name = axis === 0 ? t.step : t.time;
      const chart = svg('svg', {class: 'figure5__plot', viewBox: '0 0 ' + plot.width + ' ' + plot.height,
        tabindex: 0, role: 'slider', 'aria-label': name + ' · ' + t.loss, 'aria-description': t.keyboard,
        'aria-valuemin': prefix[0][1], 'aria-orientation': 'horizontal'});
      chart.append(svg('title', {}, name + ' · ' + t.loss));
      const grid = svg('g', {'aria-hidden': 'true'});
      for (const value of yTicks) {
        const y = projectY(value);
        grid.append(svg('line', {class: 'figure5__gridline', x1: plot.left, x2: plot.right, y1: y, y2: y}));
        grid.append(svg('text', {x: plot.left - 7, y: y + 4, 'text-anchor': 'end'}, value.toFixed(2)));
      }
      grid.append(svg('path', {class: 'figure5__axis', d: 'M' + plot.left + ' ' + plot.top + 'V' + plot.bottom + 'H' + plot.right}));
      for (const value of clock.ticks) {
        const x = projectX(value, axis);
        grid.append(svg('line', {class: 'figure5__axis', x1: x, x2: x, y1: plot.bottom, y2: plot.bottom + 4}));
        grid.append(svg('text', {x, y: plot.bottom + 19, 'text-anchor': 'middle'}, axis === 0 ? (value / 1e6).toFixed(2) + 'M' : value));
      }
      grid.append(svg('text', {class: 'figure5__axis-label', x: (plot.left + plot.right) / 2, y: plot.height - 4, 'text-anchor': 'middle'}, name));
      const forkX = projectX(fork[axis], axis);
      grid.append(svg('line', {class: 'figure5__fork', x1: forkX, x2: forkX, y1: plot.top, y2: plot.bottom}));
      grid.append(svg('text', {class: 'figure5__fork-label', x: forkX + 3, y: plot.top - 2}, t.fork));
      chart.append(grid);
      const curves = new Map(), dots = new Map();
      const marks = svg('g', {'aria-hidden': 'true'});
      const guide = svg('line', {class: 'figure5__guide', y1: plot.top, y2: plot.bottom});
      if (axis === 1) marks.append(guide);
      for (const key of ['prefix', 'wsd-batch', '811-batch', 'wsd-lr', '811-lr']) {
        const pts = runs.get(key);
        const wide = key.endsWith('batch');
        const color = 'var(--f5-' + key + ')';
        const curve = svg('path', {class: 'figure5__curve', 'data-run': key, stroke: color,
          'stroke-width': wide ? 3.6 : 1.9,
          d: pts.map((p, i) => (i ? 'L' : 'M') + projectX(p[axis], axis).toFixed(2) + ',' + projectY(p[2]).toFixed(2)).join('')});
        chart.append(curve);
        curves.set(key, curve);
        const dot = svg('circle', {class: 'figure5__dot', 'data-run': key, fill: color, r: wide ? 5.7 : 3.4});
        marks.append(dot);
        dots.set(key, dot);
      }
      chart.append(marks);
      function inspect(event) {
        // The two training clocks are monotone in each recorded trajectory.
        // Choose a real nearby point in screen space, then carry its time to both panels.
        const matrix = chart.getScreenCTM();
        if (!matrix) return;
        const position = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
        if (position.x < plot.left - 2 || position.x > plot.right + 2 || position.y < plot.top - 2 || position.y > plot.bottom + 2) return;
        const shown = Array.from(runs).filter(([id]) => visible(id));
        const rawX = clock.domain[0] + (position.x - plot.left) / (plot.right - plot.left) * (clock.domain[1] - clock.domain[0]);
        const maxX = Math.max(...shown.map(([, pts]) => pts.at(-1)[axis]));
        const x = Math.max(prefix[0][axis], Math.min(maxX, rawX));
        let minDistance = Infinity, best;
        for (const [, pts] of shown) {
          if (x < pts[0][axis] || x > pts.at(-1)[axis]) continue;
          const p = nearest(pts, x, axis);
          const distance = axis === 1 ? Math.abs(p[1] - x)
            : Math.hypot(projectX(p[axis], axis) - position.x, projectY(p[2]) - position.y);
          if (distance < minDistance) { minDistance = distance; best = p; }
        }
        if (best && time !== best[1]) { time = best[1]; update(); }
      }
      chart.addEventListener('pointerdown', inspect);
      chart.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') inspect(e); });
      chart.addEventListener('keydown', event => {
        const start = prefix[0][1], stop = lastTime(), delta = (stop - start) / 160;
        const steps = {ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1};
        if (event.key === 'Home') time = start;
        else if (event.key === 'End') time = stop;
        else if (Object.hasOwn(steps, event.key)) time = Math.max(start, Math.min(stop, time + steps[event.key] * delta));
        else return;
        event.preventDefault();
        update();
      });
      charts.append(chart);
      return {chart, curves, dots, guide};
    });

    const readout = node('div', {class: 'figure5__readout'});
    const heading = node('div', {class: 'figure5__heading'});
    const coordinate = node('strong');
    heading.append(coordinate, node('span', {}, t.values));
    const table = node('table', {class: 'figure5__table', 'aria-label': t.values});
    const header = table.createTHead().insertRow();
    for (const label of [t.schedule, t.lr, t.batch]) header.append(node('th', {scope: 'col'}, label));
    const body = table.createTBody();
    for (const [id, name] of schedules) {
      const row = body.insertRow();
      row.append(node('th', {scope: 'row'}, name));
      const cells = new Map();
      for (const method of ['lr', 'batch']) {
        const key = id + '-' + method;
        const cell = row.insertCell();
        const swatch = node('i', {'aria-hidden': 'true', style: 'background:var(--f5-' + key + ')'});
        const loss = node('b'), step = node('span');
        cell.append(swatch, loss, step);
        cells.set(key, {loss, step});
      }
      rows.set(id, {row, cells});
    }
    const shared = node('div', {class: 'figure5__shared'});
    readout.append(heading, table, shared, node('div', {class: 'figure5__hint'}, t.inspect));
    mount.replaceChildren(toolbar, charts, readout);

    function update() {
      const atPrefix = time <= fork[1];
      const fmtTime = formatTime.format(time);
      coordinate.textContent = 'T ≈ ' + fmtTime;
      const points = new Map();
      for (const [key, pts] of runs) {
        if (!visible(key) || (key === 'prefix') !== atPrefix || time > pts.at(-1)[1]) continue;
        points.set(key, nearest(pts, time, 1));
      }
      // The right guide marks the comparison time. Dots use each run's own
      // plotted time and loss; beyond a run's endpoint its readout is empty.
      const accessible = ['T ' + fmtTime];
      for (const [key, p] of points) {
        const label = key === 'prefix' ? t.prefix : key.replace('811', '8-1-1').replace('wsd', 'WSD').replace('-lr', ' LR').replace('-batch', ' batch');
        accessible.push(label + ' ' + t.loss + ' ' + p[2].toFixed(4) + ', ' + t.step + ' ' + formatStep.format(p[0]));
      }
      panels.forEach(({chart, dots, guide}, axis) => {
        chart.setAttribute('aria-valuemax', lastTime());
        chart.setAttribute('aria-valuenow', time);
        chart.setAttribute('aria-valuetext', accessible.join('. '));
        if (axis === 1) {
          guide.setAttribute('x1', projectX(time, axis));
          guide.setAttribute('x2', projectX(time, axis));
        }
        for (const [key, dot] of dots) {
          const p = points.get(key);
          dot.style.display = p ? '' : 'none';
          if (p) { dot.setAttribute('cx', projectX(p[axis], axis)); dot.setAttribute('cy', projectY(p[2])); }
        }
      });
      for (const [id, {row, cells}] of rows) {
        row.hidden = filter !== 'all' && filter !== id;
        for (const [key, cell] of cells) {
          const p = points.get(key);
          cell.loss.textContent = p ? p[2].toFixed(4) : (atPrefix ? '—' : t.end);
          cell.step.textContent = p ? ' / ' + formatStep.format(p[0]) : '';
        }
      }
      shared.hidden = !atPrefix;
      if (atPrefix) {
        const p = points.get('prefix');
        shared.textContent = t.prefix + ' · ' + p[2].toFixed(4) + ' / ' + formatStep.format(p[0]);
      }
    }
    update();
    root.dataset.figure5Ready = 'true';
  }

  for (const root of document.querySelectorAll('[data-figure5]')) {
    const load = async () => {
      try {
        const response = await fetch(root.dataset.src);
        if (!response.ok) return;
        init(root, await response.json());
      } catch { /* The source figures remain visible if the measured data cannot load. */ }
    };
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(entries => {
        if (!entries.some(entry => entry.isIntersecting)) return;
        observer.disconnect();
        load();
      }, {rootMargin: '500px'});
      observer.observe(root);
    } else load();
  }
})();
