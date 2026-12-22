import merges from "./merges.json";

// CLIP's word splitter: turns typed text into the numbers the model reads. Checked against the official one in the tests.
const START = 49406;
const END = 49407;
const MAX = 77;
const WORDS = /'s|'t|'re|'ve|'m|'ll|'d|\p{L}+|\p{N}|[^\s\p{L}\p{N}]+/gu;

/** Printable stand-ins for the 256 byte values, in the order the model's word list uses. */
function byteChars(): { byByte: string[]; inOrder: string[] } {
  const byByte: string[] = [];
  const inOrder: string[] = [];
  const printable = (b: number) => (b >= 33 && b <= 126) || (b >= 161 && b <= 172) || (b >= 174 && b <= 255);
  for (let b = 0; b < 256; b++) if (printable(b)) inOrder.push((byByte[b] = String.fromCharCode(b)));
  let extra = 256;
  for (let b = 0; b < 256; b++) if (!printable(b)) inOrder.push((byByte[b] = String.fromCharCode(extra++)));
  return { byByte, inOrder };
}

interface Tables {
  byByte: string[];
  ids: Map<string, number>;
  rank: Map<string, number>;
}
let tables: Tables | null = null;

function getTables(): Tables {
  if (tables) return tables;
  const { byByte, inOrder } = byteChars();
  const ids = new Map<string, number>();
  const rank = new Map<string, number>();
  for (const c of inOrder) ids.set(c, ids.size);
  for (const c of inOrder) ids.set(c + "</w>", ids.size);
  let next = ids.size;
  (merges as string[]).forEach((m, i) => {
    rank.set(m, i);
    ids.set(m.replace(" ", ""), next++);
  });
  return (tables = { byByte, ids, rank });
}

function utf8(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

function wordIds(word: string, { byByte, ids, rank }: Tables): number[] {
  let parts = utf8(word).map((b) => byByte[b]);
  parts[parts.length - 1] += "</w>";
  while (parts.length > 1) {
    let best = Infinity;
    let pair = "";
    for (let i = 0; i + 1 < parts.length; i++) {
      const r = rank.get(`${parts[i]} ${parts[i + 1]}`);
      if (r !== undefined && r < best) {
        best = r;
        pair = `${parts[i]} ${parts[i + 1]}`;
      }
    }
    if (best === Infinity) break;
    const joined: string[] = [];
    for (let i = 0; i < parts.length; i++) {
      if (i + 1 < parts.length && `${parts[i]} ${parts[i + 1]}` === pair) joined.push(parts[i] + parts[++i]);
      else joined.push(parts[i]);
    }
    parts = joined;
  }
  return parts.map((p) => ids.get(p)!);
}

export function tokenize(text: string): number[] {
  const t = getTables();
  const words = text.normalize("NFC").toLowerCase().match(WORDS) ?? [];
  const body = words.flatMap((w) => wordIds(w, t)).slice(0, MAX - 2);
  return [START, ...body, END];
}
