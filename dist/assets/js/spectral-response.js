/* Two 32-band spectral responses and a discrete example with eight individual directions. */
(() => {
  'use strict';
  const NS='http://www.w3.org/2000/svg'; let serial=0;
  const COPY={
    en:{
      title:'How decays add up', question:'How much of one SGD update’s disturbance remains after each step?', directions:'Eight-direction example',
      directionsInsight:'In this eight-direction example, every percentage uses the total response just after the update, K(0), as its baseline. The outline sums what remains in all eight directions.',
      forcingInsight:'The thick orange curve sums the forcing contributions of all 32 groups. The curves fade beyond the selected time.',
      description:'The thick curve sums all 32 groups. Curves keep their full color up to T and fade beyond it.',
      select:'Choose a view', forcing:'Forcing', memory:'Single-injection memory',
      left:'Spectral weights', right:'Contributions and total',
      initial:'Initial weight', remaining:'Remaining contribution', total:'Sum', group:'Group', slow:'Smaller λ · slower decay', fast:'Larger λ · faster decay',
      time:'Intrinsic time T', eigenvalue:'Eigenvalue λ', weight:'Weight per group', responseAxis:'Response',
      remainingTotal:'Remaining response', normalized:'initial = 100%',
      selectedGroup:'This group', others:'rest', composition:'Shares of the current response', colorLabel:'Eigenvalue λ (log scale)', bands:'32 groups',
      hover:'The strip shows the remaining composition. Hover to inspect a group.', keyboard:'Use left and right arrow keys to select a group.',
      sumInsight:'Theoretical example. The thick curve sums all 32 groups; color fades beyond the selected time. Memory is the response to one injection.',
      model:String.raw`Diagonal theoretical example (\(W = I\)): \(\lambda_j = j^{-0.8}\), \(\theta_j^\star = j^{-0.7}\); 262,144 directions.`,
      scope:'Small-step / continuous-time approximation. Memory means the response to one injection, not the accumulated memory or total SGD loss.',
      formulas:'Model formulas',
    },
    zh:{
      title:'衰减如何叠加', question:'一次 SGD 更新留下的扰动，经过几步还剩多少？', directions:'八方向示例',
      directionsInsight:'本图是八方向理论示例。所有百分比都以刚更新时的总响应 K(0) 为基准。色带的上边界给出八个方向剩余贡献之和。',
      forcingInsight:'橙色粗线是 32 组 forcing 贡献的总和。所选时刻之后的轨迹用浅色显示。',
      description:'32 组贡献相加得到粗线；当前 T 之前保持原色，之后以浅色显示。',
      select:'选择视图', forcing:'Forcing', memory:'单次注入的 memory',
      left:'谱权重', right:'各组贡献与总响应',
      initial:'初始权重', remaining:'剩余贡献', total:'总和', group:'第', slow:'λ 较小 · 衰减较慢', fast:'λ 较大 · 衰减较快',
      time:'Intrinsic time T', eigenvalue:'特征值 λ', weight:'每组的权重', responseAxis:'响应',
      remainingTotal:'剩余响应', normalized:'初始为 100%',
      selectedGroup:'该组', others:'其余', composition:'当前响应的各组占比', colorLabel:'特征值 λ（对数刻度）', bands:'32 个区间',
      hover:'色带显示当前响应的组成；悬停查看各组贡献。', keyboard:'也可使用左右方向键选择区间。',
      sumInsight:'理论示例。粗线是全部 32 组贡献的总和，所选时刻之后以浅色显示。这里的 memory 是单次注入的响应。',
      model:String.raw`对角模型理论示例（\(W = I\)）：\(\lambda_j = j^{-0.8}\)，\(\theta_j^\star = j^{-0.7}\)；262,144 个方向。`,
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
    let mode='memory',selected=-1,timeIndex=data.defaultIndex,mix=0,animation=0;
    const motion=matchMedia('(prefers-reduced-motion: reduce)'),n=data.eigenvalueEdges.length-1;
    const palette=()=>{
      const family=mode==='forcing'?data.colorScale.forcing:data.colorScale;
      return document.documentElement.dataset.theme==='dark'?family.dark:family;
    };
    let colors=palette().bandColors;
    const size={w:400,h:318},x0=62,x1=388,y0=22,y1=265;
    const y=v=>y1-(Math.log10(Math.max(1e-6,Math.min(1,v)))+6)/6*(y1-y0);
    const lmin=data.eigenvalueEdges[0],xl=v=>x0+(Math.log10(v)-Math.log10(lmin))/(-Math.log10(lmin))*(x1-x0),xt=v=>x0+(Math.log10(v)+1)/3*(x1-x0);
    const groupName=b=>zh?`第 ${b+1} 组`:`Group ${b+1}`;
    host.innerHTML=String.raw`<div class="spectral-response__toolbar">
      <div class="spectral-response__response"><span class="spectral-response__title">${c.title}</span>
        <div class="figure-options" role="group" aria-label="${c.select}">
          <button class="figure-option" type="button" data-weight="forcing" aria-controls="${id}-spectral-view" aria-pressed="false">${c.forcing}</button>
          <button class="figure-option" type="button" data-weight="memory" aria-controls="${id}-spectral-view" aria-pressed="true">${c.memory}</button>
          <button class="figure-option" type="button" data-weight="directions" aria-controls="${id}-directions-view" aria-pressed="false">${c.directions}</button>
        </div>
      </div>
      <div class="spectral-response__time"><label for="${id}-time">${c.time}</label><input id="${id}-time" type="range" min="1" max="${data.times.length-1}" value="${timeIndex}" step="1" aria-describedby="${id}-insight"><output for="${id}-time"></output></div>
      </div>
      <section id="${id}-directions-view" data-directions-view hidden aria-labelledby="${id}-question">
        <h4 class="spectral-response__question" id="${id}-question">${c.question}</h4>
        <div data-directions></div>
        <details class="spectral-response__formula" data-figure-math><summary>${c.formulas}</summary>
          <p data-directions-model></p>
          <p>\[\begin{aligned}
            a_j &= \frac{\eta^2\widehat{\lambda}_j^2}{B},\\
            q_j &= (1-\eta\widehat{\lambda}_j)^2 + \frac{\eta^2\widehat{\lambda}_j^2}{B}
          \end{aligned}\]</p>
          <p>\[\frac{K(\ell)}{K(0)} = \frac{\sum_j a_j q_j^\ell}{\sum_j a_j}\]</p>
        </details>
      </section>
      <section id="${id}-spectral-view" data-spectral-view><div class="spectral-response__plots"><div class="spectral-response__panel"><h4 data-left-title></h4><div data-left></div><div class="spectral-response__legend"><span><i class="spectral-response__swatch spectral-response__swatch--ghost"></i>${c.initial}</span><span><i class="spectral-response__swatch"></i>${c.remaining}</span></div><div class="spectral-response__rates"><span>${c.slow}</span><span>${c.fast}</span></div></div><div class="spectral-response__panel"><h4 data-right-title></h4><div data-right></div><div class="spectral-response__legend" data-sum-legend><span><i class="spectral-response__line spectral-response__line--sum"></i>${c.total}</span><span>${c.bands}</span></div></div></div>
      <div class="spectral-response__colors"><span>${c.colorLabel}</span><div data-color-scale></div></div>
      <div class="spectral-response__ledger"><div data-addition><div class="spectral-response__readout"><span>${c.remainingTotal} <strong data-sum-value></strong></span><span class="spectral-response__normalization">(${c.normalized})</span></div><div class="spectral-response__stack" role="group" aria-label="${c.composition}">${Array.from({length:n},(_,b)=>`<span data-segment="${b}" style="background:${colors[b]}" title="${groupName(b)}"></span>`).join('')}</div></div><div class="spectral-response__band-info" data-band-info>${c.hover}</div></div>
      <details class="spectral-response__formula" data-figure-math>
        <summary>${c.formulas}</summary>
        <p class="spectral-response__model">${c.model}</p>
        <p class="spectral-response__scope">${c.scope}</p>
        <p>\[E_a(T) = \frac{\sum_j w_j^a \exp(-2\lambda_j T)}{\sum_j w_j^a}\]</p>
        <p>\[w_j^F = \lambda_j |\theta_j^\star|^2,\qquad w_j^K = \lambda_j^2\]</p>
      </details></section>`;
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
    sumCurves.append(total);right.plot.append(cursor,...bandDots,sumDot);
    const path=values=>{const a=[];for(let i=1;i<data.times.length;i++){if(values[i]<1e-6)break;a.push(`${a.length?'L':'M'}${xt(data.times[i]).toFixed(2)},${y(values[i]).toFixed(2)}`);}return a.join(' ');};
    const paths={};for(const family of ['forcing','memory']){const r=data.responses[family];paths[family]={total:path(r.total),bands:Array.from({length:n},(_,b)=>path(r.bands.map(row=>row[b])))};}
    function updatePalette(){
      const next=palette();colors=next.bandColors;
      colors.forEach((color,b)=>{initial[b].style.fill=color;initial[b].style.stroke=color;remaining[b].style.fill=color;bandPaths[b].setAttribute('stroke',color);bandDots[b].setAttribute('fill',color);q(`[data-segment="${b}"]`).style.background=color;});
      gradient.querySelectorAll('stop').forEach((stop,i)=>stop.setAttribute('stop-color',next.stops[i].color));
    }
    new MutationObserver(updatePalette).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    const mixed=(f,k)=>mix*f+(1-mix)*k;
    function visible(node,show){node.style.display=show?'':'none';}
    function highlight(b){selected=b;bandPaths.forEach((p,i)=>p.classList.toggle('is-highlighted',i===b));remaining.forEach((r,i)=>r.classList.toggle('is-highlighted',i===b));qa('[data-segment]').forEach((r,i)=>r.classList.toggle('is-highlighted',i===b));root.classList.toggle('has-selected-group',b>=0);bandDots.forEach((dot,i)=>visible(dot,i===b&&mixed(data.responses.forcing.bands[timeIndex][i],data.responses.memory.bands[timeIndex][i])>=1e-6));if(b<0)column.setAttribute('width','0');else{column.setAttribute('x',xl(data.eigenvalueEdges[b]));column.setAttribute('width',xl(data.eigenvalueEdges[b+1])-xl(data.eigenvalueEdges[b]));}bandInfo();}
    function bandInfo(){
      const out=q('[data-band-info]');
      if(selected<0){out.textContent=c.hover;return;}
      const a=data.eigenvalueEdges[selected],b=data.eigenvalueEdges[selected+1],v=mixed(data.responses.forcing.bands[timeIndex][selected],data.responses.memory.bands[timeIndex][selected]),total=mixed(data.responses.forcing.total[timeIndex],data.responses.memory.total[timeIndex]);
      const range=document.createElement('span'),contribution=document.createElement('span');
      range.textContent=`λ ${a.toPrecision(2)}–${b.toPrecision(2)}`;
      contribution.textContent=`${c.selectedGroup} ${pct(v)} + ${c.others} ${pct(Math.max(0,total-v))} ≈ ${pct(total)}`;
      out.replaceChildren(range,contribution);
    }
    function updateTime(){
      timeIndex=Number(q('input').value);const t=data.times[timeIndex],f=data.responses.forcing,k=data.responses.memory,x=xt(t),value=mixed(f.total[timeIndex],k.total[timeIndex]);
      q('output').textContent=number(t);q('input').setAttribute('aria-valuetext',`T = ${number(t)}`);root.dataset.spectralTime=String(t);
      elapsed.setAttribute('width',Math.max(0,Math.min(x1-x0,x-x0)));
      cursor.setAttribute('x1',x);cursor.setAttribute('x2',x);sumDot.setAttribute('cx',x);sumDot.setAttribute('cy',y(value));q('[data-sum-value]').textContent=pct(value);
      for(let b=0;b<n;b++){const v=mixed(f.bands[timeIndex][b],k.bands[timeIndex][b]),top=y(v);remaining[b].setAttribute('y',top);remaining[b].setAttribute('height',Math.max(0,y1-top));bandDots[b].setAttribute('cx',x);bandDots[b].setAttribute('cy',top);visible(bandDots[b],selected===b&&v>=1e-6);const segment=q(`[data-segment="${b}"]`);segment.style.flexBasis=`${100*v/value}%`;segment.title=`${groupName(b)}: ${pct(v/value)} ${zh?'的当前剩余响应':'of the current response'}`;}
      bandInfo();
    }
    function renderWeights(){
      const f=data.responses.forcing,k=data.responses.memory;
      initial.forEach((bar,b)=>{const top=y(mixed(f.bands[0][b],k.bands[0][b]));bar.setAttribute('y',top);bar.setAttribute('height',Math.max(0,y1-top));});
      const settled=mix===0||mix===1,family=mix===1?'forcing':'memory';
      bandPaths.forEach((line,b)=>line.setAttribute('d',settled?paths[family].bands[b]:path(f.bands.map((row,i)=>mixed(row[b],k.bands[i][b])))));
      total.setAttribute('d',settled?paths[family].total:path(f.total.map((value,i)=>mixed(value,k.total[i]))));updateTime();
    }
    const model=data.singleInjection;
    if (model && typeof window.renderSingleInjection==='function') {
      window.renderSingleInjection(q('[data-directions]'),model,root.dataset.lang,id);
      q('[data-directions-model]').textContent=zh
        ? String.raw`八方向理论示例。取 \(\widehat{\lambda}_1 = 1\)，由左图的初始占比确定其余特征值的相对大小。右图使用固定学习率 \(\eta = ${model.eta}\) 和 batch size \(B = ${model.batch}\) 计算。\(q_j\) 是方向 \(j\) 每过一步保留的比例。`
        : String.raw`Eight-direction theoretical example. We set \(\widehat{\lambda}_1 = 1\) and recover the relative eigenvalues from the initial shares on the left. The bands on the right use a fixed learning rate \(\eta = ${model.eta}\) and batch size \(B = ${model.batch}\). Direction \(j\) retains a fraction \(q_j\) per step.`;
    } else {
      q('[data-weight="directions"]').hidden=true;
    }

    q('[data-left-title]').textContent=left.title.textContent=c.left;
    q('[data-right-title]').textContent=right.title.textContent=c.right;

    function updateMode(nextMode, animate=true) {
      const previous=mode;
      mode=nextMode;
      if (animation) {
        cancelAnimationFrame(animation);
        animation=0;
      }
      const directions=mode==='directions';
      const spectralView=q('[data-spectral-view]');
      spectralView.hidden=directions;
      q('[data-directions-view]').hidden=!directions;
      q('.spectral-response__time').hidden=directions;
      root.dataset.spectralWeight=mode;
      root.classList.toggle('has-selected-group',!directions && selected>=0);
      root.style.setProperty('--spectral-selected',mode==='forcing'?'var(--spectral-forcing)':'var(--spectral-memory)');
      qa('[data-weight]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.weight===mode)));
      if (directions) {
        caption.textContent=c.directionsInsight;
        return;
      }

      spectralView.setAttribute('aria-label',c[mode]);
      left.svg.setAttribute('aria-label',`${c.left}: ${c[mode]}. ${c.keyboard}`);
      right.svg.setAttribute('aria-label',`${c.right}: ${c[mode]}. ${c.description}`);
      caption.textContent=mode==='forcing'?c.forcingInsight:c.sumInsight;
      updatePalette();
      layoutScale();
      const target=mode==='forcing'?1:0;
      if (!animate || previous==='directions' || motion.matches || Math.abs(mix-target)<1e-6) {
        mix=target;
        renderWeights();
        return;
      }

      const from=mix, start=performance.now();
      function frame(now) {
        const progress=Math.min(1,(now-start)/300);
        mix=progress===1?target:from+(target-from)*progress*progress*(3-2*progress);
        renderWeights();
        animation=progress<1?requestAnimationFrame(frame):0;
      }
      animation=requestAnimationFrame(frame);
    }
    q('input').addEventListener('input',updateTime);
    qa('[data-weight]').forEach(button=>button.addEventListener('click',()=>{
      if (button.dataset.weight!==mode) updateMode(button.dataset.weight);
    }));
    qa('[data-segment]').forEach((segment,b)=>{segment.addEventListener('pointerenter',()=>{q('[data-band-info]').setAttribute('aria-live','off');highlight(b);});segment.addEventListener('click',()=>{q('[data-band-info]').setAttribute('aria-live','polite');highlight(b);});});
    q('.spectral-response__stack').addEventListener('pointerleave',()=>highlight(-1));
    left.svg.addEventListener('pointerleave',()=>highlight(-1));left.svg.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End','Escape'].includes(event.key))return;event.preventDefault();q('[data-band-info]').setAttribute('aria-live','polite');q('[data-band-info]').setAttribute('aria-atomic','true');highlight(event.key==='Escape'?-1:event.key==='Home'?0:event.key==='End'?n-1:Math.max(0,Math.min(n-1,(selected<0?Math.floor(n/2):selected)+(event.key==='ArrowRight'?1:-1))));});
    motion.addEventListener?.('change',()=>updateMode(mode,false));host.hidden=false;updateMode(mode,false);root.classList.add('is-ready');document.dispatchEvent(new Event('research-figure-ready'));
  }
  document.querySelectorAll('[data-spectral-response]').forEach(root=>fetch(root.dataset.src).then(r=>{if(!r.ok)throw new Error('Spectral data unavailable.');return r.json();}).then(data=>mount(root,data)).catch(()=>root.classList.remove('is-ready')));
})();
