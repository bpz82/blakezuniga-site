/**
 * Vinyl Vault (Blake, 23 Nov 2026). A search bar + one flat grid of every record in records.json, in a fresh random order on each
 * load; "Sort A-Z" sorts that same list alphabetically (and "Shuffle" goes back). Tap a cover for a small popup with
 * Spotify / Apple Music / YouTube / Copy ("Artist — Album"). "Discover & Listen" spins
 * a random record plus one verified track from records.json. A service without a working https album link is not shown; the popup
 * says so (all three missing: only on vinyl; otherwise "Not on X" per missing service) and offers Copy (never a search page).
 *
 * CONTRACT
 * --------
 *   import { mountVinylVault } from './apps/vinyl-vault/vinyl-vault.js';
 *   const h = mountVinylVault(el, { recordsUrl, onBack? });   // -> { unmount() }
 *
 * This app is its own failure domain. widgets.js imports it lazily on first open; nothing here loads before that.
 * mountVinylVault never throws: if records.json cannot be fetched / parsed it shows a short message in `el`,
 * logs console.warn('[vinyl-vault] ...') and returns a working { unmount }. Malformed rows are skipped (never crash).
 * Cover paths are validated (relative, no "..", no scheme) and resolved against records.json's folder; links must be http(s).
 * unmount() aborts the fetch, removes listeners and empties `el`. Self-contained: CSS is injected here, no secrets, no other requests.
 * (onBack is accepted for contract parity with photos.js. t921u piece 3: while a popup is open the app holds ONE history entry, so Back / the iOS
 *  edge swipe close the popup; the panel itself still adds none. The open/close movement lives in vv-motion.js.)
 */
import { morph } from './vv-motion.js';
import { icon } from './vv-icons.js';

// Cover grain (Blake t405u: the SVG feTurbulence + overlay grain was invisible on iPhone Safari): a small baked RGBA noise PNG
// (white/black specks, alpha ~ |noise|, so it is mean-neutral), static, normal blend at .18, clipped by the cover's rounded overflow.
// Resolved against this module so the shadow-root <style> finds it wherever the page lives.
const GRAIN_URL = new URL('./grain.png', import.meta.url).href;

const CSS = `
:host{display:block}
.vv{box-sizing:border-box;color:#f1e9e6;font:15px/1.35 "Zuniga Mission",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.vv *{box-sizing:border-box}
.vv-desc{margin:0;padding:4px 14px 2px;font:400 14px/1.3 "Zuniga Mission",system-ui,-apple-system,sans-serif;letter-spacing:.03em;
  color:rgba(241,233,230,.72);white-space:normal;overflow-wrap:break-word}
.vv-msg{margin:0;padding:22px;color:rgba(241,233,230,.85)}
.vv-bar{position:sticky;top:0;z-index:5;display:flex;flex-wrap:wrap;gap:10px;padding:12px 14px;background:#120c0e;
  transition:transform .22s ease}
.vv-bar--hidden{transform:translateY(-100%)}
.vv-search{display:block;flex:1 1 220px;min-width:0;margin:0;padding:12px 16px;min-height:46px;color:#f4ecea;background:rgba(255,255,255,.07);
  border:1px solid rgba(255,255,255,.2);border-radius:999px;font:16px/1.3 "Zuniga Mission",system-ui,sans-serif;letter-spacing:.04em;
  outline:none;-webkit-appearance:none;appearance:none}
.vv-search::placeholder{color:rgba(241,233,230,.5)}
.vv-search:focus{border-color:#ff6b5a}
.vv-disc{flex:0 0 auto;min-height:46px;padding:8px 18px;color:#fff4f0;background:rgba(255,107,90,.85);border:0;border-radius:999px;
  font:14px/1.1 "Zuniga Mission",system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.vv-disc:hover{background:#ff6b5a}
.vv-disc:focus-visible{outline:2px solid #fff;outline-offset:2px}
@media (max-width:599px){.vv-disc{flex:1 1 100%}}
.vv-sort{flex:0 0 auto;min-height:46px;padding:8px 18px;color:#f4ecea;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.2);
  border-radius:999px;font:14px/1.1 "Zuniga Mission",system-ui,sans-serif;letter-spacing:.06em;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.vv-sort:hover{background:rgba(255,255,255,.14)}
.vv-sort:focus-visible{outline:2px solid #ff6b5a;outline-offset:2px}
.vv-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px 12px;padding:12px 14px 14px}
@media (min-width:600px){.vv-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:22px 16px}}
@media (min-width:1000px){.vv-grid{grid-template-columns:repeat(6,minmax(0,1fr))}}
.vv-cell{display:block;width:100%;margin:0;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;
  touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.vv-cell[hidden]{display:none}
.vv-cover{position:relative;display:block;overflow:hidden;isolation:isolate;border-radius:6px;box-shadow:0 6px 16px rgba(0,0,0,.5);transition:transform .2s ease}
.vv-cover::after{content:"";position:absolute;inset:0;pointer-events:none;z-index:1;border-radius:inherit;
  background-image:url("${GRAIN_URL}");background-repeat:repeat;background-size:64px 64px;opacity:.18;mix-blend-mode:normal}
.vv-cell img{display:block;width:100%;height:auto;aspect-ratio:1/1;object-fit:cover;background:#0c0809;border-radius:6px}
.vv-cell:hover .vv-cover{transform:translateY(-2px)}
.vv-cell:focus-visible{outline:2px solid #ff6b5a;outline-offset:3px;border-radius:6px}
.vv-a,.vv-b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.vv-a{margin-top:8px;font-size:14px;letter-spacing:.05em;text-transform:uppercase}
.vv-b{margin-top:1px;font:13px/1.3 system-ui,-apple-system,sans-serif;color:rgba(241,233,230,.68)}
.vv-pop{position:fixed;inset:0;top:var(--vv-top,0px);z-index:50;display:flex;align-items:center;justify-content:center;padding:16px;
  padding:max(16px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));
  background:rgba(6,4,5,.82);overscroll-behavior:contain}
.vv-pop[hidden]{display:none}
.vv-card{position:relative;width:min(100%,340px);max-height:100%;overflow:auto;padding:14px 14px 16px;background:rgba(28,20,22,.96);
  border:1px solid rgba(255,255,255,.18);border-radius:18px;box-shadow:0 24px 70px rgba(0,0,0,.7);animation:vv-pop .18s ease both}
.vv-card .vv-cover{border-radius:8px;box-shadow:none;transition:none}
.vv-card img{display:block;width:100%;height:auto;aspect-ratio:1/1;object-fit:cover;border-radius:8px;background:#0c0809}
.vv-x{position:absolute;top:8px;right:8px;width:40px;height:40px;margin:0;padding:0;border-radius:50%;border:1px solid rgba(255,255,255,.3);
  background:rgba(18,12,14,.8);color:#fff;font:300 26px/1 system-ui,sans-serif;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.vv-x:hover{background:rgba(255,107,90,.85)}
.vv-t{margin:12px 2px 0;font-size:17px;line-height:1.25;letter-spacing:.04em;text-transform:uppercase;color:#f4ecea}
.vv-y{margin:2px 2px 0;font:13px/1.3 system-ui,sans-serif;color:rgba(241,233,230,.6)}
.vv-btns{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px}
.vv-btn{display:flex;align-items:center;justify-content:center;min-height:44px;margin:0;padding:8px 10px;color:#f4ecea;text-decoration:none;
  background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.2);border-radius:999px;font:14px/1.1 "Zuniga Mission",system-ui,sans-serif;
  letter-spacing:.06em;text-transform:uppercase;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.vv-btn:hover{background:rgba(255,255,255,.14)}
.vv-copy{background:rgba(255,107,90,.85);color:#fff4f0}
.vv-copy:hover{background:rgba(255,107,90,1)}
.vv-btn:focus-visible,.vv-x:focus-visible{outline:2px solid #ff6b5a;outline-offset:2px}
.vv-wide{grid-column:1/-1}
.vv-only{grid-column:1/-1;margin:0;padding:2px 2px 0;font:14px/1.35 system-ui,-apple-system,sans-serif;color:rgba(241,233,230,.85);text-align:center}
.vv-track{margin:8px 2px 0;font:15px/1.3 system-ui,-apple-system,sans-serif;color:#ff9b8f}
.vv-spin{width:100%;margin-top:8px}
.vv-fb{display:block;width:100%;margin-top:10px;padding:10px 12px;color:#f4ecea;background:rgba(255,255,255,.07);
  border:1px solid rgba(255,255,255,.25);border-radius:10px;font:14px/1.3 system-ui,sans-serif}
.vv-fb[hidden],.vv-y[hidden],.vv-track[hidden],.vv-spin[hidden],.vv-btn[hidden]{display:none}
@keyframes vv-pop{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:scale(1)}}
@media (prefers-reduced-motion:reduce){.vv-cover{transition:none}.vv-cell:hover .vv-cover{transform:none}.vv-card{animation:none}}
/* t921u piece 3 (added rules only): off-screen cells are not laid out or painted. content-visibility:auto implies paint containment, which would clip the cover's
   shadow and the focus ring at the cell edge, so the clip is widened to hold them (overflow:clip + overflow-clip-margin); browsers that cannot do both get none of it. */
@supports (content-visibility:auto) and (overflow-clip-margin:24px){.vv-cell{content-visibility:auto;contain-intrinsic-size:auto 160px auto 210px;overflow:clip;overflow-clip-margin:24px}}
/* t936u H10 "Reel to Reel" (added rules only): the popup's four service/copy buttons are 44px circles in one centred row; the sign-in control is a full-width pill.
   The colours are named once, on the root class (.vv). */
.vv{--vv-coral:#ff6b5a;--vv-ink:#251719;--vv-rim:#ae786e;--vv-pill:#cc8c80}
.vv-actions{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;margin-top:14px}
.vv-actions .vv-only{flex:0 0 100%}
.vv-ico{flex:0 0 44px;width:44px;height:44px;min-height:44px;padding:0;border-radius:50%;background:var(--vv-coral);color:var(--vv-ink);border-color:var(--vv-rim)}
.vv-ico:hover{background:var(--vv-coral);border-color:var(--vv-coral);box-shadow:0 0 0 1px var(--vv-coral)}
.vv-ico svg{display:block;width:22px;height:22px}
.vv-signin{width:100%;margin:14px 0 9px;background:transparent;border-color:var(--vv-pill)}
.vv-signin:hover{background:transparent;box-shadow:inset 0 0 0 1px var(--vv-coral)}
.vv-sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
/* t938u laptop / desktop popup (Blake Dec 9 7:32 PM "the pop up on laptop is way too small", added rules only; phones and short landscape screens keep every rule above).
   From 900x520 CSS px up the card is a two-column grid: the cover on the left (a square sized by the room under the header, --vv-top, and by the width), the details on the
   right (title, year, circles, sign-in, comments, rating, in the same DOM order: no wrapper elements). Text and the circles scale with the width. The community area's own sizes
   scale in vault-community.js under the same condition. */
@media (min-width:900px) and (min-height:520px){
  .vv-card{--vv-cov:min(calc(100vh - var(--vv-top,0px) - 84px),46vw,720px);--vv-det:clamp(320px,34vw,560px);--vv-circ:clamp(56px,5vw,84px);
    display:grid;grid-template-columns:var(--vv-cov) minmax(0,1fr);grid-template-rows:repeat(8,min-content) 1fr;column-gap:28px;
    width:min(100%,calc(var(--vv-cov) + var(--vv-det) + 70px));padding:20px;border-radius:22px}
  .vv-card > :not(.vv-cover):not(.vv-x){grid-column:2}
  .vv-card > .vv-cover{grid-column:1;grid-row:1/-1;align-self:start;border-radius:12px}
  .vv-card img{border-radius:12px}
  .vv-x{width:48px;height:48px;font-size:30px}
  .vv-t{margin:2px 60px 0 0;font-size:clamp(22px,2.3vw,38px);line-height:1.15}
  .vv-y{margin:8px 0 0;font-size:clamp(15px,1.4vw,20px)}
  .vv-track{margin:10px 0 0;font-size:clamp(16px,1.4vw,20px)}
  .vv-actions{gap:14px;margin-top:20px}
  .vv-ico{flex:0 0 var(--vv-circ);width:var(--vv-circ);height:var(--vv-circ);min-height:var(--vv-circ)}
  .vv-ico svg{width:calc(var(--vv-circ) / 2);height:calc(var(--vv-circ) / 2)}
  .vv-actions .vv-only{font-size:clamp(14px,1.2vw,17px)}
  .vv-card .vv-spin{min-height:clamp(50px,4.4vw,62px);font-size:clamp(14px,1.3vw,18px)}
  .vv-signin{margin:20px 0 10px}
}
`;

// safe relative image path: segments start with a letter/digit, so no "..", no ".", no scheme, no leading slash
const COVER_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*(?:\/[A-Za-z0-9][A-Za-z0-9._-]*)*\.(jpe?g|png|webp)$/i;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function str(v, max) {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= max ? v.trim() : '';
}

// A working link is a non-empty https URL that is not a search page. null, "" and search URLs all count as missing ('').
// Search URLs are never accepted as album links. Discover uses a verified track link when present, else the album link; if both are missing it keeps "Not on X".

function workingUrl(v) {
  if (typeof v !== 'string' || v.length > 1000) return '';
  try {
    const u = new URL(v);
    if (u.protocol !== 'https:' || /\/search(\/|$)/i.test(u.pathname) || /search/i.test(u.search)) return '';
    return u.href;
  } catch (_) {
    return '';
  }
}

// Sort rule (A–Z mode): by artist, then album. For the sort key only a leading English article "The " is ignored
// (case-insensitive, trailing space required). "A " / "An " are NOT stripped (AC/DC, America stay under A).
// Tie-break: album (case-insensitive), then original order (stable).
function sortKey(artist) {
  return artist.replace(/^the /i, '').trim();
}
function sortRecords(list) {
  const cmp = (a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' });
  return list
    .map((r, i) => ({ r, i }))
    .sort((x, y) => cmp(sortKey(x.r.artist), sortKey(y.r.artist)) || cmp(x.r.album, y.r.album) || x.i - y.i)
    .map((x) => x.r);
}
// Fisher–Yates on a copy: each position i swaps with a uniform random j <= i. Called once per mount, so every load is a new order.
function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// returns { list, skipped }; throws Error('...') when the file is not an array
function parseRecords(data, baseUrl) {
  if (!Array.isArray(data)) throw new Error('records.json is not a list');
  const list = [];
  let skipped = 0;
  for (const r of data) {
    try {
      if (!r || typeof r !== 'object') throw new Error('row');
      const artist = str(r.artist, 200);
      const album = str(r.album, 300);
      const cover = typeof r.cover === 'string' ? r.cover : '';
      if (!artist || !album || cover.length > 300 || !COVER_RE.test(cover)) throw new Error('row');
      const coverUrl = new URL(cover, baseUrl);
      if (coverUrl.origin !== baseUrl.origin || !coverUrl.pathname.startsWith(baseUrl.pathname)) throw new Error('row');
      const spotify = workingUrl(r.spotify), apple = workingUrl(r.apple), youtube = workingUrl(r.youtube);
      const tracks = Array.isArray(r.tracks) ? r.tracks.map((t) => str(t, 200)).filter(Boolean) : [];
      // optional verified per-track links: { "<track name>": { apple, spotify, youtube } }; invalid entries are dropped, never fatal
      const trackLinks = {};
      if (r.trackLinks && typeof r.trackLinks === 'object' && !Array.isArray(r.trackLinks)) {
        for (const name of Object.keys(r.trackLinks)) {
          try {
            const e = r.trackLinks[name];
            if (!tracks.includes(name) || !e || typeof e !== 'object') continue;
            const o2 = {};
            for (const k of ['apple', 'spotify', 'youtube']) { const u = workingUrl(e[k]); if (u) o2[k] = u; }
            if (Object.keys(o2).length) trackLinks[name] = o2;
          } catch (_) { /* omit */ }
        }
      }
      const year = Number.isInteger(r.year) && r.year >= 1900 && r.year <= 2100 ? r.year : 0;
      const copyText = str(r.copyText, 400) || artist + ' — ' + album;
      const pressing = str(r.pressing, 120); // t996u: optional pressing note, shown on the sheet only when present
      list.push({
        id: String(r.id == null ? list.length : r.id).slice(0, 40),
        artist, album, year, cover: coverUrl.href, spotify, apple, youtube, tracks, trackLinks, copyText, pressing,
        hay: (artist + ' ' + album + ' ' + (year || '')).toLowerCase(),
      });
    } catch (_) {
      skipped++;
    }
  }
  if (!list.length) throw new Error('no usable records');
  return { list, skipped };
}

// Blake t453u: the search bar hides on scroll down and returns on scroll up. Pure: hidden = current state, delta = scrollTop change
// since the last event, top = scrollTop. Jitter (< 6 px) keeps the state; near the top (<= 8 px) the bar always shows.
export function nextBarHidden(hidden, delta, top) {
  if (top <= 8) return false;
  if (Math.abs(delta) < 6) return !!hidden;
  return delta > 0;
}

// Blake t458u: .vv-pop is fixed but the transformed .zg-panel makes inset:0 span the header too, which cut off the card's top.
// Offset the pop's top to the header's bottom (px, never negative).
export function popTopInset(headRect, panelRect) {
  const v = headRect && panelRect ? headRect.bottom - panelRect.top : 0;
  return Number.isFinite(v) && v > 0 ? v : 0;
}
// t479u-seo-begin
// Blake t479u: descriptive cover alt (img alt only; the button aria-label and all visible text stay as they were).
// Pure, no DOM, no requests. Also used by the SEO build script in this folder for the image sitemap captions and the collection structured data, so the wording
// matches. One collection phrase per record, family = numeric id % 6 (six families, equal weight), variant = (id / 6) % 2.
const VV_TAILS = [
  ["part of Blake Zuniga's collection", "from Blake Zuniga's record collection"],
  ["in Blake Z Music's record collection", 'from the Blake Z Music vinyl collection'],
  ["from Zuniga's vinyl collection", "in Zuniga's record collection"],
  ['from the Zuniga Music vinyl vault', 'in the Zuniga Music record collection'],
  ["part of guitarist Blake Zuniga's collection", 'from the vinyl collection behind the Blake Zuniga guitar sound'],
  ['from the folk blues vinyl vault of Blake Zuniga', 'in the folk blues record collection of Blake Zuniga'],
];
function vvNum(id) {
  const n = parseInt(String(id), 10);
  if (Number.isFinite(n) && n >= 0) return n;
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}
export function coverFamily(id) {
  return vvNum(id) % 6;
}
export function coverTail(id) {
  const n = vvNum(id);
  return VV_TAILS[n % 6][Math.floor(n / 6) % 2];
}
// "Jeff Beck – Wired (1976)"; the year is left out only when it is unknown (0)
export function coverHead(r) {
  return r.artist + ' – ' + r.album + (r.year ? ' (' + r.year + ')' : '');
}
export function coverAlt(r) {
  return coverHead(r) + ' vinyl record cover, ' + coverTail(r.id);
}
// t479u-seo-end
export function mountVinylVault(host, opts) {
  const o = opts || {};
  let dead = false;
  const cleanups = [];
  let ctl = null;
  let prevPad = '';
  let root = null;
  let style = null;
  try {
    ctl = typeof AbortController === 'function' ? new AbortController() : null;
    prevPad = host.style.padding;
    host.style.padding = '0';
    style = el('style');
    style.textContent = CSS;
    root = el('div', 'vv');
    host.append(style, root);
    const say = (text) => {
      const p = el('p', 'vv-msg', text);
      p.setAttribute('role', 'status');
      root.replaceChildren(p);
    };
    say('Loading records…');

    (async () => {
      let parsed;
      let base;
      try {
        const rurl = new URL(o.recordsUrl, location.href);
        base = new URL('./', rurl);
        const res = await fetch(rurl.href, { signal: ctl ? ctl.signal : undefined, credentials: 'same-origin' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        parsed = parseRecords(await res.json(), base);
      } catch (err) {
        if (dead) return;
        console.warn('[vinyl-vault] could not load the records', err && err.message ? err.message : err);
        say('The record collection could not be loaded right now. Please try again later.');
        return;
      }
      if (dead) return;
      if (parsed.skipped) console.warn('[vinyl-vault] skipped ' + parsed.skipped + ' malformed record(s)');
      try {
        build(parsed.list);
      } catch (err) {
        console.warn('[vinyl-vault] could not show the records', err);
        say('The record collection could not be shown right now. Please try again later.');
      }
    })();
  } catch (err) {
    console.warn('[vinyl-vault] could not start', err);
  }

  function build(list) {
    const search = el('input', 'vv-search');
    search.type = 'search';
    search.placeholder = 'Search artist, album or year';
    search.setAttribute('aria-label', 'Search records by artist, album or year');
    search.autocomplete = 'off';
    search.spellcheck = false;
    search.enterKeyHint = 'search';
    const disc = el('button', 'vv-disc', 'Discover & Listen');
    disc.type = 'button';
    // "Sort A-Z" is the sort control while the list is shuffled; in A–Z mode the same button reads "Shuffle" and goes back
    const sortBtn = el('button', 'vv-sort', 'Sort A-Z');
    sortBtn.type = 'button';
    const bar = el('div', 'vv-bar');
    bar.append(search, sortBtn, disc);

    // one cell per record (Map: record -> cell, so filtering and sorting never depend on positions)
    const cells = new Map();
    const imgs = new Map();
    for (const r of list) {
      const b = el('button', 'vv-cell');
      b.type = 'button';
      b.dataset.id = r.id;
      b.setAttribute('aria-label', r.artist + ' — ' + r.album);
      const img = document.createElement('img');
      img.loading = 'lazy';   // the first screen is made eager below, once the order is known
      img.decoding = 'async';
      img.alt = coverAlt(r);
      img.width = 300;
      img.height = 300;
      img.src = r.cover;
      const cov = el('span', 'vv-cover');
      cov.append(img);
      b.append(cov, el('span', 'vv-a', r.artist), el('span', 'vv-b', r.album));
      b.addEventListener('click', () => show(r, '', false, b));
      cells.set(r, b);
      imgs.set(r, img);
    }
    // one flat grid, no letter sections; the order is set below (shuffled on load, A–Z on request)
    const grid = el('div', 'vv-grid');
    const shuffled = shuffle(list);
    grid.append(...shuffled.map((r) => cells.get(r)));
    // t921u piece 3: the first screen (the first 12 in the order shown) loads eagerly, everything after it lazily; decoding is async for all
    const FIRST_SCREEN = 12;
    const eagerFirst = (order) => { for (let i = 0; i < order.length && i < FIRST_SCREEN; i++) imgs.get(order[i]).loading = 'eager'; };
    eagerFirst(shuffled);
    const empty = el('p', 'vv-msg', 'No records match.');
    empty.setAttribute('role', 'status');
    empty.hidden = true;

    const desc = el('p', 'vv-desc', 'Into vinyl? This is Blake’s ever-growing collection. Tap a record to listen.');
    // Blake t405u: the line lives in the panel header, right under the VINYL VAULT title, wrapped in full (harness.css .zg-sub).
    // The harness puts this app in a shadow root (.zg-body); its header (.zg-head) is the light-DOM sibling. No header found
    // (another host): keep it at the top of the app, still wrapping.
    let head = null;
    try {
      const sh = host.getRootNode && host.getRootNode();
      const body = sh && sh.host;
      const panel = body && body.parentElement;
      head = panel ? panel.querySelector(':scope > .zg-head') : null;
    } catch (_) { head = null; }
    if (head) {
      desc.className = 'zg-sub';
      const close = head.querySelector('.zg-close');
      head.insertBefore(desc, close || null);
      cleanups.push(() => desc.remove());
      root.replaceChildren(bar, grid, empty);
    } else {
      root.replaceChildren(desc, bar, grid, empty);
    }
    root.dataset.count = String(list.length);

    const filter = () => {
      const q = search.value.trim().toLowerCase();
      const terms = q ? q.split(/\s+/) : [];
      let shown = 0;
      for (const [r, b] of cells) {
        const ok = terms.every((t) => r.hay.includes(t));
        b.hidden = !ok;
        if (ok) shown++;
      }
      empty.hidden = shown > 0;
      root.dataset.shown = String(shown);
    };
    search.addEventListener('input', filter);
    root.dataset.shown = String(list.length);

    // t453u: hide the bar on scroll down, show on scroll up; never while the search field has focus (the app lives in a shadow root,
    // so the focused input is root.getRootNode().activeElement; document.activeElement is only the host there)
    const scroller = (() => { try { const rn = root.getRootNode(); return (rn && rn.host) || host; } catch (_) { return host; } })();
    let lastTop = scroller.scrollTop || 0, barHidden = false;
    const onScroll = () => {
      const top = scroller.scrollTop || 0, delta = top - lastTop;
      lastTop = top;
      const rn = root.getRootNode && root.getRootNode();
      const focused = (rn && rn.activeElement) || document.activeElement;
      const next = focused === search ? false : nextBarHidden(barHidden, delta, top);
      if (next !== barHidden) { barHidden = next; bar.classList.toggle('vv-bar--hidden', next); }
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    cleanups.push(() => scroller.removeEventListener('scroll', onScroll));

    // order: the mount's shuffle (default), or the existing A–Z sort. Same cells either way; the search filter is kept.
    let az = false;
    sortBtn.addEventListener('click', () => {
      az = !az;
      sortBtn.textContent = az ? 'Shuffle' : 'Sort A-Z';
      const order = az ? sortRecords(list) : shuffled;
      grid.replaceChildren(...order.map((r) => cells.get(r)));
      eagerFirst(order);
      filter();
    });

    // ---- popup (built on first use; serves both a record tap and Discover & Listen) ----
    const SERVICES = [['Spotify', 'spotify'], ['Apple Music', 'apple'], ['YouTube', 'youtube']];
    let pop = null, popCard, popCov, popImg, popTitle, popYear, popPress, popTrack, btns, copyBtn, copyIcon, checkIcon, copyStatus, spinBtn, fb, copyTimer = 0, lastCell = null, cur = null;
    // t921u: ONE account control under the buttons. It exists only when GET /api/vault/me answers ok (probed once, on the first popup); no API (today's
    // GitHub Pages site) = it stays hidden and the popup is exactly as before. The sheet (vault-account.js) is import()ed only when it is tapped.
    // SIGN_IN_LABEL is THE one copy of the control's words: the sheet's title is handed this same value (openSignIn opts.title), never retyped there.
    const SIGN_IN_LABEL = 'Sign in to rate & comment';
    let acct = null, acctBtn, acctSheet = null, acctHandle = null;
    const paintAcct = () => { acctBtn.textContent = acct.signedIn ? (acct.username ? '@' + acct.username : 'Signed in') : SIGN_IN_LABEL; acctBtn.hidden = false; };
    const probeAcct = async () => {
      try {
        const r = await fetch('/api/vault/me', { credentials: 'same-origin', signal: ctl ? ctl.signal : undefined });
        const j = r.ok ? await r.json() : null;
        if (!dead && j && j.ok === true) { acct = j; paintAcct(); syncComm(); }
      } catch (_) { /* no API: nothing changes */ }
    };
    const openAcct = async () => {
      if (acctSheet || (acct && acct.signedIn && acct.username)) return;
      acctSheet = true;
      try {
        const m = await import('./vault-account.js');
        acctHandle = m.openSignIn(root, {
          title: SIGN_IN_LABEL,
          start: acct && acct.signedIn ? 'username' : 'email',   // signed in but nameless (they skipped it): straight to the name step
          onSignedIn: (u) => { acct = { ...acct, signedIn: true, username: u.username }; paintAcct(); if (commH) commH.signedIn(); },
          onClose: () => { acctSheet = null; acctHandle = null; try { acctBtn.focus({ preventScroll: true }); } catch (_) { /* ignore */ } },
        });
      } catch (_) { acctSheet = null; }
    };
    // t921u piece 2: the rating + comments section, below the account control. Lazy like the sheet: vault-community.js is import()ed only when a popup
    // shows a record AND /api/vault/me answered ok; it stays hidden until /api/vault/record answers, so a failing API leaves the popup as it was.
    let commBox = null, commH = null, commLoading = false;
    const syncComm = async () => {
      if (!acct || !cur || !pop || pop.hidden || dead) return;
      if (!commH) {
        if (commLoading) return;
        commLoading = true;
        try {
          const m = await import('./vault-community.js');
          if (dead) return;
          commBox = el('div');
          commBox.hidden = true;
          popCard.insertBefore(commBox, fb);
          commH = m.mountCommunity(commBox, { account: () => acct || {}, signIn: openAcct });
        } catch (_) { commBox = null; commH = null; }
        commLoading = false;
        if (!commH) return;
      }
      if (cur && !pop.hidden) commH.setRecord(cur.id);
    };
    cleanups.push(() => { try { if (commH) commH.destroy(); } catch (_) { /* ignore */ } });
    cleanups.push(() => { try { if (acctHandle) acctHandle.close(); } catch (_) { /* ignore */ } });
    const buildPop = () => {
      pop = el('div', 'vv-pop');
      pop.hidden = true;
      pop.setAttribute('role', 'dialog');
      pop.setAttribute('aria-modal', 'true');
      pop.setAttribute('aria-label', 'Record details');
      const card = el('div', 'vv-card');
      const x = el('button', 'vv-x', '×');
      x.type = 'button';
      x.setAttribute('aria-label', 'Close');
      x.addEventListener('click', closePop);
      popImg = document.createElement('img');
      popImg.decoding = 'async';
      // alt is set per record in show() (coverAlt), right after this build
      popTitle = el('h3', 'vv-t');
      popTitle.style.fontWeight = '400';
      popYear = el('p', 'vv-y');
      popPress = el('p', 'vv-y vv-press'); // t996u: reuses the .vv-y year style, no new CSS
      popTrack = el('p', 'vv-track');
      // t936u: Copy is a 44px circle with the Copy mark (aria-label "Copy"); doCopy flips it to the check mark and says "Copied" in the status line
      copyBtn = el('button', 'vv-btn vv-ico');
      copyBtn.type = 'button';
      copyBtn.addEventListener('click', doCopy);
      copyIcon = icon('copy');
      checkIcon = icon('check');
      copyStatus = el('span', 'vv-sr');
      copyStatus.setAttribute('role', 'status');
      resetCopy();
      spinBtn = el('button', 'vv-btn vv-spin', 'Pull Another Record');
      spinBtn.type = 'button';
      spinBtn.addEventListener('click', () => spin(spinBtn));
      acctBtn = el('button', 'vv-btn vv-spin vv-signin');
      acctBtn.type = 'button';
      acctBtn.hidden = true;
      acctBtn.addEventListener('click', openAcct);
      fb = el('input', 'vv-fb');
      fb.type = 'text';
      fb.readOnly = true;
      fb.hidden = true;
      fb.setAttribute('aria-label', 'Selected text, press copy on your keyboard');
      btns = el('div', 'vv-actions');
      popCov = el('div', 'vv-cover');
      popCov.append(popImg);
      card.append(popCov, x, popTitle, popYear, popTrack, btns, spinBtn, acctBtn, fb);
      popCard = card;
      pop.append(card);
      // tap/click on the backdrop (outside the card) closes
      pop.addEventListener('click', (e) => { if (e.target === pop) closePop(); });
      root.append(pop);
      probeAcct();
    };
    function placePop() {
      if (!pop) return;
      let v = 0;
      try {
        const sh = host.getRootNode && host.getRootNode();
        const panel = sh && sh.host && sh.host.parentElement;
        const hd = panel ? panel.querySelector(':scope > .zg-head') : null;
        if (hd) v = popTopInset(hd.getBoundingClientRect(), panel.getBoundingClientRect());
      } catch (_) { v = 0; }
      pop.style.setProperty('--vv-top', v + 'px');
    }
    window.addEventListener('resize', placePop);
    cleanups.push(() => window.removeEventListener('resize', placePop));
    // t921u piece 3: isOpen is the logical state (pop.hidden follows it, one frame or one 200 ms movement later); ver orders the deferred DOM changes
    let isOpen = false, pushed = false, ver = 0, moving = null, scrollAt = 0, backs = 0, wantPush = false, backTimer = 0;
    const cellCover = () => (lastCell && lastCell.querySelector ? lastCell.querySelector('.vv-cover') : null);
    const clipRect = () => { try { return scroller.getBoundingClientRect(); } catch (_) { return null; } };
    const settle = () => { if (moving) { const m = moving; moving = null; m.cancel(); } };   // a pending close finishes before anything else opens
    // ONE history entry (same URL, an object state, no hash) per open popup. Our own history.back() lands a moment later: a popup opened in that gap waits
    // for its echo before pushing, so the echo can neither close the new popup nor eat its entry (1 s fallback if the browser never answers).
    function pushEntry() {
      if (backs > 0) { wantPush = true; return; }
      try { if (window.history && history.pushState) { history.pushState({ vvPop: 1 }, ''); pushed = true; } } catch (_) { pushed = false; }
    }
    function giveBack() {
      if (!pushed) return;
      pushed = false;
      try {
        if (history.state && history.state.vvPop) {
          backs = 1;
          history.back();
          clearTimeout(backTimer);
          backTimer = setTimeout(() => { backs = 0; if (wantPush && isOpen) pushEntry(); wantPush = false; }, 1000);
        }
      } catch (_) { backs = 0; }
    }
    function show(r, track, discover, opener) {
      if (!pop) buildPop();
      placePop();
      settle();
      const wasOpen = isOpen;
      cur = r;
      if (opener && !wasOpen) lastCell = opener === spinBtn ? lastCell : opener;
      popImg.src = r.cover;
      popImg.alt = coverAlt(r);
      popTitle.textContent = r.artist + ' — ' + r.album;
      popYear.textContent = r.year ? String(r.year) : '';
      popYear.hidden = !r.year;
      // t996u: the pressing line exists in the card only for a record that has a note (else it is detached, so the sheet is exactly as before)
      if (r.pressing) { popPress.textContent = r.pressing; popCard.insertBefore(popPress, popTrack); }
      else popPress.remove();
      popTrack.textContent = track;
      popTrack.hidden = !track;
      // only services with a working link get a button. All three missing: the vinyl-only line. Some missing: one "Not on X" line each.
      // Copy always shows when anything is missing.
      const items = [];   // the circles, in one row (Spotify, Apple Music, YouTube, then Copy)
      const notes = [];   // the sentences, each on its own line under the row
      const tl = (discover && track && r.trackLinks[track]) || {};
      for (const [label, key] of SERVICES) {
        let href = tl[key] || r[key];
        if (!href) { notes.push(el('p', 'vv-only', 'Not on ' + label + ' \u2014 try searching it by name.')); continue; }
        const a = el('a', 'vv-btn vv-ico');
        a.setAttribute('aria-label', label);
        a.append(icon(key));
        a.href = href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        items.push(a);
      }
      items.push(copyBtn, copyStatus);
      if (notes.length === SERVICES.length) items.push(el('p', 'vv-only', "This one's only on vinyl \u2014 try searching it by name."));
      else items.push(...notes);
      btns.replaceChildren(...items);
      spinBtn.hidden = !discover;
      clearTimeout(copyTimer);
      resetCopy();
      fb.hidden = true;
      pop.dataset.id = r.id;
      pop.dataset.mode = discover ? 'discover' : 'record';
      if (wasOpen) { syncComm(); return; }
      isOpen = true;
      scrollAt = scroller.scrollTop || 0;
      pushEntry();
      const v = ++ver;
      moving = morph({
        dir: 'open', src: discover ? null : cellCover(), dst: popCov, card: popCard, pop, clip: clipRect(), win: window, doc: document,
        change: () => {
          if (v !== ver) return;   // closed again before the frame came
          pop.hidden = false;
          try { (discover ? spinBtn : pop.querySelector('.vv-x')).focus({ preventScroll: true }); } catch (_) { /* ignore */ }
          syncComm();
        },
      });
    }
    // Discover & Listen: random record from the loaded catalog + one track from its verified `tracks` list (never invented)
    function spin(opener) {
      const withTracks = list.filter((r) => r.tracks.length);
      let pool = withTracks.length && Math.random() < 0.9 ? withTracks : list;
      if (pool.length > 1 && cur) pool = pool.filter((r) => r !== cur);
      const r = pool[Math.floor(Math.random() * pool.length)];
      let track = '';
      if (r.tracks.length) track = r.tracks[Math.floor(Math.random() * r.tracks.length)];
      else console.info('[vinyl-vault] discover-no-tracklist ' + r.id + ' | ' + r.artist + ' | ' + r.album);
      show(r, track, true, opener);
    }
    disc.addEventListener('click', () => spin(disc));
    function closePop() {
      if (!pop || !isOpen) return;
      settle();
      isOpen = false;
      cur = null;
      clearTimeout(copyTimer);
      const v = ++ver;
      const record = pop.dataset.mode === 'record';
      wantPush = false;
      giveBack();   // X / Escape / backdrop give the history entry back; Back already took it (onPop clears pushed first)
      moving = morph({
        dir: 'close', src: record ? cellCover() : null, dst: popCov, card: popCard, pop, clip: clipRect(), win: window, doc: document,
        change: () => {
          if (v !== ver) return;   // opened again meanwhile: that open owns the popup now
          pop.hidden = true;
          popCard.style.animation = '';
          if (moving) moving = null;
        },
      });
      try { if (lastCell) lastCell.focus({ preventScroll: true }); } catch (_) { /* ignore */ }
      try { if ((scroller.scrollTop || 0) !== scrollAt) scroller.scrollTop = scrollAt; } catch (_) { /* ignore */ }
    }
    // Back / iOS edge swipe: the entry is gone, so close the popup. (Forward onto a stale entry with the popup shut does nothing.)
    const onPop = () => {
      if (backs > 0) { backs = 0; clearTimeout(backTimer); if (wantPush && isOpen) pushEntry(); wantPush = false; return; }   // the echo of our own back()
      let ours = false;
      try { ours = !!(history.state && history.state.vvPop); } catch (_) { /* ignore */ }
      if (isOpen && !ours) { pushed = false; closePop(); }
    };
    window.addEventListener('popstate', onPop);
    cleanups.push(() => window.removeEventListener('popstate', onPop));
    cleanups.push(() => { clearTimeout(backTimer); if (pushed) { pushed = false; try { if (history.state && history.state.vvPop) history.back(); } catch (_) { /* ignore */ } } });
    // t936u: the Copy circle has no text. Idle = the copy mark + aria-label "Copy". Copied = the check mark + aria-label "Copied" + the words "Copied" in a
    // visually hidden status line (screen readers hear it), for the same 1.8 s as before, then back to idle.
    function resetCopy() {
      copyBtn.setAttribute('aria-label', 'Copy');
      copyBtn.replaceChildren(copyIcon);
      copyStatus.textContent = '';
    }
    function showCopied() {
      copyBtn.setAttribute('aria-label', 'Copied');
      copyBtn.replaceChildren(checkIcon);
      copyStatus.textContent = 'Copied';
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => { if (copyBtn) resetCopy(); }, 1800);
    }
    async function doCopy() {
      if (!cur) return;
      const text = cur.copyText;
      try {
        await navigator.clipboard.writeText(text);
        fb.hidden = true;
        showCopied();
        return;
      } catch (_) { /* fall through to the selectable fallback */ }
      // fallback: show the text selected so the user can copy it (and try the legacy copy command once)
      fb.value = text;
      fb.hidden = false;
      try { fb.focus({ preventScroll: true }); fb.select(); fb.setSelectionRange(0, text.length); } catch (_) { /* ignore */ }
      let done = false;
      try { done = !!document.execCommand('copy'); } catch (_) { done = false; }
      if (done) showCopied();
    }

    // window-capture runs before the harness' document-capture Escape handler: Escape closes the popup first, a second Escape the panel
    const keyFn = (e) => {
      if (e.key === 'Escape' && pop && isOpen && !acctSheet) { e.preventDefault(); e.stopPropagation(); closePop(); }
    };
    window.addEventListener('keydown', keyFn, true);
    cleanups.push(() => window.removeEventListener('keydown', keyFn, true));
    cleanups.push(() => clearTimeout(copyTimer));
  }

  return {
    unmount() {
      if (dead) return;
      dead = true;
      try { if (ctl) ctl.abort(); } catch (_) { /* ignore */ }
      for (const fn of cleanups) { try { fn(); } catch (_) { /* ignore */ } }
      cleanups.length = 0;
      try { if (root) root.remove(); if (style) style.remove(); } catch (_) { /* ignore */ }
      try { host.style.padding = prevPad; } catch (_) { /* ignore */ }
    },
  };
}
