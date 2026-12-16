/**
 * mdchunk: split Markdown into retrieval-sized chunks.
 *
 * Each chunk stays inside one section, carries the headings above it, and
 * never cuts a fenced code block in half. No runtime dependencies.
 */

export interface Chunk {
  /** Position in the document, starting at 0. */
  index: number;
  /** The headings above this chunk, outermost first. */
  headings: string[];
  text: string;
  chars: number;
}

export interface Options {
  /** Target size of a chunk in characters. Default 1200. */
  max?: number;
  /** Put the heading path on the first line of each chunk's text. */
  context?: boolean;
}

interface Block {
  kind: "heading" | "code" | "text";
  text: string;
  level: number;
}

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const HEADING = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;

/** Break a document into headings, fenced code blocks and everything else. */
function blocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  let start = 0;
  // Front matter is metadata about the file, not content to retrieve.
  if (lines[0] === "---") {
    const end = lines.indexOf("---", 1);
    if (end > 0) start = end + 1;
  }
  const out: Block[] = [];
  let open: string[] = [];
  const flush = (): void => {
    if (open.length) out.push({ kind: "text", text: open.join("\n"), level: 0 });
    open = [];
  };
  for (let i = start; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const fence = FENCE.exec(line);
    if (fence) {
      flush();
      const marker = fence[1] ?? "```";
      const body = [line];
      for (i++; i < lines.length; i++) {
        const inner = lines[i] ?? "";
        body.push(inner);
        const close = FENCE.exec(inner);
        if (close && inner.trim() === close[1] && close[1]?.[0] === marker[0] && close[1].length >= marker.length) break;
      }
      out.push({ kind: "code", text: body.join("\n"), level: 0 });
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      flush();
      out.push({ kind: "heading", text: heading[2] ?? "", level: (heading[1] ?? "#").length });
    } else if (line.trim() === "") {
      flush();
    } else {
      open.push(line);
    }
  }
  flush();
  return out;
}

/** Cut text that is too long for one chunk: at sentence ends first, then between words. */
function splitLong(text: string, max: number): string[] {
  const pack = (pieces: string[], joiner: string): string[] => {
    const out: string[] = [];
    let current = "";
    for (const piece of pieces) {
      if (current && current.length + joiner.length + piece.length > max) {
        out.push(current);
        current = piece;
      } else {
        current = current ? current + joiner + piece : piece;
      }
    }
    if (current) out.push(current);
    return out;
  };
  const sentences = text.split(/(?<=[.!?])\s+/);
  return pack(sentences, " ").flatMap((part) => (part.length > max ? pack(part.split(/\s+/), " ") : [part]));
}

export function chunk(markdown: string, options: Options = {}): Chunk[] {
  const max = options.max ?? 1200;
  if (!Number.isInteger(max) || max < 1) throw new RangeError("max must be a whole number above 0");
  const chunks: Chunk[] = [];
  const path: { level: number; text: string }[] = [];
  let pending: string[] = [];
  let size = 0;

  const emit = (): void => {
    if (!pending.length) return;
    const headings = path.map((h) => h.text);
    const body = pending.join("\n\n");
    const text = options.context && headings.length ? `${headings.join(" > ")}\n\n${body}` : body;
    chunks.push({ index: chunks.length, headings, text, chars: text.length });
    pending = [];
    size = 0;
  };

  for (const block of blocks(markdown)) {
    if (block.kind === "heading") {
      emit();
      while (path.length && (path.at(-1)?.level ?? 0) >= block.level) path.pop();
      path.push({ level: block.level, text: block.text });
      continue;
    }
    // Code is kept whole even when it is over the limit: half a code block is useless.
    const pieces = block.kind === "text" && block.text.length > max ? splitLong(block.text, max) : [block.text];
    for (const piece of pieces) {
      if (pending.length && size + 2 + piece.length > max) emit();
      pending.push(piece);
      size += (pending.length > 1 ? 2 : 0) + piece.length;
    }
  }
  emit();
  return chunks;
}

const USAGE = "usage: mdchunk <file.md>... [--max CHARS] [--context] [--stats]";

/** The command-line program. Returns the exit code. */
export function main(argv: string[], read: (path: string) => string, write: (line: string) => void = console.log): number {
  let max = 1200;
  const files: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? "";
    if (arg === "--max") max = Number(argv[++i]);
    else if (!arg.startsWith("--")) files.push(arg);
    else if (!["--context", "--stats", "--help"].includes(arg)) {
      write(`mdchunk: unknown option ${arg}\n${USAGE}`);
      return 2;
    }
  }
  if (!files.length || argv.includes("--help") || !Number.isInteger(max) || max < 1) {
    write(USAGE);
    return 2;
  }
  for (const file of files) {
    let text: string;
    try {
      text = read(file);
    } catch (error) {
      write(`mdchunk: cannot read ${file}: ${error instanceof Error ? error.message : String(error)}`);
      return 2;
    }
    const chunks = chunk(text, { max, context: argv.includes("--context") });
    if (argv.includes("--stats")) {
      const sizes = chunks.map((c) => c.chars);
      const total = sizes.reduce((a, b) => a + b, 0);
      const average = chunks.length ? Math.round(total / chunks.length) : 0;
      write(`${file}: ${chunks.length} chunks, average ${average} characters, largest ${Math.max(0, ...sizes)}, ${sizes.filter((s) => s > max).length} over the limit`);
    } else {
      for (const c of chunks) write(JSON.stringify({ id: `${file}#${c.index}`, source: file, ...c }));
    }
  }
  return 0;
}
