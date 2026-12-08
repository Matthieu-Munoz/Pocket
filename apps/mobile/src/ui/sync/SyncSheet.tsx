// The sheet _Pas encore envoyées_ (pocket-components § Sync status; patterns
// § Sync status): the operations still on the phone as transaction rows,
// failed ones first, with _Réessayer_ when any failed. A row opens its
// transaction screen (where a failed one shows its reason).
import { ModalBottomSheet, RNHostView } from "@expo/ui/jetpack-compose";
import { POCKET_TIME_ZONE, todayIn } from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { useMemo, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { LocalData } from "@/data/local";
import { retryFailed } from "@/data/mutations";
import { rowContext, rowText } from "../activity/days";
import { openTransaction } from "../activity/routes";
import { TransactionRow } from "../activity/TransactionRow";
import { textStyle } from "../fonts";
import { rulesOrDefault } from "../plan/plan-data";
import { Button } from "../system/Button";
import { PocketHost } from "../system/PocketHost";
import { useTheme } from "../theme";
import { pendingTransactions, SYNC_COPY } from "./sync-status";

export function SyncSheet({
  data,
  onClose,
}: {
  data: LocalData;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [retrying, setRetrying] = useState(false);
  const today = todayIn(POCKET_TIME_ZONE, new Date());
  const ctx = useMemo(
    () =>
      rowContext({ ...data, rules: rulesOrDefault(data.rules, today) }, today),
    [data, today],
  );
  const rows = pendingTransactions(data.transactions, data.delivery);
  const failed = rows.filter((t) => data.delivery[t.id] === "failed");
  // Full height minus the status bar, the handle's 48dp and the title's row.
  const maxHeight =
    height - insets.top - size.touchTarget - size.topAppBarSmall;

  const retry = () => {
    setRetrying(true);
    void Promise.all(failed.map((t) => retryFailed(t.id))).finally(() =>
      setRetrying(false),
    );
  };

  return (
    <PocketHost style={styles.host} pointerEvents="none">
      <ModalBottomSheet
        onDismissRequest={onClose}
        containerColor={colors.surfaceContainerLow}
      >
        <RNHostView matchContents={{ vertical: true }}>
          <View>
            <Text
              accessibilityRole="header"
              style={[
                textStyle("headlineSmall"),
                styles.title,
                { color: colors.onSurface },
              ]}
            >
              {SYNC_COPY.sheetTitle}
            </Text>
            <ScrollView style={{ maxHeight }}>
              {rows.map((tx) => (
                <TransactionRow
                  key={tx.id}
                  text={rowText(tx, ctx, data.delivery[tx.id])}
                  onPress={() => {
                    onClose();
                    openTransaction(tx.id);
                  }}
                />
              ))}
              {failed.length > 0 ? (
                <View style={styles.actions}>
                  <Button
                    variant="text"
                    label={SYNC_COPY.retry}
                    loading={retrying}
                    onPress={retry}
                  />
                </View>
              ) : null}
            </ScrollView>
          </View>
        </RNHostView>
      </ModalBottomSheet>
    </PocketHost>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", width: 0, height: 0 },
  title: { paddingHorizontal: space[6], paddingBottom: space[2] },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingHorizontal: space[4],
    paddingVertical: space[2],
  },
});
