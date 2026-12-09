// The line editor (plan.md § Routes): `/plan/line/[id]` edits a line,
// `/plan/line/new?group=<id>` creates one in that group.
import { useLocalSearchParams } from "expo-router";
import { LineEditorScreen } from "@/ui/plan/LineEditorScreen";

export default function LineRoute() {
  const { id, group } = useLocalSearchParams<{ id: string; group?: string }>();
  return <LineEditorScreen id={id} groupId={group} />;
}
