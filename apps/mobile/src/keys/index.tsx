// What other screens render of the keys (local-first, lane keys-ux): Home's
// phrase banner, the scanner's camera, and Réglages' rows (_Mots de
// récupération_, _Appareils_).
import { KEYS_COPY as C } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { CameraView } from "expo-camera";
import { router } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useLocalPhase } from "@/data/local-store";
import { textStyle } from "@/ui/fonts";
import { SettingsRow } from "@/ui/settings/SettingsBlock";
import { Button } from "@/ui/system/Button";
import { useTheme } from "@/ui/theme";
import { currentKey, keysApi, phraseVault } from "./services";

/** The 12 words kept on this phone, and whether they were checked. */
function useKeptPhrase(): { words: boolean; noted: boolean } | null {
  const [kept, setKept] = useState<{ words: boolean; noted: boolean } | null>(
    null,
  );
  useEffect(() => {
    let live = true;
    currentKey()
      .then((key) => (key ? phraseVault.read(key.pocketId) : null))
      .then(
        (phrase) => {
          if (live)
            setKept(phrase ? { words: true, noted: phrase.noted } : null);
        },
        () => {},
      );
    return () => {
      live = false;
    };
  }, []);
  return kept;
}

/**
 * Signed in with no key on this phone: a new Pocket's first run, or this
 * phone added to the Pocket (`/first-run` sends it on when the Pocket
 * already has its words); the store present but its key gone (a phone
 * transfer): the key missing (sign-in.md). The root layout calls it.
 */
export function useKeysRedirect(signedIn: boolean): void {
  const { phase } = useLocalPhase();
  useEffect(() => {
    if (!signedIn) return;
    if (phase === "noKey") router.replace("/first-run");
    else if (phase === "keyMissing") router.replace("/pair?etat=cle");
  }, [signedIn, phase]);
}

/** Home's first banner until the 12 words are checked (recovery-phrase.md § When). */
export function PhraseBanner(): ReactNode {
  const { colors } = useTheme();
  const kept = useKeptPhrase();
  if (!kept || kept.noted) return null;
  return (
    <View
      style={[styles.banner, { backgroundColor: colors.secondaryContainer }]}
    >
      <Text
        accessibilityRole="header"
        style={[
          textStyle("titleMedium"),
          { color: colors.onSecondaryContainer },
        ]}
      >
        {C.bannerTitle}
      </Text>
      <Text
        style={[
          textStyle("bodyMedium"),
          { color: colors.onSecondaryContainer },
        ]}
      >
        {C.bannerBody}
      </Text>
      <Button
        variant="text"
        label={C.bannerAction}
        onPress={() => router.push("/phrase")}
        style={styles.bannerAction}
      />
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

/** Réglages › Synchronisation, its keys part: _Mots de récupération_ and _Appareils_. */
export function SyncSection(): ReactNode {
  const kept = useKeptPhrase();
  return (
    <>
      {kept ? (
        <SettingsRow
          icon="key"
          label={C.wordsRow}
          value={kept.noted ? C.wordsChecked : C.wordsNotNoted}
          onPress={() => router.push("/phrase")}
        />
      ) : null}
      <DevicesSection />
    </>
  );
}

const styles = StyleSheet.create({
  banner: { borderRadius: space[4], padding: space[4], gap: space[2] },
  bannerAction: { alignSelf: "flex-end" },
});
