// A server save that failed, at the top of the form (patterns § Saving
// states, R13): the message and _Réessayer_, which runs the same save again.
// Also the offline note of the online-only forms, with or without a retry.
import { corner, size, space } from "@pocket/tokens";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { Button } from "../system/Button";
import { Icon } from "../system/Icon";
import { useTheme } from "../theme";
import { PLAN_COPY } from "./copy";

export function FormError({
  message,
  icon = "error",
  onRetry,
  retrying = false,
}: {
  message: string | null;
  icon?: "error" | "cloud_off";
  onRetry?: () => void;
  retrying?: boolean;
}) {
  const { colors } = useTheme();
  if (!message) return null;
  return (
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
            label={PLAN_COPY.retry}
            loading={retrying}
            onPress={onRetry}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: corner.large,
    paddingStart: space[4],
    paddingEnd: space[2],
    paddingVertical: space[3],
    minHeight: size.listOneLine,
    gap: space[1],
  },
  text: { flexDirection: "row", alignItems: "center", gap: space[3] },
  message: { flex: 1, paddingEnd: space[2] },
  actions: { flexDirection: "row", justifyContent: "flex-end" },
});
