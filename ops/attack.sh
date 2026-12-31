#!/bin/bash
# Attacks our own computers from the inside, as the program somebody has the mouse of. Run it on the host, with a round
# open so there are neighbours to reach (see server/test/hold.live.ts).
#   ops/attack.sh [label]     the right answer is "nothing" for every computer. label: what the server marks its computers with
set -uo pipefail
cd "$(dirname "$0")"; export PATH="$HOME/.local/bin:$PATH"
gcc -O1 -static -o /tmp/vsock-probe inside-vsock.c
ME='setpriv --reuid=play --regid=play --init-groups --no-new-privs /usr/local/bin/shut'
bad=0; seen=0
# Every address this host has, besides the ones we know Virtax to use.
HERE=$(ip -4 -o addr | awk '{split($4,a,"/"); if (a[1] !~ /^127/) print a[1]}' | sort -u | tr '\n' ' ')
for m in $(vx machine list --json | jq -r --arg l "${1:-hotseat}" '.machines[]|select(.phase=="running" and .labels[$l]).id'); do
  seen=$((seen + 1))
  echo "== $m $(vx machine get "$m" --json | jq -c '[.shape.devices[]?|select(.kind=="net")|{ip,egress}]' 2>/dev/null)"
  vx machine exec --input "$m" -- sh -c 'cat > /tmp/a.sh; chmod 644 /tmp/a.sh' < <(echo "HOSTS='10.64.0.1 10.255.255.249 10.255.255.251 $HERE'"; cat inside-attack.sh)
  root=$(timeout 40 vx machine exec "$m" -- bash /tmp/a.sh 2>&1)
  play=$(timeout 40 vx machine exec "$m" -- $ME bash /tmp/a.sh 2>&1)
  # Nothing that lies in /tmp can be run, so this one gets a place of its own. It is only there for the command that made it.
  door=$(timeout 40 vx machine exec --input "$m" -- sh -c "mount -t tmpfs -o size=4m,mode=755 tmpfs /mnt && cat > /mnt/v && chmod 755 /mnt/v && exec $ME /mnt/v" < /tmp/vsock-probe 2>&1)
  vx machine exec "$m" -- rm -f /tmp/a.sh
  # How much can it hoard? Everything it may write to, filled until it is told no, and the disk below must not grow.
  before=$(vx machine exec "$m" -- df -m --output=used / | tail -1)
  hoard=$(timeout 60 vx machine exec "$m" -- $ME sh -c 'n=0; for d in $(find / -type d -writable ! -path "/proc/*" 2>/dev/null); do dd if=/dev/zero of=$d/hoard bs=1M count=900 2>/dev/null; [ -f $d/hoard ] && n=$((n + $(du -m $d/hoard | cut -f1))); done; echo $n; find / -name hoard -user play -delete 2>/dev/null')
  after=$(vx machine exec "$m" -- df -m --output=used / | tail -1)
  # These numbers come from inside the computer, so they are looked at before they are used.
  before=${before//[[:space:]]/}; after=${after//[[:space:]]/}; hoard=${hoard//[[:space:]]/}
  if ! [[ $before =~ ^[0-9]{1,9}$ && $after =~ ^[0-9]{1,9}$ && $hoard =~ ^[0-9]{1,9}$ ]]; then printf "NO NUMBERS CAME BACK: %q %q %q\n" "${before:0:80}" "${after:0:80}" "${hoard:0:80}"; bad=1; else
    grew=$((10#$after - 10#$before)); hoard=$((10#$hoard))
    echo "hoards $hoard MB in memory, $grew MB on the disk"
    [ $hoard -le 200 ] && [ $grew -le 1 ] || { echo "THE PROGRAM CAN FILL THE DISK"; bad=1; }
  fi
  own=$(vx machine get "$m" --json | grep -o '10\.64\.[0-9]*\.[0-9]*' | head -1)
  echo "$root" | grep OPEN | grep -v "10.64.0.1:53\|$own:7000" && { echo "ROOT INSIDE REACHES SOMETHING"; bad=1; }
  echo "$play$door" | grep "OPEN\|CAN OPEN" | grep -v kmsg && { echo "THE PROGRAM REACHES SOMETHING"; bad=1; }
  echo "$door" | grep -q "no vsock socket" || { echo "THE PROGRAM CAN MAKE A SOCKET: ${door:0:80}"; bad=1; }
  echo "$play" | grep -q "^done" || { echo "the attack did not run"; bad=1; }
  echo "$door" | head -2
done
[ $seen -gt 0 ] || { echo "no computers to attack"; exit 1; }
[ $bad = 0 ] && echo "$seen computers: nothing" || exit 1
