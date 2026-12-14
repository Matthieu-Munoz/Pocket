// Wave 5d: an override in a closed month is read-only and says _Clôturé_
// (plan.md § Month overrides).
import type { Line, LineOverride, MonthKey } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { WithLocalStore } from "@/ui/plan/local-data.testing";
import { SnackbarProvider } from "@/ui/system/snackbar";
import { OverridesSection } from "./overrides-section";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh() {} }) }));

const DEC = "2026-12" as MonthKey;
const NOV = "2026-11" as MonthKey;
const loyer = exampleWorld.lines.find((l) => l.name === "Loyer") as Line;
const at = (month: string, amount: number) =>
  ({ lineId: loyer.id, month: month as MonthKey, amount }) as LineOverride;

describe("Montants différents with a closed month (plan.md § Month overrides)", () => {
  const html = renderToStaticMarkup(
    <WithLocalStore>
      <SnackbarProvider>
        <OverridesSection
          line={loyer}
          overrides={[at("2026-11", 70000), at("2027-01", 0)]}
          month={NOV}
          current={DEC}
          closedMonths={[NOV]}
        />
      </SnackbarProvider>
    </WithLocalStore>,
  );
  const items = [...html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map(
    (m) => m[1] ?? "",
  );

  it("shows the closed month's override with Clôturé, no Supprimer", () => {
    expect(items[0]).toContain("Novembre");
    expect(items[0]).toContain(">Clôturé<");
    expect(items[0]).not.toContain('aria-label="Supprimer"');
  });

  it("keeps Supprimer on an open month's override", () => {
    expect(items[1]).toContain('aria-label="Supprimer"');
    expect(items[1]).not.toContain("Clôturé");
  });
});
