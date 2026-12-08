// The empty state's variants (pocket-components § Empty state): the screen
// variant draws the pocket composition over a centered heading; the section
// variant is the sentence alone, inline in a list, start aligned.
import type { TypeRole } from "@pocket/tokens";

export type EmptyStateVariant = "screen" | "section";

export type EmptyStateLook = {
  pocket: boolean;
  role: TypeRole;
  color: "onSurface" | "onSurfaceVariant";
  align: "center" | "left";
  heading: boolean;
};

export function emptyStateLook(variant: EmptyStateVariant): EmptyStateLook {
  return variant === "section"
    ? {
        pocket: false,
        role: "bodyMedium",
        color: "onSurfaceVariant",
        align: "left",
        heading: false,
      }
    : {
        pocket: true,
        role: "headlineSmall",
        color: "onSurface",
        align: "center",
        heading: true,
      };
}
