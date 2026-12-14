// Dev builds only: `pocket://dev/pair?payload=pocket:pair:v1:…` (pairing.md;
// `?code=` too) approves a pairing code as if the camera had read it
// (local-first plan, Task KX2), so the E2E and the emulator pair without a
// camera; logged as `POCKET_DEVPAIR ok`. Loaded only in a dev build
// (dev/pages.ts): a release bundle doesn't hold it. A developer page, never
// shipped, so its few words aren't in 09-content.
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Text } from "react-native";
import { textStyle } from "@/ui/fonts";
import { Screen } from "@/ui/system/Screen";
import { useTheme } from "@/ui/theme";
import { devPairCode } from "../dev-door";
import { approveCode } from "../services";

export function DevPairScreen() {
  const params = useLocalSearchParams<{ payload?: string; code?: string }>();
  const qr = devPairCode(__DEV__, params);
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
        setLine(`Échec : ${name}`);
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
