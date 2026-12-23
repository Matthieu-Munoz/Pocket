// What an object sheet of À venir, Rapports or Abonnements says when its save
// is refused (`controls.retry.retry-a-failed-request`), over its actions.
import { space } from "@pocket/tokens";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { Reveal } from "../system/Reveal";
import { useTheme } from "../theme";

/** Why a save was refused: it opens over what follows, and leaves when tried again. */
export function SaveError({
  message,
  gap,
  middle = false,
}: {
  message: string;
  /** Its parent's `gap`. */
  gap?: number;
  /** In the middle, as a sheet's actions are. */
  middle?: boolean;
}) {
  const { pocket } = useTheme();
  return (
    <Reveal open={message !== ""} gap={gap}>
      <View style={middle ? styles.middle : null}>
        <Text
          accessibilityRole="alert"
          style={[textStyle("bodyMedium"), { color: pocket.ink }]}
        >
          {message}
        </Text>
      </View>
    </Reveal>
  );
}

/**
 * An object sheet's actions under what refused them: the error needs the
 * sheet's width to open its height, the buttons stay side by side as the
 * sheet sets them (`FormSheet` `cross`).
 */
export function SheetActions({
  error,
  children,
}: {
  error: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.actions}>
      <SaveError message={error} gap={space[2]} middle />
      <View style={styles.side}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { width: "100%", gap: space[2] },
  middle: { alignItems: "center" },
  side: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: space[2],
  },
});
