// Dev builds only (and the emulator's bench release build): the local
// store's bench, `pocket://dev/store-bench?mode=…` (ui/sync/StoreBench.tsx).
// A published release build redirects home and runs nothing.
import { Redirect } from "expo-router";
import { benchAllowed } from "@/data/local-store/bench-gate";
import { StoreBench } from "@/ui/sync/StoreBench";

export default function StoreBenchRoute() {
  if (!benchAllowed(__DEV__)) return <Redirect href="/" />;
  return <StoreBench />;
}
