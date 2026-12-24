// Another device changes décembre between the owner's review and the close
// (month-close.md § Changed before the close): the close is refused, nothing
// is written, and the front slip says what changed. The page is offline while
// the other device writes, then its pull is held until _Clôturer_ is pressed,
// so what was reviewed is really older than what the close finds.

import type { Page } from "@playwright/test";
import type { Id, IsoDate, MonthKey } from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { shoot } from "./close-kit";
import {
  expect,
  expectAccessible,
  relayState,
  runOnRelay,
  synced,
  test,
} from "./store-world";

const DEC = "2026-12" as MonthKey;
const TODAY = "2027-01-06" as IsoDate;

test.use({ world: "seeded", today: TODAY });

/** Lets `elsewhere` write, and presses _Clôturer_ before the page has it. */
async function closeBehind(
  page: Page,
  elsewhere: () => Promise<unknown>,
): Promise<void> {
  const front = page.locator(".cl-pk [data-slip-front]");
  await page.context().setOffline(true);
  await elsewhere();
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/sync/changes*", async (route) => {
    if (route.request().method() === "GET") await held;
    await route.continue();
  });
  await page.context().setOffline(false);
  const close = front.getByRole("button", { name: "Clôturer décembre" });
  await expect(close).toBeEnabled();
  await close.click();
  await expect(front).toContainText("Envoi de tes modifications");
  release();
  await expect(
    page.getByText("Le mois a changé. Vérifie-le avant de clôturer."),
  ).toBeVisible();
  await page.unroute("**/api/sync/changes*");
}

const closedOnRelay = async (pocketId: string) =>
  (await relayState(pocketId))
    .all("monthClose")
    .some((c) => c.month === DEC && c.reopenedAt === null);

test("changed elsewhere since the review: refused, the slip says what, then it closes", async ({
  page,
  store,
}) => {
  const front = page.locator(".cl-pk [data-slip-front]");
  const note = front.getByRole("group", { name: "Ce qui a changé" });
  const asks = front.getByRole("heading", { level: 2, name: /^Où vont les / });
  await page.goto(`/close/${DEC}`);
  await synced(page);
  let at = Date.now();
  await front.getByRole("button", { name: "Valider les 2" }).click();
  await expect(asks).toBeVisible();
  await front.getByText("En janvier", { exact: true }).click();
  await synced(page, at);

  // A purchase with no date came: its slip is in front, with the note.
  await closeBehind(page, () =>
    runOnRelay(
      store.pocketId,
      {
        type: "line.create",
        body: {
          groupId: X.groups.courses,
          name: "Coiffeur",
          kind: "spending",
          amount: 2500,
          frequency: "once",
          anchorMonth: DEC,
          startMonth: DEC,
          undated: true,
        },
      } as never,
      TODAY,
    ),
  );
  await expect(note.getByRole("listitem")).toHaveText([
    /^Coiffeur.: à confirmer$/,
  ]);
  await expect(note).toBeFocused();
  await expect(
    front.getByRole("heading", { level: 2, name: "Coiffeur" }),
  ).toBeVisible();
  expect(await closedOnRelay(store.pocketId)).toBe(false);
  await expectAccessible(page, "Close changed, undated");
  await shoot(page, "changed-undated");
  // Answered: the note goes.
  at = Date.now();
  await front.getByRole("button", { name: "Pas ce mois-ci" }).click();
  await expect(asks).toBeVisible();
  await expect(note).toHaveCount(0);
  await synced(page, at);

  // An amount changed: the same slip, its choice kept, on the new leftover.
  await closeBehind(page, () =>
    runOnRelay(
      store.pocketId,
      {
        type: "transaction.upsert",
        id: "0193a5b2-7c00-7000-8000-0000000c1a01" as Id,
        body: {
          type: "expense",
          amount: 1250,
          date: "2026-12-20" as IsoDate,
          accountId: X.accounts.compteCourant,
          countsFor: DEC,
          lineId: null,
          potId: null,
          toAccountId: null,
          toPotId: null,
          description: null,
          name: "Pharmacie",
          emoji: null,
          paidFromPotId: null,
          tags: [],
        },
      },
      TODAY,
    ),
  );
  await expect(note.getByRole("listitem")).toHaveText([
    /^Hors plan.: .* au lieu de .*€$/,
  ]);
  await expect(note).toBeFocused();
  await expect(page.getByRole("radio", { name: /^En janvier/ })).toBeChecked();
  expect(await closedOnRelay(store.pocketId)).toBe(false);
  await expectAccessible(page, "Close changed, amount");
  await shoot(page, "changed-amount");
  await front.getByRole("button", { name: "Clôturer décembre" }).click();
  await expect(page.getByText(/^Décembre clôturé/)).toBeVisible();
  await expect(note).toHaveCount(0);
});
