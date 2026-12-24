// Every call names the open store's Pocket and device; an answer that is
// another's closes that store.
import { createApiClient, type FetchLike, type Id } from "@pocket/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nameOpenStore, openIdentity, watchIdentity } from "./identity";

const IS = { pocketId: "one" as Id, deviceId: "browser" as Id };
let unname = () => {};
afterEach(() => unname());

const answering = (status: number, body: unknown): FetchLike =>
  vi.fn(async () => ({
    ok: status < 400,
    status,
    headers: { get: () => null },
    text: async () => JSON.stringify(body),
  }));

function page(fetch: FetchLike) {
  const onOther = vi.fn();
  unname = nameOpenStore(IS, onOther);
  const api = createApiClient({
    baseUrl: "",
    fetch: watchIdentity(fetch),
    getIdentity: openIdentity,
  });
  return { api, onOther };
}

describe("the open store's identity", () => {
  it("goes with each call, and with none once no store is open", async () => {
    const fetch = answering(200, {});
    const { api } = page(fetch);
    await api.keysEnvelopeGet().catch(() => {});
    const headers = (at: number) =>
      new Headers(vi.mocked(fetch).mock.calls[at]?.[1]?.headers);
    expect(headers(0).get("X-Pocket-Id")).toBe("one");
    expect(headers(0).get("X-Pocket-Device")).toBe("browser");
    unname();
    await api.keysEnvelopeGet().catch(() => {});
    expect(headers(1).get("X-Pocket-Id")).toBeNull();
  });

  it("GET me of another Pocket closes the store, and no caller gets that account", async () => {
    const { api, onOther } = page(
      answering(200, { pocket: { id: "two" }, deviceId: null }),
    );
    await expect(api.me()).rejects.toMatchObject({ code: "wrong_pocket" });
    expect(onOther).toHaveBeenCalledOnce();
  });

  it("a wrong_pocket refusal closes it; another conflict doesn't", async () => {
    const refusal = (code: string) =>
      answering(409, { error: { code, message: "" } });
    const other = page(refusal("wrong_pocket"));
    await expect(other.api.keysEnvelopeGet()).rejects.toThrow();
    expect(other.onOther).toHaveBeenCalledOnce();
    unname();
    const conflict = page(refusal("conflict"));
    await expect(conflict.api.keysEnvelopeGet()).rejects.toMatchObject({
      code: "conflict",
    });
    expect(conflict.onOther).not.toHaveBeenCalled();
  });
});
