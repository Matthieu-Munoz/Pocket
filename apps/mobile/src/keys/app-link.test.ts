// The code's address opens Pocket (owner round 4): app.json's verified link
// covers the code's page and nothing else of the site.
import { readFileSync } from "node:fs";
import { PAIRING_PATH } from "@pocket/shared";
import { expect, it } from "vitest";

it("app.json: one verified intent filter, for the code's page only", () => {
  const { expo } = JSON.parse(
    readFileSync(new URL("../../app.json", import.meta.url), "utf8"),
  );
  expect(expo.android.intentFilters).toEqual([
    {
      action: "VIEW",
      autoVerify: true,
      data: [{ scheme: "https", host: "pocket-app.fr", path: PAIRING_PATH }],
      category: ["BROWSABLE", "DEFAULT"],
    },
  ]);
});
