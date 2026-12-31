// What plays on one of our computers. A game comes in over the line, as a few words and at most one file; nothing in here can
// fetch anything. Three kinds play it: retro.cpp (cartridges and other files, through a libretro core), canvas.cpp (a game that is
// one file of JavaScript) and drop.cpp (our own puzzle).
#pragma once
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <functional>
#include <map>
#include <memory>
#include <string>
#include <vector>

inline constexpr int SW = 1280, SH = 720, PADS = 8, RATE = 48000;

// A computer that has just been copied has none of its memory yet. Each 4 KB it touches is fetched then, at 0.04 ms to read and 0.12 ms
// to write where we measured it, and all that time nothing in there moves: 8 MB written are a quarter of a second in which nobody's hand does
// anything. So a picture is made in one place, turned into what the encoder takes on its way to the other half, and copied nowhere else.
inline constexpr size_t YUV = SW * SH * 3 / 2;
inline void dark(uint8_t* to) { memset(to, 16, SW * SH), memset(to + SW * SH, 128, YUV - SW * SH); }
#ifndef __clang__
[[gnu::optimize("O3")]]
#endif
inline void toYuv(const uint32_t* px, uint8_t* to) {
  for (int y = 0; y < SH; y++, px += SW)
    for (int x = 0; x < SW; x++) {
      uint32_t p = px[x];
      to[y * SW + x] = (66 * (p >> 16 & 255) + 129 * (p >> 8 & 255) + 25 * (p & 255) + 4224) >> 8;
    }
  px -= SW * SH;
  uint8_t *u = to + SW * SH, *v = u + SW * SH / 4;
  for (int y = 0; y < SH; y += 2, u += SW / 2, v += SW / 2) {
    const uint32_t *a = px + y * SW, *b = a + SW;
    for (int x = 0; x < SW / 2; x++) {
      uint32_t p = a[x * 2], q = a[x * 2 + 1], m = b[x * 2], n = b[x * 2 + 1];
      int r = (p >> 16 & 255) + (q >> 16 & 255) + (m >> 16 & 255) + (n >> 16 & 255), g = (p >> 8 & 255) + (q >> 8 & 255) + (m >> 8 & 255) + (n >> 8 & 255), l = (p & 255) + (q & 255) + (m & 255) + (n & 255);
      u[x] = (-38 * r - 74 * g + 112 * l + 131584) >> 10;
      v[x] = (112 * r - 94 * g - 18 * l + 131584) >> 10;
    }
  }
}

/** What is held on one controller, a bit for each. The browser and the server use the same numbers (server/src/wire.ts). */
enum Hold : uint16_t { UP = 1, DOWN = 2, LEFT = 4, RIGHT = 8, A = 16, B = 32, X = 64, Y = 128, L = 256, R = 512, START = 1024, SELECT = 2048 };

/** One line each, `word=the rest`. `core`, `file` and whatever that kind understands. */
struct Cart {
  std::map<std::string, std::string> is;
  /** Where its files are. */
  std::string folder;
  std::string get(const std::string& k, const std::string& or_ = "") const {
    auto i = is.find(k);
    return i == is.end() ? or_ : i->second;
  }
  std::string path() const { return folder + "/" + get("file"); }
};

struct Who {
  std::string name;
  uint32_t rgb = 0x6466ed;
  bool here = false;
};

struct Show {
  virtual ~Show() = default;
  /** How often it wants to go on in a second. */
  virtual double pace() const { return 60; }
  virtual void step() = 0;
  /** Its picture on the whole screen, if it has a new one. It stays as it is until the next step, and is nowhere else: the first time
   *  a computer that was copied touches a piece of its memory costs it far more than drawing there (seat.hpp). */
  virtual const uint32_t* look() = 0;
  /** The next look gets the picture, new or not. */
  virtual void repeats() {}
  /** Two channels at RATE, whatever has come since the last time. */
  virtual void sound(std::vector<int16_t>&) {}
  virtual void pad(int, uint16_t) {}
  /** Where several play at once, each has a finger of their own on the picture: whose, where, and whether it is down. */
  virtual void point(int, float, float, bool) {}
  virtual void mouse(float, float) {}
  virtual void button(int, bool) {}
  virtual void wheel(int) {}
  virtual void key(uint32_t, bool) {}
  /** Who holds a controller. The first is also who has the mouse. */
  virtual void who(int, const Who&) {}
  /** What the streamer asks people to do, in their own words. Nothing, when they have written nothing. */
  virtual void asks(const std::string&) {}
  /** Has it nothing to do until somebody does something? */
  virtual bool still() { return false; }
  /** Something it has to tell: "trouble" and why it stopped, "win" and who, "score" and whose and how much. */
  virtual bool said(std::string&, std::string&) { return false; }
};

std::unique_ptr<Show> openRetro(const Cart&, const std::string& cores, std::string& why);
std::unique_ptr<Show> openCanvas(const Cart&, std::string& why);
std::unique_ptr<Show> openDrop(const Cart&, std::string& why);

/** Through the menus, so that whoever picks it lands in the game: `into=60:1024 100:16 300:0` presses what those bits say at those
 *  steps, for a tenth of a second each, and hands it over after the last. Nobody sees or hears any of it. */
inline void goInto(Show& s, const std::string& way) {
  std::vector<int16_t> away;
  int at = 0;
  for (const char* p = way.c_str(); *p;) {
    int step = 0, bits = 0, n = 0;
    if (sscanf(p, " %d:%d%n", &step, &bits, &n) != 2 || !n) break;
    p += n;
    for (; at < step && at < 1800; at++) s.step(), away.clear(), s.sound(away);
    if (bits) s.pad(0, bits & 4095);
    for (int e = at + 6; bits && at < e; at++) s.step(), away.clear(), s.sound(away);
    s.pad(0, 0);
  }
}

inline std::unique_ptr<Show> openShow(const Cart& c, const std::string& cores, std::string& why) {
  auto k = c.get("core");
  auto s = k == "canvas" ? openCanvas(c, why) : k == "drop" ? openDrop(c, why) : openRetro(c, cores, why);
  if (s) goInto(*s, c.get("into"));
  return s;
}

/** The words of a cartridge. */
inline Cart readCart(const std::string& text, const std::string& folder) {
  Cart c;
  c.folder = folder;
  for (size_t i = 0; i < text.size();) {
    size_t e = text.find('\n', i);
    if (e == std::string::npos) e = text.size();
    auto l = text.substr(i, e - i);
    if (auto q = l.find('='); q != std::string::npos) c.is[l.substr(0, q)] = l.substr(q + 1);
    i = e + 1;
  }
  return c;
}
