// What À venir reads, through the services (the only database code). Server
// only. The names come from today's month input (its pots, loan accounts,
// lines and groups); the figures from GET ahead's and GET ahead/year's
// services, so the page and the routes agree.
import "server-only";
import {
  type AheadResponse,
  type AheadYearResponse,
  addMonths,
  budgetMonthOf,
  type IsoDate,
  type MonthInput,
  type MonthKey,
} from "@pocket/shared";
import { io } from "next/cache";
import { getDb } from "@/server/db";
import { getAhead, getAheadYear } from "@/server/services/ahead";
import { firstBudgetMonth, loadWithRules } from "@/server/services/months";
import { getSettingsResponse } from "@/server/services/settings";
import { serverToday } from "@/server/today";
import type { AheadNames } from "@/ui/ahead/ahead-view";

export type AheadWorld = {
  today: IsoDate;
  current: MonthKey;
  input: MonthInput;
};

/** Today's month input, or null before setup's first rule or with no line (_Rien de prévu pour l’instant_). */
async function loadWorld(): Promise<AheadWorld | null> {
  await io();
  const db = getDb();
  const today = serverToday();
  const { rules } = await getSettingsResponse(db);
  if (rules.length === 0) return null;
  const current = budgetMonthOf(today, rules);
  const input = await loadWithRules(db, rules, current, today);
  if (input.lines.every((l) => l.archivedAt !== null)) return null;
  return { today, current, input };
}

/** The names the rows and chips show. */
export function aheadNames(input: MonthInput): AheadNames {
  return {
    pots: input.pots.map((p) => ({ id: p.id, name: p.name, icon: p.icon })),
    accounts: input.accounts
      .filter((a) => a.kind === "loan")
      .map((a) => ({ id: a.id, name: a.name })),
    lines: input.lines.map((l) => ({ id: l.id, name: l.name })),
  };
}

/** Les mois à venir: the 12 months after today's. */
export async function loadComingMonths(): Promise<
  (AheadWorld & { ahead: AheadResponse }) | null
> {
  const world = await loadWorld();
  if (!world) return null;
  const ahead = await getAhead(getDb(), {}, world.today);
  return { ...world, ahead };
}

/**
 * The year grid's timeline: every year from the first budget month's to the
 * one 12 months after today's (one GET ahead/year each).
 */
export async function loadYearGrid(): Promise<
  (AheadWorld & { years: AheadYearResponse[] }) | null
> {
  const world = await loadWorld();
  if (!world) return null;
  const first = firstBudgetMonth(world.input.rules);
  const last = addMonths(world.current, 12);
  const years: AheadYearResponse[] = [];
  for (let y = Number(first.slice(0, 4)); y <= Number(last.slice(0, 4)); y++) {
    years.push(await getAheadYear(getDb(), { year: y }, world.today));
  }
  return { ...world, years };
}
