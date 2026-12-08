import { apiRoutes } from "@pocket/shared";
import { json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { getSettingsResponse, patchSettings } from "@/server/services/settings";

const { settingsGet, settingsPatch } = apiRoutes;

export const GET = serviceRoute(async () =>
  json(await getSettingsResponse(getDb()), settingsGet.response),
);

export const PATCH = serviceRoute(async (request) => {
  const patch = await parseJson(request, settingsPatch.request);
  return json(await patchSettings(getDb(), patch), settingsPatch.response);
});
