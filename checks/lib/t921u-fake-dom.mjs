// checks/lib/t921u-fake-dom.mjs (t921u). NOT a check: a minimal DOM stand-in (just what apps/vinyl-vault/*.js touch) so Node can run the real
// Vinyl Vault code and look at the popup it builds. install() sets globalThis.document / window / location; click()/key() drive listeners.
export class El {
  constructor(tag) { this.tagName = String(tag).toUpperCase(); this.children = []; this.parent = null; this.attrs = {}; this.listeners = {}; this.dataset = {}; this.hidden = false; this._text = ''; this._cls = ''; this.style = { setProperty() {}, padding: '' }; this.value = ''; }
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
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  removeEventListener(t, fn) { this.listeners[t] = (this.listeners[t] || []).filter((f) => f !== fn); }
  focus() { globalThis.document.activeElement = this; }
  select() {} setSelectionRange() {}
  getBoundingClientRect() { return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 }; }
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
  const document = { createElement: (t) => new El(t), head, activeElement: null, execCommand: () => false };
  const wl = {};
  const window = Object.assign(win, {
    addEventListener: (t, fn) => { (wl[t] = wl[t] || []).push(fn); },
    removeEventListener: (t, fn) => { wl[t] = (wl[t] || []).filter((f) => f !== fn); },
    async key(key) { const e = { type: 'keydown', key, preventDefault() {}, stopPropagation() { e.stopped = true; }, target: null }; for (const fn of [...(wl.keydown || [])]) await fn(e); return e; },
  });
  Object.assign(globalThis, { document, window, location: { href: 'https://blakezuniga.com/' } });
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
