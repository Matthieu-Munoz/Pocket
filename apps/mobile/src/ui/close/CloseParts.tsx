// The month close's pieces on Android (month-close.md § Android layout;
// pocket-components § Close line row, § Group header, § Leftover choice):
// the bar's title with the step under it, the kind headers, the close line
// rows, step 2's content (also the closed summary's) and the leftover
// choice. Real amounts ink, planned pencil; differences are words,
// never a color.
import { CLOSE_COPY as C, type Id, NBSP } from "@pocket/shared";
import { motion, size, space } from "@pocket/tokens";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import type {
  EntryAnimationsValues,
  SharedValue,
} from "react-native-reanimated";
import Animated, { ReduceMotion, withSpring } from "react-native-reanimated";
import { stacksAt } from "../font-scale";
import { amountFamily, amountTextStyle, textFamily, textStyle } from "../fonts";
import { springFor } from "../motion";
import { GroupAvatar } from "../pocket/GroupAvatar";
import { widenSeparators } from "../pocket/MoneyText";
import { OverTag } from "../pocket/Overspend";
import { Button } from "../system/Button";
import { Icon } from "../system/Icon";
import { Pressable } from "../system/Pressable";
import { RadioGroup } from "../system/RadioGroup";
import { SelectField } from "../system/SelectField";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import type {
  CloseKindSection,
  CloseLinesView,
  CloseLineView,
  LeftoverOption,
  LeftoverView,
} from "./close-model";

// ---- the bar ----

/** _Clôture de novembre_ over _Étape 1 sur 3_ (the step is spoken with its name). */
export function CloseBarTitle({
  title,
  subtitle,
  spoken,
  done = false,
  reduced = false,
}: {
  title: string;
  subtitle: string;
  spoken: string;
  /** Closed: `task_alt` after the month's name. */
  done?: boolean;
  reduced?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={`${title}, ${spoken}`}
      style={styles.barTitle}
      testID="close-bar-title"
    >
      <View style={styles.barTitleRow}>
        {/* At 200 % _Clôture de décembre_ takes a second line, not an ellipsis. */}
        <Text
          numberOfLines={2}
          style={[
            textStyle("titleLarge"),
            styles.barTitleText,
            { color: colors.onSurface },
          ]}
        >
          {title}
        </Text>
        {done ? (
          <View style={styles.markSlot}>
            <Animated.View
              testID="close-mark"
              entering={reduced ? fadeMark : drawMark}
              style={styles.mark}
            >
              <Icon
                name="task_alt"
                size={size.iconInline}
                color={colors.onSurface}
              />
            </Animated.View>
          </View>
        ) : null}
      </View>
      <Text
        style={[textStyle("labelMedium"), { color: colors.onSurfaceVariant }]}
      >
        {subtitle}
      </Text>
    </View>
  );
}

// ---- step 2 ----

/**
 * A total and its label (pocket-components § Total row; audit C2): the label
 * `titleSmall`, the real total `amount.body` at weight 600 as the last thing
 * of the row, on the amount column of the lines it sums. From 130 % the
 * total goes under the label.
 */
function TotalRow({ label, real }: { label: string; real: string }) {
  const { colors } = useTheme();
  const rowTop = useRowTop();
  return (
    <View style={rowTop}>
      <Text
        style={[
          textStyle("titleSmall"),
          styles.grow,
          { color: colors.onSurface },
        ]}
      >
        {label}
      </Text>
      <Text
        style={[
          amountTextStyle("body", "real"),
          styles.semiBoldAmount,
          { color: colors.onSurface },
        ]}
      >
        {widenSeparators(real, amountTextStyle("body", "real"))}
      </Text>
    </View>
  );
}

/** _prévu 2 580 €_: the word, then the planned amount in pencil. */
function PlannedText({ amount }: { amount: string }) {
  const theme = useTheme();
  return (
    <Text
      style={[
        textStyle("bodyMedium"),
        { color: theme.colors.onSurfaceVariant },
      ]}
    >
      {`${C.plannedBefore.line} `}
      <Text
        style={[
          amountTextStyle("body", "planned"),
          { color: theme.pocket.pencil },
        ]}
      >
        {widenSeparators(amount, amountTextStyle("body", "planned"))}
      </Text>
    </Text>
  );
}

/**
 * A kind's total over its lines, read as a line is: the real total at the
 * end of its row, _prévu 2 580 €_ under its name.
 */
function KindHeader({ section }: { section: CloseKindSection }) {
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={section.spoken}
      style={styles.kindHeader}
      testID={`close-kind-${section.kind}`}
    >
      <TotalRow label={section.title} real={section.real} />
      <PlannedText amount={section.planned} />
    </View>
  );
}

/**
 * A row's name and real amount: side by side, the amount under the name
 * from 130 % (`stacksAt`; 10-accessibility § Text size and zoom).
 */
function useRowTop() {
  const { fontScale } = useWindowDimensions();
  return stacksAt(fontScale)
    ? [styles.rowTop, styles.rowTopStacked]
    : styles.rowTop;
}

/** The pressed state layer of the app's tappable rows (BudgetRows, ComingMonthRow). */
function useRowPress() {
  const theme = useTheme();
  return {
    android_ripple: {
      color: withOpacity(theme.colors.onSurface, motion.stateLayer.pressed),
    },
  };
}

/** A Close line row (72dp min): name and real, then _prévu_ and the difference in words. */
export function CloseLineRow({
  row,
  onPress,
}: {
  row: CloseLineView;
  onPress: () => void;
}) {
  const theme = useTheme();
  const muted = theme.colors.onSurfaceVariant;
  const rowPress = useRowPress();
  const rowTop = useRowTop();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={row.spoken}
      onPress={onPress}
      {...rowPress}
      style={styles.row}
      testID={`close-line-${row.lineId}`}
    >
      {row.group ? (
        <GroupAvatar group={row.group} size="row" />
      ) : (
        <View style={styles.avatarFallback} />
      )}
      <View style={styles.rowText}>
        <View style={rowTop}>
          <Text
            style={[
              textStyle("bodyLarge"),
              styles.grow,
              { color: theme.colors.onSurface },
            ]}
          >
            {row.name}
          </Text>
          <Text
            style={[
              amountTextStyle("body", "real"),
              { color: theme.colors.onSurface },
            ]}
          >
            {widenSeparators(row.real, amountTextStyle("body", "real"))}
          </Text>
        </View>
        {/* _prévu_ and the words side by side when they fit, else wrapped. */}
        <View style={styles.rowMeta}>
          <View style={styles.planned}>
            <PlannedText amount={row.plannedAmount} />
            {row.overTag ? (
              // Home's `+20 €` tag (round 2, item 7): not spoken on its own,
              // the row's label says the difference.
              <OverTag text={row.overTag} />
            ) : null}
          </View>
          <View style={styles.difference}>
            {row.carry ? (
              <Icon
                name="redo"
                size={size.iconInline}
                color={row.over ? theme.pocket.over : muted}
              />
            ) : null}
            <Text
              style={[
                textStyle("bodyMedium"),
                { color: row.over ? theme.pocket.over : muted },
              ]}
            >
              {row.skipped === null
                ? widenSeparators(row.difference, textStyle("bodyMedium"))
                : [
                    // Skipped at close (C3), as on the web: _Pas ce mois-ci ·
                    // 68 € d’habitude_, the usual amount in pencil.
                    `${row.difference} · `,
                    <Text key="usual" style={{ color: theme.pocket.pencil }}>
                      {widenSeparators(row.skipped, textStyle("bodyMedium"))}
                    </Text>,
                  ]}
            </Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

/**
 * Step 2's content (and the closed summary's): the range, each kind with its
 * lines (the collapsed ones under _Toutes les lignes_), then _Hors plan_.
 */
export function LinesContent({
  view,
  expanded,
  resultFirst = false,
  onExpand,
  onLine,
  onUnplanned,
}: {
  view: CloseLinesView;
  expanded: boolean;
  /**
   * Step 2 on Android: _Reste du mois_ and its figure above the kinds, so
   * the step shows its figure before any scroll (audit question 11).
   */
  resultFirst?: boolean;
  onExpand: () => void;
  onLine: (lineId: Id) => void;
  onUnplanned: () => void;
}) {
  const theme = useTheme();
  const muted = theme.colors.onSurfaceVariant;
  const rowPress = useRowPress();
  return (
    <View style={styles.lines}>
      {resultFirst ? <EquationResult equation={view.equation} /> : null}
      {view.sections.map((section) => (
        <View key={section.kind}>
          <KindHeader section={section} />
          {section.rows
            .filter((r) => expanded || !r.collapsed)
            .map((row) => (
              <CloseLineRow
                key={row.lineId}
                row={row}
                onPress={() => onLine(row.lineId)}
              />
            ))}
        </View>
      ))}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={view.unplanned.spoken}
        onPress={onUnplanned}
        {...rowPress}
        style={styles.unplanned}
        testID="close-unplanned"
      >
        <TotalRow label={C.kinds.unplanned} real={view.unplanned.real} />
        {/* Where a line has _prévu 68 €_: _rien de prévu_ in pencil (C3). */}
        <Text style={[textStyle("bodyMedium"), { color: muted }]}>
          <Text style={{ color: theme.pocket.pencil }}>
            {view.unplanned.planned}
          </Text>
          {` · ${view.unplanned.count}`}
        </Text>
      </Pressable>
      {view.hidden > 0 && !expanded ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: false }}
          onPress={onExpand}
          {...rowPress}
          style={styles.expand}
          testID="close-all-lines"
        >
          <Text
            style={[
              textStyle("labelLarge"),
              styles.grow,
              { color: theme.colors.onSurface },
            ]}
          >
            {C.allLines}
          </Text>
          <Icon name="expand_more" size={size.iconInline} color={muted} />
        </Pressable>
      ) : null}
      <Equation equation={view.equation} />
      {view.note ? (
        <Text style={[textStyle("bodyMedium"), { color: muted }]}>
          {view.note}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * The equation that ends the table (month-close.md § Step 2; audit C3): the
 * kind totals, _Hors plan_ and the carries, each on the amount column with
 * its operator, a rule (`outlineVariant`), then _Reste du mois_ at weight
 * 600. Real figures, ink, `amount.body`. One focus stop, read as a list.
 */
function Equation({ equation }: { equation: CloseLinesView["equation"] }) {
  const { colors } = useTheme();
  const ink = { color: colors.onSurface };
  const amount = amountTextStyle("body", "real");
  return (
    <View
      accessible
      accessibilityLabel={equation.spoken}
      style={styles.equation}
      testID="close-equation"
    >
      {equation.terms.map((term) => (
        <View key={term.label} style={styles.equationRow}>
          <Text style={[textStyle("bodyMedium"), styles.grow, ink]}>
            {term.label}
          </Text>
          <Text style={[amount, ink]}>
            {widenSeparators(
              term.sign === null
                ? term.amount
                : `${term.sign}${NBSP}${term.amount}`,
              amount,
            )}
          </Text>
        </View>
      ))}
      <View
        style={[styles.rule, { backgroundColor: colors.outlineVariant }]}
        testID="close-equation-rule"
      />
      <ResultRow equation={equation} />
    </View>
  );
}

/** _Reste du mois_ at weight 600 and its figure on the amount column. */
function ResultRow({ equation }: { equation: CloseLinesView["equation"] }) {
  const { colors } = useTheme();
  const ink = { color: colors.onSurface };
  const amount = amountTextStyle("body", "real");
  return (
    <View style={styles.equationRow}>
      <Text
        style={[textStyle("bodyMedium"), styles.semiBold, styles.grow, ink]}
      >
        {equation.label}
      </Text>
      <Text style={[amount, styles.semiBoldAmount, ink]}>
        {widenSeparators(equation.result, amount)}
      </Text>
    </View>
  );
}

/** Step 2's result up front (audit question 11): one focus stop. */
function EquationResult({
  equation,
}: {
  equation: CloseLinesView["equation"];
}) {
  return (
    <View
      accessible
      accessibilityLabel={equation.resultSpoken}
      style={styles.resultFirst}
      testID="close-result"
    >
      <ResultRow equation={equation} />
    </View>
  );
}

// ---- step 3 and the summary ----

/**
 * _Reste du mois_ over the month's figure in `amount.display`, ink, no
 * highlighter: the screen's one big figure, the same block in step 3 and
 * the closed summary (month-close.md § Content hierarchy; audit C1). One
 * focus stop; the summary's sentence (_Mis dans la poche Voyage_) and its
 * note sit inside it.
 */
export function LeftoverBlock({
  text,
  spoken,
  testID,
  sentence = null,
  note = null,
}: {
  /** _126,40 €_, _−150,00 €_. */
  text: string;
  /** _Reste du mois de novembre : 126 euros 40._ with the sentences after. */
  spoken: string;
  testID: string;
  /** _Mis dans la poche Voyage_, _Gardé pour décembre : 126,40 €_. */
  sentence?: string | null;
  /** Its transfer ignored: _Mis dans la poche Voyage, virement ignoré : …_. */
  note?: { text: string; testID: string } | null;
}) {
  const { colors } = useTheme();
  const figure = amountTextStyle("display", "real");
  return (
    <View accessible accessibilityLabel={spoken} style={styles.leftover}>
      <Text
        accessibilityRole="header"
        style={[textStyle("labelLarge"), { color: colors.onSurfaceVariant }]}
      >
        {C.steps.leftover}
      </Text>
      <Text style={[figure, { color: colors.onSurface }]} testID={testID}>
        {widenSeparators(text, figure)}
      </Text>
      {sentence ? (
        <Text
          style={[textStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}
        >
          {widenSeparators(sentence, textStyle("bodyMedium"))}
        </Text>
      ) : null}
      {note ? (
        <Text
          style={[textStyle("bodySmall"), { color: colors.onSurfaceVariant }]}
          testID={note.testID}
        >
          {widenSeparators(note.text, textStyle("bodySmall"))}
        </Text>
      ) : null}
    </View>
  );
}

// ---- step 3 ----

/**
 * The Leftover choice: Pocket's radio group as outlined cards
 * (pocket-components § Leftover choice), nothing pre-selected, named by the
 * title; the pot select inside the chosen pot card, with the pot after the
 * move or, `info` first, what a short pot covers. With no pot, the pot
 * option is disabled with _Crée d’abord une poche_ and _Créer une poche_
 * follows.
 */
export function LeftoverChoice({
  view,
  choice,
  potId,
  potNote,
  error,
  disabled,
  onChoice,
  onPot,
  onCreatePot,
}: {
  view: LeftoverView;
  choice: LeftoverOption["value"] | null;
  potId: Id | null;
  /** Under the pot select: _Voyage : 1 800,00 € sur 3 000 €_ or the partial cover. */
  potNote: string | null;
  /** _Choisis quoi faire du reste_. */
  error: string | null;
  disabled: boolean;
  onChoice: (value: LeftoverOption["value"]) => void;
  onPot: (id: Id) => void;
  onCreatePot: () => void;
}) {
  const { colors } = useTheme();
  // A deficit's pot note is the partial cover, an information line.
  const covering = view.toChoose < 0;
  return (
    <View style={styles.choice} testID="leftover-choice">
      <Text
        importantForAccessibility="no"
        style={[textStyle("titleMedium"), { color: colors.onSurface }]}
      >
        {view.title}
      </Text>
      <RadioGroup
        legend={view.titleSpoken}
        legendHidden
        variant="card"
        disabled={disabled}
        value={choice}
        onChange={onChoice}
        errorText={error}
        options={view.options.map((o) => ({
          value: o.value,
          label: o.label,
          description: o.note ?? o.description,
          descriptionSpoken: o.note ?? o.descriptionSpoken,
          disabled: o.disabled,
          // The pot select inside the chosen card (month-close.md step 3).
          content:
            o.value === "pot" && !view.noPots ? (
              <>
                <SelectField
                  label={C.pot}
                  value={potId}
                  options={view.pots.map((p) => ({
                    value: p.id,
                    label: p.name,
                  }))}
                  onChange={onPot}
                  disabled={disabled}
                  testID="leftover-pot"
                />
                {potNote ? (
                  <View style={styles.potNote}>
                    {covering ? (
                      <Icon
                        name="info"
                        size={size.iconInline}
                        color={colors.onSecondaryContainer}
                      />
                    ) : null}
                    <Text
                      style={[
                        textStyle("bodyMedium"),
                        styles.grow,
                        { color: colors.onSecondaryContainer },
                      ]}
                      testID="leftover-pot-note"
                    >
                      {widenSeparators(potNote, textStyle("bodyMedium"))}
                    </Text>
                  </View>
                ) : null}
              </>
            ) : undefined,
        }))}
      />
      {view.noPots && view.options.length > 0 ? (
        <View style={styles.choiceExtra}>
          <Button
            variant="text"
            label={C.createPot}
            onPress={onCreatePot}
            testID="leftover-create-pot"
          />
        </View>
      ) : null}
    </View>
  );
}

// ---- motion ----

const SPATIAL = springFor(motion.expressive.spatialDefault);
const EFFECTS = springFor(motion.expressive.effectsDefault);
const REDUCED_EFFECTS = { ...EFFECTS, reduceMotion: ReduceMotion.Never };

// Only the inner clip changes width. Keep the title and glyph at their
// final sizes throughout the existing pause after a successful close.
function drawMark() {
  "worklet";
  return {
    initialValues: { width: 0 },
    animations: { width: withSpring(size.iconInline, SPATIAL) },
  };
}

function fadeMark() {
  "worklet";
  return {
    initialValues: { opacity: 0 },
    animations: { opacity: withSpring(1, REDUCED_EFFECTS) },
  };
}

/**
 * Shared axis X between the steps (month-close.md § Motion): forward comes
 * in from the right, back from the left, fading. `direction` is +1 / −1 for
 * the move made, 0 before any (the first step doesn't slide). Reduced
 * motion: the fade alone.
 */
export function stepEntering(direction: SharedValue<number>, reduced: boolean) {
  const distance = motion.offset.sharedAxis;
  return (_values: EntryAnimationsValues) => {
    "worklet";
    if (direction.value === 0) return { initialValues: {}, animations: {} };
    if (reduced)
      return {
        initialValues: { opacity: 0 },
        animations: { opacity: withSpring(1, REDUCED_EFFECTS) },
      };
    return {
      initialValues: {
        opacity: 0,
        transform: [{ translateX: direction.value * distance }],
      },
      animations: {
        opacity: withSpring(1, EFFECTS),
        transform: [{ translateX: withSpring(0, SPATIAL) }],
      },
    };
  };
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  barTitle: { flex: 1, justifyContent: "center" },
  barTitleRow: { flexDirection: "row", alignItems: "center", gap: space[1] },
  barTitleText: { flexShrink: 1 },
  markSlot: { width: size.iconInline, height: size.iconInline },
  mark: { overflow: "hidden" },
  lines: { gap: space[1] },
  kindHeader: { gap: space[1], paddingTop: space[4], paddingBottom: space[1] },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space[4],
    minHeight: size.listTwoLine,
    paddingVertical: space[2],
  },
  avatarFallback: { width: size.avatar, height: size.avatar },
  rowText: { flex: 1, gap: space[1] },
  rowTop: { flexDirection: "row", alignItems: "baseline", gap: space[2] },
  rowTopStacked: { flexDirection: "column", alignItems: "flex-start", gap: 0 },
  rowMeta: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: space[2],
  },
  planned: {
    flexDirection: "row",
    alignItems: "center",
    gap: space["1half"],
  },
  difference: { flexDirection: "row", alignItems: "center", gap: space[1] },
  unplanned: {
    paddingVertical: space[2],
    gap: space[1],
    minHeight: size.listTwoLine,
  },
  equation: { gap: space[1], paddingTop: space[4] },
  resultFirst: { paddingBottom: space[2] },
  equationRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: space[2],
  },
  rule: { height: size.hairline, marginVertical: space[1] },
  semiBold: { fontFamily: textFamily(600) },
  semiBoldAmount: { fontFamily: amountFamily("real", true) },
  leftover: { gap: space[1], paddingTop: space[2] },
  expand: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.touchTarget,
  },
  choice: { gap: space[3] },
  choiceExtra: { gap: space[2], paddingLeft: space[2] },
  potNote: { flexDirection: "row", alignItems: "flex-start", gap: space[1] },
});
