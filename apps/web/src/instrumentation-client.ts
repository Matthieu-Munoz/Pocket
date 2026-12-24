// Runs in every page before the app starts (Next's instrumentation-client):
// the address is in its present form before the router reads it, and before
// any request could repeat it.
import { followSignOut, settleAddress } from "@/ui/pocket/return-place";

settleAddress();
followSignOut();
