/* Draggable conditional schedule map. The separate model defines all curves. */
(() => {
  'use strict';
  const NS='http://www.w3.org/2000/svg', XMIN=-.25, XMAX=2.2, YMAX=1.8;
  const COPY={
    en:{examples:['Recover the exponent','Memory ceiling','No power decay'],exampleLabel:'Choose an example',
      memory:'Memory',map:'Schedule map',curves:'Loss tails',scope:'Asymptotic illustration',
      lock:'Fix clean exponent',theta:'Ratio growth ϑ',q0:'Clean exponent q₀',
      clean:'Clean',gap:'Noise gap',total:'Total',cleanTitle:'Clean-label SGD excess loss',gapTitle:'Extra loss due to label noise',totalTitle:'Total excess loss',
      x:'Ratio growth ϑ',y:'Clean exponent q₀',time:'Intrinsic time T',value:'Excess loss',
      changed:'changed',preserved:'preserved',unstable:'unstable',ceiling:'memory ceiling',
      mapHelp:'Drag horizontally to change ratio growth. Arrow keys move the point; unlock the clean exponent to move vertically.',
      chartHelp:'Illustrative clean excess loss, label-noise gap, and their sum on logarithmic axes.',
      unavailable:'Outside stability conditions',noPrediction:'No loss prediction shown',
      result:(s,p)=>{
        const n=s.qNoise.toFixed(2),q=p.q0.toFixed(2);
        if(s.status==='unstable')return '<strong>Outside stability conditions.</strong> Move right to return to the decay boundary.';
        if(s.status==='destroy')return '<strong>No positive-power decay.</strong> The noise gap does not vanish with a positive power.';
        if(s.status==='critical')return `<strong>Critical: asymptotic exponent ${q}.</strong> The leading coefficient or slowly varying factor can change.`;
        if(s.status==='preserved')return `<strong>Preserved: asymptotic exponent ${q}.</strong> The noise gap decays faster asymptotically.`;
        if(s.ceiling)return `<strong>Memory ceiling: ${n}.</strong> The noise exponent cannot reach the clean exponent ${q}.`;
        return `<strong>Changed: asymptotic exponent ${n}.</strong> The noise gap decays more slowly than the clean loss (${q}).`;
      },log:'At ϑ = 1, the gap includes a log T factor.',point:'Selected schedule'},
    zh:{examples:['恢复原指数','Memory ceiling','无正幂下降'],exampleLabel:'选择示例',
      memory:'Memory',map:'Schedule 相图',curves:'Loss 尾部',scope:'渐近示意',
      lock:'固定 clean 指数',theta:'比值增长 ϑ',q0:'Clean 指数 q₀',
      clean:'Clean',gap:'Noise gap',total:'Total',cleanTitle:'Clean-label SGD 的 excess loss',gapTitle:'Label noise 带来的额外 loss',totalTitle:'总 excess loss',
      x:'比值增长 ϑ',y:'Clean 指数 q₀',time:'Intrinsic time T',value:'Excess loss',
      changed:'changed',preserved:'preserved',unstable:'unstable',ceiling:'memory ceiling',
      mapHelp:'水平拖动或用左右方向键改变比值增长。取消固定后，可上下移动改变 clean 指数。',
      chartHelp:'双对数坐标下的 clean excess loss、label-noise gap 及其总和。曲线为渐近示意。',
      unavailable:'超出稳定条件',noPrediction:'不显示 loss 预测',
      result:(s,p)=>{
        const n=s.qNoise.toFixed(2),q=p.q0.toFixed(2);
        if(s.status==='unstable')return '<strong>超出稳定条件。</strong>向右移动，返回正幂下降的边界。';
        if(s.status==='destroy')return '<strong>无正幂下降。</strong>额外误差不再以正幂次趋于零。';
        if(s.status==='critical')return `<strong>临界：渐近指数为 ${q}。</strong>前导系数或慢变因子可能改变。`;
        if(s.status==='preserved')return `<strong>保持：渐近指数仍为 ${q}。</strong>额外误差在渐近意义下衰减得更快。`;
        if(s.ceiling)return `<strong>Memory ceiling：${n}。</strong>额外误差的指数无法达到 clean 指数 ${q}。`;
        return `<strong>改变：渐近指数为 ${n}。</strong>额外误差比 clean loss（${q}）衰减得更慢。`;
      },log:'ϑ = 1 时，额外误差包含 log T 因子。',point:'所选 schedule'}
  };
  const el=(tag,attrs={},text)=>{const node=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))node.setAttribute(k,v);if(text!==undefined)node.textContent=text;return node;};
  const clamp=(v,l,h)=>Math.min(h,Math.max(l,v));
  const round=v=>Math.round(v*100)/100;
  const sup=n=>String(n).replace(/[0-9-]/g,c=>({'-':'⁻','0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹'})[c]);
  const power=n=>n===0?'1':n===1?'10':'10'+sup(n);
  let serial=0;
  function mount(root){
    const model=window.ScheduleLawModel;if(!model)throw new Error('Missing schedule law model');
    const c=COPY[root.dataset.lang==='zh'?'zh':'en'],host=root.querySelector('.schedule-explorer__interactive'),id='schedule-'+(++serial);
    let params={theta:.5,q0:.35,qK:.65},locked=true,preset=null,dragging=false,pointer=null,frame=0,lastWidth=0,mapGeom=null;
    host.innerHTML=`<div class="se-toolbar"><div class="se-examples" role="group" aria-label="${c.exampleLabel}">${c.examples.map((t,i)=>`<button type="button" class="se-example" data-example="${i}" aria-pressed="false">${t}</button>`).join('')}</div><label class="se-memory-choice" for="${id}-memory">${c.memory}<select id="${id}-memory"><option value="0.65">LM · qₖ = 0.65</option><option value="1.45">IM · qₖ = 1.45</option></select></label></div>
      <div class="se-panels"><div class="se-panel"><div class="se-panel-heading"><span>${c.map}</span><span class="se-scope" data-coordinates></span></div><svg class="se-map" tabindex="0" role="slider" aria-label="${c.point}" aria-describedby="${id}-help" aria-valuemin="${XMIN}" aria-valuemax="${XMAX}"></svg><label class="se-lock"><input type="checkbox" checked>${c.lock} <span data-locked-value></span></label></div>
      <div class="se-panel"><div class="se-panel-heading"><span>${c.curves}</span><span class="se-scope">${c.scope}</span></div><svg class="se-curves" role="img" aria-label="${c.chartHelp}"></svg><div class="se-legend"><span class="se-key" title="${c.cleanTitle}">${c.clean}</span><span aria-hidden="true">+</span><span class="se-key se-key--gap" title="${c.gapTitle}">${c.gap}</span><span aria-hidden="true">=</span><span class="se-key se-key--total" title="${c.totalTitle}">${c.total}</span></div></div></div>
      <div class="se-controls"><div class="se-slider-row"><label for="${id}-theta">${c.theta}</label><input id="${id}-theta" data-theta type="range" min="${XMIN}" max="${XMAX}" step=".01" value=".5"><output data-theta-value for="${id}-theta"></output></div><div class="se-slider-row se-q0-row" hidden><label for="${id}-q0">${c.q0}</label><input id="${id}-q0" data-q0 type="range" min=".1" max="1.7" step=".01" value=".35"><output data-q0-value for="${id}-q0"></output></div></div><div class="se-result" role="status" aria-live="polite"></div><span class="se-sr" id="${id}-help">${c.mapHelp}</span>`;
    const q=s=>host.querySelector(s),map=q('.se-map'),chart=q('.se-curves'),theta=q('[data-theta]'),clean=q('[data-q0]'),memory=q('select'),lock=q('.se-lock input'),result=q('.se-result');
    function path(points){return points.map((p,i)=>(i?'L':'M')+p.map(v=>v.toFixed(2)).join(',')).join(' ');}
    function renderMap(state){
      const w=map.clientWidth,h=map.clientHeight,l=38,r=w-16,t=26,b=h-44;
      const x=v=>l+(v-XMIN)/(XMAX-XMIN)*(r-l),y=v=>b-v/YMAX*(b-t),edge=state.edge,bend=Math.max(params.qK,1),ceiling=y(params.qK);
      mapGeom={l,r,t,b,x,y};map.setAttribute('viewBox',`0 0 ${w} ${h}`);map.replaceChildren();
      const title=el('title',{},c.mapHelp);map.append(title);
      map.append(el('rect',{x:l,y:t,width:x(edge)-l,height:b-t,fill:'var(--se-unstable)'}),el('rect',{x:x(edge),y:t,width:r-x(edge),height:b-t,fill:'var(--se-changed)'}));
      map.append(el('path',{d:path([[x(edge),b],[x(bend),ceiling],[r,ceiling],[r,b]])+'Z',fill:'var(--se-preserved)'}));
      [0,.5,1,1.5,2].forEach(v=>{const xx=x(v);map.append(el('line',{x1:xx,x2:xx,y1:b,y2:b+4,class:'se-axis'}),el('text',{x:xx,y:b+20,'text-anchor':'middle'},String(v)));});
      [0,.5,1,1.5].forEach(v=>{const yy=y(v);map.append(el('line',{x1:l-4,x2:l,y1:yy,y2:yy,class:'se-axis'}),el('text',{x:l-8,y:yy+4,'text-anchor':'end'},String(v)));});
      map.append(el('line',{x1:x(bend),x2:x(bend),y1:t,y2:b,stroke:'#7d7785','stroke-dasharray':'3 4','stroke-opacity':'.4'}));
      map.append(el('path',{d:path([[l,t],[l,b],[r,b]]),class:'se-axis'}),el('line',{x1:x(edge),x2:x(edge),y1:t,y2:b,class:'se-destroy'}),el('path',{d:path([[x(edge),b],[x(bend),ceiling],[r,ceiling]]),class:'se-boundary'}));
      map.append(el('text',{x:l,y:13,class:'se-axis-title'},c.y),el('text',{x:r,y:h-3,'text-anchor':'end',class:'se-axis-title'},c.x));
      map.append(el('text',{x:(x(edge)+x(bend))/2,y:y((params.qK+YMAX)/2),'text-anchor':'middle',class:'se-region-label'},c.changed),el('text',{x:(x(bend)+r)/2,y:y(params.qK*.4),'text-anchor':'middle',class:'se-region-label se-region-label--preserved'},c.preserved));
      const ux=(l+x(edge))/2,uy=(t+b)/2;
      map.append(el('text',{x:ux,y:uy,'text-anchor':'middle',transform:`rotate(-90 ${ux} ${uy})`,class:'se-region-label se-region-label--unstable'},c.unstable));
      map.append(el('text',{x:r-4,y:ceiling-9,'text-anchor':'end',class:'se-ceiling-label'},c.ceiling));
      const px=x(params.theta),py=y(params.q0);
      map.append(el('path',{d:`M${l},${py}H${px}V${b}`,class:'se-projection'}));
      const point=el('g',{class:'se-target','data-selected-point':''});point.append(el('circle',{cx:px,cy:py,r:24,fill:'transparent'}),el('circle',{cx:px,cy:py,r:10,class:'se-point-halo'}),el('circle',{cx:px,cy:py,r:5,class:'se-point'}));map.append(point);
      map.setAttribute('aria-valuenow',params.theta);map.setAttribute('aria-valuetext',`ϑ ${params.theta.toFixed(2)}, q₀ ${params.q0.toFixed(2)}, ${state.status}`);
    }
    function renderCurves(state){
      const w=chart.clientWidth,h=chart.clientHeight,l=42,r=w-12,t=26,b=h-44,low=-Math.ceil(4*Math.max(params.q0,params.qK)+.15),high=Math.log10(2);
      const x=T=>l+Math.log10(T)/4*(r-l),y=v=>b-(Math.log10(v)-low)/(high-low)*(b-t);
      chart.setAttribute('viewBox',`0 0 ${w} ${h}`);chart.replaceChildren();
      const clip=el('clipPath',{id:id+'-clip'});clip.append(el('rect',{x:l,y:t,width:r-l,height:b-t}));const defs=el('defs');defs.append(clip);chart.append(defs);
      for(let p=0;p>=low;p-=low<-4?2:1){const yy=y(10**p);chart.append(el('line',{x1:l,x2:r,y1:yy,y2:yy,class:'se-grid'}),el('text',{x:l-7,y:yy+4,'text-anchor':'end'},power(p)));}
      for(let p=0;p<=4;p++){const xx=x(10**p);chart.append(el('line',{x1:xx,x2:xx,y1:t,y2:b,class:'se-grid','stroke-opacity':'.4'}),el('text',{x:xx,y:b+20,'text-anchor':'middle'},power(p)));}
      chart.append(el('text',{x:l,y:13,class:'se-axis-title'},c.value),el('text',{x:r,y:h-3,'text-anchor':'end',class:'se-axis-title'},c.time));
      if(state.status==='unstable'){
        chart.append(el('rect',{x:l,y:t,width:r-l,height:b-t,fill:'var(--research-paper)','fill-opacity':'.84'}),el('text',{x:(l+r)/2,y:(t+b)/2-7,'text-anchor':'middle',class:'se-empty-label'},c.unavailable),el('text',{x:(l+r)/2,y:(t+b)/2+16,'text-anchor':'middle'},c.noPrediction));
        chart.dataset.sampleCount=0;return;
      }
      const data=model.curves(params),g=el('g',{'clip-path':`url(#${id}-clip)`});
      for(const key of ['clean','gap','total'])g.append(el('path',{d:path(data.map(p=>[x(p.T),y(p[key])])),class:`se-curve se-curve--${key}`,'data-curve':key}));
      chart.append(g);chart.dataset.sampleCount=data.length;
      const last=data.at(-1);root.dataset.cleanEnd=last.clean;root.dataset.gapEnd=last.gap;root.dataset.totalEnd=last.total;
    }
    function render(){
      if(map.clientWidth<120)return;
      const state=model.classify(params);
      renderMap(state);renderCurves(state);
      theta.value=params.theta;clean.value=params.q0;
      q('[data-theta-value]').textContent=params.theta.toFixed(2);q('[data-q0-value]').textContent=params.q0.toFixed(2);
      q('[data-coordinates]').textContent=`q₀ = ${params.q0.toFixed(2)}`;
      q('[data-locked-value]').textContent=locked?'· '+params.q0.toFixed(2):'';
      q('.se-q0-row').hidden=locked;lock.checked=locked;
      theta.setAttribute('aria-valuetext',params.theta.toFixed(2));clean.setAttribute('aria-valuetext',params.q0.toFixed(2));
      host.querySelectorAll('[data-example]').forEach(button=>button.setAttribute('aria-pressed',String(+button.dataset.example===preset)));
      result.innerHTML=c.result(state,params)+(state.logBoundary?`<span class="se-log-note">${c.log}</span>`:'');
      Object.assign(root.dataset,{theta:params.theta,q0:params.q0,qK:params.qK,status:state.status,qNoise:state.qNoise,qTotal:state.qTotal??'',ceiling:state.ceiling,logBoundary:state.logBoundary});
      if(state.status==='unstable')for(const k of ['cleanEnd','gapEnd','totalEnd'])delete root.dataset[k];
    }
    function update(next){params={...params,...next};preset=null;render();}
    function presetState(index){
      const lm=params.qK<1,edge=1-Math.min(params.qK,1);
      if(index===0)params={...params,q0:.35,theta:lm?.8:.5};
      else if(index===1)params={...params,q0:round(params.qK+.25),theta:round(Math.max(params.qK,1)+.2)};
      else params={...params,q0:.35,theta:round(edge)};
      locked=true;preset=index;render();
    }
    host.querySelectorAll('[data-example]').forEach(button=>button.addEventListener('click',()=>presetState(+button.dataset.example)));
    theta.addEventListener('input',()=>update({theta:+theta.value}));clean.addEventListener('input',()=>update({q0:+clean.value}));
    lock.addEventListener('change',()=>{locked=lock.checked;render();});
    memory.addEventListener('change',()=>{params.qK=+memory.value;if(preset!==null)presetState(preset);else render();});
    function fromPointer(e){
      if(!mapGeom)return;const rect=map.getBoundingClientRect(),a=mapGeom;
      const xx=clamp(e.clientX-rect.left,a.l,a.r),yy=clamp(e.clientY-rect.top,a.t,a.b);
      let theta=round(XMIN+(xx-a.l)/(a.r-a.l)*(XMAX-XMIN));
      const q0=locked?params.q0:round(clamp((a.b-yy)/(a.b-a.t)*YMAX,.1,1.7));
      // Snap the three meaningful crossings, so their exact states are reachable.
      const edge=1-Math.min(params.qK,1),candidates=[edge,Math.max(params.qK,1)];
      if(q0<=params.qK)candidates.push(edge+q0);
      for(const v of candidates)if(Math.abs(theta-v)<.025){theta=round(v);break;}
      update({theta:clamp(theta,XMIN,XMAX),q0});
    }
    map.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();dragging=true;pointer=e.pointerId;map.setPointerCapture(pointer);map.classList.add('is-dragging');map.focus({preventScroll:true});fromPointer(e);});
    map.addEventListener('pointermove',e=>{if(dragging&&e.pointerId===pointer)fromPointer(e);});
    const release=()=>{dragging=false;pointer=null;map.classList.remove('is-dragging');};
    map.addEventListener('pointerup',release);map.addEventListener('pointercancel',release);map.addEventListener('lostpointercapture',release);
    map.addEventListener('keydown',e=>{
      const step=e.shiftKey?.05:.01;let next;
      if(e.key==='ArrowLeft')next={theta:round(clamp(params.theta-step,XMIN,XMAX))};
      else if(e.key==='ArrowRight')next={theta:round(clamp(params.theta+step,XMIN,XMAX))};
      else if(e.key==='Home')next={theta:XMIN};else if(e.key==='End')next={theta:XMAX};
      else if(!locked&&e.key==='ArrowUp')next={q0:round(clamp(params.q0+step,.1,1.7))};
      else if(!locked&&e.key==='ArrowDown')next={q0:round(clamp(params.q0-step,.1,1.7))};
      if(next){e.preventDefault();update(next);}
    });
    new ResizeObserver(()=>{const w=host.clientWidth;if(Math.abs(w-lastWidth)<1)return;lastWidth=w;cancelAnimationFrame(frame);frame=requestAnimationFrame(render);}).observe(root);
    host.hidden=false;root.classList.add('is-ready');render();document.dispatchEvent(new Event('research-figure-ready'));
  }
  document.querySelectorAll('[data-schedule-explorer]').forEach(root=>{try{mount(root);}catch(error){root.classList.remove('is-ready');root.querySelector('.schedule-explorer__interactive').hidden=true;console.warn('Schedule map retains its static figure.',error);}});
})();
