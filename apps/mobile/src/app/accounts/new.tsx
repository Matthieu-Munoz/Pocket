// A new account (accounts.md § Routes): `/accounts/new?type=current|savings|
// mealVoucher|cash|loan`; a missing or unknown type is a current account.
import { ACCOUNT_KINDS, type AccountKind } from "@pocket/shared";
import { useLocalSearchParams } from "expo-router";
import { AccountFormScreen } from "@/ui/accounts/AccountForms";

export default function NewAccountRoute() {
  const { type } = useLocalSearchParams<{ type?: string }>();
  const kind = (ACCOUNT_KINDS as readonly string[]).includes(type ?? "")
    ? (type as AccountKind)
    : "current";
  return <AccountFormScreen mode="new" kind={kind} />;
}
