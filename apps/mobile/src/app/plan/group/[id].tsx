// The group editor (plan.md § Routes): a sheet over Plan, declared as a
// transparent modal in the root layout. `/plan/group/new` creates a group.
import { useLocalSearchParams } from "expo-router";
import { GroupSheetRoute } from "@/ui/plan/GroupSheetRoute";

export default function GroupRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <GroupSheetRoute id={id} />;
}
