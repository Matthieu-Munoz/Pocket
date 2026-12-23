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
import { useToday } from "@/local/react";
import { useSyncMode } from "@/sync-mode";
import { useOnline } from "@/ui/pocket/use-online";
import { Button } from "@/ui/system/button";
import { Checkbox } from "@/ui/system/checkbox";
import { Dialog } from "@/ui/system/dialog";
import { Icon } from "@/ui/system/icon";
import { Menu } from "@/ui/system/menu";
import { useSnackbar } from "@/ui/system/snackbar";
import { TextField } from "@/ui/system/text-field";
import { provider, useKeysDevice } from "./gate";
import {
  catchUp,
  ROTATION_DONE,
  rotationProgress as runningProgress,
  runWebRotation,
  subscribeRotation,
} from "./rotation";

type Open =
  | { kind: "rename"; row: DeviceRow }
  | { kind: "revoke"; row: DeviceRow }
  | null;

export function DevicesSection() {
  const device = useKeysDevice();
  // The store as it is when a removal runs; a sync renders nothing here (Y3).
  const latest = useLatestStore();
  const snackbar = useSnackbar();
  // _Aujourd’hui_ on a device's row: the store's corrected clock (R4).
  const today = useToday();
  const online = useOnline();
  const [own, setMe] = useState<MeResponse | null>(null);
  // Until this section's own answer (offline), the list the mode's gate read.
  const gateMe = useSyncMode()?.me ?? null;
  const me = own ?? gateMe;
  const [open, setOpen] = useState<Open>(null);
  // The rotation runs once per tab (the gate resumes a saved one).
  const rotating = useSyncExternalStore(
    subscribeRotation,
    runningProgress,
    () => null,
  );
  const noted = useRef(false);

  const load = useCallback(() => {
    api.me().then(setMe, () => {});
  }, []);
  // Again when the connection comes back, and each time the page does: a
  // phone may have added or removed a device meanwhile (B1).
  useEffect(() => {
    if (!online) return;
    load();
    const again = () => {
      if (document.visibilityState === "visible") load();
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
        const caught = await catchUp(latest).then(
          () => true,
          () => false,
        );
        if (!caught) {
          snackbar.show(C.online);
          return;
        }
      }
      await api.devicesRevoke({ params: { id: row.id } });
      load();
      if (!lost) {
        snackbar.show(deviceRevoked(row.label, false));
        return;
      }
      if (!device) return;
      const epoch = me?.pocket.keyEpoch ?? 1;
      const switched = await runWebRotation({
        pocketId: device.pocketId,
        from: startRotation(provider, { epoch }),
        read: latest,
        store: latest,
        doneNote: deviceRevoked(row.label, true),
      });
      if (switched) snackbar.show(deviceRevoked(row.label, true));
    } catch (error) {
      snackbar.show(apiErrorMessage(error));
    }
  };

  const rows = me
    ? tellApart(
        deviceRows(me.devices, device?.deviceId ?? null, today),
        me.devices,
      )
    : null;

  return (
    <div className="flex flex-col">
      {rotating !== null ? (
        <div className="flex flex-col gap-2 py-3" aria-live="polite">
          <p id="rotation" className="text-body-medium">
            {rotationProgress(Math.floor(rotating * 100))}
          </p>
          <div
            role="progressbar"
            aria-labelledby="rotation"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.floor(rotating * 100)}
            aria-valuetext={percentText(rotating)}
            className="h-1 overflow-hidden rounded-full bg-surface-container-highest"
          >
            <div
              className="h-full rounded-full bg-primary motion-safe:transition-[width] motion-safe:duration-(--duration-standard-spatial-default) motion-safe:ease-standard-spatial-default"
              style={{ width: `${Math.floor(rotating * 100)}%` }}
            />
          </div>
        </div>
      ) : null}
      {rows === null && !online ? (
        <p className="text-body-medium text-on-surface-variant">{C.online}</p>
      ) : rows === null ? (
        <div
          aria-hidden
          data-skeleton=""
          className="h-14 rounded-medium bg-surface-container"
        />
      ) : (
        <ul aria-label={C.devicesTitle}>
          {rows.map((row) => (
            <li
              key={row.id}
              className="flex min-h-list-two-line items-center gap-4"
            >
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
                  {row.label}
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
      )}
      <RenameDialog
        row={open?.kind === "rename" ? open.row : null}
        onClose={() => setOpen(null)}
        onSaved={(label) => {
          setOpen(null);
          load();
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
          <Button variant="text" onClick={onClose}>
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
