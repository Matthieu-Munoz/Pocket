// `pocket://dev/views-bench`: the shared views timed on the phone (Phase 7,
// F2) over the store bench's records (seed them first with
// `pocket://dev/store-bench?mode=seed&n=10000`); a published release build
// holds no such page (dev/pages.ts) and redirects home.
import { Redirect } from "expo-router";
import { viewsBenchPage } from "@/dev/pages";

export default function ViewsBenchRoute() {
  const Page = viewsBenchPage();
  return Page ? <Page /> : <Redirect href="/" />;
}
