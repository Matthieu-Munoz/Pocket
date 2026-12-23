"use client";
// _Ajouter un compte épargne_ from a project's sheet (HZ-20): Comptes' own
// form over the draft, which takes the new account. Loaded on the press.
import { accountsBundle, type Id } from "@pocket/shared";
import { useState } from "react";
import { useMonthsBundle, useToday } from "@/ui/close/months-store";
import { PlaceDialog } from "@/ui/plan/place-dialog";

export function NewSavingsAccount({
  open,
  onMade,
  onClose,
}: {
  open: boolean;
  onMade: (id: Id) => void;
  onClose: () => void;
}) {
  const today = useToday();
  const data = useMonthsBundle((s) => accountsBundle(s, { today }), [today]);
  // biome-ignore lint/suspicious/noThenProperty: PlaceAsk's, never awaited
  const [ask] = useState(() => ({ kind: "savings" as const, then: onMade }));
  return data ? (
    <PlaceDialog ask={open ? ask : null} data={data} onClose={onClose} />
  ) : null;
}
