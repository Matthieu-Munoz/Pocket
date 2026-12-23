// An open month of _Mois après mois_ (ahead.md): its four figures, each
// opening on the lines it is made of, what it says of a pot, and the
// end-of-month sentence, opening on the pots and loans it adds up. A line
// opens its editor on that month, a pot or a loan its page.
import {
  endOfMonthParts,
  type MonthPlace,
  monthDetails,
  monthPlaces,
  type Outlook,
  projectionText,
} from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { router } from "expo-router";
import { type ReactNode, useState } from "react";
import { StyleSheet, Text, type TextStyle, View } from "react-native";
import { loanRoute, openLineEditor, openPot } from "../accounts/routes";
import { textStyle } from "../fonts";
import { Unfold } from "../objects/Unfold";
import { MoneyInText } from "../pocket/MoneyInText";
import { widenSeparators } from "../pocket/MoneyText";
import { Chevron } from "../system/Chevron";
import { Icon } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { endOfMonthSpoken } from "./end-of-month";
import { ring, style } from "./Forecast";

type Month = Outlook["months"][number];
type Place = Pick<MonthPlace, "kind" | "id">;

export function openPlace({ kind, id }: Place) {
  if (kind === "pot") openPot(id);
  else router.navigate(loanRoute(id));
}

/** What a figure or the sentence opens on: a name, its amount, its page. */
function Rows({
  rows,
}: {
  rows: { id: string; name: string; value: string; open: () => void }[];
}) {
  const { pocket } = useTheme();
  const ink = { color: pocket.ink };
  return rows.map((r) => (
    <RingPressable
      key={r.id}
      ring={ring}
      testID="month-row"
      accessibilityRole="button"
      onPress={r.open}
      style={[style.row, styles.split, styles.under]}
    >
      <Text style={[textStyle("bodyMedium"), ink, styles.name]}>{r.name}</Text>
      <MoneyInText style={[style.money, ink]}>{r.value}</MoneyInText>
    </RingPressable>
  ));
}

/** A sentence about a pot or a loan, which it opens. */
function Said({
  place,
  look,
  children,
}: {
  place: Place | null;
  look: TextStyle;
  children: ReactNode;
}) {
  const { pocket } = useTheme();
  const text = (
    <Text style={[look, { color: pocket.ink }, styles.name]}>{children}</Text>
  );
  if (!place) return text;
  return (
    <RingPressable
      ring={ring}
      testID="month-said"
      accessibilityRole="button"
      hitSlop={space[3]}
      onPress={() => openPlace(place)}
      style={styles.said}
    >
      {text}
      <Icon name="chevron_right" size={size.iconInline} color={pocket.pencil} />
    </RingPressable>
  );
}

export function MonthDetails({
  month: m,
  projections,
  focus,
}: {
  month: Month;
  projections: Outlook["projections"];
  /** The pot or the loan followed through the months. */
  focus?: Outlook["projections"][number];
}) {
  const { pocket } = useTheme();
  const [open, setOpen] = useState<readonly string[]>([]);
  const toggle = (key: string) =>
    setOpen((now) =>
      now.includes(key) ? now.filter((k) => k !== key) : [...now, key],
    );
  const ink = { color: pocket.ink };
  const projected = focus && projectionText(m, focus);
  return (
    <>
      {monthDetails(m).map((r) => {
        const shown = open.includes(r.kind);
        const look = [
          style.row,
          styles.split,
          { borderBottomColor: pocket.divider },
          styles.rule,
        ];
        const value = (
          <MoneyInText style={[style.money, ink]}>{r.value}</MoneyInText>
        );
        if (!r.lines.length)
          return (
            <View key={r.kind} style={look}>
              <Text style={[textStyle("bodyLarge"), ink]}>{r.label}</Text>
              {value}
            </View>
          );
        return (
          <View key={r.kind}>
            <RingPressable
              ring={ring}
              testID="month-figure"
              accessibilityRole="button"
              accessibilityState={{ expanded: shown }}
              onPress={() => toggle(r.kind)}
              style={look}
            >
              <View style={styles.label}>
                <Text style={[textStyle("bodyLarge"), ink]}>{r.label}</Text>
                <Chevron
                  open={shown}
                  size={size.iconInline}
                  color={pocket.pencil}
                />
              </View>
              {value}
            </RingPressable>
            <Unfold open={shown}>
              <Rows
                rows={r.lines.map((l) => ({
                  ...l,
                  open: () => openLineEditor(l.id, m.month),
                }))}
              />
            </Unfold>
          </View>
        );
      })}
      {projected ? (
        <Said place={focus} look={style.label}>
          {widenSeparators(projected, style.label)}
        </Said>
      ) : null}
      {m.notes.map((n) => (
        <Said
          key={n.text}
          place={n.potId && { kind: "pot", id: n.potId }}
          look={textStyle("bodyLarge")}
        >
          {n.text}
        </Said>
      ))}
      <EndOfMonth
        month={m}
        places={monthPlaces(m, projections)}
        open={open.includes("end")}
        toggle={() => toggle("end")}
      />
    </>
  );
}

/**
 * _À la fin du mois : 6 833,36 € de côté, 3 447 € à rembourser._ (AP-12):
 * the shared sentence, its amounts in the bold cut; none without either.
 */
function EndOfMonth({
  month,
  places,
  open,
  toggle,
}: {
  month: Month;
  places: MonthPlace[];
  open: boolean;
  toggle: () => void;
}) {
  const { pocket } = useTheme();
  const parts = endOfMonthParts(month);
  if (!parts) return null;
  const spoken = endOfMonthSpoken(month) ?? undefined;
  const sentence = (
    <Text
      accessibilityLabel={spoken}
      style={[
        textStyle("bodyLarge"),
        { color: pocket.ink },
        places.length > 0 && styles.name,
      ]}
    >
      {parts.map((p, i) =>
        p.strong ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: the sentence's fixed order
          <MoneyInText key={i} style={style.money}>
            {p.text}
          </MoneyInText>
        ) : (
          p.text
        ),
      )}
    </Text>
  );
  if (!places.length) return sentence;
  return (
    <View>
      <RingPressable
        ring={ring}
        testID="month-end"
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={spoken}
        hitSlop={space[2]}
        onPress={toggle}
        style={styles.said}
      >
        {sentence}
        <Chevron open={open} size={size.iconInline} color={pocket.pencil} />
      </RingPressable>
      <Unfold open={open}>
        <Rows rows={places.map((p) => ({ ...p, open: () => openPlace(p) }))} />
      </Unfold>
    </View>
  );
}

const styles = StyleSheet.create({
  split: { justifyContent: "space-between", flexWrap: "wrap" },
  rule: { borderBottomWidth: StyleSheet.hairlineWidth },
  /** A line under its figure. */
  under: { paddingStart: space[3] },
  label: { flexDirection: "row", alignItems: "center", gap: space[1] },
  name: { flexShrink: 1 },
  said: { flexDirection: "row", alignItems: "center", gap: space[1] },
});
