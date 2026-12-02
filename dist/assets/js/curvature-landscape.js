/* Exact full-gradient descent on L(x,y) = (4x² + 0.5y²)/2.
   Each trajectory starts with unit error along one eigenvector; no stochastic noise. */
(() => {
  'use strict';
  const COPY={
    en:{fast:'High curvature',slow:'Low curvature',rate:'Same learning rate',surface:'Loss landscape · drag to rotate',reset:'Reset view',sections:'Directional cross-sections',remaining:'Remaining parameter error',play:'Play',pause:'Pause',replay:'Replay',next:'Next step',steps:'Update steps',loss:'Directional loss',error:'Parameter error ρ',
      surfaceAlt:'Rotatable quadratic loss landscape. The blue direction has greater curvature than the orange direction. Both start with the same parameter error and use full-gradient updates.',
      sectionAlt:'The two cross-sections share axes. Thick colored paths show completed updates, small filled dots mark past iterates, open circles mark the starting points, and large filled dots mark the current parameters. Arrows show the parameter error removed.',
      help:'Drag the surface to rotate. With Reset view focused, use arrow keys to rotate and Enter to reset.',
      model:'Theoretical illustration, not experimental data. Loss equals one half of four x squared plus zero point five y squared. Learning rate is 0.02; each update multiplies the directional errors by 0.92 and 0.99. The two separate starting points are (1,0) and (0,1).'},
    zh:{fast:'大曲率',slow:'小曲率',rate:'相同 learning rate',surface:'Loss landscape · 拖动旋转',reset:'复位视角',sections:'两个方向的截面',remaining:'剩余参数偏差',play:'播放',pause:'暂停',replay:'重播',next:'下一步',steps:'更新步数',loss:'方向 loss',error:'参数偏差 ρ',
      surfaceAlt:'可旋转的二次 loss landscape。蓝色方向曲率较大，橙色方向曲率较小；两者从相同大小的参数偏差出发，使用全梯度更新。',
      sectionAlt:'两条截面共用坐标尺度。粗彩线是已走过的轨迹，小实心点是历史迭代，空心点是起点，大实心点是当前参数；底部箭头显示已经消除的参数偏差。',
      help:'拖动曲面改变视角。聚焦复位视角按钮后，可使用方向键旋转；按 Enter 恢复初始视角。',
      model:'理论示例，非实验数据。Loss 为二分之一乘以四倍 x 平方加零点五倍 y 平方。Learning rate 为0.02，每次更新将两个方向的参数误差分别乘以0.92和0.99。两个独立起点分别为(1,0)与(0,1)。'}
  };
  function mount(root){
    const host=root.querySelector('.curvature-landscape__interactive');
    if(!host)return;
    const c=COPY[root.dataset.lang==='zh'?'zh':'en'];
    host.innerHTML=`<div class="cg-controls">
      <div class="cg-time"><label for="landscape-step">${c.steps}</label><input id="landscape-step" type="range" min="0" max="60" step="1" value="20"><output class="cg-numeric" for="landscape-step" data-step>20 / 60</output></div>
      <div class="cg-playback"><button class="cg-button" type="button" data-play>${c.play}</button><button class="cg-button" type="button" data-replay>${c.replay}</button></div>
    </div>
    <div class="cg-legend">
      <span class="cg-key"><span class="cg-swatch"></span>${c.fast} · λ = 4</span>
      <span class="cg-key"><span class="cg-swatch slow"></span>${c.slow} · λ = 0.5</span>
      <span class="cg-rate">${c.rate} · η = 0.02</span>
    </div>
    <div class="cg-panels"><div class="cg-panel"><div class="cg-panel-heading"><span>${c.surface}</span><button class="cg-button" type="button" data-reset-view aria-describedby="landscape-rotation-help">${c.reset}</button></div><svg class="cg-svg cg-surface" role="img" aria-label="${c.surfaceAlt}"></svg><span class="cg-sr-only" id="landscape-rotation-help">${c.help}</span></div>
      <div class="cg-panel"><div class="cg-panel-heading"><span>${c.sections}</span></div><svg class="cg-svg cg-sections" role="img" aria-label="${c.sectionAlt}"></svg></div>
    </div>
    <div class="cg-readout"><span class="cg-text-muted">${c.remaining}</span><span>${c.fast} <strong class="cg-numeric" data-fast-value></strong></span><span>${c.slow} <strong class="cg-numeric" data-slow-value></strong></span></div>
    <span class="cg-sr-only">${c.model}</span>`;
    host.hidden=false;
    const surface=root.querySelector('.cg-surface'),sections=root.querySelector('.cg-sections');
    const slider=root.querySelector('#landscape-step'),stepOutput=root.querySelector('[data-step]');
    const play=root.querySelector('[data-play]'),replay=root.querySelector('[data-replay]');
    const resetView=root.querySelector('[data-reset-view]');
    const fastValue=root.querySelector('[data-fast-value]'),slowValue=root.querySelector('[data-slow-value]');
    const NS='http://www.w3.org/2000/svg',MAX=60,eta=.02,STEP_MS=200,params=[{lambda:4,base:1-eta*4,key:'fast',color:'var(--landscape-blue)'},{lambda:.5,base:1-eta*.5,key:'slow',color:'var(--landscape-orange)'}];
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let step=20,frame=0,running=false,displayTime=20,drawSurface,drawSection;
    let orientation=[1,0,0,0],drag=null,orbitFrame=0;
    const normalize=q=>{const length=Math.hypot(...q);return q.map(v=>v/length);};
    const multiply=(a,b)=>[a[0]*b[0]-a[1]*b[1]-a[2]*b[2]-a[3]*b[3],a[0]*b[1]+a[1]*b[0]+a[2]*b[3]-a[3]*b[2],a[0]*b[2]-a[1]*b[3]+a[2]*b[0]+a[3]*b[1],a[0]*b[3]+a[1]*b[2]-a[2]*b[1]+a[3]*b[0]];
    const rotate=(q,v)=>{const [w,x,y,z]=q,[a,b,c]=v,tx=2*(y*c-z*b),ty=2*(z*a-x*c),tz=2*(x*b-y*a);return [a+w*tx+y*tz-z*ty,b+w*ty+z*tx-x*tz,c+w*tz+x*ty-y*tx];};
    // Rotate the object in screen coordinates, so its near side follows the pointer.
    // Incremental quaternions remain responsive through every angle, including poles.
    function turn(dx,dy){const distance=Math.hypot(dx,dy);if(!distance)return;const half=distance*.006/2,s=Math.sin(half)/distance;orientation=normalize(multiply([Math.cos(half),dy*s,dx*s,0],orientation));}
    const make=(tag,attrs={},text)=>{const n=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);if(text!==undefined)n.textContent=text;return n;};
    const path=pts=>pts.map((p,i)=>(i?'L':'M')+p.map(v=>v.toFixed(2)).join(',')).join(' ');
    const points=(a,b,n,f)=>Array.from({length:n+1},(_,i)=>f(a+(b-a)*i/n));
    const rho=(p,t)=>{const k=Math.floor(t),u=t-k;return p.base**k*(1-u)+p.base**Math.min(k+1,MAX)*u;};
    const dot=(at,r,color,hollow=false)=>make('circle',{cx:at[0],cy:at[1],r,fill:hollow?'var(--research-paper)':color,stroke:hollow?color:'var(--research-paper)','stroke-width':hollow?2.4:1.5});
    function appendTrail(group,p,t,coord){
      if(t>0)group.append(make('path',{d:path(points(1,rho(p,t),96,coord)),class:`cg-trail cg-${p.key}`}));
      // Borderless history marks merge into the trail when the steps become dense.
      for(let k=1;k<=Math.floor(t);k++){const [cx,cy]=coord(p.base**k);group.append(make('circle',{cx,cy,r:2.6,fill:p.color,stroke:'none',class:'cg-history'}));}
    }
    function setupSurface(){
      const w=surface.clientWidth,h=surface.clientHeight;surface.setAttribute('viewBox',`0 0 ${w} ${h}`);surface.replaceChildren();
      if(!w||!h)return;
      surface.append(make('rect',{width:w,height:h,fill:'transparent',class:'cg-orbit-hit'}));
      const az=-57*Math.PI/180,el=24*Math.PI/180;
      const project=(x,y,z)=>{const height=.8*z-2.003;return rotate(orientation,[-Math.sin(az)*x+Math.cos(az)*y,-Math.sin(el)*(Math.cos(az)*x+Math.sin(az)*y)+Math.cos(el)*height,Math.cos(el)*(Math.cos(az)*x+Math.sin(az)*y)+Math.sin(el)*height]);};
      // A fixed center and bounding sphere prevent sliding, zooming or clipping while rotating.
      const scale=Math.min(w-30,h-28)/4.25;
      const px=(x,y,z)=>{const p=project(x,y,z);return [w/2+scale*p[0],h/2-scale*p[1]];};
      const cells=[];for(let i=0;i<12;i++)for(let j=0;j<12;j++){const x=-1.3+2.6*i/12,y=-1.3+2.6*j/12,d=2.6/12,cx=x+d/2,cy=y+d/2;cells.push({depth:project(cx,cy,2*cx*cx+.25*cy*cy)[2],xy:[[x,y],[x+d,y],[x+d,y+d],[x,y+d]]});}
      cells.sort((a,b)=>a.depth-b.depth).forEach(c=>surface.append(make('path',{d:path(c.xy.map(([x,y])=>px(x,y,2*x*x+.25*y*y)))+'Z',fill:'var(--research-muted)','fill-opacity':'.075'})));
      for(let k=0;k<=8;k++){const a=-1.3+2.6*k/8;surface.append(make('path',{d:path(points(-1.3,1.3,64,b=>px(a,b,2*a*a+.25*b*b))),class:'cg-grid'}),make('path',{d:path(points(-1.3,1.3,64,b=>px(b,a,2*b*b+.25*a*a))),class:'cg-grid'}));}
      params.forEach((p,i)=>surface.append(make('path',{d:path(points(-1.3,1.3,120,r=>px(i?0:r,i?r:0,.5*p.lambda*r*r))),class:`cg-profile cg-${p.key}`})));
      surface.append(dot(px(0,0,0),4,'var(--research-ink)'));
      const dynamic=make('g');surface.append(dynamic);
      drawSurface=t=>{dynamic.replaceChildren();params.forEach((p,i)=>{const coord=r=>px(i?0:r,i?r:0,.5*p.lambda*r*r);appendTrail(dynamic,p,t,coord);dynamic.append(dot(coord(1),5.5,p.color,true),dot(coord(rho(p,t)),5.2,p.color));});};
    }
    function setupSection(){
      const w=sections.clientWidth,h=sections.clientHeight;sections.setAttribute('viewBox',`0 0 ${w} ${h}`);sections.replaceChildren();
      const l=22,r=w-18,top=28,zero=h-70,scale=(zero-top)/3.45;
      const px=x=>l+(x+1.3)/2.6*(r-l),py=y=>zero-y*scale;
      sections.append(make('line',{x1:l,x2:r,y1:zero,y2:zero,stroke:'var(--research-rule)','stroke-width':1.2}));
      sections.append(make('text',{x:l,y:17,class:'cg-text-small'},c.loss),make('text',{x:r,y:h-8,'text-anchor':'end',class:'cg-text-small'},c.error));
      sections.append(make('text',{x:px(0)-8,y:zero+18,class:'cg-text-small'},'0'),make('text',{x:px(1),y:zero+18,'text-anchor':'middle',class:'cg-text-small'},'1'));
      params.forEach(p=>sections.append(make('path',{d:path(points(-1.3,1.3,160,x=>[px(x),py(.5*p.lambda*x*x)])),class:`cg-profile cg-${p.key}`})));
      sections.append(make('line',{x1:px(1),x2:px(1),y1:py(2)+8,y2:zero,class:'cg-guide'}));
      sections.append(dot([px(0),zero],4,'var(--research-ink)'));
      const dynamic=make('g');sections.append(dynamic);
      drawSection=t=>{dynamic.replaceChildren();params.forEach((p,i)=>{const x=rho(p,t),y=.5*p.lambda*x*x,arrowY=zero+31+i*15;appendTrail(dynamic,p,t,r=>[px(r),py(.5*p.lambda*r*r)]);dynamic.append(dot([px(1),py(.5*p.lambda)],5.8,p.color,true),dot([px(x),py(y)],5.4,p.color));if(t>.015){dynamic.append(make('line',{x1:px(x),x2:px(x),y1:py(y)+7,y2:arrowY,stroke:p.color,'stroke-opacity':.36,'stroke-dasharray':'2 4','stroke-width':1}));const len=px(1)-px(x);dynamic.append(make('line',{x1:px(1),x2:px(x),y1:arrowY,y2:arrowY,stroke:p.color,'stroke-width':2.4,'stroke-linecap':'round'}));if(len>6)dynamic.append(make('path',{d:`M${px(x)+5},${arrowY-3.5} L${px(x)},${arrowY} L${px(x)+5},${arrowY+3.5}`,fill:'none',stroke:p.color,'stroke-width':2.4,'stroke-linejoin':'round'}));}});};
    }
    function draw(t){displayTime=t;drawSurface?.(t);drawSection?.(t);}
    function updateText(){slider.value=step;stepOutput.textContent=`${step} / ${MAX}`;fastValue.textContent=(100*params[0].base**step).toFixed(1)+'%';slowValue.textContent=(100*params[1].base**step).toFixed(1)+'%';play.textContent=reduced.matches?c.next:running?c.pause:c.play;}
    function stop(){running=false;cancelAnimationFrame(frame);draw(step);updateText();}
    function start(){if(reduced.matches){step=step>=MAX?0:step+1;draw(step);updateText();return;}if(step>=MAX)step=0;running=true;updateText();let from=step,last=performance.now();const tick=now=>{if(!running)return;const elapsed=(now-last)/STEP_MS;if(elapsed>=1){step=++from;last=now;updateText();if(step>=MAX){stop();return;}}const progress=Math.max(0,Math.min(1,((now-last)/STEP_MS-.18)/.62));const smooth=progress*progress*(3-2*progress);draw(from+smooth);frame=requestAnimationFrame(tick);};frame=requestAnimationFrame(tick);}
    play.addEventListener('click',()=>{if(running){stop();}else start();});
    replay.addEventListener('click',()=>{stop();step=0;draw(0);updateText();if(!reduced.matches)start();});
    slider.addEventListener('input',()=>{const next=Number(slider.value);stop();step=next;draw(step);updateText();});
    function renderOrbit(){setupSurface();drawSurface?.(displayTime);}
    function queueOrbit(){if(!orbitFrame)orbitFrame=requestAnimationFrame(()=>{orbitFrame=0;renderOrbit();});}
    surface.addEventListener('pointerdown',event=>{if(drag||!event.isPrimary||event.button!==0)return;drag={id:event.pointerId,x:event.clientX,y:event.clientY};surface.setPointerCapture(event.pointerId);surface.dataset.dragging='true';event.preventDefault();});
    surface.addEventListener('pointermove',event=>{if(!drag||event.pointerId!==drag.id)return;turn(event.clientX-drag.x,event.clientY-drag.y);drag.x=event.clientX;drag.y=event.clientY;queueOrbit();});
    function endOrbit(event){if(!drag||event.pointerId!==drag.id)return;const id=drag.id;drag=null;delete surface.dataset.dragging;if(surface.hasPointerCapture(id))surface.releasePointerCapture(id);}
    for(const type of ['pointerup','pointercancel','lostpointercapture'])surface.addEventListener(type,endOrbit);
    resetView.addEventListener('click',()=>{orientation=[1,0,0,0];renderOrbit();});
    resetView.addEventListener('keydown',event=>{const movement={ArrowLeft:[-24,0],ArrowRight:[24,0],ArrowUp:[0,-24],ArrowDown:[0,24]}[event.key];if(!movement)return;event.preventDefault();turn(...movement);renderOrbit();});
    const resize=()=>{setupSurface();setupSection();draw(displayTime);};new ResizeObserver(resize).observe(root.querySelector('.cg-panels'));
    reduced.addEventListener?.('change',stop);document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
    resize();updateText();root.classList.add('is-ready');document.dispatchEvent(new Event('research-figure-ready'));
  }
  document.querySelectorAll('[data-curvature-landscape]').forEach(root=>{
    try{mount(root);}catch(error){
      root.classList.remove('is-ready');
      const host=root.querySelector('.curvature-landscape__interactive');
      if(host)host.hidden=true;
      console.warn('Landscape illustration retains its static fallback.',error);
    }
  });
})();
