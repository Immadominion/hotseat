# Decisions

Newest last. Each says what was chosen, and why.

**The computer runs one program, and the half of it that plays cannot reach a network.** The program starts as two: one half sends the picture and
takes the hands, the other runs the game as somebody else, through `shut`, which takes away the means to open a socket. The computer also
sits on a network of its own with the way out closed, set by hand on every copy and read back. A stranger with the mouse meets both, and so
does a game that a stranger brought.

**Rules live outside the computer.** Whose turn it is, for how long, and which inputs go in is decided by our server. The computer
never knows, so nothing done inside it can change it.

**Twitch keys never go near a computer.** A copy takes everything in memory with it. So the picture leaves the computer first, and
is mixed with the webcam, encoded and sent by a program on the host that holds the key. The key reaches that program through a pipe,
never on a command line or in a log.

**Video to browsers goes over a WebSocket and WebCodecs, not WebRTC.** One connection, no relay servers, 23 ms from hand to picture
in the datacentre. It needs a browser from the last two years.

**The stream is drawn on the host in C++, not by a browser.** The stream looks like the page because both use the same pictures and
the same rules for where things stand and how they move (`web/src/panes.ts`). A browser there would have cost three times the processor
and would have been one more thing to break in the middle of somebody's evening. The big hand was only on the page: on a stream it
would cover, every minute, the very thing people came to watch. There the arrows do its work.

**Channel points now, Bits built and switched off.** Twitch's terms do not allow Bits for things that happen outside Twitch, and our
mouse is on our own page. Channel points have no such rule and they can be given back. `HOTSEAT_BITS=yes` switches Bits on for a
streamer whom Twitch has given permission. Bits cannot be returned, so a turn paid with them is kept for the next stream.

**Every paid turn ends in exactly one of two ways: had, or returned.** Each redemption is written down before anything else happens
and moves forward only. A message that comes twice changes nothing; one that never comes is found by asking Twitch every 15 seconds.
A turn cut short by Everyone try, or by a computer that broke, goes back to the front of the line. One taken back within 30 seconds
is returned.

**Streams go out in Twitch's test mode until `HOTSEAT_ON_AIR=yes`.** Nobody goes live by accident because somebody ran the code.

**Sign-in asks for three things:** the stream key, the channel point button, and writing in chat as the streamer (to hand whoever
paid the link). A viewer who only plays is asked for nothing but their name, and we do not keep the token.

**Everyone try stops the original too.** The copies start from one instant, and the original waits, so nobody watches an old moment.
If no copy is chosen it carries on from exactly there.

**A copy keeps everything the original had in memory.** We say so and never claim a thing was erased.

**Removed means out for six hours**, by account and page, and the address is shut to anybody without an account. Somebody who signs in
with another Twitch account can come back, and is one press from being out again. Shutting an address to accounts too would lock out
everybody behind a phone network or a school, some of whom have paid. Every copy a removed person did something in goes with them.

**Licences.** Our code is MIT. The mixer and the program in the computer link x264, so those two are GPL-2 or later when built. The rest is
on the page at `/credits`.

**The disk inside a computer cannot be written to.** What a program writes goes to 64 MB of memory that is copied with the rest. A
stranger who tries to fill it fills that, and "Start over" empties it.

**Nothing on the shelf has a way out.** No shell, no file window, no browser, no network, no way to quit, and something a stranger understands in a
second. Where a menu would end what everybody has built, we refuse the press outside the computer.

**How many copies at once was measured, not chosen.** The hardest case we had then, every hand dragging OpenTTD's map without rest: with 8 copies a
hand still sees its picture in 33 ms, with 12 not all of them start. A stream on the air takes the room of 2. Every room shares these
places, a copy keeps its place until it is really gone, and the page only ever offers what is free.

**Copies stop before the disk is full.** Below 3 GB left, Everyone try says so in plain words and turns go on. People who have paid come
first.

**Whoever was playing or waiting is seated first in Everyone try**, in the order of the line, and keeps their place in it. They asked for
the mouse; a round that takes it away and gives it to somebody else would be a poor trade.

**A copy that shows nothing after 2.5 seconds is thrown away and made again** from the same moment. About one in a hundred starts without
its network; the slowest good one took 1.95 s. The new one waits for the dead one's place unless another is free, so there are never more
than were measured for.

**What you set going is yours even after you let go.** A ball that is still rolling when a turn ends, or when a copy is kept, wins for
whoever played it, with their name.

**A game shows itself off while nobody plays.** It is the same program on the same computer, never a recording, and it stops the moment somebody
takes it.

**A turn has one second more on the server than on the page.** The first second is the glass coming closer. The clock starts when it is there.

**A page nobody is at hangs up.** One forgotten tab was enough to keep the whole machine awake, day and night. Now a page lets go of its
line after five minutes untouched, or one minute out of sight, unless somebody plays, waits, tries or streams. It keeps the last picture,
says nothing, and calls again at the first move. With nobody there the machine can sleep, memory and all, and the next visitor wakes it.

**With one copy that anybody touched, nobody is asked to choose.** The stream carries on from that one, and from the original if there is
none. When there is a choice, only copies in which somebody did something stand in it, and one time stands beside the question.

**Lines go dead without a word**, so both ends listen for it. The page asks after 1.5 s of silence and dials again 5 s later; the server gives
the mouse to the next one 5 s after a line has closed. A computer that says nothing for 4 s is dialled again, and after 8 s replaced.

**A missed call moves a paid turn behind everybody else who paid, and three missed calls give the points back.** One place in line that never
answers would otherwise be called for ever. A line that drops in the first ten seconds of a paid turn costs nothing, once. Every time would
make turns free for whoever closes the page.

**Two paid turns in line for one person.** What they pay beyond that goes straight back. Otherwise one person can fill the line, and the
button rests for everybody else.

**A streamer comes before the visitors of a room whose owner is away.** There are only so many computers awake at once. When a streamer needs
one and there is none, the room whose owner has been gone the longest goes to sleep under its visitors, who are told. What was on it is kept.

**While somebody streams, the front page takes half of the free copies at most.** It is there to be tried, and they are at work.

**In a crowd, news goes round less often.** Every change names everybody to everybody, so the cost grew with the square of the crowd. From 40
people on, the pause between two of them grows with their number, up to half a second. A single change is still heard at once.

**One household, one address.** Three free places in line, 24 pages, 240 new lines a minute. Newer addresses count by their first half, because
a household has as many of those as it likes. People on the same school network feel the first of these, and are told why.

**Known and left for later: the mixer reads video that came from a stranger's computer.** The H.264 is made by our own encoder, but
somebody who took over a whole computer could send their own. They would have to get out of the program first, which nobody has. The next
step would be a process of its own for reading it, without the stream key.

**No "confirm you're human" page in front of ours.** boxd puts one there by default, and it stood between a stranger and the mouse. It
is switched off for this machine. What it kept out is now ours to keep
out: the limits per address above.

**The house computer sleeps.** The plan was to keep it awake for ever. Awake it costs about $6.50 a day, asleep 11 cents, and whoever wakes
it has the live picture after 2.5 s.

**Nobody signs up.** The first thing a streamer wants to know is whether it works, and an account stands between them and the answer. So one
press makes a room with a computer in it, and that browser is the key to it. It is found by its cookie, renewed every day somebody comes
back, and cleared after seven days without them. When every room is taken, empty ones go first, and then the one left alone the longest, after a day at least. Whoever signs in with Twitch later keeps how their room was set.

**Both ways onto a stream.** Whoever has overlays, a camera and a sound of their own will not move them for one game, so the room has a second address
that only shows it, `/<room>/view/<key>`: one browser source in OBS, and nothing of theirs changes. Whoever has none of that presses Go live here.

**The streamer sets how long a turn is,** from 10 seconds to 15 minutes. Sixty seconds was our guess, right for a puzzle and wrong for a race.
A turn that has begun keeps the length it began with.

**The front page speaks to the streamer.** They bring the room, and with it everybody else. The headline says what they get, the one button
starts it. Whoever only wants to play clicks the screen, which needs no button. Three other models (ChatGPT, Gemini, Grok) were given the same
brief about the product and wrote the words on their own; all three put viewers playing on the stream at the centre, and two chose the same button.

**A challenge is a line of text, not a feature.** It is the title of the room, stands on the stream, and is what a pasted link says. That is also
the place somebody would pay for.

**An assistant gets a link, not an account.** The key is part of the address, because that is the one form every MCP client takes. It is worked
out from a secret of ours and a number in the room, so it is written down nowhere, and a new number ends every old link. It can do what the
streamer's own page can do, no more, 90 times a minute at most, and it plays under the name Assistant, where everybody sees it.

**Later, inside Twitch.** An Extension puts our page into the streamer's channel, which is also where Twitch allows Bits. Tried on this Mac:
the page as it is, in a frame of another address with the sandbox and the content policy Twitch publishes, one address on its list. The
live picture, taking the mouse, the 60 seconds and coming back after a reload all work, at 1024 x 576 and at 318 x 496. It is not proof:
no real Extension was made and Twitch reviews each one. To move there it needs an address to call instead of its own (`call()` in
`live.ts`), a server that takes calls from the Extension's address (`near()` in `main.ts`), Twitch's token instead of our cookie, scripts
that are not squeezed, and sound that starts off with a control for it. The streamer's desk stays here: it is not what a viewer needs, and
nothing we read says a camera may be used in there.

**Many games, one computer.** The first version had one puzzle, and two programs that each brought a desktop with them. Now one program of ours plays
everything: games written in JavaScript on a canvas it draws itself, and the cartridges and disks of old machines through the emulators of the
libretro project. So there is one disk to build, one way in for hands and one way out for pictures, a new game is a folder with two files, and
changing the game needs no new computer. The puzzle still runs and is off the shelf: next to the others it looked like a
school exercise.

**Eight games of our own.** Free classics are made for one person with an hour. A stream needs people who come and go at any moment, a loser in under a
minute and something to laugh at in a window the size of a stamp. Those we had to write. They are ordinary files that follow `games/MAKING.md`, with
no way in that somebody else's game does not have.

**Not every game ever made.** The big ones belong to their makers, who sell them to one person at a time, and they need a graphics card
that these computers do not have. What we do instead: classics whose makers let everybody play them, whatever file somebody may use, games an AI
writes while you wait, and studios that put their own demo in front of a streamer's audience.

**A desk, not a panel.** The first room had every setting in sight as a button, and it looked like a form. Now the game fills the screen, and what
belongs to it lies on a desk in front of it as the thing it is: tapes, a phone, a note, a red button, a robot, a sign. Each opens where it lies and
goes back when you leave it. What a turn costs, how long it lasts and what happens when you leave is one sentence on the note, and you press the
word you want to change.

**Live anywhere, with one key.** Every platform takes the same kind of picture at an address with a key, so X, YouTube, Twitch and Kick are four sets of
instructions over one way out. The key is kept locked with a secret of ours, so that nobody has to look for it twice, and one press throws it away.
We only send to addresses out on the open internet: otherwise the field for an address would be a way to reach into our own network.

**A paid turn goes from wallet to wallet.** The viewer's wallet signs that the streamer's may have the sum, a service both sides can check has it
moved, and we are never in between. That is x402, the way programs pay each other, so an agent and a person use the same till. Whatever answers, the
page never puts anything before a wallet but the price that was pressed, in dollars we know. What is sold is time with the controller, never a
chance: no pot, no prize.

**A paid turn that did not happen is kept for its person,** because with no account and no money of ours there is nobody who could give it back. Whoever is
put out of the room loses theirs. The terms say so.

**The dare belongs to its game.** “Beat my nine holes” made no sense above a taxi. Each game remembers its own.

**The winner's name stands on the lower edge of the picture.** In the middle it covered the very ending people had waited for.

**Our own games run at 30 pictures a second,** which is what a stream shows, and leaves room for copies beside it. A brought game begins at 60 and
drops to 30 by itself when it is too heavy.

**The emulators are pinned.** The project we take them from builds new ones every night under the same name. We keep the fingerprint and the date of the
ones we tested, and anything else is refused until somebody has looked.

**The picture on every tape is the game itself,** filmed out of the same program with somebody playing. Three of our games start with a throw of dice; for
the film the dice are told what to show, so that it can be made again.

**A phone gets a real controller.** In a game with a stick and buttons the page draws them under the thumbs, with the word for what they do right now.
When everybody tries at once, your own copy keeps the top, the others are a strip of small ones, and the thumbs keep the rest.

**A phone held sideways is all game.** The picture takes the whole height and the thumbs get the dark at both sides, where there is nothing to cover. Done is in
the corner, away from both of them.

**It is sold as control, not as games.** A streamer has more reasons to hand over the screen than a match: a question, a drawing, a sponsor's challenge, a
subscriber who goes first, something they built. So the headline says “control your stream”, the shelf holds activities, and two of them are not games.

**A quiz needs no code.** The questions are typed into the tape, dropped as a text file, or written by an assistant. The right answer goes first, because
that is how people write them down; the quiz shuffles. A mistake is answered with the number of the question it is in.

**Everybody has a finger of their own.** The quiz and the drawing board are pointed at, by several people at once, so each place has its own pointer. What a
streamer writes on the note reaches the program too: the drawing board makes it the thing to draw.

**In the quiz the names stand beside each other and below, never over the clock.** The clock is the one thing everybody looks at.
