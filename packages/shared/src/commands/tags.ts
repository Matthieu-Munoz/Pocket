// Tags: _Renommer l’étiquette_, _Supprimer l’étiquette_ and their undo
// (actions round, contracts).
//
// A rename makes a new tag and moves the operations to it, never keeps the
// record under its new name: a tag's id is made from its name (`idFor`), so
// typing the old name again, on this app or an older one, would write over the
// renamed tag and bring the old name back on every operation.
//
// The operations keep everything but the tag. No figure reads a tag, so a
// closed month's log (_Modifié après clôture_) says nothing of it.
import type { Id } from "../domain/primitives";
import type { Tag } from "../domain/transactions";
import { idFor } from "../local/ids";
import type { DataOf } from "../local/records";
import type { LocalState } from "../local/types";
import { created, done, notFound } from "../views/support";
import { transactionRowOf } from "./late-changes";
import { rowWrite } from "./transactions";
import type {
  CommandContext,
  CommandHandlers,
  RecordWrite,
  TagUndo,
} from "./types";

const tagWrite = (row: Tag): RecordWrite => ({
  kind: "tag",
  id: row.id,
  data: row,
});

const keyOf = (name: string) => name.normalize("NFC").toLowerCase();

/** Every operation with its row, deleted ones too: restored, they must still read right. */
const operations = (state: LocalState): DataOf<"transaction">[] =>
  state.records("transaction").flatMap((r) => {
    const row = transactionRowOf(r);
    return row ? [row] : [];
  });

/** Takes `tag` off every operation, `into` in its place when given. */
function replaceTag(
  state: LocalState,
  tag: Id,
  into: Id | null,
  ctx: CommandContext,
): { writes: RecordWrite[]; rows: TagUndo["rows"] } {
  const writes: RecordWrite[] = [];
  const rows: TagUndo["rows"] = [];
  for (const row of operations(state)) {
    const at = row.tags.indexOf(tag);
    if (at < 0) continue;
    const kept = into !== null && row.tags.includes(into);
    const tags = row.tags.flatMap((t) =>
      t !== tag ? [t] : into === null || kept ? [] : [into],
    );
    rows.push({ id: row.id, at, kept });
    writes.push(rowWrite("transaction", { ...row, tags, updatedAt: ctx.now }));
  }
  return { writes, rows };
}

export const tagCommands: CommandHandlers<
  "tag.rename" | "tag.delete" | "tag.undo"
> = {
  /** 404 for an unknown tag. The tag merged into keeps its own spelling. */
  "tag.rename": (state, { id, body: { name } }, ctx) => {
    const tag = state.get("tag", id);
    if (!tag) return notFound();
    if (tag.name === name) return done([], { tag, merged: false, undo: null });
    if (keyOf(tag.name) === keyOf(name)) {
      const row: Tag = { ...tag, name, updatedAt: ctx.now };
      const undo = { tag, into: null, made: false, rows: [] };
      return done([tagWrite(row)], { tag: row, merged: false, undo });
    }
    const existing = state
      .all("tag")
      .find((t) => t.id !== id && keyOf(t.name) === keyOf(name));
    const into: Tag = existing ?? {
      id: idFor("tag", [name]),
      name,
      ...created(ctx),
    };
    const { writes, rows } = replaceTag(state, id, into.id, ctx);
    return done(
      [
        ...(existing ? [] : [tagWrite(into)]),
        ...writes,
        { kind: "tag", id, data: null },
      ],
      {
        tag: into,
        merged: existing !== undefined,
        undo: { tag, into: into.id, made: !existing, rows },
      },
    );
  },

  "tag.delete": (state, { id }, ctx) => {
    const tag = state.get("tag", id);
    if (!tag) return notFound();
    const { writes, rows } = replaceTag(state, id, null, ctx);
    return done([...writes, { kind: "tag", id, data: null }], {
      undo: { tag, into: null, made: false, rows },
    });
  },

  /**
   * The tag as it was, back in its place on the operations that had it. An
   * operation edited since keeps its edit; one gone, or that has lost the tag
   * it took meanwhile, is left as it is.
   */
  "tag.undo": (state, { tag, into, made, rows }, ctx) => {
    const back: Tag = { ...tag, updatedAt: ctx.now };
    const had = new Map(rows.map((r) => [r.id, r]));
    const writes: RecordWrite[] = [tagWrite(back)];
    let used = false;
    for (const row of operations(state)) {
      const was = had.get(row.id);
      if (
        !was ||
        row.tags.includes(tag.id) ||
        (into !== null && !row.tags.includes(into))
      ) {
        used ||= into !== null && row.tags.includes(into);
        continue;
      }
      const tags = was.kept
        ? [...row.tags]
        : row.tags.filter((t) => t !== into);
      tags.splice(was.at, 0, tag.id);
      writes.push(
        rowWrite("transaction", { ...row, tags, updatedAt: ctx.now }),
      );
    }
    if (made && !used && into !== null && state.get("tag", into))
      writes.push({ kind: "tag", id: into, data: null });
    return done(writes, back);
  },
};
