// walk-help-loader.js: loads the Explore directions card (walk-help.js) once, off the scene-ready path.
// Moved out of index.html unchanged (Dec 19 2026 overhaul, step 3: first tile extraction).
// Loads when the reveal is done, or at once on the first Explore / amp entry (its init opens the card for the mode it finds).
export function startWalkHelpLoader() {
  let wh = 0; const whGo = () => { if (!wh) { wh = 1; import('./walk-help.js').catch((e) => console.warn('[walk-help] load failed', e)); } };
  const whMode = () => { const d = document.body.dataset.mode; if (d === 'walk' || d === 'amp') whGo(); };
  document.addEventListener('zg:reveal', (e) => { if (e.detail && e.detail.phase === 'done') whGo(); });
  document.addEventListener('zg:mode', whMode); new MutationObserver(whMode).observe(document.body, { attributes: true, attributeFilter: ['data-mode'] });
  if (document.body.classList.contains('zg-reveal-done')) whGo(); whMode();
}
startWalkHelpLoader();
