// A game that is one file of JavaScript and draws on a canvas. The file may be anybody's: it gets no network, no disk, a limit
// on its memory and a limit on how long it may think, and if it stops we say why on the screen.
#include <cairo.h>
#include <cairo-ft.h>
#include <ft2build.h>
#include FT_FREETYPE_H
#include FT_COLOR_H
#include <cmath>
#include <ctime>
#include <cstdio>
#include <cstring>
#include <tuple>
#include <unordered_map>
#include "audio.hpp"
#include "show.hpp"
extern "C" {
#include "quickjs.h"
}
#define STB_IMAGE_IMPLEMENTATION
#define STBI_NO_STDIO
#define STBI_NO_HDR
#define STBI_NO_LINEAR
#include "stb_image.h"
#define MA_NO_DEVICE_IO
#define MA_NO_THREADING
#define MA_NO_ENCODING
#define MA_NO_GENERATION
#define MA_NO_ENGINE
#define MA_NO_NODE_GRAPH
#define MA_NO_RESOURCE_MANAGER
#define MINIAUDIO_IMPLEMENTATION
#include "miniaudio.h"

namespace {
const char* PRELUDE =
#include "prelude.inc"
    ;
struct Colour { double r = 0, g = 0, b = 0, a = 1; };
using Pattern = std::shared_ptr<cairo_pattern_t>;
Pattern hold(cairo_pattern_t* p) { return Pattern(p, cairo_pattern_destroy); }

bool colour(std::string s, Colour& to) {
  static std::unordered_map<std::string, Colour> known;
  if (auto i = known.find(s); i != known.end()) return to = i->second, true;
  std::string key = s, t;
  for (char c : s) if (c != ' ' || (!t.empty() && t.back() != ' ')) t += tolower(c);
  while (!t.empty() && t.back() == ' ') t.pop_back();
  Colour o;
  auto hsl = [](double h, double l, double s) {
    h = std::fmod(std::fmod(h, 360) + 360, 360) / 30;
    auto f = [&](double n) { double k = std::fmod(n + h, 12), a = s * std::min(l, 1 - l); return l - a * std::max(-1., std::min({k - 3, 9 - k, 1.})); };
    return Colour{f(0), f(8), f(4), 1};
  };
  if (t[0] == '#') {
    auto h = t.substr(1);
    if (h.find_first_not_of("0123456789abcdef") != std::string::npos) return false;
    if (h.size() == 3 || h.size() == 4) { std::string l; for (char c : h) l += c, l += c; h = l; }
    if (h.size() != 6 && h.size() != 8) return false;
    auto v = [&](int i) { return strtol(h.substr(i, 2).c_str(), nullptr, 16) / 255.; };
    o = {v(0), v(2), v(4), h.size() == 8 ? v(6) : 1};
  } else if (auto q = t.find('('); q != std::string::npos) {
    double n[4] = {0, 0, 0, 1};
    bool pc[4]{};
    int k = 0;
    for (const char* p = t.c_str() + q + 1; *p && *p != ')' && k < 4;) {
      char* e;
      double v = strtod(p, &e);
      if (e == p) { p++; continue; }
      n[k] = v, pc[k++] = *e == '%', p = e;
    }
    double a = pc[3] ? n[3] / 100 : n[3];
    if (t[0] == 'r') for (int i = 0; i < 3; i++) (&o.r)[i] = n[i] / (pc[i] ? 100 : 255);
    else if (t[0] == 'h') o = hsl(n[0], n[2] / 100, n[1] / 100);
    else if (t.rfind("oklch", 0) == 0 || t.rfind("oklab", 0) == 0) {
      double L = pc[0] ? n[0] / 100 : n[0], A = n[1], B = n[2];
      if (t[4] == 'h') A = n[1] * std::cos(n[2] * M_PI / 180), B = n[1] * std::sin(n[2] * M_PI / 180);
      double l = std::pow(L + .3963377774 * A + .2158037573 * B, 3), m = std::pow(L - .1055613458 * A - .0638541728 * B, 3), s_ = std::pow(L - .0894841775 * A - 1.291485548 * B, 3);
      auto g = [](double x) { x = std::clamp(x, 0., 1.); return x <= .0031308 ? 12.92 * x : 1.055 * std::pow(x, 1 / 2.4) - .055; };
      o = {g(4.0767416621 * l - 3.3077115913 * m + .2309699292 * s_), g(-1.2684380046 * l + 2.6097574011 * m - .3413193965 * s_), g(-.0041960863 * l - .7034186147 * m + 1.707614701 * s_), 1};
    } else return false;
    o.a = std::clamp(a, 0., 1.);
    for (int i = 0; i < 3; i++) (&o.r)[i] = std::clamp((&o.r)[i], 0., 1.);
  } else {
    static const std::unordered_map<std::string, int> names = {
#include "names.inc"
    };
    if (t == "transparent") o.a = 0;
    else if (auto i = names.find(t); i != names.end()) o = {(i->second >> 16) / 255., (i->second >> 8 & 255) / 255., (i->second & 255) / 255., 1};
    else return false;
  }
  if (known.size() > 5000) known.clear();
  return known[key] = to = o, true;
}

// ---- letters ----
struct Face {
  FT_Face ft = nullptr;
  cairo_font_face_t* cr = nullptr;
};
struct Letters {
  FT_Library lib = nullptr;
  std::map<std::string, Face> have;
  std::string folder;
  Face& get(const std::string& file) {
    auto i = have.find(file);
    if (i != have.end()) return i->second;
    Face f;
    if (!lib) FT_Init_FreeType(&lib);
    if (!FT_New_Face(lib, (folder + "/" + file).c_str(), 0, &f.ft)) f.cr = cairo_ft_font_face_create_for_ft_face(f.ft, FT_LOAD_NO_HINTING | (FT_HAS_COLOR(f.ft) ? FT_LOAD_COLOR : 0));
    return have[file] = f;
  }
  /** Is there something to see for every letter of it? */
  bool can(const std::string& t) {
    for (size_t i = 0; i < t.size();) {
      uint8_t b = t[i];
      uint32_t u = b;
      int more = b < 0x80 ? 0 : b < 0xe0 ? 1 : b < 0xf0 ? 2 : 3;
      if (more) { u = b & (0x3f >> more); for (int k = 1; k <= more && i + k < t.size(); k++) u = u << 6 | (t[i + k] & 0x3f); }
      i += more + 1;
      if (u <= 32 || u == 0xfe0f || u == 0x200d) continue;
      bool any = false;
      for (auto& f : pick("sans", 400)) if (auto& F = get(f); F.ft && FT_Get_Char_Index(F.ft, u)) { any = true; break; }
      if (!any) return false;
    }
    return true;
  }
  /** What a page would have called it, and what we have for it. */
  std::vector<std::string> pick(const std::string& family, int weight) {
    std::string f;
    for (char c : family) f += tolower(c);
    std::string one = weight >= 600 ? "sans-bold.ttf" : "sans.ttf";
    auto has = [&](const char* s) { return f.find(s) != std::string::npos; };
    if (has("press start") || has("pixel") || has("vt323") || has("silkscreen")) one = "pixel.ttf";
    else if (has("mono") || has("courier") || has("consol") || has("menlo")) one = "mono.ttf";
    else if (has("impact") || has("anton") || has("bebas") || has("oswald") || has("black") || weight >= 900) one = "display.ttf";
    else if (has("georgia") || has("times") || has("playfair") || has("garamond") || has("merriweather") || (has("serif") && !has("sans"))) one = "serif.ttf";
    else if (has("comic") || has("cursive") || has("fredoka") || has("round") || has("fantasy")) one = "round.ttf";
    return {one, "sans.ttf", "emoji.ttf", "more.ttf", "asia.ttf", "korea.ttf"};
  }
} letters;

struct Font {
  double size = 10;
  std::vector<std::string> files = {"sans.ttf"};
  bool italic = false;
};
Font font(const std::string& s) {
  static std::unordered_map<std::string, Font> known;
  if (auto i = known.find(s); i != known.end()) return i->second;
  Font f;
  int weight = 400;
  size_t i = 0;
  std::string family = "sans-serif";
  while (i < s.size()) {
    size_t e = s.find(' ', i);
    if (e == std::string::npos) e = s.size();
    auto w = s.substr(i, e - i);
    char* end;
    double n = strtod(w.c_str(), &end);
    if (w == "bold") weight = 700;
    else if (w == "italic" || w == "oblique") f.italic = true;
    else if (end != w.c_str() && *end) {
      f.size = !strncmp(end, "pt", 2) ? n * 4 / 3 : !strncmp(end, "em", 2) || !strncmp(end, "rem", 3) ? n * 16 : n;
      family = e < s.size() ? s.substr(e + 1) : family;
      break;
    } else if (end != w.c_str() && n >= 100) weight = n;
    i = e + 1;
  }
  f.files = letters.pick(family, weight);
  return known[s] = f;
}

struct Paint {
  Colour c;
  Pattern p;
};
struct State {
  Paint fill, stroke;
  double alpha = 1, blur = 0, sx = 0, sy = 0, letter = 0;
  Colour shadow{0, 0, 0, 0};
  std::string font = "10px sans-serif", fills = "#000000", strokes = "#000000", shadows = "rgba(0, 0, 0, 0)", mode = "source-over", align = "start", base = "alphabetic", cap = "butt", join = "miter";
  double wide = 1, miter = 10;
  bool smooth = true;
};
struct Surf {
  int w = 300, h = 150;
  cairo_surface_t* s = nullptr;
  cairo_t* c = nullptr;
  State now;
  std::vector<State> kept;
  bool drawn = true, still = false;
  /** Its path, put aside while a rectangle is drawn. */
  cairo_path_t* aside = nullptr;
  ~Surf() { drop(); }
  void drop() {
    if (aside) cairo_path_destroy(aside), aside = nullptr;
    if (c) cairo_destroy(c), c = nullptr;
    if (s) cairo_surface_destroy(s), s = nullptr;
  }
  void size(int w_, int h_) {
    drop();
    w = std::clamp(w_, 1, 4096), h = std::clamp(h_, 1, 4096);
    s = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, w, h), c = cairo_create(s);
    cairo_set_miter_limit(c, 10), cairo_set_line_width(c, 1), cairo_set_antialias(c, CAIRO_ANTIALIAS_FAST), cairo_set_tolerance(c, .2);
    now = State(), kept.clear();
  }
  void back() {
    if (!aside) return;
    cairo_matrix_t m;
    cairo_get_matrix(c, &m), cairo_identity_matrix(c);
    cairo_append_path(c, aside);
    cairo_set_matrix(c, &m), cairo_path_destroy(aside), aside = nullptr;
  }
  void away() {
    if (aside || !cairo_has_current_point(c)) return;
    cairo_matrix_t m;
    cairo_get_matrix(c, &m), cairo_identity_matrix(c);
    aside = cairo_copy_path(c);
    cairo_set_matrix(c, &m), cairo_new_path(c);
  }
  void source(const Paint& p) {
    if (p.p) cairo_set_source(c, p.p.get());
    else cairo_set_source_rgba(c, p.c.r, p.c.g, p.c.b, p.c.a * now.alpha);
  }
};

constexpr int BIG = 128 << 20;
JSClassID ctxId, gradId;

struct Canvas final : Show {
  JSRuntime* rt = nullptr;
  JSContext* js = nullptr;
  JSValue hands = JS_UNDEFINED, atoms[1];
  Cart cart;
  Sounds snd;
  std::map<std::string, std::vector<uint8_t>> files;
  std::string trouble;
  std::vector<std::pair<std::string, std::string>> news;
  double beat = 60;
  /** How long a frame of it takes, evened out, in seconds of this thread's work. */
  double heavy = 0;
  bool begun = false, again = false, asked = false;
  double since = 0, asked_ = 0, leap = 0;
  int ran = 0, rest = 0;
  bool fresh = true;
  static Canvas* of(JSContext* c) { return (Canvas*)JS_GetContextOpaque(c); }

  double pace() const override { return beat; }
  bool said(std::string& a, std::string& b) override {
    if (news.empty()) return false;
    std::tie(a, b) = news.front(), news.erase(news.begin());
    return true;
  }
  /** What this thread has worked, in seconds. A computer that is busy with something else is never held against a game. */
  static double worked() {
    timespec t;
    clock_gettime(CLOCK_THREAD_CPUTIME_ID, &t);
    return t.tv_sec + t.tv_nsec / 1e9;
  }
  /** Asked again and again while a game thinks. A computer that is copied stands still for a moment and its clocks leap, once: so the
   *  longest gap between two questions is forgiven, and only that one. Everything else counts, our own drawing for the game too. */
  static int patience(JSContext*, void* o) {
    auto& c = *(Canvas*)o;
    double t = worked(), gap = t - c.asked_;
    c.asked_ = t;
    if (gap > .05) c.leap = std::max(c.leap, gap);
    return t - c.since - c.leap > (c.begun ? 2.5 : 8);
  }
  void think() { since = asked_ = worked(), leap = 0; }
  /** The engine asks every ten thousand steps, and a step may be a large picture to draw. So our own drawing asks as well. */
  int drawn_ = 0;
  static bool enough(JSContext* c, int weight = 1) {
    auto o = of(c);
    if ((o->drawn_ += weight) < 16) return false;
    o->drawn_ = 0;
    if (!patience(c, o)) return false;
    JS_ThrowInternalError(c, "interrupted");
    JSValue e = JS_GetException(c);
    JS_SetUncatchableError(c, e), JS_Throw(c, e);
    return true;
  }

  /** Something went wrong in the game. The first time is what matters. */
  void wrong(JSValue e) {
    if (!trouble.empty()) return;
    auto text = [&](JSValue v) { auto s = JS_ToCString(js, v); std::string o = s ? s : "?"; if (s) JS_FreeCString(js, s); return o; };
    std::string t = text(e), line;
    if (JS_IsError(e)) {
      JSValue st = JS_GetPropertyStr(js, e, "stack");
      auto s = text(st);
      JS_FreeValue(js, st);
      if (auto i = s.find("game.js:"); i != std::string::npos) line = "line " + std::to_string(atoi(s.c_str() + i + 8));
    }
    if (t.find("interrupted") != std::string::npos) t = "It thought for too long and was stopped";
    trouble = t.substr(0, 300) + (line.empty() ? "" : ", " + line);
    news.push_back({"trouble", trouble});
    fprintf(stderr, "game: %s\n", trouble.c_str());
  }
  void pump() {
    JSContext* c;
    for (int i = 0, r; i < 2000 && (r = JS_ExecutePendingJob(rt, &c)); i++)
      if (r < 0) { JSValue e = JS_GetException(js); wrong(e), JS_FreeValue(js, e); }
  }
  template <class... T> void call(const char* k, T... a) {
    if (!trouble.empty() || JS_IsUndefined(hands)) return;
    think();
    JSValue f = JS_GetPropertyStr(js, hands, k), v[] = {a..., JS_UNDEFINED};
    JSValue r = JS_Call(js, f, hands, sizeof...(a), v);
    if (JS_IsException(r)) { JSValue e = JS_GetException(js); wrong(e), JS_FreeValue(js, e); }
    JS_FreeValue(js, r), JS_FreeValue(js, f);
    for (size_t i = 0; i < sizeof...(a); i++) JS_FreeValue(js, v[i]);
    pump();
  }
  void step() override {
    if (again) again = false, start();
    /* One that ran well for a while and then fell over begins again by itself. One that cannot even begin says why, and stays so. */
    if (trouble.empty()) ran++;
    else if (ran > beat * 20 && ++rest > beat * 5) ran = rest = 0, start(), trouble.empty() ? news.push_back({"on", "again"}) : void();
    double t = worked();
    call("step", JS_NewFloat64(js, 1000 / beat));
    fresh = true;
    // One that cannot do sixty in a second does thirty, evenly. More than that never leaves this computer anyway.
    heavy += (std::min(worked() - t, .1) - heavy) * .02;
    if (heavy > .011 && ran > 120 && beat > 30 && !asked) beat = 30;
  }
  void mouse(float x, float y) override { call("mouse", JS_NewFloat64(js, x * SW), JS_NewFloat64(js, y * SH)); }
  void button(int b, bool d) override { call("button", JS_NewInt32(js, b), JS_NewBool(js, d)); }
  void wheel(int d) override { call("wheel", JS_NewInt32(js, d)); }
  void key(uint32_t s, bool d) override { call("key", JS_NewUint32(js, s), JS_NewBool(js, d)); }
  void pad(int n, uint16_t m) override { call("pad", JS_NewInt32(js, n), JS_NewInt32(js, m)); }
  void point(int n, float x, float y, bool d) override { call("point", JS_NewInt32(js, n), JS_NewFloat64(js, x * SW), JS_NewFloat64(js, y * SH), JS_NewBool(js, d)); }
  Who seats[PADS];
  std::string wanted;
  bool told = false;
  void asks(const std::string& s) override {
    if (s == wanted && told) return;
    wanted = s, told = true;
    // As with names: what these letters cannot write is left out here, and the page and the stream still show it.
    auto t = letters.can(s) ? s : std::string();
    call("note", JS_NewStringLen(js, t.data(), t.size()));
  }
  void who(int n, const Who& w) override {
    if (n < 0 || n >= PADS) return;
    seats[n] = w;
    char h[8];
    snprintf(h, sizeof h, "#%06x", w.rgb & 0xffffff);
    // Arabic, Hebrew, Thai and the letters of India are more than one picture after another. The page and the stream can write them,
    // and in here such a name is a number.
    auto name = letters.can(w.name) ? w.name : "Player " + std::to_string(n + 1);
    call("who", JS_NewInt32(js, n), JS_NewStringLen(js, name.data(), name.size()), JS_NewString(js, h), JS_NewBool(js, w.here));
  }
  double heardTo = 0;
  void sound(std::vector<int16_t>& to) override {
    heardTo += RATE / beat;
    while (heardTo >= Sounds::Q) snd.more(to), heardTo -= Sounds::Q;
  }

  cairo_surface_t* face = nullptr;
  void repeats() override { fresh = true; }
  const uint32_t* look() override {
    if (!fresh) return nullptr;
    fresh = false;
    if (trouble.empty()) {
      JSValue f = JS_GetPropertyStr(js, hands, "front"), v = JS_Call(js, f, hands, 0, nullptr);
      auto s = (Surf*)JS_GetOpaque(v, ctxId);
      // Its own canvas, as it is. What can be seen through is black behind, and that is what its colours are already.
      const uint32_t* it = nullptr;
      if (s && s->w == SW && s->h == SH && cairo_image_surface_get_stride(s->s) == SW * 4) cairo_surface_flush(s->s), it = (const uint32_t*)cairo_image_surface_get_data(s->s);
      JS_FreeValue(js, v), JS_FreeValue(js, f);
      if (it) return it;
    }
    if (!face) face = cairo_image_surface_create(CAIRO_FORMAT_RGB24, SW, SH);
    cairo_t* c = cairo_create(face);
    if (!trouble.empty()) note(c);
    else {
      JSValue f = JS_GetPropertyStr(js, hands, "front"), v = JS_Call(js, f, hands, 0, nullptr);
      auto s = (Surf*)JS_GetOpaque(v, ctxId);
      cairo_set_source_rgb(c, .05, .05, .07), cairo_paint(c);
      if (s) {
        double k = std::min(double(SW) / s->w, double(SH) / s->h);
        cairo_translate(c, (SW - s->w * k) / 2, (SH - s->h * k) / 2), cairo_scale(c, k, k), cairo_set_source_surface(c, s->s, 0, 0);
        cairo_pattern_set_filter(cairo_get_source(c), k >= 2 && k == std::floor(k) ? CAIRO_FILTER_NEAREST : CAIRO_FILTER_GOOD), cairo_paint(c);
      }
      JS_FreeValue(js, v), JS_FreeValue(js, f);
    }
    cairo_destroy(c), cairo_surface_flush(face);
    return (const uint32_t*)cairo_image_surface_get_data(face);
  }
  void note(cairo_t* c) {
    cairo_set_source_rgb(c, .07, .07, .1), cairo_paint(c);
    cairo_set_source_rgb(c, 1, .32, .21), cairo_arc(c, 92, 300, 14, 0, 7), cairo_fill(c);
    auto& f = letters.get("sans-bold.ttf");
    if (f.cr) cairo_set_font_face(c, f.cr);
    cairo_set_source_rgb(c, .96, .95, .99), cairo_set_font_size(c, 44), cairo_move_to(c, 124, 316), cairo_show_text(c, "This game stopped");
    auto& g = letters.get("mono.ttf");
    if (g.cr) cairo_set_font_face(c, g.cr);
    cairo_set_font_size(c, 24), cairo_set_source_rgb(c, .73, .7, .8);
    int y = 372;
    for (size_t i = 0; i < trouble.size() && y < 600; i += 76, y += 36) cairo_move_to(c, 78, y), cairo_show_text(c, trouble.substr(i, 76).c_str());
  }

  // ---- what the prelude asks for ----
#define FN(name) static JSValue name([[maybe_unused]] JSContext* c, [[maybe_unused]] JSValue self, [[maybe_unused]] int n, [[maybe_unused]] JSValue* a)
  static double num(JSContext* c, JSValue v) { double d = 0; JS_ToFloat64(c, &d, v); return std::isfinite(d) ? d : 0; }
  /** Put in without asking anybody: a setter a game has hung on every list is not run. */
  static JSValue list(JSContext* c, const std::vector<double>& all) { JSValue o = JS_NewArray(c); for (size_t i = 0; i < all.size(); i++) JS_DefinePropertyValueUint32(c, o, i, JS_NewFloat64(c, all[i]), JS_PROP_C_W_E); return o; }
  static int whole(JSContext* c, JSValue v) { return int(std::clamp(num(c, v), -1e8, 1e8)); }
  /** Do so many things of a size fit in a block of bytes, from a place in it on? */
  static bool within(double from, size_t many, size_t size, size_t all) { return from >= 0 && from <= double(all) && from == std::floor(from) && size_t(from) % size == 0 && many <= (all - size_t(from)) / size; }
  static std::string str(JSContext* c, JSValue v) { size_t n; auto s = JS_ToCStringLen(c, &n, v); std::string o(s ? s : "", s ? n : 0); if (s) JS_FreeCString(c, s); return o; }
  static Surf* surf(JSValue v) { return (Surf*)JS_GetOpaque(v, ctxId); }
  static JSValue wrap(JSContext* c, Surf* s) {
    JSValue o = JS_NewObjectClass(c, ctxId);
    JS_SetOpaque(o, s);
    JS_DefinePropertyValueStr(c, o, "w", JS_NewInt32(c, s->w), JS_PROP_WRITABLE), JS_DefinePropertyValueStr(c, o, "h", JS_NewInt32(c, s->h), JS_PROP_WRITABLE);
    return o;
  }
  FN(newSurface) { if (enough(c, 8)) return JS_EXCEPTION; auto s = new Surf; s->size(whole(c, a[0]), whole(c, a[1])); return wrap(c, s); }
  FN(sized) { if (enough(c, 8)) return JS_EXCEPTION; int w = whole(c, a[1]), h = whole(c, a[2]); if (auto s = surf(a[0])) s->size(w, h); return JS_UNDEFINED; }
  static std::vector<uint8_t> bytes(JSContext* c, const std::string& url) {
    std::vector<uint8_t> o;
    if (url.rfind("data:", 0) == 0) {
      auto q = url.find(',');
      if (q == std::string::npos) return o;
      bool b64 = url.find(";base64") < q;
      static int8_t t[256], made = 0;
      if (!made) { memset(t, -1, 256); int i = 0; for (char x : std::string("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/")) t[(int)x] = i++; t['-'] = 62, t['_'] = 63, made = 1; }
      uint32_t v = 0;
      int k = 0;
      for (size_t i = q + 1; i < url.size(); i++)
        if (!b64) o.push_back(url[i] == '%' && i + 2 < url.size() ? strtol(url.substr((i += 2) - 1, 2).c_str(), nullptr, 16) : url[i]);
        else if (int d = t[(uint8_t)url[i]]; d >= 0) { v = v << 6 | d, k += 6; if (k >= 8) o.push_back(v >> (k -= 8) & 255); }
      return o;
    }
    auto name = url.substr(0, url.find_first_of("?#"));
    while (name.rfind("./", 0) == 0) name = name.substr(2);
    if (!name.empty() && name[0] == '/') name = name.substr(1);
    auto& f = of(c)->files;
    if (auto i = f.find(name); i != f.end()) return i->second;
    // A picture in a folder beside it, as good as any other way of writing it.
    for (auto& [k, v] : f) if (k.size() > name.size() && !name.empty() && k.compare(k.size() - name.size() - 1, std::string::npos, "/" + name) == 0) return v;
    return o;
  }
  FN(picture) { if (enough(c, 8)) return JS_EXCEPTION;
    auto b = bytes(c, str(c, a[0]));
    int w, h, k;
    if (b.empty() || !stbi_info_from_memory(b.data(), b.size(), &w, &h, &k) || w > 8192 || h > 8192 || (long)w * h > 32e6) return JS_NULL;
    auto p = stbi_load_from_memory(b.data(), b.size(), &w, &h, &k, 4);
    if (!p) return JS_NULL;
    auto s = new Surf;
    s->w = w, s->h = h, s->s = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, w, h), s->c = cairo_create(s->s);
    auto d = cairo_image_surface_get_data(s->s);
    int st = cairo_image_surface_get_stride(s->s);
    for (int y = 0; y < h; y++)
      for (int x = 0; x < w; x++) {
        auto q = p + (y * w + x) * 4;
        uint32_t al = q[3];
        auto m = [&](int v) { return (v * al + 127) / 255; };
        ((uint32_t*)(d + y * st))[x] = al << 24 | m(q[0]) << 16 | m(q[1]) << 8 | m(q[2]);
      }
    cairo_surface_mark_dirty(s->s), stbi_image_free(p);
    return wrap(c, s);
  }
  FN(file) { auto b = bytes(c, str(c, a[0])); return b.empty() ? JS_NULL : JS_NewArrayBufferCopy(c, b.data(), b.size()); }
  FN(text) { size_t k; auto p = JS_GetArrayBuffer(c, &k, a[0]); return p ? JS_NewStringLen(c, (char*)p, k) : JS_NewString(c, ""); }
  FN(wave) { if (enough(c, 8)) return JS_EXCEPTION;
    size_t k;
    auto p = JS_GetArrayBuffer(c, &k, a[0]);
    if (!p) return JS_NULL;
    auto conf = ma_decoder_config_init(ma_format_f32, 2, RATE);
    ma_decoder d;
    if (ma_decoder_init_memory(p, k, &conf, &d) != MA_SUCCESS) return JS_NULL;
    std::vector<float> all, some(8192);
    for (ma_uint64 got; ma_decoder_read_pcm_frames(&d, some.data(), 4096, &got) == MA_SUCCESS && got && all.size() < RATE * 2 * 300;) all.insert(all.end(), some.begin(), some.begin() + got * 2);
    ma_decoder_uninit(&d);
    size_t len = all.size() / 2;
    JSValue o = JS_NewObject(c), l = JS_NewArray(c);
    std::vector<float> one(len);
    for (int ch = 0; ch < 2; ch++) { for (size_t i = 0; i < len; i++) one[i] = all[i * 2 + ch]; JS_SetPropertyUint32(c, l, ch, JS_NewArrayBufferCopy(c, (uint8_t*)one.data(), len * 4)); }
    JS_SetPropertyStr(c, o, "channels", JS_NewInt32(c, 2)), JS_SetPropertyStr(c, o, "length", JS_NewInt64(c, len)), JS_SetPropertyStr(c, o, "rate", JS_NewInt32(c, RATE)), JS_SetPropertyStr(c, o, "data", l);
    return o;
  }
  FN(logs) { fprintf(stderr, "game %s: %.400s\n", str(c, a[0]).c_str(), str(c, a[1]).c_str()); return JS_UNDEFINED; }
  FN(wrongs) { of(c)->wrong(a[0]); return JS_UNDEFINED; }
  FN(newsy) { if (of(c)->news.size() < 64) of(c)->news.push_back({str(c, a[0]), str(c, a[1]).substr(0, 60)}); return JS_UNDEFINED; }
  FN(anew) { of(c)->again = true; return JS_UNDEFINED; }
  FN(where) { double x = 0, y = 0; if (auto s = surf(a[0])) s->back(), cairo_get_current_point(s->c, &x, &y); return list(c, {x, y}); }
  FN(matrix) { cairo_matrix_t m; cairo_matrix_init_identity(&m); if (auto s = surf(a[0])) cairo_get_matrix(s->c, &m); return list(c, {m.xx, m.yx, m.xy, m.yy, m.x0, m.y0}); }
  FN(read) { if (enough(c, 8)) return JS_EXCEPTION;
    int x = whole(c, a[1]), y = whole(c, a[2]), w = std::clamp(whole(c, a[3]), 1, 4096), h = std::clamp(whole(c, a[4]), 1, 4096);
    auto s = surf(a[0]);
    std::vector<uint8_t> o(size_t(w) * h * 4);
    if (s) {
      cairo_surface_flush(s->s);
      auto d = cairo_image_surface_get_data(s->s);
      int st = cairo_image_surface_get_stride(s->s);
      for (int j = 0; j < h; j++)
        for (int i = 0; i < w; i++) {
          if (x + i < 0 || y + j < 0 || x + i >= s->w || y + j >= s->h) continue;
          uint32_t p = ((uint32_t*)(d + (y + j) * st))[x + i], al = p >> 24;
          auto q = &o[(size_t(j) * w + i) * 4];
          if (al) q[0] = std::min(255u, (p >> 16 & 255) * 255 / al), q[1] = std::min(255u, (p >> 8 & 255) * 255 / al), q[2] = std::min(255u, (p & 255) * 255 / al), q[3] = al;
        }
    }
    return JS_NewArrayBufferCopy(c, o.data(), o.size());
  }
  FN(write) { if (enough(c, 8)) return JS_EXCEPTION;
    // The numbers first: reading one can run the game's own code, and that can take the bytes away.
    int x = whole(c, a[3]), y = whole(c, a[4]), w = whole(c, a[5]), h = whole(c, a[6]);
    double off = num(c, a[2]);
    auto s = surf(a[0]);
    size_t k = 0;
    auto p = JS_GetArrayBuffer(c, &k, a[1]);
    if (!s || !p || w < 1 || h < 1 || !within(off, size_t(w) * h, 4, k)) return JS_UNDEFINED;
    size_t from = off;
    p += from, cairo_surface_flush(s->s);
    auto d = cairo_image_surface_get_data(s->s);
    int st = cairo_image_surface_get_stride(s->s);
    for (int j = 0; j < h; j++)
      for (int i = 0; i < w; i++) {
        if (x + i < 0 || y + j < 0 || x + i >= s->w || y + j >= s->h) continue;
        auto q = p + (size_t(j) * w + i) * 4;
        uint32_t al = q[3];
        auto m = [&](uint32_t v) { return al == 255 ? v : (v * al + 127) / 255; };
        ((uint32_t*)(d + (y + j) * st))[x + i] = al << 24 | m(q[0]) << 16 | m(q[1]) << 8 | m(q[2]);
      }
    cairo_surface_mark_dirty(s->s);
    return JS_UNDEFINED;
  }

  // ---- drawing ----
  /** Whatever is drawn, first its shadow: the same thing in one colour, small and soft. */
  template <class F> static void shadowed(Surf* s, F shape) {
    auto& n = s->now;
    if (n.shadow.a <= 0 || (n.blur <= 0 && !n.sx && !n.sy)) return;
    double x0, y0, x1, y1;
    cairo_clip_extents(s->c, &x0, &y0, &x1, &y1);
    double q = std::max(1., n.blur / 5), r = n.blur;
    // Only as much of it as there is.
    double bx, by, ex, ey;
    shape(s->c, 0, &bx, &by, &ex, &ey);
    bx = std::max(bx - r - 2, -n.sx - 2), by = std::max(by - r - 2, -n.sy - 2), ex = std::min(ex + r + 2, s->w - n.sx + 2), ey = std::min(ey + r + 2, s->h - n.sy + 2);
    int w = std::ceil((ex - bx) / q), h = std::ceil((ey - by) / q);
    if (w < 1 || h < 1 || w > 3000 || h > 3000) return;
    cairo_surface_t* m = cairo_image_surface_create(CAIRO_FORMAT_A8, w, h);
    cairo_t* c = cairo_create(m);
    cairo_matrix_t at;
    cairo_get_matrix(s->c, &at);
    cairo_scale(c, 1 / q, 1 / q), cairo_translate(c, -bx, -by), cairo_transform(c, &at);
    cairo_set_line_width(c, n.wide), cairo_set_line_cap(c, cairo_get_line_cap(s->c)), cairo_set_line_join(c, cairo_get_line_join(s->c));
    shape(c, 1, nullptr, nullptr, nullptr, nullptr);
    cairo_destroy(c), cairo_surface_flush(m);
    int rad = std::max(0., std::round(r / q * .55));
    if (rad) {
      auto d = cairo_image_surface_get_data(m);
      int st = cairo_image_surface_get_stride(m);
      std::vector<uint8_t> t(std::max(w, h));
      auto run = [&](uint8_t* p, int step, int len) {
        int sum = 0, W2 = rad * 2 + 1;
        for (int i = 0; i < len; i++) t[i] = p[i * step];
        for (int i = -rad; i <= rad; i++) sum += i >= 0 && i < len ? t[i] : 0;
        for (int i = 0; i < len; i++) { p[i * step] = sum / W2; sum += (i + rad + 1 < len ? t[i + rad + 1] : 0) - (i - rad >= 0 ? t[i - rad] : 0); }
      };
      for (int k = 0; k < 3; k++) { for (int y = 0; y < h; y++) run(d + y * st, 1, w); for (int x = 0; x < w; x++) run(d + x, st, h); }
      cairo_surface_mark_dirty(m);
    }
    cairo_save(s->c), cairo_identity_matrix(s->c);
    cairo_translate(s->c, bx + n.sx, by + n.sy), cairo_scale(s->c, q, q);
    cairo_set_source_rgba(s->c, n.shadow.r, n.shadow.g, n.shadow.b, n.shadow.a * n.alpha);
    cairo_pattern_t* p = cairo_pattern_create_for_surface(m);
    cairo_pattern_set_filter(p, CAIRO_FILTER_BILINEAR), cairo_mask(s->c, p), cairo_pattern_destroy(p);
    cairo_restore(s->c), cairo_surface_destroy(m);
  }
  static void device(cairo_t* c, double* x0, double* y0, double* x1, double* y1) {
    double x[] = {*x0, *x1, *x0, *x1}, y[] = {*y0, *y0, *y1, *y1};
    for (int i = 0; i < 4; i++) cairo_user_to_device(c, x + i, y + i);
    *x0 = *std::min_element(x, x + 4), *x1 = *std::max_element(x, x + 4), *y0 = *std::min_element(y, y + 4), *y1 = *std::max_element(y, y + 4);
  }
  static void faded(Surf* s, const Paint& p, bool stroke, bool keep) {
    s->source(p);
    if (p.p && s->now.alpha < 1) {
      cairo_push_group(s->c), s->source(p);
      stroke ? cairo_stroke_preserve(s->c) : cairo_fill_preserve(s->c);
      cairo_pop_group_to_source(s->c), cairo_paint_with_alpha(s->c, s->now.alpha);
    } else stroke ? cairo_stroke_preserve(s->c) : cairo_fill_preserve(s->c);
    if (!keep) cairo_new_path(s->c);
  }
  static void ink(Surf* s, bool stroke, bool keep) {
    if (s->now.shadow.a > 0) {
      cairo_path_t* p = cairo_copy_path(s->c);
      auto rule = cairo_get_fill_rule(s->c);
      shadowed(s, [&](cairo_t* c, int go, double* a, double* b, double* x, double* y) {
        if (!go) { stroke ? cairo_stroke_extents(c, a, b, x, y) : cairo_fill_extents(c, a, b, x, y); device(c, a, b, x, y); return; }
        cairo_append_path(c, p), cairo_set_fill_rule(c, rule);
        stroke ? cairo_stroke(c) : cairo_fill(c);
      });
      cairo_new_path(s->c), cairo_append_path(s->c, p), cairo_path_destroy(p);
    }
    faded(s, stroke ? s->now.stroke : s->now.fill, stroke, keep);
  }

  struct Run { std::string file; std::vector<cairo_glyph_t> g; double k = 1; };
  static double lay(Surf* s, const std::string& t, std::vector<Run>& runs) {
    Font f = font(s->now.font);
    double x = 0;
    static std::unordered_map<uint64_t, std::pair<int, float>> adv;  // which of its faces has it, and how wide it is
    for (size_t i = 0; i < t.size();) {
      uint8_t b = t[i];
      uint32_t u = b;
      int more = b < 0x80 ? 0 : b < 0xe0 ? 1 : b < 0xf0 ? 2 : 3;
      if (more) { u = b & (0x3f >> more); for (int k = 1; k <= more && i + k < t.size(); k++) u = u << 6 | (t[i + k] & 0x3f); }
      i += more + 1;
      if (u == 0xfe0f || u == 0x200d || u < 32) continue;
      static std::map<std::string, int> ids;
      auto [it, _] = ids.try_emplace(f.files[0], (int)ids.size());
      uint64_t key = (uint64_t)it->second << 32 | u;
      auto h = adv.find(key);
      if (h == adv.end()) {
        std::pair<int, float> r{0, .5f};
        // Small pictures first as pictures, whatever a face for letters may have for them.
        std::vector<int> order = u >= 0x1f000 || (u >= 0x2600 && u < 0x27c0) ? std::vector<int>{2, 0, 1, 3, 4, 5} : std::vector<int>{0, 1, 2, 3, 4, 5};
        for (int k : order) {
          auto& F = letters.get(f.files[k]);
          if (!F.ft || !FT_Get_Char_Index(F.ft, u)) continue;
          if (FT_IS_SCALABLE(F.ft)) { FT_Load_Char(F.ft, u, FT_LOAD_NO_SCALE); r = {k, F.ft->glyph->metrics.horiAdvance / float(F.ft->units_per_EM)}; }
          else r = {k, 1.2f};
          break;
        }
        h = adv.emplace(key, r).first;
      }
      auto& file = f.files[h->second.first];
      auto& F = letters.get(file);
      if (runs.empty() || runs.back().file != file) runs.push_back({file, {}, 1});
      runs.back().g.push_back({F.ft ? FT_Get_Char_Index(F.ft, u) : 0, x, 0});
      x += h->second.second * f.size + s->now.letter;
    }
    return x;
  }
  static void write_(Surf* s, bool stroke, const std::string& t, double x, double y, double most) {
    std::vector<Run> runs;
    double w = lay(s, t, runs);
    Font f = font(s->now.font);
    auto& n = s->now;
    double k = most > 0 && w > most ? most / w : 1;
    if (n.align == "center") x -= w * k / 2;
    else if (n.align == "right" || n.align == "end") x -= w * k;
    y += n.base == "middle" ? f.size * .35 : n.base == "top" || n.base == "hanging" ? f.size * .78 : n.base == "bottom" || n.base == "ideographic" ? -f.size * .22 : 0;
    s->away();
    cairo_save(s->c), cairo_translate(s->c, x, y);
    if (k != 1) cairo_scale(s->c, k, 1);
    if (f.italic) { cairo_matrix_t m = {1, 0, -.2, 1, 0, 0}; cairo_transform(s->c, &m); }
    auto put = [&](cairo_t* c, Run& r) { auto& F = letters.get(r.file); if (F.cr) cairo_set_font_face(c, F.cr); cairo_set_font_size(c, f.size); };
    shadowed(s, [&](cairo_t* c, int go, double* a, double* b, double* X, double* Y) {
      if (!go) { *a = -f.size * .2, *b = -f.size * 1.1, *X = w + f.size * .2, *Y = f.size * .4; device(c, a, b, X, Y); return; }
      for (auto& r : runs) { put(c, r); if (stroke) cairo_glyph_path(c, r.g.data(), r.g.size()), cairo_stroke(c); else cairo_show_glyphs(c, r.g.data(), r.g.size()); }
    });
    for (auto& r : runs) {
      put(s->c, r);
      auto& F = letters.get(r.file);
      bool picture = F.ft && FT_HAS_COLOR(F.ft);
      if (stroke) { if (picture) continue; cairo_new_path(s->c), cairo_glyph_path(s->c, r.g.data(), r.g.size()), faded(s, n.stroke, true, false); }
      else if (n.fill.p || f.size > 60) {
        if (picture) { s->source(n.fill), cairo_show_glyphs(s->c, r.g.data(), r.g.size()); continue; }
        // A gradient is where the page has it, not where the word begins.
        cairo_new_path(s->c), cairo_glyph_path(s->c, r.g.data(), r.g.size());
        cairo_path_t* p = cairo_copy_path(s->c);
        cairo_matrix_t m;
        cairo_get_matrix(s->c, &m);
        cairo_restore(s->c), cairo_save(s->c);
        cairo_new_path(s->c);
        cairo_matrix_t back;
        cairo_get_matrix(s->c, &back), cairo_set_matrix(s->c, &m), cairo_append_path(s->c, p), cairo_set_matrix(s->c, &back);
        faded(s, n.fill, false, false), cairo_set_matrix(s->c, &m), cairo_path_destroy(p);
      } else s->source(n.fill), cairo_show_glyphs(s->c, r.g.data(), r.g.size());
    }
    cairo_new_path(s->c), cairo_restore(s->c);
  }

  enum Op { Save, Restore, Begin, Move, Line, Arc, Ellipse, Rect, Bezier, Quad, Close, Fill, Stroke, Clip, InPath, FillRect, StrokeRect, ClearRect, FillText, StrokeText, Measure, Translate, Rotate, Scale, Transform, SetTransform, ResetTransform, DrawImage, Linear, Radial, Conic, MakePattern, SetDash, GetDash };
  static JSValue op(JSContext* c, JSValue self, int n, JSValue* a, int what) {
    auto s = surf(self);
    if (!s) return JS_ThrowTypeError(c, "not a canvas");
    if (enough(c)) return JS_EXCEPTION;
    double v[9]{};
    if (what != FillText && what != StrokeText && what != Measure && what != DrawImage && what != MakePattern && what != SetDash && what != Fill && what != Clip)
      for (int i = 0; i < n && i < 9; i++) {
        if (JS_ToFloat64(c, v + i, a[i])) return JS_EXCEPTION;
        if (!std::isfinite(v[i])) return JS_UNDEFINED;
      }
    // Reading what we were given can run the game's own code, and that can make this very canvas anew. What we draw on stays until we are done.
    std::unique_ptr<cairo_t, void (*)(cairo_t*)> held(cairo_reference(s->c), cairo_destroy);
    cairo_t* C = held.get();
    if (what > Begin && what <= InPath) s->back();
    switch (what) {
      case Save: if (s->kept.size() < 512) cairo_save(C), s->kept.push_back(s->now); break;
      case Restore: if (!s->kept.empty()) cairo_restore(C), s->now = s->kept.back(), s->kept.pop_back(); break;
      case Begin: if (s->aside) cairo_path_destroy(s->aside), s->aside = nullptr; cairo_new_path(C); break;
      case Move: cairo_move_to(C, v[0], v[1]); break;
      case Line: cairo_has_current_point(C) ? cairo_line_to(C, v[0], v[1]) : cairo_move_to(C, v[0], v[1]); break;
      case Arc: case Ellipse: {
        double rx = v[2], ry = what == Arc ? v[2] : v[3], turn = what == Arc ? 0 : v[4], from = v[what == Arc ? 3 : 5], to = v[what == Arc ? 4 : 6];
        bool ccw = n > (what == Arc ? 5 : 7) && JS_ToBool(c, a[what == Arc ? 5 : 7]);
        if (rx < 0 || ry < 0) return JS_ThrowRangeError(c, "The radius is less than nothing");
        if (std::abs(to - from) >= 2 * M_PI) to = from + (ccw ? -2 : 2) * M_PI;
        if (rx == 0 || ry == 0) { cairo_line_to(C, v[0], v[1]); break; }
        cairo_matrix_t m;
        cairo_get_matrix(C, &m), cairo_translate(C, v[0], v[1]), cairo_rotate(C, turn), cairo_scale(C, rx, ry);
        ccw ? cairo_arc_negative(C, 0, 0, 1, from, to) : cairo_arc(C, 0, 0, 1, from, to);
        cairo_set_matrix(C, &m);
        break;
      }
      case Rect: cairo_rectangle(C, v[0], v[1], v[2], v[3]); break;
      case Bezier: if (!cairo_has_current_point(C)) cairo_move_to(C, v[0], v[1]); cairo_curve_to(C, v[0], v[1], v[2], v[3], v[4], v[5]); break;
      case Quad: {
        if (!cairo_has_current_point(C)) cairo_move_to(C, v[0], v[1]);
        double x, y;
        cairo_get_current_point(C, &x, &y);
        cairo_curve_to(C, x + (v[0] - x) * 2 / 3, y + (v[1] - y) * 2 / 3, v[2] + (v[0] - v[2]) * 2 / 3, v[3] + (v[1] - v[3]) * 2 / 3, v[2], v[3]);
        break;
      }
      case Close: cairo_close_path(C); break;
      case Fill: case Clip: {
        bool odd = n && JS_IsString(a[0]) && str(c, a[0]) == "evenodd";
        cairo_set_fill_rule(C, odd ? CAIRO_FILL_RULE_EVEN_ODD : CAIRO_FILL_RULE_WINDING);
        what == Fill ? ink(s, false, true) : cairo_clip_preserve(C);
        break;
      }
      case Stroke: ink(s, true, true); break;
      case InPath: { cairo_matrix_t m; cairo_get_matrix(C, &m), cairo_identity_matrix(C); bool in = cairo_in_fill(C, v[0], v[1]); cairo_set_matrix(C, &m); return JS_NewBool(c, in); }
      case FillRect: case StrokeRect: case ClearRect:
        s->away();
        cairo_new_path(C), cairo_rectangle(C, v[0], v[1], v[2], v[3]);
        if (what == ClearRect) cairo_save(C), cairo_set_operator(C, CAIRO_OPERATOR_CLEAR), cairo_fill(C), cairo_restore(C);
        else ink(s, what == StrokeRect, false);
        break;
      case FillText: case StrokeText: if (n >= 3) write_(s, what == StrokeText, str(c, a[0]), num(c, a[1]), num(c, a[2]), n > 3 ? num(c, a[3]) : 0); break;
      case Measure: {
        std::vector<Run> r;
        double w = lay(s, str(c, a[0]), r), z = font(s->now.font).size, l = s->now.align == "center" ? w / 2 : s->now.align == "right" || s->now.align == "end" ? w : 0;
        double up = s->now.base == "middle" ? .4 : s->now.base == "top" || s->now.base == "hanging" ? 0 : s->now.base == "bottom" ? .95 : .74;
        JSValue o = JS_NewObject(c);
        std::pair<const char*, double> all[] = {{"width", w}, {"actualBoundingBoxLeft", l}, {"actualBoundingBoxRight", w - l}, {"actualBoundingBoxAscent", z * up}, {"actualBoundingBoxDescent", z * (.76 - up)}, {"fontBoundingBoxAscent", z * .95}, {"fontBoundingBoxDescent", z * .25}};
        for (auto& [k, d] : all) JS_SetPropertyStr(c, o, k, JS_NewFloat64(c, d));
        return o;
      }
      case Translate: cairo_translate(C, v[0], v[1]); break;
      case Rotate: cairo_rotate(C, v[0]); break;
      // A scale of nothing cannot be undone, and cairo would refuse everything from then on.
      case Scale: cairo_scale(C, v[0] ? v[0] : 1e-6, v[1] ? v[1] : 1e-6); break;
      case ResetTransform: cairo_identity_matrix(C); break;
      case Transform: case SetTransform: {
        cairo_matrix_t m = {v[0], v[1], v[2], v[3], v[4], v[5]};
        if (n == 1 && JS_IsObject(a[0])) { const char* k[] = {"a", "b", "c", "d", "e", "f"}; double* to[] = {&m.xx, &m.yx, &m.xy, &m.yy, &m.x0, &m.y0}; for (int i = 0; i < 6; i++) { JSValue x = JS_GetPropertyStr(c, a[0], k[i]); *to[i] = num(c, x), JS_FreeValue(c, x); } }
        if (std::abs(m.xx * m.yy - m.xy * m.yx) < 1e-12) m.xx += 1e-6, m.yy += 1e-6;
        what == Transform ? cairo_transform(C, &m) : cairo_set_matrix(C, &m);
        break;
      }
      case DrawImage: {
        for (int i = 1; i < n && i < 9; i++) v[i] = num(c, a[i]);
        auto from = surf(a[0]);
        if (!from || !from->s) break;
        double sx = 0, sy = 0, sw = from->w, sh = from->h, x = v[1], y = v[2], w = sw, h = sh;
        if (n >= 9) sx = v[1], sy = v[2], sw = v[3], sh = v[4], x = v[5], y = v[6], w = v[7], h = v[8];
        else if (n >= 5) w = v[3], h = v[4];
        if (!sw || !sh || !w || !h) break;
        s->away(), cairo_surface_flush(from->s);
        cairo_save(C), cairo_translate(C, x, y), cairo_scale(C, w / sw, h / sh);
        cairo_new_path(C), cairo_rectangle(C, 0, 0, sw, sh);
        auto src = [&](cairo_t* c2) {
          cairo_set_source_surface(c2, from->s, -sx, -sy);
          cairo_matrix_t m;
          cairo_get_matrix(c2, &m);
          bool even = m.xy == 0 && m.yx == 0 && m.xx == 1 && m.yy == 1;
          cairo_pattern_set_filter(cairo_get_source(c2), !s->now.smooth || even ? CAIRO_FILTER_NEAREST : std::abs(m.xx * m.yy) + std::abs(m.xy * m.yx) < .3 ? CAIRO_FILTER_GOOD : CAIRO_FILTER_BILINEAR);
          if (sw != from->w || sh != from->h) return;
          cairo_pattern_set_extend(cairo_get_source(c2), CAIRO_EXTEND_NONE);
        };
        shadowed(s, [&](cairo_t* c2, int go, double* a_, double* b, double* X, double* Y) { if (!go) { *a_ = *b = 0, *X = sw, *Y = sh; device(c2, a_, b, X, Y); return; } cairo_rectangle(c2, 0, 0, sw, sh), cairo_clip(c2), src(c2), cairo_paint(c2); });
        cairo_matrix_t m;
        cairo_get_matrix(C, &m);
        src(C);
        if (s->now.alpha >= 1) cairo_fill(C);
        else cairo_clip(C), cairo_paint_with_alpha(C, s->now.alpha);
        cairo_new_path(C), cairo_restore(C);
        break;
      }
      case Linear: case Radial: case Conic: {
        auto p = what == Linear ? cairo_pattern_create_linear(v[0], v[1], v[2], v[3]) : what == Radial ? cairo_pattern_create_radial(v[0], v[1], std::max(0., v[2]), v[3], v[4], std::max(0., v[5])) : cairo_pattern_create_linear(v[1] - 200, v[2] - 200, v[1] + 200, v[2] + 200);
        JSValue o = JS_NewObjectClass(c, gradId);
        JS_SetOpaque(o, new Pattern(hold(p)));
        return o;
      }
      case MakePattern: {
        bool once = str(c, a[1]) == "no-repeat";
        auto from = surf(a[0]);
        if (!from) return JS_NULL;
        // As it is now: what is drawn on it later is not in it.
        auto copy = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, from->w, from->h);
        auto k = cairo_create(copy);
        cairo_set_source_surface(k, from->s, 0, 0), cairo_paint(k), cairo_destroy(k);
        auto p = cairo_pattern_create_for_surface(copy);
        cairo_surface_destroy(copy), cairo_pattern_set_extend(p, once ? CAIRO_EXTEND_NONE : CAIRO_EXTEND_REPEAT);
        JSValue o = JS_NewObjectClass(c, gradId);
        JS_SetOpaque(o, new Pattern(hold(p)));
        return o;
      }
      case SetDash: {
        std::vector<double> d;
        JSValue l = JS_GetPropertyStr(c, a[0], "length");
        int k = std::clamp(num(c, l), 0., 32.);
        JS_FreeValue(c, l);
        double sum = 0;
        for (int i = 0; i < k; i++) { JSValue x = JS_GetPropertyUint32(c, a[0], i); d.push_back(std::max(0., num(c, x))), sum += d.back(), JS_FreeValue(c, x); }
        cairo_set_dash(C, d.data(), sum > 0 ? d.size() : 0, cairo_get_dash_count(C) ? 0 : 0);
        break;
      }
      case GetDash: { std::vector<double> d(cairo_get_dash_count(C) + 1); double o; cairo_get_dash(C, d.data(), &o), d.pop_back(); return list(c, d); }
    }
    return JS_UNDEFINED;
  }
  enum Is { FillStyle, StrokeStyle, Alpha, LineWidth, FontIs, Align, Base, Mode, Blur, ShadowColour, ShadowX, ShadowY, Cap, Join, Miter, DashAt, Smooth, Quality, Letter, Filter };
  static JSValue got(JSContext* c, JSValue self, int what) {
    auto s = surf(self);
    if (!s) return JS_UNDEFINED;
    auto& n = s->now;
    auto t = [&](const std::string& x) { return JS_NewStringLen(c, x.data(), x.size()); };
    switch (what) {
      case FillStyle: return t(n.fills);
      case StrokeStyle: return t(n.strokes);
      case Alpha: return JS_NewFloat64(c, n.alpha);
      case LineWidth: return JS_NewFloat64(c, n.wide);
      case FontIs: return t(n.font);
      case Align: return t(n.align);
      case Base: return t(n.base);
      case Mode: return t(n.mode);
      case Blur: return JS_NewFloat64(c, n.blur);
      case ShadowColour: return t(n.shadows);
      case ShadowX: return JS_NewFloat64(c, n.sx);
      case ShadowY: return JS_NewFloat64(c, n.sy);
      case Cap: return t(n.cap);
      case Join: return t(n.join);
      case Miter: return JS_NewFloat64(c, n.miter);
      case Smooth: return JS_NewBool(c, n.smooth);
      case Letter: return t(std::to_string(n.letter) + "px");
      case Filter: return t("none");
      default: return JS_NewFloat64(c, 0);
    }
  }
  static JSValue setTo(JSContext* c, JSValue self, JSValue v, int what) {
    auto s = surf(self);
    if (!s) return JS_UNDEFINED;
    auto& n = s->now;
    switch (what) {
      case FillStyle: case StrokeStyle: {
        auto& p = what == FillStyle ? n.fill : n.stroke;
        auto& t = what == FillStyle ? n.fills : n.strokes;
        if (auto g = (Pattern*)JS_GetOpaque(v, gradId)) { p.p = *g; break; }
        size_t k;
        auto x = JS_ToCStringLen(c, &k, v);
        if (!x) return JS_EXCEPTION;
        if (!p.p && t.size() == k && !memcmp(t.data(), x, k)) { JS_FreeCString(c, x); break; }
        std::string y(x, k);
        JS_FreeCString(c, x);
        if (colour(y, p.c)) p.p = nullptr, t = y;
        break;
      }
      case Alpha: { double d = num(c, v); if (d >= 0 && d <= 1) n.alpha = d; break; }
      case LineWidth: if (double d = num(c, v); d > 0) n.wide = d, cairo_set_line_width(s->c, d); break;
      case FontIs: n.font = str(c, v); break;
      case Align: n.align = str(c, v); break;
      case Base: n.base = str(c, v); break;
      case Mode: {
        static const std::map<std::string, cairo_operator_t> m = {{"source-over", CAIRO_OPERATOR_OVER}, {"lighter", CAIRO_OPERATOR_ADD}, {"multiply", CAIRO_OPERATOR_MULTIPLY}, {"screen", CAIRO_OPERATOR_SCREEN}, {"overlay", CAIRO_OPERATOR_OVERLAY}, {"darken", CAIRO_OPERATOR_DARKEN}, {"lighten", CAIRO_OPERATOR_LIGHTEN}, {"color-dodge", CAIRO_OPERATOR_COLOR_DODGE}, {"color-burn", CAIRO_OPERATOR_COLOR_BURN}, {"hard-light", CAIRO_OPERATOR_HARD_LIGHT}, {"soft-light", CAIRO_OPERATOR_SOFT_LIGHT}, {"difference", CAIRO_OPERATOR_DIFFERENCE}, {"exclusion", CAIRO_OPERATOR_EXCLUSION}, {"hue", CAIRO_OPERATOR_HSL_HUE}, {"saturation", CAIRO_OPERATOR_HSL_SATURATION}, {"color", CAIRO_OPERATOR_HSL_COLOR}, {"luminosity", CAIRO_OPERATOR_HSL_LUMINOSITY}, {"source-in", CAIRO_OPERATOR_IN}, {"source-out", CAIRO_OPERATOR_OUT}, {"source-atop", CAIRO_OPERATOR_ATOP}, {"destination-over", CAIRO_OPERATOR_DEST_OVER}, {"destination-in", CAIRO_OPERATOR_DEST_IN}, {"destination-out", CAIRO_OPERATOR_DEST_OUT}, {"destination-atop", CAIRO_OPERATOR_DEST_ATOP}, {"xor", CAIRO_OPERATOR_XOR}, {"copy", CAIRO_OPERATOR_SOURCE}};
        auto k = str(c, v);
        if (auto i = m.find(k); i != m.end()) n.mode = k, cairo_set_operator(s->c, i->second);
        break;
      }
      case Blur: n.blur = std::clamp(num(c, v), 0., 200.); break;
      case ShadowColour: { auto k = str(c, v); if (colour(k, n.shadow)) n.shadows = k; break; }
      case ShadowX: n.sx = num(c, v); break;
      case ShadowY: n.sy = num(c, v); break;
      case Cap: n.cap = str(c, v), cairo_set_line_cap(s->c, n.cap == "round" ? CAIRO_LINE_CAP_ROUND : n.cap == "square" ? CAIRO_LINE_CAP_SQUARE : CAIRO_LINE_CAP_BUTT); break;
      case Join: n.join = str(c, v), cairo_set_line_join(s->c, n.join == "round" ? CAIRO_LINE_JOIN_ROUND : n.join == "bevel" ? CAIRO_LINE_JOIN_BEVEL : CAIRO_LINE_JOIN_MITER); break;
      case Miter: n.miter = num(c, v), cairo_set_miter_limit(s->c, n.miter); break;
      case DashAt: { double at = num(c, v), o; std::vector<double> d(cairo_get_dash_count(s->c) + 1); cairo_get_dash(s->c, d.data(), &o), cairo_set_dash(s->c, d.data(), d.size() - 1, at); break; }
      case Smooth: n.smooth = JS_ToBool(c, v); break;
      case Letter: n.letter = atof(str(c, v).c_str()); break;
    }
    return JS_UNDEFINED;
  }
  FN(stop) {
    auto g = (Pattern*)JS_GetOpaque(self, gradId);
    Colour k;
    if (g && colour(str(c, a[1]), k)) cairo_pattern_add_color_stop_rgba(g->get(), std::clamp(num(c, a[0]), 0., 1.), k.r, k.g, k.b, k.a);
    return JS_UNDEFINED;
  }

  // ---- sound ----
  enum Au { MakeNode, SetV, GetV, AtV, Cancel, Connect, Disconnect, Start, Stop, Type, Loose, BufferIs, TimeIs };
  static JSValue au(JSContext* c, JSValue, int n, JSValue* a, int what) {
    auto& s = of(c)->snd;
    double v[8]{};
    for (int i = 0; i < n && i < 8; i++) if (!JS_IsObject(a[i])) JS_ToFloat64(c, v + i, a[i]), v[i] = std::isfinite(v[i]) ? v[i] : 0;
    if (what == TimeIs) return JS_NewFloat64(c, s.time());
    if (what == MakeNode) {
      if (s.n.size() > 4000) return JS_NewInt32(c, -1);
      int i = s.next++;
      s.n[i].kind = std::clamp(v[0], 0., 9.), s.n[i].p.resize(4);
      return JS_NewInt32(c, i);
    }
    for (double& x : v) x = std::clamp(x, -1e15, 1e15);
    auto id = [](double x) { return int(std::clamp(x, -1., 2e9)); };
    auto it = s.n.find(id(v[0]));
    if (it == s.n.end()) return what == GetV ? JS_NewFloat64(c, 0) : JS_UNDEFINED;
    auto& x = it->second;
    size_t k = std::clamp(v[1], 0., 9.);
    if (what <= Cancel) { if (k > 8) return JS_UNDEFINED; if (x.p.size() <= k) x.p.resize(k + 1); }
    switch (what) {
      case SetV: x.p[k].v = v[2], x.p[k].plan.clear(); break;
      case GetV: return JS_NewFloat64(c, s.worth(x.p[k], s.time()));
      case AtV: {
        auto& p = x.p[k].plan;
        if (p.size() > 2000) break;
        Sounds::Change e{id(v[2]), v[3], std::max(v[4], 0.), v[5]};
        // A slope with nothing before it begins now.
        if (p.empty() && (e.how == 1 || e.how == 2)) p.push_back({0, x.p[k].v, s.time(), 0});
        p.insert(std::upper_bound(p.begin(), p.end(), e, [](auto& a, auto& b) { return a.t < b.t; }), e);
        break;
      }
      case Cancel: std::erase_if(x.p[k].plan, [&](auto& e) { return e.t >= v[2]; }); break;
      case Connect: {
        auto to = s.n.find(id(v[1]));
        if (to == s.n.end()) break;
        if (v[2] < 0) { if (std::find(to->second.in.begin(), to->second.in.end(), (int)v[0]) == to->second.in.end()) to->second.in.push_back(v[0]); }
        else if (v[2] < 9) { size_t q = v[2]; if (to->second.p.size() <= q) to->second.p.resize(q + 1); to->second.p[q].from.push_back(v[0]); }
        break;
      }
      case Disconnect: for (auto& [_, y] : s.n) { std::erase(y.in, (int)v[0]); for (auto& p : y.p) std::erase(p.from, (int)v[0]); } break;
      case Start: x.on = true, x.t0 = std::max(v[1], s.time()), x.at = x.kind == 3 ? std::max(0., v[2] * x.rate) : 0; if (v[3] > 0) x.t1 = x.t0 + v[3]; break;
      case Stop: x.t1 = std::max(v[1], s.time()); break;
      case Type: x.type = id(v[1]); break;
      case Loose: x.loose = v[0] > 0; break;
      case BufferIs: {
        size_t l1 = 0, l2 = 0;
        auto p = JS_GetArrayBuffer(c, &l1, a[3]), q = JS_GetArrayBuffer(c, &l2, a[6]);
        if (!p || !q || !(v[5] >= 0 && v[5] < 1e9) || !within(v[4], v[5], 4, l1) || !within(v[7], v[5], 4, l2)) break;
        size_t len = v[5], o1 = v[4], o2 = v[7];
        x.rate = std::clamp(v[1], 1., 1e6), x.loop = v[2] != 0;
        x.l.assign((float*)(p + o1), (float*)(p + o1) + len), x.r.assign((float*)(q + o2), (float*)(q + o2) + len);
        break;
      }
    }
    return JS_UNDEFINED;
  }
#undef FN

  void bind(JSValue to) {
    auto fn = [&](JSValue o, const char* k, JSCFunction* f, int n) { JS_SetPropertyStr(js, o, k, JS_NewCFunction(js, f, k, n)); };
    fn(to, "surface", newSurface, 3), fn(to, "size", sized, 3), fn(to, "picture", picture, 1), fn(to, "file", file, 1), fn(to, "text", text, 1), fn(to, "wave", wave, 1), fn(to, "log", logs, 2), fn(to, "wrong", wrongs, 1), fn(to, "news", newsy, 2), fn(to, "again", anew, 0), fn(to, "at", where, 1), fn(to, "matrix", matrix, 1), fn(to, "read", read, 5), fn(to, "write", write, 7);
    JSValue A = JS_NewObject(js);
    std::pair<const char*, int> au_[] = {{"node", MakeNode}, {"set", SetV}, {"value", GetV}, {"at", AtV}, {"cancel", Cancel}, {"connect", Connect}, {"disconnect", Disconnect}, {"start", Start}, {"stop", Stop}, {"type", Type}, {"loose", Loose}, {"buffer", BufferIs}, {"time", TimeIs}};
    for (auto& [k, w] : au_) JS_SetPropertyStr(js, A, k, JS_NewCFunctionMagic(js, au, k, 8, JS_CFUNC_generic_magic, w));
    JS_SetPropertyStr(js, to, "audio", A);
    JSValue P = JS_NewObject(js);
    std::pair<const char*, int> ops[] = {{"save", Save}, {"restore", Restore}, {"beginPath", Begin}, {"moveTo", Move}, {"lineTo", Line}, {"arc", Arc}, {"ellipse", Ellipse}, {"rect", Rect}, {"bezierCurveTo", Bezier}, {"quadraticCurveTo", Quad}, {"closePath", Close}, {"fill", Fill}, {"stroke", Stroke}, {"clip", Clip}, {"isPointInPath", InPath}, {"fillRect", FillRect}, {"strokeRect", StrokeRect}, {"clearRect", ClearRect}, {"fillText", FillText}, {"strokeText", StrokeText}, {"measureText", Measure}, {"translate", Translate}, {"rotate", Rotate}, {"scale", Scale}, {"transform", Transform}, {"setTransform", SetTransform}, {"resetTransform", ResetTransform}, {"drawImage", DrawImage}, {"createLinearGradient", Linear}, {"createRadialGradient", Radial}, {"createConicGradient", Conic}, {"createPattern", MakePattern}, {"setLineDash", SetDash}, {"getLineDash", GetDash}};
    // Nine, the most that any of them reads: whatever a game leaves out is there as undefined.
    for (auto& [k, w] : ops) JS_SetPropertyStr(js, P, k, JS_NewCFunctionMagic(js, op, k, 9, JS_CFUNC_generic_magic, w));
    std::pair<const char*, int> is[] = {{"fillStyle", FillStyle}, {"strokeStyle", StrokeStyle}, {"globalAlpha", Alpha}, {"lineWidth", LineWidth}, {"font", FontIs}, {"textAlign", Align}, {"textBaseline", Base}, {"globalCompositeOperation", Mode}, {"shadowBlur", Blur}, {"shadowColor", ShadowColour}, {"shadowOffsetX", ShadowX}, {"shadowOffsetY", ShadowY}, {"lineCap", Cap}, {"lineJoin", Join}, {"miterLimit", Miter}, {"lineDashOffset", DashAt}, {"imageSmoothingEnabled", Smooth}, {"imageSmoothingQuality", Quality}, {"letterSpacing", Letter}, {"filter", Filter}};
    for (auto& [k, w] : is) {
      JSCFunctionType g, s;
      g.getter_magic = got, s.setter_magic = setTo;
      JSAtom at = JS_NewAtom(js, k);
      JS_DefinePropertyGetSet(js, P, at, JS_NewCFunction2(js, g.generic, k, 0, JS_CFUNC_getter_magic, w), JS_NewCFunction2(js, s.generic, k, 1, JS_CFUNC_setter_magic, w), JS_PROP_CONFIGURABLE | JS_PROP_ENUMERABLE);
      JS_FreeAtom(js, at);
    }
    JS_SetPropertyStr(js, to, "proto", JS_DupValue(js, P));
    JS_SetClassProto(js, ctxId, P);
    JSValue g = JS_NewObject(js);
    JS_SetPropertyStr(js, g, "addColorStop", JS_NewCFunction(js, stop, "addColorStop", 2)), JS_SetPropertyStr(js, g, "setTransform", JS_NewCFunction(js, text0, "setTransform", 1));
    JS_SetClassProto(js, gradId, g);
  }
  static JSValue text0(JSContext*, JSValue, int, JSValue*) { return JS_UNDEFINED; }

  void close() {
    if (js) JS_FreeValue(js, hands), hands = JS_UNDEFINED, JS_FreeContext(js), js = nullptr;
    if (rt) JS_FreeRuntime(rt), rt = nullptr;
  }
  std::vector<std::pair<std::string, std::string>> scripts;
  std::vector<std::vector<std::pair<std::string, std::string>>> tags;
  void start() {
    close();
    trouble.clear(), snd = Sounds(), begun = false;
    rt = JS_NewRuntime();
    JS_SetMemoryLimit(rt, BIG), JS_SetMaxStackSize(rt, 1 << 20), JS_SetInterruptHandler(rt, patience, this);
    static bool named = false;
    if (!named) JS_NewClassID(rt, &ctxId), JS_NewClassID(rt, &gradId), named = true;
    JSClassDef cd = {"CanvasRenderingContext2D", [](JSRuntime*, JSValue v) { delete (Surf*)JS_GetOpaque(v, ctxId); }, nullptr, nullptr, nullptr};
    JSClassDef gd = {"CanvasGradient", [](JSRuntime*, JSValue v) { delete (Pattern*)JS_GetOpaque(v, gradId); }, nullptr, nullptr, nullptr};
    JS_NewClass(rt, ctxId, &cd), JS_NewClass(rt, gradId, &gd);
    js = JS_NewContext(rt);
    JS_SetContextOpaque(js, this);
    think();
    JSValue g = JS_GetGlobalObject(js), n = JS_NewObject(js);
    bind(n), JS_SetPropertyStr(js, g, "__n", n), JS_FreeValue(js, g);
    hands = JS_Eval(js, PRELUDE, strlen(PRELUDE), "hotseat.js", JS_EVAL_TYPE_GLOBAL);
    // Only for the pictures on the shelf: the same hands give the same game, so it can be filmed again.
    if (auto d = cart.get("dice"); !d.empty()) {
      const std::string same = "{let d=" + std::to_string(uint32_t(atoll(d.c_str()))) + ";Math.random=()=>(d=(d*1664525+1013904223)%4294967296)/4294967296}";
      JS_FreeValue(js, JS_Eval(js, same.c_str(), same.size(), "dice.js", JS_EVAL_TYPE_GLOBAL));
    }
    if (JS_IsException(hands)) { JSValue e = JS_GetException(js); wrong(e), JS_FreeValue(js, e), hands = JS_UNDEFINED; return; }
    if (told = false; !wanted.empty()) asks(wanted);
    for (int i = 0; i < PADS; i++) if (seats[i].here) who(i, seats[i]);
    for (auto& t : tags) {
      JSValue o = JS_NewObject(js);
      for (size_t i = 1; i < t.size(); i++) JS_SetPropertyStr(js, o, t[i].first.c_str(), JS_NewStringLen(js, t[i].second.data(), t[i].second.size()));
      call("element", JS_NewString(js, t[0].second.c_str()), o);
    }
    for (auto& [name, src] : scripts) {
      think();
      JSValue r = JS_Eval(js, src.c_str(), src.size(), name == "module" ? "game.js" : "game.js", name == "module" ? JS_EVAL_TYPE_MODULE : JS_EVAL_TYPE_GLOBAL);
      if (JS_IsException(r)) { JSValue e = JS_GetException(js); wrong(e), JS_FreeValue(js, e); }
      else if (JS_IsPromise(r) && JS_PromiseState(js, r) == JS_PROMISE_REJECTED) { JSValue e = JS_PromiseResult(js, r); wrong(e), JS_FreeValue(js, e); }
      JS_FreeValue(js, r), pump();
    }
    call("ready"), begun = true;
  }
  /** What a page is made of, as far as it matters here: its scripts, and whatever has a name. */
  void page(const std::string& h) {
    std::string low;
    for (char c : h) low += tolower(c);
    for (size_t i = 0; (i = low.find('<', i)) != std::string::npos;) {
      if (low.compare(i, 4, "<!--") == 0) { i = low.find("-->", i); if (i == std::string::npos) break; continue; }
      size_t e = i + 1;
      while (e < low.size() && isalnum(low[e])) e++;
      auto tag = low.substr(i + 1, e - i - 1);
      if (tag.empty()) { i++; continue; }
      std::vector<std::pair<std::string, std::string>> a = {{"", tag}};
      while (e < h.size() && h[e] != '>') {
        while (e < h.size() && (isspace(h[e]) || h[e] == '/')) e++;
        size_t s = e;
        while (e < h.size() && !strchr("= >/", h[e]) && !isspace(h[e])) e++;
        auto k = low.substr(s, e - s);
        std::string v;
        if (e < h.size() && h[e] == '=') {
          e++;
          if (h[e] == '"' || h[e] == '\'') { size_t q = h.find(h[e], e + 1); if (q == std::string::npos) q = h.size(); v = h.substr(e + 1, q - e - 1), e = std::min(h.size(), q + 1); }
          else { s = e; while (e < h.size() && h[e] != '>' && !isspace(h[e])) e++; v = h.substr(s, e - s); }
        } else if (e == s) e++;
        if (!k.empty()) a.push_back({k, v});
      }
      i = e + 1;
      auto has = [&](const char* k) -> std::string* { for (auto& x : a) if (x.first == k) return &x.second; return nullptr; };
      if (tag == "script") {
        size_t end = low.find("</script", i);
        if (end == std::string::npos) end = h.size();
        auto type = has("type");
        bool module = type && *type == "module";
        if (type && !type->empty() && !module && type->find("javascript") == std::string::npos) { i = end; continue; }
        if (auto src = has("src")) {
          auto n = src->substr(0, src->find_first_of("?#"));
          while (n.rfind("./", 0) == 0) n = n.substr(2);
          if (files.count(n)) scripts.push_back({module ? "module" : "", std::string(files[n].begin(), files[n].end())});
          else trouble = "It wants " + src->substr(0, 120) + ", which is not in the file";
        } else scripts.push_back({module ? "module" : "", std::string(std::count(h.begin(), h.begin() + std::min(i, h.size()), '\n'), '\n') + h.substr(i, end - i)});
        i = end;
      } else if (tag == "canvas" || has("id")) tags.push_back(a);
    }
  }
  bool open(const Cart& cart_, std::string& why) {
    cart = cart_;
    auto fonts = cart.get("fonts");
    letters.folder = fonts;
    if (auto p = atof(cart.get("pace").c_str()); p >= 15 && p <= 60) beat = p, asked = true;
    auto load = [](const std::string& p) { std::vector<uint8_t> o; if (FILE* f = fopen(p.c_str(), "rb")) { uint8_t b[65536]; for (size_t n; (n = fread(b, 1, sizeof b, f));) o.insert(o.end(), b, b + n); fclose(f); } return o; };
    auto b = load(cart.path());
    if (b.empty()) return why = "the file is not there", false;
    // Whatever else came with it, by name.
    auto more = cart.get("with");
    for (size_t i = 0; i < more.size();) { size_t e = more.find('|', i); if (e == std::string::npos) e = more.size(); auto n = more.substr(i, e - i); files[n] = load(cart.folder + "/" + n), i = e + 1; }
    std::string src(b.begin(), b.end());
    auto first = src.find_first_not_of(" \t\r\n\xef\xbb\xbf");
    if (first != std::string::npos && src[first] == '<') page(src);
    else scripts.push_back({"", src});
    if (tags.empty() || std::none_of(tags.begin(), tags.end(), [](auto& t) { return t[0].second == "canvas"; })) {
      bool html = first != std::string::npos && src[first] == '<';
      if (!html) {
        // With its type said: otherwise some compilers read each pair as a list of its own.
        std::vector<std::pair<std::string, std::string>> a = {{"", "canvas"}, {"id", "game"}, {"width", "1280"}, {"height", "720"}};
        tags.insert(tags.begin(), a);
      }
    }
    auto early = trouble;
    if (scripts.empty() && early.empty()) return why = "there is no script in it", false;
    start();
    if (!early.empty()) trouble = early, news.push_back({"trouble", early});
    for (int i = atoi(cart.get("skip", "0").c_str()); i > 0; i--) step();
    return true;
  }
  ~Canvas() override {
    close();
    if (face) cairo_surface_destroy(face);
  }
};
}  // namespace

std::unique_ptr<Show> openCanvas(const Cart& cart, std::string& why) {
  auto r = std::make_unique<Canvas>();
  if (!r->open(cart, why)) return nullptr;
  return r;
}
