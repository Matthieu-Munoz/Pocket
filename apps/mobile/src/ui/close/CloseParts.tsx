// Clôture's parts as locked (D14; cloture-point lock › Clôture): the pocket's
// page (the figure, what it is, Plan's bar with what really happened), the
// slips' answers (one bill, several bills, where the leftover goes) and
// _Novembre en détail_. Pure views from `close-page.ts`.
//
// - `close.radio.choose-what-happens-to-the-leftover`: Comptes' filled pots
//   in a radio group; the chosen pot's level eases to where the share takes
//   it (`FilledPocketArt`'s later level) as its balance counts there, and −
//   and + open under them. They move the share by 10 €.
// - The figure counts from its painted value to a new one (`Counted`, 450
//   ms) when a bill is confirmed, and its bar's parts with it; a sync's
//   cross-fades. Reduced: fades alone.
// - `close.expand.afficher-toutes-les-lignes`: a detail row opens on its
//   lines and its chevron turns; the amount stays still.
import {
  CLOTURE_COPY as C,
  type Cents,
  CLOSE_COPY,
  type CloseShareView,
  formatMoney,
  type Id,
  spokenMoney,
} from "@pocket/shared";
import { corner, lock, motion, size, space } from "@pocket/tokens";
import { type Ref, useEffect, useRef, useState } from "react";
import {
  type HostInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { timingFor } from "../motion";
import { Dashes } from "../objects/Dashes";
import { FilledPocketArt } from "../objects/FilledPocket";
import { objectTextStyle } from "../objects/object-type";
import { PocketFigure } from "../objects/PocketFigure";
import { SlantedLevel } from "../objects/SlantedLevel";
import { Unfold } from "../objects/Unfold";
import { ownChangeNow } from "../own-change";
import { SplitCaptions } from "../plan/SplitCaptions";
import { MoneyInText } from "../pocket/MoneyInText";
import { widenSeparators } from "../pocket/MoneyText";
import { LeadingRow } from "../reports/LeadingRow";
import { Button } from "../system/Button";
import { Checkbox } from "../system/Checkbox";
import { Chevron } from "../system/Chevron";
import { ChoiceCard } from "../system/ChoiceParts";
import { Counted, useJustChanged } from "../system/Counted";
import { CrossFade } from "../system/CrossFade";
import { IconButton } from "../system/IconButton";
import { Reveal } from "../system/Reveal";
import { RingPressable } from "../system/RingPressable";
import { RowMotion } from "../system/RowMotion";
import { useTheme } from "../theme";
import type {
  CloseBarView,
  CloseDetailView,
  ClosePartKey,
  ClosePocketView,
  SharePot,
} from "./close-page";
import { closeCaptions, type lateLines } from "./close-page";

/** The pocket's parts, with its figure's count (motion round, M12). */
const LEVEL = timingFor(motion.budget.plan);

// ---- the pocket's page ----

export function ClosePocketPage({
  view,
  reduced,
}: {
  view: ClosePocketView;
  reduced: boolean;
}) {
  const { pocket } = useTheme();
  const label = textStyle("titleMedium");
  const under = textStyle("bodyMedium");
  return (
    <View style={styles.page}>
      <View accessible accessibilityLabel={view.spoken} testID="close-figure">
        <CrossFade value={view.label} quiet>
          <Text style={[label, { color: pocket.onBrand }]}>{view.label}</Text>
        </CrossFade>
        <Counted cents={view.amount} counts={ownChangeNow()}>
          {(shown) => (
            <PocketFigure
              cents={shown}
              kind={view.pencil ? "planned" : "real"}
              color={pocket.onBrand}
            />
          )}
        </Counted>
        <Reveal open={Boolean(view.under)}>
          <CrossFade value={view.under ?? ""} quiet>
            <MoneyInText style={[under, { color: pocket.brandPencil }]}>
              {view.under ?? ""}
            </MoneyInText>
          </CrossFade>
        </Reveal>
      </View>
      <CloseBar bar={view.bar} reduced={reduced} />
    </View>
  );
}

function partColor(
  key: ClosePartKey,
  pocket: ReturnType<typeof useTheme>["pocket"],
) {
  switch (key) {
    case "fixed":
      return pocket.planSegmentBill;
    case "everyday":
      return pocket.planSegmentSpending;
    case "savings":
      return pocket.planSegmentSavings;
    case "left":
      return pocket.heroSwipe;
    case "unplanned":
      return "transparent";
  }
}

/** The gap between the bar's parts, as Plan's. */
const PART_GAP = space.half + size.hairline;
/** Who keeps its caption when two would overlap. */
const CAPTION_ORDER = ["fixed", "everyday", "savings", "unplanned"] as const;

/** Plan's bar with what really happened: hors plan outlined in dashes, the leftover yellow. */
export function CloseBar({
  bar,
  reduced,
}: {
  bar: CloseBarView;
  reduced: boolean;
}) {
  const { pocket } = useTheme();
  const { fontScale } = useWindowDimensions();
  // Large text doesn't fit under the parts: a key names them instead.
  const legend = stacksAt(fontScale);
  const caption = objectTextStyle("captionLoose");
  return (
    <View
      accessible
      accessibilityLabel={bar.spoken}
      style={bar.income === null ? styles.bar : styles.barOver}
      testID="close-bar"
    >
      <View style={styles.parts}>
        {bar.parts.map((p) => (
          <Part key={p.key} share={p.share} reduced={reduced}>
            <View style={styles.slice}>
              {p.key === "unplanned" ? (
                <Dashes color={pocket.brandPencil} radius={corner.extraSmall} />
              ) : (
                <SlantedLevel
                  level={1}
                  cut={p.key !== "left"}
                  color={partColor(p.key, pocket)}
                />
              )}
            </View>
          </Part>
        ))}
      </View>
      {bar.income !== null ? (
        <View
          style={[
            styles.marker,
            { left: `${bar.income * 100}%`, backgroundColor: pocket.heroSwipe },
          ]}
        >
          <Text
            numberOfLines={1}
            style={[
              caption,
              styles.flag,
              { backgroundColor: pocket.heroSwipe, color: pocket.onHeroSwipe },
              bar.income < 0.45 ? { left: 0 } : { right: 0 },
            ]}
          >
            {C.income}
          </Text>
        </View>
      ) : null}
      {legend ? (
        <View style={styles.legend}>
          {bar.parts
            .filter((p) => p.label)
            .map((p) => (
              <View key={p.key} style={styles.legendItem}>
                <View
                  style={[
                    styles.swatch,
                    { backgroundColor: partColor(p.key, pocket) },
                    p.key === "unplanned" && {
                      borderWidth: size.fieldBorder,
                      borderColor: pocket.brandPencil,
                    },
                  ]}
                />
                <Text style={[caption, { color: pocket.brandPencil }]}>
                  {p.label}
                </Text>
              </View>
            ))}
        </View>
      ) : (
        <SplitCaptions
          captions={closeCaptions(bar.parts)}
          color={pocket.brandPencil}
          gap={PART_GAP}
          priority={CAPTION_ORDER}
          parts={bar.parts.length}
        />
      )}
    </View>
  );
}

/** A part as wide as its share, easing to the person's own new one. */
function Part({
  share,
  reduced,
  children,
}: {
  share: number;
  reduced: boolean;
  children: React.ReactNode;
}) {
  const grow = useSharedValue(share);
  // Read as it draws: a sync's new share takes its place at once.
  const moves = useRef(false);
  moves.current = !reduced && ownChangeNow();
  useEffect(() => {
    grow.value = moves.current ? withTiming(share, LEVEL) : share;
  }, [grow, share]);
  const style = useAnimatedStyle(() => ({ flexGrow: grow.value }));
  return <Animated.View style={[styles.part, style]}>{children}</Animated.View>;
}

// ---- the slips' answers ----

/** A big amount on a slip: a bill's plan (pencil), a balance (ink). */
export function SlipAmount({
  cents,
  planned,
}: {
  cents: Cents;
  planned: boolean;
}) {
  const { colors, pocket } = useTheme();
  return (
    <View style={styles.slipAmount}>
      <PocketFigure
        cents={cents}
        kind={planned ? "planned" : "real"}
        color={planned ? pocket.pencil : colors.onSurface}
      />
    </View>
  );
}

/** Two answers side by side, a third under them (_Valider 68 €_, _Autre montant_, _Pas payée…_). */
export function SlipAnswers({
  primary,
  second,
  third,
  fourth,
}: {
  primary: { label: string; spoken?: string; onPress: () => void };
  second?: { label: string; onPress: () => void };
  third?: { label: string; onPress: () => void };
  /** Under the third, as plain: _Plus tard_. */
  fourth?: { label: string; onPress: () => void };
}) {
  return (
    <View style={styles.answers}>
      <View style={styles.pair}>
        <View style={styles.half}>
          <Button
            object
            variant="primary"
            fullWidth
            label={primary.label}
            accessibilityLabel={primary.spoken}
            onPress={primary.onPress}
            testID="slip-primary"
          />
        </View>
        {second ? (
          <View style={styles.half}>
            <Button
              object
              variant="tonal"
              fullWidth
              label={second.label}
              onPress={second.onPress}
              testID="slip-second"
            />
          </View>
        ) : null}
      </View>
      {third ? (
        <Button
          variant="text"
          label={third.label}
          onPress={third.onPress}
          testID="slip-third"
        />
      ) : null}
      {fourth ? (
        <Button
          variant="text"
          label={fourth.label}
          onPress={fourth.onPress}
          testID="slip-fourth"
        />
      ) : null}
    </View>
  );
}

export type BillRow = {
  lineId: string;
  name: string;
  amount: Cents;
  /** Its own amount, changed from the plan. */
  changed: boolean;
  on: boolean;
};

/** _Tu as bien payé ça ?_: every bill ticked; untick what wasn't paid, press an amount to change it. */
export function BillsList({
  rows,
  onTick,
  onAmount,
}: {
  rows: readonly BillRow[];
  onTick: (lineId: string, on: boolean) => void;
  onAmount: (lineId: string) => void;
}) {
  const { pocket, colors } = useTheme();
  const money = amountTextStyle("body", "real");
  return (
    <View testID="close-bills">
      {rows.map((r) => (
        <Checkbox
          key={r.lineId}
          label={r.name}
          accessibilityLabel={`${r.name}, ${spokenMoney(r.amount)}`}
          checked={r.on}
          onChange={(on) => onTick(r.lineId, on)}
          trailing={
            <RingPressable
              ring={{ radius: corner.small, inside: true }}
              accessibilityRole="button"
              accessibilityLabel={C.changeAmount(r.name, spokenMoney(r.amount))}
              onPress={() => onAmount(r.lineId)}
              style={styles.billAmount}
            >
              <CrossFade value={r.amount} align="end" quiet>
                <MoneyInText
                  style={[
                    money,
                    {
                      color: r.on ? colors.onSurface : pocket.pencil,
                      textDecorationLine: r.on ? "none" : "line-through",
                    },
                  ]}
                >
                  {formatMoney(r.amount)}
                </MoneyInText>
              </CrossFade>
            </RingPressable>
          }
        />
      ))}
    </View>
  );
}

/** _Où vont les 126,40 € ?_: the pots, _En décembre_, then − and + under a chosen pot. */
export function ShareChoice({
  view,
  pots,
  nextLabel,
  nextNote,
  error,
  firstRef,
  choice,
  onChoose,
  onStep,
  onType,
  onCreate,
}: {
  view: CloseShareView;
  pots: readonly SharePot[];
  /** _En décembre_. */
  nextLabel: string;
  /** _+4,07 € par jour_, or _6,40 € de plus_ once a pot takes part. */
  nextNote: { text: string; spoken: string };
  error: string | null;
  /** The first choice, where TalkBack goes on _Choisis d’abord…_. */
  firstRef?: Ref<HostInstance | null>;
  /** What the person chose, as one word: another is their own change. */
  choice: string;
  onChoose: (to: string) => void;
  onStep: (direction: "less" | "more") => void;
  /** The share pressed: it is typed (HZ-57). */
  onType: () => void;
  /** No pot at all: _Créer une poche_ (HZ-59). */
  onCreate: (() => void) | null;
}) {
  const { colors, pocket } = useTheme();
  const { fontScale } = useWindowDimensions();
  const columns =
    Math.round(fontScale * 100) >= lock.ratio.twoARowAt * 100 ? 2 : 3;
  const chosen = pots.find((p) => p.selected);
  const chose = useJustChanged(choice);
  const own = chose || ownChangeNow();
  const name = textStyle("bodyMedium");
  const money = amountTextStyle("pot", "real");
  const caption = objectTextStyle("captionLoose");
  return (
    <View style={styles.share}>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={
          view.kind === "short" ? C.whereFromGroup : C.whereToGroup
        }
        style={styles.shareGroup}
      >
        <View style={styles.pots}>
          {pots.map((p, i) => (
            <View key={p.id} style={{ width: `${100 / columns}%` }}>
              <ChoiceCard
                ref={i === 0 ? firstRef : undefined}
                selected={p.selected}
                label={p.spoken}
                radius={corner.slip}
                onPress={() => onChoose(p.id)}
                style={styles.pot}
                testID="close-pot"
              >
                <FilledPocketArt
                  variant="detail"
                  view={p.view}
                  laterLevel={p.view.laterLevel ?? null}
                  trial={{ ms: motion.budget.plan, own }}
                />
                <Text
                  style={[name, styles.center, { color: colors.onSurface }]}
                >
                  {p.name}
                </Text>
                {/* Its balance goes with its levels. */}
                <Counted cents={p.after} counts={own} style={styles.potAmount}>
                  {(shown) => (
                    <MoneyInText
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      style={[
                        money,
                        styles.center,
                        { color: colors.onSurface },
                      ]}
                      testID="close-pot-amount"
                    >
                      {formatMoney(shown)}
                    </MoneyInText>
                  )}
                </Counted>
                {p.goal ? (
                  <MoneyInText
                    style={[caption, styles.center, { color: pocket.pencil }]}
                  >
                    {p.goal}
                  </MoneyInText>
                ) : null}
              </ChoiceCard>
            </View>
          ))}
        </View>
        <ChoiceCard
          ref={pots.length === 0 ? firstRef : undefined}
          selected={view.nextMonth.selected}
          label={`${nextLabel}, ${nextNote.spoken}`}
          radius={corner.medium}
          border={pocket.pencilLine}
          onPress={() => onChoose("nextMonth")}
          style={styles.next}
          testID="close-next-month"
        >
          <Text style={[textStyle("titleMedium"), { color: colors.onSurface }]}>
            {nextLabel}
          </Text>
          <CrossFade value={nextNote.text} align="end" quiet>
            <MoneyInText
              style={[textStyle("bodyMedium"), { color: pocket.pencil }]}
            >
              {nextNote.text}
            </MoneyInText>
          </CrossFade>
        </ChoiceCard>
      </View>
      <Reveal open={onCreate !== null} gap={space[3]}>
        {onCreate ? (
          <View style={styles.create}>
            <Button
              variant="text"
              label={CLOSE_COPY.createPot}
              onPress={onCreate}
              testID="close-create-pot"
            />
          </View>
        ) : null}
      </Reveal>
      <Reveal open={error !== null} gap={space[3]}>
        <Text
          accessibilityLiveRegion="polite"
          style={[textStyle("bodyMedium"), { color: colors.onSurface }]}
          testID="close-share-error"
        >
          {error}
        </Text>
      </Reveal>
      <Reveal open={Boolean(chosen && view.step)} gap={space[3]}>
        {chosen && view.step ? (
          <View style={styles.step} testID="close-step">
            <Text
              style={[
                textStyle("bodyLarge"),
                styles.stepName,
                { color: colors.onSurface },
              ]}
            >
              {chosen.name}
            </Text>
            <View style={styles.stepControls} testID="close-step-controls">
              <IconButton
                icon="remove"
                label={C.less}
                disabled={!view.step.canLess}
                onPress={() => onStep("less")}
                testID="close-less"
              />
              <RingPressable
                ring={{ radius: corner.small, inside: true }}
                accessibilityRole="button"
                accessibilityLabel={C.changeAmount(
                  chosen.name,
                  spokenMoney(view.step.put),
                )}
                onPress={onType}
                style={styles.put}
                testID="close-share-type"
              >
                <MoneyInText
                  style={[
                    amountTextStyle("title", "real"),
                    { color: colors.onSurface },
                  ]}
                >
                  {formatMoney(view.step.put)}
                </MoneyInText>
              </RingPressable>
              <IconButton
                icon="add"
                label={C.more}
                disabled={!view.step.canMore}
                onPress={() => onStep("more")}
                testID="close-more"
              />
            </View>
          </View>
        ) : null}
      </Reveal>
    </View>
  );
}

// ---- Novembre en détail ----

export function CloseDetail({
  view,
  late,
  onOpen,
}: {
  view: CloseDetailView;
  late: ReturnType<typeof lateLines>;
  /** A purchase's own page (HZ-65, HZ-66). */
  onOpen: (tx: Id) => void;
}) {
  const { colors, pocket } = useTheme();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const opens = (tx: Id | null) => (tx ? () => onOpen(tx) : null);
  const label = textStyle("bodyLarge");
  const money = amountTextStyle("body", "real");
  const pencilMoney = amountTextStyle("body", "planned");
  const small = textStyle("bodySmall");
  return (
    <View style={styles.detail} testID="close-detail">
      <Text
        accessibilityRole="header"
        style={[objectTextStyle("sectionTitle"), { color: colors.onSurface }]}
      >
        {view.title}
      </Text>
      <RowMotion scope={view.title} gap={space[1]}>
        {view.rows.map((row) => {
          const expandable = row.lines.length > 0;
          const expanded = expandable && open.has(row.key);
          const summary = (
            <>
              <Text style={[label, styles.grow, { color: colors.onSurface }]}>
                {row.label}
              </Text>
              <CrossFade value={row.text} align="end">
                <MoneyInText
                  style={[
                    row.pencil ? pencilMoney : money,
                    { color: colors.onSurface },
                  ]}
                >
                  {row.text}
                </MoneyInText>
              </CrossFade>
            </>
          );
          return (
            <View
              key={row.key}
              style={[styles.detailRow, { borderBottomColor: pocket.divider }]}
            >
              {expandable ? (
                <RingPressable
                  ring={{ radius: corner.small, inside: true }}
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  accessibilityLabel={row.spoken}
                  onPress={() =>
                    setOpen((s) => {
                      const next = new Set(s);
                      if (next.has(row.key)) next.delete(row.key);
                      else next.add(row.key);
                      return next;
                    })
                  }
                  style={styles.sum}
                  testID="close-detail-row"
                >
                  <Chevron
                    open={expanded}
                    size={size.iconInline}
                    color={pocket.pencil}
                  />
                  {summary}
                </RingPressable>
              ) : (
                <View
                  accessible
                  accessibilityLabel={row.spoken}
                  style={[styles.sum, styles.staticSum]}
                >
                  {summary}
                </View>
              )}
              <Unfold open={expanded}>
                <RowMotion scope={row.key}>
                  {row.lines.map((l) => (
                    <LeadingRow
                      key={l.key}
                      onPress={opens(l.tx)}
                      label={l.spoken}
                      style={styles.line}
                      testID={l.tx ? "close-purchase" : undefined}
                    >
                      <View style={styles.grow}>
                        <Text
                          style={[
                            textStyle("bodyMedium"),
                            { color: colors.onSurface },
                          ]}
                        >
                          {l.name}
                        </Text>
                        {l.note ? (
                          <MoneyInText
                            style={[small, { color: pocket.pencil }]}
                          >
                            {l.note}
                          </MoneyInText>
                        ) : null}
                      </View>
                      {l.planned ? (
                        <MoneyInText style={[small, { color: pocket.pencil }]}>
                          {l.planned}
                        </MoneyInText>
                      ) : null}
                      <MoneyInText
                        style={[
                          l.pencil ? pencilMoney : money,
                          {
                            color: l.pencil ? pocket.pencil : colors.onSurface,
                          },
                        ]}
                      >
                        {l.amount}
                      </MoneyInText>
                    </LeadingRow>
                  ))}
                </RowMotion>
              </Unfold>
            </View>
          );
        })}
      </RowMotion>
      <View
        accessible
        accessibilityLabel={view.total.spoken}
        style={styles.total}
        testID="close-detail-total"
      >
        <Text
          style={[
            textStyle("titleMedium"),
            styles.grow,
            { color: colors.onSurface },
          ]}
        >
          {view.total.label}
        </Text>
        {/* On the highlighter, as web and the lock. */}
        <View style={[styles.swipe, { backgroundColor: pocket.heroSwipe }]}>
          <CrossFade value={view.total.text} align="end" quiet>
            <MoneyInText
              style={[
                amountTextStyle(
                  "title",
                  view.total.pencil ? "planned" : "real",
                ),
                { color: pocket.onHeroSwipe },
              ]}
            >
              {view.total.text}
            </MoneyInText>
          </CrossFade>
        </View>
      </View>
      <RowMotion scope={view.title} gap={space[1]}>
        {late.map((l) => (
          <LeadingRow
            key={l.key}
            onPress={opens(l.tx)}
            label={l.spoken}
            testID="close-late"
            hitSlop={{ top: space[4], bottom: space[4] }}
          >
            <Text style={[textStyle("bodyMedium"), { color: pocket.pencil }]}>
              {widenSeparators(l.text, textStyle("bodyMedium"))}
            </Text>
          </LeadingRow>
        ))}
      </RowMotion>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    paddingHorizontal: size.pocketInset,
    paddingTop: space[3],
    gap: space[1],
  },
  bar: { marginTop: space[4], gap: space["1half"] },
  barOver: { marginTop: space[10] - space.half, gap: space["1half"] },
  parts: { flexDirection: "row", gap: PART_GAP },
  part: { flexBasis: 0, minWidth: PART_GAP },
  slice: {
    height: space[10] + space[1],
    borderRadius: corner.extraSmall,
    overflow: "hidden",
  },
  marker: {
    position: "absolute",
    top: -space[2],
    width: space.half,
    height: space[10] + space[1] + space[4],
  },
  flag: {
    position: "absolute",
    top: -space[4],
    paddingHorizontal: space["1half"],
    borderRadius: corner.extraSmall,
  },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  legendItem: { flexDirection: "row", alignItems: "center", gap: space[1] },
  swatch: {
    width: space[3],
    height: space[3],
    borderRadius: corner.extraSmall,
  },
  slipAmount: { marginTop: space[1] },
  answers: { gap: space[1], alignItems: "center" },
  pair: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space[2],
    alignSelf: "stretch",
  },
  half: { flexGrow: 1, flexBasis: lock.size.kitPage / 2 },
  billAmount: {
    minHeight: size.touchTarget,
    minWidth: size.touchTarget + space[6],
    justifyContent: "center",
    alignItems: "flex-end",
    paddingHorizontal: space[1],
  },
  share: { gap: space[3] },
  shareGroup: { gap: space[3] },
  pots: { flexDirection: "row", flexWrap: "wrap", rowGap: space[2] },
  pot: {
    alignItems: "center",
    marginHorizontal: space[1],
    padding: space[1],
  },
  potAmount: { alignSelf: "stretch" },
  center: { textAlign: "center" },
  next: {
    minHeight: size.touchTarget + space[2],
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    // A wrapping row packs its lines at the top: centre them, or the name
    // and note sit on the card's top edge (seen on the emulator).
    alignContent: "center",
    gap: space[2],
    paddingHorizontal: space[3],
    paddingVertical: space[2],
  },
  // At 2.0 the name keeps its words whole and the stepper wraps under it,
  // whole, to the right (Voy/age on the emulator before).
  step: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space[2],
  },
  stepName: { flexGrow: 1 },
  stepControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    marginLeft: "auto",
  },
  put: { minHeight: size.touchTarget, justifyContent: "center" },
  create: { alignItems: "center" },
  detail: { gap: space[1] },
  detailRow: { borderBottomWidth: size.hairline },
  sum: {
    minHeight: size.touchTarget + space[1],
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
  },
  staticSum: { paddingLeft: size.iconInline + space[2] },
  grow: { flex: 1 },
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    paddingLeft: lock.space.detailIndent,
    paddingVertical: space[1],
  },
  swipe: {
    paddingHorizontal: space[2] + space.half,
    paddingVertical: space.half + size.hairline,
    borderTopLeftRadius: corner.extraSmall,
    borderTopRightRadius: corner.small,
    borderBottomRightRadius: corner.extraSmall,
    borderBottomLeftRadius: corner.extraSmall,
  },
  total: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: space[3],
    gap: space[2],
  },
});
