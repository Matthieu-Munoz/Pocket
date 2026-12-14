// Dev builds only: `pocket://dev/pair?code=pocket:pair:v1:…` approves a
// pairing code as if the camera had read it (local-first plan, Task KX2), so
// the E2E and the emulator pair without a camera; logged as
// `POCKET_DEVPAIR ok`. A release build has no such screen: it redirects
// home and approves nothing (a developer page, never shipped, so its few
// words aren't in 09-content).
import { Redirect, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Text } from "react-native";
import { devPairCode } from "@/keys/dev-door";
import { approveCode } from "@/keys/services";
import { textStyle } from "@/ui/fonts";
import { Screen } from "@/ui/system/Screen";
import { useTheme } from "@/ui/theme";

export default function DevPair() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const qr = devPairCode(__DEV__, code);
  if (!__DEV__) return <Redirect href="/" />;
  return <Approve qr={qr} />;
}

function Approve({ qr }: { qr: string | null }) {
  const { colors } = useTheme();
  const [line, setLine] = useState("…");
  useEffect(() => {
    if (!qr) {
      setLine("Pas de code");
      return;
    }
    approveCode(qr).then(
      () => {
        console.log("POCKET_DEVPAIR ok");
        setLine("OK");
      },
      (error: unknown) => {
        const name = error instanceof Error ? error.name : "Error";
        console.log(`POCKET_DEVPAIR failed ${name}`);
        setLine(`Échec : ${name}`);
      },
    );
  }, [qr]);
  return (
    <Screen title="Pairing">
      <Text style={[textStyle("headlineMedium"), { color: colors.onSurface }]}>
        {line}
      </Text>
    </Screen>
  );
}
