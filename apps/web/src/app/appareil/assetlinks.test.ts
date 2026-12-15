// The verified link (owner round 4): Android opens the code's page in Pocket
// only if this file names the certificate the release APK is signed with.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const root = new URL("../../../../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");

describe("/.well-known/assetlinks.json", () => {
  it("names the app and the certificate publish-apk.sh pins", () => {
    const pinned = /^CERT_SHA256=([0-9a-f]{64})$/m.exec(
      read("deploy/publish-apk.sh"),
    )?.[1];
    expect(pinned).toBeDefined();
    const fingerprint = (pinned as string)
      .toUpperCase()
      .replace(/(..)(?=.)/g, "$1:");
    const app = JSON.parse(read("apps/mobile/app.json")).expo.android;
    expect(
      JSON.parse(read("apps/web/public/.well-known/assetlinks.json")),
    ).toEqual([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: app.package,
          sha256_cert_fingerprints: [fingerprint],
        },
      },
    ]);
    expect(app.package).toBe("fr.matthieumnz.pocket");
  });

  it("robots.txt lets Google's verifier read it", () => {
    expect(read("apps/web/public/robots.txt").split("\n")).toContain(
      "Allow: /.well-known/assetlinks.json",
    );
  });
});
