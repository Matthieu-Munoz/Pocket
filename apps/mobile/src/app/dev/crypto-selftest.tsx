// Dev builds only: runs the crypto vectors (packages/shared/src/crypto/
// vectors.ts) on this phone's provider, QuickCrypto's WebCrypto, and shows
// OK or the first mismatch; logged as `POCKET_SELFTEST ok` (local-first Task
// C3). Open it with `pocket://dev/crypto-selftest`. A release build has no
// such screen: it redirects home and runs nothing (a developer page, never
// shipped, so its few words aren't in 09-content).
import { NBSP, runCryptoSelfTest, type SelfTestResult } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { cryptoProvider, textDecoder } from "@/crypto/provider";
import { selfTestLine } from "@/crypto/selftest";
import { textStyle } from "@/ui/fonts";
import { Screen } from "@/ui/system/Screen";
import { useTheme } from "@/ui/theme";

export default function CryptoSelfTest() {
  if (!__DEV__) return <Redirect href="/" />;
  return <SelfTest />;
}

function SelfTest() {
  const { colors } = useTheme();
  const [result, setResult] = useState<SelfTestResult | null>(null);

  useEffect(() => {
    let live = true;
    runCryptoSelfTest(cryptoProvider()).then((r) => {
      console.log(`POCKET_SELFTEST textDecoder ${textDecoder}`);
      console.log(selfTestLine(r));
      if (live) setResult(r);
    });
    return () => {
      live = false;
    };
  }, []);

  const headline =
    result === null ? "…" : result.ok ? "OK" : `Échec${NBSP}: ${result.first}`;
  const detail =
    result === null
      ? null
      : `${result.passed}/${result.checks.length} · TextDecoder ${textDecoder}`;
  const color = { color: colors.onSurface };
  return (
    <Screen title="Crypto">
      <View style={styles.page}>
        <Text style={[textStyle("headlineMedium"), color]}>{headline}</Text>
        {detail ? (
          <Text style={[textStyle("bodyLarge"), color]}>{detail}</Text>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { padding: space[4], gap: space[2] },
});
