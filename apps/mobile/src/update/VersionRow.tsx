// _Réglages_' version row (settings.md § App update (Android)): _Pocket
// [version] ([build])_, under it the update's state (_À jour_, _Nouvelle
// version disponible_, _Téléchargement… [n] %_, a failure), and its one
// action (_Rechercher une mise à jour_, _Installer_, _Réessayer_, _Ouvrir les
// réglages_). Offline, an action that needs the server is disabled with
// _Disponible en ligne_. The row's block and divider are the settings
// screen's; this is the row's content.
import { appVersionLabel, ERROR_MESSAGES, UPDATE_COPY } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "@/ui/fonts";
import { useOnline } from "@/ui/plan/useOnline";
import { Button } from "@/ui/system/Button";
import { useSnackbar } from "@/ui/system/snackbar";
import { useTheme } from "@/ui/theme";
import { INSTALLED, updater } from "./device";
import { type UpdateStatus, versionRowView } from "./model";
import { useUpdateModel } from "./useUpdateModel";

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
  const view = versionRowView(status, online);
  return (
    <View style={styles.row}>
      <Text style={[textStyle("bodyLarge"), { color: colors.onSurface }]}>
        {label}
      </Text>
      <View style={styles.line}>
        {view.status ? (
          <Text
            accessibilityLiveRegion="polite"
            style={[
              textStyle("bodyMedium"),
              styles.status,
              { color: colors.onSurfaceVariant },
            ]}
          >
            {view.status}
          </Text>
        ) : null}
        {view.action ? (
          <Button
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
  // A long state takes the line; the action then goes under it.
  line: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: space[2],
  },
  status: { flexGrow: 1, flexShrink: 1 },
});
