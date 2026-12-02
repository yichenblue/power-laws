/* Rapid-target experiment: expected Gaussian SGD risk and actual sampled runs.
   Left and middle response/mass pairs are normalized together; only the right panel adds F + M.
   Every selected time and history bin comes from the exported discrete recurrence. */
(() => {
  'use strict';
  const NS='http://www.w3.org/2000/svg';
  const COPY={
    en:{forcing:'Forcing',kernel:'Memory',single:'Single injection',normalization:'Each response / weighted-mass pair uses the same normalization.',swipe:'Swipe to compare the three panels.',loss:'Loss',normalized:'Normalized',time:'Intrinsic time T',lag:'Time since update',observed:'○ SGD · 20-run mean',early:'Early',crossover:'Crossover',tail:'Tail',history:'Which SGD updates still affect the loss?',sourceTime:'SGD update steps',share:'Share of current memory (all bars sum to 100%)',method:'Model and data',earlyNote:'Initial error dominates: loss still follows forcing.',crossNote:'Accumulated memory catches up with forcing; loss begins to depart from it.',tailNote:'Forcing has faded. Accumulated memory now controls the loss tail.',normalizedForcing:'F(T) / F(0)',normalizedKernel:'k(T) / k(0)',spectrum:'Cumulative weight',expected:'Expected risk',mainAlt:'Expected SGD loss, forcing and accumulated memory, with measured SGD observations. Select time below to inspect their contributions.',forcingAlt:'Normalized forcing falls rapidly. The lighter staircase shows the corresponding weighted mass below the inverse-time threshold.',kernelAlt:'The normalized single-injection response and its weighted mass have a three-quarter power-law tail. This is not accumulated memory.',historyAlt:'Each bar shows one group of updates as a share of current memory. All bars sum to 100%. Use the left and right arrows to select a group.',model:'The same experiment as the original figure: λⱼ = j⁻⁰·⁸, |θⱼ★|² ∝ e⁻ʲ, 524,288 directions, η = 0.05, batch size 16, and no label noise. Lines show the finite-step expected-risk recurrence; open circles show the mean of 20 sampled SGD runs. All right-panel curves use the same risk scale. Each left/middle response and its weighted mass share one normalization by their total spectral weight. History bars sum actual source-step contributions, not the height of the normalized kernel.',cutoffNote:'Pale staircases show normalized cumulative spectral mass for λ ≤ 1/T; they compare decay shapes, not exact equality.'},
    zh:{forcing:'Forcing',kernel:'Memory',single:'单次注入响应',normalization:'每对响应与 weighted mass 使用相同的归一化。',swipe:'横向滑动查看三张图。',loss:'Loss',normalized:'归一化响应',time:'Intrinsic time T',lag:'距更新的内在时间',observed:'○ SGD · 20 次均值',early:'早期',crossover:'转折',tail:'尾部',history:'哪些 SGD 更新还在影响当前的 loss？',sourceTime:'SGD 更新步数',share:'占当前 memory 的比例（合计 100%）',method:'模型与数据',earlyNote:'初始误差占主导，loss 仍然接近 forcing。',crossNote:'累计 memory 追上 forcing，loss 开始偏离 forcing 的下降轨迹。',tailNote:'Forcing 已大幅消退，loss 的尾部由累计 memory 主导。',normalizedForcing:'F(T) / F(0)',normalizedKernel:'k(T) / k(0)',spectrum:'累计谱权重',expected:'期望风险',mainAlt:'SGD 的期望 loss、forcing 和累计 memory，以及真实 SGD 观测点。通过下方时间滑块查看它们的贡献。',forcingAlt:'归一化 forcing 与浅色 weighted mass 阶梯线直接对照；阶梯线累计逆时间阈值以下的目标谱权重。',kernelAlt:'归一化单次注入响应及浅色 weighted mass 阶梯线均具有接近四分之三次幂的尾部；这里不是 loss 中的累计 memory。',historyAlt:'每根柱子表示一组更新占当前 memory 的比例。各柱相加为 100%。用左右方向键选择一组更新。',model:'沿用原实验：λⱼ = j⁻⁰·⁸，|θⱼ★|² ∝ e⁻ʲ，共 524,288 个方向，η = 0.05，batch size 为 16，无 label noise。曲线由有限步长期望递推计算，空心点是 20 次真实 SGD 运行的均值。右图各分量使用同一风险尺度；左、中图各自的响应与 weighted mass 按同一总谱权重归一化。历史柱累计逐次注入的真实贡献，不使用归一化 kernel 的高度代替。',cutoffNote:'浅色阶梯线是 λ ≤ 1/T的归一化累计谱权重，用来比较下降规律，并非逐点相等。'}
  };
  const superscript=s=>String(s).split('').map(x=>({'-':'⁻','0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹'}[x]||x)).join('');
  const tick=v=>v===1?'1':'10'+superscript(Math.round(Math.log10(v)));
  const ledgerFmt=v=>v>=.01&&v<10?Number(v.toPrecision(5)).toString():fmt(v);
  const fmt=v=>{if(v===0)return '0';if(v>=.001&&v<1e4)return Number(v.toPrecision(3)).toString();const p=Math.floor(Math.log10(Math.abs(v)));return Number((v/10**p).toPrecision(3))+'×10'+superscript(p);};
  const percent = fraction => {
    const value = 100 * fraction;
    if (Math.abs(value - 100) < 1e-8) return '100%';
    if (value > 99.9 && value < 100) return '>99.9%';
    if (value > 0 && value < 0.1) return Number(value.toPrecision(2)) + '%';
    return Number(value.toFixed(1)) + '%';
  };
  const historyText = {
    en: {
      context: (step, time, loss, memory, share) =>
        `At step ${step} (T = ${time}), total loss is ${loss}. Sampling noise from SGD updates accounts for about ${memory} of that loss (${share}). This is the current memory M.`,
      one: (step, time, share, age) =>
        `The update at step ${step} (T = ${time}) accounts for ${share} of current memory. ${age === '0' ? 'This is the current step.' : `It occurred ${age} units of intrinsic time ago.`}`,
      many: (steps, count, times, share) =>
        `Steps ${steps} (T = ${times}) contain ${count} updates. Together they account for ${share} of current memory.`
    },
    zh: {
      context: (step, time, loss, memory, share) =>
        `第 ${step} 步（T = ${time}）的总 loss 为 ${loss}。其中约 ${memory}（${share}）来自 SGD 各步留下的采样扰动，这部分就是当前的 memory M。`,
      one: (step, time, share, age) =>
        `第 ${step} 步（T = ${time}）留下的扰动占当前 memory 的 ${share}。${age === '0' ? '这就是当前这一步。' : `距这次更新已过去 ${age} 个内在时间单位。`}`,
      many: (steps, count, times, share) =>
        `第 ${steps} 步（T = ${times}）共有 ${count} 次更新，它们留下的扰动合计占当前 memory 的 ${share}。`
    }
  };
  const stepRange = bin => bin.sourceStartStep + 1 === bin.sourceEndStepExclusive
    ? String(bin.sourceEndStepExclusive)
    : (bin.sourceStartStep + 1) + '–' + bin.sourceEndStepExclusive;
  const make=(tag,attrs={},text)=>{const n=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);if(text!==undefined)n.textContent=text;return n;};
  const log=v=>Math.log10(Math.max(1e-300,v));
  const near=(arr,v)=>{let l=0,r=arr.length-1;while(l<r){const m=(l+r)>>1;if(arr[m]<v)l=m+1;else r=m;}return l>0&&Math.abs(arr[l-1]-v)<Math.abs(arr[l]-v)?l-1:l;};
  let count=0;
  async function mount(root){
    const host=root.querySelector('.rapid-target__interactive');
    const response=await fetch(root.dataset.src);if(!response.ok)throw new Error('Experiment data unavailable');
    const d=await response.json(),c=COPY[root.dataset.lang==='zh'?'zh':'en'],id='rapid-target-'+(++count);
    if(!Array.isArray(d.time)||d.time.length<3||!d.history||!d.kernel)throw new Error('Incomplete experiment data');
    const historyCopy = historyText[root.dataset.lang === 'zh' ? 'zh' : 'en'];
    const stages=['early','crossover','tail'];
    let selected=d.landmarks.crossover,historySelected=0,frame=0;
    const first=Math.max(0,d.time.findIndex(t=>t>0));
    host.innerHTML=`<div class="rt-stages" role="group" aria-label="${c.time}">${stages.map(s=>`<button type="button" class="rt-stage" data-stage="${s}" aria-pressed="false">${c[s]}</button>`).join('')}</div>
      <div class="rt-strip" tabindex="0" role="group" aria-label="Forcing / Memory / Loss"><div class="rt-panels">
      <section class="rt-panel"><div class="rt-heading"><h4>${c.forcing}</h4></div><svg class="rt-chart" data-forcing role="img" aria-label="${c.forcingAlt}"></svg><div class="rt-legend"><span class="rt-key rt-forcing"><i></i><span>F(T)</span></span><span class="rt-key rt-mass-forcing"><i></i><span>ν<sup>𝓕</sup>((0,T<sup>−1</sup>])</span></span></div></section>
      <section class="rt-panel"><div class="rt-heading"><h4>${c.kernel}</h4></div><svg class="rt-chart" data-kernel role="img" aria-label="${c.kernelAlt}"></svg><div class="rt-legend"><span class="rt-key rt-memory"><i></i><span>k(T)</span></span><span class="rt-key rt-mass-memory"><i></i><span>ν<sup>𝓚</sup>((0,T<sup>−1</sup>])</span></span></div></section>
      <section class="rt-panel rt-main"><div class="rt-heading"><h4>${c.loss}</h4></div><svg class="rt-chart" data-loss role="img" aria-label="${c.mainAlt}"></svg><div class="rt-legend"><div class="rt-loss-keys"><span class="rt-key rt-loss"><i></i><span>R</span></span><span class="rt-key rt-forcing"><i class="rt-dashed"></i><span>F</span></span><span class="rt-key rt-memory"><i></i><span>M</span></span></div><span>${c.observed}</span></div></section>
      </div></div>
      <div class="rt-time"><label for="${id}-time">T</label><input id="${id}-time" type="range" min="0" max="1000" step="1" value="500"><output for="${id}-time" data-time></output></div>
      <div class="rt-details"><details class="rt-history"><summary>${c.history}</summary><p class="rt-history-note"></p><svg class="rt-chart rt-history-chart" tabindex="0" role="listbox" aria-label="${c.historyAlt}"></svg><p class="rt-history-readout" aria-live="polite"></p></details>
      <details class="rt-meta"><summary>${c.method}</summary><p>${c.model}</p><p>${c.cutoffNote}</p></details></div>`;
    host.hidden=false;
    const fsvg=host.querySelector('[data-forcing]'),ksvg=host.querySelector('[data-kernel]'),rsvg=host.querySelector('[data-loss]');
    const history=host.querySelector('.rt-history'),hsvg=host.querySelector('.rt-history-chart'),hread=host.querySelector('.rt-history-readout');
    const range=host.querySelector('input[type="range"]'),out=host.querySelector('[data-time]');
    let charts={};
    function axes(svg,{xmin=.05,xmax=1000,ymin=1e-6,ymax=1,xticks=[.1,1,10,100,1000],yticks=[1,.01,.0001,.000001],xlabel='',right=14}){
      const w=svg.clientWidth,h=svg.clientHeight,l=43,r=Math.max(l+25,w-right),top=15,b=h-39;
      svg.replaceChildren();svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
      const x=v=>l+(log(v)-log(xmin))/(log(xmax)-log(xmin))*(r-l),y=v=>b-(log(v)-log(ymin))/(log(ymax)-log(ymin))*(b-top);
      const clipId=id+'-'+svg.dataset.chart+'-clip';const defs=make('defs'),clip=make('clipPath',{id:clipId});clip.append(make('rect',{x:l-1,y:top-2,width:r-l+2,height:b-top+3}));defs.append(clip);svg.append(defs);
      yticks.forEach(v=>{const py=y(v);svg.append(make('line',{x1:l,x2:r,y1:py,y2:py,class:'rt-grid'}),make('text',{x:l-9,y:py+4,'text-anchor':'end',class:'rt-tick'},tick(v)));});
      xticks.filter(v=>v>=xmin&&v<=xmax).forEach(v=>{const px=x(v);svg.append(make('line',{x1:px,x2:px,y1:b,y2:b+4,class:'rt-axis'}),make('text',{x:px,y:b+20,'text-anchor':'middle',class:'rt-tick'},tick(v)));});
      svg.append(make('line',{x1:l,x2:r,y1:b,y2:b,class:'rt-axis'}),make('text',{x:r,y:h-2,'text-anchor':'end',class:'rt-label'},xlabel));
      const plot=make('g',{'clip-path':`url(#${clipId})`});svg.append(plot);
      return {svg,plot,w,h,l,r,top,b,x,y,xmin,xmax,ymin,ymax};
    }
    function curve(a,t,vals,cls,extra={},stepped=false){
      let path='';for(let i=0;i<t.length;i++){if(t[i]<=0||vals[i]<=0)continue;const px=a.x(t[i]).toFixed(2),py=a.y(vals[i]).toFixed(2);path+=path?(stepped?'H'+px+'V'+py+' ':'L'+px+','+py+' '):'M'+px+','+py+' ';}
      const p=make('path',{d:path,class:'rt-line '+cls,...extra});a.plot.append(p);return p;
    }
    function marker(a,t,v,cls){if(t<a.xmin||t>a.xmax||v<a.ymin||v>a.ymax)return;const x=a.x(t);a.plot.append(make('line',{x1:x,x2:x,y1:a.top,y2:a.b,class:'rt-cursor'}),make('circle',{cx:x,cy:a.y(v),r:4.2,class:'rt-point '+cls}));}
    function guide(a,t,y,label='T⁻³ᐟ⁴'){const end=Math.min(a.xmax,t*9);const endY=y*(end/t)**(-.75);a.plot.append(make('path',{d:`M${a.x(t)},${a.y(y)} L${a.x(end)},${a.y(endY)}`,class:'rt-guide'}));a.svg.append(make('text',{x:Math.min(a.r-41,a.x(Math.sqrt(t*end))+4),y:a.y(y*(Math.sqrt(end/t))**(-.75))-8,class:'rt-label rt-reference-label'},label));}
    function renderPlots(){
      const T=d.time[selected],f=d.forcing[selected],m=d.memory[selected],r=d.risk[selected];
      fsvg.dataset.chart='f';ksvg.dataset.chart='k';rsvg.dataset.chart='r';
      const af=axes(fsvg,{xmax:100,ymin:1e-16,yticks:[1,1e-4,1e-8,1e-12,1e-16],xlabel:'T = ηt'});
      curve(af,d.time,d.forcingCutoff,'rt-cutoff rt-mass-forcing',{},true);curve(af,d.time,d.forcingNormalized,'rt-forcing');
      marker(af,T,d.forcingNormalized[selected],'rt-forcing');
      const bin=history.open&&historySelected>=0?d.history[selected].bins[historySelected]:null;
      const ak=axes(ksvg,{ymin:1e-3,yticks:[1,.1,.01,.001],xlabel:c.lag});
      if(bin&&bin.upperLag>=ak.xmin){const left=ak.x(Math.max(ak.xmin,bin.lowerLag)),right=ak.x(Math.min(ak.xmax,bin.upperLag));ak.plot.append(make('rect',{x:left,y:ak.top,width:Math.max(1,right-left),height:ak.b-ak.top,fill:'var(--rt-memory)','fill-opacity':.08}));}
      curve(ak,d.kernel.time,d.kernel.cutoff,'rt-cutoff rt-mass-memory',{},true);curve(ak,d.kernel.time,d.kernel.response,'rt-memory');
      // Without a selected historical interval, the marker follows an injection at step zero.
      const lag=bin?bin.lag:Math.max(0,T-(d.meta.eta||.05));
      let ki=near(d.kernel.time,lag);if(d.kernel.time[ki]<lag)ki=Math.min(ki+1,d.kernel.time.length-1);const lo=Math.max(0,ki-1),a=d.kernel.time[lo],b=d.kernel.time[ki];const weight=a>0&&b>a?(log(lag)-log(a))/(log(b)-log(a)):0;const kval=a>0?10**(log(d.kernel.response[lo])+Math.max(0,Math.min(1,weight))*(log(d.kernel.response[ki])-log(d.kernel.response[lo]))):d.kernel.response[ki];marker(ak,lag,kval,'rt-memory');
      const gi=near(d.kernel.time,25);guide(ak,d.kernel.time[gi],d.kernel.response[gi]*2.2,'T⁻³ᐟ⁴');
      const ar=axes(rsvg,{ymin:1e-6,yticks:[1,.01,.0001,.000001],xlabel:'T = ηt'});
      if(bin){const left=ar.x(Math.max(ar.xmin,bin.start)),right=ar.x(Math.max(ar.xmin,bin.end));ar.plot.append(make('rect',{x:left,y:ar.top,width:Math.max(1,right-left),height:ar.b-ar.top,fill:'var(--rt-memory)','fill-opacity':.08}));}
      // One cursor behind the curves; total risk remains above its two components.
      if(T>=ar.xmin&&T<=ar.xmax)ar.plot.append(make('line',{x1:ar.x(T),x2:ar.x(T),y1:ar.top,y2:ar.b,class:'rt-cursor'}));
      const ri=near(d.time,90);guide(ar,d.time[ri],d.risk[ri]*2.8,'T⁻³ᐟ⁴');
      curve(ar,d.time,d.forcing,'rt-forcing',{'stroke-dasharray':'5 4'});curve(ar,d.time,d.memory,'rt-memory');curve(ar,d.time,d.risk,'rt-loss');
      const obs=d.observations,chosen=[];for(let i=0;i<obs.time.length;i++){if(obs.time[i]<=0)continue;const x=ar.x(obs.time[i]);if(x<ar.l||x>ar.r)continue;if(!chosen.length||x-chosen[chosen.length-1].x>21||i===obs.time.length-1)chosen.push({x,v:obs.mean[i]});}
      chosen.forEach(p=>ar.plot.append(make('circle',{cx:p.x,cy:ar.y(p.v),r:1.7,class:'rt-observed'})));
      [[f,'rt-forcing',2.4],[m,'rt-memory',2.4],[r,'rt-loss',4.2]].forEach(([v,cls,radius])=>{
        if(T>=ar.xmin&&T<=ar.xmax&&v>=ar.ymin&&v<=ar.ymax)ar.plot.append(make('circle',{cx:ar.x(T),cy:ar.y(v),r:radius,class:'rt-point '+cls}));
      });
      charts={f:af,k:ak,r:ar};
      out.textContent=fmt(T);range.value=Math.round(1000*(log(T)-log(d.time[first]))/(log(d.time[d.time.length-1])-log(d.time[first])));range.setAttribute('aria-valuetext',`T = ${fmt(T)}`);
      const ratio=m/r;
      host.querySelectorAll('[data-stage]').forEach((button,index)=>{
        const landmark=d.landmarks[button.dataset.stage];
        button.setAttribute('aria-pressed',String(selected===landmark));
        button.classList.toggle('is-past',selected>landmark);
        if(index+1<stages.length){
          const start=log(d.time[landmark]),end=log(d.time[d.landmarks[stages[index+1]]]);
          const progress=Math.max(0,Math.min(1,(log(T)-start)/(end-start)));
          button.style.setProperty('--rt-progress',progress*100+'%');
        }
      });
      rsvg.setAttribute('aria-label',`${c.mainAlt} T=${fmt(T)}; F=${fmt(f)}, M=${fmt(m)}, R=${fmt(r)}.`);
      root.dataset.selectedTime=String(T);root.dataset.memoryShare=String(ratio);
    }
    function describeBin(bin) {
      const count = bin.sourceEndStepExclusive - bin.sourceStartStep;
      const share = percent(bin.contribution / d.memory[selected]);
      if (count === 1) return historyCopy.one(stepRange(bin), fmt(bin.start), share, fmt(bin.lag));
      return historyCopy.many(stepRange(bin), count, fmt(bin.start) + '–' + fmt(bin.end), share);
    }
    function updateHistorySelection(){
      const bin = d.history[selected].bins[historySelected];
      hsvg.querySelectorAll('[data-bin]').forEach((group,i) => {
        group.setAttribute('aria-selected', String(i === historySelected));
      });
      hsvg.setAttribute('aria-activedescendant', id + '-bin-' + historySelected);
      hread.textContent = describeBin(bin);
    }
    function chooseBin(index) {
      if (index === historySelected) return;
      historySelected = index;
      updateHistorySelection();
      renderPlots();
    }
    function renderHistory(){
      if(!history.open)return;
      const bins=d.history[selected].bins,M=d.memory[selected],w=hsvg.clientWidth,h=hsvg.clientHeight,l=40,r=w-12,top=23,b=h-30;
      host.querySelector('.rt-history-note').textContent = historyCopy.context(
        d.step[selected], fmt(d.time[selected]), ledgerFmt(d.risk[selected]), fmt(M), percent(M/d.risk[selected])
      );
      hsvg.replaceChildren();hsvg.setAttribute('viewBox',`0 0 ${w} ${h}`);
      const maxShare=Math.max(.1,...bins.map(v=>v.contribution/M)),ceiling=Math.min(1,Math.ceil(maxShare*10)/10),bw=(r-l)/Math.max(1,bins.length);
      hsvg.append(make('text',{x:l,y:13,class:'rt-label'},c.share),make('line',{x1:l,x2:r,y1:b,y2:b,class:'rt-axis'}),make('text',{x:r,y:h-1,'text-anchor':'end',class:'rt-label'},c.sourceTime));
      [0,ceiling].forEach(v=>{const y=b-(b-top)*v/ceiling;hsvg.append(make('text',{x:l-7,y:y+4,'text-anchor':'end',class:'rt-label'},Math.round(100*v)+'%'));if(v)hsvg.append(make('line',{x1:l,x2:r,y1:y,y2:y,class:'rt-grid'}));});
      // Each bar is a group of updates. Leave room for ranges near the end of training.
      const tickGap = Math.max(1, Math.ceil(86 / bw));
      bins.forEach((bin,i)=>{const fraction=bin.contribution/M,height=Math.max(0,(b-top)*fraction/ceiling),x=l+i*bw;
        const group=make('g',{id:id+'-bin-'+i,'data-bin':i,role:'option','aria-selected':String(i===historySelected),'aria-label':describeBin(bin)});
        const amount = fmt(bin.contribution);
        const title = root.dataset.lang === 'zh' ? `这组更新贡献的 loss：${amount}` : `Loss from this group of updates: ${amount}`;
        group.append(make('title',{},title),make('rect',{x:x+2,y:b-height,width:Math.max(1,bw-4),height,class:'rt-history-bar'}),make('rect',{x,y:top,width:bw,height:b-top,fill:'transparent'}));
        group.addEventListener('pointermove',()=>chooseBin(i));
        group.addEventListener('click',()=>chooseBin(i));
        hsvg.append(group);
        const last = bins.length - 1;
        if (i === 0 || i === last || (i % tickGap === 0 && last - i >= tickGap)) {
          hsvg.append(make('text',{x:x+bw/2,y:b+15,'text-anchor':'middle',class:'rt-label'},stepRange(bin)));
        }
      });
      updateHistorySelection();
    }
    function render(){renderPlots();renderHistory();}
    function setTime(i){selected=Math.max(first,Math.min(d.time.length-1,Number(i)));historySelected=0;render();}
    range.addEventListener('input',()=>{const t=10**(log(d.time[first])+Number(range.value)/1000*(log(d.time[d.time.length-1])-log(d.time[first])));setTime(near(d.time,t));});
    host.querySelectorAll('[data-stage]').forEach(b=>b.addEventListener('click',()=>setTime(d.landmarks[b.dataset.stage])));
    history.addEventListener('toggle',()=>{historySelected=0;render();});
    hsvg.addEventListener('keydown',e=>{
      const last = d.history[selected].bins.length - 1;
      const next = {ArrowRight:Math.min(last,historySelected+1),ArrowLeft:Math.max(0,historySelected-1),Home:0,End:last};
      if (Object.hasOwn(next,e.key)) { e.preventDefault(); chooseBin(next[e.key]); }
    });
    rsvg.addEventListener('pointerdown',e=>{if(e.button!==0)return;const a=charts.r,box=rsvg.getBoundingClientRect(),x=e.clientX-box.left;if(x<a.l||x>a.r)return;setTime(near(d.time,10**(log(a.xmin)+(x-a.l)/(a.r-a.l)*(log(a.xmax)-log(a.xmin)))));});
    const redraw=()=>{if(frame)cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{frame=0;render();});};
    new ResizeObserver(redraw).observe(root);
    root.classList.add('is-ready');render();document.dispatchEvent(new Event('research-figure-ready'));
  }
  document.querySelectorAll('[data-rapid-target]').forEach(root=>mount(root).catch(error=>{root.classList.remove('is-ready');const host=root.querySelector('.rapid-target__interactive');if(host)host.hidden=true;console.warn('Rapid-target experiment retains its static fallback.',error);}));
})();
