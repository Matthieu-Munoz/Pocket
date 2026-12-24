// The encrypted relay (local-first design §7.2). Each call counts against
// the device's relay limit; a refusal is logged with its code only.
import { sql } from "@pocket/db";
import {
  apiRoutes,
  PUSH_MAX_RECORDS,
  type SyncPullResponse,
} from "@pocket/shared";
import { z } from "zod";
import { json, parseJson, parseQuery, validate } from "@/server/api";
import { getDb } from "@/server/db";
import {
  type DeviceViewer,
  deviceRoute,
  LocalFirstError,
  rateLimited,
  tooLarge,
} from "@/server/relay/http";
import { relayLog } from "@/server/relay/log";
import { takeRelayRequest } from "@/server/relay/rate";
import {
  largeRowSlices,
  PullCutError,
  pullForDevice,
  pushChanges,
} from "@/server/relay/relay";

const { syncPull, syncPush } = apiRoutes;

async function relayed(
  event: "push" | "pull",
  viewer: DeviceViewer,
  run: () => Promise<Response>,
): Promise<Response> {
  const start = performance.now();
  let failed = true;
  let counted = false;
  try {
    const rate = takeRelayRequest(viewer.deviceId);
    if (!rate.ok) throw rateLimited(rate.retryAfterSeconds);
    counted = true;
    const result = await run();
    failed = !result.ok;
    return result;
  } catch (error) {
    if (error instanceof LocalFirstError) {
      relayLog(`${event} refused`, {
        pocket: viewer.pocketId,
        device: viewer.deviceId,
        code: error.code,
      });
    }
    throw error;
  } finally {
    if (counted) await count(event, failed, performance.now() - start);
  }
}

/**
 * The day's totals (docs/admin/03-metrics.md), never in a relay transaction
 * and never a change to its answer. A refusal by the limit writes nothing,
 * and a held lock costs a call 300 ms at most, not a connection for good.
 */
async function count(event: "push" | "pull", failed: boolean, ms: number) {
  try {
    await getDb().transaction(async (tx) => {
      await tx.execute(
        sql`select set_config('lock_timeout', '300ms', true), set_config('statement_timeout', '1s', true)`,
      );
      await tx.execute(sql`insert into admin.counters(day,kind,attempts,failures,duration_ms)
        values((now() at time zone 'Europe/Paris')::date,${event},1,${failed ? 1 : 0},${Math.round(ms)})
        on conflict(day,kind) do update set attempts=admin.counters.attempts+1,
        failures=admin.counters.failures+excluded.failures,duration_ms=admin.counters.duration_ms+excluded.duration_ms`);
    });
  } catch {
    console.warn("[relay] metrics unavailable");
  }
}

/** `page` as `json` writes it, its one record's blob filled in from `slices`. */
function streamedPage(
  page: SyncPullResponse,
  slices: AsyncGenerator<string>,
  viewer: DeviceViewer,
): Response {
  const MARK = "AA";
  const checked = syncPull.response.parse({
    ...page,
    records: page.records.map((record) => ({ ...record, blob: MARK })),
  });
  const [head = "", tail = ""] = JSON.stringify(checked).split(
    `"blob":"${MARK}"`,
  );
  async function* body() {
    yield `${head}"blob":"`;
    yield* slices;
    yield `"${tail}`;
  }
  const text = body();
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          const { done, value } = await text.next();
          if (done) controller.close();
          else controller.enqueue(encoder.encode(value));
        } catch (error) {
          if (error instanceof PullCutError) {
            relayLog("pull cut", {
              pocket: viewer.pocketId,
              device: viewer.deviceId,
              reason: error.message,
            });
          }
          throw error;
        }
      },
      async cancel() {
        await text.return(undefined);
      },
    }),
    { headers: { "Content-Type": "application/json" } },
  );
}

export const GET = deviceRoute(async (request, viewer) =>
  relayed("pull", viewer, async () => {
    const { after, receipt } = await parseQuery(request, syncPull.query);
    const { page, large } = await pullForDevice(
      getDb(),
      viewer,
      after,
      receipt,
      request.signal,
    );
    relayLog("pull", {
      pocket: viewer.pocketId,
      device: viewer.deviceId,
      after,
      records: page.records.length,
      seq: page.seq,
      more: page.more,
    });
    return large
      ? streamedPage(page, largeRowSlices(getDb(), viewer, large), viewer)
      : json(page, syncPull.response);
  }),
);

/**
 * The count comes first: checking each of a million small records takes far
 * longer than refusing them (413, as `checkPush`).
 */
async function pushBody(request: Request) {
  const body = await parseJson(request, z.unknown());
  const records = (body as { records?: unknown } | null)?.records;
  if (Array.isArray(records) && records.length > PUSH_MAX_RECORDS) {
    throw tooLarge();
  }
  return validate(syncPush.request, body);
}

export const POST = deviceRoute(async (request, viewer) =>
  relayed("push", viewer, async () => {
    const { records, part, receipt, proof } = await pushBody(request);
    return json(
      await pushChanges(
        getDb(),
        viewer,
        records,
        new Date(),
        part,
        receipt,
        proof,
        request.signal,
      ),
      syncPush.response,
    );
  }),
);
