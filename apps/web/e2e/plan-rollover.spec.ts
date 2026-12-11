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
  // Cadeaux is a one-line group (P4): its row stands for the group, and its
  // band counts the carry (P2): 510 € with the 30 €.
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: "Dépenses courantes, 510 euros prévus.",
    }),
  ).toBeVisible();
  const figures = page.getByRole("region", { name: /^Plan de décembre/ });
  await expect(figures).toContainText("Dépenses prévues− 2 027,65 €");
  await expect(figures).toContainText("Marge prévue552,35 €");
});
