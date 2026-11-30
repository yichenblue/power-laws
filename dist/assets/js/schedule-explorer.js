/* Paper-native schedule map: region presets and sliders share one parameter state. */
(() => {
  'use strict';
  const NS='http://www.w3.org/2000/svg';
  const REGIONS=['unstable','destroy','changed','critical','preserved','ceiling'];
  // Filled regions and boundaries use the source TikZ coordinates, not a new drawing.
  const SHAPES={
    unstable:[[.08,.08],[.35,.08],[.35,.92],[.08,.92]],
    changed:[[.35,.08],[.35,.92],[1.85,.92],[1.85,.78],[1.05,.78]],
    preserved:[[.35,.08],[1.05,.78],[1.85,.78],[1.85,.08]],
    destroy:[[.35,.08],[.35,.92]],critical:[[.35,.08],[1.05,.78]],ceiling:[[1.05,.78],[1.85,.78]]
  };
  const COPY={
    en:{map:'Schedule map',curves:'Loss tails',scope:'Asymptotic illustration',theta:'Ratio growth ϑ',q0:'Clean exponent q₀',
      regions:{unstable:'Unstable',destroy:'No power decay',changed:'Changed',critical:'Equal exponents',preserved:'Preserved',ceiling:'Memory ceiling'},
      clean:'Clean',gap:'Noise gap',total:'Total',cleanTitle:'Clean-label SGD excess loss',gapTitle:'Extra loss due to label noise',totalTitle:'Total excess loss',
      time:'Intrinsic time T',value:'Excess loss',
      mapHelp:'Select a colored region or boundary for a representative schedule, or adjust the two sliders. Arrow keys switch region examples; Enter or Space selects the focused example.',
      chartHelp:'Illustrative clean excess loss, label-noise gap, and their sum on logarithmic axes.',
      unavailable:'Outside stability conditions',noPrediction:'No loss prediction shown',
      result:(s,p)=>{
        const n=s.qNoise.toFixed(2),q=p.q0.toFixed(2);
        if(s.status==='unstable')return '<strong>Outside stability conditions.</strong> No stable loss tail is predicted for this example.';
        if(s.status==='destroy')return '<strong>No positive-power decay.</strong> The noise gap does not vanish with a positive power.';
        if(s.status==='critical'&&s.ceiling)return `<strong>Memory ceiling: ${n}.</strong> The gap and clean loss have equal exponents here; stronger suppression cannot raise the gap exponent above ${n}.`;
        if(s.status==='critical')return `<strong>Equal exponents: ${q}.</strong> The power is retained, but the leading coefficient or slowly varying factor can change.`;
        if(s.status==='preserved')return `<strong>Preserved: asymptotic exponent ${q}.</strong> The noise gap decays faster asymptotically.`;
        return `<strong>Changed: asymptotic exponent ${n}.</strong> The noise gap decays more slowly than the clean loss (${q}).`;
      }},
    zh:{map:'Schedule 相图',curves:'Loss 尾部',scope:'渐近示意',theta:'比值增长 ϑ',q0:'Clean 指数 q₀',
      regions:{unstable:'不稳定',destroy:'无正幂下降',changed:'改变',critical:'指数相等',preserved:'保持',ceiling:'Memory ceiling'},
      clean:'Clean',gap:'Noise gap',total:'Total',cleanTitle:'Clean-label SGD 的 excess loss',gapTitle:'Label noise 带来的额外 loss',totalTitle:'总 excess loss',
      time:'Intrinsic time T',value:'Excess loss',
      mapHelp:'点击有色区域或边界选择代表性参数，或用两条滑条调整。方向键切换区域示例；Enter 或空格选择当前聚焦的示例。',
      chartHelp:'双对数坐标下的 clean excess loss、label-noise gap 及其总和。曲线为渐近示意。',
      unavailable:'超出稳定条件',noPrediction:'不显示 loss 预测',
      result:(s,p)=>{
        const n=s.qNoise.toFixed(2),q=p.q0.toFixed(2);
        if(s.status==='unstable')return '<strong>超出稳定条件。</strong>这个示例不提供稳定的 loss 尾部预测。';
        if(s.status==='destroy')return '<strong>无正幂下降。</strong>额外误差不再以正幂次趋于零。';
        if(s.status==='critical'&&s.ceiling)return `<strong>Memory ceiling：${n}。</strong>这里额外误差与 clean loss 的指数相等；更强地抑制噪声，也无法让额外误差的指数超过 ${n}。`;
        if(s.status==='critical')return `<strong>指数相等：${q}。</strong>幂律指数保留，但前导系数或慢变因子可能改变。`;
        if(s.status==='preserved')return `<strong>保持：渐近指数仍为 ${q}。</strong>额外误差在渐近意义下衰减得更快。`;
        return `<strong>改变：渐近指数为 ${n}。</strong>额外误差比 clean loss（${q}）衰减得更慢。`;
      }}
  };
  const el=(tag,attrs={},text)=>{const node=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))node.setAttribute(k,v);if(text!==undefined)node.textContent=text;return node;};
  const sup=n=>String(n).replace(/[0-9-]/g,c=>({'-':'⁻','0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹'})[c]);
  const power=n=>n===0?'1':n===1?'10':'10'+sup(n);
  let serial=0;
  async function mount(root){
    const model=window.ScheduleLawModel;if(!model)throw new Error('Missing schedule law model');
    const c=COPY[root.dataset.lang==='zh'?'zh':'en'],host=root.querySelector('.schedule-explorer__interactive'),id='schedule-'+(++serial);
    const response=await fetch('./assets/data/schedule-map-paper.json');if(!response.ok)throw new Error('Missing paper map geometry');
    const art=await response.json();
    const qK=1.45;
    let region='preserved',frame=0,lastWidth=0;
    function representative(){
      const edge=1-Math.min(qK,1);
      const theta={unstable:edge-.15,destroy:edge,changed:edge+.15,critical:edge+.35,preserved:edge+.45,ceiling:1.7}[region];
      return {theta:Math.round(theta*100)/100,q0:region==='ceiling'?qK:.35,qK};
    }
    let params=representative();
    host.innerHTML=`<div class="se-panels"><div class="se-panel"><div class="se-panel-heading"><span>${c.map}</span></div><div class="se-map-frame"><svg class="se-map" role="group" aria-label="${c.map}" aria-describedby="${id}-help"></svg></div><div class="se-coordinates"><span>q<sub>𝒦</sub> = ${qK.toFixed(2)}</span></div></div>
      <div class="se-panel"><div class="se-panel-heading"><span>${c.curves}</span><span class="se-scope">${c.scope}</span></div><svg class="se-curves" role="img" aria-label="${c.chartHelp}"></svg><div class="se-legend"><span class="se-key" title="${c.cleanTitle}">${c.clean}</span><span aria-hidden="true">+</span><span class="se-key se-key--gap" title="${c.gapTitle}">${c.gap}</span><span aria-hidden="true">=</span><span class="se-key se-key--total" title="${c.totalTitle}">${c.total}</span></div></div></div>
      <div class="se-controls"><div class="se-slider-row"><label for="${id}-theta">${c.theta}</label><input id="${id}-theta" data-theta type="range" min="-.25" max="2.2" step=".01" value="${params.theta}"><output data-theta-value for="${id}-theta"></output></div><div class="se-slider-row"><label for="${id}-q0">${c.q0}</label><input id="${id}-q0" data-q0 type="range" min=".1" max="1.7" step=".01" value="${params.q0}"><output data-q0-value for="${id}-q0"></output></div></div>
      <div class="se-result" role="status" aria-live="polite"></div><span class="se-sr" id="${id}-help">${c.mapHelp}</span>`;
    const q=s=>host.querySelector(s),map=q('.se-map'),chart=q('.se-curves'),theta=q('[data-theta]'),clean=q('[data-q0]'),result=q('.se-result');
    function path(points){return points.map((p,i)=>(i?'L':'M')+p.map(v=>v.toFixed(2)).join(',')).join(' ');}
    const paper=([x,y])=>[art.transform.sx*x+art.transform.tx,art.transform.sy*y+art.transform.ty];
    map.setAttribute('viewBox',art.viewBox.join(' '));
    map.style.aspectRatio=art.viewBox[2]+' / '+art.viewBox[3];
    const source=root.dataset.mapSource;
    map.append(el('image',{href:source,width:art.viewBox[2],height:art.viewBox[3],class:'se-paper-light','aria-hidden':'true'}),el('image',{href:source.replace(/\.svg$/,'-dark.svg'),width:art.viewBox[2],height:art.viewBox[3],class:'se-paper-dark','aria-hidden':'true'}));
    const buttons={};
    // Regions are hit-tested as regions; no click is projected onto a fixed q0 line.
    for(const key of ['unstable','changed','preserved','destroy','critical','ceiling']){
      const boundary=SHAPES[key].length===2;
      const button=el('g',{role:'button',tabindex:'0',class:'se-region'+(boundary?' se-region--boundary':''),'data-region':key,'aria-label':c.regions[key],'aria-pressed':'false'});
      const shape=path(SHAPES[key].map(paper))+(boundary?'':'Z');
      button.append(el('path',{d:shape,class:'se-region-hit'}),el('path',{d:shape,class:'se-region-outline','aria-hidden':'true'}));
      // Give straight boundaries a focusable area, including the ceiling's printed label.
      if(key==='destroy')button.append(el('rect',{x:36.3,y:19.32,width:5,height:57.21,fill:'transparent'}));
      if(key==='ceiling')button.append(el('rect',{x:94.42,y:21.2,width:63.57,height:10.2,fill:'transparent'}));
      button.addEventListener('click',()=>selectRegion(key));
      button.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectRegion(key);}});
      buttons[key]=button;map.append(button);
    }
    const selection=el('g',{class:'se-selection','aria-hidden':'true'}),projection=el('path',{class:'se-projection'}),point=el('circle',{r:1.8,class:'se-point'});
    selection.append(projection,point);map.append(selection);
    function paperLocation(){
      const edge=1-Math.min(qK,1),bend=Math.max(qK,1);
      let x;
      if(params.theta<edge)x=.35+(params.theta-edge)/.3*.27;
      else if(params.theta<=bend)x=.35+(params.theta-edge)/qK*.7;
      else x=1.05+(params.theta-bend)/(2.2-bend)*.8;
      return [x,.08+params.q0/qK*.7];
    }
    function renderMap(){
      const [x,y]=paperLocation(),[px,py]=paper([x,y]),[left,bottom]=paper([.08,.08]);
      projection.setAttribute('d',`M${left},${py}H${px}V${bottom}`);point.setAttribute('cx',px);point.setAttribute('cy',py);
      Object.assign(point.dataset,{theta:params.theta,q0:params.q0,qK});
      REGIONS.forEach(key=>buttons[key].setAttribute('aria-pressed',String(key===region)));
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
      region=state.status==='critical'&&state.ceiling?'ceiling':state.status;
      theta.value=params.theta;clean.value=params.q0;
      q('[data-theta-value]').textContent=params.theta.toFixed(2);q('[data-q0-value]').textContent=params.q0.toFixed(2);
      theta.setAttribute('aria-valuetext',params.theta.toFixed(2));clean.setAttribute('aria-valuetext',params.q0.toFixed(2));
      renderMap();renderCurves(state);result.innerHTML=c.result(state,params);
      Object.assign(root.dataset,{region,theta:params.theta,q0:params.q0,qK:params.qK,status:state.status,qNoise:state.qNoise,qTotal:state.qTotal??'',ceiling:state.ceiling,logBoundary:state.logBoundary});
      if(state.status==='unstable')for(const k of ['cleanEnd','gapEnd','totalEnd'])delete root.dataset[k];
    }
    function selectRegion(next){region=next;params=representative();render();}
    theta.addEventListener('input',()=>{params.theta=+theta.value;render();});
    clean.addEventListener('input',()=>{params.q0=+clean.value;render();});
    map.addEventListener('keydown',e=>{
      if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
      const at=REGIONS.findIndex(key=>buttons[key]===document.activeElement);if(at<0)return;
      const delta=e.key==='ArrowLeft'||e.key==='ArrowUp'?-1:1;
      const next=e.key==='Home'?0:e.key==='End'?REGIONS.length-1:(at+delta+REGIONS.length)%REGIONS.length;
      e.preventDefault();buttons[REGIONS[next]].focus();selectRegion(REGIONS[next]);
    });
    new ResizeObserver(()=>{const w=host.clientWidth;if(Math.abs(w-lastWidth)<1)return;lastWidth=w;cancelAnimationFrame(frame);frame=requestAnimationFrame(render);}).observe(root);
    host.hidden=false;root.classList.add('is-ready');render();document.dispatchEvent(new Event('research-figure-ready'));
  }
  document.querySelectorAll('[data-schedule-explorer]').forEach(root=>mount(root).catch(error=>{root.classList.remove('is-ready');root.querySelector('.schedule-explorer__interactive').hidden=true;console.warn('Schedule map retains its static figure.',error);}));
})();
