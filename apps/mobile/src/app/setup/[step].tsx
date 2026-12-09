// Premiers pas (setup.md): `/setup/[step]` with steps `start-day`,
// `accounts`, `pots`, `groups`, `lines`, `already`. The navigation bar is
// hidden: setup is a stack over the tabs.
import { useLocalSearchParams } from "expo-router";
import { SetupScreen } from "@/ui/setup/SetupScreen";

export default function SetupRoute() {
  const { step } = useLocalSearchParams<{ step: string }>();
  return <SetupScreen param={step} />;
}
