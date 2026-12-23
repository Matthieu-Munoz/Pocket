// The Pocket objects on the kit page, in the states of the Home prototype
// (Thursday 10 December 2026). A developer page: its words are the views'
// examples from docs/design/09-content.md.
import {
  type AccountPathView,
  type AccountSheetView,
  type BarView,
  type FigureView,
  type FilledPocketView,
  type Id,
  type IsoDate,
  type LevelCardView,
  type MonthKey,
  OBJECTS_COPY,
  type PaceView,
  type PocketAccountRow,
  type PurchaseView,
  type RestBreakdown,
  type SlipChoice,
  type SlipView,
  stackSlips,
  type TicketsView,
  type TicketView,
} from "@pocket/shared";
import { lock, size, space } from "@pocket/tokens";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { AddButton } from "../system/AddButton";
import {
  SecondActionLayers,
  testPurchase,
  useSecondAction,
} from "../system/AddButtonSecond";
import { Button } from "../system/Button";
import { FormSheet } from "../system/FormSheet";
import { InfoSheet } from "../system/InfoSheet";
import { useTheme } from "../theme";
import {
  AccountBody,
  AccountPath,
  FigureButton,
  FilledPockets,
  LevelCards,
  PaceBody,
  PaceRow,
  PaymentBody,
  Pocket,
  PocketAccountRows,
  PocketFigure,
  PurchaseActions,
  PurchaseBody,
  RestBody,
  SlipStack,
  SpendingBars,
  Ticket,
  Tickets,
} from ".";
import { SheetKeypad, useKeypadAmount } from "./SheetKeypad";

const noop = () => {};

const PACE: PaceView = {
  day: "19,53 €",
  week: "78,13 €",
  dayLabel: "Par jour, pendant 26 jours",
  weekLabel: "Jusqu’à dimanche, 4 jours",
  rows: [],
  spoken:
    "19 euros 53 par jour, 78 euros 13 jusqu’à dimanche. Voir ton rythme.",
  spokenPlain: "19 euros 53 par jour, 78 euros 13 jusqu’à dimanche.",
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
  announced: "Reste à dépenser, 507 euros 85",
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
      <Pocket
        month="future"
        pages={[
          {
            key: "figure",
            name: "Marge prévue",
            content: (
              <View style={styles.figurePage}>
                <PocketFigure cents={154137} kind="planned" />
              </View>
            ),
          },
        ]}
      />
      <Pocket
        pages={[
          {
            key: "accounts",
            name: "Comptes",
            content: (
              <PocketAccountRows
                rows={ACCOUNTS}
                header={false}
                note={null}
                onAccount={noop}
              />
            ),
          },
        ]}
        foot={"1\u202f541,37\u00a0€ en tout"}
        footAmount={"1\u202f541,37\u00a0€"}
        footSpoken="1541 euros 37"
      />
    </Entry>
  );
}

const slip = (
  id: string,
  title: string,
  detail: string,
  button: string,
  choice: SlipChoice = { kind: "later", label: "Plus tard" },
): SlipView => ({
  id,
  key: "due",
  title,
  detail,
  button,
  spoken: `${button} ${title}`,
  more: { text: null, choices: [choice] },
});
const SLIPS = [
  slip("elec", "Électricité", "68 € aujourd’hui", "Valider"),
  slip("voyage", "Reprendre 180 €", "de la poche Voyage", "C’est fait", {
    kind: "ignore",
    label: "Ignorer",
  }),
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
  const [done, setDone] = useState<string[]>([]);
  const pages = [
    { key: "month", name: FIGURE.label, content: <Month view={FIGURE} /> },
  ];
  const all = [...SLIPS, TIP].filter((s) => !done.includes(s.id));
  return (
    <Entry title="SlipStack">
      <Pocket
        pages={pages}
        slips={
          <SlipStack
            slips={stackSlips(all)}
            onAct={(acted) => setDone((ids) => [...ids, acted.id])}
            onChoice={(acted) => setDone((ids) => [...ids, acted.id])}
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
            onChoice={noop}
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

const ticket = (
  name: string,
  icon: string,
  color: TicketView["color"],
  amount: string,
  automatic = true,
): TicketView => ({
  id: name,
  lineId: name as Id,
  month: "2026-12" as MonthKey,
  name,
  icon,
  color,
  amount,
  status: automatic ? "automatique" : "à valider",
  statusIcon: automatic ? "bolt" : "schedule",
  spoken: `${name}, ${amount}, ${automatic ? "automatique" : "à valider"}`,
  sheet: {
    title: name,
    day: "mardi 15 décembre",
    account: null,
    choices: automatic ? [] : [{ kind: "validate", label: "Valider" }],
  },
});
const day = (
  number: string,
  weekday: string,
  tickets: TicketView[],
  month: string | null = null,
) => ({ day: number as IsoDate, number, weekday, month, tickets });
const TICKETS: TicketsView = {
  days: [
    day("12", "sam.", [
      ticket("Téléphone", "subscriptions", "lilas", "15,99 €"),
    ]),
    day("15", "mar.", [
      ticket("Netflix", "subscriptions", "lilas", "13,49 €"),
      ticket("Prêt étudiant", "account_balance", "ardoise", "95 €"),
    ]),
    day("28", "lun.", [ticket("Salaire", "payments", "menthe", "+2 400 €")]),
    day(
      "2",
      "sam.",
      [ticket("Loyer", "home", "bleuet", "820 €", false)],
      "janv.",
    ),
  ],
  count: 5,
  all: "Tout afficher (5)",
  nothing: null,
};

function TicketsEntry() {
  return (
    <Entry title="Tickets">
      <Tickets view={TICKETS} onTicket={noop} onChoice={noop} onAll={noop} />
      <Tickets
        view={{
          ...TICKETS,
          days: [],
          nothing: "Plus rien à venir avant le 4 janvier",
        }}
        onTicket={noop}
        onChoice={noop}
        onAll={noop}
      />
      <View style={styles.changes}>
        <Ticket
          view={{
            name: "Assurance auto",
            icon: "directions_car",
            color: "abricot",
            amount: "1\u202f180\u00a0€",
            spoken: "Assurance auto, 1180 euros, le 20 mars, hausse annuelle",
          }}
          date={{ number: "20", small: "mars" }}
          reason="hausse annuelle"
          onPress={noop}
          onChoice={noop}
        />
      </View>
    </Entry>
  );
}

const DAYS = Array.from({ length: 27 }, (_, i) =>
  new Date(Date.UTC(2026, 11, 9 + i)).toISOString().slice(0, 10),
);
const path = (balances: number[], low: string | null): AccountPathView => ({
  id: "cc" as Id,
  name: "Compte courant",
  icon: "account_balance",
  planned: low ? "−80,00 €" : "1 253,60 €",
  from: "aujourd’hui",
  to: "4 janv.",
  belowZero: low,
  spoken: "Compte courant, 1 253 euros 60 prévus au 4 janvier",
  points: balances.map((balance, i) => ({
    day: (DAYS[i] ?? "2027-01-04") as IsoDate,
    balance,
    real: i === 0,
    items: [],
    undated: 0,
  })),
});
const STEPS = DAYS.map(
  (_, i) =>
    148235 +
    (i >= 2 ? 18000 : -6800 * Math.min(i, 1)) -
    (i >= 6 ? 12448 : 0) -
    (i >= 19 ? 5900 : 0) -
    i * 780,
);
const card = (
  name: string,
  icon: string,
  color: LevelCardView["color"],
  planned: string,
  level: number | null,
  wide = false,
): LevelCardView => ({
  id: name as Id,
  name,
  icon,
  color,
  planned,
  until: null,
  level,
  below: level === null,
  wide,
  spoken: `${name}, ${planned} prévus au 4 janvier`,
});
const pot = (
  name: string,
  icon: string,
  amount: string,
  goal: string,
  level: number,
): FilledPocketView => ({
  id: name as Id,
  name,
  icon,
  color: "mimosa",
  amount,
  goal,
  level,
  spoken: `${name}, ${amount} ${goal}`,
});
const POTS = [
  pot("Voyage", "flight", "1 800 €", "sur 3 000 €", 0.6),
  pot("Épargne", "savings", "4 080 €", "sans objectif", 1),
  pot("Assurance auto", "directions_car", "116,68 €", "sur 350 €", 0.33),
  pot("Noël", "redeem", "0 €", "sur 200 €", 0),
];

function AccountsEntry() {
  return (
    <Entry title="AccountPath, LevelCards, FilledPockets">
      <AccountPath view={path(STEPS, null)} onPress={noop} />
      <AccountPath
        view={path(
          STEPS.map((b) => b - 133000),
          "Sous zéro le 28 décembre",
        )}
        onPress={noop}
      />
      <LevelCards
        cards={[
          card("Titres-resto", "restaurant", "menthe", "52,80 €", 0.37),
          card("Espèces", "payments", "olive", "40 €", 1),
          card(
            "Compte joint",
            "account_balance",
            "bleuet",
            "−35 €",
            null,
            true,
          ),
        ]}
        onCard={noop}
      />
      <FilledPockets
        pots={POTS}
        all="Toutes les poches (9)"
        onPot={noop}
        onAll={noop}
      />
    </Entry>
  );
}

const SHEET: AccountSheetView = {
  title: "Compte courant",
  rows: [
    ["today", "Aujourd’hui", "1 482,35 €", false],
    ["pot", "À reprendre de la poche Voyage", "+180 €", true],
    ["elec", "Électricité", "−68 €", true],
    ["undated", "Dépenses encore prévues", "−340,75 €", true],
    ["end", "Prévu au 4 janvier", "1 253,60 €", true],
  ].map(([id, label, text, planned]) => ({
    id: String(id),
    label: String(label),
    text: String(text),
    planned: Boolean(planned),
    amount: 0,
    spoken: `${label}, ${text}`,
  })),
  belowZero: null,
};
const detail = (label: string, text: string, planned = false) => ({
  label,
  text,
  amount: 0,
  planned,
  spoken: `${label}, ${text}`,
  lineId: null,
});
const REST: RestBreakdown = {
  title: "D’où vient ton reste",
  rows: [
    {
      ...detail("Marge prévue", "552,35 €", true),
      key: "margin",
      details: [
        detail("Revenus prévus", "+2 580 €", true),
        detail("Épargne", "−329,17 €", true),
      ],
    },
    {
      ...detail("Reporté de novembre", "+18 €"),
      key: "carried",
      details: [detail("Cadeaux, reporté de novembre", "+30 €")],
    },
    {
      ...detail("Hors plan", "−42,50 €"),
      key: "unplanned",
      details: [detail("Quincaillerie", "−21,10 €")],
    },
    {
      ...detail("Dépassements", "−20 €"),
      key: "over",
      details: [detail("Sorties", "−20 €")],
    },
  ],
  total: detail("Reste à dépenser", "507,85 €"),
  note: "Un achat prévu ne le fait pas bouger. Tes comptes montrent plus, car ils gardent aussi l’argent des mois passés.",
};
const RHYTHM: PaceView = {
  ...PACE,
  rows: [
    ["à 0 €", "507,85 €", 1],
    ["à 10 €", "247,85 €", 0.49],
    ["à 19,53 €", "0 €", 0],
  ].map(([label, text, level], rate) => ({
    rate,
    label: String(label),
    text: String(text),
    level: Number(level),
    left: 0,
    spoken: `${label}, ${text}`,
  })),
};
const PURCHASE: PurchaseView = {
  choices: [
    { when: "now", label: "Maintenant", selected: true },
    { when: "three", label: "En 3 fois", selected: false },
    { when: "next", label: "En janvier", selected: false },
  ],
  verdict: "Pas ce mois-ci, il manquerait 42,15 €. En janvier, oui.",
  ok: false,
  ready: true,
  months: [
    ["Décembre", "−42,15 €", 0.85, 0, true],
    ["Janvier", "582,35 €", 0.97, 1, false],
    ["Février", "597,35 €", 1, 0.6, false],
  ].map(([label, left, width, level, short]) => ({
    label: String(label),
    left: String(left),
    width: Number(width),
    level: Number(level),
    short: Boolean(short),
    spoken: `${label}, ${left}`,
  })),
  canBeBought: true,
};
const NETFLIX: TicketView = {
  ...ticket("Netflix", "subscriptions", "lilas", "13,49 €"),
  sheet: {
    title: "Netflix",
    day: "mardi 15 décembre",
    account: "Compte courant",
    choices: [
      { kind: "validate", label: "Valider" },
      { kind: "edit", label: "Modifier" },
      { kind: "skip", label: "Pas ce mois-ci" },
    ],
  },
};

function SheetsEntry() {
  const [open, setOpen] = useState<"account" | "purchase" | null>(null);
  const price = useKeypadAmount(55000);
  const close = () => setOpen(null);
  return (
    <Entry title="SheetRows">
      <RestBody view={REST} />
      <PaceBody pace={RHYTHM} end={"2027-01-04" as IsoDate} />
      <PaymentBody ticket={NETFLIX} onChoice={noop} />
      <View style={styles.sheets}>
        <Button
          variant="secondary"
          label={SHEET.title}
          onPress={() => setOpen("account")}
        />
        <Button
          variant="secondary"
          label={OBJECTS_COPY.test}
          onPress={() => setOpen("purchase")}
        />
      </View>
      {open === "account" ? (
        <InfoSheet cross title={SHEET.title} onClose={close}>
          {() => <AccountBody view={SHEET} onOperations={noop} />}
        </InfoSheet>
      ) : null}
      {open === "purchase" ? (
        <FormSheet
          title={OBJECTS_COPY.test}
          cross
          dirty={false}
          keypad={(bottomInset) => (
            <SheetKeypad onKey={price.press} bottomInset={bottomInset} />
          )}
          onClose={close}
          action={(done) => (
            <PurchaseActions view={PURCHASE} onAdd={done} onBought={done} />
          )}
        >
          <PurchaseBody
            view={PURCHASE}
            text={price.text}
            filled={price.filled}
            helper={price.helper}
            onWhen={noop}
          />
        </FormSheet>
      ) : null}
    </Entry>
  );
}

function SecondEntry() {
  const { colors } = useTheme();
  const [said, setSaid] = useState("Maintiens +");
  // The tabs' own Add has it too while this page is open.
  useEffect(() => {
    const tabs = testPurchase.get();
    testPurchase.set(() => setSaid(OBJECTS_COPY.test));
    return () => testPurchase.set(tabs);
  }, []);
  const second = useSecondAction(
    useMemo(
      () =>
        (
          [
            ["add-income", OBJECTS_COPY.addIncome, "payments"],
            ["add-transfer", OBJECTS_COPY.addTransfer, "swap_horiz"],
            ["test-purchase", OBJECTS_COPY.test, "shopping_bag"],
          ] as const
        ).map(([id, label, icon]) => ({
          id,
          label,
          icon,
          onPress: () => setSaid(label),
        })),
      [],
    ),
  );
  return (
    <Entry title="AddButton, shortcuts">
      <View style={styles.page}>
        <Text style={[textStyle("bodyLarge"), { color: colors.onSurface }]}>
          {said}
        </Text>
        <SecondActionLayers
          state={second}
          add={
            <AddButton
              label="Ajouter une dépense"
              onPress={() => setSaid("Ajouter une dépense")}
              second={second}
            />
          }
          addBox={{ bottom: space[2], right: 0 }}
        />
      </View>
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
      <TicketsEntry />
      <AccountsEntry />
      <SheetsEntry />
      <SecondEntry />
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: space[8] },
  entry: { gap: space[3] },
  page: { height: lock.size.kitPage },
  sheets: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  figurePage: { paddingTop: space[3], paddingHorizontal: size.pocketInset },
  changes: { flexDirection: "row" },
});
