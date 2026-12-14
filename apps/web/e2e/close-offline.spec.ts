// Décembre's close on the browser's store with the page offline (local-first
// plan, Task WM1; design §7.3), the clock on Wednesday 6 January 2027:
// offline, _Clôturer décembre_ is disabled with _Disponible en ligne_ while
// step 1's _Pas ce mois-ci_ still works (a local write); back online the
// device catches up and the close goes through, then the closed summary
// reads from the store. Axe on the offline state.
import { expect, expectAccessible, synced, test } from "./store-world";

const DEC = "/close/2026-12";

test.use({ world: "seeded", today: "2027-01-06" });

test("offline: Disponible en ligne on the close, the due items still work; online the close goes through", async ({
  page,
  context,
}) => {
  await page.goto(DEC);
  await expect(
    page.getByRole("heading", { level: 1, name: "Clôture de décembre" }),
  ).toBeVisible();
  await synced(page);
  const close = page.getByRole("button", { name: "Clôturer décembre" });
  await expect(close).toBeEnabled();

  await context.setOffline(true);
  await expect(close).toBeDisabled();
  await expect(
    page.getByRole("region", { name: /Reste du mois/ }).getByRole("status"),
  ).toHaveText("Disponible en ligne");
  await expectAccessible(page, "Close offline");

  // A due item is a local write: it works offline.
  const skip = page.getByRole("button", {
    name: "Pas ce mois-ci, Électricité",
  });
  await skip.click();
  await expect(skip).toHaveCount(0);

  await context.setOffline(false);
  await expect(close).toBeEnabled();
  await page.getByRole("radio", { name: /Garder pour janvier/ }).check();
  await close.click();
  await expect(page.getByText(/^Décembre clôturé/)).toBeVisible();
  await page.waitForURL((url) => url.pathname !== DEC);

  await page.goto(DEC);
  await expect(
    page.getByRole("heading", { level: 1, name: /^Décembre/ }),
  ).toBeVisible();
  await expect(page.getByText(/^Clôturé le/)).toBeVisible();
});
