import { expect, it, vi } from "vitest";

vi.mock("expo-secure-store", () => ({}));
const { inOrder } = await import("./secure");

it("a write still on its way when an item is cleared lands before, and a read sees both", async () => {
  const items = new Map<string, string>();
  let land = () => {};
  const secure = inOrder({
    getItemAsync: async (k) => items.get(k) ?? null,
    setItemAsync: async (k, v) => {
      await new Promise<void>((done) => {
        land = done;
      });
      items.set(k, v);
    },
    deleteItemAsync: async (k) => void items.delete(k),
  });
  const kept = secure.setItemAsync("words", "a b c");
  const cleared = secure.deleteItemAsync("words");
  const read = secure.getItemAsync("words");
  await new Promise((done) => setTimeout(done));
  land();
  await Promise.all([kept, cleared]);
  expect(await read).toBeNull();
  expect(items.size).toBe(0);
});

it("a refused write holds none of the next ones", async () => {
  const items = new Map<string, string>();
  let full = true;
  const secure = inOrder({
    getItemAsync: async (k) => items.get(k) ?? null,
    setItemAsync: async (k, v) => {
      if (full) throw new Error("full");
      items.set(k, v);
    },
    deleteItemAsync: async (k) => void items.delete(k),
  });
  await expect(secure.setItemAsync("a", "1")).rejects.toThrow("full");
  full = false;
  await secure.setItemAsync("a", "2");
  expect(await secure.getItemAsync("a")).toBe("2");
});
