// t845u-allowed-diff.mjs: data module, NOT a check (Blake OK by name 4:05 PM ET Dec 5 2026, card t852s4010).
// MEASUREMENT CHANGE for t479u-vv-seo, t495u-bz-seo-ai and t802u-vv-remove-three: harness.js and chrome.css were pinned
// byte-identical to old baselines. They now must equal the baseline plus EXACTLY the t845u hunks below and nothing else.
// Every OLD string must occur exactly once in the baseline; any other byte difference still fails.
// The same hunks are the only copy of these values; the three checks import equalsBasePlusT845u().
export const T845U = {
  'harness.js': [
    ["function maybeShowRing() {\n  if (ringShown || !ring) return;\n  if (revealPhase === 'down' || revealPhase === 'widgets' || revealPhase === 'done') {\n    ring.classList.add('zg-on');\n    ringShown = true;\n    startIntro();\n  }\n}",
     "function showRing() {\n  if (ringShown || !ring) return;\n  ring.classList.add('zg-on');\n  ringShown = true;\n  startIntro();\n}\n\nfunction maybeShowRing() {\n  if (revealPhase === 'down' || revealPhase === 'widgets' || revealPhase === 'done') showRing();\n}"],
    ["      if (!revealPhase && window.__zgWordPending && Date.now() - tFallback < REVEAL_PENDING_MAX_MS) {\n        setTimeout(fallback, 1000);",
     "      if (!revealPhase && window.__zgWordPending && Date.now() - tFallback < REVEAL_PENDING_MAX_MS) {\n        // t845u (Blake: slow Android showed only a black screen): the word has not even started, so show the tile row and\n        // Explore now (body.zg-tiles-early, read only by chrome.css). zg-reveal-done stays for the real reveal, because the\n        // amp prefetch, walk help, photo TV and pixel-ratio code wait on it and must not compete with the guitar boot.\n        showRing();\n        try {\n          document.body.classList.add('zg-tiles-early');\n        } catch (_) {\n          /* ignore */\n        }\n        setTimeout(fallback, 1000);"],
    ["    setTimeout(fallback, REVEAL_FALLBACK_MS);",
     "    // t845u: counted from page start (performance.now()), not from this check, so a slow phone's late module start doesn't add to the black screen\n    setTimeout(fallback, Math.max(0, REVEAL_FALLBACK_MS - ((window.performance && performance.now()) || 0)));"],
    ["function onReveal(e) {\n  const d = (e && e.detail) || {};\n  const phase = d.phase || '';\n  if (phase) revealPhase = phase === 'widgets' ? 'down' : phase;\n  maybeShowRing();\n}",
     "// t845u hand-off: the real ZUNIGA intro has started, so the stand-in tile row steps aside and the approved intro runs unchanged\n// (tiles come up at 'down' exactly as before).\nfunction hideEarlyTiles() {\n  try {\n    document.body.classList.remove('zg-tiles-early');\n  } catch (_) {\n    /* ignore */\n  }\n  if (ring) {\n    ring.classList.remove('zg-on');\n    ringShown = false;\n  }\n}\n\nfunction onReveal(e) {\n  const d = (e && e.detail) || {};\n  const phase = d.phase || '';\n  if (phase && phase !== 'down' && phase !== 'widgets' && phase !== 'done' && document.body && document.body.classList.contains('zg-tiles-early')) hideEarlyTiles();\n  if (phase) revealPhase = phase === 'widgets' ? 'down' : phase;\n  maybeShowRing();\n}"],
  ],
  'chrome.css': [
    ["body:not(.zg-reveal-done) #zg-explore {",
     "body:not(.zg-reveal-done):not(.zg-tiles-early) #zg-explore {   /* t845u: zg-tiles-early = slow phone, word not started 8 s after page start (harness.js) */"],
    ["/* chrome.js sets [hidden] if #mode is missing */",
     "/* t845u: while the stand-in tiles cover for an unfinished intro (slow phone), keep them cheap to composite so the guitar's boot frames\n   are not starved: no backdrop blur (over black it is invisible anyway), no will-change, no glimmer / shake. Gone as soon as the real\n   intro starts (harness.js hideEarlyTiles removes zg-tiles-early). */\nbody.zg-tiles-early:not(.zg-reveal-done) .zg-tile {\n  -webkit-backdrop-filter: none;\n  backdrop-filter: none;\n  will-change: auto;\n}\nbody.zg-tiles-early:not(.zg-reveal-done) .zg-tile::after,\nbody.zg-tiles-early:not(.zg-reveal-done) .zg-icon,\nbody.zg-tiles-early:not(.zg-reveal-done) .zg-label {\n  animation: none;\n}\n\n/* chrome.js sets [hidden] if #mode is missing */"],
  ],
};
// Returns the baseline text with the t845u hunks applied, or throws if a hunk's OLD text is not found exactly once.
export function expectedT845u(file, baseBuf) {
  let s = baseBuf.toString('utf8');
  for (const [o, n] of (T845U[file] || [])) {
    if (s.split(o).length !== 2) throw new Error('t845u hunk not unique in baseline: ' + file);
    s = s.replace(o, () => n);
  }
  return s;
}
// true iff `curBuf` is exactly baseline + t845u hunks (byte for byte, as utf8 text).
export function equalsBasePlusT845u(file, baseBuf, curBuf) {
  try { return !!baseBuf && !!curBuf && curBuf.toString('utf8') === expectedT845u(file, baseBuf) && Buffer.from(expectedT845u(file, baseBuf), 'utf8').equals(curBuf); }
  catch (_) { return false; }
}
