/*
 * shared/zp-ask-suggestions.js (t807u, preview only) — SINGLE OWNER of the curated "what can I ask" questions shown as the TWO swipe rows of chips under the
 * central Ask bar on the members notes page (shared/zp-chat-ui.js layout 'bar' reads these lists; no question is typed anywhere else).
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
    'What is virtue?',
    'How do I be creative?',
    'How should I think about work?',
    'What can I do about fear?',
    'How do I build good habits?',
    'What does it take to succeed?',
    'What is patience?',
  ]),
  questionsRow2: Object.freeze([
    'How can I focus on what I control?',
    'What does Stoicism teach about adversity?',
    'How do I stop procrastinating?',
    'How do great leaders earn trust?',
    'What is the difference between riches and wealth?',
    'How can I make better use of my time?',
    'What should I do when I feel stuck?',
    'How can I turn failure into progress?',
    'Why does patience matter?',
    'How do I stay calm under pressure?',
  ]),
});
