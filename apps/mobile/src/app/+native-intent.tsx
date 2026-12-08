// Incoming deep links (expo-router § Customizing links): the quick-add
// shortcut's `pocket://ajouter` (R25, patterns § Quick-add shortcut) opens
// the `/add` route; every other link goes through unchanged.
import { addIntentPath } from "@/ui/add/deep-link";

export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}) {
  try {
    return addIntentPath(path);
  } catch {
    return path;
  }
}
