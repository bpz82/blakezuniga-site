// shared/site-gold.js (t721u) — SINGLE OWNER of the site gold (one value, one file). Pure: no imports, no DOM, no network.
// Moved here (value unchanged) from shared/gold-title.js GOLD_TITLE.color so a page without three.js can read it:
//   - shared/gold-title.js imports SITE_GOLD for the 3D title material (GOLD_TITLE.color === SITE_GOLD);
//   - shared/zp-chat-ui.js imports cssHex(SITE_GOLD) and sets it as the --zpc-gold CSS custom property on its root, so
//     shared/zp-chat-ui.css holds no gold literal.
// Change the gold here only.
export const SITE_GOLD = 0xffc04d;   // warm rich gold (the 3D title uses it as its metal F0)

// 0xRRGGBB -> '#rrggbb'
export function cssHex(n) {
  return '#' + (Number(n) >>> 0 & 0xffffff).toString(16).padStart(6, '0');
}
