// _Découvrir Pocket_ (onboarding design § Découvrir Pocket): every feature by
// section, and whether it was already tried. Each app maps a key to its place.
import type { LocalState } from "../../local/types";
import type { DiscoveryRecord } from "./discovery";

export const FEATURE_KEYS = [
  "lines",
  "month",
  "subscriptions",
  "yearly",
  "project",
  "expense",
  "test",
  "tags",
  "search",
  "day",
  "upcoming",
  "reports",
  "checkIn",
  "close",
  "words",
  "devices",
  "export",
] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];

export type Feature = {
  key: FeatureKey;
  icon: string;
  title: string;
  detail: string;
};

const f = (
  key: FeatureKey,
  icon: string,
  title: string,
  detail: string,
): Feature => ({ key, icon, title, detail });

export const FEATURES: readonly {
  title: string;
  features: readonly Feature[];
}[] = [
  {
    title: "Prévoir",
    features: [
      f(
        "lines",
        "edit_note",
        "Les lignes de ton plan",
        "ce qui revient chaque mois",
      ),
      f(
        "month",
        "event_repeat",
        "Un mois différent",
        "change un montant pour un seul mois",
      ),
      f(
        "subscriptions",
        "subscriptions",
        "Abonnements",
        "leur total, et le prochain paiement",
      ),
      f(
        "yearly",
        "shield",
        "Une facture par an",
        "mise de côté un peu chaque mois",
      ),
      f("project", "flight", "Un projet", "un prix, et le mois où tu peux"),
    ],
  },
  {
    title: "Noter",
    features: [
      f("expense", "add", "Ajouter une dépense", "un montant, une ligne"),
      f("test", "shopping_bag", "Tester un achat", "avant de payer"),
      f("tags", "sell", "Étiquettes", "le total d’un voyage"),
      f("search", "search", "Recherche", "un nom, un montant, un mois"),
    ],
  },
  {
    title: "Voir",
    features: [
      f(
        "day",
        "account_balance",
        "Le solde d’un jour",
        "du doigt sur la courbe",
      ),
      f("upcoming", "calendar_month", "À venir", "les douze prochains mois"),
      f(
        "reports",
        "bar_chart",
        "Rapports",
        "ce qui change d’un mois à l’autre",
      ),
    ],
  },
  {
    title: "Faire le point",
    features: [
      f(
        "checkIn",
        "checklist",
        "Point de la semaine",
        "deux minutes le dimanche",
      ),
      f(
        "close",
        "savings",
        "Clôture",
        "le reste va dans une poche, ou au mois suivant",
      ),
    ],
  },
  {
    title: "Garder",
    features: [
      f("words", "key", "Tes 12 mots", "la seule clé de ton budget"),
      f("devices", "devices", "Autres appareils", "le même budget partout"),
      f("export", "download", "Exporter", "tout, quand tu veux"),
    ],
  },
];

export const DISCOVER_COPY = {
  title: "Découvrir Pocket",
  rowDetail: "Le tour, et tout ce que Pocket sait faire",
  back: "Retour",
  again: "Refaire le tour",
  againDetail: "cinq gestes, une minute",
  help: "À l’encre, ce que tu as déjà essayé.",
  tried: "déjà essayé",
} as const;

/** What a finished tour gesture tried (gestures 2 to 5). */
export const TOUR_TRIES: readonly (FeatureKey | null)[] = [
  null,
  "lines",
  "expense",
  "test",
  "upcoming",
];

/**
 * The features in ink: done on this device, or already in the budget.
 * `wordsNoted`: the 12 words were confirmed (the app's keys know).
 */
export function triedFeatures(
  state: LocalState,
  record: DiscoveryRecord,
  { wordsNoted = false }: { wordsNoted?: boolean } = {},
): ReadonlySet<FeatureKey> {
  const tried = new Set<FeatureKey>();
  for (const key of record.tried) if (key !== "colour") tried.add(key);
  const lines = state.all("line");
  if (lines.length > 0) tried.add("lines");
  if (lines.some((l) => l.frequency === "yearly")) tried.add("yearly");
  if (
    state
      .all("lineOverride")
      .some((o) => o.instalmentIndex === undefined || o.instalmentEdited)
  )
    tried.add("month");
  const spent = state.all("transaction");
  if (spent.some((t) => t.type === "expense" && t.source === "manual"))
    tried.add("expense");
  if (spent.some((t) => t.tags.length > 0)) tried.add("tags");
  if (state.all("checkIn").length > 0) tried.add("checkIn");
  if (state.all("monthClose").length > 0) tried.add("close");
  if (state.all("device").filter((d) => d.revokedAt === null).length > 1)
    tried.add("devices");
  if (wordsNoted) tried.add("words");
  return tried;
}
