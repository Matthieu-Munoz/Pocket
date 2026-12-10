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
 * Plan's ⋮ › _Nouvelle ligne_: the group in view, the first header at or below
 * the top of the list (`scrollY`, the scroll offset). None (scrolled past the
 * last header, or nothing laid out yet): undefined, so the editor takes the
 * first group.
 */
export function groupInView(
  headers: readonly GroupHeaderTop[],
  scrollY: number,
): string | undefined {
  let first: GroupHeaderTop | undefined;
  for (const header of headers) {
    if (header.y >= scrollY && (!first || header.y < first.y)) first = header;
  }
  return first?.groupId;
}
