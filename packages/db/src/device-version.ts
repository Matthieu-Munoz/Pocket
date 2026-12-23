/**
 * Diagnostics may include a version, never a free-form client label.
 * Accept Pocket's Android release/build pair and web Git revision. Treat
 * other formats as unknown, including legacy values already in the store.
 */
export function deviceVersion(
  platform: string,
  value: string | null | undefined,
) {
  if (!value || value.length > 40) return null;
  if (platform === "web")
    return /^(?:[0-9a-f]{7,40}|dev)$/.test(value) ? value : null;
  return platform === "android" && /^\d+\.\d+\.\d+(?: \(\d+\))?$/.test(value)
    ? value
    : null;
}
