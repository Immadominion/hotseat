"""Cuts the drawn sheets of the room into what the page puts on the desk. Run: uv run -q --with pillow --with numpy --with scipy python art/room/cut.py"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

here = Path(__file__).parent
out = here.parent.parent / "web" / "pictures"
facts = {}

def load(n):
    return np.asarray(Image.open(here / n).convert("RGB")).astype(np.float32) / 255

def keyed(a):
    """Green out: how much greener than anything else says how much of it is background, and what is left loses its green cast."""
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    over = g - np.maximum(r, b)
    alpha = np.clip(1 - (over - 0.06) / 0.5, 0, 1)
    c = a.copy()
    c[..., 1] = np.minimum(g, np.maximum(r, b) * 1.0 + 0.02)
    # Colours at the edge are mixed with the background: take that part away.
    al = np.maximum(alpha, 1e-3)[..., None]
    un = (a - (1 - al) * np.array([0, 1, 0], np.float32)) / al
    un[..., 1] = np.minimum(un[..., 1], np.maximum(un[..., 0], un[..., 2]) + 0.02)
    c = np.where((alpha > 0.03)[..., None], np.clip(un, 0, 1), 0)
    return c, alpha

def blobs(alpha, least=2000):
    lab, n = nd.label(nd.binary_dilation(alpha > 0.3, iterations=3))
    return [(i + 1, s) for i, s in enumerate(nd.find_objects(lab)) if (lab[s] == i + 1).sum() > least], lab

def save(name, c, alpha, q=86, scale=1.0):
    im = Image.fromarray((np.dstack([c, alpha]) * 255 + 0.5).astype(np.uint8), "RGBA")
    if scale != 1: im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    im.save(out / f"{name}.webp", quality=q, alpha_quality=90, method=6)
    facts[name] = [im.width, im.height]
    return im

# ---- the six things ----
a = load("things.png")
c, alpha = keyed(a)
found, lab = blobs(alpha)
cy = lambda s: (s[0].start + s[0].stop) / 2
cx = lambda s: (s[1].start + s[1].stop) / 2
top = sorted([x for x in found if cy(x[1]) < 512], key=lambda x: cx(x[1]))
low = sorted([x for x in found if cy(x[1]) >= 512], key=lambda x: cx(x[1]))
print("top", len(top), "low", len(low), file=sys.stderr)
names = dict(zip([x[0] for x in top], ["boxes", "phone", "sign"]))
names |= dict(zip([x[0] for x in low], ["pad", "pen", "button", "robot"]))
for i, s in found:
    if i not in names: continue
    y0, y1, x0, x1 = max(0, s[0].start - 2), s[0].stop + 2, max(0, s[1].start - 2), s[1].stop + 2
    m = nd.binary_dilation(lab == i, iterations=2)[y0:y1, x0:x1]
    al = alpha[y0:y1, x0:x1] * m
    # Holes in the key inside a thing are the drawing's own shade, not background.
    save(names[i], c[y0:y1, x0:x1], np.where(nd.binary_fill_holes(al > 0.5) & (al < 1) & (nd.binary_erosion(nd.binary_fill_holes(al > 0.5), iterations=3)), 1, al))

# ---- eight hands: a strip of skin, and a strip that says where the sleeve is ----
a = load("hands.png")
c, alpha = keyed(a)
found, lab = blobs(alpha, 5000)
order = sorted(found, key=lambda x: (cy(x[1]) > 512, cx(x[1])))
print("hands", len(order), file=sys.stderr)
W, H = 340, 470
sheet = np.zeros((H, W * 8, 4), np.float32)
for k, (i, s) in enumerate(order):
    x0, x1, y0, y1 = s[1].start, s[1].stop, s[0].start, s[0].stop - 4
    al = (alpha * (lab == i))[y0:y1, x0:x1]
    cc = c[y0:y1, x0:x1]
    # The sleeve is pure pink: what is left of it is how light or dark it is, and the page paints that in somebody's colour.
    r, g, b = cc[..., 0], cc[..., 1], cc[..., 2]
    pink = np.clip((np.minimum(r, b) - g) * 2.2 - 0.25, 0, 1)
    lum = np.clip(np.maximum(r, b), 0, 1)
    h, w = al.shape
    # Centred on the wrist at the bottom, so that every arm comes up straight.
    base = np.where(al[-6:].max(0) > 0.5)[0]
    mid = (base[0] + base[-1]) // 2
    if max(mid, w - mid) > W // 2: print("too wide", k, mid, w, file=sys.stderr)
    ox = W // 2 - mid + k * W
    oy = H - h
    ys, xs = np.mgrid[0:h, 0:w]
    X = xs + ox; ok = (X >= k * W) & (X < (k + 1) * W) & (ys + oy >= 0)
    grey = lum[..., None] * np.ones(3)
    skin = cc * (1 - pink[..., None])
    sheet[(ys + oy)[ok], X[ok], :3] = np.where(pink[..., None] > 0.5, grey, cc)[ok]
    sheet[(ys + oy)[ok], X[ok], 3] = al[ok]
    facts.setdefault("sleeve", []).append(round(float(np.where((pink > 0.5).mean(1) > 0.3)[0][0] + oy), 1))
    # Where the sleeve is goes into a sheet of its own.
    if k == 0: mask = np.zeros((H, W * 8), np.float32)
    mask[(ys + oy)[ok], X[ok]] = (pink * al)[ok]
save("hands", sheet[..., :3], sheet[..., 3], 84)
m = Image.fromarray((np.dstack([np.ones((H, W * 8, 3)), mask]) * 255).astype(np.uint8), "RGBA")
m.save(out / "sleeves.webp", quality=40, alpha_quality=80, method=6)

# ---- the desk, with nothing where the glass is ----
a = load("desk.png")
dark = a.max(2) < 0.06
lab, n = nd.label(dark[60:620, 270:1270])
k = np.bincount(lab[lab > 0]).argmax()
s = nd.find_objects(lab == k)[0] if False else nd.find_objects((lab == k).astype(int))[0]
glass = [s[1].start + 270, s[0].start + 60, s[1].stop + 270, s[0].stop + 60]
# The drawn glass is a little too wide for a 16:9 picture. The whole desk is made that much taller, which nobody sees.
tall = (glass[2] - glass[0]) * 9 / 16 / (glass[3] - glass[1])
H2 = round(a.shape[0] * tall)
a = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((a.shape[1], H2), Image.LANCZOS)).astype(np.float32) / 255
glass = [glass[0], round(glass[1] * tall), glass[2], round(glass[3] * tall)]
facts["glass"] = glass
facts["desk"] = [a.shape[1], H2]
al = np.ones(a.shape[:2], np.float32)
al[glass[1] + 1:glass[3] - 1, glass[0] + 1:glass[2] - 1] = 0
save("desk", a, al, 84)
(here / "facts.json").write_text(json.dumps(facts) + "\n")
print(json.dumps(facts))
