// `pocket://dev/store-bench?mode=…`: the local store's bench in a dev build
// and the emulator's bench release build (ui/sync/StoreBench.tsx); a
// published release build holds no such page (dev/pages.ts) and redirects
// home.
import { Redirect } from "expo-router";
import { storeBenchPage } from "@/dev/pages";

export default function StoreBenchRoute() {
  const Page = storeBenchPage();
  return Page ? <Page /> : <Redirect href="/" />;
}
