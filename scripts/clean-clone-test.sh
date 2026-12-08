#!/usr/bin/env bash
# Clean-clone test C-01..C-08 (regression plan Rev 1 file 07 §8). Offline: needs no key, no network, no `relate` CLI.
#
# Usage: scripts/clean-clone-test.sh [--worktree] [SOURCE]
#   SOURCE      git URL or path to clone (default: this repository).
#   --worktree  C-01 variant for a working tree with uncommitted work: copy the files git would track
#               (tracked + untracked, minus ignored) instead of `git clone`. Never copies .env.
# Environment: CLEAN_CLONE_KEEP=1 keeps the temp directory. Exit 0 only if every step passes.
set -u -o pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MODE=clone
SOURCE=""
for arg in "$@"; do
  case "$arg" in
    --worktree) MODE=worktree ;;
    *) SOURCE="$arg" ;;
  esac
done
SOURCE="${SOURCE:-$HERE}"

WORK="$(mktemp -d "${TMPDIR:-/tmp}/fault-line-clean-clone.XXXXXX")"
DEST="$WORK/clone"
SERVER_PID=""
FAILED=0

cleanup() {
  if [ -n "$SERVER_PID" ] && kill -0 "$SERVER_PID" 2>/dev/null; then kill "$SERVER_PID" 2>/dev/null; fi
  if [ "${CLEAN_CLONE_KEEP:-0}" != "1" ]; then rm -rf "$WORK"; fi
}
trap cleanup EXIT

pass() { echo "PASS $1  $2"; }
fail() { echo "FAIL $1  $2"; FAILED=1; }
die() { fail "$1" "$2"; echo "clean-clone: FAILED"; exit 1; }

# Never let a key, a test runner's NODE_OPTIONS hooks or FORCE_COLOR (which colours console.log output) reach the clone.
unset FORCE_COLOR NODE_OPTIONS OPENAI_API_KEY FAULTLINE_STORE FAULTLINE_HOST FAULTLINE_MAX_USD_PER_INVESTIGATION

# --- C-01 clone -----------------------------------------------------------------------------------------------
if [ "$MODE" = worktree ]; then
  mkdir -p "$DEST"
  (cd "$SOURCE" && git ls-files -z -co --exclude-standard | tar --null -T - -c --ignore-failed-read 2>/dev/null) | tar -x -C "$DEST" \
    || die C-01 "worktree copy failed"
  [ ! -e "$DEST/.env" ] || die C-01 ".env was copied"
  pass C-01 "worktree copy of $(basename "$SOURCE")"
else
  git clone --quiet "$SOURCE" "$DEST" >/dev/null 2>&1 || die C-01 "git clone failed: $SOURCE"
  pass C-01 "git clone"
fi
cd "$DEST" || die C-01 "no clone directory"

# --- C-02 npm ci: < 60 s, no prompts ---------------------------------------------------------------------------
T0=$(date +%s)
npm ci --prefer-offline --no-audit --no-fund </dev/null >"$WORK/npm-ci.log" 2>&1 || { tail -20 "$WORK/npm-ci.log"; die C-02 "npm ci failed"; }
ELAPSED=$(( $(date +%s) - T0 ))
if [ "$ELAPSED" -lt 60 ]; then pass C-02 "npm ci ${ELAPSED}s"; else fail C-02 "npm ci took ${ELAPSED}s (limit 60 s)"; fi
if grep -qiE "\? |prompt" "$WORK/npm-ci.log"; then fail C-02 "install prompted"; fi

# --- C-03 npm start: health ok in < 5 s, no relate CLI -----------------------------------------------------------
PORT="$(node -e 'const s=require("net").createServer().listen(0,"127.0.0.1",()=>{process.stdout.write(String(s.address().port));s.close()})')"
BASE="http://127.0.0.1:$PORT"
FAULTLINE_PORT="$PORT" npm start --silent </dev/null >"$WORK/server.log" 2>&1 &
SERVER_PID=$!
T0=$(date +%s%N)
HEALTH=""
for _ in $(seq 1 50); do
  HEALTH="$(curl -sf "$BASE/api/health" 2>/dev/null)" && break
  sleep 0.1
done
MS=$(( ($(date +%s%N) - T0) / 1000000 ))
if [ -n "$HEALTH" ] && [ "$MS" -lt 5000 ]; then pass C-03 "health ok in ${MS} ms"; else tail -20 "$WORK/server.log"; die C-03 "no health within 5 s"; fi
if command -v relate >/dev/null 2>&1; then echo "note: a relate CLI is on PATH but is not used by the app"; fi

# Small JSON helper: node -e with the response on stdin; prints "ok" or a reason.
json_check() { node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{const v=JSON.parse(s);const r=($1);console.log(r===true?'ok':'bad: '+JSON.stringify(r))}catch(e){console.log('bad: '+e.message)}})"; }
sha_of() { sha256sum "$1" | cut -d' ' -f1; }

# --- C-04 store: fingerprint ok, hash = data/STORE.md --------------------------------------------------------------
STORE_HASH_BEFORE="$(sha_of data/faultline.rl)"
DOC_HASH="$(grep -o 'packaged_sha256 | `[0-9a-f]\{64\}`' data/STORE.md | grep -o '[0-9a-f]\{64\}')"
HEALTH_HASH="$(printf '%s' "$HEALTH" | node -pe 'JSON.parse(require("fs").readFileSync(0)).store.sha256')"
if [ "$HEALTH_HASH" = "$DOC_HASH" ] && [ "$STORE_HASH_BEFORE" = "$DOC_HASH" ] && node scripts/verify-store.mjs >/dev/null 2>&1; then
  pass C-04 "store hash $DOC_HASH, counts verified"
else
  fail C-04 "store hash mismatch (health $HEALTH_HASH, file $STORE_HASH_BEFORE, doc $DOC_HASH)"
fi

# Start a Guided investigation, wait for its terminal event, print its id.
run_guided() {
  local id
  id="$(curl -sf -X POST -H 'content-type: application/json' -d "{\"mode\":\"guided\",\"guidedId\":\"$1\"}" "$BASE/api/investigations" | node -pe 'JSON.parse(require("fs").readFileSync(0)).id')" || return 1
  curl -sf --max-time 10 "$BASE/api/investigations/$id/events" >"$WORK/$1.sse" || return 1
  echo "$id"
}
panel_of() { # prints the panels JSON of the last panel event in an SSE capture
  node -e 'const t=require("fs").readFileSync(process.argv[1],"utf8");const m=[...t.matchAll(/^event: panel\ndata: (.*)$/gm)].pop();console.log(m?JSON.stringify(JSON.parse(m[1]).panels):"{}")' "$1"
}

# --- C-05 Guided G1 via the API: Fenwal 794519020 from the real graph --------------------------------------------------
G1_ID="$(run_guided G1)" || die C-05 "G1 did not run"
R="$(panel_of "$WORK/G1.sse" | json_check "v.parties.some(p=>p.duns==='794519020')")"
if [ "$R" = ok ] && grep -q '^event: done' "$WORK/G1.sse"; then pass C-05 "Fenwal 794519020 found"; else fail C-05 "$R"; fi

# --- C-06 Evidence graph: 4 paths, 11 nodes / 13 edges ---------------------------------------------------------------
R="$(curl -sf "$BASE/api/investigations/$G1_ID/graph" | json_check "v.paths.length===4&&v.nodes.length===11&&v.edges.length===13||[v.paths.length,v.nodes.length,v.edges.length]")"
if [ "$R" = ok ]; then pass C-06 "4 paths, 11 nodes, 13 edges"; else fail C-06 "$R"; fi

# --- C-07 Site exclusion: 35 / 57 (35 with no other site, 57 with another) ----------------------------------------------
run_guided G3 >/dev/null || die C-07 "G3 did not run"
R="$(panel_of "$WORK/G3.sse" | json_check "(s=>s.noOther===35&&s.other+s.mixed===57||s)(v.exclusionSummary)")"
if [ "$R" = ok ]; then pass C-07 "35 / 57"; else fail C-07 "$R"; fi

# --- C-08 Stop: exit 0, hash unchanged ---------------------------------------------------------------------------------
# Signal the node process itself (npm would answer SIGTERM with its own exit code); fall back to npm where /proc is absent.
NODE_PID=""
for p in $(pgrep -f 'register-ts.mjs server/index.ts' 2>/dev/null); do
  if [ "$(readlink "/proc/$p/cwd" 2>/dev/null)" = "$DEST" ]; then NODE_PID="$p"; fi
done
kill -TERM "${NODE_PID:-$SERVER_PID}" 2>/dev/null
wait "$SERVER_PID"; CODE=$?
SERVER_PID=""
if [ "$CODE" -eq 0 ] && [ "$(sha_of data/faultline.rl)" = "$STORE_HASH_BEFORE" ]; then pass C-08 "exit 0, store hash unchanged"; else fail C-08 "exit $CODE or hash changed"; fi

if [ "$FAILED" -eq 0 ]; then echo "clean-clone: OK (C-01..C-08)"; exit 0; fi
echo "clean-clone: FAILED"; exit 1
