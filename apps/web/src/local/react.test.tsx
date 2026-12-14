// The hooks screens use (plan, Task WS1, Step 2): useStore() and
// useBundle(bundleFn). Rendered on the server here (no DOM in these tests):
// the store opens only in the browser, so the first render reads "opening".
import type { Id, LocalState } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LocalStoreProvider, useBundle, useStore } from "./react";

function Phase() {
  const store = useStore();
  const count = useBundle(
    (state: LocalState) => state.all("transaction").length,
  );
  return (
    <p>
      {store.phase}/{count === null ? "none" : count}
    </p>
  );
}

describe("useStore and useBundle", () => {
  it("throw outside a LocalStoreProvider", () => {
    expect(() => renderToStaticMarkup(<Phase />)).toThrow(/LocalStoreProvider/);
  });

  it("read 'opening' and no bundle until the store opens in the browser", () => {
    const html = renderToStaticMarkup(
      <LocalStoreProvider
        pocketId={"0193a5b2-7c00-7000-8000-000000000001" as Id}
        deviceId={"0193a5b2-7c00-7000-8000-0000000000d1" as Id}
      >
        <Phase />
      </LocalStoreProvider>,
    );
    expect(html).toBe("<p>opening/none</p>");
  });
});
