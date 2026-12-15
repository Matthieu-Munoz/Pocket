import { FIRST_MONTH_COPY } from "@pocket/shared";
import type { Metadata } from "next";
import { SetupStepPage } from "../setup-step";

// The restart opens this page too, once setup is done: its own title.
export const metadata: Metadata = { title: FIRST_MONTH_COPY.title };

export default function Page() {
  return <SetupStepPage step="already" />;
}
