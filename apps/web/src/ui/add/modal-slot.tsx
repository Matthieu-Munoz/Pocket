"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Shows the intercepted Add only while the URL is `/add`. A parallel slot
 * keeps its last content through client navigations it doesn't match; the
 * usual catch-all page that clears it would also claim `/kit` and `/setup/*`
 * (outside the `(app)` group) under Next 16's strict route matching.
 */
export function OnlyOnAdd({ children }: { children: ReactNode }) {
  return usePathname() === "/add" ? children : null;
}
