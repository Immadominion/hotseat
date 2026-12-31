// The games, really played, on a computer that is not one of ours: both halves of one of ours in one program. For working on the page
// (server/test/local.ts). Strangers never play this one: here nothing is between them and you.
//   here CORES FONTS        waits for one server, on a port of its own. Prints that port, a second one, and its process id.
// Whoever knocks on the second port and says "r" or "s" gets the same three numbers back for a copy of this very instant, which runs
// or stands still. That is what a cloud does for us, done with fork().
#include <arpa/inet.h>
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <poll.h>
#include <unistd.h>
#include "play.hpp"
#include "seat.hpp"

static int door = -1, back = -1;
static int listenOn(int* port) {
  int s = socket(AF_INET, SOCK_STREAM, 0);
  sockaddr_in a{};
  a.sin_family = AF_INET, a.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
  socklen_t n = sizeof a;
  if (bind(s, (sockaddr*)&a, sizeof a) || listen(s, 4) || getsockname(s, (sockaddr*)&a, &n)) perror("here"), exit(1);
  *port = ntohs(a.sin_port);
  return s;
}
static std::string doors() {
  if (door >= 0) close(door), close(back);
  int p, q;
  door = listenOn(&p), back = listenOn(&q);
  return std::to_string(p) + " " + std::to_string(q) + " " + std::to_string(getpid()) + "\n";
}

int main(int argc, char** argv) {
  signal(SIGPIPE, SIG_IGN), signal(SIGCHLD, SIG_IGN);
  if (argc < 3) return fprintf(stderr, "here CORES FONTS\n"), 2;
  std::string mine = std::string(getenv("TMPDIR") ?: "/tmp") + "/hotseat-here-XXXXXX";
  if (!mkdtemp(mine.data())) return perror("here"), 1;
  Play play(mine);
  auto& g = play.g;
  g.cores = argv[1], g.fonts = argv[2];
  auto first = doors();
  fputs(first.c_str(), stdout), fflush(stdout);

  std::vector<uint8_t> yuv(YUV);
  dark(yuv.data());
  Seat seat;
  int one = 1;
  bool waits = false;
  g.last = now();
  for (;;) {
    pollfd pf[3] = {{seat.line < 0 ? door : seat.line, POLLIN, 0}, {back, POLLIN, 0}, {0, 0, 0}};
    double n = g.still() ? std::min(g.next(), seat.next(now())) : g.next();
    poll(pf, 3, waits ? 500 : std::clamp((int)(n * 1000), 1, 500));
    // Whoever started the first of us holds its first line. When that goes, so do we all.
    if (pf[2].revents & (POLLHUP | POLLERR | POLLNVAL)) return 0;
    if (pf[1].revents & POLLIN) {
      int c = accept(back, nullptr, nullptr);
      char how = 0;
      if (c >= 0 && recv(c, &how, 1, 0) == 1 && !fork()) {
        if (seat.line >= 0) close(seat.line), seat.line = -1;
        auto say = doors();
        sendAll(c, say.data(), say.size()), waits = how == 's', g.last = now();
      }
      if (c >= 0) close(c);
      continue;
    }
    if (waits) continue;
    if (seat.line < 0) {
      int c = pf[0].revents & POLLIN ? accept(door, nullptr, nullptr) : -1;
      if (c >= 0) setsockopt(c, IPPROTO_TCP, TCP_NODELAY, &one, sizeof one), seat.takes(c, play.loaded);
      g.last = now();
      if (c < 0) continue;
    }
    if (pf[0].revents) seat.reads([&](uint8_t type, const uint8_t* p, uint32_t m) { play.told(type, p, m, now()); });
    if (play.anew) seat.anew(), play.anew = false;
    double t = now();
    g.run(t, seat.big.on), play.looks(t);
    for (auto& [a, b] : g.news) seat.out(5, (a + " " + b).data(), a.size() + 1 + b.size());
    g.news.clear();
    seat.hears(g.heard.data(), g.heard.size(), t), g.heard.clear();
    auto* p = seat.wants(t) ? g.look() : nullptr;
    if (p) toYuv(p, yuv.data());
    seat.shows(yuv.data(), p, play.seq, t);
    if (seat.gone) close(seat.line), seat.line = -1, play.letGo();
  }
}
