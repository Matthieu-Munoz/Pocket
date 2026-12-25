"use client";
// _Synchroniser mes appareils_ on the web (docs/design/screens/sync.md § The
// section in Réglages, § Turning sync off; design §8.3): one dialog, three
// steps in place, led by the setup's progress. The switch that opens it is
// in turn-off.tsx.
//
// 1. _Quel appareil garde ton budget ?_: the Pocket's Android phones (a
//    browser can't be the only copy; a phone whose copy froze when sync
//    last went off is left out), nothing preselected; a phone that hasn't
//    pulled the newest change is listed disabled (_Pas à jour…_); this
//    browser sends its own changes first (G-30).
//    _Continuer_ checks the chosen phone was seen within the server's
//    hour, or says _Pixel 6 doit être en ligne et à jour…_ and stays.
// 2. _Sauvegarde chiffrée_: the backup checked by default; _Continuer_
//    downloads it first (backup.ts), asking for the 12 words when this
//    browser has none that open it. Unchecking is the deliberate tap.
// 3. _Désactiver la synchronisation ?_: `POST pocket/sync-mode {local,
//    phone}`, the server deletes its copy; this browser's changes the phone
//    may lack stay here as unsent (`turnOffFromTab`, a mark in
//    localStorage until done: the gate runs it again if it failed). The
//    server refusing a phone not caught up: _Pixel 8 n’est pas à jour…_.
//    The gate then reads the mode again and shows the data-home screen,
//    with them listed.
import {
  type Device,
  type Id,
  KEYS_COPY,
  quarantineLine,
  seenMeta,
  webCryptoProvider,
} from "@pocket/shared";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { phraseVault } from "@/keys/vault";
import { useWordsFields } from "@/keys/words-fields";
import { api, apiErrorMessage } from "@/lib/api";
import { useLatestStore } from "@/lib/latest-store";
import { useStoreSelect } from "@/local";
import { useLocalUnsent, useToday } from "@/local/react";
import { LeaderSilentError } from "@/local/tabs";
import { SetupProgress } from "@/ui/plan/setup-progress";
import { saveFile } from "@/ui/settings/export-run";
import { Button } from "@/ui/system/button";
import { Checkbox } from "@/ui/system/checkbox";
import { Dialog } from "@/ui/system/dialog";
import { FormError } from "@/ui/system/form-feedback";
import { Icon } from "@/ui/system/icon";
import { RadioGroup } from "@/ui/system/radio-group";
import { Reveal } from "@/ui/system/reveal";
import { sharedAxis } from "@/ui/system/shared-axis";
import { useSnackbar } from "@/ui/system/snackbar";
import { backupEnvelope, backupFile } from "./backup";
import { useSyncMode } from "./gate";
import {
  backupFileName,
  backupHelp,
  SYNC_MODE_COPY as C,
  mustBeOnline,
  phoneBehind,
  phoneReady,
  phonesAfterPush,
  turnOffFromTab,
  turnOffNote,
} from "./logic";

const provider = webCryptoProvider(globalThis.crypto);

type Step = 1 | 2 | 3;

const NO_WORDS = Array.from({ length: 12 }, () => "");

export function TurnOffDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const mode = useSyncMode();
  // The store as it is when a step runs; a sync renders no dialog (Y3).
  const latest = useLatestStore();
  const sendUnsent = useLocalUnsent();
  const snackbar = useSnackbar();
  const today = useToday();
  const [phones, setPhones] = useState<Device[] | null>(null);
  const [pocketId, setPocketId] = useState<Id | null>(null);
  const [step, setStep] = useState<Step>(1);
  const [chosen, setChosen] = useState<Id | null>(null);
  const [backup, setBackup] = useState(true);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The words this browser doesn't have, asked for under the backup's line.
  const [asked, setAsked] = useState(false);
  const [typed, setTyped] = useState(NO_WORDS);
  const entry = useWordsFields(typed, setTyped);
  const wordsHint = useId();
  const wordsBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (asked) wordsBox.current?.querySelector("input")?.focus();
  }, [asked]);
  // Rows this browser can't read go in the file as they are, and that is said.
  const aside = useStoreSelect((s) => s.sync?.quarantine ?? 0);

  // The phones couldn't be read: step 1 says so and offers it again (SY-63).
  const [unread, setUnread] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `round` reads again
  useEffect(() => {
    let live = true;
    phonesAfterPush({
      push: () => sendUnsent({ push: true }),
      me: () => api.me(),
    }).then(
      (read) => {
        if (!live) return;
        setUnread(null);
        setPhones(read.phones);
        setPocketId(read.pocketId);
      },
      (error: unknown) => {
        if (live) setUnread(apiErrorMessage(error));
      },
    );
    return () => {
      live = false;
    };
  }, [sendUnsent, round]);

  // The one confirmation takes the focus on _Annuler_ (sync.md, step 3):
  // the dialog is already open, so autoFocus alone wouldn't move it.
  const cancelRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (step === 3) cancelRef.current?.querySelector("button")?.focus();
  }, [step]);

  // Another step comes in from the side it lies on; the first is there.
  const body = useRef<HTMLDivElement>(null);
  const was = useRef(step);
  useLayoutEffect(() => {
    const before = was.current;
    was.current = step;
    if (before === step || !body.current) return;
    // Not a change of page: `back` says nothing of it.
    return sharedAxis(body.current, step > before ? 1 : -1, false);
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
      const words = asked ? entry.check() : null;
      if (asked && !words) return;
      const saved = await saveBackup(pocketId, words);
      if (saved === "ask") {
        setAsked(true);
        return;
      }
      if (saved !== "saved") {
        setNote(saved === "none" ? C.wordsFirst : KEYS_COPY.wrongWords);
        return;
      }
      snackbar.show(C.backupSaved);
      go(3);
    } catch (error) {
      if (asked && entry.refuse(error)) return;
      setNote(
        error instanceof LeaderSilentError ? apiErrorMessage(error) : C.failed,
      );
    } finally {
      setBusy(false);
    }
  };

  /** The `.pocket` file of this browser's store, downloaded; else why there is none yet (`backupEnvelope`). */
  const saveBackup = async (
    id: Id,
    words: readonly string[] | null,
  ): Promise<"saved" | "ask" | "wrong" | "none"> => {
    const { state, dataKey, quarantined } = latest();
    const [key, held] = await Promise.all([dataKey(), phraseVault().read(id)]);
    if (!state || !key) throw new Error("sync-mode: the store isn't open");
    const envelope = await backupEnvelope({ provider, api, held }, key, words);
    if (typeof envelope === "string") return envelope;
    const file = await backupFile(
      provider,
      id,
      key,
      envelope,
      state,
      await quarantined(),
    );
    saveFile(
      new Blob([file as Uint8Array<ArrayBuffer>], {
        type: "application/octet-stream",
      }),
      backupFileName(today),
    );
    return "saved";
  };

  const turnOff = async () => {
    if (!phone || !pocketId) return;
    setBusy(true);
    setNote(null);
    try {
      // A keep that fails (no leader tab, the store not open) stays marked:
      // the gate runs it again once it can.
      const held = await latest().heldKey();
      await turnOffFromTab(localStorage, pocketId, {
        api,
        phone,
        proof: held?.proof,
        keepOwnUnsent: (home) => {
          const now = latest();
          return now.phase === "ready"
            ? now.keepOwnUnsent(home)
            : Promise.reject(new Error("sync-mode: the store isn't open"));
        },
      });
      snackbar.show(C.turnedOff);
      onClose();
      await mode?.recheck().catch(() => {});
    } catch (error) {
      setNote(turnOffNote(error, phone.label) ?? apiErrorMessage(error));
      // A lost response can follow a committed turn-off.
      void mode?.recheck().catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  const title =
    step === 1 ? C.step1Title : step === 2 ? C.step2Title : C.step3Title;
  const label = phone?.label ?? "";
  return (
    <Dialog
      open={open}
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
      <div className="-mx-2 overflow-x-clip px-2">
        <div ref={body}>
          {step === 1 ? (
            <div className="flex flex-col gap-3">
              <p className="flex items-start gap-2">
                <Icon name="info" className="mt-0.5" />
                {C.step1Note}
              </p>
              <FormError
                message={unread}
                onRetry={() => setRound((n) => n + 1)}
                className={GAP}
              />
              <Reveal show={phones !== null} className={GAP}>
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
                      disabled: phoneBehind(p),
                      description: phoneBehind(p)
                        ? C.notCaughtUpMeta
                        : seenMeta(p.lastSeenAt, today).text,
                    }))}
                  />
                ) : null}
              </Reveal>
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
              <Reveal show swap={backup ? "file" : "none"}>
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
              </Reveal>
              <Reveal show={backup && aside > 0} className={GAP}>
                <p className="flex items-start gap-2">
                  <Icon name="info" className="mt-0.5" />
                  {quarantineLine(aside)}
                </p>
              </Reveal>
              <Reveal show={backup && asked} className={GAP}>
                <div className="flex flex-col gap-3">
                  <p id={wordsHint}>{C.typeWords}</p>
                  <div
                    ref={wordsBox}
                    className="grid grid-cols-2 gap-x-4 gap-y-2"
                  >
                    {entry.fields(wordsHint)}
                  </div>
                </div>
              </Reveal>
              <Note text={note} />
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <p>{C.step3Body}</p>
              <Note text={note} />
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
}

/** The column's gap, opened and closed with what comes in it. */
const GAP = "[--reveal-gap:--spacing(3)]";

/** What went wrong at this step, in its place. */
function Note({ text }: { text: string | null }) {
  return (
    <Reveal show={text !== null} className={GAP}>
      <p role="alert" className="text-on-surface">
        {text}
      </p>
    </Reveal>
  );
}
