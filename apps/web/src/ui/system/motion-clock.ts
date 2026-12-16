// Minification can turn 165ms into .165s. WAAPI and JS timers both use
// milliseconds. Unitless values such as the stagger cap keep their scale.
export function clockValue(key: string) {
  if (typeof document === "undefined") return 0;
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue(key)
    .trim();
  return (
    Number.parseFloat(raw) *
    (raw.endsWith("s") && !raw.endsWith("ms") ? 1000 : 1)
  );
}
