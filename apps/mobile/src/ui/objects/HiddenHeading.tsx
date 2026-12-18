// A heading nobody sees: TalkBack moves from heading to heading, and some
// parts of a screen have no title of their own (the slips).
import { size } from "@pocket/tokens";
import { StyleSheet, View } from "react-native";

/** Before what it names, in a box TalkBack still finds. */
export function HiddenHeading({ children }: { children: string }) {
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={children}
      collapsable={false}
      pointerEvents="none"
      style={styles.hidden}
    />
  );
}

const styles = StyleSheet.create({
  hidden: {
    position: "absolute",
    top: 0,
    left: 0,
    width: size.hairline,
    height: size.hairline,
  },
});
