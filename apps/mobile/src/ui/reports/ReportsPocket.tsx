// Rapports' pocket (reports.md § Layout; the lock's README, Pocket and
// Columns): _Épargné de juillet à novembre_, the figure, one sentence, then
// one column per month, white the saving planned, yellow what a close sent
// to a pot, the month not closed with what is still to come fainter.
//
// - `reports.chart.open-the-report`: arrives at rest, nothing grows.
// - `reports.chart.select-a-month`: the columns are À venir's one reader
//   (`Reader`, `ahead.pocket.read`): tap, drag or TalkBack's swipes read a
//   month, the figure follows at once, the other columns dim, × comes back.
//   Reduced motion: the dim is set at once.
import {
  REPORTS_COPY as C,
  type Cents,
  type RapportsView,
} from "@pocket/shared";
import { corner, lock, motion, size, space } from "@pocket/tokens";
import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { Reader } from "../ahead/Forecast";
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { LegendLine } from "../objects/LegendLine";
import { textCut } from "../objects/object-type";
import { Pocket } from "../objects/Pocket";
import { PocketFigure } from "../objects/PocketFigure";
import { boardStyle } from "../plan/board-style";
import { MoneyInText } from "../pocket/MoneyInText";
import { widenSeparators } from "../pocket/MoneyText";
import { spokenAmount } from "../pocket/spoken";
import { Button } from "../system/Button";
import { IconButton } from "../system/IconButton";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import type { closeSlip, PocketText } from "./reports-model";
import { columnCaption } from "./reports-model";

/** The lock's 110 dp chart (À venir's, from `space` as there). */
const CHART = space[20] + space[8] - space.half;
const COLUMN = CHART - space[1];
/** A dimmed column while another month is read (À venir's). */
const faded = 0.4;
const FADE = springFor(motion.standard.effectsDefault);

export function ReportsPocket({
  view,
  text,
  index,
  read,
  slip,
  onClose,
}: {
  view: RapportsView;
  text: PocketText;
  index: number | null;
  read: (i: number | null) => void;
  slip: ReturnType<typeof closeSlip>;
  onClose: (month: RapportsView["columns"][number]["month"]) => void;
}) {
  const { pocket } = useTheme();
  const color = pocket.onBrand;
  const { columns } = view;
  const max = Math.max(1, ...columns.map((c) => c.saved + c.sent + c.ghost));
  const h = (cents: Cents) => (COLUMN * Math.max(0, cents)) / max;
  return (
    <Pocket
      slips={
        slip ? (
          <View style={[boardStyle.slip, { backgroundColor: pocket.slip }]}>
            <View style={styles.slipText}>
              <Text style={[boardStyle.label, { color: pocket.ink }]}>
                {slip.title}
              </Text>
              <Text style={[textStyle("bodyMedium"), { color: pocket.ink }]}>
                {slip.detail}
              </Text>
            </View>
            <Button
              object
              variant="tonal"
              label={slip.button}
              accessibilityLabel={`${slip.button}, ${slip.title}`}
              onPress={() => onClose(slip.month)}
            />
          </View>
        ) : null
      }
      pages={[
        {
          name: text.label,
          key: "reports",
          content: (
            <View style={boardStyle.inside}>
              <View style={styles.head}>
                <Text
                  accessibilityRole="header"
                  style={[textStyle("titleMedium"), styles.label, { color }]}
                >
                  {text.label}
                </Text>
                {index !== null ? (
                  <View style={styles.clear}>
                    <IconButton
                      icon="close"
                      color={color}
                      label={C.backToAll}
                      onPress={() => read(null)}
                    />
                  </View>
                ) : null}
              </View>
              {/* `select-a-month`: the figure follows at once. */}
              <PocketFigure
                cents={text.figure}
                kind="real"
                color={color}
                accessibilityLabel={spokenAmount(text.figure, "real", {
                  centsMode: "always",
                })}
              />
              <MoneyInText
                style={[textStyle("bodyMedium"), styles.note, { color }]}
              >
                {text.note}
              </MoneyInText>
              <Reader
                count={columns.length}
                label={C.reader}
                value={text.value}
                index={index ?? -1}
                read={read}
                clear={index === null ? undefined : () => read(null)}
                box={{ height: CHART }}
              >
                <View style={styles.columns}>
                  {columns.map((c, i) => (
                    <Column
                      key={c.month}
                      saved={h(c.saved)}
                      sent={h(c.sent)}
                      ghost={h(c.ghost)}
                      dim={index !== null && index !== i}
                    />
                  ))}
                </View>
              </Reader>
              <View style={styles.captions} importantForAccessibility="no">
                {columns.map((c, i) => (
                  <Text
                    key={c.month}
                    numberOfLines={1}
                    maxFontSizeMultiplier={lock.ratio.captionCap}
                    style={[
                      boardStyle.caption,
                      styles.caption,
                      {
                        color,
                        opacity: index !== null && index !== i ? faded : 1,
                      },
                      index === i && styles.on,
                    ]}
                  >
                    {columnCaption(c.month, columns.length)}
                  </Text>
                ))}
              </View>
              {text.key ? (
                <View style={styles.key}>
                  <LegendLine swatch={pocket.heroSwipe} style={{ color }}>
                    {widenSeparators(text.key, textStyle("bodyMedium"))}
                  </LegendLine>
                </View>
              ) : (
                <View style={styles.noKey} />
              )}
            </View>
          ),
        },
      ]}
    />
  );
}

/** One month: what was still to come (fainter), the yellow, the white. */
function Column({
  saved,
  sent,
  ghost,
  dim,
}: {
  saved: number;
  sent: number;
  ghost: number;
  dim: boolean;
}) {
  const { pocket } = useTheme();
  const reduced = useReducedMotion();
  const opacity = useSharedValue(dim ? faded : 1);
  useEffect(() => {
    const to = dim ? faded : 1;
    opacity.value = reduced ? to : withSpring(to, FADE);
  }, [opacity, dim, reduced]);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View style={[styles.column, fade]}>
      {ghost > 0 ? (
        <View
          style={[
            styles.top,
            {
              height: ghost,
              backgroundColor: withOpacity(pocket.onBrand, 0.4),
            },
          ]}
        />
      ) : null}
      {sent > 0 ? (
        <View
          style={[
            styles.top,
            { height: sent, backgroundColor: pocket.heroSwipe },
          ]}
        />
      ) : null}
      <View
        style={[
          styles.white,
          {
            height: saved,
            backgroundColor: withOpacity(pocket.onBrand, 0.86),
          },
        ]}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  slipText: { flex: 1 },
  head: { flexDirection: "row", alignItems: "center" },
  label: { flex: 1 },
  clear: { marginVertical: -space[3], marginRight: -space[3] },
  note: { minHeight: space[6], marginVertical: space[2] },
  columns: { flex: 1, flexDirection: "row", gap: space.half + size.hairline },
  column: { flex: 1, justifyContent: "flex-end", gap: size.hairline },
  top: {
    borderTopLeftRadius: corner.extraSmall,
    borderTopRightRadius: corner.extraSmall,
  },
  white: { borderRadius: corner.extraSmall },
  captions: { flexDirection: "row", marginTop: space[1] },
  caption: { flex: 1, textAlign: "center" },
  on: { fontFamily: textCut(600) },
  key: { marginTop: space[2] },
  noKey: { height: space[2] },
});
