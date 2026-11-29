/*
 * Zuniga Philosophy landing (Blake t560u, preview only): the home page's look, shared for this page.
 * The home code lives inline in index.html and cannot be imported, so the pieces this page needs are MIRRORED here
 * (same values; the home page itself is not refactored or touched):
 *   setupStage()  mirrors index.html setupStage() lines ~125-371: ACES tone mapping exposure 1.08, VSM shadows, black clear
 *                 colour + black scene background, Fog(0x000000, R * 5.5, R * 13), PMREM softbox environment
 *                 (environmentIntensity 1.35), the low-key spot rig, the glossy-black floor whose warm glow falls off to
 *                 black (glow + falloff canvases), the ShadowMaterial catcher. No post chain (t560u pass 2): MSAA instead of FXAA,
 *                 grain + vignette are one CSS overlay (#zp-hero::after), bloom dropped (nothing on this stage is bright enough).
 *                 Focus = the home's own: radius L * 0.55 with L = HOME_L (index.html line ~1805), so fog, floor glow and
 *                 lights have the home's exact proportions.
 *   buildTitle()  mirrors the 3D ZUNIGA word + "Folk Blues" tagline, index.html lines ~1857-1983: TextGeometry size L * 0.16,
 *                 depth size * 0.22, bevel, MeshStandardMaterial white roughness .35 emissive 0x222222; tagline child at
 *                 size * 0.44, y = -size * 0.86, with its unlit drop shadow.
 *   buildBlob()   mirrors the word's soft blob shadow, index.html lines ~1889-1925.
 * Three.js version: the same importmap as index.html (three@0.170.0 from jsdelivr). Only addon imported here: TextGeometry
 * (zp-landing.js imports FontLoader). The env map is built inline with PMREM (RoomEnvironment-style softboxes).
 */
import * as THREE from 'three';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';

export { THREE };
export const HOME_L = 118.54696740515774; // index.html line ~1805 (guitar size the home stage and title are scaled from)

// pixel ratio cap: 2 on desktop, 1.5 on phone
export function pixelRatioFor(mobile) {
  return Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
}

export function setupStage(renderer, scene, camera, focus, mobile) {
  const C = (focus && focus.center ? focus.center : new THREE.Vector3(0, 27, 0)).clone();
  const R = (focus && focus.radius) || 70;
  const shadowSize = mobile ? 1024 : 2048;

  // 1. Renderer / scene basics (index.html ~131-140)
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  renderer.setClearColor(0x000000, 1);

  scene.background = new THREE.Color(0x000000);
  scene.fog = new THREE.Fog(0x000000, R * 5.5, R * 13);

  // 2. Environment map: black studio with a few emissive softboxes (index.html ~142-192)
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x000000);
  const panelGeo = new THREE.PlaneGeometry(1, 1);
  function panel(w, h, pos, rgb, power) {
    const m = new THREE.MeshBasicMaterial({
      color: new THREE.Color(rgb[0] * power, rgb[1] * power, rgb[2] * power),
      side: THREE.DoubleSide, fog: false
    });
    const p = new THREE.Mesh(panelGeo, m);
    p.scale.set(w, h, 1);
    p.position.set(pos[0], pos[1], pos[2]);
    p.lookAt(0, 0, 0);
    envScene.add(p);
    return p;
  }
  panel(15, 9, [2.0, 9.0, -5.5], [1.0, 0.96, 0.90], 0.85);
  panel(0.6, 11, [-10, 4.5, -7], [0.80, 0.90, 1.00], 5.5);
  panel(0.6, 11, [10, 4.5, -7], [0.85, 0.92, 1.00], 5.0);
  panel(16, 12, [-1.5, 10, 2.5], [1.0, 0.98, 0.95], 0.2);
  panel(18, 1.2, [0, 1.2, -12], [1, 1, 1], 0.55);
  panel(1.2, 3, [-12, 1.5, 4], [1, 0.95, 0.9], 0.8);
  panel(14, 7, [0, -0.5, 11], [0.95, 0.88, 0.80], 0.14);
  {
    const dome = new THREE.SphereGeometry(30, 32, 16);
    const pos = dome.attributes.position;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const t = Math.max(0, pos.getY(i) / 30);
      const g = 0.002 + 0.03 * t * t;
      col[i * 3] = g * 0.95; col[i * 3 + 1] = g * 0.97; col[i * 3 + 2] = g * 1.05;
    }
    dome.setAttribute('color', new THREE.BufferAttribute(col, 3));
    envScene.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })));
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(envScene, 0.03).texture;
  pmrem.dispose();
  envScene.traverse(o => { if (o.isMesh) { o.material.dispose(); if (o.geometry !== panelGeo) o.geometry.dispose(); } });
  panelGeo.dispose();
  scene.environment = env;
  scene.environmentIntensity = 1.35;

  // 3. Real lights: low-key cinematic (index.html ~196-237; the under-fill spot is left out, the home keeps it at 0 here)
  function spot(hex, E, offset, angle, penumbra, targetOffset) {
    const L = new THREE.SpotLight(hex, 1, 0, angle, penumbra, 2);
    L.position.copy(C).add(offset);
    L.target.position.copy(C);
    if (targetOffset) L.target.position.add(targetOffset);
    const d = L.position.distanceTo(L.target.position);
    L.intensity = E * d * d;
    L.castShadow = false;
    scene.add(L, L.target);
    return L;
  }
  const key = spot(0xfff1e0, 4.2, new THREE.Vector3(R * 1.1, R * 2.2, R * 1.3), 0.52, 0.9,
    new THREE.Vector3(-R * 0.15, -R * 0.35, -R * 0.35));
  key.castShadow = true;
  key.shadow.mapSize.set(shadowSize, shadowSize);
  {
    const d = key.position.distanceTo(key.target.position);
    key.shadow.camera.near = Math.max(1, d - R * 1.9);
    key.shadow.camera.far = d + R * 1.6;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = mobile ? 0.5 : 0.32;
    key.shadow.radius = mobile ? 7 : 11;
    key.shadow.blurSamples = mobile ? 10 : 16;
    key.shadow.focus = 1;
  }
  spot(0xcfe0ff, 1.6, new THREE.Vector3(-R * 1.6, R * 1.25, -R * 2.1), 0.55, 0.9);
  spot(0xffd9b0, 1.15, new THREE.Vector3(R * 1.75, R * 1.0, -R * 1.9), 0.55, 0.9);
  spot(0xffd2a8, 0.75, new THREE.Vector3(R * 0.3, -R * 0.3, R * 1.2), 0.9, 1.0);
  spot(0xc8d6ff, 0.8, new THREE.Vector3(-R * 0.6, -R * 0.1, -R * 1.6), 0.9, 1.0);
  scene.add(new THREE.HemisphereLight(0x27303f, 0x0a0705, 0.18));
  spot(0xfff4e8, 2.2, new THREE.Vector3(R * 0.7, R * 1.5, R * 1.9), 0.42, 1.0);

  // 4. Floor: one surface, warm glow baked into its emissiveMap, albedo falls off to black (index.html ~239-284)
  const FR = R * 22;
  let glowTex;
  {
    const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S;
    const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    const rx = S * (R * 1.7) / (2 * FR), ry = S * (R * 2.6) / (2 * FR);
    g.save(); g.translate(S / 2, S / 2); g.scale(rx, ry);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    grad.addColorStop(0.0, 'rgb(70,40,26)'); grad.addColorStop(0.3, 'rgb(34,19,12)');
    grad.addColorStop(0.62, 'rgb(8,4,3)'); grad.addColorStop(1.0, 'rgb(0,0,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore();
    glowTex = new THREE.CanvasTexture(cv); glowTex.colorSpace = THREE.SRGBColorSpace; glowTex.anisotropy = 4;
  }
  let fallTex;
  {
    const S = 1024, cv = document.createElement('canvas'); cv.width = cv.height = S;
    const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    const rx = S * (R * 1.5) / (2 * FR), ry = S * (R * 2.1) / (2 * FR);
    g.save(); g.translate(S / 2, S / 2); g.scale(rx, ry);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    grad.addColorStop(0.0, 'rgb(255,255,255)'); grad.addColorStop(0.35, 'rgb(190,190,190)'); grad.addColorStop(0.7, 'rgb(60,60,60)'); grad.addColorStop(1.0, 'rgb(0,0,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore();
    fallTex = new THREE.CanvasTexture(cv); fallTex.colorSpace = THREE.SRGBColorSpace;
  }
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x050505, map: fallTex, roughness: 1, metalness: 0, envMapIntensity: 0.0, emissive: 0xffffff, emissiveMap: glowTex });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(FR, 72), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(C.x, 0, C.z);
  floor.receiveShadow = true;
  scene.add(floor);
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(R * 6, R * 6),
    new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  catcher.rotation.x = -Math.PI / 2; catcher.position.set(C.x, 0.3, C.z); catcher.receiveShadow = true; catcher.renderOrder = 1;
  scene.add(catcher);

  // 5. No post chain (t560u pass 2, load speed): one direct render with renderer MSAA. The home's grain + vignette pass
  //    is one CSS overlay (#zp-hero::after in zp-landing.css); bloom and FXAA are dropped.
  function render() { renderer.render(scene, camera); }
  function resize(w, h) {
    renderer.setPixelRatio(pixelRatioFor(mobile));
    renderer.setSize(w, h, false);
    if (camera.isPerspectiveCamera) { camera.aspect = w / h; camera.updateProjectionMatrix(); }
  }
  return { render, resize, env, key, floor, catcher };
}

/* 3D title: big word + smaller tagline centred beneath, the home ZUNIGA + Folk Blues build (index.html ~1857-1983). */
export function buildTitle(font, word, tagline, size) {
  const geo = new TextGeometry(word, {
    font, size, depth: size * 0.22, curveSegments: 3,
    bevelEnabled: true, bevelThickness: size * 0.03, bevelSize: size * 0.02, bevelSegments: 1,
  });
  geo.computeBoundingBox();
  geo.center();
  geo.computeBoundingBox();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0, emissive: 0x222222, transparent: true, opacity: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  const mats = [mat];
  let width = geo.boundingBox.max.x - geo.boundingBox.min.x;
  let bottom = geo.boundingBox.min.y;
  try {
    const ssize = size * 0.44;
    const sgeo = new TextGeometry(tagline, { font, size: ssize, depth: ssize * 0.2, curveSegments: 3, bevelEnabled: false });
    sgeo.center();
    sgeo.computeBoundingBox();
    const sub = new THREE.Mesh(sgeo, mat);
    sub.name = 'zp-tagline';
    sub.userData.text = tagline;
    sub.position.set(0, -size * 0.86, 0);
    try {
      const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
      const sh = new THREE.Mesh(sgeo, shadowMat);
      sh.name = 'zp-tagline-shadow';
      sh.userData.maxOpacity = 0.55;
      sh.position.set(ssize * 0.06, -ssize * 0.08, -ssize * 0.35);
      sub.add(sh);
      mats.push(shadowMat);
    } catch (e2) {
      console.warn('[zp] tagline shadow disabled:', e2 && e2.message ? e2.message : e2);
    }
    mesh.add(sub);
    width = Math.max(width, sgeo.boundingBox.max.x - sgeo.boundingBox.min.x);
    bottom = Math.min(bottom, sub.position.y + sgeo.boundingBox.min.y);
  } catch (e) {
    console.warn('[zp] tagline disabled:', e && e.message ? e.message : e);
  }
  return { mesh, mats, width, top: geo.boundingBox.max.y, bottom };
}

/* Soft blob shadow plane (index.html ~1889-1925): dark core inside a faint warm pool. */
export function buildBlob() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 64;
  const cx = cv.getContext('2d');
  cx.translate(128, 32);
  cx.scale(1, 0.25);
  const grd = cx.createRadialGradient(0, 0, 0, 0, 0, 128);
  grd.addColorStop(0, 'rgba(0,0,0,0.92)');
  grd.addColorStop(0.42, 'rgba(0,0,0,0.7)');
  grd.addColorStop(0.62, 'rgba(70,40,30,0.28)');
  grd.addColorStop(0.8, 'rgba(120,70,50,0.12)');
  grd.addColorStop(1, 'rgba(120,70,50,0)');
  cx.fillStyle = grd;
  cx.fillRect(-128, -128, 256, 256);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0 });
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.05;
  blob.renderOrder = 1;
  return blob;
}
