// Plan's listbox (R32; patterns § List-detail on web): which row the list
// keys move to, and which row takes the selection when the selected one
// leaves the list. Pure.

/** The row ↑ / ↓ / Home / End move to; null for any other key. */
export function nextRowId(
  ids: readonly string[],
  active: string | null,
  key: string,
): string | null {
  if (ids.length === 0) return null;
  const i = active === null ? -1 : ids.indexOf(active);
  switch (key) {
    case "ArrowDown":
      return ids[Math.min(i + 1, ids.length - 1)] ?? null;
    case "ArrowUp":
      return ids[Math.max(i - 1, 0)] ?? null;
    case "Home":
      return ids[0] ?? null;
    case "End":
      return ids[ids.length - 1] ?? null;
    default:
      return null;
  }
}

/** After deleting or archiving `id`: the next row, or the previous one at the end. */
export function neighbourAfterRemoval(
  ids: readonly string[],
  id: string,
): string | null {
  const i = ids.indexOf(id);
  if (i < 0) return null;
  return ids[i + 1] ?? ids[i - 1] ?? null;
}
