/* Seven independent surrogate parameters, under individually selectable and overlaid LR schedules.
 * Schedule clocks and numerical evaluation live in surrogate-parameter-model.js. */
(() => {
  'use strict';
  const NS='http://www.w3.org/2000/svg';
  const COPY={
    en:{pairNotes:{baseline:'Increasing both the amplitude and the decay exponent can make the forcing curves nearly coincide in the middle and later stages of training.',source:'Increasing the decaying source and decreasing the constant source can make the memory curves nearly coincide in the middle and later stages of training.'},compare:'Compare',context:(optimizer,batch,steps)=>`${optimizer} · Fixed batch ${inlineMath('B = '+batch)} · ${steps} updates`,reset:'Reset all',baseLR:'Base LR',baseHint:'Scales the entire schedule; batch size and update count stay fixed.',current:'Total loss',forcing:'Forcing F',memoryCurve:'Memory M',reference:'Initial fit',initial:'Initial value',axis:'Log scale',viewGroup:'Loss component',setOne:'Set the tail exponent to 1',zeroMemory:'Memory is zero at every step.',stepAxis:'Step',schedule:'Learning-rate schedule',step:'Step',baseline:'Baseline',source:'Noise source',memory:'Memory',clear:'Clear selection',hint:'Hover or tap to compare values.',chart:'Use the left and right arrow keys to inspect the curve values and learning rate at each step. Escape clears the selection.',error:'The parameter explorer could not be loaded. Reload the page to try again.',names:{L_inf:'Loss floor',A_F:'Amplitude',q_F:'Baseline/source decay',A_0:'Constant source',A_1:'Decaying source',c_K:'Memory decay scale',q_K:'Tail exponent'},changed:'6.5B-token fitted parameters and initial base LR restored.',definitions:{
      compare:()=>'8-1-1 and WSD share the first 80% of training. Cosine decays from the start.',
      constant:({peak})=>`LR stays at ${peak}.`,
      811:({peak,middle,end})=>`LR starts at ${peak}, drops to ${middle} at 80% of training, and drops to ${end} at 90%.`,
      wsd:({peak,end})=>`LR stays at ${peak} for the first 80% of training, then falls linearly to ${end}.`,
      cosine:({peak,end})=>`LR follows a cosine decay from ${peak} to ${end}.`
    }},
    zh:{pairNotes:{baseline:'幅度和衰减指数同增，可使中后段 forcing 曲线近似重合。',source:'增大衰减源项、减小恒定源项，可使中后段 memory 曲线近似重合。'},compare:'对比',context:(optimizer,batch,steps)=>`${optimizer} · 固定 batch ${inlineMath('B = '+batch)} · ${steps} 步`,reset:'全部重置',baseLR:'基准 LR',baseHint:'等比例缩放整条 schedule；batch size 和步数保持不变。',current:'总 loss',forcing:'Forcing F',memoryCurve:'Memory M',reference:'初始拟合',initial:'初始值',axis:'对数坐标',viewGroup:'选择 loss 分量',setOne:'将尾指数设为 1',zeroMemory:'所有训练步的 Memory 均为 0。',stepAxis:'训练步数 Step',schedule:'Learning-rate schedule',step:'步数',baseline:'基线',source:'噪声源',memory:'Memory',clear:'清除选点',hint:'悬停或点选，比较数值。',chart:'左右方向键读取当前步数的曲线值和学习率，Escape 清除选点。',error:'暂时无法加载参数探索图，请刷新页面重试。',names:{L_inf:'Loss floor',A_F:'幅度',q_F:'基线与源项衰减',A_0:'恒定源项',A_1:'衰减源项',c_K:'Memory 衰减尺度',q_K:'尾部指数'},changed:'已恢复 6.5B-token 拟合参数与初始基准 LR。',definitions:{
      compare:()=>'8-1-1 与 WSD 在前 80% 的训练步重合，Cosine 从起点开始衰减。',
      constant:({peak})=>`学习率保持在 ${peak}。`,
      811:({peak,middle,end})=>`学习率从 ${peak} 起步，在训练的 80% 处降至 ${middle}，在 90% 处降至 ${end}。`,
      wsd:({peak,end})=>`前 80% 的训练步使用学习率 ${peak}，之后线性降至 ${end}。`,
      cosine:({peak,end})=>`学习率按余弦曲线从 ${peak} 降至 ${end}。`
    }}
  };
  const DECAYS=[['811','8-1-1'],['wsd','WSD'],['cosine','Cosine']];
  const SCHEDULES=[['constant','Constant'],...DECAYS];
  const VIEWS=[
    {key:'loss',label:'current',style:'current'},
    {key:'forcing',label:'forcing',style:'forcing'},
    {key:'memory',label:'memoryCurve',style:'memory'}
  ];
  const inlineMath = tex => String.raw`\(${tex}\)`;
  const SYMBOLS = {
    L_inf: String.raw`L_\infty`, A_F: String.raw`A_{\mathcal F}`, q_F: String.raw`q_{\mathcal F}`,
    A_0: 'A_0', A_1: 'A_1', c_K: String.raw`c_{\mathcal K}`, q_K: String.raw`q_{\mathcal K}`
  };
  const GROUPS=[
    {key:'baseline',controls:['L_inf'],pair:[['A_F',String.raw`\uparrow`],['q_F',String.raw`\uparrow`]]},
    {key:'source',controls:[],pair:[['A_0',String.raw`\downarrow`],['A_1',String.raw`\uparrow`]]},
    {key:'memory',controls:['c_K','q_K']}
  ];
  const svgNode=(tag,attrs={},text)=>{const el=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))el.setAttribute(k,v);if(text!==undefined)el.textContent=text;return el;};
  const superscript=n=>String(n).split('').map(c=>({'-':'⁻','0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹'}[c]??c)).join('');
  function scientific(value,digits){
    const [mantissa,exponent]=value.toExponential(digits-1).split('e').map(Number);
    return (mantissa===1?'':mantissa+'×')+'10'+superscript(exponent);
  }
  const number=v=>{if(v===0)return'0';const a=Math.abs(v);if(a<.001||a>=10000)return scientific(v,3);return a<10?v.toFixed(3):a<100?v.toFixed(2):a<1000?v.toFixed(1):v.toFixed(0);};
  const tickNumber=v=>v!==0&&(Math.abs(v)>=10000||Math.abs(v)<.001)?scientific(v,4):String(Number(v.toPrecision(4)));
  const lossTick=v=>v>=.001&&v<10000?String(Number(v.toPrecision(8))):tickNumber(v);
  const stepTick=v=>v>=1e6?String(Number((v/1e6).toPrecision(4)))+'M':v>=1e3?String(Number((v/1e3).toPrecision(4)))+'k':String(v);
  const nearest=(a,value)=>{let l=0,r=a.length-1;while(l<r){const m=(l+r)>>1;if(a[m]<value)l=m+1;else r=m;}return l>0&&Math.abs(a[l-1]-value)<Math.abs(a[l]-value)?l-1:l;};
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  // The thumb, keyboard, reference tick and reset all use the same discrete grid.
  function sliderValues(spec){
    const values=new Float64Array(1001);
    const stops=[[0,spec.min],...(spec.stops??[]),[1000,spec.max]];
    const forward=v=>spec.scale==='log'?Math.log(v):spec.scale==='log1p'?Math.log1p(v/spec.knee):v;
    const inverse=v=>spec.scale==='log'?Math.exp(v):spec.scale==='log1p'?spec.knee*Math.expm1(v):v;
    for(let j=1;j<stops.length;j++){
      const [left,min]=stops[j-1], [right,max]=stops[j];
      const low=forward(min),span=forward(max)-low;
      values[left]=min;
      for(let i=left+1;i<right;i++)values[i]=inverse(low+span*(i-left)/(right-left));
      values[right]=max;
    }
    // Preserve a fitted value even if it falls between ticks or rounds to zero.
    if(spec.default>spec.min&&spec.default<spec.max){
      const i=clamp(nearest(values,spec.default),1,values.length-2);
      values[i]=spec.default;
    }
    return values;
  }
  function paramText(key,value){
    if(key==='q_K'||key==='q_F')return String(Number(value.toFixed(5)));
    if(Math.abs(value)>=10000)return scientific(value,6);
    return number(value);
  }
  // Fit the log axis to the curves actually drawn in this step window.
  function lossDomain(curves, first){
    let min=Infinity,max=0;
    for(const curve of curves){
      for(let i=first;i<curve.length;i++){
        const value=curve[i];
        if(value>0&&Number.isFinite(value)){
          min=Math.min(min,value);
          max=Math.max(max,value);
        }
      }
    }
    if(max===0)return {min:0.1,max:1,ticks:[]}; // Zero memory has no log coordinate.
    const low=Math.log10(min),high=Math.log10(max);
    const pad=Math.max(0.0001,(high-low)*0.03);
    const lower=10**(low-pad),upper=10**(high+pad);
    const ticks=[];
    if(upper/lower<=5){
      // Closely spaced losses need intermediate labels within the same decade.
      const target=(upper-lower)/5;
      const power=10**Math.floor(Math.log10(target));
      const spacing=target/power;
      const factor=spacing<1.5?1:spacing<2.25?2:spacing<3.75?2.5:spacing<7.5?5:10;
      const step=factor*power;
      for(let i=Math.ceil(lower/step);i<=Math.floor(upper/step);i++){
        ticks.push(i*step);
      }
    }else{
      const decades=Math.log10(upper/lower),stride=Math.max(1,Math.ceil(decades/6));
      const factors=decades<=2?[1,2,5]:[1];
      for(let e=Math.floor(Math.log10(lower)/stride)*stride;e<=Math.log10(upper);e+=stride){
        for(const factor of factors){
          const value=factor*10**e;
          if(value>=lower&&value<=upper)ticks.push(value);
        }
      }
    }
    return {min:lower,max:upper,ticks};
  }
  let serial=0;
  async function mount(root){
    const c=COPY[root.dataset.lang==='zh'?'zh':'en'],host=root.querySelector('.surrogate-parameters__mount');
    const response=await fetch(root.dataset.src);if(!response.ok)throw new Error('Parameter data unavailable');
    const d=await response.json(),model=window.SurrogateParameterModel.create(d),defaults={...model.defaults},params={...defaults};
    const defaultLR=d.example.peak_learning_rate,lrSpec=d.base_learning_rate_control;
    let view=VIEWS[0],yDomain=null,runs=[],reference=null,showReference=false;
    const first=d.step.indexOf(d.example.display_start_step);
    if(first<0)throw new Error('Missing display start in the step grid');
    let baseLR=defaultLR;
    const references=new Map(),specs=new Map(d.parameters.map(p=>[p.key,p]));
    for(const key of Object.keys(SYMBOLS))if(!specs.has(key)||!Number.isFinite(defaults[key]))throw new Error('Missing parameter '+key);
    const id='surrogate-parameters-'+(++serial);
    const xValues=d.step,n=xValues.length,last=n-1;
    let schedule='compare',changed=false,hover=null,pinned=null,axes=null,overlay=null,frame=0,resizeFrame=0,lastWidth=0,pending=false;
    function renderControl(key,descriptionId){
      return `<div class="sp-control" data-parameter="${key}"><div class="sp-control-heading"><label for="${id}-${key}"><span class="sp-symbol" aria-hidden="true">${inlineMath(SYMBOLS[key])}</span><span>${c.names[key]}</span></label><output for="${id}-${key}"></output></div><div class="sp-range"><input id="${id}-${key}" type="range" min="0" max="1000" step="1" aria-label="${key}: ${c.names[key]}" aria-describedby="${id}-${key}-initial${descriptionId?' '+descriptionId:''}"><span class="sp-initial-marker" aria-hidden="true"></span><span class="sp-sr" id="${id}-${key}-initial">${c.initial}: ${paramText(key,defaults[key])}</span>${key==='q_K'?`<button class="sp-one" type="button" title="${c.setOne}" aria-label="${c.setOne}">1</button>`:''}</div></div>`;
    }
    function renderGroup({key,controls,pair}){
      const rows=controls.map(key=>renderControl(key)).join('');
      let pairedRows='';
      if(pair){
        const noteId=id+'-'+key+'-pair';
        const directions=pair.map(([name,arrow])=>`<span>${inlineMath(String.raw`${SYMBOLS[name]}\,${arrow}`)}</span>`).join('');
        pairedRows=`<div class="sp-pair sp-pair-${key}">
          ${pair.map(([name])=>renderControl(name,noteId)).join('')}
          <div class="sp-pair-note"><span class="sp-pair-directions" aria-hidden="true">${directions}</span><span id="${noteId}">${c.pairNotes[key]}</span></div>
        </div>`;
      }
      return `<fieldset class="sp-group"><legend>${c[key]}</legend>${rows}${pairedRows}</fieldset>`;
    }
    const scheduleOptions = [['compare',c.compare],...SCHEDULES].map(([key,label]) =>
      `<button type="button" class="figure-option sp-schedule" data-schedule="${key}" aria-pressed="${key===schedule}" aria-controls="${id}-chart">${label}</button>`
    ).join('');
    const componentLabel = v => c[v.label].replace(/\b([FM])$/, symbol => inlineMath(symbol));
    const metricNames = VIEWS.map(v =>
      `<span data-metric="${v.key}" ${v===view?'':'hidden'}>${componentLabel(v)}</span>`
    ).join('');
    const eta = inlineMath(String.raw`\eta`);
    const compareReadings = DECAYS.map(([key,label]) =>
      `<span data-mode="compare" data-run="${key}" hidden><i class="sp-swatch sp-swatch-${key}" aria-hidden="true"></i>${label} <strong data-reading="${key}-loss"></strong> · ${eta} <span data-reading="${key}-lr"></span></span>`
    ).join('');
    const viewOptions = VIEWS.map(v =>
      `<label class="figure-option sp-view sp-view-${v.style}"><input class="sp-sr" type="radio" name="${id}-view" value="${v.key}" ${v===view?'checked':''} aria-controls="${id}-chart" aria-label="${c[v.label]}"><span>${componentLabel(v)}</span></label>`
    ).join('');
    host.dataset.figureMath = '';
    host.innerHTML=`
      <div class="sp-toolbar">
        <div class="sp-filter">
          <span class="sp-filter-label" id="${id}-schedules">${c.schedule}</span>
          <div class="figure-options sp-schedules" role="group" aria-labelledby="${id}-schedules">${scheduleOptions}</div>
        </div>
        <div class="sp-filter">
          <span class="sp-filter-label" id="${id}-components">${c.viewGroup}</span>
          <div class="figure-options sp-views" role="radiogroup" aria-labelledby="${id}-components">${viewOptions}</div>
        </div>
        <button type="button" class="sp-reset" disabled>${c.reset}</button>
      </div>
      <div class="sp-settings">
        <div>
          <div class="sp-context">${c.context(d.initial_fit.optimizer,d.example.batch_size,Number(d.example.total_steps).toLocaleString('en-US'))}</div>
          <div class="sp-definition"></div>
        </div>
        <div class="sp-base-lr">
          <label for="${id}-base-lr">${c.baseLR} <span class="sp-symbol" aria-hidden="true">${inlineMath(String.raw`\eta_0`)}</span></label>
          <div class="sp-range"><input id="${id}-base-lr" type="range" min="0" max="1000" step="1" aria-label="${c.baseLR}" aria-describedby="${id}-base-lr-description"><span class="sp-initial-marker" aria-hidden="true"></span></div>
          <output for="${id}-base-lr"></output><span class="sp-sr" id="${id}-base-lr-description">${c.initial}: ${tickNumber(defaultLR)}. ${c.baseHint}</span>
        </div>
      </div>
      <div class="sp-legends">
        <div class="sp-schedule-legend">${DECAYS.map(([key,label])=>`<span><i class="sp-swatch sp-swatch-${key}" aria-hidden="true"></i>${label}</span>`).join('')}</div>
        <span class="sp-reference-legend" hidden><i aria-hidden="true"></i>${c.reference}</span>
      </div>
      <svg id="${id}-chart" class="sp-chart" role="group" tabindex="0"></svg>
      <div class="sp-inspection"><div class="sp-readout">
        <span data-mode="hint" data-reading="hint">${c.hint}</span>
        <strong data-mode="compare" hidden><span data-reading="compareStep"></span> · ${metricNames}</strong>
        ${compareReadings}
        <span data-mode="single" hidden><strong data-reading="step"></strong> · ${inlineMath('T')} <span data-reading="time"></span> · ${eta} <span data-reading="lr"></span></span>
        <strong data-mode="single" data-reading="metric" hidden>${metricNames} <span data-reading="current"></span></strong>
        <span data-mode="reference" hidden>${c.reference} <span data-reading="initial"></span> · ${inlineMath(String.raw`\Delta`)} <span data-reading="delta"></span></span>
      </div><button type="button" class="sp-clear" hidden>${c.clear}</button></div>
      <div class="sp-controls-note"><i aria-hidden="true"></i>${c.initial}</div>
      <div class="sp-controls">${GROUPS.map(renderGroup).join('')}</div>
      <span class="sp-sr" aria-live="polite" data-announcement></span>`;
    const svg=host.querySelector('.sp-chart'),readout=host.querySelector('.sp-readout'),resetButton=host.querySelector('.sp-reset'),clearButton=host.querySelector('.sp-clear'),announcement=host.querySelector('[data-announcement]'),definition=host.querySelector('.sp-definition'),referenceLegend=host.querySelector('.sp-reference-legend'),scheduleLegend=host.querySelector('.sp-schedule-legend');
    const readings = Object.fromEntries([...readout.querySelectorAll('[data-reading]')].map(el => [el.dataset.reading,el]));
    const metricLabels = [...readout.querySelectorAll('[data-metric]')];
    function displayReadout(mode) {
      for(const item of readout.children){
        const referenceVisible = item.dataset.mode==='reference' && mode==='single' && showReference;
        item.hidden = item.dataset.mode!==mode && !referenceVisible;
      }
    }
    const lrControl=host.querySelector('.sp-base-lr'),lrInput=lrControl.querySelector('input'),lrOutput=lrControl.querySelector('output');
    const controls=[...host.querySelectorAll('.sp-control')].map(el=>{
      const key=el.dataset.parameter;
      return {el,key,input:el.querySelector('input'),output:el.querySelector('output'),values:sliderValues(specs.get(key))};
    });
    const lrValues=sliderValues(lrSpec);
    lrInput.title=tickNumber(lrSpec.min)+' – '+tickNumber(lrSpec.max);
    const scheduleButtons=[...host.querySelectorAll('[data-schedule]')];
    function updateControls(){
      changed=false;
      for(const {el,key,input,output,values} of controls){
        const value=params[key],different=value!==defaults[key];
        input.value=String(nearest(values,value));
        input.setAttribute('aria-valuetext',paramText(key,value));
        output.textContent=paramText(key,value);
        el.classList.toggle('is-changed',different);
        changed||=different;
      }
      lrInput.value=String(nearest(lrValues,baseLR));lrInput.setAttribute('aria-valuetext',tickNumber(baseLR));lrOutput.textContent=tickNumber(baseLR);lrControl.classList.toggle('is-changed',baseLR!==defaultLR);
      resetButton.disabled=!changed&&baseLR===defaultLR;svg.dataset.parameters=JSON.stringify(params);svg.dataset.baseLearningRate=baseLR;
      for(const button of scheduleButtons)button.setAttribute('aria-pressed',String(button.dataset.schedule===schedule));
    }
    function path(ys,y=axes.y,stepped=false){
      let line='',connected=false;
      for(let i=first;i<n;i++){
        // A zero response has no position on a logarithmic loss axis.
        if(!Number.isFinite(ys[i])||(y===axes.y&&ys[i]<=0)){connected=false;continue;}
        const px=axes.x(xValues[i]).toFixed(3),py=y(ys[i]).toFixed(3);
        line+=!connected?'M'+px+','+py:stepped?'H'+px+'V'+py:'L'+px+','+py;connected=true;
      }
      return line;
    }
    function draw(){
      if(!runs.length)return;
      const w=svg.clientWidth,h=svg.clientHeight;if(w<100)return;
      const xmin=xValues[first],xmax=xValues.at(-1),l=w<420?45:52,r=w-17,t=27,lb=h-43,lt=lb-51,b=lt-39;
      const lrMax=Math.max(defaultLR,baseLR);
      const yd=yDomain,x=v=>l+(v-xmin)/(xmax-xmin)*(r-l),y=v=>b-Math.log(v/yd.min)/Math.log(yd.max/yd.min)*(b-t),lrY=v=>lb-v/lrMax*(lb-lt);
      axes={w,h,l,r,t,b,lt,lb,x,y,lrY,xmin,xmax,ymin:yd.min,ymax:yd.max};svg.replaceChildren();svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
      const defs=svgNode('defs'),clip=svgNode('clipPath',{id:id+'-clip'}),lrClip=svgNode('clipPath',{id:id+'-lr-clip'});clip.append(svgNode('rect',{x:l,y:t,width:r-l,height:b-t}));lrClip.append(svgNode('rect',{x:l-3,y:lt-3,width:r-l+6,height:lb-lt+6}));defs.append(clip,lrClip);svg.append(defs);
      svg.append(svgNode('text',{x:l,y:13,class:'sp-axis-title'},c.axis));
      for(const v of yd.ticks)svg.append(svgNode('line',{x1:l,x2:r,y1:y(v),y2:y(v),class:'sp-grid'}),svgNode('text',{x:l-8,y:y(v)+4,'text-anchor':'end'},lossTick(v)));
      svg.append(svgNode('path',{d:`M${l},${t}V${b}H${r}`,class:'sp-axis'}));
      const plot=svgNode('g',{'clip-path':`url(#${id}-clip)`});svg.append(plot);
      if(showReference)plot.append(svgNode('path',{d:path(reference[view.key]),class:'sp-line sp-reference'}));
      const comparing=schedule==='compare';
      for(const run of runs){
        const series=run.values[view.key];
        plot.append(svgNode('path',{d:path(series),class:'sp-line sp-'+view.style+(comparing?' sp-run-'+run.key:''),'data-run':run.key,'data-endpoint':series[last]}));
      }
      svg.append(svgNode('text',{x:l,y:lt-8,class:'sp-lr-title'},'η(t)'));
      for(const v of [0,lrMax])svg.append(svgNode('line',{x1:l,x2:r,y1:lrY(v),y2:lrY(v),class:'sp-grid sp-lr-grid'}),svgNode('text',{x:l-8,y:lrY(v)+4,'text-anchor':'end',class:'sp-lr-label'},v===0?'0':tickNumber(v)));
      const rates=svgNode('g',{'clip-path':`url(#${id}-lr-clip)`});
      for(const run of runs){
        rates.append(svgNode('path',{d:path(run.values.learning_rate,lrY,run.key==='811'),class:'sp-line sp-lr-line'+(comparing?' sp-run-'+run.key:''),'data-run':run.key}));
      }
      svg.append(rates);
      const rawStep=(xmax-xmin)/4,tickPower=10**Math.floor(Math.log10(rawStep)),tickRatio=rawStep/tickPower;
      const tickStep=(tickRatio<=1?1:tickRatio<=2?2:tickRatio<=5?5:10)*tickPower;
      const stepTicks=[xmin];
      for(let v=(Math.floor(xmin/tickStep)+1)*tickStep;v<=xmax;v+=tickStep)stepTicks.push(v);
      for(const v of stepTicks){
        svg.append(svgNode('line',{x1:x(v),x2:x(v),y1:lb,y2:lb+4,class:'sp-axis'}),svgNode('text',{x:x(v),y:lb+20,'text-anchor':v===xmin?'start':v===xmax?'end':'middle'},stepTick(v)));
      }
      svg.append(svgNode('text',{x:r,y:h-2,'text-anchor':'end',class:'sp-axis-title'},c.stepAxis));
      overlay=svgNode('g',{class:'sp-overlay','pointer-events':'none'});svg.append(overlay);
      svg.dataset.schedule=schedule;svg.dataset.xAxis='step';svg.dataset.lrMin=0;svg.dataset.lrMax=lrMax;svg.dataset.xMin=xmin;svg.dataset.xMax=xmax;svg.dataset.yMin=yd.min;svg.dataset.yMax=yd.max;svg.dataset.pointCount=n-first;svg.dataset.view=view.key;
      if(comparing){
        for(const key of ['currentEndpoint','forcingEndpoint','memoryEndpoint','referenceEndpoint','intrinsicEndpoint','learningRateEndpoint'])delete svg.dataset[key];
      }else{
        const values=runs[0].values;
        Object.assign(svg.dataset,{currentEndpoint:values[view.key][last],forcingEndpoint:values.forcing[last],memoryEndpoint:values.memory[last],referenceEndpoint:reference[view.key][last],intrinsicEndpoint:values.time[last],learningRateEndpoint:values.learning_rate[last]});
      }
      inspectUpdate();
    }
    function inspectUpdate(announce=false){
      if(!overlay)return;overlay.replaceChildren();for(const key of ['selectedIndex','selectedCurrent','selectedReference','selectedForcing','selectedMemory'])delete svg.dataset[key];
      const i=hover??pinned;clearButton.hidden=pinned===null;
      if(i===null||i<first||i>=n){displayReadout('hint');readings.hint.textContent=view.key==='memory'&&params.A_0===0&&params.A_1===0?c.zeroMemory:c.hint;return;}
      const px=axes.x(xValues[i]);
      overlay.append(svgNode('line',{x1:px,x2:px,y1:axes.t,y2:axes.b,class:'sp-cursor'}),svgNode('line',{x1:px,x2:px,y1:axes.lt,y2:axes.lb,class:'sp-cursor'}));
      if(showReference&&reference[view.key][i]>0)overlay.append(svgNode('circle',{cx:px,cy:axes.y(reference[view.key][i]),r:3.5,class:'sp-point sp-point-reference'}));
      for(const {values} of runs){
        if(values[view.key][i]>0)overlay.append(svgNode('circle',{cx:px,cy:axes.y(values[view.key][i]),r:4,class:'sp-point sp-point-'+view.style}));
        overlay.append(svgNode('circle',{cx:px,cy:axes.lrY(values.learning_rate[i]),r:3,class:'sp-point sp-point-lr','clip-path':`url(#${id}-lr-clip)`}));
      }
      svg.dataset.selectedIndex=i;
      const stepLabel=c.step+' '+Math.round(xValues[i]).toLocaleString('en-US');
      const comparing = schedule==='compare';
      displayReadout(comparing?'compare':'single');
      let description = stepLabel+' · '+c[view.label];
      if(comparing){
        readings.compareStep.textContent=stepLabel;
        for(const {key,label,values} of runs){
          const value=number(values[view.key][i]), lr=tickNumber(values.learning_rate[i]);
          readings[key+'-loss'].textContent=value;
          readings[key+'-lr'].textContent=lr;
          if(announce)description+=' '+label+' '+value+' · η '+lr;
        }
      }else{
        const values=runs[0].values,current=values[view.key][i],initial=reference[view.key][i];
        const difference=current-initial,delta=(difference>=0?'+':'')+number(difference);
        readings.step.textContent=stepLabel;
        readings.time.textContent=number(values.time[i]);
        readings.lr.textContent=tickNumber(values.learning_rate[i]);
        readings.current.textContent=number(current);
        if(showReference){
          readings.initial.textContent=number(initial);
          readings.delta.textContent=delta;
        }
        if(announce)description=stepLabel+' · T '+readings.time.textContent+' · η '+readings.lr.textContent+' '+c[view.label]+' '+readings.current.textContent+(showReference?' '+c.reference+' '+readings.initial.textContent+' · Δ '+delta:'');
        Object.assign(svg.dataset,{selectedCurrent:current,selectedReference:initial,selectedForcing:values.forcing[i],selectedMemory:values.memory[i]});
      }
      if(announce)announcement.textContent=description;
    }
    function select(event){if(!axes)return null;const rect=svg.getBoundingClientRect(),px=(event.clientX-rect.left)*axes.w/rect.width,py=(event.clientY-rect.top)*axes.h/rect.height;if(px<axes.l||px>axes.r||py<axes.t||py>axes.lb)return null;const frac=(px-axes.l)/(axes.r-axes.l),v=axes.xmin+frac*(axes.xmax-axes.xmin);return clamp(nearest(xValues,v),first,last);}
    function clear(){hover=null;pinned=null;announcement.textContent='';inspectUpdate();}
    function evaluate(parameters,scheduleId){
      const trajectory=model.evaluate(parameters,scheduleId,baseLR);
      // The displayed forcing includes the floor, so F + M equals total loss.
      return {...trajectory,forcing:trajectory.forcing.map(value=>parameters.L_inf+value)};
    }
    function renderView(){
      const comparing=schedule==='compare',metric=view.key;
      showReference=!comparing&&changed&&runs[0].values[metric].some((v,i)=>i>=first&&v!==reference[metric][i]);
      referenceLegend.hidden=!showReference;
      scheduleLegend.hidden=!comparing;
      host.dataset.component=view.style;
      for(const label of metricLabels)label.hidden=label.dataset.metric!==view.key;
      readings.metric.className='sp-value-'+view.style;
      svg.setAttribute('aria-label',c[view.label]+'. '+runs.map(run=>run.label).join(', ')+'. '+c.chart);
      const domainCurves=runs.map(run=>run.values[metric]);
      if(showReference)domainCurves.push(reference[metric]);
      yDomain=lossDomain(domainCurves,first);
      draw();
    }
    function fitted(key){
      const cacheKey=key+','+baseLR;
      if(!references.has(cacheKey)){
        if(references.size>=8)references.delete(references.keys().next().value);
        references.set(cacheKey,evaluate(defaults,key));
      }
      return references.get(cacheKey);
    }
    function compute(){
      pending=false;
      const comparing=schedule==='compare';
      reference=comparing?null:fitted(schedule);
      const selected=comparing?DECAYS:SCHEDULES.filter(([key])=>key===schedule);
      runs=selected.map(([key,label])=>{
        const values=changed?evaluate(params,key):fitted(key);
        if(!values.loss.every(v=>Number.isFinite(v)&&v>0))throw new Error('Invalid computed trajectory');
        return {key,label,values};
      });
      const rates=runs[0].values.learning_rate;
      definition.textContent=c.definitions[schedule]({
        peak:tickNumber(rates[0]),
        middle:tickNumber(rates[nearest(xValues,0.85*d.example.total_steps)]),
        end:tickNumber(rates[last])
      });
      renderView();
    }
    for(const input of host.querySelectorAll('.sp-view input')){
      input.addEventListener('change',()=>{
        if(!input.checked)return;
        view=VIEWS.find(v=>v.key===input.value);
        if(pending){cancelAnimationFrame(frame);compute();}
        else renderView();
      });
    }
    function scheduleCompute(){if(pending)return;pending=true;frame=requestAnimationFrame(compute);}
    function placeTick(element,index){
      const fraction=index/1000;
      element.style.left=`calc(${fraction*100}% + ${7.5-15*fraction}px)`;
    }
    placeTick(lrControl.querySelector('.sp-initial-marker'),nearest(lrValues,defaultLR));
    lrInput.addEventListener('input',()=>{
      baseLR=lrValues[Number(lrInput.value)];
      updateControls();scheduleCompute();
    });
    for(const {el,key,input,values} of controls){
      placeTick(el.querySelector('.sp-initial-marker'),nearest(values,defaults[key]));
      input.title=paramText(key,values[0])+' – '+paramText(key,values.at(-1));
      const setValue=value=>{params[key]=value;updateControls();scheduleCompute();};
      input.addEventListener('input',()=>setValue(values[Number(input.value)]));
      const one=el.querySelector('.sp-one');
      if(one){
        placeTick(one,nearest(values,1));
        one.addEventListener('click',()=>setValue(1));
      }
    }
    for(const button of scheduleButtons)button.addEventListener('click',()=>{if(schedule===button.dataset.schedule)return;cancelAnimationFrame(frame);pending=false;schedule=button.dataset.schedule;hover=null;pinned=null;updateControls();compute();announcement.textContent=button.textContent+'. '+definition.textContent;});
    resetButton.addEventListener('click',()=>{cancelAnimationFrame(frame);pending=false;Object.assign(params,defaults);baseLR=defaultLR;updateControls();compute();announcement.textContent=c.changed;});
    clearButton.addEventListener('click',clear);
    svg.addEventListener('pointermove',event=>{if(event.pointerType==='touch')return;hover=select(event);inspectUpdate();});
    svg.addEventListener('pointerleave',()=>{hover=null;inspectUpdate();});
    svg.addEventListener('click',event=>{const i=select(event);if(i===null)return;pinned=pinned===i?null:i;hover=null;inspectUpdate(true);});
    svg.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();clear();return;}if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const i=hover??pinned??first,step=event.shiftKey?10:1;pinned=event.key==='Home'?first:event.key==='End'?last:clamp(i+(event.key==='ArrowLeft'?-step:step),first,last);hover=null;inspectUpdate(true);});
    new ResizeObserver(()=>{const width=host.clientWidth;if(Math.abs(width-lastWidth)<1)return;lastWidth=width;cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(draw);}).observe(host);
    updateControls();compute();root.classList.add('is-ready');
    document.dispatchEvent(new Event('research-figure-ready'));
  }
  document.querySelectorAll('[data-surrogate-parameters]').forEach(root=>mount(root).catch(error=>{const p=document.createElement('p');p.className='sp-error';p.textContent=COPY[root.dataset.lang==='zh'?'zh':'en'].error;root.querySelector('.surrogate-parameters__mount').replaceChildren(p);console.warn('Surrogate parameter explorer unavailable',error);}));
})();
