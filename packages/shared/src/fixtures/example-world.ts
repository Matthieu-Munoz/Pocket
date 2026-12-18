// The example world: the design's example data as domain objects, the golden
// input for engine tests, the dev seed (`pnpm db:seed`) and UI work.
//
// Canonical source: docs/design/components/pocket-components.md#example-data,
// with the details from docs/design/screens/README.md#example-data, home.md,
// activity.md, accounts.md, month-close.md and reports.md.
//
// What the fixture carries, and what it leaves out:
// - Today is Thursday 10 December 2026, budget month 2026-12 (5 Dec → 4 Jan).
// - History starts on 1 December 2026: every account's `startingBalance` is its
//   balance that morning (`startingDate` 2026-12-01), so balance = starting
//   balance + the world's transactions (minus `baselineExcludes`, below).
//   Earlier months (juillet to novembre) exist only as closed months with their
//   snapshots; their transactions are not in the fixture.
// - Juillet to octobre snapshots have per-line rows at plan (`atPlan`): the
//   design gives their report figures, not their line detail, so the rest of
//   Dépenses is hors plan.
// - Ordinateur (instalment, 4 × 300 €) illustrates the instalment components
//   only. Its line and its two payments are in the world, but it is left out of
//   every baseline figure: hero, Activity, balances, margins, reports. Consumers
//   drop `baselineExcludes` lines and their transactions before computing.
import { z } from "zod";
import {
  accountSchema,
  carriedEntrySchema,
  groupSchema,
  lineOverrideSchema,
  lineSchema,
  monthCloseSchema,
  monthStartRuleSchema,
  pendingTransferSchema,
  potSchema,
  settingsSchema,
  tagSchema,
  transactionSchema,
} from "../domain";
import {
  type Id,
  type IsoDate,
  idSchema,
  isoDateSchema,
  type MonthKey,
} from "../domain/primitives";
import { DEFAULT_REMINDERS } from "../domain/settings";
import { budgetMonthOf, type MonthStartRule } from "../engine/calendar";

/** Stable hand-written UUIDs (version 7 layout), readable by entity: 01xx accounts, 02xx pots… */
const uid = (hex: string) =>
  `01939a00-0000-7000-8000-${hex.padStart(12, "0")}` as Id;

export const exampleIds = {
  settings: uid("1"),
  accounts: {
    compteCourant: uid("101"),
    livretA: uid("102"),
    carteTitresRestaurant: uid("103"),
    especes: uid("104"),
    pretAuto: uid("105"),
    pretEtudiant: uid("106"),
  },
  pots: {
    voyage: uid("201"),
    epargneGenerale: uid("202"),
    provision: uid("203"),
  },
  groups: {
    logement: uid("301"),
    courses: uid("302"),
    transport: uid("303"),
    abonnements: uid("304"),
    sorties: uid("305"),
    sante: uid("306"),
    animaux: uid("307"),
    cadeaux: uid("308"),
    epargne: uid("309"),
    revenus: uid("30a"),
    prets: uid("30b"),
  },
  lines: {
    loyer: uid("401"),
    electricite: uid("402"),
    courses: uid("403"),
    assuranceAuto: uid("404"),
    carburant: uid("405"),
    telephone: uid("406"),
    netflix: uid("407"),
    stockageEnLigne: uid("408"),
    sorties: uid("409"),
    coiffeur: uid("40a"),
    animaux: uid("40b"),
    cadeaux: uid("40c"),
    voyage: uid("40d"),
    epargneGenerale: uid("40e"),
    provision: uid("40f"),
    salaire: uid("410"),
    titresRestaurant: uid("411"),
    ordinateur: uid("412"),
    pretAuto: uid("413"),
    pretEtudiant: uid("414"),
  },
  transactions: {
    billetsDeTrain: uid("601"),
    horsPlanApresCloture: uid("602"),
    salaire: uid("603"),
    titresRestaurant: uid("604"),
    loyer: uid("605"),
    virementVoyage: uid("606"),
    virementEpargneGenerale: uid("607"),
    coursesDimanche: uid("608"),
    cadeaux: uid("609"),
    cordonnerie: uid("60a"),
    quincaillerie: uid("60b"),
    virementResteNovembre: uid("60c"),
    sortiesResto: uid("60d"),
    coursesMardi: uid("60e"),
    ordinateurNovembre: uid("60f"),
    ordinateurDecembre: uid("610"),
    sortiesCine: uid("611"),
    carburant: uid("612"),
    pharmacie: uid("613"),
    pretAuto: uid("614"),
    croquettes: uid("615"),
  },
  tags: {
    anniversaireLea: uid("701"),
  },
  pendingTransfers: {
    voyageBilletsDeTrain: uid("801"),
    resteNovembre: uid("802"),
  },
  carried: {
    resteAout: uid("901"),
    reportCadeaux: uid("902"),
    modifieApresCloture: uid("903"),
  },
  closes: {
    juillet: uid("a01"),
    aout: uid("a02"),
    septembre: uid("a03"),
    octobre: uid("a04"),
    novembre: uid("a05"),
  },
} as const;

const A = exampleIds.accounts;
const P = exampleIds.pots;
const G = exampleIds.groups;
const L = exampleIds.lines;
const T = exampleIds.transactions;

const SETUP = "2026-07-05T19:00:00.000Z";
const stamps = (createdAt: string, updatedAt = createdAt) => ({
  createdAt,
  updatedAt,
});

// ---- accounts and pots (balances on the morning of 1 December 2026) ----

const account = (
  id: Id,
  name: string,
  kind: string,
  startingBalance: number,
  sortOrder: number,
) => ({
  id,
  name,
  kind,
  startingBalance,
  startingDate: "2026-12-01",
  sortOrder,
  archivedAt: null,
  ...stamps(SETUP, "2026-12-01T07:00:00.000Z"),
});

const accounts = [
  account(A.compteCourant, "Compte courant", "current", 92715, 0),
  account(A.livretA, "Livret A", "savings", 577360, 1),
  account(
    A.carteTitresRestaurant,
    "Carte titres-restaurant",
    "mealVoucher",
    2780,
    2,
  ),
  account(A.especes, "Espèces", "cash", 4000, 3),
  // Loans: what is still owed. Prêt auto pays 216 € on the 10th (paid today),
  // Prêt étudiant 95 € on the 15th (not yet).
  account(A.pretAuto, "Prêt auto", "loan", 345600, 4),
  account(A.pretEtudiant, "Prêt étudiant", "loan", 123500, 5),
];

const pots = [
  {
    id: P.voyage,
    accountId: A.livretA,
    name: "Voyage",
    icon: "flight",
    startingBalance: 147360,
    targetAmount: 300000,
    targetMonth: "2027-06",
    sortOrder: 0,
    archivedAt: null,
    ...stamps(SETUP, "2026-12-01T07:00:00.000Z"),
  },
  {
    id: P.epargneGenerale,
    accountId: A.livretA,
    name: "Épargne générale",
    icon: "savings",
    startingBalance: 398000,
    targetAmount: null,
    targetMonth: null,
    sortOrder: 1,
    archivedAt: null,
    ...stamps(SETUP, "2026-12-01T07:00:00.000Z"),
  },
  {
    // Set-aside for Assurance auto (350 € on 30 July): 4 × 29,17 € since August.
    id: P.provision,
    accountId: A.livretA,
    name: "Provision assurance auto",
    icon: "directions_car",
    startingBalance: 11668,
    targetAmount: 35000,
    targetMonth: "2027-07",
    sortOrder: 2,
    archivedAt: null,
    ...stamps("2026-08-02T10:00:00.000Z", "2026-12-01T07:00:00.000Z"),
  },
];

// ---- groups, in plan order ----

const group = (
  id: Id,
  name: string,
  color: string,
  icon: string,
  sortOrder: number,
) => ({
  id,
  name,
  icon,
  color,
  sortOrder,
  archivedAt: null,
  ...stamps(SETUP),
});

const groups = [
  group(G.logement, "Logement", "ardoise", "cottage", 0),
  group(G.courses, "Courses", "menthe", "shopping_cart", 1),
  group(G.transport, "Transport", "bleuet", "directions_car", 2),
  group(G.abonnements, "Abonnements", "lilas", "subscriptions", 3),
  group(G.sorties, "Sorties", "abricot", "local_bar", 4),
  group(G.sante, "Santé", "lagon", "medical_services", 5),
  group(G.animaux, "Animaux", "cacao", "pets", 6),
  group(G.cadeaux, "Cadeaux", "pivoine", "redeem", 7),
  group(G.epargne, "Épargne", "mimosa", "savings", 8),
  group(G.revenus, "Revenus", "olive", "payments", 9),
  group(G.prets, "Prêts", "ardoise", "account_balance", 10),
];

// ---- lines ----

type LineInput = {
  id: Id;
  icon?: string;
  groupId: Id;
  name: string;
  kind: "income" | "bill" | "spending" | "savings";
  amount: number;
  sortOrder: number;
  frequency?: string;
  anchorMonth?: string;
  dueDay?: number | null;
  startMonth?: string;
  endMonth?: string | null;
  automatic?: boolean;
  subscription?: boolean;
  rollover?: boolean;
  defaultAccountId?: Id | null;
  potId?: Id | null;
  paidFromPotId?: Id | null;
  loanAccountId?: Id | null;
  instalmentTotal?: number | null;
  instalmentCount?: number | null;
  weekDay?: number | null;
  createdAt?: string;
};

const line = ({
  startMonth = "2026-07",
  createdAt = SETUP,
  ...l
}: LineInput) => ({
  frequency: "monthly",
  // Courses keeps no day: every golden figure stays days ÷ 7 (owner round).
  weekDay: null,
  anchorMonth: startMonth,
  dueDay: null,
  endMonth: null,
  automatic: false,
  subscription: false,
  rollover: false,
  defaultAccountId: null,
  potId: null,
  paidFromPotId: null,
  loanAccountId: null,
  instalmentTotal: null,
  instalmentCount: null,
  archivedAt: null,
  ...l,
  startMonth,
  ...stamps(createdAt),
});

const lines = [
  // Logement
  line({
    id: L.loyer,
    groupId: G.logement,
    name: "Loyer",
    kind: "bill",
    amount: 78000,
    dueDay: 5,
    startMonth: "2026-01",
    automatic: true,
    defaultAccountId: A.compteCourant,
    sortOrder: 0,
  }),
  line({
    id: L.electricite,
    groupId: G.logement,
    name: "Électricité",
    kind: "bill",
    amount: 6800,
    dueDay: 10,
    defaultAccountId: A.compteCourant,
    sortOrder: 1,
  }),
  // Courses: 35 € a week, 155 € in a 31-day month
  line({
    id: L.courses,
    groupId: G.courses,
    name: "Courses",
    kind: "spending",
    amount: 3500,
    frequency: "weekly",
    defaultAccountId: A.carteTitresRestaurant,
    sortOrder: 0,
  }),
  // Transport: the yearly car insurance is paid by its provision
  line({
    id: L.assuranceAuto,
    groupId: G.transport,
    name: "Assurance auto",
    kind: "bill",
    amount: 35000,
    frequency: "yearly",
    anchorMonth: "2027-07",
    dueDay: 30,
    startMonth: "2026-08",
    automatic: true,
    defaultAccountId: A.compteCourant,
    paidFromPotId: P.provision,
    sortOrder: 0,
    createdAt: "2026-08-02T10:00:00.000Z",
  }),
  line({
    id: L.carburant,
    groupId: G.transport,
    name: "Carburant",
    kind: "spending",
    amount: 8000,
    sortOrder: 1,
  }),
  // Abonnements
  line({
    id: L.telephone,
    groupId: G.abonnements,
    name: "Téléphone",
    kind: "bill",
    amount: 1599,
    dueDay: 12,
    automatic: true,
    subscription: true,
    defaultAccountId: A.compteCourant,
    sortOrder: 0,
  }),
  line({
    id: L.netflix,
    groupId: G.abonnements,
    name: "Netflix",
    kind: "bill",
    amount: 1349,
    dueDay: 15,
    automatic: true,
    subscription: true,
    defaultAccountId: A.compteCourant,
    sortOrder: 1,
  }),
  line({
    id: L.stockageEnLigne,
    groupId: G.abonnements,
    name: "Stockage en ligne",
    kind: "bill",
    amount: 2999,
    frequency: "yearly",
    anchorMonth: "2027-03",
    dueDay: 20,
    automatic: true,
    subscription: true,
    defaultAccountId: A.compteCourant,
    sortOrder: 2,
  }),
  // Day-to-day spending
  line({
    id: L.sorties,
    groupId: G.sorties,
    name: "Sorties",
    kind: "spending",
    amount: 6000,
    sortOrder: 0,
  }),
  line({
    id: L.coiffeur,
    groupId: G.sante,
    name: "Coiffeur",
    icon: "content_cut",
    kind: "spending",
    amount: 2500,
    sortOrder: 0,
  }),
  line({
    id: L.animaux,
    groupId: G.animaux,
    name: "Animaux",
    kind: "spending",
    amount: 4000,
    sortOrder: 0,
  }),
  line({
    id: L.cadeaux,
    groupId: G.cadeaux,
    name: "Cadeaux",
    kind: "spending",
    amount: 12000,
    rollover: true,
    sortOrder: 0,
  }),
  // Épargne: transfers from the current account into Livret A's pots
  line({
    id: L.voyage,
    groupId: G.epargne,
    name: "Voyage",
    kind: "savings",
    amount: 20000,
    dueDay: 5,
    endMonth: "2027-06",
    defaultAccountId: A.compteCourant,
    potId: P.voyage,
    sortOrder: 0,
  }),
  line({
    id: L.epargneGenerale,
    groupId: G.epargne,
    name: "Épargne générale",
    kind: "savings",
    amount: 10000,
    dueDay: 5,
    defaultAccountId: A.compteCourant,
    potId: P.epargneGenerale,
    sortOrder: 1,
  }),
  line({
    id: L.provision,
    groupId: G.epargne,
    name: "Provision assurance auto",
    kind: "savings",
    amount: 2917,
    dueDay: 28,
    startMonth: "2026-08",
    defaultAccountId: A.compteCourant,
    potId: P.provision,
    sortOrder: 2,
    createdAt: "2026-08-02T10:00:00.000Z",
  }),
  // Revenus
  line({
    id: L.salaire,
    groupId: G.revenus,
    name: "Salaire",
    kind: "income",
    amount: 240000,
    dueDay: 5,
    defaultAccountId: A.compteCourant,
    sortOrder: 0,
  }),
  line({
    id: L.titresRestaurant,
    groupId: G.revenus,
    name: "Titres-restaurant",
    icon: "restaurant",
    kind: "income",
    amount: 18000,
    dueDay: 5,
    defaultAccountId: A.carteTitresRestaurant,
    sortOrder: 1,
  }),
  // Prêts: Ordinateur (illustration only, see baselineExcludes), then the two loans
  line({
    id: L.ordinateur,
    groupId: G.prets,
    name: "Ordinateur",
    kind: "bill",
    amount: 30000,
    dueDay: 8,
    startMonth: "2026-11",
    endMonth: "2027-02",
    automatic: true,
    defaultAccountId: A.compteCourant,
    instalmentTotal: 120000,
    instalmentCount: 4,
    sortOrder: 0,
    createdAt: "2026-11-02T18:00:00.000Z",
  }),
  line({
    id: L.pretAuto,
    groupId: G.prets,
    name: "Prêt auto",
    icon: "directions_car",
    kind: "bill",
    amount: 21600,
    dueDay: 10,
    startMonth: "2024-04",
    endMonth: "2028-03",
    automatic: true,
    defaultAccountId: A.compteCourant,
    loanAccountId: A.pretAuto,
    sortOrder: 1,
  }),
  line({
    id: L.pretEtudiant,
    groupId: G.prets,
    name: "Prêt étudiant",
    icon: "school",
    kind: "bill",
    amount: 9500,
    dueDay: 15,
    startMonth: "2025-01",
    endMonth: "2027-12",
    automatic: true,
    defaultAccountId: A.compteCourant,
    loanAccountId: A.pretEtudiant,
    sortOrder: 2,
  }),
];

// ---- transactions, from 1 December 2026 ----

type TxInput = {
  id: Id;
  type: string;
  amount: number;
  date: string;
  accountId: Id;
  lineId?: Id | null;
  description?: string | null;
  toAccountId?: Id | null;
  toPotId?: Id | null;
  paidFromPotId?: Id | null;
  source?: "manual" | "automatic" | "due";
  tags?: string[];
  createdAt?: string;
};

/** The example world's budget months start on the 5th. */
const RULES: MonthStartRule[] = [
  { fromMonth: "2026-07" as MonthKey, startDay: 5 },
];

const tx = ({ source = "manual", createdAt, ...t }: TxInput) => {
  const at =
    createdAt ??
    `${t.date}T${source === "automatic" ? "05:00" : "18:00"}:00.000Z`;
  return {
    countsFor: null,
    potId: null,
    toAccountId: null,
    toPotId: null,
    lineId: null,
    description: null,
    name: null,
    emoji: null,
    paidFromPotId: null,
    tags: [],
    beforePocket: false,
    source,
    // The budget month the occurrence belongs to, not the calendar month.
    occurrenceMonth:
      source === "manual" ? null : budgetMonthOf(t.date as IsoDate, RULES),
    deletedAt: null,
    clientOpId: null,
    ...t,
    ...stamps(at),
  };
};

const transactions = [
  // Novembre (budget month 2026-11, closed on the 5th)
  tx({
    id: T.ordinateurNovembre,
    type: "expense",
    amount: 30000,
    date: "2026-11-08",
    accountId: A.compteCourant,
    lineId: L.ordinateur,
    source: "automatic",
  }),
  // Train tickets paid with the Voyage pot: 180 € à reprendre
  tx({
    id: T.billetsDeTrain,
    type: "expense",
    amount: 18000,
    date: "2026-12-01",
    accountId: A.compteCourant,
    paidFromPotId: P.voyage,
    description: "Billets de train",
  }),
  // Forgotten hors plan expense dated 3 December, added on the 8th, after novembre's close
  tx({
    id: T.horsPlanApresCloture,
    type: "expense",
    amount: 1200,
    date: "2026-12-03",
    accountId: A.compteCourant,
    createdAt: "2026-12-08T19:05:00.000Z",
  }),
  // Samedi 5 décembre
  tx({
    id: T.salaire,
    type: "income",
    amount: 240000,
    date: "2026-12-05",
    accountId: A.compteCourant,
    lineId: L.salaire,
    source: "due",
  }),
  tx({
    id: T.titresRestaurant,
    type: "income",
    amount: 18000,
    date: "2026-12-05",
    accountId: A.carteTitresRestaurant,
    lineId: L.titresRestaurant,
    source: "due",
  }),
  tx({
    id: T.loyer,
    type: "expense",
    amount: 78000,
    date: "2026-12-05",
    accountId: A.compteCourant,
    lineId: L.loyer,
    source: "automatic",
  }),
  tx({
    id: T.virementVoyage,
    type: "transfer",
    amount: 20000,
    date: "2026-12-05",
    accountId: A.compteCourant,
    toAccountId: A.livretA,
    toPotId: P.voyage,
    lineId: L.voyage,
    source: "due",
  }),
  tx({
    id: T.virementEpargneGenerale,
    type: "transfer",
    amount: 10000,
    date: "2026-12-05",
    accountId: A.compteCourant,
    toAccountId: A.livretA,
    toPotId: P.epargneGenerale,
    lineId: L.epargneGenerale,
    source: "due",
  }),
  // Dimanche 6 décembre: 122,40 €
  tx({
    id: T.coursesDimanche,
    type: "expense",
    amount: 4230,
    date: "2026-12-06",
    accountId: A.carteTitresRestaurant,
    lineId: L.courses,
  }),
  tx({
    id: T.cadeaux,
    type: "expense",
    amount: 4500,
    date: "2026-12-06",
    accountId: A.compteCourant,
    lineId: L.cadeaux,
  }),
  tx({
    id: T.cordonnerie,
    type: "expense",
    amount: 1400,
    date: "2026-12-06",
    accountId: A.compteCourant,
    description: "Cordonnerie",
  }),
  tx({
    id: T.quincaillerie,
    type: "expense",
    amount: 2110,
    date: "2026-12-06",
    accountId: A.compteCourant,
    description: "Quincaillerie",
  }),
  // Lundi 7 décembre: novembre's leftover moved to Voyage (C’est fait)
  tx({
    id: T.virementResteNovembre,
    type: "transfer",
    amount: 12640,
    date: "2026-12-07",
    accountId: A.compteCourant,
    toAccountId: A.livretA,
    toPotId: P.voyage,
  }),
  // Mardi 8 décembre: 64,00 €
  tx({
    id: T.ordinateurDecembre,
    type: "expense",
    amount: 30000,
    date: "2026-12-08",
    accountId: A.compteCourant,
    lineId: L.ordinateur,
    source: "automatic",
  }),
  tx({
    id: T.sortiesResto,
    type: "expense",
    amount: 4200,
    date: "2026-12-08",
    accountId: A.compteCourant,
    lineId: L.sorties,
    description: "Resto",
    tags: ["Anniversaire Léa"],
    createdAt: "2026-12-08T20:14:00.000Z",
  }),
  tx({
    id: T.coursesMardi,
    type: "expense",
    amount: 2200,
    date: "2026-12-08",
    accountId: A.carteTitresRestaurant,
    lineId: L.courses,
  }),
  // Hier, mercredi 9 décembre: 95,40 €
  tx({
    id: T.sortiesCine,
    type: "expense",
    amount: 3800,
    date: "2026-12-09",
    accountId: A.compteCourant,
    lineId: L.sorties,
    description: "Ciné avec Léa",
  }),
  tx({
    id: T.carburant,
    type: "expense",
    amount: 5000,
    date: "2026-12-09",
    accountId: A.compteCourant,
    lineId: L.carburant,
  }),
  tx({
    id: T.pharmacie,
    type: "expense",
    amount: 740,
    date: "2026-12-09",
    accountId: A.compteCourant,
    description: "Pharmacie",
  }),
  // Aujourd’hui, jeudi 10 décembre: 228,90 € (Prêt auto logged itself this morning)
  tx({
    id: T.pretAuto,
    type: "expense",
    amount: 21600,
    date: "2026-12-10",
    accountId: A.compteCourant,
    lineId: L.pretAuto,
    source: "automatic",
  }),
  tx({
    id: T.croquettes,
    type: "expense",
    amount: 1290,
    date: "2026-12-10",
    accountId: A.compteCourant,
    lineId: L.animaux,
    description: "Croquettes",
    createdAt: "2026-12-10T08:40:00.000Z",
  }),
];

// ---- novembre's rows (the dev seed and the close tests) ----

/** Stable ids for novembre's rows: 0620 onwards. */
const novId = (i: number) => uid((0x620 + i).toString(16));

const settledNov = (
  lineId: Id,
  type: "income" | "expense" | "transfer",
  amount: number,
  date: string,
  extra: Partial<TxInput> = {},
): Omit<TxInput, "id"> => ({
  type,
  amount,
  date,
  accountId: A.compteCourant,
  lineId,
  source: "due",
  ...extra,
});
const savingsNov = (lineId: Id, potId: Id, amount: number, date: string) =>
  settledNov(lineId, "transfer", amount, date, {
    toAccountId: A.livretA,
    toPotId: potId,
  });
const spentNov = (
  amount: number,
  date: string,
  lineId: Id | null = null,
): Omit<TxInput, "id"> => ({
  type: "expense",
  amount,
  date,
  accountId: A.compteCourant,
  lineId,
});

/**
 * Novembre's rows (5 nov. → 4 déc.) behind month-close.md § The example: the
 * world keeps novembre as its stored close; these let the server and the
 * engine recompute it to the same figures, so a late change in novembre
 * carries its net (−12 €) and not the whole month. Income, bills and savings
 * at plan except Électricité (71,20 €, validated at the close), the spending
 * lines' real figures, and six hors plan expenses for 512,05 €. Billets de
 * train (pot-paid, dated 1 December) is in the world already and counts for
 * novembre at 0. Dated before the accounts' starting date (1 December), so no
 * balance moves. `pnpm db:seed` stores them; the close tests add them.
 */
export const exampleNovembreTransactions = z.array(transactionSchema).parse(
  [
    settledNov(L.salaire, "income", 240000, "2026-11-05"),
    settledNov(L.titresRestaurant, "income", 18000, "2026-11-05", {
      accountId: A.carteTitresRestaurant,
    }),
    settledNov(L.loyer, "expense", 78000, "2026-11-05"),
    settledNov(L.electricite, "expense", 7120, "2026-11-10"),
    settledNov(L.pretAuto, "expense", 21600, "2026-11-10"),
    settledNov(L.telephone, "expense", 1599, "2026-11-12"),
    settledNov(L.netflix, "expense", 1349, "2026-11-15"),
    settledNov(L.pretEtudiant, "expense", 9500, "2026-11-15"),
    savingsNov(L.voyage, P.voyage, 20000, "2026-11-05"),
    savingsNov(L.epargneGenerale, P.epargneGenerale, 10000, "2026-11-05"),
    savingsNov(L.provision, P.provision, 2917, "2026-11-28"),
    spentNov(8000, "2026-11-08", L.courses),
    spentNov(6130, "2026-11-22", L.courses),
    spentNov(7200, "2026-11-20", L.carburant),
    spentNov(4850, "2026-11-20", L.sorties),
    spentNov(3890, "2026-11-20", L.animaux),
    spentNov(9000, "2026-11-20", L.cadeaux),
    ...[20000, 12000, 9000, 5000, 3205, 2000].map((amount) =>
      spentNov(amount, "2026-11-25"),
    ),
  ].map((t, i) => tx({ id: novId(i), ...t })),
);

/** Électricité's novembre row: left out while novembre's bill is still _à valider_. */
export const exampleNovembreElectricite = novId(3);

const tags = [
  {
    id: exampleIds.tags.anniversaireLea,
    name: "Anniversaire Léa",
    ...stamps("2026-12-08T20:14:00.000Z"),
  },
];

// ---- pending transfers ----

const NOV_CLOSE = "2026-12-05T09:00:00.000Z";

const pendingTransfers = [
  {
    id: exampleIds.pendingTransfers.voyageBilletsDeTrain,
    kind: "potRepay",
    fromAccountId: A.livretA,
    fromPotId: P.voyage,
    toAccountId: A.compteCourant,
    toPotId: null,
    amount: 18000,
    sourceTransactionId: T.billetsDeTrain,
    sourceMonth: "2026-11",
    doneAt: null,
    transferTransactionId: null,
    ...stamps("2026-12-01T18:00:00.000Z"),
  },
  {
    id: exampleIds.pendingTransfers.resteNovembre,
    kind: "leftoverToPot",
    fromAccountId: A.compteCourant,
    fromPotId: null,
    toAccountId: A.livretA,
    toPotId: P.voyage,
    amount: 12640,
    sourceTransactionId: null,
    sourceMonth: "2026-11",
    doneAt: "2026-12-07T18:00:00.000Z",
    transferTransactionId: T.virementResteNovembre,
    ...stamps(NOV_CLOSE, "2026-12-07T18:00:00.000Z"),
  },
];

// ---- carried entries ----

const carried = [
  // Août's 188 € kept for septembre
  {
    id: exampleIds.carried.resteAout,
    intoMonth: "2026-09",
    amount: 18800,
    reason: "leftover",
    fromMonth: "2026-08",
    lineId: null,
    ...stamps("2026-09-05T09:00:00.000Z"),
  },
  // Into décembre: Cadeaux rollover +30 €, novembre modifié après clôture −12 €
  {
    id: exampleIds.carried.reportCadeaux,
    intoMonth: "2026-12",
    amount: 3000,
    reason: "rollover",
    fromMonth: "2026-11",
    lineId: L.cadeaux,
    ...stamps(NOV_CLOSE),
  },
  {
    id: exampleIds.carried.modifieApresCloture,
    intoMonth: "2026-12",
    amount: -1200,
    reason: "lateChange",
    fromMonth: "2026-11",
    lineId: null,
    ...stamps("2026-12-08T19:05:00.000Z"),
  },
];

// ---- closed months ----

const snapLine = (
  lineId: Id,
  kind: string,
  planned: number,
  actual = planned,
  rolloverCarry = 0,
) => ({
  lineId,
  kind,
  planned,
  actual,
  rolloverCarry,
});

const BILLS = 118848; // Loyer, Électricité, Téléphone, Netflix, Prêt auto, Prêt étudiant

/**
 * Juillet to octobre: the design gives their report figures, not their line
 * detail. Bills, income and savings are at plan; every spending line is at its
 * plan with no rollover carry (Courses: 155 € in 31 days, 150 € in 30); the
 * rest of the month's Dépenses is hors plan. The design gives no count of hors
 * plan expenses, so `unplannedCount` stays 0. Per-line rows so the year grid
 * and the reports have them (Phase 5, Task K2).
 */
const atPlan = (
  month: string,
  range: [string, string, number],
  f: {
    carriedIn: number;
    /** Spending lines and hors plan together, as the reports give them. */
    dayToDay: number;
    leftover: number;
    /** The provision's savings line starts in août. */
    provision: boolean;
  },
) => {
  const courses = range[2] === 31 ? 15500 : 15000;
  const lines = [
    snapLine(L.loyer, "bill", 78000),
    snapLine(L.electricite, "bill", 6800),
    snapLine(L.courses, "spending", courses),
    snapLine(L.carburant, "spending", 8000),
    snapLine(L.telephone, "bill", 1599),
    snapLine(L.netflix, "bill", 1349),
    snapLine(L.sorties, "spending", 6000),
    snapLine(L.coiffeur, "spending", 2500),
    snapLine(L.animaux, "spending", 4000),
    snapLine(L.cadeaux, "spending", 12000),
    snapLine(L.voyage, "savings", 20000),
    snapLine(L.epargneGenerale, "savings", 10000),
    ...(f.provision ? [snapLine(L.provision, "savings", 2917)] : []),
    snapLine(L.salaire, "income", 240000),
    snapLine(L.titresRestaurant, "income", 18000),
    snapLine(L.pretAuto, "bill", 21600),
    snapLine(L.pretEtudiant, "bill", 9500),
  ];
  const sum = (kind: string) =>
    lines.filter((l) => l.kind === kind).reduce((a, l) => a + l.actual, 0);
  const spending = sum("spending");
  return {
    month,
    range: { start: range[0], end: range[1], days: range[2] },
    income: 258000,
    carriedIn: f.carriedIn,
    bills: BILLS,
    savings: sum("savings"),
    spending,
    unplanned: f.dayToDay - spending,
    unplannedCount: 0,
    leftToSpend: f.leftover,
    rolloverCarried: 0,
    leftover: f.leftover,
    planned: {
      income: 258000,
      bills: BILLS,
      savings: sum("savings"),
      spending,
    },
    lines,
  };
};

// Novembre, as in docs/design/screens/month-close.md#the-example
const novembre = {
  month: "2026-11",
  range: { start: "2026-11-05", end: "2026-12-04", days: 30 },
  income: 258000,
  carriedIn: 0,
  bills: 119168,
  savings: 32917,
  spending: 39070,
  unplanned: 51205,
  unplannedCount: 6,
  leftToSpend: 15640,
  rolloverCarried: 3000,
  leftover: 12640,
  planned: { income: 258000, bills: BILLS, savings: 32917, spending: 47500 },
  lines: [
    snapLine(L.loyer, "bill", 78000),
    snapLine(L.electricite, "bill", 6800, 7120),
    snapLine(L.courses, "spending", 15000, 14130),
    snapLine(L.carburant, "spending", 8000, 7200),
    snapLine(L.telephone, "bill", 1599),
    snapLine(L.netflix, "bill", 1349),
    snapLine(L.sorties, "spending", 6000, 4850),
    snapLine(L.coiffeur, "spending", 2500, 0),
    snapLine(L.animaux, "spending", 4000, 3890),
    snapLine(L.cadeaux, "spending", 12000, 9000, 3000),
    snapLine(L.voyage, "savings", 20000),
    snapLine(L.epargneGenerale, "savings", 10000),
    snapLine(L.provision, "savings", 2917),
    snapLine(L.salaire, "income", 240000),
    snapLine(L.titresRestaurant, "income", 18000),
    snapLine(L.pretAuto, "bill", 21600),
    snapLine(L.pretEtudiant, "bill", 9500),
  ],
};

const close = (
  id: Id,
  closedAt: string,
  leftoverChoice: unknown,
  snapshot: unknown,
) => ({
  id,
  month: (snapshot as { month: string }).month,
  closedAt,
  reopenedAt: null,
  leftoverChoice,
  snapshot,
  ...stamps(closedAt),
});
const toVoyage = { kind: "pot", potId: P.voyage };

const closes = [
  close(
    exampleIds.closes.juillet,
    "2026-08-05T09:00:00.000Z",
    toVoyage,
    atPlan("2026-07", ["2026-07-05", "2026-08-04", 31], {
      carriedIn: 0,
      dayToDay: 95152,
      leftover: 14000,
      provision: false,
    }),
  ),
  close(
    exampleIds.closes.aout,
    "2026-09-05T09:00:00.000Z",
    { kind: "carry" },
    atPlan("2026-08", ["2026-08-05", "2026-09-04", 31], {
      carriedIn: 0,
      dayToDay: 87435,
      leftover: 18800,
      provision: true,
    }),
  ),
  close(
    exampleIds.closes.septembre,
    "2026-10-05T09:00:00.000Z",
    toVoyage,
    atPlan("2026-09", ["2026-09-05", "2026-10-04", 30], {
      carriedIn: 18800,
      dayToDay: 115535,
      leftover: 9500,
      provision: true,
    }),
  ),
  close(
    exampleIds.closes.octobre,
    "2026-11-05T09:00:00.000Z",
    toVoyage,
    atPlan("2026-10", ["2026-10-05", "2026-11-04", 31], {
      carriedIn: 0,
      dayToDay: 83135,
      leftover: 23100,
      provision: true,
    }),
  ),
  close(exampleIds.closes.novembre, NOV_CLOSE, toVoyage, novembre),
];

// ---- the world ----

export const exampleWorldSchema = z.object({
  today: isoDateSchema,
  rules: z.array(monthStartRuleSchema),
  settings: settingsSchema,
  accounts: z.array(accountSchema),
  pots: z.array(potSchema),
  groups: z.array(groupSchema),
  lines: z.array(lineSchema),
  overrides: z.array(lineOverrideSchema),
  transactions: z.array(transactionSchema),
  tags: z.array(tagSchema),
  pendingTransfers: z.array(pendingTransferSchema),
  carried: z.array(carriedEntrySchema),
  closes: z.array(monthCloseSchema),
  /** Lines left out of every baseline figure, with their transactions (Ordinateur). */
  baselineExcludes: z.array(idSchema),
});
export type ExampleWorld = z.infer<typeof exampleWorldSchema>;

/** Parsed on load, so a fixture that drifts from the schemas fails loudly. */
export const exampleWorld: ExampleWorld = exampleWorldSchema.parse({
  today: "2026-12-10",
  rules: RULES,
  settings: {
    id: exampleIds.settings,
    defaultAccountId: A.compteCourant,
    reminders: DEFAULT_REMINDERS,
    setupStep: null,
    setupDoneAt: SETUP,
    ...stamps("2026-07-05T18:30:00.000Z", SETUP),
  },
  accounts,
  pots,
  groups,
  lines,
  overrides: [],
  transactions,
  tags,
  pendingTransfers,
  carried,
  closes,
  baselineExcludes: [L.ordinateur],
});
