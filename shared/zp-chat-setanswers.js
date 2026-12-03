// shared/zp-chat-setanswers.js (t721u) — set answers: taught replies, answered WITHOUT any engine call.
// To teach the chat a new topic: add one entry to SET_ANSWERS (id, patterns, answer). Order matters: first match wins.
// Every pattern is anchored to the WHOLE question (^...$ after trimming): a set answer fires only on questions about
// ZP itself, never on ordinary questions about book ideas (those go to the notes and the engine).
// Copy comes from shared/zp-chat-persona.js (PERSONA.copy, PERSONA.pricing, PERSONA.contactEmail); no number or
// email is written here. Counts are computed from the index, never hard-coded.
import { PERSONA, priceLine, contactLine } from './zp-chat-persona.js';

export const SET_ANSWERS = Object.freeze([
  {
    id: 'greeting',
    patterns: [/^\s*(hi|hello|hey|good (morning|afternoon|evening))\b[\s!.?]*$/i],
    answer: () => PERSONA.copy.greeting,
  },
  {
    id: 'thanks',
    patterns: [/^\s*(thanks|thank you|thx|ty)\b[\s!.?]*$/i],
    answer: () => PERSONA.copy.thanks,
  },
  {
    id: 'who-are-you',
    patterns: [/^\s*(who (are|r) you|are you (a |an )?(bot|ai|person|human|real))[?.!\s]*$/i],
    answer: () => PERSONA.copy.who,
  },
  {
    id: 'what-is-zp',
    patterns: [
      /^\s*what('?s| is) (this|zp|zuniga philosophy)( (site|page|place))?[?.!\s]*$/i,
      /^\s*what('?s| is) (this|the) (site|page|place|notes)[?.!\s]*$/i,
    ],
    answer: () => PERSONA.copy.whatIsZp,
  },
  {
    id: 'price',
    patterns: [
      /^\s*how much (is|does|will) (it|zp|access|this|the membership|membership)( cost)?( a month| per month| monthly)?[?.!\s]*$/i,
      /^\s*what('?s| is) the (price|pricing|cost)( of (zp|access|the membership|membership|this))?[?.!\s]*$/i,
      /^\s*(price|pricing) (of|for) (zp|access|the membership|membership|this)[?.!\s]*$/i,
      /^\s*(what('?s| is) the )?(monthly|lifetime) (price|plan|membership|subscription)[?.!\s]*$/i,
    ],
    answer: () => priceLine(),
  },
  {
    id: 'coming-soon',
    patterns: [
      /^\s*(what('?s| is) (coming( soon| next)?|next up)|coming soon|next up)[?.!\s]*$/i,
      /^\s*(what('?s| are| is) (the )?)?mix philosoph(y|ies)( breakdowns?)?[?.!\s]*$/i,
      /^\s*(are|will|when)\b[^?.!]{0,40}\bguitar lessons?\b[^?.!]{0,30}[?.!\s]*$/i,
    ],
    answer: () => PERSONA.copy.comingSoon,
  },
  {
    id: 'access',
    patterns: [
      /^\s*how (do|can|could) i (get access|join|apply|sign ?up|subscribe)( for access| to (zp|zuniga philosophy))?[?.!\s]*$/i,
      /^\s*(how (do|can|could) i )?(apply for access|become a member)[?.!\s]*$/i,
    ],
    answer: () => PERSONA.copy.access,
  },
  {
    id: 'contact',
    patterns: [
      /^\s*(how (do|can|could) i )?(contact blake|(reach|email|talk to) (him|blake)|get in touch( with blake)?)[?.!\s]*$/i,
      /^\s*(what('?s| is) )?blake'?s (email|contact)[?.!\s]*$/i,
    ],
    answer: () => contactLine(),
  },
  {
    id: 'count',
    patterns: [/^\s*how many (books|passages|highlights|quotes|notes)( (are|is) (there )?(in )?(here|the collection|zp|the notes|this)| has blake read)?[?.!\s]*$/i],
    answer: (ctx) => `The notes hold ${ctx.books} books and ${ctx.passages} passages.`,
  },
]);

// Returns {id, reply} for the first matching set answer, or null. ctx: {index} (the notes index object).
export function matchSetAnswer(message, ctx = {}) {
  if (typeof message !== 'string' || !message.trim()) return null;
  const index = ctx.index || {};
  const counts = {
    books: Array.isArray(index.books) ? index.books.length : 0,
    passages: Array.isArray(index.passages) ? index.passages.length : 0,
  };
  for (const entry of SET_ANSWERS) {
    if (entry.patterns.some((re) => re.test(message))) {
      return { id: entry.id, reply: entry.answer(counts) };
    }
  }
  return null;
}
