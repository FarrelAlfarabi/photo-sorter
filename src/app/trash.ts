/** Android fails on very long lists, so more photos than this are asked for in parts. */
const AT_ONCE = 500;

/** Moves photos to the phone's trash. `ask` shows Android's own question. Returns the photos that really went. */
export async function moveToTrash(ids: string[], ask: (part: string[]) => Promise<boolean>): Promise<string[]> {
  const gone: string[] = [];
  while (gone.length < ids.length) {
    const part = ids.slice(gone.length, gone.length + AT_ONCE);
    if (!(await ask(part))) break;
    gone.push(...part);
  }
  return gone;
}
