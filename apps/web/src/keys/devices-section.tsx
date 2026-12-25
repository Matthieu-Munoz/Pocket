"use client";
// _Appareils_ on the web (docs/design/screens/devices.md § Web layout): the
// section of _Réglages_ after _Synchronisation_. Each device with its icon,
// label and meta; on the others a `more_vert` menu with _Renommer_ and
// _Retirer cet appareil_ (this browser: _Renommer_ only). The revoke dialog
// holds _Il a été perdu ou volé_: then the key changes, with its progress
// above the list; a rotation left halfway resumes here.
import {
  KEYS_COPY as C,
  type DeviceRow,
  deviceRevoked,
  deviceRows,
  type MeResponse,
  moreActionsFor,
  percentText,
  revokeTitle,
  rotationProgress,
  startRotation,
  tellApart,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { api, apiErrorMessage } from "@/lib/api";
import { useLatestStore } from "@/lib/latest-store";
import { useLocalPocketId, useRecordRevision, useToday } from "@/local/react";
import { useSyncMode } from "@/sync-mode";
import { useLeaveGuard } from "@/ui/pocket/leave-guard";
import { ownChange } from "@/ui/pocket/own-change";
import { useOnline } from "@/ui/pocket/use-online";
import { Bone } from "@/ui/settings/bone";
import { noteLastRows, useLastRows } from "@/ui/settings/last-rows";
import { Button } from "@/ui/system/button";
import { Checkbox } from "@/ui/system/checkbox";
import { CrossFade } from "@/ui/system/cross-fade";
import { Dialog } from "@/ui/system/dialog";
import { DiscardDialog } from "@/ui/system/discard-dialog";
import { useDialogGuard } from "@/ui/system/form-feedback";
import { Icon } from "@/ui/system/icon";
import { Menu } from "@/ui/system/menu";
import { Reveal } from "@/ui/system/reveal";
import { RowFades } from "@/ui/system/row-fades";
import { useSnackbar } from "@/ui/system/snackbar";
import { TextField } from "@/ui/system/text-field";
import { otherKey } from "./envelope";
import { provider, useKeysDevice } from "./gate";
import { unanswered } from "./gate-logic";
import { keysErrorMessage } from "./key-errors";
import {
  ROTATION_DONE,
  rotationProgress as runningProgress,
  runWebRotation,
  subscribeRotation,
  WordsToNoteError,
} from "./rotation";

type Open =
  | { kind: "rename"; row: DeviceRow }
  | { kind: "revoke"; row: DeviceRow }
  | null;

const ROW = "flex min-h-list-two-line items-center gap-4";

export function DevicesSection() {
  const device = useKeysDevice();
  // The store as it is when a removal runs; a sync renders nothing here (Y3).
  const latest = useLatestStore();
  const snackbar = useSnackbar();
  const router = useRouter();
  // _Aujourd’hui_ on a device's row: the store's corrected clock (R4).
  const today = useToday();
  const online = useOnline();
  const [own, setMe] = useState<MeResponse | null>(null);
  // Until this section's own answer (offline), the list the mode's gate read;
  // read again through it, so the sign-out dialog has the same one.
  const mode = useSyncMode();
  const gateMe = mode?.me ?? null;
  const recheck = mode?.recheck;
  const me = own ?? gateMe;
  const [open, setOpen] = useState<Open>(null);
  // The rotation runs once per tab (the gate resumes a saved one).
  const rotating = useSyncExternalStore(
    subscribeRotation,
    runningProgress,
    () => null,
  );
  const noted = useRef(false);
  // Asked for here, its progress opens; one resumed by itself only fades in.
  const asked = useRef(false);
  const revision = useRecordRevision();
  const list = useRef<HTMLUListElement>(null);

  const load = useCallback(
    () => (recheck ? recheck() : api.me()).then(setMe, () => {}),
    [recheck],
  );
  // Again when the connection comes back, and each time the page does: a
  // phone may have added or removed a device meanwhile (B1).
  useEffect(() => {
    if (!online) return;
    void load();
    const again = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", again);
    return () => document.removeEventListener("visibilitychange", again);
  }, [load, online]);

  // After a switch that reloaded: _Pixel 6 retiré, nouvelle clé en place_.
  useEffect(() => {
    if (noted.current) return;
    noted.current = true;
    const done = sessionStorage.getItem(ROTATION_DONE);
    if (done) {
      sessionStorage.removeItem(ROTATION_DONE);
      snackbar.show(done);
    }
  }, [snackbar]);

  const revoke = async (row: DeviceRow, lost: boolean) => {
    setOpen(null);
    try {
      // The outbox empty first (the rotation's first condition).
      if (lost) {
        const { catchUp } = await import("./rotation-operations");
        const failed = await catchUp(latest).then(
          () => null,
          (error: unknown) => error,
        );
        if (failed) {
          snackbar.show(
            otherKey(failed)
              ? (await import("./new-words-copy")).NEW_WORDS.addAgain
              : unanswered(failed)
                ? C.online
                : keysErrorMessage(failed),
          );
          return;
        }
      }
      await api.devicesRevoke({ params: { id: row.id } });
      // The list read again without it: the person's own change, so its row
      // closes. Nothing waits for it.
      void ownChange(load, revision).then(() =>
        requestAnimationFrame(() => {
          // The row took the focus with it: this browser's own is next.
          if (document.activeElement === document.body)
            list.current?.querySelector("button")?.focus();
        }),
      );
      asked.current = lost;
      if (!lost) {
        snackbar.show(deviceRevoked(row.label, false));
        return;
      }
      if (!device) return;
      const epoch = me?.pocket.keyEpoch ?? 1;
      const switched = await runWebRotation({
        pocketId: device.pocketId,
        from: startRotation(provider, {
          pocketId: device.pocketId,
          epoch,
        }),
        read: latest,
        store: latest,
        doneNote: deviceRevoked(row.label, true),
      });
      if (switched) snackbar.show(deviceRevoked(row.label, true));
    } catch (error) {
      if (error instanceof WordsToNoteError) {
        // It is removed already; the new key waits for its words (/phrase).
        snackbar.show(deviceRevoked(row.label, false));
        router.push("/phrase");
        return;
      }
      snackbar.show(keysErrorMessage(error));
    }
  };

  const last = useLastRows();
  const pocketId = useLocalPocketId();
  const percent = Math.floor((rotating ?? 0) * 100);
  const rows = me
    ? tellApart(
        deviceRows(me.devices, device?.deviceId ?? null, today),
        me.devices,
      )
    : null;
  // What the next visit waits with.
  const count = rows?.length ?? 0;
  useEffect(() => {
    if (count > 0) noteLastRows(pocketId, { devices: count });
  }, [pocketId, count]);

  return (
    <div className="flex flex-col">
      <Reveal show={rotating !== null} fade={!asked.current}>
        <div className="flex flex-col gap-2 py-3" aria-live="polite">
          <p id="rotation" className="text-body-medium">
            {rotationProgress(percent)}
          </p>
          <div
            role="progressbar"
            aria-labelledby="rotation"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-valuetext={percentText(rotating ?? 0)}
            className="h-1 overflow-hidden rounded-full bg-surface-container-highest"
          >
            <div
              className="h-full rounded-full bg-primary motion-safe:transition-[translate] motion-safe:duration-(--duration-standard-spatial-default) motion-safe:ease-standard-spatial-default"
              style={{ translate: `${percent - 100}%` }}
            />
          </div>
        </div>
      </Reveal>
      <Reveal
        show
        fade
        swap={rows ? "devices" : online ? "waiting" : "offline"}
      >
        {rows === null && !online ? (
          <p className="text-body-medium text-on-surface-variant">{C.online}</p>
        ) : rows === null ? (
          // As many as last time, their usual words unseen.
          <div aria-hidden data-skeleton="">
            {Array.from({ length: last.devices }, (_, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: rows with nothing of their own
              <div key={i} className={ROW}>
                <div className="size-10 shrink-0 rounded-full bg-surface-container-high" />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="text-body-large">
                    <Bone>Pixel 8</Bone>
                  </span>
                  <span className="text-body-medium">
                    <Bone>{i === 0 ? "Cet appareil" : "Vu aujourd’hui"}</Bone>
                  </span>
                </div>
                <div className="size-12 shrink-0" />
              </div>
            ))}
          </div>
        ) : (
          <RowFades scope="devices" rows="[data-row]" own>
            <ul ref={list} aria-label={C.devicesTitle}>
              {rows.map((row) => (
                <li key={row.id} data-row="" className={ROW}>
                  <span
                    aria-hidden
                    className={
                      row.isThis
                        ? "grid size-10 shrink-0 place-items-center rounded-full bg-secondary-container text-on-secondary-container"
                        : "grid size-10 shrink-0 place-items-center rounded-full text-on-surface-variant"
                    }
                  >
                    <Icon name={row.icon} size={24} />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span aria-hidden className="text-body-large">
                      <CrossFade
                        text={row.label}
                        scope="devices"
                        align="start"
                        quiet
                      />
                    </span>
                    <span
                      aria-hidden
                      className="text-body-medium text-on-surface-variant"
                    >
                      {row.meta}
                    </span>
                    <span className="sr-only">{row.spoken}</span>
                  </div>
                  <Menu
                    label={moreActionsFor(row.label)}
                    items={[
                      {
                        label: C.rename,
                        icon: "edit",
                        onSelect: () => setOpen({ kind: "rename", row }),
                      },
                      ...(row.isThis
                        ? []
                        : [
                            {
                              label: C.revoke,
                              icon: "delete" as const,
                              writes: true,
                              onSelect: () => setOpen({ kind: "revoke", row }),
                            },
                          ]),
                    ]}
                  />
                </li>
              ))}
            </ul>
          </RowFades>
        )}
      </Reveal>
      <RenameDialog
        row={open?.kind === "rename" ? open.row : null}
        onClose={() => setOpen(null)}
        onSaved={(label) => {
          setOpen(null);
          void load();
          return label;
        }}
      />
      <RevokeDialog
        row={open?.kind === "revoke" ? open.row : null}
        rotating={rotating !== null}
        onClose={() => setOpen(null)}
        onRevoke={(row, lost) => void revoke(row, lost)}
      />
    </div>
  );
}

/** 09-content § Abonnements: a name left out (a device has no sentence of its own). */
const NAME_MISSING = "Il manque le nom";

function RenameDialog({
  row,
  onClose,
  onSaved,
}: {
  row: DeviceRow | null;
  onClose: () => void;
  onSaved: (label: string) => void;
}) {
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const online = useOnline();
  const formId = useId();
  const field = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [asking, setAsking] = useState(false);
  const dirty = row !== null && label !== row.label && !busy;
  useLeaveGuard(dirty);
  useDialogGuard(form, dirty, () => setAsking(true));
  useEffect(() => {
    if (row) {
      setLabel(row.label);
      setError(null);
    }
  }, [row]);
  const save = async () => {
    if (!row || busy) return;
    const name = label.trim();
    if (name === "") {
      setError(NAME_MISSING);
      field.current?.focus();
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await api.devicesUpdate({
        params: { id: row.id },
        body: { label: name },
      });
      onSaved(name);
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={row !== null}
      onClose={onClose}
      title={C.rename}
      form
      actions={
        <>
          <Button
            variant="text"
            onClick={() => (dirty ? setAsking(true) : onClose())}
          >
            {C.cancel}
          </Button>
          <Button
            variant="text"
            writes
            type="submit"
            form={formId}
            loading={busy}
          >
            {C.save}
          </Button>
        </>
      }
    >
      <form
        ref={form}
        id={formId}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <TextField
          ref={field}
          label={C.deviceName}
          value={label}
          errorText={error}
          supportingText={online ? undefined : C.online}
          onChange={(event) => setLabel(event.target.value)}
        />
      </form>
      <DiscardDialog
        open={asking}
        onContinue={() => setAsking(false)}
        onDiscard={() => {
          setAsking(false);
          onClose();
        }}
      />
    </Dialog>
  );
}

function RevokeDialog({
  row,
  rotating,
  onClose,
  onRevoke,
}: {
  row: DeviceRow | null;
  rotating: boolean;
  onClose: () => void;
  onRevoke: (row: DeviceRow, lost: boolean) => void;
}) {
  const [lost, setLost] = useState(false);
  useEffect(() => {
    if (row) setLost(false);
  }, [row]);
  return (
    <Dialog
      open={row !== null}
      onClose={onClose}
      title={row ? revokeTitle(row.label) : ""}
      actions={
        <>
          <Button variant="text" autoFocus onClick={onClose}>
            {C.cancel}
          </Button>
          <Button
            variant="text"
            destructive
            writes
            onClick={() => row && onRevoke(row, lost)}
          >
            {C.revokeAction}
          </Button>
        </>
      }
    >
      <p>{C.revokeBody}</p>
      <Checkbox
        label={C.lostOrStolen}
        checked={lost}
        disabled={rotating}
        onChange={setLost}
        className="-mx-4 mt-2"
      />
      <p className="text-body-small text-on-surface-variant">
        {C.lostOrStolenHelp}
      </p>
    </Dialog>
  );
}
