/* One discrete update, with every contribution measured against the same initial total. */
(() => {
  'use strict';

  const svgNamespace = 'http://www.w3.org/2000/svg';
  let serial = 0;
  const labels = {
    en: {
      initial: 'What is each direction’s share just after the update?',
      remaining: 'How much of the initial total remains after ℓ steps?',
      select: 'Select a direction to highlight its band. Select it again to clear.',
      direction: i => 'Direction ' + i,
      steps: 'Steps since the update, ℓ',
      total: value => 'Total ' + value,
      summary: (step, value) => 'The bands sum to 100% at step 0 and ' + value + ' at step ' + step + '.',
      selected: (i, step, value) => 'Direction ' + i + ' contributes ' + value + ' of the initial total at step ' + step + '.',
      cleared: 'All directions are shown at full color.'
    },
    zh: {
      initial: '刚更新时，各方向占多少？',
      remaining: '经过 ℓ 步后，还剩初始总量的多少？',
      select: '点选方向可高亮对应色带，再次点选可取消。',
      direction: i => '方向 ' + i,
      steps: '更新后经过的步数 ℓ',
      total: value => '合计 ' + value,
      summary: (step, value) => '第 0 步各色带合计为 100%，第 ' + step + ' 步合计为 ' + value + '。',
      selected: (i, step, value) => '第 ' + step + ' 步，方向 ' + i + ' 的贡献占初始总量的 ' + value + '。',
      cleared: '所有方向均已恢复原色。'
    }
  };

  function element(tag, name, text) {
    const node = document.createElement(tag);
    node.className = 'single-injection-' + name;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function svgElement(tag, attributes) {
    const node = document.createElementNS(svgNamespace, tag);
    Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
    return node;
  }

  function percent(value) {
    const p = 100 * value;
    if (p > 0 && p < 0.05) return '<0.1%';
    return Number(p.toFixed(1)) + '%';
  }

  function computeBands({eigenvalues, retention, maxLag}) {
    if (!Array.isArray(eigenvalues) || !Array.isArray(retention) ||
        !eigenvalues.length || eigenvalues.length !== retention.length ||
        !Number.isInteger(maxLag) || maxLag < 1 ||
        !eigenvalues.every(value => Number.isFinite(value) && value >= 0) ||
        !retention.every(value => Number.isFinite(value) && value >= 0 && value <= 1)) {
      throw new Error('Invalid discrete single-injection model.');
    }
    const largest = Math.max(...eigenvalues);
    if (largest === 0) throw new Error('The initial injection must have positive total weight.');
    // The shared η²/B and rescaling by largest² cancel in the normalization.
    const weights = eigenvalues.map(value => (value / largest) ** 2);
    const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
    const bands = weights.map((weight, index) => ({
      number: index + 1, share: weight / weightSum, retention: retention[index]
    })).sort((a, b) => b.share - a.share);

    const total = Array(maxLag + 1).fill(0);
    // Accumulate bottom-up so the top-to-bottom stack matches the order of the buttons.
    for (let i = bands.length - 1; i >= 0; i--) {
      const band = bands[i];
      const lower = total.slice();
      const points = total.map((base, lag) => {
        const upper = base + band.share * band.retention ** lag;
        total[lag] = upper;
        return lag + ',' + (100 * (1 - upper));
      });
      for (let lag = maxLag; lag >= 0; lag--) points.push(lag + ',' + (100 * (1 - lower[lag])));
      band.path = 'M' + points.join(' L') + ' Z';
    }
    return {bands, total};
  }

  function renderSingleInjection(container, model, lang, id) {
    const copy = labels[lang] || labels.en;
    const {bands, total} = computeBands(model);
    const {maxLag} = model;
    const prefix = id || 'single-injection-' + (++serial);
    const root = element('div', 'view');
    const left = element('div', 'panel');
    const right = element('div', 'panel');
    const leftTitle = element('h4', 'heading', copy.initial);
    const rightTitle = element('h4', 'heading', copy.remaining);
    leftTitle.id = prefix + '-initial-title';
    rightTitle.id = prefix + '-remaining-title';

    const directions = element('div', 'directions');
    directions.setAttribute('role', 'group');
    directions.setAttribute('aria-labelledby', leftTitle.id);
    const hint = element('div', 'hint', copy.select);
    hint.id = prefix + '-direction-hint';
    directions.setAttribute('aria-describedby', hint.id);
    left.append(leftTitle, directions, hint);

    const chart = element('div', 'chart');
    chart.id = prefix + '-remaining-chart';
    chart.setAttribute('role', 'img');
    chart.setAttribute('aria-labelledby', rightTitle.id);
    const summary = element('span', 'visually-hidden', copy.summary(maxLag, percent(total[maxLag])));
    summary.id = prefix + '-chart-summary';
    chart.setAttribute('aria-describedby', summary.id);
    const plot = element('div', 'plot');
    const svg = svgElement('svg', {
      class: 'single-injection-svg', viewBox: '0 0 ' + maxLag + ' 100',
      preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false'
    });
    const path = (d, name) => svgElement('path', {
      d, class: 'single-injection-' + name, 'vector-effect': 'non-scaling-stroke'
    });

    for (const tick of [0, 25, 50, 75, 100]) {
      svg.append(path('M0,' + (100 - tick) + ' H' + maxLag, 'grid'));
      const label = element('span', 'y-tick', tick + '%');
      label.style.bottom = tick + '%';
      plot.append(label);
    }
    const tickStep = Math.max(1, Math.round(maxLag / 4));
    const xTicks = [];
    for (let lag = 0; lag < maxLag; lag += tickStep) xTicks.push(lag);
    xTicks.push(maxLag);
    xTicks.forEach(lag => {
      const label = element('span', 'x-tick', String(lag));
      label.style.left = (100 * lag / maxLag) + '%';
      plot.append(label);
    });

    const status = element('span', 'visually-hidden');
    status.setAttribute('role', 'status');
    const outline = path('', 'selected-outline');
    const buttons = [];
    const shapes = [];
    let selected = -1;
    function select(index) {
      selected = selected === index ? -1 : index;
      if (selected < 0) {
        delete root.dataset.selected;
        outline.setAttribute('d', '');
        status.textContent = copy.cleared;
      } else {
        const band = bands[selected];
        root.dataset.selected = String(band.number);
        outline.setAttribute('d', band.path);
        status.textContent = copy.selected(band.number, maxLag, percent(band.share * band.retention ** maxLag));
      }
      buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === selected)));
      shapes.forEach((shape, i) => shape.classList.toggle('single-injection-highlighted', i === selected));
    }

    bands.forEach((band, index) => {
      const paleMix = bands.length > 1 ? 100 * index / (bands.length - 1) : 0;
      const color = 'color-mix(in srgb, var(--single-injection-pale) ' + paleMix + '%, var(--single-injection-deep))';
      const shape = path(band.path, 'band');
      shape.dataset.direction = String(band.number);
      shape.style.setProperty('--single-injection-tone', color);
      svg.append(shape);
      shapes.push(shape);

      const button = element('button', 'direction');
      button.type = 'button';
      button.dataset.direction = String(band.number);
      button.style.setProperty('--single-injection-tone', color);
      button.setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-controls', chart.id);
      button.setAttribute('aria-label', copy.direction(band.number) + ', ' + percent(band.share));
      const name = element('span', 'name');
      name.append(element('i', 'symbol', 'û'), element('sub', 'subscript', String(band.number)));
      const track = element('span', 'track');
      const fill = element('span', 'bar');
      fill.style.width = (100 * band.share) + '%';
      track.append(fill);
      button.append(element('span', 'swatch'), name, track, element('span', 'percent', percent(band.share)));
      button.addEventListener('click', () => select(index));
      directions.append(button);
      buttons.push(button);
    });

    const sum = path('M' + total.map((value, lag) => lag + ',' + (100 * (1 - value))).join(' L'), 'sum');
    svg.append(outline, sum);
    const endpoint = element('span', 'endpoint', copy.total(percent(total[maxLag])));
    endpoint.style.bottom = (100 * total[maxLag]) + '%';
    plot.append(svg, endpoint);
    chart.append(plot, element('div', 'x-title', copy.steps), summary);
    right.append(rightTitle, chart);
    root.append(left, right, status);
    container.replaceChildren(root);
  }

  window.renderSingleInjection = renderSingleInjection;
})();
