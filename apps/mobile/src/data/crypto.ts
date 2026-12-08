// Hermes has no Web Crypto, and `newId()` (@pocket/shared) draws its random
// bits from `globalThis.crypto.getRandomValues`: without this, every save,
// delete and undo throws before it reaches the queue. Imported first by the
// root layout. Leaves a real Web Crypto alone (tests run in Node).
import { getRandomValues } from "expo-crypto";

type RandomSource = { getRandomValues: typeof getRandomValues };

export function installCrypto(
  target: { crypto?: Partial<RandomSource> } = globalThis as never,
): void {
  if (typeof target.crypto?.getRandomValues === "function") return;
  target.crypto = { ...(target.crypto ?? {}), getRandomValues };
}

installCrypto();
