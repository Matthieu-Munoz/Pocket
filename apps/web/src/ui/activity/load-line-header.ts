// The header of Activity filtered by one line (activity.md § Filtered by a
// line): that line's progress for the month asked for (the current one
// otherwise), its schedule in the Plan editor's words, and the sources of
// _Prendre sur une autre ligne_ when it is over its plan. Server only.
import "server-only";
import {
  homeMonthKind,
  type Id,
  lineProgressView,
  type MonthKey,
  moveSources,
  plannedIn,
} from "@pocket/shared";
import { getDb } from "@/server/db";
import { listGroups } from "@/server/services/groups";
import { listLines } from "@/server/services/lines";
import {
  getMonthSummary,
  listMonths,
  loadMonthInput,
} from "@/server/services/months";
import { getSettingsResponse } from "@/server/services/settings";
import { serverToday } from "@/server/today";
import { homeMonth } from "@/ui/home/home-view";
import type { LineHeaderData } from "./line-header";
import { lineHeaderSchedule } from "./line-header-view";

export async function loadLineHeader(
  lineId: Id,
  month: MonthKey | null,
): Promise<LineHeaderData | null> {
  const db = getDb();
  const today = serverToday();
  const { settings, rules } = await getSettingsResponse(db);
  if (settings.setupDoneAt === null || rules.length === 0) return null;

  const { months } = await listMonths(db, today);
  const info = homeMonth(month ?? undefined, months);
  if (!info) return null;
  const current = months.find((m) => m.current)?.month ?? info.month;

  const [summary, active, archived, groups, archivedGroups] = await Promise.all(
    [
      getMonthSummary(db, info.month, today),
      listLines(db, {}),
      listLines(db, { archived: true }),
      listGroups(db, {}),
      listGroups(db, { archived: true }),
    ],
  );
  const lines = [...active.lines, ...archived.lines];
  const line = lines.find((l) => l.id === lineId);
  const progress = summary.lines.find((p) => p.lineId === lineId);
  // Only a spending line has progress; any other keeps the plain list.
  if (!line || !progress) return null;

  const kind = homeMonthKind(info.month, info, today);
  const over = lineProgressView(progress, line, {
    kind,
    month: info.month,
  }).move;
  const move =
    over !== null && kind !== "closed"
      ? {
          target: lineId,
          over,
          sources: moveSources(
            await loadMonthInput(db, info.month, today),
            today,
            { lineId, amount: over },
          ),
        }
      : null;

  const provisionPots = new Set(
    lines.flatMap((l) => (l.paidFromPotId ? [l.paidFromPotId] : [])),
  );
  return {
    month: info.month,
    current,
    kind,
    progress,
    line,
    schedule: lineHeaderSchedule(line, {
      month: info.month,
      current,
      rules,
    }),
    planned: plannedIn(line, info.month, rules),
    group: [...groups, ...archivedGroups].find((g) => g.id === line.groupId),
    move,
    lines: lines.map((l) => ({
      id: l.id as Id,
      name: l.name,
      provision:
        l.kind === "savings" && l.potId !== null && provisionPots.has(l.potId),
    })),
  };
}
