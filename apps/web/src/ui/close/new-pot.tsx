"use client";
// _Créer une poche_ from the leftover's slip (HZ-59): Comptes' own form,
// loaded on the press.
import { accountsBundle, type Id } from "@pocket/shared";
import { PlaceDialog } from "@/ui/plan/place-dialog";
import { useMonthsBundle, useToday } from "./months-store";

export default function NewPot({
  open,
  onClose,
  onMade,
}: {
  open: boolean;
  onClose: () => void;
  onMade: (id: Id) => void;
}) {
  const today = useToday();
  const data = useMonthsBundle((s) => accountsBundle(s, { today }), [today]);
  if (!data) return null;
  return (
    <PlaceDialog
      // biome-ignore lint/suspicious/noThenProperty: what the form calls once done, no promise
      ask={open ? { kind: "pot", then: onMade } : null}
      data={data}
      onClose={onClose}
    />
  );
}
