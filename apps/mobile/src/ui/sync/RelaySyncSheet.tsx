// The sheet _Pas encore envoyées_ once the phone syncs through the relay
// (sync.md § Status sheet; local-first Task MS2): how many changes wait,
// the quarantine line with `update` (records from a newer Pocket: kept, not
// lost), and _Réessayer_ when the relay refused. The LC lanes mount it from
// Home's range line (`useRelayRangeSync`) in place of `SyncSheet`.
import { ModalBottomSheet, RNHostView } from "@expo/ui/jetpack-compose";
import { space } from "@pocket/tokens";
import { useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { syncLocalNow } from "@/data/local-store";
import type { RelaySyncStatus } from "@/data/local-store/sync-runner";
import { textStyle } from "../fonts";
import { settle } from "../settle";
import { Button } from "../system/Button";
import { Icon } from "../system/Icon";
import { PocketHost } from "../system/PocketHost";
import { useTheme } from "../theme";
import { relaySheetView } from "./relay-status";
import { SYNC_COPY } from "./sync-status";

export function RelaySyncSheet({
  status,
  onClose,
}: {
  status: RelaySyncStatus;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [retrying, setRetrying] = useState(false);
  const view = relaySheetView(status);

  const retry = () => {
    if (retrying) return;
    setRetrying(true);
    settle(syncLocalNow(), { always: () => setRetrying(false) });
  };

  return (
    <PocketHost style={styles.host} pointerEvents="none">
      <ModalBottomSheet
        onDismissRequest={onClose}
        containerColor={colors.surfaceContainerLow}
        skipPartiallyExpanded
      >
        <RNHostView matchContents={{ vertical: true }}>
          <View style={{ width }}>
            <Text
              accessibilityRole="header"
              style={[
                textStyle("headlineSmall"),
                styles.title,
                { color: colors.onSurface },
              ]}
            >
              {view.title}
            </Text>
            {view.lines.map((line) => (
              <View key={line.icon} style={styles.line}>
                <Icon
                  name={line.icon}
                  color={
                    line.icon === "sync_problem"
                      ? colors.error
                      : colors.onSurfaceVariant
                  }
                />
                <Text
                  style={[
                    textStyle("bodyLarge"),
                    styles.text,
                    { color: colors.onSurface },
                  ]}
                >
                  {line.text}
                </Text>
              </View>
            ))}
            {view.retry ? (
              <View style={styles.actions}>
                <Button
                  variant="text"
                  label={SYNC_COPY.retry}
                  loading={retrying}
                  onPress={retry}
                />
              </View>
            ) : null}
          </View>
        </RNHostView>
      </ModalBottomSheet>
    </PocketHost>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", width: 0, height: 0 },
  title: { paddingHorizontal: space[6], paddingBottom: space[2] },
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    paddingHorizontal: space[6],
    paddingVertical: space[3],
  },
  text: { flex: 1 },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingHorizontal: space[4],
    paddingVertical: space[2],
  },
});
