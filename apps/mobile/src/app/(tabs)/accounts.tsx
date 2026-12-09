// Comptes (bars spec § Header, Comptes): its header, the title with _Soldes
// au 10 déc._ under it (the sync segment after it, _· hors ligne_ offline);
// no capsule, because balances aren't monthly, and no `more_vert` until the
// screen has a menu. The content is a placeholder until Phase 4.
import { balancesAsOf } from "@pocket/shared";
import { useLocalData } from "@/data/local";
import { deviceToday } from "@/data/today";
import { TitleHeader } from "@/ui/bars/Headers";
import { COPY } from "@/ui/copy";
import { PlaceholderScreen } from "@/ui/pocket/Placeholder";

export default function AccountsTab() {
  const { data } = useLocalData();
  return (
    <PlaceholderScreen
      tab="accounts"
      icon="account_balance_wallet"
      header={
        <TitleHeader
          title={COPY.tabs.accounts}
          subtitle={balancesAsOf(deviceToday())}
          sync={data}
        />
      }
    />
  );
}
