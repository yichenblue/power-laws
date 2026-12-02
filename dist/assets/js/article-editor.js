/* In-place prose edits. Published copy lives in a separate, versioned file per language. */
(() => {
  'use strict';
  const zh = document.documentElement.lang.startsWith('zh');
  const language = zh ? 'zh' : 'en';
  const say = (chinese, english) => zh ? chinese : english;
  const repo = 'yichenblue/power-laws';
  const filename = 'article-text-' + language + '.json';
  const asset = './assets/data/' + filename;
  const api = 'https://api.github.com/repos/' + repo + '/contents/dist/assets/data/' + filename;
  const localKey = 'power-laws:editor:v1:' + language;
  const toolbar = document.getElementById('copy-toolbar');
  const enter = document.getElementById('copy-edit');
  const publish = document.getElementById('copy-publish');
  const discard = document.getElementById('copy-discard');
  const dialog = document.getElementById('copy-publish-dialog');
  const password = dialog.querySelector('input');
  const status = toolbar.querySelector('[role="status"]');
  const fields = new Map();
  const counts = new Map();
  let published = {}, draft = {};
  let editing = false, publishing = false, loaded = false, storageFailed = false;

  function readDraft() {
    try {
      const data = JSON.parse(localStorage.getItem(localKey) || '{}');
      return Object.fromEntries(Object.entries(data || {}).filter(([,entry]) =>
        entry && ['source','base','text'].every(name => typeof entry[name] === 'string')));
    }
    catch (_) { storageFailed = true; return {}; }
  }
  function storeDraft() {
    try {
      if (Object.keys(draft).length) localStorage.setItem(localKey, JSON.stringify(draft));
      else localStorage.removeItem(localKey);
      storageFailed = false;
    } catch (_) { storageFailed = true; }
  }
  function report(message) {
    const n = Object.keys(draft).length;
    status.textContent = message || (storageFailed ? say('浏览器未能保存草稿，请保持页面打开。','Draft storage unavailable. Keep this tab open.') :
      n ? say('本机草稿 · ' + n + ' 处修改', 'Local draft · ' + n + ' changed') :
      say('点击文字即可修改', 'Click text to edit'));
    publish.disabled = !loaded || !n || publishing;
    discard.hidden = !n;
  }
  function publicText(key, source, records = published) {
    const entry = records[key];
    return entry && entry.source === source && typeof entry.text === 'string' ? entry.text : source;
  }
  function value(key, source) {
    const entry = editing && draft[key];
    return entry && entry.source === source ? entry.text : publicText(key, source);
  }
  function refresh(node, key, source) {
    const text = value(key, source);
    if (node.textContent !== text) node.textContent = text;
    if (editing && !publishing) node.setAttribute('contenteditable', 'plaintext-only');
    else node.removeAttribute('contenteditable');
  }
  function define(key, source) {
    if (!fields.has(key)) fields.set(key, {source, nodes:new Set()});
  }
  function bind(node, key, source) {
    if (node.dataset.copyKey && node.dataset.copyKey !== key) fields.get(node.dataset.copyKey)?.nodes.delete(node);
    define(key, source);
    fields.get(key).nodes.add(node);
    node.dataset.copyKey = key;
    node.classList.add('tex2jax_ignore');
    refresh(node, key, source);
  }
  function refreshAll() {
    for (const [key, field] of fields) for (const node of field.nodes) refresh(node, key, field.source);
    for (const heading of document.querySelectorAll('.page__content h2[id], .page__content h3[id]')) {
      const link = document.querySelector('.reading-guide a[href="#' + CSS.escape(heading.id) + '"]');
      if (link && heading.querySelector('[data-copy-key]') && !heading.querySelector('mjx-container')) {
        if (!link.dataset.copyOriginal) link.dataset.copyOriginal = link.textContent;
        const changed = [...heading.querySelectorAll('[data-copy-key]')].some(n=>n.textContent !== fields.get(n.dataset.copyKey).source);
        link.textContent = changed ? heading.textContent : link.dataset.copyOriginal;
      }
    }
    document.title = document.querySelector('h1.page__title').textContent;
    document.dispatchEvent(new Event('article-copy-change'));
  }
  // Text identity also includes the enclosing section and occurrence. Adding an unrelated
  // paragraph does not move saved edits. Keep math delimiters and inline markup intact.
  function hash(text) {
    let h = 2166136261;
    for (let i=0; i<text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36);
  }
  function markProse() {
    const blocks = document.querySelectorAll('h1.page__title, .page__content :is(h2,h3,h4,p,figcaption,summary,li,th,td)');
    const seen = new WeakSet();
    let section = 'opening';
    for (const block of blocks) {
      if (/^H[23]$/.test(block.tagName) && block.id) section = block.id;
      const region = block.closest('figure[id],details[id],header[id],h2[id],h3[id],h4[id],figcaption[id]')?.id || section;
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      for (const node of nodes) {
        if (seen.has(node) || node.parentElement.closest('script,style,code,pre,svg,math,button,[data-copy-key],[data-figure-number],[data-figure-ref]')) continue;
        seen.add(node);
        const pieces = node.data.split(/(\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\])/g);
        const fragment = document.createDocumentFragment();
        for (let i=0; i<pieces.length; i++) {
          const part = pieces[i];
          if (!part) continue;
          if (i%2 || !/[\p{L}\p{N}]/u.test(part)) { fragment.append(part); continue; }
          const source = part.trim();
          const stem = region + '.' + hash(source);
          const repeat = (counts.get(stem) || 0) + 1;
          counts.set(stem, repeat);
          const span = document.createElement('span');
          bind(span, stem+'.'+repeat, source);
          fragment.append(part.slice(0,part.indexOf(source)), span, part.slice(part.indexOf(source)+source.length));
        }
        node.replaceWith(fragment);
      }
    }
  }
  window.articleCopy = {bind, define, value};
  markProse();
  draft = readDraft();

  function setEditing(on) {
    editing = on;
    document.body.classList.toggle('copy-editing', on);
    enter.hidden = on;
    toolbar.hidden = !on;
    const url = new URL(location.href);
    if (on) url.searchParams.set('edit','1');
    else url.searchParams.delete('edit');
    history.replaceState(null,'',url);
    refreshAll();
    report();
  }
  enter.addEventListener('click',()=>setEditing(true));
  discard.addEventListener('click',()=>{
    if (!confirm(say('放弃这个语言版本的全部本机草稿？','Discard all local drafts for this language?'))) return;
    draft = {};
    storeDraft();
    refreshAll();
    report();
  });
  window.addEventListener('storage', event=>{
    if (event.key !== localKey) return;
    draft = readDraft();
    if (editing) { refreshAll(); report(); }
  });
  document.getElementById('copy-done').addEventListener('click',()=>setEditing(false));
  document.addEventListener('click', event => {
    if (!editing || !event.target.closest('[data-copy-key]')) return;
    if (event.target.closest('a,summary')) event.preventDefault();
  }, true);
  document.addEventListener('beforeinput', event => {
    if (editing && event.target.closest('[data-copy-key]') && ['insertParagraph','insertLineBreak'].includes(event.inputType)) event.preventDefault();
  });
  document.addEventListener('input', event => {
    const node = event.target.closest('[data-copy-key]');
    if (!editing || !node) return;
    const key = node.dataset.copyKey, source = fields.get(key).source;
    const text = node.textContent;
    if (!storageFailed) draft = readDraft();
    const base = draft[key]?.base ?? publicText(key, source);
    if (text === publicText(key, source)) delete draft[key];
    else draft[key] = {source, base, text};
    storeDraft();
    report();
  });
  document.addEventListener('focusout', event => {
    if (editing && event.target.closest('[data-copy-key]')) refreshAll();
  });
  function decodeContent(encoded) {
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(encoded), c=>c.charCodeAt(0))));
  }
  function encodeContent(text) {
    let binary = '';
    for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
    return btoa(binary);
  }
  function readRecords(data) {
    if (data.version !== 1 || !data.text || typeof data.text !== 'object' || Array.isArray(data.text)) throw Error(say('文字文件格式错误。','Invalid article text file.'));
    return data.text;
  }
  const dialogMessage = dialog.querySelector('[role="status"]');
  const confirmButton = dialog.querySelector('[type="submit"]');
  publish.addEventListener('click',()=>{
    dialogMessage.textContent = '';
    dialog.showModal();
    password.focus();
  });
  dialog.querySelector('[data-close]').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('cancel',e=>{ if (publishing) e.preventDefault(); });
  dialog.addEventListener('close',()=>{ password.value=''; });
  dialog.querySelector('form').addEventListener('submit', async event=>{
    event.preventDefault();
    if (publishing || !password.value.trim()) return;
    publishing = true;
    confirmButton.disabled = true;
    dialog.querySelector('[data-close]').disabled = true;
    const headers = {Authorization:'Bearer '+password.value.trim(), Accept:'application/vnd.github+json'};
    password.value = '';
    dialogMessage.textContent = say('正在提交…','Committing…');
    const submitted = {...draft};
    let message;
    try {
      const response = await fetch(api+'?ref=main',{headers,cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
      if (!response.ok) throw Error(say('无法读取仓库，请检查 GitHub 授权。','Cannot read the repository. Check GitHub authorization.'));
      const file = await response.json();
      const remote = readRecords(decodeContent(file.content));
      const merged = {...remote};
      let needsCommit = false;
      for (const [key, edit] of Object.entries(submitted)) {
        const current = publicText(key,edit.source,remote);
        if (current === edit.text) continue;
        if (current !== edit.base || !fields.has(key) || fields.get(key).source !== edit.source) {
          throw Error(say('有文字在别处改过。草稿已保留，请先核对线上版本。','Text changed elsewhere. Your draft is kept. Review the current published version first.'));
        }
        if (edit.text === edit.source) delete merged[key];
        else merged[key] = {source:edit.source,text:edit.text};
        needsCommit = true;
      }
      if (needsCommit) {
        const result = await fetch(api,{method:'PUT',redirect:'error',referrerPolicy:'no-referrer',headers:{...headers,'Content-Type':'application/json'},
          body:JSON.stringify({branch:'main',sha:file.sha,message:'Edit '+language+' blog text on page',
            content:encodeContent(JSON.stringify({version:1,text:merged},null,2)+'\n')})});
        if (!result.ok) throw Error(result.status===409 ? say('仓库刚有新提交，请重试。','The repository changed. Please retry.') :
          say('提交失败，请检查令牌的仓库内容写入权限。','Commit failed. Check the token’s repository Contents write permission.'));
      }
      published = merged;
      if (!storageFailed) draft = readDraft();
      for (const [key,edit] of Object.entries(submitted)) {
        if (draft[key]?.text === edit.text) delete draft[key];
        else if (draft[key]) draft[key].base = edit.text;
      }
      storeDraft();
      dialog.close();
      message = say('已提交到 GitHub，正在等待网站更新。','Committed to GitHub. The site will update after deployment.');
    } catch (error) {
      dialogMessage.textContent = error.message;
    } finally {
      publishing = false;
      confirmButton.disabled = false;
      dialog.querySelector('[data-close]').disabled = false;
      refreshAll();
      report(message);
    }
  });
  fetch(asset,{cache:'no-cache'}).then(r=>{
    if (!r.ok) throw Error();
    return r.json();
  }).then(data=>{
    published = readRecords(data);
    for (const [key,edit] of Object.entries(draft)) if (publicText(key,edit.source) === edit.text) delete draft[key];
    loaded = true;
    enter.hidden = false;
    if (new URL(location.href).searchParams.get('edit') === '1') setEditing(true);
    else refreshAll();
  }).catch(()=>{
    enter.hidden = false;
    enter.disabled = true;
    enter.textContent = say('文字编辑暂不可用，请刷新','Editor unavailable. Reload to retry.');
  });
})();
