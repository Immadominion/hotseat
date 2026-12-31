#!/bin/bash
# Puts Virtax on this one machine: Ubuntu 24.04, /dev/kvm, sudo without a password. Skip this if you have a Virtax already.
# Its installer works over ssh, so this gives it a way in that only this machine can use.
set -euo pipefail
VERSION=0.1.22
[ -e /dev/kvm ] || { echo "This machine cannot run virtual machines: there is no /dev/kvm."; exit 1; }
# If there is no ssh server here yet, the ordinary one must never open to the world, not even while it is being installed.
# The mask stays, so a second run after a broken first one is judged the same way.
if [ "$(dpkg-query -W -f='${db:Status-Status}' openssh-server 2>/dev/null || true)" != installed ]; then
  sudo systemctl mask ssh.socket ssh.service >/dev/null
  sudo systemctl stop ssh.socket ssh.service >/dev/null 2>&1 || true
fi
sudo apt-get update -q >/dev/null
sudo apt-get install -y -q openssh-server jq curl >/dev/null
# Virtax builds a small part of itself for the kernel that runs here, and that needs the kernel's headers.
[ -e "/lib/modules/$(uname -r)/build" ] || sudo apt-get install -y -q "linux-headers-$(uname -r)" >/dev/null
for u in ssh.socket ssh.service; do
  [ "$(systemctl is-enabled $u 2>/dev/null || true)" = masked ] || continue
  sudo systemctl stop $u >/dev/null 2>&1 || true
  ! systemctl is-active --quiet $u || { echo "An ssh server is open and would not stop."; exit 1; }
done
[ -f ~/.ssh/id_vx ] || { mkdir -p ~/.ssh; chmod 700 ~/.ssh; ssh-keygen -q -t ed25519 -N '' -f ~/.ssh/id_vx; }
# This key opens the door below and no other.
sudo mkdir -p /etc/ssh/vx_keys
printf 'from="127.0.0.1",no-agent-forwarding,no-X11-forwarding %s\n' "$(cat ~/.ssh/id_vx.pub)" | sudo tee "/etc/ssh/vx_keys/$USER" >/dev/null
grep -q '^Host vxhost$' ~/.ssh/config 2>/dev/null || cat >> ~/.ssh/config <<C
Host vxhost
  HostName 127.0.0.1
  Port 2222
  User $USER
  IdentityFile ~/.ssh/id_vx
  StrictHostKeyChecking accept-new
C
sudo ssh-keygen -A >/dev/null
printf 'Port 2222\nListenAddress 127.0.0.1\nPasswordAuthentication no\nPermitRootLogin no\nAuthorizedKeysFile /etc/ssh/vx_keys/%%u\nUsePAM yes\nSubsystem sftp internal-sftp\nPidFile /run/sshd-vx.pid\n' | sudo tee /etc/ssh/sshd_vx.conf >/dev/null
sudo tee /etc/systemd/system/sshd-vx.service >/dev/null <<U
[Unit]
Description=ssh for virtax-install, from this machine only
After=network.target
[Service]
RuntimeDirectory=sshd
ExecStart=/usr/sbin/sshd -D -f /etc/ssh/sshd_vx.conf
Restart=always
[Install]
WantedBy=multi-user.target
U
sudo systemctl daemon-reload
sudo systemctl enable --now sshd-vx >/dev/null 2>&1
sleep 1
ssh vxhost 'sudo -n true'

mkdir -p ~/virtax-one; cd ~/virtax-one
[ -x ./virtax-install ] || curl -fsSL https://storage.googleapis.com/virtax-releases/install-virtax-install.sh | VIRTAX_VERSION=$VERSION sh
IP=$(ip route get 1.1.1.1 | sed -n 's/.* src \([0-9.]*\).*/\1/p')
OUT=$(ip route get 1.1.1.1 | sed -n 's/.* dev \([a-z0-9]*\).*/\1/p')
[ -f cluster.toml ] || cat > cluster.toml <<C
[release]
url = "https://storage.googleapis.com/virtax-releases"
version = "$VERSION"
[cluster]
ssh = "vxhost"
at = "$IP"
name_servers = ["1.1.1.1", "8.8.8.8"]
[[cluster.ranges]]
name = "ports"
use = "ports"
blocks = ["$IP/32"]
only = [{ from = 30000, to = 32767 }]
[[cluster.ranges]]
name = "hosts"
use = "hosts"
blocks = ["$IP/32"]
[cluster.worker]
outside = "$OUT"
[[control]]
name = "ctl-0"
[[worker]]
name = "worker-0"
[worker.storage.pools.local]
file = "/var/lib/virtax/pool.img"
size = "${POOL:-64GiB}"
[[ingress]]
name = "ingress-0"
addresses = ["$IP"]
C
./virtax-install up cluster.toml
[ -x ~/.local/bin/vx ] || curl -fsSL https://storage.googleapis.com/virtax-releases/install-vx.sh | VIRTAX_VERSION=$VERSION sh
echo "Virtax is up. Now ops/install.sh."
