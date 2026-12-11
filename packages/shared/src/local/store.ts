// The local record store (design §7; plan, Decisions: spike 2): merge,
// outbox, quarantine, cursor, the sealed snapshot and the serial command
// queue, over a platform's `PersistenceAdapter`. Stub until the store-core
// lane's Task S2.
import type {
  CommandInput,
  CommandOutcome,
  CommandType,
  Note,
  ResultOf,
} from "../commands/types";
import type { CryptoProvider, PocketKeys } from "../crypto/types";
import type { Id, IsoDate } from "../domain/primitives";
import type { Hlc, LocalState, PersistenceAdapter, SealedRow } from "./types";

/** What the store reads from its platform: the wall clock, today and new ids. */
export type StoreContext = {
  pocketId: Id;
  deviceId: Id;
  /** Wall-clock ms, corrected by `StoreMeta.clockOffsetMs` by the store. */
  wallMs: () => number;
  /** Today in Europe/Paris. */
  today: () => IsoDate;
  newId: () => Id;
};

/** Called after every change to the state, with the notes it brought (a conflict). */
export type StoreListener = (notes: readonly Note[]) => void;

export class LocalStore {
  static open(
    _adapter: PersistenceAdapter,
    _provider: CryptoProvider,
    _keys: PocketKeys,
    _ctx: StoreContext,
  ): Promise<LocalStore> {
    throw new Error("not implemented");
  }

  get state(): LocalState {
    throw new Error("not implemented");
  }

  /** Runs one command after the previous ones (serial), applies its writes atomically. */
  run<T extends CommandType>(
    _command: Extract<CommandInput, { type: T }>,
  ): Promise<CommandOutcome<ResultOf<T>>> {
    throw new Error("not implemented");
  }

  /** Up to `limit` outbox rows to push. */
  pending(_limit: number): SealedRow[] {
    throw new Error("not implemented");
  }

  /** The relay took these slots; `superseded` lost to a newer version, pulled next with a conflict note. */
  acknowledge(
    _slots: Uint8Array[],
    _superseded: { slot: Uint8Array; hlc: Hlc }[],
  ): Promise<void> {
    throw new Error("not implemented");
  }

  /** One pulled page: merged, quarantined when unreadable, the cursor saved last. */
  applyPulled(_rows: SealedRow[], _cursor: number): Promise<void> {
    throw new Error("not implemented");
  }

  subscribe(_listener: StoreListener): () => void {
    throw new Error("not implemented");
  }

  get quarantineCount(): number {
    throw new Error("not implemented");
  }

  /** Wipes the data of tombstones older than 30 days (id, clock and deletedAt kept); how many. */
  wipeTombstoneData(_today: IsoDate): Promise<number> {
    throw new Error("not implemented");
  }
}
