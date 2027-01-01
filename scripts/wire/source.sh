#!/bin/sh
# The message engine and its server have a repository of their own, Ledger-Chat-Wire. This brings the version that this app uses, and no
# other: the commit in scripts/wire/source.txt. Its number is the hash of all that is in it, so nobody can change what it brings.
#
#   scripts/wire/source.sh [folder]       leaves it in wire/, or in that folder
#   scripts/wire/source.sh check          whether the few files that are kept here too are the ones of there, and that commit is in its main
#   scripts/wire/source.sh use <commit>   from now on, that one: writes source.txt and those files
#
# It needs git and nothing else: the image of the app, a server of one's own and GitHub run it. To work on the engine, clone that repository
# beside this one and say where its programs are with WIRE_BIN. wire/ is only a copy, and git does not look at it.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
read -r repo commit < "$here/source.txt"
stop() { echo "scripts/wire/source.sh: $1" >&2; exit 1; }

# What has to be here without the network: a copy is put back with the first, the second goes in the app, and the other two are the two sides
# of the same key.
COPIES='infra/wire/after-restore.sql infra/wire/after-restore.sql
engine/licenses.json scripts/wire/engine-licenses.json
scripts/wire/new-key.mjs scripts/wire/new-key.mjs
engine/crates/wire-server/tests/fixtures/app-token.json test/fixtures/wire/app-token.json'

whole() { case $1 in *[!0-9a-f]* | '') return 1 ;; esac; [ ${#1} -eq 40 ]; }
bring() {
  to=$1
  whole "$commit" || stop "source.txt has to say the whole number of a commit"
  # Its own git, said each time: without it, a folder inside this repository would be this repository.
  [ -e "$to/.git" ] || git init -q "$to"
  there() { git --git-dir="$to/.git" --work-tree="$to" "$@"; }
  if [ "$(there rev-parse -q --verify HEAD 2> /dev/null || true)" != "$commit" ]; then
    there fetch -q --depth 1 "$repo" "$commit" || stop "$repo does not give $commit"
    (cd "$to" && git -c advice.detachedHead=false checkout -q "$commit") || stop "there are changes of yours in $to"
  fi
  [ "$(there rev-parse HEAD)" = "$commit" ] || stop "$to is not at $commit"
  [ -z "$(there status --porcelain)" ] || stop "there are changes of yours in $to. To work on the engine, clone $repo apart"
}

case ${1:-} in
  check)
    bring "$root/wire"
    wrong=0
    while read -r from as; do
      cmp -s "$root/wire/$from" "$root/$as" || { echo "$as is not the one of the engine: scripts/wire/source.sh use $commit" >&2; wrong=1; }
    done <<LIST
$COPIES
LIST
    [ $wrong = 0 ] || exit 1
    git --git-dir="$root/wire/.git" fetch -q "$repo" main
    git --git-dir="$root/wire/.git" merge-base --is-ancestor "$commit" FETCH_HEAD || stop "$commit is not in main of $repo"
    echo "the engine is $commit, which is in its main, and the copies are the same"
    ;;
  use)
    commit=${2:-}
    bring "$root/wire"
    echo "$repo $commit" > "$here/source.txt"
    while read -r from as; do mkdir -p "$(dirname "$root/$as")" && cp "$root/wire/$from" "$root/$as"; done <<LIST
$COPIES
LIST
    echo "the engine is $commit from now on"
    ;;
  *)
    bring "${1:-$root/wire}"
    echo "the engine at $commit is in ${1:-wire/}"
    ;;
esac
