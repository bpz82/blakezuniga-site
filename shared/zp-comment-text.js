// shared/zp-comment-text.js — ONE browser/server-safe owner of Blake's book and quote comment text.
export function cleanComment(value) {
  return String(value ?? '').replace(/\r\n?/g, '\n').trim();
}

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderComment(value) {
  return esc(value);
}

export const COMMENT_TEXT_CSS = '.zp-aside-text,.zp-blurb-text{white-space:pre-wrap}';
