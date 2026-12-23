import type { MadeAlbums } from "./madeAlbums";

/** Copies photos into albums, on top of the ones made `before`. `onCopy` gets everything made so far, after each photo. A photo that cannot be copied does not stop the rest. */
export async function copyAlbums(
  items: { name: string; photoIds: string[] }[],
  copy: (id: string, album: string) => Promise<{ id: string; albumId: string }>,
  onCopy: (made: MadeAlbums, albumId: string) => Promise<void>,
  onProgress: (done: number, total: number) => void,
  before: MadeAlbums = { names: [], copies: [] },
): Promise<MadeAlbums> {
  const total = items.reduce((sum, i) => sum + i.photoIds.length, 0);
  const made: MadeAlbums = { ...before, names: [...before.names], copies: [...before.copies] };
  let done = 0;
  for (const { name, photoIds } of items) {
    for (const id of photoIds) {
      const out = await copy(id, name).catch(() => null); // The user hears how many photos are really there.
      if (out) {
        if (!made.names.includes(name)) made.names.push(name);
        made.copies.push(out.id);
        await onCopy(made, out.albumId);
      }
      onProgress(++done, total);
    }
  }
  return made;
}
