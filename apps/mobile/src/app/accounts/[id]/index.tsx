// An account's detail (accounts.md § Account detail): `/accounts/[id]`.
import type { Id } from "@pocket/shared";
import { useLocalSearchParams } from "expo-router";
import { AccountDetailScreen } from "@/ui/accounts/AccountDetails";

export default function AccountRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AccountDetailScreen id={id as Id} />;
}
