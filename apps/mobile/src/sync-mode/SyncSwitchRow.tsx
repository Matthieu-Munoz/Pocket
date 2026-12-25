// Réglages › Synchronisation's switch (sync.md § Turning sync off, § Turning
// it back on): on, it opens the three steps (/sync/off/1); off (this phone
// is the data home), the sheet _Activer la synchronisation ?_ then the upload
// (/sync/upload). Online only: offline it is disabled, _Disponible en ligne_.
import { space } from "@pocket/tokens";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "@/ui/fonts";
import { useOnline } from "@/ui/plan/useOnline";
import { Button } from "@/ui/system/Button";
import { Icon } from "@/ui/system/Icon";
import { Reveal } from "@/ui/system/Reveal";
import { Switch } from "@/ui/system/Switch";
import { useTheme } from "@/ui/theme";
import { SYNC_MODE_COPY as C } from "./copy";
import { TurnOnSheet } from "./dialogs";
import { UPLOAD_ROUTE } from "./mode";

export function SyncSwitchRow({
  on,
  meta,
  note,
  notice,
}: {
  /** Sync on (the Pocket is `cloud`). */
  on: boolean;
  /** _Chiffrée de bout en bout · à jour_ when on. */
  meta: string;
  /** A line under it (the rows kept but not readable). */
  note?: string | null;
  /** What pauses the sync, or asks the person, with its action. */
  notice?: { text: string; action?: { label: string; onPress(): void } } | null;
}) {
  const { colors } = useTheme();
  const online = useOnline();
  const [asking, setAsking] = useState(false);
  const line = on ? meta : C.offMeta;
  return (
    <View style={styles.row}>
      <Switch
        label={C.switchLabel}
        supportingText={online ? line : `${line} · ${C.online}`}
        checked={on}
        disabled={!online}
        onChange={() => {
          if (on) router.push("/sync/off/1" as never);
          else setAsking(true);
        }}
      />
      <Reveal open={Boolean(note)} gap={space[1]}>
        <Text
          style={[
            textStyle("bodySmall"),
            styles.note,
            { color: colors.onSurfaceVariant },
          ]}
        >
          {note}
        </Text>
      </Reveal>
      <Reveal open={Boolean(notice)} gap={space[1]}>
        {notice ? (
          <View style={styles.notice}>
            <View style={styles.line}>
              <Icon name="info" color={colors.onSurfaceVariant} />
              <Text
                accessibilityLiveRegion="polite"
                style={[
                  textStyle("bodySmall"),
                  styles.text,
                  { color: colors.onSurface },
                ]}
              >
                {notice.text}
              </Text>
            </View>
            {notice.action ? (
              <Button
                variant="text"
                label={notice.action.label}
                onPress={notice.action.onPress}
              />
            ) : null}
          </View>
        ) : null}
      </Reveal>
      {asking ? (
        <TurnOnSheet
          onConfirm={() => {
            setAsking(false);
            router.push(UPLOAD_ROUTE as never);
          }}
          onClose={() => setAsking(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // The kit's Switch pads its own row, as the lock switch and the
  // reminders: no inset here, or this row sits 16dp further in.
  row: { gap: space[1] },
  // Under the switch's label, clear of the divider below (AM8).
  note: { paddingHorizontal: space[4], paddingBottom: space[3] },
  notice: {
    alignItems: "flex-start",
    paddingHorizontal: space[4],
    paddingBottom: space[3],
  },
  line: { flexDirection: "row", gap: space[2] },
  text: { flex: 1 },
});
