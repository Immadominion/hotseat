# For agents working on this code

Hotseat lets a streamer's viewers control what is on the stream: games, a quiz, a drawing board, a sponsor's challenge, or something the streamer built. What it is and who it is for: [`README.md`](README.md).

## What it is made of

| | |
|---|---|
| What it is | A server, a page, a mixer and a small agent inside each computer. Accounts, rooms and paid turns are in one SQLite file in `HOTSEAT_DATA` |
| Languages | TypeScript on Node 24 (`server/`, `web/`), C++ (`guest/arcade/`, `mixer/`), a little C (`guest/shut.c`), and the games in plain JavaScript (`games/`) |
| Virtax | 0.1.22, through the `virtax` package. Every call to it is in `server/src/cloud.ts` |
| Settings | All in `server/src/config.ts`, one line each |
| Needs the cloud | `server/test/*.live.ts` and `ops/`, except `ops/games.sh`. Everything else runs on a laptop |

## Commands

Each starts in the root of the repository. What has to be installed first is in the README, under Run it yourself.

| Run | Expect |
|---|---|
| `sh ops/games.sh` | `Ready:` and a folder. Without it the tests that need the games are skipped |
| `cd server && npm ci && npm test` | 98 pass, 0 fail, in about a minute |
| `cd server && npm run check` | no errors |
| `cd web && npm ci && npm run check` | no errors |
| `cd web && npm run build` | twenty lines that begin with `/a/`, the files of the page |
| `sh ops/games.sh build` | `Ready:` again. After a change in `guest/arcade/` |
| `make -C mixer mixer` | a program, `mixer/mixer`. What it needs is at the top of `mixer/Makefile` |

To see it on a laptop, without Virtax:

```bash
sh ops/games.sh
(cd web && npm ci && node build.ts)
cd server && npm ci && PORT=8098 node test/local.ts     # then open http://localhost:8098
```

## Where things are

| Look in | For |
|---|---|
| `server/src/room.ts`, `turns.ts` | whose mouse it is, the line, the length of a turn, and Everyone try: stop, copy, choose, carry on |
| `server/src/director.ts`, `mixer/` | what the stream shows |
| `server/src/den.ts` | a streamer's own computer: on the air, asleep, back |
| `server/src/twitch.ts`, `people.ts` | Twitch, and who is who |
| `guest/arcade/` | the one program inside every computer: `computer.cpp` starts two halves of itself, `seat.hpp` sends picture and sound and takes the hands, `play.hpp` runs the game and cannot reach anything |
| `games/` | one folder a game, `game.json` says what it is. How to write one: `games/MAKING.md` |
| `server/src/games.ts`, `own.ts` | the shelf, and games people bring |
| `server/src/ways.ts`, `onair.ts` | X, YouTube, Twitch, Kick and the rest, and keeping their keys |
| `server/src/pay.ts`, `web/src/till.ts` | paid turns, with x402 |
| `server/src/assistant.ts` | what an AI assistant can do in a room, over MCP at `/mcp/<key>` |
| `web/src/main.ts`, `site.ts`, `stage.ts` | the page, the drawn front page with the live game in it, the glass and the light |
| `web/src/desk.ts`, `web/docs.html` | what a streamer has beside the game, and the page that explains it |

## Rules

What always holds. A change that breaks one of these is wrong, whatever else it does:

1. No stream key, token or cookie is ever inside a computer. A copy would take it along.
2. Every movement of the mouse is checked outside the computer, on the server's clock.
3. Every paid turn ends one of two ways: had, or given back.
4. Every copy gets its network rules set by hand, and they are read back.
5. Nothing goes live on Twitch until `HOTSEAT_ON_AIR=yes`; other platforms have no test mode, and there it takes the streamer's own key and their press.
6. Nobody waits for a picture: the mouse moves first.
7. Nobody's money ever passes through us: the wallet that pays signs for the wallet that is paid.
8. Whatever only shows a room (the OBS link) can never play in it, and only the streamer has that link.

## Before you finish

- Run everything under Commands.
- A number in [`README.md`](README.md) or [`CHECKS.md`](CHECKS.md) was measured, with the script named beside it. Measure again before you change one.
- A choice somebody could wonder about goes to the end of [`DECISIONS.md`](DECISIONS.md), with its reason.
- Words on the page, on the stream and in the documents are plain and short. No long dashes.
