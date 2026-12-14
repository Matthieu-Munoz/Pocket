// What other screens render of the keys (local-first, lane keys-ux): Home's
// phrase banner, the scanner's camera, and Réglages' rows (_Mots de
// récupération_, _Appareils_).
import {
  KEYS_COPY as C,
  quarantineLine,
  type RotationStep,
  syncStatusMeta,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { CameraView } from "expo-camera";
import { router, usePathname } from "expo-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useLocalPhase, useRelaySync } from "@/data/local-store";
import { textStyle } from "@/ui/fonts";
import { SettingsRow } from "@/ui/settings/SettingsBlock";
import { Button } from "@/ui/system/Button";
import { useTheme } from "@/ui/theme";
import { launchAction } from "./launch";
import {
  currentKey,
  keysApi,
  migrationState,
  phoneKeyIsStale,
  phraseVault,
  rotateFromPhone,
  rotations,
} from "./services";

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
 * The keys at launch (launch.ts), the root layout calls it: a rotation left
 * halfway goes on first; signed in with no key, a new Pocket's first run
 * or this phone added to the Pocket (`/first-run` sends it on when the
 * Pocket already exists); the store present but its key gone, the restore
 * (sign-in.md); the store open under a key another device's rotation made
 * stale (checked at each open, and when a push is refused as
 * `epoch_stale`), pairing again (`/pair`): the store stays, and moves under
 * the new key once it comes.
 */
export function useKeysRedirect(signedIn: boolean): void {
  const { phase } = useLocalPhase();
  const refused = useRelaySync().error === "epoch_stale";
  const [rotation, setRotation] = useState<RotationStep | null | undefined>(
    undefined,
  );
  const [migration, setMigration] = useState<
    "begun" | "due" | "no" | undefined
  >(undefined);
  const resuming = useRef(false);
  const pathname = usePathname();
  // Each redirect once: not again to the screen already shown.
  const go = (to: string) => {
    if (pathname !== to.split("?")[0]) router.replace(to as never);
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: read again at each phase and screen
  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    rotations.read().then(
      (saved) => {
        if (live) setRotation(saved?.step ?? null);
      },
      () => {
        if (live) setRotation(null);
      },
    );
    migrationState().then(
      (state) => {
        if (live) setMigration(state);
      },
      // Unreadable: never the first run over data that may be there.
      () => {
        if (live) setMigration("due");
      },
    );
    return () => {
      live = false;
    };
  }, [signedIn, phase, pathname]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a refused push checks again
  useEffect(() => {
    const action = launchAction({ signedIn, phase, rotation, migration });
    if (action === "resumeRotation") {
      if (resuming.current) return;
      resuming.current = true;
      rotateFromPhone(() => {})
        .then(
          () => setRotation(null),
          () => {},
        )
        .finally(() => {
          resuming.current = false;
        });
    } else if (action === "migrate") go("/migration");
    else if (action === "firstRun") go("/first-run");
    else if (action === "restoreKey") go("/pair?etat=cle");
    else if (action === "checkStale") {
      let live = true;
      phoneKeyIsStale().then(
        (stale) => {
          if (live && stale) go("/pair");
        },
        () => {},
      );
      return () => {
        live = false;
      };
    }
  }, [signedIn, phase, rotation, migration, refused]);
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
  const status = useRelaySync();
  const { colors } = useTheme();
  return (
    <>
      <Text
        style={[textStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}
      >
        {syncStatusMeta(status.state, status.outbox)}
      </Text>
      {status.quarantine > 0 ? (
        <Text
          style={[textStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}
        >
          {quarantineLine(status.quarantine)}
        </Text>
      ) : null}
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
