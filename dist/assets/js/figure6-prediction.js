(() => {
  'use strict';

  const copy = {
    en: {
      fit: '8-1-1 fit', wsd: 'WSD prediction', sensitivity: 'Exponent sensitivity',
      loss: 'Validation loss', error: 'Relative error · log scale', time: 'Intrinsic time T',
      exponent: 'Memory exponent q_K', fork: 'Fork', measured: 'Measured loss',
      fitted: 'Fitted surrogate', frozen: 'Frozen prediction', batch: 'WSD · batch schedule',
      lr: 'WSD · LR schedule',
      help: 'Hover or tap to inspect a curve. The loss panels follow the same intrinsic time. Use the arrow keys to step through the data.',
      smoothing: 'Values follow the displayed curves, with the same post-fork smoothing as the paper figure.',
      metric: 'Each curve shows its post-fork mean Huber loss on log validation loss, divided by its own minimum.',
      detail: 'Interactive plot'
    },
    zh: {
      fit: '8-1-1 拟合', wsd: 'WSD 预测', sensitivity: '记忆指数敏感性',
      loss: '验证 loss', error: '相对误差 · 对数轴', time: '内在时间 T',
      exponent: '记忆指数 q_K', fork: '分叉', measured: '实测 loss',
      fitted: '拟合曲线', frozen: '冻结参数的预测', batch: 'WSD · batch size 调度',
      lr: 'WSD · 学习率调度',
      help: '悬停或轻点可读数。两张 loss 图按同一内在时间联动，方向键可逐点查看。',
      smoothing: '读数取自图中曲线，分叉后的平滑处理与论文原图一致。',
      metric: '每条曲线取分叉后 log 验证 loss 的平均 Huber 误差，再除以这条曲线的最小值。',
      detail: '交互图'
    }
  };

  function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content) node.textContent = content;
    return node;
  }
  function svgElement(tag, attributes = {}, content) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (content !== undefined) displayText(node, content);
    return node;
  }
  function displayText(node, value) {
    const parts = String(value).split('q_K');
    if (parts.length === 1) {
      node.textContent = parts[0];
      return;
    }
    const sub = node.namespaceURI === 'http://www.w3.org/2000/svg'
      ? svgElement('tspan', {'baseline-shift':'sub', 'font-size':'9px'}, '𝒦')
      : element('sub', '', '𝒦');
    node.replaceChildren(document.createTextNode(parts[0] + 'q'), sub, document.createTextNode(parts[1]));
  }
  function nearest(points, value) {
    let lo = 0, hi = points.length - 1;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (points[mid][0] < value) lo = mid + 1;
      else hi = mid;
    }
    return lo && value - points[lo - 1][0] < points[lo][0] - value ? lo - 1 : lo;
  }
  function ticks(min, max, count) {
    const target = (max - min) / count;
    const power = 10 ** Math.floor(Math.log10(target));
    const step = [1, 2, 2.5, 5, 10].reduce((best, v) =>
      Math.abs(v * power - target) < Math.abs(best * power - target) ? v : best, 1) * power;
    const result = [];
    for (let i = Math.ceil(min / step - 1e-9); i * step < max + step * 1e-9; i++)
      result.push(Number((i * step).toPrecision(10)));
    return result;
  }
  function color(node, key) {
    node.style.setProperty('--f6-series', 'var(--f6-' + key + ')');
    return node;
  }
  function coordinate(key, point) {
    return key === 'sensitivity' ? 'q_K = ' + Number(point[0].toFixed(3)) : 'T = ' + point[0].toFixed(2);
  }
  function valueText(key, value) {
    return key === 'sensitivity' ? value.toFixed(value < 1.1 ? 4 : 3) + '×' : value.toFixed(4);
  }

  async function enhance(figure) {
    const mount = figure.querySelector('[data-figure6-panels]');
    if (!mount) return;
    const response = await fetch(figure.dataset.src);
    if (!response.ok) throw new Error('Figure 6 data: ' + response.status);
    const data = await response.json();
    const c = copy[figure.dataset.lang] || copy.en;
    const series = {
      fit: [[c.measured, 'apricot', 3], [c.fitted, 'orange', 4, true]],
      wsd: [[c.measured, 'sky', 3], [c.frozen, 'blue', 4, true]],
      sensitivity: [[c.fit, 'orange', 1], [c.batch, 'wsd-batch', 2], [c.lr, 'wsd-lr', 3]]
    };
    const panels = [];
    const grid = element('div', 'f6-panels');
    let hover = null, pinned = null;

    for (const key of Object.keys(series)) {
      const points = data[key].points;
      if (!points?.length) throw new Error('Missing Figure 6 series ' + key);
      const profile = key === 'sensitivity';
      const section = element('div', 'f6-panel');
      const heading = element('div', 'f6-heading', c[key]);
      const axisTitle = element('div', 'f6-axis-title', profile ? c.error : c.loss);
      axisTitle.title = profile ? c.metric : c.smoothing;
      const svg = svgElement('svg', { class: 'f6-chart', tabindex: 0, role: 'slider',
        'aria-label': c[key] + ' · ' + (profile ? c.exponent : c.time),
        'aria-valuemin': points[0][0], 'aria-valuemax': points.at(-1)[0],
        'aria-description': c.help + ' ' + axisTitle.title });
      const readout = element('div', 'f6-coordinate');
      const legend = element('div', 'f6-legend');
      const curves = series[key].map(([label, hue, column, dashed]) => {
        const row = element('div', 'f6-key');
        const swatch = color(element('i', dashed ? 'f6-key-model' : ''), hue);
        const number = element('span', 'f6-value');
        row.append(swatch, element('span', '', label), number);
        legend.append(row);
        return {label, hue, column, dashed, number};
      });
      section.append(heading, axisTitle, svg, readout, legend);
      grid.append(section);
      const panel = {key, points, profile, curves, svg, readout, reference: profile ? 1 : data.forkT};
      panels.push(panel);
      setAccessibleValue(panel, points[nearest(points, panel.reference)]);
    }
    grid.append(element('div', 'f6-status', c.help));
    mount.before(grid);
    mount.hidden = true;
    try {
      resize();
    } catch (error) {
      grid.remove();
      mount.hidden = false;
      throw error;
    }
    mount.remove();

    function setAccessibleValue(panel, row) {
      panel.svg.setAttribute('aria-valuenow', row[0]);
      const values = panel.curves.map(s => s.label + ' ' + valueText(panel.key, row[s.column]));
      panel.svg.setAttribute('aria-valuetext', [coordinate(panel.key, row), ...values].join(', '));
    }

    function render(panel) {
      const {svg, points, curves, profile} = panel;
      const width = svg.clientWidth, height = svg.clientHeight;
      if (width < 90 || !height || (panel.width === width && panel.height === height)) return;
      panel.width = width;
      panel.height = height;
      const left = profile ? 29 : 37, right = width - 12, top = 20, bottom = height - 42;
      const [xmin, xmax] = profile ? [points[0][0], points.at(-1)[0]] : data.viewT;
      let low = Infinity, high = -Infinity;
      const convert = profile ? Math.log10 : v => v;
      for (const row of points) {
        for (const {column} of curves) {
          const v = convert(row[column]);
          low = Math.min(low, v);
          high = Math.max(high, v);
        }
      }
      const pad = Math.max((high - low) * .07, 1e-5);
      low -= pad;
      high += pad;
      const x = v => left + (v - xmin) / (xmax - xmin) * (right - left);
      const y = v => bottom - (convert(v) - low) / (high - low) * (bottom - top);
      panel.plot = {left, right, top, bottom, xmin, xmax, x, y};
      svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
      svg.replaceChildren(svgElement('title', {}, c[panel.key] + ' · ' + c.detail));
      const yTicks = profile ? [1, 2, 5, 10, 20, 50, 100].filter(v => convert(v) >= low && convert(v) <= high)
        : ticks(low, high, 4);
      const yPrecision = profile || yTicks.length < 2 ? 2 :
        Math.max(2, String(Number((yTicks[1] - yTicks[0]).toPrecision(8))).split('.')[1]?.length || 0);
      for (const v of yTicks) {
        svg.append(svgElement('line', {x1:left, x2:right, y1:y(v), y2:y(v), class:'f6-grid'}),
          svgElement('text', {x:left - 5, y:y(v) + 4, 'text-anchor':'end'}, profile ? v : v.toFixed(yPrecision)));
      }
      svg.append(svgElement('path', {d:'M' + left + ',' + top + 'V' + bottom + 'H' + right, class:'f6-axis'}));
      const xTicks = profile ? [.6, 1, 1.4, 1.6] : ticks(xmin, xmax, 3);
      for (const v of xTicks) {
        if (v < xmin || v > xmax) continue;
        svg.append(svgElement('line',{x1:x(v), x2:x(v), y1:bottom, y2:bottom + 4, class:'f6-axis'}),
          svgElement('text',{x:x(v), y:bottom + 19, 'text-anchor':'middle'}, String(v)));
      }
      const guide = x(panel.reference);
      svg.append(svgElement('line',{x1:guide, x2:guide, y1:top, y2:bottom, class:'f6-reference'}),
        svgElement('text',{x:guide, y:top - 5, 'text-anchor':'middle', class:'f6-ref-label'}, profile ? 'q_K = 1' : c.fork),
        svgElement('text',{x:(left + right) / 2, y:height - 3, 'text-anchor':'middle'}, profile ? c.exponent : c.time));
      for (const s of curves) {
        const path = points.map((row,i) =>
          (i === 0 ? 'M' : 'L') + x(row[0]).toFixed(2) + ',' + y(row[s.column]).toFixed(2)
        ).join('');
        const trace = color(svgElement('path', {d: path, class: 'f6-trace'}), s.hue);
        if (s.dashed) trace.classList.add('f6-model');
        if (s.hue === 'wsd-batch') trace.classList.add('f6-batch');
        svg.append(trace);
      }
      panel.overlay = svgElement('g', {'pointer-events':'none'});
      svg.append(panel.overlay);
    }

    function inspect() {
      const selection = hover || pinned;
      for (const panel of panels) {
        if (!panel.overlay) continue;
        const {points, curves} = panel;
        const matches = selection && selection.profile === panel.profile &&
          selection.x >= points[0][0] && selection.x <= points.at(-1)[0];
        const row = matches ? points[nearest(points, selection.x)] : null;
        if (row === panel.active) continue;
        panel.active = row;
        panel.overlay.replaceChildren();
        displayText(panel.readout, row ? coordinate(panel.key, row) : '');
        for (const s of curves) s.number.textContent = row ? valueText(panel.key, row[s.column]) : '';
        if (!row) continue;
        setAccessibleValue(panel, row);
        const {x, y, top, bottom} = panel.plot;
        const cx = x(row[0]);
        panel.overlay.append(svgElement('line', {x1:cx, x2:cx, y1:top, y2:bottom, class:'f6-cursor'}));
        for (const s of curves) panel.overlay.append(color(svgElement('circle',
          {cx, cy:y(row[s.column]), r:s.dashed ? 2.8 : 3.7, class:'f6-dot'}), s.hue));
      }
    }

    function locate(panel, event) {
      if (!panel.plot) return null;
      const {left, right, top, bottom, xmin, xmax} = panel.plot;
      const rect = panel.svg.getBoundingClientRect();
      const px = (event.clientX - rect.left) * panel.width / rect.width;
      const py = (event.clientY - rect.top) * panel.height / rect.height;
      if (px < left || px > right || py < top || py > bottom) return null;
      return {profile:panel.profile, x:panel.points[nearest(panel.points, xmin + (px - left) / (right - left) * (xmax - xmin))][0]};
    }
    for (const panel of panels) {
      const {svg, points} = panel;
      svg.addEventListener('pointermove', event => {
        if (event.pointerType === 'touch') return;
        hover = locate(panel, event);
        inspect();
      });
      svg.addEventListener('pointerleave', () => { hover = null; inspect(); });
      svg.addEventListener('click', event => {
        const hit = locate(panel, event);
        if (!hit) return;
        pinned = pinned?.profile === hit.profile && pinned.x === hit.x ? null : hit;
        hover = null;
        inspect();
      });
      svg.addEventListener('focus', () => {
        if (!svg.matches(':focus-visible')) return;
        if (pinned?.profile !== panel.profile) {
          pinned = {profile:panel.profile, x:points[nearest(points, panel.reference)][0]};
          hover = null;
          inspect();
        }
      });
      svg.addEventListener('keydown', event => {
        if (event.key === 'Escape') { hover = pinned = null; inspect(); return; }
        if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
        event.preventDefault();
        const selection = hover || pinned;
        const from = nearest(points, selection?.profile === panel.profile ? selection.x : panel.reference);
        let index = from + (event.key === 'ArrowLeft' ? -1 : 1);
        if (event.key === 'Home') index = 0;
        if (event.key === 'End') index = points.length - 1;
        pinned = {profile:panel.profile, x:points[Math.max(0, Math.min(points.length - 1, index))][0]};
        hover = null;
        inspect();
      });
    }

    function resize() {
      for (const panel of panels) {
        const lastOverlay = panel.overlay;
        render(panel);
        if (lastOverlay !== panel.overlay) panel.active = undefined;
      }
      inspect();
    }
    new ResizeObserver(resize).observe(grid);
  }

  function load(figure) {
    enhance(figure).catch(error => console.warn('Figure 6:', error));
  }
  const figures = document.querySelectorAll('[data-figure6]');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        load(entry.target);
      }
    }, {rootMargin:'600px 0px'});
    for (const figure of figures) observer.observe(figure);
  } else {
    for (const figure of figures) load(figure);
  }
})();
