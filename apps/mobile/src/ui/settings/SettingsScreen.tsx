// _Réglages_ on Android (settings.md § Android layout, § States, § Interactions):
// the small top app bar, then _Budget_ (start day, default account: commands
// on the phone, offline as online), _Rappels_ (the notifications lane's
// section, in place), _Synchronisation_ (keys-ux's; sync off, device-safety's
// backup tools), _Sécurité_ (device-safety's app lock), _Mes données_ (the
// two exports, built from the local store, and the line saying the file is
// readable by anyone), _Découvrir Pocket_ and the version row, each in a
// block of its own, and
// the footer: _Confidentialité_, then the last sync. Back goes to Home.
// The sections arrive one after the other once the store is open; what the
// first sync still has to bring keeps its room, so nothing below it moves.
import {
  DISCOVER_COPY,
  FIRST_MONTH_COPY,
  type Id,
  type IsoDate,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { router } from "expo-router";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { API_URL } from "@/data/api";
import { EXPORT_MIME_TYPES, type ExportKind } from "@/data/export";
import { pickExportFolder, saveExport } from "@/data/export-device";
import { useLocalStore, useRelaySync } from "@/data/local-store";
import { deviceToday } from "@/data/today";
import { SyncSection } from "@/keys";
import { RemindersSection } from "@/notifications";
import { PlainExportNote, SecuritySection } from "@/safety";
import { VersionRow } from "@/update";
import { AccountSection, useAccountQuestion } from "../account/AccountSection";
import { ACCOUNT_COPY } from "../account/copy";
import { keepTried } from "../discover/tried";
import { textStyle } from "../fonts";
import { useRestartOffer } from "../home/restart-offer";
import { useStoreData } from "../home/store-data";
import { writes } from "../home/writes";
import { writeErrorMessage } from "../plan/useOnline";
import { settle } from "../settle";
import { Arrival, Arrive } from "../system/Arrive";
import { Button } from "../system/Button";
import { CrossFade } from "../system/CrossFade";
import { haptic } from "../system/haptics";
import { Reveal } from "../system/Reveal";
import { RowMotion } from "../system/RowMotion";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { AccountSelectRow } from "./AccountSelectRow";
import { SETTINGS_COPY as C } from "./copy";
import { exportOutcomeView, runExport } from "./export-flow";
import { prepareLocalExport } from "./local-export";
import { openExportFile } from "./open-export";
import { SettingsBlock, SettingsRow, SettingsSection } from "./SettingsBlock";
import { pickedDay, StartDayDialog, StartDaySheet } from "./StartDaySheet";
import {
  defaultAccountChoices,
  defaultAccountName,
  type StartDayEvent,
  type StartDayStage,
  startDayFlow,
  startDayPreview,
  startDayRow,
  syncedAtText,
} from "./settings-model";

/** _Préparation de l’export…_ shows once an export has run this long (patterns § Export). */
export const EXPORT_SLOW_MS = 2000;

const EXPORT_ROWS: readonly { kind: ExportKind; label: string }[] = [
  { kind: "zip", label: C.exportCsv },
  { kind: "json", label: C.exportJson },
];

export type SettingsContentProps = {
  startDay: { value: string; spoken: string } | null;
  defaultAccount: {
    id: Id | null;
    name: string;
    choices: readonly { value: Id; label: string }[];
  } | null;
  /** The export running, and whether it has run past 2 s. */
  exporting: { kind: ExportKind; slow: boolean } | null;
  /** The note after an export that left operations out. */
  unsent: string | null;
  synced: string | null;
  /** _Possible jusqu’au 4 janvier_; null once the month can't restart. */
  restart: { until: string } | null;
  onRestart: () => void;
  onStartDay: () => void;
  onDefaultAccount: (id: Id) => void;
  onExport: (kind: ExportKind) => void;
  /** _Découvrir Pocket_: the tour again, and every feature. */
  onDiscover: () => void;
  /** The notifications lane's _Rappels_ (a slot, so tests give their own). */
  reminders?: ReactNode;
  /** apk-update's version row (a slot, so tests give their own). */
  version?: ReactNode;
  /** mobile-auth's _Compte Google_, whose question the screen holds (a slot). */
  account?: ReactNode;
  /** keys-ux's _Synchronisation_ (a slot, so tests give their own). */
  sync?: ReactNode;
  /** device-safety's _Sécurité_ (a slot). */
  security?: ReactNode;
  /** device-safety's line under the exports (a slot). */
  plainNote?: ReactNode;
};

/** The screen's body, from what it shows (no data, no device). */
export function SettingsContent({
  startDay,
  defaultAccount,
  exporting,
  unsent,
  synced,
  restart,
  onRestart,
  onStartDay,
  onDefaultAccount,
  onExport,
  onDiscover,
  reminders = <RemindersSection />,
  version = <VersionRow />,
  account,
  sync = <SyncSection />,
  security = <SecuritySection />,
  plainNote = <PlainExportNote />,
}: SettingsContentProps) {
  const { colors } = useTheme();
  const footer = [textStyle("bodySmall"), { color: colors.onSurfaceVariant }];
  // The store is open and the first sync hasn't brought the budget yet.
  const waiting = startDay === null && defaultAccount !== null;
  return (
    <View style={styles.sections}>
      <Arrive index={0}>
        <SettingsSection title={C.budget}>
          {startDay || waiting ? (
            <SettingsRow
              key="start-day"
              testID="settings-start-day"
              label={C.startDay}
              value={startDay?.value}
              waiting={waiting}
              spoken={startDay?.spoken}
              onPress={onStartDay}
            />
          ) : null}
          {restart ? (
            <SettingsRow
              key="restart"
              testID="settings-restart"
              label={FIRST_MONTH_COPY.settingsTitle}
              value={restart.until}
              onPress={onRestart}
            />
          ) : null}
          {defaultAccount ? (
            <AccountSelectRow
              key="default-account"
              waiting={waiting}
              value={defaultAccount.id}
              name={defaultAccount.name}
              choices={defaultAccount.choices}
              onChange={onDefaultAccount}
            />
          ) : null}
        </SettingsSection>
      </Arrive>
      {/* Shown or not is these two's own to say, so their `Arrive` too: an
          empty one here would take the sections' gap. */}
      {reminders}
      <Arrive index={2}>{sync}</Arrive>
      <Arrive index={3}>{security}</Arrive>
      <Arrive index={4} style={styles.data}>
        <SettingsSection title={C.data}>
          {EXPORT_ROWS.map((row) => {
            const running = exporting?.kind === row.kind;
            return (
              <SettingsRow
                key={row.kind}
                testID={`settings-export-${row.kind}`}
                label={row.label}
                icon="download"
                busy={running}
                note={running && exporting?.slow ? C.preparing : null}
                // One export at a time; the other rows stay usable.
                onPress={() => (exporting ? undefined : onExport(row.kind))}
              />
            );
          })}
        </SettingsSection>
        {plainNote}
        <Reveal open={unsent !== null} gap={styles.data.gap}>
          <CrossFade quiet value={unsent ?? ""}>
            <Text
              accessibilityLiveRegion="polite"
              style={[
                textStyle("bodyMedium"),
                styles.note,
                { color: colors.onSurfaceVariant },
              ]}
            >
              {unsent}
            </Text>
          </CrossFade>
        </Reveal>
      </Arrive>
      {account}
      <Arrive index={6}>
        <SettingsBlock>
          <SettingsRow
            label={DISCOVER_COPY.title}
            value={DISCOVER_COPY.rowDetail}
            onPress={onDiscover}
            testID="settings-discover"
          />
        </SettingsBlock>
      </Arrive>
      <Arrive index={7} style={styles.footer}>
        <SettingsBlock>
          <View style={styles.version}>{version}</View>
        </SettingsBlock>
        <View style={styles.footerText}>
          {/* The sign-in screen's words and page. */}
          <Button
            variant="text"
            flush="start"
            label={ACCOUNT_COPY.privacy}
            style={styles.privacy}
            onPress={() => void Linking.openURL(`${API_URL}/confidentialite`)}
          />
          {/* A sync brings it: it only fades (M4). */}
          <RowMotion scope="synced" own={false} gap={styles.footerText.gap}>
            {synced !== null ? (
              <CrossFade key="synced" quiet value={synced}>
                <Text style={footer}>{synced}</Text>
              </CrossFade>
            ) : null}
          </RowMotion>
        </View>
      </Arrive>
    </View>
  );
}

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

export function SettingsScreen() {
  const { data, loading } = useStoreData();
  const sync = useRelaySync();
  const snackbar = useSnackbar();
  const today: IsoDate = deviceToday();
  const { settings: restart } = useRestartOffer(today);
  const [stage, setStage] = useState<StartDayStage>(null);
  const stageRef = useRef<StartDayStage>(null);
  const exportState = useExport(today);
  const question = useAccountQuestion();

  const rules = data?.rules ?? [];
  const row = useMemo(
    () => (rules.length > 0 ? startDayRow(rules, today) : null),
    [rules, today],
  );
  const accounts = data?.accounts ?? [];
  const defaultId = data?.settings.defaultAccountId ?? null;
  const form = stage?.form ?? null;
  const preview =
    form && rules.length > 0
      ? startDayPreview(rules, today, pickedDay(form))
      : null;

  const write = (work: () => Promise<unknown>, done?: () => void) =>
    settle(work(), {
      done,
      failed: (e) => {
        haptic("reject");
        snackbar.show({ message: writeErrorMessage(e) });
      },
    });
  // The start-day change's steps (`startDayFlow`, tested there); the
  // sheet's close animation ends in `closed`: to the dialog, or away.
  // Read through a ref: the sheet's close callback was taken before the
  // save's render.
  const send = (event: StartDayEvent) => {
    const next = startDayFlow(stageRef.current, event);
    stageRef.current = next.stage;
    setStage(next.stage);
    const day = next.save;
    // Asked in its dialog: felt once it is done.
    if (day !== undefined)
      write(
        () => writes.setStartDay(day),
        () => haptic("confirm"),
      );
  };

  return (
    <Screen title={C.title} onBack={goBack}>
      <ScreenScrollView contentContainerStyle={styles.content}>
        <Arrival ready={!loading}>
          {loading ? null : (
            <SettingsContent
              startDay={row}
              defaultAccount={
                data
                  ? {
                      id: defaultId,
                      name: defaultAccountName(accounts, defaultId),
                      choices: defaultAccountChoices(accounts),
                    }
                  : null
              }
              restart={
                restart
                  ? { until: FIRST_MONTH_COPY.settingsUntil(restart.until) }
                  : null
              }
              onRestart={() => router.push("/setup/already")}
              exporting={exportState.exporting}
              unsent={exportState.unsent}
              synced={
                sync.lastSyncedAt ? syncedAtText(sync.lastSyncedAt) : null
              }
              onStartDay={() => row && send({ type: "open", day: row.day })}
              onDefaultAccount={(id) =>
                write(() => writes.patchSettings({ defaultAccountId: id }))
              }
              onExport={(kind) => exportState.start(kind)}
              onDiscover={() => router.navigate("/decouvrir")}
              account={<AccountSection question={question} />}
            />
          )}
        </Arrival>
      </ScreenScrollView>
      {(stage?.step === "sheet" || stage?.step === "closing") &&
      preview &&
      row ? (
        <StartDaySheet
          form={stage.form}
          dirty={stage.step === "sheet" && pickedDay(stage.form) !== row.day}
          sentence={preview.sentence}
          onChange={(next) => send({ type: "pick", form: next })}
          onSave={(close) => {
            send({ type: "save", changes: preview.changes });
            close();
          }}
          onClose={() => send({ type: "closed" })}
        />
      ) : null}
      {stage?.step === "ask" && preview ? (
        <StartDayDialog
          body={preview.dialogBody}
          onCancel={() => send({ type: "cancel" })}
          onChange={() => send({ type: "confirm" })}
        />
      ) : null}
    </Screen>
  );
}

/** One export at a time: the row's progress, _Préparation de l’export…_ after 2 s, then the snackbar. */
function useExport(today: IsoDate) {
  const snackbar = useSnackbar();
  const store = useLocalStore();
  const [running, setRunning] = useState<ExportKind | null>(null);
  const [slow, setSlow] = useState(false);
  const [unsent, setUnsent] = useState<string | null>(null);
  useEffect(() => {
    if (!running) return;
    setSlow(false);
    const t = setTimeout(() => setSlow(true), EXPORT_SLOW_MS);
    return () => clearTimeout(t);
  }, [running]);
  const start = async (kind: ExportKind): Promise<void> => {
    setRunning(kind);
    const outcome = await runExport(
      {
        // The file from the local store: offline too, nothing left out.
        prepare: async (k) => {
          if (!store) throw new Error("the local store isn't open");
          return prepareLocalExport(
            store.state,
            k,
            today,
            new Date().toISOString(),
          );
        },
        pick: pickExportFolder,
        save: saveExport,
      },
      kind,
    );
    setRunning(null);
    const view = exportOutcomeView(outcome);
    if (outcome.kind === "saved") {
      keepTried("export");
      setUnsent(view.unsent);
    }
    if (!view.snackbar) return;
    if (outcome.kind === "failed") haptic("reject");
    const { message, action } = view.snackbar;
    snackbar.show({
      message,
      action:
        action === "open" && outcome.kind === "saved"
          ? {
              label: C.open,
              onPress: () =>
                void openExportFile(
                  outcome.saved.uri,
                  outcome.mimeType || EXPORT_MIME_TYPES[kind],
                ),
            }
          : action === "retry"
            ? { label: C.retry, onPress: () => void start(kind) }
            : undefined,
    });
  };
  return {
    exporting: running ? { kind: running, slow } : null,
    unsent,
    start: (kind: ExportKind) => void start(kind),
  };
}

const styles = StyleSheet.create({
  content: { paddingTop: space[2], paddingBottom: space[8] },
  sections: { gap: space[6] },
  data: { gap: space[2] },
  note: { paddingHorizontal: space[4] },
  footer: { gap: space[3] },
  version: { paddingHorizontal: space[4], paddingVertical: space[3] },
  footerText: { paddingHorizontal: space[4], gap: space[1] },
  privacy: { alignSelf: "flex-start" },
});
