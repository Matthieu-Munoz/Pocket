// The encrypted relay (local-first design §7.2). Each call counts against
// the device's relay limit; a refusal is logged with its code only.
import { apiRoutes } from "@pocket/shared";
import { json, parseJson, parseQuery } from "@/server/api";
import { getDb } from "@/server/db";
import {
  type DeviceViewer,
  deviceRoute,
  LocalFirstError,
  rateLimited,
} from "@/server/relay/http";
import { relayLog } from "@/server/relay/log";
import { takeRelayRequest } from "@/server/relay/rate";
import { pullChanges, pushChanges, recordPull } from "@/server/relay/relay";

const { syncPull, syncPush } = apiRoutes;

async function relayed(
  event: "push" | "pull",
  viewer: DeviceViewer,
  run: () => Promise<Response>,
): Promise<Response> {
  try {
    const rate = takeRelayRequest(viewer.deviceId);
    if (!rate.ok) throw rateLimited(rate.retryAfterSeconds);
    return await run();
  } catch (error) {
    if (error instanceof LocalFirstError) {
      relayLog(`${event} refused`, {
        pocket: viewer.pocketId,
        device: viewer.deviceId,
        code: error.code,
      });
    }
    throw error;
  }
}

export const GET = deviceRoute(async (request, viewer) =>
  relayed("pull", viewer, async () => {
    const { after } = await parseQuery(request, syncPull.query);
    const page = await pullChanges(getDb(), viewer.pocketId, after);
    await recordPull(getDb(), viewer.deviceId, after, page.seq);
    relayLog("pull", {
      pocket: viewer.pocketId,
      device: viewer.deviceId,
      after,
      records: page.records.length,
      seq: page.seq,
      more: page.more,
    });
    return json(page, syncPull.response);
  }),
);

export const POST = deviceRoute(async (request, viewer) =>
  relayed("push", viewer, async () => {
    const { records } = await parseJson(request, syncPush.request);
    return json(await pushChanges(getDb(), viewer, records), syncPush.response);
  }),
);
