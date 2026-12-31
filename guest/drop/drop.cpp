// Drop: draw something, it falls. Get the ball into the cup. Only the game itself; guest/arcade/drop.cpp puts it on the screen.
//
// It draws only when something moves, so many copies of it can run side by side. Every stroke takes the colour of the hand that
// drew it. The ball shows what it does: every few seconds it runs, misses, and goes back. It stops when somebody comes.
#include <box2d/box2d.h>
#include <cairo/cairo.h>
#include <poll.h>
#include <time.h>

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <memory>
#include <string>
#include <tuple>
#include <vector>

static constexpr int W = 1280, H = 720;
static constexpr float PX = 40;  // pixels in a metre
static constexpr float PEN = 9;  // half the width of a stroke
static constexpr float BALL = 26;
static constexpr int STROKES = 40;

struct P { float x, y; };
struct Rgb { double r, g, b; };
static Rgb rgb(uint32_t h) { return {((h >> 16) & 255) / 255.0, ((h >> 8) & 255) / 255.0, (h & 255) / 255.0}; }
static b2Vec2 m(float x, float y) { return {x / PX, y / PX}; }
static P px(b2Vec2 v) { return {v.x * PX, v.y * PX}; }

static constexpr double FALL = 9;  // how far below a thing its shadow lies
// White paper. The ball, the cup and whatever a hand draws are the only colours on it.
static constexpr uint32_t PAPER = 0xfbfafc, SHADOW = 0xe9e6f0, GROUND = 0xefecf3, INK = 0x15161c, HOT = 0xff5136;
static constexpr uint32_t LOOSE = 0xc6c0de, LOOSE2 = 0xdad6ea;  // what can be moved
static constexpr float SHOW = 6;       // seconds from one run to the next while nobody plays
static constexpr float LEFT = 600;     // after this long without anybody, a clean sheet
// A win, in seconds from the moment the ball is in: the colour starts, covers everything, goes again, is gone.
static constexpr float OPENS = 0.2f, FULL = 0.8f, GOES = 1.35f, GONE = 1.9f;
// The name comes up into its place once the colour is all around it, and is out before the colour gets back to it.
static constexpr float COMES = 0.64f, STANDS = 0.94f, LEAVES = 1.27f, OUT = 1.45f;

static double ease(double x) { return x = std::clamp(x, 0.0, 1.0), x * x * (3 - 2 * x); }
static double bright(uint32_t h) {
  auto f = [](double v) { return v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4); };
  Rgb c = rgb(h);
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
}
/** How well one reads on the other: 4.5 is enough. */
static double apart(uint32_t a, uint32_t b) {
  double x = bright(a), y = bright(b);
  return (std::max(x, y) + 0.05) / (std::min(x, y) + 0.05);
}

// ---- a line as the hand meant it ----
// A hand shakes, and the mouse only says now and then where it is. So the corners are found first, and from one corner to
// the next the line is one smooth curve. It is the same curve under the pen and after it falls.

struct Line {
  std::vector<P> way;    // close points all along it
  std::vector<P> bends;  // the same as a few cubic curves: where it starts, then three points for each
};
static constexpr float STEP = 4;   // from one point of `way` to the next
static constexpr float CALM = 22, KEEN = 12;  // how far along the line a shake is evened out: where it runs on, and where it bends

static float far(P a, P b) { return sqrtf((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y)); }

/** The same path in equal steps. Both ends stay. */
static std::vector<P> even(const std::vector<P>& v, float step) {
  float all = 0, gone = 0;
  for (size_t i = 1; i < v.size(); i++) all += far(v[i - 1], v[i]);
  int n = std::max(1, (int)lroundf(all / step));
  std::vector<P> o{v[0]};
  size_t i = 1;
  for (int k = 1; k < n; k++) {
    float want = all * k / n, d;
    while (d = far(v[i - 1], v[i]), i + 1 < v.size() && gone + d < want) gone += d, i++;
    float f = d > 0 ? std::min(1.f, (want - gone) / d) : 0;
    o.push_back({v[i - 1].x + (v[i].x - v[i - 1].x) * f, v[i - 1].y + (v[i].y - v[i - 1].y) * f});
  }
  o.push_back(v.back());
  return o;
}

/** How far q is from the straight piece between a and b. */
static float off(P q, P a, P b) {
  P d{b.x - a.x, b.y - a.y};
  float n = d.x * d.x + d.y * d.y, k = n > 0 ? std::clamp(((q.x - a.x) * d.x + (q.y - a.y) * d.y) / n, 0.f, 1.f) : 0;
  return far(q, {a.x + k * d.x, a.y + k * d.y});
}

static float turned(P a, P b, P c) {
  P u{b.x - a.x, b.y - a.y}, v{c.x - b.x, c.y - b.y};
  return atan2f(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y);
}

/** Each point moves to the middle of its neighbours, the near ones counting most. Beyond an end the path goes on turned
 *  about that end, so the end stays where it is and a straight line stays straight. With `round` it also goes on bending
 *  as it did, or a circle would be flat where it closes. */
static std::vector<P> soft(const std::vector<P>& v, float wide, bool round = false) {
  int n = v.size(), r = std::max(1, (int)ceilf(3 * wide));
  auto bend = [&](int end, int on) -> P {
    for (int h = std::min(6, (n - 1) / 2); round && h > 1; h--) {
      P a = v[end], b = v[end + on * h], c = v[end + on * 2 * h];
      if (fabsf(turned(a, b, c)) < 0.6f) return {(a.x - 2 * b.x + c.x) / (h * h), (a.y - 2 * b.y + c.y) / (h * h)};
    }
    return {0, 0};
  };
  P first = bend(0, 1), last = bend(n - 1, -1);
  std::vector<P> e(n + 2 * r), o(n);  // the path, and as much beyond each end as the widest reach
  std::copy(v.begin(), v.end(), e.begin() + r);
  for (int k = 1; k <= r; k++) {
    int past = std::min(k, n - 1);
    P a = v[past], b = v[n - 1 - past];
    e[r - k] = {2 * v[0].x - a.x + past * past * first.x, 2 * v[0].y - a.y + past * past * first.y};
    e[r + n - 1 + k] = {2 * v[n - 1].x - b.x + past * past * last.x, 2 * v[n - 1].y - b.y + past * past * last.y};
  }
  std::vector<float> w(r + 1);
  float sum = 0;
  for (int k = 0; k <= r; k++) sum += (w[k] = expf(-k * k / (2 * wide * wide))) * (k ? 2 : 1);
  for (int k = 0; k <= r; k++) w[k] /= sum;
  for (int i = 0; i < n; i++) {
    const P* q = &e[r + i];
    float x = q->x * w[0], y = q->y * w[0];
    for (int k = 1; k <= r; k++) x += (q[-k].x + q[k].x) * w[k], y += (q[-k].y + q[k].y) * w[k];
    o[i] = {x, y};
  }
  return o;
}

/** The same, but what that takes off the true bends comes back. The shake does not. */
static std::vector<P> calm(const std::vector<P>& v, float wide) {
  std::vector<P> s = soft(v, wide, true), d(v.size());
  for (size_t i = 0; i < v.size(); i++) d[i] = {v[i].x - s[i].x, v[i].y - s[i].y};
  d = soft(d, wide);
  for (size_t i = 0; i < v.size(); i++) s[i] = {s[i].x + d[i].x, s[i].y + d[i].y};
  return s;
}

/** A fast hand can go round a corner between two points. If it runs straight before and after, the corner is where the two meet. */
static std::vector<P> mended(const std::vector<P>& p) {
  std::vector<P> o;
  for (size_t i = 0; i < p.size(); i++) {
    o.push_back(p[i]);
    if (i < 2 || i + 3 >= p.size() || far(p[i], p[i + 1]) < 10) continue;
    P a = p[i - 1], b = p[i], c = p[i + 1], d = p[i + 2];
    float x = turned(a, b, c), y = turned(b, c, d), all = x + y;
    if (x * y <= 0 || fabsf(all) < 1.2f || fabsf(all) > 2.9f) continue;
    if (fabsf(turned(p[i - 2], a, b)) + fabsf(turned(c, d, p[i + 3])) > 0.25f * fabsf(all)) continue;
    // from b on along a-b, until it meets the line c-d
    P u{b.x - a.x, b.y - a.y}, v{d.x - c.x, d.y - c.y};
    float k = ((c.x - b.x) * v.y - (c.y - b.y) * v.x) / (u.x * v.y - u.y * v.x);
    P e{b.x + u.x * k, b.y + u.y * k};
    if (k > 0 && far(b, e) < 1.5f * far(a, b) && far(c, e) < 1.5f * far(c, d)) o.push_back(e);
  }
  return o;
}

static constexpr float SIDE = 22, ROUGH = 5;  // how much of a line on each side of a corner tells us it is one, and how much right at it does not

/** The tip of a corner: a hand rounds it off a little, so it lies where its two sides would meet. */
static P tip(const std::vector<P>& p, size_t from, size_t i, size_t to) {
  P mid[2], way[2];
  for (int side = 0; side < 2; side++) {
    float n = 0, x = 0, y = 0, xx = 0, xy = 0, yy = 0;
    for (size_t q = side ? i + 1 : from; q < (side ? to + 1 : i); q++)
      if (far(p[q], p[i]) >= ROUGH) {
        float a = p[q].x - p[i].x, b = p[q].y - p[i].y;
        n++, x += a, y += b, xx += a * a, xy += a * b, yy += b * b;
      }
    if (n < 3) return p[i];
    float turn = 0.5f * atan2f(2 * (xy - x * y / n), (xx - x * x / n) - (yy - y * y / n));
    mid[side] = {x / n, y / n}, way[side] = {cosf(turn), sinf(turn)};
  }
  float cross = way[0].x * way[1].y - way[0].y * way[1].x;
  if (fabsf(cross) < 0.3f) return p[i];
  float k = ((mid[1].x - mid[0].x) * way[1].y - (mid[1].y - mid[0].y) * way[1].x) / cross;
  P o{p[i].x + mid[0].x + k * way[0].x, p[i].y + mid[0].y + k * way[0].y};
  return far(o, p[i]) < 7 ? o : p[i];
}

struct Corner { size_t at; P tip; };
/** Where the hand meant a corner: it goes straight, turns in one place, and goes straight again. First and last count too. */
static std::vector<Corner> corners(const std::vector<P>& p) {
  size_t n = p.size();
  std::vector<float> turn(n, 0), bulge(n, 0);
  std::vector<size_t> from(n, 0), to(n, n - 1);
  for (size_t i = 1; i + 1 < n; i++) {
    size_t j = i, k = i;
    while (j > 0 && far(p[j], p[i]) < SIDE) j--;
    while (k + 1 < n && far(p[k], p[i]) < SIDE) k++;
    from[i] = j, to[i] = k;
    P u{p[i].x - p[j].x, p[i].y - p[j].y}, v{p[k].x - p[i].x, p[k].y - p[i].y};
    float a = far(p[i], p[j]), b = far(p[k], p[i]);
    if (a < 9 || b < 9) continue;  // too near an end to tell
    turn[i] = turned(p[j], p[i], p[k]);
    // On a tight curve the path swings out between the three points. At a corner it does not.
    float s = turn[i] < 0 ? 1 : -1, back = 0, on = 0;
    for (size_t q = j + 1; q < i; q++) back += s * (u.x * (p[q].y - p[j].y) - u.y * (p[q].x - p[j].x)) / a / (i - j - 1);
    for (size_t q = i + 1; q < k; q++) on += s * (v.x * (p[q].y - p[i].y) - v.y * (p[q].x - p[i].x)) / b / (k - i - 1);
    bulge[i] = back + on;
  }
  std::vector<Corner> o{{0, p[0]}};
  for (size_t i = 1; i + 1 < n; i++) {
    float a = fabsf(turn[i]);
    if (a < 0.8f || bulge[i] > 3.2f) continue;
    bool most = true;
    for (size_t q = from[i] + 1; q < to[i] && most; q++) most = q == i || fabsf(turn[q]) < a || (fabsf(turn[q]) == a && q > i);
    // A fast curve is a few points that all turn alike. A corner turns alone.
    float s = turn[i] < 0 ? -1 : 1, beside = std::max(s * turn[from[i]], s * turn[to[i]]);
    if (most && (a > 1.4f || beside < 0.55f * a)) o.push_back({i, tip(p, from[i], i, to[i])});
  }
  o.push_back({n - 1, p[n - 1]});
  return o;
}

/** From one corner to the next. */
static void run(const std::vector<P>& p, Line& to) {
  size_t n = p.size();
  std::vector<P> v{p[0]};
  // Beyond an end it goes on bending as it did: the mirror of c about the middle of a and b. Or straight on, if that was a sharp turn.
  auto on = [&](P a, P b, P c) -> P {
    if (n < 3 || fabsf(turned(a, b, c)) > 1) return {2 * a.x - b.x, 2 * a.y - b.y};
    float d = far(a, b), x = (b.x - a.x) / d, y = (b.y - a.y) / d;
    float k = 2 * ((c.x - (a.x + b.x) / 2) * x + (c.y - (a.y + b.y) / 2) * y);
    return {c.x - k * x, c.y - k * y};
  };
  auto at = [&](int i) -> P {
    if (i < 0) return on(p[0], p[1], p[std::min<size_t>(2, n - 1)]);
    if (i >= (int)n) return on(p[n - 1], p[n - 2], p[n > 2 ? n - 3 : 0]);
    return p[i];
  };
  // Through every point (centripetal Catmull-Rom), so a fast stroke is round between the few points it has.
  for (int i = 0; i + 1 < (int)n; i++) {
    P a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    float x = sqrtf(std::max(far(a, b), .1f)), y = sqrtf(std::max(far(b, c), .1f)), z = sqrtf(std::max(far(c, d), .1f));
    auto lean = [&](float a, float b, float c, float d, float& in, float& on) {
      in = c - b + y * ((b - a) / x - (c - a) / (x + y));
      on = c - b + y * ((d - c) / z - (d - b) / (y + z));
    };
    P in, out;
    lean(a.x, b.x, c.x, d.x, in.x, out.x), lean(a.y, b.y, c.y, d.y, in.y, out.y);
    int m = std::max(1, (int)ceilf(far(b, c) / 3));
    for (int k = 1; k <= m; k++) {
      float t = (float)k / m, tt = t * t, ttt = tt * t;
      float h0 = 2 * ttt - 3 * tt + 1, h1 = ttt - 2 * tt + t, h2 = 3 * tt - 2 * ttt, h3 = ttt - tt;
      v.push_back({h0 * b.x + h1 * in.x + h2 * c.x + h3 * out.x, h0 * b.y + h1 * in.y + h2 * c.y + h3 * out.y});
    }
  }
  // A shaking path is longer than the line it means. Calm it a little first, or its length would lie.
  v = even(v, 3);
  v = even(soft(v, std::min(2.f, v.size() / 6.f)), STEP);
  if (v.size() > 2) {
    float most = v.size() / 5.f;
    std::vector<P> easy = calm(v, std::min(CALM / STEP, most)), near = calm(v, std::min(KEEN / STEP, most));
    // Where the calmer line strays from the other, the bend was meant, and there the other one counts.
    int k = v.size(), r = CALM / STEP;
    std::vector<P> stray(k);
    for (int i = 0; i < k; i++)
      for (int j = std::max(0, i - r); j <= std::min(k - 1, i + r); j++) stray[i].x = std::max(stray[i].x, std::clamp((far(easy[j], near[j]) - 1.2f) / 1.6f, 0.f, 1.f));
    stray = soft(stray, std::min(KEEN / STEP, most));
    for (int i = 0; i < k; i++) {
      float f = std::clamp(stray[i].x, 0.f, 1.f);
      v[i] = {easy[i].x + (near[i].x - easy[i].x) * f, easy[i].y + (near[i].y - easy[i].y) * f};
    }
  }
  if (to.way.empty()) to.way = to.bends = {v[0]};
  to.way.insert(to.way.end(), v.begin() + 1, v.end());
  // The same with as few curves as will do: quick to draw.
  float step = 0;
  for (size_t i = 1; i < v.size(); i++) step += far(v[i - 1], v[i]) / (v.size() - 1);
  auto dir = [&](size_t i) -> P {
    P a = v[i ? i - 1 : 0], b = v[std::min(i + 1, v.size() - 1)];
    float d = std::max(far(a, b), 1e-3f);
    return {(b.x - a.x) / d, (b.y - a.y) / d};
  };
  for (size_t i = 0; i + 1 < v.size();)
    for (size_t k = std::min<size_t>(32, v.size() - 1 - i);; k = (k + 1) / 2) {
      P a = v[i], d = v[i + k], u = dir(i), w = dir(i + k);
      float h = k * step / 3;
      P b{a.x + u.x * h, a.y + u.y * h}, c{d.x - w.x * h, d.y - w.y * h};
      bool ok = true;
      for (size_t j = 1; j < k && ok; j++) {
        float t = (float)j / k, s = 1 - t, A = s * s * s, B = 3 * s * s * t, C = 3 * s * t * t, D = t * t * t;
        ok = far({A * a.x + B * b.x + C * c.x + D * d.x, A * a.y + B * b.y + C * c.y + D * d.y}, v[i + j]) < 0.3f;
      }
      if (!ok && k > 1) continue;
      to.bends.insert(to.bends.end(), {b, c, d});
      i += k;
      break;
    }
}

static Line meant(const std::vector<P>& pen) {
  Line o;
  if (pen.size() < 2) return o.way = o.bends = pen, o;
  std::vector<P> p = mended(pen);
  auto c = corners(p);
  for (size_t i = 1; i < c.size(); i++) {
    Corner a = c[i - 1], b = c[i];
    std::vector<P> leg{a.tip};
    for (size_t q = a.at + 1; q < b.at; q++)
      if ((i == 1 || far(p[q], a.tip) >= ROUGH) && (i + 1 == c.size() || far(p[q], b.tip) >= ROUGH)) leg.push_back(p[q]);
    leg.push_back(b.tip);
    run(leg, o);
  }
  return o;
}

// ---- levels ----

struct Bar { float x1, y1, x2, y2, half; };                  // fixed, round at both ends
struct Block { float x, y, w, h, angle; uint32_t colour; float density; int pivot; };  // moves; pivot 1 = pinned in the middle
struct Wheel { float x, y, r; float speed; uint32_t colour; };  // a turning cross
struct Stroke { std::vector<P> p; float at; };               // for the known answers: drawn this many seconds in

struct Level {
  P ball, cup;                                               // where the ball comes out; the cup, by the middle of its mouth
  std::vector<Bar> bars;
  std::vector<Stroke> answer;
  P push{0, 0};                                              // how the ball is thrown, in metres a second
  bool waits = false;                                        // the ball may rest somewhere until it is helped
  std::vector<Block> blocks{};
  std::vector<Wheel> wheels{};
  std::vector<P> shows{};                                    // how it is thrown while nobody plays: each of them just misses
};

static std::vector<Level> levels() {
  static const Bar floor{-20, 700, 1300, 700, 30};
  std::vector<Level> v;
  // a gap to cross: one line is enough
  v.push_back({{150, 250}, {930, 552}, {floor, {80, 372, 470, 468, 12}}, {{{{430, 436}, {880, 494}}, 0.2f}}});
  v.back().shows = {{0, 0}, {4, 0}, {2, 0}};
  // on a tower
  v.push_back({{520, 90}, {962, 552}, {floor}, {{{{300, 650}, {430, 110}}, 1.6f}}, {0, 0}, true});
  for (int i = 0; i < 5; i++) v.back().blocks.push_back({520, 630.f - i * 80, i % 2 ? 64.f : 150.f, 78, 0, i % 2 ? LOOSE2 : LOOSE, 0.12f, 0});
  // a wall in the way
  v.push_back({{130, 110}, {940, 552}, {floor, {60, 230, 220, 420, 12}, {220, 420, 300, 540, 12}, {300, 540, 360, 610, 12}, {360, 610, 430, 648, 12}, {430, 648, 520, 664, 12}, {650, 660, 650, 610, 18}}, {{{{470, 640}, {650, 574}, {882, 484}}, 0.1f}}});
  // a lid on it
  v.push_back({{700, 110}, {700, 552}, {floor}, {{{{560, 80}, {640, 80}, {640, 170}, {560, 170}, {560, 80}, {640, 170}}, 1.6f}}, {0, 0}, true, {{700, 482, 230, 24, 0, LOOSE, 0.3f, 0}}});
  // thrown too far
  v.push_back({{110, 330}, {780, 552}, {floor}, {{{{870, 655}, {880, 250}, {1040, 655}, {875, 655}}, 0.1f}}, {25, -8}});
  // a see-saw
  v.push_back({{372, 330}, {560, 408}, {floor, {490, 478, 630, 478, 12}, {560, 660, 560, 586, 16}}, {{{{704, 60}, {784, 60}, {784, 160}, {704, 160}, {704, 60}, {784, 160}, {704, 160}, {784, 60}, {704, 100}, {784, 100}}, 2.0f}}, {0, 0}, true, {{560, 560, 470, 22, -0.22f, LOOSE, 0.6f, 1}}});
  // a windmill
  v.push_back({{250, 130}, {1090, 552}, {floor, {110, 226, 330, 310, 12}, {850, 430, 850, 430, 14}}, {{{{300, 281}, {850, 404}, {1038, 484}}, 0.1f}}, {0, 0}, false, {}, {{590, 480, 128, -2.6f, LOOSE}}});
  return v;
}

// ---- the world ----

enum class What { Bar, Block, Wheel, Ball, Drawn };
struct Thing {
  What what;
  b2Body* body = nullptr;
  uint32_t colour = 0;
  std::vector<P> line;  // Drawn: its curves, about the body's middle, in pixels
  float w = 0, h = 0, r = 0;
  double born = 0;
};

struct Game {
  std::vector<Level> all = levels();
  int at = 0;
  std::unique_ptr<b2World> world;
  std::vector<Thing> things;
  Thing* ball = nullptr;
  std::vector<P> pen;
  bool drawing = false;
  /** Pressed on something solid. The line starts as soon as the pen comes clear of it. */
  bool waits = false;
  float drawn = 0;                 // how long the path under the pen is
  Line line;                       // and what it means
  bool redo = false;
  uint32_t hand = 0x6a5cff, pure = 0x6a5cff;  // the colour a stroke takes, and the hand's own
  std::string name;                // whose hand it is, or was last
  struct { uint32_t colour, ink; std::string name; } winner;
  struct Free { void operator()(cairo_surface_t* s) const { cairo_surface_destroy(s); } };
  std::unique_ptr<cairo_surface_t, Free> plate;  // the winner's name on their colour, drawn once
  int plateX = 0, plateY = 0;
  // Seconds, and they go on for days: a float would lose count.
  double t = 0, won = -1, restedAt = -1;
  double ahead = 0;                // how far the clock on the wall is past the last step
  float inCup = 0;
  double freeAt = 0;               // when the ball comes out of its pipe
  bool held = true;
  int misses = 0;                  // since anybody last touched it; after a few the ball waits for company
  bool company = true;             // somebody has the mouse
  double aloneAt = 0, ranAt = -9;  // since when nobody has, and when the ball last came out
  double goneAt = -1;              // a miss: the ball is on its way out
  int run = 0;
  bool dirty = true, stale = true;  // something to draw; the fixed layer must be drawn again
  int next = -1;

  const Level& level() const { return all[at]; }

  void open(int n) {
    at = (n % (int)all.size() + all.size()) % all.size();
    const Level& l = level();
    things.clear();
    things.reserve(STROKES + 64);
    world = std::make_unique<b2World>(b2Vec2(0, 24));
    drawing = waits = false;
    pen.clear();
    inCup = 0;
    misses = 0;
    goneAt = -1;
    b2BodyDef bd;
    b2Body* ground = world->CreateBody(&bd);
    for (auto& b : l.bars) bar(ground, b);
    P c = l.cup;  // the cup: two walls and a floor, wide enough to forgive
    for (Bar b : {Bar{c.x - 62, c.y - 46, c.x - 46, c.y + 72, 11}, Bar{c.x + 62, c.y - 46, c.x + 46, c.y + 72, 11}, Bar{c.x - 46, c.y + 72, c.x + 46, c.y + 72, 11}}) bar(ground, b);
    bar(ground, {-30, -400, -30, H + 200.f, 20});
    bar(ground, {W + 30.f, -400, W + 30.f, H + 200.f, 20});
    for (auto& b : l.blocks) {
      b2BodyDef d;
      d.type = b2_dynamicBody;
      d.position = m(b.x, b.y);
      d.angle = b.angle;
      b2Body* o = world->CreateBody(&d);
      b2PolygonShape s;
      s.SetAsBox(b.w / 2 / PX, b.h / 2 / PX);
      b2FixtureDef f;
      f.shape = &s;
      f.density = b.density;
      f.friction = 0.5f;
      o->CreateFixture(&f);
      if (b.pivot) {  // with a lip at the left end, so what lands there stays
        s.SetAsBox(11 / PX, 26 / PX, m(-b.w / 2 + 11, -26), 0);
        o->CreateFixture(&f);
        b2RevoluteJointDef j;
        j.Initialize(ground, o, m(b.x, b.y));
        j.enableLimit = true;
        j.lowerAngle = -0.24f;
        j.upperAngle = 0.4f;
        world->CreateJoint(&j);
      }
      things.push_back({What::Block, o, b.colour, {}, b.w, b.h, 0, -1});
    }
    for (auto& w : l.wheels) {
      b2BodyDef d;
      d.type = b2_kinematicBody;
      d.position = m(w.x, w.y);
      d.angularVelocity = w.speed;
      b2Body* o = world->CreateBody(&d);
      b2PolygonShape s;
      b2FixtureDef f;
      f.shape = &s;
      f.friction = 0.6f;
      s.SetAsBox(w.r / PX, 13 / PX);
      o->CreateFixture(&f);
      s.SetAsBox(13 / PX, w.r / PX);
      o->CreateFixture(&f);
      things.push_back({What::Wheel, o, w.colour, {}, 0, 0, w.r, -1});
    }
    putBall();
    dirty = stale = true;
  }

  void bar(b2Body* g, Bar b) {
    b2Vec2 a = m(b.x1, b.y1), c = m(b.x2, b.y2), d = c - a;
    float len = d.Length();
    b2FixtureDef f;
    f.friction = 0.6f;
    b2CircleShape s;
    s.m_radius = b.half / PX;
    f.shape = &s;
    s.m_p = a;
    g->CreateFixture(&f);
    s.m_p = c;
    g->CreateFixture(&f);
    if (len > 0.01f) {
      b2PolygonShape p;
      p.SetAsBox(len / 2, b.half / PX, 0.5f * (a + c), atan2f(d.y, d.x));
      f.shape = &p;
      g->CreateFixture(&f);
    }
  }

  void home(float wait) {
    held = true;
    goneAt = -1;
    freeAt = company ? t + wait : std::max(t + 1.2, ranAt + SHOW);
    restedAt = -1;
    ball->born = t;
    ball->body->SetTransform(m(level().ball.x, level().ball.y), 0);
    ball->body->SetLinearVelocity({0, 0});
    ball->body->SetAngularVelocity(0);
    ball->body->SetEnabled(false);
    dirty = true;
  }

  void putBall() {
    b2BodyDef d;
    d.type = b2_dynamicBody;
    d.position = m(level().ball.x, level().ball.y);
    d.angularDamping = 0.25f;
    d.bullet = true;
    b2Body* o = world->CreateBody(&d);
    b2CircleShape s;
    s.m_radius = BALL / PX;
    b2FixtureDef f;
    f.shape = &s;
    f.density = 0.9f;
    f.friction = 0.6f;
    f.restitution = 0.18f;
    o->CreateFixture(&f);
    things.push_back({What::Ball, o, HOT, {}, 0, 0, BALL, t});
    ball = &things.back();
    home(0.7f);
  }

  bool solid(P a) {
    struct Q : b2QueryCallback {
      b2Vec2 p;
      bool hit = false;
      bool ReportFixture(b2Fixture* f) override {
        if (f->TestPoint(p)) hit = true;
        return !hit;
      }
    } q;
    q.p = m(a.x, a.y);
    b2AABB box{q.p - b2Vec2(.01f, .01f), q.p + b2Vec2(.01f, .01f)};
    world->QueryAABB(&q, box);
    return q.hit;
  }
  bool crosses(P a, P b) {
    struct R : b2RayCastCallback {
      bool hit = false;
      float ReportFixture(b2Fixture* f, const b2Vec2&, const b2Vec2&, float) override {
        if (f->GetBody()->GetType() == b2_dynamicBody) return -1;
        hit = true;
        return 0;
      }
    } r;
    b2Vec2 p = m(a.x, a.y), q = m(b.x, b.y);
    if ((p - q).LengthSquared() > 1e-6f) world->RayCast(&r, p, q);
    return r.hit;
  }

  void down(P p) {
    if (won >= 0) return;
    if ((waits = solid(p))) return;
    drawing = true;
    pen = {p};
    drawn = 0;
    dirty = redo = true;
  }
  void move(P p) {
    if (waits) down(p);
    if (!drawing) return;
    P a = pen.back();
    float d = far(p, a);
    if (d < 3 || drawn > 2200) return;
    if (solid(p) || crosses(a, p)) return;
    pen.push_back(p);
    drawn += d;
    dirty = redo = true;
  }
  /** The line under the pen, as it will be when it is let go. */
  const Line& traced() {
    if (redo) line = meant(pen), redo = false;
    return line;
  }

  static void thin(const std::vector<P>& in, size_t a, size_t b, float e, std::vector<char>& keep) {
    float best = 0;
    size_t at = a;
    for (size_t i = a + 1; i < b; i++) {
      float d = off(in[i], in[a], in[b]);
      if (d > best) best = d, at = i;
    }
    if (best <= e) return;
    keep[at] = 1;
    thin(in, a, at, e, keep);
    thin(in, at, b, e, keep);
  }

  void up() {
    waits = false;
    if (!drawing) return;
    drawing = false;
    if (drawn < 6) pen.resize(1), redo = true;  // a touch, not a line
    traced();
    pen.clear();
    dirty = true;
    std::vector<P>&in = line.way, p;
    if (in.size() > 2) {
      std::vector<char> keep(in.size(), 0);
      keep.front() = keep.back() = 1;
      thin(in, 0, in.size() - 1, 1, keep);
      for (size_t i = 0; i < in.size(); i++)
        if (keep[i]) p.push_back(in[i]);
    } else
      p = in;
    // Too many? The oldest one goes.
    int n = 0;
    for (auto& x : things) n += x.what == What::Drawn;
    if (n >= STROKES)
      for (size_t i = 0; i < things.size(); i++)
        if (things[i].what == What::Drawn) {
          world->DestroyBody(things[i].body);
          things.erase(things.begin() + i);
          break;
        }
    P mid{0, 0};
    for (auto& q : p) mid.x += q.x / p.size(), mid.y += q.y / p.size();
    b2BodyDef d;
    d.type = b2_dynamicBody;
    d.position = m(mid.x, mid.y);
    b2Body* o = world->CreateBody(&d);
    b2FixtureDef f;
    f.density = 1;
    f.friction = 0.6f;
    f.restitution = 0.06f;
    float r = p.size() == 1 ? 18 : PEN;
    for (auto* v : {&p, &line.bends})
      for (auto& q : *v) q.x -= mid.x, q.y -= mid.y;
    // The ends are thinner than they look, so a ball rolls up onto a line instead of tripping on it.
    std::vector<P> q = p;
    if (q.size() > 1) {
      auto cut = [&](size_t from, size_t to) {
        float dx = q[to].x - q[from].x, dy = q[to].y - q[from].y, n = hypotf(dx, dy);
        if (n > 70) q.insert(q.begin() + std::max(from, to), P{q[from].x + dx / n * 45, q[from].y + dy / n * 45});
      };
      cut(0, 1);
      cut(q.size() - 1, q.size() - 2);
    }
    std::vector<float> along(q.size(), 0);
    for (size_t i = 1; i < q.size(); i++) along[i] = along[i - 1] + hypotf(q[i].x - q[i - 1].x, q[i].y - q[i - 1].y);
    auto half = [&](size_t i) { return q.size() == 1 ? r : std::min(PEN, 2.5f + 0.15f * std::min(along[i], along.back() - along[i])); };
    for (size_t i = 0; i < q.size(); i++) {
      b2CircleShape s;
      s.m_radius = half(i) / PX;
      s.m_p = m(q[i].x, q[i].y);
      f.shape = &s;
      o->CreateFixture(&f);
      if (!i) continue;
      b2Vec2 a = m(q[i - 1].x, q[i - 1].y), c = m(q[i].x, q[i].y), v = c - a;
      if (v.Length() < 0.05f) continue;
      b2Vec2 u = (1 / v.Length()) * v, side(-u.y, u.x);
      float h0 = half(i - 1) / PX, h1 = half(i) / PX;
      b2Vec2 four[4] = {a + h0 * side, a - h0 * side, c - h1 * side, c + h1 * side};
      b2PolygonShape k;
      k.Set(four, 4);
      f.shape = &k;
      o->CreateFixture(&f);
    }
    things.push_back({What::Drawn, o, hand, line.bends, 0, 0, r, t});
    for (auto& x : things)
      if (x.what == What::Ball) ball = &x;
  }

  /** A whole stroke at once, with some points put in between the ones given. */
  void stroke(const std::vector<P>& p, int between, bool lift = true) {
    down(p[0]);
    for (size_t j = 1; j < p.size(); j++)
      for (int s = 1; s <= between; s++) move({p[j - 1].x + (p[j].x - p[j - 1].x) * s / between, p[j - 1].y + (p[j].y - p[j - 1].y) * s / between});
    if (lift) up();
  }
  /** The colour of the hand that has the mouse. */
  void holds(uint32_t h) {
    pure = h & 0xffffff;
    // Light hands draw a little darker, or yellow would vanish on white paper.
    double light = 0.3 * (h >> 16 & 255) + 0.59 * (h >> 8 & 255) + 0.11 * (h & 255);
    hand = deeper(pure, light > 165 ? 0.84 : 1);
  }
  /** Somebody is here. */
  void touched() { misses = 0; }
  bool blank() const {
    for (auto& x : things)
      if (x.what == What::Drawn) return false;
    return true;
  }
  /** Somebody took the mouse, or nobody has it any more. What is on its way when they leave may finish. */
  void seen(bool here) {
    if (here == company) return;
    company = here;
    misses = 0;
    if (!here) {
      aloneAt = t;
      if (held) freeAt = t + 2.5;
    } else if (held) freeAt = t + 0.5;
    else if (won < 0 && !level().waits) goneAt = t;  // its own run ends here: this one is theirs
  }
  /** The ball sits in its pipe, and not because it is about to come out. */
  bool rests() const { return held && (company ? misses > 3 : t < freeAt); }
  /** Seconds until something happens by itself. */
  double quiet() const {
    double s = company ? 1 : aloneAt + LEFT - t;
    return std::max(0.0, std::min({s, held && !company ? freeAt - t : 1, 1.0}));
  }
  /** The winner's colour lies over everything and their name stands: nothing to draw until it leaves. */
  bool covered() const { return won >= 0 && t - won > STANDS + 0.05 && t - won < LEAVES; }
  void win() {
    won = t, drawing = waits = false, pen.clear();
    winner = {pure, INK, name};
    plate.reset();
    if (apart(0xffffff, pure) > apart(INK, pure)) winner.ink = 0xffffff;
    // Between the two there are a few colours on which neither reads. Those go a little deeper.
    for (double k = 0.99; apart(winner.ink, winner.colour) < 4.5; k -= 0.01) winner.ink = 0xffffff, winner.colour = deeper(pure, k);
  }

  bool still() const {
    if (won >= 0 || goneAt >= 0 || t - ball->born < 0.2) return false;
    if (!level().wheels.empty()) return rests();
    for (auto& x : things)
      if (x.body->IsEnabled() && x.body->IsAwake()) return false;
    return held ? rests() : level().waits;
  }

  void step(float dt) {
    t += dt;
    if (won >= 0) {
      if (t - won > STANDS + 0.1 && next < 0) {  // while nobody can see it
        next = at + 1;
        double keep = won;
        open(next);
        won = keep;
        freeAt = std::max(freeAt, won + GONE + 0.2);
      }
      if (t - won > GONE) won = -1, next = -1;
      if (!covered()) dirty = true;
    }
    if (held && t - ball->born < 0.2 && !covered()) dirty = true;
    if (!company && t - aloneAt > LEFT) {
      aloneAt = t;
      if (at || !blank()) return open(0);
    }
    if (goneAt >= 0) {
      dirty = true;
      if (t - goneAt > 0.16) goneAt = -1, home(0.45f);
    }
    if (held && t >= freeAt && (misses <= 3 || !company) && won < 0) {
      held = false;
      ranAt = t;
      P by = level().push;
      if (!company && !level().shows.empty() && blank()) by = level().shows[run++ % level().shows.size()];
      ball->body->SetEnabled(true);
      ball->body->SetAwake(true);
      ball->body->SetLinearVelocity({by.x, by.y});
    }
    if (!rests()) world->Step(dt, 8, 4);
    for (auto& x : things)
      if (!covered() && x.body->IsEnabled() && x.body->IsAwake()) {
        dirty = true;
        break;
      }
    if (won >= 0 || held || goneAt >= 0) return;
    P b = px(ball->body->GetPosition()), c = level().cup;
    // Whoever has just left still wins with what they drew. Only its own runs count for nothing.
    if ((company || !blank()) && fabsf(b.x - c.x) < 48 && b.y > c.y - 10 && b.y < c.y + 72) {
      inCup += dt;
      if (inCup > 0.28f) win();
      return;
    }
    inCup = 0;
    bool low = b.y > H - 30 - BALL - 24;
    bool waiting = level().waits && !low && fabsf(b.x - level().ball.x) < 70;
    bool lies = ball->body->GetLinearVelocity().Length() < 0.6f && !waiting;
    if (!lies) restedAt = -1;
    else if (restedAt < 0) restedAt = t;
    // A miss. What was drawn stays, and the ball tries again.
    if ((restedAt >= 0 && t - restedAt > 0.5) || b.y > H + 60 || b.x < -10 || b.x > W + 10) {
      misses++;
      goneAt = t;
    }
  }

  // ---- the two buttons and the row of dots ----
  static constexpr P AGAIN{1222, 58};
  P dot(int i) const { return {AGAIN.x - 62 - ((int)all.size() - 1 - i) * 34.f, AGAIN.y}; }
  bool press(P p) {
    if (won >= 0) return true;  // they are under the winner's colour
    if (hypotf(p.x - AGAIN.x, p.y - AGAIN.y) < 34) return open(at), true;
    for (int i = 0; i < (int)all.size(); i++)
      if (fabsf(p.x - dot(i).x) < 17 && fabsf(p.y - dot(i).y) < 26) return won = -1, next = -1, open(i), true;
    return false;
  }

  // ---- drawing ----
  static void ink(cairo_t* c, uint32_t h, double a = 1) {
    Rgb k = rgb(h);
    cairo_set_source_rgba(c, k.r, k.g, k.b, a);
  }
  static uint32_t deeper(uint32_t h, double k) {
    Rgb c = rgb(h);
    return ((uint32_t)(c.r * k * 255) << 16) | ((uint32_t)(c.g * k * 255) << 8) | (uint32_t)(c.b * k * 255);
  }
  static void lineBar(cairo_t* c, const Bar& b, double dy) {
    cairo_set_line_width(c, b.half * 2);
    cairo_move_to(c, b.x1, b.y1 + dy);
    cairo_line_to(c, b.x2, b.y2 + dy);
    cairo_stroke(c);
  }
  void cup(cairo_t* c, double dy) const {
    P k = level().cup;
    cairo_set_line_width(c, 22);
    cairo_move_to(c, k.x - 62, k.y - 46 + dy);
    cairo_line_to(c, k.x - 46, k.y + 72 + dy);
    cairo_line_to(c, k.x + 46, k.y + 72 + dy);
    cairo_line_to(c, k.x + 62, k.y - 46 + dy);
    cairo_stroke(c);
  }
  /** The winner's name on their colour, as big as it fits in the middle. Nothing if the face cannot write all of it. */
  void engrave() {
    constexpr double TALL = 150, WIDE = 1096, CLOSE = 0.03;
    auto* s = cairo_image_surface_create(CAIRO_FORMAT_A8, 1, 1);
    cairo_t* c = cairo_create(s);
    cairo_font_options_t* o = cairo_font_options_create();
    cairo_font_options_set_hint_style(o, CAIRO_HINT_STYLE_NONE);
    cairo_font_options_set_hint_metrics(o, CAIRO_HINT_METRICS_OFF);
    cairo_set_font_options(c, o);
    cairo_select_font_face(c, "Google Sans Flex", CAIRO_FONT_SLANT_NORMAL, CAIRO_FONT_WEIGHT_NORMAL);
    cairo_set_font_size(c, 100);
    cairo_glyph_t* g = nullptr;
    int n = 0;
    const std::string& name = winner.name;
    bool ok = cairo_scaled_font_text_to_glyphs(cairo_get_scaled_font(c), 0, 0, name.data(), name.size(), &g, &n, nullptr, nullptr, nullptr) == CAIRO_STATUS_SUCCESS && n > 0;
    for (int i = 0; ok && i < n; i++) ok = g[i].index != 0;  // 0 is the box that stands for a missing letter
    cairo_text_extents_t big{}, all{};
    if (ok) {
      cairo_text_extents(c, "H", &big);
      for (int i = 0; i < n; i++) g[i].x -= i * 100 * CLOSE;
      cairo_glyph_extents(c, g, n, &all);
      ok = all.width > 1 && big.height > 1;
    }
    if (ok) {
      double k = std::min(TALL / big.height, WIDE / all.width);
      double x = (W - k * all.width) / 2, y = (H + k * big.height) / 2;  // the left edge, and the line it stands on
      plateX = floor(x) - 2, plateY = floor(y + k * all.y_bearing) - 2;
      plate.reset(cairo_image_surface_create(CAIRO_FORMAT_RGB24, ceil(k * all.width) + 5, ceil(k * all.height) + 5));
      cairo_t* p = cairo_create(plate.get());
      cairo_set_font_options(p, o);
      cairo_set_font_face(p, cairo_get_font_face(c));
      cairo_set_font_size(p, 100 * k);
      ink(p, winner.colour);
      cairo_paint(p);
      for (int i = 0; i < n; i++) g[i].x = x - plateX + k * (g[i].x - all.x_bearing), g[i].y = y - plateY;
      ink(p, winner.ink);
      cairo_glyph_path(p, g, n);
      cairo_fill(p);
      cairo_destroy(p);
    }
    cairo_glyph_free(g);
    cairo_font_options_destroy(o);
    cairo_destroy(c);
    cairo_surface_destroy(s);
  }
  // What never moves.
  void base(cairo_t* c) const {
    const Level& l = level();
    ink(c, PAPER);
    cairo_paint(c);
    cairo_pattern_t* g = cairo_pattern_create_linear(0, 662, 0, H);  // the floor is only a soft step in the paper
    for (auto [y, h, a] : {std::tuple{0.0, GROUND, 0.0}, {0.09, GROUND, 0.6}, {0.2, GROUND, 1.0}, {1.0, 0xf4f1f6u, 1.0}}) {
      Rgb k = rgb(h);
      cairo_pattern_add_color_stop_rgba(g, y, k.r, k.g, k.b, a);
    }
    cairo_rectangle(c, 0, 662, W, H - 662);
    cairo_set_source(c, g);
    cairo_fill(c);
    cairo_pattern_destroy(g);
    cairo_set_line_cap(c, CAIRO_LINE_CAP_ROUND);
    cairo_set_line_join(c, CAIRO_LINE_JOIN_ROUND);
    for (uint32_t h : {SHADOW, INK}) {
      ink(c, h);
      for (auto& b : l.bars)
        if (b.half < 30) lineBar(c, b, h == INK ? 0 : FALL);  // the thick one is the floor
    }
    // the pipe the ball comes out of
    cairo_save(c);
    cairo_translate(c, l.ball.x, l.ball.y);
    if (l.push.x || l.push.y) cairo_rotate(c, atan2(l.push.y, l.push.x) - M_PI / 2);
    for (int k = 1; k >= 0; k--) {
      ink(c, k ? SHADOW : INK);
      cairo_save(c);
      cairo_translate(c, 0, -34 + (k && !l.push.x ? FALL : 0));
      rounded(c, 92, 34, 12);
      cairo_fill(c);
      cairo_translate(c, 0, -30);
      rounded(c, 68, 50, 12);
      cairo_fill(c);
      cairo_restore(c);
    }
    cairo_restore(c);
    // again
    ink(c, INK);
    cairo_arc(c, AGAIN.x, AGAIN.y, 26, 0, 2 * M_PI);
    cairo_fill(c);
    ink(c, PAPER);
    // Three quarters of a ring, and at its end a head that sits on the ring's own line and points along it. The rest stays open.
    const double R = 12, FROM = -0.12, TO = FROM + 1.5 * M_PI, LONG = 8, HALF = 6.2;
    cairo_set_line_width(c, 4);
    cairo_arc(c, AGAIN.x, AGAIN.y, R, FROM, TO);
    cairo_stroke(c);
    cairo_save(c);
    cairo_translate(c, AGAIN.x + R * cos(TO), AGAIN.y + R * sin(TO));
    cairo_rotate(c, TO + M_PI / 2 + LONG / R / 2);  // the ring goes on turning under it
    cairo_move_to(c, LONG, 0);
    cairo_line_to(c, -1, -HALF);
    cairo_line_to(c, -1, HALF);
    cairo_close_path(c);
    cairo_fill(c);
    cairo_restore(c);
    for (int i = 0; i < (int)all.size(); i++) {
      ink(c, INK, i == at ? 1 : 0.24);
      cairo_arc(c, dot(i).x, dot(i).y, i == at ? 11 : 8, 0, 2 * M_PI);
      cairo_fill(c);
    }
  }
  static void rounded(cairo_t* c, double w, double h, double r) {
    cairo_new_sub_path(c);
    cairo_arc(c, w / 2 - r, -h / 2 + r, r, -M_PI / 2, 0);
    cairo_arc(c, w / 2 - r, h / 2 - r, r, 0, M_PI / 2);
    cairo_arc(c, -w / 2 + r, h / 2 - r, r, M_PI / 2, M_PI);
    cairo_arc(c, -w / 2 + r, -h / 2 + r, r, M_PI, 1.5 * M_PI);
    cairo_close_path(c);
  }
  static void path(cairo_t* c, const std::vector<P>& p) {
    cairo_move_to(c, p[0].x, p[0].y);
    if (p.size() == 1) cairo_line_to(c, p[0].x + 0.01, p[0].y);
    for (size_t i = 1; i + 2 < p.size(); i += 3) cairo_curve_to(c, p[i].x, p[i].y, p[i + 1].x, p[i + 1].y, p[i + 2].x, p[i + 2].y);
  }
  void thing(cairo_t* c, const Thing& x, bool shadow) const {
    P p = px(x.body->GetPosition());
    cairo_save(c);
    cairo_translate(c, p.x, p.y + (shadow ? FALL : 0));
    double s = 1;
    if (x.what == What::Ball && x.born >= 0) s = goneAt >= 0 ? std::max(0.0, 1 - (t - goneAt) / 0.16) : std::min(1.0, 0.3 + (t - x.born) / 0.16);
    cairo_rotate(c, x.body->GetAngle());
    cairo_scale(c, s, s);
    ink(c, shadow ? SHADOW : x.colour);
    if (x.what == What::Block) {
      rounded(c, x.w, x.h, std::min(8.f, std::min(x.w, x.h) / 2 - 1));
      cairo_fill(c);
      if (x.h < 23 && x.w > 400) {
        cairo_translate(c, -x.w / 2 + 11, -20);
        rounded(c, 22, 62, 8);
        cairo_fill(c);
      }
    } else if (x.what == What::Wheel) {
      rounded(c, x.r * 2, 26, 13);
      cairo_fill(c);
      rounded(c, 26, x.r * 2, 13);
      cairo_fill(c);
      if (!shadow) {
        ink(c, INK);
        cairo_arc(c, 0, 0, 9, 0, 2 * M_PI);
        cairo_fill(c);
      }
    } else if (x.what == What::Drawn) {
      // A touch leaves a bigger dot than the pen makes. It grows into it.
      cairo_set_line_width(c, 2 * (PEN + (x.r - PEN) * ease((t - x.born) / 0.15)));
      path(c, x.line);
      cairo_stroke(c);
    } else {
      cairo_arc(c, 0, 0, x.r, 0, 2 * M_PI);
      cairo_fill(c);
      if (!shadow && x.what == What::Ball) {
        ink(c, 0xffffff, .95);
        cairo_arc(c, -8, -8, 5.5, 0, 2 * M_PI);
        cairo_fill(c);
      }
    }
    cairo_restore(c);
  }
  void draw(cairo_t* c, cairo_surface_t* fixed) {
    double k = won < 0 ? 0 : t + ahead - won;
    if (won >= 0 && !plate && !winner.name.empty()) {
      engrave();
      if (!plate) winner.name.clear();
    }
    if (won >= 0 && k >= FULL && k <= GOES) {
      ink(c, winner.colour);
      cairo_paint(c);
      return called(c, k);
    }
    // The winner's colour opens out of the cup, and closes on where the next ball is.
    bool goes = k > GOES;
    P o = goes ? level().ball : level().cup;
    double reach = 0;
    if (won >= 0) {
      for (P q : {P{0, 0}, P{W, 0}, P{0, H}, P{W, H}}) reach = std::max<double>(reach, far(q, o));
      reach *= goes ? 1 - ease((k - GOES) / (GONE - GOES)) : ease((k - OPENS) / (FULL - OPENS));
    }
    cairo_save(c);
    if (reach > 60) {  // what it covers anyway need not be drawn
      int in = reach * 0.7 - 2;
      cairo_rectangle(c, 0, 0, W, H);
      cairo_rectangle(c, lroundf(o.x) - in, lroundf(o.y) - in, 2 * in, 2 * in);
      cairo_set_fill_rule(c, CAIRO_FILL_RULE_EVEN_ODD);
      cairo_clip(c);
    }
    cairo_set_source_surface(c, fixed, 0, 0);
    cairo_paint(c);
    cairo_set_line_cap(c, CAIRO_LINE_CAP_ROUND);
    cairo_set_line_join(c, CAIRO_LINE_JOIN_ROUND);
    cairo_set_tolerance(c, 0.2);
    cairo_set_antialias(c, CAIRO_ANTIALIAS_FAST);  // shadows are too pale to show how fine their edge is
    ink(c, SHADOW);
    cup(c, FALL);
    for (auto& x : things) thing(c, x, true);
    bool pens = drawing && !pen.empty();
    if (pens) under(c, true);
    cairo_set_antialias(c, CAIRO_ANTIALIAS_DEFAULT);
    for (auto& x : things) thing(c, x, false);
    if (pens) under(c, false);
    ink(c, HOT);
    cup(c, 0);
    cairo_restore(c);
    if (reach <= 0) return;
    ink(c, winner.colour);
    cairo_arc(c, o.x, o.y, reach, 0, 2 * M_PI);
    cairo_fill(c);
    called(c, k);
  }
  /** The line under the pen, or its shadow. */
  void under(cairo_t* c, bool shadow) {
    cairo_save(c);
    if (shadow) cairo_translate(c, 0, FALL);
    ink(c, shadow ? SHADOW : hand);
    cairo_set_line_width(c, PEN * 2);
    path(c, traced().bends);
    cairo_stroke(c);
    cairo_restore(c);
  }
  /** The winner's name, k seconds after the win. It is only seen inside its own box: it comes up into it and goes out of it. */
  void called(cairo_t* c, double k) {
    if (!plate || k < COMES || k > OUT) return;
    double in = 1 - std::min(1.0, (k - COMES) / (STANDS - COMES)), out = std::max(0.0, (k - LEAVES) / (OUT - LEAVES));
    int w = cairo_image_surface_get_width(plate.get()), h = cairo_image_surface_get_height(plate.get());
    cairo_save(c);
    cairo_rectangle(c, plateX, plateY, w, h);
    cairo_clip(c);
    cairo_set_source_surface(c, plate.get(), plateX, plateY + lround(h * (in * in * in - out * out)));
    cairo_paint(c);
    cairo_restore(c);
  }
};
