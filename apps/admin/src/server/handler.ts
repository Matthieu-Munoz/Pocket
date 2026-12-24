import { z } from "zod";
import { commandSchema, pathFor } from "../commands";
import {
  type Config,
  cookieName,
  type DB,
  hash,
  Rejected,
  session,
} from "./access";
import { noteListing, noteRefusal } from "./journal";
import { begin, finish } from "./passkeys";
import { list, metrics, overview, profile, system } from "./reports";

const answer = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const MAX_BODY = 65536;
/** The body as text; stops reading as soon as it passes the limit. */
async function readBody(req: Request) {
  if (Number(req.headers.get("content-length")) > MAX_BODY)
    throw new Rejected(413);
  const reader = req.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks).toString("utf8");
    size += value.byteLength;
    if (size > MAX_BODY) {
      await reader.cancel().catch(() => {});
      throw new Rejected(413);
    }
    chunks.push(value);
  }
}
function signedIn(secret: string) {
  const response = answer({ ok: true });
  response.headers.set(
    "Set-Cookie",
    cookieName +
      "=" +
      secret +
      "; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=" +
      (secret ? 28800 : 0),
  );
  return response;
}
export async function dispatch(
  req: Request,
  path: string,
  db: DB,
  cfg: Config,
  subject: string,
  secret: string,
) {
  const site = req.headers.get("sec-fetch-site");
  const origin = req.headers.get("origin");
  if (
    (site && site !== "same-origin" && site !== "none") ||
    (origin && origin !== cfg.ADMIN_ORIGIN)
  )
    throw new Rejected();
  const digest = hash(cfg, secret);
  const remaining = secret ? await session(db, digest, subject) : 0;
  const active = remaining > 0;
  const ctx = { cfg, db, subject, digest, active };
  const actor = hash(cfg, subject);
  const url = new URL(req.url);
  if (req.method === "GET") {
    if (path === "auth/state") {
      const [r] =
        await db`select exists(select 1 from admin.credentials) as enrolled`;
      return answer({ active, enrolled: r.enrolled, remaining });
    }
    if (!active) throw new Rejected(401);
    const input = Object.fromEntries(url.searchParams);
    switch (path) {
      case "overview":
        await noteListing(db, actor, "overview");
        return answer(await overview(db, input));
      case "metrics":
        return answer(await metrics(db, input));
      case "users":
        await noteListing(db, actor, "search");
        return answer(await list(db, input));
      case "system":
        return answer(await system(db));
      case "registration":
        return answer(
          (
            await db`select mode,capacity,revision,public_enabled from admin.policy`
          )[0] ?? null,
        );
      case "approvals":
        return answer(
          await db`select email,added_at from admin.approvals order by added_at desc`,
        );
      case "audit": {
        const before = z.uuid().optional().parse(input.before);
        return answer(
          await db`select id,at,action,reason,outcome,target from admin.audit where ${before ?? null}::uuid is null or id<${before ?? null}::uuid order by id desc limit 51`,
        );
      }
      case "auth/keys":
        return answer(
          await db`select id,created_at from admin.credentials order by created_at`,
        );
    }
    if (/^users\/[^/]+$/.test(path))
      return answer(await profile(db, path.slice(6), actor));
    throw new Rejected(404);
  }
  if (
    req.method !== "POST" ||
    req.headers.get("origin") !== cfg.ADMIN_ORIGIN ||
    req.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    throw new Rejected();
  const raw = await readBody(req);
  const body = z
    .object({
      code: z.string().min(20).max(128).optional(),
      command: commandSchema.optional(),
      proof: z.unknown().optional(),
      operation: z.enum(["enroll", "extra", "login"]).optional(),
      search: z.unknown().optional(),
    })
    .parse(JSON.parse(raw));
  if (path === "users" && active) {
    await noteListing(db, actor, "search");
    return answer(await list(db, body.search));
  }
  if (path === "auth/logout") {
    await db`delete from admin.sessions where digest=${digest} and subject=${subject}`;
    return signedIn("");
  }
  try {
    if (path === "auth/begin")
      return answer(await begin(ctx, body.command, body.code));
    if (path === "auth/finish" && body.operation) {
      const result = await finish(ctx, body.proof, body.operation);
      return "secret" in result && result.secret
        ? signedIn(result.secret)
        : answer({ ok: true });
    }
    if (body.command && path === pathFor(body.command)) {
      return answer(await finish(ctx, body.proof, body.command));
    }
    throw new Rejected(400);
  } catch (e) {
    await noteRefusal(db, actor, active, body.command);
    throw e;
  }
}
export function failure(e: unknown) {
  const status =
    e instanceof Rejected
      ? e.status
      : e instanceof z.ZodError || e instanceof SyntaxError
        ? 400
        : 503;
  return answer({ error: status }, status);
}
