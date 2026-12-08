import { E2E_PASSWORD, expect, logIn, test } from "./fixtures";

test("a wrong password says so and keeps the value, selected", async ({
  page,
}) => {
  await page.goto("/login");
  await expect(page).toHaveTitle("Connexion – Pocket");
  const field = page.getByLabel("Mot de passe", { exact: true });
  await expect(field).toBeFocused();
  await field.fill("pas-le-bon");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByText("Mot de passe incorrect")).toBeVisible();
  await expect(field).toHaveValue("pas-le-bon");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  expect(
    await field.evaluate(
      (input: HTMLInputElement) =>
        input.selectionStart === 0 && input.selectionEnd === input.value.length,
    ),
  ).toBe(true);
  await expect(page).toHaveURL(/\/login/);
});

test("an empty field asks for the password", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByText("Indique ton mot de passe")).toBeVisible();
});

test("the right password lands on /plan", async ({ page }) => {
  await page.goto("/plan");
  await expect(page).toHaveURL("/login?next=%2Fplan");
  await page.getByLabel("Mot de passe", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL("/plan");
  await expect(
    page.getByRole("heading", { name: "Ton plan est vide" }),
  ).toBeVisible();
  // The shell (desktop: the sidebar): Plan is the current page, Add waits for Phase 2.
  await expect(page.getByRole("link", { name: "Plan" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByRole("link", { name: "Accueil" })).not.toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByRole("button", { name: "Ajouter" })).toBeDisabled();
});

test("clearing the cookie and reloading /plan goes to login", async ({
  loggedIn: page,
  context,
}) => {
  await context.clearCookies();
  await page.reload();
  await expect(page).toHaveURL("/login?next=%2Fplan");
});

test("a session the server no longer knows shows the expired note", async ({
  page,
  context,
  baseURL,
}) => {
  await context.addCookies([
    { name: "pocket_session", value: "inconnu", url: baseURL ?? "" },
  ]);
  await page.goto("/plan");
  await expect(page).toHaveURL("/login?next=%2Fplan&expired=1");
  await expect(
    page.getByText("Ta session a expiré. Reconnecte-toi."),
  ).toBeVisible();
});

test("an unsafe next lands on /", async ({ page }) => {
  await logIn(page, "/login?next=https%3A%2F%2Fexample.com");
  // `/` redirects to /plan; what matters is that we stay on this origin.
  await expect(page).toHaveURL("/plan");
  expect(new URL(page.url()).hostname).toBe("localhost");
});
