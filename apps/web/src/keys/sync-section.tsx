"use client";
// The status part of _Réglages › Synchronisation_ (docs/design/screens/
// sync.md § The section in Réglages; the switch is local-only's): the meta
// line, _Mots de récupération_ with _Vérifiés_ or _Pas encore notés_, and
// _Changer mes mots de récupération_ (its dialog, then the new words). The
// web lists _Appareils_ as its own section (DevicesSection).
import {
  KEYS_COPY as C,
  type Id,
  quarantineLine,
  syncStatusMeta,
} from "@pocket/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { IndexedDbAdapter, useStore } from "@/local";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { Icon } from "@/ui/system/icon";
import { useSnackbar } from "@/ui/system/snackbar";
import { changeWords } from "./envelope";
import { envelopeDeps, useKeysDevice } from "./gate";
import { remembersKey } from "./remember";
import { usePhrase } from "./use-phrase";

/** The changes this browser hasn't sent yet (the store's outbox), read again with each sync state. */
function useUnsent(pocketId: Id | null, version: string): number {
  const [unsent, setUnsent] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: read again at each sync state and write
  useEffect(() => {
    if (!pocketId) return;
    let live = true;
    const adapter = new IndexedDbAdapter(pocketId);
    adapter
      .open()
      .then(
        (stored) => {
          if (live) setUnsent(stored.outbox.length);
        },
        () => {},
      )
      .finally(() => adapter.close());
    return () => {
      live = false;
    };
  }, [pocketId, version]);
  return unsent;
}

export function SyncSection() {
  const device = useKeysDevice();
  const store = useStore();
  const kept = usePhrase(device?.pocketId ?? null);
  const router = useRouter();
  const snackbar = useSnackbar();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const state = store.sync?.state ?? null;
  const unsent = useUnsent(
    device?.pocketId ?? null,
    `${state}|${store.sync?.lastSyncedAt}|${store.version}`,
  );
  const quarantined = store.sync?.quarantine ?? 0;

  const change = async () => {
    if (!device) return;
    setBusy(true);
    try {
      // The words kept first, then their envelope (envelope.ts).
      await changeWords(envelopeDeps(), device.pocketId, {
        remember: remembersKey(device.pocketId),
      });
      setAsking(false);
      router.push("/phrase");
    } catch (error) {
      snackbar.show(apiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 py-2">
      <p className="text-body-medium text-on-surface-variant">
        {syncStatusMeta(state, unsent)}
      </p>
      {quarantined > 0 ? (
        <p className="flex items-center gap-2 text-body-medium text-on-surface-variant">
          {/* `update` isn't in the kit's icons yet (the report asks): `info`. */}
          <Icon name="info" />
          {quarantineLine(quarantined)}
        </p>
      ) : null}
      {kept ? (
        <Link
          href="/phrase"
          className="flex min-h-list-one-line items-center justify-between gap-4 rounded-medium text-body-large"
        >
          <span>{C.wordsRow}</span>
          <span
            className={
              kept.noted
                ? "text-body-medium text-on-surface-variant"
                : "text-body-medium font-medium text-on-surface"
            }
          >
            {kept.noted ? C.wordsChecked : C.wordsNotNoted}
          </span>
        </Link>
      ) : null}
      <div>
        <Button
          variant="secondary"
          writes
          aria-haspopup="dialog"
          onClick={() => setAsking(true)}
        >
          {C.changeWords}
        </Button>
      </div>
      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        title={C.changeWordsTitle}
        actions={
          <>
            <Button variant="text" onClick={() => setAsking(false)}>
              {C.cancel}
            </Button>
            <Button
              variant="text"
              writes
              loading={busy}
              onClick={() => void change()}
            >
              {C.change}
            </Button>
          </>
        }
      >
        {C.changeWordsBody}
      </Dialog>
    </div>
  );
}
