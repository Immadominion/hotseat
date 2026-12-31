"""Cuts Google Sans Flex (SIL Open Font License, OFL.txt) down to the letters and weights we use.
   uv run --with fonttools --with brotli python art/type/cut.py GoogleSansFlex.ttf
The whole file: https://github.com/google/fonts/tree/main/ofl/googlesansflex"""
import sys
from pathlib import Path
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

here = Path(__file__).resolve().parent
LETTERS = list(range(0x20, 0x7F)) + [0xA0, 0xB7] + [c for c in range(0xC0, 0x100) if c not in (0xD0, 0xD7, 0xDE, 0xF0, 0xF7, 0xFE)] + [0x2018, 0x2019, 0x2026]


def cut(axes, to, flavor=None, letters=LETTERS):
    to = to.resolve()
    f = TTFont(sys.argv[1])
    o = Options()
    o.layout_features = ["kern", "mark", "mkmk", "ccmp", "locl", "tnum"]
    o.hinting = False
    o.desubroutinize = True
    o.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    o.notdef_outline = True
    s = Subsetter(o)
    s.populate(unicodes=letters)
    s.subset(f)
    f = instantiateVariableFont(f, axes)
    f.flavor = flavor
    f.save(to)
    print(to, to.stat().st_size)


cut({"wdth": 100, "ROND": 0, "slnt": 0, "wght": (400, 600), "opsz": (13, 84)}, here / "../../web/pictures/flex.woff2", "woff2")
# For the picture that goes out to Twitch, which draws one weight only.
cut({"wdth": 100, "ROND": 0, "slnt": 0, "wght": 560, "opsz": 28}, here / "../../guest/fonts/flex.ttf")
# For the backs of the games on the shelf: capitals only, from very narrow to very wide, each game in a cut of its own.
cut({"wdth": (25, 151), "ROND": (0, 100), "slnt": 0, "wght": (600, 1000), "opsz": 144}, here / "../../web/pictures/spine.woff2", "woff2", [0x20, 0x21, 0x26, 0x27, 0x2D, 0x2E, 0x2F, 0x3A, 0x3F, 0x2019] + list(range(0x30, 0x3A)) + list(range(0x41, 0x5B)))
