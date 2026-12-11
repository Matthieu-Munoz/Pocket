// _Monter_ / _Descendre_ on a group (plan.md): a group moves among its band's
// groups only (it can't be dragged into another band); the other bands keep
// their order. Pure: Plan's screen sends the patches.
import type { Group, Id, LineKind } from "@pocket/shared";

/** The groups in the owner's order (sortOrder); ties keep their order. */
function ordered(groups: readonly Group[]): Group[] {
  return [...groups].sort((a, b) => a.sortOrder - b.sortOrder);
}

/** The group `by` places away in its band, or null at the band's edge. */
export function bandNeighbour(
  groups: readonly Group[],
  bandOf: ReadonlyMap<string, LineKind>,
  group: Group,
  by: -1 | 1,
): Group | null {
  const band = bandOf.get(group.id);
  if (band === undefined) return null;
  const peers = ordered(groups).filter((g) => bandOf.get(g.id) === band);
  const k = peers.findIndex((g) => g.id === group.id);
  return k < 0 ? null : (peers[k + by] ?? null);
}

/**
 * The sortOrder writes that move `group` past its band neighbour: the two
 * swap their sortOrders, so no other group changes, even when groups of
 * another band sit between them. Two on one sortOrder can't swap it: then
 * the groups are renumbered in their new order. None at the band's edge.
 */
export function groupMovePatches(
  groups: readonly Group[],
  bandOf: ReadonlyMap<string, LineKind>,
  group: Group,
  by: -1 | 1,
): { id: Id; sortOrder: number }[] {
  const other = bandNeighbour(groups, bandOf, group, by);
  if (!other) return [];
  if (other.sortOrder !== group.sortOrder) {
    return [
      { id: group.id as Id, sortOrder: other.sortOrder },
      { id: other.id as Id, sortOrder: group.sortOrder },
    ];
  }
  const order = ordered(groups);
  const i = order.findIndex((g) => g.id === group.id);
  const j = order.findIndex((g) => g.id === other.id);
  order[i] = other;
  order[j] = group;
  return order.flatMap((g, index) =>
    g.sortOrder === index ? [] : [{ id: g.id as Id, sortOrder: index }],
  );
}
