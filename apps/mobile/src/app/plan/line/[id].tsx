// The line editor (plan.md § Routes): `/plan/line/[id]` edits a line,
// `/plan/line/new?group=<id>` creates one in that group.
import { useLocalSearchParams } from "expo-router";
import { LineEditorScreen } from "@/ui/plan/LineEditorScreen";

export default function LineRoute() {
  const { id, group, kind, pot } = useLocalSearchParams<{
    id: string;
    group?: string;
    kind?: string;
    pot?: string;
  }>();
  return (
    <LineEditorScreen
      id={id}
      groupId={group}
      savingsPot={id === "new" && kind === "savings" ? pot : undefined}
    />
  );
}
