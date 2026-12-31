#!/usr/bin/env bash
# A docker that is not one, to play what ./ledgerchat decides without building anything (test/unit/selfhost/program.test.ts). It keeps which image has
# which tag in $FAKE/tags, writes what it was asked in $FAKE/log, and answers as if all were well. What is said of the probes is in $FAKE/probes.
t() { echo "$FAKE/tags/$(tr '/:' '__' <<< "$1")"; }
mkdir -p "$FAKE/tags"; echo "$*" | sed -E 's#--project-directory [^ ]* --env-file [^ ]* ##; s#-f [^ ]*\.yml ##g' >> "$FAKE/log"
case $1 in
  tag) [ -f "$(t "$2")" ] || { echo "No such image: $2" >&2; exit 1; }; cp "$(t "$2")" "$(t "$3")" ;;
  rmi) rm "$(t "$2")" ;;
  image) [ "$2" = inspect ] || exit 0; n=$3; [ "$3" != -f ] || n=$5; [ -f "$(t "$n")" ] || exit 1; case "$4" in *org.ledgerchat.of*) cat "$FAKE/of" ;; *org.ledgerchat.args*) cat "$FAKE/args" ;; *image.revision*) [ -f "$FAKE/revision" ] && cat "$FAKE/revision" || cat "$(t "$n")" ;; *) cat "$(t "$n")" ;; esac ;;
  inspect) case $3 in *Status*Health*) echo 'running healthy' ;; *Health*) echo healthy ;; *RestartCount*) echo 0 ;; *) echo same ;; esac ;;
  pull) exit 1 ;;
  volume) [ ! -f "$FAKE/data" ] || echo ledgerchat_postgres-data ;;
  # What reads a database from outside, and what looks whether a copy is whole. With no network inside, it is not a database but a copy.
  # The files of the people: the ones of the whole copy, the ones that came after it, and what is put back.
  run) case "$*" in *'tar -C /v -xf -'*) [[ "$*" != *app-files* ]] || cat >> "$FAKE/files"; [[ "$*" != *'-delete;'* ]] || echo emptied >> "$FAKE/order" ;; *'-cmin -'*) echo "new files $(sed 's/.*-cmin -\([0-9]*\).*/\1/' <<< "$*")" ;; *app-files*'-cf -'*) echo 'all files' ;; *server_version_num*) cat "$FAKE/version" 2>/dev/null || exit 1 ;; *' psql '*) echo '7 2026-12-31 10:00' ;; *pg_dump*) echo "copy of $(sed -n 's/^PGHOST=//p' "$(sed 's/.*--env-file \([^ ]*\).*/\1/' <<< "$*")")" ;; *pg_restore*) grep -q '^copy' || exit 1 ;; esac ;;
  # It remembers what each one was made with, as the labels do.
  build) [ ! -f "$FAKE/no-room" ] || { echo 'no space left' >&2; exit 1; }; n=$(sed 's#.* -t \([^ ]*\).*#\1#' <<< "$*"); echo new > "$(t "$n")"; sed -n 's/.*org.ledgerchat.args=\([0-9a-f]*\).*/\1/p' <<< "$*" > "$FAKE/args"; sed -n 's/.*image.revision=\([^ ]*\).*/\1/p' <<< "$*" > "$FAKE/revision" ;;
  compose) shift; [ "$1" != version ] || { echo 5.8.1; exit 0; }
    # As compose does: a variable asked for with :? that is not there stops everything.
    for v in $(grep -oE '\$\{[A-Z_]+:\?' "$KIT/docker-compose.yml" | tr -d '${:?' | sort -u); do grep -q "^$v='..*'" "$LEDGERCHAT_STATE/.env" || { echo "required variable $v is missing a value" >&2; exit 1; }; done
    while [ $# -gt 0 ]; do case $1 in --project-directory | --env-file | -f | --profile) shift 2 ;; *) break ;; esac; done
    case "$*" in *'count(*), coalesce'*) cat "$FAKE/came" 2>/dev/null || echo '7 2026-12-31 10:00' ;; *'pg_restore -l /tmp/dump'*) [ ! -f "$FAKE/half" ] || exit 1; cat > "$FAKE/restored" ;; ps*sfu) [ ! -f "$(t ledgerchat-selfhost/sfu:current)" ] || echo id1 ;; ps*) echo id1 ;; config*) echo 'x same' ;; *api/health*) echo '{"ok":true}' ;;
      *probe.mjs*) part=$(sed 's/.*probe.mjs \([a-z]*\).*/\1/' <<< "$*"); why=$(sed -n "s/^$(cat "$(t ledgerchat-selfhost/app:current)") $part: //p" "$FAKE/probes" 2>/dev/null); [ -z "$why" ] || { echo "$why" >&2; exit 1; } ;; esac ;;
esac
