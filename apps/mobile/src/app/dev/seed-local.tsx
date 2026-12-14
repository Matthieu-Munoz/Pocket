// `pocket://dev/seed-local`: the example world into the phone's local store
// in a dev build (ui/plan/DevSeed.tsx); a release build holds no such page
// (dev/pages.ts) and redirects home.
import { Redirect } from "expo-router";
import { seedLocalPage } from "@/dev/pages";

export default function SeedLocalRoute() {
  const Page = seedLocalPage();
  return Page ? <Page /> : <Redirect href="/" />;
}
