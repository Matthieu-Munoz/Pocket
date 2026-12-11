// Everything Home reads, through the services (the only database code):
// the Home bundle for the month shown (`getMonthSummary`, which logs the
// automatic entries due first), the months for the switcher, the names and
// colours rows need, and, for every way to _Prendre sur une autre ligne_ the
// page offers, the engine's sources (`moveSources`), computed here so the
// dialog opens at once. Server only.
import "server-only";
import {
  heroView,
  homeMonthKind,
  type Id,
  lineProgressView,
  type MoveSources,
  moveSources,
  potAvailable,
} from "@pocket/shared";
import { io } from "next/cache";
import { getDb } from "@/server/db";
import { listAccounts } from "@/server/services/accounts";
import { listGroups } from "@/server/services/groups";
import { listLines } from "@/server/services/lines";
import {
  getMonthSummary,
  listMonths,
  loadMonthInput,
} from "@/server/services/months";
import { listPots } from "@/server/services/pots";
import { getSettingsResponse } from "@/server/services/settings";
import { getTransaction } from "@/server/services/transactions";
import { listPendingTransfers } from "@/server/services/transfers";
import { serverToday } from "@/server/today";
import { type PendingLook, pendingLook } from "@/ui/accounts/accounts-view";
import { homeMonthToClose } from "@/ui/close/close-view";
import { HERO_MOVE, type HomeData, type MoveOffer } from "./home-data";
import { homeMonth } from "./home-view";

/** Home before setup is done: the empty state's one action. */
function setupState(step: string | null): HomeData {
  return {
    kind: "setup",
    resume: step !== "start-day",
    href: `/setup/${step ?? "start-day"}`,
  };
}

export async function loadHome(
  monthParam: string | string[] | undefined,
): Promise<HomeData> {
  // Request-time only: today and the stored world, never the build's.
  await io();
  const db = getDb();
  const today = serverToday();
  const { settings, rules } = await getSettingsResponse(db);
  if (settings.setupDoneAt === null || rules.length === 0) {
    return setupState(settings.setupStep);
  }

  const { months } = await listMonths(db, today);
  const info = homeMonth(monthParam, months);
  if (!info) return setupState(settings.setupStep);
  const current = months.find((m) => m.current)?.month ?? info.month;

  const [
    summary,
    groups,
    archivedGroups,
    active,
    archived,
    accounts,
    pots,
    { transfers: pendingTransfers },
  ] = await Promise.all([
    // With the clock: the check-in banner's hour is Paris's (Phase 6).
    getMonthSummary(db, info.month, today, { now: new Date() }),
    listGroups(db, {}),
    listGroups(db, { archived: true }),
    listLines(db, {}),
    listLines(db, { archived: true }),
    listAccounts(db, {}),
    listPots(db, { archived: true }).then(async (old) => [
      ...(await listPots(db, {})),
      ...old,
    ]),
    listPendingTransfers(db),
  ]);
  const lines = [...active.lines, ...archived.lines];
  const monthKind = homeMonthKind(info.month, info, today);
  const potNames = pots.map((p) => ({ id: p.id as Id, name: p.name }));

  // The moves the page offers: each line over its plan, and a negative hero.
  const wanted: MoveOffer[] = [];
  if (monthKind !== "closed") {
    const ctx = { kind: monthKind, month: info.month };
    for (const progress of summary.lines) {
      const line = lines.find((l) => l.id === progress.lineId);
      const over = line ? lineProgressView(progress, line, ctx).move : null;
      if (over !== null) {
        wanted.push({ target: progress.lineId as Id, over, sources: EMPTY });
      }
    }
    const hero = heroView({ ...summary, kind: monthKind, pots: potNames });
    if (hero.button === "move") {
      wanted.push({ target: null, over: hero.shortfall, sources: EMPTY });
    }
  }
  const moves: Record<string, MoveOffer> = {};
  if (wanted.length > 0) {
    const input = await loadMonthInput(db, info.month, today);
    for (const offer of wanted) {
      moves[offer.target ?? HERO_MOVE] = {
        ...offer,
        sources: moveSources(input, today, {
          lineId: offer.target,
          amount: offer.over,
        }),
      };
    }
  }

  // One transfer to make: the banner settles it, so it reads as its row does.
  const [one] = pendingTransfers;
  let pendingOne: PendingLook | null = null;
  if (one !== undefined && pendingTransfers.length === 1) {
    const [archivedAccounts, source] = await Promise.all([
      listAccounts(db, { archived: true }),
      one.sourceTransactionId === null
        ? null
        : getTransaction(db, one.sourceTransactionId as Id),
    ]);
    pendingOne = pendingLook(one, {
      current,
      lines,
      groups: [...groups, ...archivedGroups],
      accounts: [...accounts, ...archivedAccounts],
      pots,
      expenses: source
        ? {
            [source.id]: {
              description: source.description,
              lineId: source.lineId,
              name: source.name,
            },
          }
        : {},
    });
  }

  const provisionPots = new Set(
    lines.flatMap((l) => (l.paidFromPotId ? [l.paidFromPotId] : [])),
  );
  return {
    kind: "month",
    today,
    rules,
    current,
    months,
    info,
    monthKind,
    summary,
    lines,
    groups: [...groups, ...archivedGroups],
    accounts: accounts
      .filter((a) => a.kind !== "loan")
      .map((a) => ({ id: a.id as Id, name: a.name })),
    pots: pots.map((p) => ({
      id: p.id as Id,
      name: p.name,
      available: potAvailable(p),
    })),
    pendingTransfers,
    pendingOne,
    monthToClose: homeMonthToClose(months, rules, today),
    defaultAccountId: (settings.defaultAccountId ?? null) as Id | null,
    provisions: lines
      .filter(
        (l) =>
          l.kind === "savings" &&
          l.potId !== null &&
          provisionPots.has(l.potId),
      )
      .map((l) => l.id as Id),
    moves,
  };
}

const EMPTY: MoveSources = { spending: [], savings: [], preselected: null };
