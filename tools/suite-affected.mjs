// tools/suite-affected.mjs (t1017u, Blake-approved suite plan Dec 14 2026): which registered checks does a set of changed files affect?
// Pure functions, no I/O (the runner passes in the changed-file list and the parsed checks/affects.json). Used by `node tools/suite.mjs --affected`
// for build rounds, and audited by checks/t1017u-suite-runner.mjs. The default full run never uses it: the full run is the one required before going live.
export function globToRe(g) {
  let re = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*') { if (g[i + 1] === '*') { i++; if (g[i + 1] === '/') { i++; re += '(?:.*/)?'; } else re += '.*'; } else re += '[^/]*'; }
    else if ('.+?^${}()|[]\\'.includes(c)) re += '\\' + c;
    else re += c;
  }
  return new RegExp('^' + re + '$');
}
export const matchAny = (file, globs) => globs.some((g) => globToRe(g).test(file));

// -> { ids: Set of check ids to run, all: bool (every check selected), reasons: Map id -> [files], unmapped: [files], ignored: [files] }
export function selectAffected({ changed, ids, map }) {
  const reasons = new Map(), unmapped = [], ignored = [];
  const add = (id, f) => { if (!reasons.has(id)) reasons.set(id, []); reasons.get(id).push(f); };
  const ignore = map._ignore || [], runner = map._runner || [], checks = map.checks || {};
  let all = false;
  for (const f of changed) {
    const own = /^checks\/([^/]+)\.mjs$/.exec(f);
    if (own && ids.includes(own[1])) { add(own[1], f); continue; }   // the check's own file
    if (matchAny(f, ignore) && !runner.includes(f)) { ignored.push(f); continue; }
    let hit = false;
    for (const id of ids) if (matchAny(f, checks[id] || [])) { add(id, f); hit = true; }
    if (runner.includes(f)) hit = true;   // runner / registry / map files are mapped through the checks' own globs (t1017u-suite-runner)
    if (!hit) { unmapped.push(f); all = true; }
  }
  if (all) for (const id of ids) add(id, '(unmapped change: everything runs)');
  return { ids: new Set(reasons.keys()), all, reasons, unmapped, ignored };
}
