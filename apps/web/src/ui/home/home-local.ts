// Home's data from the browser's store (local-first plan, Task WT1): the
// shared `homeBundle` in the shapes `HomeScreen` reads (what load-home.ts
// built from the services). Pure.
import {
  type HomeBundle,
  type Id,
  type MonthKey,
  monthKeySchema,
} from "@pocket/shared";
import { pendingLook } from "@/ui/accounts/accounts-view";
import type { HomeData } from "./home-data";

/** `?month=`'s month, or null (today's month). */
export function homeMonthParam(
  param: string | string[] | undefined,
): MonthKey | null {
  const raw = Array.isArray(param) ? param[0] : param;
  const parsed = monthKeySchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function homeDataFrom(bundle: HomeBundle): HomeData {
  if (bundle.kind === "setup") {
    return {
      kind: "setup",
      resume: bundle.step !== "start-day",
      href: `/setup/${bundle.step ?? "start-day"}`,
    };
  }
  // One transfer to make: the banner settles it, so it reads as its row does.
  const [one] = bundle.pendingTransfers;
  const source = bundle.pendingSource;
  const pendingOne =
    one !== undefined && bundle.pendingTransfers.length === 1
      ? pendingLook(one, {
          current: bundle.current,
          lines: bundle.lines,
          groups: bundle.groups,
          accounts: bundle.allAccounts,
          pots: bundle.pots,
          expenses: source
            ? {
                [source.id]: {
                  description: source.description,
                  lineId: source.lineId,
                  name: source.name,
                },
              }
            : {},
        })
      : null;
  return {
    kind: "month",
    today: bundle.today,
    rules: bundle.rules,
    calendar: { rules: bundle.rules, accounts: bundle.allAccounts },
    current: bundle.current,
    months: bundle.months,
    info: bundle.info,
    monthKind: bundle.monthKind,
    monthOver: bundle.monthOver,
    lineKinds: bundle.lineKinds,
    summary: bundle.summary,
    lines: bundle.lines,
    groups: bundle.groups,
    accounts: bundle.accounts
      .filter((a) => a.kind !== "loan")
      .map((a) => ({ id: a.id as Id, name: a.name })),
    pots: bundle.potNames,
    pendingTransfers: bundle.pendingTransfers,
    pendingOne,
    restart: bundle.restart ? bundle.current : null,
    monthToClose: bundle.monthToClose,
    defaultAccountId: bundle.defaultAccountId,
    forecast: bundle.forecast,
    accountPages: bundle.accountPages,
    provisions: bundle.provisions,
    moves: bundle.moves,
  };
}
