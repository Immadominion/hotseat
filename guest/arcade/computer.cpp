// The one program that runs on a streamer's computer. It starts as root and is two at once:
//   the seat   has the line to our server and the only open port, as the user "seat". Nothing a stranger does gets this far: it hands
//              on what was pressed, and turns the picture it is shown and the sound it hears into something that can be sent.
//   the game   plays, as the user "play", inside "shut": it can open no connection of any kind, and its disk is read-only.
// Between them are one pair of joined sockets and a piece of memory that both see. What the game writes there is only ever taken as
// colours and as sound, and every number in it is held within bounds before it is used.
//   computer PORT CORES FONTS
// If either half ends or stops answering, so does the other, and guest/run starts them again. The server sees a computer without a
// game and gives it the one it had.
// A computer that was copied wakes up with a line that leads nowhere. A new one always takes its place.
#include <arpa/inet.h>
#include <fcntl.h>
#include <ifaddrs.h>
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <poll.h>
#include <sys/mman.h>
#include <sys/time.h>
#include <sys/wait.h>
#include <unistd.h>
#include <atomic>
#ifdef __linux__
#include <grp.h>
#include <pwd.h>
#include <sys/prctl.h>
#endif
#include "play.hpp"
#include "seat.hpp"

constexpr uint32_t RING = RATE * 2; // one second of sound, two channels
struct Shared {
  std::atomic<uint32_t> beat;    // goes up each time the game half goes round
  std::atomic<uint32_t> watched; // 0: nobody, the game waits. 1: somebody. 3: somebody who hears it too
  std::atomic<uint32_t> middle;  // three pictures: one being drawn, one being sent, and this one. 4: it has not been seen
  std::atomic<uint32_t> seen[3]; // the last input before each of them
  std::atomic<uint32_t> heard;   // samples written so far
  std::atomic<uint32_t> bell;    // the seat has been told that there is something new
  int16_t ring[RING];
  uint8_t yuv[3][YUV];
};
static_assert(std::atomic<uint32_t>::is_always_lock_free);

static bool post(int to, uint8_t type, const void* p, uint32_t n) {
  uint32_t len = n + 1;
  uint8_t h[5];
  memcpy(h, &len, 4), h[4] = type;
  return sendAll(to, h, 5) && sendAll(to, p, n);
}

/** The half with the game. `line` goes to the seat. */
static int plays(int line, Shared& all, const char* cores, const char* fonts, const char* home) {
#ifdef __linux__
  prctl(PR_SET_PDEATHSIG, SIGKILL);
  if (FILE* f = fopen("/proc/self/oom_score_adj", "w")) fputs("900", f), fclose(f); // if there is not enough memory, this half goes
#endif
  Play play(home);
  auto& g = play.g;
  g.cores = cores, g.fonts = fonts;
  std::vector<uint8_t> in;
  uint32_t mine = 0, heard = all.heard;
  double drawn = 0;
  bool rested = true;
  for (;;) {
    all.beat++;
    uint32_t watched = all.watched;
    pollfd pf{line, POLLIN, 0};
    poll(&pf, 1, watched ? std::clamp((int)(g.next() * 1000), 1, 500) : 500);
    if (pf.revents) {
      static uint8_t b[1 << 18];
      ssize_t k = recv(line, b, sizeof b, MSG_DONTWAIT);
      if (k == 0 || (k < 0 && errno != EAGAIN && errno != EINTR)) return 0;
      if (k > 0) in.insert(in.end(), b, b + k);
      if (!eachMessage(in, Seat::MOST, [&](uint8_t type, const uint8_t* p, uint32_t m) { play.told(type, p, m, now()); })) return 1;
    }
    double t = now();
    // Without a line it stands still, so that whoever comes finds it as it was left.
    if (!watched) rested = true;
    else {
      if (rested) g.last = t, rested = false;
      g.run(t, watched & 2), play.looks(t);
    }
    if (play.anew) play.anew = false, drawn = 0, post(line, 1, "", 0);
    for (auto& [a, b] : g.news) {
      auto s = (a + " " + b).substr(0, 500);
      if (!post(line, 5, s.data(), s.size())) return 0;
    }
    g.news.clear();
    if (!watched) continue;
    bool ring = false;
    for (int16_t v : g.heard) all.ring[heard++ % RING] = v;
    if (!g.heard.empty()) all.heard = heard, g.heard.clear(), ring = true;
    bool due = t - drawn >= 1 / 30. - .002;
    if (due && play.warm && g.show) play.warm--, g.show->repeats();
    if (auto* p = due ? g.look() : nullptr) {
      drawn = t, ring = true;
      toYuv(p, all.yuv[mine]), all.seen[mine] = play.seq;
      mine = (all.middle.exchange(mine | 4) & 3) % 3;
    }
    if (ring && !all.bell.exchange(1) && !post(line, 2, "", 0)) return 0;
  }
}

/** Whoever has the line may move the mouse, so only the outside may call: never anything in this computer, nor a neighbour. */
static bool fromOutside(sockaddr_in q) {
  if (getenv("SEAT_LOCAL")) return true; // on a bench
  uint32_t who = ntohl(q.sin_addr.s_addr);
  ifaddrs* a;
  if (getifaddrs(&a)) return false;
  bool ok = true;
  for (auto* i = a; i; i = i->ifa_next) {
    if (!i->ifa_addr || i->ifa_addr->sa_family != AF_INET || !i->ifa_netmask) continue;
    uint32_t ip = ntohl(((sockaddr_in*)i->ifa_addr)->sin_addr.s_addr), mask = ntohl(((sockaddr_in*)i->ifa_netmask)->sin_addr.s_addr);
    if (mask == 0xffffffff) mask = 0xffff0000; // our addresses say nothing of the network they are on
    if (who == ip || (who & mask) == (ip & mask)) ok = false;
  }
  freeifaddrs(a);
  return ok;
}

/** The half with the line. `game` goes to the other one. */
static int seats(int door, int game, Shared& all) {
  Seat seat;
  fcntl(game, F_SETFL, O_NONBLOCK);
  std::vector<uint8_t> in, away;
  std::string news; // what the game said last about itself, for whoever comes next
  uint32_t front = 1, heard = all.heard, beat = 0;
  bool loaded = false;
  double moved = now(), looked = moved;
  int still = 0;
  auto hand = [&](uint8_t type, const uint8_t* p, uint32_t m) {
    uint32_t len = m + 1;
    away.insert(away.end(), (uint8_t*)&len, (uint8_t*)&len + 4), away.push_back(type), away.insert(away.end(), p, p + m);
  };
  auto flush = [&] {
    size_t at = 0;
    while (at < away.size()) {
      ssize_t k = send(game, &away[at], away.size() - at, MSG_NOSIGNAL);
      if (k < 0 && errno == EINTR) continue;
      if (k <= 0) break;
      at += k;
    }
    away.erase(away.begin(), away.begin() + at);
  };
  for (;;) {
    double t = now();
    // While the game is slow to take in what was brought, no more of it is taken from the line.
    bool full = away.size() > 1 << 20;
    pollfd pf[3] = {{door, POLLIN, 0}, {game, (short)(POLLIN | (away.empty() ? 0 : POLLOUT)), 0}, {seat.line, (short)(full ? 0 : POLLIN), 0}};
    poll(pf, seat.line < 0 ? 2 : 3, std::clamp((int)std::ceil(seat.next(t, all.middle & 4) * 1000), 0, 500));
    if (pf[0].revents & POLLIN) {
      sockaddr_in q{};
      socklen_t ql = sizeof q;
      int c = accept(door, (sockaddr*)&q, &ql), one = 1, room = 4 << 20;
      if (c >= 0 && !fromOutside(q)) close(c), c = -1;
      if (c >= 0) {
        timeval patience{2, 0};
        fcntl(c, F_SETFD, FD_CLOEXEC);
        setsockopt(c, IPPROTO_TCP, TCP_NODELAY, &one, sizeof one);
#ifdef __linux__
        // Virtax sets a copy's network anew a few times in its first seconds, and what is on its way then is lost. Asked again after 50 ms and not
        // after 200 and 400, because in that time everybody would look at a picture that stands still.
        int again = 50000;
        setsockopt(c, IPPROTO_TCP, 45 /* TCP_RTO_MIN_US, Linux 6.15 */, &again, sizeof again);
#endif
        setsockopt(c, SOL_SOCKET, SO_SNDTIMEO, &patience, sizeof patience), setsockopt(c, SOL_SOCKET, SO_SNDBUF, &room, sizeof room);
        if (seat.line >= 0) {
          linger now{1, 0};
          shutdown(seat.line, SHUT_WR); // said twice, because a reset alone can get lost, and then the other end waits for ever
          setsockopt(seat.line, SOL_SOCKET, SO_LINGER, &now, sizeof now), close(seat.line), hand(5, nullptr, 0);
        }
        heard = all.heard, seat.takes(c, loaded);
        if (loaded && !news.empty()) seat.out(5, news.data(), news.size());
      }
      continue;
    }
    if (seat.line >= 0 && pf[2].revents) seat.reads(hand);
    flush();
    if (pf[1].revents & (POLLIN | POLLHUP | POLLERR)) {
      static uint8_t b[1 << 16];
      ssize_t k = recv(game, b, sizeof b, MSG_DONTWAIT);
      if (k == 0 || (k < 0 && errno != EAGAIN && errno != EINTR)) return fputs("seat: the game half ended\n", stderr), 1;
      if (k > 0) in.insert(in.end(), b, b + k);
      if (!eachMessage(in, 1024, [&](uint8_t type, const uint8_t* p, uint32_t m) {
            if (type == 1) loaded = true, seat.anew();
            else if (type == 5) {
              std::string s((const char*)p, m);
              if (s.starts_with("on ") || s.starts_with("trouble ")) news = s;
              seat.out(5, p, m);
            }
          })) return 1;
      all.bell = 0;
    }
    t = now();
    if (uint32_t h = all.heard, n = h - heard; n) {
      if (n > RING) heard = h - RING / 2, n = RING / 2;
      static int16_t part[RING];
      for (uint32_t i = 0; i < n; i++) part[i] = all.ring[(heard + i) % RING];
      heard = h;
      if (seat.big.on) seat.hears(part, n, t);
    }
    bool fresh = seat.wants(t) && all.middle & 4;
    if (fresh) front = (all.middle.exchange(front) & 3) % 3;
    seat.shows(all.yuv[front], fresh, all.seen[front], t);
    if (seat.gone) close(seat.line), seat.line = -1, seat.gone = false, hand(5, nullptr, 0), flush();
    all.watched = seat.line < 0 ? 0 : seat.big.on ? 3 : 1;
    // Counted in looks and not by the clock, because a computer that was copied has slept in between.
    if (t - looked > .5 || t < looked) {
      looked = t;
      if (uint32_t b = all.beat; b != beat) beat = b, still = 0;
      else if (++still > 40) return fputs("seat: the game half does not answer\n", stderr), 1;
    }
  }
}

int main(int argc, char** argv) {
  signal(SIGPIPE, SIG_IGN);
  if (argc == 5 && !strcmp(argv[1], "play")) {
    auto* all = (Shared*)mmap(nullptr, sizeof(Shared), PROT_READ | PROT_WRITE, MAP_SHARED, 4, 0);
    return all == MAP_FAILED ? 1 : plays(3, *all, argv[2], argv[3], argv[4]);
  }
  if (argc < 4) return fputs("computer PORT CORES FONTS\n", stderr), 2;
  const char* home = getenv("SEAT_HOME") ?: "/home/play";
#ifdef __linux__
  int memory = memfd_create("seat", 0);
#else
  auto name = "/seat-" + std::to_string(getpid());
  int memory = shm_open(name.c_str(), O_RDWR | O_CREAT | O_EXCL, 0600);
  shm_unlink(name.c_str());
#endif
  int pair[2], door = socket(AF_INET, SOCK_STREAM, 0), one = 1;
  sockaddr_in a{};
  a.sin_family = AF_INET, a.sin_port = htons(atoi(argv[1])), a.sin_addr.s_addr = htonl(getenv("SEAT_LOCAL") ? INADDR_LOOPBACK : INADDR_ANY);
  setsockopt(door, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);
  if (memory < 0 || ftruncate(memory, sizeof(Shared)) || socketpair(AF_UNIX, SOCK_STREAM, 0, pair)) return perror("computer"), 1;
  auto* all = (Shared*)mmap(nullptr, sizeof(Shared), PROT_READ | PROT_WRITE, MAP_SHARED, memory, 0);
  if (all == MAP_FAILED || bind(door, (sockaddr*)&a, sizeof a) || listen(door, 4)) return perror("computer"), 1;
  for (auto& y : all->yuv) dark(y);
  all->middle = 2; // the game draws in 0, and 1 is what is sent first
  if (pid_t child = fork(); !child) {
    // Only these two go along: 3 to the seat, 4 the memory.
    dup2(pair[1], 10), dup2(memory, 11), dup2(10, 3), dup2(11, 4);
    for (int f = 5; f < 256; f++) close(f);
    if (nice(5)) {} // with one processor between them, the half with the line goes first
#ifdef __linux__
    execlp("setpriv", "setpriv", "--reuid=play", "--regid=play", "--init-groups", "--no-new-privs", "/usr/local/bin/shut", "/usr/local/bin/computer", "play", argv[2], argv[3], home, nullptr);
#else
    execl(argv[0], argv[0], "play", argv[2], argv[3], home, nullptr);
#endif
    perror("computer"), _exit(1);
  } else if (child < 0) return perror("computer"), 1;
  close(pair[1]), close(memory), signal(SIGCHLD, SIG_IGN);
#ifdef __linux__
  if (!geteuid()) {
    auto* u = getpwnam("seat");
    if (!u || setgroups(0, nullptr) || setresgid(u->pw_gid, u->pw_gid, u->pw_gid) || setresuid(u->pw_uid, u->pw_uid, u->pw_uid) || !setuid(0) || prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0))
      return fputs("computer: it stays root, so it does not start\n", stderr), 1;
  }
#endif
  return seats(door, pair[0], *all);
}
