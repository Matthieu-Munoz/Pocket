// Settings and reminders (the service `settings.ts`, patchSettings), on the
// local state. The singleton is written with the first change made to it.
import type { SettingsResponse } from "../api/settings";
import type { Settings } from "../domain/settings";
import {
  done,
  ensureSettings,
  invalid,
  notFound,
  rulesOf,
} from "../views/support";
import type { CommandHandlers, RecordWrite } from "./types";

/** The settings as written: the singleton (new or stored) with its change, updated now. */
export function settingsWrite(settings: Settings): RecordWrite {
  return { kind: "settings", id: settings.id, data: settings };
}

export const settingsCommands: CommandHandlers<"settings.patch"> = {
  /** A partial `reminders` is merged into the stored one; the default account is never a loan. */
  "settings.patch": (state, { body: patch }, ctx) => {
    const { settings: current } = ensureSettings(state, ctx);
    if (patch.defaultAccountId !== undefined) {
      const account = state.get("account", patch.defaultAccountId);
      if (!account) return notFound();
      // Add's default account is never a loan (hardening plan, Decisions).
      if (account.kind === "loan") return invalid();
    }
    const next: Settings = { ...current };
    if (patch.defaultAccountId !== undefined) {
      next.defaultAccountId = patch.defaultAccountId;
    }
    if (patch.reminders) {
      next.reminders = { ...current.reminders, ...patch.reminders };
    }
    const changed =
      patch.defaultAccountId !== undefined || patch.reminders !== undefined;
    const result: SettingsResponse = {
      settings: changed ? { ...next, updatedAt: ctx.now } : current,
      rules: rulesOf(state),
    };
    return done(changed ? [settingsWrite(result.settings)] : [], result);
  },
};
