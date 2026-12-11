// A rollover line in an open month (plan.md § Data: _Cadeaux shows a rollover:
// 120 € a month plus 30 € carried from novembre, so 150 € for décembre_), on
// the example world with the clock pinned to 10 December 2026 (the seeded
// project): web Plan counts the carry in the row, its group and the summary,
// as Android Plan and Home do.
import { expect, test } from "./fixtures";

test("décembre: Cadeaux plans 150 €, novembre's 30 € included, and the figures count it", async ({
  page,
}) => {
  await page.goto("/plan?month=2026-12");
  await expect(
    page.getByText(
      "Cadeaux, 150 euros prévus en décembre, dont 30 reportés de novembre.",
      { exact: true },
    ),
  ).toBeAttached();
  await expect(
    page.getByText("Cadeaux, 1 ligne, 150 euros prévus.", { exact: true }),
  ).toBeAttached();
  const figures = page.getByRole("region", { name: /^Plan de décembre/ });
  await expect(figures).toContainText("Dépenses prévues2 027,65 €");
  await expect(figures).toContainText("Marge prévue552,35 €");
});
