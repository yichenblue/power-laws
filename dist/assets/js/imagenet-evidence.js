/* Recorded ImageNet-32 validation loss and raw-pixel covariance eigenvalues.
 * No surrogate is fitted in the browser; every inspected point is a saved value. */
(() => {
  'use strict';
  const NS='http://www.w3.org/2000/svg';
  const COPY={
    en:{loss:'8-1-1 loss fit',spectrum:'Raw-pixel spectrum',full:'Full training',late:'Epochs 35–50',range:'Power-law fit: ranks 16–256',lossAxis:'Validation CE · log scale',spectrumAxis:'λⱼ / λ₁ · log scale',epoch:'Epoch',rank:'Rank j · log scale',observed:'Measured loss',surrogate:'Surrogate fit',eigenvalues:'Eigenvalues',powerlaw:'Power-law fit',lossFit:'Loss fit',spectrumFit:'Spectrum',hint:'Hover or tap to read a point.',clear:'Clear selection',chart:'Use Left and Right arrows to inspect points; Escape clears the selection.',error:'The ImageNet-32 results could not be loaded. Reload the page to try again.',measured:'Measured',fit:'Fit',drop:'LR ↓',rankReadout:'Rank',beforeFit:'Before fit window'},
    zh:{loss:'8-1-1 loss 拟合',spectrum:'原始像素谱',full:'完整训练',late:'第 35–50 epoch',range:'幂律拟合：排名 16–256',lossAxis:'Validation CE · 对数坐标',spectrumAxis:'λⱼ / λ₁ · 对数坐标',epoch:'Epoch',rank:'排名 j · 对数坐标',observed:'实测 loss',surrogate:'Surrogate 拟合',eigenvalues:'特征值',powerlaw:'幂律拟合',lossFit:'Loss 拟合',spectrumFit:'像素谱',hint:'悬停或点选，读取数据。',clear:'清除选点',chart:'左右方向键读取数据，Escape 清除选点。',error:'暂时无法加载 ImageNet-32 实验结果，请刷新页面重试。',measured:'实测',fit:'拟合',drop:'LR ↓',rankReadout:'排名',beforeFit:'拟合窗口之前'}
  };
  const svgNode=(tag,attrs={},text)=>{const el=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))el.setAttribute(k,v);if(text!==undefined)el.textContent=text;return el;};
  const superscript=n=>String(n).split('').map(c=>({'-':'⁻','0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹'}[c])).join('');
  const power=n=>n===0?'1':n===1?'10':'10'+superscript(n);
  const sci=v=>{const e=Math.floor(Math.log10(v));return (v/10**e).toFixed(3)+'×10'+superscript(e);};
  const finiteArray=(a,n,positive=false)=>Array.isArray(a)&&a.length===n&&a.every(v=>Number.isFinite(v)&&(!positive||v>0));
  const nearest=(a,value)=>{let l=0,r=a.length-1;while(l<r){const m=(l+r)>>1;if(a[m]<value)l=m+1;else r=m;}return l>0&&Math.abs(a[l-1]-value)<Math.abs(a[l]-value)?l-1:l;};
  let serial=0;
  async function mount(root){
    const c=COPY[root.dataset.lang==='zh'?'zh':'en'],host=root.querySelector('.imagenet-evidence__mount');
    const response=await fetch(root.dataset.src);if(!response.ok)throw new Error('ImageNet evidence unavailable');
    const d=await response.json(),loss=d.loss,sp=d.spectrum,n=loss?.step?.length,m=sp?.rank?.length;
    if(d.schema_version!==1||!n||!m||!['step','time','observed','predicted'].every(k=>finiteArray(loss[k],n,k==='observed'||k==='predicted'))||!['rank','eigenvalue','normalized'].every(k=>finiteArray(sp[k],m,true)))throw new Error('Invalid image evidence arrays');
    if(!loss.step.every((v,i)=>i===0||v>loss.step[i-1])||!sp.rank.every((v,i)=>v===i+1)||!sp.normalized.every((v,i)=>i===0||v<=sp.normalized[i-1])||!Number.isFinite(d.fit?.q_kernel)||!Number.isFinite(sp.fit?.normalized_intercept)||!Number.isFinite(sp.fit?.p))throw new Error('Invalid image evidence values');
    const stepsPerEpoch=d.experiment.steps_per_epoch;
    if(!Number.isFinite(stepsPerEpoch)||stepsPerEpoch<=0)throw new Error('Missing epoch definition');
    const epochs=loss.step.map(step=>step/stepsPerEpoch),lastEpoch=epochs.at(-1),id='imagenet-evidence-'+(++serial);
    const dropEpochs=d.experiment.lr_drop_epochs;
    const fitStartEpoch=loss.fit_start_step/stepsPerEpoch;
    if(!Number.isFinite(fitStartEpoch)||fitStartEpoch<0||fitStartEpoch>lastEpoch)throw new Error('Missing fit-window boundary');
    let view='late',lastWidth=0,frame=0;
    host.innerHTML=String.raw`
      <div class="ie-panels" data-figure-math>
        <section class="ie-panel" data-panel="loss" aria-labelledby="${id}-loss">
          <div class="ie-panel-head">
            <h4 id="${id}-loss">${c.loss}</h4>
            <div class="ie-scope">
              <div class="ie-controls figure-options" role="group" aria-labelledby="${id}-loss">
                <button type="button" class="ie-view figure-option" data-view="full" aria-pressed="false">${c.full}</button>
                <button type="button" class="ie-view figure-option" data-view="late" aria-pressed="true">${c.late}</button>
              </div>
            </div>
          </div>
          <svg class="ie-chart" role="group" tabindex="0" aria-label="${c.loss}. ${c.chart}"></svg>
          <div class="ie-legend">
            <span><i aria-hidden="true"></i>${c.observed}</span>
            <span><i class="ie-fit-key" aria-hidden="true"></i>${c.surrogate}</span>
          </div>
          <div class="ie-result">${c.lossFit}: \(q_{\mathcal K}^{\mathrm{fit}} = ${d.fit.q_kernel.toFixed(3)}\)</div>
          <div class="ie-readout" style="visibility:hidden">
            <strong>${c.epoch} <span data-value="position"></span></strong> · \(T =\) <span data-value="time"></span><br>
            <span class="ie-value-observed">${c.measured} <span data-value="observed"></span></span> ·
            <span class="ie-value-fit">${c.fit} <span data-value="fit"></span></span>
          </div>
        </section>
        <section class="ie-panel" data-panel="spectrum" aria-labelledby="${id}-spectrum">
          <div class="ie-panel-head">
            <h4 id="${id}-spectrum">${c.spectrum}</h4>
            <div class="ie-scope">${c.range}</div>
          </div>
          <svg class="ie-chart" role="group" tabindex="0" aria-label="${c.spectrum}. ${c.chart}"></svg>
          <div class="ie-legend">
            <span><i aria-hidden="true"></i>${c.eigenvalues}</span>
            <span><i class="ie-fit-key" aria-hidden="true"></i>${c.powerlaw}</span>
          </div>
          <div class="ie-result">\(p = ${sp.fit.p.toFixed(3)} \;\to\; q_{\mathcal K}^{\mathrm{spec}} = ${sp.fit.q_kernel.toFixed(3)}\)</div>
          <div class="ie-readout" style="visibility:hidden">
            <strong>${c.rankReadout} <span data-value="position"></span></strong> ·
            \(\lambda_j/\lambda_1 =\) <span class="ie-value-observed" data-value="ratio"></span>
          </div>
        </section>
      </div>
      <div class="ie-status"><span>${c.hint}</span><button type="button" class="ie-clear" hidden>${c.clear}</button></div>
      <span class="ie-sr-only" data-announcement aria-live="polite"></span>`;
    const panels=[...host.querySelectorAll('.ie-panel')].map(el=>({
      kind:el.dataset.panel,svg:el.querySelector('svg'),readout:el.querySelector('.ie-readout'),
      fields:Object.fromEntries([...el.querySelectorAll('[data-value]')].map(field=>[field.dataset.value,field])),
      hover:null,pinned:null
    }));
    const clear=host.querySelector('.ie-clear'),announcement=host.querySelector('[data-announcement]');
    function base(p,opts){
      const w=p.svg.clientWidth,h=p.svg.clientHeight;if(w<100)return false;
      const l=43,r=w-13,t=29,b=h-44,{xmin,xmax,ymin,ymax,logX,xticks,yticks,xTitle,yTitle}=opts;
      const x=v=>l+(logX?Math.log(v/xmin)/Math.log(xmax/xmin):(v-xmin)/(xmax-xmin))*(r-l);
      const y=v=>b-Math.log(v/ymin)/Math.log(ymax/ymin)*(b-t);
      p.axes={w,h,l,r,t,b,x,y,xmin,xmax,ymin,ymax,logX};p.svg.replaceChildren();p.svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
      const clipId=id+'-'+p.kind,defs=svgNode('defs'),clip=svgNode('clipPath',{id:clipId});clip.append(svgNode('rect',{x:l,y:t-1,width:r-l,height:b-t+2}));defs.append(clip);p.svg.append(defs);
      p.svg.append(svgNode('text',{x:l,y:13,class:'ie-axis-title'},yTitle));
      for(const tick of yticks){const value=typeof tick==='number'?tick:tick.value,label=typeof tick==='number'?String(tick):tick.label;if(value<ymin||value>ymax)continue;p.svg.append(svgNode('line',{x1:l,x2:r,y1:y(value),y2:y(value),class:'ie-grid'}),svgNode('text',{x:l-8,y:y(value)+4,'text-anchor':'end'},label));}
      p.svg.append(svgNode('path',{d:`M${l},${t}V${b}H${r}`,class:'ie-axis'}));
      for(const tick of xticks){const value=typeof tick==='number'?tick:tick.value,label=typeof tick==='number'?String(tick):tick.label;p.svg.append(svgNode('line',{x1:x(value),x2:x(value),y1:b,y2:b+4,class:'ie-axis'}),svgNode('text',{x:x(value),y:b+20,'text-anchor':'middle'},label));}
      p.svg.append(svgNode('text',{x:(l+r)/2,y:h-5,'text-anchor':'middle',class:'ie-axis-title'},xTitle));
      p.plot=svgNode('g',{'clip-path':`url(#${clipId})`});p.svg.append(p.plot);return true;
    }
    function line(p,xs,ys,className,from=0,to=xs.length){
      const a=p.axes,parts=[];for(let i=from;i<to;i++)parts.push((i===from?'M':'L')+a.x(xs[i]).toFixed(3)+','+a.y(ys[i]).toFixed(3));
      p.plot.append(svgNode('path',{d:parts.join(' '),class:'ie-line '+className}));
    }
    function render(){
      const p=panels[0],late=view==='late',xmin=late?35:0,xmax=lastEpoch;
      p.first=late?nearest(epochs,xmin):0;p.last=n-1;
      while(p.first<p.last&&epochs[p.first]<xmin)p.first++;
      const values=loss.observed.slice(p.first).concat(loss.predicted.slice(p.first));
      const minimum=Math.min(...values),maximum=Math.max(...values);
      const fullTicks=[];
      for(let e=Math.floor(Math.log10(minimum));e<=Math.ceil(Math.log10(maximum));e++)for(const factor of [1,2,5])fullTicks.push(factor*10**e);
      const ymin=late?Math.min(2.5,Math.floor(minimum*10)/10):fullTicks.filter(v=>v<=minimum).at(-1);
      const ymax=late?Math.max(3,Math.ceil(maximum*10)/10):fullTicks.find(v=>v>=maximum);
      const yticks=late?[ymin,...Array.from({length:Math.ceil((ymax-ymin)/.2)+1},(_,i)=>Math.round((Math.ceil(ymin/.2)*.2+i*.2)*10)/10)]:fullTicks;
      if(base(p,{xmin,xmax,ymin,ymax,logX:false,xticks:late?[35,40,45,50]:[0,10,20,30,40,50],yticks:[...new Set(yticks)],xTitle:c.epoch,yTitle:c.lossAxis})){
        if(!late&&fitStartEpoch>0){
          const a=p.axes,end=a.x(fitStartEpoch),labelX=(a.l+end)/2,labelY=(a.t+a.b)/2;
          const shade=svgNode('rect',{x:a.l,y:a.t,width:end-a.l,height:a.b-a.t,class:'ie-before-fit'});
          shade.append(svgNode('title',{},c.beforeFit));p.plot.append(shade);
          p.plot.append(svgNode('line',{x1:end,x2:end,y1:a.t,y2:a.b,class:'ie-guide'}));
          p.svg.append(svgNode('text',{x:labelX,y:labelY,'text-anchor':'middle',transform:`rotate(-90 ${labelX} ${labelY})`,class:'ie-before-fit-label'},c.beforeFit));
        }
        for(const epoch of dropEpochs){const a=p.axes;p.plot.append(svgNode('line',{x1:a.x(epoch),x2:a.x(epoch),y1:a.t,y2:a.b,class:'ie-guide'}));p.svg.append(svgNode('text',{x:a.x(epoch)-3,y:a.t+13,'text-anchor':'end',class:'ie-drop-label'},c.drop));}
        line(p,epochs,loss.observed,'ie-observed',Math.max(0,p.first-1));line(p,epochs,loss.predicted,'ie-fit',Math.max(0,p.first-1));
        p.overlay=svgNode('g',{class:'ie-overlay','pointer-events':'none'});p.svg.append(p.overlay);
        p.svg.dataset.view=view;p.svg.dataset.xMin=xmin;p.svg.dataset.xMax=xmax;p.svg.dataset.yMin=ymin;p.svg.dataset.yMax=ymax;p.svg.dataset.pointCount=n;
      }
      const s=panels[1],spectrumYMin=10**Math.floor(Math.log10(sp.normalized.at(-1))),ticks=[];
      for(let e=0;e>=Math.log10(spectrumYMin)-1e-8;e--)if(e%2===0)ticks.push({value:10**e,label:power(e)});
      s.first=0;s.last=m-1;
      if(base(s,{xmin:1,xmax:sp.rank.at(-1),ymin:spectrumYMin,ymax:1,logX:true,xticks:[0,1,2,3].map(e=>({value:10**e,label:power(e)})),yticks:ticks,xTitle:c.rank,yTitle:c.spectrumAxis})){
        const a=s.axes,f=sp.fit;s.plot.append(svgNode('rect',{x:a.x(f.rank_min),y:a.t,width:a.x(f.rank_max)-a.x(f.rank_min),height:a.b-a.t,class:'ie-fit-range'}));
        line(s,sp.rank,sp.normalized,'ie-observed');
        const fitted=rank=>Math.exp(f.normalized_intercept-f.p*Math.log(rank));
        s.plot.append(svgNode('path',{d:`M${a.x(f.rank_min)},${a.y(fitted(f.rank_min))}L${a.x(f.rank_max)},${a.y(fitted(f.rank_max))}`,class:'ie-line ie-fit'}));
        s.overlay=svgNode('g',{class:'ie-overlay','pointer-events':'none'});s.svg.append(s.overlay);
        s.svg.dataset.rankMin=f.rank_min;s.svg.dataset.rankMax=f.rank_max;s.svg.dataset.pointCount=m;
      }
      update();
    }
    function update(announce=false){
      const readings=[];
      for(const p of panels){
        if(!p.overlay)continue;
        p.overlay.replaceChildren();p.readout.style.visibility='hidden';delete p.svg.dataset.selectedIndex;
        const i=p.hover??p.pinned;if(i===null)continue;const a=p.axes,isLoss=p.kind==='loss',valueX=isLoss?epochs[i]:sp.rank[i];
        if(valueX<a.xmin||valueX>a.xmax)continue;
        p.overlay.append(svgNode('line',{x1:a.x(valueX),x2:a.x(valueX),y1:a.t,y2:a.b,class:'ie-cursor'}));
        const point=(value,type)=>{if(value<a.ymin||value>a.ymax)return;p.overlay.append(svgNode('circle',{cx:a.x(valueX),cy:a.y(value),r:4,class:'ie-point '+type}));};
        if(isLoss){
          point(loss.observed[i],'ie-observed');point(loss.predicted[i],'ie-fit');
          p.fields.position.textContent=valueX.toFixed(3);
          p.fields.time.textContent=loss.time[i].toFixed(2);
          p.fields.observed.textContent=loss.observed[i].toFixed(4);
          p.fields.fit.textContent=loss.predicted[i].toFixed(4);
          if(announce)readings.push(`${c.epoch} ${p.fields.position.textContent} · T = ${p.fields.time.textContent} · ${c.measured} ${p.fields.observed.textContent} · ${c.fit} ${p.fields.fit.textContent}`);
        }else{
          point(sp.normalized[i],'ie-observed');
          p.fields.position.textContent=sp.rank[i].toLocaleString('en-US');
          p.fields.ratio.textContent=sci(sp.normalized[i]);
          if(announce)readings.push(`${c.rankReadout} ${p.fields.position.textContent} · λⱼ / λ₁ = ${p.fields.ratio.textContent}`);
        }
        p.readout.style.visibility='visible';
        p.svg.dataset.selectedIndex=i;
      }
      clear.hidden=!panels.some(p=>p.pinned!==null);
      if(announce)announcement.textContent=readings.join('. ');
    }
    function inspect(p,event){
      if(!p.axes)return null;const a=p.axes,rect=p.svg.getBoundingClientRect(),px=(event.clientX-rect.left)*a.w/rect.width,py=(event.clientY-rect.top)*a.h/rect.height;
      if(px<a.l||px>a.r||py<a.t||py>a.b)return null;
      const f=(px-a.l)/(a.r-a.l),value=a.logX?a.xmin*(a.xmax/a.xmin)**f:a.xmin+f*(a.xmax-a.xmin);
      return Math.max(p.first,Math.min(p.last,nearest(p.kind==='loss'?epochs:sp.rank,value)));
    }
    function reset(){for(const p of panels){p.hover=null;p.pinned=null;delete p.svg.dataset.selectedIndex;}announcement.textContent='';update();}
    for(const p of panels){
      p.svg.addEventListener('pointermove',event=>{if(event.pointerType==='touch')return;p.hover=inspect(p,event);update();});
      p.svg.addEventListener('pointerleave',()=>{p.hover=null;update();});
      p.svg.addEventListener('click',event=>{const i=inspect(p,event);if(i===null)return;p.pinned=p.pinned===i?null:i;p.hover=null;update(true);});
      p.svg.addEventListener('keydown',event=>{
        if(event.key==='Escape'){event.preventDefault();reset();return;}
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();
        const i=p.hover??p.pinned??p.first,delta=event.shiftKey?Math.max(1,Math.round((p.last-p.first)/100)):1;
        p.pinned=event.key==='Home'?p.first:event.key==='End'?p.last:Math.max(p.first,Math.min(p.last,i+(event.key==='ArrowLeft'?-delta:delta)));p.hover=null;update(true);
      });
    }
    host.querySelectorAll('.ie-view').forEach(button=>button.addEventListener('click',()=>{view=button.dataset.view;panels[0].pinned=null;panels[0].hover=null;host.querySelectorAll('.ie-view').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));render();}));
    clear.addEventListener('click',reset);
    new ResizeObserver(()=>{const width=host.clientWidth;if(Math.abs(width-lastWidth)<1)return;lastWidth=width;cancelAnimationFrame(frame);frame=requestAnimationFrame(render);}).observe(host);
    root.classList.add('is-ready');render();
    document.dispatchEvent(new Event('research-figure-ready'));
  }
  document.querySelectorAll('[data-imagenet-evidence]').forEach(root=>mount(root).catch(error=>{const p=document.createElement('p');p.className='ie-error';p.textContent=COPY[root.dataset.lang==='zh'?'zh':'en'].error;root.querySelector('.imagenet-evidence__mount').replaceChildren(p);console.warn('Image classification evidence unavailable',error);}));
})();
