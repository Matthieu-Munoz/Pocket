// Rapports' pocket (reports.md § Layout; the lock's README, Pocket and
// Columns): _Épargné de juillet à novembre_, the figure, one sentence, then
// one column per month, white the saving planned, yellow what a close sent
// to a pot, the month not closed with what is still to come fainter.
//
// - `reports.chart.open-the-report`: arrives at rest, nothing grows.
// - `reports.chart.select-a-month`: the columns are À venir's one reader
//   (`Reader`, `ahead.pocket.read`): tap, drag or TalkBack's swipes read a
//   month, the figure follows at once, the other columns and their captions
//   dim together, × fades in and out. Opacity only, reduced motion or not.
import {
  REPORTS_COPY as C,
  type Cents,
  type RapportsView,
} from "@pocket/shared";
import { corner, lock, size, space } from "@pocket/tokens";
import { useRef } from "react";
import { type HostInstance, StyleSheet, Text, View } from "react-native";
import { Reader } from "../ahead/Forecast";
import { type DiscoveryPlace, DiscoverySeat } from "../discover/DiscoverySeat";
import { keepTried } from "../discover/tried";
import { textStyle } from "../fonts";
import { LegendLine } from "../objects/LegendLine";
import { MouthSlip } from "../objects/MouthSlip";
import { textCut } from "../objects/object-type";
import { Pocket } from "../objects/Pocket";
import { PocketClose } from "../objects/PocketClose";
import { PocketFigure } from "../objects/PocketFigure";
import { boardStyle } from "../plan/board-style";
import { MoneyInText } from "../pocket/MoneyInText";
import { widenSeparators } from "../pocket/MoneyText";
import { spokenAmount } from "../pocket/spoken";
import { Button } from "../system/Button";
import { FadeTo } from "../system/FadeTo";
import { SharedAxis } from "../system/SharedAxis";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import type { closeSlip, PocketText } from "./reports-model";
import { columnCaption } from "./reports-model";

/** The lock's 110 dp chart (À venir's, from `space` as there). */
const CHART = space[20] + space[8] - space.half;
const COLUMN = CHART - space[1];
/** A dimmed column while another month is read (À venir's). */
const faded = 0.4;
/** The × takes no other place than its own: it fades there. */
const inPlace = () => 0 as const;

export function ReportsPocket({
  view,
  text,
  index,
  read,
  slip,
  discovery,
  onClose,
}: {
  view: RapportsView;
  text: PocketText;
  index: number | null;
  read: (i: number | null) => void;
  slip: ReturnType<typeof closeSlip>;
  /** The discovery slip's place, while no month is to close. */
  discovery?: DiscoveryPlace;
  onClose: (month: RapportsView["columns"][number]["month"]) => void;
}) {
  const { pocket } = useTheme();
  const figure = useRef<HostInstance | null>(null);
  const color = pocket.onBrand;
  const { columns } = view;
  const max = Math.max(1, ...columns.map((c) => c.saved + c.sent + c.ghost));
  const h = (cents: Cents) => (COLUMN * Math.max(0, cents)) / max;
  return (
    <Pocket
      slips={
        <>
          <MouthSlip scope="slip">
            {slip ? (
              <View style={[boardStyle.slip, { backgroundColor: pocket.slip }]}>
                <View style={styles.slipText}>
                  <Text style={[boardStyle.label, { color: pocket.ink }]}>
                    {slip.title}
                  </Text>
                  <Text
                    style={[textStyle("bodyMedium"), { color: pocket.ink }]}
                  >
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
            ) : null}
          </MouthSlip>
          <DiscoverySeat busy={Boolean(slip)}>
            {discovery?.(figure)}
          </DiscoverySeat>
        </>
      }
      pages={[
        {
          name: text.label,
          key: "reports",
          content: (
            <View style={boardStyle.inside}>
              <View style={styles.head}>
                <Text
                  ref={figure}
                  accessibilityRole="header"
                  style={[textStyle("titleMedium"), styles.label, { color }]}
                >
                  {text.label}
                </Text>
                <SharedAxis
                  at={index === null ? "all" : "one"}
                  direction={inPlace}
                  style={styles.close}
                >
                  {index !== null ? (
                    <PocketClose
                      color={color}
                      label={C.backToAll}
                      onPress={() => read(null)}
                    />
                  ) : null}
                </SharedAxis>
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
                done={() => keepTried("compare")}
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
                  <FadeTo
                    key={c.month}
                    opacity={index !== null && index !== i ? faded : 1}
                    style={styles.captionPlace}
                  >
                    <Text
                      numberOfLines={1}
                      maxFontSizeMultiplier={lock.ratio.captionCap}
                      style={[
                        boardStyle.caption,
                        styles.caption,
                        { color },
                        index === i && styles.on,
                      ]}
                    >
                      {columnCaption(c.month, columns.length)}
                    </Text>
                  </FadeTo>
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
  return (
    <FadeTo opacity={dim ? faded : 1} style={styles.column}>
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
    </FadeTo>
  );
}

const styles = StyleSheet.create({
  slipText: { flex: 1 },
  head: { flexDirection: "row", alignItems: "center" },
  label: { flex: 1 },
  close: { alignSelf: "flex-start" },
  note: { minHeight: space[6], marginVertical: space[2] },
  columns: { flex: 1, flexDirection: "row", gap: space.half + size.hairline },
  column: { flex: 1, justifyContent: "flex-end", gap: size.hairline },
  top: {
    borderTopLeftRadius: corner.extraSmall,
    borderTopRightRadius: corner.extraSmall,
  },
  white: { borderRadius: corner.extraSmall },
  captions: { flexDirection: "row", marginTop: space[1] },
  captionPlace: { flex: 1 },
  caption: { textAlign: "center" },
  on: { fontFamily: textCut(600) },
  key: { marginTop: space[2] },
  noKey: { height: space[2] },
});
