// _Réglages_ on Android (settings.md § Android layout, § States, § Interactions):
// the small top app bar, then _Budget_ (start day, default account: commands
// on the phone, offline as online), _Rappels_ (the notifications lane's
// section, in place), _Synchronisation_ (keys-ux's; sync off, device-safety's
// backup tools), _Sécurité_ (device-safety's app lock), _Mes données_ (the
// two exports, built from the local store, and the line saying the file is
// readable by anyone), the version row in a block of its own, and
// the footer: the server and the last sync. Back goes to Home.
import type { Id, IsoDate } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { router } from "expo-router";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { API_URL } from "@/data/api";
import { EXPORT_MIME_TYPES, type ExportKind } from "@/data/export";
import { pickExportFolder, saveExport } from "@/data/export-device";
import { useLocalStore, useRelaySync } from "@/data/local-store";
import { deviceToday } from "@/data/today";
import { SyncSection } from "@/keys";
import { RemindersSection } from "@/notifications";
import { BackupSection, PlainExportNote, SecuritySection } from "@/safety";
import { VersionRow } from "@/update";
import { AccountSection } from "../account/AccountSection";
import { textStyle } from "../fonts";
import { useStoreData } from "../home/store-data";
import { writes } from "../home/writes";
import { writeErrorMessage } from "../plan/useOnline";
import { settle } from "../settle";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { AccountSelectRow } from "./AccountSelectRow";
import { SETTINGS_COPY as C } from "./copy";
import { exportOutcomeView, runExport } from "./export-flow";
import { prepareLocalExport } from "./local-export";
import { openExportFile } from "./open-export";
import { SettingsBlock, SettingsRow, SettingsSection } from "./SettingsBlock";
import {
  pickedDay,
  StartDayDialog,
  type StartDayForm,
  StartDaySheet,
} from "./StartDaySheet";
import {
  defaultAccountChoices,
  defaultAccountName,
  serverText,
  startDayChoice,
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
  server: string;
  synced: string | null;
  onStartDay: () => void;
  onDefaultAccount: (id: Id) => void;
  onExport: (kind: ExportKind) => void;
  /** The notifications lane's _Rappels_ (a slot, so tests give their own). */
  reminders?: ReactNode;
  /** apk-update's version row (a slot, so tests give their own). */
  version?: ReactNode;
  /** mobile-auth's _Compte Google_ (a slot, so tests give their own). */
  account?: ReactNode;
  /** keys-ux's _Synchronisation_ (a slot, so tests give their own). */
  sync?: ReactNode;
  /** device-safety's backup rows, sync off (a slot). */
  backup?: ReactNode;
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
  server,
  synced,
  onStartDay,
  onDefaultAccount,
  onExport,
  reminders = <RemindersSection />,
  version = <VersionRow />,
  account = <AccountSection />,
  sync = <SyncSection />,
  backup = <BackupSection />,
  security = <SecuritySection />,
  plainNote = <PlainExportNote />,
}: SettingsContentProps) {
  const { colors } = useTheme();
  const footer = [textStyle("bodySmall"), { color: colors.onSurfaceVariant }];
  return (
    <View style={styles.sections}>
      <SettingsSection title={C.budget}>
        {startDay ? (
          <SettingsRow
            testID="settings-start-day"
            label={C.startDay}
            value={startDay.value}
            spoken={startDay.spoken}
            onPress={onStartDay}
          />
        ) : null}
        {defaultAccount ? (
          <AccountSelectRow
            value={defaultAccount.id}
            name={defaultAccount.name}
            choices={defaultAccount.choices}
            onChange={onDefaultAccount}
          />
        ) : null}
      </SettingsSection>
      {reminders}
      {sync}
      {backup}
      {security}
      <View style={styles.data}>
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
        {unsent ? (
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
        ) : null}
      </View>
      {account}
      <View style={styles.footer}>
        <SettingsBlock>
          <View style={styles.version}>{version}</View>
        </SettingsBlock>
        <View style={styles.footerText}>
          <Text style={footer}>{server}</Text>
          {synced ? <Text style={footer}>{synced}</Text> : null}
        </View>
      </View>
    </View>
  );
}

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

/** The start-day sheet, then its dialog; `null` when neither shows. */
type StartDayStage =
  | { step: "sheet"; form: StartDayForm }
  | { step: "ask"; form: StartDayForm }
  | null;

export function SettingsScreen() {
  const { data } = useStoreData();
  const sync = useRelaySync();
  const snackbar = useSnackbar();
  const today: IsoDate = deviceToday();
  const [stage, setStage] = useState<StartDayStage>(null);
  // The sheet's close animation ends in `onClose`: to the dialog, or away.
  const afterSheet = useRef<StartDayStage>(null);
  const exportState = useExport(today);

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

  const write = (work: () => Promise<unknown>) =>
    settle(work(), {
      failed: (e) => snackbar.show({ message: writeErrorMessage(e) }),
    });

  return (
    <Screen title={C.title} onBack={goBack}>
      <ScreenScrollView contentContainerStyle={styles.content}>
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
          exporting={exportState.exporting}
          unsent={exportState.unsent}
          server={serverText(API_URL)}
          synced={sync.lastSyncedAt ? syncedAtText(sync.lastSyncedAt) : null}
          onStartDay={() =>
            row && setStage({ step: "sheet", form: startDayChoice(row.day) })
          }
          onDefaultAccount={(id) =>
            write(() => writes.patchSettings({ defaultAccountId: id }))
          }
          onExport={(kind) => exportState.start(kind)}
        />
      </ScreenScrollView>
      {stage?.step === "sheet" && preview && row ? (
        <StartDaySheet
          form={stage.form}
          dirty={pickedDay(stage.form) !== row.day}
          sentence={preview.sentence}
          onChange={(next) => setStage({ step: "sheet", form: next })}
          onSave={(close) => {
            afterSheet.current = preview.changes
              ? { step: "ask", form: stage.form }
              : null;
            close();
          }}
          onClose={() => {
            setStage(afterSheet.current);
            afterSheet.current = null;
          }}
        />
      ) : null}
      {stage?.step === "ask" && preview ? (
        <StartDayDialog
          body={preview.dialogBody}
          onCancel={() => setStage({ step: "sheet", form: stage.form })}
          onChange={() => {
            const startDay = pickedDay(stage.form);
            setStage(null);
            write(() => writes.setStartDay(startDay));
          }}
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
    if (outcome.kind === "saved") setUnsent(view.unsent);
    if (!view.snackbar) return;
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
});
