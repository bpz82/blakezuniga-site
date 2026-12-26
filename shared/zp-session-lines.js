// shared/zp-session-lines.js — generated book-card identity and lossless display overrides.
// Absent note.sessionLine keeps the bundled session label; an exact string replaces the whole line; blank suppresses it.
const SUFFIX = '-line';

export function sessionLineId(noteId) {
  return `${noteId}${SUFFIX}`;
}

export function sessionLineCarrierId(id) {
  return typeof id === 'string' && id.endsWith(SUFFIX) ? id.slice(0, -SUFFIX.length) : '';
}

export function sessionLabel(session) {
  if (!session) return '';
  return [session.label, session.date, session.time, session.place].filter((value) => typeof value === 'string' && value.trim()).join(' · ');
}

export function sessionLineText(note) {
  if (!note) return '';
  return typeof note.sessionLine === 'string' ? note.sessionLine : sessionLabel(note.session);
}
