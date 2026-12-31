#!/usr/bin/env bash
# ledgerchat.org is lost with its people inside, and is made again on an empty machine with one order (`./ledgerchat bring`, docs/runbooks/mudanza.md).
# A production that does not exist lives first in this same kit, with invented secrets. The names of ledgerchat.org have to lead to this machine:
# it stops if they do not, and never touches the real one.
#   test/selfhost/move.sh <new folder outside of the repository>
set -euo pipefail
work=$1; here=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd); cd "$here"; mkdir -p "$work/people"; kit=selfhost/ledgerchat; export LEDGERCHAT_LANG=en
missed=''; ok() { echo "ok   $*"; }; bad() { echo "FAIL $*"; exit 1; }
for h in ledgerchat.org www.ledgerchat.org relay.ledgerchat.org; do a=$(getent ahostsv4 $h | awk '{ print $1; exit }'); [[ " $(hostname -I) " == *" $a "* ]] || { echo "$h is $a, which is not this machine. Nothing is done."; exit 2; }; done
of() { docker ps -q --filter "name=ledgerchat-$1-" | head -1; }
status() { curl -sk --noproxy '*' -m 20 -o /dev/null -w '%{http_code}' "$@"; }
from_country() { docker exec "$(of app)" curl -s -m 20 -o /dev/null -w '%{http_code}' -H "X-Forwarded-For: $1" "${@:3}" "http://127.0.0.1:8080$2"; }

# ---- A production, with invented secrets ----------------------------------------------------------------------------------------------
node test/selfhost/invented-production.mjs "$work/open"
begun=$SECONDS; $kit bring "$work/open" --empty --mode lan --yes | tail -5; ok "a production that does not exist is up, in $((SECONDS - begun)) s"

# ---- What only this profile has ---------------------------------------------------------------------------------------------------------
[ "$(status https://ledgerchat.org/)" = 200 ] && ok 'the front page opens'; [ "$(status https://relay.ledgerchat.org/health)" = 200 ] && ok 'the relay has its own name' || bad 'the relay has no name'
curl -sk "https://ledgerchat.org/" -D "$work/head" -o /dev/null; grep -qi 'strict-transport-security:.*includeSubDomains' "$work/head" && ok 'the rules are the ones of the app' || bad "$(cat "$work/head")"
# By the table of our own, and over what the visitor writes. The addresses are of public services that have been where they are for decades.
for x in '77.88.8.8 RU 451' '8.8.8.8 US 451' '150.214.5.83 ES 200' '193.226.51.6 RO 200'; do read -r ip cc want <<< "$x"; [ "$(from_country "$ip" /connect -H 'CF-IPCountry: FR')" = "$want" ] && ok "from $cc, $want" || bad "from $cc ($ip): $(from_country "$ip" /connect), and not $want. The table says $(node selfhost/site/countries.cjs say selfhost/state/countries/countries.bin "$ip")"; done
[ "$(status https://ledgerchat.org/connect -H 'CF-IPCountry: RU' -H 'X-Forwarded-For: 77.88.8.8')" = 200 ] && ok 'nobody says from where they come: the door does' || bad 'a visitor can say where from'

# ---- People ---------------------------------------------------------------------------------------------------------------------------
node scripts/selfhost/move-people.mjs "$work/people" > "$work/people.txt" 2>&1 & people=$!
said() { for _ in $(seq 1 900); do [ -e "$work/people/$1" ] && return; kill -0 $people 2>/dev/null || { cat "$work/people.txt"; bad 'the people left'; }; sleep 1; done; bad "nobody said $1"; }
said ready
# What there would be of Railway: a database of its own that answers from outside, with what only its superuser put there, the one of the messages, and the files.
docker run -d --name railway -e POSTGRES_PASSWORD=pw -e POSTGRES_DB=railway -p 5544:5432 postgres:16-alpine -c shared_preload_libraries=pg_stat_statements >/dev/null
for _ in $(seq 1 60); do docker exec railway pg_isready -q -U postgres -d railway && sleep 2 && docker exec railway psql -qU postgres -d railway -c 'CREATE EXTENSION IF NOT EXISTS pg_stat_statements' && break; sleep 1; done
docker exec "$(of postgres)" pg_dump -U postgres --no-owner --no-acl app | grep -v '^SET transaction_timeout' | docker exec -i railway psql -qX -v ON_ERROR_STOP=1 -U postgres -d railway >/dev/null
docker exec "$(of postgres)" pg_dump -U postgres -Fc --no-owner --no-acl wire > "$work/wire.dump"
mkdir "$work/files"; docker cp -q "$(of app):/app/.data/." "$work/files/"
own=$(getent ahostsv4 ledgerchat.org | awk '{ print $1; exit }'); python3 - "$work/open/Postgres.json" "postgresql://postgres:pw@$own:5544/railway" <<'P'
import json,sys; p=sys.argv[1]; d=json.load(open(p)); d['DATABASE_PUBLIC_URL']=sys.argv[2]; json.dump(d,open(p,'w'))
q=p.replace('Postgres','humanity-ledger'); a=json.load(open(q)); a['DATABASE_URL_UNPOOLED']='postgresql://postgres:pw@postgres.railway.internal:5432/railway'; json.dump(a,open(q,'w'))
P
touch "$work/people/copied"; said after
count() { docker exec "$(of postgres)" psql -XAtqU postgres -d app -c 'SELECT (SELECT count(*) FROM "User") || $$ $$ || (SELECT count(*) FROM "Community") || $$ $$ || (SELECT count(*) FROM _prisma_migrations)'; }; before=$(count)

# ---- It is lost, whole: the containers, the data, the secrets, the images and what was built --------------------------------------------
$kit uninstall --delete-data --yes >/dev/null; rm -rf selfhost/state; docker images -q 'ledgerchat-selfhost/*' | sort -u | xargs -r docker rmi -f >/dev/null; docker builder prune -af >/dev/null 2>&1 || true
[ -z "$(docker volume ls -q --filter name=ledgerchat_)$(docker ps -q --filter name=ledgerchat-)" ] && ok 'nothing is left of it'

# ---- And back, with one order -------------------------------------------------------------------------------------------------------------
begun=$SECONDS; $kit bring "$work/open" --wire "$work/wire.dump" --files "$work/files" --mode lan --yes | tail -8; took=$((SECONDS - begun))
[ $took -lt 3600 ] && ok "ledgerchat.org is back on an empty machine in $((took / 60)) min $((took % 60)) s, with what was in its database read where it was" || bad "it took $took s"
[ "$(count)" = "$before" ] && ok "accounts, communities and changes of the tables: $before" || bad "before $before, and now $(count)"
[ -z "$(find selfhost/state -maxdepth 1 -name 'bring.*')" ] && ok 'the open folder was not left there' || bad 'the open folder is still there'
touch "$work/people/moved"; code=0; wait $people || code=$?; cat "$work/people.txt"; [ $code = 0 ] || { echo 'FAIL the people. The rest is looked at all the same'; missed=1; }

# ---- What Railway's screen of variables was for ---------------------------------------------------------------------------------------------
echo 'RU,ES' | $kit set GEOBLOCK_RESTRICTED_COUNTRIES | tail -1; [ "$(from_country 150.214.5.83 /connect)$(from_country 8.8.8.8 /connect)" = 451200 ] && ok 'the operator changes the list of countries, and the app hears it' || bad 'the app did not hear it'
$kit unset GEOBLOCK_RESTRICTED_COUNTRIES | tail -1; [ "$(from_country 150.214.5.83 /connect)$(from_country 8.8.8.8 /connect)" = 200451 ] && ok 'and back' || bad 'it did not go back'

# ---- From here on it is one more server of the kit: its own copies, which bring everything back ----------------------------------------------
copy=$($kit backup --quiet); $kit backup --check | tail -1; cp selfhost/state/backup.key "$work/key"; cp "$copy" "$work/copy.ledgerchat"
$kit uninstall --delete-data --yes >/dev/null; rm -rf selfhost/state
begun=$SECONDS; LEDGERCHAT_BACKUP_KEY=$work/key $kit restore "$work/copy.ledgerchat" --yes | tail -2; [ "$(count)" = "$before" ] && ok "and from its own copy, in $((SECONDS - begun)) s, with the images already made" || bad 'the copy does not have it all'

# ---- The machine breaks while people write: how much is lost, with a small copy each few minutes and somebody who takes them away --------------
db() { docker exec -i "$(of postgres)" psql -XAtqU postgres -d app -v ON_ERROR_STOP=1 "$@"; }
mkdir "$work/away"; printf '#!/bin/sh\ncp "$1" "%s/"\n' "$work/away" > selfhost/state/after-copy; chmod +x selfhost/state/after-copy
echo 'SET ROLE app; CREATE TABLE cut (at timestamptz DEFAULT clock_timestamp())' | db; $kit backup --quiet >/dev/null
docker exec "$(of app)" sh -c 'mkdir -p /app/.data/later/deep && head -c 3000000 /dev/urandom > /app/.data/later/deep/file'; print=$(docker exec "$(of app)" sha256sum /app/.data/later/deep/file)
pg=$(of postgres); (while docker exec "$pg" psql -XAtqU postgres -d app -c 'INSERT INTO cut DEFAULT VALUES' >/dev/null 2>&1; do sleep 0.2; done) & writer=$!
sleep 15; t0=$(date +%s%N); $kit backup --short --quiet >/dev/null; t1=$(date +%s%N); sleep 20; $kit backup --short --quiet >/dev/null; last=$(date +%s); sleep 25
cut=$(date +%s); docker ps -q --filter name=ledgerchat- | xargs docker kill >/dev/null; wait $writer || true
$kit uninstall --delete-data --yes >/dev/null; rm -rf selfhost/state; short=$(find "$work/away" -name '*.short.*' | sort | tail -1)
[ -n "$short" ] && ok "a small copy takes $(((t1 - t0) / 1000000)) ms and $(du -h "$short" | cut -f1); the whole one, $(du -h "$(find "$work/away" ! -name '*.short.*' -type f | sort | tail -1)" | cut -f1)" || bad 'there is no small copy'
LEDGERCHAT_BACKUP_KEY=$work/key $kit restore "$short" --yes | tail -1; kept=$(db -c 'SELECT floor(extract(epoch FROM max(at))) FROM cut')
[ "$((cut - kept))" -le "$((cut - last + 20))" ] && [ "$kept" -gt 0 ] && ok "written until the cut: the last thing that comes back is of $((cut - kept)) s before, and the last small copy ended $((cut - last)) s before" || bad "what comes back is of $((cut - kept)) s before the cut"
[ "$(docker exec "$(of app)" sha256sum /app/.data/later/deep/file)" = "$print" ] && docker exec "$(of app)" sh -c 'echo x > /app/.data/later/another && echo x > /app/.data/later/deep/another' && ok 'a file sent after the whole copy is back, and more can be written beside it' || bad 'the new file did not come back as it was'
[ "$(count)" = "$before" ] && ok 'and everybody is there' || bad 'the small copy does not have it all'
[ -z "$missed" ] || bad 'the people did not get to the end: above'
