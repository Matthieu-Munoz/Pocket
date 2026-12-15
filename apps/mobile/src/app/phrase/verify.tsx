// The old three-word check's address: the words' screen is the only step
// (recovery-phrase.md).
import { Redirect } from "expo-router";

export default function VerifyRoute() {
  return <Redirect href="/phrase" />;
}
