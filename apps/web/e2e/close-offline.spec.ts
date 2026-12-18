// Décembre's close on the browser's store with the page offline (local-first
// plan, Task WM1; design §7.3), the clock on Wednesday 6 January 2027: the
// bills' answers are local writes and work offline; _Clôturer décembre_
// is disabled with _Disponible en ligne_; back online the close goes
// through and the pocket shuts. Axe on the offline state.
import { expect, expectAccessible, synced, test } from "./store-world";

const DEC = "/close/2026-12";

test.use({ world: "seeded", today: "2027-01-06" });

test("offline: the bills still work, the close waits for the network", async ({
  page,
  context,
}) => {
  await page.goto(DEC);
  await expect(
    page.getByRole("heading", { level: 1, name: "Clôturer décembre" }),
  ).toBeVisible();
  await synced(page);
  await context.setOffline(true);

  // The bills' answers are local writes.
  const front = page.locator(".cl-pk [data-slip-front]");
  await front.getByRole("button", { name: "Valider les 2" }).click();
  await expect(
    front.getByRole("heading", { level: 2, name: /^Où vont les / }),
  ).toBeVisible();
  await front.getByText("En janvier", { exact: true }).click();
  await expect(page.getByRole("radio", { name: /^En janvier/ })).toBeChecked();
  const close = front.getByRole("button", { name: "Clôturer décembre" });
  await expect(close).toBeDisabled();
  await expect(front).toContainText("Disponible en ligne");
  await expectAccessible(page, "Close offline");

  await context.setOffline(false);
  await expect(close).toBeEnabled();
  await close.click();
  await expect(page.getByText(/^Décembre clôturé/)).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 1, name: "Décembre" }),
  ).toBeVisible();
  await expect(page.locator(".cl-pk")).toHaveAttribute("data-shut", "new");
});
