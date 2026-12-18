// _Mois à venir : seulement le plan._ (or, from Phase 5, _Modifié après
// clôture_): the first line of the content under the month header,
// `labelSmall`, `onSurfaceVariant`, `space.4` side margins (bars spec
// § Month states; pocket-components § Month switcher). Inside a column that
// already pads 16 (Plan's), `inset={false}`: the note starts on the title's
// edge, not 16 dp further in.
import { space } from "@pocket/tokens";
import { StyleSheet, Text } from "react-native";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";

export function MonthNote({
  note,
  inset = true,
}: {
  note: string;
  /** Pad to the title's 16 dp; false when the column already does. */
  inset?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Text
      style={[
        textStyle("labelSmall"),
        styles.note,
        inset && styles.inset,
        { color: colors.onSurfaceVariant },
      ]}
    >
      {note}
    </Text>
  );
}

const styles = StyleSheet.create({
  note: { paddingBottom: space[2] },
  inset: { paddingHorizontal: space[4] },
});
