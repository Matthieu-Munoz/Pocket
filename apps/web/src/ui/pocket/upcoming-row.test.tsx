import type { Line, UpcomingView } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { UpcomingRow } from "./upcoming-row";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push() {} }),
  usePathname: () => "/",
}));

const line = { id: "l", name: "Électricité" } as unknown as Line;
const view = {
  spoken: "Électricité, 68 euros prévus, à valider aujourd’hui.",
  ring: "dashed",
  metaStart: "À valider",
  metaEnd: ", aujourd’hui",
  icon: "schedule",
  amount: "68 €",
  validate: true,
  validateSpoken: "Valider Électricité",
} as unknown as UpcomingView;

const html = (confirmed = false) =>
  renderToStaticMarkup(
    <UpcomingRow
      line={line}
      group={undefined}
      view={view}
      href="/plan?line=l"
      showValidate
      confirmed={confirmed}
      anchor="--due"
      onValidate={() => {}}
      menu={[{ label: "Pas ce mois-ci" }]}
    />,
  );

describe("UpcomingRow (audit M2)", () => {
  const valider = /<button[^>]*aria-label="Valider Électricité"[^>]*>/.exec(
    html(),
  )?.[0];

  it("_Valider_ takes the meta line's height, so the row keeps the others'", () => {
    // 40px less 2 × 10px: the 20px meta line.
    expect(valider).toContain("h-button");
    expect(valider).toContain("-my-2.5");
  });

  it("keeps its 48px target: the row clips it only while it collapses", () => {
    expect(valider).toContain("touch-target");
    expect(html()).not.toContain("overflow-hidden");
    expect(html(true)).toContain("overflow-hidden");
  });
});
