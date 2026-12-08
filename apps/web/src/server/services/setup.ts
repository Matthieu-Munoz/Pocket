// The setup state (roadmap §2.4 `GET/PATCH setup`; docs/design/screens/setup.md).
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import {
  type Settings,
  type SetupPatch,
  type SetupState,
  setupPatchSchema,
} from "@pocket/shared";
import { nowIso, validate } from "@/server/api";
import { ensureSettings } from "./settings";

const { settings } = schema;

const stateOf = (s: Settings): SetupState => ({
  step: s.setupStep,
  doneAt: s.setupDoneAt,
});

export async function getSetupState(db: Db): Promise<SetupState> {
  return stateOf(await ensureSettings(db));
}

/**
 * Moves to a step, or finishes setup (`done: true`, which wins over a step).
 * Once setup is done it stays done: finishing again keeps the first date and
 * a step is ignored, so the start day can never fall back to its setup rule.
 */
export async function patchSetup(
  db: Db,
  input: SetupPatch,
): Promise<SetupState> {
  const patch = validate(setupPatchSchema, input);
  const current = await ensureSettings(db);
  if (current.setupDoneAt !== null) return stateOf(current);

  let set: Partial<typeof settings.$inferInsert>;
  if (patch.done) set = { setupStep: null, setupDoneAt: nowIso() };
  else if (patch.step !== undefined) set = { setupStep: patch.step };
  else return stateOf(current);

  const [row] = await db
    .update(settings)
    .set(set)
    .where(sql`${settings.id} = ${current.id}`)
    .returning();
  if (!row) throw new Error("The settings row is missing");
  return stateOf(row);
}
