// The history from Comptes is a stack entry. The Activité tab beneath it
// keeps its own search, filters and month.
import { idSchema } from "@pocket/shared";
import { Redirect, useLocalSearchParams } from "expo-router";
import { HistoryScreen } from "@/ui/activity/HistoryScreen";

export default function HistoryRoute() {
  const params = useLocalSearchParams<{
    account?: string | string[];
    pot?: string | string[];
    line?: string | string[];
  }>();
  const kinds = (["account", "pot", "line"] as const).filter(
    (kind) => params[kind] !== undefined,
  );
  const kind = kinds[0];
  if (!kind || kinds.length !== 1) return <Redirect href="/accounts" />;
  const raw = params[kind];
  const id = idSchema.safeParse(
    Array.isArray(raw) && raw.length === 1 ? raw[0] : raw,
  );
  if (!id.success) return <Redirect href="/accounts" />;
  return (
    <HistoryScreen key={`${kind}:${id.data}`} subject={{ kind, id: id.data }} />
  );
}
