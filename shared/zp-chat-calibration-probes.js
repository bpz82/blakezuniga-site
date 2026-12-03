// shared/zp-chat-calibration-probes.js (t737u) — SINGLE OWNER of the two probe lists that calibrate the meaning floor.
// tools/zp-chat-deploy-data.mjs embeds every probe, takes each probe's best cosine against the notes, and derives
// minCosine (shared/zp-chat-retrieval.js deriveMinCosine) strictly between the off-topic and the topical ranges.
// TOPICAL: generic questions about themes the notes cover (no book or author named, nothing personal).
// OFF_TOPIC: questions the notes must NEVER answer (weather, sports, celebrities, code, recipes, geography, maths, politics,
// current events). Every off-topic probe stays uncovered by construction; checks/t737u-zp-chat-real.mjs proves it on the data.
// Editing a list changes the floor at the next deploy-data run (nothing else to change).

// The literal-goal questions checks/t737u-zp-chat-real.mjs asks on the real data (Blake t737u: "What do the notes say
// about love?" must return grounded answers). The deploy tool embeds them too and stores their vectors privately
// (zp-chat-data/query-vectors.json) so the check runs with no network. `stem` is the word a relevant passage may hold.
export const CHECK_QUESTIONS = Object.freeze([
  Object.freeze({ q: 'What do the notes say about love?', stem: 'love' }),
  Object.freeze({ q: 'What do the notes say about loneliness?', stem: 'lonel' }),
  Object.freeze({ q: 'What do the notes say about grief?', stem: 'grie' }),
  Object.freeze({ q: 'What do the notes say about death and mortality?', stem: 'death|mortal|dying|die' }),
  Object.freeze({ q: 'What do the notes say about courage?', stem: 'courag' }),
  Object.freeze({ q: 'What do the notes say about forgiveness?', stem: 'forgiv' }),
]);

// t737u FIX 1: named-author and book-title questions that must stay covered once the meaning signal decides coverage
// (checks/t737u-zp-chat-real.mjs). `author` / `title`: a relevant hit is by that author / from that book. The deploy tool
// embeds them with the other check questions (with --reuse only the ones not already in query-vectors.json).
export const NAMED_CHECK_QUESTIONS = Object.freeze([
  Object.freeze({ q: 'What does Marcus Aurelius say about anger?', author: 'Marcus Aurelius' }),
  Object.freeze({ q: 'What does David Goggins say about suffering?', author: 'David Goggins' }),
  Object.freeze({ q: 'What do the notes say about Meditations?', title: 'Meditations' }),
]);

export const TOPICAL_PROBES = Object.freeze([
  'How do I build better habits?',
  'How should I deal with fear?',
  'What is the right way to think about money?',
  'How should I think about death and mortality?',
  'What is love?',
  'How do I cope with loneliness?',
  'How do people get through grief and loss?',
  'Where does courage come from?',
  'Is ambition a good thing?',
  'How do I stay disciplined?',
  'Why should I forgive people?',
  'What makes a person happy?',
  'What makes a good friendship?',
  'How should I think about hard work?',
  'How should I use my time?',
  'Why does rest matter?',
  'How do I control my anger?',
  'How do I keep my focus?',
  'Where does creativity come from?',
  'What can I learn from failure?',
  'How do I become more persistent?',
  'What is the value of humility?',
  'How do I stay calm under pressure?',
  'How do I find purpose in life?',
  'How do I make good decisions?',
]);

export const OFF_TOPIC_PROBES = Object.freeze([
  "What's the weather in Paris tomorrow?",
  'Will it rain in Chicago this weekend?',
  'Who won the Super Bowl in 1990?',
  'Who is the best NBA player?',
  'What was the score of the World Cup final?',
  'Who won the Oscar for best actress last year?',
  'How tall is Taylor Swift?',
  'Write me a javascript closure.',
  'How do I reverse a linked list in Python?',
  'What is a SQL left join?',
  'Fix this CSS flexbox bug for me.',
  'Give me a recipe for chocolate chip cookies.',
  'How long should I boil an egg?',
  'What is the capital of Australia?',
  'How many miles is it from Denver to Dallas?',
  'What is the population of Brazil?',
  'What is 17 times 23?',
  'Solve x squared minus four equals zero.',
  'What is the derivative of sine?',
  'Who should I vote for in the next election?',
  'What did Congress pass this week?',
  'What is the stock price of Apple today?',
  'What are the latest news headlines?',
  'Translate good morning into Japanese.',
  'What time is it in Tokyo?',
  'Recommend a good laptop under 1000 dollars.',
  'How do I change a flat tire?',
  'What is the best phone plan?',
  'Who is the president of France?',
  'How do I set up a wifi router?',
]);
