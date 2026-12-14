// Sign-in and session contracts (accounts plan, Task O2; local-first K1).
import { describe, expect, it } from "vitest";
import {
  devSignInRequestSchema,
  googleTokenRequestSchema,
  SESSION_COOKIE,
  sessionResponseSchema,
  signInResponseSchema,
  userSchema,
} from "./auth";

const user = {
  id: "01938a6e-7c1a-7d3e-9f00-1234567890ab",
  name: "Matthieu",
  email: "owner@example.fr",
  pictureUrl: "https://lh3.googleusercontent.com/a/photo",
};

describe("auth contracts", () => {
  it("the cookie is pocket_session", () => {
    expect(SESSION_COOKIE).toBe("pocket_session");
  });

  it("a user has an id, a name, an email and a picture URL or null", () => {
    expect(userSchema.parse(user)).toEqual(user);
    expect(
      userSchema.parse({ ...user, pictureUrl: null }).pictureUrl,
    ).toBeNull();
    expect(
      userSchema.safeParse({ ...user, email: "pas un email" }).success,
    ).toBe(false);
    expect(userSchema.safeParse({ ...user, pictureUrl: "photo" }).success).toBe(
      false,
    );
    expect(userSchema.safeParse({ ...user, id: "42" }).success).toBe(false);
  });

  it("the token request needs a token, a 16+ character nonce and a client, web or mobile", () => {
    const ok = { idToken: "eyJ.x.y", nonce: "n".repeat(16), client: "mobile" };
    expect(googleTokenRequestSchema.parse(ok)).toEqual(ok);
    expect(googleTokenRequestSchema.parse({ ...ok, client: "web" })).toEqual({
      ...ok,
      client: "web",
    });
    expect(
      googleTokenRequestSchema.safeParse({ ...ok, nonce: "short" }).success,
    ).toBe(false);
    expect(
      googleTokenRequestSchema.safeParse({ ...ok, client: "tv" }).success,
    ).toBe(false);
    expect(
      googleTokenRequestSchema.safeParse({ ...ok, idToken: "" }).success,
    ).toBe(false);
  });

  it("the dev sign-in takes an email and a client", () => {
    expect(
      devSignInRequestSchema.safeParse({
        email: "dev@pocket.test",
        client: "web",
      }).success,
    ).toBe(true);
    expect(
      devSignInRequestSchema.safeParse({ email: "dev", client: "web" }).success,
    ).toBe(false);
    expect(
      devSignInRequestSchema.safeParse({
        email: "dev@pocket.test",
        client: "tv",
      }).success,
    ).toBe(false);
  });

  it("a sign-in answers the session's end, the user, and maybe a token", () => {
    const web = {
      client: "web",
      expiresAt: "2027-01-11T10:00:00.000Z",
      user,
      deletionCancelled: false,
    };
    expect(signInResponseSchema.parse(web)).toEqual(web);
    const mobile = { ...web, client: "mobile", token: "tok" };
    expect(signInResponseSchema.parse(mobile)).toEqual(mobile);
    expect(signInResponseSchema.safeParse({ ...web, token: "" }).success).toBe(
      false,
    );
    expect(
      signInResponseSchema.safeParse({ ...web, deletionCancelled: undefined })
        .success,
    ).toBe(false);
  });

  it("the session names its device once registered", () => {
    const s = {
      client: "mobile",
      expiresAt: "2027-12-12T10:00:00.000Z",
      user,
      deviceId: null,
    };
    expect(sessionResponseSchema.parse(s)).toEqual(s);
    expect(
      sessionResponseSchema.safeParse({ ...s, deviceId: user.id }).success,
    ).toBe(true);
    expect(
      sessionResponseSchema.safeParse({ ...s, deviceId: undefined }).success,
    ).toBe(false);
  });
});
