# t963u M1 round 2: classification of the round-1 reviewer's leftovers

Legend: (a) REAL, row + plant added. ACCEPTED = (b) decorative or covered by a named gating check (run in `t963u-m1-round2-gating-cites.log`, all exit 0) or a data fingerprint.
RESIDUAL = (c) only a byte pin caught it. For the three `proposed` units the old file is untouched and stays in place; the converted version is in `checks/proposed-t963u/`.

## t545u-vv-edgar-winter (converted in place, checks/t545u-vv-edgar-winter.mjs)
| claim | class | what |
|---|---|---|
| O1 git baseline readable / 113-record validation | (a) | no git baseline any more; a missing / unreadable / unparseable `records.json` is now a FAIL row (try/catch around the read), not a crash or skip (plants r2-3, r2-4). The 113 count is replaced by the 110-record fingerprint + 111 = records.length. |
| O28 Collection node name + url | (a) | parsed node must have `name` = "Blake Zuniga's Vinyl Vault" and `url` = https://blakezuniga.com/ (plants r2-1, r2-2) |

## t479u-vv-seo (proposed-t963u/t479u-vv-seo.mjs; old file kept)
| claim | class | what |
|---|---|---|
| O7 popup alt across records / O8 empty alt / O9 extra alt assignments | (a) | every record's popup is opened in the mounted vault; alt must equal coverAlt(record); no empty `<img>` alt after each open (plants r2-1, r2-2) |
| O20 Person fields + graph membership | (a) | data fingerprint of the Person node minus alumniOf/sameAs; every @id once; graph = exactly 5 nodes (plants r2-5, r2-6) |
| O34 noscript fallback kept | (a) | `<noscript>` naming Blake Zuniga must exist |
| O36 helper side effects | (a) | coverAlt run for all records with fetch/document/window/XHR/WebSocket/storage/timers trapped (plant r2-3) |
| O37 vault network primitives | (a) | every request under /apps/vinyl-vault/ during mount must be records.json, a module/asset file or a cover listed in records.json (plant r2-4) |
| O38 exception scope | (a) | the one alternate tag has exactly rel/type/href, href resolves to the collection file, no build-seo (plant r2-8) |
| O43 whole-page gzip | (a) | whole index.html gzip < ba754ae page (106422 / 106211 B) + 2304 (plant r2-9) |
| O50 ban walk scope | ACCEPTED | Blake's lane note: untracked dot-directories are excluded on purpose (git-ignored scratch `.t926u-notes` made the old check red). Untracked, non-ignored, non-dot files are still walked (plant r1-13). |
| O47 first-paint reference multiset | ACCEPTED | vault-related first-paint refs asserted statically + real-Chrome request row (r1); the rest of the first-paint set is gated by t857u-load-budget (exit 0) and t845u-slow-phone-first-content (exit 0) |
| O24-O33, O35 byte pins of harness.css/js, widgets.js, chrome.css/js, amp-chrome.css/js, amp-transit.css, widget-ids.js, layout-runtime.js, vinyl-vault.js outside alt | ACCEPTED | behavior provided by gating checks, all run exit 0: t845u-slow-phone-first-content, t857u-load-budget, t926u-zp-tile-flip (chrome.css/js flip button), t457u-title-amp-world + t470u-title-amp-occluded (amp), t623u-slow-layout-panel (layout-runtime), t473u-app-button-font (tile CSS), t453u/t458u/t475u (vault bar / popup / fullscreen), plus t479u's own mount and registry rows. A silent edit of one of those files that no behavior check can see is RESIDUAL (see below). |

## t495u-bz-seo-ai (proposed; old file kept)
| claim | class | what |
|---|---|---|
| O4 noscript byte-equal | ACCEPTED | brief: :91 dropped, the h1 + bio-fact row asserts the visitor-facing fallback (extra copy inside noscript is not asserted: RESIDUAL-minor) |
| O37 all CSS | (a) | the CSS walk no longer skips `checks/` (plant r2-6) |
| O39 crawl directives | (a) | no `Disallow:` with any path (plant r2-2) |
| O49 layout.json | (a) | desktop and phone must each carry amp, guitar, neon, panel, title, camera, tiles (plant r2-5) |
| O50 404.html | (a) | h1 "Page not found" and a link home (plants r2-3, r2-4) |
| O52 / O53 / O55 / O56 second 114 | (a) | ids unique and exactly one id 114 (plant r2-1) |
| O57 whole-page gzip | (a) | whole index.html gzip < 58d2532 page (106469 / 106257 B) + 2304 (plant r2-7) |
| O33 / O34 / O35 first-paint tags, script/style counts, other index.html edits | ACCEPTED | t857u-load-budget + t845u-slow-phone-first-content (exit 0) gate the first-paint load; hidden-text / vault tags / same-origin / targets-exist rows remain |
| O38 mountVinylVault implementation | ACCEPTED | real-browser mount is asserted by t479u (proposed, plus the old t479u still in place); t495u keeps the Node import/exports row |
| O40-O48 harness/widgets/chrome/amp byte pins | ACCEPTED | same gating checks as above |

## t802u-vv-remove-three (proposed; old file kept)
| claim | class | what |
|---|---|---|
| O3 baseline 114 count | ACCEPTED | no git baseline any more (fingerprint of the 110 + 111 count + 114 record fingerprint replace it); but missing inputs now FAIL (plants r2-5, r2-6) |
| O14 / O18 keeper 114 full-record equality | (a) | sha256 data fingerprint of the whole record 114 (plant r2-1) |
| O34 vault behavior | (a) | each keeper's popup opened in the mounted vault: title, year, cover, and the record's service links (plants r2-3, r2-4) |
| O35 SEO generation must write | (a) | the temp copy starts WITHOUT collection.jsonld, with a stub sitemap and a Collection node of size 0; the generator must recreate all three identical to shipped (plant r2-2) |
| O36-O44 harness / widgets / chrome / amp byte pins | ACCEPTED | same gating checks as above |

## RESIDUAL LESS (what only a byte pin caught; nothing else catches it)
* A purely visual-neutral-but-behavioral edit to harness.css, chrome.css, amp-chrome.css, amp-transit.css, chrome.js, amp-chrome.js, widget-ids.js, layout-runtime.js that none of the gating checks above measure. Because the three proposed checks keep their old byte-pin file in place, nothing is lost today; converting in place would lose this.
* t495u: extra visible copy added inside `<noscript>`; empty extra inline `<style>`/`<script>` blocks.
* t479u: first-paint requests unrelated to the vault (an unrelated extra script/image on the home) are caught only by t857u/t845u budgets, not by an exact multiset.
