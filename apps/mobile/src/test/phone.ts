// This phone in Node: the app's own keys, session, store and sync mode over
// a SecureStore and a SQLite file that outlive a launch, and the server of
// `server.ts`. `launchApp` starts the app afresh on them; `killAt` stops it in
// the middle of what it writes or sends, as Android does: nothing it asked
// for afterwards happens, and nothing answers it.
import { DatabaseSync } from "node:sqlite";
import { vi } from "vitest";
import { testDb } from "@/data/local-store/test-support";
import { account as newAccount } from "./other-phone";
import { type Account, ORIGIN, type Server, type Session } from "./server";

type Life = { left: number; dead: boolean; steps: number; died: () => void };

export function createPhone(server: Server, account: Account & Session) {
  const items = new Map<string, string>([
    ["pocket.session-token", account.token],
    [
      "pocket.session-user",
      JSON.stringify({
        id: account.userId,
        name: "Test",
        email: account.email,
        pictureUrl: null,
      }),
    ],
  ]);
  /** Items the keystore holds and doesn't give back. */
  const unread = new Set<string>();
  const raw = new DatabaseSync(":memory:");
  let life: Life = { left: Infinity, dead: false, steps: 0, died: () => {} };

  /** One thing that lasts: the app may stop just before it, or just after. */
  async function lasting<T>(at: Life, work: () => T | Promise<T>): Promise<T> {
    const never = new Promise<never>(() => {});
    const gone = () => {
      at.steps++;
      if (at.dead) return true;
      if (at.left-- > 0) return false;
      at.dead = true;
      at.died();
      return true;
    };
    if (at.dead || gone()) return never;
    const done = await Promise.resolve().then(work);
    if (gone()) return never;
    return done;
  }

  function mocks(at: Life) {
    const read = <T>(value: T) =>
      at.dead ? new Promise<never>(() => {}) : Promise.resolve(value);
    vi.doMock("expo-secure-store", () => ({
      getItem: (k: string) => items.get(k) ?? null,
      getItemAsync: (k: string) =>
        unread.has(k)
          ? Promise.reject(new Error("keystore"))
          : read(items.get(k) ?? null),
      setItemAsync: (k: string, v: string) =>
        lasting(at, () => void items.set(k, v)),
      deleteItemAsync: (k: string) => lasting(at, () => void items.delete(k)),
    }));
    const db = testDb(raw);
    vi.doMock("expo-sqlite", () => ({
      defaultDatabaseDirectory: "/files/SQLite",
      openDatabaseSync: () => ({
        ...db,
        withTransactionAsync: (task: () => Promise<void>) =>
          lasting(at, () => db.withTransactionAsync(task)),
      }),
      deleteDatabaseAsync: async () => {},
      openDatabaseAsync: async () => {
        throw new Error("no old cache on this phone");
      },
    }));
    vi.doMock("react-native-quick-crypto", () => ({ install: () => {} }));
    vi.doMock("react-native", () => ({
      AppState: { addEventListener: () => ({ remove() {} }) },
      Platform: { OS: "android" },
    }));
    vi.doMock("expo-device", () => ({ modelName: "Pixel 8" }));
    vi.doMock("expo-crypto", () => ({
      getRandomBytes: (n: number) => crypto.getRandomValues(new Uint8Array(n)),
    }));
    vi.doMock("expo", () => ({ requireOptionalNativeModule: () => null }));
    vi.doMock("expo-application", () => ({
      nativeApplicationVersion: "1.0",
      nativeBuildVersion: "1",
    }));
    vi.doMock("expo-document-picker", () => ({}));
    vi.doMock("expo-network", () => ({
      getNetworkStateAsync: async () => ({
        isConnected: true,
        isInternetReachable: true,
      }),
      addNetworkStateListener: () => ({ remove() {} }),
    }));
    vi.doMock("expo-file-system", () => ({
      Directory: class {},
      File: class {
        exists = false;
      },
    }));
    // Android's print dialog, opened and closed.
    vi.doMock("../../modules/pocket-print", () => ({
      printPage: async () => {},
    }));
    vi.doMock("../../modules/google-sign-in", () => ({
      signInWithGoogle: async () => ({ cancelled: true }),
      clearGoogleCredential: async () => {},
    }));
    // The reminders are the notifications' own to test.
    vi.doMock("@/data/signed-out", () => ({
      runBudgetRemoved: async () => {},
      onBudgetRemoved: () => {},
    }));
    vi.stubGlobal("fetch", (url: string, init: RequestInit) =>
      lasting(at, () => server.fetch(url, init)),
    );
  }

  const phone = {
    items,
    unread,
    raw,

    /** The app started: `at` more steps and it stops (each write or request has one before and one after). */
    async launchApp(options: { killAt?: number } = {}) {
      life.dead = true;
      if (raw.isTransaction) raw.exec("ROLLBACK");
      let died = () => {};
      const killed = new Promise<"killed">((resolve) => {
        died = () => resolve("killed");
      });
      const at: Life = {
        left: options.killAt ?? Infinity,
        dead: false,
        steps: 0,
        died,
      };
      life = at;
      process.env.EXPO_PUBLIC_API_URL = ORIGIN;
      vi.resetModules();
      mocks(at);
      await import("@/data/local-store/startup");
      const keys = await import("@/keys/services");
      const mode = await import("@/sync-mode/services");
      const safety = await import("@/safety/services");
      const { auth, localDataPort, planSignOut } = await import("@/data/auth");
      const { localController } = await import("@/data/local-store/device");
      const c = localController();
      const app = {
        keys,
        mode,
        safety,
        auth,
        port: localDataPort,
        /** What _Se déconnecter_ asks, with a session and a connection or not. */
        signOutPlan: (canPush = true) =>
          planSignOut(localDataPort(), { canPush }),
        c,
        killed,
        steps: () => at.steps,
        /** From here, `n` more steps and it stops. */
        killIn(n: number) {
          at.left = n;
          at.steps = 0;
        },
        store() {
          const phase = c.getPhase();
          if (phase.phase !== "ready") throw new Error(phase.phase);
          return phase.store;
        },
        add: (name: string) => app.store().run(newAccount(name)),
        sync: async () => {
          await c.sync()?.syncNow();
          return c.getSyncStatus();
        },
        names: (): (string | undefined)[] =>
          app
            .store()
            .state.records("account")
            .filter((r) => r.deletedAt === null)
            .map((r) => r.data?.name)
            .sort(),
        /** `work`, or `killed` when the app stops first. */
        until: <T>(work: Promise<T>) => Promise.race([work, killed]),
      };
      return app;
    },
  };
  return phone;
}

/** A first run with sync on, `Livret` in the budget and its words noted. */
export async function firstPhone(server: Server) {
  const account = await server.account();
  const phone = createPhone(server, account);
  const app = await phone.launchApp();
  await app.c.open();
  await app.keys.phoneFirstRunRoute();
  await app.keys.startFirstRun("synced");
  await app.keys.noteWords(account.pocketId);
  await app.add("Livret");
  await app.sync();
  const key = await app.keys.currentKey();
  const kept = await app.keys.wordsShown(account.pocketId);
  if (!key || !kept) throw new Error("no first run");
  return { account, phone, app, key, words: kept.words };
}

export type Phone = ReturnType<typeof createPhone>;
export type App = Awaited<ReturnType<Phone["launchApp"]>>;
