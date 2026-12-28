// The usual lines of setup's plan (onboarding design § Setup), and what each
// one saves: commands worked out against the state as it is, with ids chosen
// once when the sheet opens, so pressing again after a failure finishes the
// job and never makes a second copy.
import type { CommandInput } from "../../commands/types";
import type { Group, GroupColor } from "../../domain/groups";
import type { Line, LineKind } from "../../domain/lines";
import type { Cents, Id, IsoDate, MonthKey } from "../../domain/primitives";
import { dayOrdinal } from "../../format/words";
import type { LocalState } from "../../local/types";
import { defaultAutomatic } from "../line-kind-form";

export type StarterGroup = { name: string; icon: string; color: GroupColor };

/** The ten starter groups, with their fixed colors (02-color § Group colors). */
export const STARTER_GROUPS = [
  { name: "Logement", color: "ardoise", icon: "cottage" },
  { name: "Courses", color: "menthe", icon: "shopping_cart" },
  { name: "Transport", color: "bleuet", icon: "directions_car" },
  { name: "Abonnements", color: "lilas", icon: "subscriptions" },
  { name: "Sorties", color: "abricot", icon: "local_bar" },
  { name: "Santé", color: "lagon", icon: "medical_services" },
  { name: "Animaux", color: "cacao", icon: "pets" },
  { name: "Cadeaux", color: "pivoine", icon: "redeem" },
  { name: "Épargne", color: "mimosa", icon: "savings" },
  { name: "Revenus", color: "olive", icon: "payments" },
] as const satisfies readonly StarterGroup[];
type StarterName = (typeof STARTER_GROUPS)[number]["name"];

/** Made with the first loan; it doesn't count as a chosen group. */
const LOANS = "Prêts";

export type UsualKey =
  | "salaire"
  | "loyer"
  | "courses"
  | "electricite"
  | "telephone"
  | "transport"
  | "sorties"
  | "assurance"
  | "epargne";

export type UsualLine = {
  key: UsualKey;
  name: string;
  icon: string;
  color: GroupColor;
  group: StarterName;
  kind: LineKind;
  /** The day offered; null for one spent through the month. */
  day: number | null;
  subscription: boolean;
};

const usual = (
  key: UsualKey,
  name: string,
  icon: string,
  group: StarterName,
  kind: LineKind,
  day: number | null,
  subscription = false,
): UsualLine => {
  const color = STARTER_GROUPS.find((g) => g.name === group)?.color;
  return {
    key,
    name,
    icon,
    color: color ?? "ardoise",
    group,
    kind,
    day,
    subscription,
  };
};

export const USUAL_LINES: readonly UsualLine[] = [
  usual("salaire", "Salaire", "payments", "Revenus", "income", 5),
  usual("loyer", "Loyer", "cottage", "Logement", "bill", 5),
  usual("courses", "Courses", "shopping_cart", "Courses", "spending", null),
  usual("electricite", "Électricité", "bolt", "Logement", "bill", 10),
  usual(
    "telephone",
    "Téléphone",
    "smartphone",
    "Abonnements",
    "bill",
    12,
    true,
  ),
  usual(
    "transport",
    "Transport",
    "directions_car",
    "Transport",
    "spending",
    null,
  ),
  usual("sorties", "Sorties", "local_bar", "Sorties", "spending", null),
  usual("assurance", "Assurance", "shield", "Logement", "bill", 15),
  usual("epargne", "Épargne", "savings", "Épargne", "savings", 28),
];

/** _reçu le 5_, _prélevé le 1er_, _versé le 28_. */
export function usualDay(line: Pick<UsualLine, "kind">, day: number): string {
  const verb =
    line.kind === "income"
      ? "reçu"
      : line.kind === "savings"
        ? "versé"
        : "prélevé";
  return `${verb} le ${dayOrdinal(day)}`;
}

/** A day before or after, round the month. */
export const usualDayStep = (day: number, by: 1 | -1): number =>
  ((day - 1 + by + 31) % 31) + 1;

/**
 * The usual line a stored one is, or null: it reopens the short sheet only
 * while that sheet can say all of it (monthly, no end, no instalments, no
 * loan, no pot that pays it); anything else opens Plan's editor.
 */
export function usualOf(line: Line): UsualLine | null {
  const found = USUAL_LINES.find(
    (u) => u.name === line.name && u.kind === line.kind,
  );
  return found &&
    line.archivedAt === null &&
    line.frequency === "monthly" &&
    line.endMonth === null &&
    line.instalmentCount === null &&
    line.loanAccountId === null &&
    line.paidFromPotId === null &&
    !line.rollover &&
    !line.undated &&
    !line.catchesUnplanned
    ? found
    : null;
}

/** The usual lines not in the plan yet: the buttons shown. */
export function usualLeft(lines: readonly Line[]): UsualLine[] {
  const there = new Set(
    lines.filter((l) => l.archivedAt === null).map((l) => l.name),
  );
  return USUAL_LINES.filter((u) => !there.has(u.name));
}

/**
 * The ids one sheet's save takes, chosen when it opens (`newUsualIds`).
 * `groups` are the ten starters', the same for the whole step: a set cut
 * halfway by one sheet is finished by the next. `group` is for one group
 * alone, when the others were chosen before.
 */
export type UsualIds = {
  line: Id;
  pot: Id;
  account: Id;
  group: Id;
  groups: readonly Id[];
};

/** Chosen once when the step opens. */
export const newStarterIds = (newId: () => Id): readonly Id[] =>
  STARTER_GROUPS.map(() => newId());

export const newUsualIds = (
  newId: () => Id,
  groups: readonly Id[] = newStarterIds(newId),
): UsualIds => ({
  line: newId(),
  pot: newId(),
  account: newId(),
  group: newId(),
  groups,
});

/** Whether setup has groups of its own: _Prêts_ comes with a loan. */
const hasGroups = (state: LocalState) =>
  state.all("group").some((g) => g.name !== LOANS && g.archivedAt === null);

/**
 * The ten starter groups when there are none, exactly what the old _Groupes_
 * step saved untouched: them first, then _Prêts_. Nothing when some exist: a
 * setup stopped there keeps what was chosen. A press that failed halfway made
 * some of `ids`: the rest follow.
 */
export function starterGroupCommands(
  state: LocalState,
  ids: readonly Id[],
): CommandInput[] {
  const mine = new Set(ids);
  const started = state.all("group").some((g) => mine.has(g.id));
  if (hasGroups(state) && !started) return [];
  const make = STARTER_GROUPS.flatMap((look, sortOrder): CommandInput[] => {
    const id = ids[sortOrder];
    return id === undefined || state.get("group", id)
      ? []
      : [{ type: "group.create", body: { id, ...look, sortOrder } }];
  });
  const after = state
    .all("group")
    .filter((g) => !mine.has(g.id))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .flatMap((g, i): CommandInput[] => {
      const sortOrder = STARTER_GROUPS.length + i;
      return g.sortOrder === sortOrder
        ? []
        : [{ type: "group.patch", id: g.id, body: { sortOrder } }];
    });
  return [...make, ...after];
}

/** The live group a usual line goes in, by its starter name. */
const groupFor = (state: LocalState, u: UsualLine): Group | null =>
  state.all("group").find((g) => g.name === u.group && g.archivedAt === null) ??
  null;

/** Where _Épargne_ puts its money: a pot there is, or one made for it. */
export type SavingsPlace =
  | { kind: "pot"; id: Id; name: string }
  | { kind: "newPot"; accountId: Id }
  | { kind: "newAccount" };

export function savingsPlace(state: LocalState): SavingsPlace {
  const savings = state
    .all("account")
    .filter((a) => a.kind === "savings" && a.archivedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const live = new Set(savings.map((a) => a.id));
  const pots = state
    .all("pot")
    .filter((p) => p.archivedAt === null && live.has(p.accountId))
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const pot = pots.find((p) => p.name === "Épargne") ?? pots[0];
  if (pot) return { kind: "pot", id: pot.id, name: pot.name };
  const account = savings[0];
  return account
    ? { kind: "newPot", accountId: account.id }
    : { kind: "newAccount" };
}

export type UsualSave = {
  usual: UsualLine;
  amount: Cents;
  day: number | null;
  /** The stored line when its sheet was reopened. */
  line: Pick<Line, "id"> | null;
  /** The account Plan's editor would offer: the default one. */
  accountId: Id | null;
};

/**
 * What the short sheet saves: the starter groups with the first line, the
 * pot _Épargne_ needs (a savings line always feeds one), then the line. A
 * stored line only changes its amount and its day.
 */
export function usualLineCommands(
  state: LocalState,
  save: UsualSave,
  ids: UsualIds,
  at: { month: MonthKey; today: IsoDate },
): CommandInput[] {
  const { usual: u, amount, day } = save;
  const stored =
    save.line?.id ?? (state.get("line", ids.line) ? ids.line : null);
  if (stored !== null)
    return [
      {
        type: "line.patch",
        id: stored,
        body: { amount, ...(day === null ? {} : { dueDay: day }) },
      },
    ];

  const commands = starterGroupCommands(state, ids.groups);
  const at0 = STARTER_GROUPS.findIndex((g) => g.name === u.group);
  let groupId = groupFor(state, u)?.id;
  if (groupId === undefined) {
    const starter = ids.groups[at0] as Id;
    if (
      commands.some((c) => c.type === "group.create" && c.body.id === starter)
    )
      groupId = starter;
    else {
      // Groups were chosen before and this one wasn't: it comes with its line.
      groupId = ids.group;
      const look = STARTER_GROUPS[at0] as StarterGroup;
      commands.push({ type: "group.create", body: { id: groupId, ...look } });
    }
  }

  let potId: Id | null = null;
  if (u.kind === "savings") {
    const place = savingsPlace(state);
    if (place.kind === "pot") potId = place.id;
    else {
      potId = ids.pot;
      if (place.kind === "newAccount")
        commands.push({
          type: "account.create",
          body: {
            id: ids.account,
            name: "Compte épargne",
            kind: "savings",
            startingBalance: 0,
            startingDate: at.today,
          },
        });
      commands.push({
        type: "pot.create",
        body: {
          id: ids.pot,
          accountId: place.kind === "newPot" ? place.accountId : ids.account,
          name: "Épargne",
          icon: "savings",
          startingBalance: 0,
        },
      });
    }
  }

  const look = STARTER_GROUPS[at0];
  commands.push({
    type: "line.create",
    body: {
      id: ids.line,
      groupId,
      name: u.name,
      kind: u.kind,
      amount,
      frequency: "monthly",
      startMonth: at.month,
      dueDay: day,
      automatic: defaultAutomatic(u.kind),
      subscription: u.subscription,
      potId,
      defaultAccountId: save.accountId,
      // Its group's icon needs none of its own.
      ...(look?.icon === u.icon ? {} : { icon: u.icon }),
    },
  } as CommandInput);
  return commands;
}
