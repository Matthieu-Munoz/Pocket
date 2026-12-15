// `pocket://dev/store-bench?mode=…`: the local store's bench in a dev build
// and the emulator's bench release build (ui/sync/StoreBench.tsx), and with
// `mode=views` the shared views timed on the phone (dev/ViewsBench.tsx,
// Phase 7 F2); a published release build holds no such page (dev/pages.ts)
// and redirects home.
import { Redirect, useLocalSearchParams } from "expo-router";
import { storeBenchPage, viewsBenchPage } from "@/dev/pages";

export default function StoreBenchRoute() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const Page = mode === "views" ? viewsBenchPage() : storeBenchPage();
  return Page ? <Page /> : <Redirect href="/" />;
}
