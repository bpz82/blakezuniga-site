/**
 * Vinyl Vault icons (t936u, H10 "Reel to Reel"). THE one place the logo marks live: the four popup circles (Spotify, Apple Music, YouTube, Copy) and the
 * "copied" check. No other file holds an SVG path. The marks are decorative: every svg is aria-hidden, the button that holds it carries the name
 * (aria-label). Built with createElementNS + setAttribute only (no innerHTML), so nothing here can carry markup from data.
 *
 *   import { icon } from './vv-icons.js';
 *   icon('spotify' | 'apple' | 'youtube' | 'copy' | 'check')  -> a new <svg viewBox="0 0 24 24" aria-hidden="true"> (null for an unknown name)
 * Marks are drawn in currentColor, so the button's CSS colour paints them. No CSS, no window globals, no side effects on import.
 */
const NS = 'http://www.w3.org/2000/svg';

// each mark = a list of [tag, attributes]; a 'g' entry holds its own children
const MARKS = {
  spotify: [['path', { fill: 'currentColor', 'fill-rule': 'evenodd', d: 'M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22ZM6.1 10.1a1 1 0 0 1-.5-1.9c4.1-1.1 8.7-.7 12.5 1.5a1 1 0 0 1-1 1.7c-3.3-1.9-7.4-2.3-11-1.3Zm.9 3.3a.8.8 0 0 1-.5-1.5 13 13 0 0 1 10.4 1.3.8.8 0 0 1-.8 1.4 11.5 11.5 0 0 0-9.1-1.2Zm.6 3a.65.65 0 0 1-.3-1.3c3.1-.8 5.9-.5 8.4 1a.65.65 0 0 1-.7 1.1 9.5 9.5 0 0 0-7.4-.8Z' }]],
  apple: [['path', { fill: 'currentColor', d: 'M16.9 1.7c.1 1.3-.5 2.5-1.2 3.4-.8.9-2 1.6-3.2 1.5-.2-1.2.5-2.5 1.2-3.3.8-.9 2.1-1.5 3.2-1.6ZM20.8 16.6c-.5 1.2-.7 1.7-1.3 2.7-.9 1.3-2 2.9-3.4 2.9-1.3 0-1.7-.9-3.5-.9s-2.2.9-3.5.9c-1.5 0-2.5-1.4-3.4-2.7C3.2 15.8 3 11.8 4.5 9.5c1.1-1.6 2.7-2.5 4.3-2.5 1.5 0 2.4.8 3.8.8 1.3 0 2.1-.8 3.8-.8 1.4 0 2.9.7 4 2-3.5 2-3 6.2.4 7.6Z' }]],
  youtube: [['path', { fill: 'currentColor', 'fill-rule': 'evenodd', d: 'M6 4.5h12a5 5 0 0 1 5 5v5a5 5 0 0 1-5 5H6a5 5 0 0 1-5-5v-5a5 5 0 0 1 5-5Zm4 4v7l6-3.5-6-3.5Z' }]],
  copy: [['g', { fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, [
    ['rect', { x: '8', y: '8', width: '12', height: '13', rx: '2.4' }],
    ['path', { d: 'M5.5 16H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v.5' }],
  ]]],
  // the "copied" confirmation: the Copy circle shows this for a moment
  check: [['path', { fill: 'none', stroke: 'currentColor', 'stroke-width': '2.2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', d: 'M5 12.5l4.6 4.6L19 7.4' }]],
};

function make(tag, attrs, kids) {
  const e = document.createElementNS(NS, tag);
  for (const k of Object.keys(attrs)) e.setAttribute(k, attrs[k]);
  if (kids) for (const [t, a, k] of kids) e.append(make(t, a, k));
  return e;
}

export function icon(name) {
  const marks = Object.prototype.hasOwnProperty.call(MARKS, name) ? MARKS[name] : null;
  if (!marks) return null;
  const svg = make('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
  for (const [t, a, k] of marks) svg.append(make(t, a, k));
  return svg;
}
