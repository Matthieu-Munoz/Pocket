// The server's environment (local-first plan, Task K1 Step 4): the accounts
// variables, and the development-only doors refused in production.
import { afterEach, describe, expect, it, vi } from "vitest";
import { assertSafeEnv, env, warnUnsetEnv } from "./env";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("assertSafeEnv", () => {
  it("throws when POCKET_DEV_SIGN_IN is on in production", () => {
    expect(() =>
      assertSafeEnv({ NODE_ENV: "production", POCKET_DEV_SIGN_IN: "1" }),
    ).toThrow(/POCKET_DEV_SIGN_IN/);
  });

  it("throws when POCKET_DEV_KEY is set in production", () => {
    expect(() =>
      assertSafeEnv({ NODE_ENV: "production", POCKET_DEV_KEY: "dGVzdA" }),
    ).toThrow(/POCKET_DEV_KEY/);
  });

  it("names both when both are set", () => {
    expect(() =>
      assertSafeEnv({
        NODE_ENV: "production",
        POCKET_DEV_SIGN_IN: "true",
        POCKET_DEV_KEY: "dGVzdA",
      }),
    ).toThrow(/POCKET_DEV_SIGN_IN.*POCKET_DEV_KEY/);
  });

  it("lets production start without them, or with them off or empty", () => {
    expect(() => assertSafeEnv({ NODE_ENV: "production" })).not.toThrow();
    expect(() =>
      assertSafeEnv({
        NODE_ENV: "production",
        POCKET_DEV_SIGN_IN: "0",
        POCKET_DEV_KEY: "",
      }),
    ).not.toThrow();
  });

  it("lets development and tests use them", () => {
    for (const NODE_ENV of ["development", "test", undefined]) {
      expect(() =>
        assertSafeEnv({
          NODE_ENV,
          POCKET_DEV_SIGN_IN: "1",
          POCKET_DEV_KEY: "dGVzdA",
        }),
      ).not.toThrow();
    }
  });
});

describe("env", () => {
  it("reads the Google client ids; Android's as a list", () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "web.apps.googleusercontent.com");
    vi.stubEnv(
      "GOOGLE_ANDROID_CLIENT_IDS",
      " release.apps.googleusercontent.com, debug.apps.googleusercontent.com ,",
    );
    expect(env.GOOGLE_CLIENT_ID).toBe("web.apps.googleusercontent.com");
    expect(env.GOOGLE_ANDROID_CLIENT_IDS).toEqual([
      "release.apps.googleusercontent.com",
      "debug.apps.googleusercontent.com",
    ]);
  });

  it("requires the secrets when they are read, not before", () => {
    vi.stubEnv("AUTH_COOKIE_SECRET", "");
    vi.stubEnv("IP_HASH_SALT", "");
    vi.stubEnv("GOOGLE_CLIENT_ID", "");
    expect(() => env.AUTH_COOKIE_SECRET).toThrow(/AUTH_COOKIE_SECRET/);
    expect(() => env.IP_HASH_SALT).toThrow(/IP_HASH_SALT/);
    expect(() => env.GOOGLE_CLIENT_ID).toThrow(/GOOGLE_CLIENT_ID/);
    vi.stubEnv("AUTH_COOKIE_SECRET", "s3cr3t");
    expect(env.AUTH_COOKIE_SECRET).toBe("s3cr3t");
  });

  it("reads the sign-up allowlist as lower-case emails, empty by default", () => {
    vi.stubEnv("POCKET_SIGNUP_ALLOWLIST", "");
    expect(env.POCKET_SIGNUP_ALLOWLIST).toEqual([]);
    vi.stubEnv(
      "POCKET_SIGNUP_ALLOWLIST",
      "Owner@Example.fr, second@example.fr",
    );
    expect(env.POCKET_SIGNUP_ALLOWLIST).toEqual([
      "owner@example.fr",
      "second@example.fr",
    ]);
  });

  it("caps users at 50 unless told otherwise", () => {
    vi.stubEnv("POCKET_MAX_USERS", "");
    expect(env.POCKET_MAX_USERS).toBe(50);
    vi.stubEnv("POCKET_MAX_USERS", "2");
    expect(env.POCKET_MAX_USERS).toBe(2);
    vi.stubEnv("POCKET_MAX_USERS", "beaucoup");
    expect(() => env.POCKET_MAX_USERS).toThrow(/POCKET_MAX_USERS/);
  });

  it("reads the dev doors: the sign-in as a flag, the key as a value", () => {
    vi.stubEnv("POCKET_DEV_SIGN_IN", "");
    vi.stubEnv("POCKET_DEV_KEY", "");
    expect(env.POCKET_DEV_SIGN_IN).toBe(false);
    expect(env.POCKET_DEV_KEY).toBeNull();
    for (const off of ["0", "false", "FALSE"]) {
      vi.stubEnv("POCKET_DEV_SIGN_IN", off);
      expect(env.POCKET_DEV_SIGN_IN, off).toBe(false);
    }
    vi.stubEnv("POCKET_DEV_SIGN_IN", "1");
    vi.stubEnv("POCKET_DEV_KEY", "dGVzdA");
    expect(env.POCKET_DEV_SIGN_IN).toBe(true);
    expect(env.POCKET_DEV_KEY).toBe("dGVzdA");
  });

  it("never lets production read a dev door as on", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("POCKET_DEV_SIGN_IN", "1");
    vi.stubEnv("POCKET_DEV_KEY", "dGVzdA");
    expect(env.POCKET_DEV_SIGN_IN).toBe(false);
    expect(env.POCKET_DEV_KEY).toBeNull();
  });
});

describe("POCKET_CONTACT_EMAIL: the privacy page's contact", () => {
  it("reads a valid address, trimmed, and nothing else", () => {
    vi.stubEnv("POCKET_CONTACT_EMAIL", "  vie-privee@example.fr ");
    expect(env.POCKET_CONTACT_EMAIL).toBe("vie-privee@example.fr");
    vi.stubEnv("POCKET_CONTACT_EMAIL", "pas une adresse");
    expect(env.POCKET_CONTACT_EMAIL).toBeNull();
    vi.stubEnv("POCKET_CONTACT_EMAIL", "");
    expect(env.POCKET_CONTACT_EMAIL).toBeNull();
  });

  it("warns at a production start without it, and lets the server start", () => {
    const warn = vi.fn();
    warnUnsetEnv(
      { NODE_ENV: "production", POCKET_LEGACY_READ_ONLY: "1" },
      warn,
    );
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toMatch(/POCKET_CONTACT_EMAIL/);
    warn.mockClear();
    warnUnsetEnv(
      {
        NODE_ENV: "production",
        POCKET_LEGACY_READ_ONLY: "1",
        POCKET_CONTACT_EMAIL: "pas une adresse",
      },
      warn,
    );
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("stays quiet with an address, or outside production", () => {
    const warn = vi.fn();
    warnUnsetEnv(
      {
        NODE_ENV: "production",
        POCKET_LEGACY_READ_ONLY: "1",
        POCKET_CONTACT_EMAIL: "vie-privee@example.fr",
      },
      warn,
    );
    warnUnsetEnv({ NODE_ENV: "development" }, warn);
    warnUnsetEnv({}, warn);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe("warnUnsetEnv: the legacy routes' switch (Phase 7, S1)", () => {
  const start = (value: string | undefined) => {
    const warn = vi.fn();
    warnUnsetEnv(
      {
        NODE_ENV: "production",
        POCKET_CONTACT_EMAIL: "vie-privee@example.fr",
        POCKET_LEGACY_READ_ONLY: value,
      },
      warn,
    );
    return warn;
  };

  it("warns at a production start with the legacy routes opened (0)", () => {
    const warn = start("0");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toMatch(/POCKET_LEGACY_READ_ONLY/);
  });

  it("stays quiet with any other value: they are closed", () => {
    for (const value of [undefined, "", "1", "false"]) {
      expect(start(value), String(value)).not.toHaveBeenCalled();
    }
  });
});
