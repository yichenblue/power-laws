/* Align a new deep link, or restore the current reading position on reload. */
(() => {
  const article = document.querySelector('.page__content');
  if (!article) return;
  // Take these lists before MathJax inserts its generated elements.
  const blocks = Array.from(article.children);
  const disclosures = Array.from(article.querySelectorAll('details')).filter(el => !el.closest('figure'));
  const key = 'power-laws:reading-position:' + location.pathname;
  const navigation = performance.getEntriesByType('navigation')[0]?.type;

  function savePosition() {
    // The block's viewport offset stays meaningful when a figure above it changes height.
    let index = -1;
    let top = 0;
    for (const [i, block] of blocks.entries()) {
      const rect = block.getBoundingClientRect();
      if (!rect.height) continue;
      if (rect.top > 0) break;
      index = i;
      top = rect.top;
    }
    const position = { url: location.href, y: window.scrollY, index, id: blocks[index]?.id,
      top, open: disclosures.map(el => el.open) };
    try { sessionStorage.setItem(key, JSON.stringify(position)); } catch { /* Storage is optional. */ }
  }
  window.addEventListener('pagehide', savePosition);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') savePosition();
  });

  const url = location.href;
  let restore;
  if (navigation === 'reload') {
    let saved;
    try { saved = JSON.parse(sessionStorage.getItem(key)); } catch { /* Use browser restoration. */ }
    if (saved?.url !== url || !Number.isFinite(saved.y)) return;
    disclosures.forEach((el, i) => {
      if (typeof saved.open?.[i] === 'boolean') el.open = saved.open[i];
    });
    const block = (saved.id && document.getElementById(saved.id)) || blocks[saved.index];
    restore = () => {
      const rect = block?.getBoundingClientRect();
      const y = rect?.height ? window.scrollY + rect.top - saved.top : saved.y;
      if (Math.abs(window.scrollY - y) > 1) window.scrollTo({ top: y, behavior: 'instant' });
    };
  } else {
    // History traversal already has a position managed by the browser.
    if (navigation === 'back_forward' || !location.hash) return;
    let targetId;
    try { targetId = decodeURIComponent(location.hash.slice(1)); } catch { return; }
    restore = () => {
      const target = document.getElementById(targetId);
      if (target?.getBoundingClientRect().height) target.scrollIntoView({ block: 'start', behavior: 'auto' });
    };
  }

  const controller = new AbortController();
  const options = { signal: controller.signal };
  let frame = 0;
  function align() {
    if (frame || controller.signal.aborted || location.href !== url) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (location.href === url) restore();
    });
  }
  // Charts, fonts and typeset equations can shift text after the browser's initial scroll.
  const observer = navigation === 'reload' && window.ResizeObserver ? new ResizeObserver(align) : null;
  observer?.observe(article);
  function cancel() {
    controller.abort();
    observer?.disconnect();
    cancelAnimationFrame(frame);
  }
  for (const event of ['pointerdown', 'wheel', 'touchstart', 'keydown', 'hashchange', 'popstate', 'pagehide']) {
    window.addEventListener(event, cancel, { ...options, passive: true, capture: true });
  }
  document.addEventListener('research-figure-ready', align, options);
  document.addEventListener('article-copy-change', align, options);
  window.addEventListener('pageshow', align, options);
  window.addEventListener('load', () => {
    Promise.all([document.fonts?.ready, window.MathJax?.startup?.promise]).then(align, align);
  }, options);
  align();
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
