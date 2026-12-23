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

/**
 * The rows the list keys reach, in reading order: a collapsed group's rows
 * leave it, but a one-row group always shows its row (no header, no
 * chevron: audit P4), so it stays even when its id is in the collapsed set.
 */
export function focusableRowIds(
  groups: readonly {
    group: { id: string };
    rows: readonly { line: { id: string } }[];
  }[],
  collapsed: ReadonlySet<string>,
): string[] {
  return groups.flatMap(({ group, rows }) =>
    collapsed.has(group.id) && rows.length !== 1
      ? []
      : rows.map((r) => r.line.id),
  );
}

/** A write's row may leave a little after its promise, and a dialog last. */
const LEAVES_MS = 600;

/**
 * Where the focus goes once the row `from` sits in has left (its button was
 * the one pressed): the same button of the next row, or of the one before,
 * else the first control of `[data-rows-home]` around the list, else the
 * open pane's title. Read before the write; called after it, it waits for
 * the row to leave, and does nothing when the focus went elsewhere.
 */
export function focusAfterRow(from?: HTMLElement | null): () => void {
  if (!from) return () => {};
  const row = from.closest<HTMLElement>("[data-row]");
  const at = row ? [...row.querySelectorAll("button, a")].indexOf(from) : -1;
  const near = [row?.nextElementSibling, row?.previousElementSibling].filter(
    (el) => el?.matches("[data-row]:not([inert])"),
  );
  const home = row?.closest("[data-rows-home]");
  const pane = row?.closest("[data-plan-detail]");
  const move = (until: number) => {
    const held = document.activeElement;
    // Still there, or a dialog on its way out still holds the focus.
    if (row?.isConnected || held?.closest("dialog")) {
      if (performance.now() < until) requestAnimationFrame(() => move(until));
      return;
    }
    if (held && held !== document.body) return;
    const next = near.find((el) => el?.isConnected);
    const controls = [...(next?.querySelectorAll("button, a") ?? [])];
    const to =
      controls[at] ??
      controls.at(-1) ??
      [...(home?.querySelectorAll("button, a") ?? [])].find(
        (el) => el.checkVisibility() && !el.closest("[inert]"),
      ) ??
      pane?.querySelector("h2[tabindex]");
    (to as HTMLElement | null | undefined)?.focus({ preventScroll: true });
  };
  return () =>
    void requestAnimationFrame(() => move(performance.now() + LEAVES_MS));
}
