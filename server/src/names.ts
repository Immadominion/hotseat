/** What a room is called before anybody has named it. The hyphens keep it clear of every name on Twitch, which cannot have one. */
import { randomInt } from "node:crypto";

const HOW = "bold brave bright calm clever cosy daring eager fancy fast fluffy funny gentle giant golden happy jolly kind lazy loud lucky merry mighty misty noisy plucky proud quick quiet rapid royal silly silver sleepy sneaky snowy sunny swift tiny witty".split(" ");
const WHO = "badger beaver bison camel cat crab crow deer dolphin eagle falcon ferret fox frog gecko goat goose hare heron hippo koala lemur lion llama lynx mole moose newt otter owl panda parrot penguin puffin rabbit raven seal sloth tiger toucan turtle walrus whale wolf yak zebra".split(" ");

export function newName(): { login: string; name: string } {
  const [a, b, n] = [HOW[randomInt(HOW.length)]!, WHO[randomInt(WHO.length)]!, randomInt(10, 1000)];
  const big = (w: string) => w[0]!.toUpperCase() + w.slice(1);
  return { login: `${a}-${b}-${n}`, name: `${big(a)} ${big(b)}` };
}

/** Everything that can stand after our address and mean somebody's room: a name on Twitch, or one of ours. */
const LOGIN = "[a-z0-9_]{1,25}|[a-z]{3,8}-[a-z]{3,8}-\\d{2,3}";
export const ROOM = new RegExp(`^/(${LOGIN})$`, "i");
/** Where a turn in it is paid for, and where an AI agent comes in to play. */
export const PAY = new RegExp(`^/pay/(${LOGIN})$`, "i");
export const VISIT = new RegExp(`^/mcp/(${LOGIN})$`, "i");
/** The same room with nothing around it, for the software people stream with. What stands at the end is known to the streamer alone. */
export const VIEW = new RegExp(`^/(${LOGIN})/view(?:/([\\w-]{16}))?$`, "i");
