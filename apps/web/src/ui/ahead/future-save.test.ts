// useFutureSave (À venir, Abonnements; AUDIT RW3, RC20): a write the
// browser's store refuses shows the French sentence of apiErrorMessage,
// never the store's English text (`local store: no leader tab…`), inline
// and in the undo's snackbar. React's state hooks are a small harness here:
// the hook is called directly, no renderer.
import type { FutureAction } from "@pocket/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LOCAL_WRITE_FAILED } from "@/lib/api";
import { NoLeaderError } from "@/local/tabs";

const h = vi.hoisted(() => ({
  state: [] as unknown[],
  cursor: 0,
  run: vi.fn(),
  show: vi.fn(),
}));

vi.mock("react", async (importOriginal) => {
  const real = await importOriginal<typeof import("react")>();
  return {
    ...real,
    useRef: <T>(value: T) => ({ current: value }),
    useState: <T>(initial: T) => {
      const at = h.cursor++;
      if (!(at in h.state)) h.state[at] = initial;
      return [
        h.state[at] as T,
        (next: T) => {
          h.state[at] = next;
        },
      ];
    },
  };
});
vi.mock("@/ui/close/months-store", () => ({ useRun: () => h.run }));
vi.mock("@/ui/system/snackbar", () => ({
  useSnackbar: () => ({ show: h.show }),
}));

const { useFutureSave } = await import("./forecast");
const action = { kind: "stop" } as unknown as FutureAction;

/** The hook's error text: the second useState (busy, then error). */
const errorText = () => h.state[1];

beforeEach(() => {
  h.state = [];
  h.cursor = 0;
  h.run.mockReset();
  h.show.mockReset();
});

describe("useFutureSave", () => {
  it("says the browser couldn't save it when the store has no leader", async () => {
    h.run.mockRejectedValueOnce(new NoLeaderError());
    await useFutureSave().save(action);
    expect(errorText()).toBe(LOCAL_WRITE_FAILED);
    expect(String(errorText())).not.toMatch(/local store|leader/i);
  });

  it("says the same in the snackbar when the undo is refused", async () => {
    h.run.mockResolvedValueOnce({ message: "Netflix arrêté", undo: action });
    await useFutureSave().save(action);
    const [, options] = h.show.mock.calls[0] ?? [];
    h.run.mockRejectedValueOnce(new NoLeaderError());
    options.onAction();
    await vi.waitFor(() => expect(h.show).toHaveBeenCalledTimes(2));
    expect(h.show.mock.calls[1]?.[0]).toBe(LOCAL_WRITE_FAILED);
  });
});
