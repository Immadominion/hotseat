/* mixer: what the people on Twitch see. One of these runs for each stream that is on the air, outside the streamer's
 * computer, because it holds the way into their channel.
 *
 * In, on stdin (u32 length of what follows, u8 type, payload; little endian):
 *   1 start     u16 w, u16 h, u8 fps, u16 kbit/s, where to send it. That holds the stream key: it is never printed.
 *   2 scene     what to draw, back to front, until the next scene. See draw().
 *   3 picture   u16 sid, u64 time us, H.264      a computer's screen
 *   4 face      u64 time us, H.264               the streamer's camera
 *   5 sound     u16 sid, u64 time us, Opus       a computer's sound
 *   6 voice     u64 time us, Opus                the streamer's microphone
 *   7 stop
 *   8 forget    u16 sid
 * Out, on stdout, a line of JSON each: {"t":"live"} {"t":"down","why":""} {"t":"pulse",...} {"t":"over"}
 *
 * Every source has its own clock. For each we keep the smallest delay seen lately between its stamp and our receiving
 * it, and show everything a fixed moment after that. A camera and its microphone share one clock, and so do a
 * computer's picture and its sound, which is why they stay together however the line in between behaves. */
#include "look.hpp"

extern "C" {
#include <libavcodec/avcodec.h>
#include <libavformat/avformat.h>
#include <libavutil/channel_layout.h>
#include <libavutil/opt.h>
}
#include <opus.h>
#include <arpa/inet.h>
#include <cerrno>
#include <dlfcn.h>
#include <netinet/in.h>
#include <sys/resource.h>
#include <sys/socket.h>
#include <unistd.h>
#include <atomic>
#include <cstdarg>
#include <chrono>
#include <condition_variable>
#include <cstring>
#include <deque>
#include <mutex>
#include <optional>
#include <thread>

using Bytes = std::vector<uint8_t>;
static int64_t now_us() { return std::chrono::duration_cast<std::chrono::microseconds>(std::chrono::steady_clock::now().time_since_epoch()).count(); }

static std::mutex saying;
static void say(const char *f, ...) {
  char b[512];
  va_list a;
  va_start(a, f);
  int n = vsnprintf(b, sizeof b - 1, f, a);
  va_end(a);
  b[n = std::min(n, (int)sizeof b - 2)] = '\n';
  std::lock_guard g(saying);
  if (write(1, b, n + 1) < 0) _exit(0); /* nobody is listening, so nobody wants us */
}

// ---- where the stream may go ----

/** Our own networks, and what is no place at all. ways.ts asks the same of the name; this asks it of the line itself, because a name can
 *  answer one thing to the server and another to us. */
static bool ours(const sockaddr *a) {
  uint32_t v = 0;
  if (a->sa_family == AF_INET6) {
    const uint8_t *b = reinterpret_cast<const sockaddr_in6 *>(a)->sin6_addr.s6_addr;
    static const uint8_t mapped[12] = {0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0xff, 0xff};
    if (memcmp(b, mapped, 12)) {
      static const uint8_t nat64[12] = {0, 0x64, 0xff, 0x9b};
      return std::all_of(b, b + 15, [](uint8_t x) { return !x; }) || (b[0] & 0xfe) == 0xfc || (b[0] == 0xfe && (b[1] & 0xc0) == 0x80) || b[0] == 0xff || (b[0] == 0x20 && b[1] == 0x02) || !memcmp(b, nat64, 12);
    }
    memcpy(&v, b + 12, 4);
  } else if (a->sa_family == AF_INET) memcpy(&v, &reinterpret_cast<const sockaddr_in *>(a)->sin_addr, 4);
  else return true;
  v = ntohl(v);
  auto in = [&](uint32_t net, int bits) { return v >> (32 - bits) == net >> (32 - bits); };
  return in(0, 8) || in(0x0a000000, 8) || in(0x64400000, 10) || in(0x7f000000, 8) || in(0xa9fe0000, 16) || in(0xac100000, 12) || in(0xc0000000, 24) || in(0xc0a80000, 16) || in(0xc6120000, 15) || in(0xe0000000, 3);
}
#ifdef __linux__
/** Every line this program opens is opened here, also those of the libraries it uses. */
extern "C" int connect(int fd, const sockaddr *a, socklen_t n) {
  static const auto real = reinterpret_cast<int (*)(int, const sockaddr *, socklen_t)>(dlsym(RTLD_NEXT, "connect"));
  static const bool anywhere = [] { auto e = getenv("HOTSEAT_ANYWHERE"); return e && !strcmp(e, "yes"); }();
  int kind = 0;
  socklen_t k = sizeof kind;
  getsockopt(fd, SOL_SOCKET, SO_TYPE, &kind, &k);
  if (!anywhere && kind == SOCK_STREAM && a && ours(a)) return errno = EACCES, -1;
  return real(fd, a, n);
}
#else
[[maybe_unused]] static auto keep_ours = ours;
#endif

// ---- clocks ----

class Clock {
  int64_t low_[12], at_ = -1;
  bool any_ = false;

 public:
  /** Our time for the source's `stamp`, heard at `t`. */
  int64_t map(int64_t stamp, int64_t t) {
    int64_t s = t / 1000000, d = t - stamp;
    if (!any_) std::fill(low_, low_ + 12, INT64_MAX), any_ = true, at_ = s;
    for (; at_ < s; at_++) low_[(at_ + 1) % 12] = INT64_MAX;
    low_[s % 12] = std::min(low_[s % 12], d);
    return stamp + *std::min_element(low_, low_ + 12);
  }
};

// ---- pictures in ----

class Eye { /* one stream of H.264, decoded as it comes, shown when it is due */
  AVCodecContext *c_ = nullptr;
  AVFrame *f_ = av_frame_alloc();
  AVPacket *k_ = av_packet_alloc();
  std::deque<std::pair<int64_t, FramePtr>> due_;
  static inline std::atomic<uint64_t> next_{1};

 public:
  FramePtr shown;

  Eye() {
    const AVCodec *codec = avcodec_find_decoder(AV_CODEC_ID_H264);
    c_ = avcodec_alloc_context3(codec);
    c_->flags |= AV_CODEC_FLAG_LOW_DELAY;
    c_->thread_count = 1;
    c_->max_pixels = 1920 * 1920; /* what comes from a computer is not to be trusted with our memory */
    avcodec_open2(c_, codec, nullptr);
  }
  ~Eye() { avcodec_free_context(&c_), av_frame_free(&f_), av_packet_free(&k_); }

  FramePtr decode(const uint8_t *b, size_t n) {
    if (av_new_packet(k_, (int)n) < 0) return nullptr;
    memcpy(k_->data, b, n);
    avcodec_send_packet(c_, k_);
    av_packet_unref(k_);
    FramePtr last;
    while (avcodec_receive_frame(c_, f_) >= 0) {
      const int w = f_->width, h = f_->height;
      if ((f_->format != AV_PIX_FMT_YUV420P && f_->format != AV_PIX_FMT_YUVJ420P) || w < 16 || h < 16 || w > 1920 || h > 1920) continue;
      auto o = std::make_shared<Frame>();
      const int cw = (w + 1) / 2, ch = (h + 1) / 2;
      o->w = w, o->h = h, o->id = next_++;
      o->y.resize((size_t)w * h), o->u.resize((size_t)cw * ch), o->v.resize((size_t)cw * ch);
      for (int y = 0; y < h; y++) memcpy(&o->y[(size_t)y * w], f_->data[0] + (ptrdiff_t)y * f_->linesize[0], w);
      for (int y = 0; y < ch; y++) memcpy(&o->u[(size_t)y * cw], f_->data[1] + (ptrdiff_t)y * f_->linesize[1], cw), memcpy(&o->v[(size_t)y * cw], f_->data[2] + (ptrdiff_t)y * f_->linesize[2], cw);
      last = o;
    }
    return last;
  }
  void push(int64_t due, FramePtr f) {
    due_.emplace_back(due, std::move(f));
    while (due_.size() > 40) due_.pop_front();
  }
  /** The newest picture whose moment has come. */
  void turn(int64_t t) {
    while (!due_.empty() && due_.front().first <= t) shown = due_.front().second, due_.pop_front();
  }
};

// ---- sound in ----

constexpr int RATE = 48000;
class Ear { /* one stream of Opus, laid down on our own timeline */
  static constexpr int N = RATE * 3;
  OpusDecoder *d_;
  std::vector<float> ring_ = std::vector<float>(N * 2);
  int64_t to_ = -1;
  float last_[2] = {0, 0};

 public:
  int64_t jumps = 0;
  Ear() {
    int e;
    d_ = opus_decoder_create(RATE, 2, &e);
  }
  ~Ear() { opus_decoder_destroy(d_); }
  int decode(const uint8_t *b, size_t n, float *pcm) { return opus_decode_float(d_, b, (opus_int32)n, pcm, 5760, 0); }
  /** `at`: which sample of ours the first one belongs to; `read`: the next one we will play. */
  void lay(const float *pcm, int n, int64_t at, int64_t read) {
    int64_t off = at - to_;
    int out = n;
    bool jump = to_ < read || llabs(off) > RATE / 20;
    if (jump) {
      if (to_ >= 0) jumps++;
      to_ = std::max(at, read);
      if (at + n <= read) return; /* too late to be heard */
    } else out = n + (int)std::clamp<int64_t>(off / 96, -4, 4); /* two clocks never agree: lean, too little to hear */
    for (int i = 0; i < out; i++) {
      double p = (double)i * n / out;
      int a = (int)p;
      float t = (float)(p - a), fade = jump ? std::min(1.f, i / 240.f) : 1;
      for (int c = 0; c < 2; c++) {
        float x0 = a > 0 ? pcm[(a - 1) * 2 + c] : jump ? pcm[c] : last_[c], x1 = pcm[a * 2 + c], x2 = pcm[std::min(n - 1, a + 1) * 2 + c], x3 = pcm[std::min(n - 1, a + 2) * 2 + c];
        float y = out == n ? x1 : x1 + .5f * t * (x2 - x0 + t * (2 * x0 - 5 * x1 + 4 * x2 - x3 + t * (3 * (x1 - x2) + x3 - x0)));
        ring_[((to_ + i) % N) * 2 + c] = y * fade;
      }
    }
    last_[0] = pcm[(n - 1) * 2], last_[1] = pcm[(n - 1) * 2 + 1];
    to_ += out;
  }
  void mix(float *to, int64_t from, int n, float gain) {
    for (int i = 0; i < n; i++)
      for (int c = 0; c < 2; c++) {
        float &r = ring_[((from + i) % N) * 2 + c];
        to[i * 2 + c] += r * gain;
        r = 0;
      }
  }
};

// ---- out ----

class Way { /* the line to Twitch: it may break, and then it is dialled again */
  std::string url_;
  AVCodecContext *v_, *a_;
  std::deque<AVPacket *> q_;
  std::mutex m_;
  std::condition_variable c_;
  bool over_ = false;
  std::thread t_;
  int64_t deadline_ = 0;
  int64_t held_ = 0; /* bytes waiting */

  static int late(void *me) { return now_us() > ((Way *)me)->deadline_; }

 public:
  std::atomic<bool> live{false}, wantKey{false};
  std::atomic<int64_t> sent{0}, lost{0}, dials{0};

  Way(std::string url, AVCodecContext *v, AVCodecContext *a) : url_(std::move(url)), v_(v), a_(a), t_([this] { run(); }) {}
  int waiting() {
    std::lock_guard g(m_);
    return (int)(held_ / 1024);
  }
  void push(AVPacket *k) {
    std::lock_guard g(m_);
    q_.push_back(k), held_ += k->size;
    if (held_ > (int64_t)v_->bit_rate / 8 * 6) { /* six seconds behind: start again from a whole picture */
      drop();
      wantKey = true;
    }
    c_.notify_one();
  }
  void finish() {
    {
      std::lock_guard g(m_);
      over_ = true;
      c_.notify_one();
    }
    t_.join();
  }

 private:
  void drop() {
    for (auto *p : q_) av_packet_free(&p);
    lost += (int64_t)q_.size();
    q_.clear(), held_ = 0;
  }
  AVFormatContext *dial(std::string &why) {
    AVFormatContext *f = nullptr;
    dials++;
    if (avformat_alloc_output_context2(&f, nullptr, "flv", url_.c_str()) < 0) return why = "no way to write it", nullptr;
    for (AVCodecContext *c : {v_, a_}) {
      AVStream *s = avformat_new_stream(f, nullptr);
      avcodec_parameters_from_context(s->codecpar, c);
      s->time_base = c->time_base;
    }
    f->interrupt_callback = {late, this};
    AVDictionary *o = nullptr;
    av_dict_set(&o, "rtmp_live", "live", 0), av_dict_set(&o, "tcp_nodelay", "1", 0);
    deadline_ = now_us() + 10000000;
    int e = avio_open2(&f->pb, url_.c_str(), AVIO_FLAG_WRITE, &f->interrupt_callback, &o);
    av_dict_free(&o);
    if (e >= 0) {
      av_dict_set(&o, "flvflags", "no_duration_filesize", 0);
      e = avformat_write_header(f, &o);
      av_dict_free(&o);
    }
    if (e < 0) {
      char b[AV_ERROR_MAX_STRING_SIZE] = "";
      av_strerror(e, b, sizeof b); /* the reason only, never the address */
      why = b;
      if (f->pb) avio_closep(&f->pb);
      avformat_free_context(f);
      return nullptr;
    }
    return f;
  }
  void run() {
    int64_t rest = 500000;
    while (true) {
      std::string why;
      AVFormatContext *f = dial(why);
      if (f) {
        {
          std::lock_guard g(m_);
          drop();
          wantKey = true;
        }
        live = true;
        say("{\"t\":\"live\"}");
        int64_t began = now_us();
        why = send(f);
        live = false;
        deadline_ = now_us() + 2000000;
        if (why.empty()) av_write_trailer(f);
        avio_closep(&f->pb);
        avformat_free_context(f);
        if (why.empty()) return;
        if (now_us() - began > 20000000) rest = 500000;
      }
      say("{\"t\":\"down\",\"why\":\"%s\"}", why.c_str());
      std::unique_lock g(m_);
      if (c_.wait_for(g, std::chrono::microseconds(rest), [this] { return over_; })) return;
      rest = std::min<int64_t>(rest * 2, 8000000);
    }
  }
  /** Sends until it breaks (says why) or is over (says nothing). */
  std::string send(AVFormatContext *f) {
    bool begun = false;
    int64_t base = 0;
    while (true) {
      AVPacket *k;
      {
        std::unique_lock g(m_);
        c_.wait(g, [this] { return over_ || !q_.empty(); });
        if (q_.empty()) return "";
        k = q_.front(), q_.pop_front(), held_ -= k->size;
      }
      AVCodecContext *c = k->stream_index ? a_ : v_;
      int64_t us = av_rescale_q(k->dts, c->time_base, {1, 1000000});
      if (!begun) {
        if (k->stream_index || !(k->flags & AV_PKT_FLAG_KEY)) {
          av_packet_free(&k);
          continue;
        }
        begun = true, base = us;
      }
      if (us < base) {
        av_packet_free(&k);
        continue;
      }
      int size = k->size;
      int64_t shift = av_rescale_q(base, {1, 1000000}, c->time_base);
      k->pts -= shift, k->dts -= shift;
      av_packet_rescale_ts(k, c->time_base, f->streams[k->stream_index]->time_base);
      deadline_ = now_us() + 5000000;
      int e = av_interleaved_write_frame(f, k);
      av_packet_free(&k);
      if (e >= 0 && f->pb->error < 0) e = f->pb->error;
      if (e < 0) {
        char b[AV_ERROR_MAX_STRING_SIZE] = "";
        av_strerror(e, b, sizeof b);
        return b[0] ? b : "it broke";
      }
      sent += size;
    }
  }
};

// ---- everything together ----

struct Cut { /* reads a scene */
  const uint8_t *p, *e;
  bool ok = true;
  template <class T>
  T get() {
    T v{};
    if (e - p < (ptrdiff_t)sizeof(T)) return ok = false, v;
    memcpy(&v, p, sizeof v), p += sizeof v;
    return v;
  }
  float f() {
    float v = get<float>();
    return std::isfinite(v) ? std::clamp(v, -1e6f, 1e6f) : 0;
  }
  Rgb rgb() {
    Rgb c;
    for (float &x : c.c) x = get<uint8_t>() / 255.f;
    return c;
  }
  std::string text() {
    size_t n = get<uint8_t>();
    if ((size_t)(e - p) < n) return ok = false, "";
    std::string s((const char *)p, n);
    p += n;
    return s;
  }
  Box box() { return {f(), f(), f(), f()}; }
};

static std::mutex M; /* over all that follows */
static Bytes scene;
static uint64_t sceneV = 1;
struct Machine {
  Clock clock;
  Eye eye;
  Ear ear;
  int64_t heard = 0;
};
static std::map<int, std::unique_ptr<Machine>> machines;
static Machine person; /* the streamer: one clock, a face and a voice */
static int64_t began = 0, played = 0;
static std::atomic<bool> stop{false};
constexpr int64_t NEAR = 90000, FAR = 350000; /* how long after its moment we show a computer, and a person far away */

static void draw(Look &l, const Bytes &s) {
  Cut c{s.data(), s.data() + s.size()};
  auto unit = [&] { return std::clamp(c.f(), 0.f, 1.f); };
  l.begin();
  while (c.p < c.e && c.ok) {
    switch (c.get<uint8_t>()) {
      case 1: {
        Air a;
        a.tint = c.rgb();
        if (c.ok) l.room(a);
        break;
      }
      case 2: {
        Pane k;
        k.key = c.get<uint16_t>();
        int sid = c.get<uint16_t>(), born = c.get<uint16_t>();
        k.at = c.box(), k.corner = std::clamp(c.f(), 0.f, 200.f), k.frame = std::clamp(c.f(), 0.f, 60.f), k.colour = c.rgb();
        k.power = unit(), k.seen = unit(), k.blur = unit(), k.dim = unit(), k.rx = unit(), k.ry = unit(), k.rt = c.f(), k.shadow = unit();
        auto m = machines.find(sid);
        if (m == machines.end() || !m->second->eye.shown) m = machines.find(born); /* not awake yet: what it was copied from */
        if (m != machines.end()) k.screen = m->second->eye.shown;
        if (c.ok && k.at.w <= 4000 && k.at.h <= 4000) l.pane(k);
        break;
      }
      case 3: {
        float a[6];
        for (float &x : a) x = c.f();
        Rgb v = c.rgb();
        float seen = c.f();
        std::string t = c.text();
        if (c.ok) l.line(a[0], a[1], a[2], std::clamp(a[3], 0.f, 1.f), std::clamp(a[4], 1.f, 40.f), std::clamp(a[5], 4.f, 200.f), v, seen, t);
        break;
      }
      case 4: {
        Words w;
        w.x = c.f(), w.y = c.f(), w.size = std::clamp(c.f(), 4.f, 400.f), w.room = c.f();
        int how = c.get<uint8_t>();
        w.ink = c.rgb();
        Rgb dot = c.rgb();
        w.anchor = how & 3, w.dot = how & 4 ? &dot : nullptr, w.bold = how & 8, w.seen = unit();
        std::string t = c.text();
        if (c.ok) l.words(t, w);
        break;
      }
      case 5: {
        Arrow h;
        h.x = c.f(), h.y = c.f(), h.size = std::clamp(c.f(), 4.f, 200.f), h.seen = unit(), h.right = c.f(), h.bottom = c.f();
        int bits = c.get<uint8_t>();
        h.down = bits & 1, h.tag = bits & 2, h.colour = c.rgb(), h.name = c.text();
        if (c.ok) l.arrow(h);
        break;
      }
      case 6: {
        Pane k;
        k.key = -1, k.at = c.box(), k.corner = std::clamp(c.f(), 0.f, 200.f), k.frame = std::clamp(c.f(), 0.f, 60.f), k.colour = c.rgb(), k.seen = unit();
        k.screen = person.eye.shown;
        if (c.ok && k.screen && k.at.w <= 2000 && k.at.h <= 2000) l.pane(k);
        break;
      }
      case 7: {
        Hand h;
        h.x = c.f(), h.top = c.f(), h.wide = std::clamp(c.f(), 0.f, 600.f), h.lean = std::clamp(c.f(), -2.f, 2.f), h.seen = unit(), h.kind = c.get<uint8_t>(), h.colour = c.rgb(), h.named = unit(), h.name = c.text();
        if (c.ok) l.hand(h);
        break;
      }
      case 8: {
        float x = c.f(), y = c.f(), size = std::clamp(c.f(), 0.f, 800.f), seen = unit();
        int n = c.get<uint8_t>();
        std::string bits = c.text();
        if (c.ok) l.code(x, y, size, seen, n, bits);
        break;
      }
      case 9: {
        float x = c.f(), y = c.f(), size = std::clamp(c.f(), 4.f, 400.f), room = c.f(), seen = unit();
        Rgb v = c.rgb(), on = c.rgb();
        std::string t = c.text();
        if (c.ok) l.loud(t, x, y, size, room, seen, v, on);
        break;
      }
      default: c.ok = false;
    }
  }
  l.end();
}

static AVCodecContext *videoOut(int w, int h, int fps, int kbps) {
  const AVCodec *codec = avcodec_find_encoder_by_name("libx264");
  AVCodecContext *c = avcodec_alloc_context3(codec);
  c->width = w, c->height = h, c->time_base = {1, fps}, c->framerate = {fps, 1}, c->pix_fmt = AV_PIX_FMT_YUV420P;
  c->gop_size = fps * 2, c->keyint_min = fps, c->max_b_frames = 2;
  c->bit_rate = c->rc_max_rate = kbps * 1000, c->rc_buffer_size = kbps * 1000;
  c->colorspace = AVCOL_SPC_BT709, c->color_primaries = AVCOL_PRI_BT709, c->color_trc = AVCOL_TRC_BT709, c->color_range = AVCOL_RANGE_MPEG;
  c->flags |= AV_CODEC_FLAG_GLOBAL_HEADER;
  c->thread_count = 4;
  av_opt_set(c->priv_data, "preset", "veryfast", 0), av_opt_set(c->priv_data, "profile", "high", 0);
  av_opt_set(c->priv_data, "nal-hrd", "cbr", 0), av_opt_set(c->priv_data, "forced-idr", "1", 0);
  av_opt_set(c->priv_data, "x264-params", "scenecut=0:rc-lookahead=15", 0);
  return codec && avcodec_open2(c, codec, nullptr) >= 0 ? c : nullptr;
}
static AVCodecContext *soundOut() {
  const AVCodec *codec = avcodec_find_encoder(AV_CODEC_ID_AAC);
  AVCodecContext *c = avcodec_alloc_context3(codec);
  c->sample_rate = RATE, c->time_base = {1, RATE}, c->bit_rate = 160000, c->sample_fmt = AV_SAMPLE_FMT_FLTP;
  av_channel_layout_default(&c->ch_layout, 2);
  c->flags |= AV_CODEC_FLAG_GLOBAL_HEADER;
  return codec && avcodec_open2(c, codec, nullptr) >= 0 ? c : nullptr;
}

static void encode(AVCodecContext *c, AVFrame *f, int stream, Way &way) {
  avcodec_send_frame(c, f);
  AVPacket *k = av_packet_alloc();
  while (avcodec_receive_packet(c, k) >= 0) {
    k->stream_index = stream;
    way.push(av_packet_clone(k));
    av_packet_unref(k);
  }
  av_packet_free(&k);
}

static void show(int W, int H, int fps, int kbps, std::string url, std::string fonts, std::string art) {
  Look look(W, H, fonts, art);
  AVCodecContext *v = videoOut(W, H, fps, kbps), *a = soundOut();
  if (!v || !a) return say("{\"t\":\"over\",\"why\":\"no encoder\"}"), _exit(1);
  Way way(std::move(url), v, a);
  AVFrame *yuv = av_frame_alloc(), *pcm = av_frame_alloc();
  yuv->format = v->pix_fmt, yuv->width = W, yuv->height = H, yuv->colorspace = AVCOL_SPC_BT709, yuv->color_range = AVCOL_RANGE_MPEG;
  pcm->format = a->sample_fmt, pcm->nb_samples = a->frame_size, pcm->sample_rate = RATE;
  av_channel_layout_default(&pcm->ch_layout, 2);
  av_frame_get_buffer(yuv, 0), av_frame_get_buffer(pcm, 0);

  std::vector<float> mix;
  std::vector<int64_t> took;
  int64_t frames = 0, skipped = 0, drew = 0, seconds = 0;
  uint64_t seen = 0;
  int64_t drawing = 0, drawn = 0;
  while (!stop) { /* nothing goes out until there is something to show */
    {
      std::lock_guard g(M);
      if (!scene.empty()) break;
    }
    usleep(5000);
  }
  {
    std::lock_guard g(M);
    began = now_us();
  }
  for (int64_t k = 0; !stop; k++) {
    int64_t due = began + k * 1000000 / fps, t = now_us();
    if (t < due) usleep((useconds_t)(due - t));
    else if (t - due > 1000000) { /* we were asleep, or starved: go on from now rather than run after the past */
      int64_t miss = (t - due) * fps / 1000000;
      skipped += miss, k += miss, due = began + k * 1000000 / fps;
    }
    t = now_us();
    Bytes s;
    uint64_t sum = 0;
    {
      std::lock_guard g(M);
      for (auto &m : machines) m.second->eye.turn(t), sum = sum * 31 + (m.second->eye.shown ? m.second->eye.shown->id : 0);
      person.eye.turn(t);
      if (person.eye.shown && t - person.heard > 5000000) person.eye.shown = nullptr; /* the camera is off */
      sum = sum * 31 + (person.eye.shown ? person.eye.shown->id : 0);
      sum = sum * 31 + sceneV;
      if (sum != seen) {
        s = scene;
        /* Drawing holds the lock, but a frame is a few thousandths of a second and the reader can wait that long. */
        if (t - due < 2000000 / fps || !frames) draw(look, s), seen = sum, drew++, drawn++, drawing += now_us() - t;
        else s.clear();
      }
    }
    av_frame_make_writable(yuv);
    if (!s.empty()) toYuv(look.pixels(), W, H, yuv->data[0], yuv->linesize[0], yuv->data[1], yuv->data[2], yuv->linesize[1]);
    yuv->pts = k;
    yuv->pict_type = way.wantKey.exchange(false) ? AV_PICTURE_TYPE_I : AV_PICTURE_TYPE_NONE;
    encode(v, yuv, 0, way);
    took.push_back(now_us() - t);
    frames++;

    const int n = a->frame_size;
    while ((played + n) * 1000000 / RATE <= (k + 1) * 1000000 / fps) {
      mix.assign((size_t)n * 2, 0);
      {
        std::lock_guard g(M);
        for (auto &m : machines) m.second->ear.mix(mix.data(), played, n, .8f);
        person.ear.mix(mix.data(), played, n, 1);
        played += n;
      }
      av_frame_make_writable(pcm);
      for (int i = 0; i < n; i++)
        for (int c = 0; c < 2; c++) {
          float x = mix[(size_t)i * 2 + c];
          ((float *)pcm->data[c])[i] = fabsf(x) < .8f ? x : copysignf(.8f + .2f * tanhf((fabsf(x) - .8f) / .2f), x); /* never clips */
        }
      pcm->pts = played - n;
      encode(a, pcm, 1, way);
    }
    if (k / fps != seconds) {
      seconds = k / fps;
      std::sort(took.begin(), took.end());
      std::lock_guard g(M);
      say("{\"t\":\"pulse\",\"at\":%lld,\"frames\":%lld,\"drew\":%lld,\"skipped\":%lld,\"ms\":%.1f,\"worst\":%.1f,\"draw\":%.1f,\"sent\":%lld,\"waiting\":%d,\"lost\":%lld,\"dials\":%lld,\"live\":%s,\"jumps\":%lld}", (long long)seconds,
          (long long)frames, (long long)drew, (long long)skipped, took[took.size() / 2] / 1000., took.back() / 1000., drawn ? drawing / 1000. / drawn : 0., (long long)way.sent.load(), way.waiting(), (long long)way.lost.load(),
          (long long)way.dials.load(), way.live ? "true" : "false", (long long)person.ear.jumps);
      took.clear(), drawing = drawn = 0;
    }
  }
  encode(v, nullptr, 0, way), encode(a, nullptr, 1, way);
  way.finish();
  say("{\"t\":\"over\"}");
}

static bool all(uint8_t *b, size_t n) {
  while (n) {
    ssize_t k = read(0, b, n);
    if (k <= 0) return false;
    b += k, n -= (size_t)k;
  }
  return true;
}

int main(int argc, char **argv) {
  if (argc < 3) return fprintf(stderr, "mixer FONTS ART\n"), 2;
  av_log_set_level(AV_LOG_QUIET); /* its messages have addresses in them, and ours has a key in it */
  avformat_network_init();
  const rlimit most{4ull << 30, 4ull << 30};
  setrlimit(RLIMIT_DATA, &most);
  std::thread out;
  float pcm[5760 * 2];
  uint32_t len;
  Bytes b;
  while (all((uint8_t *)&len, 4) && len >= 1) {
    if (len > (4u << 20)) { /* too big to be anything we asked for: read past it */
      b.resize(65536);
      while (len && all(b.data(), std::min<size_t>(len, b.size()))) len -= std::min<uint32_t>(len, (uint32_t)b.size());
      if (len) break;
      continue;
    }
    b.resize(len);
    if (!all(b.data(), len)) break;
    const int64_t t = now_us();
    Cut c{b.data() + 1, b.data() + len};
    auto machine = [&](int sid) -> Machine & {
      auto &m = machines[sid];
      if (!m) m = std::make_unique<Machine>();
      return *m;
    };
    auto see = [&](Machine &m, int64_t stamp, int64_t wait) {
      FramePtr f = m.eye.decode(c.p, (size_t)(c.e - c.p)); /* only this thread touches the decoder */
      std::lock_guard g(M);
      int64_t at = m.clock.map(stamp, t);
      m.heard = t;
      if (f) m.eye.push(at + wait, std::move(f));
    };
    auto hear = [&](Machine &m, int64_t stamp, int64_t wait) {
      int n = m.ear.decode(c.p, (size_t)(c.e - c.p), pcm);
      if (n <= 0) return;
      std::lock_guard g(M);
      int64_t at = m.clock.map(stamp, t) + wait;
      if (began) m.ear.lay(pcm, n, (at - began) * RATE / 1000000, played);
    };
    switch (b[0]) {
      case 1: {
        if (out.joinable()) break;
        int w = c.get<uint16_t>(), h = c.get<uint16_t>(), fps = c.get<uint8_t>(), kbps = c.get<uint16_t>();
        if (!c.ok || w < 320 || h < 180 || w > 1920 || h > 1080 || w % 2 || h % 2 || fps < 10 || fps > 60 || kbps < 300) return 2;
        out = std::thread(show, w, h, fps, kbps, std::string((const char *)c.p, (size_t)(c.e - c.p)), std::string(argv[1]), std::string(argv[2]));
        std::fill(b.begin(), b.end(), 0); /* the key */
        break;
      }
      case 2: {
        std::lock_guard g(M);
        scene.assign(c.p, c.e), sceneV++;
        break;
      }
      case 3: {
        int sid = c.get<uint16_t>();
        int64_t at = c.get<int64_t>();
        Machine *m;
        {
          std::lock_guard g(M);
          m = &machine(sid);
        }
        if (c.ok) see(*m, at, NEAR);
        break;
      }
      case 4: {
        int64_t at = c.get<int64_t>();
        if (c.ok) see(person, at, FAR);
        break;
      }
      case 5: {
        int sid = c.get<uint16_t>();
        int64_t at = c.get<int64_t>();
        Machine *m;
        {
          std::lock_guard g(M);
          m = &machine(sid);
        }
        if (c.ok) hear(*m, at, NEAR);
        break;
      }
      case 6: {
        int64_t at = c.get<int64_t>();
        if (c.ok) hear(person, at, FAR);
        break;
      }
      case 7: goto end;
      case 8: {
        int sid = c.get<uint16_t>();
        std::lock_guard g(M);
        machines.erase(sid);
        break;
      }
    }
  }
end:
  stop = true;
  if (out.joinable()) out.join();
  _exit(0);
}
