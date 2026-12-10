// The sheet _Émoji_ (add.md § Name and emoji; Settled point 2 of the owner
// round): _Aucun émoji_, then the 48 everyday emojis of `EXPENSE_EMOJIS` in
// 6 columns of 48dp cells, like the icon grid of groups and pots. Each cell
// is a radio spoken as the emoji itself (the owner's data, not copy); one
// tap picks and closes. No keyboard.
import { EXPENSE_EMOJIS } from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { textStyle } from "../fonts";
import { Icon } from "../system/Icon";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { ADD_COPY } from "./copy";
import { AddSheet } from "./sheets";

/** add.md: 6 columns of 48dp cells. */
export const EMOJI_COLUMNS = 6;

/** The grid scrolls past this share of the window (200 % font, short phones). */
const SHARE = 0.6;

export function EmojiSheet({
  selected,
  onPick,
  onClose,
}: {
  selected: string | null;
  onPick: (emoji: string | null) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const { height } = useWindowDimensions();
  const ripple = {
    color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
  };
  return (
    <AddSheet title={ADD_COPY.emojiTitle} onClose={onClose}>
      {(close) => {
        const pick = (emoji: string | null) => {
          onPick(emoji);
          close();
        };
        const none = selected === null;
        return (
          <ScrollView
            style={{ maxHeight: height * SHARE }}
            accessibilityRole="radiogroup"
            accessibilityLabel={ADD_COPY.emojiTitle}
          >
            <Pressable
              accessibilityRole="radio"
              accessibilityLabel={ADD_COPY.noEmoji}
              accessibilityState={{ checked: none }}
              android_ripple={ripple}
              onPress={() => pick(null)}
              style={[
                styles.none,
                none ? { backgroundColor: colors.secondaryContainer } : null,
              ]}
            >
              <Text
                style={[
                  textStyle("bodyLarge"),
                  styles.noneLabel,
                  {
                    color: none
                      ? colors.onSecondaryContainer
                      : colors.onSurface,
                  },
                ]}
              >
                {ADD_COPY.noEmoji}
              </Text>
              {none ? (
                <Icon
                  name="check"
                  size={size.iconDense}
                  color={colors.onSecondaryContainer}
                />
              ) : null}
            </Pressable>
            <View testID="emoji-grid" style={styles.grid}>
              {EXPENSE_EMOJIS.map((emoji) => {
                const on = emoji === selected;
                return (
                  <Pressable
                    key={emoji}
                    accessibilityRole="radio"
                    accessibilityLabel={emoji}
                    accessibilityState={{ checked: on }}
                    android_ripple={{ ...ripple, borderless: true }}
                    onPress={() => pick(emoji)}
                    style={[
                      styles.cell,
                      on
                        ? { backgroundColor: colors.secondaryContainer }
                        : null,
                    ]}
                  >
                    <Text allowFontScaling={false} style={styles.emoji}>
                      {emoji}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        );
      }}
    </AddSheet>
  );
}

const styles = StyleSheet.create({
  none: {
    minHeight: size.listOneLine,
    paddingHorizontal: space[6],
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
  },
  noneLabel: { flex: 1 },
  grid: {
    width: EMOJI_COLUMNS * size.touchTarget,
    alignSelf: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    paddingVertical: space[2],
  },
  cell: {
    width: size.touchTarget,
    height: size.touchTarget,
    borderRadius: corner.full,
    alignItems: "center",
    justifyContent: "center",
  },
  // Like an icon in its cell: the glyph doesn't grow with the font scale.
  emoji: {
    fontSize: size.icon,
    lineHeight: size.icon + 4,
    textAlign: "center",
    includeFontPadding: false,
  },
});
