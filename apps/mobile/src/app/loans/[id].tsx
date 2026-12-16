import type { Id } from "@pocket/shared";
import { Redirect, useLocalSearchParams } from "expo-router";
import { loanRoute } from "@/ui/accounts/routes";

export default function LoanRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={loanRoute(id as Id)} />;
}
