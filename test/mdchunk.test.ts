import assert from "node:assert/strict";
import { test } from "node:test";

import { chunk, main } from "../src/mdchunk.ts";

const DOC = `---
title: Guide
---
# Guide

Intro paragraph.

## Install

Run the installer.

\`\`\`bash
# this is a comment, not a heading

npm install thing
\`\`\`

### Windows

Use the .exe file.

## Use

Call it.
`;

test("each chunk stays in one section and carries its headings", () => {
  const chunks = chunk(DOC);
  assert.deepEqual(
    chunks.map((c) => c.headings),
    [["Guide"], ["Guide", "Install"], ["Guide", "Install", "Windows"], ["Guide", "Use"]],
  );
  assert.equal(chunks[0]?.text, "Intro paragraph.");
  assert.deepEqual(chunks.map((c) => c.index), [0, 1, 2, 3]);
});

test("front matter is left out", () => {
  assert.ok(!chunk(DOC).some((c) => c.text.includes("title: Guide")));
});

test("a code block is never split, and its contents are not read as headings", () => {
  const install = chunk(DOC, { max: 30 }).filter((c) => c.headings.at(-1) === "Install");
  const code = install.find((c) => c.text.startsWith("```bash"));
  assert.ok(code);
  assert.ok(code.text.includes("# this is a comment") && code.text.includes("npm install thing") && code.text.endsWith("```"));
  assert.ok(code.chars > 30);
});

test("paragraphs are packed up to the limit", () => {
  const text = ["# T", "aaaa aaaa.", "bbbb bbbb.", "cccc cccc."].join("\n\n");
  assert.deepEqual(chunk(text, { max: 25 }).map((c) => c.text), ["aaaa aaaa.\n\nbbbb bbbb.", "cccc cccc."]);
  assert.equal(chunk(text, { max: 100 }).length, 1);
});

test("a long paragraph is cut at sentence ends, then between words", () => {
  const sentences = chunk("One two three. Four five six. Seven eight nine.", { max: 30 });
  assert.deepEqual(sentences.map((c) => c.text), ["One two three. Four five six.", "Seven eight nine."]);
  const words = chunk("alpha beta gamma delta epsilon", { max: 12 });
  assert.deepEqual(words.map((c) => c.text), ["alpha beta", "gamma delta", "epsilon"]);
  assert.ok(words.every((c) => c.chars <= 12));
});

test("context puts the heading path on the first line", () => {
  const chunks = chunk(DOC, { context: true });
  assert.equal(chunks[2]?.text, "Guide > Install > Windows\n\nUse the .exe file.");
  assert.equal(chunks[2]?.chars, chunks[2]?.text.length);
});

test("a heading at the same or a higher level replaces the ones below it", () => {
  const chunks = chunk("# A\n\n### Deep\n\nx\n\n## B\n\ny\n\n# C\n\nz");
  assert.deepEqual(chunks.map((c) => c.headings), [["A", "Deep"], ["A", "B"], ["C"]]);
});

test("text before any heading, tilde fences, closing hashes and Windows line endings", () => {
  const chunks = chunk("Loose text.\r\n\r\n## Title ##\r\n\r\n~~~\r\n```\r\nstill code\r\n~~~\r\n");
  assert.deepEqual(chunks[0], { index: 0, headings: [], text: "Loose text.", chars: 11 });
  assert.deepEqual(chunks[1]?.headings, ["Title"]);
  assert.equal(chunks[1]?.text, "~~~\n```\nstill code\n~~~");
});

test("an empty document gives no chunks and a bad limit is refused", () => {
  assert.deepEqual(chunk(""), []);
  assert.deepEqual(chunk("# Only a heading"), []);
  assert.throws(() => chunk("x", { max: 0 }), RangeError);
});

test("the command prints one JSON object per chunk", () => {
  const lines: string[] = [];
  const code = main(["guide.md", "--max", "500", "--context"], () => DOC, (l) => lines.push(l));
  assert.equal(code, 0);
  assert.equal(lines.length, 4);
  const first = JSON.parse(lines[0] ?? "{}");
  assert.deepEqual(first, { id: "guide.md#0", source: "guide.md", index: 0, headings: ["Guide"], text: "Guide\n\nIntro paragraph.", chars: 23 });
});

test("the command reports stats, bad arguments and unreadable files", () => {
  const lines: string[] = [];
  const write = (l: string): void => void lines.push(l);
  assert.equal(main(["guide.md", "--stats", "--max", "30"], () => DOC, write), 0);
  assert.match(lines[0] ?? "", /^guide\.md: 5 chunks, average \d+ characters, largest \d+, 1 over the limit$/);
  assert.equal(main([], () => DOC, write), 2);
  assert.equal(main(["a.md", "--max", "zero"], () => DOC, write), 2);
  assert.equal(main(["a.md", "--nope"], () => DOC, write), 2);
  assert.equal(main(["missing.md"], () => { throw new Error("no such file"); }, write), 2);
  assert.match(lines.at(-1) ?? "", /cannot read missing\.md: no such file/);
});
