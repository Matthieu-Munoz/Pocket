// The icon a line shows (D14.6): its own, else its group's. The same rule
// as @pocket/shared's `lineIcon` (ui/group-icons.ts), which the package's
// index doesn't export yet (contract request, D14 x-android-misc): every
// Android tile that draws a line reads it here until it does.
export function lineIcon(
  line: { icon?: string | null },
  group: { icon: string },
): string {
  return line.icon ?? group.icon;
}
