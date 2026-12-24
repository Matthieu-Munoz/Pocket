import type { Metadata } from "next";
import { SetupStepPage } from "../setup-step";
import { STEP_TITLES } from "../setup-steps";

export const metadata: Metadata = { title: STEP_TITLES["start-day"] };

export default function Page() {
  return <SetupStepPage step="start-day" />;
}
