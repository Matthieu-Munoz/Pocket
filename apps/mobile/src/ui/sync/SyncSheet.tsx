// The sheet _Pas encore envoyées_ (pocket-components § Sync status; patterns
// § Sync status): the operations still on the phone as transaction rows,
// failed ones first, with _Réessayer_ when any failed or the status is
// failed (`sheetRetry`). While the phone's storage fails, a line under the
// title says so (`sheetNotice`). A queued delete is a
// row that says _dépense supprimée_ (`syncRowText`). A row opens its
// transaction screen (where a failed one shows its reason); a queued
// deletion doesn't (`sheetRowOpens`). The sheet stays open while _Réessayer_ sends.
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
import { retryFailed, retryStorage } from "@/data/mutations";
import { retrySync, type SyncStatus } from "@/data/sync";
import { rowContext } from "../activity/days";
import { openTransaction } from "../activity/routes";
import { TransactionRow } from "../activity/TransactionRow";
import { textStyle } from "../fonts";
import { rulesOrDefault } from "../plan/plan-data";
import { settle } from "../settle";
import { Button } from "../system/Button";
import { PocketHost } from "../system/PocketHost";
import { useTheme } from "../theme";
import {
  type PendingRow,
  SYNC_COPY,
  sheetNotice,
  sheetRetry,
  sheetRowOpens,
  syncRowText,
} from "./sync-status";

export function SyncSheet({
  data,
  rows,
  status,
  onClose,
}: {
  data: LocalData;
  /** `pendingRows`: one per transaction, deletions marked. */
  rows: PendingRow[];
  status: SyncStatus;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const { height, width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [retrying, setRetrying] = useState(false);
  const today = todayIn(POCKET_TIME_ZONE, new Date());
  const ctx = useMemo(
    () =>
      rowContext({ ...data, rules: rulesOrDefault(data.rules, today) }, today),
    [data, today],
  );
  const retryAction = sheetRetry(status, rows);
  const notice = sheetNotice(status);
  // Full height minus the status bar, the handle's 48dp and the title's row.
  const maxHeight =
    height - insets.top - size.touchTarget - size.topAppBarSmall;

  const retry = () => {
    setRetrying(true);
    settle(
      // The storage first (it works offline), then the failed rows, then a
      // sync (nothing happens offline).
      (retryAction.storage ? retryStorage() : Promise.resolve())
        .then(() =>
          Promise.all(retryAction.failedIds.map((id) => retryFailed(id))),
        )
        .then(() => retrySync()),
      { always: () => setRetrying(false) },
    );
  };

  return (
    <PocketHost style={styles.host} pointerEvents="none">
      <ModalBottomSheet
        onDismissRequest={onClose}
        containerColor={colors.surfaceContainerLow}
        // Opens at its full height, like the filter sheets (no half-open
        // start: RN views in an RNHostView stop taking taps once dragged
        // from partially expanded).
        skipPartiallyExpanded
      >
        <RNHostView matchContents={{ vertical: true }}>
          {/* The sheet's width, so a long row truncates instead of pushing its
              amount off the edge. */}
          <View style={{ width }}>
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
            {notice ? (
              <Text
                style={[
                  textStyle("bodyMedium"),
                  styles.notice,
                  { color: colors.onSurfaceVariant },
                ]}
              >
                {notice}
              </Text>
            ) : null}
            <ScrollView style={{ maxHeight }}>
              {rows.map((row) => (
                <TransactionRow
                  key={row.tx.id}
                  text={syncRowText(row, ctx)}
                  // A queued deletion has nothing left to open; a failed
                  // one opens its note (_Réessayer_, _Supprimer_).
                  onPress={
                    !sheetRowOpens(row)
                      ? undefined
                      : () => {
                          onClose();
                          openTransaction(row.tx.id);
                        }
                  }
                />
              ))}
              {retryAction.shown ? (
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
  notice: { paddingHorizontal: space[6], paddingBottom: space[2] },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingHorizontal: space[4],
    paddingVertical: space[2],
  },
});
