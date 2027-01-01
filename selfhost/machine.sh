#!/usr/bin/env bash
# A machine that has just been rented, ready for ./ledgerchat: Docker, git, gpg and cron from its own Ubuntu or Debian, memory to build with, the security
# updates by themselves, and nobody comes in with a password if there is a key. It can be run again: what is there already is left as it is.
#   sudo selfhost/machine.sh
set -euo pipefail
es() { [[ ${LEDGERCHAT_LANG:-${LANG:-}} == es* ]]; }
say() { if es; then echo "$2"; else echo "$1"; fi; }
stop() { say "$1" "$2" >&2; exit 1; }
# A folder of play in the tests (test/unit/selfhost/machine.test.ts). Empty, the machine itself.
root=${MACHINE_ROOT:-}
[ -n "$root" ] || [ "$(id -u)" = 0 ] || stop "It changes the machine: sudo selfhost/machine.sh" "Cambia cosas de la máquina: sudo selfhost/machine.sh"
have() { command -v "$1" >/dev/null 2>&1; }
have apt-get || stop "This is for Ubuntu or Debian. On another one: Docker with Compose 2.24 or later, git, gpg and cron." "Esto es para Ubuntu o Debian. En otro: Docker con Compose 2.24 o posterior, git, gpg y cron."
megabytes() { awk -v k="$1:" '$1 == k { print int($2 / 1024) }' "$root/proc/meminfo"; }

# ---- Programs, from the shop of the system itself ---------------------------------------------------------------------------------------
need=(git gnupg cron curl openssl ca-certificates unattended-upgrades)
# If somebody put another Docker, that one goes on: two of them do not live together.
docker compose version >/dev/null 2>&1 || need+=(docker.io docker-compose-v2 docker-buildx)
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq; apt-get install -y -qq "${need[@]}" >/dev/null
systemctl enable --now docker cron >/dev/null 2>&1 || true
docker compose version >/dev/null 2>&1 || stop "Docker Compose did not come. Is this Ubuntu 24.04?" "Docker Compose no ha venido. ¿Es Ubuntu 24.04?"
say "Docker, git and gpg are here." "Docker, git y gpg están puestos."
printf 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n' > "$root/etc/apt/apt.conf.d/20auto-upgrades"
say "The security updates come by themselves." "Las actualizaciones de seguridad vienen solas."

# ---- Memory: building asks for more than using -------------------------------------------------------------------------------------------
memory=$(megabytes MemTotal); swap=$(megabytes SwapTotal)
if [ $((memory + swap)) -ge 15000 ]; then say "Memory: $((memory + swap)) MB with swap." "Memoria: $((memory + swap)) MB contando la de intercambio."
else
  more=$((16000 - memory - swap)); [ $more -le 8192 ] || more=8192
  free=$(df -Pm "${root:-/}" | awk 'NR == 2 { print $4 }')
  if [ -e "$root/swapfile" ]; then say "There is a /swapfile already. I leave it as it is." "Ya hay un /swapfile. Lo dejo como está."
  elif [ "$free" -lt $((more + 40000)) ]; then say "There is no room on the disk for more swap ($free MB free)." "No cabe más memoria de intercambio en el disco (quedan $free MB)."
  else
    fallocate -l "${more}M" "$root/swapfile" && chmod 600 "$root/swapfile" && mkswap "$root/swapfile" >/dev/null && swapon "$root/swapfile"
    grep -q '^/swapfile ' "$root/etc/fstab" || echo '/swapfile none swap sw 0 0' >> "$root/etc/fstab"
    # Only when there is no other left: the database goes in the real one.
    echo 'vm.swappiness = 10' > "$root/etc/sysctl.d/60-ledgerchat.conf"; sysctl -q -p "$root/etc/sysctl.d/60-ledgerchat.conf" || true
    say "Swap of $more MB, for the days of building." "Memoria de intercambio de $more MB, para los días en que se compila."
  fi
fi

# ---- The door of the machine ---------------------------------------------------------------------------------------------------------------
keys=''; for f in "$root/root/.ssh/authorized_keys" "$root/home/${SUDO_USER:-nobody}/.ssh/authorized_keys"; do [ ! -s "$f" ] || ! grep -qE '^[^#]*(ssh-|ecdsa-|sk-)' "$f" || keys=1; done
if [ -z "$keys" ]; then
  say "LOOK: people can still come into this machine with a password, because there is no key in it. From your computer: ssh-copy-id root@this-machine, and run this again." \
    "MIRA: en esta máquina aún se entra con contraseña, porque no hay ninguna llave puesta. Desde tu ordenador: ssh-copy-id root@esta-máquina, y ejecuta esto otra vez."
elif [ -d "$root/etc/ssh/sshd_config.d" ]; then
  conf=$root/etc/ssh/sshd_config.d/00-ledgerchat.conf; printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin prohibit-password\n' > "$conf"
  # A mistake here would leave everybody outside, its owner too.
  if sshd -t 2>/dev/null; then systemctl reload ssh 2>/dev/null || systemctl reload sshd 2>/dev/null || true; say "Nobody comes in with a password: only with your key." "Nadie entra con contraseña: solo con tu llave."
  else rm -f "$conf"; say "LOOK: I could not close the way in with a password. It is as it was." "MIRA: no he podido cerrar la entrada con contraseña. Está como estaba."; fi
fi

say "Ready. In the control panel of whoever rents it to you, if there is a firewall: 22, 80 and 3478 over TCP, 443 over TCP and UDP, and 3478 over UDP." \
  "Lista. Si quien te la alquila tiene un cortafuegos en su panel, abre: 22, 80 y 3478 por TCP, 443 por TCP y UDP, y 3478 por UDP."
