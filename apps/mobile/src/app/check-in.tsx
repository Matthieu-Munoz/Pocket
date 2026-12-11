// _Le point de la semaine_ (weekly-check-in.md § Routes): `/check-in`, or
// `/check-in?week=2026-12-07` for the week holding that day. Pushed from
// Home's banner, Activité's `more_vert` and the weekly notification
// (`pocket://point`).
import { useLocalSearchParams } from "expo-router";
import { useCheckInBack } from "@/ui/checkin/back";
import { CheckInScreen } from "@/ui/checkin/CheckInScreen";

export default function CheckInRoute() {
  useCheckInBack();
  const { week } = useLocalSearchParams<{ week?: string | string[] }>();
  const param = Array.isArray(week) ? week[0] : week;
  return <CheckInScreen week={param} />;
}
