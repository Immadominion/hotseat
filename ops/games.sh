#!/bin/sh
# Fetches everything the games need that is not ours to keep here, and builds the program that plays them.
#   sh ops/games.sh            both, for this machine
#   sh ops/games.sh fetch      only fetches
#   sh ops/games.sh build      only builds, from what was fetched (ops/golden.sh does this inside a plain Debian)
#   sh ops/games.sh fetch linux   on a Mac, for a machine in the cloud
# Every file is checked against the fingerprint written here or in ops/cores.txt, and what does not match is thrown away.
# Fetching needs curl, unzip, tar, and python3 with fonttools (or uv).
# Building needs a C and a C++ compiler, pkg-config, cairo, freetype, opus and x264.
set -e
root=$(cd "$(dirname "$0")/.." && pwd); got=$root/guest/arcade/.got; games=$root/games
mkdir -p "$got/cores" "$got/fonts" "$got/raw" "$got/libs" "$got/out"
if [ "${1:-}" != build ]; then
if command -v sha256sum >/dev/null; then sum() { sha256sum "$1" | cut -d' ' -f1; }; else sum() { shasum -a 256 "$1" | cut -d' ' -f1; }; fi

# get FILE SHA256 URL
get() {
  [ -f "$1" ] && [ "$(sum "$1")" = "$2" ] && return 0
  curl -fsSL --retry 4 -C - -o "$1.part" "$3" || { rm -f "$1.part"; curl -fsSL --retry 4 -o "$1.part" "$3"; }
  is=$(sum "$1.part")
  [ "$is" = "$2" ] || { rm -f "$1.part"; echo "$(basename "$1") is not what it was: $is" >&2; return 1; }
  mv "$1.part" "$1"; echo "$(basename "$1")"
}

# ---- what the program is made with ----
get "$got/libs/stb_image.h" dfc2aadda6295f67f677587773f25e5bf8c8ad427ed0db7c518525c91e72e020 https://raw.githubusercontent.com/nothings/stb/1da9ade1e66195252114f5da497f244704a6c58d/stb_image.h
get "$got/libs/miniaudio.h" ac7af4de748b7e26b777f37e01cee313a308a7296a3eb080e2906b320cc55c89 https://raw.githubusercontent.com/mackron/miniaudio/0.11.25/miniaudio.h
get "$got/raw/quickjs.tar.gz" 99e20b45dc75293abad3a795957de1a5302e16bdbc707c93550aaf20c9891baf https://github.com/quickjs-ng/quickjs/archive/refs/tags/v0.19.0.tar.gz
get "$got/raw/box2d.tar.gz" d6b4650ff897ee1ead27cf77a5933ea197cbeef6705638dd181adc2e816b23c2 https://github.com/erincatto/box2d/archive/refs/tags/v2.4.1.tar.gz
[ -f "$got/libs/quickjs/quickjs.c" ] || { mkdir -p "$got/libs/quickjs" && tar -xzf "$got/raw/quickjs.tar.gz" -C "$got/libs/quickjs" --strip-components 1; }
[ -f "$got/raw/box2d/src/dynamics/b2_world.cpp" ] || { mkdir -p "$got/raw/box2d" && tar -xzf "$got/raw/box2d.tar.gz" -C "$got/raw/box2d" --strip-components 1; }
[ -d "$got/libs/box2d" ] || cp -R "$got/raw/box2d/include/box2d" "$got/libs/box2d"

# ---- letters ----
F=https://raw.githubusercontent.com/google/fonts/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl
get "$got/raw/sans.ttf" 29160a80ff49ddcab2c97711247e08b1fab27a484a329ce8b813d820dc559031 "$F/inter/Inter%5Bopsz%2Cwght%5D.ttf"
get "$got/raw/display.ttf" a4ba3a92350ebb031da0cb47630ac49eb265082ca1bc0450442f4a83ab947cab "$F/anton/Anton-Regular.ttf"
get "$got/raw/pixel.ttf" 034c77f1f05ec89421e4a63f0e3a4ca1ecf852cc6d2bf611f126f275728e017d "$F/pressstart2p/PressStart2P-Regular.ttf"
get "$got/raw/mono.ttf" 48715a42ec242c21e9f02692891e147d022299a52e48d5e413e1a942193ffeda "$F/jetbrainsmono/JetBrainsMono%5Bwght%5D.ttf"
get "$got/raw/serif.ttf" c40f2293766a503bc70cce9e512ef844a4ccb7cbcde792fe2ea31d191917d8d6 "$F/playfairdisplay/PlayfairDisplay%5Bwght%5D.ttf"
get "$got/raw/round.ttf" 2ba02e68b152868aef9ba28e24b3648c7d457fe6f25c761f2c2c53fb61a73fc8 "$F/fredoka/Fredoka%5Bwdth%2Cwght%5D.ttf"
get "$got/raw/more.ttf" 7d5fb73b7ca67a6798101741f5d280a3d016a56a197afcd4199dbb57b4b82a21 "$F/notosanssymbols2/NotoSansSymbols2-Regular.ttf"
get "$got/raw/emoji.ttf" 39ee3c587e10e89669b9ff32703261d10d5f9c4dd5ad147b6b5a1c5200591817 https://raw.githubusercontent.com/googlefonts/noto-emoji/v2.047/fonts/NotoColorEmoji.ttf
get "$got/raw/asia.ttf" a3041811a78c361b1de50f953c805e0244951c21c5bd412f7232ef0d899af0da "$F/notosanssc/NotoSansSC%5Bwght%5D.ttf"
get "$got/raw/korea.ttf" 194018e6b2b293a7964f037b25c0249ce1418bc9ab3c971060a03aa57861e252 "$F/notosanskr/NotoSansKR%5Bwght%5D.ttf"
if [ ! -f "$got/fonts/korea.ttf" ]; then
  if command -v uv >/dev/null; then uv run -q --with fonttools==4.60.1 python -I "$root/ops/letters.py" "$got/raw" "$got/fonts"; else python3 -I "$root/ops/letters.py" "$got/raw" "$got/fonts"; fi
fi
[ -f "$got/fonts/emoji.ttf" ] || cp "$got/raw/emoji.ttf" "$got/fonts/emoji.ttf"

# ---- the games that are files ----
get "$got/raw/freedoom.zip" 3f9b264f3e3ce503b4fb7f6bdcb1f419d93c7b546f4df3e874dd878db9688f59 https://github.com/freedoom/freedoom/releases/download/v0.13.0/freedoom-0.13.0.zip
[ -f "$games/freedoom/freedoom1.wad" ] || unzip -qojp "$got/raw/freedoom.zip" 'freedoom-0.13.0/freedoom1.wad' > "$games/freedoom/freedoom1.wad"
[ -f "$games/freedoom/prboom.wad" ] || { curl -fsSL -o "$got/raw/prboom.zip" https://buildbot.libretro.com/assets/system/PrBoom.zip && unzip -qojp "$got/raw/prboom.zip" '*prboom.wad' > "$games/freedoom/prboom.wad"; }
[ "$(sum "$games/freedoom/freedoom1.wad")" = 7323bcc168c5a45ff10749b339960e98314740a734c30d4b9f3337001f9e703d ] && [ "$(sum "$games/freedoom/prboom.wad")" = b4dd3642932193cc42bca0ee98bf30004888ca4850d69e85023b8baacfba1d1d ] || { echo "Freedoom is not what it was" >&2; exit 1; }
# One line for each: folder, file, fingerprint, address.
while read -r id file is url; do
  [ -z "$id" ] || [ "${id#\#}" != "$id" ] || get "$games/$id/$file" "$is" "$url"
done <<'LIST'
ucity ucity-advance.gba 069230a67939896c15cba86f0bffe31d12655597e2ac4cfed5b832e216b57bff https://codeberg.org/SkyLyrac/ucity-advance/releases/download/v1.0.3/ucity-advance-v1.0.3.gba
tobu tobudx.gb 0a0e8018dbbc8d7f8cd99f05e7cdc7b4cc9e358ecfe9377ebfb2291a84c6e310 https://raw.githubusercontent.com/gbdev/database/85f81ef3ab6f5a66ccf4ec2c6457b48026363ef0/entries/tobutobugirldeluxe/tobudx.gb
rebound rebound.gbc 195765b8ca3b0fb7d37b7b92d0242d6c7e01ec71f27f93e565fa081e449cbb92 https://raw.githubusercontent.com/gbdev/database/85f81ef3ab6f5a66ccf4ec2c6457b48026363ef0/entries/rebound/Rebound.gbc
voxelburg voxel.gba 9522f3e7a89640616c5397cf259785a85839692df9099a6caf73cc8a422a80ec https://raw.githubusercontent.com/gbadev-org/games/5959586dbc2faf0e4e60351bc5761242ebccae2d/entries/attack-on-voxelburg/voxelburg_jam.gba
thwaite thwaite.nes a2df24d9c9f72e56c2fdc4c703becc47a5700ad0158da8208247635ebeb3779c https://github.com/pinobatch/thwaite-nes/releases/download/v0.04/thwaite.nes
LIST

# ---- the machines the games were made for ----
case "${2:-$(uname -sm)}" in
  "Darwin arm64") at=apple/osx/arm64 end=dylib ;;
  "Linux x86_64" | linux) at=linux/x86_64 end=so ;;
  *) echo "No cores for $(uname -sm)" >&2; exit 1 ;;
esac
# On the shelf: anarch, prboom, thepowdertoy, mgba, gambatte, nestopia. The rest are for the games people bring themselves.
# Their makers build them anew every night and keep no older ones. So the ones we have tried are written down in ops/cores.txt, and
# another one is only taken when somebody asks for it, and then has to be tried: HOTSEAT_NEW_CORES=yes sh ops/games.sh
known=$root/ops/cores.txt; touch "$known"
for c in anarch prboom thepowdertoy mgba gambatte nestopia tic80 wasm4 dosbox_pure bsnes_mercury_balanced clownmdemu; do
  f=${c}_libretro.$end; want=$(sed -n "s/^$f \([0-9a-f]*\) .*/\1/p" "$known")
  [ -f "$got/cores/$f" ] && [ "$(sum "$got/cores/$f")" = "$want" ] && continue
  curl -fsSL --retry 4 -o "$got/raw/$c.zip" "https://buildbot.libretro.com/nightly/$at/latest/$f.zip"
  unzip -qop "$got/raw/$c.zip" "$f" > "$got/cores/$f.part"; is=$(sum "$got/cores/$f.part")
  if [ "$is" != "$want" ]; then
    [ "${HOTSEAT_NEW_CORES:-}" = yes ] || { rm -f "$got/cores/$f.part"; echo "$f is not the one we tried: its makers have built it anew. To take it: HOTSEAT_NEW_CORES=yes, then try its games" >&2; exit 1; }
    { grep -v "^$f " "$known" || true; echo "$f $is $(date -u +%F)"; } | sort > "$known.new" && mv "$known.new" "$known"
  fi
  mv "$got/cores/$f.part" "$got/cores/$f"; echo "$f"
done
fi
[ "${1:-}" != fetch ] || exit 0

# ---- building ----
if [ ! -f "$got/libs/libbox2d.a" ]; then
  mkdir -p "$got/out/box2d"
  (cd "$got/out/box2d" && find "$got/raw/box2d/src" -name '*.cpp' -print0 | xargs -0 -n 8 -P 4 "${CXX:-c++}" -std=c++17 -O2 -w -I"$got/raw/box2d/include" -I"$got/raw/box2d/src" -c)
  ar rcs "$got/libs/libbox2d.a" "$got/out/box2d/"*.o
fi
# `computer` is what runs in the cloud. `here` is the same for trying things out: it can also split in two, as a computer there can.
flags="$(pkg-config --cflags opus x264)" libs="$(pkg-config --libs opus x264)"
[ "$(uname)" = Darwin ] || flags="$flags -O3"
for program in computer here; do
  CXXFLAGS="-Wno-unused-function $flags" LIBS="$libs" sh "$root/guest/arcade/build.sh" "$got/out" "$got/libs" $program
done
echo "Ready: $got/out"
