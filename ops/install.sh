#!/bin/bash
# Puts Hotseat on a machine that already has Virtax. Run it again after every change: it does only what is needed.
#   ops/install.sh            everything
#   ops/install.sh again      only our own code: page, mixer, server. After a change in guest/ or games/: ops/golden.sh first
set -euo pipefail
cd "$(dirname "$0")/.."
HERE=$PWD
export XDG_RUNTIME_DIR=/run/user/$(id -u)
export PATH="$HOME/.local/bin:$PATH"
ENV=~/hotseat.env

if [ "${1:-}" != again ]; then
  sudo apt-get update -q >/dev/null
  sudo apt-get install -y -q g++ make pkg-config jq curl unzip xz-utils python3-fonttools ffmpeg libavcodec-dev libavformat-dev libavutil-dev \
    libopus-dev libyuv-dev libpango1.0-dev fonts-noto-core fonts-noto-cjk fonts-noto-color-emoji >/dev/null
  if ! node -e 'process.exit(+process.versions.node.split(".")[0] >= 24 ? 0 : 1)' 2>/dev/null; then
    V=v24.12.0; T=$(mktemp -d); cd "$T"
    curl -fsSLO "https://nodejs.org/dist/$V/node-$V-linux-x64.tar.xz"
    curl -fsSL "https://nodejs.org/dist/$V/SHASUMS256.txt" | grep " node-$V-linux-x64.tar.xz$" | sha256sum -c - >/dev/null
    sudo tar xJf "node-$V-linux-x64.tar.xz" -C /usr/local --strip-components=1 --no-same-owner --no-overwrite-dir; cd "$HERE"
  fi
fi

if [ ! -f $ENV ]; then
  # What ops/virtax.sh has put here, if it was that.
  ONE=~/virtax-one; API=$(sed -n 's/^at = "\(.*\)"$/\1/p' $ONE/cluster.toml 2>/dev/null || true); KEY=$(cat $ONE/.virtax-state/api-key 2>/dev/null || true)
  (umask 077; cat > $ENV <<E
# Hotseat's settings. Only the first two must be filled in. Nobody but you may read this file.
VIRTAX_API=$API
VIRTAX_API_KEY=$KEY
PORT=8080
# Where people reach it, for example https://hotseat.example
HOTSEAT_ADDRESS=
# How many proxies of your own stand in front
HOTSEAT_PROXIES=0
# If that proxy runs on this same machine: 127.0.0.1, so that nobody gets past it
HOTSEAT_LISTEN=
# From dev.twitch.tv/console. Its redirect address is HOTSEAT_ADDRESS/twitch/back
TWITCH_ID=
TWITCH_SECRET=
# Streams go to Twitch as a test nobody can see, until this says yes
HOTSEAT_ON_AIR=no
# Paid turns, in dollars, straight from the player to the streamer: yes or no
HOTSEAT_PAY=no
E
  )
  [ -n "$API" ] && [ -n "$KEY" ] || { echo "Fill in ~/hotseat.env, then run this again."; exit 0; }
fi

echo "the page";   (cd web && npm ci --silent && node build.ts >/dev/null)
echo "the server"; (cd server && npm ci --silent --omit=dev)
echo "the mixer";  make -s -C mixer mixer

if [ "${1:-}" != again ]; then
  set -a; . $ENV; set +a
  echo "the games"; sh ops/games.sh fetch
  [ -n "$(vx disk list --json | jq -r '.disks[]?|select(.name=="'"${HOTSEAT_GOLDEN:-hotseat-golden}"'-arcade").id')" ] || ops/golden.sh
fi

mkdir -p ~/.config/systemd/user
sed "s#%h/hotseat/#$HERE/#; s#/usr/local/bin/node#$(command -v node)#" ops/hotseat.service > ~/.config/systemd/user/hotseat.service
sudo loginctl enable-linger "$USER"
# Pictures and hands go first, whatever the computers are busy with.
sudo systemctl set-property user.slice CPUWeight=1000
sudo systemctl set-property system.slice CPUWeight=100
systemctl --user daemon-reload
systemctl --user enable --quiet hotseat
systemctl --user restart hotseat
for i in $(seq 90); do curl -fsS "localhost:$(sed -n 's/^PORT=//p' $ENV)/health" 2>/dev/null | grep -q '"up":true' && { echo "Hotseat is up."; exit 0; }; sleep 1; done
echo "It has not come up. See: journalctl --user -u hotseat"; exit 1
