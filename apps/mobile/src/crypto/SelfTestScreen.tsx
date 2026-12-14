// Dev builds only: runs the crypto vectors (packages/shared/src/crypto/
// vectors.ts) on this phone's provider, QuickCrypto's WebCrypto, and shows
// OK or the first mismatch; logged as `POCKET_SELFTEST ok` (local-first Task
// C3). Open it with `pocket://dev/crypto-selftest`. Loaded only in a dev
// build (dev/pages.ts): a release bundle doesn't hold it. A developer page,
// never shipped, so its few words aren't in 09-content.
import { NBSP } from "@pocket/shared";
import {
  runCryptoSelfTest,
  type SelfTestResult,
} from "@pocket/shared/crypto/selftest";
import { space } from "@pocket/tokens";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "@/ui/fonts";
import { Screen } from "@/ui/system/Screen";
import { useTheme } from "@/ui/theme";
import { cryptoProvider, textDecoder } from "./provider";
import { selfTestLine } from "./selftest";

export function SelfTestScreen() {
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
