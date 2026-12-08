// The hero (rebrand spec § The hero): the Encre pocket card, the screen's one
// brand surface, holding _Reste à dépenser_ and the number as ink digits on a
// full Surligneur swipe (fixed roles, the same image light and dark), the
// subline in brandPencil. The swipe is always wider and taller than the
// number: it wraps the digits with padding and overhang, at any text size.
import { type Cents, spokenMoney } from "@pocket/shared";
import { corner, space, type } from "@pocket/tokens";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { PocketShape } from "../system/PocketShape";
import { useTheme } from "../theme";
import { heroParts } from "./highlight";

export type HeroCardProps = {
  label: string;
  cents: Cents;
  subline?: string;
};

const HERO = type.amount.hero;
const CENTS = type.amount.heroCents;

export function HeroCard({ label, cents, subline }: HeroCardProps) {
  const { pocket } = useTheme();
  const { euros, rest } = heroParts(cents);
  return (
    <PocketShape tone="brand" topRadius={corner.large} style={styles.card}>
      <View
        accessible
        accessibilityLabel={`${label}, ${spokenMoney(cents)}`}
        style={styles.content}
      >
        <Text style={[textStyle("titleMedium"), { color: pocket.onBrand }]}>
          {label}
        </Text>
        <View style={styles.figure}>
          <View style={[styles.swipe, { backgroundColor: pocket.heroSwipe }]} />
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={HERO.minFontSize / HERO.fontSize}
            style={[styles.number, { color: pocket.onHeroSwipe }]}
          >
            {euros}
            <Text style={styles.cents}>{rest}</Text>
          </Text>
        </View>
        {subline ? (
          <Text
            style={[textStyle("bodyMedium"), { color: pocket.brandPencil }]}
          >
            {subline}
          </Text>
        ) : null}
      </View>
    </PocketShape>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: "stretch" },
  content: {
    alignItems: "center",
    gap: space[3],
    paddingTop: space[6],
    paddingBottom: space[12],
    paddingHorizontal: space[6],
  },
  figure: { alignSelf: "center", paddingHorizontal: space[4] },
  // Tilted about −2°, irregular corners: drawn by hand, around the whole number.
  swipe: {
    position: "absolute",
    top: -space[1],
    bottom: -space[1],
    left: 0,
    right: -space[1],
    transform: [{ rotate: "-2deg" }],
    borderTopLeftRadius: corner.extraSmall,
    borderTopRightRadius: corner.small,
    borderBottomLeftRadius: corner.small,
    borderBottomRightRadius: corner.extraSmall,
  },
  number: {
    fontFamily: "PocketHero-SemiBold",
    fontSize: HERO.fontSize,
    lineHeight: HERO.lineHeight,
    letterSpacing: HERO.letterSpacing,
    fontVariant: ["tabular-nums"],
  },
  cents: {
    fontFamily: "PocketHero-Medium",
    fontSize: CENTS.fontSize,
    letterSpacing: 0,
  },
});
