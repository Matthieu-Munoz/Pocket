import { redirect } from "next/navigation";

/** /phrase/verify, the old three-word check: the words' screen is the only step (recovery-phrase.md). */
export function GET() {
  redirect("/phrase");
}
