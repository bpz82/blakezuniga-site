/*
 * Zuniga Philosophy landing (t560u, preview only). t640u step 12: THIN WRAPPER over shared/stage.js (Decision 12: kept, not deleted).
 * OWNS only: the three import for this page (zp-landing.js gets THREE from here), HOME_L, the ZP pixel-ratio cap, and the caller shape
 * setupStage(renderer, scene, camera, focus, mobile) that zp-landing.js already uses. The stage itself (renderer settings, PMREM env,
 * lights, glowing floor, shadow catcher) is the home's, built by shared/stage.js setupStage with post: false (no post chain: MSAA;
 * grain + vignette are the CSS overlay on #zp-hero). The blob shadow moved to the notebook's owner, zp-landing.js (MODELS 'notebook').
 */
import * as THREE from 'three';
import { setupStage as sharedStage } from '../shared/stage.js';

export { THREE };
export const HOME_L = 118.54696740515774; // = index.html L (guitar size the stage is scaled from)

// pixel ratio cap: 2 on desktop, 1.5 on phone
export function pixelRatioFor(mobile) {
  return Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
}

// the 5th argument stays the ZP `mobile` boolean (touch-laptop-as-phone rule unchanged: Decision 9 not applied)
export const setupStage = (renderer, scene, camera, focus, mobile) =>
  sharedStage(renderer, scene, camera, focus, { mobile: !!mobile, post: false, pixelRatio: () => pixelRatioFor(mobile), deps: { THREE } });
