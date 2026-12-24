// The route table is roadmap §2.4, one entry per route.
import { describe, expect, it } from "vitest";
import { apiRoutes } from "./routes";

const expected: [string, string, string][] = [
  ["health", "GET", "/api/health"],
  // settings, setup
  ["settingsGet", "GET", "/api/settings"],
  ["settingsPatch", "PATCH", "/api/settings"],
  ["settingsStartDay", "POST", "/api/settings/start-day"],
  ["setupGet", "GET", "/api/setup"],
  ["setupPatch", "PATCH", "/api/setup"],
  ["setupBeforePocket", "POST", "/api/setup/before-pocket"],
  // accounts, pots
  ["accountsList", "GET", "/api/accounts"],
  ["accountsCreate", "POST", "/api/accounts"],
  ["accountsPatch", "PATCH", "/api/accounts/:id"],
  ["accountsArchive", "POST", "/api/accounts/:id/archive"],
  ["accountsUnarchive", "POST", "/api/accounts/:id/unarchive"],
  ["accountsCorrect", "POST", "/api/accounts/:id/correct"],
  ["potsList", "GET", "/api/pots"],
  ["potsCreate", "POST", "/api/pots"],
  ["potsPatch", "PATCH", "/api/pots/:id"],
  ["potsArchive", "POST", "/api/pots/:id/archive"],
  ["potsUnarchive", "POST", "/api/pots/:id/unarchive"],
  // groups, lines
  ["groupsList", "GET", "/api/groups"],
  ["groupsCreate", "POST", "/api/groups"],
  ["groupsPatch", "PATCH", "/api/groups/:id"],
  ["groupsArchive", "POST", "/api/groups/:id/archive"],
  ["groupsUnarchive", "POST", "/api/groups/:id/unarchive"],
  ["groupsDelete", "DELETE", "/api/groups/:id"],
  ["linesList", "GET", "/api/lines"],
  ["linesCreate", "POST", "/api/lines"],
  ["linesPatch", "PATCH", "/api/lines/:id"],
  ["linesDelete", "DELETE", "/api/lines/:id"],
  ["linesArchive", "POST", "/api/lines/:id/archive"],
  ["linesUnarchive", "POST", "/api/lines/:id/unarchive"],
  ["lineOverridesPut", "PUT", "/api/lines/:id/overrides/:month"],
  ["lineOverridesDelete", "DELETE", "/api/lines/:id/overrides/:month"],
  ["linesInstalment", "POST", "/api/lines/instalment"],
  ["linesSetAside", "POST", "/api/lines/set-aside"],
  // transactions, tags
  ["transactionsList", "GET", "/api/transactions"],
  ["transactionsUpsert", "PUT", "/api/transactions/:id"],
  ["transactionsDelete", "DELETE", "/api/transactions/:id"],
  ["transactionsRestore", "POST", "/api/transactions/:id/restore"],
  ["tagsList", "GET", "/api/tags"],
  // sync
  ["bootstrap", "GET", "/api/bootstrap"],
  ["sync", "POST", "/api/sync"],
  // months, due, move
  ["monthsList", "GET", "/api/months"],
  ["monthSummary", "GET", "/api/months/:month/summary"],
  ["dueValidate", "POST", "/api/due/validate"],
  ["dueSkip", "POST", "/api/due/skip"],
  ["planMove", "POST", "/api/plan/move"],
  ["subscriptions", "GET", "/api/subscriptions"],
  // transfers
  ["transfersPending", "GET", "/api/transfers/pending"],
  ["transfersDone", "POST", "/api/transfers/pending/:id/done"],
  ["transfersUpdate", "PATCH", "/api/transfers/pending/:id"],
  ["transfersDelete", "DELETE", "/api/transfers/pending/:id"],
  ["transfersRestore", "POST", "/api/transfers/pending/:id/restore"],
  // close
  ["closePreview", "GET", "/api/months/:month/close"],
  ["closeMonth", "POST", "/api/months/:month/close"],
  ["reopenMonth", "POST", "/api/months/:month/reopen"],
  // ahead, reports
  ["ahead", "GET", "/api/ahead"],
  ["aheadYear", "GET", "/api/ahead/year"],
  ["reportsMonthly", "GET", "/api/reports/monthly"],
  ["reportsGroups", "GET", "/api/reports/groups"],
  // check-in, export
  ["checkIn", "GET", "/api/check-in"],
  ["checkInDone", "POST", "/api/check-in/done"],
  ["exportJson", "GET", "/api/export.json"],
  ["exportZip", "GET", "/api/export.zip"],
  // app update
  ["appRelease", "GET", "/api/app/release"],
  // local-first (plan, Task K1; design §5.4): auth, account, devices
  ["authGoogleToken", "POST", "/api/auth/google/token"],
  ["authDev", "POST", "/api/auth/dev"],
  ["authSession", "GET", "/api/auth/session"],
  ["authLogout", "POST", "/api/auth/logout"],
  ["authLogoutAll", "POST", "/api/auth/logout-all"],
  ["me", "GET", "/api/me"],
  ["meDelete", "POST", "/api/me/delete"],
  ["devicesRegister", "POST", "/api/devices"],
  ["devicesUpdate", "PATCH", "/api/devices/:id"],
  ["devicesRevoke", "DELETE", "/api/devices/:id"],
  ["devicesKey", "POST", "/api/devices/key"],
  // the data home
  ["pocketSyncMode", "POST", "/api/pocket/sync-mode"],
  ["pocketHome", "POST", "/api/pocket/home"],
  // the relay
  ["syncPull", "GET", "/api/sync/changes"],
  ["syncPush", "POST", "/api/sync/changes"],
  // keys, pairing
  ["keysEnvelopeGet", "GET", "/api/keys/envelope"],
  ["keysEnvelopePut", "PUT", "/api/keys/envelope"],
  ["keysRotate", "POST", "/api/keys/rotate"],
  ["pairingsCreate", "POST", "/api/pairings"],
  ["pairingsApprove", "PUT", "/api/pairings/:id"],
  ["pairingsPoll", "GET", "/api/pairings/:id"],
  // the migration's bridge (removed with the legacy tables)
  ["legacyExport", "GET", "/api/legacy/export.json"],
];

describe("apiRoutes", () => {
  it("is roadmap §2.4, route for route", () => {
    const actual = Object.entries(apiRoutes).map(([name, r]) => [
      name,
      r.method,
      r.path,
    ]);
    expect(actual).toEqual(expected);
  });

  it("has no two routes on the same method and path", () => {
    const keys = Object.values(apiRoutes).map((r) => `${r.method} ${r.path}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("GET and DELETE routes take no body", () => {
    for (const r of Object.values(apiRoutes)) {
      if (r.method === "GET" || r.method === "DELETE")
        expect("request" in r).toBe(false);
    }
  });
});
