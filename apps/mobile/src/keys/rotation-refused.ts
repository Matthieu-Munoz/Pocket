// A rotation's new-epoch envelope goes up without `replaces` (resumed too:
// the relay lets the device that wrote an envelope replace it). Refused (409
// `conflict`): another device put the new epoch's envelope, so its key is
// the Pocket's and this phone's new key opens nothing for the others. The
// saved rotation goes (a resume would only be refused again) and the phone
// pairs (`/pair`): the key it gets moves what it holds (`handover.ts`).
import { ApiError } from "@pocket/shared";

export class RotationRefusedError extends Error {
  constructor() {
    super("keys: another device holds the Pocket's new key");
    this.name = "RotationRefusedError";
  }
}

/** Runs the rotation; a refused envelope drops it (`drop`) and throws `RotationRefusedError`. */
export async function rotateUnlessRefused<T>(
  rotate: () => Promise<T>,
  drop: () => Promise<void>,
): Promise<T> {
  try {
    return await rotate();
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === 409 &&
      error.code === "conflict"
    ) {
      await drop();
      throw new RotationRefusedError();
    }
    throw error;
  }
}
