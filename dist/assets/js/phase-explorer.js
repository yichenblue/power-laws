/* Empirical fit coordinates on the paper map; selectable theoretical regions have idealized response curves. */
(() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const IDS = ['LM1','LM2','LM3','IM1','IM2','IM3','FB1','FB2','LLM'];
  const VIEWS = ['loss','single','cumulative'];
  const KEYS = ['forcing','memory','loss','kernel','forcingIntegral','kernelIntegral'];
  let serial = 0;
  // Original PDF coordinates: x unit 2 cm, y unit 1.25 cm.
  const PAPER_MAP = {
    LM1:[[0,0],[0,1],[1,1]],LM2:[[0,0],[1,0],[1,1]],
    LM3:[[1,0],[2.05,0],[2.05,1],[1,1]],
    IM1:[[0,1],[1,1],[1,2],[0,2]],IM2:[[1,1],[1,2],[2,2]],
    IM3:[[1,1],[2.05,1],[2.05,2],[2,2]],
    FB1:[[0,-.66],[1,-.66],[1,-.18],[0,-.18]],
    FB2:[[1,-.66],[2.05,-.66],[2.05,-.18],[1,-.18]],
    LLM:[[0,.88],[1,.88],[1,1.12],[0,1.12]]
  };
  const paperPosition = (x,y) => [18.056492+56.69363*x,92.10426-35.43351*y];
  const paperPoints = points => points.map(([x,y]) => paperPosition(x,y).join(',')).join(' ');
  const COPY = {
    en:{modes:['LLM fits','Theoretical phases'],modeLabel:'View',fitLabel:'Selected 8-1-1 fit',closeup:'Near the LM₁ / IM₁ boundary',fitPlot:'Fitted coordinates, enlarged. Select a labeled training run to read its exponents.',first:'Figure 1 fit',example:'Theoretical example',views:['Loss','Single response','Time integrals'],viewLabel:'Choose what to compare',phaseLabel:'Select a phase',phase:'Phase',
      family:{LM:'Long memory',IM:'Integrable memory',FB:'Finite bulk',boundary:'Boundary example'},
      time:'Intrinsic time T',mapX:'Forcing exponent qF',mapY:'Response exponent qK',flat:'Finite bulk',
      forcing:'Forcing F',memory:'Memory M',loss:'Loss R',kernel:'Single response k',intF:'Integrated F',intK:'Integrated k',
      axis:['Loss','Response','Time integrals'],chart:'Log–log chart. Hover or tap to inspect values, or use the left and right arrow keys. Press Escape to dismiss.',
      singleScope:'F is the forcing; k is the response to one injection, not accumulated memory M.',
      cumulativeScope:'Time integrals of F and k, not accumulated memory M or total loss.',
      lossScope:'Loss R equals forcing F plus accumulated memory M.',selected:'Selected',model:'Idealized surrogate'},
    zh:{modes:['LLM 拟合','理论相区'],modeLabel:'视图',fitLabel:'选中的 8-1-1 拟合',closeup:'LM₁ / IM₁ 交界附近',fitPlot:'拟合坐标的局部放大图。点选带标签的训练位置可读取两个指数。',first:'图 1 的拟合',example:'理论示例',views:['Loss','单次响应','时间积分'],viewLabel:'选择对比内容',phaseLabel:'选择区域',phase:'区域',
      family:{LM:'Long memory',IM:'Integrable memory',FB:'Finite bulk',boundary:'边界示例'},
      time:'Intrinsic time T',mapX:'Forcing 指数 qF',mapY:'单次响应指数 qK',flat:'Finite bulk',
      forcing:'Forcing F',memory:'Memory M',loss:'Loss R',kernel:'单次响应 k',intF:'F 的积分',intK:'k 的积分',
      axis:['Loss','响应','时间积分'],chart:'双对数坐标。悬停或点按查看数值，也可用左右方向键选择时刻。按 Escape 收起读数。',
      singleScope:'F 是 forcing，k 是单次注入的响应，不是累积 memory M。',
      cumulativeScope:'这里是 F 与 k 的时间积分，不是累积 memory M 或总 loss。',
      lossScope:'Loss R 等于 forcing F 与累积 memory M 之和。',selected:'已选择',model:'理想化 surrogate'}
  };
  const superscript = n => String(n).replace(/[0-9-]/g, c => ({'-':'⁻','0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹'})[c]);
  const power = n => n === 0 ? '1' : `10${superscript(n)}`;
  const number = value => {
    if (value === 0) return '0';
    if (value >= .01 && value < 1000) return Number(value.toPrecision(3)).toString();
    const exponent = Math.floor(Math.log10(value));
    let mantissa = Number((value / 10 ** exponent).toPrecision(3));
    return mantissa === 10 ? power(exponent + 1) : mantissa === 1 ? power(exponent) : `${mantissa}×${power(exponent)}`;
  };
  const svg = (tag, attrs = {}, value) => {
    const node = document.createElementNS(NS,tag);
    Object.entries(attrs).forEach(([key,item]) => node.setAttribute(key,item));
    if (value != null) node.textContent = value;
    return node;
  };
  const shortPhase = id => id === 'LLM' ? 'LLM' : `${id.slice(0,2)}${['₀','₁','₂','₃'][Number(id.slice(2))]}`;
  function validate(data) {
    if (data.schema !== 'phase-loss-explorer-v1' || !Array.isArray(data.time) || data.time.length < 2) throw new Error('Unsupported phase data.');
    if (!data.time.every((value,i) => Number.isFinite(value) && value > 0 && (!i || value > data.time[i-1]))) throw new Error('Invalid time axis.');
    if (!Array.isArray(data.fits) || data.fits[0]?.id !== 'owt300' ||
        !data.fits.every(fit => Number.isFinite(fit.qF) && Number.isFinite(fit.qK))) throw new Error('Missing LLM fits.');
    IDS.forEach(id => {
      if (!data.phases[id]) throw new Error('Missing phase.');
      KEYS.forEach(key => {
        const values = data.phases[id][key];
        if (!Array.isArray(values) || values.length !== data.time.length || !values.every(value => Number.isFinite(value) && value > 0)) throw new Error('Incomplete phase curve.');
      });
    });
  }
  function mount(root,data) {
    validate(data);
    const host = root.querySelector('.phase-explorer__interactive');
    if (!host) return;
    const c = COPY[root.dataset.lang === 'zh' ? 'zh' : 'en'];
    const uid = `phase-explorer-${++serial}`;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const times = data.time, logs = times.map(Math.log10), last = times.length - 1;
    let mode = 'fits', selectedFit = data.fits[0];
    let phase = 'LM1', view = 'loss', index = last, animation = 0, generation = 0, inspecting = false;
    let current = {...data.phases[phase]}, chartSize, previousWidth = 0;
    const rows = {
      loss:[['loss','loss',c.loss],['forcing','forcing',c.forcing],['memory','memory',c.memory]],
      single:[['forcing','forcing',c.forcing],['kernel','memory',c.kernel]],
      cumulative:[['forcingIntegral','forcing',c.intF],['kernelIntegral','memory',c.intK]]
    };
    // Fixed limits within each view make phase-to-phase comparisons meaningful.
    const domains = Object.fromEntries(VIEWS.map(mode => {
      let low = Infinity, high = -Infinity;
      IDS.forEach(id => rows[mode].forEach(([key]) => data.phases[id][key].forEach(value => {low = Math.min(low,value);high = Math.max(high,value);} )));
      return [mode,[Math.floor(Math.log10(low)),Math.log10(high) + .12]];
    }));
    host.innerHTML = `<div class="figure-options phase-explorer__modes" role="group" aria-label="${c.modeLabel}">
      <button class="figure-option" type="button" data-mode="fits" aria-pressed="true">${c.modes[0]}</button>
      <button class="figure-option" type="button" data-mode="theory" aria-pressed="false">${c.modes[1]}</button>
      </div><div class="phase-explorer__body">
      <div class="phase-explorer__regions">
        <div class="phase-explorer__panel-head"><span class="phase-explorer__control-label" data-selection-label>${c.fitLabel}</span>
          <div class="phase-explorer__heading"><span class="phase-explorer__name" data-name></span><span class="phase-explorer__parameters" data-parameters></span></div>
        </div>
        <div class="phase-explorer__map" role="group" aria-label="${c.phaseLabel}"></div>
      </div>
      <div class="phase-explorer__fits">
        <div class="phase-explorer__panel-head">
          <span class="phase-explorer__control-label">q<sub>K</sub> ≈ 1</span>
          <div class="phase-explorer__heading"><span class="phase-explorer__name">${c.closeup}</span></div>
        </div>
        <svg class="phase-explorer__closeup" viewBox="0 0 340 252" role="group" aria-label="${c.fitPlot}"></svg>
      </div>
      <div class="phase-explorer__main" hidden>
        <div class="phase-explorer__panel-head"><span class="phase-explorer__control-label" id="${uid}-views">${c.viewLabel}</span>
          <div class="figure-options" data-views role="group" aria-labelledby="${uid}-views">${VIEWS.map((key,i) => `<button type="button" class="figure-option" data-view="${key}" aria-pressed="${!i}">${c.views[i]}</button>`).join('')}</div>
        </div>
        <div class="phase-explorer__plot"><svg class="phase-explorer__chart" role="img" tabindex="0" aria-labelledby="${uid}-chart-title" aria-describedby="${uid}-scope"></svg>
          <div class="phase-explorer__tooltip" data-inspection hidden aria-hidden="true"></div></div>
        <div class="phase-explorer__legend" aria-hidden="true"></div>
      </div></div>
      <span class="phase-explorer__sr-only" id="${uid}-scope"></span><span class="phase-explorer__sr-only" aria-live="polite" aria-atomic="true" data-status></span>`;
    const q = selector => host.querySelector(selector);
    const map = q('.phase-explorer__map'), chart = q('.phase-explorer__chart');
    const tooltip = q('[data-inspection]');
    const viewButtons = [...host.querySelectorAll('[data-view]')];
    // Theme variants retain the paper's region fills and geometry; only the canvas
    // and labels outside the colored regions differ. CSS follows the page theme.
    const mapSvg = svg('svg',{viewBox:'0 0 160.48 120.88',class:'phase-explorer__paper-map'});
    const mapSource=root.dataset.mapSource;
    mapSvg.append(svg('image',{href:mapSource+'?v=20261126-marker',width:160.48,height:120.88,class:'phase-explorer__paper-art--light','aria-hidden':'true'}),
      svg('image',{href:mapSource.replace(/\.svg$/, '-dark.svg')+'?v=20261126-marker',width:160.48,height:120.88,class:'phase-explorer__paper-art--dark','aria-hidden':'true'}));
    const mapRegions = svg('g');mapSvg.append(mapRegions);map.append(mapSvg);
    const phaseButtons = IDS.map(id => {
      const button = svg('g',{role:'button',tabindex:'0',class:'phase-explorer__phase','data-phase':id,'aria-pressed':String(id===phase)});
      button.append(svg('polygon',{points:paperPoints(PAPER_MAP[id]),class:'phase-map-hit'}));
      if(id==='LLM')button.append(svg('polygon',{points:paperPoints([[.02,1.12],[.98,1.12],[.98,1.36],[.02,1.36]]),class:'phase-map-label-hit'}));
      button.addEventListener('click',() => selectPhase(id));
      button.addEventListener('keydown',event => {
        if(event.key==='Enter'||event.key===' '){event.preventDefault();selectPhase(id);}
      });
      mapRegions.append(button);return button;
    });
    const mapMarker = svg('g',{class:'phase-map-selection','aria-hidden':'true'});
    const mapGuides = svg('path',{class:'phase-map-guides'});
    const mapPoint = svg('circle',{r:1.65,class:'phase-map-point'});
    mapMarker.append(mapGuides,mapPoint);mapSvg.append(mapMarker);
    const closeup = q('.phase-explorer__closeup');
    const fitPosition = fit => [41 + (fit.qF - .25) / .20 * 281, 215 - (fit.qK - .92) / .13 * 196];
    const fitLayer = svg('g',{class:'phase-map-fits'});
    mapSvg.append(fitLayer);
    const [x0,y0] = fitPosition({qF:.25,qK:.92});
    const [x1,y1] = fitPosition({qF:.45,qK:1.05});
    const boundary = fitPosition({qF:.25,qK:1})[1];
    closeup.append(svg('rect',{x:x0,y:y1,width:x1-x0,height:boundary-y1,class:'phase-fit-im'}),
      svg('rect',{x:x0,y:boundary,width:x1-x0,height:y0-boundary,class:'phase-fit-lm'}));
    [.25,.30,.35,.40,.45].forEach(value => {
      const x = fitPosition({qF:value,qK:1})[0];
      closeup.append(svg('line',{x1:x,x2:x,y1:y1,y2:y0,class:'phase-fit-grid'}),
        svg('text',{x,y:y0+16,'text-anchor':'middle'},value.toFixed(2)));
    });
    [.925,.95,.975,1,1.025,1.05].forEach(value => {
      const y = fitPosition({qF:.25,qK:value})[1];
      closeup.append(svg('line',{x1:x0,x2:x1,y1:y,y2:y,class:value===1?'phase-fit-boundary':'phase-fit-grid'}),
        svg('text',{x:x0-5,y:y+4,'text-anchor':'end'},String(value)));
    });
    closeup.append(svg('text',{x:x0,y:y1-6,class:'phase-fit-axis'},'qK'),
      svg('text',{x:x1,y:247,'text-anchor':'end',class:'phase-fit-axis'},'qF'),
      svg('text',{x:x1-5,y:y1+15,'text-anchor':'end',class:'phase-fit-regime'},'IM₁'),
      svg('text',{x:x0+7,y:y0-6,class:'phase-fit-regime'},'LM₁'));
    const insetPositions = {
      owt300: [0, 23, 'middle'], owt124: [0, -12, 'middle'],
      fineweb124: [-5, 21, 'middle'], pes2o124: [9, 13, 'start']
    };
    const fitButtons = data.fits.map(fit => {
      const label = `${fit.model} · ${fit.corpus}`;
      const aria = `${label}, qF ${fit.qF.toFixed(3)}, qK ${fit.qK.toFixed(3)}`;
      const [x,y] = fitPosition(fit);
      const [dx,dy,anchor] = insetPositions[fit.id];
      const button = svg('g',{class:'phase-fit-choice',role:'button',tabindex:'0',
        'aria-label':aria,'data-fit':fit.id,transform:`translate(${x} ${y})`});
      button.append(svg('title',{},aria),svg('circle',{r:12,class:'phase-fit-hit'}),
        svg('circle',{r:6.5,class:'phase-fit-ring'}),svg('circle',{r:3.8,class:'phase-fit-dot'}),
        svg('text',{x:dx,y:dy,'text-anchor':anchor,class:'phase-fit-label'},label));
      button.addEventListener('click',()=>selectFit(fit));
      button.addEventListener('keydown',event=>{
        if(event.key==='Enter'||event.key===' '){event.preventDefault();selectFit(fit);}
      });
      closeup.append(button);
      const [mx,my] = paperPosition(fit.qF,fit.qK);
      const dot = svg('circle',{cx:mx,cy:my,r:1.25,class:'phase-fit-overview','data-fit-dot':fit.id,'aria-hidden':'true'});
      dot.append(svg('title',{},aria));dot.addEventListener('click',()=>selectFit(fit));fitLayer.append(dot);
      return button;
    });
    closeup.addEventListener('keydown',event=>{
      if(!['ArrowRight','ArrowLeft','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
      const at=fitButtons.indexOf(document.activeElement);if(at<0)return;
      const delta=['ArrowLeft','ArrowUp'].includes(event.key)?-1:1;
      const i=event.key==='Home'?0:event.key==='End'?fitButtons.length-1:(at+delta+fitButtons.length)%fitButtons.length;
      event.preventDefault();fitButtons[i].focus();selectFit(data.fits[i]);
    });
    function selectFit(fit) {
      selectedFit = fit; mode = 'fits'; updateView();
    }
    function updateMapMarker(item) {
      // FB is a categorical strip: its vertical position is not a qK value.
      const isBulk=item.qK==null;
      const [x,y]=paperPosition(item.qF,isBulk?-.42:item.qK);
      const [left,bottom]=paperPosition(0,0);
      mapPoint.setAttribute('cx',x);mapPoint.setAttribute('cy',y);
      mapGuides.setAttribute('d',isBulk
        ? `M${x},${paperPosition(0,-.18)[1]}V${y}`
        : `M${left},${y}H${x}V${bottom}`);
      mapMarker.dataset.phase=phase;
      mapMarker.dataset.qF=String(item.qF);
      if(isBulk)delete mapMarker.dataset.qK;else mapMarker.dataset.qK=String(item.qK);
    }
    chart.append(svg('title',{id:`${uid}-chart-title`}));
    const chartDefs = svg('defs'),clip = svg('clipPath',{id:`${uid}-clip`}),clipRect = svg('rect');clip.append(clipRect);chartDefs.append(clip);
    const grid = svg('g',{'aria-hidden':'true'}),curves = svg('g',{'clip-path':`url(#${uid}-clip)`}),cursor = svg('g',{'aria-hidden':'true',display:'none'});
    chart.append(chartDefs,grid,curves,cursor);
    const curvePaths = rows.loss.map((_,i) => svg('path',{class:`phase-curve phase-curve--${['loss','forcing','memory'][i]}`}));
    const cursorLine = svg('line',{class:'phase-cursor'});cursor.append(cursorLine);
    const dots = Array.from({length:3},() => svg('circle',{r:3.7}));dots.forEach(dot => cursor.append(dot));
    curvePaths.forEach(path => curves.append(path));
    function updateHeader() {
      const isFit = mode==='fits';
      const selected = isFit ? selectedFit : data.phases[phase];
      const name = isFit ? `${selected.model} · ${selected.corpus}` : `${shortPhase(phase)} · ${c.family[selected.family]}`;
      updateMapMarker(selected);
      mapPoint.style.display = isFit ? 'none' : '';
      fitLayer.style.display = isFit ? '' : 'none';
      q('[data-selection-label]').textContent = isFit && selectedFit===data.fits[0] ? c.first : isFit ? c.fitLabel : c.example;
      q('[data-name]').textContent = name;
      const digits = isFit ? 3 : 2;
      q('[data-parameters]').innerHTML = `q<sub>F</sub> = ${selected.qF.toFixed(digits)}${selected.qK == null ? '' : ` &nbsp; q<sub>K</sub> = ${selected.qK.toFixed(digits)}`}`;
      q('.phase-explorer__fits').hidden = !isFit;
      q('.phase-explorer__main').hidden = isFit;
      host.querySelectorAll('[data-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.mode===mode)));
      fitButtons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.fit===selectedFit.id)));
      fitLayer.querySelectorAll('[data-fit-dot]').forEach(dot=>dot.classList.toggle('is-selected',dot.dataset.fitDot===selectedFit.id));
      if(isFit)fitLayer.append(fitLayer.querySelector(`[data-fit-dot="${selectedFit.id}"]`));
      phaseButtons.forEach(button => {
        const item = data.phases[button.dataset.phase];
        button.setAttribute('aria-pressed',String(!isFit && button.dataset.phase === phase));
        button.setAttribute('aria-label',`${shortPhase(button.dataset.phase)}, ${c.family[item.family]}, qF ${item.qF}${item.qK == null ? '' : `, qK ${item.qK}`}`);
      });
      q('[data-status]').textContent = isFit ? `${name}, qF ${selected.qF.toFixed(3)}, qK ${selected.qK.toFixed(3)}` : `${c.selected}: ${shortPhase(phase)}, ${c.views[VIEWS.indexOf(view)]}.`;
      chart.querySelector('title').textContent = `${shortPhase(phase)} — ${c.axis[VIEWS.indexOf(view)]}. ${c.chart}`;
    }
    function drawAxes() {
      const w=chart.clientWidth,h=chart.clientHeight;
      if(!w||!h)return;
      chartSize={w,h,left:47,right:w-12,top:22,bottom:h-49};
      const a=chartSize;
      chart.setAttribute('viewBox',`0 0 ${w} ${h}`);
      [['x',a.left],['y',a.top-4],['width',a.right-a.left],['height',a.bottom-a.top+8]].forEach(([key,value])=>clipRect.setAttribute(key,value));
      grid.replaceChildren();
      const [lo,hi]=domains[view],step=Math.max(1,Math.ceil((hi-lo)/5));
      for(let exponent=Math.ceil(lo/step)*step;exponent<=hi;exponent+=step){const py=scaleY(10**exponent);grid.append(svg('line',{x1:a.left,x2:a.right,y1:py,y2:py,class:'phase-grid'}),svg('text',{x:a.left-8,y:py+4,'text-anchor':'end'},power(exponent)));}
      // All five decades remain visible; every other label is omitted only on narrow plots.
      for(let exponent=Math.ceil(logs[0]);exponent<=logs[last];exponent++){const px=scaleX(10**exponent);grid.append(svg('line',{x1:px,x2:px,y1:a.bottom,y2:a.bottom+4,class:'phase-axis'}));if(w>=350||exponent%2===0||exponent===-1)grid.append(svg('text',{x:px,y:a.bottom+20,'text-anchor':'middle'},power(exponent)));}
      grid.append(svg('line',{x1:a.left,x2:a.right,y1:a.bottom,y2:a.bottom,class:'phase-axis'}));
      grid.append(svg('text',{x:a.left,y:13,class:'phase-axis-title'},c.axis[VIEWS.indexOf(view)]));
      grid.append(svg('text',{x:a.right,y:h-4,'text-anchor':'end',class:'phase-axis-title'},c.time));
    }
    function scaleX(value) {return chartSize.left+(Math.log10(value)-logs[0])/(logs[last]-logs[0])*(chartSize.right-chartSize.left);}
    function scaleY(value) {const [lo,hi]=domains[view];return chartSize.bottom-(Math.log10(value)-lo)/(hi-lo)*(chartSize.bottom-chartSize.top);}
    function drawCurves() {
      if(!chartSize)return;
      rows[view].forEach(([key,kind],i)=>{
        const path=curvePaths[i];path.style.display='';path.setAttribute('class',`phase-curve phase-curve--${kind}`);
        path.setAttribute('d',current[key].map((value,j)=>`${j?'L':'M'}${scaleX(times[j]).toFixed(2)},${scaleY(value).toFixed(2)}`).join(' '));
      });
      for(let i=rows[view].length;i<3;i++)curvePaths[i].style.display='none';
      drawCursor();
    }
    function drawCursor() {
      if(!chartSize)return;
      cursor.setAttribute('display',inspecting?'':'none');tooltip.hidden=!inspecting;
      if(!inspecting)return;
      const x=scaleX(times[index]);cursorLine.setAttribute('x1',x);cursorLine.setAttribute('x2',x);cursorLine.setAttribute('y1',chartSize.top);cursorLine.setAttribute('y2',chartSize.bottom);
      rows[view].forEach(([key,kind],i)=>{dots[i].style.display='';dots[i].setAttribute('cx',x);dots[i].setAttribute('cy',scaleY(current[key][index]));dots[i].setAttribute('class',`phase-dot phase-dot--${kind}`);});
      for(let i=rows[view].length;i<3;i++)dots[i].style.display='none';
      const label=key=>({loss:'R',forcing:'F',memory:'M',kernel:'k',forcingIntegral:'∫F',kernelIntegral:'∫k'})[key];
      tooltip.innerHTML=`<div class="phase-explorer__tooltip-time">T = ${number(times[index])}</div>`+rows[view].map(([key,kind])=>`<div class="phase-explorer__tooltip-row phase-explorer__value--${kind}"><span>${label(key)}</span><strong>${number(current[key][index])}</strong></div>`).join('');
      // Keep the compact readout inside the plot, on the opposite side of the inspected time.
      const width=tooltip.offsetWidth,left=x>(chartSize.left+chartSize.right)/2?x-width-12:x+12;
      tooltip.style.left=Math.max(chartSize.left,Math.min(chartSize.right-width,left))+'px';
      tooltip.style.top=(chartSize.top+8)+'px';
    }
    function clearInspection() {inspecting=false;drawCursor();}
    function announceInspection() {q('[data-status]').textContent=`${shortPhase(phase)}. ${c.time} ${number(times[index])}. ${rows[view].map(([key,,label])=>`${label} ${number(current[key][index])}`).join(', ')}.`;}
    function updateView() {
      clearInspection();
      viewButtons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.view===view)));
      q('.phase-explorer__legend').innerHTML=rows[view].map(([,kind,label])=>`<span class="phase-explorer__legend-item"><i class="phase-explorer__line phase-explorer__line--${kind}"></i>${label}</span>`).join('');
      q(`#${uid}-scope`).textContent=c[`${view}Scope`];
      updateHeader();drawAxes();drawCurves();
    }
    function selectPhase(next) {
      if (mode==='fits') {mode='theory';updateView();}
      if(next===phase)return;
      clearInspection();
      phase=next;generation++;cancelAnimationFrame(animation);
      const target=data.phases[phase],origin=current;
      updateHeader();
      if(reduced.matches){current={...target};drawCurves();return;}
      const started=performance.now(),token=generation;
      const frame=now=>{
        if(token!==generation)return;
        const t=Math.min(1,(now-started)/420),mix=1-(1-t)**3;
        current={...target};
        KEYS.filter(key=>key!=='loss').forEach(key=>{current[key]=target[key].map((value,i)=>Math.exp(Math.log(origin[key][i])*(1-mix)+Math.log(value)*mix));});
        // Additivity remains exact throughout the transition, not just at its ends.
        current.loss=current.forcing.map((value,i)=>value+current.memory[i]);
        drawCurves();
        if(t<1)animation=requestAnimationFrame(frame);else{animation=0;current={...target};drawCurves();}
      };
      animation=requestAnimationFrame(frame);
    }
    host.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{
      if(mode===button.dataset.mode)return;
      mode=button.dataset.mode;
      updateView();
    }));
    viewButtons.forEach(button=>button.addEventListener('click',()=>{if(view!==button.dataset.view){view=button.dataset.view;updateView();}}));
    chart.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();clearInspection();return;}
      let next=index;
      if(event.key==='ArrowLeft'||event.key==='ArrowDown')next-=event.shiftKey?10:1;
      else if(event.key==='ArrowRight'||event.key==='ArrowUp')next+=event.shiftKey?10:1;
      else if(event.key==='Home')next=0;else if(event.key==='End')next=last;else return;
      event.preventDefault();settle();index=Math.max(0,Math.min(last,next));inspecting=true;drawCursor();announceInspection();
    });
    const inspect=event=>{
      if(!chartSize)return;
      const bounds=chart.getBoundingClientRect(),x=event.clientX-bounds.left,y=event.clientY-bounds.top;
      if(x<chartSize.left||x>chartSize.right||y<chartSize.top||y>chartSize.bottom){clearInspection();return;}
      settle();
      const value=logs[0]+(x-chartSize.left)/(chartSize.right-chartSize.left)*(logs[last]-logs[0]);
      let lo=0,hi=last;while(hi-lo>1){const middle=(lo+hi)>>1;if(logs[middle]<value)lo=middle;else hi=middle;}
      index=Math.abs(logs[lo]-value)<Math.abs(logs[hi]-value)?lo:hi;inspecting=true;drawCursor();
    };
    chart.addEventListener('pointermove',event=>{if(event.pointerType==='mouse'||event.buttons)inspect(event);});
    chart.addEventListener('pointerdown',event=>{inspect(event);if(event.pointerType==='mouse')chart.focus({preventScroll:true});});
    chart.addEventListener('pointerleave',event=>{if(event.pointerType==='mouse')clearInspection();});
    chart.addEventListener('pointercancel',clearInspection);
    chart.addEventListener('blur',clearInspection);
    root.addEventListener('pointerdown',event=>{if(!chart.contains(event.target))clearInspection();});
    document.addEventListener('pointerdown',event=>{if(inspecting&&!root.contains(event.target))clearInspection();});
    const groupKeys=event=>{
      if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
      const buttons=event.currentTarget===map?phaseButtons:viewButtons,at=buttons.indexOf(document.activeElement);if(at<0)return;
      const delta=event.key==='ArrowLeft'||event.key==='ArrowUp'?-1:1;
      const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(at+delta+buttons.length)%buttons.length;
      event.preventDefault();buttons[next].focus();
      if(event.currentTarget===map)selectPhase(buttons[next].dataset.phase);else buttons[next].click();
    };
    map.addEventListener('keydown',groupKeys);q('[data-views]').addEventListener('keydown',groupKeys);
    // Inspection reports the selected phase's samples, never intermediate animation values.
    const settle=()=>{if(!animation)return;generation++;cancelAnimationFrame(animation);animation=0;current={...data.phases[phase]};drawCurves();};
    reduced.addEventListener?.('change',()=>{if(reduced.matches)settle();});
    // Measure only after revealing the child; keep the static image until drawing succeeds.
    host.style.visibility='hidden';host.hidden=false;updateView();host.style.visibility='';root.classList.add('is-ready');root.dataset.phaseMounted='true';
    previousWidth=host.clientWidth;
    const resize=()=>{if(previousWidth===host.clientWidth)return;previousWidth=host.clientWidth;drawAxes();drawCurves();};
    if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(host);else window.addEventListener('resize',resize,{passive:true});
    document.dispatchEvent(new Event('research-figure-ready'));
  }
  const load=()=>document.querySelectorAll('[data-phase-explorer]').forEach(root=>{
    if(root.dataset.phaseLoading||root.dataset.phaseMounted)return;
    const source=root.dataset.source;if(!source)return;root.dataset.phaseLoading='true';
    fetch(source).then(response=>{if(!response.ok)throw new Error('Phase data unavailable.');return response.json();}).then(data=>mount(root,data)).catch(()=>{
      const host=root.querySelector('.phase-explorer__interactive');if(host){host.hidden=true;host.style.visibility='';}
      root.classList.remove('is-ready');delete root.dataset.phaseMounted;
    }).finally(()=>{delete root.dataset.phaseLoading;});
  });
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',load,{once:true});else load();
})();
