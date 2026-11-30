/* Fixed-qK fits and frozen schedule transfer, from the audited 124M profiles.
   Values snap to actual scanned exponents. Zoom never renormalizes a curve. */
(() => {
  'use strict';
  const NS='http://www.w3.org/2000/svg';
  const SERIES=['fit','wsd_batch','wsd_lr'];
  const COLORS={fit:'var(--qp-fit)',wsd_lr:'var(--qp-wsd-lr)',wsd_batch:'var(--qp-wsd-batch)'};
  const COPY={
    en:{fit:'8-1-1 fit',wsd_lr:'WSD · LR',wsd_batch:'WSD · Batch',full:'Full range',near:'Near one',view:'Exponent range',legend:'Highlight an error curve',axis:'Relative error · log scale',hint:'Hover or select a point to compare the same exponent across datasets.',mobile:'Swipe to compare datasets. Tap a curve to read its values.',clear:'Clear selection',chart:'Error versus fixed memory exponent. Left and Right arrows inspect scanned values; Escape clears the selection.',error:'The scan could not be loaded. Reload the page to try again.',best:'Minimum = 1'},
    zh:{fit:'8-1-1 拟合',wsd_lr:'WSD · LR',wsd_batch:'WSD · Batch',full:'完整范围',near:'放大 1 附近',view:'指数范围',legend:'突出显示一条误差曲线',axis:'相对误差 · 对数坐标',hint:'悬停或点选，在三组数据中同步比较同一个指数。',mobile:'横向滑动查看三组结果；点选曲线读取数值。',clear:'清除选点',chart:'误差随固定 memory exponent 的变化。左右方向键读取扫描点，Escape 清除选点。',error:'暂时无法加载扫描结果，请刷新页面重试。',best:'最小值 = 1'}
  };
  const svgEl=(tag,attrs={},text)=>{const n=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);if(text!==undefined)n.textContent=text;return n;};
  const fmt=v=>v<10?v.toFixed(2):Number(v.toPrecision(3)).toString();
  const nearest=(values,x)=>{let at=0;for(let i=1;i<values.length;i++)if(Math.abs(values[i]-x)<Math.abs(values[at]-x))at=i;return at;};
  let serial=0;
  async function mount(root){
    const c=COPY[root.dataset.lang==='zh'?'zh':'en'],host=root.querySelector('.qk-profile__mount');
    const response=await fetch(root.dataset.src);if(!response.ok)throw new Error('Profile data unavailable');
    const d=await response.json();
    if(d.schema!=='qk-profiles-124m-v1'||d.datasets.length!==3||d.qgrid.length!==49||!d.meta.auditpassed)throw new Error('Invalid profile data');
    for(const ds of d.datasets)for(const key of SERIES){const values=ds.curves[key].normalized;if(values.length!==d.qgrid.length||values.some(v=>!Number.isFinite(v)||v<=0))throw new Error('Invalid error curve');}
    const id='qk-profile-'+(++serial);
    let view='full',highlight=null,hover=null,pinned=null,frame=0,lastWidth=0;
    host.innerHTML=`<div class="qp-toolbar"><div class="qp-legend" role="group" aria-label="${c.legend}">${SERIES.map(key=>`<button type="button" class="qp-key" data-series="${key}" aria-pressed="false" style="--qp-color:${COLORS[key]}"><i aria-hidden="true"></i>${c[key]}</button>`).join('')}</div><div class="qp-views" role="group" aria-label="${c.view}"><button type="button" class="qp-view" data-view="full" aria-pressed="true">${c.full}</button><button type="button" class="qp-view" data-view="near" aria-pressed="false">${c.near}</button></div></div><div class="qp-axis-note">${c.axis}</div><div class="qp-strip"><div class="qp-panels">${d.datasets.map(ds=>`<section class="qp-panel" data-dataset="${ds.id}"><h4>${ds.title}</h4><svg class="qp-chart" tabindex="0" role="group" aria-label="${ds.title}. ${c.chart}"></svg></section>`).join('')}</div></div><div class="qp-status"><span data-readout><span class="qp-desktop-hint">${c.hint}</span><span class="qp-mobile-hint">${c.mobile}</span></span><button type="button" class="qp-clear" hidden>${c.clear}</button></div><span class="qp-sr-only" aria-live="polite" data-announcement></span>`;
    const panels=[...host.querySelectorAll('.qp-panel')].map((el,i)=>{
      const values=document.createElement('div');values.className='qp-values';el.append(values);
      return {el,svg:el.querySelector('svg'),values,data:d.datasets[i],axes:null};
    });
    const readout=host.querySelector('[data-readout]'),clear=host.querySelector('.qp-clear'),announcement=host.querySelector('[data-announcement]');
    function domain(){return view==='full'?[d.qgrid[0],d.qgrid.at(-1)]:[.85,1.15];}
    function visibleIndices(){const[a,b]=domain();return d.qgrid.map((q,i)=>q>=a-1e-8&&q<=b+1e-8?i:-1).filter(i=>i>=0);}
    function updateFocus(){
      host.querySelectorAll('[data-series]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.series===highlight));b.classList.toggle('is-muted',!!highlight&&b.dataset.series!==highlight);});
      host.querySelectorAll('[data-curve]').forEach(n=>n.setAttribute('opacity',!highlight||n.dataset.curve===highlight?'1':'.23'));
      updateCursor();
    }
    function render(){
      const [xmin,xmax]=domain(),indices=visibleIndices();
      const ymax=1.15*Math.max(...d.datasets.flatMap(ds=>SERIES.flatMap(key=>indices.map(i=>ds.curves[key].normalized[i]))));
      const ymin=.85,logmin=Math.log10(ymin),logmax=Math.log10(ymax);
      for(const [panelIndex,p] of panels.entries()){
        const svg=p.svg,w=svg.clientWidth,h=svg.clientHeight;if(w<100)return;
        const l=38,r=w-18,t=9,b=h-44;
        const x=q=>l+(q-xmin)/(xmax-xmin)*(r-l),y=v=>b-(Math.log10(v)-logmin)/(logmax-logmin)*(b-t);
        p.axes={l,r,t,b,x,y,xmin,xmax,w,h};svg.replaceChildren();svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
        const clipID=`${id}-${panelIndex}-clip`,defs=svgEl('defs'),clip=svgEl('clipPath',{id:clipID});clip.append(svgEl('rect',{x:l,y:t,width:r-l,height:b-t}));defs.append(clip);svg.append(defs);
        const yticks=(view==='full'?[1,10,100]:[1,2,5,10]).filter(v=>v<=ymax);
        yticks.forEach(v=>svg.append(svgEl('line',{x1:l,x2:r,y1:y(v),y2:y(v),class:'qp-grid'}),svgEl('text',{x:l-8,y:y(v)+4,'text-anchor':'end'},String(v))));
        const xticks=view==='full'?[.4,.8,1,1.2,1.6]:[.85,1,1.15];
        svg.append(svgEl('path',{d:`M${l},${t}V${b}H${r}`,class:'qp-axis'}),svgEl('line',{x1:x(1),x2:x(1),y1:t,y2:b,class:'qp-reference'}));
        xticks.forEach(v=>svg.append(svgEl('line',{x1:x(v),x2:x(v),y1:b,y2:b+4,class:'qp-axis'}),svgEl('text',{x:x(v),y:b+20,'text-anchor':'middle'},String(v))));
        const xlabel=svgEl('text',{x:(l+r)/2,y:h-10,'text-anchor':'middle',class:'qp-q-label'},'q');xlabel.append(svgEl('tspan',{'baseline-shift':'sub','font-size':'11'},'𝓚'));svg.append(xlabel);
        const plot=svgEl('g',{'clip-path':`url(#${clipID})`});svg.append(plot);
        for(const key of SERIES){
          const path=d.qgrid.map((q,i)=>(i?'L':'M')+x(q).toFixed(3)+','+y(p.data.curves[key].normalized[i]).toFixed(3)).join(' ');
          plot.append(svgEl('path',{d:path,class:'qp-line'+(key==='wsd_batch'?' qp-batch':''),'data-curve':key,style:`--qp-color:${COLORS[key]}`,opacity:!highlight||key===highlight?'1':'.23'}));
        }
        const overlay=svgEl('g',{class:'qp-overlay','pointer-events':'none'});svg.append(overlay);p.overlay=overlay;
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
        for(const key of SERIES)p.overlay.append(svgEl('circle',{cx:xx,cy:a.y(p.data.curves[key].normalized[index]),r:3.8,class:'qp-point',style:`--qp-color:${COLORS[key]}`,opacity:!highlight||key===highlight?'1':'.23'}));
        SERIES.forEach(key=>{
          const value=document.createElement('span'),number=fmt(p.data.curves[key].normalized[index]);
          value.style.setProperty('--qp-color',COLORS[key]);value.title=`${c[key]}: ${number}`;
          value.setAttribute('aria-label',value.title);value.innerHTML=`<i aria-hidden="true"></i>${number}`;
          p.values.append(value);
        });
      });
      clear.hidden=pinned===null;
      readout.innerHTML=show?`<strong>q<sub>𝓚</sub> = ${q.toFixed(3)}</strong>`:`<span class="qp-desktop-hint">${c.hint}</span><span class="qp-mobile-hint">${c.mobile}</span>`;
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
    host.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{
      view=b.dataset.view;hover=null;const [a,z]=domain();if(pinned!==null&&(d.qgrid[pinned]<a||d.qgrid[pinned]>z))pinned=null;
      host.querySelectorAll('[data-view]').forEach(n=>n.setAttribute('aria-pressed',String(n===b)));render();
    }));
    host.querySelectorAll('[data-series]').forEach(b=>b.addEventListener('click',()=>{highlight=highlight===b.dataset.series?null:b.dataset.series;updateFocus();}));
    clear.addEventListener('click',reset);
    new ResizeObserver(()=>{const w=host.clientWidth;if(Math.abs(w-lastWidth)<1)return;lastWidth=w;cancelAnimationFrame(frame);frame=requestAnimationFrame(render);}).observe(host);
    root.classList.add('is-ready');render();document.dispatchEvent(new Event('research-figure-ready'));
  }
  document.querySelectorAll('[data-qk-profile]').forEach(root=>mount(root).catch(error=>{
    const c=COPY[root.dataset.lang==='zh'?'zh':'en'],host=root.querySelector('.qk-profile__mount');
    const note=document.createElement('p');note.className='qp-error';note.textContent=c.error;host.replaceChildren(note);console.warn('qK profile unavailable',error);
  }));
})();
