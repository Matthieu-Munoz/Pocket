// A loan's detail (accounts.md § Loan detail): `/loans/[id]`.
import type { Id } from "@pocket/shared";
import { useLocalSearchParams } from "expo-router";
import { LoanDetailScreen } from "@/ui/accounts/AccountDetails";

export default function LoanRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <LoanDetailScreen id={id as Id} />;
}
