#!/usr/bin/env bash
# plant proof for tools/suite.mjs on a throwaway git repo: red, SKIP, ghost, retired, unregistered, deploy mismatch, no-target
S=$(cd "$(dirname "$0")/../.." && pwd)/tools/suite.mjs; M=/tmp/t963u-mini; rm -rf $M $M-ok $M-bad; mkdir -p $M/checks $M-ok $M-bad; cd $M; git init -q .; git config user.email a@b; git config user.name t
cat > checks/REGISTRY.md <<'R'
| id | what |
|---|---|
| proof-a-good | passes |
| proof-b-red | fails |
| proof-c-skip | prints SKIP exits 0 |
| proof-d-ghost | registered but no file |
| ~~proof-e-old~~ | RETIRED |
R
echo 'console.log("PASS proof-a-good");' > checks/proof-a-good.mjs
echo 'console.log("FAIL x row");console.log("FAIL proof-b-red");process.exit(1);' > checks/proof-b-red.mjs
echo 'console.log("SKIP proof-c-skip (data absent)");process.exit(0);' > checks/proof-c-skip.mjs
echo 'console.log("hi");' > checks/proof-z-unregistered.mjs
echo '<html>one</html>' > index.html; git add -A; git commit -qm mini
echo "## 1. red + SKIP + ghost + retired + unregistered in one repo"; echo "\$ node tools/suite.mjs --tree $M --no-target"; node $S --tree $M --no-target 2>&1 | cut -c1-240; echo "EXIT=${PIPESTATUS[0]}"
git rm -q checks/proof-b-red.mjs checks/proof-c-skip.mjs checks/proof-z-unregistered.mjs; sed -i '/proof-b-red\|proof-c-skip\|proof-d-ghost/d' checks/REGISTRY.md; git add -A; git commit -qm good
cp index.html $M-ok/; cp index.html $M-bad/; echo '<html>TWO</html>' > $M-bad/index.html
cat > /tmp/t963u-srv.mjs <<'J'
import http from 'node:http'; import fs from 'node:fs';
const dir=process.argv[2]; http.createServer((q,r)=>{const p=q.url==='/'?'/index.html':q.url; try{r.end(fs.readFileSync(dir+p));}catch{r.statusCode=404;r.end('no');}}).listen(+process.argv[3]);
J
node /tmp/t963u-srv.mjs $M-ok 41901 & P1=$!; node /tmp/t963u-srv.mjs $M-bad 41902 & P2=$!; sleep 1
echo; echo "## 2. only the good check; target serves the same bytes"; node $S --tree $M --target http://localhost:41901 2>&1 | cut -c1-240; echo "EXIT=${PIPESTATUS[0]}"
echo; echo "## 3. target serves a changed index.html"; node $S --tree $M --target http://localhost:41902 2>&1 | cut -c1-240; echo "EXIT=${PIPESTATUS[0]}"
echo; echo "## 4. no --target and no --no-target"; node $S --tree $M 2>&1 | cut -c1-240; echo "EXIT=${PIPESTATUS[0]}"
kill $P1 $P2 2>/dev/null
