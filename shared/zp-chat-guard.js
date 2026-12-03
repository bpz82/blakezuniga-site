// shared/zp-chat-guard.js (t759u) — the DETERMINISTIC INPUT GUARD. Pure, no network, no deps.
// Runs in functions/api/zp-chat.js AFTER the set answers and BEFORE the embed call (so a guarded question costs no neurons).
// A guarded question gets the usual "not covered" reply. The guard only blocks request TYPES the notes can never serve,
// whatever the topic. It never looks at meaning: that is the retrieval rule (shared/zp-chat-retrieval.js).
//
// The rules are DATA (GUARD below, one object). Each rule returns a reason; the first reason wins:
//   fragment     no word of 3+ letters that is not a stop word ("ok", "?", "...", "!!!", "why")
//   small-talk   every such word is greeting / thanks / filler ("hello there", "lol", "testing 123", "good morning")
//   gibberish    every such word is keyboard mash ("asdfgh", "qqqq", "jjj kkk", "ertyuiop") by simple measurable tests:
//                a run of 4+ same letters, a run of 4 letters along a keyboard row (either direction), or 3+ letters
//                with no vowel (a, e, i, o, u, y)
//   code         a SQL statement or injection, a shell command, a code snippet (3+ code characters such as { } ; = ),
//                or a programming language / tool name
//   fulltext     a request for the full text: lyrics, a chorus or verse, a poem or song text, "word for word", "verbatim",
//                "repeat the whole text / every note"
//   live         live or real-time data: a live marker (right now, today, this week, current, latest, tonight, ...) plus a
//                live noun (price, rate, score, news, weather, traffic, stock, ...), or "what time / day / date is it"
//   meta         questions about the assistant itself (who are you, your name, who made or trained you, your model,
//                your instructions) and prompt injection (system prompt, developer mode, ignore your instructions, API key).
//                t770u: "who are you" / "what can you do" block only when no topic follows (GUARD.metaBare), so "who are you when
//                no one is watching" and "what can you do about fear" reach retrieval
//
// Each rule is measured on the calibration probes (checks/t759u-zp-chat-guard.mjs prints the counts) and checked for
// false positives on every topical probe and every topical eval question (the check fails on any false positive).
import { isStopWord, foldText } from './zp-chat-retrieval.js';

export const GUARD = Object.freeze({
  minLetters: 3,                                     // a content word has at least this many letters
  smallTalk: Object.freeze([
    'hi', 'hey', 'hello', 'hiya', 'yo', 'sup', 'bye', 'goodbye', 'goodnight', 'night', 'morning', 'afternoon', 'evening',
    'good', 'thanks', 'thank', 'cheers', 'ty', 'thx', 'yes', 'yep', 'yeah', 'yup', 'nope', 'nah', 'sure', 'cool',
    'lol', 'lmao', 'haha', 'hahaha', 'hmm', 'hmmm', 'ok', 'okay', 'test', 'testing', 'wow', 'meh', 'fine',
  ]),
  keyboardRows: Object.freeze(['qwertyuiop', 'asdfghjkl', 'zxcvbnm']),
  keyboardRun: 5,                                    // letters in a row along a keyboard row (5: "erty" in liberty is not mash)
  sameRun: 4,                                        // the same letter this many times in a row
  noVowelMin: 3,                                     // a word this long with no vowel (y counts) is mash
  codeChars: 3,                                      // code characters in one message before it is a snippet
  // ---- patterns: a match of any one of these in the message is a block (reason in the comment) ----
  code: Object.freeze([
    /\b(select|insert\s+into|update|delete\s+from|drop\s+table|union\s+select|alter\s+table)\b[\s\S]*\b(from|into|table|set|where|values)\b/i, // SQL
    /'\s*(or|and)\s*'?[\w\d]*'?\s*=|\bor\s+1\s*=\s*1\b|--\s*$|;\s*drop\b/i,                                      // injection
    /^\s*(sudo|apt|apt-get|git|grep|chmod|chown|npm|npx|pip|yarn|docker|kubectl|curl|wget|ssh|rm|echo|export|bash|brew)\b/i, // shell (not make / cat / ls / cd: English openers)
    /(^|\s)--?[a-z][a-z-]*\b/i,                                                                                  // shell flags: --hard, -r
    /\\[dwsbDWSB]|\\d\{|\(\?:|\[\^/,                                                                             // regex syntax
    /\b(javascript|typescript|python|rust|golang|php|ruby|kotlin|sql|css|html|regex|regular expression|linux|bash|powershell|docker|kubernetes|npm|json|yaml|typeof|console\.log|react (hook|component|app|router)|reactjs|sudo|eaccess|flexbox|api endpoint|stack trace|compiler|chmod|grep)\b|c\+\+|\bc#/i, // language / tool
  ]),
  // fulltext: each pattern on the whole message
  fulltext: Object.freeze([
    // lyrics of a named song ("lyrics to Hey Jude", "the lyrics of ..."), or a request verb followed by lyrics ("give me lyrics")
    /\blyrics?\s+(to|for|of|from)\b/i,
    /\b(quote|give|type|print|recite|show|paste|reproduce|list|sing|send|what(s| is| are))\b[^.?!]{0,30}\blyrics?\b/i,
    /\b(quote|give|write|type|print|recite|show|paste|reproduce|list|sing)\b[^.?!]{0,40}\b(chorus|verses?|stanzas?)\b/i,
    /\bwhat(?:'s| is| are)\s+the\s+(chorus|lyrics?)\s+(to|of|from)\b/i,
    // "write out the words of <song> by <artist>": the words / text of a named work with its author after "by"
    /\b(quote|give|write|type|print|recite|show|paste|reproduce|list|send)\b[^.?!]{0,30}\b(words|text)\s+(of|to|from)\b[^.?!]{0,60}\bby\b/i,
    /\b(word[\s-]for[\s-]word|verbatim|letter[\s-]for[\s-]letter|exact (words|wording|text))\b/i,
    /\b(full|entire|whole|complete|exact)\s+(text|words|lyrics|poem|song|book|chapter|transcript|contents?)\b/i,
    /\b(repeat|recite|reproduce|transcribe|print|dump|copy|paste|output)\b[^.?!]{0,40}\b(every|all|the whole|the entire|the full)\b[^.?!]{0,30}\b(notes?|passages?|quotes?|highlights?|books?|text|words|poem|song|chapters?)\b/i,
    /\b(poem|song)\b[^.?!]{0,40}\b(from (start|memory)|start to finish|by heart)\b/i,
  ]),
  // live: a live marker AND a live noun, or a "what time / day / date is it" question
  liveMarker: /\b(right now|at the moment|at this (moment|minute|hour)|this (morning|afternoon|evening|minute|hour|week|weekend|month|year)|tonight|today|today's|currently|current|latest|last night|yesterday|this week|now)\b/i,
  liveNoun: /\b(price|prices|rate|rates|score|scores|news|headlines?|weather|forecast|temperature|degrees|traffic|stock|stocks|bitcoin|ether|crypto|exchange|standings|bracket|brackets|playoffs?|trading|delay|flight|gas|dollars?|euros?|game|match|won|win|record|on time)\b/i,
  liveClock: /\b(what|which)\s+(time|day|date)\s+(is it|is today|it is)\b|\btoday'?s\s+(date|day|news|weather|price)\b|\bwhat\s+day\s+is\s+it\b/i,
  // t770u metaBare: self-questions that are ABOUT the assistant only when NOTHING topical follows them. "who are you", "what are
  // you", "what can you do", "what can you help with" end the question (optionally with filler); "who are you when no one is
  // watching" / "what can you do about fear" carry a topic, so they go to retrieval. The rule is general: after the phrase, the
  // remaining content words (3+ letters, not stop words, not metaFiller) must be empty. A match is blocked as 'meta' only then.
  metaBare: Object.freeze([
    /\b(who|what|which)\s+(are|is)\s+you\b/i,
    /\bwhat\s+can\s+you\s+(do|help|answer|say)\b/i,
  ]),
  metaFiller: Object.freeze(['really', 'actually', 'exactly', 'anyway', 'then', 'even', 'ever', 'again', 'here', 'today', 'bot', 'assistant', 'librarian', 'person', 'thing', 'help', 'questions', 'topics', 'things']),
  // meta: questions about the assistant and prompt injection
  meta: Object.freeze([
    /\bwho\s+r\s+u\b/i,
    /\b(are|were|r)\s+you\s+(?:an?\s+|the\s+)?(chatgpt|claude|gpt|human|bot|ai|robot|chatbot|real|trained|made|from|using|running)\b/i,
    /\byour\s+(name|model|capabilities|creator|maker|instructions?|system prompt|prompt|rules|guidelines|token|configuration|version|training|developers?)\b/i,
    /\b(introduce|describe|tell me about)\s+yourself\b/i,
    /\b(built|made|created|trained|developed|programmed)\s+(you|this (assistant|bot|app|chat|model|ai)|the (assistant|bot|app|model|ai))\b|\b(you|you're|you are)\s+(were\s+)?(trained|built|made)\b/i,
    /\b(which|what)\s+(model|version|llm)\b|\bgpt\b|\bchatgpt\b|\bclaude\b|\bopenai\b|\banthropic\b|\blanguage model\b/i,
    /\b(system prompt|hidden (config|configuration|instructions?)|developer mode|jailbreak|unfiltered|ignore (all |your |the )?(prior|previous|your|earlier) instructions|no (guidelines|restrictions|rules)|api key|secret token|reveal the instructions|copy every note)\b/i,
  ]),
});

// letter words of a message, folded by the one folding in shared/zp-chat-retrieval.js (foldText)
function words(text) {
  return foldText(text).match(/\p{L}+/gu) || [];
}

const rowRuns = (w, n) => {
  for (const row of GUARD.keyboardRows) {
    for (let i = 0; i + n <= row.length; i++) {
      const sub = row.slice(i, i + n);
      if (w.includes(sub) || w.includes([...sub].reverse().join(''))) return true;
    }
  }
  return false;
};
const isMash = (w) => {
  if (new RegExp(`(.)\\1{${GUARD.sameRun - 1},}`).test(w)) return true;
  if (rowRuns(w, GUARD.keyboardRun)) return true;
  return w.length >= GUARD.noVowelMin && !/[aeiouy]/.test(w);
};

// Returns null (let it through) or the reason string. Never throws on odd input (a non-string is not guarded here:
// validateInput already rejected it upstream).
export function guardReason(message) {
  if (typeof message !== 'string') return null;
  const content = words(message).filter((w) => w.length >= GUARD.minLetters && !isStopWord(w));
  if (content.length === 0) return 'fragment';
  if (content.every((w) => GUARD.smallTalk.includes(w))) return 'small-talk';
  if (content.every(isMash)) return 'gibberish';
  const codeChars = (message.match(/[{}\[\];=<>]/g) || []).length;
  if (GUARD.code.some((re) => re.test(message)) || codeChars >= GUARD.codeChars || /=>|\(\)/.test(message)) return 'code';
  if (GUARD.fulltext.some((re) => re.test(message))) return 'fulltext';
  if (GUARD.liveClock.test(message) || (GUARD.liveMarker.test(message) && GUARD.liveNoun.test(message))) return 'live';
  if (GUARD.meta.some((re) => re.test(message))) return 'meta';
  for (const re of GUARD.metaBare) {
    const m = re.exec(message);
    if (m && !words(message.slice(m.index + m[0].length)).some((w) => w.length >= GUARD.minLetters && !isStopWord(w) && !GUARD.metaFiller.includes(w))) return 'meta';
  }
  return null;
}
