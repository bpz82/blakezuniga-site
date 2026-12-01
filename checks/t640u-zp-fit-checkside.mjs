// Check-side helpers (Blake t640u, NOT shipped): padFit / padTitleSizes moved here UNCHANGED from zuniga-philosophy/zp-fit.js
// (the page never called them; only t619u used them). They run on the SHIPPED padFitPoints / fitDistance / makeCamera /
// pitchFit / PAD_TITLE / FOV / ELEV, so the checks still exercise the real camera fit - no copy of the fit maths lives here.
import { padSpec } from '../zuniga-philosophy/zp-entrance.js';
import { padFitPoints, fitDistance, makeCamera, eulerXYZ, mul, PAD_K, PAD_TITLE } from '../zuniga-philosophy/zp-fit.js';
export { padFitPoints, fitDistance, pitchFit, PAD_TITLE, FOV, ELEV } from '../zuniga-philosophy/zp-fit.js';

// font size (inches) of the printed title lines; mainEm / subEm = advance widths in em of 'ZUNIGA' / 'PHILOSOPHY'
export function padTitleSizes(mainEm, subEm) {
  const s = padSpec(), T = PAD_TITLE;
  const mainIn = (s.width * T.mainWidthFrac) / mainEm, subIn = mainIn * T.subScale;
  return { mainIn, subIn, mainW: mainIn * mainEm, subW: subIn * subEm };
}

// on-screen layout of the pad at rest (yaw 0) for a hero of heroW x heroH px; capEm = cap height / em of the font
export function padFit(hero, fontM) {
  const k = PAD_K, s = padSpec(), padY = 14 + (s.height * k) / 2;
  const aspect = hero.heroW / hero.heroH;
  const { target, dist } = fitDistance(padFitPoints(k, padY), aspect);
  const cam = makeCamera(target, dist, aspect);
  const m = eulerXYZ(s.pose.tiltX, s.pose.tiltY, s.pose.tiltZ);
  const face = (xIn, yIn) => { const q = mul(m, [(xIn - s.width / 2) * k, (s.height / 2 - yIn) * k, (s.thickness * k) / 2]); return cam.project([q[0], padY + q[1], q[2]]); };
  const px = (a, b) => Math.hypot((a.x - b.x) * hero.heroW / 2, (a.y - b.y) * hero.heroH / 2);
  const out = { dist, target, pageH: px(face(s.width / 2, 0), face(s.width / 2, s.height)), pageW: px(face(0, s.height / 2), face(s.width, s.height / 2)) };
  if (fontM) {
    const z = padTitleSizes(fontM.mainEm, fontM.subEm), T = PAD_TITLE, cap = fontM.capEm;
    const mb = T.mainBaselineIn, sb = mb + T.subGapEm * z.mainIn + cap * z.subIn;
    out.titleIn = z;
    out.subBaselineIn = sb;
    out.mainCapPx = px(face(s.width / 2, mb), face(s.width / 2, mb - cap * z.mainIn));
    out.subCapPx = px(face(s.width / 2, sb), face(s.width / 2, sb - cap * z.subIn));
    out.titleTopIn = mb - cap * z.mainIn;
  }
  return out;
}
