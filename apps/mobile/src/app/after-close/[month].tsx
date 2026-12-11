// Activity filtered to _Ajoutée après clôture_ for a closed month, pushed
// from the closed summary's _Modifié après clôture_: `/after-close/2026-11`.
// Back returns to the summary (activity.md, month-close.md § Closed month).
import { type MonthKey, monthKeySchema } from "@pocket/shared";
import { useLocalSearchParams } from "expo-router";
import { AfterCloseScreen } from "@/ui/activity/AfterCloseScreen";

export default function AfterCloseRoute() {
  const raw = useLocalSearchParams<{ month?: string | string[] }>();
  const parsed = monthKeySchema.safeParse(
    Array.isArray(raw.month) ? raw.month[0] : raw.month,
  );
  const month: MonthKey | null = parsed.success ? parsed.data : null;
  return <AfterCloseScreen month={month} />;
}
