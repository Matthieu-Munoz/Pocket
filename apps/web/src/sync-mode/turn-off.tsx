"use client";
// _Synchroniser mes appareils_ on the web (docs/design/screens/sync.md § The
// section in Réglages, § Turning sync off; design §8.3). The web is always
// on, so its switch only turns sync off: one dialog, three steps in place,
// led by the setup's progress.
//
// 1. _Quel appareil garde ton budget ?_: the Pocket's Android phones (a
//    browser can't be the only copy), nothing preselected; _Continuer_
//    checks the chosen phone was seen within the server's hour, or says
//    _Pixel 6 doit être en ligne et à jour…_ and stays.
// 2. _Sauvegarde chiffrée_: the backup checked by default; _Continuer_
//    downloads it first (backup.ts). Unchecking is the deliberate tap.
// 3. _Désactiver la synchronisation ?_: this browser's outbox is sent
//    first (nothing of it may stay behind), then `POST pocket/sync-mode
//    {local, phone}`; the server deletes its copy. The gate then reads the
//    mode again and shows the data-home screen.
import {
  base64urlToBytes,
  type Device,
  type Id,
  seenMeta,
  webCryptoProvider,
} from "@pocket/shared";
import { useEffect, useRef, useState } from "react";
import { api, apiErrorMessage } from "@/lib/api";
import { KeyStore, useStore } from "@/local";
import { useToday } from "@/local/react";
import { SetupProgress } from "@/ui/plan/setup-progress";
import { useOnline } from "@/ui/pocket/use-online";
import { saveFile } from "@/ui/settings/export-run";
import { Button } from "@/ui/system/button";
import { Checkbox } from "@/ui/system/checkbox";
import { Dialog } from "@/ui/system/dialog";
import { Icon } from "@/ui/system/icon";
import { RadioGroup } from "@/ui/system/radio-group";
import { useSnackbar } from "@/ui/system/snackbar";
import { Switch } from "@/ui/system/switch";
import { allRecords, sealBackup } from "./backup";
import { useSyncMode } from "./gate";
import {
  backupFileName,
  backupHelp,
  SYNC_MODE_COPY as C,
  homePhones,
  mustBeOnline,
  phoneReady,
} from "./logic";

const provider = webCryptoProvider(globalThis.crypto);

/** How long step 3 waits for this browser's outbox to reach the relay. */
const SEND_FIRST_MS = 15_000;

/** The switch row: on, with the sync's meta under it; a tap opens the dialog. */
export function SyncSwitch({ meta }: { meta: string }) {
  const online = useOnline();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Switch
        label={C.switchLabel}
        supportingText={online ? meta : `${meta} · ${C.online}`}
        checked
        disabled={!online}
        onChange={(on) => {
          if (!on) setOpen(true);
        }}
      />
      {open ? <TurnOffDialog onClose={() => setOpen(false)} /> : null}
    </>
  );
}

type Step = 1 | 2 | 3;

function TurnOffDialog({ onClose }: { onClose: () => void }) {
  const mode = useSyncMode();
  const store = useStore();
  const storeRef = useRef(store);
  storeRef.current = store;
  const snackbar = useSnackbar();
  const today = useToday();
  const [phones, setPhones] = useState<Device[] | null>(null);
  const [pocketId, setPocketId] = useState<Id | null>(null);
  const [step, setStep] = useState<Step>(1);
  const [chosen, setChosen] = useState<Id | null>(null);
  const [backup, setBackup] = useState(true);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    api.me().then(
      (me) => {
        if (!live) return;
        setPhones(homePhones(me));
        setPocketId(me.pocket.id);
      },
      (error: unknown) => {
        if (live) setNote(apiErrorMessage(error));
      },
    );
    return () => {
      live = false;
    };
  }, []);

  // The one confirmation takes the focus on _Annuler_ (sync.md, step 3):
  // the dialog is already open, so autoFocus alone wouldn't move it.
  const cancelRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (step === 3) cancelRef.current?.querySelector("button")?.focus();
  }, [step]);

  const phone = phones?.find((p) => p.id === chosen) ?? null;
  const go = (next: Step) => {
    setNote(null);
    setStep(next);
  };

  const fromStep1 = () => {
    if (!phone) return;
    if (!phoneReady(phone, Date.now())) {
      setNote(mustBeOnline(phone.label));
      return;
    }
    go(2);
  };

  const fromStep2 = async () => {
    if (!backup) return go(3);
    if (!pocketId) return;
    setBusy(true);
    setNote(null);
    try {
      const saved = await saveBackup(pocketId);
      if (saved === "noWords") {
        setNote(C.wordsFirst);
        return;
      }
      snackbar.show(C.backupSaved);
      go(3);
    } catch {
      setNote(C.failed);
    } finally {
      setBusy(false);
    }
  };

  /** The `.pocket` file of this browser's store, downloaded; `noWords` before the 12 words exist. */
  const saveBackup = async (id: Id): Promise<"saved" | "noWords"> => {
    const state = storeRef.current.state;
    const [key, { envelope }] = await Promise.all([
      new KeyStore().recall(id),
      api.keysEnvelopeGet(),
    ]);
    if (!state || !key) throw new Error("sync-mode: the store isn't open");
    if (!envelope || envelope.epoch !== key.epoch) return "noWords";
    const file = await sealBackup(provider, {
      pocketId: id,
      key,
      envelope: base64urlToBytes(envelope.blob),
      records: allRecords(state),
      madeAt: new Date().toISOString(),
    });
    saveFile(
      new Blob([file as Uint8Array<ArrayBuffer>], {
        type: "application/octet-stream",
      }),
      backupFileName(today),
    );
    return "saved";
  };

  const turnOff = async () => {
    if (!phone) return;
    setBusy(true);
    setNote(null);
    try {
      // This browser's changes go first: once the server deletes its copy,
      // nothing more can be sent.
      if (!(await sentFirst(() => storeRef.current))) {
        setNote(C.online);
        return;
      }
      await api.pocketSyncMode({
        body: { mode: "local", homeDeviceId: phone.id },
      });
      snackbar.show(C.turnedOff);
      onClose();
      await mode?.recheck().catch(() => {});
    } catch (error) {
      setNote(apiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const title =
    step === 1 ? C.step1Title : step === 2 ? C.step2Title : C.step3Title;
  const label = phone?.label ?? "";
  return (
    <Dialog
      open
      alert={step === 3}
      onClose={() => {
        if (!busy) onClose();
      }}
      title={title}
      actions={
        step === 3 ? (
          <>
            <span ref={cancelRef} className="contents">
              <Button
                variant="text"
                autoFocus
                disabled={busy}
                onClick={onClose}
              >
                {C.cancel}
              </Button>
            </span>
            <Button
              variant="text"
              destructive
              loading={busy}
              onClick={() => void turnOff()}
            >
              {C.turnOff}
            </Button>
          </>
        ) : (
          <>
            {step === 2 ? (
              <Button
                variant="text"
                icon="arrow_back"
                disabled={busy}
                onClick={() => go(1)}
              >
                {C.back}
              </Button>
            ) : (
              <Button variant="text" disabled={busy} onClick={onClose}>
                {C.cancel}
              </Button>
            )}
            <Button
              variant="text"
              disabled={step === 1 && !phone}
              loading={busy}
              onClick={() => (step === 1 ? fromStep1() : void fromStep2())}
            >
              {C.continue}
            </Button>
          </>
        )
      }
    >
      <SetupProgress current={step} total={3} className="mb-4" />
      {step === 1 ? (
        <div className="flex flex-col gap-3">
          <p className="flex items-start gap-2">
            <Icon name="info" className="mt-0.5" />
            {C.step1Note}
          </p>
          {phones ? (
            <RadioGroup
              legend={C.step1Title}
              value={chosen}
              onChange={(id) => {
                setNote(null);
                setChosen(id);
              }}
              errorText={note}
              options={phones.map((p) => ({
                value: p.id,
                label: p.label,
                icon: "smartphone",
                description: seenMeta(p.lastSeenAt, today).text,
              }))}
            />
          ) : null}
        </div>
      ) : step === 2 ? (
        <div className="flex flex-col gap-3">
          <Checkbox
            label={C.step2Checkbox}
            checked={backup}
            onChange={(on) => {
              setNote(null);
              setBackup(on);
            }}
          />
          <p>{backupHelp(label)}</p>
          {backup ? (
            <p className="flex items-center gap-2 text-on-surface">
              <Icon name="lock" />
              {backupFileName(today)}
            </p>
          ) : (
            <p className="flex items-start gap-2 text-on-surface">
              <Icon name="warning" className="mt-0.5" />
              {C.step2Unchecked}
            </p>
          )}
          {note ? (
            <p role="alert" className="text-on-surface">
              {note}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p>{C.step3Body}</p>
          {note ? (
            <p role="alert" className="text-on-surface">
              {note}
            </p>
          ) : null}
        </div>
      )}
    </Dialog>
  );
}

/** Sends this browser's outbox now; true once nothing waits (within SEND_FIRST_MS). */
async function sentFirst(
  read: () => ReturnType<typeof useStore>,
): Promise<boolean> {
  const store = read();
  if (store.phase !== "ready") return true;
  if ((store.sync?.unsent ?? 0) === 0) return true;
  store.syncNow();
  const until = Date.now() + SEND_FIRST_MS;
  while (Date.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const now = read();
    if ((now.sync?.unsent ?? 0) === 0) return true;
    if (now.sync?.state === "offline" || now.sync?.state === "off") {
      return false;
    }
  }
  return false;
}
