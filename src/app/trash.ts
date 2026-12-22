/** Android fails on very long lists, so more photos than this are asked for in parts. */
const AT_ONCE = 500;

/**
 * Moves photos to the phone's trash. `ask` shows Android's own question.
 * Returns the photos that really went: after a yes it looks which ones are `stillThere`.
 */
export async function moveToTrash(ids: string[], ask: (part: string[]) => Promise<boolean>, stillThere: (ids: string[]) => Promise<ReadonlySet<string>>): Promise<string[]> {
  const asked: string[] = [];
  while (asked.length < ids.length) {
    const part = ids.slice(asked.length, asked.length + AT_ONCE);
    if (!(await ask(part))) break;
    asked.push(...part);
  }
  const left = await stillThere(asked);
  return asked.filter((id) => !left.has(id));
}
