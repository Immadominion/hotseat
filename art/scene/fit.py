"""Measures the drawn scene and makes it ready for the page: a hole where the computer's screen is, nothing where the room is empty,
and how a flat screen has to be bent to lie in the hole.
   uv run --with pillow --with numpy --with scipy python art/scene/fit.py art/scene/scene.png web/pictures/scene.webp
Prints what web/src/picture.ts holds. Beside the result lies fit.png, to look at."""
import json, sys, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

src, out = sys.argv[1:3]
# In this drawing: the desk and the chair are whole however dark they are, and in these corners the sleeves come apart (across, down).
WHOLE = [[(430, 515), (1100, 515), (1260, 572), (1400, 790), (1050, 790), (1050, 1024), (440, 1024), (440, 790), (125, 800), (150, 712), (190, 645), (262, 585)]]
APART = [[(0, 0), (225, 0), (225, 100), (330, 440), (400, 600), (100, 640), (0, 640)], [(1536, 0), (1310, 0), (1310, 100), (1190, 440), (1250, 590), (1300, 780), (1100, 790), (1100, 1024), (1536, 1024)], [(40, 790), (40, 560), (300, 560), (218, 606), (168, 655), (133, 720), (114, 800)], [(0, 780), (130, 780), (440, 760), (470, 1024), (0, 1024)]]
seed = tuple(int(v) for v in sys.argv[3].split(',')) if len(sys.argv) > 3 else (260, 760)  # down, across: a dark place on the screen
im = np.asarray(Image.open(src).convert('RGB')).astype(float); H, W, _ = im.shape
far = lambda k: np.abs(im - k).max(2)
key = np.median(im[seed[0]-20:seed[0]+20, seed[1]-20:seed[1]+20].reshape(-1, 3), 0)
wall = np.median(np.concatenate([im[4:40, 4:120].reshape(-1, 3), im[4:40, -120:-4].reshape(-1, 3)]), 0)
print('screen', key, 'room', wall)

# The screen, as far as nothing lies over it
near = nd.gaussian_filter(far(key), 1) < 16
lab, _ = nd.label(near); m = nd.binary_opening(lab == lab[seed], iterations=2); lab, _ = nd.label(m); m = lab == lab[seed]
ys, xs = np.where(m); x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max(); print('seen', x0, x1, y0, y1)
span = lambda a, b: range(int(a), int(b), 3)
top = [(x, np.where(m[:, x])[0].min()) for x in span(x0+4, x1-4)]
bot = [(x, np.where(m[:, x])[0].max()) for x in span(x0+4, x1-4)]
row = lambda y: np.where(m[y])[0]
lef = [(row(y).min(), y) for y in span(y0+70, y1-2) if len(row(y))]
rig = [(row(y).max(), y) for y in span(y0+70, y1-2) if len(row(y))]
def fit(a, b, deg, lo, hi, n=60, tol=1.4):
    """A smooth line through the edge. It begins with the part between lo and hi, where nothing lies over it, and takes in what agrees."""
    a, b = np.array(a, float), np.array(b, float); w = (a-a.min())/(a.max()-a.min()); keep = (w > lo) & (w < hi)
    for _ in range(n):
        p = np.polyfit((a[keep]-W/2)/W, b[keep], deg); r = np.abs(b - np.polyval(p, (a-W/2)/W)); k = r < max(tol, 2*np.median(r[keep]))
        if (k == keep).all(): break
        keep = k
    print('  an edge: kept', keep.sum(), 'of', len(a), 'off by', r[keep].mean().round(2)); return lambda t: np.polyval(p, (np.asarray(t, float)-W/2)/W)
T, B = fit(*zip(*top), 4, 0, 1), fit(*zip(*bot), 4, .2, .8)
L, R = fit([y for x, y in lef], [x for x, y in lef], 2, 0, .8), fit([y for x, y in rig], [x for x, y in rig], 2, 0, .8)
def meet(S, E, x, y):
    for _ in range(60): x, y = S(y), E(x)
    return float(x), float(y)
c = [meet(L, T, x0, y0+60), meet(R, T, x1, y0+60), meet(L, B, x0+80, y1), meet(R, B, x1-80, y1)]; print('corners', np.round(c, 1))
cv = lambda E, a, b, s: np.stack([a+(b-a)*s, E(a+(b-a)*s)], -1)
sv = lambda S, a, b, s: np.stack([S(a+(b-a)*s), a+(b-a)*s], -1)
n = 33; u = np.linspace(0, 1, n); wt, wb = c[1][0]-c[0][0], c[3][0]-c[2][0]; q = wt/wb; s = u*q/((1-u)+u*q)  # further down is further away
t_, b_, l_, r_ = cv(T, c[0][0], c[1][0], u), cv(B, c[2][0], c[3][0], u), sv(L, c[0][1], c[2][1], s), sv(R, c[1][1], c[3][1], s)
C = np.array(c); g = np.zeros((n, n, 2))
for j in range(n):
    for i in range(n):
        a, b = u[i], s[j]; g[j, i] = (1-b)*t_[i]+b*b_[i]+(1-a)*l_[j]+a*r_[j]-((1-a)*(1-b)*C[0]+a*(1-b)*C[1]+(1-a)*b*C[2]+a*b*C[3])
bern = lambda v: np.stack([(1-v)**3, 3*(1-v)**2*v, 3*(1-v)*v*v, v**3], -1)
def patch(pts, us, vs):
    A = np.einsum('jb,ia->jiba', bern(vs), bern(us)).reshape(-1, 16); P, *_ = np.linalg.lstsq(A, pts.reshape(-1, 2), rcond=None)
    print('  a sheet: off by', np.abs(A@P-pts.reshape(-1, 2)).max().round(2)); return P
P = patch(g, u, u); at = lambda us, vs: np.einsum('jb,ia,bak->jik', bern(vs), bern(us), P.reshape(4, 4, 2))
def told(P, w, mid):
    h = w*9/16; box = dict(x=round(mid[0]-w/2, 2), y=round(mid[1]-h/2, 2), w=round(w, 2), h=round(h, 2))
    return dict(box=box, bend=((P-[box['x'], box['y']])/[box['w'], box['h']]).round(4).flatten().tolist())
glass = told(P, wt, at(np.array([.5]), np.array([.5]))[0, 0])
# The player on the page that is on it: the same sheet, a piece of it. As in web/src/site.ts.
X, Y, PW, PH = 30/1600, 30/900, 1160/1600, 652.5/900
piece = at(X+PW*u, Y+PH*u); Q = patch(piece, u, u); m_ = at(np.array([X+PW/2]), np.array([Y+PH/2]))[0, 0]
screen = told(Q, np.hypot(*(piece[n//2, -1]-piece[n//2, 0])), m_)
print('GLASS', json.dumps(glass)); print('SCREEN', json.dumps(dict(top=round(float(T(W/2)), 1), **screen)))

# What is empty lets the page through. Dark things that are drawn stay dark.
ring = np.concatenate([at(np.linspace(0, 1, 200), np.array([0]))[0], at(np.array([1]), np.linspace(0, 1, 200))[:, 0], at(np.linspace(1, 0, 200), np.array([1]))[0], at(np.array([0]), np.linspace(1, 0, 200))[:, 0]])
sheet = Image.new('L', (W*4, H*4)); ImageDraw.Draw(sheet).polygon([tuple(p) for p in ring*4], fill=255); sheet = np.asarray(sheet.resize((W, H), Image.LANCZOS))/255.
d = far(wall); quiet = nd.gaussian_filter(d, 2.2) < 26; lab, _ = nd.label(quiet)
edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])); empty = np.isin(lab, edge[edge > 0])
empty = nd.binary_dilation(empty, iterations=4)
step = lambda v, a, b: (lambda t: t*t*(3-2*t))(np.clip((v-a)/(b-a), 0, 1))
def area(shapes, soft):
    i = Image.new('L', (W, H)); [ImageDraw.Draw(i).polygon(p, fill=255) for p in shapes]; return nd.gaussian_filter(np.asarray(i)/255., soft)
grain = step(d, 8, 60)
out_a = np.where(empty, grain, 1.); out_a = out_a + (1-out_a)*area(WHOLE, 3)
# Where a sleeve comes apart, the dark between its grains goes with it: the fewer grains, the more of it.
full = nd.gaussian_filter(nd.percentile_filter(d, 88, size=13), 4); torn = np.clip((d - 10)/np.maximum(.8*full - 10, 30), 0, 1)
dense = step(nd.gaussian_filter(torn, 8), .86, .98); torn = torn + (1-torn)*dense; w = area(APART, 6); out_a = out_a*(1-w) + torn*w
over = step(far(key), 10, 50)                      # sleeves over the screen
body = nd.binary_closing(over > .5, iterations=3); lab, _ = nd.label(~body); body |= np.bincount(lab.ravel())[lab] < 500; body &= sheet > .5; over = np.maximum(over, nd.gaussian_filter(nd.binary_erosion(body, iterations=2).astype(float), .8))
a = out_a*(1-sheet) + over*sheet
k = np.where(sheet[..., None] > .5, key, wall); col = np.clip((im - k*(1-a[..., None]))/np.maximum(a[..., None], .12), 0, 255)
_, (iy, ix) = nd.distance_transform_edt(a < .5, return_indices=True)
rgba = np.dstack([col, a*255]).round().astype(np.uint8); pic = Image.fromarray(rgba, 'RGBA')
pic.save(out, quality=88, method=6, alpha_quality=95)
t = Image.new('RGBA', (W, H), (214, 178, 226, 255)); t.alpha_composite(pic); dr = ImageDraw.Draw(t)
for G, colr in ((at(u, u), (0, 0, 0, 255)), (piece, (255, 60, 30, 255))):
    for i in range(0, n, 8): dr.line([tuple(p) for p in G[i]], fill=colr); dr.line([tuple(p) for p in G[:, i]], fill=colr)
t.convert('RGB').save(sys.argv[4] if len(sys.argv) > 4 else 'fit.png')
