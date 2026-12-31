// The sound of a game written in JavaScript: a few small machines joined by wires, as a browser has them, worked out a little at a time.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <map>
#include <memory>
#include <vector>

struct Sounds {
  static constexpr int Q = 128;
  static constexpr double R = 48000;
  struct Change { int how; double v, t, c; };
  struct Param {
    double v = 0;
    std::vector<Change> plan;
    std::vector<int> from;
  };
  struct Node {
    int kind = 0, type = 0;
    std::vector<Param> p;
    std::vector<int> in;
    bool on = false, over = false, loop = false;
    // The game has let go of it. It goes once nothing plays into it any more, and an echo has had its time.
    bool loose = false;
    int still = 0;
    double t0 = 0, t1 = 1e18, at = 0, rate = R;
    std::vector<float> l, r;
    double z[4]{};
    std::vector<float> line;
    size_t head = 0;
    long done = -1;
    float ol[Q]{}, or_[Q]{};
  };
  std::map<int, Node> n;
  int next = 1;
  long block = 0;
  Sounds() { n[0].kind = 0; }
  double time() const { return block * Q / R; }

  /** What a setting is at a moment, by the plan made for it. */
  double worth(Param& p, double t) {
    double v = p.v, from = 0;
    size_t i = 0;
    for (; i < p.plan.size(); i++) {
      auto& c = p.plan[i];
      if (c.how == 0 || c.how == 3) {
        if (c.t > t) break;
        if (c.how == 0) v = c.v, from = c.t;
        else {
          double end = i + 1 < p.plan.size() ? std::min(t, p.plan[i + 1].t) : t;
          v = c.v + (v - c.v) * std::exp(-(end - c.t) / std::max(1e-4, c.c)), from = end;
        }
      } else if (c.t <= t) v = c.v, from = c.t;
      else {
        double k = std::clamp((t - from) / std::max(1e-9, c.t - from), 0., 1.);
        if (c.how == 1) v += (c.v - v) * k;
        else if (v * c.v > 0) v *= std::pow(c.v / v, k);
        break;
      }
    }
    // What is over is worked in, or a game that has run for an hour would be slow.
    if (i > 16) {
      size_t cut = i - 2;
      double end = p.plan[cut - 1].t, now = worthTo(p, cut);
      p.v = now, p.plan.erase(p.plan.begin(), p.plan.begin() + cut), p.plan.insert(p.plan.begin(), {0, now, end, 0});
    }
    return v;
  }
  double worthTo(Param& p, size_t cut) {
    double v = p.v;
    for (size_t i = 0; i < cut; i++) v = p.plan[i].how == 3 && i + 1 < p.plan.size() ? p.plan[i].v + (v - p.plan[i].v) * std::exp(-(p.plan[i + 1].t - p.plan[i].t) / std::max(1e-4, p.plan[i].c)) : p.plan[i].v;
    return v;
  }
  double now(Node& a, size_t k) {
    if (k >= a.p.size()) return 0;
    double v = worth(a.p[k], time());
    for (int f : a.p[k].from) if (auto i = n.find(f); i != n.end()) run(i->second), v += i->second.ol[Q / 2];
    return v;
  }
  void gather(Node& a, float* l, float* r) {
    std::fill(l, l + Q, 0.f), std::fill(r, r + Q, 0.f);
    for (int f : a.in) {
      auto i = n.find(f);
      if (i == n.end()) continue;
      run(i->second);
      for (int k = 0; k < Q; k++) l[k] += i->second.ol[k], r[k] += i->second.or_[k];
    }
  }
  int deep = 0;
  void run(Node& a) {
    if (a.done == block || deep > 40) return;
    a.done = block, deep++;
    float l[Q], r[Q];
    double t = time();
    auto quiet = [&] { std::fill(a.ol, a.ol + Q, 0.f), std::fill(a.or_, a.or_ + Q, 0.f); };
    bool source = a.kind == 1 || a.kind == 3 || a.kind == 8;
    if (source && (!a.on || a.over || t + Q / R <= a.t0)) { quiet(), deep--; return; }
    if (source && t >= a.t1) { a.over = true, quiet(), deep--; return; }
    switch (a.kind) {
      case 1: {
        double f = now(a, 0) * std::pow(2, now(a, 1) / 1200), step = std::clamp(f / R, 0., .5);
        // Something may play on its pitch: then it is worked out for every sample.
        std::vector<float*> on;
        for (int g : a.p[0].from) if (auto i = n.find(g); i != n.end()) on.push_back(i->second.ol);
        double base = on.empty() ? step : worth(a.p[0], t) / R;
        for (int k = 0; k < Q; k++) {
          double at = t + k / R;
          if (at < a.t0 || at >= a.t1) { a.ol[k] = a.or_[k] = 0; continue; }
          double s = step;
          if (!on.empty()) { s = base; for (auto o : on) s += o[k] / R; }
          double p = a.at, v, d = std::max(1e-6, std::abs(s));
          // The edges of the hard ones are rounded a little, or high notes whistle.
          auto edge = [&](double q) { return q < d ? (q /= d, q + q - q * q - 1) : q > 1 - d ? (q = (q - 1) / d, q * q + q + q + 1) : 0.; };
          if (a.type == 0) v = std::sin(p * 2 * M_PI);
          else if (a.type == 1) v = (p < .5 ? 1 : -1) + edge(p) - edge(std::fmod(p + .5, 1.));
          else if (a.type == 2) v = 2 * p - 1 - edge(p);
          else v = 1 - 4 * std::abs(p - .5) ;
          a.ol[k] = a.or_[k] = v;
          a.at += s, a.at -= std::floor(a.at);
        }
        break;
      }
      case 2: {
        gather(a, l, r);
        if (!a.p[0].from.empty() || a.p[0].plan.empty() || a.p[0].plan[0].t > t + Q / R) {
          float g = now(a, 0);
          for (int k = 0; k < Q; k++) a.ol[k] = l[k] * g, a.or_[k] = r[k] * g;
          break;
        }
        // Where the plan changes in the middle of this bit, so does it, on the very sample. A note begins there as well, and one that
        // was still loud for a moment would click.
        int cuts[8]{}, n = 1;
        for (auto& c : a.p[0].plan) if (double at = std::ceil((c.t - t) * R - 1e-6); at > cuts[n - 1] && at < Q && n < 7) cuts[n++] = at;
        cuts[n] = Q;
        for (int i = 0; i < n; i++) {
          int from = cuts[i], to = cuts[i + 1];
          double g0 = worth(a.p[0], t + from / R + 1e-9), g1 = worth(a.p[0], t + to / R - 1e-7);
          for (int k = from; k < to; k++) { float g = g0 + (g1 - g0) * (k - from) / (to - from); a.ol[k] = l[k] * g, a.or_[k] = r[k] * g; }
        }
        break;
      }
      case 3: {
        double s = now(a, 0) * std::pow(2, now(a, 1) / 1200) * a.rate / R;
        size_t len = std::min(a.l.size(), a.r.size());
        // A game may ask for any speed it likes. Where that leads is still a place in the sound, or the sound is over.
        s = std::isfinite(s) ? std::clamp(s, 0., 1e6) : 0;
        for (int k = 0; k < Q; k++) {
          double at = t + k / R;
          a.ol[k] = a.or_[k] = 0;
          if (at < a.t0 || at >= a.t1 || a.over || len < 2) continue;
          if (a.at >= len - 1) { if (a.loop) a.at = std::fmod(a.at, len - 1); else { a.over = true; continue; } }
          if (!(a.at >= 0 && a.at < len - 1)) { a.over = true; continue; }
          size_t i = a.at;
          float f = a.at - i;
          a.ol[k] = a.l[i] + (a.l[i + 1] - a.l[i]) * f, a.or_[k] = a.r[i] + (a.r[i + 1] - a.r[i]) * f;
          a.at += s;
        }
        break;
      }
      case 4: {
        gather(a, l, r);
        double f = std::clamp(now(a, 0) * std::pow(2, now(a, 3) / 1200), 10., R * .45), q = now(a, 1), g = now(a, 2);
        double w = 2 * M_PI * f / R, cs = std::cos(w), sn = std::sin(w), A = std::pow(10, g / 40);
        double al = sn / (2 * std::max(1e-3, a.type < 2 ? std::pow(10, q / 20) : q)), sq = 2 * std::sqrt(A) * sn * .7071;
        double b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
        switch (a.type) {
          case 0: b1 = 1 - cs, b0 = b2 = b1 / 2, a0 = 1 + al, a1 = -2 * cs, a2 = 1 - al; break;
          case 1: b1 = -(1 + cs), b0 = b2 = -b1 / 2, a0 = 1 + al, a1 = -2 * cs, a2 = 1 - al; break;
          case 2: b0 = al, b1 = 0, b2 = -al, a0 = 1 + al, a1 = -2 * cs, a2 = 1 - al; break;
          case 3: b0 = A * (A + 1 - (A - 1) * cs + sq), b1 = 2 * A * (A - 1 - (A + 1) * cs), b2 = A * (A + 1 - (A - 1) * cs - sq), a0 = A + 1 + (A - 1) * cs + sq, a1 = -2 * (A - 1 + (A + 1) * cs), a2 = A + 1 + (A - 1) * cs - sq; break;
          case 4: b0 = A * (A + 1 + (A - 1) * cs + sq), b1 = -2 * A * (A - 1 + (A + 1) * cs), b2 = A * (A + 1 + (A - 1) * cs - sq), a0 = A + 1 - (A - 1) * cs + sq, a1 = 2 * (A - 1 - (A + 1) * cs), a2 = A + 1 - (A - 1) * cs - sq; break;
          case 5: b0 = 1 + al * A, b1 = a1 = -2 * cs, b2 = 1 - al * A, a0 = 1 + al / A, a2 = 1 - al / A; break;
          case 6: b0 = b2 = 1, b1 = a1 = -2 * cs, a0 = 1 + al, a2 = 1 - al; break;
          default: b0 = 1 - al, b1 = a1 = -2 * cs, b2 = 1 + al, a0 = 1 + al, a2 = 1 - al;
        }
        b0 /= a0, b1 /= a0, b2 /= a0, a1 /= a0, a2 /= a0;
        for (int c = 0; c < 2; c++) {
          double &z1 = a.z[c * 2], &z2 = a.z[c * 2 + 1];
          float *x = c ? r : l, *y = c ? a.or_ : a.ol;
          for (int k = 0; k < Q; k++) { double v = b0 * x[k] + z1; z1 = b1 * x[k] - a1 * v + z2, z2 = b2 * x[k] - a2 * v, y[k] = v; }
          if (!std::isfinite(z1) || !std::isfinite(z2)) z1 = z2 = 0;
        }
        break;
      }
      case 5: {
        gather(a, l, r);
        double p = std::clamp(now(a, 0), -1., 1.), x = p <= 0 ? p + 1 : p, gl = std::cos(x * M_PI / 2), gr = std::sin(x * M_PI / 2);
        for (int k = 0; k < Q; k++)
          if (p <= 0) a.ol[k] = l[k] + r[k] * gl, a.or_[k] = r[k] * gr;
          else a.ol[k] = l[k] * gl, a.or_[k] = r[k] + l[k] * gr;
        break;
      }
      case 6: {
        gather(a, l, r);
        if (a.line.empty()) a.line.assign(size_t(R * 4), 0.f);
        size_t len = a.line.size() / 2, back = std::clamp<size_t>(now(a, 0) * R, Q, len - 1);
        for (int k = 0; k < Q; k++) {
          a.line[a.head * 2] = l[k], a.line[a.head * 2 + 1] = r[k];
          size_t i = (a.head + len - back) % len;
          a.ol[k] = a.line[i * 2], a.or_[k] = a.line[i * 2 + 1], a.head = (a.head + 1) % len;
        }
        break;
      }
      case 8: std::fill(a.ol, a.ol + Q, (float)now(a, 0)), std::copy(a.ol, a.ol + Q, a.or_); break;
      default: gather(a, a.ol, a.or_);
    }
    deep--;
  }
  void more(std::vector<int16_t>& to) {
    auto& o = n[0];
    run(o);
    for (int k = 0; k < Q; k++)
      for (float v : {o.ol[k], o.or_[k]}) to.push_back((int16_t)std::lround(std::tanh(v * .8) * 32000));
    block++;
    // Whatever has ended is taken out, with everything that only it was joined to.
    if (block % 64 == 0) {
      std::vector<int> gone;
      for (auto& [i, a] : n) {
        if (a.kind == 1 || a.kind == 3 || a.kind == 8) { if (a.over || (a.loose && !a.on)) gone.push_back(i); }
        else if (i && a.loose && a.in.empty()) { if (++a.still > (a.kind == 6 ? 24 : 1)) gone.push_back(i); }
        else a.still = 0;
      }
      for (int i : gone) n.erase(i);
      if (!gone.empty()) for (auto& [i, a] : n) {
        std::erase_if(a.in, [&](int f) { return !n.count(f); });
        for (auto& p : a.p) std::erase_if(p.from, [&](int f) { return !n.count(f); });
      }
    }
  }
};
