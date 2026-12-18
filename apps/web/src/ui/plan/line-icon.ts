/**
 * The icon a line shows (D14.6): its own, else its group's. The same rule
 * as `lineIcon` in `@pocket/shared` (ui/group-icons.ts), which the package's
 * index doesn't export yet; switch to it once it does.
 */
export function lineIcon(
  line: { icon?: string | null } | undefined | null,
  group: { icon: string },
): string {
  return line?.icon ?? group.icon;
}
