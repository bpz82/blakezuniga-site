// shared/stage.js (t640u step 9; PLAN F6 home side, F5). Owner of the home stage: renderer tone mapping + shadows, the baked
// softbox environment, the stage lights (key, rims, bounces, under-fill, hemisphere, front fill), the floor + shadow catcher and
// the post chain (bloom, FXAA, film grain / vignette). Moved word-for-word from index.html setupStage (a7dba55 :128-380).
// What it used to close over is now passed in: Q.mobile / Q.shadowSize -> { mobile, shadowSize }; THREE and the postprocessing
// constructors -> deps = { THREE, EffectComposer, RenderPass, UnrealBloomPass, ShaderPass, OutputPass, FXAAShader }. It imports
// nothing. It still reads the DOM (canvas textures, ?glow=, devicePixelRatio). No window globals.
// setupStage(renderer, scene, camera, focus, { mobile, shadowSize, post, deps, pixelRatio })
//   -> { render, resize, env, key, floor, catcher, under, underI, ...(post ? { composer, bloom, finalPass, fxaa, setTime } : {}) }
// Home always passes post: true. setTime(t) pins the film-grain clock (tests). ZP (zuniga-philosophy/zp-scene.js, t640u step 12)
// passes post: false, deps { THREE } and pixelRatio() (post: false only).
/* stage5 (Grok Nov 14 9:46, Blake 'this is messy'): floor falls off to black (radial albedo falloff, matte, walk fill lights excluded),
   soft natural floor shadow (VSM blur), FXAA after tone mapping for thin chrome edges. stage4 kept. */
/* stage4 (Grok Nov 13 9:28): organic film grain (slow cross-faded, multiplicative, black stays black). stage3 kept. */
// ───────────────────────── STAGE v3 (under-fill for 360 orbit) / v2 (Grok, Nov 13 7:10 fixes: glare, steady black, full shadow) ─────────────────────────
// Dramatic black studio void: baked softbox env (reflections), low-key key/rim
// spots with soft shadows, glossy black floor + warm floor glow, bloom/vignette/grain.
export function setupStage(renderer, scene, camera, focus, { mobile: mobileOpt, shadowSize: shadowOpt, post, deps, pixelRatio: pixelRatioOpt } = {}) {
  const { THREE, EffectComposer, RenderPass, UnrealBloomPass, ShaderPass, OutputPass, FXAAShader } = deps;   // t640u step 9: handed in by the caller (no hidden imports)
  const C = (focus && focus.center ? focus.center : new THREE.Vector3(0, 27, 0)).clone();
  const R = (focus && focus.radius) || 70;
  const mobile = !!mobileOpt;   // t640u step 9: was !!Q.mobile (index.html passes Q.mobile)
  const shadowSize = shadowOpt || (mobile ? 1024 : 2048);   // t640u step 9: was Q.shadowSize || (mobile ? 1024 : 2048)

  // 1. Renderer / scene basics ------------------------------------------------
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;   // stage5: blurred variance shadows -> soft, natural floor shadow (PCFSoft ignores radius: the neck/headstock shadow was razor hard)
  renderer.setClearColor(0x000000, 1);

  scene.background = new THREE.Color(0x000000);
  scene.fog = new THREE.Fog(0x000000, R * 5.5, R * 13);

  // 2. Environment map: black studio with a few emissive softboxes ----------------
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
  // Large warm overhead softbox, pushed off the zenith (toward the headstock side)
  // so a top-down/hero camera does not mirror it straight into the body.
  panel(15, 9, [2.0, 9.0, -5.5], [1.0, 0.96, 0.90], 0.85);   // Grok v2: wider + much softer overhead softbox (no blown reflection from above)
  // Two long thin cool strips, high and behind, for rim reflections along edges/chrome.
  panel(0.6, 11, [-10, 4.5, -7], [0.80, 0.90, 1.00], 5.5);
  panel(0.6, 11, [10, 4.5, -7], [0.85, 0.92, 1.00], 5.0);
  // Broad dim zenith scrim so flat chrome tops read silver, not black (Grok tune).
  panel(16, 12, [-1.5, 10, 2.5], [1.0, 0.98, 0.95], 0.2);
  // Low horizon strips all round for chrome edge pings.
  panel(18, 1.2, [0, 1.2, -12], [1, 1, 1], 0.55);   // Grok v2: dimmer (grazing clearcoat glare in walk view)
  panel(1.2, 3, [-12, 1.5, 4], [1, 0.95, 0.9], 0.8);
  // Dim large low-front bounce card.
  panel(14, 7, [0, -0.5, 11], [0.95, 0.88, 0.80], 0.14);   // Grok v2: halved (walk-view glint on vertical chrome faces)
  // Very faint grey gradient dome so clearcoat never goes pitch black.
  {
    const dome = new THREE.SphereGeometry(30, 32, 16);
    const pos = dome.attributes.position;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const t = Math.max(0, pos.getY(i) / 30);          // 0 at/below horizon, 1 at zenith
      const g = 0.002 + 0.03 * t * t;
      col[i * 3] = g * 0.95; col[i * 3 + 1] = g * 0.97; col[i * 3 + 2] = g * 1.05;
    }
    dome.setAttribute('color', new THREE.BufferAttribute(col, 3));
    envScene.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({
      vertexColors: true, side: THREE.BackSide, fog: false
    })));
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(envScene, 0.03).texture;
  pmrem.dispose();
  envScene.traverse(o => { if (o.isMesh) o.material.dispose(); });
  panelGeo.dispose();
  scene.environment = env;
  scene.environmentIntensity = 1.35;   // polish (Blake t405u): 1.0 -> 1.35, brighter guitar

  // 3. Real lights: low-key cinematic ----------------------------------------
  // E = desired irradiance at the guitar; intensity is derived for decay 2.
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
  // Key: above, a little toward the treble side and the front, warm white.
  // Grok v2: lower key + wider/softer cone so the whole guitar AND its floor shadow (neck + headstock) are inside the shadow frustum
  // Polish (Blake t405u "brighten the guitar, it looks too dark"): key 2.9 -> 4.2, plus a soft front fill below (2.2), env 1.0 -> 1.35,
  // hemisphere 0.08 -> 0.18. Exposure unchanged (1.08) so the amp and the photo panel do not lift with it.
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
    key.shadow.radius = mobile ? 7 : 11;      // stage5: penumbra ~ a softbox 8" above the floor
    key.shadow.blurSamples = mobile ? 10 : 16;
    key.shadow.focus = 1;
  }
  // Rims: cool from behind-left (bass side), warmer from behind-right (treble side).
  spot(0xcfe0ff, 1.6, new THREE.Vector3(-R * 1.6, R * 1.25, -R * 2.1), 0.55, 0.9);   // Grok v2: rims lower + a bit higher (their clearcoat glints were the walk-view glare blobs)
  spot(0xffd9b0, 1.15, new THREE.Vector3(R * 1.75, R * 1.0, -R * 1.9), 0.55, 0.9);
  // Grok tune: dim warm bounce from the floor glow so the back, neck back and headstock-back tuners read when orbiting low.
  spot(0xffd2a8, 0.75, new THREE.Vector3(R * 0.3, -R * 0.3, R * 1.2), 0.9, 1.0);   // Grok v2: weaker + lower (it glinted off vertical chrome faces straight into the walk camera)
  spot(0xc8d6ff, 0.8, new THREE.Vector3(-R * 0.6, -R * 0.1, -R * 1.6), 0.9, 1.0);
  // v3 (Grok 7:51): under-fill for the 360 orbit — a soft warm spot from below, faded in by the app only when the camera goes under the guitar
  const under = spot(0xffe2c4, 2.2, new THREE.Vector3(R * 0.4, -R * 1.6, R * 0.5), 0.75, 1.0);
  const underI = under.intensity; under.intensity = 0;
  // Extremely weak hemisphere so the underside is not a void.
  scene.add(new THREE.HemisphereLight(0x27303f, 0x0a0705, 0.18));   // polish: 0.08 -> 0.18
  // Polish (Blake t405u): soft warm front fill from the home-camera side and above, a narrow cone on the guitar (not the amp).
  spot(0xfff4e8, 2.2, new THREE.Vector3(R * 0.7, R * 1.5, R * 1.9), 0.42, 1.0);

  // 4. Floor (Grok v2): ONE surface. The warm glow is baked into the floor's emissiveMap instead of a
  // second additive plane 0.12 above it (that coplanar pair z-fought on iPhone depth buffers -> black flicker).
  // A ShadowMaterial catcher just above carries the key-light shadow over the glow (emissive is never shadowed).
  const FR = R * 22;
  let glowTex;
  {
    // amp10 (Blake t196u) 10d: 512 (was 2048): a soft radial glow, no visible difference; was 16.8 MB level-0, and uploaded TWICE
    // (the amp's floor pool, amp7FloorPool, redraws this canvas and sets needsUpdate = the second 2048x2048 upload in the probe)
    // amp10 (Blake t196u) 10e: ?glow=<px> is a test hook (look compare); default set below after the look compare
    const S = Math.min(2048, Math.max(128, +(new URLSearchParams(location.search).get('glow')) || 512)), cv = document.createElement('canvas'); cv.width = cv.height = S;
    const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    const rx = S * (R * 1.7) / (2 * FR), ry = S * (R * 2.6) / (2 * FR);
    g.save(); g.translate(S / 2, S / 2); g.scale(rx, ry);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    grad.addColorStop(0.0, 'rgb(70,40,26)'); grad.addColorStop(0.3, 'rgb(34,19,12)');
    grad.addColorStop(0.62, 'rgb(8,4,3)'); grad.addColorStop(1.0, 'rgb(0,0,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore();
    glowTex = new THREE.CanvasTexture(cv); glowTex.colorSpace = THREE.SRGBColorSpace; glowTex.anisotropy = 4;
  }
  // stage5: the floor's light response falls off to black away from the guitar (albedo map), it is fully matte (the walk camera saw
  // a hot specular sheen of the key at grazing angles), and the walk-mode fill lights (directional, no falloff) never touch it:
  // they turned the whole floor flat grey in Blake's back-walk screenshot.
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
  floorMat.onBeforeCompile = sh => {   // drop directional lights (walk-mode side fills) from the floor only
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.split('NUM_DIR_LIGHTS > 0').join('NUM_DIR_LIGHTS < 0'));
  };
  const floor = new THREE.Mesh(new THREE.CircleGeometry(FR, 72), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(C.x, 0, C.z);
  floor.receiveShadow = true;
  scene.add(floor);
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(R * 6, R * 6),
    new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  catcher.rotation.x = -Math.PI / 2; catcher.position.set(C.x, 0.3, C.z); catcher.receiveShadow = true; catcher.renderOrder = 1;
  scene.add(catcher);

  // 5. Post-processing ---------------------------------------------------------
  const size = renderer.getSize(new THREE.Vector2());
  const pr0 = renderer.getPixelRatio();
  if (!post) {   // t640u step 9 (PLAN F6): post: false = the same stage drawn straight to the canvas (no composer, bloom, FXAA or grain)
    // t640u step 12: the one post: false user is ZP (zuniga-philosophy/zp-scene.js; grain is CSS there). Its resize rule moved here
    // as it was: the canvas is sized by CSS (setSize(w, h, false): no inline style), setPixelRatio only when the ratio changed (it
    // is a second setSize, t640u-zp-no-blink), the ratio from the caller's pixelRatio() (ZP: 2 desktop / 1.5 phone). The caller
    // sizes the renderer before setupStage and resizes + renders in one frame, so there is no setup-time resize here.
    const prFor = typeof pixelRatioOpt === 'function' ? pixelRatioOpt : () => Math.min(window.devicePixelRatio || 1, mobile ? 2 : 2.5);
    const render = () => renderer.render(scene, camera);
    const resize = (w, h) => {
      // setSize clears the buffer: the caller renders right after (t640u). setPixelRatio is a 2nd setSize, so only when it changed
      if (renderer.getPixelRatio() !== prFor()) renderer.setPixelRatio(prFor());
      renderer.setSize(w, h, false);
      if (camera.isPerspectiveCamera) { camera.aspect = w / h; camera.updateProjectionMatrix(); }
    };
    return { render, resize, env, key, floor, catcher, under, underI };
  }
  const rt = new THREE.WebGLRenderTarget(Math.max(1, size.x * pr0 | 0), Math.max(1, size.y * pr0 | 0), {
    type: THREE.HalfFloatType, samples: mobile ? 2 : 4
  });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), mobile ? 0.1 : 0.13, 0.35, 1.0);   // Grok v2: softer bloom, higher threshold (less glare halo)
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const FinalShader = {
    uniforms: {
      tDiffuse: { value: null },
      uTime: { value: 0 },
      uGrain: { value: 0.16 },   // v4: multiplicative film grain amplitude (~±6% in mid-tones)
      uVig: { value: 0.35 }
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse;
      uniform float uTime, uGrain, uVig;
      varying vec2 vUv;
      float hash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      // soft value noise: grain clumps ~1.7 px across, like film rather than per-pixel digital noise
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        vec4 c = texture2D(tDiffuse, vUv);
        float d = length(vUv - 0.5) * 1.41421356;           // 0 centre, 1 corner
        float vig = mix(1.0, uVig, smoothstep(0.32, 1.02, d));
        float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
        // Grok v4 (Nov 13 9:28): organic film grain. Two grain fields cross-fade slowly (a new field every ~1/7 s), so
        // any one pixel changes only a little between frames: it breathes instead of sparkling. The grain MULTIPLIES the
        // image, so pure black stays exactly black (steady background); strongest in the mid-tones, gentle in highlights.
        vec2 q = gl_FragCoord.xy / 1.7;
        float t = uTime * 7.0, k = floor(t), a = fract(t);
        vec2 oA = vec2(hash(vec2(k, 1.3)), hash(vec2(k, 7.1))) * 517.0, oB = vec2(hash(vec2(k + 1.0, 1.3)), hash(vec2(k + 1.0, 7.1))) * 517.0;
        float n = mix(vnoise(q + oA), vnoise(q + oB), a) - 0.5;
        n += 0.35 * (hash(gl_FragCoord.xy) - 0.5);           // a touch of fine tooth (static: never flickers)
        float w = smoothstep(0.0, 0.18, lum) * (1.0 - 0.55 * smoothstep(0.55, 1.0, lum));
        c.rgb = c.rgb * vig * (1.0 + n * uGrain * w * vec3(1.0, 0.96, 1.05));
        gl_FragColor = vec4(max(c.rgb, 0.0), c.a);
      }`
  };
  // stage5: FXAA on the tone-mapped image. MSAA resolves BEFORE tone mapping, so very bright chrome pixels (tuners at distance)
  // dominate their edge samples and stay stair-stepped; FXAA on the display-referred image smooths them. Desktop only (phone cost).
  const fxaa = (!mobile && typeof FXAAShader !== 'undefined') ? new ShaderPass(FXAAShader) : null;
  if (fxaa) composer.addPass(fxaa);
  const finalPass = new ShaderPass(FinalShader);
  composer.addPass(finalPass);

  const clock = new THREE.Clock();
  let tOver = null;   // tests: pin the grain clock
  function render() {
    finalPass.uniforms.uTime.value = tOver !== null ? tOver : clock.getElapsedTime() % 1000;
    composer.render();
  }

  function resize(w, h, pixelRatio, deferRT) {   // call 8 (SM1): deferRT = keep the composer / bloom targets as they are (a size change re-creates ~13 target textures)
    const pr = Math.min(pixelRatio || window.devicePixelRatio || 1, mobile ? 2 : 2.5);
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h);
    if (!deferRT) { composer.setPixelRatio(pr);
    composer.setSize(w, h); }
    const bw = w * pr, bh = h * pr;
    if (!deferRT) bloom.setSize(mobile ? bw * 0.5 : bw, mobile ? bh * 0.5 : bh); // internal is /2 again
    if (fxaa) fxaa.material.uniforms.resolution.value.set(1 / Math.max(1, bw), 1 / Math.max(1, bh));
    if (camera.isPerspectiveCamera) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  }
  resize(size.x, size.y, pr0);

  return { composer, render, resize, env, key, floor, catcher, bloom, finalPass, fxaa, under, underI, setTime(t) { tOver = t; } };
}
