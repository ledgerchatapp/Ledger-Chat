#!/usr/bin/env bash
# The whole server in one container (selfhost/one/run.mjs), used and mistreated: each of its parts dies, one hangs, and then its machine is lost and
# another one goes on from the copies. HOST has to lead to this machine.
#   HOST=chat.example.test test/selfhost/one.sh <image> [folder of the two people]
set -euo pipefail
image=$1 people=${2:-}; : "${HOST:?}"; at=https://$HOST; box=ledger-chat-trial vault=ledger-chat-trial-vault
here=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
well() { [[ $(curl -sk --noproxy "$HOST" -m 3 "$at/api/health") == *'"ok":true'* ]]; }
soon() { local i; for i in $(seq 1 "$1"); do well && { echo "ok   $2 (${i} s at most)"; return; }; sleep 1; done; echo "FAIL $2"; docker logs --tail 80 $box; exit 1; }
is() { if [ "$1" = "$2" ]; then echo "ok   $3"; else echo "FAIL $3: «$1» and not «$2»"; docker logs --tail 60 $box 2>&1 | sed 's/#invite=.*/#invite=…/' || true; exit 1; fi; }
start() { docker run -d --name $box --restart unless-stopped -p 80:80 -p 443:443 -p 3478:3478 -p 3478:3478/udp -v $box:/data -v $vault:/vault -e VAULT=/vault -e DOMAIN="$HOST" -e MODE=lan -e OPERATOR='A trial' -e CONTACT=trial@example.test "$@" "$image" >/dev/null; }
# Each of these reads to the end: one that leaves early cuts the program before it, and with pipefail that is a failure.
of() { docker top $box -eo pid,args | awk -v p="$1" 'index($0, p) && !/ sh -c/ && !n++ { print $1 }'; }
gone() { docker rm -f $box >/dev/null 2>&1 || true; docker volume rm $box >/dev/null 2>&1 || true; }
gone; docker volume rm $vault >/dev/null 2>&1 || true; trap 'gone; docker volume rm $vault >/dev/null 2>&1 || true' EXIT

start; soon 120 'from nothing, it answers'
for _ in $(seq 1 30); do docker logs $box 2>&1 | grep -o 'ready in [0-9.]* s' && break; sleep 1; done
# It is made once everything answers.
for _ in $(seq 1 30); do links=$(docker logs $box 2>&1 | grep -c 'invite=' || true); [ "$links" = 0 ] || break; sleep 1; done
is "$links" 1 'it says the link of the first account, once'
if [ -n "$people" ]; then
  link() { docker exec $box ledgerchat invite | awk 'match($0, /https:[^ ]*/) && !n++ { print substr($0, RSTART, RLENGTH) }'; }
  node "$here/scripts/selfhost/two-people.mjs" "$at" "$(link)" "$(link)" "$people"
fi
sudo=$([ "$(id -u)" = 0 ] || echo sudo)
for p in wire-server next-server 'caddy run' redis-server 'postgres -D' /relay/src /relay/sfu/ mediasoup-worker turnserver; do
  # The one that carries the sound of the group calls comes a moment after the server that starts it, which has just been killed.
  for i in $(seq 1 100); do pid=$(of "$p"); [ -z "$pid" ] && [ "$p" = next-server ] && pid=$(of server.js); [ -n "$pid" ] && break; sleep 0.1; done
  is "${pid:+there}" there "$p is running"
  $sudo kill -9 "$pid"; for i in $(seq 1 100); do new=$(of "$p"); [ -z "$new" ] && [ "$p" = next-server ] && new=$(of server.js); [ -n "$new" ] && [ "$new" != "$pid" ] && break; sleep 0.1; done
  [ -n "$new" ] && [ "$new" != "$pid" ]; soon 40 "$p dies, and there is another"
done
declare -A was_pid; hang=(wire-server redis-server 'caddy run' turnserver)
for p in "${hang[@]}"; do for _ in $(seq 1 60); do was_pid[$p]=$(of "$p"); [ -n "${was_pid[$p]}" ] && break; sleep 1; done; $sudo kill -STOP "${was_pid[$p]}"; done; begun=$SECONDS
for p in "${hang[@]}"; do for _ in $(seq 1 170); do new=$(of "$p"); [ -n "$new" ] && [ "$new" != "${was_pid[$p]}" ] && break; sleep 1; done
  is "$([ "$new" != "${was_pid[$p]}" ] && echo another)" another "$p hangs, and is changed for another ($((SECONDS - begun)) s)"; done; soon 40 'and all is well'
is "$(docker inspect -f '{{.RestartCount}}' $box)" 0 'and the container never had to start again'

docker exec $box sh -c 'mkdir -p /data/files/chat-attachments && head -c 60000000 /dev/urandom > /data/files/chat-attachments/trial'
one=$(docker exec $box ledgerchat backup); echo "$one"; is "$([[ $one == *'same disk'* ]] && echo same || echo apart)" apart 'the copy goes where it was told'; again=$(docker exec $box ledgerchat backup); echo "$again"
is "$(echo "$again" | sed -E 's/.* ([0-9.]+) MB of them new.*/\1/' | awk '{ print ($1 < 5) }')" 1 'a second copy keeps only what changed'
docker exec $box ledgerchat copies | tail -1
was=$(docker exec $box ledgerchat members | sort) sum=$(docker exec $box sha256sum /data/files/chat-attachments/trial | cut -d' ' -f1) key=$(docker exec $box sed -n "s/^VAULT_KEY='\(.*\)'$/\1/p" /data/state/.env)
# The machine is lost, with its disk. What is left are the copies and their key.
gone; start -e RESTORE=latest -e VAULT_KEY="$key"; soon 120 'another machine goes on from the copies'
is "$(docker exec $box ledgerchat members | sort)" "$was" 'with the same people'
is "$(docker exec $box sha256sum /data/files/chat-attachments/trial | cut -d' ' -f1)" "$sum" 'and their files'
gone; start -e RESTORE=latest -e VAULT_KEY=another; sleep 12; is "$(well && echo in || echo out)" out 'with another key nothing opens'
begun=$(date +%s); gone; start; soon 120 'one that is new'; docker stop -t 30 $box >/dev/null; is "$(docker inspect -f '{{.State.ExitCode}}' $box)" 0 'told to stop, it stops in order'
echo "all of it; the last one in $(($(date +%s) - begun)) s"
