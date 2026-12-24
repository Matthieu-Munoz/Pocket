// The sheet _Pas encore envoyées_ once the phone syncs through the relay
// (sync.md § Status sheet; local-first Task MS2): how many changes wait,
// the quarantine line with `update` (records from a newer Pocket: kept, not
// lost), and _Réessayer_ when the relay refused. The LC lanes mount it from
// Home's range line (`useRelayRangeSync`) in place of `SyncSheet`; Réglages
// opens it from its row (`SyncSection`).
import { SYNC_SHEET_COPY } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { syncLocalNow } from "@/data/local-store";
import type { RelaySyncStatus } from "@/data/local-store/sync-runner";
import { textStyle } from "../fonts";
import { settle } from "../settle";
import { Button } from "../system/Button";
import { Icon } from "../system/Icon";
import { InfoSheet } from "../system/InfoSheet";
import { useTheme } from "../theme";
import { relaySheetView } from "./relay-status";

export function RelaySyncSheet({
  status,
  onClose,
}: {
  status: RelaySyncStatus;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const [retrying, setRetrying] = useState(false);
  const view = relaySheetView(status);

  const retry = () => {
    if (retrying) return;
    setRetrying(true);
    settle(syncLocalNow(), { always: () => setRetrying(false) });
  };

  return (
    <InfoSheet
      title={view.title}
      onClose={onClose}
      footer={
        view.retry ? (
          <View style={styles.actions}>
            <Button
              variant="text"
              flush="end"
              label={SYNC_SHEET_COPY.retry}
              loading={retrying}
              onPress={retry}
            />
          </View>
        ) : null
      }
    >
      {() =>
        view.lines.map((line) => (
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
        ))
      }
    </InfoSheet>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    paddingHorizontal: space[6],
    paddingVertical: space[3],
  },
  text: { flex: 1 },
  // On the lines' edge (24dp), past the footer's own 16.
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingEnd: space[6] - space[4],
  },
});
