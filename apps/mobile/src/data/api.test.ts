import { type ApiClient, ApiError } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";

// react-native can't load in Node; the API module only needs AppState.
vi.mock("react-native", () => ({
  AppState: { addEventListener: () => ({ remove() {} }) },
}));

vi.mock("expo-secure-store", () => ({
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => {}),
  deleteItemAsync: vi.fn(async () => {}),
}));

const { withUnauthorizedHandler } = await import("./api");

function fakeClient(impl: () => Promise<unknown>): ApiClient {
  return { health: impl, settingsGet: impl } as unknown as ApiClient;
}

describe("withUnauthorizedHandler", () => {
  it("calls the handler on a 401 and rethrows the error", async () => {
    const onUnauthorized = vi.fn();
    const error = new ApiError(
      401,
      "unauthorized",
      "Ta session a expiré. Reconnecte-toi.",
    );
    const client = withUnauthorizedHandler(
      fakeClient(() => Promise.reject(error)),
      onUnauthorized,
    );
    await expect(client.settingsGet()).rejects.toBe(error);
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it("leaves other errors alone", async () => {
    const onUnauthorized = vi.fn();
    const client = withUnauthorizedHandler(
      fakeClient(() => Promise.reject(new ApiError(404, "not_found", "x"))),
      onUnauthorized,
    );
    await expect(client.settingsGet()).rejects.toMatchObject({ status: 404 });
    await expect(
      withUnauthorizedHandler(
        fakeClient(() => Promise.reject(new ApiError(0, "network", "x"))),
        onUnauthorized,
      ).health(),
    ).rejects.toMatchObject({ code: "network" });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("passes results through", async () => {
    const client = withUnauthorizedHandler(
      fakeClient(() => Promise.resolve({ status: "ok" })),
      vi.fn(),
    );
    await expect(client.health()).resolves.toEqual({ status: "ok" });
  });
});
