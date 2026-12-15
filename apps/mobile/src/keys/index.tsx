// What other screens render of the keys (local-first, lane keys-ux): Home's
// phrase banner, the scanner's camera, and Réglages' _Synchronisation_
// (_Appareils_, _Mots de récupération_, _Changer mes mots de récupération_).
import {
  ApiError,
  KEYS_COPY as C,
  quarantineLine,
  syncStatusMeta,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { CameraView } from "expo-camera";
import { router, useFocusEffect } from "expo-router";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useRelaySync } from "@/data/local-store";
import { BackupRows } from "@/safety";
import { SyncSwitchRow } from "@/sync-mode/SyncSwitchRow";
import { stacksAt } from "@/ui/font-scale";
import { textStyle } from "@/ui/fonts";
import { BANNER_LINES, useTallWords } from "@/ui/home/tall-words";
import { SettingsRow, SettingsSection } from "@/ui/settings/SettingsBlock";
import { Button } from "@/ui/system/Button";
import { Icon } from "@/ui/system/Icon";
import { useSnackbar } from "@/ui/system/snackbar";
import { useTheme } from "@/ui/theme";
import { ChangeWordsDialog } from "./dialogs";
import { useKeptPhrase } from "./kept-phrase";
import { phraseBannerShows } from "./phrase-banner";
import {
  changePhoneWords,
  keysApi,
  resumePhoneWords,
  takeWordsNotice,
} from "./services";
import { WordsChangedElsewhereError } from "./words-change";

export { useKeysRedirect } from "./launch-hook";

/** Whether Home shows the 12 words' banner, first, instead of any other. */
export function usePhraseBanner(): boolean {
  const kept = useKeptPhrase();
  const { state } = useRelaySync();
  return phraseBannerShows({ kept, syncState: state });
}

/**
 * Home's first banner (home.md § Banners): as the other banners, quiet on
 * `surfaceContainerLow`, with `key`, and no close: it stays until the words
 * are noted. One line of words and its action, as the others (audit M4);
 * words that need more than two lines take the action under; from 130 %
 * text always, with the second line. Home shows it when `usePhraseBanner()` says so.
 */
export function PhraseBanner(): ReactNode {
  const { colors } = useTheme();
  const large = stacksAt(useWindowDimensions().fontScale);
  const {
    tall,
    action: actionBox,
    copy,
  } = useTallWords(C.bannerTitle, { off: large, trailing: 0 });
  const stacked = large || tall;
  const action = (
    <View testID="banner-action" {...actionBox} style={styles.bannerActionBox}>
      <Button
        variant="text"
        label={C.bannerAction}
        onPress={() => router.push("/phrase")}
      />
    </View>
  );
  return (
    <View
      accessibilityRole="summary"
      accessibilityLabel={`${C.bannerTitle}. ${C.bannerBody}`}
      style={[
        styles.banner,
        stacked ? null : styles.bannerLine,
        { backgroundColor: colors.surfaceContainerLow },
      ]}
    >
      {/* Said once by the summary's label (MT-A1); _Les noter_ stays a stop. */}
      <View
        importantForAccessibility="no-hide-descendants"
        style={stacked ? styles.bannerTop : styles.bannerWords}
      >
        <View style={stacked ? styles.bannerIcon : null}>
          <Icon name="key" color={colors.onSurfaceVariant} />
        </View>
        <View style={stacked ? styles.bannerText : styles.grow}>
          <Text
            numberOfLines={stacked ? undefined : BANNER_LINES}
            style={[textStyle("bodyLarge"), { color: colors.onSurface }]}
          >
            {C.bannerTitle}
          </Text>
          {large ? (
            <Text
              style={[
                textStyle("bodyMedium"),
                { color: colors.onSurfaceVariant },
              ]}
            >
              {C.bannerBody}
            </Text>
          ) : null}
        </View>
      </View>
      {stacked ? <View style={styles.bannerAction}>{action}</View> : action}
      {copy}
    </View>
  );
}

/** The camera view that reads a pairing QR code (the permission is the caller's). */
export function PairingScanner({
  onCode,
}: {
  onCode: (code: string) => void;
}): ReactNode {
  return (
    <CameraView
      style={StyleSheet.absoluteFill}
      facing="back"
      barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
      onBarcodeScanned={({ data }) => onCode(data)}
    />
  );
}

/** Réglages › Appareils: the count, then the screen. */
export function DevicesSection(): ReactNode {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    keysApi.me().then(
      (me) => setCount(me.devices.filter((d) => d.revokedAt === null).length),
      () => {},
    );
  }, []);
  return (
    <SettingsRow
      icon="devices"
      label={C.devicesTitle}
      value={count === null ? undefined : String(count)}
      onPress={() => router.push("/devices")}
    />
  );
}

/** What a refused or failed change of the words says (a snackbar). */
function changeWordsNote(error: unknown): string {
  if (error instanceof WordsChangedElsewhereError) return error.message;
  if (error instanceof ApiError && error.status !== 0) return error.message;
  return C.online;
}

/**
 * _Changer mes mots de récupération_: its dialog, then the new words
 * on their screen once their envelope is on the relay. A change left pending goes up again when Réglages shows;
 * a refusal found then is said once.
 */
function useChangeWords() {
  const snackbar = useSnackbar();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  useFocusEffect(
    useCallback(() => {
      resumePhoneWords().then(() => {
        if (takeWordsNotice()) {
          snackbar.show({ message: new WordsChangedElsewhereError().message });
        }
      });
    }, [snackbar]),
  );
  const change = () => {
    setAsking(false);
    if (busy) return;
    // The words kept first, then their envelope (`words-change.ts`).
    setBusy(true);
    changePhoneWords()
      .then(
        () => router.push("/phrase"),
        (error: unknown) => snackbar.show({ message: changeWordsNote(error) }),
      )
      .finally(() => setBusy(false));
  };
  return {
    asking,
    busy,
    ask: () => setAsking(true),
    change,
    close: () => setAsking(false),
  };
}

/**
 * Réglages › Synchronisation, sync on (sync.md § The section in Réglages):
 * the state, _Appareils_, then _Mots de récupération_ when the words are
 * kept here, then _Changer mes mots de récupération_. The switch itself is
 * local-only's; sync off, the section is the backup tools (device-safety's):
 * nothing here then.
 */
export function SyncSection(): ReactNode {
  const kept = useKeptPhrase();
  const status = useRelaySync();
  const words = useChangeWords();
  // This phone is the data home (sync off): the switch, off, and the
  // backup file (device-safety's row); no devices, no words to show.
  if (status.state === "local") {
    return (
      <SettingsSection title={C.syncTitle}>
        <SyncSwitchRow on={false} meta="" />
        <BackupRows />
      </SettingsSection>
    );
  }
  return (
    <SettingsSection title={C.syncTitle}>
      <SyncSwitchRow
        on
        meta={syncStatusMeta(status.state, status.outbox)}
        note={status.quarantine > 0 ? quarantineLine(status.quarantine) : null}
      />
      <DevicesSection />
      {kept ? (
        <SettingsRow
          icon="key"
          label={C.wordsRow}
          value={kept.noted ? C.wordsNoted : C.wordsNotNoted}
          onPress={() => router.push("/phrase")}
        />
      ) : null}
      <SettingsRow
        icon="key"
        label={C.changeWords}
        busy={words.busy}
        onPress={words.ask}
      />
      {words.asking ? (
        <ChangeWordsDialog onChange={words.change} onClose={words.close} />
      ) : null}
    </SettingsSection>
  );
}

// Home's banner measures (ui/home/HomeChrome.tsx).
const styles = StyleSheet.create({
  banner: {
    marginHorizontal: space[4],
    marginTop: space[2],
    borderRadius: corner.large,
    paddingStart: space[4],
    paddingEnd: space[2],
    paddingVertical: space[3],
    minHeight: size.listTwoLine,
  },
  bannerTop: { flexDirection: "row", alignItems: "flex-start", gap: space[4] },
  bannerIcon: { paddingTop: space[2] },
  bannerText: { flex: 1, paddingTop: space[2], gap: space[1] },
  bannerAction: { alignItems: "flex-end" },
  bannerActionBox: { flexShrink: 0, maxWidth: "100%" },
  // Below 130 %: the icon, the title and the action on one line.
  bannerLine: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: space[2],
  },
  bannerWords: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
  },
  grow: { flex: 1 },
});
