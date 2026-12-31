// What is the same wherever a game plays: it is opened, goes on in even steps, is drawn when there is something new, and hears
// everything that was pressed, in order and each for at least one step.
#pragma once
#include <algorithm>
#include <cairo.h>
#include <cmath>
#include <cstring>
#include <deque>
#include "show.hpp"

struct Player {
  std::string cores, fonts;
  std::unique_ptr<Show> show;
  std::deque<uint16_t> pads[PADS];
  Who seats[PADS];
  std::string note;
  std::vector<int16_t> heard;
  std::vector<std::pair<std::string, std::string>> news;
  double owed = 0, last = 0;
  bool blank = true;

  /** Another game, or the same one from the beginning. */
  void load(const std::string& text, const std::string& folder) {
    show.reset(), heard.clear(), blank = true, owed = 0;
    for (auto& p : pads) p.clear();
    auto cart = readCart(text, folder);
    cart.is["fonts"] = fonts;
    std::string why = "it did not open";
    try {
      show = openShow(cart, cores, why);
    } catch (const std::exception& e) {
      why = e.what();
    }
    if (!show) return void(news.push_back({"trouble", why}));
    if (!note.empty()) show->asks(note);
    for (int i = 0; i < PADS; i++) if (seats[i].here || !seats[i].name.empty()) show->who(i, seats[i]);
    news.push_back({"on", cart.get("id")});
  }
  void who(int n, const Who& w) {
    if (n < 0 || n >= PADS) return;
    seats[n] = w;
    if (show) show->who(n, w);
  }
  void asks(std::string s) {
    note = std::move(s);
    if (show) show->asks(note);
  }
  void pad(int n, uint16_t bits) {
    if (n < 0 || n >= PADS) return;
    // Up and down count as nothing, as on a real one.
    if ((bits & (UP | DOWN)) == (UP | DOWN)) bits &= ~(UP | DOWN);
    if ((bits & (LEFT | RIGHT)) == (LEFT | RIGHT)) bits &= ~(LEFT | RIGHT);
    if (pads[n].size() < 32) pads[n].push_back(bits);
    else pads[n].back() = bits;
  }
  void letGo() {
    for (int i = 0; i < PADS; i++) pad(i, 0);
  }
  bool still() const { return !show || show->still(); }
  /** Goes on to now. `ear`: does anybody listen? */
  void run(double now, bool ear = true) {
    double pace = show ? show->pace() : 60, dt = now - last;
    last = now;
    if (!show) return;
    owed = std::min(owed + std::clamp(dt, 0., .25), 5 / pace);
    for (; owed >= 1 / pace; owed -= 1 / pace) {
      for (int i = 0; i < PADS; i++)
        if (!pads[i].empty()) show->pad(i, pads[i].front()), pads[i].pop_front();
      show->step();
      if (ear) show->sound(heard);
      else {
        std::vector<int16_t> away;
        show->sound(away);
      }
      for (std::string a, b; show->said(a, b);) if (news.size() < 100) news.push_back({a, b});
    }
    // Never more behind than a tenth of a second, however slow the computer was for a moment.
    if (size_t most = RATE / 5; heard.size() > most * 2) heard.erase(heard.begin(), heard.end() - most);
  }
  /** Until the next step, in seconds. */
  double next() const { return show ? std::max(0., 1 / show->pace() - owed) : 1; }
  const uint32_t* look() {
    if (show) return blank = false, show->look();
    if (!blank) return nullptr;
    blank = false;
    // Nothing in it: a quiet dark screen.
    empty.resize(SW * SH);
    auto* s = cairo_image_surface_create_for_data((uint8_t*)empty.data(), CAIRO_FORMAT_RGB24, SW, SH, SW * 4);
    cairo_t* c = cairo_create(s);
    auto* p = cairo_pattern_create_radial(SW / 2., SH * .55, 0, SW / 2., SH * .55, SW * .7);
    cairo_pattern_add_color_stop_rgb(p, 0, .13, .11, .18), cairo_pattern_add_color_stop_rgb(p, 1, .04, .035, .06);
    cairo_set_source(c, p), cairo_paint(c), cairo_pattern_destroy(p), cairo_destroy(c), cairo_surface_destroy(s);
    return empty.data();
  }

 private:
  std::vector<uint32_t> empty;
};
