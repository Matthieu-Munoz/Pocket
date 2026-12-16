// Use the browser's generated tokens without shipping a second copy of
// the curves in route JS. Scheme changes leave the timings unchanged.
const values: Record<string, string> = {};
function token(key: string) {
  values[key] ||= getComputedStyle(document.documentElement)
    .getPropertyValue(key)
    .trim();
  return values[key];
}
export function clockValue(key: string) {
  return typeof document === "undefined" ? 0 : Number.parseFloat(token(key));
}
export function webSpring(
  name:
    | "effects-default"
    | "spatial-fast"
    | "spatial-default"
    | "standard-spatial-default",
) {
  const easing = token(`--easing-${name}`);
  return {
    duration: clockValue(`--duration-${name}`),
    easing: CSS.supports("animation-timing-function", easing)
      ? easing
      : token(`--easing-${name}-fallback`) || "ease-out",
  };
}
