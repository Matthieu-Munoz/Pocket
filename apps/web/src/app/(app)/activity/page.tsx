import type { Metadata } from "next";
import { Placeholder, placeholderTitle } from "../_placeholder/placeholder";

export const metadata: Metadata = { title: placeholderTitle("/activity") };

/** Not built yet (R5): the destination's placeholder. */
export default function Page() {
  return <Placeholder href="/activity" />;
}
