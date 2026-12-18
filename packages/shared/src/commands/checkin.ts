// The weekly check-in's writes.
//
// - `checkIn.done` (the service `checkin.ts`'s `markCheckInDone`): the week
//   (any of its days) stored as its Monday under its natural key, `doneAt`
//   the first time; later calls answer the stored record unchanged, and two
//   devices' _Terminer_ merge to one record.
// - `checkIn.keepUnplanned` (D14, _Laisser hors plan_): a purchase with no
//   line, remembered under `idFor("unplannedKept", [transactionId])`, so the
//   check-in doesn't ask again; idempotent across devices.
//   `checkIn.unkeepUnplanned` is its undo: a tombstone.
import { weekOf } from "../engine/calendar";
import { idFor } from "../local/ids";
import { done, invalid, notFound } from "../views/support";
import type { CommandHandlers } from "./types";

export const checkInCommands: CommandHandlers<
  "checkIn.done" | "checkIn.keepUnplanned" | "checkIn.unkeepUnplanned"
> = {
  "checkIn.done": (state, { body }, ctx) => {
    const monday = weekOf(body.week).start;
    const existing = state.all("checkIn").find((c) => c.week === monday);
    if (existing) return done([], existing);
    const id = idFor("checkIn", [monday]);
    const row = {
      id,
      week: monday,
      doneAt: ctx.now,
      createdAt: ctx.now,
      updatedAt: ctx.now,
    };
    return done([{ kind: "checkIn", id, data: row }], row);
  },

  "checkIn.keepUnplanned": (state, { body }, ctx) => {
    const tx = state.get("transaction", body.transactionId);
    if (!tx || tx.deletedAt !== null) return notFound();
    if (tx.type !== "expense" || tx.lineId !== null) return invalid();
    const id = idFor("unplannedKept", [tx.id]);
    const existing = state.get("unplannedKept", id);
    if (existing) return done([], existing);
    const row = {
      id,
      transactionId: tx.id,
      createdAt: ctx.now,
      updatedAt: ctx.now,
    };
    return done([{ kind: "unplannedKept", id, data: row }], row);
  },

  "checkIn.unkeepUnplanned": (state, { body }) => {
    const id = idFor("unplannedKept", [body.transactionId]);
    if (!state.get("unplannedKept", id)) return done([], { ok: true });
    return done([{ kind: "unplannedKept", id, data: null }], { ok: true });
  },
};
