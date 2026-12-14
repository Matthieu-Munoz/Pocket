// What a reminder's link needs from the phone's data (setup's state, the
// month to close), once the local store is open. Only the reminders' links
// wait for it: the Add shortcut's never does.
import { deviceToday } from "@/data/today";
import { type LinkContext, linkContext } from "./links";
import { phoneData } from "./phone-data";

export async function currentLinkContext(): Promise<LinkContext> {
  return linkContext(await phoneData(), deviceToday());
}
