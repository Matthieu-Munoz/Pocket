// A pot's detail (accounts.md § Pot detail): `/pots/[id]`.
import type { Id } from "@pocket/shared";
import { useLocalSearchParams } from "expo-router";
import { PotDetailScreen } from "@/ui/accounts/AccountDetails";

export default function PotRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PotDetailScreen id={id as Id} />;
}
