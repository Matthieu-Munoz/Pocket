// Pull to refresh around a screen's list (system-components § Pull to
// refresh): Expo UI's `PullToRefreshBox` with the contained indicator on
// `surfaceContainerHigh`, centred under the bar. Pulling syncs the local
// store through the relay (sends the outbox, pulls); a relay out of reach is
// the snackbar _Le serveur ne répond pas. Réessaie dans un moment._ and the
// figures stay. The scroll view right
// inside must pass `nestedScrollEnabled` (Compose only sees the pull
// through nested scrolling; refreshable.test.ts checks it).
import { PullToRefreshBox, RNHostView } from "@expo/ui/jetpack-compose";
import { fillMaxSize } from "@expo/ui/jetpack-compose/modifiers";
import { ERROR_MESSAGES } from "@pocket/shared";
import { type ReactElement, useCallback, useState } from "react";
import { StyleSheet } from "react-native";
import { refreshLocal } from "@/data/local-store";
import { useTheme } from "../theme";
import { PocketHost } from "./PocketHost";
import { useSnackbar } from "./snackbar";

export function Refreshable({ children }: { children: ReactElement }) {
  const { colors } = useTheme();
  const snackbar = useSnackbar();
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    refreshLocal()
      .catch(() => snackbar.show({ message: ERROR_MESSAGES.network }))
      .finally(() => setRefreshing(false));
  }, [snackbar]);
  return (
    <PocketHost style={styles.root}>
      <PullToRefreshBox
        isRefreshing={refreshing}
        // Material centres the indicator; expo/ui's default is topStart.
        contentAlignment="topCenter"
        onRefresh={onRefresh}
        indicator={{
          color: colors.primary,
          containerColor: colors.surfaceContainerHigh,
        }}
        modifiers={[fillMaxSize()]}
      >
        {/* The hosted list fills the box: measured by its content, it logged
            an invalid measurement on every layout (AS-18). */}
        <RNHostView matchContents={false} modifiers={[fillMaxSize()]}>
          {children}
        </RNHostView>
      </PullToRefreshBox>
    </PocketHost>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
