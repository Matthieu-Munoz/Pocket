// Launch: the local store and the session meet (local-first, wave LB). The
// root layout imports this module once. It binds the store to the auth
// (`bindLocalData`: unsent count, push, mode, wipe) and the session's token
// to the relay (`setLocalSession`), and lets the outbox go again after a new
// sign-in. Nothing opens here: the controller is created and opened on
// first use (a screen, or the account section asking what a sign-out would
// lose).
import {
  auth,
  bindLocalData,
  getSessionToken,
  onUnauthorized,
  type SessionState,
} from "../auth";
import { localDataPortOf } from "./data-port";
import { localController, setLocalSession } from "./device";

const session = { getToken: getSessionToken, onUnauthorized };

bindLocalData(localDataPortOf(localController));
setLocalSession(session);

let last: SessionState["status"] = auth.getState().status;
auth.subscribe((state) => {
  // Signed in again after an expiry or a sign-out: the outbox goes.
  if (state.status === "signedIn" && last !== "signedIn") {
    setLocalSession(session);
  }
  last = state.status;
});
