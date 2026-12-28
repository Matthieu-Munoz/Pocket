import { redirect } from "next/navigation";

/** An older app's step (onboarding design § Setup): a setup left there reopens at the plan. */
export default function Page() {
  redirect("/setup/lines");
}
