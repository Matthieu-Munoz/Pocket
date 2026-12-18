// What Home shows under its header (home.md § Phone layout), put together
// from the Pocket objects: what waits and the pocket, the month's lines, what
// is still to come, the accounts and the pots. It draws `homeObjects`' views
// as they are: no amount, order or sentence is made here.
import {
  type BarAction,
  type BarView,
  type HomeMonthKind,
  type HomeObjects,
  type HomeSlip,
  type Id,
  type MonthKey,
  OBJECTS_COPY,
  type SlipChoice,
  type SlipStack as Slips,
  type SlipView,
  type TicketChoice,
  type TicketView,
} from "@pocket/shared";
import { corner, objectType, size, space } from "@pocket/tokens";
import { type ReactNode, useRef } from "react";
import { type HostInstance, StyleSheet, Text, View } from "react-native";
import { amountFamily, pencilTextStyle, textStyle } from "../fonts";
import {
  AccountPath,
  FigureButton,
  FilledPockets,
  LevelCards,
  PaceRow,
  Pocket,
  PocketAccountRows,
  SlipStack,
  SpendingBars,
  Tickets,
} from "../objects";
import { useSplashTarget, type ViewInstance } from "../splash/target";
import { Button } from "../system/Button";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";

export type HomeActions = {
  /** Does what the slip's button says; resolved as `SlipStack`'s `onAct`. */
  onSlip: (slip: HomeSlip) => Promise<boolean>;
  onSlipChoice: (slip: HomeSlip, choice: SlipChoice) => Promise<boolean>;
  onSlipMore: (slip: HomeSlip) => void;
  onAllSlips: () => void;
  onFigure: () => void;
  onPace: () => void;
  onAccount: (id: Id) => void;
  onBar: (bar: BarView, action: BarAction) => void;
  onAddLine: () => void;
  onTicket: (ticket: TicketView) => void;
  onTicketChoice: (ticket: TicketView, choice: TicketChoice) => void;
  onAhead: () => void;
  onPot: (id: Id) => void;
  onAllPots: () => void;
};

/** A slip whose button opens a sheet, which shows the progress itself. */
const asks = (slip: SlipView) => {
  const { kind } = (slip as HomeSlip).action;
  return kind === "validate" || kind === "cover";
};

const POCKET_MONTH = {
  current: "current",
  future: "future",
  closed: "past",
  pastOpen: "past",
} as const satisfies Record<HomeMonthKind, string>;

export function HomeContent({
  kind,
  month,
  objects,
  slips,
  writeKey,
  actions,
}: {
  kind: HomeMonthKind;
  month: MonthKey;
  objects: HomeObjects;
  slips: Slips<HomeSlip>;
  writeKey: string;
  actions: HomeActions;
}) {
  const { pocket } = useTheme();
  const { figure, lines, tickets, accounts, pots } = objects;
  const body = useRef<ViewInstance | null>(null);
  useSplashTarget(body, kind === "current" ? pocket.brand : null);
  const figureButton = useRef<HostInstance | null>(null);
  const month1 = {
    key: "month",
    name: figure.label,
    content: (
      <>
        <FigureButton
          ref={figureButton}
          view={figure}
          month={month}
          writeKey={writeKey}
          onPress={actions.onFigure}
        />
        {figure.pace ? (
          <PaceRow pace={figure.pace} onPress={actions.onPace} />
        ) : null}
      </>
    ),
  };
  const pages = accounts
    ? [
        month1,
        {
          key: "accounts",
          name: OBJECTS_COPY.accounts,
          content: (
            <PocketAccountRows
              rows={accounts.rows}
              note={accounts.rowsNote}
              onAccount={actions.onAccount}
            />
          ),
        },
      ]
    : [month1];
  const coming =
    tickets && (tickets.days.length > 0 || tickets.nothing) ? tickets : null;
  return (
    <View style={styles.page}>
      <Pocket
        month={POCKET_MONTH[kind]}
        bodyRef={body}
        pages={pages}
        slips={
          <SlipStack
            slips={slips}
            onAct={(slip) => actions.onSlip(slip as HomeSlip)}
            onChoice={(slip, choice) =>
              actions.onSlipChoice(slip as HomeSlip, choice)
            }
            asks={asks}
            onMore={(slip) => actions.onSlipMore(slip as HomeSlip)}
            onAll={actions.onAllSlips}
            figure={figureButton}
          />
        }
      />
      <Section title={OBJECTS_COPY.lines}>
        {lines.bars.length > 0 || lines.unplanned.visible ? (
          <SpendingBars
            // An opened line clears the dock (home.lines.reveal-above-the-dock).
            reveal
            bars={lines.bars}
            unplanned={lines.unplanned}
            onAction={actions.onBar}
          />
        ) : null}
        {lines.bars.length === 0 ? <NoLines onAdd={actions.onAddLine} /> : null}
      </Section>
      {coming ? (
        <Section title={OBJECTS_COPY.upcoming}>
          <Tickets
            view={coming}
            onTicket={actions.onTicket}
            onChoice={actions.onTicketChoice}
            onAll={actions.onAhead}
            bleed={space[4]}
          />
        </Section>
      ) : null}
      {accounts || pots ? (
        <Section
          title={OBJECTS_COPY.accounts}
          note={accounts?.sectionNote ?? null}
        >
          {accounts ? (
            <View style={styles.accounts}>
              <AccountPath
                view={accounts.path}
                onPress={() => actions.onAccount(accounts.mainId)}
              />
              {accounts.cards.length > 0 ? (
                <LevelCards cards={accounts.cards} onCard={actions.onAccount} />
              ) : null}
            </View>
          ) : null}
          {pots ? (
            <View style={styles.pots}>
              <FilledPockets
                pots={pots.pots}
                all={pots.all}
                onPot={actions.onPot}
                onAll={actions.onAllPots}
              />
            </View>
          ) : null}
        </Section>
      ) : null}
    </View>
  );
}

/** A part of the page under its title, with what it is about at the end. */
function Section({
  title,
  note = null,
  children,
}: {
  title: string;
  note?: string | null;
  children: ReactNode;
}) {
  const { colors, pocket } = useTheme();
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: colors.onSurface }]}
        >
          {title}
        </Text>
        {note ? (
          <Text
            style={[pencilTextStyle("bodyMedium"), { color: pocket.pencil }]}
          >
            {note}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function NoLines({ onAdd }: { onAdd: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.noLines}>
      <Text
        style={[textStyle("bodyLarge"), { color: colors.onSurfaceVariant }]}
      >
        {OBJECTS_COPY.noLines}
      </Text>
      <Button variant="tonal" label={OBJECTS_COPY.addLine} onPress={onAdd} />
    </View>
  );
}

/** No local data yet: the pocket with blocks, then five bar tracks. Still. */
export function HomeLoading() {
  const { colors } = useTheme();
  return (
    <View
      testID="home-loading"
      importantForAccessibility="no-hide-descendants"
      style={styles.page}
    >
      <Pocket loading pages={[]} />
      <View style={[styles.section, styles.tracks]}>
        {[0, 1, 2, 3, 4].map((i) => (
          <View
            key={i}
            style={[
              styles.track,
              { backgroundColor: withOpacity(colors.onSurface, 0.06) },
            ]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: space[4], paddingTop: space[2] },
  section: { marginTop: space[5] + space.half },
  header: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    alignContent: "center",
    justifyContent: "space-between",
    columnGap: space[3],
    minHeight: space[10],
    marginBottom: space.half,
  },
  title: {
    fontFamily: amountFamily("real", true),
    fontSize: objectType.sectionTitle.fontSize,
    lineHeight: objectType.sectionTitle.lineHeight,
    flexShrink: 1,
  },
  noLines: { alignItems: "flex-start", gap: space[2] },
  accounts: { gap: size.objectGap },
  pots: { marginTop: space[5] },
  tracks: { gap: size.spendingBarGap },
  track: { height: size.spendingBar, borderRadius: corner.small },
});
