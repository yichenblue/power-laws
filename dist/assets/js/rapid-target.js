/* Rapid-target experiment: expected Gaussian SGD risk and actual sampled runs.
   Left and middle response/mass pairs are normalized together; only the right panel adds F + M.
   Each update’s contribution uses the exported discrete recurrence at its exact lag. */
(() => {
  'use strict';
  const NS='http://www.w3.org/2000/svg';
  const COPY={
    en:{forcing:'Forcing',kernel:'Memory',single:'Single-injection response',normalization:'Each response / weighted-mass pair uses the same normalization.',swipe:'Swipe to compare the three panels.',loss:'Loss',normalized:'Normalized response',time:'Intrinsic time T',lag:'Intrinsic time since update',observed:'○ SGD · 20-run mean',early:'Early',crossover:'Crossover',tail:'Tail',history:'Which SGD updates still affect the loss?',sourceTime:'SGD update steps',share:'One update’s share of current memory',method:'Model and data',earlyNote:'Initial error dominates: loss still follows forcing.',crossNote:'Accumulated memory catches up with forcing; loss begins to depart from it.',tailNote:'Forcing has faded. Accumulated memory now controls the loss tail.',normalizedForcing:'F(T) / F(0)',normalizedKernel:'k(T) / k(0)',spectrum:'Cumulative spectral weight',expected:'Expected risk',mainAlt:'Expected SGD loss, forcing and accumulated memory, with measured SGD observations. Select time below to inspect their contributions.',forcingAlt:'The lighter staircase shows the cumulative target-weighted spectral mass below the inverse-time threshold, alongside the normalized forcing response.',kernelAlt:'The normalized single-injection response and the pale staircase of weighted mass both have tail exponents close to three quarters. This panel shows the response to one injection.',historyAlt:'Select an SGD update to inspect its share of current memory. Use the left and right arrows to move one step.',model:String.raw`The same experiment as the original figure: \(\lambda_j=j^{-0.8}\), \(|\theta_j^\star|^2\propto e^{-j}\), 524,288 directions, \(\eta=0.05\), batch size 16, and no label noise. Lines show the finite-step expected-risk recurrence; open circles show the mean of 20 sampled SGD runs. All right-panel curves use the same risk scale. Each left/middle response and its weighted mass share one normalization by their total spectral weight. Each update’s share uses its contribution in the finite-step recurrence.`,cutoffNote:String.raw`Pale staircases show normalized cumulative spectral mass for \(\lambda\le 1/T\); they compare decay shapes, not exact equality.`},
    zh:{forcing:'Forcing',kernel:'Memory',single:'单次注入响应',normalization:'每对响应与 weighted mass 使用相同的归一化。',swipe:'横向滑动查看三张图。',loss:'Loss',normalized:'归一化响应',time:'Intrinsic time T',lag:'距更新的内在时间',observed:'○ SGD · 20 次均值',early:'早期',crossover:'转折',tail:'尾部',history:'哪些 SGD 更新还在影响当前的 loss？',sourceTime:'SGD 更新步数',share:'单次更新占当前 memory 的比例',method:'模型与数据',earlyNote:'初始误差占主导，loss 仍然接近 forcing。',crossNote:'累计 memory 追上 forcing，loss 开始偏离 forcing 的下降轨迹。',tailNote:'Forcing 已大幅消退，loss 的尾部由累计 memory 主导。',normalizedForcing:'F(T) / F(0)',normalizedKernel:'k(T) / k(0)',spectrum:'累计谱权重',expected:'期望风险',mainAlt:'SGD 的期望 loss、forcing 和累计 memory，以及真实 SGD 观测点。通过下方时间滑块查看它们的贡献。',forcingAlt:'归一化 forcing 与浅色 weighted mass 阶梯线直接对照；阶梯线累计逆时间阈值以下的目标谱权重。',kernelAlt:'归一化单次注入响应及浅色 weighted mass 阶梯线均具有接近四分之三次幂的尾部；这里不是 loss 中的累计 memory。',historyAlt:'选择一次 SGD 更新，查看它占当前 memory 的比例。左右方向键可逐步查看。',model:String.raw`沿用原实验：\(\lambda_j=j^{-0.8}\)，\(|\theta_j^\star|^2\propto e^{-j}\)，共 524,288 个方向，\(\eta=0.05\)，batch size 为 16，无 label noise。曲线由有限步长期望递推计算，空心点是 20 次真实 SGD 运行的均值。右图各分量使用同一风险尺度；左、中图各自的响应与 weighted mass 按同一总谱权重归一化。每次更新的占比由它在有限步递推中的贡献算出。`,cutoffNote:String.raw`浅色阶梯线是 \(\lambda\le 1/T\)的归一化累计谱权重，用来比较下降规律，并非逐点相等。`}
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
        String.raw`At step ${step} (${time}), total loss is ${loss}. Sampling noise from SGD updates accounts for about ${memory} of that loss (${share}). This is the current memory \(M\).`,
      one: (step, time, share, age) =>
        `The update at step ${step} (${time}) accounts for ${share} of current memory. ${age}`,
      age: duration => duration === '0' ? 'This is the current step.' : `It occurred ${duration} units of intrinsic time ago.`
    },
    zh: {
      context: (step, time, loss, memory, share) =>
        String.raw`第 ${step} 步（${time}）的总 loss 为 ${loss}。其中约 ${memory}（${share}）来自 SGD 各步留下的采样扰动，这部分就是当前的 memory \(M\)。`,
      one: (step, time, share, age) =>
        `第 ${step} 步（${time}）留下的扰动占当前 memory 的 ${share}。${age}`,
      age: duration => duration === '0' ? '这就是当前这一步。' : `距这次更新已过去 ${duration} 个内在时间单位。`
    }
  };
  const make=(tag,attrs={},text)=>{const n=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);if(text!==undefined)n.textContent=text;return n;};
  const log=v=>Math.log10(Math.max(1e-300,v));
  const near=(arr,v)=>{let l=0,r=arr.length-1;while(l<r){const m=(l+r)>>1;if(arr[m]<v)l=m+1;else r=m;}return l>0&&Math.abs(arr[l-1]-v)<Math.abs(arr[l]-v)?l-1:l;};
  let count=0;
  async function mount(root){
    const host=root.querySelector('.rapid-target__interactive');
    const response=await fetch(root.dataset.src);if(!response.ok)throw new Error('Experiment data unavailable');
    const d=await response.json(),c=COPY[root.dataset.lang==='zh'?'zh':'en'],id='rapid-target-'+(++count);
    if(!Array.isArray(d.time)||d.time.length<3||d.history?.riskBefore?.length!==d.meta.steps||d.history?.kernelByLag?.length!==d.meta.steps||!d.kernel)throw new Error('Incomplete experiment data');
    const historyCopy = historyText[root.dataset.lang === 'zh' ? 'zh' : 'en'];
    // Typeset the fixed symbols once; slider and pointer updates only replace values.
    const field = name => `<span data-history-field="${name}"></span>`;
    const timeField = String.raw`\(T\) = ${field('time')}`;
    const historyNote = historyCopy.context(field('step'), timeField, field('loss'), field('memory'), field('share'));
    const historyReadout = historyCopy.one(field('step'), timeField, field('share'), field('age'));
    const stages=['early','crossover','tail'];
    let selected=d.landmarks.crossover,sourceStep=1,frame=0;
    const first=Math.max(0,d.time.findIndex(t=>t>0));
    host.innerHTML=`<div class="rt-stages" role="group" aria-label="${c.time}">${stages.map(s=>`<button type="button" class="rt-stage" data-stage="${s}" aria-pressed="false">${c[s]}</button>`).join('')}</div>
      <div class="rt-strip" tabindex="0" role="group" aria-label="Forcing / Memory / Loss"><div class="rt-panels">
      <section class="rt-panel"><div class="rt-heading"><h4>${c.forcing}</h4></div><svg class="rt-chart" data-forcing role="img" aria-label="${c.forcingAlt}"></svg><div class="rt-legend"><span class="rt-key rt-forcing"><i></i><span>F(T)</span></span><span class="rt-key rt-mass-forcing"><i></i><span>ν<sup>𝓕</sup>((0,T<sup>−1</sup>])</span></span></div></section>
      <section class="rt-panel"><div class="rt-heading"><h4>${c.kernel}</h4></div><svg class="rt-chart" data-kernel role="img" aria-label="${c.kernelAlt}"></svg><div class="rt-legend"><span class="rt-key rt-memory"><i></i><span>k(T)</span></span><span class="rt-key rt-mass-memory"><i></i><span>ν<sup>𝓚</sup>((0,T<sup>−1</sup>])</span></span></div></section>
      <section class="rt-panel rt-main"><div class="rt-heading"><h4>${c.loss}</h4></div><svg class="rt-chart" data-loss role="img" aria-label="${c.mainAlt}"></svg><div class="rt-legend"><div class="rt-loss-keys"><span class="rt-key rt-loss"><i></i><span>R</span></span><span class="rt-key rt-forcing"><i class="rt-dashed"></i><span>F</span></span><span class="rt-key rt-memory"><i></i><span>M</span></span></div><span>${c.observed}</span></div></section>
      </div></div>
      <div class="rt-time"><label for="${id}-time">T</label><input id="${id}-time" type="range" min="0" max="1000" step="1" value="500"><output for="${id}-time" data-time></output></div>
      <div class="rt-details"><details class="rt-history" data-figure-math><summary>${c.history}</summary><p class="rt-history-note">${historyNote}</p><svg class="rt-chart rt-history-chart" tabindex="0" role="slider" aria-valuemin="1" aria-orientation="horizontal" aria-label="${c.historyAlt}"></svg><p class="rt-history-readout" aria-live="polite" aria-atomic="true">${historyReadout}</p></details>
      <details class="rt-meta" data-figure-math><summary>${c.method}</summary><p>${c.model}</p><p>${c.cutoffNote}</p></details></div>`;
    host.hidden=false;
    const fsvg=host.querySelector('[data-forcing]'),ksvg=host.querySelector('[data-kernel]'),rsvg=host.querySelector('[data-loss]');
    const history=host.querySelector('.rt-history'),hsvg=host.querySelector('.rt-history-chart');
    const fieldsIn = selector => Object.fromEntries([...host.querySelectorAll(selector+' [data-history-field]')]
      .map(node => [node.dataset.historyField, node]));
    const contextFields = fieldsIn('.rt-history-note'), readoutFields = fieldsIn('.rt-history-readout');
    const range=host.querySelector('input[type="range"]'),out=host.querySelector('[data-time]');
    let charts={}, historyPlot;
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
    function marker(a,t,v,cls,layer=a.plot){if(t<a.xmin||t>a.xmax||v<a.ymin||v>a.ymax)return;const x=a.x(t);layer.append(make('line',{x1:x,x2:x,y1:a.top,y2:a.b,class:'rt-cursor'}),make('circle',{cx:x,cy:a.y(v),r:4.2,class:'rt-point '+cls}));}
    function guide(a,t,y,label='T⁻³ᐟ⁴'){const end=Math.min(a.xmax,t*9);const endY=y*(end/t)**(-.75);a.plot.append(make('path',{d:`M${a.x(t)},${a.y(y)} L${a.x(end)},${a.y(endY)}`,class:'rt-guide'}));a.svg.append(make('text',{x:Math.min(a.r-41,a.x(Math.sqrt(t*end))+4),y:a.y(y*(Math.sqrt(end/t))**(-.75))-8,class:'rt-label rt-reference-label'},label));}
    function renderPlots(){
      const T=d.time[selected],f=d.forcing[selected],m=d.memory[selected],r=d.risk[selected];
      fsvg.dataset.chart='f';ksvg.dataset.chart='k';rsvg.dataset.chart='r';
      const af=axes(fsvg,{xmax:100,ymin:1e-16,yticks:[1,1e-4,1e-8,1e-12,1e-16],xlabel:'T = ηt'});
      curve(af,d.time,d.forcingCutoff,'rt-cutoff rt-mass-forcing',{},true);curve(af,d.time,d.forcingNormalized,'rt-forcing');
      marker(af,T,d.forcingNormalized[selected],'rt-forcing');
      const ak=axes(ksvg,{ymin:1e-3,yticks:[1,.1,.01,.001],xlabel:c.lag});
      curve(ak,d.kernel.time,d.kernel.cutoff,'rt-cutoff rt-mass-memory',{},true);curve(ak,d.kernel.time,d.kernel.response,'rt-memory');
      const kernelMarker = make('g'); ak.plot.append(kernelMarker);
      const gi=near(d.kernel.time,25);guide(ak,d.kernel.time[gi],d.kernel.response[gi]*2.2,'T⁻³ᐟ⁴');
      const ar=axes(rsvg,{ymin:1e-6,yticks:[1,.01,.0001,.000001],xlabel:'T = ηt'});
      const sourceGuide = make('g'); ar.plot.append(sourceGuide);
      // One cursor behind the curves; total risk remains above its two components.
      if(T>=ar.xmin&&T<=ar.xmax)ar.plot.append(make('line',{x1:ar.x(T),x2:ar.x(T),y1:ar.top,y2:ar.b,class:'rt-cursor'}));
      const ri=near(d.time,90);guide(ar,d.time[ri],d.risk[ri]*2.8,'T⁻³ᐟ⁴');
      curve(ar,d.time,d.forcing,'rt-forcing',{'stroke-dasharray':'5 4'});curve(ar,d.time,d.memory,'rt-memory');curve(ar,d.time,d.risk,'rt-loss');
      const obs=d.observations,chosen=[];for(let i=0;i<obs.time.length;i++){if(obs.time[i]<=0)continue;const x=ar.x(obs.time[i]);if(x<ar.l||x>ar.r)continue;if(!chosen.length||x-chosen[chosen.length-1].x>21||i===obs.time.length-1)chosen.push({x,v:obs.mean[i]});}
      chosen.forEach(p=>ar.plot.append(make('circle',{cx:p.x,cy:ar.y(p.v),r:1.7,class:'rt-observed'})));
      [[f,'rt-forcing',2.4],[m,'rt-memory',2.4],[r,'rt-loss',4.2]].forEach(([v,cls,radius])=>{
        if(T>=ar.xmin&&T<=ar.xmax&&v>=ar.ymin&&v<=ar.ymax)ar.plot.append(make('circle',{cx:ar.x(T),cy:ar.y(v),r:radius,class:'rt-point '+cls}));
      });
      charts={k:ak,r:ar,kernelMarker,sourceGuide};
      updateSourceMarkers();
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
    function updateSourceMarkers() {
      const {k,r,kernelMarker,sourceGuide} = charts;
      const lagSteps = d.step[selected] - (history.open ? sourceStep : 1);
      kernelMarker.replaceChildren();
      marker(k, lagSteps * d.meta.eta, d.history.kernelByLag[lagSteps] / d.meta.kernelInitialAmplitude,
        'rt-memory', kernelMarker);
      sourceGuide.replaceChildren();
      if (history.open && sourceStep !== d.step[selected]) {
        const x = r.x(sourceStep * d.meta.eta);
        sourceGuide.append(make('line',{x1:x,x2:x,y1:r.top,y2:r.b,class:'rt-source-guide'}));
      }
    }
    // Update j finishes at time j*eta. At step n it contributes h[n-j] R[j-1].
    function contribution(j) {
      return d.history.kernelByLag[d.step[selected] - j] * d.history.riskBefore[j - 1];
    }
    function updateHistorySelection() {
      const n = d.step[selected], amount = contribution(sourceStep);
      const time = fmt(sourceStep * d.meta.eta), share = percent(amount / d.memory[selected]);
      const age = historyCopy.age(fmt((n - sourceStep) * d.meta.eta));
      readoutFields.step.textContent = sourceStep;
      readoutFields.time.textContent = time;
      readoutFields.share.textContent = share;
      readoutFields.age.textContent = age;
      const text = historyCopy.one(sourceStep, 'T = ' + time, share, age);
      hsvg.setAttribute('aria-valuenow', sourceStep);
      hsvg.setAttribute('aria-valuetext', text);
      const x = historyPlot.x(sourceStep), y = historyPlot.y(amount / d.memory[selected]);
      const marker = historyPlot.marker, point = historyPlot.point;
      marker.setAttribute('x1', x); marker.setAttribute('x2', x);
      point.setAttribute('cx', x); point.setAttribute('cy', y);
      historyPlot.title.textContent = root.dataset.lang === 'zh'
        ? `第 ${sourceStep} 步贡献的 loss：${fmt(amount)}`
        : `Loss from update ${sourceStep}: ${fmt(amount)}`;
    }
    function chooseStep(j) {
      if (j === sourceStep) return;
      sourceStep = j;
      updateHistorySelection();
      updateSourceMarkers();
    }
    function renderHistory() {
      if (!history.open) return;
      const n = d.step[selected], M = d.memory[selected];
      contextFields.step.textContent = n;
      contextFields.time.textContent = fmt(d.time[selected]);
      contextFields.loss.textContent = ledgerFmt(d.risk[selected]);
      contextFields.memory.textContent = fmt(M);
      contextFields.share.textContent = percent(M / d.risk[selected]);
      const w = hsvg.clientWidth, h = hsvg.clientHeight, left = 42, right = w - 20;
      if (right <= left) return;
      const top = 25, bottom = h - 38, pitch = (right - left) / n;
      const x = j => left + (j - 0.5) * pitch;
      const shares = new Float64Array(n);
      let peak = 0;
      for (let j = 1; j <= n; j++) {
        shares[j - 1] = contribution(j) / M;
        peak = Math.max(peak, shares[j - 1]);
      }
      const unit = 10 ** Math.floor(Math.log10(peak));
      const ceiling = Math.min(1, Math.ceil(peak / unit) * unit);
      const y = share => bottom - (bottom - top) * share / ceiling;
      const title = make('title');
      hsvg.replaceChildren(title);
      hsvg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      hsvg.setAttribute('aria-valuemax', n);
      hsvg.append(make('text',{x:left,y:13,class:'rt-label'},c.share),
        make('text',{x:right,y:h-1,'text-anchor':'end',class:'rt-label'},c.sourceTime));
      [0, ceiling / 2, ceiling].forEach(value => {
        hsvg.append(make('line',{x1:left,x2:right,y1:y(value),y2:y(value),class:value?'rt-grid':'rt-axis'}),
          make('text',{x:left-6,y:y(value)+4,'text-anchor':'end',class:'rt-label'},percent(value)));
      });
      if (pitch >= 9) {
        const barWidth = Math.min(32, pitch * 0.72);
        shares.forEach((share,i) => hsvg.append(make('rect',{x:x(i+1)-barWidth/2,y:y(share),
          width:barWidth,height:bottom-y(share),class:'rt-history-bar'})));
      } else {
        // One vertex per update, including those that land in the same screen pixel.
        const path = Array.from(shares,(share,i) =>
          (i ? 'L' : 'M') + x(i+1).toFixed(2) + ',' + y(share).toFixed(2)).join(' ');
        hsvg.append(make('path',{d:path,class:'rt-history-line'}));
      }
      // Prefer readable integer ticks and always identify the first and current update.
      const minTick = Math.max(1, 46 / pitch);
      const tickUnit = 10 ** Math.floor(Math.log10(minTick));
      const stride = [1,2,5,10].find(v => v * tickUnit >= minTick) * tickUnit;
      const ticks = [1];
      for (let j = stride; j < n; j += stride) {
        if ((j-1)*pitch >= 36 && (n-j)*pitch >= 36) ticks.push(j);
      }
      if (n > 1) ticks.push(n);
      ticks.forEach(j => hsvg.append(make('text',{x:x(j),y:bottom+17,
        'text-anchor':'middle',class:'rt-label'},j)));
      const marker = make('line',{y1:top,y2:bottom,class:'rt-source-guide'});
      const point = make('circle',{r:3.5,class:'rt-history-point'});
      hsvg.append(marker,point);
      historyPlot = {x,y,left,right,top,bottom,pitch,marker,point,title};
      updateHistorySelection();
    }
    function inspectStep(event) {
      if (!historyPlot) return;
      const box = hsvg.getBoundingClientRect();
      const px = event.clientX - box.left, py = event.clientY - box.top;
      const {left,right,top,bottom,pitch} = historyPlot;
      if (px < left || px > right || py < top || py > bottom) return;
      chooseStep(Math.min(d.step[selected], Math.floor((px-left) / pitch) + 1));
    }
    hsvg.addEventListener('pointermove',inspectStep);
    hsvg.addEventListener('click',inspectStep);
    function render(){renderPlots();renderHistory();}
    function setTime(i){selected=Math.max(first,Math.min(d.time.length-1,Number(i)));sourceStep=1;render();}
    range.addEventListener('input',()=>{const t=10**(log(d.time[first])+Number(range.value)/1000*(log(d.time[d.time.length-1])-log(d.time[first])));setTime(near(d.time,t));});
    host.querySelectorAll('[data-stage]').forEach(b=>b.addEventListener('click',()=>setTime(d.landmarks[b.dataset.stage])));
    history.addEventListener('toggle',()=>{sourceStep=1;render();});
    hsvg.addEventListener('keydown',e=>{
      const last = d.step[selected];
      const next = {ArrowRight:Math.min(last,sourceStep+1),ArrowLeft:Math.max(1,sourceStep-1),Home:1,End:last};
      if (Object.hasOwn(next,e.key)) { e.preventDefault(); chooseStep(next[e.key]); }
    });
    rsvg.addEventListener('pointerdown',e=>{if(e.button!==0)return;const a=charts.r,box=rsvg.getBoundingClientRect(),x=e.clientX-box.left;if(x<a.l||x>a.r)return;setTime(near(d.time,10**(log(a.xmin)+(x-a.l)/(a.r-a.l)*(log(a.xmax)-log(a.xmin)))));});
    const redraw=()=>{if(frame)cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{frame=0;render();});};
    new ResizeObserver(redraw).observe(root);
    root.classList.add('is-ready');render();document.dispatchEvent(new Event('research-figure-ready'));
  }
  document.querySelectorAll('[data-rapid-target]').forEach(root=>mount(root).catch(error=>{root.classList.remove('is-ready');const host=root.querySelector('.rapid-target__interactive');if(host)host.hidden=true;console.warn('Rapid-target experiment retains its static fallback.',error);}));
})();
