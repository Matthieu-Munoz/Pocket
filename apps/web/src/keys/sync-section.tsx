"use client";
// The status part of _Réglages › Synchronisation_ (docs/design/screens/
// sync.md § The section in Réglages; the switch is local-only's): the meta
// line, _Mots de récupération_ with _Vérifiés_ or _Pas encore notés_, and
// _Changer mes mots de récupération_ (its dialog, then the new words). The
// web lists _Appareils_ as its own section (DevicesSection).
import {
  bytesToBase64url,
  KEYS_COPY as C,
  newRecoveryWords,
} from "@pocket/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, apiErrorMessage } from "@/lib/api";
import { KeyStore, type SyncState, useStore } from "@/local";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { useSnackbar } from "@/ui/system/snackbar";
import { provider, useKeysDevice } from "./gate";
import { phraseChanged, usePhrase } from "./use-phrase";
import { phraseVault } from "./vault";

const E2E = "Chiffrée de bout en bout";

/** _Chiffrée de bout en bout · à jour_, _… · envoi…_, _… · hors ligne_. */
export function syncMeta(state: SyncState | null): string {
  if (state === "syncing") return `${E2E} · envoi…`;
  if (state === "offline") return `${E2E} · hors ligne`;
  return `${E2E} · à jour`;
}

export function SyncSection() {
  const device = useKeysDevice();
  const store = useStore();
  const kept = usePhrase(device?.pocketId ?? null);
  const router = useRouter();
  const snackbar = useSnackbar();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  const change = async () => {
    if (!device) return;
    setBusy(true);
    try {
      const key = await new KeyStore().recall(device.pocketId);
      if (!key) throw new Error("no remembered key");
      const { words, envelope } = await newRecoveryWords(
        provider,
        key.dataKey,
        key.epoch,
      );
      await api.keysEnvelopePut({
        body: {
          kind: "recovery",
          epoch: key.epoch,
          blob: bytesToBase64url(envelope),
        },
      });
      await phraseVault().keep(device.pocketId, words, { remember: true });
      phraseChanged();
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
        {syncMeta(store.sync?.state ?? null)}
      </p>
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
