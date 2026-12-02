/* Exact counts from the three frozen training corpora. No fitted Zipf exponent. */
(() => {
  'use strict';
  const NS='http://www.w3.org/2000/svg';
  const COPY={
    en:{observed:'Token frequency',reference:'reference',axis:'Frequency · log scale',rank:'Rank r · log scale',hint:'Hover or select a rank to compare the three corpora.',mobile:'Swipe to compare datasets. Tap a curve to read its frequency.',clear:'Clear selection',chart:'Token frequency by rank. Left and Right arrows inspect ranks; Escape clears the selection.',error:'The corpus statistics could not be loaded. Reload the page to try again.'},
    zh:{observed:'Token 频率',reference:'参照',axis:'频率 · 对数坐标',rank:'排名 r · 对数坐标',hint:'悬停或点选，在三个语料中比较同一排名的频率。',mobile:'横向滑动查看三个语料；点选曲线读取频率。',clear:'清除选点',chart:'Token 频率与排名。左右方向键读取排名，Escape 清除选点。',error:'暂时无法加载语料统计，请刷新页面重试。'}
  };
  const node=(tag,attrs={},text)=>{const el=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))el.setAttribute(k,v);if(text!==undefined)el.textContent=text;return el;};
  const superscript=n=>String(n).split('').map(c=>({'-':'⁻','0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹'}[c])).join('');
  const power=n=>n===0?'1':n===1?'10':'10'+superscript(n);
  const number=p=>{const e=Math.floor(Math.log10(p));return (p/10**e).toFixed(2)+'×10'+superscript(e);};
  let serial=0;
  async function mount(root){
    const c=COPY[root.dataset.lang==='zh'?'zh':'en'],host=root.querySelector('.corpus-zipf__mount');
    const response=await fetch(root.dataset.src);if(!response.ok)throw new Error('Corpus counts unavailable');
    const d=await response.json();
    if(d.schema!=='corpus-zipf-v1'||d.datasets.length!==3||!d.meta.auditpassed||d.meta.vocabularySize!==50257)throw new Error('Invalid corpus data');
    for(const ds of d.datasets){
      if(!Number.isSafeInteger(ds.tokenCount)||ds.tokenCount<=0||!Array.isArray(ds.sortedCounts)||!ds.sortedCounts.length)throw new Error('Invalid counts');
      let sum=0;ds.sortedCounts.forEach((count,i)=>{if(!Number.isSafeInteger(count)||count<=0||(i&&count>ds.sortedCounts[i-1]))throw new Error('Invalid count order');sum+=count;});
      if(sum!==ds.tokenCount)throw new Error('Token total mismatch');
    }
    const id='corpus-zipf-'+(++serial),maxRank=Math.max(...d.datasets.map(ds=>ds.sortedCounts.length));
    const vocabulary=d.meta.vocabularySize;let harmonic=0;for(let r=1;r<=vocabulary;r++)harmonic+=1/r;
    const ref=r=>1/(harmonic*r);
    const minFrequency=Math.min(...d.datasets.map(ds=>ds.sortedCounts.at(-1)/ds.tokenCount));
    const maxFrequency=Math.max(ref(1),...d.datasets.map(ds=>ds.sortedCounts[0]/ds.tokenCount));
    const ymin=10**Math.floor(Math.log10(minFrequency)),ymax=10**Math.ceil(Math.log10(maxFrequency));
    let hover=null,pinned=null,lastWidth=0,frame=0;
    host.innerHTML=`
      <div class="cz-plot-meta">
        <span class="cz-axis-note">${c.axis}</span>
        <div class="cz-legend">
          <span><i class="cz-observed-key" aria-hidden="true"></i>${c.observed}</span>
          <span><i class="cz-reference-key" aria-hidden="true"></i><span data-figure-math>\\(1/r\\) ${c.reference}</span></span>
        </div>
      </div>
      <div class="cz-strip"><div class="cz-panels">${d.datasets.map(ds=>`
        <section class="cz-panel" data-dataset="${ds.id}">
          <div class="cz-panel-head"><h4>${ds.title}</h4><div class="cz-value"></div></div>
          <svg class="cz-chart" tabindex="0" role="group" aria-label="${ds.title}. ${c.chart}"></svg>
        </section>`).join('')}</div></div>
      <div class="cz-status">
        <span data-readout><span class="cz-desktop-hint">${c.hint}</span><span class="cz-mobile-hint">${c.mobile}</span></span>
        <button type="button" class="cz-clear" hidden>${c.clear}</button>
      </div><span class="cz-sr-only" data-announcement aria-live="polite"></span>`;
    const panels=[...host.querySelectorAll('.cz-panel')].map((el,i)=>({svg:el.querySelector('svg'),value:el.querySelector('.cz-value'),data:d.datasets[i]}));
    const readout=host.querySelector('[data-readout]'),clear=host.querySelector('.cz-clear'),announcement=host.querySelector('[data-announcement]');
    function render(){
      for(const [i,p]of panels.entries()){
        const w=p.svg.clientWidth,h=p.svg.clientHeight;if(w<100)return;
        const l=43,r=w-15,t=9,b=h-44;
        const x=rank=>l+Math.log10(rank)/Math.log10(maxRank)*(r-l);
        const y=f=>b-(Math.log10(f)-Math.log10(ymin))/(Math.log10(ymax)-Math.log10(ymin))*(b-t);
        p.axes={w,h,l,r,t,b,x,y};p.svg.replaceChildren();p.svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
        const clipId=`${id}-${i}`,defs=node('defs'),clip=node('clipPath',{id:clipId});clip.append(node('rect',{x:l,y:t,width:r-l,height:b-t}));defs.append(clip);p.svg.append(defs);
        for(let e=Math.ceil(Math.log10(ymin));e<=Math.log10(ymax)+1e-8;e++){
          if(Math.abs(e)%2!==1&&e!==Math.round(Math.log10(ymax)))continue;
          p.svg.append(node('line',{x1:l,x2:r,y1:y(10**e),y2:y(10**e),class:'cz-grid'}),node('text',{x:l-7,y:y(10**e)+4,'text-anchor':'end'},power(e)));
        }
        p.svg.append(node('path',{d:`M${l},${t}V${b}H${r}`,class:'cz-axis'}));
        for(const e of [0,1,2,3,4])p.svg.append(node('line',{x1:x(10**e),x2:x(10**e),y1:b,y2:b+4,class:'cz-axis'}),node('text',{x:x(10**e),y:b+20,'text-anchor':'middle'},power(e)));
        p.svg.append(node('text',{x:(l+r)/2,y:h-6,'text-anchor':'middle',class:'cz-x-label'},c.rank));
        const plot=node('g',{'clip-path':`url(#${clipId})`});p.svg.append(plot);
        plot.append(node('path',{d:`M${x(1)},${y(ref(1))}L${x(maxRank)},${y(ref(maxRank))}`,class:'cz-reference'}));
        // Retain both ends of every pixel column. Exact integer-rank counts
        // remain available to inspection; no interpolation is used for values.
        const ranks=new Set([1,p.data.sortedCounts.length]);
        for(let px=0;px<=Math.ceil(r-l);px++){
          const rank=10**(px/(r-l)*Math.log10(maxRank));
          for(const rr of [Math.floor(rank),Math.ceil(rank)])if(rr>=1&&rr<=p.data.sortedCounts.length)ranks.add(rr);
        }
        const path=[...ranks].sort((a,b)=>a-b).map((rank,j)=>(j?'L':'M')+x(rank).toFixed(3)+','+y(p.data.sortedCounts[rank-1]/p.data.tokenCount).toFixed(3)).join(' ');
        plot.append(node('path',{d:path,class:'cz-line'}));
        p.overlay=node('g',{class:'cz-overlay','pointer-events':'none'});p.svg.append(p.overlay);
        p.svg.dataset.maxRank=maxRank;p.svg.dataset.yMin=ymin;p.svg.dataset.yMax=ymax;
      }
      update();
    }
    function update(announce=false){
      const rank=hover??pinned;
      for(const p of panels){
        if(!p.overlay)continue;p.overlay.replaceChildren();p.value.textContent='';if(rank===null)continue;
        const a=p.axes,frequency=rank<=p.data.sortedCounts.length?p.data.sortedCounts[rank-1]/p.data.tokenCount:null;
        p.overlay.append(node('line',{x1:a.x(rank),x2:a.x(rank),y1:a.t,y2:a.b,class:'cz-cursor'}));
        if(frequency!==null){p.overlay.append(node('circle',{cx:a.x(rank),cy:a.y(frequency),r:3.8,class:'cz-point'}));p.value.textContent=number(frequency);p.value.title=p.data.sortedCounts[rank-1].toLocaleString('en-US')+' / '+p.data.tokenCount.toLocaleString('en-US');}
        else p.value.textContent='—';
      }
      readout.innerHTML=rank===null?`<span class="cz-desktop-hint">${c.hint}</span><span class="cz-mobile-hint">${c.mobile}</span>`:`<strong>r = ${rank.toLocaleString('en-US')}</strong>`;
      clear.hidden=pinned===null;root.dataset.rank=rank??'';
      if(announce&&rank!==null)announcement.textContent=`Rank ${rank}. `+panels.map(p=>p.data.title+': '+p.value.textContent).join('. ');
    }
    function inspect(p,e){
      if(!p.axes)return null;const a=p.axes,rect=p.svg.getBoundingClientRect(),px=(e.clientX-rect.left)*a.w/rect.width,py=(e.clientY-rect.top)*a.h/rect.height;
      if(px<a.l||px>a.r||py<a.t||py>a.b)return null;
      return Math.max(1,Math.min(maxRank,Math.round(10**((px-a.l)/(a.r-a.l)*Math.log10(maxRank)))));
    }
    const reset=()=>{pinned=null;hover=null;announcement.textContent='';update();};
    panels.forEach(p=>{
      p.svg.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;hover=inspect(p,e);update();});
      p.svg.addEventListener('pointerleave',()=>{hover=null;update();});
      p.svg.addEventListener('click',e=>{const rank=inspect(p,e);if(rank===null)return;pinned=pinned===rank?null:rank;hover=null;update(true);});
      p.svg.addEventListener('keydown',e=>{
        if(e.key==='Escape'){e.preventDefault();reset();return;}if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();
        const rank=hover??pinned??100,delta=e.shiftKey?Math.max(1,Math.round(rank*.1)):1;
        pinned=e.key==='Home'?1:e.key==='End'?maxRank:Math.max(1,Math.min(maxRank,rank+(e.key==='ArrowLeft'?-delta:delta)));hover=null;update(true);
      });
    });
    clear.addEventListener('click',reset);
    new ResizeObserver(()=>{const width=host.clientWidth;if(Math.abs(width-lastWidth)<1)return;lastWidth=width;cancelAnimationFrame(frame);frame=requestAnimationFrame(render);}).observe(host);
    root.classList.add('is-ready');render();document.dispatchEvent(new Event('research-figure-ready'));
  }
  document.querySelectorAll('[data-corpus-zipf]').forEach(root=>mount(root).catch(error=>{const p=document.createElement('p');p.className='cz-error';p.textContent=COPY[root.dataset.lang==='zh'?'zh':'en'].error;root.querySelector('.corpus-zipf__mount').replaceChildren(p);console.warn('Corpus frequencies unavailable',error);}));
})();
