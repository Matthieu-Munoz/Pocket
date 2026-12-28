// What Home draws, from the browser's store: the shared bundle and its
// objects, plus the few things only the web's forms need. Pure.
import {
  type Cents,
  type DueItem,
  dueItems,
  flowStep,
  getTransactionOf,
  type HomeBundle,
  type HomeObjects,
  homeBundle,
  homeObjects,
  type Id,
  type IsoDate,
  type IsoDateTime,
  type LocalState,
  type MonthKey,
  type MonthStartRule,
  monthInputFor,
  monthKeySchema,
  monthSummaryOf,
  type SetupStep,
} from "@pocket/shared";
import { pendingLook } from "@/ui/accounts/accounts-view";
import type { HomePot } from "@/ui/pocket/budget-rows";

type MonthBundle = Extract<HomeBundle, { kind: "month" }>;

export type HomeMonth = MonthBundle & {
  objects: HomeObjects;
  currentDue: (item: DueItem) => DueItem | undefined;
  /** Accounts a validated item can land on (no loans). */
  payers: { id: Id; name: string }[];
  /** Archived ones too (an old month names them), with what each can still cover. */
  potsLeft: HomePot[];
  /** What _Ignorer_ says once done, by transfer. */
  ignored: Record<Id, string>;
};

export type HomeData =
  | {
      kind: "setup";
      /** Never started: _Commencer_; left halfway: _Reprendre les premiers pas_. */
      resume: boolean;
      href: string;
      today: IsoDate;
      /** The month's first day, once step 1 has saved it: its name and dates. */
      rules: MonthStartRule[];
    }
  | HomeMonth;

/** `?month=`'s month, or null (today's month). */
export function homeMonthParam(
  param: string | string[] | undefined,
): MonthKey | null {
  const raw = Array.isArray(param) ? param[0] : param;
  const parsed = monthKeySchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function homeData(
  state: LocalState,
  options: { today: IsoDate; month?: MonthKey | null; now?: IsoDateTime },
): HomeData {
  const bundle = homeBundle(state, options);
  if (bundle.kind === "setup") {
    // Left on step 1, it has no step: nothing is saved.
    const resume = bundle.step !== null && bundle.step !== "start-day";
    return {
      kind: "setup",
      resume,
      today: options.today,
      rules: resume
        ? [...state.all("monthStartRule")].sort((a, b) =>
            a.fromMonth < b.fromMonth ? -1 : 1,
          )
        : [],
      href: `/setup/${flowStep((bundle.step ?? "start-day") as SetupStep)}`,
    };
  }
  // Whichever month is shown, _Tester un achat_ is on today's.
  const now =
    bundle.monthKind === "current"
      ? bundle.summary
      : monthSummaryOf(state, bundle.current, options.today);
  return {
    ...bundle,
    currentDue: ({ lineId, month }) => {
      // Home drops older occurrences from its summary once paid or skipped.
      const shown = bundle.summary.due.find(
        (d) => d.lineId === lineId && d.month === month,
      );
      return (
        shown ??
        dueItems(monthInputFor(state, month), options.today).find(
          (d) => d.lineId === lineId,
        )
      );
    },
    objects: homeObjects(state, bundle, now?.figures.forecast ?? (0 as Cents)),
    payers: bundle.accounts
      .filter((a) => a.kind !== "loan")
      .map((a) => ({ id: a.id, name: a.name })),
    potsLeft: bundle.potNames,
    ignored: Object.fromEntries(
      bundle.pendingTransfers.map((transfer) => {
        const from =
          transfer.sourceTransactionId === null
            ? null
            : getTransactionOf(state, transfer.sourceTransactionId);
        return [
          transfer.id,
          pendingLook(transfer, {
            ...bundle,
            accounts: bundle.allAccounts,
            expenses: from ? { [from.id]: from } : {},
          }).view.ignoredMessage,
        ];
      }),
    ),
  };
}
