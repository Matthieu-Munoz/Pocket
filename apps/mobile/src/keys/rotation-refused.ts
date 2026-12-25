// A rotation's new-epoch envelope goes up without `replaces` (resumed too:
// the relay lets the device that wrote an envelope replace it). Refused (409
// `conflict`): another device put the new epoch's envelope, so its key is
// the Pocket's and this phone's new key opens nothing for the others. The
// saved rotation is set aside (a resume would only be refused again) and the
// phone pairs (`/pair`): the key it gets moves what it holds
// (`handover.ts`). The same when another key passed it on the way.
import { RotationOvertakenError } from "@pocket/shared";
import { pocketRefused } from "@/data/own-answer";

export class RotationRefusedError extends Error {
  constructor() {
    super("keys: another device holds the Pocket's new key");
    this.name = "RotationRefusedError";
  }
}

/** Runs the rotation; a refused envelope puts it away (`away`) and throws `RotationRefusedError`. */
export async function rotateUnlessRefused<T>(
  rotate: () => Promise<T>,
  away: () => Promise<void>,
): Promise<T> {
  try {
    return await rotate();
  } catch (error) {
    // `rotateKey` has dropped it: its key is no one's.
    if (error instanceof RotationOvertakenError)
      throw new RotationRefusedError();
    if (
      pocketRefused(error) &&
      error.status === 409 &&
      error.code === "conflict"
    ) {
      await away();
      throw new RotationRefusedError();
    }
    throw error;
  }
}
