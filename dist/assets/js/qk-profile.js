/* Fixed-qK 8-1-1 fits, from the audited 124M profiles.
   Values snap to actual scanned exponents. Zoom never renormalizes a curve. */
(() => {
  'use strict';
  const NS='http://www.w3.org/2000/svg';
  const SERIES=['fit'];
  const COLORS={fit:'var(--qp-fit)'};
  const COPY={
    en:{fit:'8-1-1 fit',full:'Full range',near:'Near one',view:'Exponent range',axis:'Relative error · log scale',hint:'Hover or select a point to compare the same exponent across datasets.',mobile:'Swipe to compare datasets. Tap a curve to read its values.',clear:'Clear selection',chart:'Error versus fixed memory exponent. Left and Right arrows inspect scanned values; Escape clears the selection.',error:'The scan could not be loaded. Reload the page to try again.'},
    zh:{fit:'8-1-1 拟合',full:'完整范围',near:'放大 1 附近',view:'指数范围',axis:'相对误差 · 对数坐标',hint:'悬停或点选，在三组数据中同步比较同一个指数。',mobile:'横向滑动查看三组结果；点选曲线读取数值。',clear:'清除选点',chart:'误差随固定 memory exponent 的变化。左右方向键读取扫描点，Escape 清除选点。',error:'暂时无法加载扫描结果，请刷新页面重试。'}
  };
  const svgEl=(tag,attrs={},text)=>{const n=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);if(text!==undefined)n.textContent=text;return n;};
  const fmt=v=>v<10?v.toFixed(2):Number(v.toPrecision(3)).toString();
  const nearest=(values,x)=>{let at=0;for(let i=1;i<values.length;i++)if(Math.abs(values[i]-x)<Math.abs(values[at]-x))at=i;return at;};
  let serial=0;
  async function mount(root){
    const c=COPY[root.dataset.lang==='zh'?'zh':'en'],host=root.querySelector('.qk-profile__mount');
    const response=await fetch(root.dataset.src);if(!response.ok)throw new Error('Profile data unavailable');
    const {fit_scan:d}=await response.json();
    if(d?.schema!=='qk-fit-scan-v1'||d.datasets.length!==3||!d.meta.auditpassed)throw new Error('Invalid profile data');
    const grid=d.qgrid;
    if(!Array.isArray(grid)||grid[0]!==.4||grid.at(-1)!==1.6||
       ![.85,1,1.15].every(q=>grid.includes(q))||
       !grid.every((q,i)=>Number.isFinite(q)&&(i===0||q>grid[i-1])))throw new Error('Invalid exponent grid');
    for(const ds of d.datasets)for(const key of SERIES){const values=ds.curves[key].normalized;if(values.length!==d.qgrid.length||values.some(v=>!Number.isFinite(v)||v<=0))throw new Error('Invalid error curve');}
    const id='qk-profile-'+(++serial);
    let view='full',hover=null,pinned=null,resizeFrame=0,lastWidth=0;
    let zoom=0,zoomFrame=0;
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    const full=[grid[0],grid.at(-1)],near=[.85,1.15];
    const ymin=.85,logmin=Math.log10(ymin);
    const peaks=[full,near].map(([a,b])=>1.15*Math.max(...d.datasets.flatMap(ds=>
      SERIES.flatMap(key=>ds.curves[key].normalized.filter((_,i)=>grid[i]>=a&&grid[i]<=b)))));
    host.innerHTML=`
      <div class="qp-toolbar">
        <span class="qp-control-label" id="${id}-range">${c.view}</span>
        <div class="qp-views figure-options" role="group" aria-labelledby="${id}-range">
          <button type="button" class="qp-view figure-option" data-view="full" aria-pressed="true">${c.full}</button>
          <button type="button" class="qp-view figure-option" data-view="near" aria-pressed="false">${c.near}</button>
        </div>
      </div>
      <div class="qp-plot-meta">
        <span class="qp-axis-note">${c.axis}</span>
        <div class="qp-legend"><span class="qp-key" style="--qp-color:${COLORS.fit}"><i aria-hidden="true"></i>${c.fit}</span></div>
      </div>
      <div class="qp-strip"><div class="qp-panels">${d.datasets.map(ds=>`
        <section class="qp-panel" data-dataset="${ds.id}">
          <div class="qp-panel-head"><h4>${ds.title}</h4><div class="qp-values"></div></div>
          <svg class="qp-chart" tabindex="0" role="group" aria-label="${ds.title}. ${c.chart}"></svg>
        </section>`).join('')}</div></div>
      <div class="qp-status">
        <span data-readout>
          <span data-hints><span class="qp-desktop-hint">${c.hint}</span><span class="qp-mobile-hint">${c.mobile}</span></span>
          <strong data-selection hidden><span data-figure-math>\\(q_{\\mathcal K}\\)</span> = <span data-value></span></strong>
        </span>
        <button type="button" class="qp-clear" hidden>${c.clear}</button>
      </div><span class="qp-sr-only" aria-live="polite" data-announcement></span>`;
    const panels=[...host.querySelectorAll('.qp-panel')].map((el,i)=>({
      el,svg:el.querySelector('svg'),values:el.querySelector('.qp-values'),data:d.datasets[i],axes:null
    }));
    const hints=host.querySelector('[data-hints]'),selection=host.querySelector('[data-selection]');
    const qValue=selection.querySelector('[data-value]');
    const clear=host.querySelector('.qp-clear'),announcement=host.querySelector('[data-announcement]');
    function domain(){
      if(zoom===0)return full;
      if(zoom===1)return near;
      const halfWidth=(full[1]-1)*Math.pow((near[1]-1)/(full[1]-1),zoom);
      return [1-halfWidth,1+halfWidth];
    }
    function visibleIndices(){const[a,b]=domain();return d.qgrid.map((q,i)=>q>=a-1e-8&&q<=b+1e-8?i:-1).filter(i=>i>=0);}
    function makeTicks(svg,fullTicks,nearTicks,horizontal){
      return [...new Set([...fullTicks,...nearTicks])].map(value=>{
        const group=svgEl('g'),line=svgEl('line',horizontal?{y2:4,class:'qp-axis'}:{class:'qp-grid'});
        const label=svgEl('text',horizontal?{y:20,'text-anchor':'middle'}:{x:-8,y:4,'text-anchor':'end'},String(value));
        group.append(line,label);svg.append(group);
        return {value,group,line,full:fullTicks.includes(value),near:nearTicks.includes(value)};
      });
    }
    function placeTicks(ticks,scale,min,max,horizontal,l,b,r){
      for(const tick of ticks){
        const pos=scale(tick.value);
        const opacity=tick.full&&tick.near?1:tick.full?Math.max(0,1-2*zoom):Math.max(0,2*zoom-1);
        const visible=tick.value>=min-1e-8&&tick.value<=max+1e-8&&opacity>0;
        tick.group.setAttribute('display',visible?'inline':'none');
        if(!visible)continue;
        tick.group.setAttribute('opacity',opacity);
        tick.group.setAttribute('transform',horizontal?`translate(${pos} ${b})`:`translate(${l} ${pos})`);
        if(!horizontal)tick.line.setAttribute('x2',r-l);
      }
    }
    for(const [i,p] of panels.entries()){
      const svg=p.svg,clipID=`${id}-${i}-clip`,defs=svgEl('defs'),clip=svgEl('clipPath',{id:clipID});
      p.rect=svgEl('rect');clip.append(p.rect);defs.append(clip);svg.append(defs);
      p.yticks=makeTicks(svg,[1,10,100],[1,2,5,10],false);
      p.axis=svgEl('path',{class:'qp-axis'});p.reference=svgEl('line',{class:'qp-reference'});
      svg.append(p.axis,p.reference);
      p.xticks=makeTicks(svg,[.4,.8,1,1.2,1.6],[.85,1,1.15],true);
      p.xlabel=svgEl('text',{'text-anchor':'middle',class:'qp-q-label'},'q');
      p.xlabel.append(svgEl('tspan',{'baseline-shift':'sub','font-size':'11'},'𝓚'));svg.append(p.xlabel);
      const plot=svgEl('g',{'clip-path':`url(#${clipID})`});
      p.curves=svgEl('g');
      for(const key of SERIES){
        const path=grid.map((q,j)=>(j?'L':'M')+q+','+Math.log10(p.data.curves[key].normalized[j])).join(' ');
        p.curves.append(svgEl('path',{d:path,class:'qp-line','data-curve':key,'vector-effect':'non-scaling-stroke',style:`--qp-color:${COLORS[key]}`}));
      }
      plot.append(p.curves);p.overlay=svgEl('g',{class:'qp-overlay','pointer-events':'none','clip-path':`url(#${clipID})`});
      svg.append(plot,p.overlay);
    }
    function render(){
      const [xmin,xmax]=domain();
      const ymax=zoom===1?peaks[1]:peaks[0]*Math.pow(peaks[1]/peaks[0],zoom),logmax=Math.log10(ymax);
      for(const p of panels){
        const svg=p.svg,w=svg.clientWidth,h=svg.clientHeight;if(w<100)continue;
        const l=38,r=w-18,t=9,b=h-44;
        const sx=(r-l)/(xmax-xmin),sy=(b-t)/(logmax-logmin);
        const x=q=>l+(q-xmin)*sx,y=v=>b-(Math.log10(v)-logmin)*sy;
        if(!p.axes||p.axes.w!==w||p.axes.h!==h){
          svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
          for(const [k,v] of Object.entries({x:l,y:t,width:r-l,height:b-t}))p.rect.setAttribute(k,v);
          for(const [k,v] of Object.entries({x1:(l+r)/2,x2:(l+r)/2,y1:t,y2:b}))p.reference.setAttribute(k,v);
          p.axis.setAttribute('d',`M${l},${t}V${b}H${r}`);
          p.xlabel.setAttribute('x',(l+r)/2);p.xlabel.setAttribute('y',h-10);
        }
        p.axes={l,r,t,b,x,y,xmin,xmax,w,h};
        placeTicks(p.yticks,y,ymin,ymax,false,l,b,r);placeTicks(p.xticks,x,xmin,xmax,true,l,b,r);
        p.curves.setAttribute('transform',`matrix(${sx} 0 0 ${-sy} ${x(0)} ${y(1)})`);
        svg.dataset.xMin=xmin;svg.dataset.xMax=xmax;svg.dataset.yMin=ymin;svg.dataset.yMax=ymax;
      }
      root.dataset.range=view;updateCursor();
    }
    function updateCursor(announce=false){
      const index=hover??pinned;
      const q=index===null?null:d.qgrid[index];
      const [xmin,xmax]=domain();
      const show=index!==null&&q>=xmin-1e-8&&q<=xmax+1e-8;
      panels.forEach(p=>{
        if(!p.overlay||!p.axes)return;const a=p.axes;p.overlay.replaceChildren();p.values.replaceChildren();if(!show)return;
        const xx=a.x(q);
        p.overlay.append(svgEl('line',{x1:xx,x2:xx,y1:a.t,y2:a.b,class:'qp-cursor'}));
        for(const key of SERIES)p.overlay.append(svgEl('circle',{cx:xx,cy:a.y(p.data.curves[key].normalized[index]),r:3.8,class:'qp-point',style:`--qp-color:${COLORS[key]}`}));
        SERIES.forEach(key=>{
          const value=document.createElement('span'),number=fmt(p.data.curves[key].normalized[index]);
          value.style.setProperty('--qp-color',COLORS[key]);value.title=`${c[key]}: ${number}`;
          value.setAttribute('aria-label',value.title);value.innerHTML=`<i aria-hidden="true"></i>${number}`;
          p.values.append(value);
        });
      });
      clear.hidden=pinned===null;
      hints.hidden=show;
      selection.hidden=!show;
      qValue.textContent=show?q.toFixed(3):'';
      root.dataset.selectedQ=show?String(q):'';root.dataset.pinned=String(pinned!==null);
      if(announce&&show)announcement.textContent=`q K ${q.toFixed(3)}. `+panels.map(p=>`${p.data.title}: `+SERIES.map(key=>`${c[key]} ${fmt(p.data.curves[key].normalized[index])}`).join(', ')).join('. ');
    }
    function reset(){pinned=null;hover=null;announcement.textContent='';updateCursor();}
    function inspect(p,e){
      if(!p.axes)return null;const a=p.axes,rect=p.svg.getBoundingClientRect();
      const px=(e.clientX-rect.left)*a.w/rect.width,py=(e.clientY-rect.top)*a.h/rect.height;
      if(px<a.l||px>a.r||py<a.t||py>a.b)return null;
      return nearest(d.qgrid,a.xmin+(px-a.l)/(a.r-a.l)*(a.xmax-a.xmin));
    }
    panels.forEach(p=>{
      p.svg.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;hover=inspect(p,e);updateCursor();});
      p.svg.addEventListener('pointerleave',()=>{hover=null;updateCursor();});
      p.svg.addEventListener('click',e=>{const i=inspect(p,e);if(i===null)return;pinned=pinned===i?null:i;hover=null;updateCursor(true);});
      p.svg.addEventListener('keydown',e=>{
        if(e.key==='Escape'){e.preventDefault();reset();return;}
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
        e.preventDefault();const visible=visibleIndices();let i=hover??pinned??nearest(d.qgrid,1);
        if(e.key==='Home')i=visible[0];else if(e.key==='End')i=visible.at(-1);else i+=e.key==='ArrowLeft'?-1:1;
        pinned=Math.max(visible[0],Math.min(visible.at(-1),i));hover=null;updateCursor(true);
      });
    });
    function zoomToView(){
      cancelAnimationFrame(zoomFrame);
      const start=zoom,target=view==='near'?1:0;
      if(motion.matches||start===target){zoom=target;render();return;}
      const duration=540*Math.abs(target-start),started=performance.now();
      function step(now){
        const t=Math.min(1,Math.max(0,(now-started)/duration));
        zoom=t===1?target:start+(target-start)*t*t*(3-2*t);
        render();
        if(t<1)zoomFrame=requestAnimationFrame(step);
      }
      zoomFrame=requestAnimationFrame(step);
    }
    host.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{
      if(view===b.dataset.view)return;
      view=b.dataset.view;root.dataset.range=view;hover=null;
      const [a,z]=view==='near'?near:full;if(pinned!==null&&(grid[pinned]<a||grid[pinned]>z))pinned=null;
      host.querySelectorAll('[data-view]').forEach(n=>n.setAttribute('aria-pressed',String(n===b)));updateCursor();zoomToView();
    }));
    motion.addEventListener('change',()=>{if(motion.matches)zoomToView();});
    clear.addEventListener('click',reset);
    new ResizeObserver(()=>{const w=host.clientWidth;if(Math.abs(w-lastWidth)<1)return;lastWidth=w;cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(render);}).observe(host);
    root.classList.add('is-ready');render();document.dispatchEvent(new Event('research-figure-ready'));
  }
  document.querySelectorAll('[data-qk-profile]').forEach(root=>mount(root).catch(error=>{
    const c=COPY[root.dataset.lang==='zh'?'zh':'en'],host=root.querySelector('.qk-profile__mount');
    const note=document.createElement('p');note.className='qp-error';note.textContent=c.error;host.replaceChildren(note);console.warn('qK profile unavailable',error);
  }));
})();
