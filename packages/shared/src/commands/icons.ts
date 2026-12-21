// The icon move (D16.36, the owner's answer of 21 Dec): budgets made before
// the finish round get the icons it brought. The store runs it with
// `automatic.materialize`, at launch and after each pull, on every device.
//
// - A retired icon becomes its replacement, on a group, a pot or a line's own
//   icon: `request_quote` (a dollar glyph, D16.6) → `account_balance`,
//   `local_grocery_store` (AM16) → `shopping_basket`. No one can pick a
//   retired icon any more, so nobody chose it after the change.
// - Four lines get the lock's icon (D16.6) when they still show their group's:
//   _Coiffeur_ `content_cut`, _Titres-restaurant_ `restaurant`, _Prêt auto_
//   `directions_car`, _Prêt étudiant_ `school`. Only a line with no icon of
//   its own, untouched since the new icons shipped (`ICONS_SHIPPED_AT`): one
//   saved since then is the person's choice, kept as it is.
// - Safe to run again: each change makes its own rule false (the icon is no
//   longer retired, the line has its own icon and a newer `updatedAt`), so a
//   second pass, or a second device's, writes nothing. Two devices writing it
//   at once write the same value.
// - Real clock, through `touched`: a person's later edit wins as any edit's.
import type { Group } from "../domain/groups";
import type { Line } from "../domain/lines";
import type { Pot } from "../domain/pots";
import type { LocalState } from "../local/types";
import { touched } from "../views/support";
import type { CommandHandlers, RecordWrite } from "./types";

/** When the new icons reached the owner (the finish round's deploy, 18 Dec). */
export const ICONS_SHIPPED_AT = "2026-12-18T17:35:48.000Z";

/** Retired icons and the curated ones that replace them. */
export const RETIRED_ICONS: Readonly<Record<string, string>> = {
  request_quote: "account_balance",
  local_grocery_store: "shopping_basket",
};

/** The locks' line icons, by the line's name as the example world has it. */
export const LOCK_LINE_ICONS: Readonly<Record<string, string>> = {
  coiffeur: "content_cut",
  "titres-restaurant": "restaurant",
  "prêt auto": "directions_car",
  "prêt étudiant": "school",
};

const nameKey = (name: string) =>
  name.normalize("NFC").trim().toLocaleLowerCase("fr").replace(/\s+/g, " ");

/** The icon this line should get, or null to leave it as it is. */
function lineTarget(line: Line, group: Group | null): string | null {
  if (line.icon) return RETIRED_ICONS[line.icon] ?? null;
  const lock = LOCK_LINE_ICONS[nameKey(line.name)];
  if (!lock || !group || group.icon === lock) return null;
  if (Date.parse(line.updatedAt) >= Date.parse(ICONS_SHIPPED_AT)) return null;
  return lock;
}

/** Every write the move makes on this state; none once it has run. */
export function iconMoveWrites(
  state: LocalState,
  ctx: { now: string },
): RecordWrite[] {
  const writes: RecordWrite[] = [];
  for (const group of state.all("group")) {
    const icon = RETIRED_ICONS[group.icon];
    if (icon)
      writes.push({
        kind: "group",
        id: group.id,
        data: touched<Group>(group, { icon }, ctx),
      });
  }
  for (const pot of state.all("pot")) {
    const icon = RETIRED_ICONS[pot.icon];
    if (icon)
      writes.push({
        kind: "pot",
        id: pot.id,
        data: touched<Pot>(pot, { icon }, ctx),
      });
  }
  for (const line of state.all("line")) {
    const icon = lineTarget(line, state.get("group", line.groupId));
    if (icon)
      writes.push({
        kind: "line",
        id: line.id,
        data: touched<Line>(line, { icon }, ctx),
      });
  }
  return writes;
}

export const iconCommands: CommandHandlers<"icons.move"> = {
  "icons.move": (state, _command, ctx) => {
    const writes = iconMoveWrites(state, ctx);
    return { writes, result: { moved: writes.length }, notes: [] };
  },
};
