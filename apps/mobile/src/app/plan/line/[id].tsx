// The line editor (plan.md § Line editor). It edits the month Plan and
// Activité share, or the one its address names, which leaves theirs alone.
//   month=2027-03  the month to edit
//   scope=month  a changed amount is for that month alone, until told otherwise
//   rename=1     opens on _Nom_
//   from=<id>    a new line filled from another (_Dupliquer_)
import {
  type Cents,
  type LineKind,
  MAX_CENTS,
  monthKeySchema,
} from "@pocket/shared";
import { useLocalSearchParams } from "expo-router";
import { KINDS } from "@/ui/plan/board-data";
import { LineEditorScreen } from "@/ui/plan/LineEditorScreen";

export default function LineRoute() {
  const { id, group, kind, pot, proposed, scope, from, rename, month } =
    useLocalSearchParams<{
      id: string;
      group?: string;
      kind?: LineKind;
      pot?: string;
      proposed?: string;
      scope?: string;
      from?: string;
      rename?: string;
      month?: string;
    }>();
  const amount = Number(proposed);
  const asked = monthKeySchema.safeParse(month);
  return (
    <LineEditorScreen
      id={id}
      groupId={group}
      savingsPot={id === "new" && kind === "savings" ? pot : undefined}
      kind={kind && Object.hasOwn(KINDS, kind) ? kind : undefined}
      proposed={
        Number.isSafeInteger(amount) && amount >= 0 && amount <= MAX_CENTS
          ? (amount as Cents)
          : undefined
      }
      scope={scope === "month" ? "month" : undefined}
      from={id === "new" ? from : undefined}
      rename={rename === "1"}
      month={asked.success ? asked.data : undefined}
    />
  );
}
