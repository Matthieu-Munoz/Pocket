import { type Cents, type LineKind, MAX_CENTS } from "@pocket/shared";
import { useLocalSearchParams } from "expo-router";
import { KINDS } from "@/ui/plan/board-data";
import { LineEditorScreen } from "@/ui/plan/LineEditorScreen";

export default function LineRoute() {
  const { id, group, kind, pot, proposed } = useLocalSearchParams<{
    id: string;
    group?: string;
    kind?: LineKind;
    pot?: string;
    proposed?: string;
  }>();
  const amount = Number(proposed);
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
    />
  );
}
