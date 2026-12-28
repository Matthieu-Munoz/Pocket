// Gestures 3 and 4: the two lines an expense can go to, as Home's bars
// (`home.bar.record-spending-against-a-line`).
import { type TourState, tourBars } from "@pocket/shared";
import { size } from "@pocket/tokens";
import { StyleSheet, View } from "react-native";
import { FadedHatch } from "../objects/FadedHatch";
import { SlantedLevel } from "../objects/SlantedLevel";
import { Fade } from "../system/Fade";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { TourLineRow } from "./TourLine";

export function SpendingLines({ tour }: { tour: TourState }) {
  const { colors, group } = useTheme();
  const reduced = useReducedMotion();
  return (
    <View style={styles.lines}>
      {tourBars(tour).map((bar) => (
        <TourLineRow
          key={bar.key}
          line={bar}
          // What the expense did is said where it was made.
          end={tour.gesture === 2 ? bar.end : null}
          outline={bar.over}
        >
          <SlantedLevel
            own
            level={bar.over ? 0 : bar.level}
            color={group(bar.color).fill}
          />
          {reduced ? (
            bar.over && (
              <View style={StyleSheet.absoluteFill}>
                <FadedHatch ground={colors.surface} />
              </View>
            )
          ) : (
            <Fade slow shown={bar.over} style={StyleSheet.absoluteFill}>
              <FadedHatch ground={colors.surface} />
            </Fade>
          )}
        </TourLineRow>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  lines: { gap: size.spendingBarGap },
});
