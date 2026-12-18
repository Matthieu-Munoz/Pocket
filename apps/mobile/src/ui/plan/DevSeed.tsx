// The dev seed's page (`pocket://dev/seed-local`, development builds only):
// runs the seed once, logs `POCKET_SEED …` for adb and shows it, then opens
// Plan. A developer page, never in a published build, so its few words
// aren't in 09-content (as the store bench's).
import { newId } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text } from "react-native";
import { startLocalWithKey } from "@/data/local-store";
import { localController } from "@/data/local-store/device";
import { textStyle } from "../fonts";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useTheme } from "../theme";
import { seedExampleWorld } from "./dev-seed";

export function DevSeed() {
  const { colors } = useTheme();
  const [line, setLine] = useState("POCKET_SEED …");
  const params = useLocalSearchParams<{ empty?: string; stress?: string }>();
  const empty = params.empty === "1";
  const stress = params.stress === "1";
  useEffect(() => {
    seedExampleWorld(
      {
        open: () => localController().open(),
        start: (entry) => startLocalWithKey(entry),
        newId,
        randomBytes: (n) =>
          globalThis.crypto.getRandomValues(new Uint8Array(n)),
      },
      { empty, stress },
    ).then(
      (result) => {
        const text = result.ok
          ? `POCKET_SEED ok ${result.records}`
          : `POCKET_SEED refused ${result.reason}`;
        console.log(text);
        setLine(text);
        if (result.ok) router.replace(empty ? "/" : "/plan");
      },
      (error: unknown) => {
        const text = `POCKET_SEED failed ${String(error)}`;
        console.log(text);
        setLine(text);
      },
    );
  }, [empty, stress]);
  return (
    <Screen title="Seed">
      <ScreenScrollView contentContainerStyle={styles.page}>
        <Text style={[textStyle("bodyMedium"), { color: colors.onSurface }]}>
          {line}
        </Text>
      </ScreenScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({ page: { padding: space[4] } });
