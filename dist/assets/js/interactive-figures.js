/* Keep an initial figure link aligned while fonts, math and figures settle. */
(() => {
  const initialHash = location.hash;
  if (!initialHash) return;
  let targetId;
  try { targetId = decodeURIComponent(initialHash.slice(1)); } catch { return; }
  let cancelled = false;
  let frame = 0;
  const cancel = () => { cancelled = true; cancelAnimationFrame(frame); };
  ['pointerdown', 'wheel', 'touchstart', 'keydown'].forEach(type =>
    window.addEventListener(type, cancel, {once: true, passive: true}));
  window.addEventListener('hashchange', cancel, {once: true});
  function align() {
    if (cancelled || location.hash !== initialHash) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (cancelled) return;
      const target = document.getElementById(targetId);
      if (target && target.getBoundingClientRect().height) target.scrollIntoView({block:'start', behavior:'auto'});
    });
  }
  document.addEventListener('research-figure-ready', align);
  window.addEventListener('load', () => {
    Promise.all([document.fonts?.ready, window.MathJax?.startup?.promise]).then(align, align);
  }, {once:true});
})();
