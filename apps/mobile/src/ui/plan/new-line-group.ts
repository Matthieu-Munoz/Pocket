// Which group a new line's editor opens on (plan.md § Fields by kind: _Groupe_
// "defaults to the group the editor was opened from"; owner round, Settled
// point 4).
import type { Group } from "@pocket/shared";

/**
 * The group named by `/plan/line/new?group=<id>` when it is active; else
 * (none named, archived, not in the cache yet) the first group by sortOrder.
 */
export function newLineGroup(
  groups: readonly Group[],
  groupId: string | undefined,
): Group | undefined {
  const active = [...groups]
    .filter((g) => g.archivedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return active.find((g) => g.id === groupId) ?? active[0];
}

/** A group header's top, in the scroll content's coordinates. */
export type GroupHeaderTop = { groupId: string; y: number };

/**
 * A group header row's top in the scroll content: the month's view top + the
 * section's y in it. The section is the group's container (P6), which starts
 * with its header row (or its one-line row); the space between groups and
 * above a band's name sits outside it.
 */
export function headerTop(monthTop: number, sectionY: number): number {
  return monthTop + sectionY;
}

/**
 * Plan's ⋮ › _Nouvelle ligne_: the group in view, the first header row on
 * screen, its top at or below the top of the list (`scrollY`, the scroll
 * offset) and above its bottom (`scrollY + viewport`, the list's height; not
 * measured yet: no bottom). None (scrolled past the last header, a group's
 * rows filling the screen, or nothing laid out yet): undefined, so the editor
 * takes the first group.
 */
export function groupInView(
  headers: readonly GroupHeaderTop[],
  scrollY: number,
  viewport = Number.POSITIVE_INFINITY,
): string | undefined {
  let first: GroupHeaderTop | undefined;
  for (const header of headers) {
    const onScreen = header.y >= scrollY && header.y < scrollY + viewport;
    if (onScreen && (!first || header.y < first.y)) first = header;
  }
  return first?.groupId;
}
