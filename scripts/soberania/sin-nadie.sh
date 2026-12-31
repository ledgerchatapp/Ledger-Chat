#!/usr/bin/env bash
# The day with nobody: what the servers of Ledger Chat try to ask of the outside, with the way out shut. For a machine that is
# thrown away afterwards (.github/workflows/selfhost.yml): it changes its firewall, and wants sudo.
#
#   scripts/soberania/sin-nadie.sh shut            no container can begin anything towards the outside. What comes in still does
#   scripts/soberania/sin-nadie.sh said <service>  who tried, and fails if anybody did. <service> is one of the project ledgerchat, which
#                                                  is then made to try: if that is not seen, the count of before was worth nothing
#   scripts/soberania/sin-nadie.sh open            as it was
#
# It sees what leaves the containers. A page in the browser is looked at by scripts/selfhost/two-people.mjs. The names that were looked up meanwhile
# are shown too, to know who an address is; the rest of the machine looks up names as well, so they do not count by themselves.
set -euo pipefail
MARK='SIN-NADIE ' NAMES=${TMPDIR:-/tmp}/sin-nadie-names
out() { ip route get 1.1.1.1 | grep -oP 'dev \K\S+' | head -1; }

case ${1:-} in
  shut)
    sudo dmesg -C
    command -v tcpdump >/dev/null || sudo apt-get install -y -qq tcpdump >/dev/null
    # shellcheck disable=SC2024 # The file belongs to whoever runs this, not to root: it is read below without sudo.
    sudo tcpdump -l -n -i any 'udp port 53' > "$NAMES" 2>/dev/null &
    sudo iptables -I DOCKER-USER 1 -i br-+ -o "$(out)" -m conntrack --ctstate NEW -j REJECT
    sudo iptables -I DOCKER-USER 1 -i br-+ -o "$(out)" -m conntrack --ctstate NEW -j LOG --log-prefix "$MARK"
    echo "Shut: no container begins anything through $(out)."
    ;;
  said)
    before=$(sudo dmesg | grep -cF "$MARK" || true)
    echo "Tries towards the outside: $before"
    if [ "$before" != 0 ]; then
      sudo dmesg | grep -F "$MARK" | grep -oP 'SRC=\S+|DST=\S+|DPT=\S+' | paste -d' ' - - - | sort | uniq -c
      echo 'Names looked up meanwhile, by anybody on this machine:'
      grep -oP ' (A|AAAA|HTTPS)\? \K\S+(?=\. )' "$NAMES" | sort | uniq -c | sort -rn | head -40
      docker ps --format '{{.Names}}' | while read -r c; do echo "$c $(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}' "$c")"; done
    fi
    c=$(docker ps -q --filter "label=com.docker.compose.project=ledgerchat" --filter "label=com.docker.compose.service=${2:?which service tries}" | head -1)
    docker exec "$c" node -e "require('net').connect(443, '1.1.1.1').on('connect', () => process.exit(0)).on('error', () => process.exit(7)); setTimeout(() => process.exit(8), 5000)" && { echo 'It got out: the way was not shut.'; exit 1; }
    [ "$(sudo dmesg | grep -cF "$MARK" || true)" -gt "$before" ] || { echo 'A try was not seen: the count is worth nothing.'; exit 1; }
    echo 'And one made on purpose was stopped and seen.'
    [ "$before" = 0 ]
    ;;
  open)
    sudo pkill tcpdump || true
    sudo iptables -D DOCKER-USER -i br-+ -o "$(out)" -m conntrack --ctstate NEW -j LOG --log-prefix "$MARK"
    sudo iptables -D DOCKER-USER -i br-+ -o "$(out)" -m conntrack --ctstate NEW -j REJECT
    ;;
  *) sed -n '2,13p' "$0"; exit 2 ;;
esac
