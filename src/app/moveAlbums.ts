import type { AlbumPlanItem } from "../core/albums";
import { madeCount, type MadeAlbums, type Moved } from "./madeAlbums";

/** Where a photo is right now. */
export interface Spot extends Moved {
  /** File address, for showing it. It changes when the photo moves. */
  uri: string;
}

export interface FilePhone {
  /** Photos that are gone are left out. */
  spots(ids: string[]): Promise<Spot[]>;
  /** Android's own question if the app may change these photos. */
  askChange(ids: string[]): Promise<boolean>;
  /** Puts the file in another folder of the same storage. Nothing is copied, so a stop halfway cannot lose it. */
  moveTo(id: string, folder: string, name?: string): Promise<void>;
}

/** Android fails on very long lists. */
const AT_ONCE = 500;
/** Android lets apps put photos in these folders only. A photo from elsewhere, such as WhatsApp's, could never go back. */
const CAN_GO_BACK = /^(DCIM|Pictures)\//;

const byId = (spots: Spot[]) => new Map(spots.map((s) => [s.id, s]));
const urisOf = (spots: Spot[]) => Object.fromEntries(spots.map((s) => [s.id, s.uri]));

/** Ids the user allowed the app to change. Stops asking after the first no. */
async function allowed(ids: string[], phone: FilePhone): Promise<string[]> {
  const yes: string[] = [];
  while (yes.length < ids.length) {
    const part = ids.slice(yes.length, yes.length + AT_ONCE);
    if (!(await phone.askChange(part))) break;
    yes.push(...part);
  }
  return yes;
}

export interface MoveResult {
  made: MadeAlbums;
  /** New file addresses of the photos that moved. */
  uris: Record<string, string>;
  /** How many photos are really in their new folder. */
  moved: number;
  /** Photos that have to be copied, because they could not be put back later. */
  mustCopy: AlbumPlanItem[];
}

/** Moves photos into albums. Null when the user said no. `save` gets the old folders before the first photo moves. */
export async function moveAlbums(
  items: AlbumPlanItem[],
  phone: FilePhone,
  save: (made: MadeAlbums) => Promise<void>,
  onProgress: (done: number, total: number) => void,
  before: MadeAlbums = { names: [], copies: [] },
): Promise<MoveResult | null> {
  const jobs = items.flatMap(({ name, photoIds }) => photoIds.map((id) => ({ id, album: name, to: `Pictures/${name}/` })));
  const old = byId(await phone.spots(jobs.map((j) => j.id)));
  const movable = jobs.filter(({ id, to }) => CAN_GO_BACK.test(old.get(id)?.folder ?? "") && old.get(id)!.folder !== to);
  const mustCopy = items
    .map(({ name, photoIds }) => ({ name, photoIds: photoIds.filter((id) => old.has(id) && !CAN_GO_BACK.test(old.get(id)!.folder)) }))
    .filter((item) => item.photoIds.length);

  const yes = new Set(await allowed(movable.map((j) => j.id), phone));
  if (movable.length && !yes.size) return null;
  const going = movable.filter((j) => yes.has(j.id));

  const withMoved = (done: typeof going): MadeAlbums => ({
    names: [...new Set([...before.names, ...done.map((j) => j.album)])],
    copies: before.copies,
    moved: [...(before.moved ?? []), ...done.map(({ id }) => ({ id, folder: old.get(id)!.folder, name: old.get(id)!.name }))],
  });
  if (going.length) await save(withMoved(going));
  let done = 0;
  for (const { id, to } of going) {
    await phone.moveTo(id, to).catch(() => undefined); // It stays where it was. The check below finds that out.
    onProgress(++done, going.length);
  }

  const now = await phone.spots(going.map((j) => j.id));
  const there = byId(now);
  const really = going.filter(({ id, to }) => there.get(id)?.folder === to);
  const made = withMoved(really);
  if (going.length) await save(made);
  return { made, uris: urisOf(now), moved: really.length, mustCopy };
}

/** Undo. `left` are photos that are still in the new folder. */
export async function putBack(moved: Moved[], phone: FilePhone): Promise<{ left: Moved[]; uris: Record<string, string> }> {
  const ids = moved.map((m) => m.id);
  const away = async () => {
    const spots = byId(await phone.spots(ids));
    return { spots, list: moved.filter((m) => spots.has(m.id) && spots.get(m.id)!.folder !== m.folder) };
  };
  const { list } = await away();
  const yes = new Set(list.length ? await allowed(list.map((m) => m.id), phone) : []);
  for (const { id, folder, name } of list) if (yes.has(id)) await phone.moveTo(id, folder, name).catch(() => undefined);
  const after = await away();
  return { left: after.list, uris: urisOf([...after.spots.values()]) };
}

/** Takes back everything the app did for these albums. `left` is what could not be undone, null when all is well. */
export async function undoAlbums(made: MadeAlbums, phone: FilePhone, trashOwn: (ids: string[]) => Promise<number>): Promise<{ left: MadeAlbums | null; uris: Record<string, string> }> {
  const { left, uris } = await putBack(made.moved ?? [], phone);
  const gone = made.copies.length ? await trashOwn(made.copies) : 0;
  const now = { names: made.names, copies: gone ? [] : made.copies, moved: left };
  return { left: madeCount(now) ? now : null, uris };
}
