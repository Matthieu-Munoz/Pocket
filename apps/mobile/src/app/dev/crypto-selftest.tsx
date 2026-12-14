// `pocket://dev/crypto-selftest`: the crypto vectors on this phone's
// provider in a dev build (crypto/SelfTestScreen.tsx); a release build holds
// no such page (dev/pages.ts) and redirects home.
import { Redirect } from "expo-router";
import { cryptoSelfTestPage } from "@/dev/pages";

export default function CryptoSelfTestRoute() {
  const Page = cryptoSelfTestPage();
  return Page ? <Page /> : <Redirect href="/" />;
}
