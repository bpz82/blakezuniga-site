// t1003u (Blake, Dec 13 2026 8:24 PM ET: "Updated. Have Claude remove them."): the Precious Memories
// slideshow list (photo-tv/photos.json) no longer has the 38 photos Blake cut in the layout editor.
// Node, no browser. Run from anywhere: node checks/t1003u-photo-cuts.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(fs.readFileSync(path.join(root, "photo-tv/photos.json"), "utf8"));

// the 38 photos Blake cut that were still on f141b2f
const REMOVED = ["2g0a5683","bz6114005555-r1-e020","cole-acoustic","cole-acoustic-2","cole-at-bear-bellys-3","cole-calluses","cole-guit-10","cole-guit-3","cole-guit-4","cole-guit-5","cole-guit-6","cole-guit-7","cole-guit-8","cole-guit-9","cole-martin","cole-restring-at-icecream-shop-gig","cole-ryu","cole-silhouette-1","cole-trail-stand-4","cole-triple-guits","cole-triple-guits-2","cole-triple-guits-3","cole-wet-hair","dscn0062","dscn0070","fair-gig-3","fair-gig-4","iconic-cole-1","iconic-cole-10","iconic-cole-7","iconic-fair-gig-1","iconic-fair-gig-2","img-6325","mwf-cole-on-tractor-by-trailer-1","mwf-cole-with-cattle","thomas-40f900","thomas-57c133","thomas-and-cole-by-truck-2"];
// the 123 kept ids, in the same relative order as on f141b2f
const KEPT = ["2g0a5608","2g0a5636","blake-8376b-00","2g0a5763","2g0a5782","acoustic-cb","adams-rd-my-room","amp-1","blake-8376b-01","amp-2-30b20f","amp-2-856655","amp-3-a7addb","amp-3-b96ee3","amp-4","blake-8376b-05","back","band-c","bdh-1","bdh-2","bdh-3","bdh-neck","blake-8376b-06","bdh-tuners","black-girl-at-icream-shop-gig","blake-and-cole-flooring-gig-2","blake-edwina","blake-8376b-08","blake-model-cribstone","blake-silhouette","blake-stand-on-rock-5","blake-trail-5","boothebay-blake-by-fence-looking-at-cam","blake-8376b-09","bz-uglee","bz6113005556-r1-025-11","bz6113005556-r1-043-20","bz6114005555-r1-e010","blake-8376b-11","bz6114005555-r1-e023","bz7246183839-r1-023-10","campfire-chronicals-night-to-rember-4","blake-8376b-13","cb-big-rock-2","cb-cribstone-3","blake-8376b-14","cb-guitars-in-case","cb-icon-silhouette-1","cb-icon-silhouette-2","cb-in-hay-smc-iconic","cb-orrs-cole-top-stand-1","blake-8376b-15","closeup-amps-with-edwina","cole-and-thomas-yarmouth-gig","cole-at-bday-gig-9-baloon-in-air-2","blake-8376b-16","cole-edwina","cole-gugit-8","cole-guit-1","blake-8376b-17","blake-8376b-18","blake-8376b-20","coleclear","blake-8376b-21","confetti-surpise-1","ct-yarmouth-gig-iconic-cole-1","ct-yarmouth-gig-iconic-cole-2","ct-yarmouth-gig-mic-stand-view","ct-yarmouth-gig-peoples-view-of-cole-2","curl-tapes-hat-6","blake-8376b-22","blake-8376b-23","blake-8376b-27","duo-acoustics","duo-acoustics-2","duo-acoustics-3","blake-8376b-28","duo-acoustics-4","ediwnas-with-jonny-1","edwinas-w3a-jonny-2","f87a7985","f87a8451","f87a8565","blake-8376b-29","farmers-market-gig-1","flooring-gig-6","folliag-with-stage","fostex-1","blake-8376b-30","fostex2","blake-8376b-34","guits-1","blake-8376b-36","blake-57308a4d","iconic-stand-up-jonny-1","blake-6fc4d0b8","img-5918","img-6327","blake-img-2299","img-6328","ir2a9046","blake-img-2302","maine-local-living-bros-5","mg-9173","mic-cases","blake-img-2306","mic-triple","myrtle","red-guin-1","red-guin-2","blake-img-2307","red-guin-3","sag-1","sagg-ris-1","ssl2","the-curl-tapes-newspaper-2","blake-img-2308","blake-img-6878","trio-bros-1","vert-red-and-white-guits","blake-img-6882","vert-red-and-white-guits-v","white-guin-1","white-guin-3"];
// f141b2f featured list (29) minus the 4 removed featured ids (2g0a5683, cole-martin, cole-ryu, thomas-57c133), same order
const FEATURED = ["2g0a5608","2g0a5636","acoustic-cb","back","bz-uglee","coleclear","blake-8376b-16","f87a8451","f87a7985","f87a8565","ct-yarmouth-gig-iconic-cole-1","ct-yarmouth-gig-iconic-cole-2","ct-yarmouth-gig-mic-stand-view","ct-yarmouth-gig-peoples-view-of-cole-2","ediwnas-with-jonny-1","img-5918","red-guin-3","red-guin-1","blake-img-2307","sagg-ris-1","trio-bros-1","blake-img-6882","ir2a9046","maine-local-living-bros-5","vert-red-and-white-guits"];

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL " + m); } else console.log("ok   " + m); };
const ids = data.photos.map((x) => x.id);
const paths = new Set(data.photos.flatMap((x) => [x.tv, x.full]));

ok(REMOVED.length === 38 && KEPT.length === 123 && FEATURED.length === 25, "expected lists are 38 removed / 123 kept / 25 featured");
const stillIn = REMOVED.filter((r) => ids.includes(r));
ok(stillIn.length === 0, "none of the 38 removed ids in photos" + (stillIn.length ? " (still: " + stillIn.join(",") + ")" : ""));
const stillFeat = REMOVED.filter((r) => data.featured.includes(r));
ok(stillFeat.length === 0, "none of the removed ids in featured" + (stillFeat.length ? " (still: " + stillFeat.join(",") + ")" : ""));
const stillPath = REMOVED.filter((r) => paths.has("photo-tv/photos/tv/" + r + ".webp") || paths.has("photo-tv/photos/full/" + r + ".webp"));
ok(stillPath.length === 0, "none of the removed tv/full paths referenced" + (stillPath.length ? " (still: " + stillPath.join(",") + ")" : ""));
ok(KEPT.every((k) => ids.filter((i) => i === k).length === 1), "every kept id present exactly once");
ok(ids.length === KEPT.length && ids.every((v, i) => v === KEPT[i]), "photos are exactly the kept ids in the f141b2f relative order");
ok(data.count === ids.length && ids.length === 123, "count field (" + data.count + ") = photos length (" + ids.length + ") = 123");
ok(JSON.stringify(data.featured) === JSON.stringify(FEATURED), "featured = f141b2f featured minus the 4 removed, same order (" + data.featured.length + ")");
ok(data.featured.every((f) => ids.includes(f)), "every featured id exists in photos");
console.log(fails ? "FAILED: " + fails : "PASS");
process.exit(fails ? 1 : 0);
