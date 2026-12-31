#!/bin/sh
# Looks at a game without a screen.   look.sh games/ID "frame:what ..." frames...     Pictures go to $OUT, or /tmp/look
here=$(cd "$(dirname "$0")" && pwd); game=$1; shift
out=${OUT:-${TMPDIR:-/tmp}/look}; mkdir -p "$out"
cart=$(mktemp); trap 'rm -f "$cart"' EXIT
node -e 'const g=JSON.parse(require("fs").readFileSync(process.argv[1]+"/game.json"));const o={id:"x",pace:60,core:g.core,file:g.file,players:g.players,fonts:process.argv[2],...g.cart};console.log(Object.entries(o).filter(([,v])=>v!==undefined).map(([k,v])=>k+"="+v).join("\n"))' "$game" "$here/.got/fonts" > "$cart"
"$here/.got/out/shot" "$cart" "$game" "$here/.got/cores" "$out/$(basename "$game")" "$@" && ls "$out/$(basename "$game")"-*.png
