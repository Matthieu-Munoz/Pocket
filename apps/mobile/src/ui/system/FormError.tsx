// A server save that failed, at the top of the form (patterns § Saving
// states, R13): the message and _Réessayer_, which runs the same save again.
// Also the offline note of the online-only forms, with or without a retry.
// It opens its height and leaves with its last words (`Reveal`).

import { FAILURE_COPY } from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { Reveal } from "./Reveal";

export function FormError({
  message,
  icon = "error",
  onRetry,
  retrying = false,
  gap,
}: {
  message: string | null;
  icon?: "error" | "cloud_off";
  onRetry?: () => void;
  retrying?: boolean;
  /** The parent's `gap`, which opens and closes with it. */
  gap?: number;
}) {
  const { colors } = useTheme();
  return (
    <Reveal open={Boolean(message)} gap={gap}>
      <View
        accessibilityLiveRegion="polite"
        style={[styles.box, { backgroundColor: colors.surfaceContainerHigh }]}
      >
        <View style={styles.text}>
          <Icon name={icon} color={colors.onSurfaceVariant} />
          <Text
            style={[
              textStyle("bodyMedium"),
              styles.message,
              { color: colors.onSurface },
            ]}
          >
            {message}
          </Text>
        </View>
        {onRetry ? (
          <View style={styles.actions}>
            <Button
              variant="text"
              flush="end"
              label={FAILURE_COPY.retry}
              loading={retrying}
              onPress={onRetry}
            />
          </View>
        ) : null}
      </View>
    </Reveal>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: corner.large,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    minHeight: size.listOneLine,
    gap: space[1],
  },
  text: { flexDirection: "row", alignItems: "center", gap: space[3] },
  message: { flex: 1 },
  actions: { flexDirection: "row", justifyContent: "flex-end" },
});
