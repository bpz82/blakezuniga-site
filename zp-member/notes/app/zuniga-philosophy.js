/**
 * Zuniga Philosophy (Blake t459u + t460u, 25 Nov 2026). Blake's notebook of notes and quotes, by book.
 * PREVIEW ONLY. Not on the home apps row (t460u): reachable only by direct URL
 *   apps/zuniga-philosophy/index.html      (standalone page)
 *   index.html?zp=1                          (tiny isolated hook, apps/zuniga-philosophy/zp-hook.js)
 *
 * CONTRACT
 * --------
 *   import { mountZunigaPhilosophy } from './zuniga-philosophy.js';
 *   const h = mountZunigaPhilosophy(el, { fullUrl, mountAsk?, onJoin?, onBack?, hash?, scroller? });   // -> { unmount() }
 *
 * MEMBERS PAGE (t803u, Blake t800u/t801u; t807u order): this is the 58fa965 notebook UI put back as the members page (zp-member/notes/app/). THREE tabs,
 * in this order: Feed (the default), Ask (the notes chat), Books. No Search, no Saved, no sample.
 *   fullUrl   the gated library endpoint (GET, same origin; the page passes PATHS.library). The only data source: no sample file. 403 shows the
 *             members-only line; any other failure shows the short error line.
 *   mountAsk  function(host) -> handle | undefined. Fills the Ask view (the page passes the notes chat, shared/zp-chat-ui.js). The host element
 *             is created once and moved between views, so a conversation survives a tab switch. Without it the Ask view is empty. (t807u: the page mounts it with layout 'bar', the central ask bar.)
 *   onJoin    optional. Shows one small "Join" header button (24 h visitors only; the page decides) that calls it.
 *   onBack    optional. Shows a "Close" button that calls it.
 *   hash      optional (default false). true = deep links #zp/{feed|ask|books}, #zp/{bookId}[/{noteId}]. Empty / unknown tab -> Feed.
 *   scroller  optional element that scrolls the app (default: window).
 *   mountEditor optional master-only module contract: mountEditor(context) -> {update(context), unmount()}. A frame passes
 *               {root, view, bookId, library, refresh()}; refresh re-fetches the same gated library and paints it. Without it, nothing changes.
 *   mountNotebooks optional fourth tab, NOTEBOOKS (t1311u): function(host, navigate) -> {update(route), unmount()}. It owns #zp/notebooks and
 *               #zp/notebook/{id} inside its one host element (kept between visits, like Ask). Without it there is no tab and no route.
 *
 * This app is its own failure domain. mountZunigaPhilosophy never throws: a bad fetch shows a short message in `el` and logs
 * console.warn('[zuniga-philosophy] ...'). unmount() aborts fetches, removes listeners and the injected <style>, empties `el`.
 * No secrets, no third-party requests, no analytics. Nothing is stored on the device.
 *
 * TYPOGRAPHY (hard rule, Blake 25 Nov 2026): every quote / note body, blurb, aside and attribution is set in BODY_FONT
 * ('Times New Roman', Times, serif). Everything else (title, nav, buttons, search, book titles, authors, counts, session
 * metadata, empty states, errors) is UI_FONT (Zuniga Mission v3). Font families are only ever set with `font-family:`.
 */

import { safeAmazon, safeCover } from '../../../shared/zp-book-links.js';
import { buildQuoteAnalysisQuestion } from '../../../shared/zp-chat-history.js';
import { isSessionContinuation, sessionLabel, sessionLineId, sessionLineText } from '../../../shared/zp-session-lines.js';
export { safeAmazon, safeCover, sessionLabel };

export const BODY_FONT = "'Times New Roman', Times, serif";
export const UI_FONT = "'Zuniga Mission', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const FONT_URL = new URL('../../../assets/fonts/ZunigaMission-Regular-v3.woff2', import.meta.url).href;
export const VIEWS = ['feed', 'ask', 'books'];
const FEED_BATCH = 12;
const FEED_MAX_CARDS = 240;
const LOG = '[zuniga-philosophy]';

export const CSS = `
@font-face{font-family:'Zuniga Mission';src:url("${FONT_URL}") format('woff2');font-weight:400;font-style:normal;font-display:swap}
.zp{--zp-accent:var(--zp-oxblood);--zp-bg:#f7f1e6;--zp-paper:#fffaf0;--zp-ink:#2a221d;--zp-ink-hi:#1a1512;--zp-dim:rgba(42,34,29,.66);--zp-line:rgba(42,34,29,.16);
  box-sizing:border-box;min-height:100%;color:var(--zp-ink);background:var(--zp-bg);font-family:${UI_FONT};font-size:15px;line-height:1.4;
  letter-spacing:.02em;-webkit-font-smoothing:antialiased}
.zp *{box-sizing:border-box}
.zp button,.zp input,.zp select{font-family:inherit;font-size:inherit;letter-spacing:inherit;color:inherit}
.zp-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.zp-head{position:sticky;top:0;z-index:5;display:flex;flex-wrap:wrap;align-items:center;gap:10px 18px;padding:14px 18px 12px;
  background:rgba(247,241,230,.95);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border-bottom:1px solid var(--zp-line)}
.zp-brand{display:flex;align-items:baseline;gap:12px;flex:1 1 auto;min-width:0}
.zp-title{margin:0;font-family:${UI_FONT};font-weight:400;font-size:22px;letter-spacing:.08em;text-transform:uppercase;color:var(--zp-ink-hi);white-space:nowrap}
.zp-nav{display:flex;gap:6px;flex-wrap:wrap}
.zp-nav button,.zp-btn{min-height:40px;padding:6px 16px;margin:0;background:rgba(42,34,29,.05);border:1px solid var(--zp-line);border-radius:999px;
  font-family:${UI_FONT};font-size:13px;letter-spacing:.08em;text-transform:uppercase;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.zp-nav button:hover,.zp-btn:hover{background:rgba(42,34,29,.11)}
.zp-nav button[aria-current="page"]{background:var(--zp-accent);border-color:transparent;color:#fffaf0}
.zp-nav button:focus-visible,.zp-btn:focus-visible,.zp-card:focus-visible,.zp-credit:focus-visible{outline:2px solid var(--zp-accent);outline-offset:2px}
.zp-close{margin-left:auto}
.zp-joinbtn{margin-left:auto;min-height:32px;padding:3px 12px;background:none;font-size:12px;letter-spacing:.1em;color:var(--zp-dim)}
.zp-joinbtn[data-trial]{min-height:44px;padding:8px 18px;white-space:nowrap;border-radius:999px;background:var(--zp-oxblood);border-color:var(--zp-oxblood);color:var(--zp-on-oxblood)}
.zp-joinbtn[data-trial]:hover{background:var(--zp-oxblood-deep);border-color:var(--zp-oxblood-deep)}
@media (max-width:520px){.zp-head--notebooks .zp-brand{min-height:46px;align-items:center}
  .zp-head--notebooks .zp-nav{flex:0 0 calc(100% + 104px);margin:0 -52px;flex-wrap:nowrap;gap:5px}.zp-head--notebooks .zp-nav button{padding:6px 10px;letter-spacing:.05em}}
@media (max-width:359px){.zp-head--notebooks .zp-nav{gap:3px}.zp-head--notebooks .zp-nav button{padding:6px 7px;font-size:12px;letter-spacing:.02em}}
@media (max-width:520px){.zp-brand{flex:1 1 100%;display:grid;grid-template-columns:minmax(0,1fr);justify-items:center;gap:8px}.zp-title{justify-self:center;text-align:center}.zp-joinbtn{justify-self:center;margin-left:0}.zp-nav{flex:1 1 100%;justify-content:center}}
.zp-main{max-width:1180px;margin:0 auto;padding:18px 18px 64px}
.zp-msg{margin:28px 0;font-family:${UI_FONT};color:var(--zp-dim);text-align:center}
.zp-empty{margin:28px 0;font-family:${UI_FONT};color:var(--zp-dim);text-align:center;letter-spacing:.04em}
.zp-bq{display:block;width:100%;margin:0;padding:16px 22px;min-height:58px;color:var(--zp-ink-hi);background:var(--zp-paper);
  border:1px solid rgba(42,34,29,.28);border-radius:999px;font-family:${UI_FONT};font-size:20px;letter-spacing:.04em;outline:none;
  -webkit-appearance:none;appearance:none}
.zp-bq{min-height:46px;padding:10px 18px;font-size:16px;flex:1 1 240px;width:auto}
.zp-bq::placeholder{color:rgba(42,34,29,.5);font-family:${UI_FONT}}
.zp-bq:focus{border-color:var(--zp-accent)}
.zp-sub{margin:26px 4px 10px;font-family:${UI_FONT};font-size:12px;font-weight:400;letter-spacing:.14em;text-transform:uppercase;color:var(--zp-dim)}
.zp-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:14px}
.zp-item{position:relative;margin:0;padding:16px 52px 14px 20px;background:var(--zp-paper);border-left:2px solid rgba(184,58,40,.6);
  border-radius:0 12px 12px 0}
.zp-item--note{background:rgba(184,58,40,.07);border-left:2px solid rgba(184,58,40,.3);border-radius:12px}
.zp-item--flash{animation:zp-flash 1.8s ease}
@keyframes zp-flash{0%,30%{box-shadow:0 0 0 2px var(--zp-accent)}100%{box-shadow:0 0 0 0 transparent}}
.zp-tag{display:inline-block;margin:0 0 6px;font-family:${UI_FONT};font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--zp-accent)}
.zp-starmark{font-family:${UI_FONT};color:var(--zp-accent);margin-right:6px}
.zp-text{margin:0;font-family:${BODY_FONT};font-size:19px;line-height:1.5;letter-spacing:0;color:var(--zp-ink-hi);white-space:pre-wrap;overflow-wrap:break-word}
.zp-item--star .zp-text{font-weight:700}
.zp-attr{margin:8px 0 0;font-family:${BODY_FONT};font-size:16px;font-style:italic;letter-spacing:0;color:var(--zp-dim)}
.zp-aside{margin:10px 0 0;padding:8px 12px;border-radius:8px;background:rgba(42,34,29,.05)}
.zp-aside .zp-tag{margin:0 8px 0 0}
.zp-aside-text{font-family:${BODY_FONT};font-size:16px;font-style:italic;letter-spacing:0;color:var(--zp-ink);white-space:pre-wrap;overflow-wrap:break-word}
.zp-credit{display:flex;flex-wrap:wrap;gap:2px 10px;align-items:baseline;margin:12px 0 0;padding:0;background:none;border:0;text-align:left;cursor:pointer;
  font-family:${UI_FONT}}
.zp-credit-title{font-family:${UI_FONT};font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--zp-ink-hi)}
.zp-credit-author{font-family:${UI_FONT};font-size:13px;letter-spacing:.04em;color:var(--zp-dim)}
.zp-credit:hover .zp-credit-title{color:var(--zp-accent)}
.zp-session{margin:26px 4px 2px;font-family:${UI_FONT};font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:var(--zp-dim)}
.zp-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:0 0 18px}
.zp-sort{display:flex;gap:6px;flex-wrap:wrap}
.zp-btn[aria-pressed="true"]{border-color:var(--zp-accent);color:var(--zp-ink-hi);background:rgba(184,58,40,.13)}
.zp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:28px 18px}
@media (min-width:700px){.zp-grid{grid-template-columns:repeat(auto-fill,minmax(176px,1fr))}}
.zp-letter{grid-column:1/-1;margin:8px 0 -10px;font-family:${UI_FONT};font-size:20px;letter-spacing:.1em;color:var(--zp-accent);
  border-bottom:1px solid var(--zp-line);padding-bottom:4px}
.zp-card{display:block;width:100%;margin:0;padding:0;background:none;border:0;text-align:left;cursor:pointer;font-family:${UI_FONT};
  touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.zp-card[hidden]{display:none}
.zp-cover{position:relative;display:flex;flex-direction:column;justify-content:space-between;aspect-ratio:2/3;width:100%;padding:16px 14px;overflow:hidden;
  isolation:isolate;border-radius:4px 8px 8px 4px;border:1px solid rgba(42,34,29,.18);
  background:linear-gradient(160deg,hsl(var(--zp-h,8) 42% 90%),hsl(var(--zp-h,8) 34% 82%) 70%,hsl(var(--zp-h,8) 30% 76%));
  box-shadow:inset 6px 0 10px rgba(42,34,29,.14),0 6px 16px rgba(42,34,29,.22);transition:transform .2s ease}
.zp-cover::after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;background-image:var(--zp-grain,none);background-size:96px 96px;opacity:.12}
.zp-cover-img{position:absolute;inset:0;z-index:1;width:100%;height:100%;object-fit:cover;display:block;background:var(--zp-paper)}
.zp-card:hover .zp-cover{transform:scale(1.04)}
.zp-cover-title{font-family:${UI_FONT};font-size:17px;line-height:1.15;letter-spacing:.07em;text-transform:uppercase;color:var(--zp-ink-hi);
  overflow-wrap:break-word;hyphens:auto}
.zp-cover-rule{display:block;width:34px;height:2px;margin:12px 0;background:var(--zp-accent)}
.zp-cover-author{font-family:${UI_FONT};font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:var(--zp-dim)}
.zp-cover-mark{font-family:${UI_FONT};font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:rgba(42,34,29,.45)}
.zp-cap{display:block;margin-top:9px}
.zp-cap-title,.zp-cap-author,.zp-cap-count{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:${UI_FONT}}
.zp-cap-title{font-size:14px;letter-spacing:.05em;color:var(--zp-ink-hi)}
.zp-cap-author{font-size:12px;letter-spacing:.04em;color:var(--zp-dim)}
.zp-cap-count{font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:rgba(42,34,29,.55);margin-top:2px}
.zp-grid--list{grid-template-columns:1fr;gap:0}
.zp-grid--list .zp-letter{margin:18px 0 6px}
.zp-grid--list .zp-card{display:flex;align-items:center;gap:14px;padding:10px 4px;border-bottom:1px solid var(--zp-line)}
.zp-grid--list .zp-card[hidden]{display:none}
.zp-grid--list .zp-cover{width:44px;flex:0 0 44px;padding:4px}
.zp-grid--list .zp-cover>*:not(.zp-cover-img){display:none}
.zp-grid--list .zp-cap{flex:1 1 auto;min-width:0;margin:0;display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1.2fr) auto;gap:12px;align-items:baseline}
.zp-grid--list .zp-card:hover .zp-cover{transform:none}
.zp-book{max-width:760px;margin:0 auto}
.zp-book-head{display:flex;gap:22px;align-items:flex-end;margin:16px 0 26px}
.zp-book-head .zp-cover{width:150px;flex:0 0 150px}
.zp-book-title{margin:0;font-family:${UI_FONT};font-weight:400;font-size:28px;line-height:1.15;letter-spacing:.06em;text-transform:uppercase;color:var(--zp-ink-hi)}
.zp-book-author{margin:6px 0 0;font-family:${UI_FONT};font-size:16px;letter-spacing:.05em;color:var(--zp-dim)}
.zp-meta{margin:10px 0 0;font-family:${UI_FONT};font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:rgba(42,34,29,.58)}
@media (max-width:520px){.zp-book-head{flex-direction:column;align-items:flex-start}.zp-book-head .zp-cover{width:120px;flex-basis:auto}.zp-title{font-size:18px}}
.zp-blurb{margin:0 0 22px;padding:18px 20px;border-radius:12px;background:rgba(184,58,40,.06);border:1px solid rgba(184,58,40,.25)}
.zp-blurb-text{margin:0;font-family:${BODY_FONT};font-size:19px;line-height:1.55;letter-spacing:0;font-style:italic;color:var(--zp-ink-hi)}
.zp-buy{display:inline-block;margin:14px 0 0;padding:10px 20px;min-height:40px;background:var(--zp-accent);color:var(--zp-on-oxblood);border:1px solid var(--zp-accent);border-radius:999px;
  font-family:${UI_FONT};font-size:13px;letter-spacing:.1em;text-transform:uppercase;text-decoration:none}
.zp-buy:hover{background:var(--zp-oxblood-deep);border-color:var(--zp-oxblood-deep)}
.zp-buy:focus-visible{outline:2px solid var(--zp-accent);outline-offset:2px}
.zp-pager{display:flex;justify-content:space-between;gap:10px;margin:30px 0 0}
.zp-pager .zp-btn{max-width:48%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.zp-back{margin:0 0 4px}
/* t471u Feed thumb: mobile uses a deterministic two-column grid with text at the start of column 1 and the thumb at the bottom of column 2.
   Credit / attribution / aside follow the body. Desktop display:contents places the thumb in the left card column and text in the right.
   The card's right padding (52px) keeps the thumb clear of the star. */
.zp-feed-body{display:grid;grid-template-columns:minmax(0,1fr) 42px;column-gap:14px;align-items:end}
.zp-feed-flow{display:block;min-width:0;grid-column:1;align-self:start}
.zp-feed-thumb{position:relative;display:flex;flex-direction:column;justify-content:space-between;box-sizing:border-box;width:42px;aspect-ratio:2/3;grid-column:2;align-self:end;margin:0;padding:4px 3px;overflow:hidden;
  isolation:isolate;border-radius:2px 4px 4px 2px;border:1px solid rgba(42,34,29,.18);
  background:linear-gradient(160deg,hsl(var(--zp-h,8) 42% 90%),hsl(var(--zp-h,8) 34% 82%) 70%,hsl(var(--zp-h,8) 30% 76%));box-shadow:inset 2px 0 3px rgba(42,34,29,.14),0 2px 5px rgba(42,34,29,.18)}
.zp-feed-thumb-img{position:absolute;inset:0;z-index:1;width:100%;height:100%;object-fit:cover;display:block;background:var(--zp-paper)}
.zp-thumb-title{font-family:${UI_FONT};font-size:5.5px;line-height:1.15;letter-spacing:.04em;text-transform:uppercase;color:var(--zp-ink-hi);overflow:hidden;overflow-wrap:break-word;max-height:30px}
.zp-thumb-rule{display:block;width:10px;height:1px;margin:2px 0;background:var(--zp-accent)}
.zp-thumb-author{font-family:${UI_FONT};font-size:4px;letter-spacing:.06em;text-transform:uppercase;color:var(--zp-dim);overflow:hidden;max-height:10px}
.zp-item--thumb{cursor:pointer}
@media (min-width:701px){
  .zp-item--thumb{display:grid;grid-template-columns:42px minmax(0,1fr);column-gap:16px;align-content:start;padding-bottom:12px}
  .zp-item--thumb .zp-feed-body,.zp-item--thumb .zp-feed-flow{display:contents}
  .zp-item--thumb .zp-feed-thumb{grid-column:1;grid-row:1 / span 5;align-self:start;justify-self:start;margin:0}
  .zp-item--thumb .zp-feed-flow>.zp-tag,.zp-item--thumb .zp-feed-flow>.zp-text,.zp-item--thumb>.zp-attr,.zp-item--thumb>.zp-aside,.zp-item--thumb>.zp-credit{grid-column:2}
  .zp-item--thumb>.zp-credit{justify-self:start}
  .zp .zp-item--thumb>.zp-quote-actions{grid-column:2;justify-self:start}
  .zp-item--thumb>.zpe-inline-form{grid-column:1/-1}
}
.zp-feed-bar{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:0 0 16px}
.zp-feed-more{display:flex;justify-content:center;margin:22px 0 0}
`;

/* ---------- pure helpers (exported for Node checks) ---------- */

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const str = (v) => (typeof v === 'string' ? v : '');

export const DEFAULT_META_URL = new URL('./data/books-meta.json', import.meta.url).href;
export const DEFAULT_COVERS_BASE = new URL('./', import.meta.url).href;

/** Merge books-meta.json ({ books: [{ id, cover, amazon }] }) onto a normalized library. Unknown fields ignored. */
export function mergeMeta(lib, meta) {
  const rows = meta && Array.isArray(meta.books) ? meta.books : [];
  const byId = new Map();
  for (const r of rows) if (r && typeof r === 'object' && str(r.id)) byId.set(r.id, r);
  for (const b of lib.books) {
    const r = byId.get(b.id);
    if (!r) continue;
    const c = safeCover(r.cover), a = safeAmazon(r.amazon);
    if (c && b.coverEdited !== true) b.cover = c;
    if (a && b.amazonEdited !== true) b.amazon = a;
  }
  return lib;
}

/** Clean the library JSON (GET fullUrl) into { books, noteCount, fullNoteCount }. Malformed rows are skipped. */
export function normalizeLibrary(json) {
  const raw = json && Array.isArray(json.books) ? json.books : Array.isArray(json) ? json : [];
  const books = [];
  const seen = new Set();
  raw.forEach((b, i) => {
    if (!b || typeof b !== 'object') return;
    const id = str(b.id).trim();
    const title = str(b.title).trim();
    if (!id || !title || seen.has(id)) return;
    seen.add(id);
    const notes = (Array.isArray(b.notes) ? b.notes : [])
      .filter((n) => n && typeof n === 'object' && str(n.id) && str(n.text).trim())
      .map((n) => ({
        id: n.id,
        text: n.text,
        kind: n.kind === 'note' ? 'note' : 'quote',
        role: n.role === 'blurb' ? 'blurb' : undefined,
        starred: n.starred === true,
        aside: str(n.aside),
        attribution: str(n.attribution),
        session: n.session && typeof n.session === 'object' ? n.session : null,
        ...(typeof n.sessionLine === 'string' ? { sessionLine: n.sessionLine } : {}),
      }));
    const full = Number.isFinite(b.full_note_count) && b.full_note_count >= notes.length ? b.full_note_count : notes.length;
    books.push({
      id, title, author: str(b.author).trim(), blurb: str(b.blurb), private: b.private === true,
      toc_page: Number.isFinite(b.toc_page) ? b.toc_page : 1e6 + i, order: i,
      notes, fullCount: full,
      cover: safeCover(b.cover), amazon: safeAmazon(b.amazon),
      ...(b.coverEdited === true ? { coverEdited: true } : {}),
      ...(b.amazonEdited === true ? { amazonEdited: true } : {}),
    });
  });
  books.sort((a, b) => a.toc_page - b.toc_page || a.order - b.order);
  const noteCount = books.reduce((s, b) => s + b.notes.length, 0);
  const fullNoteCount = books.reduce((s, b) => s + b.fullCount, 0);
  return { books, noteCount, fullNoteCount };
}

/**
 * Load the notebook from fullUrl (the gated library endpoint); there is no sample and no second source.
 * Never throws. Returns { books, ... } or { books: [], error } (403 adds forbidden: true; { aborted: true } if the signal aborted).
 */
export async function loadLibrary(opts = {}) {
  const f = opts.fetch || (typeof fetch === 'function' ? fetch : null);
  const tries = [];
  if (opts.fullUrl) tries.push(opts.fullUrl);
  let lastErr = 'no fetch';
  for (const url of tries) {
    if (opts.signal && opts.signal.aborted) return { books: [], aborted: true };
    try {
      if (!f) throw new Error('fetch unavailable');
      const r = await f(url, { signal: opts.signal, credentials: 'same-origin', headers: { Accept: 'application/json' } });
      if (r && r.status === 403) return { books: [], error: 'HTTP 403', forbidden: true };
      if (!r || !r.ok) throw new Error('HTTP ' + (r ? r.status : '?'));
      const lib = normalizeLibrary(await r.json());
      if (!lib.books.length) throw new Error('no books in ' + url);
      await loadMeta(lib, opts, f);
      return lib;
    } catch (err) {
      if (opts.signal && opts.signal.aborted) return { books: [], aborted: true };
      lastErr = (err && err.message) || String(err);
      console.warn(LOG, 'could not load', url, lastErr);
    }
  }
  return { books: [], error: lastErr };
}

/** Fetch the metadata-only books-meta.json (covers + amazon links). Missing/bad meta is fine: typographic covers, no buy button. */
async function loadMeta(lib, opts, f) {
  if (opts.metaUrl === false || opts.metaUrl === null) return;
  try {
    const r = await f(opts.metaUrl || DEFAULT_META_URL, { signal: opts.signal, credentials: 'same-origin', headers: { Accept: 'application/json' } });
    if (r && r.ok) mergeMeta(lib, await r.json());
  } catch { /* optional */ }
}

export function countLabel(n) {
  return `${n} ${n === 1 ? 'note' : 'notes'}`;
}

const ARTICLE = /^(the|a|an)\s+/i;
const titleKey = (b) => b.title.replace(ARTICLE, '').replace(/^[^\p{L}\p{N}]+/u, '');
const authorKey = (b) => {
  const parts = b.author.split(/\s+/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : '';
};
const cmp = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });

/** mode: 'toc' (notebook order, toc_page), 'title' (A-Z, leading The/A/An ignored), 'author' (surname, no author last). */
export function sortBooks(books, mode = 'toc') {
  const list = books.slice();
  if (mode === 'title') list.sort((a, b) => cmp(titleKey(a), titleKey(b)) || a.toc_page - b.toc_page);
  else if (mode === 'author') {
    list.sort((a, b) => {
      const ka = authorKey(a), kb = authorKey(b);
      if (!ka !== !kb) return ka ? -1 : 1;
      return cmp(ka, kb) || cmp(a.author, b.author) || cmp(titleKey(a), titleKey(b));
    });
  } else list.sort((a, b) => a.toc_page - b.toc_page || a.order - b.order);
  return list;
}

export function letterFor(book, mode) {
  if (mode === 'title') return (titleKey(book)[0] || '#').toUpperCase();
  if (mode === 'author') { const k = authorKey(book); return k ? k[0].toUpperCase() : 'No author'; }
  return '';
}

// Case-insensitive folding that keeps string length (so match offsets map back for highlighting).
export function fold(s) {
  const out = String(s || '').replace(/[\u2018\u2019\u02BC]/g, "'").replace(/[\u201C\u201D]/g, '"').toLowerCase();
  return out.length === String(s || '').length ? out : String(s || '').toLowerCase();
}
export function terms(q) {
  return fold(q).split(/\s+/).map((t) => t.trim()).filter(Boolean).slice(0, 8);
}

export function bookMatches(book, ts) {
  if (!ts.length) return true;
  const hay = fold(book.title + '\n' + book.author);
  return ts.every((t) => hay.includes(t));
}

/** Fisher-Yates. */
export function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const feedItemKey = ({ book, note }) => `${book.id}\u0000${note.id}`;

/** Endless feed: every item once per pass (shuffled), then a new pass; a new pass never starts with the item that ended the last. */
export function makeFeed(items, rng = Math.random) {
  let order = shuffle(items, rng), pos = 0, last = null;
  return {
    next(n) {
      const out = [];
      if (!items.length) return out;
      while (out.length < n) {
        if (pos >= order.length) {
          order = shuffle(items, rng); pos = 0;
          if (order.length > 1 && order[0] === last) { const j = 1 + Math.floor(rng() * (order.length - 1)); [order[0], order[j]] = [order[j], order[0]]; }
        }
        last = order[pos++];
        out.push(last);
      }
      return out;
    },
    // A master edit swaps in fresh book / note objects without losing the remaining shuffled order or the visible cards.
    replaceItems(nextItems, visibleKeys = []) {
      const byKey = new Map(nextItems.map((item) => [feedItemKey(item), item]));
      const known = new Set(items.map(feedItemKey));
      const visible = new Set(visibleKeys);
      order = order.slice(pos).map((item) => byKey.get(feedItemKey(item))).filter(Boolean);
      const queued = new Set(order.map(feedItemKey));
      const additions = nextItems.filter((item) => !known.has(feedItemKey(item)) && !visible.has(feedItemKey(item)) && !queued.has(feedItemKey(item)));
      order.push(...shuffle(additions, rng));
      items = nextItems;
      pos = 0;
      if (order.length > 1 && last && feedItemKey(order[0]) === feedItemKey(last)) [order[0], order[1]] = [order[1], order[0]];
    },
  };
}

/** Feed items: every note except the per-book blurb ("Blake · on this book"), which lives only on that book's page (t463u). */
export function allItems(lib) {
  const out = [];
  for (const book of (lib && lib.books) || []) for (const note of book.notes) if (note.role !== 'blurb') out.push({ book, note });
  return out;
}

function hue(id) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return [8, 18, 28, 345, 200, 215, 160, 35, 280, 0][h % 10];
}

/* pt883u (Blake t884u, Dec 8 2026, option b): the data's session.label is two different things. THE ONE LIST below is the first kind: where / when he read
   (places, dates, trips, the book's own name repeated), 95 occurrences / 73 (book, label) pairs in 26 books. Those are no longer printed as headings; no
   note is lost (they were never notes). Every OTHER session label in a book (46 of them: his own note lines that the import mistook for headings, e.g. a
   poem line or "Plan:") is printed as an ordinary note line (renderItem, the same card as his other notes) right where the heading used to be.
   The list holds places and dates only, never note text, so no private note words live in this file. Keyed by book id + exact label, so the same
   text in another book is not touched. Render-only: the data files are not changed. Feed / Ask / search never printed headings and are unchanged. */
const HIDDEN_SESSION_LABELS = {
  "meditations": ["Meditations 2022", "3/13/2022 -20:39-", "Aspen,CO", "Wiscasset, ME"],
  "cant-hurt-me": ["Goggins Book"],
  "the-lean-startup": ["Foco,CO", "Foco, CO"],
  "think-and-grow-rich": ["6/21/2023 …", "Aspen,CO", "Aspen, CO", "Foco", "Foco, CO", "Ride to CO from TX", "New Mexico"],
  "chronicles-volume-1": ["Bob Dylan book", "Bob Dylan Book"],
  "the-fountainhead": ["Florida"],
  "far-and-away": ["Foco, CO", "Neil Peart Book", "Far and Away, Neil Peart"],
  "brothers-karamasov": ["Brothers Karamazov", "The Brothers Karamazov"],
  "purple-cow": ["Foco, CO"],
  "38-letters-from-rockefeller-to-his-son": ["Foco, CO", "Ride to Texas (NM)", "Rockefeller book", "Rockefeller Letters"],
  "its-a-long-story": ["Willie Nelson Book"],
  "take-me-home": ["John Denver Book"],
  "freddie-mercury-a-life-in-his-own-words": ["Freddy Mercury book", "Freddy Mercury Book", "Freddie Mercury Book"],
  "atlas-shrugged": ["Augusta, ME", "Winter House", "Parents House", "Lisbon, ME", "Colorado Springs, CO", "Brunswick, ME", "Plane back to ME from CO", "Brunswick,ME", "Orrs Island,ME", "Orrs Island, ME", "Piano House", "Airplane to CO"],
  "gary-moore-the-official-biography": ["Gary Moore Book"],
  "greenlights": ["Green Lights", "Winter House", "Airplane back to CO", "Parents house", "Parents House"],
  "poetics": ["Winter House"],
  "millionaire-real-estate-investor": ["Parents House, CO", "Brunswick, ME"],
  "the-art-of-loving": ["Brunswick, ME", "Sam’s House", "Brunswick,ME", "Colorado Springs, CO"],
  "moonwalking-with-einstein": ["Brunswick, ME"],
  "jj-cale-guitar-player-magazine-interview": ["@jj-cale-guitar-player-magazine-interview-n0001"],   // "@<note id>" = the label that note carries (a 31-char label is kept out of this file)
  "peter-green": ["Peter Green Book"],
  "the-wealthy-gardener": ["Brunswick, ME", "Topsham, ME", "Brunswick,ME", "Orrs Island,ME", "Topsham,ME", "Piano House, Orrs Island"],
  "how-to-outwit-the-devil": ["Outwit the Devil"],
  "how-to-make-a-few-billion-dollars": ["Few Billion"],
  "extras": '*',   // all 5 labels of Extras are the titles of the videos / sources the notes came from: none is a note line
};
export function isHiddenSessionLabel(bookId, label, noteId) {
  const L = Object.prototype.hasOwnProperty.call(HIDDEN_SESSION_LABELS, bookId) ? HIDDEN_SESSION_LABELS[bookId] : null;
  return L === '*' || (!!L && (L.includes(label) || (!!noteId && L.includes('@' + noteId))));
}

/* ---------- render (pure: data -> HTML string) ---------- */

export function renderCover(book, base) {
  const img = book.cover
    ? `<img class="zp-cover-img" src="${esc(new URL(book.cover, base || DEFAULT_COVERS_BASE).href)}" alt="${esc(book.title + (book.author ? ' by ' + book.author : ''))}" loading="lazy" decoding="async">`
    : '';
  return `<span class="zp-cover" style="--zp-h:${hue(book.id)}"${book.cover ? '' : ' aria-hidden="true"'}>${img}<span class="zp-cover-title">${esc(book.title)}</span>` +
    `<span><span class="zp-cover-rule"></span><span class="zp-cover-author">${esc(book.author || 'Notebook')}</span></span>` +
    `<span class="zp-cover-mark">Zuniga Philosophy</span></span>`;
}

/** Small book photo for a Feed card (t469u): bottom-right with wrap on phones, a left profile-style column on desktop. Typographic cover always present underneath; the jacket <img> (if any) covers it. */
export function renderFeedThumb(book, base) {
  const img = book.cover
    ? `<img class="zp-feed-thumb-img" src="${esc(new URL(book.cover, base || DEFAULT_COVERS_BASE).href)}" alt="${esc(book.title + (book.author ? ' by ' + book.author : ''))}" loading="lazy" decoding="async">`
    : '';
  return `<span class="zp-feed-thumb" style="--zp-h:${hue(book.id)}"${book.cover ? '' : ' aria-hidden="true"'}>${img}<span class="zp-thumb-title">${esc(book.title)}</span>` +
    `<span><span class="zp-thumb-rule"></span><span class="zp-thumb-author">${esc(book.author || 'Notebook')}</span></span></span>`;
}

/** One passage. opts: { credit: show book credit, thumb: Feed-only book photo (phone bottom-right wrap; desktop left column) } */
export function renderItem(book, note, opts = {}) {
  const isNote = note.kind === 'note';
  const cls = 'zp-item ' + (isNote ? 'zp-item--note' : 'zp-item--quote') + (note.starred ? ' zp-item--star' : '') + (opts.thumb ? ' zp-item--thumb' : '');
  if (note.role === 'blurb') return ''; // never a feed / search / saved card (t463u)
  let h = `<li class="${cls}" data-note-id="${esc(note.id)}">`;
  let flow = '';
  if (isNote || note.starred || book.private) {
    flow += `<span class="zp-tag">${note.starred ? '<span class="zp-starmark" aria-label="Starred">★</span>' : ''}${isNote ? 'Blake' : note.starred ? 'Starred' : ''}${book.private ? '<span class="zp-private-indicator">Private</span>' : ''}</span>`;
  }
  flow += `<p class="zp-text">${esc(note.text)}</p>`;
  if (opts.thumb) h += `<div class="zp-feed-body"><div class="zp-feed-flow">${flow}</div>${renderFeedThumb(book)}</div>`;
  else h += flow;
  if (note.attribution) h += `<p class="zp-attr">— ${esc(note.attribution)}</p>`;
  if (note.aside) h += `<p class="zp-aside"><span class="zp-tag">Blake</span><span class="zp-aside-text">${esc(note.aside)}</span></p>`;
  if (opts.credit) {
    h += `<button type="button" class="zp-credit" data-act="open" data-book="${esc(book.id)}" data-note="${esc(note.id)}">` +
      `<span class="zp-credit-title">${esc(book.title)}</span>${book.author ? `<span class="zp-credit-author">${esc(book.author)}</span>` : ''}</button>`;
  }
  if (!isNote && !String(note.id).endsWith('-line')) {
    const askQuote = `<button type="button" class="zp-btn zp-quote-ask" data-act="ask-quote" data-book="${esc(book.id)}" data-note="${esc(note.id)}">What does this mean?</button>`;
    const handwritten = opts.anchors && opts.anchors[note.id]
      ? `<button type="button" class="zp-btn zp-quote-handwritten" data-act="open-notebook-anchor" data-note="${esc(note.id)}">See handwritten</button>`
      : '';
    h += handwritten ? '<span class="zp-quote-actions">' + askQuote + handwritten + '</span>' : askQuote;
  }
  return h + '</li>';
}

// pt880u (Blake Dec 8): the Join pill of a TRIAL user shows the hours left. msLeft = server expiry minus now. Hours floor ("19 HRS"), under one hour minutes
// ("42 MIN", at least 1), never negative: at or past the end it is the plain "JOIN" (still the filled pill).
export function trialLeftLabel(msLeft) {
  if (!(msLeft > 0)) return 'JOIN';
  if (msLeft >= 3600000) { const h = Math.floor(msLeft / 3600000); return `JOIN \u00B7 ${h} ${h === 1 ? 'HR' : 'HRS'} LEFT`; }
  return `JOIN \u00B7 ${Math.min(59, Math.max(1, Math.ceil(msLeft / 60000)))} MIN LEFT`;   // never "60 MIN": 59.5 min shows 59
}

export function renderHeader(state, hasBack, hasJoin, trialLabel, hasPrivate = false, hasNotebooks = false) {
  const v = state.privateScope ? '' : state.view === 'book' ? 'books' : state.view === 'notebook' ? 'notebooks' : state.view;
  const nav = [['feed', 'Feed'], ['ask', 'Ask'], ['books', 'Books']]
    .concat(hasNotebooks ? [['notebooks', 'Notebooks']] : [])
    .map(([id, label]) => `<button type="button" data-act="view" data-view="${id}"${v === id ? ' aria-current="page"' : ''}>${label}</button>`).join('');
  return `<header class="zp-head${hasPrivate ? ' zp-head--master' : ''}${hasNotebooks ? ' zp-head--notebooks' : ''}"><div class="zp-brand"><h1 class="zp-title">Zuniga Philosophy</h1>` +
    `${hasJoin ? (trialLabel ? `<button type="button" class="zp-btn zp-joinbtn" data-act="join" data-trial>${trialLabel}</button>` : '<button type="button" class="zp-btn zp-joinbtn" data-act="join">Join</button>') : ''}</div>` +
    `<nav class="zp-nav" aria-label="Zuniga Philosophy">${nav}</nav>` +
    `${hasPrivate ? `<button type="button" class="zp-btn zp-privatebtn" data-act="private" aria-pressed="${state.privateScope === true}">Private</button>` : ''}` +
    `${hasBack ? '<button type="button" class="zp-btn zp-close" data-act="close">Close</button>' : ''}</header>`;
}

export function renderBooksGrid(lib, mode, layout, bq) {
  const ts = terms(bq || '');
  const list = sortBooks(lib.books, mode);
  let h = '', lastLetter = null, shown = 0;
  for (const b of list) {
    const hit = bookMatches(b, ts);
    if (hit) shown++;
    const L = letterFor(b, mode);
    if (L && L !== lastLetter && hit) { h += `<h3 class="zp-letter">${esc(L)}</h3>`; lastLetter = L; }
    h += `<button type="button" class="zp-card" data-act="open" data-book="${esc(b.id)}"${hit ? '' : ' hidden'} aria-label="${esc(b.title)}${b.author ? ' by ' + esc(b.author) : ''}">` +
      renderCover(b) +
      `<span class="zp-cap"><span class="zp-cap-title">${esc(b.title)}</span><span class="zp-cap-author">${esc(b.author || '—')}</span>` +
      `<span class="zp-cap-count">${countLabel(b.fullCount)}${b.private ? ' · <span class="zp-private-indicator">Private</span>' : ''}</span></span></button>`;
  }
  if (!shown) h += `<p class="zp-empty" style="grid-column:1/-1">No books match “${esc(bq.trim())}”.</p>`;
  return h;
}

export function renderBooks(lib, state) {
  const sortBtn = (m, label) => `<button type="button" class="zp-btn" data-act="sort" data-sort="${m}" aria-pressed="${state.sort === m}">${label}</button>`;
  return `<section class="zp-books"><div class="zp-bar"><label class="zp-sr" for="zp-bq">Search books</label>` +
    `<input id="zp-bq" class="zp-bq" type="search" placeholder="Search books or authors" autocomplete="off" value="${esc(state.bq)}">` +
    `<div class="zp-sort" role="group" aria-label="Sort">${sortBtn('toc', 'Notebook order')}${sortBtn('title', 'A–Z')}${sortBtn('author', 'By author')}` +
    `<button type="button" class="zp-btn" data-act="layout" aria-pressed="${state.layout === 'list'}">${state.layout === 'list' ? 'Grid' : 'List'}</button></div></div>` +
    `<div class="zp-grid${state.layout === 'list' ? ' zp-grid--list' : ''}">${state.privateScope && !lib.books.length ? '<p class="zp-empty" style="grid-column:1/-1">No private books yet. Use Add Private Book.</p>' : renderBooksGrid(lib, state.sort, state.layout, state.bq)}</div></section>`;
}

export function renderBook(lib, book, opts = {}) {
  if (!book) return `<p class="zp-empty">That book is not in the notebook.</p><p class="zp-msg"><button type="button" class="zp-btn" data-act="view" data-view="books"${opts.privateScope ? ' data-private="true"' : ''}>All books</button></p>`;
  const blurbNote = book.notes.find((n) => n.role === 'blurb');
  const notes = book.notes.filter((n) => n.role !== 'blurb');
  let h = `<article class="zp-book"><button type="button" class="zp-btn zp-back" data-act="view" data-view="books"${opts.privateScope ? ' data-private="true"' : ''}>← Books</button>` +
    `<header class="zp-book-head">${renderCover(book)}<div><h2 class="zp-book-title">${esc(book.title)}</h2>` +
    `${book.author ? `<p class="zp-book-author">${esc(book.author)}</p>` : ''}` +
    `<p class="zp-meta">${countLabel(book.fullCount)} · notebook page ${esc(book.toc_page < 1e6 ? book.toc_page : '—')}${book.private ? ' · <span class="zp-private-indicator">Private</span>' : ''}</p>` +
    `${book.amazon ? `<a class="zp-buy" href="${esc(book.amazon)}" target="_blank" rel="noopener">Buy on Amazon</a>` : ''}</div></header>`;
  const blurb = blurbNote ? blurbNote.text : book.blurb;
  if (blurb && blurb.trim()) {
    h += `<section class="zp-blurb"${blurbNote ? ` data-note-id="${esc(blurbNote.id)}"` : ''}><span class="zp-tag">Blake · on this book</span>` +
      `<p class="zp-blurb-text">${esc(blurb)}</p></section>`;
  }
  h += '<ol class="zp-list zp-notes">';
  let lastSessionNote = null;
  for (const n of notes) {
    const original = sessionLabel(n.session);
    const overridden = typeof n.sessionLine === 'string';
    const s = sessionLineText(n);
    const continued = lastSessionNote && isSessionContinuation(lastSessionNote, n);
    if (s.trim() && (overridden || !continued) && !isHiddenSessionLabel(book.id, n.session && n.session.label, n.id)) h += renderItem(book, { id: sessionLineId(n.id), text: s }, { anchors: opts.anchors });   // pt883u: his own line, the normal note card, before the note that carried it
    if (original) lastSessionNote = n;   // a suppressed override must not move the original header to the next note
    h += renderItem(book, n, { anchors: opts.anchors });
  }
  h += '</ol>';
  if (!notes.length) h += `<p class="zp-empty">No notes for this book yet.</p>`;
  const i = lib.books.indexOf(book);
  const prev = lib.books[i - 1], next = lib.books[i + 1];
  h += `<nav class="zp-pager" aria-label="Notebook">` +
    (prev ? `<button type="button" class="zp-btn" data-act="open" data-book="${esc(prev.id)}">← ${esc(prev.title)}</button>` : '<span></span>') +
    (next ? `<button type="button" class="zp-btn" data-act="open" data-book="${esc(next.id)}">${esc(next.title)} →</button>` : '<span></span>') +
    '</nav></article>';
  return h;
}

export function renderFeedCards(entries, notebookAnchors) {
  return entries.map(({ book, note }) => renderItem(book, note, { credit: true, thumb: true, anchors: notebookAnchors })).join('');
}

export function renderFeed(cardsHtml, title = 'Feed') {
  return `<section class="zp-feed"><div class="zp-feed-bar"><h2 class="zp-sub" style="margin:0">${esc(title)}</h2>` +
    `${cardsHtml ? '<button type="button" class="zp-btn" data-act="shuffle">Shuffle again</button>' : ''}</div>` +
    `<ol class="zp-list zp-feed-list">${cardsHtml}</ol>` +
    `${cardsHtml ? '<div class="zp-feed-more"><button type="button" class="zp-btn zp-more" data-act="more">More</button></div>' : ''}</section>`;
}

// the two tabs of the old notebook that are gone (Search, Saved): an old link opens Feed (t807u: the default tab), never a book called "search"
const RETIRED_VIEWS = ['search', 'saved'];

/** '#zp/notebooks', '#zp/notebook/<id>' -> the optional NOTEBOOKS tab's route, else null. */
export function parseNotebookRoute(hash) {
  const m = /^#zp\/(?:(notebooks)|notebook\/([^/?#]+))/.exec(String(hash || ''));
  return !m ? null : m[1] ? { view: 'notebooks' } : { view: 'notebook', notebookId: safeDecode(m[2]) };
}

/** '#zp/ask' -> {view:'ask'}; master-only '#zp/private[/books|/feed]' -> Private Books; '#zp/private/<bookId>' -> that private book. */
export function parseRoute(hash, allowPrivate = false) {
  const m = /^#zp(?:\/([^/?#]*))?(?:\/([^/?#]*))?/.exec(String(hash || ''));
  if (!m) return null;
  const a = m[1] ? safeDecode(m[1]) : '', b = m[2] ? safeDecode(m[2]) : '';
  if (allowPrivate && a === 'private') {
    if (!b || b === 'feed' || b === 'books') return { view: 'books', privateScope: true };
    return { view: 'book', bookId: b, noteId: null, privateScope: true };
  }
  if (!a || RETIRED_VIEWS.includes(a)) return { view: 'feed' };
  if (VIEWS.includes(a)) return { view: a };
  return { view: 'book', bookId: a, noteId: b || null };
}
export function routeHash(r) {
  if (r.privateScope) {
    if (r.view === 'book') return '#zp/private/' + encodeURIComponent(r.bookId);
    return '#zp/private/books';
  }
  if (r.view === 'notebook') return '#zp/notebook/' + encodeURIComponent(r.notebookId);
  if (r.view === 'book') return '#zp/' + encodeURIComponent(r.bookId) + (r.noteId ? '/' + encodeURIComponent(r.noteId) : '');
  return '#zp/' + r.view;
}
function safeDecode(s) { try { return decodeURIComponent(s); } catch { return s; } }

function grainUrl() {
  try {
    if (typeof document === 'undefined' || !document.createElement) return '';
    const c = document.createElement('canvas');
    if (!c || !c.getContext) return '';
    c.width = c.height = 96;
    const g = c.getContext('2d');
    if (!g) return '';
    const img = g.createImageData(96, 96);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random();
      const on = v > 0.5;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = on ? 255 : 0;
      img.data[i + 3] = Math.round(Math.abs(v - 0.5) * 2 * 70);
    }
    g.putImageData(img, 0, 0);
    return `url("${c.toDataURL('image/png')}")`;
  } catch { return ''; }
}

/* ---------- mount ---------- */

export function mountZunigaPhilosophy(el, opts = {}) {
  const noop = { unmount() {} };
  if (!el || typeof el !== 'object') { console.warn(LOG, 'mount: no element'); return noop; }
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const offs = [];
  let dead = false;
  let styleEl = null;
  let io = null;
  const useHash = opts.hash === true && typeof window !== 'undefined' && typeof location !== 'undefined';
  const hasBack = typeof opts.onBack === 'function';
  const hasJoin = typeof opts.onJoin === 'function';
  const hasMaster = typeof opts.mountEditor === 'function';
  const hasNotebooks = typeof opts.mountNotebooks === 'function';
  const notebookAnchors = opts.notebookAnchors;
  const readRoute = () => (hasNotebooks && parseNotebookRoute(location.hash)) || parseRoute(location.hash, hasMaster);
  const trialEnds = Number.isFinite(opts.trialEndsAt) ? opts.trialEndsAt : null;   // pt880u: the SERVER's trial expiry (ms), trial users only
  const trialLabel = () => (hasJoin && trialEnds !== null ? trialLeftLabel(trialEnds - Date.now()) : null);
  const state = { view: 'feed', bookId: null, noteId: null, bq: '', sort: 'toc', layout: 'grid', privateScope: false };
  if (useHash) { const r0 = readRoute(); if (r0) { state.view = r0.view; state.bookId = r0.bookId || null; state.notebookId = r0.notebookId || null; state.noteId = r0.noteId || null; state.privateScope = hasMaster && r0.privateScope === true; } }
  let lib = null;
  let feed = null, feedCount = 0, feedKeys = [], feedUndoKeys = null;
  let askHost = null, askHandle = null;   // the Ask chat: mounted once into its own element, moved into each Ask view
  let quoteAskPending = null;             // a Feed quote waiting for the lazy Ask mount / hash route
  let notebooksHost = null, notebooksHandle = null;   // the NOTEBOOKS tab: one element, moved into each of its frames
  let editorHandle = null;                // optional master editor; absent for every ordinary member

  function visibleLibrary() {
    if (!lib || !state.privateScope) return lib;
    const books = lib.books.filter((book) => book.private === true);
    return {
      ...lib, books,
      noteCount: books.reduce((sum, book) => sum + book.notes.length, 0),
      fullNoteCount: books.reduce((sum, book) => sum + book.fullCount, 0),
    };
  }
  function feedHtml(entries) {
    return renderFeed(renderFeedCards(entries, notebookAnchors));
  }
  function booksHtml() {
    return (state.privateScope ? '<h2 class="zp-sub">Private Books</h2>' : '') + renderBooks(visibleLibrary(), state);
  }

  const on = (t, ev, fn, o) => {
    if (!t || typeof t.addEventListener !== 'function') return;
    t.addEventListener(ev, fn, o);
    offs.push(() => { try { t.removeEventListener(ev, fn, o); } catch { /* gone */ } });
  };
  const q = (sel) => { try { return typeof el.querySelector === 'function' ? el.querySelector(sel) : null; } catch { return null; } };
  const scrollTop = () => {
    try {
      const s = opts.scroller;
      if (s && typeof s.scrollTo === 'function') s.scrollTo(0, 0);
      else if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') window.scrollTo(0, 0);
    } catch { /* ignore */ }
  };

  // pt880u: keep the pill live (every 30 s, and when the tab comes back); only the label text changes
  const tickTrial = () => { const b = q('.zp-joinbtn[data-trial]'); const t = trialLabel(); if (b && t && b.textContent !== t) b.textContent = t; };
  if (trialEnds !== null && hasJoin && typeof setInterval === 'function') {
    const iv = setInterval(tickTrial, 30000);
    offs.push(() => clearInterval(iv));
    if (typeof document !== 'undefined') on(document, 'visibilitychange', tickTrial);
  }

  function editorContext(root) {
    return { root, view: state.view, bookId: state.bookId, privateScope: state.privateScope, library: visibleLibrary(), refresh: refreshLibrary };
  }

  function updateEditor(root) {
    if (!root || !lib || lib.error || lib.forbidden || typeof opts.mountEditor !== 'function') return;
    try {
      if (!editorHandle) editorHandle = opts.mountEditor(editorContext(root));
      else if (editorHandle && typeof editorHandle.update === 'function') editorHandle.update(editorContext(root));
    } catch (err) { console.warn(LOG, 'editor failed', err); }
  }

  async function refreshLibrary(action, result) {
    const previousFeedKeys = feedKeys.slice();
    const res = await loadLibrary({ fullUrl: opts.fullUrl, metaUrl: opts.metaUrl, fetch: opts.fetch, signal: ctl ? ctl.signal : undefined });
    if (dead || res.aborted || res.error) return false;
    lib = res;
    if (action && action.action === 'delete_book' && state.view === 'book' && state.bookId === action.bookId) {
      feed = null;
      feedKeys = [];
      feedUndoKeys = null;
      go({ view: 'books', privateScope: state.privateScope }, { replace: true });
      return true;
    }
    if (state.view === 'feed' && feed) {
      let targetKeys = action && action.action === 'undo' && feedUndoKeys ? feedUndoKeys.slice() : previousFeedKeys;
      if (action && (action.action === 'combine' || action.action === 'combine_quotes') && result && result.noteId) {
        const selectedKeys = new Set((action.noteIds || []).map((id) => action.bookId + '\u0000' + id));
        let inserted = false;
        targetKeys = targetKeys.flatMap((key) => {
          if (!selectedKeys.has(key)) return [key];
          if (inserted) return [];
          inserted = true;
          return [action.bookId + '\u0000' + result.noteId];
        });
      }
      const items = allItems(visibleLibrary());
      const byKey = new Map(items.map((item) => [feedItemKey(item), item]));
      const entries = targetKeys.map((key) => byKey.get(key)).filter(Boolean);
      feedKeys = entries.map(feedItemKey);
      feedCount = entries.length;
      feed.replaceItems(items, feedKeys);
      feedUndoKeys = action && action.action === 'undo' ? null : previousFeedKeys;
      frame(feedHtml(entries));
      if (io) { try { io.disconnect(); } catch { /* ignore */ } io = null; }
      watchFeed();
      return true;
    }
    feed = null;
    feedKeys = [];
    feedUndoKeys = null;
    render();
    return true;
  }

  function frame(inner) {
    el.innerHTML = `<div class="zp">${renderHeader(state, hasBack, hasJoin, trialLabel(), hasMaster, hasNotebooks)}<main class="zp-main">${inner}</main></div>`;
    try {
      const root = q('.zp');
      const g = grainUrl.cached ?? (grainUrl.cached = grainUrl());
      if (root && g && root.style) root.style.setProperty('--zp-grain', g);
      updateEditor(root);
    } catch { /* cosmetic / optional editor */ }
  }

  function askFeedQuote(bookId, noteId) {
    const visible = visibleLibrary();
    const book = visible && visible.books.find((b) => b.id === bookId);
    const note = book && book.notes.find((n) => n.id === noteId);
    if (!book || !note || note.kind === 'note') return;
    const pending = { question: buildQuoteAnalysisQuestion({ quote: note.text, book: book.title, author: book.author }) };
    quoteAskPending = pending;
    go({ view: 'ask' });
  }

  async function submitQuoteAsk(pending) {
    let h = null;
    try { h = await Promise.resolve(askHandle); } catch { /* the notebook still works without the chat */ }
    if (dead || quoteAskPending !== pending) return;
    if (state.view !== 'ask') { quoteAskPending = null; return; }
    quoteAskPending = null;
    if (!h || typeof h.startFresh !== 'function' || typeof h.ask !== 'function') return;
    try {
      if (h.startFresh() === false) return;   // an answer in flight is left alone; this tap skips safely
      await h.ask(pending.question);
    } catch (err) { console.warn(LOG, 'quote ask failed', err); }
  }

  // The Ask view: the chat lives in ONE host element (created and mounted on the first visit), moved into each Ask frame so a tab switch keeps the conversation.
  function fillAsk() {
    const slot = q('.zp-ask');
    if (!slot) return;
    if (!askHost && typeof opts.mountAsk === 'function' && typeof document !== 'undefined') {
      askHost = document.createElement('div');
      askHost.className = 'zp-ask-host';
      try { askHandle = opts.mountAsk(askHost); } catch (err) { console.warn(LOG, 'ask failed', err); }
    }
    if (askHost) slot.appendChild(askHost);
    if (quoteAskPending) void submitQuoteAsk(quoteAskPending);
  }

  function fillNotebooks() {
    const slot = q('.zp-notebooks');
    if (!slot) return;
    try {
      if (!notebooksHost) {
        const host = document.createElement('div');
        notebooksHandle = opts.mountNotebooks(host, go);
        notebooksHost = host;
      }
      slot.appendChild(notebooksHost);
      notebooksHandle.update({ view: state.view, notebookId: state.notebookId });
    } catch (err) { console.warn(LOG, 'notebooks failed', err); slot.innerHTML = '<p class="zp-msg">The notebooks could not be opened right now.</p>'; }
  }

  function render() {
    if (dead) return;
    if (io) { try { io.disconnect(); } catch { /* ignore */ } io = null; }
    if (state.privateScope && state.view === 'feed') state.view = 'books';
    if (lib && lib.forbidden) { frame('<p class="zp-msg">Members only. Apply for access.</p>'); return; }
    if (state.view === 'ask') { frame('<section class="zp-ask"></section>'); fillAsk(); return; }   // the chat does not wait for the library
    if (state.view === 'notebooks' || state.view === 'notebook') { frame('<section class="zp-notebooks"></section>'); fillNotebooks(); return; }   // nor do the scans
    if (!lib) { frame('<p class="zp-msg">Opening the notebook…</p>'); return; }
    if (lib.error) { frame('<p class="zp-msg">The notebook could not be opened right now. Please try again later.</p>'); return; }
    const visible = visibleLibrary();
    if (state.view === 'feed') {
      if (!feed) { feed = makeFeed(allItems(visible)); feedCount = 0; feedKeys = []; feedUndoKeys = null; }
      const first = feed.next(FEED_BATCH); feedCount = first.length;
      feedKeys = first.map(feedItemKey);
      frame(feedHtml(first));
      watchFeed();
    } else if (state.view === 'books') frame(booksHtml());
    else frame(renderBook(visible, visible.books.find((b) => b.id === state.bookId), { privateScope: state.privateScope, anchors: notebookAnchors }));
  }

  function moreFeed() {
    if (!feed || dead) return;
    const list = q('.zp-feed-list');
    if (!list) return;
    const next = feed.next(FEED_BATCH);
    feedCount += next.length;
    feedKeys.push(...next.map(feedItemKey));
    list.insertAdjacentHTML('beforeend', renderFeedCards(next, notebookAnchors));
    // Windowed: keep at most FEED_MAX_CARDS in the DOM; drop from the top and keep the reading position.
    const cards = list.children;
    if (cards.length > FEED_MAX_CARDS) {
      const drop = cards.length - FEED_MAX_CARDS;
      const h = cards[drop].offsetTop - cards[0].offsetTop;
      for (let i = 0; i < drop; i++) list.removeChild(list.firstElementChild);
      feedKeys.splice(0, drop);
      try { const s = opts.scroller || window; s.scrollBy(0, -h); } catch { /* ignore */ }
    }
    updateEditor(q('.zp'));
  }

  function watchFeed() {
    const btn = q('.zp-more');
    if (!btn || typeof IntersectionObserver !== 'function') return;
    io = new IntersectionObserver((ents) => { if (ents.some((e) => e.isIntersecting)) moreFeed(); },
      { root: opts.scroller || null, rootMargin: '600px 0px' });
    io.observe(btn);
  }

  function applyRoute(r) {
    if (!r) return;
    const nextPrivate = hasMaster && r.privateScope === true;
    const scopeChanged = nextPrivate !== state.privateScope;
    state.view = r.view;
    state.bookId = r.bookId || null;
    state.noteId = r.noteId || null;
    state.notebookId = r.notebookId || null;
    state.privateScope = nextPrivate;
    if (r.view === 'feed' || scopeChanged) feed = null; // new shuffle on Feed entry or when crossing the private boundary
    render();
    if (r.view === 'book' && r.noteId) {
      const sel = `[data-note-id="${String(r.noteId).replace(/["\\]/g, '\\$&')}"]`;
      const target = q(sel);
      if (target && typeof target.scrollIntoView === 'function') {
        try { target.scrollIntoView({ block: 'center' }); target.classList.add('zp-item--flash'); } catch { /* ignore */ }
      } else scrollTop();
    } else scrollTop();
  }

  function go(r, { replace = false } = {}) {
    if (useHash) {
      const h = routeHash(r);
      if (location.hash !== h) {
        if (replace) location.replace(h);
        else location.hash = h;
        return; // hashchange -> applyRoute; replace keeps a deleted book out of Back / Forward
      }
    }
    applyRoute(r);
  }

  function openBook(bookId, noteId = null) {
    const book = lib && lib.books.find((b) => b.id === bookId);
    go({ view: 'book', bookId, noteId, privateScope: state.privateScope || (hasMaster && !!book && book.private === true) });
  }

  function onClick(e) {
    const t = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-act]') : null;
    if (!t && !e.defaultPrevented) {
      const control = e.target && e.target.closest && e.target.closest('a,button,input,textarea,select');
      if (control) return;
      const card = e.target && e.target.closest && e.target.closest('li.zp-item--thumb');
      const credit = card && card.querySelector('.zp-credit[data-act="open"]');
      if (credit && credit.dataset.book) {
        openBook(credit.dataset.book, credit.dataset.note || null);
        return;
      }
    }
    if (!t) return;
    const d = t.dataset;
    if (d.act !== 'close' && d.act !== 'join' && d.act !== 'view' && (!lib || lib.error)) return;
    switch (d.act) {
      case 'view': go({ view: d.view, privateScope: hasMaster && d.private === 'true' }); break;
      case 'ask-quote': askFeedQuote(d.book, d.note); break;
      case 'open-notebook-anchor': if (typeof opts.onOpenNotebookAnchor === 'function' && notebookAnchors && notebookAnchors[d.note]) opts.onOpenNotebookAnchor(notebookAnchors[d.note]); break;
      case 'open': openBook(d.book, d.note || null); break;
      case 'private': if (hasMaster) go({ view: 'books', privateScope: true }); break;
      case 'sort': state.sort = d.sort; render(); break;
      case 'layout': state.layout = state.layout === 'list' ? 'grid' : 'list'; render(); break;
      case 'shuffle': feed = null; render(); scrollTop(); break;
      case 'more': moreFeed(); break;
      case 'join': if (hasJoin) { try { opts.onJoin(); } catch (err) { console.warn(LOG, 'onJoin failed', err); } } break;
      case 'close': if (hasBack) { try { opts.onBack(); } catch (err) { console.warn(LOG, 'onBack failed', err); } } break;
      default: break;
    }
  }

  function onInput(e) {
    const t = e.target;
    if (!t || !lib || !t.classList) return;
    if (t.classList.contains('zp-bq')) {
      state.bq = t.value;
      const grid = q('.zp-grid');
      if (grid) grid.innerHTML = renderBooksGrid(visibleLibrary(), state.sort, state.layout, state.bq);
    }
  }

  try {
    if (typeof document !== 'undefined' && document.head && typeof document.createElement === 'function') {
      styleEl = document.createElement('style');
      styleEl.setAttribute && styleEl.setAttribute('data-zp', '');
      styleEl.textContent = CSS;
      document.head.appendChild(styleEl);
    }
    on(el, 'click', onClick);
    on(el, 'input', onInput);
    // <img> error does not bubble: capture it, drop the broken jacket; the typographic cover underneath shows.
    on(el, 'error', (e) => {
      const im = e.target;
      if (im && im.tagName === 'IMG' && im.classList && im.classList.contains('zp-cover-img')) {
        const cov = im.parentNode;
        try { if (cov && cov.setAttribute) cov.setAttribute('aria-hidden', 'true'); im.remove(); } catch { /* ignore */ }
      } else if (im && im.tagName === 'IMG' && im.classList && im.classList.contains('zp-feed-thumb-img')) {
        // Feed thumb: same idea, own class so book-page / Books-grid jackets are untouched.
        const cov = im.parentNode;
        try { if (cov && cov.setAttribute) cov.setAttribute('aria-hidden', 'true'); im.remove(); } catch { /* ignore */ }
      }
    }, true);
    if (useHash) on(window, 'hashchange', () => { const r = readRoute(); if (r) applyRoute(r); });
    render();
  } catch (err) {
    console.warn(LOG, 'mount failed', err);
    try { el.innerHTML = '<p class="zp-msg">Zuniga Philosophy could not start.</p>'; } catch { /* ignore */ }
  }

  const ready = loadLibrary({ fullUrl: opts.fullUrl, metaUrl: opts.metaUrl, fetch: opts.fetch, signal: ctl ? ctl.signal : undefined })
    .then((res) => {
      if (dead || res.aborted) return;
      lib = res;
      if (res.error) { render(); return; }
      const r = useHash ? readRoute() : null;
      if (r) applyRoute(r); else render();
    })
    .catch((err) => { console.warn(LOG, 'load failed', err); if (!dead) { lib = { books: [], error: String(err) }; render(); } });

  return {
    ready,
    unmount() {
      if (dead) return;
      dead = true;
      quoteAskPending = null;
      try { if (ctl) ctl.abort(); } catch { /* ignore */ }
      if (io) { try { io.disconnect(); } catch { /* ignore */ } io = null; }
      try { Promise.resolve(askHandle).then((h) => { if (h && typeof h.unmount === 'function') h.unmount(); }).catch(() => {}); } catch { /* ignore */ }
      try { if (editorHandle && typeof editorHandle.unmount === 'function') editorHandle.unmount(); } catch { /* ignore */ }
      editorHandle = null;
      try { if (notebooksHandle && typeof notebooksHandle.unmount === 'function') notebooksHandle.unmount(); } catch { /* ignore */ }
      offs.splice(0).forEach((f) => f());
      try { if (styleEl && styleEl.parentNode) styleEl.parentNode.removeChild(styleEl); } catch { /* ignore */ }
      try { el.innerHTML = ''; } catch { /* ignore */ }
    },
  };
}
