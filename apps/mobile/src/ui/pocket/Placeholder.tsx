// A destination whose screen arrives in a later phase (R5; pocket-components
// § Empty state, Content): the Empty state screen variant with the
// destination's navigation icon and one sentence, no action. The top app bar
// keeps the destination's title, so the headline is the sentence, never the
// title again (one heading per text for TalkBack). Home has no title: its
// bar carries no title text, so its placeholder has no bar and no swipe.

import type { SymbolName } from "../system/Icon";
import { Screen } from "../system/Screen";
import { EmptyState } from "./EmptyState";

/** 09-content § Empty states: a destination not built yet. */
export const PLACEHOLDER_SENTENCE = "Cet écran arrive bientôt.";

export function PlaceholderScreen({
  title,
  icon,
}: {
  /** The destination's title in its top app bar; none on Home. */
  title?: string;
  icon: SymbolName;
}) {
  return (
    <Screen title={title} topLevel>
      <EmptyState icon={icon} title={PLACEHOLDER_SENTENCE} />
    </Screen>
  );
}
