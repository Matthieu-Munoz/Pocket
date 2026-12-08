// A preview of the hero (pocket-components § Hero amount) for the kit: the
// Encre pocket card, the screen's one brand surface, holding _Reste à
// dépenser_ (`labelLarge`) and the number as ink digits on a full Surligneur
// swipe (fixed roles, the same image light and dark), the subline in
// brandPencil. It takes the spec's spacing and swipe geometry from tokens:
// `space.6` above and `space.4` at the sides, `space.2` label to swipe,
// `space.5` swipe to subline; the swipe `space.3` past each side of the
// figure and `space.2` above and below, `corner.small` start and
// `corner.medium` end corners, tilted −2°. Home's hero (Phase 3) measures the
// swipe from the digits (`onTextLayout`), shrinks 2sp at a time then wraps
// the cents, and is a button with its spoken label and hint.
import { type Cents, NBSP, spokenMoney } from "@pocket/shared";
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
        accessibilityLabel={`${label}${NBSP}: ${spokenMoney(cents)}`}
        style={styles.content}
      >
        <Text style={[textStyle("labelLarge"), { color: pocket.onBrand }]}>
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
    paddingTop: space[6],
    paddingBottom: space[12],
    paddingHorizontal: space[4],
  },
  // The swipe overhangs the figure by space.3 at each side and space.2
  // above and below: the figure's padding is the swipe's room.
  figure: {
    alignSelf: "center",
    marginTop: space[2],
    marginBottom: space[5],
    paddingHorizontal: space[3],
    paddingVertical: space[2],
  },
  // Tilted about −2°, irregular corners: drawn by hand, around the whole number.
  swipe: {
    ...StyleSheet.absoluteFill,
    transform: [{ rotate: "-2deg" }],
    borderTopLeftRadius: corner.small,
    borderBottomLeftRadius: corner.small,
    borderTopRightRadius: corner.medium,
    borderBottomRightRadius: corner.medium,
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
