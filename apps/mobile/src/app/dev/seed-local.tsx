// Dev builds only: `pocket://dev/seed-local` puts the example world into the
// signed-in phone's local store (ui/home/seed-local.ts), for the emulator's
// checks. Behind the sign-in gate (it registers this phone with the
// session). A release build redirects home and runs nothing.
import { bytesToBase64url, createApiClient } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text } from "react-native";
import { cryptoProvider } from "@/crypto/provider";
import { API_URL } from "@/data/api";
import { getSessionToken } from "@/data/auth";
import { startLocalWithKey } from "@/data/local-store";
import { localController } from "@/data/local-store/device";
import { textStyle } from "@/ui/fonts";
import { seedLocal } from "@/ui/home/seed-local";
import { Screen } from "@/ui/system/Screen";
import { useTheme } from "@/ui/theme";

/** The signed-in session's client (`GET me`, `POST devices`). */
const api = createApiClient({ baseUrl: API_URL, getToken: getSessionToken });

function currentStore() {
  const phase = localController().getPhase();
  return phase.phase === "ready" ? phase.store : null;
}

function SeedLocal() {
  const { colors } = useTheme();
  const [line, setLine] = useState("POCKET_SEED running");
  useEffect(() => {
    seedLocal({
      dev: __DEV__,
      current: currentStore,
      me: () => api.me(),
      register: (publicKey) =>
        api.devicesRegister({
          body: { platform: "android", label: "Dev", publicKey },
        }),
      publicKey: async () =>
        bytesToBase64url((await cryptoProvider().x25519.generate()).publicKey),
      randomKey: () => cryptoProvider().randomBytes(32),
      start: startLocalWithKey,
    }).then(
      (r) => setLine(`POCKET_SEED ${r.kind} transactions=${r.transactions}`),
      (e: unknown) =>
        setLine(`POCKET_SEED failed ${e instanceof Error ? e.message : e}`),
    );
  }, []);
  return (
    <Screen title="Seed">
      <Text
        testID="seed-local"
        style={[
          textStyle("bodyMedium"),
          styles.line,
          { color: colors.onSurface },
        ]}
      >
        {line}
      </Text>
    </Screen>
  );
}

export default function SeedLocalRoute() {
  if (!__DEV__) return <Redirect href="/" />;
  return <SeedLocal />;
}

const styles = StyleSheet.create({ line: { padding: space[4] } });
