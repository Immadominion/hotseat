#include "look.hpp"

#include <fontconfig/fontconfig.h>
#include <libyuv.h>
#include <pango/pangofc-fontmap.h>
#include <random>
#include <stdexcept>

using std::max;
using std::min;

// ---- numbers ----

static const Rgb INK{{21 / 255.f, 22 / 255.f, 28 / 255.f}}, WHITE{{1, 1, 1}}, PAPER{{246 / 255.f, 242 / 255.f, 252 / 255.f}};
static Rgb mix(Rgb a, Rgb b, float k) {
  for (int i = 0; i < 3; i++) a.c[i] += (b.c[i] - a.c[i]) * k;
  return a;
}
static inline float step3(float a, float b, float x) {
  float t = min(1.f, max(0.f, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
static inline float boxd(float px, float py, float hx, float hy, float r) { /* distance to a round box around 0,0 */
  float qx = fabsf(px) - hx + r, qy = fabsf(py) - hy + r;
  float ox = max(qx, 0.f), oy = max(qy, 0.f);
  return sqrtf(ox * ox + oy * oy) + min(max(qx, qy), 0.f) - r;
}
static inline float red(uint32_t p) { return (float)(p >> 16 & 255); }
static inline float green(uint32_t p) { return (float)(p >> 8 & 255); }
static inline float blue(uint32_t p) { return (float)(p & 255); }
/** 0 to 255 each. */
static inline uint32_t pack(float r, float g, float b) {
  auto one = [](float v) { return (uint32_t)(int)(min(255.f, max(0.f, v)) + .5f); };
  return 0xff000000u | one(r) << 16 | one(g) << 8 | one(b);
}
/** How many work on one picture. The machine has computers to run as well. */
static constexpr int HANDS = 3;

// ---- the room ----

static constexpr int COARSE = 8;
/** One dot of the spray, in pixels. Finer than this and nothing of it is left once it has been through somebody's network. */
static constexpr int DOT = 2;

static inline float dotAt(float x, float y) { /* the same dots every time */
  auto fr = [](float v) { return v - floorf(v); };
  float a = fr(x * .1031f), b = fr(y * .1030f), c = fr(x * .0973f);
  const float d = a * (b + 33.33f) + b * (c + 33.33f) + c * (a + 33.33f);
  a += d, b += d, c += d;
  return fr((a + b) * c);
}

static constexpr int LEVELS = 1024;

void Look::room(const Air &a) {
  const int dw = (W + DOT - 1) / DOT, dh = (H + DOT - 1) / DOT;
  if (level_.empty()) {
    level_.resize((size_t)dw * dh);
    /* How much light there is: 0 is coal, a half is blue, 1 is lilac. Worked out on a small picture. */
    const int w = W / COARSE + 2, h = H / COARSE + 2;
    std::vector<float> small((size_t)w * h);
    const float whole = max((float)H, W * .6f), ex = W * .5f / whole, ey = H * .5f / whole;
    for (int j = 0; j < h; j++)
      for (int i = 0; i < w; i++) {
        float x = ((i - .5f) * COARSE - W * .5f) / whole, y = ((j - .5f) * COARSE - H * .5f) / whole;
        const float kx = x, ky = y;
        x += .03f * sinf(ky * 5) + .04f * sinf(kx * 7 + ky * 3), y += .03f * sinf(kx * 4) + .04f * sinf(kx * 5 - ky * 4 + 2);
        auto blob = [&](float cx, float cy, float rx, float ry) { return expf(-((x - cx) * (x - cx) / (rx * rx) + (y - cy) * (y - cy) / (ry * ry))); };
        float v = 1.10f * blob(-ex * 1.08f, ey * .82f, .34f, .42f) + .55f * blob(-ex * .9f, -ey * .3f, .14f, .5f) + 1.02f * blob(ex * 1.12f, ey * .1f, .27f, .42f) + .72f * blob(ex * .9f, ey * .95f, .34f, .34f) + .42f * blob(0, ey * 1.1f, .7f, .2f);
        v -= .5f * blob(0, -ey * 1.1f, .95f, .25f);
        /* What is written stands on the right, so there it stays darker. */
        v *= 1 - .62f * blob(ex * .84f, -ey * .25f, .3f, .55f);
        small[(size_t)j * w + i] = v;
      }
    for (int Y = 0; Y < dh; Y++) {
      const float v0 = (Y + .5f) * DOT / COARSE + .5f;
      const int j = (int)v0;
      const float f = v0 - j, *p = &small[(size_t)j * w], *q = p + w;
      for (int X = 0; X < dw; X++) {
        const float u0 = (X + .5f) * DOT / COARSE + .5f;
        const int i = (int)u0;
        const float g = u0 - i, r = dotAt((float)X, (float)Y);
        float v = (p[i] + (p[i + 1] - p[i]) * g) * (1 - f) + (q[i] + (q[i + 1] - q[i]) * g) * f;
        v += (r - .5f) * (.05f + .30f * step3(.05f, .4f, v) * (1 - step3(.95f, 1.3f, v)));
        level_[(size_t)Y * dw + X] = (uint16_t)(min(1.f, max(0.f, v / 1.25f)) * (LEVELS - 1));
      }
    }
  }
  if (!aired_ || !(a == air_)) {
    aired_ = true, air_ = a;
    const Rgb COAL{{.075f, .075f, .102f}}, blue = mix(Rgb{{.392f, .400f, .930f}}, a.tint, .34f), lilac = mix(Rgb{{.855f, .700f, .895f}}, mix(a.tint, WHITE, .55f), .22f), dusk = {{blue.c[0] * .55f, blue.c[1] * .55f, blue.c[2] * .55f}};
    uint32_t is[LEVELS];
    for (int i = 0; i < LEVELS; i++) {
      const float v = 1.25f * i / (LEVELS - 1);
      Rgb c = mix(COAL, dusk, step3(.10f, .38f, v));
      c = mix(c, blue, step3(.30f, .58f, v)), c = mix(c, lilac, step3(.62f, 1.02f, v));
      is[i] = pack(c.c[0] * 255, c.c[1] * 255, c.c[2] * 255);
    }
#pragma omp parallel for num_threads(HANDS)
    for (int Y = 0; Y < dh; Y++) {
      uint32_t *o = &room_[(size_t)Y * DOT * W];
      const uint16_t *l = &level_[(size_t)Y * dw];
      for (int x = 0; x < W; x++) o[x] = is[l[x / DOT]];
      for (int k = 1; k < DOT && Y * DOT + k < H; k++) memcpy(o + (size_t)k * W, o, (size_t)W * 4);
    }
  }
  memcpy(px_.data(), room_.data(), px_.size() * 4);
}

// ---- a pane of glass ----

struct Look::Tile { /* a picture at the size it is shown */
  uint64_t id = 0, used = 0;
  int w = 0, h = 0, lod = 0;
  std::vector<uint32_t> px;
};

Look::Tile &Look::tile(const Pane &p, int w, int h) {
  auto &t = tiles_[p.key];
  if (!t) t = std::make_unique<Tile>();
  t->used = turn_;
  const Frame &f = *p.screen;
  const int lod = p.blur > .004f ? max(1, (int)lround(p.blur * 32)) : 0;
  if (t->id == f.id && t->w == w && t->h == h && t->lod == lod) return *t;
  t->id = f.id, t->w = w, t->h = h, t->lod = lod;
  t->px.resize((size_t)w * h);
  /* the middle of the picture, in the shape of the pane */
  int cw = min(f.w, (int)lround((double)f.h * w / h)), ch = min(f.h, (int)lround((double)f.w * h / w));
  if (abs(cw - f.w) < 6) cw = f.w;
  if (abs(ch - f.h) < 6) ch = f.h;
  const int ox = (f.w - cw) / 2 & ~1, oy = (f.h - ch) / 2 & ~1, half = (f.w + 1) / 2;
  auto scale = [&](int tw, int th, std::vector<uint32_t> &to) {
    const int sc = (tw + 1) / 2, sh = (th + 1) / 2;
    std::vector<uint8_t> y((size_t)tw * th), u((size_t)sc * sh), v(u.size());
    libyuv::I420Scale(&f.y[(size_t)oy * f.w + ox], f.w, &f.u[(size_t)oy / 2 * half + ox / 2], half, &f.v[(size_t)oy / 2 * half + ox / 2], half, cw, ch, y.data(), tw, u.data(), sc, v.data(), sc, tw, th,
                      libyuv::kFilterBox);
    to.resize((size_t)tw * th);
    libyuv::I420ToARGB(y.data(), tw, u.data(), sc, v.data(), sc, (uint8_t *)to.data(), tw * 4, tw, th);
  };
  if (!lod) return scale(w, h, t->px), *t;
  /* Out of focus: made small, softened, and made large again. */
  const double by = pow(2., lod / 32. * 4.6);
  const int sw = max(8, (int)(w / by)), sh = max(6, (int)(h / by));
  std::vector<uint32_t> a, b((size_t)sw * sh);
  scale(sw, sh, a);
  for (int pass = 0; pass < 2; pass++) {
    for (int y = 0; y < sh; y++)
      for (int x = 0; x < sw; x++) {
        float s[3] = {0, 0, 0};
        for (int q = 0; q < 9; q++) {
          uint32_t k = a[(size_t)min(sh - 1, max(0, y + q / 3 - 1)) * sw + min(sw - 1, max(0, x + q % 3 - 1))];
          s[0] += red(k), s[1] += green(k), s[2] += blue(k);
        }
        b[(size_t)y * sw + x] = pack(s[0] / 9, s[1] / 9, s[2] / 9);
      }
    a.swap(b);
  }
  const float pale = lod / 64.f; /* and it pales as it goes */
  for (uint32_t &q : a) {
    const float v = (red(q) * .3f + green(q) * .59f + blue(q) * .11f) * .35f;
    q = pack(red(q) + (v + .58f * 255 - red(q)) * pale, green(q) + (v + .54f * 255 - green(q)) * pale, blue(q) + (v + .62f * 255 - blue(q)) * pale);
  }
  libyuv::ARGBScale((uint8_t *)a.data(), sw * 4, sw, sh, (uint8_t *)t->px.data(), w * 4, w, h, libyuv::kFilterBilinear);
  return *t;
}

void Look::pane(const Pane &p) {
  if (p.seen < .004f || p.at.w < 8 || p.at.h < 8) return;
  const float hx = p.at.w / 2, hy = p.at.h / 2, mx = p.at.x + hx, my = p.at.y + hy, seen = min(1.f, p.seen);
  const float unit = min(1.f, max(.32f, p.at.w / 880)), corner = min(p.corner, min(hx, hy)), f = max(0.f, p.frame), Hx = hx + f, Hy = hy + f, round = f > 0 ? corner + f : corner;
  const int ix = (int)floorf(p.at.x), iy = (int)floorf(p.at.y), iw = (int)ceilf(p.at.x + p.at.w) - ix, ih = (int)ceilf(p.at.y + p.at.h) - iy;
  const uint32_t *pic = p.screen && p.power > .004f ? tile(p, iw, ih).px.data() : nullptr;

  /* What becomes of the picture: some of it, over a screen that is on and shows nothing yet, and darker further back. */
  const float far = 1 - p.dim * .55f, keep = pic ? p.power * far : 0, rest = pic ? (1 - p.power) * far : far;
  static const float EMPTY[3] = {.105f, .105f, .155f}; /* nothing of it has come yet: dark glass */
  const float add[3] = {255 * EMPTY[0] * rest, 255 * EMPTY[1] * rest, 255 * EMPTY[2] * rest};

  const float over = 150 * unit + f;
  const int X0 = max(0, (int)(p.at.x - over)), X1 = min(W, (int)(p.at.x + p.at.w + over)), Y0 = max(0, (int)(p.at.y - over)), Y1 = min(H, (int)(p.at.y + p.at.h + over));
  if (X0 >= X1 || Y0 >= Y1) return;
  /* Two shadows, a wide one and a close one, and the light of the screen around it. Each is one curve across times one curve down. */
  auto edge = [](float x) {
    float a = fabsf(x);
    float q = 1 + (.278393f + (.230389f + .078108f * a * a) * a) * a;
    q *= q;
    return copysignf(1 - 1 / (q * q), x);
  };
  auto curve = [&](int from, int to, float at, float half, float s) {
    std::vector<float> v((size_t)(to - from));
    for (int i = from; i < to; i++) v[(size_t)(i - from)] = .5f * (edge((i + .5f - at + half) * .7071f / s) - edge((i + .5f - at - half) * .7071f / s));
    return v;
  };
  const auto wx = curve(X0, X1, mx, Hx - 10 * unit, 38 * unit), wy = curve(Y0, Y1, my + 30 * unit, Hy - 10 * unit, 38 * unit);
  const auto cx = curve(X0, X1, mx, Hx - unit, 8 * unit), cy = curve(Y0, Y1, my + 5 * unit, Hy - unit, 8 * unit);
  const auto gx = curve(X0, X1, mx, Hx, 46 * unit), gy = curve(Y0, Y1, my, Hy, 46 * unit);
  const float wideK = .60f * p.shadow, closeK = .38f * p.shadow, glowK = .36f * p.shadow * p.power;
  float glow[3];
  static const float NIGHT[3] = {.6f, .6f, 1};
  for (int k = 0; k < 3; k++) glow[k] = 255 * (p.colour.c[k] + (NIGHT[k] - p.colour.c[k]) * .35f);

  const bool wave = p.rt >= 0 && p.rt < 1 && pic;
  const float left = (1 - p.rt) * (1 - p.rt), aspect = hx / hy;
  const Rgb frame = p.colour;

  /** What is behind it, with its shadow and its light. */
  auto under = [&](int x, int y, const float had[3], float to[3]) {
    const float w = wx[(size_t)(x - X0)] * wy[(size_t)(y - Y0)] * wideK, c = cx[(size_t)(x - X0)] * cy[(size_t)(y - Y0)] * closeK, g = gx[(size_t)(x - X0)] * gy[(size_t)(y - Y0)] * glowK, stay = (1 - w) * (1 - c);
    for (int k = 0; k < 3; k++) to[k] = had[k] * stay + 4 * (1 - stay) + glow[k] * g;
  };
  /** The full formula, for the few pixels near the edge. */
  auto rim = [&](int x, int y, uint32_t was) -> uint32_t {
    const float px = x + .5f - mx, py = y + .5f - my, d = boxd(px, py, hx, hy, corner), D = f > 0 ? boxd(px, py, Hx, Hy, round) : d, in = step3(.5f, -.5f, D), glass = step3(.5f, -.5f, d);
    const float had[3] = {red(was), green(was), blue(was)};
    float back[3];
    under(x, y, had, back);
    const uint32_t s = pic && x >= ix && x < ix + iw && y >= iy && y < iy + ih ? pic[(size_t)(y - iy) * iw + (x - ix)] : 0;
    const float from[3] = {red(s), green(s), blue(s)}, high = step3(.2f, -1, py / Hy);
    /* The frame: a little lighter where the lamp is, its own edge caught by it, and a dark seam where the glass begins. */
    const float grain = noise_[(size_t)((y * 2654435761u >> 20) + x)] * 4, body = .90f + .16f * step3(1.1f, -1.1f, px / Hx * .4f + py / Hy), lipF = step3(-2.4f, -1.2f, D) * (.10f + .45f * high), seam = step3(3.2f, 2.0f, d);
    const float lip = f > 0 ? 0 : step3(-2.f, -1.f, d) * (.16f + .30f * high);
    float out[3];
    for (int k = 0; k < 3; k++) {
      float v = from[k] * keep + add[k];
      v += (240 - v) * lip;
      if (f > 0) {
        float b = frame.c[k] * 255 * body + grain;
        b += (255 - b) * lipF;
        b += (12 - b) * seam;
        v = b + (v - b) * glass;
      }
      out[k] = had[k] + (back[k] + (v - back[k]) * in - had[k]) * seen;
    }
    return pack(out[0], out[1], out[2]);
  };

#pragma omp parallel for num_threads(HANDS) schedule(static, 32)
  for (int y = Y0; y < Y1; y++) {
    uint32_t *o = &px_[(size_t)y * W];
    const float py = y + .5f - my, wide = wy[(size_t)(y - Y0)] * wideK, close = cy[(size_t)(y - Y0)] * closeK, shine = gy[(size_t)(y - Y0)] * glowK * seen;
    auto shadow = [&](int a, int b) {
      const float g0 = glow[0], g1 = glow[1], g2 = glow[2], *wq = wx.data() - X0, *cq = cx.data() - X0, *gq = gx.data() - X0;
#pragma omp simd
      for (int x = a; x < b; x++) {
        const float w = wq[x] * wide, c = cq[x] * close, g = gq[x] * shine, dark = (w + c - w * c) * seen, stay = 1 - dark;
        const uint32_t q = o[x];
        o[x] = 0xff000000u | (uint32_t)(int)min(255.f, red(q) * stay + 4 * dark + g0 * g + .5f) << 16 | (uint32_t)(int)min(255.f, green(q) * stay + 4 * dark + g1 * g + .5f) << 8 | (uint32_t)(int)min(255.f, blue(q) * stay + 4 * dark + g2 * g + .5f);
      }
    };
    if (py < -Hy - 1 || py > Hy + 1) {
      shadow(X0, X1);
      continue;
    }
    /* How far in the edge reaches on this row. */
    const float m = 2.3f, ay = fabsf(py), dy = ay - (hy - corner), rr = corner - m;
    const float in = ay > hy - m ? -1 : dy <= 0 ? hx - m : dy < rr ? hx - corner + sqrtf(max(0.f, rr * rr - dy * dy)) : -1;
    const int L = max(X0, (int)floorf(mx - Hx - 1)), R = min(X1, (int)ceilf(mx + Hx + 1));
    const int a = in > 0 ? max(L, (int)ceilf(mx - in)) : R, b = in > 0 ? max(a, min(R, (int)floorf(mx + in))) : R;
    shadow(X0, L), shadow(R, X1);
    for (int x = L; x < min(a, R); x++) o[x] = rim(x, y, o[x]);
    for (int x = b; x < R; x++) o[x] = rim(x, y, o[x]);
    if (a >= b) continue;

    const uint32_t *from = pic ? pic + (size_t)(y - iy) * iw - ix : nullptr;
    std::vector<uint32_t> bent;
    if (wave) { /* the glass gives a little where a hand goes in */
      bent.resize((size_t)(b - a));
      const float vy = (y + .5f - p.at.y) / p.at.h - p.ry;
      for (int x = a; x < b; x++) {
        const float vx = ((x + .5f - p.at.x) / p.at.w - p.rx) * aspect, l = sqrtf(vx * vx + vy * vy) + 1e-4f, ring = l - p.rt * 1.3f;
        uint32_t &q = bent[(size_t)(x - a)];
        if (fabsf(ring) > .27f) {
          q = from[x];
          continue;
        }
        const float e = expf(-ring * ring * 85) * left, push = e * .05f / l;
        const int fx = min(ix + iw - 1, max(ix, (int)(x + vx * push / aspect * p.at.w))), fy = min(ih - 1, max(0, (int)(y - iy + vy * push * p.at.h)));
        const uint32_t s = pic[(size_t)fy * iw + fx - ix];
        const float lift = (expf(-(ring + .055f) * (ring + .055f) * 420) * .55f + e * .16f) * left;
        auto up = [&](float v, int k) { return v + (255 * (1 - (1 - p.colour.c[k]) * .25f) - v) * lift; };
        q = pack(up(red(s), 0), up(green(s), 1), up(blue(s), 2));
      }
      from = bent.data() - a;
    }
    if (from && keep > .999f && seen > .996f) {
      memcpy(o + a, from + a, (size_t)(b - a) * 4);
      continue;
    }
    const float A = keep, a0 = add[0], a1 = add[1], a2 = add[2];
    static const uint32_t none = 0;
    const int stride = from ? 1 : 0;
    const uint32_t *src = from ? from : &none;
#pragma omp simd
    for (int x = a; x < b; x++) {
      const uint32_t s = src[x * stride], was = o[x];
      float r = red(s) * A + a0, gr = green(s) * A + a1, bl = blue(s) * A + a2;
      r = red(was) + (r - red(was)) * seen, gr = green(was) + (gr - green(was)) * seen, bl = blue(was) + (bl - blue(was)) * seen;
      o[x] = 0xff000000u | (uint32_t)(int)(min(r, 255.f) + .5f) << 16 | (uint32_t)(int)(min(gr, 255.f) + .5f) << 8 | (uint32_t)(int)(min(bl, 255.f) + .5f);
    }
  }
}

// ---- hands, arrows, lines and words: shapes, drawn with cairo ----

static void ink(cairo_t *c, Rgb v, double a = 1) { cairo_set_source_rgba(c, v.c[0], v.c[1], v.c[2], a); }
static float light(Rgb c) {
  auto one = [](float v) { return v <= .04045f ? v / 12.92f : powf((v + .055f) / 1.055f, 2.4f); };
  return .2126f * one(c.c[0]) + .7152f * one(c.c[1]) + .0722f * one(c.c[2]);
}
/** White or ink: whichever is easier to read on this colour. */
static Rgb inkOn(Rgb c) { return 1.05f / (light(c) + .05f) >= (light(c) + .05f) / (light(INK) + .05f) ? WHITE : INK; }
static void rounded(cairo_t *c, double x, double y, double w, double h, double r) {
  r = min(r, min(w, h) / 2);
  cairo_new_sub_path(c);
  cairo_arc(c, x + w - r, y + r, r, -M_PI / 2, 0);
  cairo_arc(c, x + w - r, y + h - r, r, 0, M_PI / 2);
  cairo_arc(c, x + r, y + h - r, r, M_PI / 2, M_PI);
  cairo_arc(c, x + r, y + r, r, M_PI, 3 * M_PI / 2);
  cairo_close_path(c);
}

struct Look::Run { /* letters, set */
  PangoLayout *l = nullptr;
  double wide = 0, base = 0, size = 0;
  bool painted = false; /* it may have little pictures in it, which know nothing of our ink */
  uint64_t used = 0;
  ~Run() {
    if (l) g_object_unref(l);
  }
};
Look::Run &Look::set(const std::string &s, double size, bool bold, bool even, double room) {
  char how[64];
  snprintf(how, sizeof how, "%.2f %d %.0f ", size, bold + even * 2, room);
  auto &r = runs_[how + s];
  if (!r) {
    r = std::make_unique<Run>();
    r->l = pango_layout_new(type_), r->size = size;
    for (unsigned char b : s) r->painted |= b == 0xe2 || b >= 0xf0;
    PangoFontDescription *d = pango_font_description_from_string(bold ? "Hotseat Display, Noto Sans, Noto Sans CJK SC, Noto Color Emoji, sans-serif" : "Hotseat Text, Noto Sans, Noto Sans CJK SC, Noto Color Emoji, sans-serif");
    if (bold) pango_font_description_set_weight(d, PANGO_WEIGHT_SEMIBOLD);
    pango_font_description_set_absolute_size(d, size * PANGO_SCALE);
    pango_layout_set_font_description(r->l, d);
    pango_font_description_free(d);
    pango_layout_set_single_paragraph_mode(r->l, true);
    PangoAttrList *all = pango_attr_list_new();
    if (even) pango_attr_list_insert(all, pango_attr_font_features_new("tnum")); /* so that a number that counts does not shake */
    if (bold) pango_attr_list_insert(all, pango_attr_letter_spacing_new((int)(size * -.022 * PANGO_SCALE)));
    pango_layout_set_attributes(r->l, all);
    pango_attr_list_unref(all);
    pango_layout_set_text(r->l, s.data(), (int)s.size());
    PangoRectangle box;
    pango_layout_get_extents(r->l, nullptr, &box);
    if (room > 0 && box.width > room * PANGO_SCALE) {
      pango_layout_set_width(r->l, (int)(room * PANGO_SCALE)), pango_layout_set_ellipsize(r->l, PANGO_ELLIPSIZE_END);
      pango_layout_get_extents(r->l, nullptr, &box);
    }
    r->wide = (double)box.width / PANGO_SCALE, r->base = (double)pango_layout_get_baseline(r->l) / PANGO_SCALE;
  }
  r->used = turn_;
  return *r;
}
void Look::put(Run &r, double x, double y, Rgb v, double seen) {
  const bool apart = r.painted && seen < .99;
  if (apart) cairo_push_group(c_);
  ink(c_, v, apart ? 1 : seen);
  cairo_move_to(c_, x, y + r.size * .354 - r.base); /* half of a capital's height */
  pango_cairo_show_layout(c_, r.l);
  if (apart) cairo_pop_group_to_source(c_), cairo_paint_with_alpha(c_, seen);
}

void Look::words(const std::string &s, const Words &w) {
  if (w.seen < .01f || w.size < 4 || s.empty()) return;
  const size_t tab = s.find('\t');
  const std::string two = tab == std::string::npos ? "" : s.substr(tab + 1);
  const double lead = w.dot ? w.size * 1.02 : 0, gap = w.size * .62;
  Run &a = set(s.substr(0, tab), w.size, w.bold, false, max(1., w.room - lead));
  Run *b = !two.empty() && w.room - lead - a.wide - gap > w.size * 3 ? &set(two, w.size, false, false, w.room - lead - a.wide - gap) : nullptr;
  const double wide = lead + a.wide + (b ? gap + b->wide : 0);
  const double at = w.x - (w.anchor == 1 ? wide / 2 : w.anchor == 2 ? wide : 0);
  if (w.dot) {
    ink(c_, *w.dot, w.seen);
    cairo_new_path(c_);
    cairo_arc(c_, at + w.size * .33, w.y, w.size * .33, 0, 2 * M_PI);
    cairo_fill(c_);
  }
  put(a, at + lead, w.y, w.ink, w.seen);
  if (b) put(*b, at + lead + a.wide + gap, w.y, w.ink, w.seen * .62);
}

void Look::line(float x0, float y, float x1, float left, float wide, float size, Rgb colour, float seen, const std::string &text) {
  if (seen < .01f || x1 - x0 < 8) return;
  const double len = x1 - x0;
  Run *r = text.empty() ? nullptr : &set(text, size, false, true);
  const double hole = r ? (max(r->wide, set("00", size, false, true).wide) + size * 1.3) / len : 0, full = left * (1 - hole);
  cairo_set_line_cap(c_, CAIRO_LINE_CAP_ROUND);
  cairo_set_line_width(c_, wide);
  auto part = [&](double a, double b) {
    if (b <= a) return;
    cairo_new_path(c_);
    cairo_move_to(c_, x0 + len * a, y), cairo_line_to(c_, x0 + len * b, y);
    cairo_stroke(c_);
  };
  ink(c_, PAPER, .2 * seen);
  part(full + hole, 1);
  ink(c_, colour, seen);
  if (left > 0) part(0, full);
  if (r) put(*r, x0 + len * (full + hole / 2) - r->wide / 2, y, PAPER, seen);
}

void Look::loud(const std::string &s, float x, float y, float size, float room, float seen, Rgb colour, Rgb on) {
  if (seen < .01f || size < 4) return;
  /* It grows as it lands, and letters are set once: so they are set at one size, and drawn larger or smaller. */
  const double full = max(8., floor(size / 24.) * 24.), k = size / full;
  Run &r = set(s, full, true, false, max(full * 2, room / k - full));
  const double wide = r.wide + full * .84, high = full * 1.42;
  cairo_save(c_);
  cairo_translate(c_, x, y), cairo_scale(c_, k, k);
  ink(c_, Rgb{{.02f, .02f, .04f}}, .28 * seen);
  cairo_new_path(c_), rounded(c_, -wide / 2, -high / 2 + full * .1, wide, high, high), cairo_fill(c_);
  ink(c_, colour, seen);
  cairo_new_path(c_), rounded(c_, -wide / 2, -high / 2, wide, high, high), cairo_fill(c_);
  put(r, -r.wide / 2, 0, on, seen);
  cairo_restore(c_);
}

void Look::code(float x, float y, float size, float seen, int n, const std::string &bits) {
  if (seen < .01f || n < 8 || (int)bits.size() * 8 < n * n) return;
  const double pad = size * .085, cell = (size - pad * 2) / n;
  ink(c_, PAPER, seen);
  cairo_new_path(c_), rounded(c_, x, y, size, size, size * .1), cairo_fill(c_);
  ink(c_, Rgb{{.082f, .082f, .11f}}, seen);
  cairo_new_path(c_);
  auto on = [&](int i, int j) { return bits[(size_t)(j * n + i) / 8] >> ((j * n + i) % 8) & 1; };
  for (int j = 0; j < n; j++)
    for (int i = 0; i < n; i++) {
      if (!on(i, j)) continue;
      int k = i;
      while (k < n && on(k, j)) k++;
      cairo_rectangle(c_, x + pad + i * cell, y + pad + j * cell, (k - i) * cell, cell + .25); /* no hair between two rows */
      i = k;
    }
  cairo_fill(c_);
}

/** One of the hands, in somebody's sleeve. */
cairo_surface_t *Look::arm(int kind, Rgb v) {
  const uint32_t key = (pack(v.c[0] * 255, v.c[1] * 255, v.c[2] * 255) & 0xffffff) | (uint32_t)(kind & 7) << 24;
  auto &kept = arms_[key];
  if (kept) return kept;
  const int w = cairo_image_surface_get_width(hands_) / 8, h = cairo_image_surface_get_height(hands_), x0 = (kind & 7) * w;
  cairo_surface_t *s = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, w, h);
  cairo_t *c = cairo_create(s);
  cairo_set_source_surface(c, hands_, -x0, 0), cairo_paint(c);
  cairo_destroy(c), cairo_surface_flush(s);
  auto *to = (uint32_t *)cairo_image_surface_get_data(s);
  auto *cut = (const uint32_t *)cairo_image_surface_get_data(sleeves_);
  const int a = cairo_image_surface_get_stride(s) / 4, b = cairo_image_surface_get_stride(sleeves_) / 4;
  for (int y = 0; y < h; y++)
    for (int x = 0; x < w; x++) {
      uint32_t &q = to[y * a + x];
      const float k = (cut[y * b + x0 + x] >> 24) / 255.f;
      if (k > 0) q = (q & 0xff000000u) | (pack(red(q) * (1 - k + k * v.c[0]), green(q) * (1 - k + k * v.c[1]), blue(q) * (1 - k + k * v.c[2])) & 0xffffff);
    }
  cairo_surface_mark_dirty(s);
  return kept = s;
}
void Look::hand(const Hand &p) {
  if (p.seen < .01f || p.wide < 8 || !hands_) return;
  cairo_surface_t *s = arm(p.kind, p.colour);
  const double w = cairo_image_surface_get_width(s), h = cairo_image_surface_get_height(s), k = p.wide / w;
  cairo_save(c_);
  cairo_translate(c_, p.x, p.top + h * k), cairo_rotate(c_, p.lean), cairo_scale(c_, k, k), cairo_translate(c_, -w / 2, -h);
  cairo_set_source_surface(c_, s, 0, 0);
  cairo_pattern_set_filter(cairo_get_source(c_), CAIRO_FILTER_GOOD);
  cairo_paint_with_alpha(c_, min(1.f, p.seen));
  cairo_restore(c_);
  if (p.named < .01f || p.name.empty()) return;
  const double f = p.wide * .175, high = f * 1.85;
  Run &r = set(p.name, f, true, false, p.wide * 1.9);
  const double wide = r.wide + f * 1.4, x = min<double>(W - wide - 8, max(8., p.x - wide / 2)), y = p.top - high - 6;
  ink(c_, p.colour, p.named);
  cairo_new_path(c_), rounded(c_, x, y, wide, high, high), cairo_fill(c_);
  put(r, x + f * .7, y + high / 2, inkOn(p.colour), p.named);
}

static void trace(cairo_t *c, double x, double y, double s) {
  static const double at[7][2] = {{0, 0}, {0, 1}, {.27, .76}, {.44, 1.14}, {.61, 1.065}, {.445, .69}, {.77, .69}};
  cairo_new_path(c);
  for (auto &p : at) cairo_line_to(c, x + p[0] * s, y + p[1] * s);
  cairo_close_path(c);
}
constexpr double EDGE = .18;

/** cairo has no soft shadows, so one is made for each size of arrow and kept. */
cairo_surface_t *Look::shade(int size, int soft) {
  auto &kept = shades_[size * 64 + soft];
  if (kept) return kept;
  const int pad = soft * 2, w = size * 2 + pad * 2, h = size * 2 + pad * 2;
  cairo_surface_t *s = cairo_image_surface_create(CAIRO_FORMAT_A8, w, h);
  cairo_t *c = cairo_create(s);
  trace(c, pad + size * .2, pad + size * .2, size);
  cairo_set_line_join(c, CAIRO_LINE_JOIN_ROUND);
  cairo_set_line_width(c, size * EDGE);
  cairo_stroke_preserve(c);
  cairo_fill(c);
  cairo_destroy(c);
  cairo_surface_flush(s);
  uint8_t *d = cairo_image_surface_get_data(s);
  const int st = cairo_image_surface_get_stride(s), r = max(1, soft / 2);
  std::vector<float> a((size_t)w * h), b(a.size());
  for (int y = 0; y < h; y++)
    for (int x = 0; x < w; x++) a[(size_t)y * w + x] = d[y * st + x];
  for (int pass = 0; pass < 6; pass++) {
    const int dx = pass % 2 ? 0 : 1, dy = 1 - dx;
    for (int y = 0; y < h; y++)
      for (int x = 0; x < w; x++) {
        float sum = 0;
        for (int k = -r; k <= r; k++) {
          int X = x + k * dx, Y = y + k * dy;
          if (X >= 0 && Y >= 0 && X < w && Y < h) sum += a[(size_t)Y * w + X];
        }
        b[(size_t)y * w + x] = sum / (2 * r + 1);
      }
    a.swap(b);
  }
  for (int y = 0; y < h; y++)
    for (int x = 0; x < w; x++) d[y * st + x] = (uint8_t)a[(size_t)y * w + x];
  cairo_surface_mark_dirty(s);
  return kept = s;
}

void Look::arrow(const Arrow &p) {
  if (p.seen < .01f) return;
  const double k = p.size / 28, s = p.size * (p.down ? .9 : 1) / 1.14;
  const int size = max(4, (int)lround(s)), soft = max(1, (int)lround((p.down ? 2.5 : 5) * k));
  cairo_push_group(c_);
  cairo_set_line_join(c_, CAIRO_LINE_JOIN_ROUND);
  cairo_set_source_rgba(c_, .082, .086, .157, p.down ? .22 : .34);
  cairo_mask_surface(c_, shade(size, soft), p.x - soft * 2 - size * .2 + .5 * k, p.y - soft * 2 - size * .2 + (p.down ? 1.2 : 2.5) * k);
  trace(c_, p.x, p.y, s);
  cairo_set_line_width(c_, s * EDGE);
  ink(c_, WHITE);
  cairo_stroke_preserve(c_);
  ink(c_, p.colour);
  cairo_fill(c_);
  if (p.tag && !p.name.empty()) {
    const double f = 13.5 * k, h = f * 1.85, rim = 1.5 * k;
    Run &r = set(p.name, f, true, false, f * 14);
    const double w = r.wide + f * 1.4, right = p.x + p.size * .62, x = right + w + 8 > min<double>(W, p.right) ? p.x - w - 4 * k : right, y = min(min<double>(H, p.bottom) - h - 8 * k, p.y + p.size * .92);
    ink(c_, WHITE);
    rounded(c_, x - rim, y - rim, w + rim * 2, h + rim * 2, h);
    cairo_fill(c_);
    ink(c_, p.colour);
    rounded(c_, x, y, w, h, h);
    cairo_fill(c_);
    put(r, x + f * .7, y + h * .5, inkOn(p.colour), 1);
  }
  cairo_pop_group_to_source(c_);
  cairo_paint_with_alpha(c_, p.seen);
}

// ---- beginning and end ----

static void ours(FcConfig *c, const std::string &file) {
  if (!FcConfigAppFontAddFile(c, (const FcChar8 *)file.c_str())) throw std::runtime_error("cannot read " + file);
}
Look::Look(int w, int h, const std::string &fonts, const std::string &art) : W(w), H(h), px_((size_t)w * h, 0xff13131au), room_(px_), noise_(4096 + w) {
  /* A very fine grain, always the same, so that wide soft colours do not come out in steps and the encoder has nothing to chase. */
  std::minstd_rand dice(7);
  std::uniform_real_distribution<float> u(0, 1);
  for (float &n : noise_) n = (u(dice) + u(dice) - 1) * 1.6f;
  face_ = cairo_image_surface_create_for_data((unsigned char *)px_.data(), CAIRO_FORMAT_RGB24, w, h, w * 4);
  c_ = cairo_create(face_);
  FcConfig *all = FcInitLoadConfigAndFonts();
  ours(all, fonts + "/flex.ttf"), ours(all, fonts + "/flex-bold.ttf");
  fonts_ = pango_cairo_font_map_new_for_font_type(CAIRO_FONT_TYPE_FT);
  pango_fc_font_map_set_config(PANGO_FC_FONT_MAP(fonts_), all);
  type_ = pango_font_map_create_context(fonts_);
  pango_context_set_round_glyph_positions(type_, false); /* letters stand and grow between the pixels too */
  cairo_font_options_t *o = cairo_font_options_create();
  cairo_font_options_set_antialias(o, CAIRO_ANTIALIAS_GRAY), cairo_font_options_set_hint_style(o, CAIRO_HINT_STYLE_NONE), cairo_font_options_set_hint_metrics(o, CAIRO_HINT_METRICS_OFF);
  pango_cairo_context_set_font_options(type_, o);
  cairo_font_options_destroy(o);
  hands_ = cairo_image_surface_create_from_png((art + "/hands.png").c_str()), sleeves_ = cairo_image_surface_create_from_png((art + "/sleeves.png").c_str());
  if (cairo_surface_status(hands_) || cairo_surface_status(sleeves_) || cairo_image_surface_get_format(hands_) != CAIRO_FORMAT_ARGB32 || cairo_image_surface_get_format(sleeves_) != CAIRO_FORMAT_ARGB32) throw std::runtime_error("cannot read " + art);
}
Look::~Look() {
  runs_.clear();
  for (auto &s : shades_) cairo_surface_destroy(s.second);
  for (auto &s : arms_) cairo_surface_destroy(s.second);
  g_object_unref(type_), g_object_unref(fonts_);
  cairo_surface_destroy(hands_), cairo_surface_destroy(sleeves_);
  cairo_destroy(c_), cairo_surface_destroy(face_);
}

void Look::end() {
  cairo_surface_flush(face_);
  for (auto i = tiles_.begin(); i != tiles_.end();) i = i->second->used + 90 < turn_ ? tiles_.erase(i) : std::next(i);
  if (runs_.size() > 200)
    for (auto i = runs_.begin(); i != runs_.end();) i = i->second->used + 30 < turn_ ? runs_.erase(i) : std::next(i);
  auto few = [](auto &all, size_t most) {
    if (all.size() <= most) return;
    for (auto &s : all) cairo_surface_destroy(s.second);
    all.clear();
  };
  few(shades_, 200), few(arms_, 64);
}

void toYuv(const uint32_t *px, int w, int h, uint8_t *y, int ys, uint8_t *u, uint8_t *v, int cs) {
#pragma omp parallel for num_threads(HANDS)
  for (int j = 0; j < h; j += 2) {
    const uint8_t *a = (const uint8_t *)&px[(size_t)j * w], *b = (const uint8_t *)&px[(size_t)min(h - 1, j + 1) * w];
    uint8_t *p = y + (ptrdiff_t)j * ys, *q = y + (ptrdiff_t)(j + 1) * ys, *U = u + (ptrdiff_t)(j / 2) * cs, *V = v + (ptrdiff_t)(j / 2) * cs;
#pragma omp simd
    for (int x = 0; x < w; x++) {
      p[x] = (uint8_t)(((47 * a[x * 4 + 2] + 157 * a[x * 4 + 1] + 16 * a[x * 4] + 128) >> 8) + 16);
      q[x] = (uint8_t)(((47 * b[x * 4 + 2] + 157 * b[x * 4 + 1] + 16 * b[x * 4] + 128) >> 8) + 16);
    }
#pragma omp simd
    for (int x = 0; x < w / 2; x++) {
      int B = a[x * 8] + a[x * 8 + 4] + b[x * 8] + b[x * 8 + 4], G = a[x * 8 + 1] + a[x * 8 + 5] + b[x * 8 + 1] + b[x * 8 + 5], R = a[x * 8 + 2] + a[x * 8 + 6] + b[x * 8 + 2] + b[x * 8 + 6];
      U[x] = (uint8_t)(((-26 * R - 86 * G + 112 * B + 512) >> 10) + 128);
      V[x] = (uint8_t)(((112 * R - 102 * G - 10 * B + 512) >> 10) + 128);
    }
  }
}
