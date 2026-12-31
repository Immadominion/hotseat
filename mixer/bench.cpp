/* How long each part of the drawing takes.   make bench && ./bench ../guest/fonts art [picture.ppm] */
#include "look.hpp"
#include <chrono>
#include <cstdio>
#include <functional>
static void time(const char *what, int n, const std::function<void(int)> &f) {
  std::vector<double> t;
  for (int i = 0; i < n; i++) {
    auto a = std::chrono::steady_clock::now();
    f(i);
    t.push_back(std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - a).count());
  }
  std::sort(t.begin(), t.end());
  printf("%-44s %6.1f ms   worst %6.1f\n", what, t[n / 2], t.back());
}
static FramePtr frame(int id) {
  auto f = std::make_shared<Frame>();
  f->w = 1280, f->h = 720, f->id = (uint64_t)id;
  f->y.resize(1280 * 720), f->u.assign(640 * 360, 120), f->v.assign(640 * 360, 140);
  for (int i = 0; i < 1280 * 720; i++) f->y[(size_t)i] = (uint8_t)(60 + ((i % 1280 / 40 + i / 1280 / 40) & 1) * 120);
  return f;
}
int main(int, char **a) {
  Look l(1920, 1080, a[1], a[2]);
  const Rgb peri{{.392f, .4f, .93f}}, coral{{1, .294f, .227f}}, leaf{{.055f, .624f, .357f}}, paper{{.965f, .949f, .988f}};
  Air air{peri};
  Pane c{1, frame(1), {62, 114, 1440, 810}, 10, peri, 14};
  auto one = [&](auto &&change) {
    return [&, change](int i) {
      l.begin(), change(i), l.room(air), l.pane(c), l.end();
    };
  };
  time("the room, moved", 60, [&](int i) { air.tint = i % 2 ? peri : coral, l.room(air); });
  time("the room, the same", 60, [&](int) { l.room(air); });
  time("one pane, nothing new", 60, one([](int) {}));
  time("one pane, new picture", 60, one([&](int i) { c.screen = frame(100 + i); }));
  time("one pane, a ripple", 60, one([&](int i) { c.rt = i / 60.f; }));
  c.rt = -1;
  time("one pane, out of focus", 60, one([&](int i) { c.blur = i / 60.f; }));
  c.blur = 0;
  time("one becomes eight", 40, [&](int i) {
    l.begin(), l.room(air);
    for (int k = 0; k < 8; k++) {
      Pane d = c;
      d.frame = 0;
      float t = std::clamp(i / 19.f - k * .045f, 0.f, 1.f), go = 1 - powf(1 - t, 4);
      d.key = 10 + k, d.at = {154 + go * (48 + (k % 4) * 459.f - 154), 40 + go * (260 + (k / 4) * 340.f - 40), 1612 - go * 1183, (1612 - go * 1183) / 16 * 9};
      l.pane(d);
    }
    l.end();
  });
  time("an arrow with a name", 60, [&](int) { l.arrow({800, 500, 50, 1, false, true, coral, "Mirabel"}); });
  time("words", 60, [&](int) { l.words("Join in: hotseat.example/mirabel", {1872, 52, 40, 900, 2, true, paper}); });
  time("sixteen hands", 60, [&](int) { for (int k = 0; k < 16; k++) l.hand({60 + k * 120.f, 990, 150, .02f * k, 1, k & 7, k % 3 ? coral : leaf, "Ada", 1}); });
  std::vector<uint8_t> y(1920 * 1080), u(960 * 540), v(960 * 540);
  time("to the encoder's colours", 60, [&](int) { toYuv(l.pixels(), 1920, 1080, y.data(), 1920, u.data(), v.data(), 960); });
  if (a[3]) {
    c.rt = -1, air.tint = peri;
    l.begin(), l.room(air), l.pane(c);
    for (int k = 0; k < 9; k++) l.hand({120 + k * 170.f, k == 4 ? 938 : k % 3 ? 1024.f : 996.f, 150, .05f * (k % 3 - 1), 1, k & 7, k % 3 ? coral : leaf, k == 4 ? "\u674e\u5c0f\u9f99 \U0001f525" : "Dewi", k == 4 ? 1.f : 0});
    l.words("Can you beat 1:12?", {62, 54, 44, 800, 0, true, paper}), l.words("Join in: hotseat.example/mirabel", {1872, 54, 40, 900, 2, true, paper});
    l.words("Mirabel", {1552, 124, 44, 320, 0, true, paper, &coral}), l.words("37", {1552, 236, 150, 320, 0, true, paper});
    l.line(1556, 330, 1868, .62f, 8, 28, coral, 1, ""), l.words("then Dewi, \u0417\u043e\u044f and 3 more", {1552, 380, 28, 320, 0, false, paper});
    l.arrow({800, 500, 50, 1, false, true, coral, "Mirabel"});
    l.end();
    FILE *f = fopen(a[3], "wb");
    fprintf(f, "P6 1920 1080 255\n");
    for (int i = 0; i < 1920 * 1080; i++) {
      uint32_t p = l.pixels()[i];
      uint8_t b[3] = {(uint8_t)(p >> 16), (uint8_t)(p >> 8), (uint8_t)p};
      fwrite(b, 1, 3, f);
    }
    fclose(f);
  }
}
