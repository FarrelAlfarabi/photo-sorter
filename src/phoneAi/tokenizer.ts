import table from "./pieces.json";

// SigLIP's word splitter: turns typed text into the numbers the model reads. Checked against the official one in the tests.
// It cuts the text into known pieces so that the total score is highest (SentencePiece, "unigram").
const END = 1; // Also fills up the rest: the model was trained on exactly LENGTH numbers.
const LENGTH = 64;
const SPACE = "▁";
const PUNCTUATION = /[!-/:-@[-`{-~]/g;
/** A letter that is in no piece is written as its bytes, at a price that makes this the last choice. */
const BYTES_PRICE = -10;

interface Pieces {
  ids: Map<string, number>;
  scores: number[];
  longest: number;
  worst: number;
}
let pieces: Pieces | null = null;

function getPieces(): Pieces {
  if (pieces) return pieces;
  const ids = new Map<string, number>();
  let longest = 1;
  table.pieces.forEach((p, i) => {
    if (/^<.+>$|^<\/s>$/.test(p)) return; // Bytes and markers never match typed text.
    ids.set(p, i);
    longest = Math.max(longest, [...p].length);
  });
  return (pieces = { ids, scores: table.scores, longest, worst: Math.min(...table.scores) });
}

function utf8(ch: string): number[] {
  const c = ch.codePointAt(0)!;
  if (c < 0x80) return [c];
  if (c < 0x800) return [0xc0 | (c >> 6), 0x80 | (c & 63)];
  if (c < 0x10000) return [0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)];
  return [0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)];
}
const FIRST_BYTE = table.pieces.indexOf("<0x00>");

function split(text: string): number[] {
  const { ids, scores, longest, worst } = getPieces();
  const chars = [...text];
  const best: { score: number; from: number; ids: number[] }[] = [{ score: 0, from: 0, ids: [] }];
  for (let end = 1; end <= chars.length; end++) {
    const ch = chars[end - 1];
    best[end] = { score: best[end - 1].score + worst + BYTES_PRICE, from: end - 1, ids: utf8(ch).map((b) => FIRST_BYTE + b) };
    for (let from = Math.max(0, end - longest); from < end; from++) {
      const id = ids.get(chars.slice(from, end).join(""));
      if (id === undefined) continue;
      const score = best[from].score + scores[id];
      if (score > best[end].score) best[end] = { score, from, ids: [id] };
    }
  }
  const out: number[][] = [];
  for (let at = chars.length; at > 0; at = best[at].from) out.push(best[at].ids);
  return out.reverse().flat();
}

export function tokenize(text: string): number[] {
  const clean = text.normalize("NFKC").toLowerCase().replace(PUNCTUATION, "").replace(/\s+/g, " ").trim();
  const body = clean ? split(SPACE + clean.replace(/ /g, SPACE)).slice(0, LENGTH - 1) : [];
  return [...body, ...Array<number>(LENGTH - body.length).fill(END)];
}
