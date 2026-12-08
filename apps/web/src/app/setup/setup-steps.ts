// Setup's steps in Phase 1 (five: step 6 arrives with Phase 2) and the pure
// parts of their content (setup.md).
import {
  addMonths,
  budgetMonthOf,
  budgetMonthRange,
  type Cents,
  formatMoney,
  type Group,
  type Id,
  type IsoDate,
  makeMonthKey,
  monthName,
  monthOf,
  parseMonthKey,
  type SetupPatch,
  type SetupState,
  type SetupStep,
  spokenRange,
  withDe,
} from "@pocket/shared";
import {
  type GroupLook,
  LOANS_GROUP,
  STARTER_GROUPS,
} from "@/ui/plan/group-style";
import type { IconName } from "@/ui/system/icon-names";

/** The steps Phase 1 ships, in order (the plan's Decisions: setup in Phase 1). */
export const SETUP_PHASE_STEPS = [
  "start-day",
  "accounts",
  "pots",
  "groups",
  "lines",
] as const satisfies readonly SetupStep[];
export type SetupPhaseStep = (typeof SETUP_PHASE_STEPS)[number];

export function isPhaseStep(step: string): step is SetupPhaseStep {
  return (SETUP_PHASE_STEPS as readonly string[]).includes(step);
}

export function nextStep(step: SetupPhaseStep): SetupPhaseStep | null {
  return SETUP_PHASE_STEPS[SETUP_PHASE_STEPS.indexOf(step) + 1] ?? null;
}

export function previousStep(step: SetupPhaseStep): SetupPhaseStep | null {
  const i = SETUP_PHASE_STEPS.indexOf(step);
  return i > 0 ? (SETUP_PHASE_STEPS[i - 1] ?? null) : null;
}

/**
 * Where the app sends an account whose setup hasn't begun: Premiers pas,
 * step 1 (setup.md § Entry points: on first run, when no setup exists). The settings row starts at step 1 and step 1's
 * _Continuer_ moves it on, so "at step 1, not done" means not begun. Once
 * begun, or left with _Terminer plus tard_, Plan's empty state offers
 * _Reprendre les premiers pas_ instead.
 */
export function firstRunRedirect(state: SetupState): string | null {
  const first = SETUP_PHASE_STEPS[0];
  return state.doneAt === null && state.step === first
    ? `/setup/${first}`
    : null;
}

/**
 * _Terminer plus tard_ before step 1 is done marks setup as left for later
 * (no step, not done: Plan resumes it at step 1), so the app stops sending
 * the account back to it. Further on, the stored step stays as it is.
 */
export function finishLaterPatch(state: SetupState): SetupPatch | null {
  return state.doneAt === null && state.step === SETUP_PHASE_STEPS[0]
    ? { step: null }
    : null;
}

/** _Étape 4 sur 5_ (09-content § Setup progress). */
export function stepLabel(step: SetupPhaseStep): string {
  return `Étape ${SETUP_PHASE_STEPS.indexOf(step) + 1} sur ${SETUP_PHASE_STEPS.length}`;
}

/** Each step's title (setup.md § Steps), the h1. */
export const STEP_TITLES: Record<SetupPhaseStep, string> = {
  "start-day": "Quand commence ton mois\u202f?",
  accounts: "Tes comptes aujourd’hui",
  pots: "Tes poches",
  groups: "Tes groupes",
  lines: "Ton plan",
};

/** The step names (09-content § Setup), for the skip announcement. */
export const STEP_NAMES: Record<SetupPhaseStep, string> = {
  "start-day": "Début du mois",
  accounts: "Comptes",
  pots: "Poches",
  groups: "Groupes",
  lines: "Lignes",
};

/**
 * The steps behind `step` left with _Passer_, as the data shows them:
 * _Poches_ passed with a savings account and no pot. (_Lignes_, the other
 * optional step, is the last one.)
 */
export function skippedSteps(
  step: SetupPhaseStep,
  data: {
    accounts: readonly { kind: string }[];
    pots: readonly unknown[];
  },
): SetupPhaseStep[] {
  const behind = (s: SetupPhaseStep) =>
    SETUP_PHASE_STEPS.indexOf(s) < SETUP_PHASE_STEPS.indexOf(step);
  const hasSavings = data.accounts.some((a) => a.kind === "savings");
  return behind("pots") && hasSavings && data.pots.length === 0 ? ["pots"] : [];
}

/** _Étape passée : Poches._, read on the last step (setup.md § Accessibility). */
export function skippedAnnouncement(steps: readonly SetupPhaseStep[]): string {
  return steps.map((s) => `Étape passée\u00a0: ${STEP_NAMES[s]}.`).join(" ");
}

/**
 * Step 1's live preview: the budget month today falls in with the chosen
 * start day, as `POST settings/start-day` will store it during setup, and the
 * day 29–31 note for février.
 */
export function startDayPreview(
  today: IsoDate,
  startDay: number,
): { sentence: string; february: string | null } {
  const probe = [{ fromMonth: addMonths(monthOf(today), -1), startDay }];
  const month = budgetMonthOf(today, probe);
  const rules = [{ fromMonth: month, startDay }];
  const range = budgetMonthRange(month, rules);
  const [, m] = parseMonthKey(month);
  const sentence = `Ton mois ${withDe(monthName(m, "long"))} ${spokenRange(range).replace(/^du /, "ira du ")}.`;
  let february: string | null = null;
  if (startDay >= 29) {
    const [year, current] = parseMonthKey(month);
    const feb = makeMonthKey(current < 2 ? year : year + 1, 2);
    const { start } = budgetMonthRange(feb, rules);
    const day = Number(start.slice(8));
    if (day !== startDay) {
      february = `En février, ton mois commencera le ${day}.`;
    }
  }
  return { sentence, february };
}

/**
 * Step 3, under a savings account's pots: _Livret A : 6 200,00 €, dont
 * 203,32 € non attribués_, or the error when the pots hold more than the
 * account (setup.md § Data).
 */
export function potsCheck(
  account: { name: string; balance: Cents },
  potBalances: readonly Cents[],
): { text: string; over: boolean } {
  const inPots = potBalances.reduce((sum, b) => sum + b, 0);
  const rest = account.balance - inPots;
  if (rest < 0) {
    return {
      text: `Les poches dépassent le solde du ${account.name} de ${formatMoney(-rest)}.`,
      over: true,
    };
  }
  return {
    text: `${account.name}\u00a0: ${formatMoney(account.balance, { centsMode: "always" })}, dont ${formatMoney(rest, { centsMode: "always" })} non attribués`,
    over: false,
  };
}

// Step 4's list (setup.md § Step 4).

export type GroupItem = {
  key: string;
  /** The stored group's id; for a new one, chosen when first saved (`withGroupIds`). */
  id: Id | null;
  existing: Group | null;
  look: GroupLook;
  checked: boolean;
  /** A stored group with lines can't be removed here. */
  locked: boolean;
};

const lookOf = (g: Group): GroupLook => ({
  name: g.name,
  icon: g.icon as IconName,
  color: g.color,
});

/**
 * The step's list: the ten starter groups (stored ones matched by name), then
 * the other stored groups (_Prêts_ from step 2). The first time, every starter
 * is checked; once groups exist, only those are.
 */
export function initialGroupItems(
  groups: readonly Group[],
  lines: readonly { groupId: string }[],
): GroupItem[] {
  const firstVisit = groups.every((g) => g.name === LOANS_GROUP.name);
  const sorted = [...groups].sort((a, b) => a.sortOrder - b.sortOrder);
  const used = new Set<string>();
  const item = (existing: Group | null, look: GroupLook, checked: boolean) => ({
    key: existing?.id ?? `starter-${look.name}`,
    id: existing?.id ?? null,
    existing,
    look: existing ? lookOf(existing) : look,
    checked: existing ? true : checked,
    locked: existing ? lines.some((l) => l.groupId === existing.id) : false,
  });
  const items: GroupItem[] = STARTER_GROUPS.map((starter) => {
    const existing = sorted.find((g) => g.name === starter.name) ?? null;
    if (existing) used.add(existing.id);
    return item(existing, starter, firstVisit);
  });
  for (const g of sorted) {
    if (!used.has(g.id)) items.push(item(g, lookOf(g), true));
  }
  return items;
}
