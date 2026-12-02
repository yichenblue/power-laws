/* Validation measurements from the paired 124M experiments. */
(() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const names = {sgd: 'SGD', adam: 'Adam'};
  const COPY = {
    en: {optimizer: 'Optimizer', both: 'Both', select: 'Decay starts at', all: 'All', trunk: 'Constant LR',
      tail: '8-1-1', loss: 'Validation loss', lr: 'Learning rate', relative: 'Learning rate / peak LR',
      tokens: 'Tokens (B)', overview: 'Select a checkpoint to inspect its two LR drops.',
      focused: 'The hollow marker shows the nearest measured constant-LR loss.',
      last: 'The constant-LR runs end at 5.20B tokens.', end: 'end', drop: 'Drop since fork',
      replay: '↻ Replay', play: '▶ Play', pause: 'Ⅱ Pause', read: 'Inspect a measured point',
      chart: 'Validation loss and learning rate by optimizer and checkpoint.', zoom: 'Inspect decay from',
      failed: 'The Adam data could not be loaded. Select Adam or Both to retry.'},
    zh: {optimizer: '优化器', both: '两者', select: '开始衰减时的 tokens', all: '全部', trunk: '恒定 LR',
      tail: '8-1-1', loss: 'Validation loss', lr: 'Learning rate', relative: '学习率 / 峰值学习率',
      tokens: 'Tokens（B）', overview: '选择 checkpoint 查看两次学习率下降。',
      focused: '空心点标出最近一次实测的恒定 LR loss。', last: '恒定 LR 主线在 5.20B tokens 处结束。',
      end: '终点', drop: '分叉后降幅', replay: '↻ 重播', play: '▶ 播放', pause: 'Ⅱ 暂停',
      read: '读取实测点', chart: '各优化器在所选 checkpoint 的验证损失与学习率。', zoom: '查看分叉点',
      failed: 'Adam 数据加载失败。可再次选择 Adam 或两者重试。'}
  };
  const make=(tag,attrs={},text)=>{const n=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);if(text!==undefined)n.textContent=text;return n;};
  const billion=v=>v/1e9;
  const checkpointLabel=b=>billion(b.forkTokens).toFixed(2)+'B';
  const formatX=v=>Number(v.toFixed(3)).toString();
  function near(points,tokens){let l=0,r=points.length-1;while(l<r){const m=(l+r)>>1;if(points[m].tokens<tokens)l=m+1;else r=m;}return l>0&&Math.abs(points[l-1].tokens-tokens)<Math.abs(points[l].tokens-tokens)?l-1:l;}
  function ticks(min,max,count=5){const raw=(max-min)/count,p=10**Math.floor(Math.log10(raw)),u=raw/p,step=(u<=1?1:u<=2?2:u<=2.5?2.5:u<=5?5:10)*p,arr=[];for(let v=Math.ceil(min/step)*step;v<=max+step*1e-6;v+=step)arr.push(+v.toPrecision(12));return arr;}
  function pathFor(points,x,y,min,max){
    const start=Math.max(0,near(points,min)-1),end=Math.min(points.length-1,near(points,max)+1),kept=[];
    let bucket=[],column=null;
    const flush=()=>{if(!bucket.length)return;let low=bucket[0],high=low;for(const i of bucket){if(points[i].loss<points[low].loss)low=i;if(points[i].loss>points[high].loss)high=i;}kept.push(...[...new Set([bucket[0],low,high,bucket[bucket.length-1]])].sort((a,b)=>a-b));bucket=[];};
    for(let i=start;i<=end;i++){const col=Math.floor(x(points[i].tokens));if(col!==column){flush();column=col;}bucket.push(i);}flush();
    return kept.map((i,j)=>(j?'L':'M')+x(points[i].tokens).toFixed(2)+','+y(points[i].loss).toFixed(2)).join(' ');
  }
  async function loadJSON(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Checkpoint data unavailable');
    return response.json();
  }

  function expandAdam(grid, data) {
    if (data.schema !== 'checkpoint-decay-aligned-v1' || data.branches.length !== grid.branches.length)
      throw new Error('Incompatible Adam grid');
    function align(points, loss) {
      if (points.length !== loss.length) throw new Error('Incompatible evaluation grid');
      return points.map((p, i) => ({...p, loss: loss[i]}));
    }
    return {meta: data.meta, trunk: align(grid.trunk, data.trunkLoss), branches: grid.branches.map((b, i) => {
      const raw = data.branches[i];
      if (raw.id !== b.id || raw.schedule[1].startStep !== b.forkStep ||
          raw.schedule[2].startStep !== b.secondDropStep || raw.schedule[2].endStep !== b.endStep)
        throw new Error('Incompatible checkpoint');
      return {...b, points: align(b.points, raw.loss), forkLoss: raw.loss[0],
        endLoss: raw.loss.at(-1), schedule: raw.schedule};
    })};
  }

  const fmtLR = value => value === 0 ? '0' : value < .001 ? Number(value.toPrecision(3)).toExponential().replace('e-', 'e−') : String(+value.toPrecision(3));
  const tokenText = point => billion(point.tokens).toFixed(3) + 'B';
  let serial = 0;
  async function mount(root) {
    const grid = await loadJSON(root.dataset.source);
    if (grid.schema !== 'checkpoint-decay-v1' || !grid.trunk.length) throw new Error('Invalid SGD grid');
    const c = COPY[root.dataset.lang] || COPY.en;
    const host = root.querySelector('.checkpoint-decay__interactive'), uid = 'checkpoint-' + (++serial);
    const runs = {sgd: grid};
    let mode = 'sgd', desired = mode, pendingAdam = null, branchIndex = -1;
    let index = 0, hover = null, playing = false, frame = 0, chart = null, lastWidth = 0;
    const selected = () => grid.branches[branchIndex];
    const active = () => mode === 'both' ? ['sgd', 'adam'] : [mode];
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const toolbar = (label, attr, choices) => '<div class="cd-toolbar"><span class="cd-control-label">' + label +
      '</span><div class="cd-choices" role="group" aria-label="' + label + '">' +
      choices.map(([key, text]) => '<button type="button" class="cd-choice" data-' + attr + '="' + key + '">' + text + '</button>').join('') + '</div></div>';
    host.innerHTML = '<div class="cd-filters">' + toolbar(c.optimizer, 'optimizer', [...Object.entries(names), ['both', c.both]]) +
      toolbar(c.select, 'choice', [['all', c.all], ...grid.branches.map(b => [b.id, checkpointLabel(b)])]) +
      '</div><div class="cd-legend"></div><svg class="cd-chart" role="group" aria-label="' + c.chart + '"></svg>' +
      '<div class="cd-transport" hidden><button type="button" class="cd-play"></button><input type="range" min="0" step="1" aria-label="' + c.read + '"><output class="cd-readout"></output></div><div class="cd-status" aria-live="polite"></div>';
    const svg = host.querySelector('svg'), transport = host.querySelector('.cd-transport');
    const slider = host.querySelector('input'), play = host.querySelector('.cd-play'), readout = host.querySelector('output');
    const status = host.querySelector('.cd-status'), legend = host.querySelector('.cd-legend');

    function stop() {
      playing = false;
      cancelAnimationFrame(frame);
      play.textContent = selected() && index === selected().points.length - 1 ? c.replay : c.play;
    }
    function refresh() {
      const branch = selected();
      root.dataset.selectedCheckpoint = branch?.id || 'all';
      root.dataset.optimizer = mode;
      host.querySelectorAll('[data-choice]').forEach(b => b.setAttribute('aria-pressed', b.dataset.choice === root.dataset.selectedCheckpoint));
      host.querySelectorAll('[data-optimizer]').forEach(b => b.setAttribute('aria-pressed', b.dataset.optimizer === mode));
      legend.innerHTML = active().flatMap(key => ['trunk', 'tail'].map(role =>
        '<span class="cd-key cd-' + key + ' cd-key-' + role + '">' + names[key] + ' · ' + c[role] + '</span>')).join('');
      transport.hidden = !branch;
      status.textContent = branch ? (branchIndex === grid.branches.length - 1 ? c.last : c.focused) : c.overview;
      if (branch) slider.max = branch.points.length - 1;
      render();
    }
    function choose(key) {
      stop();
      hover = null;
      branchIndex = grid.branches.findIndex(b => b.id === key);
      index = selected() ? selected().points.length - 1 : 0;
      refresh();
    }
    async function chooseOptimizer(key) {
      desired = key;
      stop();
      if (key !== 'sgd' && !runs.adam) {
        host.setAttribute('aria-busy', 'true');
        try {
          pendingAdam ??= loadJSON(root.dataset.adamSource).then(raw => expandAdam(grid, raw));
          runs.adam = await pendingAdam;
        } catch (err) {
          pendingAdam = null;
          if (desired === key) status.textContent = c.failed;
          return;
        } finally { host.removeAttribute('aria-busy'); }
      }
      if (desired !== key) return;
      mode = key;
      refresh();
    }
    const add = (parent, tag, attrs, text) => parent.appendChild(make(tag, attrs, text));
    const line = (parent, x1, y1, x2, y2, cls) => add(parent, 'line', {x1, y1, x2, y2, class: cls});
    const label = (parent, x, y, text, cls = '', anchor = 'start') => add(parent, 'text', {x, y, class: cls, 'text-anchor': anchor}, text);

    function render() {
      const w = svg.clientWidth, h = svg.clientHeight;
      if (w < 120) return;
      const branch = selected(), keys = active(), first = runs[keys[0]];
      const relative = mode === 'both', peak = relative ? 1 : first.meta.peakLR;
      const l = mode === 'adam' ? 55 : 47, r = w - 16, top = branch ? 56 : 38;
      const bottom = h - 177, lrTop = bottom + 68, lrBottom = h - 37;
      const tail = branch ? branch.endTokens - branch.forkTokens : 0;
      const min = branch ? branch.forkTokens - tail * .28 : grid.meta.overviewStartTokens;
      const max = branch ? branch.endTokens + tail * .045 : grid.branches.at(-1).endTokens * 1.025;
      let lo = Infinity, hi = -Infinity;
      for (const key of keys) {
        const run = runs[key], branches = branch ? [run.branches[branchIndex]] : run.branches;
        for (const points of [run.trunk, ...branches.map(b => b.points)])
          for (const p of points) if (p.tokens >= min && p.tokens <= max) {
            lo = Math.min(lo, p.loss); hi = Math.max(hi, p.loss);
          }
      }
      const span = Math.max(.025, hi - lo), ymin = lo - span * .12, ymax = hi + span * .22;
      const x = t => l + (t - min) / (max - min) * (r - l);
      const y = loss => bottom - (loss - ymin) / (ymax - ymin) * (bottom - top);
      const ly = lr => lrBottom - lr / (peak * 1.08) * (lrBottom - lrTop);
      chart = {l, r, top, bottom, lrBottom, x, y, ly, min, max};
      svg.replaceChildren();
      svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      const defs = add(svg, 'defs', {});
      function clip(name, y, height) {
        const clipPath = add(defs, 'clipPath', {id: uid + '-' + name});
        return add(clipPath, 'rect', {x: l, y, width: r - l, height});
      }
      clip('loss', top, bottom - top);
      const progress = clip('progress', top, bottom - top);
      const bg = add(svg, 'g', {}), plot = add(svg, 'g', {'clip-path': 'url(#' + uid + '-loss)'});
      const schedules = add(svg, 'g', {class: relative ? 'cd-relative' : 'cd-' + keys[0]});
      if (branch) {
        const b = first.branches[branchIndex];
        [b.forkTokens, b.secondDropTokens].forEach((t, i) => {
          const right = i ? b.endTokens : b.secondDropTokens;
          add(bg, 'rect', {x: x(t), y: top, width: x(right) - x(t), height: lrBottom - top, class: 'cd-stage', opacity: i ? .08 : .04});
          line(bg, x(t), top - 12, x(t), lrBottom, 'cd-guide');
          const value = b.schedule[i + 1].meanLR;
          const text = relative ? 'η / ηₚ ≈ ' + fmtLR(value / first.meta.peakLR) : 'η ≈ ' + fmtLR(value);
          label(svg, x(t) + 3, top - 18, text, 'cd-drop-label');
        });
      }
      ticks(ymin, ymax, 5).forEach(v => {
        line(bg, l, y(v), r, y(v), 'cd-grid'); label(svg, l - 7, y(v) + 4, v.toFixed(2), '', 'end');
      });
      ticks(billion(min), billion(max), w < 430 ? 3 : 5).forEach(v => {
        const xx = x(v * 1e9);
        line(bg, xx, top, xx, bottom, 'cd-grid cd-grid-minor'); line(svg, xx, lrBottom, xx, lrBottom + 4, 'cd-axis');
        label(svg, xx, lrBottom + 18, formatX(v), '', 'middle');
      });
      [peak, peak / 2, 0].forEach(v => {
        line(bg, l, ly(v), r, ly(v), 'cd-grid'); label(svg, l - 7, ly(v) + 4, fmtLR(v), '', 'end');
      });
      label(svg, l, 14, c.loss, 'cd-axis-title');
      label(svg, l, lrTop - 13, relative ? c.relative : c.lr, 'cd-axis-title');
      label(svg, r, h - 1, c.tokens, '', 'end');
      const trunkEnd = first.trunk.at(-1).tokens;
      line(schedules, l, ly(peak), x(Math.min(max, trunkEnd)), ly(peak), 'cd-curve cd-trunk cd-schedule');
      for (const b of branch ? [first.branches[branchIndex]] : first.branches) {
        let path = 'M' + x(b.forkTokens) + ',' + ly(peak);
        for (const s of b.schedule.slice(1)) {
          const lr = relative ? s.meanLR / first.meta.peakLR : s.meanLR;
          path += 'V' + ly(lr) + 'H' + x(s.endTokens);
        }
        add(schedules, 'path', {d: path, class: 'cd-curve cd-tail cd-schedule'});
      }
      for (const key of keys) {
        const run = runs[key], group = add(plot, 'g', {class: 'cd-' + key});
        add(group, 'path', {d: pathFor(run.trunk, x, y, min, max), class: 'cd-curve cd-trunk'});
        for (const b of branch ? [run.branches[branchIndex]] : run.branches) {
          const d = pathFor(b.points, x, y, min, max), cx = x(b.forkTokens), cy = y(b.forkLoss);
          add(group, 'path', {d, class: 'cd-curve cd-tail', opacity: branch ? .34 : 1});
          if (branch) {
            add(group, 'path', {d, class: 'cd-curve cd-tail', 'clip-path': 'url(#' + uid + '-progress)'});
            add(group, 'circle', {cx, cy, r: 4, class: 'cd-checkpoint'});
          } else {
            add(group, 'circle', {cx: x(b.endTokens), cy: y(b.endLoss), r: 2.3, class: 'cd-tip'});
            const marker = add(svg, 'g', {class: 'cd-' + key, 'data-fork': b.id, role: 'button', tabindex: 0,
              'aria-label': names[key] + ' · ' + c.zoom + ' ' + checkpointLabel(b)});
            add(marker, 'rect', {x: cx - 11, y: cy - 12, width: 22, height: 24, fill: 'transparent'});
            add(marker, 'circle', {cx, cy, r: 4.1, class: 'cd-checkpoint'});
            add(marker, 'circle', {cx, cy, r: 9, class: 'cd-focus-ring'});
            if (key === keys[0]) {
              line(marker, cx, cy - 7, cx, cy - 18, 'cd-axis');
              label(marker, Math.max(l + 16, Math.min(r - 18, cx)), cy - 22, checkpointLabel(b), 'cd-fork-label', 'middle');
            }
            marker.addEventListener('click', () => choose(b.id));
            marker.addEventListener('keydown', e => {
              if (e.key === 'Enter' || e.key === ' ') {e.preventDefault(); choose(b.id); host.querySelector('[data-choice="' + b.id + '"]').focus();}
            });
          }
        }
      }
      const directLabels = !branch && !relative && w >= 560;
      legend.hidden = directLabels;
      if (directLabels) {
        const group = add(svg, 'g', {class: 'cd-' + mode + ' cd-direct'});
        const point = first.trunk[near(first.trunk, min + .57 * (max - min))];
        const end = first.branches.at(-1);
        for (const [role, tokens, loss, offset] of [
          ['trunk', point.tokens, point.loss, 14], ['tail', end.endTokens, end.endLoss, -14]
        ]) {
          const px = x(tokens), py = y(loss);
          line(group, px, py - 3, px + offset, py - 18, 'cd-leader cd-direct-' + role);
          label(group, px + offset + Math.sign(offset) * 4, py - 18, names[mode] + ' · ' + c[role],
            'cd-direct-' + role, offset > 0 ? 'start' : 'end');
        }
      }
      if (branch) {
        chart.progress = progress;
        chart.cursor = add(svg, 'g', {'data-cursor': ''});
        updateCursor();
      }
      Object.assign(svg.dataset, {domainMin: min, domainMax: max, yMin: ymin, yMax: ymax});
    }
    function updateCursor() {
      const branch = selected();
      if (!branch || !chart?.cursor) return;
      const a = chart, cursor = a.cursor, keys = active(), i = hover ?? index;
      const focus = branch.points[i], xx = a.x(focus.tokens);
      a.progress.setAttribute('width', Math.max(0, a.x(branch.points[index].tokens) - a.l));
      cursor.replaceChildren();
      line(cursor, xx, a.top, xx, a.lrBottom, 'cd-cursor');
      const marks = [], readings = [], accessible = [];
      function mark(key, kind, p, ended = false) {
        const cx = a.x(p.tokens), cy = a.y(p.loss);
        const group = add(cursor, 'g', {class: 'cd-' + key, 'data-role': kind, 'data-tokens': p.tokens, 'data-loss': p.loss});
        const value = p.loss.toFixed(3);
        add(group, 'title', {}, names[key] + ' · ' + c[kind] + ' · ' + tokenText(p) + ' · ' + value);
        add(group, 'circle', {cx, cy, r: kind === 'trunk' ? 4.6 : 3.8, class: kind === 'trunk' ? 'cd-checkpoint' : 'cd-observation'});
        const text = value + (ended ? ' · ' + c.end : '');
        const side = cx + (ended ? 85 : 48) > a.r ? -1 : 1;
        marks.push({group, cx, cy, side, text, y: Math.max(a.top + 12, cy - 9), kind});
      }
      for (const key of keys) {
        const run = runs[key], b = run.branches[branchIndex], p = b.points[i], end = run.trunk.at(-1);
        // Trunk evaluations can be sparser than the decay evaluations. Mark the actual sample at its own x.
        const ended = p.tokens > end.tokens;
        const trunkPoint = ended ? end : run.trunk[near(run.trunk, p.tokens)];
        mark(key, 'trunk', trunkPoint, ended);
        mark(key, 'tail', p);
        const s = b.schedule.find(s => p.step < s.endStep) || b.schedule.at(-1);
        if (key === keys[0]) {
          const lr = mode === 'both' ? s.meanLR / run.meta.peakLR : s.meanLR;
          add(cursor, 'circle', {cx: xx, cy: a.ly(lr), r: 3.3, class: 'cd-observation ' + (mode === 'both' ? 'cd-relative' : 'cd-' + key)});
        }
        const tailValue = p.loss.toFixed(3), delta = (b.forkLoss - p.loss).toFixed(3);
        const trunkValue = ended ? '—' : trunkPoint.loss.toFixed(3);
        readings.push('<span class="cd-reading cd-' + key + '"><b>' + names[key] + '</b> · ' + c.trunk + ' <strong>' + trunkValue +
          '</strong> · 8-1-1 <strong>' + tailValue + '</strong> · ' + c.drop + ' ' + delta + ' · η ≈ ' + fmtLR(s.meanLR) + '</span>');
        accessible.push(names[key] + ', ' + c.trunk + ' ' + trunkValue + ', 8-1-1 ' + tailValue);
      }
      // Separate nearby labels (especially the two equal readings at the fork).
      // Markers keep their measured coordinates; displaced labels have a short leader.
      for (const side of [-1, 1]) {
        const list = marks.filter(m => m.side === side).sort((u, v) => u.y - v.y);
        for (let j = 0; j < list.length; j++) {
          const m = list[j];
          for (let k = 0; k < j; k++) if (Math.abs(list[k].cx - m.cx) < 74)
            m.y = Math.max(m.y, list[k].y + 15);
        }
        for (let j = list.length - 1; j >= 0; j--) {
          const m = list[j];
          m.y = Math.min(a.bottom - 2, m.y);
          for (let k = j + 1; k < list.length; k++) if (Math.abs(list[k].cx - m.cx) < 74)
            m.y = Math.min(m.y, list[k].y - 15);
        }
      }
      for (const m of marks) {
        const tx = m.cx + m.side * 9;
        if (Math.abs(m.y - m.cy) > 10 || m.y > m.cy + 1)
          line(m.group, m.cx + m.side * 3, m.cy, tx, m.y - 3, 'cd-leader');
        label(m.group, tx, m.y, m.text, 'cd-cursor-label cd-label-' + m.kind, m.side > 0 ? 'start' : 'end');
      }
      readout.innerHTML = '<span class="cd-tokens">' + tokenText(focus) + '</span>' + readings.join('');
      slider.value = index;
      slider.setAttribute('aria-valuetext', tokenText(branch.points[index]) + (i === index ? ', ' + accessible.join('. ') : ''));
      Object.assign(root.dataset, {selectedTokens: focus.tokens, selectedStep: focus.step,
        selectedLoss: runs[keys[0]].branches[branchIndex].points[i].loss});
      play.textContent = playing ? c.pause : (index === branch.points.length - 1 ? c.replay : c.play);
    }
    host.querySelectorAll('[data-choice]').forEach(b => b.addEventListener('click', () => choose(b.dataset.choice)));
    host.querySelectorAll('[data-optimizer]').forEach(b => b.addEventListener('click', () => chooseOptimizer(b.dataset.optimizer)));
    slider.addEventListener('input', () => {stop(); hover = null; index = Number(slider.value); updateCursor();});
    play.addEventListener('click', () => {
      const b = selected();
      if (!b || playing) {stop(); return;}
      if (index === b.points.length - 1) index = 0;
      hover = null;
      if (reduced.matches) {index = b.points.length - 1; updateCursor(); return;}
      playing = true;
      const started = performance.now(), from = b.points[index].tokens, distance = b.endTokens - from;
      const duration = 7500 * distance / (b.endTokens - b.forkTokens);
      const advance = now => {
        if (!playing) return;
        const fraction = Math.min(1, (now - started) / duration);
        index = near(b.points, from + fraction * distance);
        if (fraction === 1) stop();
        updateCursor();
        if (playing) frame = requestAnimationFrame(advance);
      };
      frame = requestAnimationFrame(advance);
    });
    function inspect(e) {
      if (!selected() || playing || !chart) return;
      const rect = svg.getBoundingClientRect(), px = e.clientX - rect.left, py = e.clientY - rect.top;
      if (px < chart.l || px > chart.r || py < chart.top || py > chart.lrBottom) return;
      const t = chart.min + (px - chart.l) / (chart.r - chart.l) * (chart.max - chart.min);
      hover = near(selected().points, t);
      if (e.buttons === 1) {index = hover; hover = null;}
      updateCursor();
    }
    svg.addEventListener('pointermove', inspect);
    svg.addEventListener('pointerdown', e => {if (selected() && e.button === 0) {stop(); inspect(e);}});
    svg.addEventListener('pointerleave', () => {hover = null; updateCursor();});
    document.addEventListener('visibilitychange', () => {if (document.hidden) stop();});
    new IntersectionObserver(entries => {if (!entries[0].isIntersecting) stop();}).observe(root);
    play.hidden = reduced.matches;
    reduced.addEventListener('change', () => {play.hidden = reduced.matches; if (reduced.matches) stop();});
    new ResizeObserver(() => {
      if (lastWidth !== svg.clientWidth) {lastWidth = svg.clientWidth; render();}
    }).observe(root);
    host.hidden = false;
    root.classList.add('is-ready');
    choose('all');
    document.dispatchEvent(new Event('research-figure-ready'));
  }
  document.querySelectorAll('[data-checkpoint-decay]').forEach(root => mount(root).catch(error => {
    root.classList.remove('is-ready');
    root.querySelector('.checkpoint-decay__interactive').hidden = true;
    console.warn('Checkpoint experiment retains its static figure.', error);
  }));
})();
