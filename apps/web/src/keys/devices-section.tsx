"use client";
// _Appareils_ on the web (docs/design/screens/devices.md § Web layout): the
// section of _Réglages_ after _Synchronisation_. Each device with its icon,
// label and meta; on the others a `more_vert` menu with _Renommer_ and
// _Retirer cet appareil_ (this browser: _Renommer_ only). The revoke dialog
// holds _Il a été perdu ou volé_: then the key changes, with its progress
// above the list; a rotation left halfway resumes here.
import {
  type ApiClient,
  KEYS_COPY as C,
  type DeviceRow,
  deviceRevoked,
  deviceRows,
  type MeResponse,
  moreActionsFor,
  POCKET_TIME_ZONE,
  percentText,
  type RotationState,
  revokeTitle,
  rotateKey,
  rotationProgress,
  startRotation,
  todayIn,
} from "@pocket/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, apiErrorMessage } from "@/lib/api";
import { useStore } from "@/local";
import { Button } from "@/ui/system/button";
import { Checkbox } from "@/ui/system/checkbox";
import { Dialog } from "@/ui/system/dialog";
import { Icon } from "@/ui/system/icon";
import { Menu } from "@/ui/system/menu";
import { useSnackbar } from "@/ui/system/snackbar";
import { TextField } from "@/ui/system/text-field";
import { provider, useKeysDevice } from "./gate";
import {
  everyRecord,
  savedRotation,
  saveRotation,
  switchWebKey,
} from "./rotation";
import { phraseChanged } from "./use-phrase";
import { phraseVault } from "./vault";

type Open =
  | { kind: "rename"; row: DeviceRow }
  | { kind: "revoke"; row: DeviceRow }
  | null;

const ICONS = { phone_android: "smartphone", laptop_mac: "computer" } as const;

/** Waits for a sync that leaves nothing to send (the rotation's first condition). */
async function caughtUp(
  store: ReturnType<typeof useStore>,
  read: () => ReturnType<typeof useStore>,
): Promise<boolean> {
  store.syncNow();
  for (let i = 0; i < 50; i++) {
    await new Promise((r) => setTimeout(r, 200));
    const s = read().sync;
    if (s && s.state === "idle" && s.lastSyncedAt !== null) return true;
  }
  return false;
}

export function DevicesSection() {
  const device = useKeysDevice();
  const store = useStore();
  const storeRef = useRef(store);
  storeRef.current = store;
  const snackbar = useSnackbar();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [rotating, setRotating] = useState<number | null>(null);
  const resumed = useRef(false);

  const load = useCallback(() => {
    api.me().then(setMe, () => {});
  }, []);
  useEffect(load, [load]);

  const rotate = useCallback(
    async (from: RotationState, label: string | null) => {
      if (!device) return;
      setRotating(0);
      try {
        const state = storeRef.current.state;
        if (!state) throw new Error("rotation: the store isn't open");
        const result = await rotateKey(
          {
            provider,
            api: api as Pick<
              ApiClient,
              "keysRotate" | "syncPush" | "keysEnvelopePut" | "me"
            >,
            pocketId: device.pocketId,
            records: () => everyRecord(state),
            save: (s) => saveRotation(device.pocketId, s),
            words: async () =>
              (await phraseVault().read(device.pocketId))?.words ?? null,
            switchKey: async (key) => {
              if (label) {
                sessionStorage.setItem(
                  "pocket.rotation.done",
                  deviceRevoked(label, true),
                );
              }
              await switchWebKey(device.pocketId, key);
            },
            onProgress: (f) => setRotating(f),
          },
          from,
        );
        if (result.newWords) {
          await phraseVault().keep(device.pocketId, result.newWords, {
            remember: true,
          });
          phraseChanged();
        }
      } catch (error) {
        setRotating(null);
        snackbar.show(apiErrorMessage(error));
      }
    },
    [device, snackbar],
  );

  // A rotation left halfway (the tab closed) goes on from its step.
  useEffect(() => {
    if (!device || resumed.current || store.phase !== "ready") return;
    resumed.current = true;
    const done = sessionStorage.getItem("pocket.rotation.done");
    if (done) {
      sessionStorage.removeItem("pocket.rotation.done");
      snackbar.show(done);
    }
    void savedRotation(device.pocketId).then((s) => {
      if (s) void rotate(s, null);
    });
  }, [device, store.phase, rotate, snackbar]);

  const revoke = async (row: DeviceRow, lost: boolean) => {
    setOpen(null);
    try {
      if (lost && !(await caughtUp(store, () => storeRef.current))) {
        snackbar.show(C.online);
        return;
      }
      await api.devicesRevoke({ params: { id: row.id } });
      load();
      if (!lost) {
        snackbar.show(deviceRevoked(row.label, false));
        return;
      }
      const epoch = me?.pocket.keyEpoch ?? 1;
      await rotate(startRotation(provider, { epoch }), row.label);
    } catch (error) {
      snackbar.show(apiErrorMessage(error));
    }
  };

  const rows = me
    ? deviceRows(
        me.devices,
        device?.deviceId ?? null,
        todayIn(POCKET_TIME_ZONE, new Date()),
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
              className="h-full rounded-full bg-primary"
              style={{ width: `${Math.floor(rotating * 100)}%` }}
            />
          </div>
        </div>
      ) : null}
      {rows === null ? (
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
                <Icon name={ICONS[row.icon]} size={24} />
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
  useEffect(() => {
    if (row) {
      setLabel(row.label);
      setError(null);
    }
  }, [row]);
  const save = async () => {
    if (!row) return;
    setBusy(true);
    try {
      await api.devicesUpdate({ params: { id: row.id }, body: { label } });
      onSaved(label);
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
            loading={busy}
            onClick={() => void save()}
          >
            {C.save}
          </Button>
        </>
      }
    >
      <TextField
        label={C.deviceName}
        value={label}
        errorText={error}
        onChange={(event) => setLabel(event.target.value)}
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
