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
  APP_VERSION: process.env.APP_VERSION ?? "dev",
};
