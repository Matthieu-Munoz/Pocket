// Setup's steps (always six) and the pure
// parts of their content (setup.md). Mirrors the web's setup-steps.ts; the
// launch redirect is Android's own (Phase 3 Task P1).
import {
  addMonths,
  budgetMonthOf,
  budgetMonthRange,
  type Cents,
  FIRST_MONTH_COPY,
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
} from "../plan/group-style";

/**
 * Every step, in order (setup.md § Steps), whatever the day. `already` is
 * the stored name of _Ce qui reste à venir ce mois-ci_: older apps know it.
 */
export const SETUP_PHASE_STEPS = [
  "start-day",
  "accounts",
  "pots",
  "groups",
  "lines",
  "already",
] as const satisfies readonly SetupStep[];
export type SetupPhaseStep = (typeof SETUP_PHASE_STEPS)[number];

export function nextStep(
  step: SetupPhaseStep,
  steps: readonly SetupPhaseStep[],
): SetupPhaseStep | null {
  const i = steps.indexOf(step);
  return i < 0 ? null : (steps[i + 1] ?? null);
}

export function previousStep(
  step: SetupPhaseStep,
  steps: readonly SetupPhaseStep[],
): SetupPhaseStep | null {
  const i = steps.indexOf(step);
  return i > 0 ? (steps[i - 1] ?? null) : null;
}

/** A route's `[step]`, or null when it names no step. */
export function parseStep(
  value: string | string[] | undefined,
): SetupPhaseStep | null {
  return typeof value === "string" &&
    (SETUP_PHASE_STEPS as readonly string[]).includes(value)
    ? (value as SetupPhaseStep)
    : null;
}

/**
 * The step setup opens on: the stored one; step 1 when setup was left for
 * later before step 1 was saved (no step). Null once finished.
 */
export function resumeStep(
  state: SetupState,
  steps: readonly SetupPhaseStep[],
): SetupPhaseStep | null {
  if (state.doneAt !== null) return null;
  const step = state.step ?? SETUP_PHASE_STEPS[0];
  return steps.includes(step) ? step : (steps[steps.length - 1] ?? null);
}

/**
 * Where the app opens on launch (setup.md § Entry points: "when no setup
 * exists"): step 1, while step 1 hasn't been saved. A setup left halfway is
 * resumed from Home's and Plan's empty states (_Reprendre les premiers pas_,
 * `resumeStep`), not on launch. Mirrors the web's `firstRunRedirect`.
 */
export function launchRedirect(state: SetupState): string | null {
  const first = SETUP_PHASE_STEPS[0];
  return state.doneAt === null && state.step === first
    ? `/setup/${first}`
    : null;
}

/**
 * Leaving setup (`close`, the web's _Terminer plus tard_) before step 1 is
 * done marks setup as left for later (no step, not done: Home resumes it at
 * step 1), so the app stops opening it on launch. Further on, the stored step stays as it is.
 */
export function finishLaterPatch(state: SetupState): SetupPatch | null {
  return state.doneAt === null && state.step === SETUP_PHASE_STEPS[0]
    ? { step: null }
    : null;
}

/** _Étape 5 sur 6_ (09-content § Setup progress). */
export function stepLabel(
  step: SetupPhaseStep,
  steps: readonly SetupPhaseStep[],
): string {
  return `Étape ${steps.indexOf(step) + 1} sur ${steps.length}`;
}

/** Each step's title (setup.md § Steps), the h1. */
export const STEP_TITLES: Record<SetupPhaseStep, string> = {
  "start-day": "Quand commence ton mois\u202f?",
  accounts: "Tes comptes aujourd’hui",
  pots: "Tes poches",
  groups: "Tes groupes",
  lines: "Ton plan",
  already: FIRST_MONTH_COPY.title,
};

/** The step names (09-content § Setup), for the skip announcement. */
export const STEP_NAMES: Record<SetupPhaseStep, string> = {
  "start-day": "Début du mois",
  accounts: "Comptes",
  pots: "Poches",
  groups: "Groupes",
  lines: "Lignes",
  already: "À venir",
};

/**
 * The steps behind `step` left with _Passer_, as the data shows them:
 * _Poches_ passed with a savings account and no pot. (_Lignes_, the other
 * optional step, leaves nothing to tell apart.)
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
 * 203,32 € sans poche_, or the error when the pots hold more than the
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
    text: `${account.name}\u00a0: ${formatMoney(account.balance, { centsMode: "always" })}, dont ${formatMoney(rest, { centsMode: "always" })} sans poche`,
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
  /** The lines a stored group holds: with any, it can't be removed here. */
  usedBy: number;
};

const lookOf = (g: Group): GroupLook => ({
  name: g.name,
  icon: g.icon,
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
    usedBy: existing
      ? lines.filter((l) => l.groupId === existing.id).length
      : 0,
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

/**
 * The list as it was edited and not saved yet, against the groups and lines
 * there are now (setup.md § States): a group that got a line since is ticked
 * and locked, one made since is added, and one gone since keeps only its
 * unticked box.
 */
export function resumeGroupItems(
  edited: readonly GroupItem[],
  groups: readonly Group[],
  lines: readonly { groupId: string }[],
): GroupItem[] {
  const now = new Map(
    initialGroupItems(groups, lines).flatMap((item) =>
      item.existing ? [[item.existing.id, item] as const] : [],
    ),
  );
  const items = edited.flatMap((item): GroupItem[] => {
    const stored = item.id === null ? undefined : now.get(item.id);
    if (stored) {
      const { existing, usedBy } = stored;
      return [
        { ...item, existing, usedBy, checked: item.checked || usedBy > 0 },
      ];
    }
    if (!item.existing) return [item];
    return item.checked
      ? []
      : [{ ...item, id: null, existing: null, usedBy: 0 }];
  });
  const listed = new Set(items.map((i) => i.id));
  return [...items, ...[...now.values()].filter((i) => !listed.has(i.id))];
}
