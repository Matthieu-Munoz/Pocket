// A new pot (accounts.md § Routes): `/pots/new`, `?account=<id>` to start
// in that savings account.
import type { Id } from "@pocket/shared";
import { useLocalSearchParams } from "expo-router";
import { PotFormScreen } from "@/ui/accounts/AccountForms";

export default function NewPotRoute() {
  const { account } = useLocalSearchParams<{ account?: string }>();
  return (
    <PotFormScreen mode="new" accountId={account ? (account as Id) : null} />
  );
}
