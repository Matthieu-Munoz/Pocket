// `pocket://dev/pair?payload=…`: the pairing door's page in a dev build
// (keys/screens/DevPairScreen.tsx); a release build holds no such page
// (dev/pages.ts) and redirects home.
import { Redirect } from "expo-router";
import { devPairPage } from "@/dev/pages";

export default function DevPairRoute() {
  const Page = devPairPage();
  return Page ? <Page /> : <Redirect href="/" />;
}
