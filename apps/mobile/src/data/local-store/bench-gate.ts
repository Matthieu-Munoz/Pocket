// Whether the store bench may run: a development build, or a release build
// made for the emulator with `EXPO_PUBLIC_POCKET_BENCH=1` (inlined at build
// time; the published APK never sets it), so cold start is timed on release
// code. Anything else: no bench.
export function benchAllowed(
  dev: boolean,
  flag: string | undefined = process.env.EXPO_PUBLIC_POCKET_BENCH,
): boolean {
  return dev || flag === "1";
}
