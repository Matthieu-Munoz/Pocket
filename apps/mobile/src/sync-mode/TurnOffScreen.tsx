// Turning sync off from the phone (sync.md § Turning sync off): step 1 the
// phone that keeps the budget, step 2 the backup file first (checked by
// default), step 3 the confirmation (a native dialog over step 2). This
// phone the home: the server copy goes once its changes are sent and it is
// caught up. Another phone: the server copy goes, and this phone's recent
// changes stay here as unsent (flows.ts, `turnSyncOff`).
import { type MeResponse, quarantineLine, seenMeta } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { deviceToday } from "@/data/today";
import { keysErrorNote } from "@/keys/error-note";
import { useLeftAside } from "@/keys/left-aside";
import { Page, Para } from "@/keys/parts";
import { phraseHref, wordsHref } from "@/keys/phrase-return";
import { phoneLabel } from "@/keys/services";
import { NeedWordsError } from "@/safety/backup-save";
import { SetupProgress } from "@/ui/setup/SetupProgress";
import { Button } from "@/ui/system/Button";
import { Checkbox } from "@/ui/system/Checkbox";
import { ConfirmDialog } from "@/ui/system/ConfirmDialog";
import { FormError } from "@/ui/system/FormError";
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

/** The Pocket's devices; what stopped them from being read, and another try. */
function useMe() {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [reading, setReading] = useState(true);
  const live = useRef(true);
  const read = useCallback(() => {
    setReading(true);
    loadMe()
      .then(
        (m) => {
          if (!live.current) return;
          setMe(m);
          setFailure(null);
        },
        (error: unknown) => {
          if (live.current) setFailure(keysErrorNote(error));
        },
      )
      .finally(() => {
        if (live.current) setReading(false);
      });
  }, []);
  useEffect(() => {
    live.current = true;
    read();
    return () => {
      live.current = false;
    };
  }, [read]);
  return { me, failure, reading, read };
}

/** The devices couldn't be read: nothing to go on with until they are. */
function ReadFailure({
  devices,
}: {
  devices: Pick<ReturnType<typeof useMe>, "failure" | "reading" | "read">;
}) {
  return (
    <FormError
      message={devices.failure}
      onRetry={devices.read}
      retrying={devices.reading}
      gap={space[4]}
    />
  );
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
  const devices = useMe();
  const { me } = devices;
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
      <ReadFailure devices={devices} />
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
  const devices = useMe();
  const { me } = devices;
  const snackbar = useSnackbar();
  const [backup, setBackup] = useState(true);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // Never sent, they stay on this phone and in no backup.
  const aside = useLeftAside();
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
      if (error.kept) {
        snackbar.show({ message: C.wordsFirst });
        router.push(phraseHref("back"));
      } else router.push(wordsHref("back"));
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
      <ReadFailure devices={devices} />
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
          body={[C.step3Body, ...(aside > 0 ? [quarantineLine(aside)] : [])]}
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
