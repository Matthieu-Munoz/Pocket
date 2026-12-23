// _Monter_ and _Descendre_ on an account, a pot or a loan. A row changes
// places with the one drawn beside it, among its own section's rows only:
// everyday accounts, savings accounts, loans, or one account's pots.
import type { Id } from "../../domain/primitives";

type Ordered = { id: Id; sortOrder: number };

/** The order one step up and one step down gives; null where the row is
 * already at that end, so neither item is offered for nothing. */
export function stepOrders(
  ids: readonly Id[],
  id: Id,
): { up: Id[] | null; down: Id[] | null } {
  const at = ids.indexOf(id);
  const swap = (to: number) => {
    const other = ids[to];
    if (at < 0 || other === undefined) return null;
    const next = [...ids];
    next[at] = other;
    next[to] = id;
    return next;
  };
  return { up: swap(at - 1), down: swap(at + 1) };
}

/** The `sortOrder` writes that draw `ids` in this order. They share their own
 * places again, so nothing else moves. Two on one place can't share it: then
 * every stored row is numbered again. `rows` come in their list order. */
export function orderWrites(
  rows: readonly Ordered[],
  ids: readonly Id[],
): Ordered[] {
  const moved = new Set<Id>(ids);
  const slots = rows.filter((r) => moved.has(r.id)).map((r) => r.sortOrder);
  const next = [...ids];
  const target =
    new Set(slots).size === slots.length
      ? ids.map((id, i) => ({ id, sortOrder: slots[i] ?? i }))
      : rows.map((r, i) => ({
          id: moved.has(r.id) ? (next.shift() ?? r.id) : r.id,
          sortOrder: i,
        }));
  const now = new Map(rows.map((r) => [r.id, r.sortOrder]));
  return target.filter((t) => now.get(t.id) !== t.sortOrder);
}
