// A transaction (activity.md § Transaction detail), pushed from Activity's rows.
import type { Id } from "@pocket/shared";
import { useLocalSearchParams } from "expo-router";
import { TransactionScreen } from "@/ui/activity/TransactionScreen";

export default function TransactionRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // The route's segment is the transaction's id; the screen looks it up.
  return <TransactionScreen id={id as Id} />;
}
