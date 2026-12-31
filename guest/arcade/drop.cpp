// Our own puzzle, as one of the games that play here.
#include <box2d/box2d.h>
#include <cairo/cairo.h>
#include <poll.h>
#include <time.h>
#include <algorithm>
#include <cmath>
#include <cstring>
#include <tuple>
#include "show.hpp"
namespace drop {
#include "../drop/drop.cpp"
}

namespace {
using namespace drop;
struct Drop final : Show {
  Game g;
  P at{0, 0};
  cairo_surface_t *fixed = cairo_image_surface_create(CAIRO_FORMAT_RGB24, W, H), *face = cairo_image_surface_create(CAIRO_FORMAT_RGB24, W, H);
  Drop(int level) { g.open(level), g.seen(false); }
  ~Drop() override { cairo_surface_destroy(fixed), cairo_surface_destroy(face); }
  void step() override { g.step(1 / 60.f); }
  bool still() override { return g.still() && !g.drawing && !g.dirty; }
  void repeats() override { g.dirty = true; }
  const uint32_t* look() override {
    if (!g.dirty) return nullptr;
    if (g.stale) {
      cairo_t* f = cairo_create(fixed);
      g.base(f), cairo_destroy(f), g.stale = false;
    }
    cairo_t* c = cairo_create(face);
    g.ahead = 0, g.draw(c, fixed), cairo_destroy(c), cairo_surface_flush(face), g.dirty = false;
    return (const uint32_t*)cairo_image_surface_get_data(face);
  }
  void mouse(float x, float y) override { g.move(at = {x * (W - 1), y * (H - 1)}); }
  void button(int b, bool down) override {
    if (b != 1) return;
    if (!down) return g.up();
    g.touched();
    if (!g.press(at)) g.down(at);
  }
  void who(int n, const Who& w) override {
    if (n) return;
    g.name = w.name, g.seen(w.here), g.holds(w.rgb & 0xffffff);
  }
};
}  // namespace

std::unique_ptr<Show> openDrop(const Cart& c, std::string&) { return std::make_unique<Drop>(atoi(c.get("level", "0").c_str())); }
