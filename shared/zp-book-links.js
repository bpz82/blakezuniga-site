// shared/zp-book-links.js — the ONE cover / Amazon URL policy for bundled and master-added books.
const str = (value) => (typeof value === 'string' ? value : '');
export const BOOK_LINK_LIMITS = Object.freeze({ urlMaxChars: 2048 });

/** A local jacket path, or an https jacket URL. Anything else gets the typographic cover. */
export function safeCover(value) {
  const cover = str(value).trim();
  if (/^covers\/[\w.-]+\.(?:jpe?g|webp|png)$/i.test(cover) && !cover.includes('..')) return cover;
  try {
    const url = new URL(cover);
    return url.protocol === 'https:' && !url.username && !url.password && cover.length <= BOOK_LINK_LIMITS.urlMaxChars ? url.href : '';
  } catch { return ''; }
}

/** Plain amazon.com link only (/dp/... or /s?k=...). No affiliate/tracking params. */
export function safeAmazon(value) {
  try {
    const url = new URL(str(value).trim());
    if (!/^https?:$/.test(url.protocol) || !/^(?:www\.)?amazon\.com$/i.test(url.hostname)) return '';
    if (url.username || url.password) return '';
    if (/\/ref=/i.test(url.pathname)) return '';
    for (const key of url.searchParams.keys()) if (!/^(?:k|i)$/i.test(key)) return '';
    return url.href;
  } catch { return ''; }
}
