// Shared E2E fixtures. `app` opens the app (no login: it opens straight
// into its screens), so every test that uses it starts on /plan, or on
// Premiers pas while the account has no setup yet (setup.md § Entry points).
import AxeBuilder from "@axe-core/playwright";
import { test as base, expect, type Page } from "@playwright/test";

export const test = base.extend<{ app: Page }>({
  app: async ({ page }, use) => {
    await page.goto("/plan");
    await expect(page).toHaveURL(/\/(plan|setup\/start-day)$/);
    await use(page);
  },
});

/**
 * R38: the page as it stands passes axe's WCAG 2.1 A and AA rules. Next's
 * dev overlay is not part of the app. `label` names the state in the
 * failure message.
 */
export async function expectAccessible(page: Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .exclude("nextjs-portal")
    .analyze();
  const found = results.violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.help}\n${v.nodes
        .slice(0, 5)
        .map((n) => `    ${n.target.join(" ")}: ${n.failureSummary ?? ""}`)
        .join("\n")}`,
  );
  expect(found, `axe on ${label}`).toEqual([]);
}

export { expect };
