// The Pocket objects on the kit page, in the states of the Home prototype
// (Thursday 10 December 2026). A developer page: its words are the views'
// examples from docs/design/09-content.md.
import {
  type BarView,
  type FigureView,
  type Id,
  type PaceView,
  type PocketAccountRow,
  type SlipView,
  stackSlips,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { type ReactNode, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import {
  FigureButton,
  PaceRow,
  Pocket,
  PocketAccountRows,
  SlipStack,
  SpendingBars,
} from ".";

const noop = () => {};

const PACE: PaceView = {
  day: "19,53 €",
  week: "78,13 €",
  dayLabel: "Par jour, pendant 26 jours",
  weekLabel: "Jusqu’à dimanche, 4 jours",
  rows: [],
  spoken:
    "19 euros 53 par jour, 78 euros 13 jusqu’à dimanche. Voir ton rythme.",
};
const FIGURE: FigureView = {
  label: "Reste à dépenser",
  amount: 50785,
  text: "507,85 €",
  look: "swipe",
  under: [],
  pace: PACE,
  opens: "rest",
  spoken: "Reste à dépenser 507 euros 85. Voir le calcul.",
};
const SHORT: FigureView = {
  ...FIGURE,
  label: "Il manque",
  amount: -5215,
  text: "52,15 €",
  look: "short",
  under: ["pour tenir ton plan jusqu’au 4 janvier"],
  pace: null,
};
const ZERO: FigureView = {
  ...FIGURE,
  amount: 0,
  text: "0,00 €",
  look: "plain",
  under: ["Ton plan utilise tout le budget."],
  pace: null,
};
const FUTURE: FigureView = {
  ...FIGURE,
  label: "Reste prévu",
  amount: 58235,
  text: "582,35 €",
  look: "pencil",
  pace: {
    ...PACE,
    day: "18,78 €",
    week: null,
    spoken: "18 euros 78 par jour.",
  },
  opens: null,
};
const PAST: FigureView = {
  ...FIGURE,
  label: "Il restait",
  amount: 126400,
  text: "1 264,00 €",
  look: "past",
  under: ["Partis dans la poche Voyage"],
  pace: null,
  opens: "close",
};
const row = (
  id: string,
  name: string,
  icon: string,
  today: string,
  planned: string,
): PocketAccountRow => ({
  id: id as Id,
  name,
  icon,
  today,
  planned,
  until: null,
  spoken: `${name}, ${today} aujourd’hui, ${planned} prévus au 4 janvier.`,
});
const ACCOUNTS = [
  row("cc", "Compte courant", "account_balance", "1 482,35 €", "1 253,60 €"),
  row("tr", "Titres-resto", "restaurant", "143,50 €", "52,80 €"),
  row("es", "Espèces", "payments", "40,00 €", "40,00 €"),
];

function Entry({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.entry}>
      <Text
        style={[textStyle("titleMedium"), { color: colors.onSurfaceVariant }]}
      >
        {title}
      </Text>
      {children}
    </View>
  );
}

function Month({
  view,
  writeKey = "0",
}: {
  view: FigureView;
  writeKey?: string;
}) {
  return (
    <View>
      <FigureButton
        view={view}
        month="2026-12"
        writeKey={writeKey}
        onPress={noop}
      />
      {view.pace ? <PaceRow pace={view.pace} onPress={noop} /> : null}
    </View>
  );
}

function PocketEntry() {
  const [spent, setSpent] = useState(false);
  const view = spent ? { ...FIGURE, amount: 49535, text: "495,35 €" } : FIGURE;
  const one = (v: FigureView) => [
    { key: "month", name: v.label, content: <Month view={v} /> },
  ];
  return (
    <Entry title="Pocket, FigureButton, PaceRow, PocketAccountRows">
      <Pocket
        pages={[
          {
            key: "month",
            name: view.label,
            content: (
              <View>
                <FigureButton
                  view={view}
                  month="2026-12"
                  writeKey={String(spent)}
                  onPress={() => setSpent(!spent)}
                />
                <PaceRow pace={PACE} onPress={noop} />
              </View>
            ),
          },
          {
            key: "accounts",
            name: "Comptes",
            content: (
              <PocketAccountRows
                rows={ACCOUNTS}
                note="aujourd’hui, puis au 4 janv."
                onAccount={noop}
              />
            ),
          },
        ]}
      />
      <Pocket pages={one(SHORT)} />
      <Pocket pages={one(ZERO)} />
      <Pocket month="future" pages={one(FUTURE)} />
      <Pocket month="past" pages={one(PAST)} />
      <Pocket loading pages={[]} />
    </Entry>
  );
}

const slip = (
  id: string,
  title: string,
  detail: string,
  button: string,
): SlipView => ({
  id,
  key: "due",
  title,
  detail,
  button,
  spoken: `${button} ${title}`,
  more: { text: null, choices: [{ kind: "later", label: "Plus tard" }] },
});
const SLIPS = [
  slip("elec", "Électricité", "68 € aujourd’hui", "Valider"),
  slip("voyage", "Reprendre 180 €", "de la poche Voyage", "C’est fait"),
  slip("point", "Point de la semaine", "3 dépenses à ranger", "Commencer"),
  slip("close", "Novembre est terminé", "à clôturer", "Clôturer"),
];
const TIP = slip(
  "tip",
  "Voici ton reste",
  "Tout ce qui est prévu en est déjà retiré.",
  "Compris",
);

function SlipsEntry() {
  const [done, setDone] = useState(0);
  const pages = [
    { key: "month", name: FIGURE.label, content: <Month view={FIGURE} /> },
  ];
  const all = [...SLIPS, TIP].slice(done);
  return (
    <Entry title="SlipStack">
      <Pocket
        pages={pages}
        slips={
          <SlipStack
            slips={stackSlips(all)}
            onAct={() => setDone((n) => n + 1)}
            onMore={noop}
            onAll={noop}
          />
        }
      />
      <Pocket
        pages={pages}
        slips={
          <SlipStack
            slips={stackSlips([TIP])}
            onAct={() => Promise.reject(new Error("offline"))}
            onMore={noop}
            onAll={noop}
          />
        }
      />
    </Entry>
  );
}

const bar = (
  id: string,
  icon: string,
  color: BarView["color"],
  level: number | null,
  over: Partial<BarView> = {},
): BarView => ({
  id: id as Id,
  name: id,
  icon,
  color,
  level,
  over: false,
  outline: false,
  planned: false,
  end: null,
  spoken: `${id}, reste 13 euros cette semaine`,
  panel: {
    sentence: [
      { text: "Il reste ", look: "text" },
      { text: "13 €", look: "amount" },
      { text: " jusqu’à dimanche", look: "text" },
    ],
    second: [{ text: "et 90,70 € jusqu’au 4 janvier", look: "text" }],
    history: {
      columns: [
        ["juil.", "146"],
        ["août", "152"],
        ["sept.", "158"],
        ["oct.", "139"],
        ["nov.", "141"],
        ["déc.", "64"],
      ].map(([label = "", amount = ""], i) => ({
        label,
        amount,
        level: Number(amount) / 158,
        current: i === 5,
      })),
      usual: "D’habitude 147 € par mois",
      spoken: "juillet 146 euros, août 152 euros, septembre 158 euros",
    },
    actions: [
      { kind: "add", label: "Ajouter" },
      { kind: "operations", label: "Opérations" },
    ],
  },
  ...over,
});
const BARS = [
  bar("Courses", "shopping_cart", "menthe", 0.37),
  bar("Carburant", "directions_car", "bleuet", 0.375),
  bar("Sorties", "restaurant", "abricot", null, {
    over: true,
    outline: true,
    end: "dépassé",
    panel: {
      sentence: [
        { text: "20 €", look: "amount" },
        { text: " de trop, 80 € sur ", look: "text" },
        { text: "60 €", look: "planned" },
      ],
      second: null,
      history: null,
      actions: [
        { kind: "cover", label: "Rattraper", amount: 2000 },
        { kind: "add", label: "Ajouter" },
        { kind: "operations", label: "Opérations" },
      ],
    },
  }),
  bar("Coiffeur", "content_cut", "lagon", 1),
  bar("Cadeaux", "redeem", "pivoine", 0.7),
  bar("Animaux", "pets", "cacao", 0, { end: "dépassé cette semaine" }),
  bar("Janvier", "shopping_cart", "menthe", 1, { planned: true }),
];

function BarsEntry() {
  return (
    <Entry title="SpendingBars">
      <SpendingBars
        bars={BARS}
        unplanned={{
          visible: true,
          name: "Hors plan",
          end: "3 dépenses",
          spoken: "Hors plan, 42 euros 50, 3 dépenses",
          sentence: [
            { text: "42,50 €", look: "amount" },
            { text: " dépensés", look: "text" },
          ],
          rows: [
            { id: "1" as Id, name: "Quincaillerie", amount: "21,10 €" },
            { id: "2" as Id, name: "Cordonnerie", amount: "14 €" },
            { id: "3" as Id, name: "Pharmacie", amount: "7,40 €" },
          ],
        }}
        onAction={noop}
      />
    </Entry>
  );
}

/** Every object, each in its states. */
export function KitObjects() {
  return (
    <View style={styles.all}>
      <PocketEntry />
      <SlipsEntry />
      <BarsEntry />
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: space[8] },
  entry: { gap: space[3] },
});
