// Turning sync off from the phone (sync.md § Turning sync off): step 1 the
// phone that keeps the budget, step 2 the backup file first (checked by
// default), step 3 the confirmation (a native dialog over step 2). This
// phone the home: the server copy goes once its changes are sent and it is
// caught up. Another phone: the server copy goes, and this phone's recent
// changes stay here as unsent (flows.ts, `turnSyncOff`).
import { type MeResponse, seenMeta } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { deviceToday } from "@/data/today";
import { Page, Para } from "@/keys/parts";
import { phraseHref } from "@/keys/phrase-return";
import { phoneLabel } from "@/keys/services";
import { NeedWordsError } from "@/safety/backup-save";
import { SetupProgress } from "@/ui/setup/SetupProgress";
import { Button } from "@/ui/system/Button";
import { Checkbox } from "@/ui/system/Checkbox";
import { ConfirmDialog } from "@/ui/system/ConfirmDialog";
import { RadioGroup } from "@/ui/system/RadioGroup";
import { Reveal } from "@/ui/system/Reveal";
import { useSnackbar } from "@/ui/system/snackbar";
import { appNav } from "./app-nav";
import {
  backupHelp,
  SYNC_MODE_COPY as C,
  homeNotCaughtUp,
  homeStopped,
  mustBeOnline,
  stepLabel,
} from "./copy";
import { phoneReady, stepOnePhones } from "./mode";
import { leaveTurnOff } from "./nav";
import { loadMe, saveBackupNow, turnOffWith } from "./services";

function useMe(): MeResponse | null {
  const [me, setMe] = useState<MeResponse | null>(null);
  useEffect(() => {
    let live = true;
    loadMe().then(
      (m) => {
        if (live) setMe(m);
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, []);
  return me;
}

export function TurnOffScreen() {
  const { step, home } = useLocalSearchParams<{
    step: string;
    home?: string;
  }>();
  return step === "2" && home ? <StepTwo home={home} /> : <StepOne />;
}

function Progress({ step }: { step: number }) {
  return (
    <SetupProgress
      label={stepLabel(step)}
      current={step}
      total={3}
      skipped={[]}
      // The bar's title doesn't carry the step: the progress says it.
      spoken
    />
  );
}

function StepOne() {
  const me = useMe();
  const [picked, setChosen] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // This phone first and preselected (_Cet appareil_), until another is picked.
  const step = me
    ? stepOnePhones(me)
    : { phones: [], behind: [], chosen: null };
  const phones = step.phones;
  const chosen = picked ?? step.chosen;
  const today = deviceToday();
  const go = () => {
    const phone = phones.find((p) => p.id === chosen);
    if (!me || !phone) return;
    if (phone.id !== me.deviceId && !phoneReady(phone, Date.now())) {
      setNote(mustBeOnline(phone.label));
      return;
    }
    router.push(`/sync/off/2?home=${phone.id}` as never);
  };
  return (
    <Page
      title={C.step1Title}
      onBack={() => router.back()}
      footer={
        <Button
          variant="primary"
          fullWidth
          label={C.continue}
          disabled={chosen === null}
          onPress={go}
        />
      }
    >
      <Progress step={1} />
      <RadioGroup
        legend={C.step1Title}
        legendHidden
        options={phones.map((d) => {
          // Listed, not choosable, until Pocket opens on it (sync.md step 1).
          const behind = step.behind.includes(d.id);
          return {
            value: d.id,
            label: d.label,
            description:
              d.id === me?.deviceId
                ? C.thisDevice
                : behind
                  ? C.notCaughtUpMeta
                  : seenMeta(d.lastSeenAt, today).text,
            disabled: behind,
          };
        })}
        value={chosen}
        onChange={(v) => {
          setChosen(v);
          setNote(null);
        }}
      />
      <Reveal open={note !== null} gap={space[4]}>
        <Para live>{note}</Para>
      </Reveal>
    </Page>
  );
}

function StepTwo({ home }: { home: string }) {
  const me = useMe();
  const snackbar = useSnackbar();
  const [backup, setBackup] = useState(true);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const phone = me?.devices.find((d) => d.id === home) ?? null;
  const label = phone?.label ?? "";

  const next = async () => {
    setNote(null);
    if (!backup) {
      setAsking(true);
      return;
    }
    const saving = saveBackupNow();
    if (saving === null) {
      // No backup bound (startup.ts binds it).
      setNote(C.backupFailed);
      return;
    }
    setBusy(true);
    try {
      if (!(await saving)) return;
      snackbar.show({ message: C.backupSaved });
      setAsking(true);
    } catch (error) {
      if (!(error instanceof NeedWordsError)) {
        setNote(C.backupFailed);
        return;
      }
      // The words first, as _Sauvegarder maintenant_ asks; noted, back here,
      // where _Continuer_ saves and then asks.
      snackbar.show({ message: C.wordsFirst });
      if (error.kept) router.push(phraseHref("back"));
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setAsking(false);
    setBusy(true);
    try {
      const result = await turnOffWith(home as never);
      if (result === "notCaughtUp") {
        setNote(mustBeOnline(phoneLabel()));
        return;
      }
      if (result === "homeNotCaughtUp") {
        setNote(homeNotCaughtUp(label));
        return;
      }
      if (result === "homeStopped") {
        setNote(homeStopped(label));
        return;
      }
      snackbar.show({ message: C.turnedOff });
      leaveTurnOff(appNav, { home: home === me?.deviceId });
    } catch {
      setNote(C.failed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      title={C.step2Title}
      onBack={() => router.back()}
      footer={
        <Button
          variant="primary"
          fullWidth
          label={C.continue}
          loading={busy}
          disabled={me === null}
          onPress={() => void next()}
        />
      }
    >
      <Progress step={2} />
      <Checkbox
        label={C.step2Checkbox}
        checked={backup}
        onChange={setBackup}
        supportingText={backup ? backupHelp(label) : undefined}
      />
      <Reveal open={!backup} gap={space[4]}>
        <Para>{C.step2Unchecked}</Para>
      </Reveal>
      <Reveal open={note !== null} gap={space[4]}>
        <Para live>{note}</Para>
      </Reveal>
      {asking ? (
        <ConfirmDialog
          title={C.step3Title}
          body={C.step3Body}
          confirm={C.turnOff}
          cancel={C.cancel}
          destructive
          onConfirm={() => void turnOff()}
          onClose={() => setAsking(false)}
        />
      ) : null}
    </Page>
  );
}
