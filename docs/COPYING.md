# Copying a computer that somebody is playing on

"Everyone try" stops one computer for a moment and starts up to eight from that instant, with eight people waiting to press a button. Virtax does the
copying. This page is about the 1.7 seconds after it: what is wrong with a computer that has just been copied, how we found out, and what we do. All
numbers are ours, from a machine that is itself a virtual one (eight processors, boxd in Frankfurt).

## 1. Its line leads nowhere

The program in the computer was sending its picture to our server when it was frozen. In the copy that connection is still there, and there is nobody
at the other end. The program cannot tell.

So no computer of ours ever calls anybody. Each one listens on one port, and our server dials in. **A new caller always takes the place of the old one**,
without asking whether the old line still works. A copy is dialled at its new address like any other computer, and the dead line goes the moment
somebody picks up. That is `accept` in `guest/arcade/computer.cpp` and `#dial` in `server/src/screen.ts`.

## 2. Its network is set up four times

Virtax gives a copy a network of its own. We saw it set the copy's address at 0, 0.4, 1.2 and 2.8 seconds after it wakes. A call that comes too
early is lost, and so is whatever is on its way when the address is set again: the line looks open at both ends and says nothing.

- We knock again after 30 milliseconds, then after a little longer each time up to a third of a second, and never wait long for one answer.
- Silence counts as an answer. No hello after 0.4 s and we dial again, waiting twice as long each time: a slow computer would otherwise be hung up on for ever.
- What was lost on the way is sent again after 50 ms and not after 200 and 400 (`TCP_RTO_MIN_US`, new in Linux 6.15). To the person playing, the
  longer wait is a picture that stands still.
- About one copy in a hundred has no network at all. The slowest good one of 640 took 1.95 s, so after 2.5 s without a picture a copy is thrown away
  and made again from the same instant.

## 3. Its memory is not there yet

This one cost us the most, because every number we had looked fine. A copy was "running" after 1.3 seconds and had shown a picture. Then somebody
pressed a button, and nothing happened for a second. We had measured the picture and not the press.

A copy starts with none of its memory. Each piece of 4 KB is fetched when it is first touched: 0.04 ms to read it, 0.12 ms to write to it. One picture
of 1280 x 720 is 900 pieces as red, green and blue, and it used to pass through several copies of itself on its way out. The encoder has planes of its
own, and writes to all of them for its first pictures. While all that was fetched, nothing in the computer moved.

- **Touch less.** The game's picture is turned into the encoder's form once, straight into memory both halves of our program share, and the encoder
  reads it there. The encoder's finest search is off, and with it three more planes; on 17 clips of our games the picture was as good and the stream
  up to a quarter larger.
- **Touch it before anybody comes.** Whoever calls a computer gets three whole pictures, whether anything moves or not. A copy is handed out after the
  third. By then what the next press needs has been used once.

| First press to picture | Before, 32 copies | After, 240 copies |
|---|---|---|
| half the time | 1.07 s | 0.12 s |
| at worst | 1.44 s | 0.53 s |

The whole round takes as long as it did, because the wait was there before. It has only moved to where nobody holds a button.
`server/test/first.live.ts` measures it.

## 4. Its clock has jumped

The copy wakes up later than it went to sleep, as far as it can tell from one moment to the next. Anything that says "too long since the last time"
goes off in every copy at once.

- A game that thinks for more than 2.5 seconds is stopped, or one endless loop would take a room down. The longest gap between two questions is forgiven,
  once. Everything else counts.
- The half that sends the picture watches whether the half that plays is still there. It counts how often it has looked, not how long it has been.

## 5. It is the same in every way, and that is the point

The dice are copied too. A game that asks for a random number gets the same next ones in every copy, so all players start with the same luck as well
as the same picture. What they do differently is what makes the difference.

It also means that **a copy has every secret the original had**. So there are none in it: no stream key, no sign-in, no name of an account. The stream is
put together and sent from outside (see [How it works](HOW-IT-WORKS.md)). And a copy does not take over the rules for its network from the original. It
gets a network with nobody else on it and the way out shut, which is read back before anybody is let in.

## 6. The original has to stand still

If it went on playing, everybody watching would see a moment that nobody will carry on from. So it is paused while the copies run. If nobody is chosen, or
if our server dies in the middle, it goes on from exactly there. Before a winner takes its place it gets the name "next", then the original is
called "old", then the winner takes the room's name. Whenever the power goes, one of the three can be found again.
