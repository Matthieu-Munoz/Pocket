// Incoming deep links (expo-router § Customizing links): the quick-add
// shortcut's `pocket://ajouter` (R25, patterns § Quick-add shortcut) opens
// the `/add` route; the reminders' `pocket://point` the weekly check-in and
// `pocket://cloture` the close of the earliest past month not closed, or
// setup while it isn't finished (patterns § Tapping a notification); every
// other link goes through unchanged. A link only opens a screen.
import { currentLinkContext } from "@/notifications/link-context";
import { reminderLinkOf, reminderPath } from "@/notifications/links";
import { addIntentPath } from "@/ui/add/deep-link";

export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}): string | Promise<string> {
  try {
    const link = reminderLinkOf(path);
    if (link) {
      // Only these wait for the phone's data; the shortcut never does.
      return currentLinkContext()
        .then((ctx) => reminderPath(link, ctx))
        .catch(() => path);
    }
    return addIntentPath(path);
  } catch {
    return path;
  }
}
