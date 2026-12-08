// A destination whose screen arrives in a later phase: its title and icon, so
// the shell can be navigated. No copy of its own (09-content has none for it).

import type { SymbolName } from "../system/Icon";
import { Screen } from "../system/Screen";
import { EmptyState } from "./EmptyState";

export function PlaceholderScreen({
  title,
  icon,
}: {
  title: string;
  icon: SymbolName;
}) {
  return (
    <Screen title={title} topLevel>
      <EmptyState icon={icon} title={title} />
    </Screen>
  );
}
