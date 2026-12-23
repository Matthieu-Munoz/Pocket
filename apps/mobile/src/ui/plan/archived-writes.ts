// What _Lignes archivées_ writes, each with what its _Annuler_ runs (patterns
// § Undo): the web's order of commands (`ui/plan/plan-writes.ts`).
import type { Group, Line, LineOverride } from "@pocket/shared";
import type { createLocalApi } from "./local-api";
import { recreateLineBody } from "./plan-actions";

type Api = Pick<
  ReturnType<typeof createLocalApi>,
  | "groupsArchive"
  | "groupsUnarchive"
  | "lineOverridesPut"
  | "linesArchive"
  | "linesCreate"
  | "linesDelete"
  | "linesUnarchive"
>;

export type Undo = () => Promise<void>;

/** _Désarchiver_: the line back, its group first when that is archived too. */
export async function restoreLine(
  api: Api,
  line: Line,
  group: Group | null,
): Promise<Undo> {
  const params = { id: line.id };
  const withGroup = group?.archivedAt ? { id: group.id } : null;
  if (withGroup) await api.groupsUnarchive({ params: withGroup });
  await api.linesUnarchive({ params });
  return async () => {
    if (withGroup) await api.groupsArchive({ params: withGroup });
    else await api.linesArchive({ params });
  };
}

/** _Supprimer_: _Annuler_ puts the line back as it was, archived. */
export async function removeLine(
  api: Api,
  line: Line,
  overrides: readonly LineOverride[],
): Promise<Undo> {
  const params = { id: line.id };
  const own = overrides.filter((o) => o.lineId === line.id);
  await api.linesDelete({ params });
  return async () => {
    await api.linesCreate({ body: recreateLineBody(line) });
    for (const { month, amount } of own)
      await api.lineOverridesPut({
        params: { ...params, month },
        body: { amount },
      });
    if (line.archivedAt) await api.linesArchive({ params });
  };
}
