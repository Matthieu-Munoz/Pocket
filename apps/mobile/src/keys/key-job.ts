// A piece of key work and the sign-out: a job (a pairing, a first run, a
// rotation, a restore) starts under this phone's budget as it is then
// (`LocalController.generation`). Once a sign-out begins, nothing it asks the
// server, keeps in SecureStore or does to the store goes through any more.
import type { ApiClient } from "@pocket/shared";
import {
  KeyJobStoppedError,
  type LocalController,
} from "@/data/local-store/controller";
import type { SecureStoreLike } from "@/data/local-store/key-store";

export type KeyJob = {
  at: number;
  active(): boolean;
  /** Throws once the job has stopped. */
  check(): void;
  api: ApiClient;
  /** SecureStore; a write after the stop is refused. */
  secure: SecureStoreLike;
};

/** `api` as the job may use it: each call checks before it goes and once it is answered. */
export function whileActive<T extends object>(api: T, check: () => void): T {
  return new Proxy(api, {
    get(target, name, receiver) {
      const value = Reflect.get(target, name, receiver);
      if (typeof value !== "function") return value;
      return async (...args: unknown[]) => {
        check();
        const answer = await value.apply(target, args);
        check();
        return answer;
      };
    },
  });
}

export function startKeyJob(
  controller: Pick<LocalController, "generation" | "keysOpen">,
  api: ApiClient,
  secure: SecureStoreLike,
): KeyJob {
  const at = controller.generation();
  const active = () => controller.keysOpen() && controller.generation() === at;
  const check = () => {
    if (!active()) throw new KeyJobStoppedError();
  };
  check();
  return {
    at,
    active,
    check,
    api: whileActive(api, check),
    secure: {
      getItemAsync: (key, options) => secure.getItemAsync(key, options),
      setItemAsync: async (key, value, options) => {
        check();
        await secure.setItemAsync(key, value, options);
      },
      deleteItemAsync: async (key, options) => {
        check();
        await secure.deleteItemAsync(key, options);
      },
    },
  };
}
