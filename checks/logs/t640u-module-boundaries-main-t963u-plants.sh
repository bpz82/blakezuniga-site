#!/usr/bin/env bash
# plants for the MAIN port of the boundary counter fix; run from the worktree root. Copies to /tmp, never plants in the tree.
R=$(pwd); P=/tmp/t963u-bplant
run(){ node checks/t640u-module-boundaries.mjs $2 >/tmp/t963u-bp.log 2>&1; echo "$1 -> exit $? | $(grep -m1 'VIOLATION\|ENV\|cannot' /tmp/t963u-bp.log | cut -c1-170)"; }
for n in 1 2 3 4 5 6; do rm -rf $P-$n; cp -R $R $P-$n; done
cd $P-1; echo "window.__t963uNewGlobal = 1;" >> shared/device.js; run "P1 new window global (shared/device.js)"
cd $P-2; echo "const L2 = new THREE.TextureLoader();" >> photo-tv/photo-tv.js; run "P2 a second TextureLoader (photo-tv/photo-tv.js)"
cd $P-3; python3 - <<'PY'
import json
a=json.load(open('checks/t640u-allowlist.json')); e=a if isinstance(a,list) else a['entries']
e.append({"file":"zuniga3d.js","pattern":"new THREE\\.Mesh","reason":"plant","ask":"plant","deleteBy":"2027-06-01","count":1}); json.dump(a,open('checks/t640u-allowlist.json','w'),indent=1)
PY
run "P3 a new allowlist row hiding a real hit (list guard vs live tip)"
cd $P-4; python3 - <<'PY'
import json
b=json.load(open('checks/t640u-boundary-baseline.json')); b['counts']['model-scan']['zuniga3d.js']=9; json.dump(b,open('checks/t640u-boundary-baseline.json','w'),indent=1)
PY
run "P4 raised baseline count (KNOWN LIMIT: baseline is not in the live tip yet; closes when LIVE_TIP moves)"
cd $P-5; rm -f .git; echo " " >> checks/t640u-allowlist.json; run "P5 export (no git): allowlist edited, sha list not updated" "--no-git"
cd $P-6; rm -f .git; run "P6 export (no git): nothing changed (control)" "--no-git"
cd $R; run "CONTROL real tree (git)"
