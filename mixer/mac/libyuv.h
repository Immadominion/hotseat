/* What look.cpp asks of libyuv, done by libswscale, which comes with ffmpeg. For trying the mixer on a Mac, where libyuv is hard to
 * come by. The computers that stream use the real one. */
#pragma once
extern "C" {
#include <libavutil/pixfmt.h>
#include <libswscale/swscale.h>
}
#include <cstdint>
#include <map>
#include <tuple>

namespace libyuv {
enum FilterMode { kFilterNone, kFilterLinear, kFilterBilinear, kFilterBox };
inline void go(int fw, int fh, AVPixelFormat f, int tw, int th, AVPixelFormat t, const uint8_t *const from[], const int fs[], uint8_t *const to[], const int ts[]) {
  static thread_local std::map<std::tuple<int, int, int, int, int, int>, SwsContext *> made;
  if (made.size() > 64) { /* panes on the move have a new size each time */
    for (auto &m : made) sws_freeContext(m.second);
    made.clear();
  }
  auto &c = made[{fw, fh, f, tw, th, t}];
  if (!c) c = sws_getContext(fw, fh, f, tw, th, t, fw > tw ? SWS_AREA : SWS_BILINEAR, nullptr, nullptr, nullptr);
  if (c) sws_scale(c, from, fs, 0, fh, to, ts);
}
inline void I420Scale(const uint8_t *y, int ys, const uint8_t *u, int us, const uint8_t *v, int vs, int w, int h, uint8_t *Y, int Ys, uint8_t *U, int Us, uint8_t *V, int Vs, int W, int H, FilterMode) {
  const uint8_t *f[] = {y, u, v, nullptr};
  const int fs[] = {ys, us, vs, 0}, ts[] = {Ys, Us, Vs, 0};
  uint8_t *t[] = {Y, U, V, nullptr};
  go(w, h, AV_PIX_FMT_YUV420P, W, H, AV_PIX_FMT_YUV420P, f, fs, t, ts);
}
inline void I420ToARGB(const uint8_t *y, int ys, const uint8_t *u, int us, const uint8_t *v, int vs, uint8_t *argb, int as, int w, int h) {
  const uint8_t *f[] = {y, u, v, nullptr};
  const int fs[] = {ys, us, vs, 0}, ts[] = {as, 0, 0, 0};
  uint8_t *t[] = {argb, nullptr, nullptr, nullptr};
  go(w, h, AV_PIX_FMT_YUV420P, w, h, AV_PIX_FMT_BGRA, f, fs, t, ts);
}
inline void ARGBScale(const uint8_t *a, int as, int w, int h, uint8_t *b, int bs, int W, int H, FilterMode) {
  const uint8_t *f[] = {a, nullptr, nullptr, nullptr};
  const int fs[] = {as, 0, 0, 0}, ts[] = {bs, 0, 0, 0};
  uint8_t *t[] = {b, nullptr, nullptr, nullptr};
  go(w, h, AV_PIX_FMT_BGRA, W, H, AV_PIX_FMT_BGRA, f, fs, t, ts);
}
}  // namespace libyuv
