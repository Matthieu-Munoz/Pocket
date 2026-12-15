// _Réorganiser les groupes_ (plan.md § Groups): the owner's order of a
// band's groups. A group moves among its band's groups only, and its order
// is the groups' `sortOrder`, written with the command the web sends too
// (`group.patch`, its `group-moves.ts`). Pure: the screen draws the rows and
// sends the writes; what the drag reads runs on the UI thread.
import {
  type Group,
  type Id,
  type LineKind,
  type PlanContext,
  planBands,
} from "@pocket/shared";

/** A band with the groups the owner can order, in their order. */
export type GroupBand = { kind: LineKind; groups: Group[] };

/**
 * Every active group under its band (`planBands`: its lines' kind, the same
 * every month), in the owner's order; a band with none is left out. Not a
 * month's view: that one leaves out a group with nothing due in it, which
 * still has its place to change.
 */
export function groupBands({
  groups,
  lines,
}: Pick<PlanContext, "groups" | "lines">): GroupBand[] {
  const active = groups.filter((g) => g.archivedAt === null);
  const byId = new Map(active.map((g) => [g.id, g]));
  return planBands({ groups: active, lines, planned: [] }).map((band) => ({
    kind: band.kind,
    groups: band.groupIds.flatMap((id) => byId.get(id) ?? []),
  }));
}

/** Whether a group has another one in its band to change places with; any of them without an id. */
export function movable(bands: readonly GroupBand[], groupId?: Id): boolean {
  return bands.some(
    ({ groups }) =>
      groups.length > 1 &&
      (groupId === undefined || groups.some((g) => g.id === groupId)),
  );
}

/** The list with the item at `from` put at `to`. */
export function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(to, 0, item);
  return next;
}

/**
 * The sortOrder writes that give a band's groups the order `ids`: they share
 * their own sortOrders again, so no group of another band changes. Two on
 * one sortOrder can't share it: then every group is numbered again, the
 * band's in their new order.
 */
export function groupOrderWrites(
  groups: readonly Group[],
  ids: readonly Id[],
): { id: Id; sortOrder: number }[] {
  const ordered = [...groups].sort((a, b) => a.sortOrder - b.sortOrder);
  const inBand = new Set<string>(ids);
  const slots = ordered.filter((g) => inBand.has(g.id)).map((g) => g.sortOrder);
  const now = new Map<string, number>(groups.map((g) => [g.id, g.sortOrder]));
  const target: { id: Id; sortOrder: number }[] = [];
  if (new Set(slots).size === slots.length) {
    ids.forEach((id, i) => {
      target.push({ id, sortOrder: slots[i] ?? i });
    });
  } else {
    const next = [...ids];
    ordered.forEach((g, i) => {
      const id = inBand.has(g.id) ? (next.shift() ?? g.id) : g.id;
      target.push({ id: id as Id, sortOrder: i });
    });
  }
  return target.filter((t) => now.get(t.id) !== t.sortOrder);
}

/**
 * Where the row `from` is, dragged `dy` from its place: it takes a
 * neighbour's once past that neighbour's middle. Rows may differ in height
 * (a name on two lines at large text).
 */
export function dropIndex(
  heights: readonly number[],
  from: number,
  dy: number,
): number {
  "worklet";
  const step = dy < 0 ? -1 : 1;
  let left = Math.abs(dy);
  let at = from;
  for (let i = from + step; i >= 0 && i < heights.length; i += step) {
    const height = heights[i] ?? 0;
    if (left <= height / 2) break;
    left -= height;
    at = i;
  }
  return at;
}

/** How far row `i` sits from its place while the row `from` is at `to`. */
export function rowShift(
  heights: readonly number[],
  i: number,
  from: number,
  to: number,
): number {
  "worklet";
  if (i === from) {
    let sum = 0;
    for (let j = from; j < to; j++) sum += heights[j + 1] ?? 0;
    for (let j = from; j > to; j--) sum -= heights[j - 1] ?? 0;
    return sum;
  }
  const own = heights[from] ?? 0;
  if (i > from && i <= to) return -own;
  if (i < from && i >= to) return own;
  return 0;
}
