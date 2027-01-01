#!/bin/bash
# npm run blind:real [days] [folder] [mode of the second half: asks | one]   64 phones and 4 servers as real programmes, and the network between them (Linux, root)
# 14 days take 34 minutes. Then: python3 scripts/blind/real/analyze.py <folder>   (numpy and scipy)
set -e
D=${1:-14}; O=${2:-/tmp/blind-real}; M=${3:-asks}; H=$(cd "$(dirname "$0")" && pwd); cd "$H/../../.."
rm -rf "$O"; mkdir -p "$O/1" "$O/2"; echo "one $M" > "$O/modes"
# Who talks to whom is drawn, so that it says nothing about the order in which the programmes start.
python3 -c "import random,json;q=random.sample(range(32),32);print(json.dumps(q))" > "$O/pairs.json"
T=($(python3 -c "import json;q=json.load(open('$O/pairs.json'));print(*[q[q.index(i)^1] for i in range(32)])"))
pack() { npx esbuild "$1" --bundle --platform=node --format=esm --alias:@=. --outfile="$O/$2" --log-level=error --banner:js="import{createRequire}from'node:module';const require=createRequire(import.meta.url);"; }
pack scripts/blind/real/phone.ts phone.mjs; pack scripts/blind/server.ts server.mjs
S=$(python3 -c "import time;print((int(time.time())+25)//2*2*1000)"); E=$(python3 -c "print($S/1000+$D*144+2)")
python3 "$H/capture.py" "$O/net.txt" "$E" & P=$!
K=$(head -c 24 /dev/urandom | base64); PIDS=""
for b in 8790 8890; do
  BLIND_ROLE=second BLIND_BITS=8 BLIND_SYNC_KEY=$K PORT=$((b+1)) node "$O/server.mjs" & PIDS="$PIDS $!"
  BLIND_ROLE=lead BLIND_BITS=8 BLIND_SYNC_KEY=$K BLIND_SECOND_URL=http://127.0.0.1:$((b+1)) PORT=$b node "$O/server.mjs" & PIDS="$PIDS $!"
done; sleep 2
for i in $(seq 0 31); do
  node --max-old-space-size=64 "$O/phone.mjs" "$i" 1 one "$O/1" "$S" "$D" "${T[i]}" & node --max-old-space-size=64 "$O/phone.mjs" "$i" 2 "$M" "$O/2" "$S" "$D" "${T[i]}" &
done
wait $P; sleep 3; kill $PIDS
