// The inside of the sheets the objects open (pocket-objects § Sheet rows):
// short rows that add up to the figure that was pressed. Each body goes in
// the app's own sheet, `InfoSheet` or, for the purchase, `FormSheet`, under
// the title its view gives. What is planned is in pencil.
import {
  type AccountSheetView,
  type IsoDate,
  OBJECTS_COPY,
  PACE_COPY,
  type PaceView,
  type PurchaseView,
  type RestBreakdown,
  type RestDetail,
  type RestRow,
  restOpens,
  type TicketAction,
  type TicketView,
  ticketChoices,
} from "@pocket/shared";
import { corner, lock, objectType, size, space } from "@pocket/tokens";
import { type ReactNode, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import type { KeypadKey } from "../add/keypad-input";
import { stacksAt } from "../font-scale";
import {
  type AmountRoleStyle,
  amountTextStyle,
  sheetAmountStyle,
  textStyle,
} from "../fonts";
import { widenSeparators } from "../pocket/MoneyText";
import { Button } from "../system/Button";
import { Chevron } from "../system/Chevron";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { AmountEntry } from "./AmountEntry";
import { ChoiceStrip } from "./ChoiceStrip";
import { Dashes } from "./Dashes";
import { FadedHatch } from "./FadedHatch";
import { objectSize, objectTextStyle } from "./object-type";
import { Unfold } from "./Unfold";

export type SheetRow = {
  id: string;
  label: string;
  text: string;
  planned: boolean;
  /** Without one, the label then the amount. */
  spoken?: string;
};

/**
 * Rows that add up: the first and the last, the start and the end, are big.
 * One that `opens` something is pressed, and looks the same at rest.
 */
export function SheetRows({
  rows,
  opens,
}: {
  rows: readonly SheetRow[];
  opens?: (id: string) => (() => void) | undefined;
}) {
  return (
    <View>
      {rows.map((row, i) => (
        <Row
          key={row.id}
          row={row}
          weight={i === 0 || i === rows.length - 1 ? "black" : undefined}
          first={i === 0}
          onPress={opens?.(row.id)}
        />
      ))}
    </View>
  );
}

/** A 40dp row's touch target, half of what is missing on each side. */
const ROW_SLOP = (size.touchTarget - space[10]) / 2;

/** The line between two rows, quieter than a section's. */
function useRule() {
  const { colors, dark, highContrast } = useTheme();
  return highContrast
    ? colors.outlineVariant
    : withOpacity(colors.outlineVariant, dark ? 0.45 : 0.4);
}

function Row({
  row,
  weight,
  first = false,
  onPress,
}: {
  row: SheetRow;
  weight?: AmountWeight;
  first?: boolean;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  const rule = useRule();
  const style = [
    styles.row,
    !first && {
      borderTopWidth: size.hairline,
      borderTopColor: rule,
    },
  ];
  const words = (
    <>
      <Text
        style={[
          textStyle(weight === "black" ? "titleMedium" : "bodyLarge"),
          styles.label,
          { color: colors.onSurface },
        ]}
      >
        {row.label}
      </Text>
      <Amount text={row.text} planned={row.planned} weight={weight} />
    </>
  );
  if (!onPress)
    return (
      <View accessible accessibilityLabel={row.spoken} style={style}>
        {words}
      </View>
    );
  return (
    <RingPressable
      ring={{ radius: corner.small, inside: true }}
      accessibilityRole="button"
      accessibilityLabel={row.spoken ?? `${row.label}, ${row.text}`}
      hitSlop={{ top: ROW_SLOP, bottom: ROW_SLOP }}
      onPress={onPress}
      style={style}
    >
      {words}
    </RingPressable>
  );
}

/**
 * `black`: the start and the end of a sum, in the title's size; `bold` and
 * `semiBold` at the row's. None: a step of the sum.
 */
type AmountWeight = "semiBold" | "bold" | "black";

function Amount({
  text,
  planned,
  weight,
}: {
  text: string;
  planned: boolean;
  weight?: AmountWeight;
}) {
  const { colors, pocket } = useTheme();
  const kind = planned ? "planned" : "real";
  const style: AmountRoleStyle = weight
    ? sheetAmountStyle(weight === "black" ? "title" : "body", kind, weight)
    : amountTextStyle("body", kind);
  return (
    <Text
      style={[
        style,
        styles.amount,
        { color: planned ? pocket.pencil : colors.onSurface },
      ]}
    >
      {widenSeparators(text, style)}
    </Text>
  );
}

/** What a sheet is about, over its rows. */
export function Caption({ children }: { children: string }) {
  const { pocket } = useTheme();
  const style = textStyle("bodyMedium");
  return (
    <Text style={[style, styles.caption, { color: pocket.pencil }]}>
      {widenSeparators(children, style)}
    </Text>
  );
}

function Note({ children }: { children: string }) {
  const { colors } = useTheme();
  const style = textStyle("bodyMedium");
  return (
    <Text style={[style, styles.note, { color: colors.onSurfaceVariant }]}>
      {widenSeparators(children, style)}
    </Text>
  );
}

// ---- D’où vient ton reste ----

/** What made the figure: each row opens on its details. */
export function RestBody({
  view,
  onDetail,
}: {
  view: RestBreakdown;
  /** Opens the line or the operation a detail is about (`restOpens`). */
  onDetail?: (detail: RestDetail) => void;
}) {
  const { colors, pocket } = useTheme();
  const total = {
    ...sheetAmountStyle("title", "real", "bold"),
    fontSize: lock.fontSize.sheetTotal,
    lineHeight: lock.lineHeight.sheetTotal,
  };
  return (
    <View style={styles.inset}>
      {view.rows.map((row) => (
        <RestLine key={row.key} row={row} onDetail={onDetail} />
      ))}
      <View
        accessible
        accessibilityLabel={view.total.spoken}
        style={[styles.row, styles.total]}
      >
        <Text
          style={[
            textStyle("titleMedium"),
            styles.label,
            { color: colors.onSurface },
          ]}
        >
          {view.total.label}
        </Text>
        <View style={[styles.highlight, { backgroundColor: pocket.heroSwipe }]}>
          <Text style={[total, { color: pocket.onHeroSwipe }]}>
            {widenSeparators(view.total.text, total)}
          </Text>
        </View>
      </View>
      <Note>{view.note}</Note>
    </View>
  );
}

function RestLine({
  row,
  onDetail,
}: {
  row: RestRow;
  onDetail?: (detail: RestDetail) => void;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const line = {
    borderBottomWidth: size.hairline,
    borderBottomColor: colors.outlineVariant,
  };
  const words = (
    <>
      <Text
        style={[
          textStyle("bodyLarge"),
          styles.label,
          { color: colors.onSurface },
        ]}
      >
        {row.label}
      </Text>
      <Amount text={row.text} planned={row.planned} weight="semiBold" />
    </>
  );
  if (row.details.length === 0)
    return (
      <View
        accessible
        accessibilityLabel={row.spoken}
        style={[styles.row, styles.opens, line]}
      >
        {words}
      </View>
    );
  return (
    <View style={line}>
      <RingPressable
        ring={{ radius: corner.small, inside: true }}
        accessibilityRole="button"
        accessibilityLabel={row.spoken}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={[styles.row, styles.opens]}
      >
        <Chevron
          open={open}
          size={size.iconDense}
          color={colors.onSurfaceVariant}
        />
        {words}
      </RingPressable>
      <Unfold open={open}>
        <View style={styles.details}>
          {row.details.map((detail, i) => (
            <Detail
              // biome-ignore lint/suspicious/noArrayIndexKey: two can say the same
              key={`${i}-${detail.label}`}
              detail={detail}
              onPress={
                onDetail && restOpens(detail)
                  ? () => onDetail(detail)
                  : undefined
              }
            />
          ))}
        </View>
      </Unfold>
    </View>
  );
}

function Detail({
  detail,
  onPress,
}: {
  detail: RestDetail;
  onPress?: () => void;
}) {
  const { pocket } = useTheme();
  const amount = {
    ...amountTextStyle("body", detail.planned ? "planned" : "real"),
    ...objectSize("labelLoose"),
  };
  const inside = (
    <>
      <Text
        style={[
          objectTextStyle("labelLoose"),
          styles.label,
          { color: pocket.pencil },
        ]}
      >
        {detail.label}
      </Text>
      <Text style={[amount, styles.amount, { color: pocket.pencil }]}>
        {widenSeparators(detail.text, amount)}
      </Text>
    </>
  );
  if (!onPress)
    return (
      <View accessible accessibilityLabel={detail.spoken} style={styles.detail}>
        {inside}
      </View>
    );
  return (
    <RingPressable
      ring={{ radius: corner.small, inside: true }}
      accessibilityRole="button"
      accessibilityLabel={detail.spoken}
      onPress={onPress}
      style={[styles.detail, styles.pressed]}
    >
      {inside}
    </RingPressable>
  );
}

// ---- an account ----

/** Today, what is still to come, the end; then its operations. */
export function AccountBody({
  view,
  opens,
  onOperations,
}: {
  view: AccountSheetView;
  /** What a row opens, by its id; none: it only says (`accountRowOpens`). */
  opens?: (id: string) => (() => void) | undefined;
  onOperations: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.inset}>
      <SheetRows rows={view.rows} opens={opens} />
      {view.belowZero ? (
        <Text
          style={[
            textStyle("titleSmall"),
            styles.below,
            { color: colors.onSurface },
          ]}
        >
          {view.belowZero}
        </Text>
      ) : null}
      <Pair>
        <Button
          object
          variant="tonal"
          label={OBJECTS_COPY.operations}
          onPress={onOperations}
        />
      </Pair>
    </View>
  );
}

// ---- a payment ----

/** A ticket's day, amount, account and status, then what can be done. */
export function PaymentBody({
  ticket,
  onChoice,
}: {
  ticket: TicketView;
  onChoice: (choice: TicketAction) => void;
}) {
  const { colors } = useTheme();
  const rule = useRule();
  const { day, account } = ticket.sheet;
  const words = [textStyle("bodyLarge"), { color: colors.onSurface }];
  return (
    <View style={styles.inset}>
      <View style={styles.row}>
        <Text style={[words, textStyle("titleMedium"), styles.label]}>
          {day}
        </Text>
        <Amount text={ticket.amount} planned weight="black" />
      </View>
      <View
        style={[
          styles.row,
          {
            borderTopWidth: size.hairline,
            borderTopColor: rule,
          },
        ]}
      >
        {account ? <Text style={[words, styles.label]}>{account}</Text> : null}
        <Text style={[words, styles.amount]}>{ticket.status}</Text>
      </View>
      <Pair>
        {ticketChoices(ticket).map((choice, i) => (
          <Button
            key={choice.kind}
            object
            variant={i === 0 ? "tonal" : "text"}
            label={choice.label}
            onPress={() => onChoice(choice)}
          />
        ))}
      </Pair>
    </View>
  );
}

/** A sheet's buttons, in its middle: side by side while they fit. */
function Pair({ children }: { children: ReactNode }) {
  return <View style={styles.pair}>{children}</View>;
}

// ---- Ton rythme ----

/** The pace, and what would be left at none of it, at half and at all of it. */
export function PaceBody({ pace, end }: { pace: PaceView; end: IsoDate }) {
  const { colors, pocket } = useTheme();
  const lines = [
    { id: "day", label: pace.dayLabel, text: pace.day },
    ...(pace.week && pace.weekLabel
      ? [{ id: "week", label: pace.weekLabel, text: pace.week }]
      : []),
  ];
  return (
    <View style={styles.inset}>
      <Caption>{PACE_COPY.note}</Caption>
      <View>
        {lines.map((line, i) => (
          <Row
            key={line.id}
            row={{ ...line, planned: false }}
            weight="bold"
            first={i === 0}
          />
        ))}
      </View>
      <View>
        <Text
          style={[
            textStyle("titleMedium"),
            styles.leftOn,
            { color: colors.onSurface },
          ]}
        >
          {PACE_COPY.leftOn(end)}
        </Text>
        {pace.rows.map((row) => (
          <Measure
            key={row.rate}
            label={row.label}
            text={row.text}
            spoken={row.spoken}
            look="pace"
          >
            <View
              style={[
                styles.track,
                { backgroundColor: colors.surfaceContainerHigh },
              ]}
            >
              <View
                style={[
                  styles.fill,
                  {
                    width: `${row.level * 100}%`,
                    // Anything at all is a nub (D16.3).
                    minWidth: row.level > 0 ? nub : 0,
                    backgroundColor: pocket.heroSwipe,
                  },
                ]}
              />
            </View>
          </Measure>
        ))}
      </View>
    </View>
  );
}

/** The least a level is drawn: twice its corner (D16.3). */
const nub = 2 * space[1];

/** A label, a bar and what it comes to; the bar under them from 130 % text. */
function Measure({
  label,
  text,
  spoken,
  look,
  children,
}: {
  label: string;
  text: string;
  spoken: string;
  /** The two sheets' own columns. */
  look: "pace" | "month";
  children: ReactNode;
}) {
  const { colors, pocket } = useTheme();
  const large = stacksAt(useWindowDimensions().fontScale);
  const amount = {
    ...(look === "pace"
      ? sheetAmountStyle("body", "planned", "semiBold")
      : amountTextStyle("body", "planned", true)),
    fontSize: objectType.labelLoose.fontSize,
  };
  const bar = <View style={large ? styles.under : styles.bar}>{children}</View>;
  return (
    <View
      accessible
      accessibilityLabel={spoken}
      style={[
        styles.measure,
        look === "month" && styles.month,
        large && styles.wraps,
      ]}
    >
      <Text
        style={[
          objectTextStyle("labelLoose"),
          large ? styles.label : { width: look === "pace" ? 92 : 76 },
          { color: colors.onSurface },
        ]}
      >
        {label}
      </Text>
      {large ? null : bar}
      <Text
        style={[
          amount,
          styles.amount,
          // A floor, not a width: _−2 492,15 €_ takes what it needs and
          // the bar gives way, so the € never wraps under the figure.
          !large && { minWidth: look === "pace" ? 78 : 86 },
          styles.measured,
          { color: pocket.pencil },
        ]}
      >
        {widenSeparators(text, amount)}
      </Text>
      {large ? bar : null}
    </View>
  );
}

// ---- Tester un achat ----

export type PurchaseWhen = PurchaseView["choices"][number]["when"];

/**
 * A price, now, in three or next month, and what each month would have left.
 * Goes in a `FormSheet`, with `PurchaseActions` as its action and
 * `SheetKeypad` as its keys.
 */
export function PurchaseBody({
  view,
  text,
  filled,
  refused = null,
  helper = null,
  onKey,
  onRefused,
  onWhen,
}: {
  view: PurchaseView;
  /** The price as typed (`useKeypadAmount`). */
  text: string;
  /** Still the price filled in (`useKeypadAmount`). */
  filled?: boolean;
  /** Why the last paste was refused (`useSheetAmount`). */
  refused?: string | null;
  helper?: string | null;
  /** With both, a paste and a real keyboard type in it (`AmountEntry`). */
  onKey?: (key: KeypadKey) => void;
  onRefused?: (message: string) => void;
  onWhen: (when: PurchaseWhen) => void;
}) {
  const { colors, pocket, dark } = useTheme();
  const selected = view.choices.find((c) => c.selected) ?? view.choices[0];
  const answer = view.ready
    ? objectTextStyle("sheetHero")
    : textStyle("bodyLarge");
  return (
    <View>
      <AmountEntry
        label={OBJECTS_COPY.askPrice}
        text={text}
        filled={filled}
        refused={refused}
        onKey={onKey}
        onRefused={onRefused}
        supportingText={helper}
      />
      <View style={styles.verdict}>
        {/* Without a price, it asks for it. */}
        <Text
          accessibilityLiveRegion="polite"
          style={[
            answer,
            styles.answer,
            { color: view.ready ? colors.onSurface : pocket.pencil },
          ]}
        >
          {widenSeparators(view.verdict, answer)}
        </Text>
      </View>
      {selected ? (
        <ChoiceStrip
          options={view.choices.map((c) => ({ value: c.when, label: c.label }))}
          value={selected.when}
          onChange={onWhen}
        />
      ) : null}
      <View>
        {view.months.map((month) => (
          <Measure
            key={month.label}
            label={month.label}
            text={month.left}
            spoken={month.spoken}
            look="month"
          >
            <View style={[styles.had, { width: `${month.width * 100}%` }]}>
              <View style={styles.dashes}>
                {month.short ? (
                  <FadedHatch ground={colors.surface} whole strong />
                ) : null}
                <Dashes color={pocket.pencilLine} radius={space[1]} />
              </View>
              {month.short ? null : (
                <View
                  style={[
                    styles.fill,
                    styles.clipped,
                    {
                      width: `${month.level * 100}%`,
                      minWidth: month.level > 0 ? nub : 0,
                      backgroundColor: dark
                        ? colors.primaryContainer
                        : pocket.slip,
                    },
                  ]}
                >
                  <View
                    style={[
                      StyleSheet.absoluteFill,
                      {
                        backgroundColor: withOpacity(
                          pocket.pathLine,
                          dark ? 0.25 : 0.42,
                        ),
                      },
                    ]}
                  />
                </View>
              )}
            </View>
          </Measure>
        ))}
      </View>
    </View>
  );
}

/** _Ajouter au plan_ and, for now only, _C’est déjà acheté_ beside it. */
export function PurchaseActions({
  view,
  saving = false,
  onAdd,
  onBought,
}: {
  view: PurchaseView;
  saving?: boolean;
  onAdd: () => void;
  onBought: () => void;
}) {
  return (
    <>
      <Button
        object
        variant="primary"
        label={OBJECTS_COPY.addToPlan}
        disabled={!view.ready}
        loading={saving}
        onPress={onAdd}
      />
      {view.canBeBought ? (
        <Button
          object
          variant="text"
          label={OBJECTS_COPY.alreadyBought}
          disabled={!view.ready || saving}
          onPress={onBought}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  // `InfoSheet` leaves its sides to what it holds: the title's edge.
  inset: { paddingHorizontal: space[4] },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    // A row that may wrap sits at the top of its height without it.
    alignContent: "center",
    justifyContent: "space-between",
    columnGap: space[3],
    minHeight: space[10],
    paddingVertical: space[1],
  },
  label: { flexGrow: 1, flexShrink: 1 },
  amount: { marginLeft: "auto", textAlign: "right" },
  note: { marginTop: space[3] },
  caption: { marginBottom: lock.space.inner },
  below: { marginTop: space[2] },
  leftOn: { marginTop: lock.space.sheetCaption, marginBottom: space[1] },
  opens: { minHeight: lock.size.sheetRow, columnGap: space["1half"] },
  details: { paddingLeft: lock.space.detailIndent, paddingBottom: space[2] },
  detail: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    alignContent: "center",
    columnGap: space[3],
    paddingBottom: space[2],
  },
  pressed: { minHeight: size.touchTarget, paddingBottom: 0 },
  total: { minHeight: space[16] },
  highlight: {
    marginLeft: "auto",
    paddingVertical: space.half,
    paddingHorizontal: lock.space.inner,
    borderTopLeftRadius: lock.corner.chipTight,
    borderTopRightRadius: corner.small,
    borderBottomRightRadius: lock.corner.chipLoose,
    borderBottomLeftRadius: space[1],
  },
  // The buttons' own 48dp target takes the rest of the 12 over them.
  pair: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: space[2],
    marginTop: space[2],
  },
  measure: {
    flexDirection: "row",
    alignItems: "center",
    columnGap: lock.space.inner,
    minHeight: space[10],
  },
  wraps: { flexWrap: "wrap", paddingVertical: space[1] },
  month: { minHeight: lock.size.sheetMonth },
  bar: { flex: 1 },
  measured: { flexShrink: 0 },
  // Under the label and the amount, the whole width.
  under: { flexBasis: "100%" },
  track: { height: space[5], borderRadius: space[1], overflow: "hidden" },
  fill: { height: "100%", borderRadius: space[1] },
  clipped: { overflow: "hidden" },
  // What the purchase leaves covers what there was, its dashes too.
  had: { height: space[5] },
  dashes: {
    ...StyleSheet.absoluteFill,
    borderRadius: space[1],
    overflow: "hidden",
  },
  verdict: { minHeight: lock.size.sheetRow, justifyContent: "center" },
  answer: { textAlign: "center" },
});
