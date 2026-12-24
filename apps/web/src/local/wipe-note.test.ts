// The sign-in page says once that a sign-out left something here.
import { expect, it } from "vitest";
import { noteWipeFailed, takeWipeFailed } from "./wipe-note";

it("is read once, and storage refused says nothing", () => {
  const items = new Map<string, string>();
  const tab = () => ({
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, v),
    removeItem: (k: string) => void items.delete(k),
  });
  expect(takeWipeFailed(tab)).toBe(false);
  noteWipeFailed(tab);
  expect(takeWipeFailed(tab)).toBe(true);
  expect(takeWipeFailed(tab)).toBe(false);
  const refused = () => {
    throw new Error("SecurityError");
  };
  noteWipeFailed(refused);
  expect(takeWipeFailed(refused)).toBe(false);
});
