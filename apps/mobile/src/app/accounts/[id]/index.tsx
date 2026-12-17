// An account's detail (accounts.md § Account detail): `/accounts/[id]`.
import type { Id } from "@pocket/shared";
import { useLocalSearchParams } from "expo-router";
import { ComptesDetail } from "@/ui/accounts/ComptesDetail";

export default function AccountRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ComptesDetail kind="account" id={id as Id} />;
}
