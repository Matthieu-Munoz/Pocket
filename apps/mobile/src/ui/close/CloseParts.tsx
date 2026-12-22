// Clôture's parts as locked (D14; cloture-point lock › Clôture): the pocket's
// page (the figure, what it is, Plan's bar with what really happened), the
// slips' answers (one bill, several bills, where the leftover goes) and
// _Novembre en détail_. Pure views from `close-page.ts`.
//
// - `close.radio.choose-what-happens-to-the-leftover`: Comptes' filled pots
//   in a radio group; the chosen pot's level eases to where the share takes
//   it (`FilledPocketArt`'s later level, 450 ms in the lock; reduced: at
//   once). − and + move the share by 10 €.
// - The figure counts from its painted value to a new one (`useCount`, 450
//   ms; reduced: at once) when a bill is confirmed.
// - `controls.total.disclose`: a detail row opens on its lines; the amount
//   stays still.
import {
  CLOTURE_COPY as C,
  type Cents,
  type CloseShareView,
  formatMoney,
  spokenMoney,
} from "@pocket/shared";
import { corner, lock, size, space } from "@pocket/tokens";
import { type Ref, useEffect, useRef, useState } from "react";
import {
  type HostInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { Dashes } from "../objects/Dashes";
import { FilledPocketArt } from "../objects/FilledPocket";
import { objectTextStyle } from "../objects/object-type";
import { PocketFigure } from "../objects/PocketFigure";
import { SlantedLevel } from "../objects/SlantedLevel";
import { SplitCaptions } from "../plan/SplitCaptions";
import { MoneyInText } from "../pocket/MoneyInText";
import { widenSeparators } from "../pocket/MoneyText";
import { Button } from "../system/Button";
import { Checkbox } from "../system/Checkbox";
import { ChoiceCard } from "../system/ChoiceParts";
import { Icon } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import type {
  CloseBarView,
  CloseDetailView,
  ClosePartKey,
  ClosePocketView,
  SharePot,
} from "./close-page";
import { closeCaptions } from "./close-page";

/**
 * `close.radio.choose-what-happens-to-the-leftover`: a chosen pot's level,
 * the pocket's parts and the balance count move over 450 ms on the standard
 * curve. The catalogue's own timing, not Plan's budget (`motion.budget.plan`
 * happens to be 450 too): no token holds it yet, contract request for
 * `motion.duration.potLevel`.
 */
export const LEVEL_MS = 450;
const LEVEL = {
  duration: LEVEL_MS,
  easing: Easing.bezier(0.2, 0, 0, 1),
};

/** A figure counting from its painted value to `cents` (450 ms); at once reduced. */
export function useCount(cents: Cents, reduced: boolean): Cents {
  const [shown, setShown] = useState(cents);
  const paint = useRef(cents);
  useEffect(() => {
    if (reduced || paint.current === cents) {
      paint.current = cents;
      setShown(cents);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const from = paint.current;
    const tick = () => {
      const t = Math.min(1, (performance.now() - start) / LEVEL_MS);
      paint.current = Math.round(cents + (from - cents) * (1 - t) ** 3);
      setShown(paint.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [cents, reduced]);
  return shown;
}

// ---- the pocket's page ----

export function ClosePocketPage({
  view,
  reduced,
}: {
  view: ClosePocketView;
  reduced: boolean;
}) {
  const { pocket } = useTheme();
  const shown = useCount(view.amount, reduced);
  const label = textStyle("titleMedium");
  const under = textStyle("bodyMedium");
  return (
    <View style={styles.page}>
      <View accessible accessibilityLabel={view.spoken} testID="close-figure">
        <Text style={[label, { color: pocket.onBrand }]}>{view.label}</Text>
        <PocketFigure
          cents={shown}
          kind={view.pencil ? "planned" : "real"}
          color={pocket.onBrand}
        />
        {view.under ? (
          <MoneyInText style={[under, { color: pocket.brandPencil }]}>
            {view.under}
          </MoneyInText>
        ) : null}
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

/** A part as wide as its share, easing to a new one (450 ms; at once reduced). */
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
  useEffect(() => {
    grow.value = reduced ? share : withTiming(share, LEVEL);
  }, [grow, share, reduced]);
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
}: {
  primary: { label: string; spoken?: string; onPress: () => void };
  second?: { label: string; onPress: () => void };
  third?: { label: string; onPress: () => void };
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
  onChoose,
  onStep,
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
  onChoose: (to: string) => void;
  onStep: (direction: "less" | "more") => void;
}) {
  const { colors, pocket } = useTheme();
  const { fontScale } = useWindowDimensions();
  const columns =
    Math.round(fontScale * 100) >= lock.ratio.twoARowAt * 100 ? 2 : 3;
  const chosen = pots.find((p) => p.selected);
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
                />
                <Text
                  style={[name, styles.center, { color: colors.onSurface }]}
                >
                  {p.name}
                </Text>
                <MoneyInText
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={[money, styles.center, { color: colors.onSurface }]}
                  testID="close-pot-amount"
                >
                  {p.amount}
                </MoneyInText>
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
          <MoneyInText
            style={[textStyle("bodyMedium"), { color: pocket.pencil }]}
          >
            {nextNote.text}
          </MoneyInText>
        </ChoiceCard>
      </View>
      {error ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[textStyle("bodyMedium"), { color: colors.onSurface }]}
          testID="close-share-error"
        >
          {error}
        </Text>
      ) : null}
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
            <MoneyInText
              accessibilityLabel={spokenMoney(view.step.put)}
              style={[
                amountTextStyle("title", "real"),
                { color: colors.onSurface },
              ]}
            >
              {formatMoney(view.step.put)}
            </MoneyInText>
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
    </View>
  );
}

// ---- Novembre en détail ----

export function CloseDetail({
  view,
  late,
}: {
  view: CloseDetailView;
  late: readonly { key: string; text: string; spoken: string }[];
}) {
  const { colors, pocket } = useTheme();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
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
      {view.rows.map((row) => {
        const expandable = row.lines.length > 0;
        const expanded = expandable && open.has(row.key);
        const summary = (
          <>
            <Text style={[label, styles.grow, { color: colors.onSurface }]}>
              {row.label}
            </Text>
            <MoneyInText
              style={[
                row.pencil ? pencilMoney : money,
                { color: colors.onSurface },
              ]}
            >
              {row.text}
            </MoneyInText>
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
                <Icon
                  name={expanded ? "expand_less" : "expand_more"}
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
            {expanded
              ? row.lines.map((l) => (
                  <View
                    key={l.key}
                    accessible
                    accessibilityLabel={l.spoken}
                    style={styles.line}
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
                        <MoneyInText style={[small, { color: pocket.pencil }]}>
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
                        { color: l.pencil ? pocket.pencil : colors.onSurface },
                      ]}
                    >
                      {l.amount}
                    </MoneyInText>
                  </View>
                ))
              : null}
          </View>
        );
      })}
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
          <MoneyInText
            style={[
              amountTextStyle("title", view.total.pencil ? "planned" : "real"),
              { color: pocket.onHeroSwipe },
            ]}
          >
            {view.total.text}
          </MoneyInText>
        </View>
      </View>
      {late.map((l) => (
        <Text
          key={l.key}
          accessibilityLabel={l.spoken}
          style={[textStyle("bodyMedium"), { color: pocket.pencil }]}
          testID="close-late"
        >
          {widenSeparators(l.text, textStyle("bodyMedium"))}
        </Text>
      ))}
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
