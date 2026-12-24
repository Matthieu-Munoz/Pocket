"use client";
// The copy on this browser is under a key nothing here holds any more (09-content
// § Keys): its budget comes back with the sync, the changes it never sent
// don't. It goes only once the person said so, with SUPPRIMER typed when there
// are some.
import { plural } from "@pocket/shared";
import { useId, useState } from "react";
import {
  SYNC_MODE_COPY as C,
  deleteConfirmed,
  unsentDeleteTitle,
} from "@/sync-mode/logic";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { TextField } from "@/ui/system/text-field";
import type { OtherCopy } from "./unlock";

const COPY = {
  title: "Repartir d’une copie à jour\u202f?",
  body: "Ce navigateur garde une copie de ton budget sous une ancienne clé, que Pocket ne peut plus lire.",
  lost: (n: number) =>
    `${plural(n, `1 modification n’a pas été envoyée et ne pourra pas être reprise`, `${n} modifications n’ont pas été envoyées et ne pourront pas être reprises`)}. Le reste de ton budget revient avec la synchronisation.`,
  none: "Elle ne contient rien qui reste à envoyer. Ton budget revient avec la synchronisation.",
  go: "Repartir",
} as const;

export function OtherCopyDialog({ other }: { other: OtherCopy | null }) {
  const form = useId();
  const [typed, setTyped] = useState("");
  // What it says stays while it closes.
  const [shown, setShown] = useState(other);
  if (other && other !== shown) {
    setShown(other);
    setTyped("");
  }
  const unsent = shown?.unsent ?? 0;
  const ready = unsent === 0 || deleteConfirmed(typed);
  const cancel = () => other?.answer(false);
  return (
    <Dialog
      open={other !== null}
      alert
      onClose={cancel}
      title={unsent > 0 ? unsentDeleteTitle(unsent) : COPY.title}
      actions={
        <>
          <Button variant="text" autoFocus onClick={cancel}>
            {C.cancel}
          </Button>
          <Button
            variant="text"
            destructive={unsent > 0}
            type="submit"
            form={form}
            disabled={!ready}
          >
            {unsent > 0 ? C.remove : COPY.go}
          </Button>
        </>
      }
    >
      <p>{COPY.body}</p>
      <p className="mt-2">{unsent > 0 ? COPY.lost(unsent) : COPY.none}</p>
      <form
        id={form}
        className={unsent > 0 ? "mt-4" : undefined}
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) other?.answer(true);
        }}
      >
        {unsent > 0 ? (
          <TextField
            label={C.typeToConfirm}
            name="confirm"
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
        ) : null}
      </form>
    </Dialog>
  );
}
