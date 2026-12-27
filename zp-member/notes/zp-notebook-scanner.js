// zp-member/notes/zp-notebook-scanner.js — master-only phone scanner for handwritten notebooks (Blake t1311u / t1312u / t1315u: verbatim colour scans).
//   openNotebookScanner({ notebooks, notebookId, post, onView(notebookId, pageId), onClose() })
// Imported only by zp-notebooks-view.js after a master's tap. It owns one full-screen <dialog>:
//   choose the notebook -> live full-screen portrait camera that auto-scans each page as Blake flips through (manual shutter too),
//   or phone-camera / photo files -> corners, colour, rotate -> save.
// Live captures are flattened, colour-scanned and uploaded in order by a background queue, so the camera never waits.
// A failed save is kept and offered again; closing warns before losing it.
import { NOTEBOOK_LIMITS, newNotebookId, pageCountLabel } from '../../shared/zp-notebooks.js';
import { detectDocumentQuad, detectLivePageQuad, enhanceBWScan, findPageQuad, fullQuad, isConvexQuad, SCAN_MAX_EDGE, scanSize, trimDarkBorders, warpPage } from './zp-notebook-image.js';
import { ANALYSIS, createAutoCapture, laplacianVariance, portraitGuide, quadFromCrop, rectQuad, toGray, viewRectToVideo } from './zp-notebook-scan-engine.js';
import { openLightbox } from './zp-notebook-lightbox.js';

const JPEG_QUALITY = 0.84;
const FOCUS_SAMPLE_WIDTH = 320, PREVIEW_WAIT_MS = 1600;
const QUAD_SAMPLE_MAX_EDGE = 280;
const SOURCE_MAX_EDGE = 2400; // keeps a 12 MP photo inside iPhone canvas memory, still well above the 1500 px scan
const LIVE_SOURCE_MAX_EDGE = 1800;
const CSS = `
.zns{position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;overflow:hidden;background:#f7f1e6}
.zns[open]{display:flex;flex-direction:column}
.zns::backdrop{background:#f7f1e6}
.zns [hidden]{display:none!important}
.zns .zp-btn{min-height:46px}
.zns .zp-btn:disabled{opacity:.45}
.zns-main.zp-btn{background:var(--zp-oxblood);border-color:var(--zp-oxblood);color:var(--zp-on-oxblood)}
.zns-main.zp-btn:hover{background:var(--zp-oxblood-deep)}
.zns-top{flex:none;display:flex;align-items:center;gap:10px;padding:max(10px,env(safe-area-inset-top)) 14px 10px;border-bottom:1px solid var(--zp-line)}
.zns-top h2{flex:1 1 auto;min-width:0;margin:0;font-size:16px;font-weight:400;letter-spacing:.07em;text-transform:uppercase;color:var(--zp-ink-hi);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.zns-status{flex:none;font-size:13px;color:var(--zp-dim)}
.zns-status[data-ok]{color:#2c6b3f}
.zns-body{flex:1 1 auto;min-height:0;display:flex;flex-direction:column}
.zns-start{width:100%;max-width:460px;margin:0 auto;padding:22px 18px 40px;overflow-y:auto;display:grid;gap:14px;align-content:start}
.zns-start label{display:grid;gap:5px;font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:var(--zp-dim)}
.zns-start input,.zns-start select{width:100%;min-height:48px;padding:9px 14px;font-size:16px;letter-spacing:.02em;color:var(--zp-ink-hi);background:var(--zp-paper);border:1px solid rgba(42,34,29,.28);border-radius:10px}
.zns-start .zp-btn{width:100%;min-height:54px}
.zns-new{display:grid;gap:14px}
.zns-hint{margin:0;font-size:14px;line-height:1.45;color:var(--zp-dim);text-align:center}
.zns-error{margin:0;font-size:14px;text-align:center;color:var(--zp-oxblood-deep)}
.zns-error:empty{display:none}
.zns[data-live] .zns-top{display:none}
.zns-camera{position:absolute;inset:0;overflow:hidden;background:#000}
.zns-camera video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000}
.zns-live-overlay{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible}
.zns-live-overlay polygon{fill:rgba(126,224,143,.13);stroke:#7ee08f;stroke-width:2;stroke-linejoin:round;vector-effect:non-scaling-stroke}
.zns .zns-crop-mode{border-color:rgba(126,224,143,.8)}
.zns-guide{position:absolute;pointer-events:none;outline:1px solid rgba(255,250,240,.58);outline-offset:-1px;transition:opacity .2s,outline-color .12s}
.zns-guide i{position:absolute;width:38px;height:38px;border:4px solid rgba(255,250,240,.9);transition:border-color .15s,filter .15s}
.zns-guide[data-phase="lock"] i,.zns-guide[data-phase="captured"] i{border-color:rgb(255,calc(250 - 60 * var(--lock,0)),calc(240 - 150 * var(--lock,0)))}
.zns-guide[data-phase="captured"]{outline:2px solid #7ee08f;outline-offset:-2px;box-shadow:inset 0 0 0 1px rgba(126,224,143,.75)}
.zns-guide[data-phase="captured"] i{border-color:#7ee08f}
.zns-guide i:nth-child(1){left:0;top:0;border-right:0;border-bottom:0;border-radius:8px 0 0 0}.zns-guide i:nth-child(2){right:0;top:0;border-left:0;border-bottom:0;border-radius:0 8px 0 0}
.zns-guide i:nth-child(3){right:0;bottom:0;border-left:0;border-top:0;border-radius:0 0 8px 0}.zns-guide i:nth-child(4){left:0;bottom:0;border-right:0;border-top:0;border-radius:0 0 0 8px}
.zns-flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none}
.zns-flash[data-on]{animation:zns-flash .22s ease-out}
@keyframes zns-flash{from{opacity:.85}to{opacity:0}}
.zns-live-top{position:absolute;left:0;right:0;top:0;display:flex;align-items:center;gap:8px;padding:max(12px,env(safe-area-inset-top)) 12px 10px;background:linear-gradient(rgba(0,0,0,.45),rgba(0,0,0,0))}
.zns-live-title{flex:1 1 auto;min-width:0;font-size:15px;font-weight:400;letter-spacing:.07em;text-transform:uppercase;color:#fffaf0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 3px rgba(0,0,0,.6)}
.zns .zns-pill{flex:none;min-height:40px;padding:6px 14px;border-radius:999px;border:1px solid rgba(255,250,240,.45);background:rgba(20,16,13,.45);color:#fffaf0;font:inherit;font-size:13px;letter-spacing:.06em;text-transform:uppercase;cursor:pointer;touch-action:manipulation;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
.zns .zns-pill[aria-pressed="true"]{background:rgba(255,250,240,.88);color:#2a221d}
.zns-count{flex:none;min-width:34px;padding:5px 10px;border-radius:999px;background:rgba(20,16,13,.45);color:#fffaf0;font-size:13px;text-align:center}
.zns-live-bottom{position:absolute;left:0;right:0;bottom:0;display:grid;gap:12px;justify-items:center;padding:26px 14px max(16px,env(safe-area-inset-bottom));background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,.5))}
.zns-live-status{margin:0;padding:7px 16px;border-radius:999px;background:rgba(20,16,13,.55);color:#fffaf0;font-size:14px;letter-spacing:.03em;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
.zns-live-controls{width:100%;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:10px}
.zns-last{justify-self:start;display:grid;gap:6px;justify-items:center;min-width:64px}
.zns-last-shot{display:block;width:52px;height:68px;margin:0;padding:0;overflow:hidden;border-radius:6px;border:2px solid rgba(255,250,240,.85);background:#2a221d;cursor:pointer;touch-action:manipulation}
.zns-last-shot:focus-visible{outline:2px solid #7ee08f;outline-offset:3px}
.zns-last img{display:block;width:100%;height:100%;object-fit:cover;background:#2a221d}
.zns .zns-last .zns-pill,.zns .zns-torch .zns-pill{min-height:34px;padding:4px 10px;font-size:12px}
.zns-torch{justify-self:end}
.zns-shutter{width:76px;height:76px;padding:0;border:5px solid rgba(21,17,14,.6);border-radius:50%;background:#fffaf0;box-shadow:0 0 0 4px #fffaf0;cursor:pointer;touch-action:manipulation}
.zns-shutter:active{background:#d9cfbd}.zns-shutter:disabled{opacity:.35}
.zns-crop{flex:1 1 auto;min-height:0;display:flex;flex-direction:column}
.zns-table{position:relative;flex:1 1 auto;min-height:0;overflow:hidden;background:#2a221d;touch-action:none;user-select:none;-webkit-user-select:none}
.zns-table canvas,.zns-table svg{position:absolute;display:block}
.zns-table svg{overflow:visible;pointer-events:none}
.zns-table polygon{fill:rgba(255,250,240,.08);stroke:#fffaf0;stroke-width:2}
.zns-corner{position:absolute;width:56px;height:56px;margin:-28px 0 0 -28px;padding:0;background:none;border:0;cursor:grab;touch-action:none}
.zns-corner::before{content:"";position:absolute;inset:14px;border:3px solid #fffaf0;border-radius:50%;background:rgba(184,58,40,.3);box-shadow:0 0 0 2px rgba(42,34,29,.6)}
.zns-corner:focus-visible{outline:2px solid #fffaf0;border-radius:50%}
.zns-controls{flex:none;display:grid;gap:9px;width:100%;max-width:640px;margin:0 auto;padding:12px 12px max(14px,env(safe-area-inset-bottom))}
.zns-row{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:8px}
.zns-row .zp-btn{padding:6px 5px;font-size:12px;letter-spacing:.05em}
`;

const SHELL = `
<header class="zns-top"><h2>Scan Notebook</h2><span class="zns-status" role="status"></span><button type="button" class="zp-btn" data-zns="retry" hidden>Retry</button><button type="button" class="zp-btn" data-zns="close">Done</button></header>
<div class="zns-body">
  <div class="zns-start">
    <label>Notebook<select data-zns-field="notebook"></select></label>
    <div class="zns-new"><label>Title<input data-zns-field="title" maxlength="${NOTEBOOK_LIMITS.titleChars}" autocomplete="off"></label>
      <label>Subtitle or date (optional)<input data-zns-field="subtitle" maxlength="${NOTEBOOK_LIMITS.subtitleChars}" autocomplete="off"></label></div>
    <p class="zns-error" role="alert"></p>
    <button type="button" class="zp-btn zns-main" data-zns="camera">Open Camera</button>
    <button type="button" class="zp-btn" data-zns="phone">Use Phone Camera App</button>
    <button type="button" class="zp-btn" data-zns="photos">Choose Photos</button>
    <p class="zns-hint">Open Camera scans each page by itself as you flip through. Phone photos let you adjust the corners.</p>
    <input type="file" accept="image/*" capture="environment" data-zns-file="phone" hidden>
    <input type="file" accept="image/*" multiple data-zns-file="photos" hidden>
  </div>
  <div class="zns-camera" hidden>
    <video playsinline muted autoplay></video>
    <div class="zns-guide" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <svg class="zns-live-overlay" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon hidden></polygon></svg>
    <div class="zns-flash" aria-hidden="true"></div>
    <div class="zns-live-top">
      <strong class="zns-live-title"></strong>
      <span class="zns-count" aria-label="Pages scanned">0</span>
      <button type="button" class="zns-pill zns-crop-mode" data-zns="crop-mode" aria-pressed="false">Frame Crop</button>
      <button type="button" class="zns-pill" data-zns="auto" aria-pressed="true">Auto</button>
      <button type="button" class="zns-pill" data-zns="done">Done</button>
    </div>
    <div class="zns-live-bottom">
      <p class="zns-live-status" role="status">Point the camera at a page…</p>
      <div class="zns-live-controls">
        <div class="zns-last"><button type="button" class="zns-last-shot" data-zns="last" aria-label="View last scan" hidden><img alt=""></button><button type="button" class="zns-pill" data-zns="undo" hidden>Undo</button></div>
        <button type="button" class="zns-shutter" data-zns="shoot" aria-label="Scan this page now"></button>
        <div class="zns-torch"><button type="button" class="zns-pill" data-zns="flash" aria-pressed="false">Flash</button></div>
      </div>
    </div>
  </div>
  <div class="zns-crop" hidden>
    <div class="zns-table"><canvas></canvas><svg aria-hidden="true"><polygon></polygon></svg>${['Top left', 'Top right', 'Bottom right', 'Bottom left'].map((name, i) => '<button type="button" class="zns-corner" data-corner="' + i + '" aria-label="' + name + ' corner"></button>').join('')}</div>
    <div class="zns-controls">
      <div class="zns-row" role="group" aria-label="Scan mode"><button type="button" class="zp-btn" data-zns="color" aria-pressed="true">Color Scan</button><button type="button" class="zp-btn" data-zns="original" aria-pressed="false">Original</button></div>
      <div class="zns-row"><button type="button" class="zp-btn" data-zns="preview" aria-pressed="false">Preview</button><button type="button" class="zp-btn" data-zns="rotate">Rotate 90°</button><button type="button" class="zp-btn" data-zns="full">Full Frame</button><button type="button" class="zp-btn" data-zns="retake">Retake</button></div>
      <div class="zns-row"><button type="button" class="zp-btn" data-zns="save-view">Save & View Notebook</button><button type="button" class="zp-btn zns-main" data-zns="save-next">Save & Scan Next</button></div>
    </div>
  </div>
</div>`;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}
const pen = (canvas) => { const g = canvas.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; return g; };
const release = (canvas) => { if (canvas) canvas.width = canvas.height = 0; }; // iPhone frees canvas memory only this way

function copyOf(source, width, height, maxEdge) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  const canvas = makeCanvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
  pen(canvas).drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function decodeFile(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image(); // the browser applies the photo's own rotation
    image.src = url;
    await image.decode();
    return copyOf(image, image.naturalWidth, image.naturalHeight, SOURCE_MAX_EDGE);
  } finally { URL.revokeObjectURL(url); }
}

async function rearCameraStream() {
  const request = (width, height) => navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: width }, height: { ideal: height } }, audio: false,
  });
  try { return await request(3840, 2160); }
  catch (error) {
    if (error.name !== 'OverconstrainedError') throw error;
    return request(1920, 1080);
  }
}

const toJpeg = (canvas, quality) => new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('jpeg'))), 'image/jpeg', quality));
const toBase64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

async function jpegOf(canvas) {
  let quality = JPEG_QUALITY, blob = await toJpeg(canvas, quality);
  while (blob.size > NOTEBOOK_LIMITS.pageBytes && quality > 0.4) blob = await toJpeg(canvas, quality -= 0.12);
  return blob;
}

function straightBounds(quad) {
  const level = Math.abs(quad[0].y - quad[1].y) < 0.01 && Math.abs(quad[3].y - quad[2].y) < 0.01;
  const upright = Math.abs(quad[0].x - quad[3].x) < 0.01 && Math.abs(quad[1].x - quad[2].x) < 0.01;
  if (!level || !upright) return null;
  const left = Math.min(quad[0].x, quad[1].x), top = Math.min(quad[0].y, quad[3].y);
  return { left, top, width: Math.abs(quad[1].x - quad[0].x), height: Math.abs(quad[3].y - quad[0].y) };
}

/** Source photo + corners + mode -> the finished page canvas. Axis-aligned guide crops never enter the projective warp. */
function makeScan(source, quad, mode, maxEdge) {
  const size = scanSize(quad, maxEdge);
  const canvas = makeCanvas(size.width, size.height), g = pen(canvas), straight = straightBounds(quad);
  if (straight) g.drawImage(source, straight.left, straight.top, straight.width, straight.height, 0, 0, size.width, size.height);
  if (straight && mode === 'original') return canvas;
  const page = straight ? g.getImageData(0, 0, size.width, size.height) : warpPage(pen(source).getImageData(0, 0, source.width, source.height), quad, g.createImageData(size.width, size.height));
  if (mode === 'color') enhanceBWScan(page);
  g.putImageData(page, 0, 0);
  return canvas;
}

export function openNotebookScanner({ notebooks, notebookId, post, onView, onClose }) {
  const choices = notebooks.map(({ id, title, pages }) => ({ id, title, count: pages.length }));
  const newest = notebooks.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  let target = choices.find((item) => item.id === (notebookId || (newest && newest.id))) || null;
  let stream = null, from = 'camera', files = [], source = null, quad = null, mode = 'color', preview = false, result = null, fit = null;
  let saved = 0, firstPage = '', working = false, closed = false;
  const queue = []; // finished work waiting for the server, oldest first
  let sending = null, active = null, stuck = false;
  // live camera
  const auto = createAutoCapture();
  const analysis = makeCanvas(ANALYSIS.width, ANALYSIS.height), focus = makeCanvas(FOCUS_SAMPLE_WIDTH, Math.round(FOCUS_SAMPLE_WIDTH * ANALYSIS.height / ANALYSIS.width));
  const quadAnalysis = makeCanvas(1, 1);
  let autoOn = true, torchOn = false, cropMode = 'frame', liveQuad = null, loopTimer = 0, guideCrop = null, shots = [], processing = Promise.resolve(), finishing = false;
  let liveAnalysisTick = 0;
  let viewer = null;

  const style = document.createElement('style');
  style.dataset.zpNotebookScanner = '';
  style.textContent = CSS;
  document.head.appendChild(style);
  const dialog = document.createElement('dialog');
  dialog.className = 'zp zns';
  dialog.setAttribute('aria-label', 'Scan notebook');
  dialog.innerHTML = SHELL;
  document.body.appendChild(dialog);
  const $ = (selector) => dialog.querySelector(selector);
  const field = (name) => $('[data-zns-field="' + name + '"]');
  const table = $('.zns-table'), canvas = $('.zns-table canvas'), video = $('video'), guide = $('.zns-guide');
  const complain = (text) => { $('.zns-error').textContent = text; };
  const liveStatus = (text) => { $('.zns-live-status').textContent = text; };

  function paintStatus() {
    const status = $('.zns-status'), waiting = queue.filter((job) => job.page && !job.cancelled).length;
    status.textContent = stuck ? waiting + ' not saved' : waiting ? 'Saving ' + waiting + '…' : saved ? '✓ ' + saved + ' saved' : '';
    status.toggleAttribute('data-ok', !waiting && saved > 0);
    const retry = $('[data-zns="retry"]');
    retry.hidden = !stuck;
    const retryHome = dialog.hasAttribute('data-live') ? $('.zns-live-top') : $('.zns-top');
    if (retry.parentElement !== retryHome) retryHome.insertBefore(retry, retryHome.querySelector('[data-zns="done"], [data-zns="close"]'));
    $('.zns-top h2').textContent = target ? target.title : 'Scan Notebook';
    $('.zns-live-title').textContent = target ? target.title : 'Scan Notebook';
    $('.zns-count').textContent = String(shots.length);
    const last = shots.at(-1);
    const thumbButton = $('[data-zns="last"]'), thumb = $('.zns-last img');
    thumbButton.hidden = !last;
    if (last && thumb.getAttribute('src') !== last.thumb) thumb.src = last.thumb;
    $('[data-zns="undo"]').hidden = !last;
  }
  function paintChoices() {
    const select = field('notebook');
    select.replaceChildren(...choices.map((item) => new Option(item.title + ' (' + pageCountLabel(item.count) + ')', item.id)), new Option('+ New notebook', ''));
    select.value = target ? target.id : '';
    $('.zns-new').hidden = Boolean(target);
  }
  function step(name) {
    for (const part of ['start', 'camera', 'crop']) $('.zns-' + part).hidden = part !== name;
    dialog.toggleAttribute('data-live', name === 'camera');
    if (name !== 'camera') stopLoop();
    if (name !== 'crop') { release(source); release(result); source = result = null; }
    if (name === 'start') { stopCamera(); paintChoices(); }
    paintStatus();
  }

  // ---- saving, in page order ----
  async function send() {
    stuck = false;
    paintStatus();
    while (queue.length) {
      const job = queue[0];
      if (job.cancelled && !job.saved) { queue.shift(); continue; }
      active = job;
      for (let tries = 0; ; tries++) {
        try { await post(await job.body()); break; }
        catch (error) {
          if (tries === 2 || (error.status !== 0 && error.status !== 503)) { console.warn('[zp-notebook-scanner] save failed', error); stuck = true; active = null; paintStatus(); return; }
          await pause(1500 * (tries + 1));
        }
      }
      active = null;
      queue.shift();
      if (job.page) { job.saved = true; if (!job.cancelled) { saved++; job.notebook.count++; } }
      if (job.page && job.cancelled) queue.unshift({ body: () => ({ action: 'delete-page', notebookId: job.notebook.id, pageId: job.pageId }) }); // Undo arrived while it was saving
      paintStatus();
    }
  }
  const flush = () => (sending ||= send().finally(() => { sending = null; }));

  function chooseTarget() {
    complain('');
    if (target) return true;
    const title = field('title').value.trim(), subtitle = field('subtitle').value.trim();
    if (!title) { complain('Give the notebook a title first.'); field('title').focus(); return false; }
    target = { id: newNotebookId(), title, count: 0, subtitle, isNew: true }; // created with its first saved page, so a cancelled scan leaves nothing behind
    choices.unshift(target);
    return true;
  }

  /** Queue one finished page (and the notebook itself, the first time) for upload in order. */
  function queuePage(notebook, pageId, blob, width, height) {
    if (notebook.isNew) {
      notebook.isNew = false;
      queue.push({ body: () => ({ action: 'create-notebook', notebookId: notebook.id, title: notebook.title, subtitle: notebook.subtitle }) });
    }
    const job = { page: true, notebook, pageId, saved: false, cancelled: false, body: async () => ({ action: 'add-page', notebookId: notebook.id, pageId, mime: 'image/jpeg', width, height, label: '', imageBase64: await toBase64(blob) }) };
    queue.push(job);
    firstPage ||= pageId;
    flush();
    return job;
  }

  async function save(view) {
    if (working || !source) return;
    working = true;
    for (const control of dialog.querySelectorAll('.zns-controls button')) control.disabled = true;
    $('.zns-status').textContent = 'Scanning…';
    await pause(30); // let the phone paint before the pixel work
    try {
      const page = makeScan(source, quad, mode);
      const blob = await jpegOf(page);
      const notebook = target, pageId = newNotebookId(), { width, height } = page;
      release(page);
      queuePage(notebook, pageId, blob, width, height);
      if (view) {
        step('start');
        await flush();
        if (!stuck) { finish(); onView(notebook.id, firstPage); }
      } else await nextPage();
    } catch (error) {
      console.warn('[zp-notebook-scanner] scan failed', error);
      step('start');
      complain('That photo could not be scanned. Try it again.');
    } finally {
      working = false;
      for (const control of dialog.querySelectorAll('.zns-controls button')) control.disabled = false;
    }
  }

  // ---- getting a photo ----
  async function nextPage() {
    if (files.length) return openFile(files.shift());
    if (from === 'camera') return openCamera();
    step('start');
    if (from === 'phone') $('[data-zns-file="phone"]').click(); // one tap keeps going; if the phone blocks it the button is right there
  }

  async function openCamera() {
    from = 'camera';
    step('camera');
    const shutter = $('.zns-shutter');
    shutter.disabled = true;
    try {
      if (!stream || !stream.getVideoTracks().some((track) => track.readyState === 'live')) {
        // Prefer a 4K rear-camera frame so focus and the saved page retain fine handwriting detail.
        stream = await rearCameraStream();
        if (closed) { stopCamera(); return; }
        video.srcObject = stream;
      }
      await video.play();
      placeGuide();
      shutter.disabled = false;
      startLoop();
    } catch (error) {
      console.warn('[zp-notebook-scanner] camera unavailable', error && error.name);
      stopCamera();
      if (closed) return;
      step('start');
      complain(error && error.name === 'NotAllowedError' ? 'The camera is blocked for this site. Allow it in your browser, or use the phone camera app below.' : 'The live camera is not available here. Use the phone camera app or choose photos.');
    }
  }
  function paintTorch() {
    $('[data-zns="flash"]').setAttribute('aria-pressed', String(torchOn));
  }
  async function applyTorch(track, on) {
    try { await track.applyConstraints({ advanced: [{ torch: on }] }); }
    catch { await track.applyConstraints({ torch: on }); }
  }
  function torchUnsupported() {
    torchOn = false;
    paintTorch();
    liveStatus('Flash not supported in this browser');
  }
  async function toggleTorch() {
    const track = stream && stream.getVideoTracks()[0];
    if (!track || track.readyState !== 'live' || !track.getCapabilities?.().torch) {
      torchUnsupported();
      return;
    }
    const next = !torchOn;
    try {
      await applyTorch(track, next);
      torchOn = next;
      paintTorch();
      liveStatus(next ? 'Flash on' : 'Flash off');
    } catch { torchUnsupported(); }
  }
  function stopCamera() {
    stopLoop();
    clearLiveQuad();
    const track = stream && stream.getVideoTracks()[0];
    if (track) applyTorch(track, false).catch(() => {});
    torchOn = false;
    paintTorch();
    if (stream) for (const track of stream.getTracks()) track.stop();
    stream = null;
    video.srcObject = null;
  }
  function placeGuide() {
    const box = $('.zns-camera').getBoundingClientRect();
    if (!box.width || !box.height) return;
    const g = portraitGuide(box.width, box.height);
    Object.assign(guide.style, { left: g.left + 'px', top: g.top + 'px', width: g.width + 'px', height: g.height + 'px' });
    guideCrop = video.videoWidth ? viewRectToVideo(g, { width: box.width, height: box.height }, { width: video.videoWidth, height: video.videoHeight }) : null;
    paintLiveQuad();
  }

  // ---- live analysis: page present -> steady -> capture, never the same page twice ----
  function clearLiveQuad() {
    liveQuad = null;
    $('.zns-live-overlay polygon').setAttribute('hidden', '');
  }
  function paintLiveQuad() {
    const polygon = $('.zns-live-overlay polygon'), box = $('.zns-camera').getBoundingClientRect();
    if (!liveQuad || !box.width || !box.height || !video.videoWidth) {
      polygon.setAttribute('hidden', '');
      return;
    }
    const scale = Math.max(box.width / video.videoWidth, box.height / video.videoHeight);
    const offsetX = (box.width - video.videoWidth * scale) / 2, offsetY = (box.height - video.videoHeight * scale) / 2;
    const points = liveQuad.map((p) => ({
      x: (offsetX + p.x * scale) * 100 / box.width,
      y: (offsetY + p.y * scale) * 100 / box.height,
    }));
    polygon.setAttribute('points', points.map((p) => p.x + ',' + p.y).join(' '));
    polygon.removeAttribute('hidden');
  }
  function updateLiveQuad() {
    if (!guideCrop) { clearLiveQuad(); return; }
    const scale = Math.min(1, QUAD_SAMPLE_MAX_EDGE / Math.max(guideCrop.width, guideCrop.height));
    const width = Math.max(1, Math.round(guideCrop.width * scale)), height = Math.max(1, Math.round(guideCrop.height * scale));
    if (quadAnalysis.width !== width) quadAnalysis.width = width;
    if (quadAnalysis.height !== height) quadAnalysis.height = height;
    const g = pen(quadAnalysis);
    g.drawImage(video, guideCrop.left, guideCrop.top, guideCrop.width, guideCrop.height, 0, 0, width, height);
    const found = detectDocumentQuad(g.getImageData(0, 0, width, height));
    if (!found) { clearLiveQuad(); return; }
    const detected = quadFromCrop(found.quad, guideCrop, quadAnalysis);
    const jump = liveQuad && detected.some((p, i) => Math.hypot(p.x - liveQuad[i].x, p.y - liveQuad[i].y) > Math.min(video.videoWidth, video.videoHeight) * 0.12);
    liveQuad = !liveQuad || jump ? detected : detected.map((p, i) => ({
      x: liveQuad[i].x * 0.65 + p.x * 0.35,
      y: liveQuad[i].y * 0.65 + p.y * 0.35,
    }));
    paintLiveQuad();
  }
  function startLoop() {
    stopLoop();
    clearLiveQuad();
    liveAnalysisTick = 0;
    const tick = () => {
      loopTimer = 0;
      if (closed || $('.zns-camera').hidden || !video.videoWidth) return;
      if (!guideCrop) placeGuide();
      if (guideCrop && !finishing) analyse();
      loopTimer = setTimeout(tick, ANALYSIS.everyMs);
    };
    loopTimer = setTimeout(tick, ANALYSIS.everyMs);
  }
  function stopLoop() { if (loopTimer) clearTimeout(loopTimer); loopTimer = 0; auto.pause(); }
  function readAnalysis() {
    const g = pen(analysis);
    g.drawImage(video, guideCrop.left, guideCrop.top, guideCrop.width, guideCrop.height, 0, 0, ANALYSIS.width, ANALYSIS.height);
    return g.getImageData(0, 0, ANALYSIS.width, ANALYSIS.height);
  }
  function readGuide() {
    return toGray(readAnalysis());
  }
  function readFocus() {
    const height = Math.max(1, Math.round(FOCUS_SAMPLE_WIDTH * guideCrop.height / guideCrop.width));
    if (focus.height !== height) focus.height = height;
    const g = pen(focus);
    g.drawImage(video, guideCrop.left, guideCrop.top, guideCrop.width, guideCrop.height, 0, 0, focus.width, height);
    return g.getImageData(0, 0, focus.width, height);
  }
  function analyse() {
    const pixels = readAnalysis();
    if (liveAnalysisTick++ % 2 === 0) updateLiveQuad();
    if (!autoOn) return;
    const sharpness = laplacianVariance(readFocus());
    const answer = auto.tick(toGray(pixels), ANALYSIS.width, ANALYSIS.height, performance.now(), sharpness);
    guide.dataset.phase = answer.phase;
    guide.style.setProperty('--lock', answer.progress.toFixed(2));
    if (!stuck) liveStatus(answer.status);
    if (answer.capture) capture();
  }

  /** Grab the full frame now, show it at once, and scan + upload it in the background in capture order. */
  function capture() {
    if (!video.videoWidth || !guideCrop || finishing) return;
    const frame = copyOf(video, video.videoWidth, video.videoHeight, LIVE_SOURCE_MAX_EDGE);
    const k = frame.width / video.videoWidth;
    const crop = { left: guideCrop.left * k, top: guideCrop.top * k, width: guideCrop.width * k, height: guideCrop.height * k };
    const shotCropMode = cropMode;
    const lockedQuad = liveQuad ? liveQuad.map((p) => ({ x: p.x * k, y: p.y * k })) : null;
    const flash = $('.zns-flash');
    flash.removeAttribute('data-on'); void flash.offsetWidth; flash.setAttribute('data-on', '');
    navigator.vibrate?.(20);
    const thumbCanvas = makeCanvas(104, 136);
    pen(thumbCanvas).drawImage(frame, crop.left, crop.top, crop.width, crop.height, 0, 0, 104, 136);
    const shot = { thumb: thumbCanvas.toDataURL('image/jpeg', 0.7), previewUrl: '', processed: null, job: null, cancelled: false };
    release(thumbCanvas);
    shots.push(shot);
    liveStatus('Flip page');
    guide.dataset.phase = 'captured';
    paintStatus();
    shot.processed = processing.then(() => processShot(shot, frame, crop, 'color', lockedQuad, shotCropMode)).catch((error) => {
      console.warn('[zp-notebook-scanner] scan failed', error);
      release(frame);
      revokePreview(shot);
      return null;
    });
    processing = shot.processed;
  }
  async function processShot(shot, frame, crop, shotMode, lockedQuad, shotCropMode) {
    await pause(0);
    if (shot.cancelled) { release(frame); return null; }
    let pageQuad = lockedQuad || (shotCropMode === 'frame' ? rectQuad(crop) : null);
    if (!lockedQuad) {
      const scale = Math.min(1, QUAD_SAMPLE_MAX_EDGE / Math.max(crop.width, crop.height));
      const small = makeCanvas(Math.max(1, Math.round(crop.width * scale)), Math.max(1, Math.round(crop.height * scale)));
      const g = pen(small);
      g.drawImage(frame, crop.left, crop.top, crop.width, crop.height, 0, 0, small.width, small.height);
      const pixels = g.getImageData(0, 0, small.width, small.height);
      const detected = detectDocumentQuad(pixels);
      if (detected) pageQuad = quadFromCrop(detected.quad, crop, small);
      if (!detected && shotCropMode === 'frame') {
        const trimmed = trimDarkBorders(pixels);
        const full = fullQuad(small.width, small.height);
        const unchanged = trimmed.every((p, i) => p.x === full[i].x && p.y === full[i].y);
        if (!unchanged) pageQuad = quadFromCrop(trimmed, crop, small);
      }
      release(small);
    }
    if (!pageQuad) {
      const small = makeCanvas(Math.round(ANALYSIS.width * 1.5), Math.round(ANALYSIS.height * 1.5));
      pen(small).drawImage(frame, crop.left, crop.top, crop.width, crop.height, 0, 0, small.width, small.height);
      const smallData = pen(small).getImageData(0, 0, small.width, small.height);
      const found = detectLivePageQuad(smallData);
      pageQuad = found ? quadFromCrop(found, crop, small) : rectQuad(crop);
      release(small);
    }
    const page = makeScan(frame, pageQuad, shotMode, SCAN_MAX_EDGE);
    release(frame);
    const blob = await jpegOf(page);
    const { width, height } = page;
    release(page);
    if (shot.cancelled) return null;
    shot.previewUrl = URL.createObjectURL(blob);
    shot.job = queuePage(target, newNotebookId(), blob, width, height);
    paintStatus();
    return shot.previewUrl;
  }

  function revokePreview(shot) {
    if (shot.previewUrl) URL.revokeObjectURL(shot.previewUrl);
    shot.previewUrl = '';
  }

  async function lastShotSource(shot) {
    if (!shot.previewUrl && shot.processed) await Promise.race([shot.processed.catch(() => null), pause(PREVIEW_WAIT_MS)]);
    return shot.previewUrl || shot.thumb;
  }

  function viewLastShot() {
    const shot = shots.at(-1);
    if (!shot || viewer) return;
    stopLoop();
    viewer = openLightbox({
      items: [{ src: () => lastShotSource(shot) }], index: 0, mount: dialog, closeLabel: 'Back to Camera',
      actions: [{ label: 'Delete / Retake', onClick: () => { undo(); if (viewer) viewer.close(); } }],
      onClose: () => {
        viewer = null;
        if (!closed && !$('.zns-camera').hidden) startLoop();
      },
    });
  }

  async function undo() {
    const shot = shots.pop();
    if (!shot) return;
    shot.cancelled = true;
    revokePreview(shot);
    auto.forget();
    if (shot.job) {
      const job = shot.job;
      job.cancelled = true;
      const at = queue.indexOf(job);
      if (at >= 0 && job !== active) queue.splice(at, 1);
      else if (job.saved) { queue.push({ body: () => ({ action: 'delete-page', notebookId: job.notebook.id, pageId: job.pageId }) }); job.notebook.count--; saved--; flush(); }
      if (shot.job.pageId === firstPage) firstPage = shots.find((item) => item.job)?.job.pageId || '';
    }
    liveStatus('Removed the last scan');
    paintStatus();
  }

  async function done() {
    if (finishing) return;
    finishing = true;
    stopLoop();
    await processing;
    if (queue.length && !stuck) { liveStatus('Finishing upload…'); $('.zns-status').textContent = 'Finishing upload…'; await flush(); }
    finishing = false;
    if (stuck) { paintStatus(); liveStatus('Some pages did not save. Tap Retry.'); return; }
    const notebook = target, open = shots.length > 0;
    finish();
    if (open && notebook) onView(notebook.id, firstPage);
  }

  async function openFile(file) {
    try { openPhoto(await decodeFile(file)); }
    catch (error) {
      console.warn('[zp-notebook-scanner] photo not readable', error && error.name);
      const skipped = file.name || 'That photo';
      if (files.length) { await openFile(files.shift()); return; }
      step('start');
      complain(skipped + ' could not be opened. Use a JPEG or PNG photo.');
    }
  }
  function openPhoto(photo) {
    if (closed) { release(photo); return; }
    release(source);
    source = photo;
    const small = copyOf(photo, photo.width, photo.height, 200);
    const smallData = pen(small).getImageData(0, 0, small.width, small.height);
    const found = findPageQuad(smallData);
    const kx = photo.width / small.width, ky = photo.height / small.height;
    quad = found ? found.map((p) => ({ x: p.x * kx, y: p.y * ky })) : fullQuad(photo.width, photo.height);
    release(small);
    preview = false;
    $('[data-zns="retake"]').textContent = from === 'photos' ? 'Skip' : 'Retake';
    step('crop');
    draw();
  }

  // ---- corners, colour, preview ----
  function draw() {
    if (!source || $('.zns-crop').hidden) return;
    release(result);
    result = preview ? makeScan(source, quad, mode, 1100) : null;
    const shown = result || source, box = table.getBoundingClientRect(), edge = 30;
    const scale = Math.max(0.01, Math.min((box.width - edge * 2) / shown.width, (box.height - edge * 2) / shown.height));
    const w = shown.width * scale, h = shown.height * scale, dpr = Math.min(2, window.devicePixelRatio || 1);
    fit = { scale, left: (box.width - w) / 2, top: (box.height - h) / 2 };
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    Object.assign(canvas.style, { left: fit.left + 'px', top: fit.top + 'px', width: w + 'px', height: h + 'px' });
    pen(canvas).drawImage(shown, 0, 0, canvas.width, canvas.height);
    drawCorners();
    for (const [act, on] of [['color', mode === 'color'], ['original', mode === 'original'], ['preview', preview]]) $('[data-zns="' + act + '"]').setAttribute('aria-pressed', String(on));
  }
  function drawCorners() {
    const at = quad.map((p) => ({ x: fit.left + p.x * fit.scale, y: fit.top + p.y * fit.scale }));
    $('.zns-table svg').style.display = preview ? 'none' : '';
    $('.zns-table polygon').setAttribute('points', at.map((p) => p.x + ',' + p.y).join(' '));
    dialog.querySelectorAll('.zns-corner').forEach((handle, i) => { handle.hidden = preview; handle.style.left = at[i].x + 'px'; handle.style.top = at[i].y + 'px'; });
  }
  function moveCorner(i, x, y) {
    const next = quad.slice();
    next[i] = { x: Math.max(0, Math.min(source.width, x)), y: Math.max(0, Math.min(source.height, y)) };
    if (isConvexQuad(next)) { quad = next; drawCorners(); } // crossed corners would fold the page
  }
  function rotate() {
    const turned = makeCanvas(source.height, source.width), g = pen(turned), tall = source.height;
    g.translate(tall, 0);
    g.rotate(Math.PI / 2);
    g.drawImage(source, 0, 0);
    release(source);
    source = turned;
    quad = [3, 0, 1, 2].map((i) => ({ x: tall - quad[i].y, y: quad[i].x }));
    draw();
  }
  let drag = null;
  table.addEventListener('pointerdown', (event) => {
    const handle = event.target.closest('.zns-corner');
    if (!handle || drag) return;
    const i = Number(handle.dataset.corner);
    handle.setPointerCapture(event.pointerId);
    drag = { i, id: event.pointerId, x: event.clientX, y: event.clientY, start: quad[i] };
  });
  table.addEventListener('pointermove', (event) => {
    if (drag && event.pointerId === drag.id) moveCorner(drag.i, drag.start.x + (event.clientX - drag.x) / fit.scale, drag.start.y + (event.clientY - drag.y) / fit.scale);
  });
  for (const type of ['pointerup', 'pointercancel']) table.addEventListener(type, () => { drag = null; });
  table.addEventListener('keydown', (event) => {
    const handle = event.target.closest('.zns-corner');
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!handle || !way) return;
    event.preventDefault();
    const i = Number(handle.dataset.corner), by = 4 / fit.scale;
    moveCorner(i, quad[i].x + way[0] * by, quad[i].y + way[1] * by);
  });

  // ---- closing ----
  const guardUnload = (event) => { if (queue.length || source) event.preventDefault(); };
  function finish() {
    if (closed) return;
    closed = true;
    if (viewer) viewer.close();
    stopCamera();
    for (const shot of shots) revokePreview(shot);
    release(source);
    release(result);
    release(analysis);
    release(focus);
    release(quadAnalysis);
    sizes.disconnect();
    window.removeEventListener('beforeunload', guardUnload);
    if (dialog.open) dialog.close();
    dialog.remove();
    style.remove();
    onClose();
  }
  async function close() {
    if (working || finishing) return;
    if (!$('.zns-camera').hidden) return done();
    if (source && !confirm('Leave without saving this page?')) return;
    await processing;
    if (queue.length && !stuck) { working = true; step('start'); await flush(); working = false; }
    if (stuck && !confirm(pageCountLabel(queue.filter((job) => job.page && !job.cancelled).length) + ' did not save. Close and lose them?')) return;
    finish();
  }

  const ACTIONS = {
    close, done, undo, last: viewLastShot,
    retry: () => { stuck = false; flush().then(() => { if (!stuck && finishing === false && $('.zns-camera').hidden === false) liveStatus('Saved'); }); },
    back: () => step('start'),
    shoot: () => { if (!video.videoWidth || !guideCrop) return; auto.noteCaptured(readGuide(), ANALYSIS.width, ANALYSIS.height, performance.now()); capture(); },
    auto: () => { autoOn = !autoOn; $('[data-zns="auto"]').setAttribute('aria-pressed', String(autoOn)); $('[data-zns="auto"]').textContent = autoOn ? 'Auto' : 'Manual'; liveStatus(autoOn ? 'Point the camera at a page…' : 'Tap the shutter to scan'); },
    'crop-mode': () => {
      cropMode = cropMode === 'auto' ? 'frame' : 'auto';
      clearLiveQuad();
      paintCropMode();
      liveStatus(cropMode === 'auto' ? 'Green box shows the crop' : 'White frame is the crop');
    },
    flash: toggleTorch,
    camera: () => { if (chooseTarget()) openCamera(); },
    phone: () => { if (chooseTarget()) $('[data-zns-file="phone"]').click(); },
    photos: () => { if (chooseTarget()) $('[data-zns-file="photos"]').click(); },
    color: () => { mode = 'color'; preview = true; draw(); },
    original: () => { mode = 'original'; preview = true; draw(); },
    preview: () => { preview = !preview; draw(); },
    rotate, full: () => { quad = fullQuad(source.width, source.height); draw(); },
    retake: () => nextPage(),
    'save-next': () => save(false), 'save-view': () => save(true),
  };
  function paintCropMode() {
    const control = $('[data-zns="crop-mode"]');
    control.setAttribute('aria-pressed', String(cropMode === 'auto'));
    control.textContent = cropMode === 'auto' ? 'Auto Crop' : 'Frame Crop';
  }
  dialog.addEventListener('click', (event) => {
    const control = event.target.closest('[data-zns]');
    if (control && !(working && control.dataset.zns !== 'retry')) ACTIONS[control.dataset.zns]();
  });
  dialog.addEventListener('change', (event) => {
    if (event.target === field('notebook')) { target = choices.find((item) => item.id === event.target.value) || null; paintChoices(); paintStatus(); if (!target) field('title').focus(); return; }
    if (!event.target.dataset.znsFile) return;
    from = event.target.dataset.znsFile;
    files = [...event.target.files];
    event.target.value = ''; // the same photo can be chosen again
    if (files.length) openFile(files.shift());
  });
  dialog.addEventListener('input', () => complain(''));
  dialog.addEventListener('cancel', (event) => { if (event.target === dialog) { event.preventDefault(); close(); } });
  const sizes = new ResizeObserver(() => { placeGuide(); draw(); });
  sizes.observe($('.zns-camera'));
  sizes.observe(table);
  video.addEventListener('loadedmetadata', placeGuide);
  video.addEventListener('resize', placeGuide);
  window.addEventListener('beforeunload', guardUnload);
  dialog.showModal();
  step('start');
}
