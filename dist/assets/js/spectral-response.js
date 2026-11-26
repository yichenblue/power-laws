/* Finite spectral sums; all directions are retained in 32 eigenvalue bands, colored by log eigenvalue. */
(() => {
  'use strict';
  const NS='http://www.w3.org/2000/svg'; let serial=0;
  const COPY={
    en:{
      views:['How decays add up','How weights change the result'], viewLabel:'Choose a view',
      descriptions:['The thick curve sums all 32 groups. Curves keep their full color up to T and fade beyond it.','Keep the eigenvalues fixed. Switch the weights on the left and compare the two total responses on the right.'],
      select:'Response to decompose', selectCompare:'Weights shown on the left', forcing:'Forcing', memory:'Single-injection memory',
      left:'Spectral weights', leftCompare:'Spectral weights', right:'Contributions and total', rightCompare:'Total responses',
      initial:'Initial weight', remaining:'Remaining contribution', total:'Sum', group:'Group', slow:'Smaller λ · slower decay', fast:'Larger λ · faster decay',
      time:'Intrinsic time T', eigenvalue:'Eigenvalue λ', weight:'Weight per group', responseAxis:'Response',
      remainingTotal:'Remaining response', normalized:'initial = 100%', normalizedCompare:'each initial = 100%',
      selectedGroup:'This group', others:'rest', composition:'Shares of the current response', colorLabel:'Eigenvalue λ (log scale)', bands:'32 groups',
      hover:'The strip shows the remaining composition. Hover to inspect a group.', hoverCompare:'Hover over a group on the left to inspect its contribution.', keyboard:'Use left and right arrow keys to select a group.',
      sumInsight:'Theoretical example. The thick curve sums all 32 groups; color fades beyond the selected time. Memory is the response to one injection.',
      compareInsight:'With the same eigenvalues, forcing puts less weight on slow directions and decays faster. Both totals start at 1; memory is the response to one injection.',
      model:'Diagonal theoretical example (W = I): λⱼ = j⁻⁰·⁸, θ*ⱼ = j⁻⁰·⁷; 262,144 directions.',
      scope:'Small-step / continuous-time approximation. Memory means the response to one injection, not the accumulated memory or total SGD loss.',
      formulas:'Model formulas',
    },
    zh:{
      views:['衰减如何叠加','权重如何改变结果'], viewLabel:'选择视图',
      descriptions:['32 组贡献相加得到粗线；当前 T 之前保持原色，之后以浅色显示。','保持特征值不变，切换左图的权重，对比右图两条总响应的下降规律。'],
      select:'选择要分解的响应', selectCompare:'选择左图的权重', forcing:'Forcing', memory:'单次注入的 memory',
      left:'谱权重', leftCompare:'谱权重', right:'各组贡献与总响应', rightCompare:'两条总响应',
      initial:'初始权重', remaining:'剩余贡献', total:'总和', group:'第', slow:'λ 较小 · 衰减较慢', fast:'λ 较大 · 衰减较快',
      time:'Intrinsic time T', eigenvalue:'特征值 λ', weight:'每组的权重', responseAxis:'响应',
      remainingTotal:'剩余响应', normalized:'初始为 100%', normalizedCompare:'初始各为 100%',
      selectedGroup:'该组', others:'其余', composition:'当前响应的各组占比', colorLabel:'特征值 λ（对数刻度）', bands:'32 个区间',
      hover:'色带显示当前响应的组成；悬停查看各组贡献。', hoverCompare:'悬停左图区间，查看该组贡献。', keyboard:'也可使用左右方向键选择区间。',
      sumInsight:'理论示例。粗线是全部 32 组贡献的总和，所选时刻之后以浅色显示。这里的 memory 是单次注入的响应。',
      compareInsight:'特征值相同，forcing 在慢方向上的权重更小，因此下降更快。两条总响应均从 1 开始；memory 指单次注入的响应。',
      model:'对角模型理论示例（W = I）：λⱼ = j⁻⁰·⁸，θ*ⱼ = j⁻⁰·⁷；262,144 个方向。',
      scope:'采用 small-step / continuous-time 近似。memory 指一次注入的响应，不是累积 memory 或 SGD 总 loss。',
      formulas:'模型公式',
    }
  };
  const supertext=n=>String(n).replace(/[0-9-]/g,c=>({'-':'⁻','0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹'})[c]);
  const tick=n=>n===1?'1':`10${supertext(Math.round(Math.log10(n)))}`;
  const pct=x=>x>=.01?`${(100*x).toFixed(2)}%`:x>=1e-5?`${(100*x).toPrecision(3)}%`:x>=1e-10?`${(100*x).toExponential(1)}%`:x===0?'0%':'< 10⁻⁸%';
  const number=n=>n>=10?n.toFixed(0):n>=1?n.toFixed(1).replace(/\.0$/,''):n.toFixed(2).replace(/0$/,'');
  const el=(tag,attrs={},text)=>{const n=document.createElementNS(NS,tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));if(text!=null)n.textContent=text;return n;};
  function mount(root,data){
    if(data.schema!==1||data.eigenvalueEdges.length!==33||data.colorScale?.bandColors?.length!==32)throw new Error('Expected 32 complete spectral groups and a continuous color scale.');
    const zh=root.dataset.lang==='zh',c=COPY[zh?'zh':'en'],id=`spectral-${++serial}`;
    const host=root.querySelector('.spectral-response__interactive');if(!host)return;
    let mode='memory',view='sum',selected=-1,timeIndex=data.defaultIndex,mix=0,animation=0;
    const motion=matchMedia('(prefers-reduced-motion: reduce)'),n=data.eigenvalueEdges.length-1;
    const palette=()=>document.documentElement.dataset.theme==='dark'&&data.colorScale.dark?data.colorScale.dark:data.colorScale;
    let colors=palette().bandColors;
    const size={w:400,h:318},x0=62,x1=388,y0=22,y1=265;
    const y=v=>y1-(Math.log10(Math.max(1e-6,Math.min(1,v)))+6)/6*(y1-y0);
    const lmin=data.eigenvalueEdges[0],xl=v=>x0+(Math.log10(v)-Math.log10(lmin))/(-Math.log10(lmin))*(x1-x0),xt=v=>x0+(Math.log10(v)+1)/3*(x1-x0);
    const groupName=b=>zh?`第 ${b+1} 组`:`Group ${b+1}`;
    host.innerHTML=`<div class="spectral-response__toolbar"><div class="spectral-response__views" role="group" aria-label="${c.viewLabel}"><button type="button" data-view="sum" aria-pressed="true">${c.views[0]}</button><button type="button" data-view="compare" aria-pressed="false">${c.views[1]}</button></div>
      <div class="spectral-response__top"><span class="spectral-response__label" data-select-label></span><div class="spectral-response__switch" role="group" aria-label="${c.select}"><button type="button" data-weight="forcing" aria-pressed="false">${c.forcing}</button><button type="button" data-weight="memory" aria-pressed="true">${c.memory}</button></div></div></div>
      <div class="spectral-response__plots"><div class="spectral-response__panel"><h4 data-left-title></h4><div data-left></div><div class="spectral-response__legend"><span><i class="spectral-response__swatch spectral-response__swatch--ghost"></i>${c.initial}</span><span><i class="spectral-response__swatch"></i>${c.remaining}</span></div><div class="spectral-response__rates"><span>${c.slow}</span><span>${c.fast}</span></div></div><div class="spectral-response__panel"><h4 data-right-title></h4><div data-right></div><div class="spectral-response__legend" data-sum-legend><span><i class="spectral-response__line spectral-response__line--sum"></i>${c.total}</span><span>${c.bands}</span></div><div class="spectral-response__legend" data-compare-legend hidden><span><i class="spectral-response__line spectral-response__line--forcing"></i>${c.forcing}</span><span><i class="spectral-response__line spectral-response__line--memory"></i>${c.memory}</span></div></div></div>
      <div class="spectral-response__colors"><span>${c.colorLabel}</span><div data-color-scale></div></div>
      <div class="spectral-response__time"><label for="${id}-time">${c.time}</label><input id="${id}-time" type="range" min="1" max="${data.times.length-1}" value="${timeIndex}" step="1" aria-describedby="${id}-insight"><output for="${id}-time"></output></div>
      <div class="spectral-response__ledger"><div data-addition><div class="spectral-response__readout"><span>${c.remainingTotal} <strong data-sum-value></strong></span><span class="spectral-response__normalization">(${c.normalized})</span></div><div class="spectral-response__stack" role="group" aria-label="${c.composition}">${Array.from({length:n},(_,b)=>`<span data-segment="${b}" style="background:${colors[b]}" title="${groupName(b)}"></span>`).join('')}</div></div><div class="spectral-response__comparison-values" data-compare-values hidden><span class="spectral-response__forcing-text">${c.forcing}: <strong data-forcing-value></strong></span><span class="spectral-response__memory-text">${c.memory}: <strong data-memory-value></strong></span><span class="spectral-response__normalization">(${c.normalizedCompare})</span></div><div class="spectral-response__band-info" data-band-info>${c.hover}</div></div>
      <details class="spectral-response__formula"><summary>${c.formulas}</summary><p class="spectral-response__model">${c.model}</p><p class="spectral-response__scope">${c.scope}</p><p>E<sub>a</sub>(T) = ∑<sub>j</sub> w<sub>j</sub><sup>a</sup> exp(−2λ<sub>j</sub>T) / ∑<sub>j</sub> w<sub>j</sub><sup>a</sup></p><p>w<sub>j</sub><sup>F</sup> = λ<sub>j</sub>|θ*<sub>j</sub>|², &nbsp; w<sub>j</sub><sup>K</sup> = λ<sub>j</sub>²</p></details>`;
    const q=s=>host.querySelector(s),qa=s=>host.querySelectorAll(s);
    const caption=document.createElement('figcaption');caption.className='spectral-response__insight';caption.id=`${id}-insight`;root.append(caption);
    const scaleSvg=el('svg',{viewBox:'0 0 780 45',class:'spectral-response__colorbar',role:'img','aria-label':c.colorLabel});
    const scaleDefs=el('defs'),gradient=el('linearGradient',{id:`${id}-gradient`});
    palette().stops.forEach(stop=>gradient.append(el('stop',{offset:`${stop.offset*100}%`,'stop-color':stop.color})));
    scaleDefs.append(gradient);scaleSvg.append(scaleDefs,el('rect',{x:10,y:3,width:760,height:12,rx:2,fill:`url(#${id}-gradient)`}));
    [1e-4,1e-3,1e-2,1e-1,1].forEach(v=>{const x=10+(Math.log10(v)-Math.log10(lmin))/(-Math.log10(lmin))*760;scaleSvg.append(el('line',{x1:x,x2:x,y1:15,y2:20}),el('text',{x,y:37,'text-anchor':v===1?'end':'middle'},tick(v)));});
    q('[data-color-scale]').append(scaleSvg);
    const layoutScale=()=>{const w=q('[data-color-scale]').clientWidth;if(!w)return;scaleSvg.setAttribute('viewBox',`0 0 ${w} 45`);scaleSvg.querySelector('rect').setAttribute('width',w-20);[1e-4,1e-3,1e-2,1e-1,1].forEach((v,i)=>{const x=10+(Math.log10(v)-Math.log10(lmin))/(-Math.log10(lmin))*(w-20);const line=scaleSvg.querySelectorAll('line')[i];line.setAttribute('x1',x);line.setAttribute('x2',x);scaleSvg.querySelectorAll('text')[i].setAttribute('x',x);});};
    new ResizeObserver(layoutScale).observe(q('[data-color-scale]'));
    function makePlot(kind){
      const svg=el('svg',{viewBox:`0 0 ${size.w} ${size.h}`,class:'spectral-response__chart',role:'img'}),title=el('title');svg.append(title);
      const defs=el('defs'),clip=el('clipPath',{id:`${id}-${kind}-clip`});clip.append(el('rect',{x:x0,y:y0,width:x1-x0,height:y1-y0}));defs.append(clip);svg.append(defs);
      [1,1e-2,1e-4,1e-6].forEach(v=>{svg.append(el('line',{x1:x0,y1:y(v),x2:x1,y2:y(v),class:'spectral-grid'}),el('text',{x:x0-9,y:y(v)+5,'text-anchor':'end'},tick(v)));});
      const scale=kind==='left'?xl:xt;
      (kind==='left'?[1e-4,1e-3,1e-2,1e-1,1]:[.1,1,10,100]).forEach(v=>svg.append(el('line',{x1:scale(v),y1:y1,x2:scale(v),y2:y1+5,class:'spectral-axis'}),el('text',{x:scale(v),y:y1+25,'text-anchor':'middle'},tick(v))));
      svg.append(el('line',{x1:x0,y1:y1,x2:x1,y2:y1,class:'spectral-axis'}),el('text',{x:(x0+x1)/2,y:314,'text-anchor':'middle',class:'spectral-axis-label'},kind==='left'?c.eigenvalue:c.time),el('text',{transform:`translate(16 ${(y0+y1)/2}) rotate(-90)`,'text-anchor':'middle',class:'spectral-axis-label'},kind==='left'?c.weight:c.responseAxis));
      const plot=el('g',{'clip-path':`url(#${id}-${kind}-clip)`});svg.append(plot);return {svg,plot,title};
    }
    const left=makePlot('left'),right=makePlot('right');q('[data-left]').append(left.svg);q('[data-right]').append(right.svg);left.svg.setAttribute('tabindex','0');left.svg.setAttribute('role','group');
    // Fade only the future portions of the sum view. Cursor and current-time
    // markers remain outside the mask; the underlying curve data never change.
    const timeMask=el('mask',{id:`${id}-elapsed-mask`,maskUnits:'userSpaceOnUse',maskContentUnits:'userSpaceOnUse',x:x0,y:y0,width:x1-x0,height:y1-y0});
    const elapsed=el('rect',{x:x0,y:y0,width:0,height:y1-y0,fill:'white','data-elapsed-region':''});
    timeMask.append(el('rect',{x:x0,y:y0,width:x1-x0,height:y1-y0,fill:'white','fill-opacity':.2}),elapsed);
    right.svg.querySelector('defs').append(timeMask);
    const sumCurves=el('g',{mask:`url(#${id}-elapsed-mask)`,'data-sum-curves':''});right.plot.append(sumCurves);
    const initial=[],remaining=[],bandPaths=[],bandDots=[];
    const column=el('rect',{y:y0,height:y1-y0,width:0,class:'spectral-highlight-column'});left.plot.append(column);
    for(let b=0;b<n;b++){
      const a=xl(data.eigenvalueEdges[b]),z=xl(data.eigenvalueEdges[b+1]),color=colors[b];
      const base=el('rect',{x:a+.7,width:z-a-1.4,class:'spectral-initial'}),bar=el('rect',{x:a+1.5,width:z-a-3,class:'spectral-remaining'});
      base.style.fill=color;base.style.stroke=color;bar.style.fill=color;
      const hit=el('rect',{x:a,y:y0,width:z-a,height:y1-y0,class:'spectral-hit'});
      hit.addEventListener('pointerenter',()=>{q('[data-band-info]').setAttribute('aria-live','off');highlight(b);});hit.addEventListener('click',()=>{q('[data-band-info]').setAttribute('aria-live','polite');highlight(b);});
      initial.push(base);remaining.push(bar);left.plot.append(base,bar,hit);
      const line=el('path',{class:'spectral-band',stroke:color,'data-band-curve':b}),dot=el('circle',{r:3.4,fill:color,class:'spectral-band-dot'});bandPaths.push(line);bandDots.push(dot);sumCurves.append(line);
    }
    const total=el('path',{class:'spectral-total','data-total-curve':'sum'}),cursor=el('line',{class:'spectral-cursor',y1:y0,y2:y1}),sumDot=el('circle',{r:4.7,class:'spectral-sum-dot'});
    const comparison={},comparisonDots={},labels={};
    for(const family of ['forcing','memory']){
      comparison[family]=el('path',{class:`spectral-comparison spectral-comparison--${family}`,'data-total-curve':family});
      comparisonDots[family]=el('circle',{r:4.5,class:`spectral-comparison-dot spectral-comparison-dot--${family}`});
      labels[family]=el('text',{x:x1-3,y:y(data.responses[family].total.at(-1))-10,'text-anchor':'end',class:`spectral-end-label spectral-response__${family}-text`},family==='memory'?'Memory · q ≈ 0.75':'Forcing · q ≈ 1.5');
      right.plot.append(comparison[family]);right.svg.append(labels[family]);
    }
    sumCurves.append(total);right.plot.append(cursor,...bandDots,sumDot,...Object.values(comparisonDots));
    const path=values=>{const a=[];for(let i=1;i<data.times.length;i++){if(values[i]<1e-6)break;a.push(`${a.length?'L':'M'}${xt(data.times[i]).toFixed(2)},${y(values[i]).toFixed(2)}`);}return a.join(' ');};
    const paths={};for(const family of ['forcing','memory']){const r=data.responses[family];paths[family]={total:path(r.total),bands:Array.from({length:n},(_,b)=>path(r.bands.map(row=>row[b])))};comparison[family].setAttribute('d',paths[family].total);}
    function updatePalette(){
      const next=palette();colors=next.bandColors;
      colors.forEach((color,b)=>{initial[b].style.fill=color;initial[b].style.stroke=color;remaining[b].style.fill=color;bandPaths[b].setAttribute('stroke',color);bandDots[b].setAttribute('fill',color);q(`[data-segment="${b}"]`).style.background=color;});
      gradient.querySelectorAll('stop').forEach((stop,i)=>stop.setAttribute('stop-color',next.stops[i].color));
    }
    new MutationObserver(updatePalette).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    const mixed=(f,k)=>mix*f+(1-mix)*k;
    function visible(node,show){node.style.display=show?'':'none';}
    function highlight(b){selected=b;bandPaths.forEach((p,i)=>p.classList.toggle('is-highlighted',i===b));remaining.forEach((r,i)=>r.classList.toggle('is-highlighted',i===b));qa('[data-segment]').forEach((r,i)=>r.classList.toggle('is-highlighted',i===b));root.classList.toggle('has-selected-group',b>=0);bandDots.forEach((dot,i)=>visible(dot,view==='sum'&&i===b&&mixed(data.responses.forcing.bands[timeIndex][i],data.responses.memory.bands[timeIndex][i])>=1e-6));if(b<0)column.setAttribute('width','0');else{column.setAttribute('x',xl(data.eigenvalueEdges[b]));column.setAttribute('width',xl(data.eigenvalueEdges[b+1])-xl(data.eigenvalueEdges[b]));}bandInfo();}
    function bandInfo(){
      const out=q('[data-band-info]');
      if(selected<0){out.textContent=view==='sum'?c.hover:c.hoverCompare;return;}
      const a=data.eigenvalueEdges[selected],b=data.eigenvalueEdges[selected+1],v=mixed(data.responses.forcing.bands[timeIndex][selected],data.responses.memory.bands[timeIndex][selected]),total=mixed(data.responses.forcing.total[timeIndex],data.responses.memory.total[timeIndex]);
      const range=document.createElement('span'),contribution=document.createElement('span');
      range.textContent=`λ ${a.toPrecision(2)}–${b.toPrecision(2)}`;
      contribution.textContent=view==='sum'?`${c.selectedGroup} ${pct(v)} + ${c.others} ${pct(Math.max(0,total-v))} ≈ ${pct(total)}`:`${c[mode]} ${pct(v)}`;
      out.replaceChildren(range,contribution);
    }
    function updateTime(){
      timeIndex=Number(q('input').value);const t=data.times[timeIndex],f=data.responses.forcing,k=data.responses.memory,x=xt(t),value=mixed(f.total[timeIndex],k.total[timeIndex]);
      q('output').textContent=number(t);q('input').setAttribute('aria-valuetext',`T = ${number(t)}`);root.dataset.spectralTime=String(t);
      elapsed.setAttribute('width',Math.max(0,Math.min(x1-x0,x-x0)));
      cursor.setAttribute('x1',x);cursor.setAttribute('x2',x);sumDot.setAttribute('cx',x);sumDot.setAttribute('cy',y(value));q('[data-sum-value]').textContent=pct(value);
      for(let b=0;b<n;b++){const v=mixed(f.bands[timeIndex][b],k.bands[timeIndex][b]),top=y(v);remaining[b].setAttribute('y',top);remaining[b].setAttribute('height',Math.max(0,y1-top));bandDots[b].setAttribute('cx',x);bandDots[b].setAttribute('cy',top);visible(bandDots[b],view==='sum'&&selected===b&&v>=1e-6);const segment=q(`[data-segment="${b}"]`);segment.style.flexBasis=`${100*v/value}%`;segment.title=`${groupName(b)}: ${pct(v/value)} ${zh?'的当前剩余响应':'of the current response'}`;}
      for(const family of ['forcing','memory']){const value=data.responses[family].total[timeIndex];comparisonDots[family].setAttribute('cx',x);comparisonDots[family].setAttribute('cy',y(value));q(`[data-${family}-value]`).textContent=pct(value);}
      bandInfo();
    }
    function renderWeights(){
      const f=data.responses.forcing,k=data.responses.memory;
      initial.forEach((bar,b)=>{const top=y(mixed(f.bands[0][b],k.bands[0][b]));bar.setAttribute('y',top);bar.setAttribute('height',Math.max(0,y1-top));});
      const settled=mix===0||mix===1,family=mix===1?'forcing':'memory';
      bandPaths.forEach((line,b)=>line.setAttribute('d',settled?paths[family].bands[b]:path(f.bands.map((row,i)=>mixed(row[b],k.bands[i][b])))));
      total.setAttribute('d',settled?paths[family].total:path(f.total.map((value,i)=>mixed(value,k.total[i]))));updateTime();
    }
    function updateView(){
      const sum=view==='sum';root.dataset.spectralView=view;
      qa('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));
      q('[data-select-label]').textContent=sum?c.select:c.selectCompare;q('.spectral-response__switch').setAttribute('aria-label',sum?c.select:c.selectCompare);
      q('[data-left-title]').textContent=left.title.textContent=sum?c.left:c.leftCompare;q('[data-right-title]').textContent=right.title.textContent=sum?c.right:c.rightCompare;
      left.svg.setAttribute('aria-label',`${left.title.textContent}: ${c[mode]}. ${c.keyboard}`);right.svg.setAttribute('aria-label',`${right.title.textContent}. ${c.descriptions[sum?0:1]}`);
      q('[data-addition]').hidden=!sum;q('[data-compare-values]').hidden=sum;q('[data-sum-legend]').hidden=!sum;q('[data-compare-legend]').hidden=sum;caption.textContent=sum?c.sumInsight:c.compareInsight;
      bandPaths.forEach(p=>visible(p,sum));visible(total,sum);visible(sumDot,sum);
      for(const family of ['forcing','memory']){visible(comparison[family],!sum);visible(comparisonDots[family],!sum);visible(labels[family],!sum);comparison[family].classList.toggle('is-selected',family===mode);}
      updateTime();
    }
    function updateMode(animate=true){
      if(animation)cancelAnimationFrame(animation);const target=mode==='forcing'?1:0;
      root.style.setProperty('--spectral-selected',`var(--spectral-${mode})`);root.dataset.spectralWeight=mode;qa('[data-weight]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.weight===mode)));updateView();
      if(!animate||motion.matches||Math.abs(mix-target)<1e-6){mix=target;animation=0;renderWeights();return;}
      const from=mix,start=performance.now();function frame(now){const p=Math.min(1,(now-start)/300);mix=from+(target-from)*p*p*(3-2*p);if(p===1)mix=target;renderWeights();animation=p<1?requestAnimationFrame(frame):0;}animation=requestAnimationFrame(frame);
    }
    q('input').addEventListener('input',updateTime);qa('[data-weight]').forEach(b=>b.addEventListener('click',()=>{mode=b.dataset.weight;updateMode();}));qa('[data-view]').forEach(b=>b.addEventListener('click',()=>{view=b.dataset.view;highlight(-1);updateView();}));
    qa('[data-segment]').forEach((segment,b)=>{segment.addEventListener('pointerenter',()=>{q('[data-band-info]').setAttribute('aria-live','off');highlight(b);});segment.addEventListener('click',()=>{q('[data-band-info]').setAttribute('aria-live','polite');highlight(b);});});
    q('.spectral-response__stack').addEventListener('pointerleave',()=>highlight(-1));
    left.svg.addEventListener('pointerleave',()=>highlight(-1));left.svg.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End','Escape'].includes(event.key))return;event.preventDefault();q('[data-band-info]').setAttribute('aria-live','polite');q('[data-band-info]').setAttribute('aria-atomic','true');highlight(event.key==='Escape'?-1:event.key==='Home'?0:event.key==='End'?n-1:Math.max(0,Math.min(n-1,(selected<0?Math.floor(n/2):selected)+(event.key==='ArrowRight'?1:-1))));});
    motion.addEventListener?.('change',()=>updateMode(false));updateMode(false);host.hidden=false;root.classList.add('is-ready');document.dispatchEvent(new Event('research-figure-ready'));
  }
  document.querySelectorAll('[data-spectral-response]').forEach(root=>fetch(root.dataset.src).then(r=>{if(!r.ok)throw new Error('Spectral data unavailable.');return r.json();}).then(data=>mount(root,data)).catch(()=>root.classList.remove('is-ready')));
})();
