#!/bin/sh
# Builds the program that plays the games, and `shot`, which looks at one without a screen.
#   build.sh OUT LIBS     LIBS has quickjs/, stb_image.h and miniaudio.h, as ops/games.sh fetched them
set -e
here=$(cd "$(dirname "$0")" && pwd); out=$1; libs=$2
mkdir -p "$out"
small="$here/../../web/node_modules/.bin/esbuild" # without it the same goes in as it was written, only longer
{ printf 'R"~~~('; if [ -x "$small" ] && command -v node >/dev/null; then "$small" "$here/prelude.js" --minify-whitespace --minify-syntax --target=es2023 --log-level=error; else cat "$here/prelude.js"; fi; printf ')~~~"\n'; } > "$out/prelude.new"
if cmp -s "$out/prelude.new" "$out/prelude.inc"; then rm "$out/prelude.new"; else mv "$out/prelude.new" "$out/prelude.inc"; fi
cc=${CC:-cc}; cxx=${CXX:-c++}
inc="$(pkg-config --cflags cairo freetype2) -I$(pkg-config --variable=includedir cairo) -I$libs/quickjs -I$libs -I$out -I$here"
for f in quickjs libregexp libunicode dtoa; do
  [ "$out/$f.o" -nt "$libs/quickjs/$f.c" ] || $cc -O2 -w -std=gnu11 -D_GNU_SOURCE -c "$libs/quickjs/$f.c" -o "$out/$f.o" &
done
for f in retro canvas drop shot "$3"; do
  [ -n "$f" ] || continue
  # Only what has changed since the last time.
  [ -f "$out/$f.o" ] && [ -z "$(find "$here" "$here/../drop" \( -name '*.hpp' -o -name '*.js' -o -name '*.inc' -o -name "$f.cpp" \) -newer "$out/$f.o")" ] && continue
  $cxx -std=c++20 -O2 -Wall $inc $CXXFLAGS -c "$here/$f.cpp" -o "$out/$f.o" & pids="$pids $!"
done
for p in $pids; do wait "$p"; done
wait
all="$out/retro.o $out/canvas.o $out/drop.o $out/quickjs.o $out/libregexp.o $out/libunicode.o $out/dtoa.o $libs/libbox2d.a"
$cxx -o "$out/shot.new" "$out/shot.o" $all $(pkg-config --libs cairo freetype2) -ldl -lpthread && mv "$out/shot.new" "$out/shot"
[ -z "$3" ] || { $cxx -o "$out/$3.new" "$out/$3.o" $all $(pkg-config --libs cairo freetype2) $LIBS -ldl -lpthread && mv "$out/$3.new" "$out/$3"; }
