# Making something for Hotseat

A game, a vote, a toy: anything people can do together on one screen. One file of plain JavaScript. A streamer puts it on at {{address}}, and the people
watching control it, on stream, with their own mouse, keyboard or phone.
Nothing to install, no server, no accounts: everything about players, names, colours and turns is done for you.

## Where it runs

On a small computer in the cloud (one slow processor, no graphics card), without a browser. What you have:

- A canvas of **1280 by 720** with the 2D context: paths, gradients, patterns, shadows, blend modes, filters are **not** there, text, images, `getImageData`.
- `requestAnimationFrame`, `setTimeout`, `setInterval`, `performance.now()`, `Math`, `Path2D`, `DOMMatrix`, off-screen canvases, `localStorage`.
- The Web Audio API: oscillators, buffers, gains, filters, panners, delays, compressors, `decodeAudioData`.
- Mouse, pointer and key events, gamepads.
- No WebGL, no workers, no network, no other files. Draw everything and make every sound in code.

The picture is sent 30 times a second. Yours is asked for 60, and for 30 when that is too much. Keep a frame under **5 ms** on a fast laptop, which is
perhaps 15 ms where it really runs. What costs the most, measured on that laptop:

- `drawImage` turned or skewed: 200 pictures of 40 pixels take 15 ms turned, and a third of a millisecond upright. Bake a few angles.
- A new gradient in every frame: a tenth of a millisecond each. Make it once and keep it, or bake what it fills.
- `screen`, `multiply` or `source-atop` over the whole canvas: 3 to 5 ms each time.
- Big blurs (`shadowBlur`): bake them.

Draw what never moves once, onto a canvas of its own, and copy that. Move things by the time that has passed, never by frames: `performance.now()` and
`Date.now()` say when this frame began, and do not move while you draw it.

In sound, turning the frequency of a filter while it rings gives a loud burst. Make a new source, gain and filter for each sound and let them go.

## `hotseat`

```js
hotseat.canvas, hotseat.ctx      // 1280 by 720, there already
hotseat.players                  // 8 of them, always the same objects
hotseat.here                     // those who are playing right now
  p.n, p.name, p.color, p.here   // 0 to 7, their name, "#rrggbb", true while they hold the controller
  p.up p.down p.left p.right p.a p.b      // held right now
  p.hit.a, p.hit.left ...                 // true for the one frame in which it went down
  p.x, p.y, p.touch, p.hit.touch          // their own finger or mouse, 0 to 1280 and 0 to 720, and whether it is down
  p.trail                                 // every place it was in since the last frame, [{x, y, touch}], for drawing smooth lines
hotseat.on("join", p => {})      // somebody takes a controller
hotseat.on("leave", p => {})     // and puts it down
hotseat.win(p)                   // somebody has won: the stream shows it
hotseat.score(p, points)         // for the stream's own table of the best
hotseat.note                     // what the streamer has written on the note on their desk, or ""
hotseat.on("note", text => {})   // and when they change it
```

With `@players 8` and `@controls mouse` everybody has a finger of their own, all at the same moment. That is what a quiz, a vote or a
drawing board is made of. Show the finger yourself, with their name on it: the page draws no arrows over a game like that.
It can be a finger on a phone, so make what they tap at least 90 pixels wide, and never wait for a finger to hover.

The first player also has the mouse, and their arrows, Space and Enter arrive as key events too.
In a game for one, the player changes every minute or so, in the middle of whatever is going on. `hotseat.players[0]` is whoever plays now. When nobody
has come yet it says `here` with an empty name, so that the mouse works: write no name then.

## A comment on top says what it is

```js
/* @name Shove
   @hint Push the others off the ice
   @players 8
   @controls pad
   @a Dash */
```

`@players` is how many play at the same moment: `8` when everybody plays at once, `1` when they take turns. `@controls`: `mouse`, `pad`, `keys`, or several. `@a`, `@b`, `@up` … name what a button does, in a word or two; phones show it on the button.

## What works on a stream

- Somebody who has never seen it understands it in **three seconds**, without reading.
- People come and go at any moment. Nobody waits for a lobby, a menu or a "press start". When nobody plays, it shows itself off.
- It is over within a minute or two, somebody visibly won, and it begins again by itself.
- Everybody finds themselves at once: their colour is on their character, their name above it.
- Names can be 25 characters long. Cut them to fit. Latin, Greek, Cyrillic, Chinese, Japanese and Korean letters can be drawn, and emoji. Somebody
  with a name in Arabic, Hebrew, Thai or Hindi comes in as "Player 3", because the canvas cannot set those.
- Something surprising happens every few seconds, and it looks good in a small window in the corner of a phone.
- Keep the outer 24 pixels free of anything that must be read.

## Put it on

- In your room: open the games, take **Yours**, and drop the file in. It is on the stream a second later.
- Or let your AI do it. In your room the robot gives you an address for it; its tool `bring_game` takes the file as text, puts it on
  and says what went wrong if it stops. `look` shows it a picture of the screen, so it can see what it made.

## A quiz needs no code

Write the questions in a `.txt` file and drop that in. The right answer goes first, then up to three wrong ones, and an empty line before the
next question. A line alone on top is what it is called. An AI in your room has a tool for it: `make_quiz`.

```
How well do you know me?

Where did I grow up?
By the sea
In the mountains
In a big city

What was my first game?
...
```

## With our code on your own computer

```sh
sh ops/games.sh                                    # once: fetches what the games need
guest/arcade/look.sh games/shove "60:p0=8 90:p0=24" 60 120 240
```

This writes a picture of each of those frames (60 are a second) and says how long a frame takes.
What goes in: `p<n>=<bits>` controller n holds these (up 1, down 2, left 4, right 8, a 16, b 32, added up); `m=x,y` the pointer, 0 to 1;
`d` and `u` its button down and up; `w<n>=Name,rrggbb` who is there; `f<n>=x,y,1` the finger of player n, with 0 when it is up; `n=Draw_my_cat` the note.
