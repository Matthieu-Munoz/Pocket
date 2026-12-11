// 429 `rate_limited` with `Retry-After`: the sign-in limit per IP and the
// API limit per user answer the same way (_Trop d’essais. Réessaie dans
// [n] minutes._, 09-content § Sign-in).
import {
  type ApiErrorBody,
  ERROR_STATUS,
  rateLimitedMessage,
} from "@pocket/shared";

export function rateLimited(retryAfterSeconds: number): Response {
  const seconds = Math.max(1, Math.ceil(retryAfterSeconds));
  const body: ApiErrorBody = {
    error: { code: "rate_limited", message: rateLimitedMessage(seconds) },
  };
  return Response.json(body, {
    status: ERROR_STATUS.rate_limited,
    headers: { "Retry-After": String(seconds) },
  });
}
