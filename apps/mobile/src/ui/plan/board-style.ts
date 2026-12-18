// Plan's and À venir's shared look (audit AS-10c): one module for both, so
// the section titles, the bars' amounts and names, the captions, the
// pocket's inset and its slip stay the same on the two views (the Plan and
// À venir locks draw them alike). From the tokens: the object type scale
// (03-typography § Object type scale), `space`, `size`, `corner`.
import { corner, objectType, size, space } from "@pocket/tokens";
import { StyleSheet } from "react-native";
import { amountTextStyle, objectTextStyle, textStyle } from "../fonts";

/** A bar's or a row's focus ring, inside its rounded box. */
export const boardRing = { radius: corner.small, inside: true };

export const boardStyle = StyleSheet.create({
  /** _Dépenses à date fixe_, _Mois après mois_, _Ce qui change_. */
  title: objectTextStyle("sectionTitle"),
  /** A bar's amount: the pot cut, planned, at the name's size. */
  money: {
    ...amountTextStyle("pot", "planned"),
    fontSize: objectType.name.fontSize,
    lineHeight: objectType.name.lineHeight,
  },
  /** A bar's name. */
  label: { ...textStyle("titleMedium"), flexShrink: 1 },
  /** Under the pocket's bar and its month columns. */
  caption: objectTextStyle("captionLoose"),
  /** The pocket's page. */
  inside: { paddingHorizontal: size.pocketInset, paddingTop: space[3] },
  /** The slip in the pocket's mouth (_Mars est trop juste_). */
  slip: {
    marginHorizontal: space[2],
    borderTopLeftRadius: corner.large,
    borderTopRightRadius: corner.large,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space[3],
    paddingTop: space[2],
    paddingBottom: space[6],
  },
});
