/* Draws what the page draws (the dark room, the computers, hands, words) without a graphics card.
 * The picture is one 32-bit canvas (B G R A in memory, as cairo and libyuv both like it). The formulas for the room
 * and the glass are those of web/src/air.ts and web/src/pane.ts: change them together. */
#pragma once
#include <cairo.h>
#include <pango/pangocairo.h>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <map>
#include <memory>
#include <string>
#include <vector>

struct Rgb {
  float c[3];
  bool operator==(const Rgb &o) const { return c[0] == o.c[0] && c[1] == o.c[1] && c[2] == o.c[2]; }
};
struct Box {
  float x = 0, y = 0, w = 0, h = 0;
};

/** A decoded picture of a computer's screen or a face, ready to be scaled. */
struct Frame {
  int w = 0, h = 0;
  std::vector<uint8_t> y, u, v; /* 4:2:0, BT.601, tight rows */
  uint64_t id = 0;
};
using FramePtr = std::shared_ptr<const Frame>;

/** The room: near black, with light sprayed in from the sides. It stands still, so that the encoder spends nothing on it. */
struct Air {
  Rgb tint; /* the colour of whoever plays */
  bool operator==(const Air &o) const { return tint == o.tint; }
};
/** A computer's screen, or a face. */
struct Pane {
  int key; /* the same pane from one frame to the next */
  FramePtr screen;
  Box at;
  float corner;
  Rgb colour;                                   /* of its frame, and of the light around it */
  float frame = 0;                              /* how wide its frame is */
  float power = 1, seen = 1, blur = 0, dim = 0; /* 0 to 1 each, as on the page */
  float rx = .5f, ry = .5f, rt = -1;            /* a ripple: where, and its age */
  float shadow = 1;                             /* panes on top of each other share one */
};
struct Arrow {
  float x, y, size, seen;
  bool down, tag;
  Rgb colour;
  std::string name;
  float right = 1e9f, bottom = 1e9f;  // of the glass it moves over: the name stays inside
};
/** Somebody's hand, up from the edge of the desk. */
struct Hand {
  float x, top, wide, lean, seen; /* the middle of it, where its fingers end, and how far it leans, in radians */
  int kind;
  Rgb colour;
  std::string name;
  float named = 0;
};
struct Words {
  float x, y, size, room; /* y is the middle of the letters, room is how wide they may be */
  int anchor = 0;         /* 0 left, 1 middle, 2 right */
  bool bold = false;
  Rgb ink;
  const Rgb *dot = nullptr;
  float seen = 1;
};

class Look {
 public:
  /** Where our letters are, and our pictures. */
  Look(int w, int h, const std::string &fonts, const std::string &art);
  ~Look();
  Look(const Look &) = delete;
  uint32_t *pixels() { return px_.data(); }

  void begin() { turn_++; }
  void room(const Air &a);
  void pane(const Pane &p);
  void arrow(const Arrow &a);
  void hand(const Hand &h);
  /** The time that is left: a line that shortens, and the number where it ends. */
  void line(float x0, float y, float x1, float left, float wide, float size, Rgb colour, float seen, const std::string &text);
  /** What follows a tab is quieter. */
  void words(const std::string &s, const Words &w);
  /** The loudest thing there is: a name in the middle of the glass, on its own colour. */
  void loud(const std::string &s, float x, float y, float size, float room, float seen, Rgb colour, Rgb on);
  /** What a phone reads: `n` squares each way, a bit each. */
  void code(float x, float y, float size, float seen, int n, const std::string &bits);
  void end();

 private:
  struct Tile;
  struct Run;
  Tile &tile(const Pane &p, int w, int h);
  /** Letters, set. In any alphabet there is a font for: ours first, and then whatever this machine has. */
  Run &set(const std::string &s, double size, bool bold, bool even = false, double room = 0);
  void put(Run &r, double x, double y, Rgb ink, double seen);
  cairo_surface_t *shade(int size, int soft);
  cairo_surface_t *arm(int kind, Rgb colour);

  int W, H;
  std::vector<uint32_t> px_, room_;
  std::vector<float> noise_;
  std::vector<uint16_t> level_; /* how much light falls on each dot of the room. Only its colour ever changes. */
  bool aired_ = false;
  Air air_{};
  cairo_surface_t *face_, *hands_ = nullptr, *sleeves_ = nullptr;
  cairo_t *c_;
  PangoFontMap *fonts_;
  PangoContext *type_;
  std::map<int, std::unique_ptr<Tile>> tiles_;
  std::map<std::string, std::unique_ptr<Run>> runs_;
  std::map<int, cairo_surface_t *> shades_;
  std::map<uint32_t, cairo_surface_t *> arms_;
  uint64_t turn_ = 0;
};

/** The canvas in the form the encoder wants: 4:2:0, BT.709. */
void toYuv(const uint32_t *px, int w, int h, uint8_t *y, int ys, uint8_t *u, uint8_t *v, int cs);
