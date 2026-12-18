// `pocket://phrase/verify`, the old three-word check's address
// (recovery-phrase.md § Routes): a link or a reminder made before the words'
// screen became the only step still lands on the words.
import { Redirect } from "expo-router";

export default function VerifyRoute() {
  return <Redirect href="/phrase" />;
}
