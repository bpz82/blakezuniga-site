// checks/lib/t921u-fake-dom.mjs (t921u). NOT a check: a minimal DOM stand-in (just what apps/vinyl-vault/*.js touch) so Node can run the real
// Vinyl Vault code and look at the popup it builds. install() sets globalThis.document / window / location; click()/key() drive listeners.
// piece 3 (t921u): style keeps what is set (and logs custom-property changes in styleLog) so motion can be asserted; nothing else about El changed
export const styleLog = [];
class Style {
  constructor(el) { Object.defineProperty(this, '_el', { value: el, enumerable: false }); Object.defineProperty(this, '_p', { value: {}, enumerable: false }); this.padding = ''; }
  setProperty(k, v) { this._p[k] = String(v); styleLog.push({ el: this._el, op: 'set', prop: k, value: String(v) }); }
  removeProperty(k) { delete this._p[k]; styleLog.push({ el: this._el, op: 'remove', prop: k }); }
  getPropertyValue(k) { return k in this._p ? this._p[k] : ''; }
}
export class El {
  constructor(tag) { this.tagName = String(tag).toUpperCase(); this.children = []; this.parent = null; this.attrs = {}; this.listeners = {}; this.listenerOpts = {}; this.dataset = {}; this.hidden = false; this._text = ''; this._cls = ''; this.style = new Style(this); this.value = ''; this.rect = null; }
  get className() { return this._cls; }
  set className(v) { this._cls = String(v); }
  get classList() { const s = this; return { add: (c) => { if (!s.has(c)) s._cls = (s._cls + ' ' + c).trim(); }, remove: (c) => { s._cls = s._cls.split(/\s+/).filter((x) => x && x !== c).join(' '); }, toggle: (c, f) => { const on = f === undefined ? !s.has(c) : !!f; if (on) { if (!s.has(c)) s._cls = (s._cls + ' ' + c).trim(); } else s._cls = s._cls.split(/\s+/).filter((x) => x && x !== c).join(' '); }, contains: (c) => s.has(c) }; }
  has(c) { return this._cls.split(/\s+/).includes(c); }
  get textContent() { return this._text + this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join(''); }
  set textContent(v) { this._text = String(v); this.children = []; }
  append(...n) { for (const x of n) { if (x instanceof El) { x.remove(); x.parent = this; } this.children.push(x); } }
  replaceChildren(...n) { for (const c of this.children) if (c instanceof El) c.parent = null; this.children = []; this._text = ''; this.append(...n); }
  insertBefore(n, ref) { n.remove(); n.parent = this; const i = ref ? this.children.indexOf(ref) : -1; if (i < 0) this.children.push(n); else this.children.splice(i, 0, n); }
  remove() { if (this.parent) { this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; } }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(t, fn, opts) { (this.listeners[t] = this.listeners[t] || []).push(fn); (this.listenerOpts[t] = this.listenerOpts[t] || []).push(opts); }
  removeEventListener(t, fn) { this.listeners[t] = (this.listeners[t] || []).filter((f) => f !== fn); }
  focus() { globalThis.document.activeElement = this; }
  select() {} setSelectionRange() {}
  getBoundingClientRect() { return this.rect || { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 }; }
  all(pred, out = []) { for (const c of this.children) if (c instanceof El) { if (pred(c)) out.push(c); c.all(pred, out); } return out; }
  querySelector(sel) { const cls = sel.replace(/^.*\./, ''); return this.all((e) => e.has(cls))[0] || null; }
  async dispatch(type, ev = {}) {
    const e = { type, target: this, key: ev.key, preventDefault() {}, stopPropagation() { e.stopped = true; }, ...ev };
    for (const fn of [...(this.listeners[type] || [])]) await fn(e);
    return e;
  }
  click() { return this.dispatch('click'); }
}

export function install(win = {}) {
  const head = new El('head');
  const document = { createElement: (t) => new El(t), createElementNS: (ns, t) => { const e = new El(t); e.namespaceURI = ns; return e; }, head, activeElement: null, execCommand: () => false };
  const wl = {};
  // a browser-like history: entries + index (history.length does not shrink on back(), as in a browser); back() is async like a real traversal and fires popstate
  const hist = { entries: [{ state: null }], index: 0, get length() { return this.entries.length; }, get state() { return this.entries[this.index].state; },
    pushState(state) { this.entries.splice(this.index + 1); this.entries.push({ state }); this.index++; },
    go(n) { const to = this.index + n; if (to < 0 || to >= this.entries.length) return; setTimeout(() => { this.index = to; window.fire('popstate'); }, 0); },
    back() { this.go(-1); }, forward() { this.go(1); } };
  const window = Object.assign(win, {
    history: hist,
    added: [],
    async fire(type) { for (const fn of [...(wl[type] || [])]) await fn({ type }); },
    addEventListener: (t, fn, opts) => { window.added.push({ t, opts }); (wl[t] = wl[t] || []).push(fn); },
    removeEventListener: (t, fn) => { wl[t] = (wl[t] || []).filter((f) => f !== fn); },
    async key(key) { const e = { type: 'keydown', key, preventDefault() {}, stopPropagation() { e.stopped = true; }, target: null }; for (const fn of [...(wl.keydown || [])]) await fn(e); return e; },
  });
  Object.assign(globalThis, { document, window, history: hist, location: { href: 'https://blakezuniga.com/' } });
  return { document, window, head };
}

// visible serialisation: hidden elements are skipped, so a hidden extra control leaves no trace
export function visible(e) {
  if (typeof e === 'string') return e;
  if (e.hidden) return '';
  const a = Object.keys(e.attrs).sort().map((k) => `${k}="${e.attrs[k]}"`).join(' ');
  const props = ['href', 'target', 'rel', 'type', 'src', 'alt', 'placeholder'].filter((k) => e[k] !== undefined).map((k) => `${k}=${JSON.stringify(e[k])}`).join(' ');
  const data = Object.keys(e.dataset).sort().map((k) => `data-${k}=${e.dataset[k]}`).join(' ');
  return `<${e.tagName.toLowerCase()} class="${e.className}" ${a} ${props} ${data}>${e._text}${e.children.map(visible).join('')}</${e.tagName.toLowerCase()}>`;
}

// piece 3 (t921u): switch the browser's motion features on, per test. Off by default, so every older check still sees a browser with none of them.
//   vt: document.startViewTransition (callback runs a tick later, like a frame; finished resolves after it)   animate: El.prototype.animate (Web Animations)
//   reduced: matchMedia('(prefers-reduced-motion: reduce)').matches   throwVt: startViewTransition throws
// Returns { vt: [{names:{old,cb}}], anims: [{el, keyframes, opts, cancelled, finish()}], off() }.
export function motion({ vt = false, animate = false, reduced = false, throwVt = false } = {}) {
  const log = { vt: [], anims: [] };
  globalThis.window.matchMedia = (q) => ({ matches: reduced && /reduced/.test(q) });
  const namesOf = () => { const m = new Map(); for (const e of styleLog) if (e.prop === 'view-transition-name') { if (e.op === 'set') m.set(e.el, e.value); else m.delete(e.el); } return [...m.entries()]; };
  if (vt) {
    globalThis.document.startViewTransition = (cb) => {
      if (throwVt) throw new Error('startViewTransition failed');
      const rec = { names: { old: namesOf() }, ran: false, skipped: false, cssAtCall: globalThis.document.head.children.map((c) => c.textContent) };
      log.vt.push(rec);
      let done; const finished = new Promise((r) => { done = r; });
      setTimeout(async () => { rec.ran = true; await cb(); rec.names.cb = namesOf(); setTimeout(() => { rec.finishedAt = true; done(); }, 30); }, 0);
      return { finished, ready: Promise.resolve(), skipTransition() { rec.skipped = true; } };
    };
  }
  if (animate) {
    El.prototype.animate = function (keyframes, opts) {
      const a = { el: this, keyframes, opts, cancelled: false, onfinish: null, cancel() { a.cancelled = true; }, finish() { if (a.onfinish) a.onfinish(); } };
      log.anims.push(a);
      return a;
    };
  }
  log.off = () => { delete El.prototype.animate; delete globalThis.document.startViewTransition; delete globalThis.window.matchMedia; };
  log.names = namesOf;
  return log;
}
