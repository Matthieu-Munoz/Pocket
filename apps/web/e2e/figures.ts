// Home's figure as a number, for the specs that compare it before and after.
import type { Page } from "@playwright/test";
import { homeForecast } from "./fixtures";

/** _Reste à dépenser_ on Home, in cents (a month that isn't short). */
export async function forecastCents(page: Page): Promise<number> {
  const text = (await homeForecast(page).textContent()) ?? "";
  const m = /(\d{1,3}(?:\s\d{3})*),(\d{2})/.exec(text);
  if (!m) throw new Error(`No figure in ${text}`);
  return Number(`${m[1]?.replace(/\s/g, "")}${m[2]}`);
}
