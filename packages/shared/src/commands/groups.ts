// Groups (the service `groups.ts`), on the local state. A group can be
// deleted only when no live line points at it, archived ones included.
// Archiving a group archives its active lines with it, all at one time, so
// unarchiving brings back exactly those lines.
import { CONFLICT_MESSAGES } from "../api/errors";
import type { Group } from "../domain/groups";
import type { Line, LineKind } from "../domain/lines";
import type { Id } from "../domain/primitives";
import type { LocalState } from "../local/types";
import {
  conflict,
  created,
  done,
  nextSortOrder,
  notFound,
  type Refusal,
} from "../views/support";
import { surprisesLineRefusal } from "./lines";
import type {
  CommandContext,
  CommandHandlers,
  CommandOutcome,
  Ok,
  RecordWrite,
} from "./types";

const groupWrite = (row: Group): RecordWrite => ({
  kind: "group",
  id: row.id,
  data: row,
});
const lineWrite = (row: Line): RecordWrite => ({
  kind: "line",
  id: row.id,
  data: row,
});

export const groupCommands: CommandHandlers<
  | "group.create"
  | "group.patch"
  | "group.archive"
  | "group.unarchive"
  | "group.delete"
> = {
  "group.create": (state, { body }, ctx) => {
    if (body.id) {
      const stored = state.get("group", body.id);
      if (stored) return done([], stored);
    }
    const row: Group = {
      ...body,
      id: body.id ?? ctx.newId(),
      sortOrder: body.sortOrder ?? nextSortOrder(state.all("group")),
      archivedAt: null,
      ...created(ctx),
    };
    return done([groupWrite(row)], row);
  },

  "group.patch": (state, { id, body: patch }, ctx) => {
    const current = state.get("group", id);
    if (!current) return notFound();
    if (Object.keys(patch).length === 0) return done([], current);
    const row: Group = { ...current, ...patch, updatedAt: ctx.now };
    return done([groupWrite(row)], row);
  },

  /** 404 when unknown; 409 _Ce groupe a encore des lignes_ while any live line points at it (FK RESTRICT). */
  "group.delete": (state, { id }) => {
    if (!state.get("group", id)) return notFound();
    if (state.all("line").some((l) => l.groupId === id)) {
      return conflict(CONFLICT_MESSAGES.groupHasLines);
    }
    return done<Ok>([{ kind: "group", id, data: null }], { ok: true });
  },

  /**
   * The group and its active lines, at one time. Archiving an archived group
   * leaves the group as it is and archives any line made active since at the
   * current time (never backdated); with none, it writes nothing.
   */
  "group.archive": (state, { id }, ctx) => {
    const current = state.get("group", id);
    if (!current) return notFound();
    const lines = state
      .all("line")
      .filter((l) => l.groupId === id && l.archivedAt === null)
      .map((l) => lineWrite({ ...l, archivedAt: ctx.now, updatedAt: ctx.now }));
    if (current.archivedAt !== null) return done(lines, current);
    const row: Group = { ...current, archivedAt: ctx.now, updatedAt: ctx.now };
    return done([groupWrite(row), ...lines], row);
  },

  /**
   * The group and the lines archived with it or after it; lines archived before stay archived.
   * With `only`, that line alone: the others stay in _Lignes archivées_.
   */
  "group.unarchive": (state, { id, only }, ctx) => {
    const current = state.get("group", id);
    if (!current) return notFound();
    if (only !== undefined) {
      const line = state.get("line", only);
      if (line?.groupId !== id) return notFound();
      const back: Line = { ...line, archivedAt: null, updatedAt: ctx.now };
      const refused = surprisesLineRefusal(state, back);
      if (refused) return refused;
      const group: Group = { ...current, archivedAt: null, updatedAt: ctx.now };
      return done(
        [
          ...(line.archivedAt === null ? [] : [lineWrite(back)]),
          ...(current.archivedAt === null ? [] : [groupWrite(group)]),
        ],
        current.archivedAt === null ? current : group,
      );
    }
    const since = current.archivedAt;
    if (since === null) return done([], current);
    const lines = state
      .all("line")
      .filter(
        (l) =>
          l.groupId === id && l.archivedAt !== null && l.archivedAt >= since,
      )
      .map((l) => lineWrite({ ...l, archivedAt: null, updatedAt: ctx.now }));
    const row: Group = { ...current, archivedAt: null, updatedAt: ctx.now };
    return done([...lines, groupWrite(row)], row);
  },
};

// ---- the audit round's group move ----

/**
 * The kind a group is banded by on Plan (`ui/plan-bands.ts`): its first
 * active line's in line order, skipping bills paid from a pot; a group of
 * only those keeps its first line's kind; an empty group is spending.
 */
function bandOf(groupId: Id, lines: readonly Line[]): LineKind {
  const active = lines
    .filter((l) => l.groupId === groupId && l.archivedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const first =
    active.find((l) => !(l.kind === "bill" && l.paidFromPotId !== null)) ??
    active[0];
  return first?.kind ?? "spending";
}

/**
 * _Monter_ / _Descendre_ on a group (plan.md; the web's `groupMovePatches`):
 * the group swaps its sortOrder with its band neighbour's, so no other group
 * changes; two on one sortOrder are renumbered in their new order. Both
 * groups are written by one command, so a merge never keeps half a move.
 * Nothing at the band's edge.
 *
 * Wired as `group.move { id, by }` once the Command union has it (contract
 * change requested); until then the screens send `group.patch` per group.
 */
export function moveGroup(
  state: LocalState,
  id: Id,
  by: -1 | 1,
  ctx: CommandContext,
): CommandOutcome<Group[]> | Refusal {
  const group = state.get("group", id);
  if (!group) return notFound();
  const lines = state.all("line");
  const groups = state
    .all("group")
    .filter((g) => g.archivedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const band = bandOf(group.id, lines);
  const peers = groups.filter((g) => bandOf(g.id, lines) === band);
  const k = peers.findIndex((g) => g.id === id);
  const other = k < 0 ? undefined : peers[k + by];
  if (!other) return done([], []);
  let patches: { id: Id; sortOrder: number }[];
  if (other.sortOrder !== group.sortOrder) {
    patches = [
      { id: group.id, sortOrder: other.sortOrder },
      { id: other.id, sortOrder: group.sortOrder },
    ];
  } else {
    const order = [...groups];
    const i = order.findIndex((g) => g.id === group.id);
    const j = order.findIndex((g) => g.id === other.id);
    order[i] = other;
    order[j] = group;
    patches = order.flatMap((g, index) =>
      g.sortOrder === index ? [] : [{ id: g.id, sortOrder: index }],
    );
  }
  const rows = patches.flatMap((p) => {
    const g = state.get("group", p.id);
    return g ? [{ ...g, sortOrder: p.sortOrder, updatedAt: ctx.now }] : [];
  });
  return done(rows.map(groupWrite), rows);
}
