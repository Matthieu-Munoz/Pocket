import { describe, expect, it } from "vitest";
import { REVOKED_ROUTE, revokedView } from "./revoked-model";

describe("a revoked phone (devices.md § This phone revoked)", () => {
  it("says so as the web does for a browser, with its two actions", () => {
    expect(revokedView()).toEqual({
      title: "Ce téléphone a été retiré de ton Pocket.",
      addAgain: { label: "L’ajouter à nouveau", href: "/sign-in" },
      signOut: "Se déconnecter",
    });
  });

  it("is its own route, not the expired session's sign-in note", () => {
    expect(REVOKED_ROUTE).toBe("/revoked");
  });
});
