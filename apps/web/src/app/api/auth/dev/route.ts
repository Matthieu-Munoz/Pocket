// POST /api/auth/dev: sign in as the fake Google identity `dev:<email>` (E2E,
// lanes, the emulator). 404 unless POCKET_DEV_SIGN_IN, and 404 whenever
// NODE_ENV is production, flag or not: the guard doesn't rest on the start-up
// check (`assertSafeEnv`) alone.
import {
  devSignInRequestSchema,
  ERROR_MESSAGES,
  ERROR_STATUS,
} from "@pocket/shared";
import { validate } from "@/server/api";
import { apiError } from "@/server/auth/request";
import { signInRoute } from "@/server/auth/sign-in-route";
import { env } from "@/server/env";

export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production" || !env.POCKET_DEV_SIGN_IN) {
    return apiError(
      ERROR_STATUS.not_found,
      "not_found",
      ERROR_MESSAGES.not_found,
    );
  }
  return signInRoute(request, async (body) => {
    const { email, client } = validate(devSignInRequestSchema, body);
    const address = email.trim().toLowerCase();
    return {
      client,
      identity: {
        provider: "dev",
        subject: `dev:${address}`,
        email: address,
        name: address.split("@")[0] ?? address,
        pictureUrl: null,
      },
    };
  });
}
