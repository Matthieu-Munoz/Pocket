import { type Health, healthSchema } from "@pocket/shared";

// Set EXPO_PUBLIC_API_URL in apps/mobile/.env (see .env.example).
// The Android emulator reaches the host machine at 10.0.2.2.
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? "https://pocket.matthieu-mnz.fr";

export async function fetchHealth(): Promise<Health> {
  const res = await fetch(`${API_URL}/api/health`);
  return healthSchema.parse(await res.json());
}
