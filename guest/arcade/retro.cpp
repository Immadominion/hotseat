// A game file and the core that knows its console. The core is a library of ours on the disk; the file may be anybody's.
#include <dlfcn.h>
#include <sys/stat.h>
#include <algorithm>
#include <cmath>
#include <cstdarg>
#include <cstdio>
#include <cstring>
#include "libretro.h"
#include "show.hpp"
#ifdef __APPLE__
#define TAIL "_libretro.dylib"
#else
#define TAIL "_libretro.so"
#endif

namespace {
struct Core {
  void* lib = nullptr;
#define F(name) decltype(&retro_##name) name = nullptr;
#define ALL F(init) F(deinit) F(api_version) F(get_system_info) F(get_system_av_info) F(set_environment) F(set_video_refresh) \
  F(set_audio_sample) F(set_audio_sample_batch) F(set_input_poll) F(set_input_state) F(set_controller_port_device) F(run) F(reset) \
  F(load_game) F(unload_game)
  ALL
#undef F
  bool open(const std::string& path) {
    if (!(lib = dlopen(path.c_str(), RTLD_NOW | RTLD_LOCAL))) return false;
#define F(name) if (!(name = (decltype(name))dlsym(lib, "retro_" #name))) return false;
    ALL
#undef F
    return true;
  }
};

struct Retro final : Show {
  Core c;
  Cart cart;
  std::string home;
  std::map<std::string, std::string> set;
  std::vector<uint8_t> rom;
  retro_system_av_info av{};
  retro_pixel_format fmt = RETRO_PIXEL_FORMAT_0RGB1555;
  retro_frame_time_callback beat{};
  std::vector<uint32_t> pic;
  int pw = 0, ph = 0;
  bool fresh = false, begun = false, over = false;
  uint16_t held[PADS]{};
  float mx = .5f, my = .5f, lx = 0, ly = 0;
  bool down[4]{};
  retro_keyboard_callback keys{};
  std::map<unsigned, bool> kb;
  int spin = 0;
  std::vector<std::pair<int, uint16_t>> script;
  int frame = 0;
  static Retro* on;

  static void log(retro_log_level l, const char* f, ...) {
    if (l < RETRO_LOG_WARN) return;
    va_list a;
    va_start(a, f), vfprintf(stderr, f, a), va_end(a);
  }
  static bool env(unsigned what, void* d) {
    Retro& r = *on;
    switch (what & ~(unsigned)RETRO_ENVIRONMENT_EXPERIMENTAL) {
      case RETRO_ENVIRONMENT_GET_CAN_DUPE: return *(bool*)d = true;
      case RETRO_ENVIRONMENT_GET_SYSTEM_DIRECTORY:
      case RETRO_ENVIRONMENT_GET_CORE_ASSETS_DIRECTORY: return *(const char**)d = r.cart.folder.c_str(), true;
      case RETRO_ENVIRONMENT_GET_SAVE_DIRECTORY: return *(const char**)d = r.home.c_str(), true;
      case RETRO_ENVIRONMENT_SET_PIXEL_FORMAT: return r.fmt = *(retro_pixel_format*)d, true;
      case RETRO_ENVIRONMENT_GET_LOG_INTERFACE: return ((retro_log_callback*)d)->log = log, true;
      case RETRO_ENVIRONMENT_SET_SUPPORT_NO_GAME: return true;
      case RETRO_ENVIRONMENT_GET_VARIABLE: {
        auto v = (retro_variable*)d;
        auto i = r.set.find(v->key);
        return v->value = i == r.set.end() ? nullptr : i->second.c_str(), v->value != nullptr;
      }
      case RETRO_ENVIRONMENT_GET_VARIABLE_UPDATE: return *(bool*)d = false, true;
      case RETRO_ENVIRONMENT_GET_CORE_OPTIONS_VERSION: return *(unsigned*)d = 0, true;
      case RETRO_ENVIRONMENT_SET_VARIABLES:
        // The first choice of each is the one it would take by itself; a core that asks for one it told us of must get an answer.
        for (auto v = (const retro_variable*)d; v && v->key; v++) {
          if (r.set.count(v->key) || !v->value) continue;
          std::string t = v->value;
          auto a = t.find("; ");
          if (a == std::string::npos) continue;
          r.set[v->key] = t.substr(a + 2, t.find('|', a) - a - 2);
        }
        return true;
      case RETRO_ENVIRONMENT_SET_GEOMETRY: return r.av.geometry.aspect_ratio = ((retro_game_geometry*)d)->aspect_ratio, true;
      case RETRO_ENVIRONMENT_SET_SYSTEM_AV_INFO: return r.av = *(retro_system_av_info*)d, true;
      case RETRO_ENVIRONMENT_GET_INPUT_BITMASKS & ~RETRO_ENVIRONMENT_EXPERIMENTAL: return true;
      case RETRO_ENVIRONMENT_GET_INPUT_DEVICE_CAPABILITIES:
        return *(uint64_t*)d = 1 << RETRO_DEVICE_JOYPAD | 1 << RETRO_DEVICE_MOUSE | 1 << RETRO_DEVICE_POINTER | 1 << RETRO_DEVICE_KEYBOARD | 1 << RETRO_DEVICE_ANALOG, true;
      case RETRO_ENVIRONMENT_SET_FRAME_TIME_CALLBACK: return r.beat = *(retro_frame_time_callback*)d, true;
      case RETRO_ENVIRONMENT_SET_KEYBOARD_CALLBACK: return r.keys = *(retro_keyboard_callback*)d, true;
      case RETRO_ENVIRONMENT_GET_LANGUAGE: return *(unsigned*)d = RETRO_LANGUAGE_ENGLISH, true;
      case RETRO_ENVIRONMENT_GET_USERNAME: return *(const char**)d = nullptr, false;
      case RETRO_ENVIRONMENT_SHUTDOWN: return r.over = true;
      case RETRO_ENVIRONMENT_SET_INPUT_DESCRIPTORS:
      case RETRO_ENVIRONMENT_SET_CONTROLLER_INFO:
      case RETRO_ENVIRONMENT_SET_PERFORMANCE_LEVEL:
      case RETRO_ENVIRONMENT_SET_MESSAGE:
      case RETRO_ENVIRONMENT_SET_SUBSYSTEM_INFO: return true;
      default: return false;  // graphics cards, networks, other people's folders: there are none
    }
  }
  static void video(const void* d, unsigned w, unsigned h, size_t pitch) {
    Retro& r = *on;
    if (!d || d == RETRO_HW_FRAME_BUFFER_VALID || !w || !h || w > 4096 || h > 4096) return;
    r.pic.resize(w * h), r.pw = w, r.ph = h, r.fresh = true;
    for (unsigned y = 0; y < h; y++) {
      auto from = (const uint8_t*)d + y * pitch;
      auto to = &r.pic[y * w];
      if (r.fmt == RETRO_PIXEL_FORMAT_XRGB8888) memcpy(to, from, w * 4);
      else
        for (unsigned x = 0; x < w; x++) {
          uint32_t p = ((const uint16_t*)from)[x];
          uint32_t rr = r.fmt == RETRO_PIXEL_FORMAT_RGB565 ? p >> 11 : p >> 10 & 31, b = p & 31;
          uint32_t g = r.fmt == RETRO_PIXEL_FORMAT_RGB565 ? (p >> 5 & 63) * 255 / 63 : (p >> 5 & 31) * 255 / 31;
          to[x] = (rr * 255 / 31) << 16 | g << 8 | b * 255 / 31;
        }
    }
  }
  std::vector<int16_t> raw;
  double at = 0;
  static size_t batch(const int16_t* d, size_t n) {
    on->raw.insert(on->raw.end(), d, d + n * 2);
    return n;
  }
  static void one(int16_t l, int16_t r) { on->raw.push_back(l), on->raw.push_back(r); }
  void sound(std::vector<int16_t>& to) override {
    double k = std::max(8000., av.timing.sample_rate) / RATE;
    size_t n = raw.size() / 2;
    while (at + 1 < n) {
      size_t i = at;
      double f = at - i;
      for (int c = 0; c < 2; c++) to.push_back(raw[i * 2 + c] + (raw[i * 2 + 2 + c] - raw[i * 2 + c]) * f);
      at += k;
    }
    size_t used = std::min(n, (size_t)at);
    raw.erase(raw.begin(), raw.begin() + used * 2), at -= used;
  }
  static void poll() {}
  static unsigned bit(unsigned id) {
    static const uint16_t to[] = {B, Y, SELECT, START, UP, DOWN, LEFT, RIGHT, A, X, L, R};
    return id < 12 ? to[id] : 0;
  }
  static int16_t input(unsigned port, unsigned dev, unsigned index, unsigned id) {
    Retro& r = *on;
    if (port >= PADS) return 0;
    switch (dev & 0xff) {
      case RETRO_DEVICE_JOYPAD: {
        if (id == RETRO_DEVICE_ID_JOYPAD_MASK) {
          int m = 0;
          for (unsigned i = 0; i < 12; i++) m |= r.held[port] & bit(i) ? 1 << i : 0;
          return m;
        }
        return r.held[port] & bit(id) ? 1 : 0;
      }
      case RETRO_DEVICE_ANALOG:
        if (index != RETRO_DEVICE_INDEX_ANALOG_LEFT) return 0;
        return id == RETRO_DEVICE_ID_ANALOG_X ? (r.held[port] & RIGHT ? 32000 : 0) - (r.held[port] & LEFT ? 32000 : 0)
                                              : (r.held[port] & DOWN ? 32000 : 0) - (r.held[port] & UP ? 32000 : 0);
      case RETRO_DEVICE_POINTER:
        if (port || index) return 0;
        if (id == RETRO_DEVICE_ID_POINTER_X) return (r.mx * 2 - 1) * 32767;
        if (id == RETRO_DEVICE_ID_POINTER_Y) return (r.my * 2 - 1) * 32767;
        if (id == RETRO_DEVICE_ID_POINTER_PRESSED) return r.down[1];
        if (id == RETRO_DEVICE_ID_POINTER_COUNT) return r.down[1];
        return 0;
      case RETRO_DEVICE_MOUSE:
        if (port) return 0;
        if (id == RETRO_DEVICE_ID_MOUSE_X) return r.dx;
        if (id == RETRO_DEVICE_ID_MOUSE_Y) return r.dy;
        if (id == RETRO_DEVICE_ID_MOUSE_LEFT) return r.down[1];
        if (id == RETRO_DEVICE_ID_MOUSE_RIGHT) return r.down[3];
        if (id == RETRO_DEVICE_ID_MOUSE_MIDDLE) return r.down[2];
        if (id == RETRO_DEVICE_ID_MOUSE_WHEELUP) return r.spin < 0;
        if (id == RETRO_DEVICE_ID_MOUSE_WHEELDOWN) return r.spin > 0;
        return 0;
      case RETRO_DEVICE_KEYBOARD: return r.kb.count(id) && r.kb[id];
      default: return 0;
    }
  }
  int dx = 0, dy = 0;

  double pace() const override { return av.timing.fps > 10 && av.timing.fps < 200 ? av.timing.fps : 60; }
  void step() override {
    on = this;
    if (over) return;
    // The way through its menus, pressed by us before anybody sees them.
    uint16_t mine = held[0];
    for (auto& [f, m] : script)
      if (f == frame) spinHeld = m;
    if (!script.empty() && frame <= script.back().first) held[0] = spinHeld;
    // A mouse only says how far it has gone. It starts in a corner, and from there on it is where the arrow is.
    int w = std::max(1, pw), h = std::max(1, ph);
    if (frame == 0) dx = -4000, dy = -4000, lx = ly = 0;
    else {
      float tx = mx * w, ty = my * h;
      dx = std::lround(tx - lx), dy = std::lround(ty - ly), lx += dx, ly += dy;
    }
    if (beat.callback) beat.callback(beat.reference);
    c.run();
    held[0] = mine, spin = 0, frame++;
  }
  uint16_t spinHeld = 0;

  /** Where on the whole screen its picture is. */
  int bx = 0, by = 0, bw = SW, bh = SH, forW = 0, forH = 0;
  float forA = 0;
  std::vector<int> cx, cy;
  std::vector<uint8_t> fx, fy;
  void place() {
    float a = av.geometry.aspect_ratio > 0 ? av.geometry.aspect_ratio : float(pw) / ph;
    if (auto w = cart.get("wide"); !w.empty()) a = atof(w.c_str());
    if (pw == forW && ph == forH && a == forA) return;
    forW = pw, forH = ph, forA = a;
    bh = SH, bw = std::lround(SH * a);
    if (bw > SW) bw = SW, bh = std::lround(SW / a);
    bw &= ~1, bh &= ~1, bx = (SW - bw) / 2, by = (SH - bh) / 2;
    // Every pixel stays a square with a clean edge, however large it is shown.
    auto line = [](int from, int to, std::vector<int>& c, std::vector<uint8_t>& f) {
      c.resize(to), f.resize(to);
      float k = float(from) / to, sharp = std::max(1.f, to / float(from));
      for (int i = 0; i < to; i++) {
        float p = (i + .5f) * k - .5f, b = std::floor(p), r = p - b;
        r = std::clamp((r - .5f) * sharp + .5f, 0.f, 1.f);
        c[i] = std::clamp((int)b, 0, from - 1), f[i] = c[i] + 1 >= from || b < 0 ? 0 : (uint8_t)std::lround(r * 255);
      }
    };
    line(pw, bw, cx, fx), line(ph, bh, cy, fy);
  }
  static uint32_t mix(uint32_t a, uint32_t b, uint32_t f) {
    uint32_t rb = ((a & 0xff00ff) * (256 - f) + (b & 0xff00ff) * f) >> 8 & 0xff00ff, g = ((a & 0xff00) * (256 - f) + (b & 0xff00) * f) >> 8 & 0xff00;
    return rb | g;
  }
  int since = 99;
  std::vector<uint32_t> whole = std::vector<uint32_t>(SW * SH);
  void repeats() override { fresh = pw > 0 && ph > 0; }
  const uint32_t* look() override {
    if (!fresh) return nullptr;
    fresh = false;
    uint32_t* to = whole.data();
    place();
    // What is left beside it is the same picture, large, soft and dark.
    if (bx > 0 || by > 0) {
      constexpr int N = 16, M = 9;
      static float s[M][N][3];
      for (int j = 0; j < M; j++)
        for (int i = 0; i < N; i++) {
          float sum[3]{};
          int n = 0;
          for (int y = j * ph / M; y < std::max(j * ph / M + 1, (j + 1) * ph / M); y += std::max(1, ph / M / 6))
            for (int x = i * pw / N; x < std::max(i * pw / N + 1, (i + 1) * pw / N); x += std::max(1, pw / N / 6)) {
              uint32_t p = pic[y * pw + x];
              sum[0] += p >> 16 & 255, sum[1] += p >> 8 & 255, sum[2] += p & 255, n++;
            }
          // Slowly, or it would flicker with every shot.
          for (int k = 0; k < 3; k++) s[j][i][k] += (sum[k] / n * .42f + 9 - s[j][i][k]) * (since > 60 ? 1.f : .06f);
        }
      since = 0;
      auto px = [&](int x, int y) {
        float u = std::clamp((x + .5f) / SW * N - .5f, 0.f, N - 1.001f), v = std::clamp((y + .5f) / SH * M - .5f, 0.f, M - 1.001f);
        int i = u, j = v;
        float f = u - i, g = v - j;
        f = f * f * (3 - 2 * f), g = g * g * (3 - 2 * g);
        uint32_t o = 0;
        static uint32_t dot = 1;
        dot = dot * 1664525 + 1013904223;
        float d = (dot >> 24) / 255.f - .5f;
        for (int k = 0; k < 3; k++) {
          float c = (s[j][i][k] * (1 - f) + s[j][i + 1][k] * f) * (1 - g) + (s[j + 1][i][k] * (1 - f) + s[j + 1][i + 1][k] * f) * g;
          o = o << 8 | (uint32_t)std::clamp(c + d, 0.f, 255.f);
        }
        return o;
      };
      // Four by four at a time: nobody sees it, and it is most of the screen.
      for (int y = 0; y < SH; y += 4)
        for (int x = 0; x < SW; x += 4) {
          if (x >= bx + 4 && x + 8 <= bx + bw && y >= by + 4 && y + 8 <= by + bh) continue;
          uint32_t p = px(x, y);
          for (int j = 0; j < 4; j++)
            for (int i = 0; i < 4; i++) to[(y + j) * SW + x + i] = p;
        }
    }
    std::vector<uint32_t> a(bw), b(bw);
    int have = -1;
    auto row = [&](int y, std::vector<uint32_t>& o) {
      const uint32_t* p = &pic[y * pw];
      for (int x = 0; x < bw; x++) o[x] = fx[x] ? mix(p[cx[x]], p[cx[x] + 1], fx[x]) : p[cx[x]] & 0xffffff;
    };
    for (int y = 0; y < bh; y++) {
      if (cy[y] != have) have = cy[y], row(have, a), have + 1 < ph ? row(have + 1, b) : (void)(b = a);
      uint32_t* o = to + (by + y) * SW + bx;
      if (!fy[y]) memcpy(o, a.data(), bw * 4);
      else
        for (int x = 0; x < bw; x++) o[x] = mix(a[x], b[x], fy[y]);
    }
    return to;
  }

  void pad(int n, uint16_t m) override { if (n >= 0 && n < PADS) held[n] = m; }
  void mouse(float x, float y) override {
    mx = std::clamp((x * SW - bx) / bw, 0.f, 1.f), my = std::clamp((y * SH - by) / bh, 0.f, 1.f);
  }
  void button(int b, bool d) override { if (b > 0 && b < 4) down[b] = d; }
  void wheel(int d) override { spin = d; }
  void key(uint32_t sym, bool d) override {
    unsigned k = sym;
    static const std::map<uint32_t, unsigned> to = {{0xff08, RETROK_BACKSPACE}, {0xff09, RETROK_TAB}, {0xff0d, RETROK_RETURN}, {0xff51, RETROK_LEFT}, {0xff52, RETROK_UP}, {0xff53, RETROK_RIGHT}, {0xff54, RETROK_DOWN}, {0xffe1, RETROK_LSHIFT}, {0xffe2, RETROK_RSHIFT}, {0xffff, RETROK_DELETE}};
    if (auto i = to.find(sym); i != to.end()) k = i->second;
    else if (sym >= 'A' && sym <= 'Z') k = sym + 32;
    else if (sym < 32 || sym > 126) return;
    kb[k] = d;
    on = this;
    if (keys.callback) keys.callback(d, k, sym < 127 ? sym : 0, 0);
  }

  bool open(const Cart& cart_, const std::string& cores, std::string& why) {
    cart = cart_, on = this;
    home = getenv("HOME") ? getenv("HOME") : ".";
    for (auto& [k, v] : cart.is)
      if (k.rfind("set.", 0) == 0) set[k.substr(4)] = v;
    for (size_t i = 0, e; i < cart.get("script").size(); i = e + 1) {
      auto t = cart.get("script");
      if ((e = t.find(' ', i)) == std::string::npos) e = t.size();
      auto one = t.substr(i, e - i);
      auto q = one.find(':');
      if (q != std::string::npos) script.push_back({atoi(one.c_str()), (uint16_t)atoi(one.c_str() + q + 1)});
    }
    auto name = cart.get("core");
    if (name.empty() || name.find_first_not_of("abcdefghijklmnopqrstuvwxyz0123456789_-") != std::string::npos) return why = "no such machine", false;
    if (!c.open(cores + "/" + name + TAIL)) return why = std::string("no machine for it: ") + (dlerror() ?: ""), false;
    c.set_environment(env);
    c.init(), begun = true;
    c.set_video_refresh(video), c.set_audio_sample(one), c.set_audio_sample_batch(batch), c.set_input_poll(poll), c.set_input_state(input);
    retro_system_info info{};
    c.get_system_info(&info);
    retro_game_info g{};
    auto path = cart.path();
    if (!cart.get("file").empty()) {
      g.path = path.c_str();
      if (!info.need_fullpath) {
        FILE* f = fopen(g.path, "rb");
        if (!f) return why = "the file is not there", false;
        uint8_t b[65536];
        for (size_t n; (n = fread(b, 1, sizeof b, f));) rom.insert(rom.end(), b, b + n);
        fclose(f);
        g.data = rom.data(), g.size = rom.size();
      }
    }
    if (!c.load_game(cart.get("file").empty() ? nullptr : &g)) return why = "it does not start", false;
    loaded = true;
    c.get_system_av_info(&av);
    int pads = std::max(1, atoi(cart.get("players", "1").c_str()));
    for (int i = 0; i < pads && i < PADS; i++) c.set_controller_port_device(i, RETRO_DEVICE_JOYPAD);
    // Through its menus as fast as it goes.
    for (int i = atoi(cart.get("skip", "0").c_str()); i > 0; i--) step(), raw.clear();
    at = 0;
    return true;
  }
  bool loaded = false;
  ~Retro() override {
    on = this;
    if (loaded) c.unload_game();
    if (begun) c.deinit();
    if (c.lib) dlclose(c.lib);
    on = nullptr;
  }
};
Retro* Retro::on = nullptr;
}  // namespace

std::unique_ptr<Show> openRetro(const Cart& cart, const std::string& cores, std::string& why) {
  auto r = std::make_unique<Retro>();
  if (!r->open(cart, cores, why)) return nullptr;
  return r;
}
