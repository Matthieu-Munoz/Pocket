// Who the legacy tables belong to, by address (./owner.ts). Its own file, with
// no `server-only`: the purge script reads it under plain Node.

/** The legacy owner's email, lower case; null when neither variable names one. */
export function legacyOwnerEmail(
  vars: Record<string, string | undefined> = process.env,
): string | null {
  const explicit = vars.POCKET_LEGACY_OWNER?.trim().toLowerCase();
  if (explicit) return explicit;
  const first = (vars.POCKET_SIGNUP_ALLOWLIST ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .find((e) => e !== "");
  return first ?? null;
}
