/* Paper data, finite-spectrum responses, and their cumulative weighted masses.
   Loss is sampled SGD; normalized single-injection k is never subtracted from R. */
(() => {
  'use strict';
  const NS='http://www.w3.org/2000/svg';
  const C={
    en:{choose:'Choose a construction',hint:'Hover over a curve to compare the same time. Arrow keys inspect values.',swipe:'Swipe to see all three panels. ',seeds:'SGD · median of',runs:'runs',band:'Shading: middle 50% of runs.',note:'Memory here is the response to one injection.',dataSpectrum:'Data spectrum',targetSpectrum:'Target energy',mode:'Mode j',spectrumNote:'First 128 modes; each spectrum is normalized at j = 1. Log–log axes.',zeroNote:'Zeros are shown separately.',spectrumAria:'Use arrow keys to inspect the same mode in both spectra.'},
    zh:{choose:'选择构造',hint:'悬停对照同一时刻的值，也可使用方向键。',swipe:'横向滑动查看三张图。',seeds:'SGD ·',runs:'次运行中位数',band:'阴影：中间 50% 的运行。',note:'Memory 指单次注入的响应。',dataSpectrum:'数据谱',targetSpectrum:'目标能量',mode:'方向 j',spectrumNote:'前 128 个方向，首项归一为 1；双对数坐标。',zeroNote:'零值单独标出。',spectrumAria:'可用方向键对照两张谱图中的同一方向。'}
  };
  const CASES={
    polynomial_canonical:{en:['Power-law baseline',String.raw`Power-law spectrum and target give a loss close to \(T^{-1/2}\) before the finite-width cutoff.`],zh:['幂律基准',String.raw`谱与目标都呈幂律，loss 在有限宽度截断前接近 \(T^{-1/2}\)。`],formula:String.raw`\(\lambda_j=j^{-0.8}\), \(\lvert\theta_j^\star\rvert^2\propto j^{-0.6}\)`,q:[.5,.75,.5]},
    polynomial_sparse_target:{en:['Sparse target','The target is nonzero only at square-numbered coordinates, with compensating weights. Its cumulative mass keeps the baseline power law.'],zh:['稀疏目标','目标仅在平方数编号的方向上非零，并补偿相应权重。累计谱权重仍保留基准幂律。'],formula:String.raw`\(\lambda_j=j^{-0.8}\), \(\lvert\theta_j^\star\rvert^2\propto j^{-0.6}c_j\), \(c_{k^2}=2k-1\), \(c_j=0\) otherwise`,q:[.5,.75,.5]},
    stretched_exponential:{en:['Stretched-exponential spectrum',String.raw`The spectrum is not a power law. Loss nevertheless follows a power law with a logarithmic correction: \(T^{-1}(\log T)^{-2}\).`],zh:['拉伸指数谱',String.raw`特征值不呈幂律，但 loss 仍具有带对数修正的幂律形式：\(T^{-1}(\log T)^{-2}\)。`],formula:String.raw`\(\lambda_j=e^{1-\sqrt{j}}\), \(\lvert\theta_j^\star\rvert^2\propto j^{-3/2}\)`,q:[1,2,1]},
    geometric_spectrum:{en:['Geometric spectrum',String.raw`Geometrically spaced eigenvalues produce an overall \(T^{-7/4}\) decay with repeating variation in log time, rather than a pure-power asymptotic.`],zh:['等比间隔谱',String.raw`特征值按等比间隔排列，整体衰减约为 \(T^{-7/4}\)，但叠加随对数时间重复的起伏，不能渐近为常数倍纯幂律。`],formula:String.raw`\(\lambda_j=e^{-1.4(j-1)}\), \(\lvert\theta_j^\star\rvert^2\propto\lambda_j^{0.75}\)`,q:[1.75,2,1.75]},
    polynomial_rapid_target:{en:['Rapidly decaying target',String.raw`Forcing falls faster than any power because slow directions carry little target energy. SGD loss still develops a \(T^{-3/4}\) memory tail.`],zh:['快速衰减目标',String.raw`慢方向上的目标能量很少，使 forcing 比任何幂律都衰减得快；SGD loss 随后仍出现 \(T^{-3/4}\) 的 memory 尾部。`],formula:String.raw`\(\lambda_j=j^{-0.8}\), \(\lvert\theta_j^\star\rvert^2\propto e^{-j}\)`,q:[null,.75,.75]},
    spectral_gap:{en:['Spectral gap','A positive spectral gap removes arbitrarily slow modes. This clean-label, zero-floor example shows exponential loss decay.'],zh:['谱间隙','正特征值与零之间存在间隙，不再有任意缓慢的方向。这个 clean-label、零 loss floor 的例子呈指数衰减。'],formula:String.raw`\(\lambda_j=10^{-(j-1)/63}\), \(\lvert\theta_j^\star\rvert^2\propto j^{-1}\) \((1\le j\le64)\); \(\lambda_j=\lvert\theta_j^\star\rvert^2=0\) \((j>64)\)`,q:[null,null,null]}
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
    const d=await response.json();let chosen=d.cases[0],variant=chosen.variants.find(v=>v.id===chosen.defaultVariant)||chosen.variants.at(-1),hover=null,charts=[],spectrumHover=null,spectrumCharts=[],frame=0;
    host.innerHTML=String.raw`<div class="se-selection">
      <span class="se-selection-label" id="${id}-choose">${c.choose}</span>
      <div class="se-cases figure-options" role="group" aria-labelledby="${id}-choose">${d.cases.map(v=>`<button class="se-case figure-option" type="button" data-case="${v.id}" aria-pressed="false">${CASES[v.id][lang][0]}</button>`).join('')}</div>
      <div class="se-description" aria-live="polite">${d.cases.map(v=>`<div data-case-copy="${v.id}"${chosen.id===v.id?'':' hidden'}>${CASES[v.id][lang][1]}</div>`).join('')}</div>
      <div class="se-config">
        <div class="se-formula">${d.cases.map(v=>`<span data-case-copy="${v.id}"${chosen.id===v.id?'':' hidden'}>${CASES[v.id].formula.replace('otherwise',lang==='zh'?'（其他方向）':'otherwise')}</span>`).join('')}</div>
        <div class="se-parameters">\(\eta=\) <data data-number="eta"></data> · \(B=\) <data data-number="batch"></data> · \(d=\) <data data-number="width"></data></div>
      </div>
    </div>
    <div class="se-spectra">${[c.dataSpectrum,c.targetSpectrum].map((title,i)=>`<section class="se-spectrum-panel"><div class="se-spectrum-heading"><h4>${title}</h4><span class="${i?'rt-forcing':'rt-memory'}">${i?String.raw`\(\lvert\theta_j^\star\rvert^2\)`:String.raw`\(\lambda_j\)`}</span></div><svg class="rt-chart se-spectrum-chart" data-spectrum="${i}" role="img" tabindex="0"></svg></section>`).join('')}</div>
    <div class="se-spectrum-readout" aria-live="polite">
      <div data-mode-hint>${c.spectrumNote.replace('j = 1',String.raw`\(j=1\)`)} <span data-zero-note>${c.zeroNote}</span></div>
      <div data-mode-values hidden>
        <span>\(j=\) <strong data-number="mode"></strong></span>
        <span class="rt-memory">\(\lambda_j/\lambda_1=\) <strong data-number="eigenvalue"></strong></span>
        <span class="rt-forcing">\(\lvert\theta_j^\star\rvert^2/\lvert\theta_1^\star\rvert^2=\) <strong data-number="energy"></strong></span>
      </div>
    </div>
    <div class="se-strip"><div class="rt-panels">${['Forcing','Memory','Loss'].map((title,i)=>`<section class="rt-panel"><div class="rt-heading"><h4>${title}</h4></div><svg class="rt-chart" data-panel="${i}" role="img" tabindex="0"></svg><div class="rt-legend">${i<2?`<span class="rt-key ${i?'rt-memory':'rt-forcing'}"><i></i><span>${i?String.raw`\(k(T)\)`:String.raw`\(F(T)\)`}</span></span><span class="rt-key ${i?'rt-mass-memory':'rt-mass-forcing'}"><i></i><span>${String.raw`\(\nu^{\mathcal ${i?'K':'F'}}((0,T^{-1}])\)`}</span></span>`:'<span class="rt-key rt-loss"><i></i><span class="se-loss-label"></span></span><span class="se-band-label"></span>'}</div></section>`).join('')}</div></div>
    <div class="se-footnotes">
      <div class="se-readout" aria-live="polite">
        <div data-curve-hint></div>
        <div data-curve-values hidden>
          <span><strong>\(T\) <data data-number="time"></data></strong></span>
          <span>\(F\) <data data-number="forcing"></data> · \(\nu^{\mathcal F}\) <data data-number="massF"></data></span>
          <span>\(k\) <data data-number="kernel"></data> · \(\nu^{\mathcal K}\) <data data-number="massK"></data></span>
          <span>\(R\) <data data-number="loss"></data></span>
        </div>
      </div>
      <div class="se-note">${c.note}</div>
    </div>`;
    // Each TeX label stays mounted. Inspection and resizing only change the numeric text.
    const numbers=Object.fromEntries([...host.querySelectorAll('[data-number]')].map(node=>[node.dataset.number,node]));
    const modeHint=host.querySelector('[data-mode-hint]'),modeValues=host.querySelector('[data-mode-values]');
    const curveHint=host.querySelector('[data-curve-hint]'),curveValues=host.querySelector('[data-curve-values]');
    const svgs=[...host.querySelectorAll('.se-strip svg')],spectrumSvgs=[...host.querySelectorAll('.se-spectrum-chart')];
    host.hidden=false;root.classList.add('is-ready');
    // Plot literal construction coordinates, separately from cumulative spectral mass.
    function renderSpectra(){
      const data=chosen.spectrum,modes=data.mode,zerosPresent=data.targetEnergy.includes(0)||data.eigenvalue.includes(0);
      host.querySelector('[data-zero-note]').hidden=!zerosPresent;
      spectrumCharts=spectrumSvgs.map((svg,i)=>{
        const values=i?data.targetEnergy:data.eigenvalue,positive=values.filter(v=>v>0),hasZeros=values.includes(0);
        const w=Math.max(240,svg.clientWidth),h=188,l=44,r=w-10,top=14,b=hasZeros?132:150,zeroY=151,axisY=158;
        const minimum=Math.min(...positive),maximum=Math.max(...positive),lo=Math.min(-1,Math.floor(log(minimum)+1e-10));
        const step=Math.max(1,lo< -12?Math.ceil(-lo/15)*5:Math.ceil(-lo/3)),floor=Math.floor(lo/step)*step,ymin=10**floor,ymax=maximum>1+1e-10?2:1;
        const xMin=log(modes[0]),xSpan=log(modes.at(-1))-xMin;
        const x=j=>l+(r-l)*(log(j)-xMin)/xSpan,y=v=>v===0?zeroY:b-(b-top)*(log(v)-log(ymin))/(log(ymax)-log(ymin));
        svg.replaceChildren();svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
        svg.setAttribute('aria-label',`${i?c.targetSpectrum:c.dataSpectrum}: ${c.spectrumNote} ${hasZeros?c.zeroNote:''} ${c.spectrumAria}`);
        const clipId=id+'-spectrum-'+i,defs=make('defs'),clip=make('clipPath',{id:clipId});clip.append(make('rect',{x:l-3,y:top-4,width:r-l+6,height:axisY-top+4}));defs.append(clip);svg.append(defs);
        const ticks=[];for(let p=0;p>=floor;p-=step)ticks.push(10**p);if(ymax>1)ticks.unshift(ymax);
        ticks.forEach(v=>svg.append(make('line',{x1:l,x2:r,y1:y(v),y2:y(v),class:'rt-grid'}),make('text',{x:l-7,y:y(v)+4,'text-anchor':'end'},v===1?'1':v===2?'2':'10'+sup(Math.round(log(v))))));
        if(hasZeros){
          svg.append(make('line',{x1:l,x2:r,y1:zeroY,y2:zeroY,class:'se-zero-axis'}),make('text',{x:l-7,y:zeroY+4,'text-anchor':'end'},'0'));
          svg.append(make('path',{d:`M${l-3},${b+5}l6,3M${l-3},${b+9}l6,3`,class:'rt-axis'}));
        }
        svg.append(make('line',{x1:l,x2:r,y1:axisY,y2:axisY,class:'rt-axis'}));
        for(const j of [2,5,20,50])svg.append(make('line',{x1:x(j),x2:x(j),y1:axisY,y2:axisY+3,class:'rt-axis'}));
        for(const j of [1,10,100])svg.append(make('line',{x1:x(j),x2:x(j),y1:axisY,y2:axisY+5,class:'rt-axis'}),make('text',{x:x(j),y:axisY+18,'text-anchor':j===1?'start':'middle'},String(j)));
        svg.append(make('text',{x:r,y:10,'text-anchor':'end',class:'se-mode-label'},c.mode));
        const plot=make('g',{'clip-path':`url(#${clipId})`}),cursor=make('g'),color=i?'rt-forcing':'rt-memory';svg.append(plot,cursor);
        const sparse=i===1&&chosen.id==='polynomial_sparse_target';
        if(sparse){
          values.forEach((v,j)=>{if(v>0)plot.append(make('line',{x1:x(modes[j]),x2:x(modes[j]),y1:zeroY,y2:y(v),class:'se-spectrum-stem '+color}));});
        }else{
          let p='',active=false;values.forEach((v,j)=>{if(v===0){active=false;return;}p+=(active?'L':'M')+x(modes[j])+','+y(v);active=true;});
          plot.append(make('path',{d:p,class:'rt-line se-spectrum-line '+color}));
        }
        values.forEach((v,j)=>plot.append(make('circle',{cx:x(modes[j]),cy:y(v),r:v===0?1.1:sparse?2.8:1.15,class:(v===0?'se-spectrum-zero':'se-spectrum-dot '+color)})));
        if(data.inactiveAfter){
          const k=data.inactiveAfter;plot.append(make('line',{x1:x(k+.5),x2:x(k+.5),y1:top,y2:zeroY,class:'rt-cursor'}));
          svg.append(make('text',{x:x(k)-7,y:top+13,'text-anchor':'end',class:'se-gap-label'},'j > '+k+': 0'));
        }
        return{svg,values,modes,w,l,r,top,b,x,y,xMin,xSpan,cursor,color};
      });
      renderSpectrumHover();
    }
    function renderSpectrumHover(){
      for(const a of spectrumCharts){
        a.cursor.replaceChildren();if(spectrumHover===null)continue;
        const j=spectrumHover,x=a.x(a.modes[j]),y=a.y(a.values[j]);
        a.cursor.append(make('line',{x1:x,x2:x,y1:a.top,y2:158,class:'rt-cursor'}),make('circle',{cx:x,cy:y,r:4,class:'rt-point '+a.color}));
      }
      modeHint.hidden=spectrumHover!==null;
      modeValues.hidden=spectrumHover===null;
      if(spectrumHover===null)return;
      const data=chosen.spectrum,j=spectrumHover;
      numbers.mode.textContent=data.mode[j];
      numbers.eigenvalue.textContent=fmt(data.eigenvalue[j]);
      numbers.energy.textContent=fmt(data.targetEnergy[j]);
    }
    function reference(i,t){let q=CASES[chosen.id].q[i];if(q===null)return null;if(chosen.id==='stretched_exponential')return t**(-q)*Math.log(Math.max(t,1.001))**(i===1?1:-2);return t**(-q);}
    function axes(svg,i,series){
      const w=Math.max(220,svg.clientWidth),h=250,l=43,r=w-11,top=15,b=h-43;
      const xmin=Math.max(.05,variant.time.find(t=>t>0)||.05),xmax=variant.time.at(-1);
      const vals=extent(series.flatMap(s=>s.time.flatMap((t,j)=>t>=xmin&&t<=xmax?[s.values[j]]:[])));
      let ymin=10**Math.max(-24,Math.floor(log(Math.min(...vals))+1e-10)),ymax=10**Math.ceil(log(Math.max(...vals))-1e-10);
      if(ymax<=ymin)ymax=ymin*10;
      const x=t=>l+(r-l)*((log(t)-log(xmin))/(log(xmax)-log(xmin))),y=v=>b-(b-top)*((log(v)-log(ymin))/(log(ymax)-log(ymin)));
      svg.replaceChildren();svg.setAttribute('viewBox',`0 0 ${w} ${h}`);svg.setAttribute('aria-label',`${CASES[chosen.id][lang][0]}: ${['Forcing','Memory','Loss'][i]}. ${c.hint}`);
      const clipId=id+'-clip-'+i,defs=make('defs'),clip=make('clipPath',{id:clipId});clip.append(make('rect',{x:l,y:top,width:r-l,height:b-top}));defs.append(clip);svg.append(defs);
      const ticks=[];{const lo=Math.round(log(ymin)),hi=Math.round(log(ymax)),step=Math.max(1,Math.ceil((hi-lo)/4));for(let p=hi;p>=lo;p-=step)ticks.push(10**p);}
      ticks.forEach(v=>{svg.append(make('line',{x1:l,x2:r,y1:y(v),y2:y(v),class:'rt-grid'}),make('text',{x:l-7,y:y(v)+4,'text-anchor':'end'},v===1?'1':'10'+sup(Math.round(log(v)))));});
      svg.append(make('line',{x1:l,x2:r,y1:b,y2:b,class:'rt-axis'}));
      const xt=[];{const lo=Math.ceil(log(xmin)),hi=Math.floor(log(xmax)),step=Math.max(1,Math.ceil((hi-lo)/4));for(let p=lo;p<=hi;p+=step)xt.push(10**p);}
      xt.forEach(t=>svg.append(make('line',{x1:x(t),x2:x(t),y1:b,y2:b+4,class:'rt-axis'}),make('text',{x:x(t),y:b+20,'text-anchor':'middle'},t===1?'1':'10'+sup(Math.round(log(t))))));
      svg.append(make('text',{x:r,y:h-5,'text-anchor':'end'},'T = ηt'));
      let plot=make('g',{'clip-path':`url(#${clipId})`}),cursor=make('g',{'clip-path':`url(#${clipId})`});svg.append(plot,cursor);
      return{svg,i,w,h,l,r,top,b,xmin,xmax,ymin,ymax,x,y,plot,cursor,series};
    }
    function path(a,time,values,step=false){let p='',active=false;for(let j=0;j<time.length;j++){let t=time[j],v=values[j];if(t<a.xmin||t>a.xmax||!Number.isFinite(v)){active=false;continue;}let x=a.x(t),y=a.y(Math.max(v,a.ymin*1e-4));if(!active){p+=`M${x},${y}`;active=true;}else p+=step?`H${x}V${y}`:`L${x},${y}`;}return p;}
    function render(){
      const info=CASES[chosen.id];host.querySelectorAll('[data-case]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.case===chosen.id)));
      host.querySelectorAll('[data-case-copy]').forEach(node=>{node.hidden=node.dataset.caseCopy!==chosen.id;});
      numbers.eta.textContent=variant.eta;
      numbers.batch.textContent=variant.batch;
      numbers.width.textContent=variant.width.toLocaleString();
      const strip=host.querySelector('.se-strip');
      curveHint.textContent=(strip.scrollWidth>strip.clientWidth+1?c.swipe:'')+c.hint;
      host.querySelector('.se-loss-label').textContent=`${c.seeds} ${variant.seedCount} ${c.runs}`;
      host.querySelector('.se-band-label').textContent=c.band;
      renderSpectra();
      const loss=variant.loss;
      const sets=[[{time:variant.massTime,values:variant.massForcing,cls:'se-mass-forcing',step:true},{time:variant.time,values:variant.forcing,cls:'rt-forcing'}],[{time:variant.massTime,values:variant.massKernel,cls:'se-mass-memory',step:true},{time:variant.time,values:variant.kernel,cls:'rt-memory'}],[{time:loss.time,values:loss.median,cls:'rt-loss'}]];
      charts=svgs.map((s,i)=>axes(s,i,sets[i]));
      charts.forEach((a,i)=>{
        if(i===2){let up=loss.q75,down=loss.q25,ind=loss.time.map((t,j)=>({t,j})).filter(v=>v.t>=a.xmin&&v.t<=a.xmax&&down[v.j]>0);if(ind.length){let points=ind.map(v=>`${a.x(v.t)},${a.y(up[v.j])}`).concat(ind.slice().reverse().map(v=>`${a.x(v.t)},${a.y(down[v.j])}`));a.plot.append(make('path',{d:'M'+points.join('L')+'Z',class:'se-band'}));}}
        for(const s of sets[i])a.plot.append(make('path',{d:path(a,s.time,s.values,s.step),class:'rt-line '+s.cls}));
        if(i===2){let last=-Infinity;loss.time.forEach((t,j)=>{let x=a.x(t),y=a.y(loss.median[j]);if(t>=a.xmin&&t<=a.xmax&&x-last>28&&y>=a.top&&y<=a.b){a.plot.append(make('circle',{cx:x,cy:y,r:1.6,class:'rt-observed'}));last=x;}});}
        if(info.q[i]!==null){
            const base=sets[i].at(-1),start=Math.max(chosen.id==='stretched_exponential'?100:4,a.xmax/50),end=Math.min(a.xmax*.8,start*8),anchor=Math.sqrt(start*end),j=near(base.time,anchor),amp=base.values[j]*2/reference(i,base.time[j]);
            const ts=Array.from({length:50},(_,j)=>start*(end/start)**(j/49)),ys=ts.map(t=>amp*reference(i,t));
            a.plot.append(make('path',{d:path(a,ts,ys),class:'rt-guide'}));
            let label=chosen.id==='stretched_exponential'?(i===1?'T⁻² log T':'T⁻¹(log T)⁻²'):powLabel(info.q[i]);
            let lx=a.x(Math.sqrt(start*end)),ly=a.y(amp*reference(i,Math.sqrt(start*end)))-11;
            a.svg.append(make('text',{x:Math.min(a.r-3,Math.max(a.l+65,lx+35)),y:Math.max(a.top+14,Math.min(a.b-12,ly)),'text-anchor':'end',class:'se-reference'},label));
        }
      });
      root.dataset.case=chosen.id;root.dataset.variant=variant.id;root.dataset.view='original';renderHover();
    }
    function renderHover(){
      for(let a of charts){a.cursor.replaceChildren();if(hover===null||hover<a.xmin||hover>a.xmax)continue;let x=a.x(hover);a.cursor.append(make('line',{x1:x,x2:x,y1:a.top,y2:a.b,class:'rt-cursor'}));for(let s of a.series){let j=s.step?before(s.time,hover):near(s.time,hover),v=s.values[j];if(v>=a.ymin&&v<=a.ymax)a.cursor.append(make('circle',{cx:x,cy:a.y(v),r:3.3,class:'se-marker'}));}}
      curveHint.hidden=hover!==null;
      curveValues.hidden=hover===null;
      if(hover===null)return;
      const j=near(variant.time,hover),r=near(variant.loss.time,hover),m=before(variant.massTime,hover);
      numbers.time.textContent=fmt(hover);
      numbers.forcing.textContent=fmt(variant.forcing[j]);
      numbers.massF.textContent=fmt(variant.massForcing[m]);
      numbers.kernel.textContent=fmt(variant.kernel[j]);
      numbers.massK.textContent=fmt(variant.massKernel[m]);
      numbers.loss.textContent=fmt(variant.loss.median[r]);
    }
    host.querySelectorAll('[data-case]').forEach(b=>b.addEventListener('click',()=>{chosen=d.cases.find(v=>v.id===b.dataset.case);variant=chosen.variants.find(v=>v.id===chosen.defaultVariant)||chosen.variants.at(-1);hover=null;spectrumHover=null;render();}));
    svgs.forEach((svg,i)=>{
      function point(e){let a=charts[i],box=svg.getBoundingClientRect(),x=(e.clientX-box.left)*a.w/box.width;if(x<a.l||x>a.r){hover=null;renderHover();return;}let t=10**(log(a.xmin)+(x-a.l)/(a.r-a.l)*(log(a.xmax)-log(a.xmin)));hover=variant.time[near(variant.time,t)];renderHover();}
      svg.addEventListener('pointermove',point);svg.addEventListener('pointerdown',point);svg.addEventListener('pointerleave',()=>{hover=null;renderHover();});svg.addEventListener('blur',()=>{hover=null;renderHover();});
      svg.addEventListener('keydown',e=>{if(e.key==='Escape'){hover=null;renderHover();return;}if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();let a=charts[i],min=near(variant.time,a.xmin),j=hover===null?min:near(variant.time,hover);j=e.key==='Home'?min:e.key==='End'?variant.time.length-1:Math.max(min,Math.min(variant.time.length-1,j+(e.key==='ArrowRight'?1:-1)));hover=variant.time[j];renderHover();});
    });
    spectrumSvgs.forEach((svg,i)=>{
      function inspect(e){const a=spectrumCharts[i],rect=svg.getBoundingClientRect(),px=(e.clientX-rect.left)*a.w/rect.width;spectrumHover=px<a.l||px>a.r?null:near(a.modes,10**(a.xMin+(px-a.l)/(a.r-a.l)*a.xSpan));renderSpectrumHover();}
      svg.addEventListener('pointermove',inspect);svg.addEventListener('pointerdown',inspect);
      for(const event of ['pointerleave','blur'])svg.addEventListener(event,()=>{spectrumHover=null;renderSpectrumHover();});
      svg.addEventListener('keydown',e=>{if(e.key==='Escape'){spectrumHover=null;renderSpectrumHover();return;}if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const last=chosen.spectrum.mode.length-1;spectrumHover=e.key==='Home'?0:e.key==='End'?last:Math.max(0,Math.min(last,(spectrumHover??0)+(e.key==='ArrowRight'?1:-1)));renderSpectrumHover();});
    });
    new ResizeObserver(()=>{if(frame)cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{frame=0;if(root.clientWidth)render();});}).observe(root);
    render();
    host.setAttribute('data-figure-math','');
    document.dispatchEvent(new Event('research-figure-ready'));
  }
  document.querySelectorAll('[data-spectral-examples]').forEach(root=>{
    let started=false;const details=root.closest('details');
    const start=()=>{if(started||details&&!details.open)return;started=true;mount(root).catch(error=>{console.error(error);started=false;root.classList.remove('is-ready');root.querySelector('.spectral-examples__interactive').hidden=true;});};
    if(details)details.addEventListener('toggle',start);start();
  });
})();
