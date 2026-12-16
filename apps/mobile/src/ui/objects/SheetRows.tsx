// The inside of the sheets the objects open (pocket-objects § Sheet rows):
// short rows that add up to the figure that was pressed. Each body goes in
// the app's own sheet, `InfoSheet` or, for the purchase, `FormSheet`, under
// the title its view gives. What is planned is in pencil.
import {
  type AccountSheetView,
  type Cents,
  type IsoDate,
  OBJECTS_COPY,
  PACE_COPY,
  type PaceView,
  type PurchaseView,
  type RestBreakdown,
  type RestDetail,
  type RestRow,
  type TicketChoice,
  type TicketView,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { type ReactNode, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { stacksAt } from "../font-scale";
import { type AmountRoleStyle, amountTextStyle, textStyle } from "../fonts";
import { widenSeparators } from "../pocket/MoneyText";
import { AmountField } from "../system/AmountField";
import { Button } from "../system/Button";
import { Icon } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import {
  SegmentedButtons,
  type SegmentOptions,
} from "../system/SegmentedButtons";
import { useTheme } from "../theme";
import { FadedHatch } from "./FadedHatch";
import { Unfold } from "./Unfold";

export type SheetRow = {
  id: string;
  label: string;
  text: string;
  planned: boolean;
  /** Without one, the label then the amount. */
  spoken?: string;
};

/** Rows that add up: the first and the last, the start and the end, are big. */
export function SheetRows({ rows }: { rows: readonly SheetRow[] }) {
  return (
    <View>
      {rows.map((row, i) => (
        <Row
          key={row.id}
          row={row}
          big={i === 0 || i === rows.length - 1}
          first={i === 0}
        />
      ))}
    </View>
  );
}

function Row({
  row,
  big = false,
  first = false,
}: {
  row: SheetRow;
  big?: boolean;
  first?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={row.spoken}
      style={[
        styles.row,
        !first && {
          borderTopWidth: size.hairline,
          borderTopColor: colors.outlineVariant,
        },
      ]}
    >
      <Text
        style={[
          textStyle(big ? "titleMedium" : "bodyLarge"),
          styles.label,
          { color: colors.onSurface },
        ]}
      >
        {row.label}
      </Text>
      <Amount text={row.text} planned={row.planned} big={big} />
    </View>
  );
}

function Amount({
  text,
  planned,
  big = false,
}: {
  text: string;
  planned: boolean;
  big?: boolean;
}) {
  const { colors, pocket } = useTheme();
  const style: AmountRoleStyle = amountTextStyle(
    big ? "title" : "body",
    planned ? "planned" : "real",
  );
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
  /** Opens the line a detail is about. */
  onDetail?: (detail: RestDetail) => void;
}) {
  const { colors, pocket } = useTheme();
  const total = amountTextStyle("title", "real");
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
      <Amount text={row.text} planned={row.planned} />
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
        <View style={open && styles.turned}>
          <Icon
            name="expand_more"
            size={size.iconDense}
            color={colors.onSurfaceVariant}
          />
        </View>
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
                onDetail && detail.lineId ? () => onDetail(detail) : undefined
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
  const { colors } = useTheme();
  const inside = (
    <>
      <Text
        style={[
          textStyle("bodyMedium"),
          styles.label,
          { color: colors.onSurfaceVariant },
        ]}
      >
        {detail.label}
      </Text>
      <Amount text={detail.text} planned={detail.planned} />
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
  onOperations,
}: {
  view: AccountSheetView;
  onOperations: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.body, styles.inset]}>
      <SheetRows rows={view.rows} />
      {view.belowZero ? (
        <Text style={[textStyle("titleSmall"), { color: colors.onSurface }]}>
          {view.belowZero}
        </Text>
      ) : null}
      <Button
        variant="tonal"
        label={OBJECTS_COPY.operations}
        onPress={onOperations}
      />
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
  onChoice: (choice: TicketChoice) => void;
}) {
  const { colors, pocket } = useTheme();
  const { day, account, choices } = ticket.sheet;
  const words = [textStyle("bodyLarge"), { color: colors.onSurface }];
  return (
    <View style={[styles.body, styles.inset]}>
      <View>
        <View style={styles.row}>
          <Text style={[words, styles.label]}>{day}</Text>
          <Amount text={ticket.amount} planned big />
        </View>
        <View
          style={[
            styles.row,
            {
              borderTopWidth: size.hairline,
              borderTopColor: colors.outlineVariant,
            },
          ]}
        >
          {account ? (
            <Text style={[words, styles.label]}>{account}</Text>
          ) : null}
          <View style={styles.status}>
            <Icon
              name={ticket.statusIcon}
              size={size.iconInline}
              color={pocket.pencil}
            />
            <Text style={[textStyle("bodyMedium"), { color: pocket.pencil }]}>
              {ticket.status}
            </Text>
          </View>
        </View>
      </View>
      <Actions>
        {choices.map((choice, i) => (
          <Button
            key={choice.kind}
            variant={i === 0 ? "tonal" : "text"}
            label={choice.label}
            onPress={() => onChoice(choice)}
          />
        ))}
      </Actions>
    </View>
  );
}

function Actions({ children }: { children: ReactNode }) {
  return <View style={styles.actions}>{children}</View>;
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
    <View style={[styles.body, styles.inset]}>
      <View>
        {lines.map((line, i) => (
          <Row
            key={line.id}
            row={{ ...line, planned: false }}
            first={i === 0}
          />
        ))}
      </View>
      <View>
        <Text style={[textStyle("titleMedium"), { color: colors.onSurface }]}>
          {PACE_COPY.leftOn(end)}
        </Text>
        {pace.rows.map((row) => (
          <Measure
            key={row.rate}
            label={row.label}
            text={row.text}
            spoken={row.spoken}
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
                    backgroundColor: pocket.heroSwipe,
                  },
                ]}
              />
            </View>
          </Measure>
        ))}
      </View>
      <Note>{PACE_COPY.note}</Note>
    </View>
  );
}

/** A label, a bar and what it comes to; the bar under them from 130 % text. */
function Measure({
  label,
  text,
  spoken,
  children,
}: {
  label: string;
  text: string;
  spoken: string;
  children: ReactNode;
}) {
  const { colors, pocket } = useTheme();
  const large = stacksAt(useWindowDimensions().fontScale);
  const amount = amountTextStyle("body", "planned", true);
  const bar = <View style={large ? styles.under : styles.bar}>{children}</View>;
  return (
    <View
      accessible
      accessibilityLabel={spoken}
      style={[styles.measure, large && styles.wraps]}
    >
      <Text
        style={[
          textStyle("bodyLarge"),
          large ? styles.label : styles.measured,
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
          !large && styles.result,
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
 * Goes in a `FormSheet`, with `PurchaseActions` as its action.
 */
export function PurchaseBody({
  view,
  amount,
  onAmount,
  onWhen,
}: {
  view: PurchaseView;
  amount: Cents | null;
  onAmount: (cents: Cents | null) => void;
  onWhen: (when: PurchaseWhen) => void;
}) {
  const { colors, pocket } = useTheme();
  const selected = view.choices.find((c) => c.selected) ?? view.choices[0];
  return (
    <View style={styles.body}>
      <AmountField
        main
        label={OBJECTS_COPY.askPrice}
        value={amount}
        onChange={onAmount}
      />
      <View style={styles.verdict}>
        {/* Without a price the field already asks for it. */}
        {view.ready ? (
          <Text
            accessibilityLiveRegion="polite"
            style={[
              textStyle("titleMedium"),
              styles.answer,
              { color: colors.onSurface },
            ]}
          >
            {widenSeparators(view.verdict, textStyle("titleMedium"))}
          </Text>
        ) : null}
      </View>
      {selected ? (
        <SegmentedButtons
          // Always three: now, in three times, next month.
          options={
            view.choices.map((c) => ({
              value: c.when,
              label: c.label,
            })) as unknown as SegmentOptions<PurchaseWhen>
          }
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
          >
            <View
              style={[
                styles.had,
                {
                  width: `${month.width * 100}%`,
                  borderColor: pocket.pencilLine,
                },
              ]}
            >
              {month.short ? (
                <FadedHatch ground={colors.surface} whole />
              ) : (
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${month.level * 100}%`,
                      backgroundColor: colors.inversePrimary,
                    },
                  ]}
                />
              )}
            </View>
          </Measure>
        ))}
      </View>
    </View>
  );
}

/** The sheet's one primary button, and _C’est déjà acheté_ over it. */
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
    <View style={styles.ends}>
      {view.canBeBought ? (
        <Button
          variant="text"
          label={OBJECTS_COPY.alreadyBought}
          disabled={!view.ready || saving}
          onPress={onBought}
          style={styles.centered}
        />
      ) : null}
      <Button
        variant="primary"
        fullWidth
        label={OBJECTS_COPY.addToPlan}
        disabled={!view.ready}
        loading={saving}
        onPress={onAdd}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: space[4] },
  // `InfoSheet` leaves its sides to what it holds: the title's edge.
  inset: { paddingHorizontal: space[6] },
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
  note: { marginTop: space[2] },
  opens: { minHeight: 50, columnGap: space["1half"] },
  turned: { transform: [{ rotate: "180deg" }] },
  details: { paddingLeft: 26, paddingBottom: space[2] },
  detail: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    alignContent: "center",
    columnGap: space[3],
    paddingBottom: space[2],
  },
  pressed: { minHeight: size.touchTarget, paddingBottom: 0 },
  total: { minHeight: 64 },
  highlight: {
    marginLeft: "auto",
    paddingVertical: space[1],
    paddingHorizontal: space[2],
    borderTopLeftRadius: space[1],
    borderBottomLeftRadius: space[1],
    borderTopRightRadius: corner.medium,
    borderBottomRightRadius: corner.small,
  },
  status: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    marginLeft: "auto",
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  measure: {
    flexDirection: "row",
    alignItems: "center",
    columnGap: 10,
    minHeight: space[10],
  },
  wraps: { flexWrap: "wrap", paddingVertical: space[1] },
  measured: { width: 92 },
  bar: { flex: 1 },
  // Under the label and the amount, the whole width.
  under: { flexBasis: "100%" },
  result: { width: 86 },
  track: { height: space[5], borderRadius: space[1], overflow: "hidden" },
  fill: { height: "100%", borderRadius: space[1] },
  had: {
    height: space[5],
    borderRadius: space[1],
    borderWidth: size.fieldBorder,
    borderStyle: "dashed",
    overflow: "hidden",
  },
  verdict: { minHeight: 50, justifyContent: "center" },
  answer: { fontSize: 19, lineHeight: 25, textAlign: "center" },
  ends: { gap: space[2] },
  centered: { alignSelf: "center" },
});
