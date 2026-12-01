/* Seven independent surrogate parameters, compared under a shared LR schedule.
 * Schedule clocks and numerical evaluation live in surrogate-parameter-model.js. */
(() => {
  'use strict';
  const NS='http://www.w3.org/2000/svg';
  const COPY={
    en:{context:(batch,steps)=>`Fixed batch B = ${batch} · ${steps} updates`,reset:'Reset parameters',current:'Adjusted surrogate',reference:'300M fit parameters',initial:'Initial value',axis:'Surrogate loss · log scale',time:'Intrinsic time T · log scale',progress:'Training progress',intrinsic:'Intrinsic time',schedule:'Learning-rate schedule',horizontal:'Horizontal axis',step:'Step',baseline:'Baseline',source:'Noise source',memory:'Memory',clear:'Clear selection',hint:'Hover or tap to compare values.',chart:'Surrogate loss and learning-rate schedule. Use Left and Right arrows to inspect the curves; Escape clears the selection.',error:'The parameter explorer could not be loaded. Reload the page to try again.',names:{L_inf:'Loss floor',A_F:'Amplitude',q_F:'Baseline/source decay',A_0:'Constant source',A_1:'Decaying source',c_K:'Memory decay scale',q_K:'Tail exponent'},changed:'300M fitted parameters restored.',definitions:{constant:'LR stays at its initial value.',811:'Relative LR: 1 → 0.316 → 0.1, changing at 80% and 90%.',wsd:'LR stays constant until 80%, then falls linearly to 10% of its initial value.',cosine:'LR follows a cosine decay to 10% of its initial value.'}},
    zh:{context:(batch,steps)=>`固定 batch B = ${batch} · ${steps} 步`,reset:'重置参数',current:'调整后的 surrogate',reference:'300M 拟合参数',initial:'初始值',axis:'Surrogate loss · 对数坐标',time:'Intrinsic time T · 对数坐标',progress:'训练进度',intrinsic:'Intrinsic time',schedule:'Learning-rate schedule',horizontal:'横坐标',step:'步数',baseline:'基线',source:'噪声源',memory:'Memory',clear:'清除选点',hint:'悬停或点选，比较数值。',chart:'Surrogate loss 与 learning-rate schedule。左右方向键读取曲线，Escape 清除选点。',error:'暂时无法加载参数探索图，请刷新页面重试。',names:{L_inf:'Loss floor',A_F:'幅度',q_F:'基线与源项衰减',A_0:'恒定源项',A_1:'衰减源项',c_K:'Memory 衰减尺度',q_K:'尾部指数'},changed:'已恢复 300M 拟合参数。',definitions:{constant:'LR 保持初始值。',811:'相对 LR 在 80% 和 90% 处，从 1 降至 0.316，再降至 0.1。',wsd:'前 80% 的 LR 保持不变，之后线性降至初始值的 10%。',cosine:'LR 按 cosine 曲线降至初始值的 10%。'}}
  };
  const SCHEDULES=[['constant','Constant'],['811','8-1-1'],['wsd','WSD'],['cosine','Cosine']];
  const SYMBOLS={L_inf:'L<sub>∞</sub>',A_F:'A<sub>ℱ</sub>',q_F:'q<sub>ℱ</sub>',A_0:'A<sub>0</sub>',A_1:'A<sub>1</sub>',c_K:'c<sub>𝒦</sub>',q_K:'q<sub>𝒦</sub>'};
  const GROUPS=[['baseline',['L_inf','A_F','q_F']],['source',['A_0','A_1']],['memory',['c_K','q_K']]];
  const svgNode=(tag,attrs={},text)=>{const el=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))el.setAttribute(k,v);if(text!==undefined)el.textContent=text;return el;};
  const superscript=n=>String(n).split('').map(c=>({'-':'⁻','0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹'}[c]??c)).join('');
  const number=v=>{if(v===0)return'0';const a=Math.abs(v),e=Math.floor(Math.log10(a));if(a<.001||a>=10000)return Number((v/10**e).toPrecision(3))+'×10'+superscript(e);return a<10?v.toFixed(3):a<100?v.toFixed(2):a<1000?v.toFixed(1):v.toFixed(0);};
  const tickNumber=v=>{if(v>=10000||v<.001){const e=Math.floor(Math.log10(v)),m=Number((v/10**e).toPrecision(3));return(m===1?'':m+'×')+'10'+superscript(e);}return String(Number(v.toPrecision(4)));};
  const nearest=(a,value)=>{let l=0,r=a.length-1;while(l<r){const m=(l+r)>>1;if(a[m]<value)l=m+1;else r=m;}return l>0&&Math.abs(a[l-1]-value)<Math.abs(a[l]-value)?l-1:l;};
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  let serial=0;
  async function mount(root){
    const c=COPY[root.dataset.lang==='zh'?'zh':'en'],host=root.querySelector('.surrogate-parameters__mount');
    const response=await fetch(root.dataset.src);if(!response.ok)throw new Error('Parameter data unavailable');
    const d=await response.json(),model=window.SurrogateParameterModel.create(d),defaults={...model.defaults},params={...defaults};
    const references=new Map(),specs=new Map(d.parameters.map(p=>[p.key,p]));
    for(const key of Object.keys(SYMBOLS))if(!specs.has(key)||!Number.isFinite(defaults[key]))throw new Error('Missing parameter '+key);
    const id='surrogate-parameters-'+(++serial);
    const forward=(v,s)=>s.scale==='log'?Math.log(v):s.scale==='log1p'?Math.log1p(v/s.knee):v;
    const inverse=(v,s)=>s.scale==='log'?Math.exp(v):s.scale==='log1p'?s.knee*Math.expm1(v):v;
    const toSlider=(v,s)=>s.scale==='linear'?v:1000*(forward(v,s)-forward(s.min,s))/(forward(s.max,s)-forward(s.min,s));
    const fromSlider=(v,s)=>s.scale==='linear'?v:inverse(forward(s.min,s)+(forward(s.max,s)-forward(s.min,s))*v/1000,s);
    let schedule='constant',xAxis='progress',result=null,reference=null,time=[],xValues=[],n=0,hover=null,pinned=null,axes=null,overlay=null,first=0,last=0,frame=0,resizeFrame=0,lastWidth=0,pending=false;
    host.innerHTML=`<div class="sp-toolbar"><div class="sp-schedules" role="group" aria-label="${c.schedule}">${SCHEDULES.map(([key,label])=>`<button type="button" class="sp-schedule" data-schedule="${key}" aria-pressed="${key===schedule}">${label}</button>`).join('')}</div><button type="button" class="sp-reset" disabled>${c.reset}</button></div><div class="sp-axis-toolbar"><span class="sp-context">${c.context(d.example.batch_size,Number(d.example.total_steps).toLocaleString('en-US'))}</span><div class="sp-views" role="group" aria-label="${c.horizontal}"><button type="button" class="sp-view" data-axis="progress" aria-pressed="true">${c.progress}</button><button type="button" class="sp-view" data-axis="intrinsic" aria-pressed="false">${c.intrinsic}</button></div></div><div class="sp-definition"></div><svg class="sp-chart" role="group" tabindex="0" aria-label="${c.chart}"></svg><div class="sp-legend"><span><i aria-hidden="true"></i>${c.current}</span><span><i class="sp-reference-key" aria-hidden="true"></i>${c.reference}</span></div><div class="sp-inspection"><div class="sp-readout">${c.hint}</div><button type="button" class="sp-clear" hidden>${c.clear}</button></div><div class="sp-controls-note"><i aria-hidden="true"></i>${c.initial}</div><div class="sp-controls">${GROUPS.map(([group,keys])=>`<fieldset class="sp-group"><legend>${c[group]}</legend>${keys.map(key=>`<div class="sp-control" data-parameter="${key}"><div class="sp-control-heading"><label for="${id}-${key}"><span class="sp-symbol" aria-hidden="true">${SYMBOLS[key]}</span><span>${c.names[key]}</span></label><output for="${id}-${key}"></output></div><div class="sp-range"><input id="${id}-${key}" type="range" min="0" max="1000" step="1" aria-label="${key}: ${c.names[key]}" aria-describedby="${id}-${key}-initial"><span class="sp-initial-marker" aria-hidden="true"></span><span class="sp-sr" id="${id}-${key}-initial">${c.initial}: ${number(defaults[key])}</span></div></div>`).join('')}</fieldset>`).join('')}</div><span class="sp-sr" aria-live="polite" data-announcement></span>`;
    const svg=host.querySelector('.sp-chart'),readout=host.querySelector('.sp-readout'),resetButton=host.querySelector('.sp-reset'),clearButton=host.querySelector('.sp-clear'),announcement=host.querySelector('[data-announcement]'),definition=host.querySelector('.sp-definition');
    const controls=[...host.querySelectorAll('.sp-control')].map(el=>({el,key:el.dataset.parameter,input:el.querySelector('input'),output:el.querySelector('output')}));
    const scheduleButtons=[...host.querySelectorAll('[data-schedule]')],axisButtons=[...host.querySelectorAll('[data-axis]')];
    function updateControls(){
      let changed=false;
      for(const control of controls){const key=control.key,s=specs.get(key),v=params[key],different=v!==defaults[key];control.input.value=String(toSlider(v,s));control.input.setAttribute('aria-valuetext',number(v));control.output.textContent=number(v);control.el.classList.toggle('is-changed',different);changed||=different;}
      resetButton.disabled=!changed;svg.dataset.parameters=JSON.stringify(params);
      for(const button of scheduleButtons)button.setAttribute('aria-pressed',String(button.dataset.schedule===schedule));
      for(const button of axisButtons)button.setAttribute('aria-pressed',String(button.dataset.axis===xAxis));
      definition.textContent=c.definitions[schedule];
    }
    function yDomain(){
      let min=Infinity,max=0;
      for(let i=first;i<n;i++){min=Math.min(min,result.loss[i],reference.loss[i]);max=Math.max(max,result.loss[i],reference.loss[i]);}
      if(!(min>0)||!Number.isFinite(max))throw new Error('Non-positive surrogate loss');
      const low=Math.log10(min),high=Math.log10(max),pad=Math.max((high-low)*.08,.008),lo=10**(low-pad),hi=10**(high+pad),ticks=[];
      if(hi/lo<8){
        const raw=(hi-lo)/4,pow=10**Math.floor(Math.log10(raw)),ratio=raw/pow,step=(ratio<=1?1:ratio<=2?2:ratio<=2.5?2.5:ratio<=5?5:10)*pow;
        for(let v=Math.ceil(lo/step)*step;v<=hi+step*1e-6;v+=step)ticks.push(Number(v.toPrecision(12)));
      }else{
        const span=Math.ceil(Math.log10(hi))-Math.floor(Math.log10(lo)),factors=span>4?[1]:[1,2,5];
        for(let e=Math.floor(Math.log10(lo));e<=Math.ceil(Math.log10(hi));e++)for(const f of factors){const v=f*10**e;if(v>=lo&&v<=hi)ticks.push(v);}
      }
      return{min:lo,max:hi,ticks};
    }
    function path(ys,y=axes.y,stepped=false){let line='';for(let i=first;i<n;i++){const px=axes.x(xValues[i]).toFixed(3),py=y(ys[i]).toFixed(3);line+=!line?'M'+px+','+py:stepped?'H'+px+'V'+py:'L'+px+','+py;}return line;}
    function draw(){
      if(!result)return;
      if(!result.loss.length||!result.loss.every(v=>Number.isFinite(v)&&v>0))throw new Error('Invalid computed trajectory');
      const w=svg.clientWidth,h=svg.clientHeight;if(w<100)return;
      time=result.time;n=time.length;last=n-1;xValues=xAxis==='progress'?result.progress:time;first=xAxis==='progress'?0:time.findIndex(v=>v>0);
      const xmin=xValues[first],xmax=xValues.at(-1),l=w<420?45:52,r=w-17,t=27,lb=h-43,lt=lb-51,b=lt-39;
      const yd=yDomain(),x=xAxis==='progress'?v=>l+(v-xmin)/(xmax-xmin)*(r-l):v=>l+Math.log(v/xmin)/Math.log(xmax/xmin)*(r-l),y=v=>b-Math.log(v/yd.min)/Math.log(yd.max/yd.min)*(b-t),lrY=v=>lb-v/1.1*(lb-lt);
      axes={w,h,l,r,t,b,lt,lb,x,y,lrY,xmin,xmax,ymin:yd.min,ymax:yd.max};svg.replaceChildren();svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
      const defs=svgNode('defs'),clip=svgNode('clipPath',{id:id+'-clip'});clip.append(svgNode('rect',{x:l,y:t-1,width:r-l,height:b-t+2}));defs.append(clip);svg.append(defs);
      svg.append(svgNode('text',{x:l,y:13,class:'sp-axis-title'},c.axis));
      for(const v of yd.ticks)svg.append(svgNode('line',{x1:l,x2:r,y1:y(v),y2:y(v),class:'sp-grid'}),svgNode('text',{x:l-8,y:y(v)+4,'text-anchor':'end'},tickNumber(v)));
      svg.append(svgNode('path',{d:`M${l},${t}V${b}H${r}`,class:'sp-axis'}));
      const plot=svgNode('g',{'clip-path':`url(#${id}-clip)`});svg.append(plot);
      plot.append(svgNode('path',{d:path(result.loss),class:'sp-line sp-current'}),svgNode('path',{d:path(reference.loss),class:'sp-line sp-reference'}));
      svg.append(svgNode('text',{x:l,y:lt-8,class:'sp-lr-title'},'η / ηₘₐₓ'));
      for(const v of [0,1])svg.append(svgNode('line',{x1:l,x2:r,y1:lrY(v),y2:lrY(v),class:'sp-grid sp-lr-grid'}),svgNode('text',{x:l-8,y:lrY(v)+4,'text-anchor':'end',class:'sp-lr-label'},String(v)));
      svg.append(svgNode('path',{d:path(result.learning_rate.map(v=>v/d.example.peak_learning_rate),lrY,schedule==='811'),class:'sp-line sp-lr-line'}));
      const ticks=xAxis==='progress'?[0,.2,.4,.6,.8,1]:Array.from({length:Math.ceil(Math.log10(xmax))-Math.ceil(Math.log10(xmin))+1},(_,i)=>10**(Math.ceil(Math.log10(xmin))+i)).filter(v=>v<=xmax*(1+1e-10));
      const compact=w<450;
      for(const [j,v]of ticks.entries()){
        if(compact&&xAxis==='intrinsic'&&j%2===1&&j!==ticks.length-1)continue;
        svg.append(svgNode('line',{x1:x(v),x2:x(v),y1:lb,y2:lb+4,class:'sp-axis'}),svgNode('text',{x:x(v),y:lb+20,'text-anchor':v===xmin?'start':v===xmax?'end':'middle'},xAxis==='progress'?Math.round(v*100)+'%':v===1?'1':'10'+superscript(Math.round(Math.log10(v)))));
      }
      svg.append(svgNode('text',{x:r,y:h-2,'text-anchor':'end',class:'sp-axis-title'},xAxis==='progress'?c.progress:c.time));
      overlay=svgNode('g',{class:'sp-overlay','pointer-events':'none'});svg.append(overlay);
      svg.dataset.schedule=schedule;svg.dataset.xAxis=xAxis;svg.dataset.yMin=yd.min;svg.dataset.yMax=yd.max;svg.dataset.pointCount=n;svg.dataset.currentEndpoint=result.loss.at(-1);svg.dataset.referenceEndpoint=reference.loss.at(-1);svg.dataset.intrinsicEndpoint=time.at(-1);svg.dataset.learningRateEndpoint=result.learning_rate.at(-1);
      inspectUpdate();
    }
    function inspectUpdate(announce=false){
      if(!overlay)return;overlay.replaceChildren();delete svg.dataset.selectedIndex;
      const i=hover??pinned;clearButton.hidden=pinned===null;
      if(i===null||i<first||i>=n){readout.textContent=c.hint;return;}
      const px=axes.x(xValues[i]);
      overlay.append(svgNode('line',{x1:px,x2:px,y1:axes.t,y2:axes.b,class:'sp-cursor'}),svgNode('line',{x1:px,x2:px,y1:axes.lt,y2:axes.lb,class:'sp-cursor'}));
      overlay.append(svgNode('circle',{cx:px,cy:axes.y(reference.loss[i]),r:4,class:'sp-point sp-point-reference'}),svgNode('circle',{cx:px,cy:axes.y(result.loss[i]),r:4.5,class:'sp-point'}),svgNode('circle',{cx:px,cy:axes.lrY(result.learning_rate[i]/d.example.peak_learning_rate),r:3,class:'sp-point sp-point-lr'}));
      const difference=result.loss[i]-reference.loss[i],delta=(difference>=0?'+':'')+number(difference);
      readout.innerHTML=`<span><strong>${c.step} ${number(result.step[i])}</strong> · T ${number(time[i])} · η ${tickNumber(result.learning_rate[i])}</span><span><span class="sp-value-current">${c.current} ${number(result.loss[i])}</span> · ${c.reference} ${number(reference.loss[i])} · Δ ${delta}</span>`;
      svg.dataset.selectedIndex=i;svg.dataset.selectedCurrent=result.loss[i];svg.dataset.selectedReference=reference.loss[i];
      if(announce)announcement.textContent=readout.textContent;
    }
    function select(event){if(!axes)return null;const rect=svg.getBoundingClientRect(),px=(event.clientX-rect.left)*axes.w/rect.width,py=(event.clientY-rect.top)*axes.h/rect.height;if(px<axes.l||px>axes.r||py<axes.t||py>axes.lb)return null;const frac=(px-axes.l)/(axes.r-axes.l),v=xAxis==='progress'?axes.xmin+frac*(axes.xmax-axes.xmin):axes.xmin*Math.exp(frac*Math.log(axes.xmax/axes.xmin));return clamp(nearest(xValues,v),first,last);}
    function clear(){hover=null;pinned=null;announcement.textContent='';inspectUpdate();}
    function compute(){pending=false;if(!references.has(schedule))references.set(schedule,model.evaluate(defaults,schedule));reference=references.get(schedule);result=model.evaluate(params,schedule);draw();}
    function scheduleCompute(){if(pending)return;pending=true;frame=requestAnimationFrame(compute);}
    for(const control of controls){const s=specs.get(control.key);if(s.scale==='linear'){control.input.min=String(s.min);control.input.max=String(s.max);control.input.step='.001';}
      control.input.value=String(toSlider(defaults[control.key],s));
      // Match the native thumb, including nonlinear slider-step rounding.
      const fraction=(Number(control.input.value)-Number(control.input.min))/(Number(control.input.max)-Number(control.input.min));
      control.el.querySelector('.sp-initial-marker').style.left=`calc(${fraction*100}% + ${7.5-15*fraction}px)`;
      control.input.addEventListener('input',()=>{params[control.key]=fromSlider(Number(control.input.value),s);updateControls();scheduleCompute();});}
    for(const button of scheduleButtons)button.addEventListener('click',()=>{if(schedule===button.dataset.schedule)return;cancelAnimationFrame(frame);pending=false;schedule=button.dataset.schedule;hover=null;pinned=null;updateControls();compute();announcement.textContent=button.textContent+'. '+c.definitions[schedule];});
    for(const button of axisButtons)button.addEventListener('click',()=>{if(xAxis===button.dataset.axis)return;xAxis=button.dataset.axis;hover=null;pinned=null;updateControls();draw();});
    resetButton.addEventListener('click',()=>{cancelAnimationFrame(frame);pending=false;Object.assign(params,defaults);updateControls();compute();announcement.textContent=c.changed;});
    clearButton.addEventListener('click',clear);
    svg.addEventListener('pointermove',event=>{if(event.pointerType==='touch')return;hover=select(event);inspectUpdate();});
    svg.addEventListener('pointerleave',()=>{hover=null;inspectUpdate();});
    svg.addEventListener('click',event=>{const i=select(event);if(i===null)return;pinned=pinned===i?null:i;hover=null;inspectUpdate(true);});
    svg.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();clear();return;}if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const i=hover??pinned??first,step=event.shiftKey?10:1;pinned=event.key==='Home'?first:event.key==='End'?last:clamp(i+(event.key==='ArrowLeft'?-step:step),first,last);hover=null;inspectUpdate(true);});
    new ResizeObserver(()=>{const width=host.clientWidth;if(Math.abs(width-lastWidth)<1)return;lastWidth=width;cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(draw);}).observe(host);
    updateControls();compute();root.classList.add('is-ready');document.dispatchEvent(new Event('research-figure-ready'));
  }
  document.querySelectorAll('[data-surrogate-parameters]').forEach(root=>mount(root).catch(error=>{const p=document.createElement('p');p.className='sp-error';p.textContent=COPY[root.dataset.lang==='zh'?'zh':'en'].error;root.querySelector('.surrogate-parameters__mount').replaceChildren(p);console.warn('Surrogate parameter explorer unavailable',error);}));
})();
