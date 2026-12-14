// The cookie that carries this browser's public device key (not a secret),
// so the server registers the browser before the first page after a
// sign-in renders (root.tsx). Safe for server and client.

/** The browser's public key (base64url). */
export const DEVICE_KEY_COOKIE = "pocket_device_key";

/** The cookie as `document.cookie` takes it (a year; the public key only). */
export function deviceKeyCookie(publicKey: string, secure: boolean): string {
  return `${DEVICE_KEY_COOKIE}=${publicKey}; Path=/; Max-Age=31536000; SameSite=Lax${secure ? "; Secure" : ""}`;
}
