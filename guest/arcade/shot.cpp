// Looks at a game without a screen, for whoever makes one or puts one on the shelf.
//   shot CART FOLDER CORES OUT "frame:what ..." frames...
// what: p<n>=<bits> a controller · f<n>=x,y,1 their finger, down or not · n=What_it_says the note · m=x,y the pointer · d / u the button down and up · k<sym>=1/0 a key · w<n>=name,rrggbb who is there · l<n> they leave
// With FILM=from-to every second frame of those goes to the file FILM_TO, as it is (32 bit BGRA, 1280 by 720), for ops/covers.ts.
// With SOUND_TO=file everything that was heard goes there (16 bit, two channels, 48000 a second).
// Writes OUT-<frame>.png for every frame asked for, and says how long a step and a picture take.
#include <algorithm>
#include <cairo.h>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <ctime>
#include "show.hpp"

int main(int argc, char** argv) {
  if (argc < 7) return fprintf(stderr, "shot CART FOLDER CORES OUT INPUTS frames...\n"), 2;
  std::string text;
  if (FILE* f = fopen(argv[1], "rb")) {
    char b[4096];
    for (size_t n; (n = fread(b, 1, sizeof b, f));) text.append(b, n);
    fclose(f);
  }
  // What this thread has worked, so a busy computer does not make a game look slow.
  auto now = [] {
    timespec t;
    clock_gettime(CLOCK_THREAD_CPUTIME_ID, &t);
    return t.tv_sec * 1e3 + t.tv_nsec / 1e6;
  };
  std::string why;
  double t0 = now();
  auto s = openShow(readCart(text, argv[2]), argv[3], why);
  if (!s) return fprintf(stderr, "%s\n", why.c_str()), 1;
  double opened = now() - t0;
  std::vector<std::pair<int, std::string>> in;
  for (char* t = strtok(argv[5], " "); t; t = strtok(nullptr, " "))
    if (char* q = strchr(t, ':')) in.push_back({atoi(t), q + 1});
  int from = 0, to = 0;
  FILE* film = nullptr;
  if (const char* e = getenv("FILM"); e && sscanf(e, "%d-%d", &from, &to) == 2 && getenv("FILM_TO")) film = fopen(getenv("FILM_TO"), "wb");
  FILE* pcm = getenv("SOUND_TO") ? fopen(getenv("SOUND_TO"), "wb") : nullptr;
  std::vector<uint32_t> px(SW * SH);
  std::vector<uint8_t> yuv(YUV);
  std::vector<int16_t> snd;
  double steps = 0, draws = 0, worst = 0;
  int n = 0, drawn = 0, loud = 0, most = 0;
  size_t heard = 0;
  for (int i = 6; i < argc; i++) most = std::max(most, atoi(argv[i]));
  most = std::max(most, to);
  for (int f = 1; f <= most; f++) {
    for (auto& [at, w] : in)
      if (at == f) {
        const char* c = w.c_str();
        float x, y;
        unsigned a, b;
        char name[64];
        if (sscanf(c, "p%u=%u", &a, &b) == 2) s->pad(a, b);
        else if (sscanf(c, "f%u=%f,%f,%u", &a, &x, &y, &b) == 4) s->point(a, x, y, b);
        else if (sscanf(c, "m=%f,%f", &x, &y) == 2) s->mouse(x, y);
        else if (*c == 'd' || *c == 'u') s->button(1, *c == 'd');
        else if (sscanf(c, "k%u=%u", &a, &b) == 2) s->key(a, b);
        else if (sscanf(c, "w%u=%63[^,],%x", &a, name, &b) == 3) s->who(a, {name, b, true});
        else if (!strncmp(c, "n=", 2)) { std::string t = c + 2; std::replace(t.begin(), t.end(), '_', ' '), s->asks(t); }
        else if (sscanf(c, "l%u", &a) == 1) s->who(a, {});
      }
    double t = now();
    s->step();
    double d = now() - t;
    steps += d, worst = std::max(worst, d), n++;
    snd.clear(), s->sound(snd), heard += snd.size() / 2;
    if (pcm) fwrite(snd.data(), 2, snd.size(), pcm);
    for (auto v : snd) loud = std::max(loud, std::abs((int)v));
    bool want = false;
    for (int i = 6; i < argc; i++) want |= atoi(argv[i]) == f;
    if (f % 2 == 0 || want) {
      t = now();
      if (auto* p = s->look()) {
        toYuv(p, yuv.data()), draws += now() - t, drawn++;
        std::copy(p, p + SW * SH, px.begin());
      }
    }
    if (film && f % 2 == 0 && f >= from && f < to) fwrite(px.data(), 4, px.size(), film);
    if (want) {
      for (auto& p : px) p |= 0xff000000;
      auto* c = cairo_image_surface_create_for_data((uint8_t*)px.data(), CAIRO_FORMAT_ARGB32, SW, SH, SW * 4);
      auto name = std::string(argv[4]) + "-" + std::to_string(f) + ".png";
      cairo_surface_write_to_png(c, name.c_str()), cairo_surface_destroy(c);
    }
  }
  if (film) fclose(film);
  printf("open %.0f ms · step %.2f ms (worst %.1f) · picture %.2f ms · %.1f a second · sound %.2f s, peak %d\n", opened, steps / n, worst, draws / std::max(1, drawn), s->pace(), heard / double(RATE), loud);
}
