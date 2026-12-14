// Dev builds only: the example world into the phone's local store,
// `pocket://dev/seed-local` (ui/plan/DevSeed.tsx). A release build
// redirects home and runs nothing.
import { Redirect } from "expo-router";
import { DevSeed } from "@/ui/plan/DevSeed";

export default function SeedLocalRoute() {
  if (!__DEV__) return <Redirect href="/" />;
  return <DevSeed />;
}
