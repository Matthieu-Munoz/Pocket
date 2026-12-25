// Another phone of the same Pocket, on the server of `server.ts`: its own
// store, and what a person does on it (turn sync off with this phone keeping
// the budget, on again, start over, change the key, add a device).
import { DatabaseSync } from "node:sqlite";
import {
  answerPairing,
  bytesToBase64url,
  deriveKeys,
  envelopeForWords,
  type Id,
  type IsoDate,
  keyProofOf,
  keyVerifier,
  newDataKey,
  newId,
  newPhrase,
  type OfferedRecord,
  offerRecords,
  rosterFrom,
} from "@pocket/shared";
import { createLocalController } from "@/data/local-store/controller";
import type { DataKeyEntry } from "@/data/local-store/key-store";
import { createKeyStore } from "@/data/local-store/key-store";
import { relayApiOf } from "@/data/local-store/relay";
import { createSqliteAdapter } from "@/data/local-store/sqlite-adapter";
import { provider, testDb } from "@/data/local-store/test-support";
import { startFresh, turnSyncOn } from "@/sync-mode/flows";
import type { Account, Server } from "./server";

export const account = (name: string) =>
  ({
    type: "account.create",
    body: {
      name,
      kind: "savings",
      startingBalance: 0,
      startingDate: "2026-12-01",
      sortOrder: 0,
    },
  }) as never;

export async function otherPhone(
  server: Server,
  of: Account,
  key: { dataKey: Uint8Array; epoch: number },
  words: string[],
  label = "Pixel 6",
) {
  const { deviceId, api } = await server.device(of, "android", label);
  const items = new Map<string, string>();
  const secure = {
    getItemAsync: async (k: string) => items.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => void items.set(k, v),
    deleteItemAsync: async (k: string) => void items.delete(k),
  };
  const held = () => createKeyStore(secure).read() as Promise<DataKeyEntry>;
  const proof = async () => keyProofOf(provider, (await held()).dataKey);
  const raw = new DatabaseSync(":memory:");
  const c = createLocalController({
    adapter: async () => createSqliteAdapter(testDb(raw)),
    keys: createKeyStore(secure),
    provider,
    relay: relayApiOf(api),
    wallMs: () => Date.now(),
    today: () => new Date().toISOString().slice(0, 10) as IsoDate,
    newId,
    beforeSync: async () =>
      api.devicesKey({
        body: { epoch: (await held()).epoch, proof: await proof() },
      }),
  });
  const entry = { pocketId: of.pocketId, deviceId, ...key };
  await c.startWithKey(entry);
  const store = () => {
    const phase = c.getPhase();
    if (phase.phase !== "ready") throw new Error(phase.phase);
    return phase.store;
  };
  let mine = words;

  const phone = {
    api,
    deviceId,
    held,
    words: () => mine,
    async sync() {
      await c.sync()?.syncNow();
      const status = c.getSyncStatus();
      if (status.state !== "idle") throw new Error(`other: ${status.state}`);
    },
    /** Shows its key, as a launch does. */
    claim: async () => {
      await api.devicesKey({
        body: { epoch: (await held()).epoch, proof: await proof() },
      });
    },
    offline: () => c.setOnline(false),
    add: async (name: string) => {
      await store().run(account(name));
    },
    names: () =>
      store()
        .state.records("account")
        .filter((r) => r.deletedAt === null)
        .map((r) => r.data?.name)
        .sort(),
    /** Sync off, this phone keeping the budget. */
    async turnOff() {
      await phone.sync();
      await api.pocketSyncMode({
        body: { mode: "local", homeDeviceId: deviceId, proof: await proof() },
      });
      await c.setSyncMode("local");
    },
    async turnOn() {
      await turnSyncOn({
        api,
        provider,
        pocketId: of.pocketId,
        key: held,
        adoptEpoch: (epoch) => c.adoptEpoch(epoch),
        words: async () => mine,
        keepWords: async () => {},
        records: async () =>
          (await store().carried()).records as OfferedRecord[],
        setUploading: async () => {},
        setSyncMode: (mode) => c.setSyncMode(mode),
      });
      await phone.sync();
    },
    /** _Recommencer à zéro sur cet appareil_: another budget, another key, other words. */
    async startOver() {
      await c.wipe();
      mine = newPhrase(provider);
      await startFresh({
        api,
        provider,
        pocketId: of.pocketId,
        deviceId,
        startWithKey: (next, mode) => c.startWithKey(next, mode),
      });
    },
    /** _Il a été perdu ou volé_: the budget under another key, `mine` its new words. */
    async changeKey(newWords = newPhrase(provider)) {
      await phone.sync();
      const now = await held();
      const next = { dataKey: newDataKey(provider), epoch: now.epoch + 1 };
      const nextProof = await keyProofOf(provider, next.dataKey);
      await api.keysRotate({
        body: {
          phase: "begin",
          epoch: next.epoch,
          proof: await proof(),
          next: keyVerifier(nextProof),
        },
      });
      await offerRecords(
        { provider, api, pocketId: of.pocketId },
        await deriveKeys(provider, next.dataKey, next.epoch),
        (await store().carried()).records as OfferedRecord[],
      );
      const blob = await envelopeForWords(
        provider,
        newWords,
        next.dataKey,
        next.epoch,
      );
      await api.keysEnvelopePut({
        body: {
          kind: "recovery",
          epoch: next.epoch,
          blob: bytesToBase64url(blob),
          proof: nextProof,
        },
      });
      await api.keysRotate({
        body: { phase: "commit", epoch: next.epoch, proof: nextProof },
      });
      mine = newWords;
      await c.wipe();
      await c.startWithKey({ pocketId: of.pocketId, deviceId, ...next });
      await phone.sync();
    },
    /** _Ajouter_ on the code another device shows. */
    async approve(qr: string) {
      const me = await api.me();
      const { dataKey, epoch } = await held();
      await answerPairing(provider, api, qr, {
        dataKey,
        epoch,
        roster: rosterFrom(me.devices),
      });
    },
    device: async (id: Id | null) =>
      (await api.me()).devices.find((d) => d.id === id),
  };
  return phone;
}

export type OtherPhone = Awaited<ReturnType<typeof otherPhone>>;
