// Test only: the spec's worked example (owner round 4, design §1.1, §7) in a
// real local store, set up as the owner types it: the month from the 5th,
// 1 150 € on Compte courant and 50 € in Espèces, Salaire 2 400 € and Loyer
// 780 € the 5th, Téléphone 16 € the 20th, Épargne 100 € the 28th, Courses
// 300 € a month. Setup stops before its last step. Imported by *.test.* only.
import {
  type AheadResponse,
  addMonths,
  beginPreview,
  budgetMonthOf,
  comingMonths,
  homeBundle,
  type Id,
  type IsoDate,
  type LocalState,
  type MonthBegin,
  type MonthInput,
  type MonthKey,
  milestones,
  monthInputFor,
  newId,
  settingsResponseOf,
} from "@pocket/shared";
import { createLocalApi, type LocalApi } from "../plan/local-api";
import { beginBody, emptyDraft } from "../setup/begin";
import { emptyStore, type WorldStore } from "./test-store";

export type FirstMonthStore = WorldStore & {
  api: LocalApi;
  ids: Record<
    | "courant"
    | "especes"
    | "livret"
    | "pot"
    | "group"
    | "salaire"
    | "loyer"
    | "telephone"
    | "epargne"
    | "courses",
    Id
  >;
  /** What the last step would send, as it opens. */
  untouched(today: IsoDate): MonthBegin;
  /** Home's hero. */
  left(today: IsoDate): number;
};

/**
 * The example typed on `today`, at the last step. `old`: finished there as an
 * app from before the start did, so the month can start again.
 */
export async function firstMonthStore(
  today: IsoDate,
  { old = false }: { old?: boolean } = {},
): Promise<FirstMonthStore> {
  const world = await emptyStore(today);
  const { store } = world;
  const api = createLocalApi(() => store);
  const ids: FirstMonthStore["ids"] = {
    courant: newId(),
    especes: newId(),
    livret: newId(),
    pot: newId(),
    group: newId(),
    salaire: newId(),
    loyer: newId(),
    telephone: newId(),
    epargne: newId(),
    courses: newId(),
  };
  await api.settingsStartDay({ body: { startDay: 5 } });
  const account = (
    id: Id,
    name: string,
    kind: "current" | "cash" | "savings",
    startingBalance: number,
  ) =>
    api.accountsCreate({
      body: { id, name, kind, startingBalance, startingDate: today },
    });
  await account(ids.courant, "Compte courant", "current", 115000);
  await account(ids.especes, "Espèces", "cash", 5000);
  await account(ids.livret, "Livret A", "savings", 600000);
  await api.settingsPatch({ body: { defaultAccountId: ids.courant } });
  await api.potsCreate({
    body: {
      id: ids.pot,
      accountId: ids.livret,
      name: "Voyage",
      icon: "savings",
      startingBalance: 0,
    } as never,
  });
  await api.groupsCreate({
    body: { id: ids.group, name: "Maison", icon: "cottage", color: "ardoise" },
  } as never);
  const month = store.state.all("monthStartRule")[0]?.fromMonth as MonthKey;
  const line = (id: Id, body: Record<string, unknown>) =>
    api.linesCreate({
      body: {
        id,
        groupId: ids.group,
        frequency: "monthly",
        startMonth: month,
        ...body,
      } as never,
    });
  await line(ids.salaire, {
    name: "Salaire",
    kind: "income",
    amount: 240000,
    dueDay: 5,
  });
  await line(ids.loyer, {
    name: "Loyer",
    kind: "bill",
    amount: 78000,
    dueDay: 5,
  });
  await line(ids.telephone, {
    name: "Téléphone",
    kind: "bill",
    amount: 1600,
    dueDay: 20,
  });
  await line(ids.epargne, {
    name: "Épargne",
    kind: "savings",
    amount: 10000,
    dueDay: 28,
    potId: ids.pot,
  });
  await line(ids.courses, { name: "Courses", kind: "spending", amount: 30000 });
  await api.setupPatch({ body: old ? { done: true } : { step: "already" } });
  if (old) world.wait();

  return {
    ...world,
    api,
    ids,
    untouched: (day) =>
      beginBody(
        beginPreview(store.state, day, `${day}T10:00:00.000Z`),
        emptyDraft,
      ),
    left: (day) => {
      const bundle = homeBundle(store.state, { today: day });
      if (bundle.kind !== "month") throw new Error("Home is before setup");
      return bundle.summary.figures.forecast;
    },
  };
}

/**
 * The next 12 months from the store (`aheadOf`, the web's `GET ahead`); null
 * before setup's start day. The first-month walk checks it; À venir itself
 * reads the shared `outlook` (the Android month list went with the locked
 * À venir, AS-12b).
 */
export function buildAhead(
  state: LocalState,
  today: IsoDate,
): { ahead: AheadResponse; input: MonthInput } | null {
  const { rules } = settingsResponseOf(state);
  if (rules.length === 0) return null;
  const current = budgetMonthOf(today, rules);
  const input = monthInputFor(state, current);
  const from = addMonths(current, 1);
  return {
    ahead: {
      months: comingMonths(input, from, 12, today),
      milestones: milestones(input, from, 12, today),
    },
    input,
  };
}
