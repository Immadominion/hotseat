/** Questions of somebody's own. They write them as plain text, or an assistant sends them, and what comes out is Custard Quiz with
 *  their questions in it: a game in one file, like any other that people bring. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { No } from "./twitch.ts";

/** The question, then the right answer, then the wrong ones. */
export type Ask = string[];
export const ASKS_MAX = 30;
const LONG = { ask: 140, answer: 48 };
const HOW = "Write a question on one line, the right answer under it, then up to three wrong ones. Leave an empty line before the next question.";
const plain = (s: string) => s.normalize("NFC").replace(/\s+/gu, " ").replace(/\p{C}/gu, "").trim();

/** Are these questions that can be asked? Answers them tidied up, or says which one is wrong and why. */
export function tidy(all: Ask[]): Ask[] {
  if (!all.length) throw new No(400, `There is no question in it. ${HOW}`);
  if (all.length > ASKS_MAX) throw new No(400, `That is ${all.length} questions, and ${ASKS_MAX} is the most.`);
  return all.map((q, i) => {
    const [ask = "", ...answers] = q.map(plain);
    const bad = (why: string) => new No(400, `Question ${i + 1}${ask ? `, "${ask.slice(0, 40)}",` : ""} ${why}`);
    if (!ask || answers.length < 2 || answers.some((a) => !a)) throw bad(`needs a right answer and at least one wrong one. ${HOW}`);
    if (answers.length > 4) throw bad("has more than four answers. Four is the most.");
    if (new Set(answers.map((a) => a.toLowerCase())).size < answers.length) throw bad("has the same answer twice.");
    if ([...ask].length > LONG.ask) throw bad(`is too long. ${LONG.ask} letters is the most.`);
    const long = answers.find((a) => [...a].length > LONG.answer);
    if (long) throw bad(`has an answer that is too long. ${LONG.answer} letters is the most.`);
    return [ask, ...answers];
  });
}

/** What somebody wrote down. A line that stands alone on top is what the quiz is called. The first answer is the right one,
 *  unless another has a star in front of it. */
export function read(text: string): { name?: string; asks: Ask[] } {
  const blocks = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split(/\n[ \t]*\n/).map((b) => b.split("\n").map((l) => l.trim()).filter(Boolean)).filter((b) => b.length);
  const name = blocks.length > 1 && blocks[0]!.length === 1 ? plain(blocks.shift()![0]!.replace(/^#+\s*/, "")) : undefined;
  const asks = blocks.map(([ask, ...rest]) => {
    const star = rest.findIndex((a) => /^\*/.test(a));
    const answers = rest.map((a) => a.replace(/^\*\s*/, "").replace(/^(?:[-\u2022]|[a-dA-D1-4][.)])\s+/, "").replace(/^\*\s*/, ""));
    if (star > 0) answers.unshift(...answers.splice(star, 1));
    return [ask!.replace(/^\d{1,2}[.)]\s+/, ""), ...answers];
  });
  return { ...(name ? { name } : {}), asks: tidy(asks) };
}

let game = "";
/** The quiz with these questions, as the one file it is played from. */
export function quiz(name: string, asks: Ask[]): Buffer {
  game ||= readFileSync(join(import.meta.dirname, "../../games/quiz/game.js"), "utf8");
  const said = plain(name).replace(/[*@]/g, "");
  // As data, and nothing in it can end the line or the script it stands in.
  const data = JSON.stringify({ name: said, questions: tidy(asks) }).replace(/[<*\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
  // The questions go in first: whoever writes the name must not decide where they stand. What is looked for the second time is above them.
  return Buffer.from(game.replace('"use strict";', () => `"use strict"; globalThis.QUIZ = ${data};`).replace(/@name .*/, () => `@name ${said}`));
}
