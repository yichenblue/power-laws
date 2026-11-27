/* Observed multi-checkpoint SGD runs. No fitted or invented observations.
   Rendering retains first/last and extrema within each pixel column; readings
   always snap to the complete exported measurement array. */
(() => {
  'use strict';
  const NS='http://www.w3.org/2000/svg';
  const COPY={
    en:{select:'Decay starts at',all:'All',trunk:'Shared constant-LR run',tail:'8-1-1 branches',loss:'Validation loss',lr:'Learning rate',tokens:'Tokens (B)',overview:'Select a checkpoint to inspect its two LR drops.',focused:'Two LR drops from the selected checkpoint.',last:'The constant-LR run ends at this checkpoint.',replay:'↻ Replay',play:'▶ Play',pause:'Ⅱ Pause',read:'Read a measured point',chart:'Measured validation loss and the matching learning-rate schedule. Select a checkpoint to zoom into its decay branch.',lrMean:'Segment-mean LR',zoom:'Inspect decay from',sample:'Measured loss',sum:'Loss',full:'Return to all checkpoints'},
    zh:{select:'开始 decay',all:'全部',trunk:'共享的恒定 LR 主线',tail:'8-1-1 分支',loss:'Validation loss',lr:'Learning rate',tokens:'Tokens（B）',overview:'点选 checkpoint，放大查看两次 LR 下降。',focused:'从选中 checkpoint 出发的两次 LR 下降。',last:'恒定 LR 主线在这个 checkpoint 结束。',replay:'↻ 重播',play:'▶ 播放',pause:'Ⅱ 暂停',read:'读取实测点',chart:'实测 validation loss 及对应的 learning-rate schedule。选择 checkpoint 可以放大衰减分支。',lrMean:'段内平均 LR',zoom:'查看从以下 checkpoint 开始的 decay：',sample:'实测 loss',sum:'Loss',full:'返回所有 checkpoint'}
  };
  const make=(tag,attrs={},text)=>{const n=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);if(text!==undefined)n.textContent=text;return n;};
  const billion=v=>v/1e9;
  const checkpointLabel=b=>billion(b.forkTokens).toFixed(2)+'B';
  const formatX=v=>Number(v.toFixed(3)).toString();
  function near(points,tokens){let l=0,r=points.length-1;while(l<r){const m=(l+r)>>1;if(points[m].tokens<tokens)l=m+1;else r=m;}return l>0&&Math.abs(points[l-1].tokens-tokens)<Math.abs(points[l].tokens-tokens)?l-1:l;}
  function ticks(min,max,count=5){const raw=(max-min)/count,p=10**Math.floor(Math.log10(raw)),u=raw/p,step=(u<=1?1:u<=2?2:u<=2.5?2.5:u<=5?5:10)*p,arr=[];for(let v=Math.ceil(min/step)*step;v<=max+step*1e-6;v+=step)arr.push(+v.toPrecision(12));return arr;}
  function pathFor(points,x,y,min,max){
    const start=Math.max(0,near(points,min)-1),end=Math.min(points.length-1,near(points,max)+1),kept=[];
    let bucket=[],column=null;
    const flush=()=>{if(!bucket.length)return;let low=bucket[0],high=low;for(const i of bucket){if(points[i].loss<points[low].loss)low=i;if(points[i].loss>points[high].loss)high=i;}kept.push(...[...new Set([bucket[0],low,high,bucket[bucket.length-1]])].sort((a,b)=>a-b));bucket=[];};
    for(let i=start;i<=end;i++){const col=Math.floor(x(points[i].tokens));if(col!==column){flush();column=col;}bucket.push(i);}flush();
    return kept.map((i,j)=>(j?'L':'M')+x(points[i].tokens).toFixed(2)+','+y(points[i].loss).toFixed(2)).join(' ');
  }
  let serial=0;
  async function mount(root){
    const response=await fetch(root.dataset.source);if(!response.ok)throw new Error('Checkpoint data unavailable');
    const d=await response.json();if(d.schema!=='checkpoint-decay-v1'||d.branches.length!==4||!d.trunk.length)throw new Error('Invalid checkpoint data');
    const c=COPY[root.dataset.lang==='zh'?'zh':'en'],host=root.querySelector('.checkpoint-decay__interactive'),id='checkpoint-'+(++serial);
    let selected=null,index=0,hoverIndex=null,playing=false,playFrame=0,resizeFrame=0,lastWidth=0,chart=null;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    host.innerHTML=`<div class="cd-toolbar"><span class="cd-control-label">${c.select}</span><div class="cd-choices" role="group" aria-label="${c.select}"><button class="cd-choice" data-choice="all" aria-pressed="true">${c.all}</button>${d.branches.map(b=>`<button class="cd-choice" data-choice="${b.id}" aria-pressed="false">${checkpointLabel(b)}</button>`).join('')}</div></div><div class="cd-legend"><span class="cd-key">${c.trunk}</span><span class="cd-key cd-key-tail">${c.tail}</span></div><svg class="cd-chart" role="group" aria-label="${c.chart}"></svg><div class="cd-transport" hidden><button class="cd-play" type="button">${c.replay}</button><label class="cd-sr-only" for="${id}-time">${c.read}</label><input id="${id}-time" type="range" min="0" step="1" value="0"><output class="cd-readout"></output></div><div class="cd-status" aria-live="polite"></div>`;
    const svg=host.querySelector('svg'),transport=host.querySelector('.cd-transport'),slider=host.querySelector('input'),play=host.querySelector('.cd-play'),readout=host.querySelector('output'),status=host.querySelector('.cd-status');
    function stop(){playing=false;cancelAnimationFrame(playFrame);playFrame=0;play.textContent=selected&&index===selected.points.length-1?c.replay:c.play;}
    function choose(key){stop();hoverIndex=null;selected=d.branches.find(b=>b.id===key)||null;index=selected?selected.points.length-1:0;
      root.dataset.selectedCheckpoint=selected?.id||'all';
      host.querySelectorAll('[data-choice]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.choice===(selected?.id||'all'))));
      transport.hidden=!selected;
      if(selected){slider.max=selected.points.length-1;slider.value=index;}
      status.textContent=selected?(selected.id===d.branches[d.branches.length-1].id?c.last:c.focused):c.overview;
      render();
    }
    function bounds(){
      if(!selected)return {min:d.meta.overviewStartTokens,max:d.branches.at(-1).endTokens*1.025};
      const tail=selected.endTokens-selected.forkTokens;
      return {min:selected.forkTokens-tail*.28,max:selected.endTokens+tail*.045};
    }
    function render(){
      const w=svg.clientWidth,h=svg.clientHeight;if(w<120)return;
      const l=w<430?42:48,r=w-15,top=selected?56:38,bottom=h-177,lrTop=bottom+68,lrBottom=h-37;
      const {min,max}=bounds(),runs=selected?[selected]:d.branches,values=[];
      for(const p of d.trunk)if(p.tokens>=min&&p.tokens<=max)values.push(p.loss);
      for(const b of runs)for(const p of b.points)if(p.tokens>=min&&p.tokens<=max)values.push(p.loss);
      const lo=Math.min(...values),hi=Math.max(...values),span=Math.max(.025,hi-lo),ymin=lo-span*.12,ymax=hi+span*.20;
      const x=t=>l+(t-min)/(max-min)*(r-l),y=v=>bottom-(v-ymin)/(ymax-ymin)*(bottom-top),ly=v=>lrBottom-v/.108*(lrBottom-lrTop);
      chart={l,r,top,bottom,lrTop,lrBottom,x,y,ly,min,max};
      svg.replaceChildren();svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
      const defs=make('defs'),clip=make('clipPath',{id:id+'-plot'}),lrclip=make('clipPath',{id:id+'-lr'});
      clip.append(make('rect',{x:l,y:top,width:r-l,height:bottom-top}));lrclip.append(make('rect',{x:l,y:lrTop,width:r-l,height:lrBottom-lrTop}));defs.append(clip,lrclip);svg.append(defs);
      const bg=make('g'),plot=make('g',{'clip-path':`url(#${id}-plot)`}),lrplot=make('g',{'clip-path':`url(#${id}-lr)`});svg.append(bg,plot,lrplot);
      if(selected){
        bg.append(make('rect',{x:x(selected.forkTokens),y:top,width:x(selected.secondDropTokens)-x(selected.forkTokens),height:lrBottom-top,fill:'var(--cd-tail)','fill-opacity':'.035'}),make('rect',{x:x(selected.secondDropTokens),y:top,width:x(selected.endTokens)-x(selected.secondDropTokens),height:lrBottom-top,fill:'var(--cd-tail)','fill-opacity':'.07'}));
        [selected.forkTokens,selected.secondDropTokens].forEach((t,i)=>{
          bg.append(make('line',{x1:x(t),x2:x(t),y1:top-12,y2:lrBottom,class:'cd-guide'}));
          svg.append(make('text',{x:x(t)+5,y:top-18,class:'cd-drop-label'},i?'η ≈ 0.010':'η ≈ 0.032'));
        });
      }
      const precision=2;
      ticks(ymin,ymax,5).forEach(v=>{const yy=y(v);bg.append(make('line',{x1:l,x2:r,y1:yy,y2:yy,class:'cd-grid'}));svg.append(make('text',{x:l-8,y:yy+4,'text-anchor':'end'},v.toFixed(precision)));});
      ticks(billion(min),billion(max),w<430?3:5).forEach(v=>{const xx=x(v*1e9);bg.append(make('line',{x1:xx,x2:xx,y1:top,y2:bottom,class:'cd-grid','stroke-opacity':'.4'}));svg.append(make('line',{x1:xx,x2:xx,y1:lrBottom,y2:lrBottom+4,class:'cd-axis'}),make('text',{x:xx,y:lrBottom+18,'text-anchor':'middle'},formatX(v)));});
      [.1,.05,0].forEach(v=>{const yy=ly(v);bg.append(make('line',{x1:l,x2:r,y1:yy,y2:yy,class:'cd-grid','stroke-opacity':v===.05?'.4':'1'}));svg.append(make('text',{x:l-8,y:yy+4,'text-anchor':'end'},v===0?'0':v.toFixed(2)));});
      svg.append(make('text',{x:l,y:14,class:'cd-axis-title'},c.loss),make('text',{x:l,y:lrTop-13,class:'cd-axis-title'},c.lr),make('text',{x:r,y:h-1,'text-anchor':'end'},c.tokens));
      plot.append(make('path',{d:pathFor(d.trunk,x,y,min,max),class:'cd-curve cd-trunk'}));
      const trunkEnd=d.trunk.at(-1).tokens;
      if(trunkEnd>=min)lrplot.append(make('path',{d:`M${l},${ly(d.meta.peakLR)}H${x(Math.min(max,trunkEnd))}`,class:'cd-curve cd-trunk cd-schedule'}));
      for(const branch of runs){
        const line=make('path',{d:pathFor(branch.points,x,y,min,max),class:'cd-curve cd-tail',...(selected?{'data-active-curve':'','opacity':'.3'}:{})});plot.append(line);
        let schedulePath=`M${x(branch.forkTokens)},${ly(d.meta.peakLR)}`;
        branch.schedule.slice(1).forEach(s=>{const right=x(Math.min(max,s.endTokens));if(s.endTokens<min||s.startTokens>max)return;const yy=ly(s.meanLR);schedulePath+='V'+yy+'H'+right;});
        lrplot.append(make('path',{d:schedulePath,class:'cd-curve cd-tail cd-schedule',opacity:selected?'1':'.65'}));
        const cx=x(branch.forkTokens),cy=y(branch.forkLoss);
        if(!selected){
          const fork=make('g',{'data-fork':branch.id,role:'button',tabindex:'0','aria-label':c.zoom+' '+checkpointLabel(branch)});
          const tx=Math.max(l+19,Math.min(r-25,cx));
          fork.append(make('rect',{x:cx-21,y:cy-25,width:44,height:48,fill:'transparent'}),make('line',{x1:cx,x2:cx,y1:cy-9,y2:cy-22,class:'cd-axis'}),make('circle',{cx,cy,r:4.1,class:'cd-checkpoint'}),make('circle',{cx,cy,r:9,class:'cd-focus-ring'}),make('text',{x:tx,y:cy-28,'text-anchor':'middle',class:'cd-fork-label'},checkpointLabel(branch)));
          fork.addEventListener('click',()=>choose(branch.id));fork.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(branch.id);host.querySelector(`[data-choice="${branch.id}"]`).focus();}});svg.append(fork);
          plot.append(make('circle',{cx:x(branch.endTokens),cy:y(branch.endLoss),r:2.3,fill:'var(--cd-tail)'}));
        }else plot.append(make('circle',{cx,cy,r:4.4,class:'cd-checkpoint'}));
      }
      if(selected){
        plot.append(make('path',{'data-progress':'',class:'cd-curve cd-tail'}));
        const cursor=make('g',{'data-cursor':''});svg.append(cursor);
        slider.max=selected.points.length-1;updateCursor();
      }
      svg.dataset.domainMin=min;svg.dataset.domainMax=max;svg.dataset.yMin=ymin;svg.dataset.yMax=ymax;
    }
    function updateCursor(){
      if(!selected||!chart)return;const i=hoverIndex??index,p=selected.points[i],a=chart;
      const progress=svg.querySelector('[data-progress]');
      progress.setAttribute('d',pathFor(selected.points.slice(0,index+1),a.x,a.y,selected.forkTokens,selected.points[index].tokens));
      const cursor=svg.querySelector('[data-cursor]');cursor.replaceChildren();
      const s=selected.schedule.find(s=>p.step>=s.startStep&&p.step<s.endStep)||selected.schedule.at(-1),xx=a.x(p.tokens),yy=a.y(p.loss);
      cursor.append(make('line',{x1:xx,x2:xx,y1:a.top,y2:a.lrBottom,class:'cd-cursor'}),make('circle',{cx:xx,cy:yy,r:4.5,class:'cd-observation'}),make('circle',{cx:xx,cy:a.ly(s.meanLR),r:3.3,class:'cd-observation'}));
      const right=xx>a.r-75;cursor.append(make('text',{x:xx+(right?-9:9),y:Math.max(a.top+13,yy-12),'text-anchor':right?'end':'start',class:'cd-cursor-label'},p.loss.toFixed(3)));
      readout.innerHTML=`${billion(p.tokens).toFixed(3)}B &nbsp; ${c.sum} <strong>${p.loss.toFixed(3)}</strong> &nbsp; η ≈ ${s.meanLR.toFixed(3)}`;
      slider.value=index;slider.setAttribute('aria-valuetext',`${billion(selected.points[index].tokens).toFixed(3)}B tokens, ${c.sample} ${selected.points[index].loss.toFixed(4)}`);
      root.dataset.selectedTokens=p.tokens;root.dataset.selectedLoss=p.loss;root.dataset.selectedStep=p.step;
      play.textContent=playing?c.pause:(index===selected.points.length-1?c.replay:c.play);
    }
    host.querySelectorAll('[data-choice]').forEach(b=>b.addEventListener('click',()=>choose(b.dataset.choice)));
    slider.addEventListener('input',()=>{stop();hoverIndex=null;index=+slider.value;updateCursor();});
    play.addEventListener('click',()=>{
      if(!selected)return;if(playing){stop();return;}
      if(index>=selected.points.length-1)index=0;
      if(reduced.matches){index=selected.points.length-1;updateCursor();return;}
      hoverIndex=null;playing=true;const started=performance.now(),from=selected.points[index].tokens,to=selected.endTokens,duration=7500*(to-from)/(selected.endTokens-selected.forkTokens);
      const advance=now=>{if(!playing)return;const f=Math.min(1,(now-started)/duration);index=near(selected.points,from+f*(to-from));updateCursor();if(f<1)playFrame=requestAnimationFrame(advance);else{stop();updateCursor();}};
      playFrame=requestAnimationFrame(advance);
    });
    const inspect=e=>{if(!selected||playing||!chart)return;const rect=svg.getBoundingClientRect(),px=e.clientX-rect.left,py=e.clientY-rect.top;if(px<chart.l||px>chart.r||py<chart.top||py>chart.lrBottom)return;const t=chart.min+(px-chart.l)/(chart.r-chart.l)*(chart.max-chart.min);hoverIndex=near(selected.points,t);if(e.buttons===1){index=hoverIndex;hoverIndex=null;}updateCursor();};
    svg.addEventListener('pointermove',inspect);
    svg.addEventListener('pointerdown',e=>{if(selected&&e.button===0){stop();inspect(e);}});
    svg.addEventListener('pointerleave',()=>{hoverIndex=null;updateCursor();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
    new IntersectionObserver(entries=>{if(!entries[0].isIntersecting)stop();},{threshold:0}).observe(root);
    play.hidden=reduced.matches;
    reduced.addEventListener('change',()=>{play.hidden=reduced.matches;if(reduced.matches){stop();if(selected){index=selected.points.length-1;updateCursor();}}});
    new ResizeObserver(()=>{const w=svg.clientWidth;if(Math.abs(w-lastWidth)<1)return;lastWidth=w;cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(render);}).observe(root);
    host.hidden=false;root.classList.add('is-ready');choose('all');document.dispatchEvent(new Event('research-figure-ready'));
  }
  document.querySelectorAll('[data-checkpoint-decay]').forEach(root=>mount(root).catch(error=>{root.classList.remove('is-ready');root.querySelector('.checkpoint-decay__interactive').hidden=true;console.warn('Checkpoint experiment retains its static figure.',error);}));
})();
