// Whether what changes on the screen now is the person's own doing, on this
// phone: movement answers what they did here, anything else cross-fades
// (06-motion, principles 1 and 2). The web's twin is ui/pocket/own-change.
// `CrossFade` and `RowMotion` both ask here, so no list moves on a sync.
//
// The writes say it, at the one place each goes through the store: pass
// `noteOwnChange` as (or call it in) `store.run`'s `beforeEmit`, which runs
// just before the screens are told. A refused write never gets there, and
// automatic entries and pulls don't pass it.
//
//   store.run(command, { beforeEmit: noteOwnChange })
import { createMoment } from "./moment";

const moment = createMoment();

/** A write the person asked for is about to show on the screens. */
export const noteOwnChange: () => void = moment.note;

/** Whether one is landing now. Reading it takes nothing. */
export const ownChangeNow: () => boolean = moment.now;
