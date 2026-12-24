import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import manifest from "./manifest";

it("Pocket installs in its own window, with pictures that exist (SY-67)", () => {
  const { icons = [], ...rest } = manifest();
  expect(rest).toMatchObject({
    name: "Pocket",
    lang: "fr",
    start_url: "/",
    display: "standalone",
  });
  // What a browser asks for before it offers to install.
  expect(icons.map((i) => i.sizes)).toEqual(
    expect.arrayContaining(["192x192", "512x512"]),
  );
  expect(icons.some((i) => i.purpose === "maskable")).toBe(true);
  for (const { src } of icons)
    expect(existsSync(new URL(`../../public${src}`, import.meta.url))).toBe(
      true,
    );
});
