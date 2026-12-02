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

// Figure data can arrive after MathJax finishes the article's initial pass.
document.addEventListener('DOMContentLoaded', () => {
  const math = window.MathJax;
  if (!math?.startup?.promise) return;

  let queue = math.startup.promise;
  function typeset(root) {
    const scopes = root.matches?.('[data-figure-math]') ? [root]
      : Array.from(root.querySelectorAll('[data-figure-math]'));
    if (!scopes.length) return;
    queue = queue.then(() => {
      const visible = scopes.filter(node => {
        if (!node.isConnected || node.closest('details:not([open])')) return false;
        const text = node.textContent;
        return text.includes('\\(') || text.includes('\\[');
      });
      if (visible.length) return math.typesetPromise(visible);
    }).catch(error => console.warn('Could not typeset figure math', error));
  }

  document.addEventListener('toggle', event => {
    if (event.target.matches('details[open]')) typeset(event.target);
  }, true);
  document.addEventListener('research-figure-ready', () => typeset(document));
  typeset(document);
}, {once: true});
