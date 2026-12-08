import type { Metadata } from "next";
import { Placeholder, placeholderTitle } from "../_placeholder/placeholder";

export const metadata: Metadata = { title: placeholderTitle("/reports") };

/** Not built yet (R5): the destination's placeholder. */
export default function Page() {
  return <Placeholder href="/reports" />;
}
