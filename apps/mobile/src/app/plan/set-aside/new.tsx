// _Provision_ (plan.md § Set-aside (provision)): from Plan's _Ajouter_ menu,
// or `?bill=<id>` from a bill's editor (_Mettre de côté chaque mois_).
import { useLocalSearchParams } from "expo-router";
import { SetAsideScreen } from "@/ui/plan/SetAsideScreen";

export default function SetAsideRoute() {
  const { bill } = useLocalSearchParams<{ bill?: string }>();
  return <SetAsideScreen billId={bill} />;
}
