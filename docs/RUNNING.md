# Running it

You need an x86-64 machine with Ubuntu 24.04, `/dev/kvm` and sudo. Eight processors and 32 GB hold the numbers in
[`CHECKS.md`](../CHECKS.md).

```bash
ops/virtax.sh      # puts Virtax on this machine; skip it if you have one
ops/install.sh     # builds everything, makes the disks, starts the service
```

If you have a Virtax already, the first `ops/install.sh` only writes `~/hotseat.env`: put its address and a key in there and run it again.
The page is then on port 8080. After a change to the page, the mixer or the server, `ops/install.sh again` is enough. After one in `guest/` or `games/`,
run `ops/golden.sh` first: it builds the program inside a plain Debian and makes the disk every computer starts from.

## When the machine has been switched off

A rented machine can come back with a newer kernel, and then Virtax cannot start: `modprobe: Module virtax_host not found`. Run `ops/virtax.sh` again, it
builds the module for the new one, and then `sudo systemctl restart virtax-worker`. Putting the machine to sleep instead of switching it off avoids this.

After a new disk (`ops/golden.sh`) and `ops/install.sh again`, the computer on the front page is a new one too. Rooms keep the computer they have until
they start over or change the game.

## Twitch

An app at Twitch is optional. Without it everybody can start a room, show it with the OBS link, and go live from the page to X, YouTube, Kick or Twitch
with a stream key. With it, streamers can also sign in with Twitch and take channel points for a turn.

To switch it on, register an app at [dev.twitch.tv/console](https://dev.twitch.tv/console/apps) with the redirect address
`<your address>/twitch/back`, then set `HOTSEAT_ADDRESS`, `TWITCH_ID` and `TWITCH_SECRET` in `~/hotseat.env`. Twitch only talks to `https`
addresses.

Until you set `HOTSEAT_ON_AIR=yes`, streams go to Twitch in its test mode, which nobody can see.

## Paid turns

Off until `HOTSEAT_PAY=yes`. Then a streamer can set a price, and the player's wallet pays the streamer's in USDC on Base. `HOTSEAT_PAY_NET=base-sepolia` is
the same with test dollars. `HOTSEAT_PAY_TO` is the facilitator, the service that checks a payment and moves it; whoever runs it sees every payment, and may
want a fee or a limit of its own, so read its terms before you switch this on.

## The games

`ops/install.sh` fetches them the first time. `ops/cores.txt` holds the fingerprint of every emulator. The project we take them from replaces its files every
night, so on a new machine this may say that one is not what it was. Copy `guest/arcade/.got` from a machine that has them, or look at the new one,
try the games, and accept it with `HOTSEAT_NEW_CORES=yes sh ops/games.sh fetch`.

Set `HOTSEAT_CONTACT` to an address where somebody can say that a game should not be there. The pages on terms and credits then name it.

## Behind a proxy of your own

Set `HOTSEAT_PROXIES=1`, or every visitor looks like the same person and only 24 can come in. If it runs on the same machine, set
`HOTSEAT_LISTEN=127.0.0.1` too, so that nobody gets past it.

## Every other setting

They are in [`server/src/config.ts`](../server/src/config.ts), each with what it means. The product's name is the first of them.

## Trying it without Twitch

`server/test/twitch.ts` stands in for Twitch: the same calls, the same signatures, and it takes the stream. Start it, point the server at it
(the variables are at the top of that file), and run a streamer's whole evening against real computers:

```bash
cd server
npm test                      # turns, payments, signatures, copies that start dead: no computers needed
node test/room.live.ts        # sign in, go live, pay twice, forge, copy, lose Twitch, come back
node test/rounds.live.ts      # Everyone try, twenty times in a row
node test/walk.live.ts        # one visitor, from opening the page to the end of the turn
```
