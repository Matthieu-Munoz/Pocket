// Edit an account (accounts.md § Routes): `/accounts/[id]/edit`.
import type { Id } from "@pocket/shared";
import { useLocalSearchParams } from "expo-router";
import { AccountFormScreen } from "@/ui/accounts/AccountForms";

export default function EditAccountRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AccountFormScreen mode="edit" id={id as Id} />;
}
