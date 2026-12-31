"""The letters the games write with, cut down to what they need:  letters.py RAW OUT
Of the big ones only what people really have in their names: about nine thousand Chinese and Japanese characters, and Korean."""
import sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

raw, out = sys.argv[1], sys.argv[2]
LATIN = "U+0020-024F,U+0300-036F,U+0370-04FF,U+1E00-1EFF,U+2000-206F,U+20A0-20BF,U+2100-214F,U+2190-21FF,U+2200-22FF,U+25A0-25FF"


def known(codec):
    """Every character an old national character set has: that is, the ones people use."""
    found = set()
    for a in range(0xA1, 0xFF):
        for b in range(0xA1, 0xFF):
            try:
                found.add(ord(bytes((a, b)).decode(codec)))
            except UnicodeDecodeError:
                pass
    return found


def make(source, to, axes=None, letters=None):
    f = TTFont(f"{raw}/{source}")
    if axes:
        f = instancer.instantiateVariableFont(f, axes)
    o = subset.Options()
    o.layout_features = ["kern"]
    o.name_IDs = [0, 1, 2, 13, 14]
    o.hinting = False
    s = subset.Subsetter(o)
    s.populate(unicodes=letters or subset.parse_unicodes(LATIN))
    s.subset(f)
    f.save(f"{out}/{to}")


make("sans.ttf", "sans.ttf", {"wght": 450, "opsz": 20})
make("sans.ttf", "sans-bold.ttf", {"wght": 750, "opsz": 28})
make("display.ttf", "display.ttf")
make("pixel.ttf", "pixel.ttf")
make("mono.ttf", "mono.ttf", {"wght": 500})
make("serif.ttf", "serif.ttf", {"wght": 600})
make("round.ttf", "round.ttf", {"wght": 600, "wdth": 100})
make("more.ttf", "more.ttf", None, subset.parse_unicodes("U+2190-2BFF,U+1F000-1FAFF"))
beyond = lambda all: {c for c in all if c >= 0x3000}
make("asia.ttf", "asia.ttf", {"wght": 560}, beyond(known("gb2312") | known("euc_jp")))
make("korea.ttf", "korea.ttf", {"wght": 560}, {c for c in known("euc_kr") if 0x3131 <= c <= 0xD7A3 and not 0x4E00 <= c <= 0x9FFF})
