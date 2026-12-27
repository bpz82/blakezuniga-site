// shared/zp-session-lines.js — generated book-card identity and lossless display overrides.
// Absent note.sessionLine keeps the bundled session label; an exact string replaces the whole line; blank suppresses it.
const SUFFIX = '-line';
export const SESSION_LABEL_SEPARATOR = ' · ';

export function sessionLineId(noteId) {
  return `${noteId}${SUFFIX}`;
}

export function sessionLineCarrierId(id) {
  return typeof id === 'string' && id.endsWith(SUFFIX) ? id.slice(0, -SUFFIX.length) : '';
}

export function sessionLabel(session) {
  if (!session) return '';
  return [session.label, session.date, session.time, session.place].filter((value) => typeof value === 'string' && value.trim()).join(SESSION_LABEL_SEPARATOR);
}

// A combined quote stores its source labels as one joined label. Compare whole raw labels only; never split
// sessionLabel(), whose date / time / place fields use the same display separator. Ordinary notes keep exact equality.
export function isSessionContinuation(previousNote, nextNote) {
  const previous = previousNote && previousNote.session;
  const next = nextNote && nextNote.session;
  if (!previous || !next) return false;
  if (sessionLabel(previous) === sessionLabel(next)) return true;
  if (['date', 'time', 'place'].some((key) => previous[key] !== next[key])) return false;
  if (typeof previous.label !== 'string' || typeof next.label !== 'string') return false;
  const previousLabels = previous.label.split(SESSION_LABEL_SEPARATOR);
  if (previousLabels.length < 2) return false;
  const covered = new Set(previousLabels);
  return next.label.split(SESSION_LABEL_SEPARATOR).some((label) => covered.has(label));
}

export function sessionLineText(note) {
  if (!note) return '';
  return typeof note.sessionLine === 'string' ? note.sessionLine : sessionLabel(note.session);
}
