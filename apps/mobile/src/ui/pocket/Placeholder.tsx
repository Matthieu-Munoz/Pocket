// A destination whose screen arrives in a later phase (R5; pocket-components
// § Empty state, Content): the Empty state screen variant with the
// destination's navigation icon and one sentence, no action, under the
// tab's own header (bars spec § Header, Comptes: the title is the page's
// heading, so the headline is the sentence, never the title again).

import type { ReactNode } from "react";
import type { TabName } from "../bars/dock-geometry";
import type { SymbolName } from "../system/Icon";
import { Screen } from "../system/Screen";
import { EmptyState } from "./EmptyState";

/** 09-content § Empty states: a destination not built yet. */
export const PLACEHOLDER_SENTENCE = "Cet écran arrive bientôt.";

export function PlaceholderScreen({
  header,
  tab,
  icon,
}: {
  /** The tab's header (`ui/bars/Headers.tsx`). */
  header: ReactNode;
  tab: TabName;
  icon: SymbolName;
}) {
  return (
    <Screen header={header} tab={tab}>
      <EmptyState icon={icon} title={PLACEHOLDER_SENTENCE} />
    </Screen>
  );
}
