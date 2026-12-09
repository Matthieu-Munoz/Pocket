// Which line the editor at `/plan/line/[id]` shows, and its identity. A save,
// an archive or a delete refreshes the cache before the editor leaves
// (`refresh` emits, then resolves): the editor must stay the same mounted
// instance through that, or its leave is lost and it never closes. Pure.
import type { Line } from "@pocket/shared";

/** The editor's React key: the line's id (not its `updatedAt`), or _new_. */
export function lineEditorKey(line: Pick<Line, "id"> | null): string {
  return line ? line.id : "new";
}

/**
 * The cached row for `id`; once it has left the cache (deleted, the editor on
 * its way out), the last row seen for it, so the editor isn't swapped for
 * _not found_ under the user. Never seen: null.
 */
export function editorLine(
  id: string,
  lines: readonly Line[],
  lastSeen: Line | null,
): Line | null {
  return (
    lines.find((l) => l.id === id) ?? (lastSeen?.id === id ? lastSeen : null)
  );
}
