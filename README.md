# mdchunk

[![CI](https://github.com/zips/mdchunk/actions/workflows/ci.yml/badge.svg)](https://github.com/zips/mdchunk/actions/workflows/ci.yml)

Split Markdown into retrieval-sized chunks that keep their headings and never cut a code block in half.

Search-and-answer systems (RAG) work on chunks of your documents. Cutting every 1,000 characters is the usual shortcut, and it gives chunks that start mid-sentence, split code samples in two and lose track of which section they came from. mdchunk cuts where the document already has structure. TypeScript, no runtime dependencies.

```console
$ mdchunk docs/guide.md --max 800 --context
{"id":"docs/guide.md#0","source":"docs/guide.md","index":0,"headings":["Guide"],"text":"Guide\n\nIntro paragraph.","chars":23}
{"id":"docs/guide.md#1","source":"docs/guide.md","index":1,"headings":["Guide","Install"],"text":"Guide > Install\n\nRun the installer. ...","chars":212}
```

One JSON object per line, ready to embed and load into a vector store.

## Install

Needs Node.js 22.18 or newer.

```bash
npm install -g github:zips/mdchunk
```

## Use

```bash
mdchunk README.md                      # chunks of up to 1200 characters
mdchunk docs/*.md --max 800            # a different size, several files
mdchunk docs/*.md --context            # start each chunk's text with its heading path
mdchunk docs/*.md --stats              # sizes only, to pick a good --max
```

As a library:

```ts
import { chunk } from "mdchunk";

const chunks = chunk(markdown, { max: 800, context: true });
// [{ index, headings: ["Guide", "Install"], text, chars }, ...]
```

## How it cuts

- A chunk never crosses a heading. Each one records the headings above it, outermost first.
- Paragraphs, lists and tables are kept whole and packed together until the next one would go over the limit.
- A fenced code block is never split, even when it is longer than the limit. `--stats` counts how many chunks went over for that reason.
- A paragraph longer than the limit is cut at sentence ends, and between words only if one sentence is still too long.
- YAML front matter at the top of the file is left out.
- `#` lines inside a code block are code, not headings.

With `--context`, the heading path (`Guide > Install`) is the first line of the chunk's text, so the embedding knows what the passage is about. It is added on top of the limit.

## Limits

- Sizes are in characters, not model tokens. For English text, a token is roughly four characters.
- There is no overlap between chunks. The heading path does that job.
- It reads `#` headings. Underlined headings (`===`, `---`) are treated as plain text.
- A list or table longer than the limit is cut like a long paragraph.

## Develop

```bash
npm install
npm run typecheck
npm test
```

MIT licensed.
