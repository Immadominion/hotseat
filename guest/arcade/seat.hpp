// The half of a computer that has the line to our server: it takes in what people press, and sends out picture and sound. It knows
// nothing about who is watching or whose turn it is; that is decided outside, where nobody holding the mouse can reach it. What a
// game does happens in the other half (play.hpp), which has no line.
//
// Both ways: u32 length (of what follows), u8 type, payload. Little endian.
// Out:  1 hello   {"w","h","loaded"}: is there a game in it?
//       2 video   u8 layer, u8 whole, u32 the last input seen by this picture, u64 time us, H.264 Annex B
//       3 sound   u64 time us, one Opus packet (20 ms, 48 kHz, two channels)
//       4 pong    the bytes of the ping
//       5 news    "on ID", "trouble WHY", "win N", "score N POINTS"
// In:   1 move    u32 seq, u16 x, u16 y          (0..65535 across the screen)
//       2 button  u32 seq, u8 button, u8 down
//       3 wheel   u32 seq, i8 dx, i8 dy
//       4 key     u32 seq, u32 keysym, u8 down
//       5 letgo   everything held is released
//       6 refresh u8 layer                       (send a whole picture)
//       7 layers  u8                             (1 full, 2 small)
//       8 ping    bytes
//       9 hand    u32 0xrrggbb, name             (whose hand has the mouse; with the top bit set, whose it was last)
//      10 game    u8 part: 0 its words, 3 the name of a file, 1 more of that file, 2 play it
//      11 pad     u32 seq, u8 which, u16 what is held on it (show.hpp)
//      12 who     u8 which, u32 0xrrggbb, name   (who has that controller)
//      13 point   u32 seq, u8 which, u8 down, u16 x, u16 y   (a finger or a mouse of their own, where several play at once)
//      14 note    text                          (what the streamer has written on the note: what they ask people to do)
#pragma once
#include <opus.h>
#include <sys/socket.h>
#include <algorithm>
#include <cerrno>
#include <csignal>
#include <cstring>
#include <ctime>
#include <string>
#include <vector>
#include "show.hpp"
extern "C" {
#include <x264.h>
}

inline double now() {
  timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  return t.tv_sec + t.tv_nsec / 1e9;
}
#ifndef MSG_NOSIGNAL
#define MSG_NOSIGNAL 0
#endif
inline bool sendAll(int to, const void* p, size_t n) {
  for (auto b = (const char*)p; n;) {
    ssize_t k = send(to, b, n, MSG_NOSIGNAL);
    if (k < 0 && errno == EINTR) continue;
    if (k <= 0) return false;
    b += k, n -= k;
  }
  return true;
}

/** Takes whole messages off the front of what has come. `most`: longer than that is not from one of us, and it says so. */
template <class F>
inline bool eachMessage(std::vector<uint8_t>& in, uint32_t most, F f) {
  size_t at = 0;
  while (in.size() - at >= 5) {
    uint32_t len;
    memcpy(&len, &in[at], 4);
    if (len < 1 || len > most) return false;
    if (in.size() - at < 4 + len) break;
    f(in[at + 4], &in[at] + 5, len - 1);
    at += 4 + len;
  }
  in.erase(in.begin(), in.begin() + at);
  return true;
}

struct Seat {
  static constexpr uint32_t MOST = 1 << 16;
  int line = -1;
  bool gone = false;
  std::vector<uint8_t> in;

  struct Layer {
    int id, w, h, fps, settle = 6;
    bool key = true, on = false;
    double last = 0;
    int64_t pts = 0;
    x264_t* enc;
    x264_picture_t pic;
    Layer(int id, int w, int h, int fps) : id(id), w(w), h(h), fps(fps) {
      x264_param_t p;
      x264_param_default_preset(&p, "superfast", "zerolatency");
      p.i_width = w, p.i_height = h, p.i_fps_num = fps, p.i_fps_den = 1, p.b_vfr_input = 0, p.i_threads = 1;
      p.i_keyint_max = X264_KEYINT_MAX_INFINITE, p.i_scenecut_threshold = 0, p.b_repeat_headers = 1, p.b_annexb = 1;
      p.i_csp = X264_CSP_I420, p.rc.i_rc_method = X264_RC_CRF, p.rc.f_rf_constant = id ? 24 : 21;
      p.rc.i_vbv_max_bitrate = id ? 900 : 6000, p.rc.i_vbv_buffer_size = p.rc.i_vbv_max_bitrate / 2;
      p.analyse.i_subpel_refine = 0; // up to a quarter more to send, and one plane of brightness for each picture it keeps instead of four
      p.vui.i_colorprim = p.vui.i_transfer = p.vui.i_colmatrix = 6, p.vui.b_fullrange = 0, p.i_log_level = X264_LOG_WARNING;
      x264_param_apply_profile(&p, "main");
      enc = x264_encoder_open(&p);
      x264_picture_init(&pic), pic.img.i_csp = X264_CSP_I420, pic.img.i_plane = 3;
      if (!enc || (w != SW && x264_picture_alloc(&pic, X264_CSP_I420, w, h))) fputs("seat: no encoder\n", stderr), exit(1);
    }
    bool due(double t) const { return on && (key || (settle && t - last >= 1. / fps - .002)); }
    void take(const uint8_t* yuv) {
      const uint8_t* in[3] = {yuv, yuv + SW * SH, yuv + SW * SH * 5 / 4};
      auto& im = pic.img;
      if (w == SW) { // read where it lies, once: the encoder makes its own copy before it does anything
        for (int k = 0; k < 3; k++) im.plane[k] = const_cast<uint8_t*>(in[k]), im.i_stride[k] = k ? SW / 2 : SW;
        return;
      }
      for (int k = 0; k < 3; k++) {
        int W = k ? SW / 2 : SW, wide = k ? w / 2 : w, high = k ? h / 2 : h;
        for (int y = 0; y < high; y++) {
          const uint8_t *a = in[k] + y * 2 * W, *b = a + W;
          auto to = im.plane[k] + y * im.i_stride[k];
          for (int x = 0; x < wide; x++) to[x] = (a[x * 2] + a[x * 2 + 1] + b[x * 2] + b[x * 2 + 1] + 2) >> 2;
        }
      }
    }
  };
  Layer big{0, SW, SH, 30}, small{1, SW / 2, SH / 2, 15};
  OpusEncoder* opus;
  int quiet = 0;
  std::vector<int16_t> rest;

  Seat() {
    int err;
    opus = opus_encoder_create(RATE, 2, OPUS_APPLICATION_AUDIO, &err);
    opus_encoder_ctl(opus, OPUS_SET_BITRATE(96000)), opus_encoder_ctl(opus, OPUS_SET_COMPLEXITY(3));
  }

  bool out(uint8_t type, const void* head, uint32_t hn, const void* body = nullptr, uint32_t bn = 0) {
    if (line < 0 || gone) return false;
    uint32_t len = 1 + hn + bn;
    uint8_t h[32];
    memcpy(h, &len, 4), h[4] = type;
    bool ok = hn <= 27 ? (memcpy(h + 5, head, hn), sendAll(line, h, 5 + hn)) : sendAll(line, h, 5) && sendAll(line, head, hn);
    if (!ok || (bn && !sendAll(line, body, bn))) gone = true;
    return !gone;
  }
  /** Somebody new has the line. Nothing is drawn until they say which sizes. */
  void takes(int fd, bool loaded) {
    line = fd, gone = false, in.clear(), rest.clear(), quiet = 0, big.on = small.on = false;
    auto hello = std::string("{\"w\":1280,\"h\":720,\"loaded\":") + (loaded ? "true}" : "false}");
    out(1, hello.data(), hello.size());
  }
  bool watched() const { return line >= 0 && (big.on || small.on); }
  /** Whole pictures of both, as when a new game has begun, and a few more after them, also where nothing moves. */
  void anew() { big.key = small.key = true, big.settle = small.settle = 6; }

  /** What has come in goes to `tell`, except what is only about the line itself. */
  template <class F>
  void reads(F tell) {
    static uint8_t b[1 << 18];
    ssize_t k = recv(line, b, sizeof b, MSG_DONTWAIT);
    if (k == 0 || (k < 0 && errno != EAGAIN && errno != EINTR)) gone = true;
    if (k <= 0) return;
    in.insert(in.end(), b, b + k);
    if (!eachMessage(in, MOST, [&](uint8_t type, const uint8_t* p, uint32_t m) {
          if (type == 8) out(4, p, std::min(m, 64u));
          else if (type == 6) (m && p[0] == 1 ? small : big).key = true;
          else if (type == 7) { if (m) big.on = p[0] & 1, small.on = p[0] & 2, anew(); }
          else tell(type, p, m);
        })) gone = true;
  }

  /** Until a picture is due, in seconds. `more`: there is a new one already. */
  double next(double t, bool more = false) const {
    double n = 1;
    for (auto* l : {&big, &small}) if (l->on && (l->key || l->settle || more)) n = std::min(n, l->key ? 0. : std::max(0., 1. / l->fps - .002 - (t - l->last)));
    return n;
  }
  /** Is it time for another picture, if there is one? */
  bool wants(double t) const {
    for (auto* l : {&big, &small}) if (l->on && (l->key || t - l->last >= 1. / l->fps - .002)) return true;
    return false;
  }
  /** `fresh`: it is not the picture of last time. */
  void shows(const uint8_t* yuv, bool fresh, uint32_t seq, double t) {
    if (fresh) big.settle = small.settle = 6; // and a few more once it stands still, so that it turns sharp
    for (Layer* l : {&big, &small}) {
      if (gone || !l->due(t)) continue;
      if (l->settle) l->settle--;
      l->take(yuv);
      x264_nal_t* nal;
      int n;
      x264_picture_t o;
      l->pic.i_pts = l->pts++, l->pic.i_type = l->key ? X264_TYPE_IDR : X264_TYPE_AUTO;
      l->key = false, l->last = t;
      int bytes = x264_encoder_encode(l->enc, &nal, &n, &l->pic, &o);
      if (bytes <= 0) continue;
      uint8_t head[14] = {(uint8_t)l->id, (uint8_t)o.b_keyframe};
      int64_t at = (int64_t)(t * 1e6);
      memcpy(head + 2, &seq, 4), memcpy(head + 6, &at, 8);
      out(2, head, 14, nal[0].p_payload, bytes);
    }
  }
  /** Any number of samples, two channels. Goes out in parts of 20 ms. Silence costs nothing. */
  void hears(const int16_t* s, size_t n, double t) {
    rest.insert(rest.end(), s, s + n);
    size_t at = 0;
    for (; rest.size() - at >= 960 * 2 && !gone; at += 960 * 2) {
      bool loud = std::any_of(&rest[at], &rest[at] + 960 * 2, [](int16_t v) { return v; });
      quiet = loud ? 0 : quiet + 1;
      uint8_t pkt[1500];
      int64_t us = (int64_t)(t * 1e6);
      int k = quiet > 10 ? 0 : opus_encode(opus, &rest[at], 960, pkt, sizeof pkt);
      if (k > 0) out(3, &us, 8, pkt, k);
    }
    rest.erase(rest.begin(), rest.begin() + at);
  }
};
