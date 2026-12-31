# How it works

```
 viewer's browser ── our server ──┬── computer (Virtax): one game, no network
   hands in, picture out          ├── copy, copy, copy … from the same instant
                                  └── mixer: computers + webcam + sound ──► X, YouTube, Twitch, Kick …
```

- **`guest/arcade/`** is what runs inside a computer: one program, `computer`, in C++. It starts as two processes. One half (`seat.hpp`) sends the
  screen (H.264) and the sound (Opus) out and takes the mouse, the keys and up to eight controllers in. The other half (`play.hpp`) runs the game,
  as somebody else and without the means to open a network connection. Between them is a piece of shared memory and one line for commands, and nothing else.
- **`games/`** is the shelf. A folder a game, with a `game.json` that says how it is played.
- **`server/`** (Node, TypeScript) decides whose turn it is and lets only their input through, makes copies, keeps the games people
  bring, takes payment for turns, and talks to the platforms.
- **`mixer/`** (C++) draws the stream: the computers, the arrows, the names, the webcam. It encodes that and sends it on. The stream
  key is used only here.
- **`web/`** is the page. No framework: WebGL for the glass and the light, WebCodecs for the pictures. Without WebGL it draws
  itself more plainly and still works.

## A game

Two kinds run in the same program:

- **JavaScript on a canvas.** One file. The program gives it a canvas of 1280 by 720 that it draws with cairo, sound, controllers and the players'
  names, and nothing else: it is not a browser. How to write one is in [`games/MAKING.md`](../games/MAKING.md), which the site also serves at `/making`
  for an AI to read.
- **What an old machine played.** Cartridges, Doom levels and DOS games go to an emulator from the libretro project, chosen by the end of the file's name.

The server tells the running computer which game to load (`games.ts`), and sends the file along when it is not on the computer's disk. A game somebody
brings (`own.ts`) belongs to their room. Until they press Share it, nobody else can open it. When a game stops with a mistake, the page and the
assistant get the line it stopped at.

`sh ops/games.sh` fetches the emulators and the free games, checks each against a fingerprint, and builds the program. The same source runs on a laptop
(`here`) and takes pictures for the tests and the covers (`shot`).

## A turn

A viewer's turn is checked outside the computer for every single input, and the clock runs on the server, so a frozen or tampered page
changes nothing. How long a turn is comes from the streamer and is written down with their room.

In a game for several, up to eight hold a controller at once, each with a colour nobody else in the game has. The clock runs only while others wait.

## A room without an account

`POST /start` makes a guest, a room and a cookie, and that is all there is to it. The page at `/<room>` is the streamer's for whoever has that
cookie, and a visitor's for everybody else. `/<room>/view/<key>` is the same page with nothing to press, for OBS: it calls in as somebody who only
watches, and the server takes no command from it.

## An assistant

`/mcp/<key>` is an MCP server for one room (`server/src/assistant.ts`), in the current form of the protocol and the older ones. The key belongs to
the owner of the room and does what their page does. `play` waits for the mouse like everybody else, moves it at the speed of a hand, and
gives it back. A picture of the screen is made from the newest video on its way out, with ffmpeg, so nothing new is asked of the computer.
Without a key, `/mcp` looks at and plays on the front page's computer.

## Everyone try

1. The server pauses the computer and keeps that instant: disk, memory, the program in the middle of what it was doing.
2. It starts copies from it. Each gets network rules of its own, set and read back before anybody is let in.
3. Every player's input goes to their copy only. The mixer shows them all.
4. The streamer picks one. It becomes the computer, and the others are thrown away. If nobody picks, the original goes on from where it stopped.

A copy that shows nothing after 2.5 seconds is thrown away and made again from the same instant.

## Going live

The sign on the desk takes one of the platforms in `ways.ts` and a key. The key is locked with a secret that is in the server's own folder, goes to the
mixer through a pipe, and stands in no log and on no command line. An address that somebody types must lead to the open internet: the server looks up
where it goes, every time it is used, and refuses anything of ours or of a private network. Twitch streams go out as a test that
nobody sees until `HOTSEAT_ON_AIR=yes`; the other platforms have no such mode.

## Paying with a wallet

1. A page or an agent asks for a turn at `/pay/<room>` and gets the price: how much, in which dollars, to which wallet. That is the 402 of x402.
2. The wallet signs that this sum may go from here to there, once, within two minutes. The page has checked the network, the dollars and the sum before.
3. The server has the signature checked and moved by a facilitator (`HOTSEAT_PAY_TO`), and only then puts the payer in line.

The money goes from the player to the streamer. The server never has a key that could move any.

## Paying with channel points

Twitch only. It tells the server that somebody redeemed. The server writes it down before anything else happens, and from there it moves forward
only, to one of two ends: the turn was had, or the points went back. A message that comes twice changes nothing, and one that never comes is
found by asking Twitch every 15 seconds.

## When nobody is there

A page that is left alone lets go of its line, so the whole machine can go to sleep with the computers in its memory. The next visitor wakes it.

Why each of these is the way it is: [`DECISIONS.md`](../DECISIONS.md).
