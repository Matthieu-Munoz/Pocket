// The Pocket objects on the kit page, in the states of the Home prototype
// (Thursday 10 December 2026). A developer page: its words are the views'
// examples from docs/design/09-content.md.
import type {
  FigureView,
  Id,
  PaceView,
  PocketAccountRow,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { type ReactNode, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import { FigureButton, PaceRow, Pocket, PocketAccountRows } from ".";

const noop = () => {};

const PACE: PaceView = {
  day: "19,53 €",
  week: "78,13 €",
  dayLabel: "par jour",
  weekLabel: "jusqu’à dimanche",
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

/** Every object, each in its states. */
export function KitObjects() {
  return (
    <View style={styles.all}>
      <PocketEntry />
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: space[8] },
  entry: { gap: space[3] },
});
