#!/bin/bash
# Makes the disk that every computer of ours starts from. Run it on the host, with vx signed in, after `sh ops/games.sh fetch`.
# HOTSEAT_GOLDEN and HOTSEAT_SPACE, if they are set, keep it apart from the disk the public server uses.
set -euo pipefail
cd "$(dirname "$0")/.."; export PATH="$HOME/.local/bin:$PATH"
GOT=guest/arcade/.got; OUT_=$GOT/linux
[ -f $GOT/cores/mgba_libretro.so ] && [ -f $GOT/fonts/korea.ttf ] || { echo "First: sh ops/games.sh fetch"; exit 1; }
IMAGE=docker.io/library/debian:13-slim
j() { jq -r "$1"; }
net() { vx network list --json | j '.networks[]?|select(.name=="'"$1"'").id' | head -1; }
made=(); opened=()
# Docker, for one, sets the firewall up to pass nothing on. Then this opens it while a disk is being made and Debian's packages
# have to get through: from the one computer that is being prepared to the internet, never to anything else near us. Shut again
# at the end, before anything else, whatever went wrong. One run at a time: what an earlier one that was killed left open is shut first.
OUT=$(ip route get 1.1.1.1 | sed -n 's/.* dev \([^ ]*\).*/\1/p')
C=FORWARD; ! sudo -n iptables -S DOCKER-USER >/dev/null 2>&1 || C=DOCKER-USER
rules() { # -I puts each one above the last, so they are read from the bottom up; -D takes them out
  sudo iptables "$1" $C -d "$2" -i "$OUT" -o virtax-net0 -m conntrack --ctstate RELATED,ESTABLISHED -m comment --comment hotseat-golden -j ACCEPT
  sudo iptables "$1" $C -s "$2" -i virtax-net0 -o "$OUT" -m comment --comment hotseat-golden -j ACCEPT
  for near in 10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 169.254.0.0/16 100.64.0.0/10; do
    sudo iptables "$1" $C -s "$2" -i virtax-net0 -o "$OUT" -d $near -m comment --comment hotseat-golden -j DROP
  done
}
pass() { # lets this computer out
  [ -n "$SHUT" ] || return 0
  local a; a=$(vx machine get "$1" --json | j '.shape.devices[]|select(.kind=="net").address')
  opened+=("$a"); rules -I "$a"
}
tidy() {
  set +e
  for a in "${opened[@]:-}"; do [ -z "$a" ] || rules -D "$a"; done
  for m in "${made[@]:-}"; do [ -n "$m" ] && vx machine stop "$m" --force --wait >/dev/null 2>&1 && vx machine remove "$m" --disks all >/dev/null; done
}
trap tidy EXIT
SHUT=${HOTSEAT_FIREWALL:-}; ! sudo -n iptables -S FORWARD 2>/dev/null | grep -q '^-P FORWARD DROP' || SHUT=yes
[ -z "$SHUT" ] || sudo iptables -S $C | sed -n '/hotseat-golden/s/^-A/-D/p' | while read -r old; do sudo iptables $old </dev/null; done

NET=$(net hotseat-build); [ -n "$NET" ] || NET=$(vx network create --name hotseat-build --json | j .id)

plain() { # a fresh Debian that may use the internet while we prepare it, and only then
  local d m
  d=$(vx disk from-image $IMAGE --json | j .id); vx disk wait "$d" >/dev/null 2>&1
  m=$(vx machine create "$d" --name "hotseat-$1" --cpus 4 --memory 3G --net eth0="$NET" --egress eth0=all --wait --json -- sleep infinity 2>/dev/null | j .id)
  echo "$m"
}
put() { tar cf - --exclude='._*' --exclude="$GOT/out" --exclude="$OUT_" --exclude='*.zip' --exclude='*.gz' --exclude='*.part' --exclude='cover.jpg' --exclude='play.mp4' "${@:2}" | vx machine exec --input "$1" -- sh -c 'mkdir -p /src && tar xf - -C /src'; }

if [ ! -x $OUT_/computer ] || [ -n "$(find guest ops/inside.sh ops/games.sh \( -name '*.c*' -o -name '*.hpp' -o -name '*.js' -o -name '*.inc' -o -name '*.sh' \) ! -path '*/.got/*' -newer $OUT_/computer)" ]; then
  echo "building"
  B=$(plain build); made+=("$B"); pass "$B"
  put "$B" --exclude="$GOT/cores" --exclude="$GOT/raw/*.ttf" --exclude=libbox2d.a guest ops games
  vx machine exec "$B" -- sh /src/ops/inside.sh build
  mkdir -p $OUT_
  vx machine exec "$B" -- tar cf - -C /src/$GOT/out computer shut | tar xf - -C $OUT_
  touch $OUT_/*
fi

echo "fitting"
F=$(plain fit); made+=("$F"); pass "$F"
put "$F" --exclude="$GOT/raw" --exclude="$GOT/libs" guest ops games
tar cf - -C $OUT_ computer shut | vx machine exec --input "$F" -- sh -c "mkdir -p /src/$GOT/out && tar xf - -C /src/$GOT/out"
vx machine exec "$F" -- sh /src/ops/inside.sh fit
vx machine stop "$F" --grace 5s --wait >/dev/null 2>&1
NAME=${HOTSEAT_GOLDEN:-hotseat-golden}-arcade
OLD=$(vx disk list --json | j '.disks[]?|select(.name=="'$NAME'").id')
D=$(vx disk copy "$(vx machine get "$F" --json | j '.shape.devices[]|select(.name=="boot").disk')" --name "$NAME" --json | j .id)
vx disk wait "$D" >/dev/null 2>&1
for o in $OLD; do vx disk remove "$o" >/dev/null || true; done
# The moment kept from the old disk is out of date, so the server makes a new one.
FRESH=fresh-arcade
for p in $(vx point list --json | j '.points[]?|select([.labels//{}|to_entries[]|select((.key|startswith("hotseat'"${HOTSEAT_SPACE:+-$HOTSEAT_SPACE}"'")) and .value=="'$FRESH'")]|length>0).id'); do vx point remove "$p" >/dev/null; done
echo "$NAME is ready: $D"
