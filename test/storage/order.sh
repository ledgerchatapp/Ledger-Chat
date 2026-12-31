#!/usr/bin/env bash
# scripts/soberania/mudar-almacen.ts as the operator runs it, between two real stores: it counts, it copies, and it says no when it has to.
#   test/storage/order.sh /path/to/s3s-fs
set -euo pipefail
S3S=$1; dir=$(mktemp -d); mkdir -p "$dir/old/files/avatars" "$dir/old/files/chat-attachments" "$dir/new/files"
for i in $(seq 1 25); do head -c $((i * 1000)) /dev/urandom > "$dir/old/files/chat-attachments/$(printf '%032x' "$i")"; done
head -c 5000 /dev/urandom > "$dir/old/files/avatars/$(printf '%032x' 1)"
"$S3S" --host 127.0.0.1 --port 8024 --access-key a --secret-key secret-one "$dir/old" >/dev/null 2>&1 & "$S3S" --host 127.0.0.1 --port 8025 --access-key b --secret-key secret-two "$dir/new" >/dev/null 2>&1 &
trap 'kill $(jobs -p) 2>/dev/null; rm -rf "$dir"' EXIT
for port in 8024 8025; do for _ in $(seq 50); do (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null && break; sleep 0.2; done; done
export R2_STORE_ENDPOINT=http://127.0.0.1:8025 R2_STORE_REGION=us-east-1 R2_BUCKET_NAME=files R2_ACCESS_KEY_ID=b R2_SECRET_ACCESS_KEY=secret-two
here=$PWD; order() { (cd "$dir" && "$here/node_modules/.bin/tsx" "$here/scripts/soberania/mudar-almacen.ts" "$@" 2>&1 | tee -a "$dir/all"; exit "${PIPESTATUS[0]}"); }
if order >"$dir/said" 2>&1; then echo 'It went on without an old store'; exit 1; fi; grep -q 'R2_OLD_' "$dir/said"
export R2_OLD_STORE_ENDPOINT=http://127.0.0.1:8024 R2_OLD_STORE_REGION=us-east-1 R2_OLD_BUCKET_NAME=files R2_OLD_ACCESS_KEY_ID=a R2_OLD_SECRET_ACCESS_KEY=secret-one
order | tee "$dir/said"; grep -q 'No se ha copiado nada' "$dir/said"; [ -z "$(find "$dir/new/files" -type f -name '0*')" ]
order --move | tee "$dir/said"; grep -q 'Los 26 archivos del antiguo están en el nuevo' "$dir/said"
for f in "$dir"/old/files/*/0*; do cmp "$f" "$dir/new/files/${f#"$dir/old/files/"}"; done
order --move | tee "$dir/said"; grep -q ' 0 copiados' "$dir/said"
if grep -E 'secret-(one|two)' "$dir"/all; then echo 'It showed a key'; exit 1; fi
if R2_OLD_STORE_ENDPOINT=http://127.0.0.1:8025/ R2_OLD_ACCESS_KEY_ID=b R2_OLD_SECRET_ACCESS_KEY=secret-two order --move >"$dir/said" 2>&1; then echo 'It took a store for another one'; exit 1; fi; grep -q 'son el mismo' "$dir/said"
rm "$dir"/old/files/*/0*
if order --move >"$dir/said" 2>&1; then echo 'It said that all was well with nothing to move'; exit 1; fi; grep -q 'no tiene ningún archivo' "$dir/said"
if R2_SECRET_ACCESS_KEY=wrong order --move >"$dir/said" 2>&1; then echo 'It went on with a wrong key'; exit 1; fi
echo 'ok  the order counts, copies, says what it did, and stops when it has to'
