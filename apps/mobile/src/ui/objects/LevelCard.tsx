// The other accounts (pocket-objects § Level card): what is planned to stay,
// out of what is there today, as a level at the card's foot. Below zero there
// is no level but the hatch, and the amount has its minus.
import type { Id, LevelCardView } from "@pocket/shared";
import { corner, lock, motion, objectType, size, space } from "@pocket/tokens";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { widenSeparators } from "../pocket/MoneyText";
import { CrossFade } from "../system/CrossFade";
import { Fade } from "../system/Fade";
import { Icon, type SymbolName } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { FadedHatch } from "./FadedHatch";
import { objectSize, objectTextStyle, textCut } from "./object-type";
import { SlantedLevel } from "./SlantedLevel";

export type LevelCardsProps = {
  cards: readonly LevelCardView[];
  onCard: (id: Id) => void;
};

/** Two to a row; one from 130 % text. */
export function LevelCards({ cards, onCard }: LevelCardsProps) {
  const one = stacksAt(useWindowDimensions().fontScale);
  return (
    <View style={styles.cards}>
      {cards.map((card) => {
        const wide = one || card.wide;
        return (
          <LevelCard
            // Mounted again at its other width: Android kept the old basis
            // when the text size changed with Home open.
            key={`${card.id}-${wide}`}
            view={card}
            wide={wide}
            onPress={() => onCard(card.id)}
          />
        );
      })}
    </View>
  );
}

export type LevelCardProps = {
  view: LevelCardView;
  /** Alone on its row; the view's own answer by default. */
  wide?: boolean;
  onPress: () => void;
};

export function LevelCard({ view, wide = view.wide, onPress }: LevelCardProps) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const { colors, pocket, dark, highContrast } = theme;
  const group = theme.group(view.color);
  const planned = amountTextStyle("level", "planned");
  return (
    <RingPressable
      ring={{ radius: corner.large, inside: true }}
      accessibilityRole="button"
      accessibilityLabel={view.spoken}
      android_ripple={{
        color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
        foreground: true,
      }}
      onPress={onPress}
      style={[
        styles.card,
        wide ? styles.wide : styles.half,
        { backgroundColor: group.container },
        highContrast && {
          borderWidth: size.fieldBorder,
          borderColor: pocket.pencilLine,
        },
      ]}
    >
      <View style={styles.name}>
        {/* On the name's first line, however many it takes (FH-10). */}
        <View
          testID="level-card-icon"
          style={[
            styles.icon,
            { height: objectType.label.lineHeight * fontScale },
          ]}
        >
          <Icon
            name={view.icon as SymbolName}
            size={size.iconDense}
            color={colors.onSurface}
          />
        </View>
        <Text
          style={[
            textStyle("bodyLarge"),
            styles.nameText,
            { color: colors.onSurface },
          ]}
        >
          {view.name}
        </Text>
      </View>
      <CrossFade value={view.planned} style={styles.amount}>
        <Text style={[planned, { color: pocket.pencil }]}>
          {widenSeparators(view.planned, planned)}
        </Text>
      </CrossFade>
      {view.until ? (
        <Text
          style={[objectTextStyle("captionLoose"), { color: pocket.pencil }]}
        >
          {view.until}
        </Text>
      ) : null}
      <View
        style={[
          styles.level,
          {
            backgroundColor: dark
              ? withOpacity(colors.scrim, 0.3)
              : withOpacity(colors.surfaceContainerLowest, 0.65),
          },
        ]}
      >
        {view.below || view.level !== null ? (
          <SlantedLevel
            level={view.below ? 0 : (view.level ?? 0)}
            color={group.fill}
            slant={3}
            radius={space[1]}
          />
        ) : null}
        <Fade slow shown={view.below} style={StyleSheet.absoluteFill}>
          <FadedHatch ground={group.container} whole />
        </Fade>
      </View>
    </RingPressable>
  );
}

const styles = StyleSheet.create({
  cards: { flexDirection: "row", flexWrap: "wrap", gap: size.objectGap },
  card: {
    minHeight: size.levelCard,
    paddingTop: lock.space.cardTop,
    paddingHorizontal: lock.space.card,
    paddingBottom: lock.space.card,
    borderRadius: corner.large,
    overflow: "hidden",
  },
  half: { flexBasis: "40%", flexGrow: 1 },
  wide: { flexBasis: "100%" },
  name: { flexDirection: "row", alignItems: "flex-start", gap: lock.space.gap },
  icon: { justifyContent: "center" },
  // The label's size at the name's weight, as the lock sets it.
  nameText: {
    ...objectSize("label"),
    flexShrink: 1,
    fontFamily: textCut(500),
  },
  amount: { marginTop: lock.space.tight },
  level: {
    height: size.level,
    marginTop: "auto",
    borderRadius: space[1],
    overflow: "hidden",
  },
});
