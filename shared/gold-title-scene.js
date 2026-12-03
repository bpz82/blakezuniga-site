/*
 * shared/gold-title-scene.js (t718u, Blake: the animated gold title for the email hero and the 3D welcome page). ONE owner of the
 * title SCENE: a minimal THREE scene on a light paper stage (t727u; was a dark stage) that mounts the EXISTING gold title (shared/gold-title.js, reused as is).
 *   - The gold LOOK (colour, metal, clearcoat, bevel, environment, sweep) stays in shared/gold-title.js (GOLD_TITLE).
 *   - The WORDS and LAYOUT stay in zuniga-philosophy/zp-fit.js (PAD_TITLE). This file does not import the page; the page passes
 *     them in: opts.layout = PAD_TITLE, opts.sheet = padSpec() ({ width, height } in inches). Nothing here copies the title words.
 *   - The scene's own numbers live in GOLD_SCENE below (enable flag, stage colour, camera fit, sway, loop, still time).
 *   - The frame size lives in shared/zp-hero.js (ZP_HERO); the stage colour in shared/zp-theme.js (themeFor('welcome').color.paper, t728u).
 *
 * createGoldScene(THREE, canvas, opts) -> Promise<{ renderAt(tS), start(), stop(), dispose() } | null>
 *   renderAt(tS): renders ONE frame for time tS (seconds). A pure function of tS: the sway and the gleam come from tS only
 *     (the gold's sweep reads the scene clock, not performance.now). Same tS, same pixels. Used by the GIF capture.
 *   start(): real-time loop (the welcome page). Reduced motion: start() renders the still frame at GOLD_SCENE.startS and stops there.
 *   stop(): ends the loop. dispose(): stops, unmounts the title, releases the renderer.
 *   opts: { layout (PAD_TITLE, required), sheet ({ width, height } inches, required), reduced (true = still frame, no sweep, no sway),
 *           sway (default true; false = the gleam only, the title holds still), capture (true = preserveDrawingBuffer so the canvas
 *           can be read back), pixelRatio (default 1) }
 *   Resolves to null when GOLD_SCENE.enabled is false (the page keeps its poster image). Rejects when the title cannot mount
 *   (font or WebGL error): the page then keeps the poster too.
 * POP OUT: GOLD_SCENE.enabled = false here (the welcome page shows the poster image only; the email is unaffected: it is a GIF).
 */
import { themeFor, hexToInt } from './zp-theme.js';
const WELCOME = themeFor('welcome');   // t728u: the gold scene is the welcome / email paper (light surface)
import { ZP_HERO } from './zp-hero.js';
import { mount, unmount, sweepYaw, GOLD_TITLE } from './gold-title.js';

export const GOLD_SCENE = Object.freeze({
  enabled: true,                       // THE flag (pop out = false)
  background: WELCOME.color.paper,    // t727u: the light paper stage (one value: zp-theme.js), so the GIF sits on the email paper
  width: ZP_HERO.width,                // the frame in CSS px (one value: zp-hero.js)
  height: ZP_HERO.height,
  fovDeg: 30,                          // vertical field of view
  fill: 1,                             // the title block fills this share of the frame on its limiting axis (the box includes the contact shadow)
  toneMapping: 'ACESFilmicToneMapping',   // the scene's own output curve (a gold on a dark stage needs more light than the page's default)
  exposure: 2.3,                       // t727u: 1.7 -> 2.3 on the light paper stage (the clear colour is not tone mapped: the paper stays exact)
  // t727u light stage (scene side only; the gold LOOK stays in gold-title.js): a soft front key + sky fill so the metal reads bright
  // gold against light paper instead of a dark-studio brown, and a lighter contact shadow (a grey halo on paper at the look's 0.7)
  keyIntensity: 1.0,                   // directional light from above-front (casts the gold's highlights onto the faces)
  keyDir: [0.35, 0.8, 1],              // its direction (towards the origin)
  fillIntensity: 0.35,                 // hemisphere fill (paper-coloured sky / ground)
  shadowOpacity: 0.2,                  // the title's contact shadow opacity on the paper stage (the look's own texture alpha x this)
  swayYawDeg: 12,                      // the turn: +-12 degrees about the vertical axis (reads 3D)
  swayPitchDeg: 4,                     // a slight nod: +-4 degrees about the horizontal axis, at twice the turn's rate
  loopSeconds: GOLD_TITLE.sweepPeriodS,   // ONE full period: the sway and the gleam both repeat every loopSeconds, so frame 0 == frame N
  startS: 5.25,                        // the still / poster time (the GIF's first frame): 5.25 s = the gleam's peak brightness (frame 63 of 84 at start 0)
});

// The sway for time tS: yaw at the loop period, pitch at twice it (an integer fraction, so the loop closes). Pure.
export function swayAt(tS, reduced) {
  if (reduced) return { yaw: 0, pitch: 0 };
  const ph = (2 * Math.PI * tS) / GOLD_SCENE.loopSeconds;
  const d = Math.PI / 180;
  return { yaw: GOLD_SCENE.swayYawDeg * d * Math.sin(ph), pitch: GOLD_SCENE.swayPitchDeg * d * Math.sin(2 * ph) };
}

export async function createGoldScene(THREE, canvas, opts = {}) {
  if (!GOLD_SCENE.enabled) return null;
  if (!opts.layout || typeof opts.layout.main !== 'string') throw new Error('gold scene: opts.layout is required (the page passes its title layout)');
  const sheet = opts.sheet;
  if (!sheet || !(sheet.width > 0) || !(sheet.height > 0)) throw new Error('gold scene: opts.sheet ({ width, height } in inches) required');
  const W = GOLD_SCENE.width, H = GOLD_SCENE.height, reduced = !!opts.reduced;
  const swayOn = opts.sway !== false;      // false = gleam only (the title holds still; the GIF uses this, see tools/capture-gold-gif.mjs)

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: !!opts.capture, powerPreference: 'high-performance' });
  renderer.setPixelRatio(opts.pixelRatio || 1);
  renderer.setSize(W, H, false);
  renderer.setClearColor(GOLD_SCENE.background, 1);
  renderer.toneMapping = THREE[GOLD_SCENE.toneMapping];
  renderer.toneMappingExposure = GOLD_SCENE.exposure;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(GOLD_SCENE.fovDeg, W / H, 0.1, 1000);
  const root = new THREE.Group();          // rotates about the world origin (the sway)
  scene.add(root);

  // the smallest pad-like object the gold title needs: a group, the materials list, the sheet size and spec.width (inches).
  // No paper: thickness 0, so the title stands on the stage with its soft contact shadow only. 1 world unit per inch.
  const pad = { group: new THREE.Group(), mats: [], W: sheet.width, H: sheet.height, T: 0, spec: { width: sheet.width } };
  root.add(pad.group);

  let t = 0;                               // the scene clock (seconds): set by renderAt, read by the gold sweep
  const handle = await mount(THREE, pad, { layout: opts.layout, renderer, reduced, clock: () => t });
  if (!handle) throw new Error('gold scene: the gold title did not mount');
  // the pad's entrance fade drives these materials' opacity on the landing page (they mount at 0); this scene has no fade: full opacity
  // for the gold, GOLD_SCENE.shadowOpacity for the contact shadow (t727u: light paper)
  for (const m of pad.mats) m.opacity = m === handle.mat ? 1 : GOLD_SCENE.shadowOpacity;
  const key = new THREE.DirectionalLight(hexToInt(WELCOME.color.paperRaised), GOLD_SCENE.keyIntensity);
  key.position.set(...GOLD_SCENE.keyDir);
  scene.add(key, new THREE.HemisphereLight(hexToInt(WELCOME.color.paperRaised), hexToInt(WELCOME.color.paper), GOLD_SCENE.fillIntensity));

  // frame the title: centre its box on the origin, then the distance that fits the block in the frame
  const box = new THREE.Box3().setFromObject(pad.group);
  const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
  pad.group.position.sub(centre);
  const tanHalf = Math.tan((GOLD_SCENE.fovDeg * Math.PI) / 180 / 2);
  const dist = Math.max(size.y / 2 / (tanHalf * GOLD_SCENE.fill), size.x / 2 / (tanHalf * (W / H) * GOLD_SCENE.fill));
  camera.position.set(0, 0, dist);
  camera.lookAt(0, 0, 0);

  // ONE frame at scene time tS. Deterministic: the sway and the clock come from tS alone.
  function renderAt(tS) {
    if (!Number.isFinite(tS)) throw new Error('gold scene: renderAt needs a finite time in seconds');
    t = tS;
    // the gleam for THIS frame, set before any draw: both title meshes share one material, and the gold's own per-mesh hook runs only
    // on the first mesh, so without this the second mesh could draw with the previous frame's sweep (frame(t) would depend on t-1)
    if (!reduced) handle.mat.envMapRotation.y = sweepYaw(tS);
    const s = swayAt(tS, reduced || !swayOn);
    root.rotation.set(s.pitch, s.yaw, 0);
    renderer.render(scene, camera);
  }

  // the real-time loop (welcome page). Reduced motion: one still frame, no loop.
  let raf = 0, t0 = 0;
  const frame = () => { raf = requestAnimationFrame(frame); renderAt(GOLD_SCENE.startS + (performance.now() - t0) / 1000); };
  function start() {
    if (reduced) { renderAt(GOLD_SCENE.startS); return; }
    if (raf) return;
    t0 = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }
  function dispose() {
    stop();
    unmount(handle);
    renderer.dispose();
  }
  return { renderAt, start, stop, dispose };
}
