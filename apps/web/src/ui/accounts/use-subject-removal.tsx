"use client";
import {
  type ComptesSubject,
  COMPTES_COPY as copy,
  type Id,
} from "@pocket/shared";
import { type RefObject, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useLocalToday } from "@/ui/plan/local-data";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { useDialogGuard } from "@/ui/system/form-feedback";
import { Reveal } from "@/ui/system/reveal";
import { useSnackbar } from "@/ui/system/snackbar";
import { useLatestState, useRequiredWrite, useSaid } from "./comptes-write";
import { type Removal, removalOf } from "./subject-menu";

/** _Archiver_ and _Supprimer_: the question when there is one, the write, and
 * its _Annuler_. `writing` is true from the press to the answer. */
export function useSubjectRemoval({
  writing,
  onRemoved,
}: {
  writing: RefObject<boolean>;
  onRemoved: (id: Id) => void;
}) {
  const state = useLatestState();
  const today = useLocalToday();
  const bar = useSnackbar();
  const said = useSaid();
  const write = useRequiredWrite();
  const body = useRef<HTMLDivElement>(null);
  const [asked, setAsked] = useState<Removal | null>(null);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  useDialogGuard(body, saving, () => {});

  async function remove(removal: Removal, failed: (message: string) => void) {
    if (writing.current) return;
    writing.current = true;
    setSaving(true);
    setError(undefined);
    try {
      await write(
        removal.save,
        removal.save.type.startsWith("pot.") ? copy.gonePot : copy.goneAccount,
      );
      setAsked(null);
      onRemoved(removal.save.id);
      said(removal.saved, removal.undo);
    } catch (e) {
      failed(apiErrorMessage(e));
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }
  function ask(subject: ComptesSubject, action: "archive" | "delete") {
    const removal = removalOf(state(), today, subject, action);
    if (!removal) return;
    setError(undefined);
    if (removal.question === null) void remove(removal, bar.show);
    else setAsked(removal);
  }
  return {
    ask,
    dialog: (
      <Dialog
        open={!!asked}
        alert
        title={asked?.question ?? ""}
        onClose={() => {
          if (!writing.current) setAsked(null);
        }}
        actions={
          <>
            <Button
              variant="text"
              autoFocus
              disabled={saving}
              onClick={() => setAsked(null)}
            >
              {copy.undo}
            </Button>
            <Button
              loading={saving}
              onClick={() => asked && void remove(asked, setError)}
            >
              {error ? copy.retry : asked?.confirm}
            </Button>
          </>
        }
      >
        <div ref={body}>{asked?.detail ? <p>{asked.detail}</p> : null}</div>
        <Reveal show={Boolean(error)} swap={error}>
          <p role="alert" className="text-error">
            {error}
          </p>
        </Reveal>
      </Dialog>
    ),
  };
}
