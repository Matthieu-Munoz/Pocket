import { apiRoutes } from "@pocket/shared";
import { json, parseJson } from "@/server/api";
import { readToken } from "@/server/auth/request";
import { getDb } from "@/server/db";
import { registerDevice } from "@/server/devices/devices";
import { viewerRoute } from "@/server/relay/http";

const { devicesRegister } = apiRoutes;

export const POST = viewerRoute(async (request, viewer) => {
  const input = await parseJson(request, devicesRegister.request);
  const { device, created } = await registerDevice(
    getDb(),
    viewer,
    readToken(request) ?? "",
    input,
  );
  return json(device, devicesRegister.response, created ? 201 : 200);
});
