/** What the models made of one photo. */
export interface Seen {
  /** Length 1. */
  vector: Float32Array;
  /** How much of the photo its biggest person covers. Missing when nobody asked for people yet. */
  share?: number;
}

/** Keeps what the models saw, so a photo is not read again after the app was closed. Never leaves the phone. */
export interface SeenStore {
  load(): Promise<Map<string, Seen>>;
  /** `key` must change when the photo does. */
  add(key: string, seen: Seen): Promise<void>;
}

/** One private file of the app. See modules/phone-ai. */
export interface SeenFile {
  readSeen(): Promise<Uint8Array>;
  addSeen(bytes: Uint8Array): Promise<void>;
  clearSeen(): Promise<void>;
}

/** Room for about 9,000 photos. After that it starts over. */
const MAX_BYTES = 30_000_000;
const MARK = 0x53454e31;
/** Mark, length of the key, count of numbers, share (not a number when missing). */
const HEAD = 4 + 2 + 2 + 8;

export function createSeenStore(file: SeenFile, maxBytes = MAX_BYTES): SeenStore {
  return {
    async load() {
      const bytes = await file.readSeen();
      const all = bytes.length > maxBytes ? null : unpack(bytes);
      if (all) return all;
      await file.clearSeen();
      return new Map();
    },
    add: (key, seen) => file.addSeen(pack(key, seen)),
  };
}

function pack(key: string, { vector, share }: Seen): Uint8Array {
  const name = encodeURIComponent(key); // plain letters only, so one byte each
  const out = new Uint8Array(HEAD + name.length + vector.byteLength);
  const head = new DataView(out.buffer);
  head.setUint32(0, MARK);
  head.setUint16(4, name.length);
  head.setUint16(6, vector.length);
  head.setFloat64(8, share ?? NaN);
  for (let i = 0; i < name.length; i++) out[HEAD + i] = name.charCodeAt(i);
  out.set(new Uint8Array(vector.buffer, vector.byteOffset, vector.byteLength), HEAD + name.length);
  return out;
}

/** Null when the file is not complete. */
function unpack(bytes: Uint8Array): Map<string, Seen> | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const all = new Map<string, Seen>();
  let at = 0;
  while (at < bytes.length) {
    if (at + HEAD > bytes.length || view.getUint32(at) !== MARK) return null;
    const nameEnd = at + HEAD + view.getUint16(at + 4);
    const end = nameEnd + 4 * view.getUint16(at + 6);
    if (end > bytes.length) return null;
    let name = "";
    for (let i = at + HEAD; i < nameEnd; i++) name += String.fromCharCode(bytes[i]);
    const share = view.getFloat64(at + 8);
    const vector = new Float32Array(bytes.slice(nameEnd, end).buffer);
    all.set(decodeURIComponent(name), Number.isNaN(share) ? { vector } : { vector, share });
    at = end;
  }
  return all;
}
