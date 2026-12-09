import type { Line, LineOverride, MonthKey } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SnackbarProvider } from "@/ui/system/snackbar";
import { OverridesSection } from "./overrides-section";

vi.mock("@/ui/pocket/use-online", async (original) => ({
  ...(await original<typeof import("@/ui/pocket/use-online")>()),
  useOnline: () => false,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh() {} }) }));

const DEC = "2026-12" as MonthKey;
const loyer = exampleWorld.lines.find((l) => l.name === "Loyer") as Line;
const override: LineOverride = {
  lineId: loyer.id,
  month: "2027-01" as MonthKey,
  amount: 0,
} as LineOverride;

describe("Montants différents offline (patterns § Web: online only)", () => {
  const html = renderToStaticMarkup(
    <SnackbarProvider>
      <OverridesSection
        line={loyer}
        overrides={[override]}
        month={DEC}
        current={DEC}
      />
    </SnackbarProvider>,
  );
  const button = (label: string) =>
    new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`).exec(html)?.[0] ??
    new RegExp(`<button[^>]*>(?:(?!</button>).)*${label}`).exec(html)?.[0] ??
    "";

  it("Supprimer is disabled like Changer pour un mois", () => {
    expect(button("Changer pour un mois")).toMatch(/\sdisabled=""/);
    expect(button("Supprimer")).toMatch(/\sdisabled=""/);
  });
});
