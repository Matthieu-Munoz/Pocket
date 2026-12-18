// _Réglages_' version row (settings.md § App update (Android)): _Pocket
// [version] ([build])_, under it the update's state (_À jour_, _Nouvelle
// version disponible_, _Téléchargement… [n] %_, a failure), and its one
// action (_Rechercher une mise à jour_, _Installer_, _Réessayer_, _Ouvrir les
// réglages_). Offline, an action that needs the server is disabled with
// _Disponible en ligne_. The row's block and divider are the settings
// screen's; this is the row's content.
import {
  appVersionLabel,
  downloadProgressLabel,
  ERROR_MESSAGES,
  UPDATE_COPY,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { useEffect } from "react";
import {
  AccessibilityInfo,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { stacksAt } from "@/ui/font-scale";
import { textStyle } from "@/ui/fonts";
import { useOnline } from "@/ui/plan/useOnline";
import { Button } from "@/ui/system/Button";
import { useSnackbar } from "@/ui/system/snackbar";
import { useTheme } from "@/ui/theme";
import { INSTALLED, updater } from "./device";
import { type UpdateStatus, versionRowView } from "./model";
import { useUpdateModel } from "./useUpdateModel";

/** The download's percent as TalkBack reads it: once per 10 % (Phase 7, MT1). */
export function spokenDecade(percent: number): number {
  return Math.floor(percent / 10) * 10;
}

export function VersionRowContent({
  label,
  status,
  online,
  onAction,
}: {
  label: string;
  status: UpdateStatus;
  online: boolean;
  onAction: () => void;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  // From 130 % the action goes under the state (10-accessibility § Text size).
  const stacked = stacksAt(fontScale);
  const view = versionRowView(status, online);
  // The percent moves every step: a live region would read each one. It is
  // announced once per 10 % instead, and focus reads the same decade.
  const decade =
    status.kind === "downloading" ? spokenDecade(status.percent) : null;
  useEffect(() => {
    if (decade !== null)
      AccessibilityInfo.announceForAccessibility(downloadProgressLabel(decade));
  }, [decade]);
  return (
    <View style={styles.row}>
      <Text style={[textStyle("bodyLarge"), { color: colors.onSurface }]}>
        {label}
      </Text>
      <View style={stacked ? styles.stacked : styles.line}>
        {view.status ? (
          <Text
            accessibilityLiveRegion={decade === null ? "polite" : undefined}
            accessibilityLabel={
              decade === null ? undefined : downloadProgressLabel(decade)
            }
            style={[
              textStyle("bodyMedium"),
              stacked ? null : styles.status,
              { color: colors.onSurfaceVariant },
            ]}
          >
            {view.status}
          </Text>
        ) : null}
        {view.action ? (
          <Button
            style={styles.action}
            // Under the label (alone, or stacked under the state), its
            // label starts on the text's edge; beside the state, it ends
            // the row on it.
            flush={stacked || !view.status ? "start" : "end"}
            variant="text"
            label={view.action.label}
            onPress={onAction}
            disabled={view.offline}
            loading={view.busy}
          />
        ) : null}
      </View>
      {view.offline && view.action ? (
        <Text
          style={[textStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}
        >
          {UPDATE_COPY.onlineOnly}
        </Text>
      ) : null}
    </View>
  );
}

export function VersionRow() {
  const online = useOnline();
  const snackbar = useSnackbar();
  const model = useUpdateModel();
  const u = updater();
  const act = async () => {
    const status = u.get().status;
    switch (versionRowView(status, online).action?.kind) {
      case "check": {
        const outcome = await u.check();
        if (outcome === "upToDate")
          snackbar.show({ message: UPDATE_COPY.upToDateSnackbar });
        else if (outcome === "failed")
          snackbar.show({ message: ERROR_MESSAGES.network });
        return;
      }
      case "install":
      case "retry":
        await u.install();
        return;
      case "openSettings":
        await u.openSettings();
        return;
    }
  };
  return (
    <VersionRowContent
      label={appVersionLabel(INSTALLED.versionName, INSTALLED.versionCode)}
      status={model.status}
      online={online}
      onAction={() => act()}
    />
  );
}

const styles = StyleSheet.create({
  row: { gap: space[1] },
  // The state wraps beside its action, which never shrinks.
  line: { flexDirection: "row", alignItems: "center", columnGap: space[2] },
  status: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  action: { flexShrink: 0 },
  stacked: { flexDirection: "column", alignItems: "flex-start" },
});
