import assert from "node:assert/strict";
import { test } from "node:test";
import { handTo, shortName } from "../src/wire.ts";

test("the colour comes first, as it always did, and the name after it", () => {
  const b = handTo("#ffa800", true, "Zoë");
  assert.equal(b.readUInt32LE(0), 0xffa800);
  assert.equal(b.subarray(4).toString(), "Zoë");
});

test("once nobody has it, whose it was last still goes along: what they set going may still win", () => {
  const b = handTo("#ffa800", false, "Zoë");
  assert.equal(b.readUInt32LE(0), 0x80ffa800);
  assert.equal(b.subarray(4).toString(), "Zoë");
  assert.equal(handTo("#ffa800", false).length, 4);
});

test("a name is cut between characters: at 25 of them, and at 100 bytes", () => {
  assert.equal(shortName("a".repeat(40)), "a".repeat(25));
  assert.equal(shortName("さ".repeat(40)), "さ".repeat(25));
  assert.equal(shortName("😀".repeat(40)), "😀".repeat(25));
  // A letter with its marks is one character. It is kept whole or not at all.
  const marked = "q\u0301\u0302\u0303";
  assert.equal(shortName(marked.repeat(40)), marked.repeat(14));
  assert.equal(handTo("#000000", true, marked.repeat(500)).length, 4 + 14 * 7);
});

test("nothing but letters to look at gets in", () => {
  assert.equal(shortName("  Zo\u0000e\u001b[31m\u202e \n\t x\u200b "), "Zoe[31m x");
  assert.equal(shortName("\ud800"), "");
  assert.equal(shortName("%s%n%x"), "%s%n%x");
  assert.equal(shortName(""), "");
});
