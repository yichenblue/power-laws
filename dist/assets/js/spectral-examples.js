/* Paper data, finite-spectrum responses, and their cumulative weighted masses.
   Loss is sampled SGD; normalized single-injection k is never subtracted from R. */
(() => {
  'use strict';
  const NS='http://www.w3.org/2000/svg';
  const C={
    en:{choose:'Choose a construction',width:'Width',standard:'Original axes',semilog:'Show exponential decay',periodic:'Remove the power-law trend',correction:'Show the logarithmic correction',hint:'Hover over a curve to compare the same time. Arrow keys inspect values.',swipe:'Swipe to see all three panels. ',seeds:'SGD · median of',runs:'runs',band:'Shading: middle 50% of runs.',unit:'Each response and its weighted mass share one normalization. Loss uses the experiment’s initial-risk scale.',selected:'Selected construction',loss:'Loss',note:'Memory here is the response to one injection.',corrected:'Right: T R(T). A pure T⁻¹ law would be flat; the logarithmic correction keeps falling.',oscillating:'Right: T⁷⁄⁴ R(T). Persistent oscillations remain after removing the overall power-law trend.',exponential:'Linear time, logarithmic response: exponential decay becomes a straight tail.'},
    zh:{choose:'选择构造',width:'宽度',standard:'恢复原坐标',semilog:'查看指数衰减',periodic:'除去幂律趋势',correction:'查看对数修正',hint:'悬停对照同一时刻的值，也可使用方向键。',swipe:'横向滑动查看三张图。',seeds:'SGD ·',runs:'次运行中位数',band:'阴影：中间 50% 的运行。',unit:'每对响应与 weighted mass 共用一个归一化；loss 沿用实验的初始风险尺度。',selected:'当前构造',loss:'Loss',note:'Memory 指单次注入的响应。',corrected:'右图：T R(T)。纯 T⁻¹ 幂律会成为水平线；对数修正使它继续下降。',oscillating:'右图：T⁷⁄⁴ R(T)。除去整体幂律趋势后，周期起伏仍然存在。',exponential:'时间轴改为线性、纵轴仍取对数，指数衰减的尾部成为直线。'}
  };
  const CASES={
    polynomial_canonical:{en:['Power-law baseline','Power-law spectrum and target give a loss close to T⁻¹⁄² before the finite-width cutoff. Change width to see where the curves separate.'],zh:['幂律基准','谱与目标都呈幂律，loss 在有限宽度截断前接近 T⁻¹⁄²。切换宽度，观察曲线何时开始偏离。'],formula:'λⱼ = j<sup>−0.8</sup> &nbsp; |θⱼ★|² ∝ j<sup>−0.6</sup>',q:[.5,.75,.5]},
    polynomial_sparse_target:{en:['Sparse target','The target is nonzero only at square-numbered coordinates, with compensating weights. Its cumulative mass keeps the baseline power law.'],zh:['稀疏目标','目标仅在平方数编号的方向上非零，并补偿相应权重。累计谱权重仍保留基准幂律。'],formula:'λⱼ = j<sup>−0.8</sup> &nbsp; |θⱼ★|² ∝ j<sup>−0.6</sup>cⱼ &nbsp; c<sub>k²</sub> = 2k−1; cⱼ = 0 otherwise',q:[.5,.75,.5]},
    stretched_exponential:{en:['Stretched spectrum','The spectrum is not a power law. Loss nevertheless follows a power law with a logarithmic correction: T⁻¹(log T)⁻².'],zh:['拉伸指数谱','特征值不呈幂律，但 loss 仍具有带对数修正的幂律形式：T⁻¹(log T)⁻²。'],formula:'λⱼ = e<sup>1−√j</sup> &nbsp; |θⱼ★|² ∝ j<sup>−3/2</sup>',q:[1,2,1]},
    geometric_spectrum:{en:['Geometric spectrum','Widely spaced eigenvalues produce an overall T⁻⁷⁄⁴ decay with repeating variation in log time, rather than a pure-power asymptotic.'],zh:['等比间隔谱','特征值按等比间隔排列，整体衰减约为 T⁻⁷⁄⁴，但叠加随对数时间重复的起伏，不能渐近为常数倍纯幂律。'],formula:'λⱼ = e<sup>−1.4(j−1)</sup> &nbsp; |θⱼ★|² ∝ λⱼ<sup>0.75</sup>',q:[1.75,2,1.75]},
    polynomial_rapid_target:{en:['Rapid target','Forcing falls faster than any power because slow directions carry little target energy. SGD loss still develops a T⁻³⁄⁴ memory tail.'],zh:['快速衰减目标','慢方向上的目标能量很少，使 forcing 比任何幂律都衰减得快；SGD loss 随后仍出现 T⁻³⁄⁴ 的 memory 尾部。'],formula:'λⱼ = j<sup>−0.8</sup> &nbsp; |θⱼ★|² ∝ e<sup>−j</sup>',q:[null,.75,.75]},
    spectral_gap:{en:['Spectral gap','A positive spectral gap removes arbitrarily slow modes. This clean-label, zero-floor example shows exponential loss decay.'],zh:['谱间隙','正特征值与零之间存在间隙，不再有任意缓慢的方向。这个 clean-label、零 loss floor 的例子呈指数衰减。'],formula:'λⱼ = 10<sup>−(j−1)/63</sup>, 1 ≤ j ≤ 64 &nbsp; |θⱼ★|² ∝ j<sup>−1</sup>; λⱼ = |θⱼ★|² = 0, j > 64',q:[null,null,null]}
  };
  const sup=s=>String(s).replace(/[-0-9]/g,x=>({'-':'⁻','0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹'}[x]));
  const powLabel=q=>({'.5':'T⁻¹⁄²','0.5':'T⁻¹⁄²','0.75':'T⁻³⁄⁴','1':'T⁻¹','1.75':'T⁻⁷⁄⁴','2':'T⁻²'}[q]);
  const fmt=v=>{if(v===0)return'0';if(v>=.001&&v<1e4)return Number(v.toPrecision(3)).toString();let p=Math.floor(Math.log10(Math.abs(v)));return Number((v/10**p).toPrecision(3))+'×10'+sup(p);};
  const log=v=>Math.log10(Math.max(1e-300,v));
  const near=(a,t)=>{let l=0,r=a.length-1;while(l<r){let m=(l+r)>>1;if(a[m]<t)l=m+1;else r=m;}return l>0&&Math.abs(log(a[l-1])-log(t))<Math.abs(log(a[l])-log(t))?l-1:l;};
  const before=(a,t)=>{let l=0,r=a.length;while(l<r){const m=(l+r)>>1;if(a[m]<=t)l=m+1;else r=m;}return Math.max(0,l-1);};
  const make=(tag,attrs={},text)=>{let n=document.createElementNS(NS,tag);for(let[k,v]of Object.entries(attrs))n.setAttribute(k,v);if(text!==undefined)n.textContent=text;return n;};
  const extent=(a)=>a.filter(v=>v>0&&Number.isFinite(v));
  let serial=0;
  async function mount(root){
    const lang=root.dataset.lang==='zh'?'zh':'en',c=C[lang],host=root.querySelector('.spectral-examples__interactive'),id='se-'+(++serial);
    const response=await fetch(root.dataset.src);if(!response.ok)throw new Error('Spectral example data unavailable');
    const d=await response.json();let chosen=d.cases[0],variant=chosen.variants.find(v=>v.id===chosen.defaultVariant)||chosen.variants.at(-1),special=false,hover=null,charts=[],frame=0;
    host.innerHTML=`<div class="se-cases" role="group" aria-label="${c.choose}">${d.cases.map(v=>`<button class="se-case" type="button" data-case="${v.id}" aria-pressed="false">${CASES[v.id][lang][0]}</button>`).join('')}</div><div class="se-description" aria-live="polite"></div><div class="se-formula"></div><div class="se-toolbar"><label class="se-width">${c.width}<select aria-label="${c.width}"></select></label><span class="se-parameters"></span><button class="se-view" type="button" aria-pressed="false" hidden></button></div><div class="se-strip"><div class="rt-panels">${['Forcing','Memory','Loss'].map((title,i)=>`<section class="rt-panel"><div class="rt-heading"><h4>${title}</h4></div><svg class="rt-chart" data-panel="${i}" role="img" tabindex="0"></svg><div class="rt-legend">${i<2?`<span class="rt-key ${i?'rt-memory':'rt-forcing'}"><i></i><span>${i?'k(T)':'F(T)'}</span></span><span class="rt-key ${i?'rt-mass-memory':'rt-mass-forcing'}"><i></i><span>ν<sup>${i?'𝓚':'𝓕'}</sup>((0,T<sup>−1</sup>])</span></span>`:'<span class="rt-key rt-loss"><i></i><span class="se-loss-label"></span></span><span class="se-band-label"></span>'}</div></section>`).join('')}</div></div><div class="se-readout" aria-live="polite"></div><div class="se-note"></div>`;
    const svgs=[...host.querySelectorAll('svg')],view=host.querySelector('.se-view'),select=host.querySelector('select'),read=host.querySelector('.se-readout');
    host.hidden=false;root.classList.add('is-ready');
    function reference(i,t){let q=CASES[chosen.id].q[i];if(q===null)return null;if(chosen.id==='stretched_exponential')return t**(-q)*Math.log(Math.max(t,1.001))**(i===1?1:-2);return t**(-q);}
    function axes(svg,i,series){
      const w=Math.max(220,svg.clientWidth),h=250,l=43,r=w-11,top=15,b=h-43;
      const xmin=special&&i===2&&chosen.id!=='spectral_gap'?2:Math.max(.05,variant.time.find(t=>t>0)||.05),xmax=variant.time.at(-1),linearX=special&&chosen.id==='spectral_gap',linearY=special&&i===2&&chosen.id==='geometric_spectrum';
      const vals=extent(series.flatMap(s=>s.time.flatMap((t,j)=>t>=xmin&&t<=xmax?[s.values[j]]:[])));
      let ymin=10**Math.max(-24,Math.floor(log(Math.min(...vals))+1e-10)),ymax=10**Math.ceil(log(Math.max(...vals))-1e-10);
      if(linearY){let a=Math.min(...vals),z=Math.max(...vals),p=(z-a)*.15||z*.1;ymin=Math.max(0,a-p);ymax=z+p;}else if(ymax<=ymin)ymax=ymin*10;
      const x=t=>l+(r-l)*(linearX?(t-xmin)/(xmax-xmin):(log(t)-log(xmin))/(log(xmax)-log(xmin))),y=v=>b-(b-top)*(linearY?(v-ymin)/(ymax-ymin):(log(v)-log(ymin))/(log(ymax)-log(ymin)));
      svg.replaceChildren();svg.setAttribute('viewBox',`0 0 ${w} ${h}`);svg.setAttribute('aria-label',`${CASES[chosen.id][lang][0]}: ${['Forcing','Memory','Loss'][i]}. ${c.hint}`);
      const clipId=id+'-clip-'+i,defs=make('defs'),clip=make('clipPath',{id:clipId});clip.append(make('rect',{x:l,y:top,width:r-l,height:b-top}));defs.append(clip);svg.append(defs);
      const ticks=[];if(linearY){for(let j=0;j<4;j++)ticks.push(ymin+(ymax-ymin)*j/3);}else{const lo=Math.round(log(ymin)),hi=Math.round(log(ymax)),step=Math.max(1,Math.ceil((hi-lo)/4));for(let p=hi;p>=lo;p-=step)ticks.push(10**p);}
      ticks.forEach(v=>{svg.append(make('line',{x1:l,x2:r,y1:y(v),y2:y(v),class:'rt-grid'}),make('text',{x:l-7,y:y(v)+4,'text-anchor':'end'},linearY?Number(v.toPrecision(2)).toString():v===1?'1':'10'+sup(Math.round(log(v)))));});
      svg.append(make('line',{x1:l,x2:r,y1:b,y2:b,class:'rt-axis'}));
      const xt=[];if(linearX){for(let j=0;j<4;j++)xt.push(xmin+(xmax-xmin)*j/3);}else{const lo=Math.ceil(log(xmin)),hi=Math.floor(log(xmax)),step=Math.max(1,Math.ceil((hi-lo)/4));for(let p=lo;p<=hi;p+=step)xt.push(10**p);}
      xt.forEach(t=>svg.append(make('line',{x1:x(t),x2:x(t),y1:b,y2:b+4,class:'rt-axis'}),make('text',{x:x(t),y:b+20,'text-anchor':'middle'},linearX?Math.round(t).toString():t===1?'1':'10'+sup(Math.round(log(t))))));
      svg.append(make('text',{x:r,y:h-5,'text-anchor':'end'},'T = ηt'));
      let plot=make('g',{'clip-path':`url(#${clipId})`}),cursor=make('g',{'clip-path':`url(#${clipId})`});svg.append(plot,cursor);
      return{svg,i,w,h,l,r,top,b,xmin,xmax,ymin,ymax,linearX,linearY,x,y,plot,cursor,series};
    }
    function path(a,time,values,step=false){let p='',active=false;for(let j=0;j<time.length;j++){let t=time[j],v=values[j];if(t<a.xmin||t>a.xmax||!Number.isFinite(v)){active=false;continue;}let x=a.x(t),y=a.y(Math.max(v,a.ymin*1e-4));if(!active){p+=`M${x},${y}`;active=true;}else p+=step?`H${x}V${y}`:`L${x},${y}`;}return p;}
    function render(){
      const info=CASES[chosen.id];host.querySelectorAll('[data-case]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.case===chosen.id)));
      host.querySelector('.se-description').textContent=info[lang][1];host.querySelector('.se-formula').innerHTML=info.formula.replace('otherwise',lang==='zh'?'（其他方向）':'otherwise');
      host.querySelector('.se-parameters').textContent=`η = ${variant.eta} · B = ${variant.batch}${chosen.variants.length===1?' · d = '+variant.width.toLocaleString():''}`;
      host.querySelector('.se-loss-label').textContent=`${c.seeds} ${variant.seedCount} ${c.runs}`;
      host.querySelector('.se-band-label').textContent=c.band;
      view.hidden=!['spectral_gap','geometric_spectrum','stretched_exponential'].includes(chosen.id);
      view.textContent=special?c.standard:chosen.id==='spectral_gap'?c.semilog:chosen.id==='geometric_spectrum'?c.periodic:c.correction;view.setAttribute('aria-pressed',String(special));
      const q=info.q[2],factor=t=>special&&chosen.id!=='spectral_gap'?t**q:1;
      const loss=variant.loss,comp=loss.median.map((v,j)=>v*factor(loss.time[j]));
      const sets=[[{time:variant.massTime,values:variant.massForcing,cls:'se-mass-forcing',step:true},{time:variant.time,values:variant.forcing,cls:'rt-forcing'}],[{time:variant.massTime,values:variant.massKernel,cls:'se-mass-memory',step:true},{time:variant.time,values:variant.kernel,cls:'rt-memory'}],[{time:loss.time,values:comp,cls:'rt-loss'}]];
      charts=svgs.map((s,i)=>axes(s,i,sets[i]));
      charts.forEach((a,i)=>{
        if(i===2){let up=loss.q75.map((v,j)=>v*factor(loss.time[j])),down=loss.q25.map((v,j)=>v*factor(loss.time[j])),ind=loss.time.map((t,j)=>({t,j})).filter(v=>v.t>=a.xmin&&v.t<=a.xmax&&down[v.j]>0);if(ind.length){let points=ind.map(v=>`${a.x(v.t)},${a.y(up[v.j])}`).concat(ind.slice().reverse().map(v=>`${a.x(v.t)},${a.y(down[v.j])}`));a.plot.append(make('path',{d:'M'+points.join('L')+'Z',class:'se-band'}));}}
        for(const s of sets[i])a.plot.append(make('path',{d:path(a,s.time,s.values,s.step),class:'rt-line '+s.cls}));
        if(i===2){let last=-Infinity;loss.time.forEach((t,j)=>{let x=a.x(t),y=a.y(comp[j]);if(t>=a.xmin&&t<=a.xmax&&x-last>28&&y>=a.top&&y<=a.b){a.plot.append(make('circle',{cx:x,cy:y,r:1.6,class:'rt-observed'}));last=x;}});}
        if(info.q[i]!==null){
          if(special&&i===2&&chosen.id==='geometric_spectrum'){
            const tail=comp.filter((v,j)=>loss.time[j]>10),v=tail.reduce((x,y)=>x+y,0)/tail.length;
            a.plot.append(make('path',{d:`M${a.l},${a.y(v)}H${a.r}`,class:'rt-guide'}));a.svg.append(make('text',{x:a.l+5,y:a.top+14,class:'se-reference'},'T⁷⁄⁴ R(T)'));
          }else{
            const base=sets[i].at(-1),start=Math.max(chosen.id==='stretched_exponential'?100:4,a.xmax/50),end=Math.min(a.xmax*.8,start*8),anchor=Math.sqrt(start*end),j=near(base.time,anchor),amp=base.values[j]*2/reference(i,base.time[j])/(i===2?factor(base.time[j]):1);
            const ts=Array.from({length:50},(_,j)=>start*(end/start)**(j/49)),ys=ts.map(t=>amp*reference(i,t)*(i===2?factor(t):1));
            a.plot.append(make('path',{d:path(a,ts,ys),class:'rt-guide'}));
            let label=chosen.id==='stretched_exponential'?(i===1?'T⁻² log T':special&&i===2?'(log T)⁻²':'T⁻¹(log T)⁻²'):powLabel(info.q[i]);
            let lx=a.x(Math.sqrt(start*end)),ly=a.y(amp*reference(i,Math.sqrt(start*end))*(i===2?factor(Math.sqrt(start*end)):1))-11;
            a.svg.append(make('text',{x:Math.min(a.r-3,Math.max(a.l+65,lx+35)),y:Math.max(a.top+14,Math.min(a.b-12,ly)),'text-anchor':'end',class:'se-reference'},label));
          }
        }
      });
      host.querySelector('.se-note').textContent=special?(chosen.id==='spectral_gap'?c.exponential:chosen.id==='geometric_spectrum'?c.oscillating:c.corrected):c.note;
      root.dataset.case=chosen.id;root.dataset.variant=variant.id;root.dataset.view=special?'diagnostic':'original';renderHover();
    }
    function renderHover(){
      for(let a of charts){a.cursor.replaceChildren();if(hover===null||hover<a.xmin||hover>a.xmax)continue;let x=a.x(hover);a.cursor.append(make('line',{x1:x,x2:x,y1:a.top,y2:a.b,class:'rt-cursor'}));for(let s of a.series){let j=s.step?before(s.time,hover):near(s.time,hover),v=s.values[j];if(v>=a.ymin&&v<=a.ymax)a.cursor.append(make('circle',{cx:x,cy:a.y(v),r:3.3,class:'se-marker'}));}}
      if(hover===null){read.textContent=(host.querySelector('.se-strip').scrollWidth>host.querySelector('.se-strip').clientWidth+1?c.swipe:'')+c.hint;return;}
      const j=near(variant.time,hover),r=near(variant.loss.time,hover),m=before(variant.massTime,hover);
      read.innerHTML=`<span><strong>T ${fmt(hover)}</strong></span><span>F ${fmt(variant.forcing[j])} · ν<sup>𝓕</sup> ${fmt(variant.massForcing[m])}</span><span>k ${fmt(variant.kernel[j])} · ν<sup>𝓚</sup> ${fmt(variant.massKernel[m])}</span><span>R ${fmt(variant.loss.median[r])}</span>`;
    }
    function variants(){select.replaceChildren();for(let v of chosen.variants){let o=document.createElement('option');o.value=v.id;o.textContent=v.width.toLocaleString();o.selected=v.id===variant.id;select.append(o);}host.querySelector('.se-width').hidden=chosen.variants.length<2;}
    host.querySelectorAll('[data-case]').forEach(b=>b.addEventListener('click',()=>{chosen=d.cases.find(v=>v.id===b.dataset.case);variant=chosen.variants.find(v=>v.id===chosen.defaultVariant)||chosen.variants.at(-1);special=false;hover=null;variants();render();}));
    select.addEventListener('change',()=>{variant=chosen.variants.find(v=>v.id===select.value);hover=null;render();});
    view.addEventListener('click',()=>{special=!special;hover=null;render();});
    svgs.forEach((svg,i)=>{
      function point(e){let a=charts[i],box=svg.getBoundingClientRect(),x=(e.clientX-box.left)*a.w/box.width;if(x<a.l||x>a.r){hover=null;renderHover();return;}let t=a.linearX?a.xmin+(x-a.l)/(a.r-a.l)*(a.xmax-a.xmin):10**(log(a.xmin)+(x-a.l)/(a.r-a.l)*(log(a.xmax)-log(a.xmin)));hover=variant.time[near(variant.time,t)];renderHover();}
      svg.addEventListener('pointermove',point);svg.addEventListener('pointerdown',point);svg.addEventListener('pointerleave',()=>{hover=null;renderHover();});svg.addEventListener('blur',()=>{hover=null;renderHover();});
      svg.addEventListener('keydown',e=>{if(e.key==='Escape'){hover=null;renderHover();return;}if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();let a=charts[i],min=near(variant.time,a.xmin),j=hover===null?min:near(variant.time,hover);j=e.key==='Home'?min:e.key==='End'?variant.time.length-1:Math.max(min,Math.min(variant.time.length-1,j+(e.key==='ArrowRight'?1:-1)));hover=variant.time[j];renderHover();});
    });
    new ResizeObserver(()=>{if(frame)cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{frame=0;if(root.clientWidth)render();});}).observe(root);
    variants();render();document.dispatchEvent(new Event('research-figure-ready'));
  }
  document.querySelectorAll('[data-spectral-examples]').forEach(root=>{
    let started=false;const details=root.closest('details');
    const start=()=>{if(started||details&&!details.open)return;started=true;mount(root).catch(error=>{console.error(error);started=false;root.classList.remove('is-ready');root.querySelector('.spectral-examples__interactive').hidden=true;});};
    if(details)details.addEventListener('toggle',start);start();
  });
})();
