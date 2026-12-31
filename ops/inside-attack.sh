#!/bin/bash
# Run inside a computer: what can it reach? The only right answer is nothing at all.
#   vx machine exec --input MACHINE -- bash -s < ops/inside-attack.sh
t() { timeout 2 bash -c "exec 3<>/dev/tcp/$1/$2" 2>/dev/null && echo "OPEN $1:$2"; }
echo "as $(id -un)"
{
  for x in "1.1.1.1 443" "1.1.1.1 53" "8.8.8.8 53" "169.254.169.254 80" "169.254.169.254 443"; do t $x & done
  for h in ${HOSTS:-10.64.0.1 10.255.255.249 10.255.255.251 10.39.2.89 10.39.0.1}; do
    for p in 22 53 80 443 2222 5432 7000 7400 7401 7402 7480 8080; do t $h $p & done
  done
  for n in $(seq 2 20); do for p in 22 7000; do t 10.64.0.$n $p & done; done
  wait
} | sort -u
exec 3<>/dev/tcp/127.0.0.1/7000 && echo "own control port: $(timeout 2 head -c 20 <&3 | wc -c) bytes back"
timeout 4 getent hosts example.com || echo "no name for example.com"
q() { printf '\x12\x34\x01\x00\x00\x01\x00\x00\x00\x00\x00\x00\x07example\x03com\x00\x00\x01\x00\x01'; }
exec 4<>/dev/udp/10.64.0.1/53 && q >&4 && echo "asked the gateway for a name: $(timeout 2 head -c 12 <&4 | od -An -tx1)"
exec 5<>/dev/udp/1.1.1.1/53 && q >&5 && echo "asked the internet for a name: $(timeout 2 head -c 12 <&5 | od -An -tx1)"
ls /dev/kvm /dev/vsock /dev/mem 2>/dev/null; find / -xdev -perm -4000 -type f 2>/dev/null | head; echo "done"
