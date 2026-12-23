// _Pocket passe en mode chiffré_ (sign-in.md § The owner's migration; copy
// deck: no choice screen, sync on): the three steps, each ticked once done,
// the check's note, then _Continuer_ to the 12 words without _Plus tard_.
// A failed check says nothing changed and offers _Réessayer_ (from step
// one); a step that can't run (offline) says _Disponible en ligne_ and
// offers it too. The shared `migrateFromLegacy` resumes where a kill left.
// An account that isn't the legacy data's owner (the export refused) goes
// on to the first run; a Pocket that already has its key (another device
// made it) is joined by pairing.
import {
  KEYS_COPY as C,
  type MigrationHero,
  type MigrationStep,
  migrationPassed,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "@/ui/fonts";
import { Button } from "@/ui/system/Button";
import { CrossFade } from "@/ui/system/CrossFade";
import { Icon } from "@/ui/system/Icon";
import { useTheme } from "@/ui/theme";
import { NotLegacyOwnerError, PocketHasKeyError } from "../migration-key";
import { Note, Page } from "../parts";
import { runOwnerMigration, skipOwnerMigration } from "../services";

/** The screen's three lines over the machine's six steps. */
const LINE_OF: Record<MigrationStep, number> = {
  flushQueue: 0,
  fetchExport: 1,
  import: 1,
  check: 2,
  makeKey: 3,
  upload: 3,
};

type State =
  | { kind: "running"; line: number }
  | { kind: "done"; hero: MigrationHero | null }
  | { kind: "checkFailed" }
  | { kind: "offline"; line: number };

export function MigrationScreen() {
  const { colors } = useTheme();
  const [state, setState] = useState<State>({ kind: "running", line: 0 });
  const [hero, setHero] = useState<MigrationHero | null>(null);
  const line = useRef(0);

  const run = useCallback(() => {
    setState({ kind: "running", line: line.current });
    runOwnerMigration({
      onStep: (step) => {
        line.current = LINE_OF[step];
        setState({ kind: "running", line: line.current });
      },
      onChecked: setHero,
    }).then(
      (result) =>
        setState(
          result.status === "done"
            ? { kind: "done", hero: result.hero }
            : { kind: "checkFailed" },
        ),
      (error: unknown) => {
        // Not the legacy data's owner (the export refused): nothing of it
        // is this account's. Any other refusal is retried, never read so.
        if (error instanceof NotLegacyOwnerError) {
          void skipOwnerMigration().then(() => router.replace("/first-run"));
          return;
        }
        // The Pocket has its key already: never a second one, this phone pairs.
        if (error instanceof PocketHasKeyError) {
          void skipOwnerMigration().then(() => router.replace("/pair"));
          return;
        }
        setState({ kind: "offline", line: line.current });
      },
    );
  }, []);
  useEffect(run, [run]);

  const done =
    state.kind === "done" ? 3 : state.kind === "checkFailed" ? 0 : state.line;
  const shown = state.kind === "done" ? state.hero : hero;
  return (
    <Page
      heading={C.migrateTitle}
      focusHeading
      footer={
        state.kind === "done" ? (
          <Button
            variant="primary"
            label={C.continue}
            onPress={() => router.replace("/phrase?first=1")}
            fullWidth
          />
        ) : state.kind === "running" ? null : (
          <Button variant="primary" label={C.retry} onPress={run} fullWidth />
        )
      }
    >
      <View style={styles.steps} accessibilityRole="list">
        {C.migrateSteps.map((label, i) => (
          <View key={label} style={styles.step}>
            <CrossFade value={i < done ? "check" : "pending"} quiet>
              <Icon
                name={i < done ? "check" : "pending"}
                color={i < done ? colors.primary : colors.onSurfaceVariant}
              />
            </CrossFade>
            <Text style={[textStyle("bodyLarge"), { color: colors.onSurface }]}>
              {label}
            </Text>
          </View>
        ))}
      </View>
      <Note
        text={
          shown && state.kind !== "checkFailed"
            ? migrationPassed(shown.forecast, shown.until)
            : null
        }
      />
      <Note text={state.kind === "checkFailed" ? C.migrateFailed : null} />
      <Note text={state.kind === "offline" ? C.online : null} small />
    </Page>
  );
}

const styles = StyleSheet.create({
  steps: { gap: space[3] },
  step: { flexDirection: "row", alignItems: "center", gap: space[3] },
});
