#!/bin/sh
# Runs inside a plain debian:13 machine and turns it into one of our computers.
#   inside.sh build   compile what we wrote (needs the compiler), and try it
#   inside.sh fit     install what is needed to play, and nothing else
set -eu
export DEBIAN_FRONTEND=noninteractive
SRC=/src; GOT=$SRC/guest/arcade/.got
case $1 in
build)
  apt-get update -q >/dev/null
  apt-get install -y -q --no-install-recommends gcc g++ libc6-dev pkg-config libcairo2-dev libfreetype-dev libopus-dev libx264-dev >/dev/null
  sh $SRC/ops/games.sh build
  gcc -O2 -Wall -Wextra -static -o $GOT/out/shut $SRC/guest/shut.c
  # The launcher must refuse every line and allow the rest.
  $GOT/out/shut bash -c "echo ok" | grep -q ok
  $GOT/out/shut bash -c "exec 3<>/dev/tcp/127.0.0.1/9" 2>&1 | grep -q "not supported"
  # Every game of our own plays ten seconds here, and says how much work a frame was. There are 33 ms for it, and sending the picture
  # and the sound has to fit in there too.
  for g in $SRC/games/*/game.js; do
    d=$(dirname "$g"); id=$(basename "$d")
    printf 'id=%s\ncore=canvas\nfile=game.js\nplayers=8\npace=30\nfonts=%s\n' "$id" $GOT/fonts > /tmp/cart
    echo "$id: $($GOT/out/shot /tmp/cart "$d" $GOT/cores /tmp/shot "30:p0=16 45:p0=0 60:m=0.5,0.5 65:d 75:u" 300 2>&1 | tail -1)"
  done
  ;;
fit)
  apt-get update -q >/dev/null
  apt-get install -y -q --no-install-recommends libcairo2 libfreetype6 libopus0 libx264-164 libstdc++6 zlib1g util-linux >/dev/null
  getent passwd seat >/dev/null || useradd --system --no-create-home --shell /usr/sbin/nologin seat
  getent passwd play >/dev/null || useradd --system --no-create-home --home-dir /home/play --shell /usr/sbin/nologin play
  install -m 755 $GOT/out/computer $GOT/out/shut $SRC/guest/run /usr/local/bin/
  mkdir -p /usr/lib/hotseat/cores /usr/share/hotseat/fonts /usr/share/hotseat/games
  install -m 755 $GOT/cores/*_libretro.so /usr/lib/hotseat/cores/
  install -m 644 $GOT/fonts/*.ttf /usr/share/hotseat/fonts/
  cp -R $SRC/games/* /usr/share/hotseat/games/
  chown -R root:root /usr/share/hotseat /usr/lib/hotseat; chmod -R a+rX,go-w /usr/share/hotseat /usr/lib/hotseat
  # One of them that wants something this disk does not have would only say so when somebody picks its game.
  for f in /usr/local/bin/computer /usr/lib/hotseat/cores/*.so; do ! ldd "$f" 2>&1 | grep "not found" || { echo "$f cannot run here"; exit 1; }; done
  # Nothing a stranger could use: no package tools, no downloads, nothing that runs as root for others.
  apt-get clean; rm -rf /var/lib/apt/lists/* /usr/share/man/* /src
  find /usr/share/doc -type f ! -name copyright -delete   # the licences stay
  find / -xdev -perm /6000 -type f -exec chmod a-s {} + 2>/dev/null || true
  sync
  ;;
esac
