/* Existing, hash-traced measurements and frozen predictions; display transforms only. */
(() => {
  'use strict';
  const script = document.currentScript;
  const defaultData = new URL('../data/training-clock.json', script.src).href;
  const NS = 'http://www.w3.org/2000/svg';
  const END = 21;
  const STOPS = [0, 5.7, 10.8, 15.8, END];
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const ease = (x) => { x = clamp(x); return x < .5 ? 4*x*x*x : 1-Math.pow(-2*x+2,3)/2; };
  const stageAt = (t) => t < 1.8 ? 0 : t < 7 ? 1 : t < 12 ? 2 : t < 17 ? 3 : 4;
  const phases = (t) => ({clock:ease((t-1.8)/2.8), fit:ease((t-7)/3), prediction:ease((t-12)/3), layers:ease((t-17)/3)});
  const text = {
    en: {
      stages:['Step','Intrinsic time','8-1-1 fit','WSD prediction','Three layers'],
      facts:[
        'WSD (blue) and 8-1-1 (orange) each have two runs. The darker curve lowers the learning rate at fixed batch size. The lighter curve holds the learning rate fixed and increases the batch size by the matching factor. The larger batches process the same tokens in fewer updates, so the two loss curves of each color separate on the optimizer-step axis.',
        'Each WSD pair and each 8-1-1 pair nearly coincide in intrinsic time; blue and orange remain distinct.',
        'The orange dashed curve shows the surrogate fitted to the darker orange 8-1-1 LR run.',
        'Freeze every fitted parameter and change only the schedule: the blue dashed curve predicts WSD.',
        'Depth separates curve types; the intrinsic-time and loss values remain unchanged.'
      ], frozen:'Parameters frozen', play:'Play', pause:'Pause', replay:'Replay', next:'Next stage',
      step:'Optimizer step', time:'Intrinsic time T', loss:'Validation loss', fork:'Shared checkpoint',
      fit:'8-1-1 · fit', prediction:'WSD · frozen prediction', layers:['Surrogate','LR schedule','Batch schedule'],
      nearest:'Nearest plotted points', timeline:'Animation progress', stageSelect:'Choose an animation stage',
      chart:'Validation loss under matched learning-rate and batch-size schedules',
      description:'Blue curves show the two WSD implementations, orange curves show the two 8-1-1 implementations. Darker curves lower the learning rate at fixed batch size. Lighter curves increase the batch size at fixed learning rate. Long dashes show the fitted 8-1-1 surrogate and frozen WSD prediction. Use the stage buttons to compare step and intrinsic time. Arrow keys inspect plotted points when the chart has focus.'
    },
    zh: {
      stages:['Step','Intrinsic time','8-1-1 拟合','WSD 预测','三层展开'],
      facts:[
        'WSD（蓝色）和 8-1-1（橙色）各有一对实验。深色分支固定 batch size、降低学习率，浅色分支固定学习率、按对应倍数增大 batch size。浅色分支读完相同数量的 token 所需的更新步数更少，因此同色的两条 loss 曲线在 Step 横轴上错开。',
        '换成 intrinsic time 后，蓝色 WSD 与橙色 8-1-1 各自成对接近重合，两组之间仍有区别。',
        '用 8-1-1 的 LR 轨迹拟合 surrogate，橙色长虚线显示拟合结果。',
        '冻结全部拟合参数，只替换 schedule：蓝色长虚线预测 WSD。',
        '纵深只区分曲线类型；各条曲线的 intrinsic time 和 loss 数值保持不变。'
      ], frozen:'参数已冻结', play:'播放', pause:'暂停', replay:'重播', next:'下一阶段',
      step:'Optimizer step', time:'Intrinsic time T', loss:'Validation loss', fork:'共享 checkpoint',
      fit:'8-1-1 · 拟合', prediction:'WSD · 冻结参数预测', layers:['Surrogate','LR schedule','Batch schedule'],
      nearest:'最近的绘图数据点', timeline:'动画进度', stageSelect:'选择动画阶段',
      chart:'匹配的 learning-rate 与 batch-size schedule 下的 validation loss',
      description:'蓝色对应 WSD 的两种实现，橙色对应 8-1-1 的两种实现。深色曲线固定 batch size、降低学习率，浅色曲线固定学习率、增大 batch size。长虚线显示 8-1-1 拟合及冻结参数后的 WSD 预测。用阶段按钮对比 step 与 intrinsic time；图表获得焦点后可用方向键查看绘图数据点。'
    }
  };
  function el(tag, attrs={}, label) {
    const n = document.createElement(tag);
    for (const [key,value] of Object.entries(attrs)) n.setAttribute(key,String(value));
    if (label !== undefined) n.textContent = label;
    return n;
  }
  function svgEl(tag, attrs={}, label) {
    const n = document.createElementNS(NS,tag);
    for (const [key,value] of Object.entries(attrs)) n.setAttribute(key,String(value));
    if (label !== undefined) n.textContent=label;
    return n;
  }
  function bounds(points,index,padding) {
    let lo=Infinity,hi=-Infinity;
    for(const p of points){lo=Math.min(lo,p[index]);hi=Math.max(hi,p[index]);}
    return [lo-(hi-lo)*padding,hi+(hi-lo)*padding];
  }
  const norm=(x,d)=>(x-d[0])/(d[1]-d[0]);
  const path=(points)=>points.length?'M'+points.map(p=>p.map(x=>x.toFixed(2)).join(',')).join('L'):'';
  function reveal(points,fraction) {
    if(fraction>=1)return points;
    if(fraction<=0)return [];
    const end=points[0][0]+fraction*(points.at(-1)[0]-points[0][0]);
    const i=points.findIndex(p=>p[0]>end);
    if(i<0)return points;
    const a=points[i-1],b=points[i],f=(end-a[0])/(b[0]-a[0]);
    return [...points.slice(0,i),[end,a[1]+f*(b[1]-a[1])]];
  }
  async function mount(root,index) {
    if(root.dataset.clockMounted)return;
    root.dataset.clockMounted='loading';
    let data;
    try {
      const response=await fetch(root.dataset.clockSrc||root.dataset.src||defaultData);
      if(!response.ok)throw new Error('Clock data unavailable');
      data=await response.json();
      if(!data.observed?.series||!data.surrogate?.series)throw new Error('Invalid clock data');
    } catch(error) { delete root.dataset.clockMounted; return; } // Keep the static fallback usable.
    const t=text[root.dataset.lang==='zh'?'zh':'en'];
    const copy=window.articleCopy;
    const factKey=i=>'clock.note.'+i;
    const legendKey=s=>'clock.legend.'+s.id;
    const labelFor=s=>copy ? copy.value(legendKey(s),s.label) : s.label;
    t.facts.forEach((message,i)=>copy?.define(factKey(i),message));
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const prefix=data.observed.prefix.map(p=>[p[1],p[2],p[0]]);
    const fork=data.observed.fork[1];
    const series=[
      {id:'wsd-lr',label:'WSD · LR schedule, fixed batch size',lane:1,color:'var(--tc-wsd-lr, #2166AC)',dash:'none',model:false},
      {id:'wsd-batch',label:'WSD · Batch size schedule, fixed learning rate',lane:2,color:'var(--tc-wsd-batch, #8DB9D8)',dash:'none',model:false},
      {id:'811-lr',label:'8-1-1 · LR schedule, fixed batch size',lane:1,color:'var(--tc-811-lr, #D66A00)',dash:'none',model:false},
      {id:'811-batch',label:'8-1-1 · Batch size schedule, fixed learning rate',lane:2,color:'var(--tc-811-batch, #F2B678)',dash:'none',model:false},
      {id:'811-model',label:t.fit,lane:0,color:'var(--tc-811-model, #A34800)',dash:'9 5',model:true},
      {id:'wsd-model',label:t.prediction,lane:0,color:'var(--tc-wsd-model, #164F83)',dash:'9 5',model:true}
    ].map(s=>({...s,points:s.model?data.surrogate.series[s.id.startsWith('wsd')?'wsd':'811']:data.observed.series[s.id].map(p=>[p[1],p[2],p[0]])}));
    const observed=[...prefix,...series.filter(s=>!s.model).flatMap(s=>s.points)];
    const td=bounds(observed,0,.02), sd=bounds(observed,2,.02), yd=bounds(observed,1,.07);
    let timeline=STOPS[1],playing=false,transitioning=false,frame=0,from=0,start=0,width=0,height=0,stage=-1,inspectX=null;
    let left=62,right=0,top=30,bottom=0,frontWidth=0,frontBottom=0,vertical=0,depthX=0,depthY=0,tilt=0;
    let state=phases(timeline);
    const panel=el('div',{class:'training-clock'});
    const stages=el('div',{class:'training-clock__stages figure-tabs',role:'group','aria-label':t.stageSelect});
    const stageButtons=t.stages.map((name,i)=>{
      const button=el('button',{type:'button',class:'training-clock__stage','aria-pressed':'false','data-clock-stage':i},name);
      button.addEventListener('click',()=>select(i));stages.append(button);return button;
    });
    const note=el('div',{class:'training-clock__note'});
    const fact=el('p',{class:'training-clock__fact','aria-live':'polite'});
    const badge=el('span',{class:'training-clock__badge',hidden:''},t.frozen);note.append(fact,badge);
    const legend=el('div',{class:'training-clock__legend'});
    const legendNodes=new Map();
    // Keep the two implementation pairs together before introducing model curves.
    for(const s of [series[0],series[1],series[5],series[2],series[3],series[4]]){
      const item=el('span',{class:'training-clock__legend-item','data-clock-legend':s.id});
      const swatch=svgEl('svg',{viewBox:'0 0 28 12','aria-hidden':'true'});
      swatch.append(svgEl('line',{x1:1,x2:27,y1:6,y2:6,stroke:s.color,'stroke-width':2.5,'stroke-dasharray':s.dash}));
      const label=el('span',{},s.label);
      copy?.bind(label,legendKey(s),s.label);
      item.append(swatch,label);legend.append(item);legendNodes.set(s.id,item);
    }
    const plot=el('div',{class:'training-clock__plot'});
    const svg=svgEl('svg',{class:'training-clock__svg',role:'img',tabindex:'0','aria-labelledby':`clock-title-${index} clock-desc-${index}`});
    svg.append(svgEl('title',{id:`clock-title-${index}`},t.chart),svgEl('desc',{id:`clock-desc-${index}`},t.description));
    const grid=svgEl('g'),drawing=svgEl('g'),axes=svgEl('g'),inspection=svgEl('g',{'aria-hidden':'true'});
    svg.append(grid,drawing,axes,inspection);
    const tooltip=el('div',{class:'training-clock__tooltip',hidden:''});plot.append(svg,tooltip);
    const transport=el('div',{class:'training-clock__transport'});
    const play=el('button',{type:'button',class:'training-clock__play figure-action','data-clock-play':''},t.play);
    const replay=el('button',{type:'button',class:'training-clock__replay figure-action','data-clock-replay':''},t.replay);
    const slider=el('input',{type:'range',class:'training-clock__progress',min:'0',max:String(END),step:'.01',value:String(timeline),'aria-label':t.timeline});
    const counter=el('span',{class:'training-clock__count','aria-hidden':'true'});
    const navigation=el('div',{class:'training-clock__navigation'});
    navigation.append(stages,counter);
    transport.append(play,replay,slider);panel.append(navigation,note,plot,legend,transport);
    root.append(panel);
    // Hide fallbacks only after both data and controls are ready.
    [...root.children].filter(n=>n!==panel).forEach(n=>{n.hidden=true;});
    root.dataset.clockMounted='true';
    function project(p,lane=0) {
      const u=norm(p[0],td),z=norm(p[1],yd);
      const horizontal=p.length===3?(1-state.clock)*norm(p[2],sd)+state.clock*u:u;
      const x0=left+horizontal*(right-left),y0=bottom-z*(bottom-top);
      const x1=left+u*frontWidth+lane*depthX,y1=frontBottom-z*vertical+u*tilt-lane*depthY;
      return [x0+state.layers*(x1-x0),y0+state.layers*(y1-y0)];
    }
    const at=(u,lane,z)=>project([td[0]+u*(td[1]-td[0]),yd[0]+z*(yd[1]-yd[0])],lane);
    function line(group,points,attrs){group.append(svgEl('path',{d:path(points),fill:'none',...attrs}));}
    function updateControls(){
      const next=stageAt(timeline);
      if(next!==stage){
        stage=next;
        if(copy) copy.bind(fact,factKey(stage),t.facts[stage]);
        else fact.textContent=t.facts[stage];
        stageButtons.forEach((button,i)=>{
          button.setAttribute('aria-pressed',String(i===stage));
          button.classList.toggle('is-past',i<stage);
        });
      }
      badge.hidden=stage<3;slider.value=String(timeline);counter.textContent=`${stage+1}/5`;
      slider.setAttribute('aria-valuetext',t.stages[stage]);
      play.textContent=reduced.matches?t.next:playing?t.pause:timeline>=END?t.play:t.play;
      play.disabled=reduced.matches&&stage===4;
      for(const s of series)legendNodes.get(s.id).dataset.inactive=String(s.model&&(s.id.startsWith('811')?state.fit:state.prediction)===0);
      root.dataset.clockStage=String(stage);root.dataset.clockPlaying=String(playing);root.dataset.clockTransitioning=String(transitioning);
    }
    function draw(override){
      if(!width)return;
      state=override||phases(timeline);grid.replaceChildren();drawing.replaceChildren();axes.replaceChildren();clearInspection();
      const yTicks=[3.63,3.67,3.71];
      for(const value of yTicks){
        const a=project([td[0],value]),b=project([td[1],value]);
        line(grid,[a,b],{class:'tc-grid','stroke-width':1,opacity:1-state.layers*.7});
        axes.append(svgEl('text',{x:a[0]-8,y:a[1]+4,'text-anchor':'end'},value.toFixed(2)));
      }
      const edges=[[[0,0,0],[1,0,0],1],[[0,0,0],[0,0,1],1],[[0,2,0],[1,2,0],state.layers],[[0,2,0],[0,2,1],state.layers],[[0,2,1],[1,2,1],state.layers],[[1,2,0],[1,2,1],state.layers],[[0,0,0],[0,2,0],state.layers],[[1,0,0],[1,2,0],state.layers],[[0,0,1],[0,2,1],state.layers],[[1,0,1],[1,2,1],state.layers]];
      for(const [a,b,opacity] of edges)line(grid,[at(...a),at(...b)],{class:'tc-axis','stroke-width':1,opacity});
      if(state.layers<.01){
        const x=(1-state.clock)*(left+norm(data.observed.fork[0],sd)*(right-left))+state.clock*project([fork,yd[0]])[0];
        line(grid,[[x,top],[x,bottom]],{class:'tc-guide','stroke-width':1,'stroke-dasharray':'3 4'});
        if(width>470)axes.append(svgEl('text',{class:'tc-fork-label',x:x+6,y:top+12},t.fork));
      }
      // A single shared prefix in 2D; separate measured lanes only during unfolding.
      line(drawing,prefix.map(p=>project(p,1)),{stroke:'#a7afb7','stroke-width':2.2});
      if(state.layers>0)line(drawing,prefix.map(p=>project(p,2)),{stroke:'#d0d5da','stroke-width':2.2,opacity:state.layers});
      for(const s of [...series].sort((a,b)=>b.lane-a.lane)){
        const fraction=s.model?(s.id.startsWith('811')?state.fit:state.prediction):1;
        if(!fraction)continue;
        const points=s.model?reveal(s.points,fraction):s.points;
        line(drawing,points.map(p=>project(p,s.lane)),{stroke:s.color,'stroke-width':s.model?2.6:2.3,'stroke-dasharray':s.dash,'stroke-linejoin':'round','stroke-linecap':'round','data-clock-curve':s.id});
      }
      const stepTicks=[1250000,1420000,1590000];
      const timeTicks=width<470?[6200,6500,6800]:[6200,6400,6600,6800];
      if(state.clock<.5){
        for(const v of stepTicks)axes.append(svgEl('text',{x:left+norm(v,sd)*(right-left),y:bottom+23,'text-anchor':'middle',opacity:1-state.clock*2},`${(v/1e6).toFixed(2)}M`));
      } else {
        for(const v of timeTicks){const p=project([v,yd[0]]);axes.append(svgEl('text',{x:p[0],y:p[1]+23,'text-anchor':'middle',opacity:(state.clock-.5)*2},String(v)));}
      }
      const midpoint=project([(td[0]+td[1])/2,yd[0]]);
      axes.append(svgEl('text',{class:'tc-axis-label',x:midpoint[0],y:midpoint[1]+49,'text-anchor':'middle'},state.clock<.5?t.step:t.time));
      axes.append(svgEl('text',{class:'tc-axis-label',transform:`translate(17,${(top+bottom)/2}) rotate(-90)`,'text-anchor':'middle'},t.loss));
      if(state.layers>.4){
        t.layers.forEach((label,lane)=>{
          const p=at(1,lane,0),short=width<470?['Surrogate','LR','Batch'][lane]:label;
          axes.append(svgEl('text',{class:'tc-layer-label',x:p[0]+8,y:p[1]+4,opacity:(state.layers-.4)/.6},short));
        });
      }
      updateControls();
    }
    function layout(){
      width=Math.max(280,plot.getBoundingClientRect().width);height=width<470?350:420;
      // Reserve the longest localized stage explanation at the current width.
      // Keep the caption footprint stable while the reader follows a curve.
      const probe=note.cloneNode(true);
      probe.style.cssText=`position:absolute;visibility:hidden;pointer-events:none;width:${note.getBoundingClientRect().width}px;min-height:0;`;
      probe.setAttribute('aria-hidden','true');
      const probeFact=probe.querySelector('.training-clock__fact');probeFact.removeAttribute('aria-live');
      panel.append(probe);
      let noteHeight=0;
      t.facts.forEach((message,i)=>{
        probeFact.textContent=copy ? copy.value(factKey(i),message) : message;
        noteHeight=Math.max(noteHeight,probe.getBoundingClientRect().height);
      });
      probe.remove();note.style.minHeight=`${Math.ceil(noteHeight)}px`;
      left=66;right=width-20;top=28;bottom=height-62;
      depthX=width<470?16:42;depthY=width<470?30:44;tilt=width<470?12:20;
      frontWidth=width-left-(width<470?81:130)-2*depthX;
      frontBottom=bottom-tilt-10;vertical=frontBottom-2*depthY-top;
      svg.setAttribute('viewBox',`0 0 ${width} ${height}`);svg.setAttribute('height',height);
      draw(transitioning?state:null);
    }
    function stop(){playing=false;transitioning=false;cancelAnimationFrame(frame);updateControls();}
    function select(i){
      const previous={...state};stop();timeline=STOPS[i];
      if(reduced.matches){draw();return;}
      const target=phases(timeline),began=performance.now();transitioning=true;
      function transition(now){
        const fraction=clamp((now-began)/650),blend=ease(fraction),current={};
        for(const key of Object.keys(target))current[key]=previous[key]+blend*(target[key]-previous[key]);
        draw(current);
        if(fraction<1)frame=requestAnimationFrame(transition);else{transitioning=false;draw();}
      }
      draw(previous);frame=requestAnimationFrame(transition);
    }
    function tick(now){
      if(!playing)return;
      timeline=Math.min(END,from+(now-start)/1000);draw();
      if(timeline<END)frame=requestAnimationFrame(tick);else stop();
    }
    function begin(){
      if(reduced.matches){select(Math.min(4,stage+1));return;}
      cancelAnimationFrame(frame);transitioning=false;
      if(timeline>=END)timeline=0;
      from=timeline;start=performance.now();playing=true;clearInspection();updateControls();frame=requestAnimationFrame(tick);
    }
    play.addEventListener('click',()=>playing?stop():begin());
    replay.addEventListener('click',()=>{stop();timeline=0;draw();if(!reduced.matches)begin();});
    slider.addEventListener('input',()=>{const next=Number(slider.value);stop();timeline=next;draw();});
    function clearInspection(){inspection.replaceChildren();tooltip.hidden=true;}
    function inspect(px){
      if(playing||state.layers>0||state.clock>0&&state.clock<1){clearInspection();return;}
      px=Math.max(left,Math.min(right,px));inspectX=px;tooltip.replaceChildren();
      const domain=state.clock===0?sd:td;
      const cursor=domain[0]+(px-left)/(right-left)*(domain[1]-domain[0]);
      const coordinate=state.clock===0?`step ≈ ${(cursor/1e6).toFixed(3)}M`:`T ≈ ${cursor.toFixed(1)}`;
      tooltip.append(el('strong',{},`${t.nearest} · ${coordinate}`));
      const rows=[];
      for(const s of series){
        if(s.model&&(s.id.startsWith('811')?state.fit:state.prediction)<1)continue;
        const points=s.model?s.points:[...prefix.slice(0,-1),...s.points];
        if(px<project(points[0],s.lane)[0]||px>project(points.at(-1),s.lane)[0])continue;
        let lo=0,hi=points.length-1;
        while(lo<hi){const mid=(lo+hi)>>1;if(project(points[mid],s.lane)[0]<px)lo=mid+1;else hi=mid;}
        let p=points[lo];if(lo&&Math.abs(project(points[lo-1],s.lane)[0]-px)<Math.abs(project(p,s.lane)[0]-px))p=points[lo-1];
        rows.push({s,p});
      }
      if(!rows.length){clearInspection();return;}
      inspection.replaceChildren(svgEl('line',{x1:px,x2:px,y1:top,y2:bottom,class:'tc-guide','stroke-width':1,'stroke-dasharray':'2 4'}));
      for(const {s,p} of rows){
        const point=project(p,s.lane);inspection.append(svgEl('circle',{cx:point[0],cy:point[1],r:3.5,class:'tc-inspection-dot',fill:s.color,'stroke-width':1}));
        const row=el('div',{class:'training-clock__tooltip-row'});row.append(el('span',{},labelFor(s)),el('span',{},p[1].toFixed(4)));tooltip.append(row);
      }
      tooltip.hidden=false;tooltip.style.left=`${Math.max(10,Math.min(px+12,width-tooltip.offsetWidth-10))}px`;
    }
    svg.addEventListener('pointermove',event=>{tooltip.setAttribute('aria-live','off');const rect=svg.getBoundingClientRect();inspect((event.clientX-rect.left)*width/rect.width);});
    svg.addEventListener('pointerleave',clearInspection);
    svg.addEventListener('blur',clearInspection);
    svg.addEventListener('keydown',event=>{
      if(event.key==='Escape'){clearInspection();return;}
      if(event.key==='ArrowRight'||event.key==='ArrowLeft'){
        event.preventDefault();stop();tooltip.setAttribute('aria-live','polite');inspect((inspectX??(left+right)/2)+(event.key==='ArrowRight'?1:-1)*(right-left)/35);
      }
    });
    document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();draw();}});
    if('IntersectionObserver' in window)new IntersectionObserver(entries=>{if(!entries[0].isIntersecting&&playing)stop();},{threshold:0}).observe(root);
    reduced.addEventListener?.('change',()=>{stop();timeline=STOPS[stage];draw();});
    fact.addEventListener('focus',()=>{ if (fact.isContentEditable && (playing || transitioning)) stop(); });
    document.addEventListener('article-copy-change',layout);
    new ResizeObserver(layout).observe(plot);layout();
    document.dispatchEvent(new Event('research-figure-ready'));
    document.fonts?.ready.then(layout);
  }
  const load=()=>document.querySelectorAll('[data-training-clock]').forEach((root,index)=>mount(root,index));
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',load,{once:true});else load();
})();
