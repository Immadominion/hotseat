// The half of a computer in which the game is: it is told what came over the line (seat.hpp), and goes on from there.
#pragma once
#include <filesystem>
#include "player.hpp"

struct Play {
  Player g;
  /** The only place it writes to, and where a game that came over the line lies while it is played. */
  std::string home;
  /** The last thing anybody did that it has seen. */
  uint32_t seq = 0;
  bool loaded = false;
  /** A whole new game has just begun. */
  bool anew = false;
  /** Somebody new has the line, so this many pictures go out whether anything moves or not: they bring a copy's memory in before a hand does. */
  int warm = 0;

  /** A game can take all of this down with it. Then the server gives it again to the one that comes up in its place. Once is bad
   *  luck; after the second time it stays down, until somebody puts it on by hand. */
  explicit Play(const std::string& home) : home(home) {
    before = read(home + "/.went");
    std::error_code no;
    for (auto& f : std::filesystem::directory_iterator(home, no)) std::filesystem::remove_all(f.path(), no);
  }
  /** Now and then. */
  void looks(double t) {
    if (since && t - since > 15) remove((home + "/.went").c_str()), since = 0;
  }

  void told(uint8_t type, const uint8_t* p, uint32_t m, double t) {
    if ((type >= 1 && type <= 4) || type == 11 || type == 13) {
      if (m < 6) return;
      memcpy(&seq, p, 4), p += 4, m -= 4;
    }
    uint16_t x, y;
    uint32_t v;
    if (type == 10 && m) part(p[0], std::string((const char*)p + 1, m - 1), t);
    else if (type == 9 && m >= 4) memcpy(&v, p, 4), g.who(0, {std::string((const char*)p + 4, m - 4), v & 0xffffff, !(v >> 31)});
    else if (type == 12 && m >= 5) memcpy(&v, p + 1, 4), g.who(p[0], {std::string((const char*)p + 5, m - 5), v & 0xffffff, !(v >> 31)});
    else if (type == 11 && m >= 3) memcpy(&x, p + 1, 2), g.pad(p[0], x);
    else if (type == 14) g.asks(std::string((const char*)p, m)), warm = 3;
    else if (type == 5) letGo(), warm = 3;
    else if (!g.show) return;
    else if (type == 13 && m >= 6) memcpy(&x, p + 2, 2), memcpy(&y, p + 4, 2), point(p[0], {x / 65535.f, y / 65535.f, p[1] != 0});
    else if (type == 1 && m >= 4) memcpy(&x, p, 2), memcpy(&y, p + 2, 2), g.show->mouse(x / 65535.f, y / 65535.f);
    else if (type == 2) g.show->button(p[0], p[1]), down[p[0] & 3] = p[1];
    else if (type == 3) g.show->wheel((int8_t)p[1]);
    else if (type == 4 && m >= 5) memcpy(&v, p, 4), g.show->key(v, p[4]);
  }
  void letGo() {
    g.letGo();
    if (g.show) for (int b = 1; b < 4; b++) if (down[b]) g.show->button(b, false), down[b] = false;
    for (int n = 0; n < PADS; n++) if (at[n].down) point(n, {at[n].x, at[n].y, false});
  }

 private:
  struct Finger { float x, y; bool down; } at[PADS]{};
  void point(int n, Finger f) {
    if (n < PADS && g.show) at[n] = f, g.show->point(n, f.x, f.y, f.down);
  }
  std::string cart, before;
  std::vector<std::string> given;
  FILE* file = nullptr;
  size_t size = 0;
  double since = 0;
  bool down[4]{};

  void part(uint8_t what, const std::string& t, double at) {
    if (what == 0) cart = t, size = 0;
    else if (what == 3) {
      if (file) fclose(file), file = nullptr;
      if (t.empty() || t.size() > 80 || t[0] == '.' || t.find('/') != std::string::npos) return;
      // There is room for one game that was brought, so the last one goes first.
      if (!given.empty()) g.show.reset(), g.blank = true;
      for (auto& f : given) remove((home + "/" + f).c_str());
      given = {t}, file = fopen((home + "/" + t).c_str(), "wb");
    } else if (what == 1 && file && (size += t.size()) <= 40 << 20) fwrite(t.data(), 1, t.size(), file);
    else if (what == 2) {
      if (file) fclose(file), file = nullptr;
      loaded = anew = true;
      bool again = before == "1" + cart, twice = before == "2" + cart;
      before.clear();
      if (twice) return g.show.reset(), g.blank = true, void(g.news.push_back({"trouble", "it stopped twice"}));
      if (FILE* f = fopen((home + "/.went").c_str(), "wb")) fputc(again ? '2' : '1', f), fwrite(cart.data(), 1, cart.size(), f), fclose(f);
      since = at;
      auto own = readCart(cart, "").get("folder");
      g.load(cart, own.empty() ? home : own);
    }
  }
  static std::string read(const std::string& path) {
    std::string s;
    char b[4096];
    if (FILE* f = fopen(path.c_str(), "rb")) {
      for (size_t n; (n = fread(b, 1, sizeof b, f));) s.append(b, n);
      fclose(f);
    }
    return s;
  }
};
