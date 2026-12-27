// zp-member/notes/zp-notebook-scanner.js — master-only phone scanner for handwritten notebooks (Blake t1311u / t1312u: verbatim colour scans).
//   openNotebookScanner({ notebooks, notebookId, post, onView(notebookId, pageId), onClose() })
// Imported only by zp-notebooks-view.js after a master's tap. It owns one full-screen <dialog>: choose the notebook -> camera or photos -> corners,
// colour, rotate -> save. Every photo stays on the phone until Save; only the flattened page is uploaded (post = the view's one write path).
// Saves run in order behind the camera, so the next page never waits. A failed save is kept and offered again; closing warns before losing it.
import { NOTEBOOK_LIMITS, newNotebookId, pageCountLabel } from '../../shared/zp-notebooks.js';
import { enhanceColorScan, findPageQuad, fullQuad, isConvexQuad, scanSize, warpPage } from './zp-notebook-image.js';

const JPEG_QUALITY = 0.86;
const SOURCE_MAX_EDGE = 3200; // keeps a 12 MP photo inside iPhone canvas memory, still well above the 1800 px scan
const CSS = `
.zns{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;overflow:hidden;background:#f7f1e6}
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
.zns-camera{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;background:#15110e}
.zns-view{position:relative;flex:1 1 auto;min-height:0}
.zns-view video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.zns-guide{position:absolute;pointer-events:none}
.zns-guide i{position:absolute;width:34px;height:34px;border:3px solid rgba(255,250,240,.85)}
.zns-guide i:nth-child(1){left:0;top:0;border-right:0;border-bottom:0}.zns-guide i:nth-child(2){right:0;top:0;border-left:0;border-bottom:0}
.zns-guide i:nth-child(3){right:0;bottom:0;border-left:0;border-top:0}.zns-guide i:nth-child(4){left:0;bottom:0;border-right:0;border-top:0}
.zns-shoot{flex:none;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:12px;padding:14px 16px max(18px,env(safe-area-inset-bottom))}
.zns-shoot .zp-btn{justify-self:start;color:#fffaf0;border-color:rgba(255,250,240,.35);background:rgba(255,250,240,.1)}
.zns-shutter{width:76px;height:76px;padding:0;border:5px solid #15110e;border-radius:50%;background:#fffaf0;box-shadow:0 0 0 4px #fffaf0;cursor:pointer;touch-action:manipulation}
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
    <p class="zns-hint">Lay the page flat in good light. The corners are found for you and you can drag them.</p>
    <input type="file" accept="image/*" capture="environment" data-zns-file="phone" hidden>
    <input type="file" accept="image/*" multiple data-zns-file="photos" hidden>
  </div>
  <div class="zns-camera" hidden>
    <div class="zns-view"><video playsinline muted autoplay></video><div class="zns-guide" aria-hidden="true"><i></i><i></i><i></i><i></i></div></div>
    <div class="zns-shoot"><button type="button" class="zp-btn" data-zns="back">Back</button><button type="button" class="zns-shutter" data-zns="shoot" aria-label="Take the page photo"></button><span></span></div>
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

const toJpeg = (canvas, quality) => new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('jpeg'))), 'image/jpeg', quality));
const toBase64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

/** Source photo + corners + mode -> the finished page canvas. */
function makeScan(source, quad, mode, maxEdge) {
  const size = scanSize(quad, maxEdge);
  const canvas = makeCanvas(size.width, size.height), g = pen(canvas);
  const whole = quad.every((p, i) => { const q = fullQuad(source.width, source.height)[i]; return Math.abs(p.x - q.x) < 1 && Math.abs(p.y - q.y) < 1; });
  if (whole) g.drawImage(source, 0, 0, size.width, size.height);
  if (whole && mode === 'original') return canvas;
  const page = whole ? g.getImageData(0, 0, size.width, size.height) : warpPage(pen(source).getImageData(0, 0, source.width, source.height), quad, g.createImageData(size.width, size.height));
  if (mode === 'color') enhanceColorScan(page);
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
  let sending = null, stuck = false;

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
  const table = $('.zns-table'), canvas = $('.zns-table canvas'), video = $('video');
  const complain = (text) => { $('.zns-error').textContent = text; };

  function paintStatus() {
    const status = $('.zns-status'), waiting = queue.filter((job) => job.page).length;
    status.textContent = stuck ? waiting + ' not saved' : waiting ? 'Saving ' + waiting + '…' : saved ? '✓ ' + saved + ' saved' : '';
    status.toggleAttribute('data-ok', !waiting && saved > 0);
    $('[data-zns="retry"]').hidden = !stuck;
    $('.zns-top h2').textContent = target ? target.title : 'Scan Notebook';
  }
  function paintChoices() {
    const select = field('notebook');
    select.replaceChildren(...choices.map((item) => new Option(item.title + ' (' + pageCountLabel(item.count) + ')', item.id)), new Option('+ New notebook', ''));
    select.value = target ? target.id : '';
    $('.zns-new').hidden = Boolean(target);
  }
  function step(name) {
    for (const part of ['start', 'camera', 'crop']) $('.zns-' + part).hidden = part !== name;
    if (name !== 'crop') { release(source); release(result); source = result = null; }
    if (name === 'start') paintChoices();
    paintStatus();
  }

  // ---- saving, in page order ----
  async function send() {
    stuck = false;
    paintStatus();
    while (queue.length) {
      const job = queue[0];
      for (let tries = 0; ; tries++) {
        try { await post(await job.body()); break; }
        catch (error) {
          if (tries === 2 || (error.status !== 0 && error.status !== 503)) { console.warn('[zp-notebook-scanner] save failed', error); stuck = true; paintStatus(); return; }
          await pause(1500 * (tries + 1));
        }
      }
      queue.shift();
      if (job.page) { saved++; job.notebook.count++; }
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

  async function save(view) {
    if (working || !source) return;
    working = true;
    for (const control of dialog.querySelectorAll('.zns-controls button')) control.disabled = true;
    $('.zns-status').textContent = 'Scanning…';
    await pause(30); // let the phone paint before the pixel work
    try {
      const page = makeScan(source, quad, mode);
      let quality = JPEG_QUALITY, blob = await toJpeg(page, quality);
      while (blob.size > NOTEBOOK_LIMITS.pageBytes && quality > 0.4) blob = await toJpeg(page, quality -= 0.12);
      const notebook = target, pageId = newNotebookId(), { width, height } = page;
      release(page);
      if (notebook.isNew) {
        notebook.isNew = false;
        queue.push({ body: () => ({ action: 'create-notebook', notebookId: notebook.id, title: notebook.title, subtitle: notebook.subtitle }) });
      }
      queue.push({ page: true, notebook, body: async () => ({ action: 'add-page', notebookId: notebook.id, pageId, mime: 'image/jpeg', width, height, label: '', imageBase64: await toBase64(blob) }) });
      firstPage ||= pageId;
      const done = flush();
      if (view) {
        step('start');
        await done;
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
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 2400 }, height: { ideal: 3200 } }, audio: false });
        if (closed) { stopCamera(); return; }
        video.srcObject = stream;
      }
      await video.play();
      placeGuide();
      shutter.disabled = false;
    } catch (error) {
      console.warn('[zp-notebook-scanner] camera unavailable', error && error.name);
      stopCamera();
      if (closed) return;
      step('start');
      complain(error && error.name === 'NotAllowedError' ? 'The camera is blocked for this site. Allow it in your browser, or use the phone camera app below.' : 'The live camera is not available here. Use the phone camera app or choose photos.');
    }
  }
  function stopCamera() {
    if (stream) for (const track of stream.getTracks()) track.stop();
    stream = null;
    video.srcObject = null;
  }
  function placeGuide() {
    const box = $('.zns-view').getBoundingClientRect();
    if (!video.videoWidth || !box.width) return;
    const scale = Math.min(box.width / video.videoWidth, box.height / video.videoHeight), w = video.videoWidth * scale, h = video.videoHeight * scale;
    Object.assign($('.zns-guide').style, { left: (box.width - w * 0.9) / 2 + 'px', top: (box.height - h * 0.9) / 2 + 'px', width: w * 0.9 + 'px', height: h * 0.9 + 'px' });
  }
  function shoot() {
    if (!video.videoWidth) return;
    openPhoto(copyOf(video, video.videoWidth, video.videoHeight, SOURCE_MAX_EDGE));
    video.pause();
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
    const found = findPageQuad(pen(small).getImageData(0, 0, small.width, small.height));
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
    stopCamera();
    release(source);
    release(result);
    sizes.disconnect();
    window.removeEventListener('beforeunload', guardUnload);
    if (dialog.open) dialog.close();
    dialog.remove();
    style.remove();
    onClose();
  }
  async function close() {
    if (working) return;
    if (source && !confirm('Leave without saving this page?')) return;
    if (queue.length && !stuck) { working = true; step('start'); await flush(); working = false; }
    if (stuck && !confirm(pageCountLabel(queue.filter((job) => job.page).length) + ' did not save. Close and lose them?')) return;
    finish();
  }

  const ACTIONS = {
    close, retry: flush, back: () => step('start'), shoot,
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
  sizes.observe(table);
  sizes.observe($('.zns-view'));
  window.addEventListener('beforeunload', guardUnload);
  dialog.showModal();
  step('start');
}
