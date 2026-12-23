// Step 4's boxes on the web (setup.md § Step 4; audit S10, SY-36): a group
// that holds lines can't be unticked and says why.
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { WithLocalStore } from "@/ui/plan/local-data.testing";
import { GroupsStep } from "./groups-step";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push() {}, replace() {}, refresh() {} }),
}));

const loyer = exampleWorld.lines.find((l) => l.id === exampleIds.lines.loyer);
if (!loyer) throw new Error("no Loyer");
const html = renderToStaticMarkup(
  <WithLocalStore>
    <GroupsStep
      today={"2026-12-10" as never}
      current={"2026-12" as never}
      rules={exampleWorld.rules}
      accounts={[]}
      pots={[]}
      groups={exampleWorld.groups}
      lines={[loyer, { ...loyer, id: "l2" as never }]}
      overrides={[]}
      defaultAccountId={null}
    />
  </WithLocalStore>,
);
const rows = html.split("<li>").slice(1);

describe("setup step 4's boxes", () => {
  it("the group with two lines is locked and says so; the others say nothing", () => {
    const locked = rows.filter((r) => /<input[^>]*disabled=""/.test(r));
    expect(locked).toHaveLength(1);
    expect(locked[0]).toContain("Logement");
    // Shown under the name, and read with the box.
    expect(locked[0]?.split("Utilisé par 2 lignes")).toHaveLength(3);
    for (const row of rows.filter((r) => !locked.includes(r)))
      expect(row).not.toContain("Utilisé par");
  });
});
