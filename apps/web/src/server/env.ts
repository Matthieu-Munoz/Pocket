import "server-only";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

// Getters: read at request time, so `next build` needs none of these.
export const env = {
  get DATABASE_URL() {
    return required("DATABASE_URL");
  },
  /** scrypt hash of the owner's password, set with `pnpm auth:set-password`. */
  get POCKET_PASSWORD_HASH() {
    return required("POCKET_PASSWORD_HASH");
  },
  APP_VERSION: process.env.APP_VERSION ?? "dev",
};
