// t802u-removed-records: pure-data module, the ONE owner of the Vinyl Vault removed-records set (Blake t802u, Dec 4 2026).
// Not a check (no REGISTRY row), no side effects, no assertions. Imported by t802u-vv-remove-three, t479u-vv-seo,
// t495u-bz-seo-ai and t545u-vv-edgar-winter. The catalog owner stays apps/vinyl-vault/records.json.
export const REMOVED = [
  { id: '081', artist: 'Kansas', album: 'Two for the Show', albumHyphen: 'Two for the Show',
    cover: 'covers/081-kansas-two-for-the-show.jpg' },
  { id: '102', artist: 'Bad Company', album: 'Bad Company', albumHyphen: 'Bad Company',
    cover: 'covers/102-bad-company-bad-company.jpg' },
  { id: '111', artist: 'Bruce Springsteen & the E Street Band', album: 'Live/1975–85', albumHyphen: 'Live/1975-85',
    cover: 'covers/111-bruce-springsteen-the-e-street-band-live-1975-85.jpg' },
];
export const REMOVED_IDS = REMOVED.map((r) => r.id);

// true if the record is one of the three removed (by id, or by artist + album incl. en-dash/hyphen title variant)
export const isRemoved = (x) => REMOVED.some((q) => q.id === String(x.id) ||
  (x.artist === q.artist && (x.album === q.album || x.album === q.albumHyphen)));
// same list without the removed ids (same order)
export const withoutRemoved = (list) => list.filter((x) => !REMOVED_IDS.includes(String(x.id)));
