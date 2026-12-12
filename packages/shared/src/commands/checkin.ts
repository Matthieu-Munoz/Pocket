// Terminer, the weekly check-in (the service `checkin.ts`'s
// `markCheckInDone`): the week (any of its days) stored as its Monday under
// its natural key, `doneAt` the first time; later calls answer the stored
// record unchanged, and two devices' _Terminer_ merge to one record.
import { weekOf } from "../engine/calendar";
import { idFor } from "../local/ids";
import { done } from "../views/support";
import type { CommandHandlers } from "./types";

export const checkInCommands: CommandHandlers<"checkIn.done"> = {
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
};
