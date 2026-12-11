// What a reminder's link needs from the phone's data (setup's state, the
// month to close), once the cache is read. Only the reminders' links wait for
// it: the Add shortcut's never does.
import { dataStore } from "@/data/device";
import { deviceToday } from "@/data/today";
import { type LinkContext, linkContext } from "./links";

export async function currentLinkContext(): Promise<LinkContext> {
  const store = dataStore();
  await store.start();
  return linkContext(store.getLocal().data, deviceToday());
}
