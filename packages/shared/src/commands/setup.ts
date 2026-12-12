// Setup's step (the service `setup.ts`), on the local state.
import type { SetupState } from "../api/setup";
import type { Settings } from "../domain/settings";
import { done, ensureSettings } from "../views/support";
import { settingsWrite } from "./settings";
import type { CommandHandlers } from "./types";

export const setupStateOf = (s: Settings): SetupState => ({
  step: s.setupStep,
  doneAt: s.setupDoneAt,
});

export const setupCommands: CommandHandlers<"setup.patch"> = {
  /**
   * Moves to a step, or finishes setup (`done: true`, which wins over a
   * step). Once setup is done it stays done: finishing again keeps the first
   * date and a step is ignored.
   */
  "setup.patch": (state, { body: patch }, ctx) => {
    const { settings: current } = ensureSettings(state, ctx);
    if (current.setupDoneAt !== null) return done([], setupStateOf(current));
    let next: Settings;
    if (patch.done) {
      next = { ...current, setupStep: null, setupDoneAt: ctx.now };
    } else if (patch.step !== undefined) {
      next = { ...current, setupStep: patch.step };
    } else {
      return done([], setupStateOf(current));
    }
    next.updatedAt = ctx.now;
    return done([settingsWrite(next)], setupStateOf(next));
  },
};
