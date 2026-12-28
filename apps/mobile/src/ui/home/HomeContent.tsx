// What Home shows under its header (home.md § Phone layout), put together
// from the Pocket objects: what waits and the pocket, the month's lines, what
// is still to come, the accounts and the pots. It draws `homeObjects`' views
// as they are: no amount, order or sentence is made here.
import {
  type BarAction,
  type BarView,
  type HomeMonthKind,
  type HomeObjects,
  type Id,
  type MonthKey,
  OBJECTS_COPY,
  type SlipChoice,
  type SlipStack as Slips,
  type SlipView,
  type TicketAction,
  type TicketView,
} from "@pocket/shared";
import { corner, lock, objectType, size, space } from "@pocket/tokens";
import { type ReactNode, useMemo, useRef } from "react";
import { type HostInstance, StyleSheet, Text, View } from "react-native";
import { triedNow } from "../discover/tried";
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
import type { WaitingSlip } from "../objects/SlipDetail";
import { usePocketInk } from "../objects/tone";
import { widenSeparators } from "../pocket/MoneyText";
import { useSplashTarget, type ViewInstance } from "../splash/target";
import { Arrive } from "../system/Arrive";
import { Button } from "../system/Button";
import { CrossFade } from "../system/CrossFade";
import { RingPressable } from "../system/RingPressable";
import { RowMotion } from "../system/RowMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";

export type HomeActions = {
  /** Does what the slip's button says; resolved as `SlipStack`'s `onAct`. */
  onSlip: (slip: WaitingSlip) => Promise<boolean>;
  onSlipChoice: (slip: WaitingSlip, choice: SlipChoice) => Promise<boolean>;
  /** A discovery slip's sheet answers the stack once it has left. */
  onSlipMore: (slip: WaitingSlip) => undefined | Promise<"ignore" | false>;
  onAllSlips: () => void;
  onFigure: () => void;
  /** _Modifié après clôture_: what changed since. */
  onLateChange: () => void;
  onPace: () => void;
  onAccount: (id: Id) => void;
  onBar: (bar: BarView, action: BarAction) => void;
  /** _Opérations_ under _Hors plan_, and one of its expenses. */
  onUnplanned: (action: BarAction) => void;
  onUnplannedRow: (id: Id) => void;
  onAddLine: () => void;
  onTicket: (ticket: TicketView) => void;
  onTicketChoice: (ticket: TicketView, choice: TicketAction) => void;
  onAhead: () => void;
  onPot: (id: Id) => void;
  onAllPots: () => void;
};

/** A slip whose button opens a sheet, which shows the progress itself. */
const asks = (slip: SlipView) => {
  const { kind } = (slip as WaitingSlip).action;
  return kind === "validate" || kind === "cover";
};

/** Its detail is a sentence (Découverte, locked). */
const tall = (slip: SlipView) => slip.key === "discovery";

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
  slips: Slips<WaitingSlip>;
  writeKey: string;
  actions: HomeActions;
}) {
  const { pocket } = useTheme();
  const { figure, lines, tickets, accounts, pots } = objects;
  const body = useRef<ViewInstance | null>(null);
  useSplashTarget(body, kind === "current" ? pocket.brand : null);
  // Under a closed month's figure, what changed since is pressed apart.
  const { late } = figure;
  const plain = useMemo(
    () =>
      late
        ? {
            ...figure,
            under: figure.under.filter((u) => u !== late.text),
            spoken: figure.spoken.replace(` ${late.spoken}.`, ""),
          }
        : figure,
    [figure, late],
  );
  const figureButton = useRef<HostInstance | null>(null);
  const month1 = {
    key: "month",
    name: figure.label,
    content: (
      <>
        <FigureButton
          ref={figureButton}
          view={plain}
          month={month}
          writeKey={writeKey}
          onPress={actions.onFigure}
        />
        {late ? (
          <LateChange
            text={late.text}
            spoken={late.spoken}
            alone={plain.under.length === 0}
            onPress={actions.onLateChange}
          />
        ) : null}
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
      <Arrive index={0} style={styles.gutters}>
        <Pocket
          month={POCKET_MONTH[kind]}
          bodyRef={body}
          pages={pages}
          slips={
            <SlipStack
              slips={slips}
              onAct={(slip) => actions.onSlip(slip as WaitingSlip)}
              onChoice={(slip, choice) =>
                actions.onSlipChoice(slip as WaitingSlip, choice)
              }
              asks={asks}
              tall={tall}
              gesture={triedNow}
              onMore={(slip) => actions.onSlipMore(slip as WaitingSlip)}
              onAll={actions.onAllSlips}
              figure={figureButton}
            />
          }
        />
      </Arrive>
      <RowMotion scope={month}>
        <Arrive key="lines" index={1} style={styles.gutters}>
          <Section title={OBJECTS_COPY.lines}>
            <RowMotion scope={month}>
              {lines.bars.length > 0 || lines.unplanned.visible ? (
                <SpendingBars
                  key="bars"
                  // An opened line clears the dock (home.lines.reveal-above-the-dock).
                  reveal
                  bars={lines.bars}
                  unplanned={lines.unplanned}
                  onAction={actions.onBar}
                  onUnplanned={actions.onUnplanned}
                  onUnplannedRow={actions.onUnplannedRow}
                />
              ) : null}
              {lines.bars.length === 0 ? (
                <NoLines key="none" onAdd={actions.onAddLine} />
              ) : null}
            </RowMotion>
          </Section>
        </Arrive>
        {coming ? (
          <Arrive key="upcoming" index={2} style={styles.gutters}>
            <Section title={OBJECTS_COPY.upcoming}>
              <Tickets
                view={coming}
                onTicket={actions.onTicket}
                onChoice={actions.onTicketChoice}
                onAll={actions.onAhead}
                bleed={space[4]}
              />
            </Section>
          </Arrive>
        ) : null}
        {accounts || pots ? (
          <Arrive key="accounts" index={3} style={styles.gutters}>
            <Section
              title={OBJECTS_COPY.accounts}
              note={accounts?.sectionNote ?? null}
              month={month}
            >
              <RowMotion scope={month}>
                {accounts ? (
                  <View key="accounts" style={styles.accounts}>
                    <AccountPath
                      view={accounts.path}
                      onPress={() => actions.onAccount(accounts.mainId)}
                    />
                    {accounts.cards.length > 0 ? (
                      <LevelCards
                        cards={accounts.cards}
                        onCard={actions.onAccount}
                      />
                    ) : null}
                  </View>
                ) : null}
                {pots ? (
                  <View key="pots" style={styles.pots}>
                    <FilledPockets
                      pots={pots.pots}
                      all={pots.all}
                      onPot={actions.onPot}
                      onAll={actions.onAllPots}
                    />
                  </View>
                ) : null}
              </RowMotion>
            </Section>
          </Arrive>
        ) : null}
      </RowMotion>
    </View>
  );
}

/** _Modifié après clôture : −12 €_, drawn as the figure's other sentences. */
function LateChange({
  text,
  spoken,
  alone,
  onPress,
}: {
  text: string;
  spoken: string;
  /** The first sentence under the figure. */
  alone: boolean;
  onPress: () => void;
}) {
  const ink = usePocketInk();
  const style = textStyle("bodyLarge");
  return (
    <RingPressable
      ring={{ radius: corner.small, color: ink.content, inside: true }}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      hitSlop={{ top: space[3], bottom: space[4] }}
      onPress={onPress}
      style={alone && styles.firstLate}
    >
      <CrossFade quiet value={text}>
        <Text
          style={[
            style,
            styles.late,
            { color: withOpacity(ink.content, 0.77) },
          ]}
        >
          {widenSeparators(text, style)}
        </Text>
      </CrossFade>
    </RingPressable>
  );
}

/** A part of the page under its title, with what it is about at the end. */
function Section({
  title,
  note = null,
  month,
  children,
}: {
  title: string;
  note?: string | null;
  /** What the note is of: another month's doesn't fade in its place. */
  month?: MonthKey;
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
          <CrossFade value={note} scope={month} align="end">
            <Text
              style={[pencilTextStyle("bodyMedium"), { color: pocket.pencil }]}
            >
              {note}
            </Text>
          </CrossFade>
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
      style={[styles.page, styles.gutters]}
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
  page: { paddingTop: space[2] },
  // On each part, not around them: a part that opens clips what it holds,
  // and the tickets scroll to the screen's edges.
  gutters: { paddingHorizontal: space[4] },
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
  // `FigureButton`'s own, for the sentence it is given apart.
  firstLate: { marginTop: lock.space.inner },
  late: {
    fontSize: lock.fontSize.figureUnder,
    lineHeight: lock.lineHeight.figureUnder,
    paddingHorizontal: space[5],
  },
  noLines: { alignItems: "flex-start", gap: space[2] },
  accounts: { gap: size.objectGap },
  pots: { marginTop: space[5] },
  tracks: { gap: size.spendingBarGap },
  track: { height: size.spendingBar, borderRadius: corner.small },
});
