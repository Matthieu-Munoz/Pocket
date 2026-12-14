// Test support (never imported by app code): SecureStore as a map.
import type { SecureStoreLike } from "@/data/local-store/key-store";

export function memorySecure(): SecureStoreLike & {
  items: Map<string, string>;
} {
  const items = new Map<string, string>();
  return {
    items,
    getItemAsync: async (key) => items.get(key) ?? null,
    setItemAsync: async (key, value) => {
      items.set(key, value);
    },
    deleteItemAsync: async (key) => {
      items.delete(key);
    },
  };
}
