/*
 * shared/intro-seen.js (t970u, Blake t969u test: "when I hit back we don't need the Zuniga intro again").
 * The ONE owner of "has this tab session already seen the home intro". Pure ESM: no DOM, no side effects at import;
 * the window is passed in (so a Node check can hand it fakes). All storage access is try/catch: storage that throws = not seen = play as today.
 *   introShouldSkip(seen, navType)  the decision rule: skip only when already seen AND this is not a real reload (a reload replays so Blake can still see it)
 *   introAlreadySeen(win)           reads sessionStorage + the navigation type from win
 *   markIntroSeen(win)              records it (index.html calls this when the intro's 'in' phase begins)
 * Reader: index.html (the intro phase machine).
 */
export const INTRO_SEEN_KEY = 'zg-intro-seen';

export function introShouldSkip(seen, navType) { return !!seen && navType !== 'reload'; }

function navTypeOf(win) {
  try { const e = win.performance.getEntriesByType('navigation')[0]; return (e && e.type) || ''; } catch (_) { return ''; }
}

export function introAlreadySeen(win) {
  try { return introShouldSkip(win.sessionStorage.getItem(INTRO_SEEN_KEY) === '1', navTypeOf(win)); } catch (_) { return false; }
}

export function markIntroSeen(win) {
  try { win.sessionStorage.setItem(INTRO_SEEN_KEY, '1'); } catch (_) { /* storage blocked: the intro just plays next time too */ }
}

// default export: the one-import form index.html uses (its home page has a tiny gzip budget); same functions as the named exports.
export default { seen: introAlreadySeen, mark: markIntroSeen };
