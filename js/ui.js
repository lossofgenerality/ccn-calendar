// CCN Calendar · small interface helpers: escaping, dialogs, toasts, menus
// © Computational Classnotes · CC BY-NC-SA 4.0

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Text with web addresses made into links (escaped first, so nothing else becomes markup). */
export function linkify(text) {
  return esc(text).replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/g, u => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`).replace(/\n/g, '<br>');
}

let modalStack = [];
/**
 * Open a dialog. body is HTML; onOpen(root) wires it; returns {root, close}.
 * Esc and the scrim close it unless opts.sticky.
 */
export function modal(title, body, onOpen, opts = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'scrim';
  wrap.innerHTML = `<div class="dialog ${opts.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header class="dialog-head"><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="Close">✕</button></header>
      <div class="dialog-body">${body}</div></div>`;
  document.body.appendChild(wrap);
  const prevFocus = document.activeElement;
  const close = () => { wrap.remove(); modalStack = modalStack.filter(m => m !== api); if (prevFocus && prevFocus.focus) prevFocus.focus(); if (opts.onClose) opts.onClose(); };
  const api = { root: wrap, close };
  modalStack.push(api);
  wrap.addEventListener('click', e => { if (e.target === wrap && !opts.sticky) close(); if (e.target.closest('[data-close]')) close(); });
  if (onOpen) onOpen(wrap.querySelector('.dialog'), close);
  const first = wrap.querySelector('[autofocus], input, select, textarea, button:not([data-close])');
  if (first) setTimeout(() => first.focus(), 30);
  return api;
}
export function closeTopModal() { const m = modalStack[modalStack.length - 1]; if (m) { m.close(); return true; } return false; }
export const anyModal = () => modalStack.length > 0;

export function confirmBox(title, text, okLabel = 'OK', danger = false) {
  return new Promise(res => {
    let answered = false;
    modal(title, `<p>${esc(text)}</p><div class="row end"><button class="btn" data-no>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-yes>${esc(okLabel)}</button></div>`,
      (root, close) => {
        root.querySelector('[data-yes]').onclick = () => { answered = true; close(); res(true); };
        root.querySelector('[data-no]').onclick = () => { answered = true; close(); res(false); };
      }, { onClose: () => { if (!answered) res(false); } });
  });
}

/** Ask which occurrences a change applies to: 'this', 'following' or 'all' (null if cancelled). */
export function scopeBox(verb) {
  return new Promise(res => {
    let v = null;
    modal(`${verb} a repeating event`, `<div class="stack">
       <label class="radio"><input type="radio" name="scope" value="this" checked> This event</label>
       <label class="radio"><input type="radio" name="scope" value="following"> This and following events</label>
       <label class="radio"><input type="radio" name="scope" value="all"> All events</label></div>
       <div class="row end"><button class="btn" data-close>Cancel</button><button class="btn primary" data-ok>OK</button></div>`,
      (root, close) => { root.querySelector('[data-ok]').onclick = () => { v = root.querySelector('input[name=scope]:checked').value; close(); }; },
      { onClose: () => res(v) });
  });
}

export function toast(text, action, ms = 5000) {
  let box = document.getElementById('toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
  const t = document.createElement('div'); t.className = 'toast';
  t.innerHTML = `<span>${esc(text)}</span>` + (action ? `<button class="btn link">${esc(action.label)}</button>` : '');
  if (action) t.querySelector('button').onclick = () => { action.run(); t.remove(); };
  box.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

/** A small menu at an element. items: [{label, run, danger}] */
export function popMenu(anchor, items) {
  document.querySelectorAll('.popmenu').forEach(m => m.remove());
  const m = document.createElement('div'); m.className = 'popmenu'; m.setAttribute('role', 'menu');
  m.innerHTML = items.map((it, i) => it === '-' ? '<hr>' : `<button role="menuitem" data-i="${i}" class="${it.danger ? 'danger' : ''}">${esc(it.label)}</button>`).join('');
  document.body.appendChild(m);
  const r = anchor.getBoundingClientRect();
  m.style.top = Math.min(window.innerHeight - m.offsetHeight - 8, r.bottom + 4) + 'px';
  m.style.left = Math.max(8, Math.min(window.innerWidth - m.offsetWidth - 8, r.left)) + 'px';
  m.addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) { m.remove(); items[+b.dataset.i].run(); } });
  setTimeout(() => document.addEventListener('pointerdown', function off(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('pointerdown', off); } }), 0);
  m.querySelector('button')?.focus();
}

export function download(name, text, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

export const COLOURS = ['#fa8f2b', '#a35206', '#e03e3e', '#d6336c', '#ae3ec9', '#7048e8', '#2b7bfa', '#1098ad', '#0ca678', '#15803d', '#74b816', '#f59f00', '#495057', '#17202b'];
export function colourPicker(name, value) {
  return `<div class="swatches" role="radiogroup" aria-label="Colour">${COLOURS.map(c =>
    `<label class="swatch" style="--c:${c}" title="${c}"><input type="radio" name="${name}" value="${c}" ${c === value ? 'checked' : ''}><span></span></label>`).join('')}</div>`;
}
