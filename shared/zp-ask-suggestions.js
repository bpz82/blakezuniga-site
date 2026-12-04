/*
 * shared/zp-ask-suggestions.js (t807u, preview only) — SINGLE OWNER of the curated "what can I ask" questions shown as the swipe row of chips under the
 * central Ask bar on the members notes page (shared/zp-chat-ui.js layout 'bar' reads this list; no question is typed anywhere else).
 * DATA ONLY: no behaviour. Themes come from the real library (discipline, money, leadership, Stoicism, creativity, work, fear, habits, success, patience, ...).
 * RULES (checked by tools/zp-ask-suggest-verify.mjs and checks/proof-zp-members-app.mjs):
 *   8 to 12 entries, unique, none holding a SUGGEST.blocklist word (shared/zp-chat-suggest.js), and EVERY one returns >= 1 real quote through the
 *   real retrieval + extractive pick path (the verify tool prints per-question quote counts and book titles, never quote text).
 * Order is the display order (no shuffle). This list is the curated alternative to the generated pool (shared/zp-chat-suggest.js + SUGGEST_API), which the
 * default chat layout still uses (zp-chat/index.html).
 */
export const ZP_ASK = Object.freeze({
  min: 8,
  max: 12,
  questions: Object.freeze([
    'How do I build self discipline?',
    'What do the notes say about money and wealth?',
    'What makes a good leader?',
    'What does Marcus Aurelius say about death?',
    'How do I be creative?',
    'How should I think about work?',
    'What can I do about fear?',
    'How do I build good habits?',
    'What does it take to succeed?',
    'What is patience?',
  ]),
});
