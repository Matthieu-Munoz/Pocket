// The month close (month-close.md § Routes): `/close/2026-11`, pushed from
// Home's _Novembre est terminé_ banner and its hero's _Clôturer novembre_ /
// _Voir la clôture_. The same route shows the read-only summary once the
// month is closed.
import { useLocalSearchParams } from "expo-router";
import { CloseScreen } from "@/ui/close/CloseScreen";

export default function CloseRoute() {
  const { month } = useLocalSearchParams<{ month?: string | string[] }>();
  const param = Array.isArray(month) ? (month[0] ?? "") : (month ?? "");
  return <CloseScreen month={param} />;
}
