// The API route table, roadmap §2.4: one entry per route, keyed by a stable
// name. Route handlers parse with `request` / `query` and answer `response`;
// `createApiClient()` builds one typed function per entry.
import { z } from "zod";
import {
  accountCreateSchema,
  accountPatchSchema,
  accountSchema,
} from "../domain/accounts";
import { okSchema } from "../domain/common";
import {
  groupCreateSchema,
  groupPatchSchema,
  groupSchema,
} from "../domain/groups";
import { checkInSchema } from "../domain/habits";
import {
  lineCreateSchema,
  lineOverridePutSchema,
  lineOverrideSchema,
  linePatchSchema,
  lineSchema,
} from "../domain/lines";
import { potCreateSchema, potPatchSchema, potSchema } from "../domain/pots";
import { settingsPatchSchema } from "../domain/settings";
import { transactionUpsertSchema } from "../domain/transactions";
import {
  pendingTransferDoneSchema,
  pendingTransferPatchSchema,
} from "../domain/transfers";
import {
  accountCorrectRequestSchema,
  accountCorrectResponseSchema,
  accountsListQuerySchema,
  accountsListResponseSchema,
} from "./accounts";
import {
  aheadQuerySchema,
  aheadResponseSchema,
  aheadYearQuerySchema,
  aheadYearResponseSchema,
} from "./ahead";
import { appReleaseSchema } from "./app";
import {
  devSignInRequestSchema,
  googleTokenRequestSchema,
  sessionResponseSchema,
  signInResponseSchema,
} from "./auth";
import {
  checkInDoneRequestSchema,
  checkInQuerySchema,
  weekReviewSchema,
} from "./checkin";
import {
  closePreviewSchema,
  closeRequestSchema,
  closeResponseSchema,
  reopenResponseSchema,
} from "./close";
import {
  deviceRegisterRequestSchema,
  deviceSchema,
  deviceUpdateRequestSchema,
} from "./devices";
import { exportJsonSchema } from "./export";
import { groupsListQuerySchema, groupsListResponseSchema } from "./groups";
import { healthSchema } from "./health";
import {
  deviceKeyRequestSchema,
  deviceKeyResponseSchema,
  keyEnvelopePutRequestSchema,
  keyEnvelopeResponseSchema,
  keyEnvelopeSchema,
  keyRotateRequestSchema,
  keyRotateResponseSchema,
} from "./keys";
import { legacyExportResponseSchema } from "./legacy";
import {
  instalmentRequestSchema,
  instalmentResponseSchema,
  linesListQuerySchema,
  linesListResponseSchema,
  setAsideRequestSchema,
  setAsideResponseSchema,
} from "./lines";
import { meResponseSchema } from "./me";
import {
  dueSkipRequestSchema,
  dueSkipResponseSchema,
  dueValidateRequestSchema,
  dueValidateResponseSchema,
  monthSummarySchema,
  monthsListResponseSchema,
  planMoveRequestSchema,
  planMoveResponseSchema,
  subscriptionsResponseSchema,
} from "./months";
import {
  pairingApproveRequestSchema,
  pairingCreatedSchema,
  pairingPollResponseSchema,
} from "./pairing";
import {
  pocketHomeRequestSchema,
  pocketInfoSchema,
  syncModeRequestSchema,
} from "./pocket";
import { potsListQuerySchema, potsListResponseSchema } from "./pots";
import {
  syncPullQuerySchema,
  syncPullResponseSchema,
  syncPushRequestSchema,
  syncPushResponseSchema,
} from "./relay";
import {
  reportsGroupsQuerySchema,
  reportsGroupsResponseSchema,
  reportsMonthlyQuerySchema,
  reportsMonthlyResponseSchema,
} from "./reports";
import {
  settingsResponseSchema,
  startDayRequestSchema,
  startDayResponseSchema,
} from "./settings";
import {
  beforePocketRequestSchema,
  beforePocketResponseSchema,
  setupPatchSchema,
  setupStateSchema,
} from "./setup";
import {
  bootstrapResponseSchema,
  syncRequestSchema,
  syncResponseSchema,
} from "./sync";
import {
  tagsListResponseSchema,
  transactionResponseSchema,
  transactionsListQuerySchema,
  transactionsListResponseSchema,
} from "./transactions";
import {
  pendingTransferResponseSchema,
  transferDoneResponseSchema,
  transfersPendingResponseSchema,
} from "./transfers";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type ApiRoute = {
  method: HttpMethod;
  /** `/api/...`, params as `:name`. */
  path: `/api/${string}`;
  /** JSON body. */
  request?: z.ZodType;
  /** Query string. */
  query?: z.ZodType;
  response: z.ZodType;
  /** Binary response: the client returns it unparsed. */
  raw?: true;
};

const route = <const R extends ApiRoute>(r: R): R => r;

export const apiRoutes = {
  health: route({ method: "GET", path: "/api/health", response: healthSchema }),

  // settings, setup (Phase 1; before-pocket: 2)
  settingsGet: route({
    method: "GET",
    path: "/api/settings",
    response: settingsResponseSchema,
  }),
  settingsPatch: route({
    method: "PATCH",
    path: "/api/settings",
    request: settingsPatchSchema,
    response: settingsResponseSchema,
  }),
  settingsStartDay: route({
    method: "POST",
    path: "/api/settings/start-day",
    request: startDayRequestSchema,
    response: startDayResponseSchema,
  }),
  setupGet: route({
    method: "GET",
    path: "/api/setup",
    response: setupStateSchema,
  }),
  setupPatch: route({
    method: "PATCH",
    path: "/api/setup",
    request: setupPatchSchema,
    response: setupStateSchema,
  }),
  setupBeforePocket: route({
    method: "POST",
    path: "/api/setup/before-pocket",
    request: beforePocketRequestSchema,
    response: beforePocketResponseSchema,
  }),

  // accounts, pots (Phase 1; correct: 2)
  accountsList: route({
    method: "GET",
    path: "/api/accounts",
    query: accountsListQuerySchema,
    response: accountsListResponseSchema,
  }),
  accountsCreate: route({
    method: "POST",
    path: "/api/accounts",
    request: accountCreateSchema,
    response: accountSchema,
  }),
  accountsPatch: route({
    method: "PATCH",
    path: "/api/accounts/:id",
    request: accountPatchSchema,
    response: accountSchema,
  }),
  accountsArchive: route({
    method: "POST",
    path: "/api/accounts/:id/archive",
    response: accountSchema,
  }),
  accountsUnarchive: route({
    method: "POST",
    path: "/api/accounts/:id/unarchive",
    response: accountSchema,
  }),
  accountsCorrect: route({
    method: "POST",
    path: "/api/accounts/:id/correct",
    request: accountCorrectRequestSchema,
    response: accountCorrectResponseSchema,
  }),
  potsList: route({
    method: "GET",
    path: "/api/pots",
    query: potsListQuerySchema,
    response: potsListResponseSchema,
  }),
  potsCreate: route({
    method: "POST",
    path: "/api/pots",
    request: potCreateSchema,
    response: potSchema,
  }),
  potsPatch: route({
    method: "PATCH",
    path: "/api/pots/:id",
    request: potPatchSchema,
    response: potSchema,
  }),
  potsArchive: route({
    method: "POST",
    path: "/api/pots/:id/archive",
    response: potSchema,
  }),
  potsUnarchive: route({
    method: "POST",
    path: "/api/pots/:id/unarchive",
    response: potSchema,
  }),

  // groups, lines (Phase 1; instalment, set-aside: 4)
  groupsList: route({
    method: "GET",
    path: "/api/groups",
    query: groupsListQuerySchema,
    response: groupsListResponseSchema,
  }),
  groupsCreate: route({
    method: "POST",
    path: "/api/groups",
    request: groupCreateSchema,
    response: groupSchema,
  }),
  groupsPatch: route({
    method: "PATCH",
    path: "/api/groups/:id",
    request: groupPatchSchema,
    response: groupSchema,
  }),
  groupsArchive: route({
    method: "POST",
    path: "/api/groups/:id/archive",
    response: groupSchema,
  }),
  groupsUnarchive: route({
    method: "POST",
    path: "/api/groups/:id/unarchive",
    response: groupSchema,
  }),
  groupsDelete: route({
    method: "DELETE",
    path: "/api/groups/:id",
    response: okSchema,
  }),
  linesList: route({
    method: "GET",
    path: "/api/lines",
    query: linesListQuerySchema,
    response: linesListResponseSchema,
  }),
  linesCreate: route({
    method: "POST",
    path: "/api/lines",
    request: lineCreateSchema,
    response: lineSchema,
  }),
  linesPatch: route({
    method: "PATCH",
    path: "/api/lines/:id",
    request: linePatchSchema,
    response: lineSchema,
  }),
  linesDelete: route({
    method: "DELETE",
    path: "/api/lines/:id",
    response: okSchema,
  }),
  linesArchive: route({
    method: "POST",
    path: "/api/lines/:id/archive",
    response: lineSchema,
  }),
  linesUnarchive: route({
    method: "POST",
    path: "/api/lines/:id/unarchive",
    response: lineSchema,
  }),
  lineOverridesPut: route({
    method: "PUT",
    path: "/api/lines/:id/overrides/:month",
    request: lineOverridePutSchema,
    response: lineOverrideSchema,
  }),
  lineOverridesDelete: route({
    method: "DELETE",
    path: "/api/lines/:id/overrides/:month",
    response: okSchema,
  }),
  linesInstalment: route({
    method: "POST",
    path: "/api/lines/instalment",
    request: instalmentRequestSchema,
    response: instalmentResponseSchema,
  }),
  linesSetAside: route({
    method: "POST",
    path: "/api/lines/set-aside",
    request: setAsideRequestSchema,
    response: setAsideResponseSchema,
  }),

  // transactions, tags (Phase 2)
  transactionsList: route({
    method: "GET",
    path: "/api/transactions",
    query: transactionsListQuerySchema,
    response: transactionsListResponseSchema,
  }),
  transactionsUpsert: route({
    method: "PUT",
    path: "/api/transactions/:id",
    request: transactionUpsertSchema,
    response: transactionResponseSchema,
  }),
  transactionsDelete: route({
    method: "DELETE",
    path: "/api/transactions/:id",
    response: transactionResponseSchema,
  }),
  transactionsRestore: route({
    method: "POST",
    path: "/api/transactions/:id/restore",
    response: transactionResponseSchema,
  }),
  tagsList: route({
    method: "GET",
    path: "/api/tags",
    response: tagsListResponseSchema,
  }),

  // sync (Phase 2)
  bootstrap: route({
    method: "GET",
    path: "/api/bootstrap",
    response: bootstrapResponseSchema,
  }),
  sync: route({
    method: "POST",
    path: "/api/sync",
    request: syncRequestSchema,
    response: syncResponseSchema,
  }),

  // months, due, move (Phase 3)
  monthsList: route({
    method: "GET",
    path: "/api/months",
    response: monthsListResponseSchema,
  }),
  monthSummary: route({
    method: "GET",
    path: "/api/months/:month/summary",
    response: monthSummarySchema,
  }),
  dueValidate: route({
    method: "POST",
    path: "/api/due/validate",
    request: dueValidateRequestSchema,
    response: dueValidateResponseSchema,
  }),
  dueSkip: route({
    method: "POST",
    path: "/api/due/skip",
    request: dueSkipRequestSchema,
    response: dueSkipResponseSchema,
  }),
  planMove: route({
    method: "POST",
    path: "/api/plan/move",
    request: planMoveRequestSchema,
    response: planMoveResponseSchema,
  }),
  subscriptions: route({
    method: "GET",
    path: "/api/subscriptions",
    response: subscriptionsResponseSchema,
  }),

  // transfers (Phase 4)
  transfersPending: route({
    method: "GET",
    path: "/api/transfers/pending",
    response: transfersPendingResponseSchema,
  }),
  transfersDone: route({
    method: "POST",
    path: "/api/transfers/pending/:id/done",
    request: pendingTransferDoneSchema,
    response: transferDoneResponseSchema,
  }),
  transfersUpdate: route({
    method: "PATCH",
    path: "/api/transfers/pending/:id",
    request: pendingTransferPatchSchema,
    response: pendingTransferResponseSchema,
  }),
  transfersDelete: route({
    method: "DELETE",
    path: "/api/transfers/pending/:id",
    response: pendingTransferResponseSchema,
  }),
  transfersRestore: route({
    method: "POST",
    path: "/api/transfers/pending/:id/restore",
    response: pendingTransferResponseSchema,
  }),

  // close (Phase 5)
  closePreview: route({
    method: "GET",
    path: "/api/months/:month/close",
    response: closePreviewSchema,
  }),
  closeMonth: route({
    method: "POST",
    path: "/api/months/:month/close",
    request: closeRequestSchema,
    response: closeResponseSchema,
  }),
  reopenMonth: route({
    method: "POST",
    path: "/api/months/:month/reopen",
    response: reopenResponseSchema,
  }),

  // ahead, reports (Phase 5)
  ahead: route({
    method: "GET",
    path: "/api/ahead",
    query: aheadQuerySchema,
    response: aheadResponseSchema,
  }),
  aheadYear: route({
    method: "GET",
    path: "/api/ahead/year",
    query: aheadYearQuerySchema,
    response: aheadYearResponseSchema,
  }),
  reportsMonthly: route({
    method: "GET",
    path: "/api/reports/monthly",
    query: reportsMonthlyQuerySchema,
    response: reportsMonthlyResponseSchema,
  }),
  reportsGroups: route({
    method: "GET",
    path: "/api/reports/groups",
    query: reportsGroupsQuerySchema,
    response: reportsGroupsResponseSchema,
  }),

  // check-in, export (Phase 6)
  checkIn: route({
    method: "GET",
    path: "/api/check-in",
    query: checkInQuerySchema,
    response: weekReviewSchema,
  }),
  checkInDone: route({
    method: "POST",
    path: "/api/check-in/done",
    request: checkInDoneRequestSchema,
    response: checkInSchema,
  }),
  exportJson: route({
    method: "GET",
    path: "/api/export.json",
    response: exportJsonSchema,
  }),
  exportZip: route({
    method: "GET",
    path: "/api/export.zip",
    response: z.unknown(),
    raw: true,
  }),

  // app update (Phase 6)
  appRelease: route({
    method: "GET",
    path: "/api/app/release",
    response: appReleaseSchema,
  }),

  // local-first (plan, Task K1; design §5.4): sign-in and sessions
  // (`GET auth/google/start` and `/callback` are redirects, not listed)
  authGoogleToken: route({
    method: "POST",
    path: "/api/auth/google/token",
    request: googleTokenRequestSchema,
    response: signInResponseSchema,
  }),
  authDev: route({
    method: "POST",
    path: "/api/auth/dev",
    request: devSignInRequestSchema,
    response: signInResponseSchema,
  }),
  authSession: route({
    method: "GET",
    path: "/api/auth/session",
    response: sessionResponseSchema,
  }),
  authLogout: route({
    method: "POST",
    path: "/api/auth/logout",
    response: okSchema,
  }),
  authLogoutAll: route({
    method: "POST",
    path: "/api/auth/logout-all",
    response: okSchema,
  }),

  // the account and its devices
  me: route({ method: "GET", path: "/api/me", response: meResponseSchema }),
  meDelete: route({
    method: "POST",
    path: "/api/me/delete",
    response: okSchema,
  }),
  devicesRegister: route({
    method: "POST",
    path: "/api/devices",
    request: deviceRegisterRequestSchema,
    response: deviceSchema,
  }),
  devicesUpdate: route({
    method: "PATCH",
    path: "/api/devices/:id",
    request: deviceUpdateRequestSchema,
    response: deviceSchema,
  }),
  devicesRevoke: route({
    method: "DELETE",
    path: "/api/devices/:id",
    response: okSchema,
  }),

  devicesKey: route({
    method: "POST",
    path: "/api/devices/key",
    request: deviceKeyRequestSchema,
    response: deviceKeyResponseSchema,
  }),

  // the data home
  pocketSyncMode: route({
    method: "POST",
    path: "/api/pocket/sync-mode",
    request: syncModeRequestSchema,
    response: pocketInfoSchema,
  }),
  pocketHome: route({
    method: "POST",
    path: "/api/pocket/home",
    request: pocketHomeRequestSchema,
    response: pocketInfoSchema,
  }),

  // the relay
  syncPull: route({
    method: "GET",
    path: "/api/sync/changes",
    query: syncPullQuerySchema,
    response: syncPullResponseSchema,
  }),
  syncPush: route({
    method: "POST",
    path: "/api/sync/changes",
    request: syncPushRequestSchema,
    response: syncPushResponseSchema,
  }),

  // keys and pairing
  keysEnvelopeGet: route({
    method: "GET",
    path: "/api/keys/envelope",
    response: keyEnvelopeResponseSchema,
  }),
  keysEnvelopePut: route({
    method: "PUT",
    path: "/api/keys/envelope",
    request: keyEnvelopePutRequestSchema,
    response: keyEnvelopeSchema,
  }),
  keysRotate: route({
    method: "POST",
    path: "/api/keys/rotate",
    request: keyRotateRequestSchema,
    response: keyRotateResponseSchema,
  }),
  pairingsCreate: route({
    method: "POST",
    path: "/api/pairings",
    response: pairingCreatedSchema,
  }),
  pairingsApprove: route({
    method: "PUT",
    path: "/api/pairings/:id",
    request: pairingApproveRequestSchema,
    response: okSchema,
  }),
  pairingsPoll: route({
    method: "GET",
    path: "/api/pairings/:id",
    response: pairingPollResponseSchema,
  }),

  // the migration's bridge, removed with the legacy tables (design §11)
  legacyExport: route({
    method: "GET",
    path: "/api/legacy/export.json",
    response: legacyExportResponseSchema,
  }),
} as const satisfies Record<string, ApiRoute>;

export type ApiRoutes = typeof apiRoutes;
export type ApiRouteName = keyof ApiRoutes;
