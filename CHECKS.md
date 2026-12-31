# Checks

Everything here was run. The numbers are ours, measured by the scripts named. p50 is the middle one, p95 the one that 95 of 100 stay under.

There are three parts. The first is this version in the cloud, on a machine with eight virtual processors and 32 GB (boxd, Frankfurt): the games, the
desk and Everyone try as they are on the public page. The second is the same version on our own computers, a Mac (M2 Pro) that was busy rendering films
all the while. The third is the first version in the cloud, on 27 December, with one puzzle called Drop, Tux Paint and OpenTTD, which have since made
way for the games. What it says about the stream, a streamer's evening and somebody's attacks has not been run again since.

# In the cloud, 30 and 31 December, this version

## Everyone try

| What | Result | How |
|---|---|---|
| 60 rounds in a row, 4 copies each | 240 of 240 copies, 0 failures | `rounds.live.ts` |
| … everybody has a running copy, warm enough to answer | 1.70 s p50, 1.81 s at worst | same |
| … the game is held still to be copied | 70 ms p50, 110 ms p95, 294 ms at worst, over 214 rounds of that evening | log of the server |
| … the winner is on | 16 ms p50, 19 ms p95, 23 ms at worst | same |
| The first thing somebody does in a fresh copy shows | after 0.12 s p50, 0.32 s p95, 0.53 s at worst, 60 rounds of 4 copies | `first.live.ts` |
| … before 31 December | after 1.07 s p50, 1.44 s at worst, 32 copies: the first press of a round was as good as lost | same |
| 8 copies of Night Shift, the heaviest game, in a room of one's own | 8 of 8 running after 2.4 s | log of the server |
| 4 copies of Thin Ice and four hands that never rest | 36 ms from hand to picture p50, 68 ms p95, 32 pictures a second, 27 % busy | `places.live.ts` |

Why the first press was lost: a copy starts with none of its memory, and each 4 KB it touches is fetched at that moment, 0.04 ms to read and 0.12 ms to
write on this machine, which is itself a virtual one. While our program fetched what it needs for its first pictures, nothing in the copy
moved. It now keeps fewer copies of a picture and its encoder fewer planes, and nobody gets a copy before it has made three pictures.

## What a visitor meets

| What | Result | How |
|---|---|---|
| A stranger opens the page and sees the live screen | 31 to 52 ms after the line is open, in the datacentre | `walk.live.ts` |
| From hand to picture, in the datacentre | 41 to 42 ms p50, 69 to 75 ms p95 | same |
| The front page from another continent, on a busy Mac | something to see after 3.5 s, all of it after 4.7 s, 897 KB | Chrome |
| The machine goes to sleep when nobody is there | about two minutes after the last visitor, when it was told two; it is set to five | the state boxd reports |
| A stranger wakes it by opening the page | something to see after 2.5 s, the live game within 6 s, and a round of eight copies straight after: 8 of 8 in 2.6 s | in Chrome |
| Start your room | about 2 s, with a game running | in Chrome |
| All 16 games put on in a room, one after the other | each plays; 13 of them were timed, 0.8 to 1.6 s after the press | in Chrome |
| A game of your own dropped on the page | plays after about 5 s, also in Everyone try | in Chrome |
| One picture of ours, where 33 ms are allowed | Night Shift 8.1 ms, Penalty 5.4, Wet Paint 4.6, Thin Ice 4.1, The Claw 4.1, the others 2.4 to 2.8; and 0.85 ms to hand it on | `shot`, in the build |
| A game with an endless loop | stopped after 2.5 s, and the page says so | by hand |

## Attacks and accidents

| What | Result | How |
|---|---|---|
| From inside every computer of an open round, as the game and as root: internet, host, other computers | nothing reached, five computers | `ops/attack.sh`, with `hold.live.ts` |
| Everything rude a page can send, during somebody else's turn | all held, their turn went on | `hostile.live.ts` |
| Our server is killed in the middle of a turn, and twice in a row | back in 1.7 s, same computer, what was done is still there | `falls.live.ts` |
| … in the middle of Everyone try | back in 3.4 s, copies cleared away, the computer goes on | same |
| A visitor's line goes dead without a word | the mouse is free again after 13.0 s | same |
| A computer stops answering, or is gone for good | noticed after 4.1 s; replaced after 13.2 s | same |

# The quiz and the drawing board, 31 December, on hotseat.boxd.sh

| What | Result | How |
|---|---|---|
| A press on the drawing board shows in the picture, one person | 31 ms p50 of 416, measured beside the server. From our own Mac that morning 473 ms; connecting to the server alone took about 320 ms there | a pretend viewer |
| Eight draw at once | eight strokes at once, and the photo of it at the end | pretend viewers, and seen in Chrome |
| Questions typed on the page, dropped as a text file, or written by an AI over MCP | all three were on within seconds | seen in Chrome |
| Everyone try after the new disk | eight copies, a person in each | seen in Chrome, seven pretend viewers |

# On our own computers, 30 December

| What | Result | How |
|---|---|---|
| The tests | 98 of 98 on 31 December after the last change. On the 30th the first 93 three times in a row with that Mac at a load of 600. Before that five of them had failed once or twice there. Four measured by the clock and now wait for the thing itself; one had found a real fault, the last line of this table | `npm test` in five parts |
| Every game on the shelf: starts, draws, makes sound, is played, wins or ends | 16 of 16 draw and are played. 15 make a sound; Attack on Voxelburg made none in the time we listened | `shot`, `covers.ts`, and looked at |
| One picture of ours, on that Mac | Thin Ice 4.9 ms, Wet Paint 4.1 to 5.6, Night Shift 7.3 to 8.9, Penalty 5.3 to 6.1, The Claw 3.5 to 4.8, the others 2.2 to 3.1 | `look.sh` |
| Eight people in one game | eight colours, never two alike, however many others are in the room | `pads.test.ts` |
| Names in Chinese, Japanese, Korean, Polish and with emoji | drawn in all eight of our games. Arabic and Thai become Player and a number | seen in Chrome |
| Everyone try with six copies, live on the stream | all running after 632 and 1,346 ms, on that Mac | log of the server |
| From Go live to a receiver of our own | 1920 x 1080 H.264 with sound, through a change of game and a round of six. About 14 pictures a second on that Mac, which had no processor to spare | `ffmpeg` as the receiver |
| A key for a stream | read however it was pasted, kept sealed, never sent into a private network | `money.test.ts` |
| Your own game: a web game, one with a mistake in it, one dropped on the page | plays in a second or two; the mistake is shown with its line; it gets a picture of its own after about 12 s | in Chrome |
| A paid turn, with a pretend wallet and a stand-in for the service that moves the money | the turn comes, and the money would go to the streamer's wallet. What was not signed for this turn is not taken, one sent twice is one turn, and whoever had to go finds theirs when they are back | in Chrome, `money.test.ts` |
| A phone held sideways (844 x 390, 667 x 375), 31 December | the game fills the height, the stick stands at the left edge and up to three buttons at the right one. Before, the front page showed through at both sides and the thumbs covered the game | a window of that size in Chrome, not a phone in the hand |
| Paying on a phone without a wallet | offers to open the page in a wallet's app | iPhone in Apple's Simulator |
| A phone as a controller, a turn, and Everyone try | stick and button under the thumbs, labelled for the game; the others are a strip | iPhone in Apple's Simulator |
| Claude Code with nothing but a room's link and one sentence, "make a game where everyone is a chicken crossing the road" | two minutes later the game was on. It played it, was run over, and said what it had not seen: a win. It had also found two faults of ours: an old link was answered as if a sign-in were missing, and "1 to 8" players was read as one. With both mended, its file seats six viewers at once | the real client, `assistant.test.ts`, `pads.test.ts` |
| A computer that needs over a second to say hello | was hung up on every 0.4 s and never got through, and after eight its game began anew. Each try now waits twice as long as the last: through at the third | `crowd.test.ts` |
| The first caller of a computer when a second one comes | in 2 of 12 the first never heard that it was cut off (a Mac loses the message now and then). Said twice now: 32 of 32. The server would have noticed after 1.5 s | own script, `computer.test.ts` |

# In the cloud, 27 December, the first version

## What a visitor meets

| What | Result | How |
|---|---|---|
| A stranger opens the page and sees the live screen | 18 ms after the line is open, in the datacentre | `walk.live.ts` |
| The first visit, everything the page needs | 180 KB, of which the hand is 93 and the letters 47 | sizes as sent |
| The grab, while the graphics chip was about 90 % busy with other work | four presses, every picture timed: never frozen. 28 ms the longest wait at the press, 8.2 to 8.6 ms in the middle, 17 to 25 ms the worst twentieth. No step of the reaching hand above 8.3 % of the window | in Chrome, on a Mac (M2 Pro) |
| The opening, while the graphics chip was 68 to 97 % busy | a picture takes 7.8 ms in the middle, 2.0 ms in the best tenth, 44 ms in the worst twentieth | same |
| From 320 to 1920 wide, tall and low windows | everything on the screen, the glass begins where the headline does on tall ones | looked at, size by size |
| From hand to picture, in the datacentre | 22 ms p50, 39 ms p95 | `walk.live.ts` |
| From hand to picture, from another continent over an ssh tunnel | 341 ms p50, 655 ms p95; about 250 ms of it is the line | `crowd.live.ts` |
| A turn ends at 60 s, at once on take-back, with the visitor's page frozen or gone | holds | `turns.test.ts`, `walk.live.ts` |
| Everything a thumb presses on a phone | at least 44 by 44 | measured on the page |
| The narrowest phones, 320 wide | everything on the screen (until 27 Dec "Done" stood half outside) | measured and looked at |
| Our page in a frame locked the way Twitch locks an Extension | live picture, a turn, 60 seconds, back after a reload | by hand on the stand-in, not in a real Extension |
| Only the holder moves the mouse; the same input sent as somebody else does nothing | holds | `walk.live.ts` |
| Safari on an iPhone (iOS 26.5, in Apple's Simulator, not a real phone): opening, a turn by touch, Everyone try | works, 60 pictures a second | by hand |

## Everyone try

| What | Result | How |
|---|---|---|
| 60 rounds in a row, 4 copies each | 240 of 240 copies, 0 failures | `rounds.live.ts` |
| … everybody has a running copy | 1.33 s p50, 1.53 s p95, 1.72 s at worst | same |
| … the winner is on | 16 ms p50, 20 ms p95, 24 ms at worst | same |
| … drawing in one copy shows up in no other | holds in all 60 | same |
| 8 copies from a streamer's desk, with a stream on the air beside it | the moment is kept in 60 ms, all 8 running after 2.0 s | seen on the page |
| A copy that starts dead (about 1 in 100) | replaced after 2.5 s, never more copies than there is room for | `round.test.ts` |
| How many at once: every hand dragging OpenTTD's map without rest | 8 copies: 33 ms p50, 51 ms p95, 82 % busy. 12: only 9 start | `places.live.ts` |
| … with a stream on the air | 6 copies: 35 ms p50, 57 ms p95, 83 % busy | same |

## The stream

| What | Result | How |
|---|---|---|
| 1080p30 at 6 Mbit/s | 1.7 processors | `air.live.ts` |
| 30 minutes without a break at 1920x1080, with the test evening and the attack running beside it | 53,966 pictures, 35 of them skipped, sent over one connection; a picture takes 14.8 ms, 249 ms at worst | same |
| … picture and sound together: a flash and a beep every 2 s, all the way | 896 pairs. The beep comes 8 ms before the flash in the middle, from 12 ms before to 50 ms after, and it does not drift | same |
| … as we see it: free, a turn with a line of people, a round with one free copy, one with every place taken, the choice | looked at at full size, taken out of the running stream | by hand |
| Its computer is destroyed in the middle | the stream goes on: out of focus, "One moment", the webcam as before, then a fresh computer | happened during the long run |

## A streamer's evening

| What | Result | How |
|---|---|---|
| Sign in, go live, turns for free and for points, two pay at once, one message three times, forged and old messages, Everyone try in the middle of a paid turn, Twitch down, the stream cut, somebody removed, all settled at the end, stays on, comes back | all 35 hold, against a stand-in for Twitch | `room.live.ts` |

## When something breaks

| What | Result | How |
|---|---|---|
| The streamer's own internet goes away for minutes (it did, on the Mac this was written on) | their page says "Reconnecting", the stream goes on without them, then it goes off the air and the computer sleeps; on their return it is as they left it | seen |
| Our server is killed in the middle of a turn | back in 3.4 s, same computer, what was drawn is still there | `falls.live.ts` |
| … in the middle of Everyone try | back in 3.4 s, copies cleared away, the computer goes on | same |
| A visitor's line goes dead without a word | the mouse is free again after 13.0 s | same |
| A computer stops answering, or is gone for good | noticed after 4.1 s; replaced after 13.4 s | same |
| The disk fills up | Everyone try says so in plain words, turns go on, all is well again when there is room | by hand |
| Twitch signs the streamer out while they are live (a new password is enough) | the stream goes on and their address still works; the page says what does not (points) and has the way back in; after it they are still live | seen in Chrome against the stand-in, `den.test.ts` |
| … while they are not live | "Go live" becomes "Continue with Twitch", and one press later it is "Go live" again | same |
| 300 people are in a room and one more comes | "This room is full." The page asks again by itself and was in 7.6 s after somebody left | 300 real lines on this Mac, seen in Chrome |

## Nobody there

| What | Result | How |
|---|---|---|
| A page left alone lets go of its line: after 5 minutes untouched, after 1 minute hidden, never while somebody plays, waits, tries or streams | holds; the first move of the mouse calls again | `rest.test.ts` |
| … in a real browser, hidden for more than a minute | it hung up, called again 5 ms after it came back into view, and never said "Reconnecting" | seen in Chrome |
| The whole machine asleep, then a stranger comes: page, live picture, mouse theirs, something moved | 1.5 s, 2.5 s, 3.1 s, 5.1 s, first try (awake: 0.7, 1.6, 2.0, 3.9 s) | from another continent, public address, slept 20 s |

## From nothing

| What | Result | How |
|---|---|---|
| A clean machine with four processors and 16 GB, only the README | Virtax up after 67 s, everything else after 4 more minutes; the unit tests and `walk.live.ts` pass on it | by hand. Two scripts were corrected on the way, so this was not one run from start to end |
| The whole machine switched off and on again | our server answers after 23 s, with nobody touching it; a stranger moves something 4.2 s after opening the page | from another continent, public address |
| Unit tests | 68 of 68 | `npm test` |

## A streamer's first minute

On a Mac, with Drop running beside the server where the cloud's computer would be.

| What | Result | How |
|---|---|---|
| One press on the front page | a room of one's own, the game running, both links ready | in Chrome, and `guest.test.ts` |
| The OBS link in OBS 32.1.2 for Mac (Chromium 127), recorded by OBS at 1920 x 1080 | the live game, a viewer's line, the ball in the cup and the next level, their name, the time and the address | OBS with settings of its own, 28 s recorded |
| Seven viewers and the streamer in one round | eight copies, eight different tries, all on the OBS link and on the streamer's page | network clients that draw, seen in Chrome |
| Claude Code with the link from the room | set the challenge and the length of a turn, looked, drew a line, looked again and said where the ball ended | the real client, `claude -p` |
| A turn of five minutes | the clock began at five minutes, for both sides | in Chrome |
| 390 x 844: front page, streamer's page, docs | nothing wider than the screen | frames of that size in Chrome |
| Less motion asked for | the glass is there at once, playing works | the page told so by hand |
| Another site presses the button for you | refused | `curl` |

An automatic review of this part, on 30 December, found ways to spoil it, and then three more in what we had done about them.

| Somebody who | Before | Now | Test |
|---|---|---|---|
| was removed, and pressed Start your room | was back in at once | stays out; the streamer and their stream never do | `guest.test.ts` |
| opens the stream's own address twelve times | the streamer's OBS found no place | only the streamer has that link | `guest.test.ts` |
| makes a heap of new rooms | everybody away for a day lost theirs | ten a day from one address; empty rooms go first, then one, the one away the longest | `guest.test.ts` |
| guesses at a room's assistant key | used up the streamer's own calls | uses up their own | `assistant.test.ts` |
| has an old assistant link with calls waiting | the calls still ran | they end, and the mouse or the copy is let go at once, also when a call was waiting for the computer | `assistant.test.ts` |
| has the streamer's link for OBS, because it got out | kept it for good | the streamer makes a new one, and the old one goes dark | `guest.test.ts`, seen in Chrome |
| asks for thirty rooms in the same instant | could get past the limit when all rooms were taken (read in the code, not measured) | gets ten | thirty `curl` at once, from the network |
| asks for a room in the same instant as others, when all are taken | each cleared one away | one after the other | `guest.test.ts` |

## Attacks

| What | Result | How |
|---|---|---|
| From inside every computer of an open round, as the program and as root: internet, host, other computers, the sound server, the way in | nothing reached | `ops/attack.sh` |
| … filling everything it may write to | 160 MB of its own memory, 0 MB of disk | same |
| Everything rude a page can send, during somebody else's turn | all held, their turn went on | `hostile.live.ts` |
| Leaving OpenTTD with the mouse: save, load, settings, abandon, exit, help | cannot be pressed, also not by sliding over from the next menu | by hand, `round.test.ts` |
| Leaving Tux Paint with the mouse | save, print and quit are off, open has nothing to open | by hand |
| Somebody is removed in the middle of a round | every copy they did something in goes with them, whoever sits there now | `round.test.ts` |

## A second pair of eyes

Somebody who had not seen the code, and was not told what we had found, attacked a copy of it on 27 December, with stand-ins for Twitch and
for the computers. They found no way to move, type into or see a computer without the right to. They found sixteen ways for one person, or
one failure, to spoil it for others. Each is fixed. The tests named here fail on the code as it was; the numbers are from the reviewer's own
scripts, run again after.

| What they did | Before | Now | How |
|---|---|---|---|
| Paid twice, then never looked at the page | the line was theirs for ever | called three times, then the points go back; whoever else has paid comes first | `turns.test.ts` |
| Virtax refuses to pause a computer as a round begins | our server ended, and every stream with it | the round ends with a sentence, nothing else | `crowd.test.ts` |
| Came and went from one address, 130 times a second | "This room is full", also for its owner | six of six visitors came in, and so did the owner | `crowd.test.ts` |
| Sat in four rooms that stay on | no other streamer could go live | a streamer who needs a computer gets one of those, at once; what was on it is kept | `den.test.ts` |
| Began Everyone try on the front page while two streams were on | the streamers' own button did nothing and said nothing | the front page takes half of what is free, and the button says so when there is none | `crowd.test.ts` |
| 270 people, and one address getting in and out of the line | 68 MB/s of words | 9 MB/s, on top of 5 MB/s of pictures | `crowd.test.ts` |
| Rejected a turn in Twitch's own list | points back, and the turn as well | the turn is gone the moment Twitch says so | `den.test.ts`, `paid.test.ts` |
| Paid twelve times and never came; was removed, and paid | the button went off for everybody; waited until the end | two turns in line for one person, and none for somebody who was removed: the points go straight back | `den.test.ts` |
| Lost their line for 7 s, a second after a paid turn began | turn and points gone | they go again, once | `turns.test.ts` |
| Invented addresses, or came through a proxy we were not told of | let in; or 24 visitors for the whole site, without a word | a setting for where we listen, and a line in the log | `spoof.ts` of the review |
| A computer cannot be removed as it goes to sleep | the streamer's place was lost until the next restart | given back; removing it is tried again beside that | `den.test.ts` |
| 24 pages from one address, all in line | somebody new was number 24 | number 4 | `crowd.test.ts` |
| Was removed and did not hang up, then took a copy in the next round | nobody else could have that copy | not heard | `crowd.test.ts` |
| A computer that never stops talking | the server was fully busy with it, and everything else waited 60 to 78 ms, 153 ms at worst | hung up on; the server is 1 % busy, everything else waits 1 ms, 23 ms at worst | `crowd.test.ts` |
| Read the service file: the mixer runs as somebody who may become root | it could | it cannot | read, not tried yet on the machine |
| Began a round while the last one was being put away | turns ran on under it | the line rests | `crowd.test.ts` |

They could not check: a real Virtax, what the machine shows to the outside, the mixer with bad pictures, the page in a browser, and Twitch.

## What it costs

Taken from the bill, not from a price list, for the machine it runs on (8 processors, 32 GB).

| | |
|---|---|
| Awake, an ordinary hour | $0.10 to $0.15 on 30 December, $0.24 to $0.29 on 27 December, with the same work |
| Awake and hard at work (streams, rounds and attacks at once) | up to $0.65 an hour |
| Off or asleep | $0.0044 an hour, 11 cents a day |

## Not checked, and why

- **The questions of the quiz by a second person.** We checked its 74 facts ourselves.
- **A stream from the cloud with this version.** The first one ran there for 30 minutes; this one has only gone from our Mac to a receiver of our own.
- **Real channels.** X, YouTube, Twitch and Kick have not had a picture from us.
- **Real money.** Only test dollars, and a stand-in for the service that checks and moves them.
- **How the games sound.** We know that they make sound and how loud it is. Nobody has listened.
- **A real controller** plugged into a computer.
- **Twitch itself.** It needs an app registered with them. Everything was run against a stand-in written from their documents.
- **A real camera, a real phone, and Firefox.** The webcam was a moving test picture; the phone was Apple's Simulator.
- **The page's speed on a quiet machine.** The Mac it was measured on was rendering films all day, so the numbers above are the slow end.
- **The fixes of the second review on real computers.** So far they ran with stand-ins.
- **Every place taken at once**: two streams, the front page and a round in each, for a whole evening.
