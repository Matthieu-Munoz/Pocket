"use client";

import {
  type ComptesView,
  COMPTES_COPY as copy,
  type DiscoveryKey,
  type DiscoverySlip,
  discoveryUnderstood,
  type Id,
  OBJECTS_COPY,
  stackSlips,
} from "@pocket/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { focusAfterSheet } from "@/ui/discover/focus-after";
import { useSlipSheet } from "@/ui/discover/slip-sheet";
import { useDiscoverySlip } from "@/ui/discover/use-discovery-slip";
// Not from the index: it would bring every object's code to the first load.
import { PocketAccountRows } from "@/ui/objects/pocket-account-row";
import { Pocket } from "@/ui/objects/pocket-pager";
import { ObjectSheet } from "@/ui/objects/sheet";
import { SlipList, SlipStack } from "@/ui/objects/slip-stack";
import { useLocalToday } from "@/ui/plan/local-data";
import { Button } from "@/ui/system/button";
import { useMedia } from "@/ui/system/use-compact";
import { AccountDayReader } from "./account-day-reader";
import { accountHref } from "./account-href";
import styles from "./comptes-pocket.module.css";
import type { ComptesPocketProps } from "./comptes-screen";
import type { PendingAction } from "./pending-write";

type ToDo = ComptesView["slips"]["all"][number];
/** What waits, then a discovery slip. */
type Slip = ToDo | DiscoverySlip;

const tall = (slip: Slip) => slip.key === "discovery";

const warningHref = (slip: Slip) =>
  slip.key === "low" ? accountHref(slip.accountId) : undefined;

export function slipActions(
  {
    onPending,
    onSheet,
    onCreatePot,
  }: Pick<ComptesPocketProps, "onPending" | "onSheet" | "onCreatePot">,
  open: (id: Id) => void,
  discovery?: {
    putAway: (key: DiscoveryKey) => void;
    more: (slip: DiscoverySlip) => Promise<"ignore" | undefined>;
    /** Its button is about to open a sheet. */
    opens: () => void;
  },
) {
  return {
    more(slip: Slip) {
      if (slip.key === "discovery") return discovery?.more(slip);
      if (slip.key === "low") {
        open(slip.accountId);
        return;
      }
      // The detail owns retry. It only releases the held stack on close,
      // after a successful local write or with no result on dismissal.
      return new Promise<PendingAction | undefined>((finish) =>
        onSheet({ kind: "pending", id: slip.action.id }, (end) =>
          finish(end === "kept" ? undefined : end),
        ),
      );
    },
    act(slip: Slip) {
      if (slip.key === "discovery") {
        const { slip: key } = slip.action;
        // The slip of a pot stays until there is one.
        if (!discoveryUnderstood(key)) {
          discovery?.opens();
          onCreatePot();
          return undefined;
        }
        discovery?.putAway(key);
        return Promise.resolve(true);
      }
      if (slip.key === "transfer")
        return onPending(slip.action.id, "done", slip).then(() => true);
      if (slip.action.kind === "account") open(slip.action.id);
      else onSheet({ kind: "transfer", draft: slip.action });
      return undefined;
    },
  };
}

export function ComptesPocket(props: ComptesPocketProps) {
  const { view, onCreateAccount } = props;
  const { lead, others, total, conclusion } = view.everyday;
  const current =
    view.detail?.kind === "account" ? view.detail.account.id : null;
  const { focusId } = view.slips;
  const router = useRouter();
  const [showAll, setShowAll] = useState(false);
  const [held, setHeld] = useState<Slip[] | null>(null);
  const front = useRef<HTMLDivElement>(null);
  const discovery = useDiscoverySlip({
    screen: "accounts",
    today: useLocalToday(),
    mouse: useMedia("(hover: hover) and (pointer: fine)"),
    waiting: view.slips.all,
    // No curve to read a day on: nothing to teach.
    unable: view.line ? null : "day",
    within: front,
  });
  const review = useSlipSheet(discovery.putAway);
  const waiting = useMemo<Slip[]>(
    () =>
      discovery.slip ? [...view.slips.all, discovery.slip] : view.slips.all,
    [view.slips.all, discovery.slip],
  );
  const all = held ?? waiting;
  function waitForList<T>(answer: Promise<T> | undefined) {
    if (!answer) return;
    setHeld(all);
    return answer.finally(() => setHeld(null));
  }
  const account = useRef<HTMLAnchorElement>(null);
  const create = useRef<HTMLButtonElement>(null);
  const focusNext = lead ? account : create;
  const open = (id: Id) => router.push(accountHref(id));
  const actions = slipActions(props, open, {
    putAway: (key) => discovery.putAway?.(key),
    more: review.more,
    opens: () =>
      focusAfterSheet(
        () =>
          front.current?.querySelector<HTMLElement>("[data-slip-do]") ??
          focusNext.current,
      ),
  });

  // A new direct request takes precedence over a previously raised slip.
  // Do not remount on completion: the stack must finish putting it away.
  const [requested, setRequested] = useState(focusId);
  const focused = useRef<string | null>(null);
  if (focusId && focusId !== requested) setRequested(focusId);
  useEffect(() => {
    if (!focusId || focused.current === focusId) return;
    focused.current = focusId;
    const target = front.current?.querySelector<HTMLElement>("[data-slip-do]");
    target?.focus({ preventScroll: true });
    front.current?.scrollIntoView({ block: "nearest" });
  }, [focusId]);
  function closeList() {
    setShowAll(false);
    // The count that opened this sheet disappears at three remaining
    // slips. Restore focus to the first action, or to the pocket itself.
    if (stackSlips(all).rest === 0) {
      const target =
        front.current?.querySelector<HTMLElement>("[data-slip-do]");
      (target ?? focusNext.current)?.focus({ preventScroll: true });
    }
  }

  const stack = (
    <div ref={front} className={styles.stack}>
      <SlipStack
        key={requested}
        slips={all}
        onAct={actions.act}
        onMore={actions.more}
        href={warningHref}
        tall={tall}
        retry={copy.retry}
        onAll={() => setShowAll(true)}
        focusNext={focusNext}
      />
    </div>
  );
  const content = (
    <>
      {lead ? (
        view.line ? (
          <AccountDayReader
            lead={lead}
            line={view.line}
            focusNext={account}
            chosen={current === lead.id}
          />
        ) : (
          <Link
            href={accountHref(lead.id)}
            className={styles.fallback}
            aria-current={current === lead.id ? "page" : undefined}
            ref={account}
          >
            <span className="sr-only">{lead.spoken}</span>
            <span aria-hidden>{lead.name}</span>{" "}
            <b aria-hidden className="num-ink">
              {lead.amount}
            </b>
          </Link>
        )
      ) : (
        <div
          className={styles.empty}
          ref={(node) => {
            create.current = node?.querySelector("button") ?? null;
          }}
        >
          <Button
            variant="text"
            tone="onBrand"
            onClick={onCreateAccount}
            aria-haspopup="dialog"
          >
            {copy.addAccount}
          </Button>
        </div>
      )}
      {others.length > 0 ? (
        <div className={styles.rows}>
          <PocketAccountRows
            title=""
            rows={others}
            href={accountHref}
            current={current}
          />
        </div>
      ) : null}
    </>
  );
  const bottom =
    total && conclusion ? (
      <span className="obj-note">
        <span className="sr-only">{total.spoken}</span>
        <b aria-hidden className="num-ink text-on-brand">
          {total.text}
        </b>
        {conclusion.slice(total.text.length)}
      </span>
    ) : null;
  return (
    <>
      <Pocket
        slips={stack}
        pages={[{ id: "comptes", name: copy.title, content }]}
        line={bottom}
      />
      <ObjectSheet
        title={OBJECTS_COPY.toDo}
        open={showAll && all.length > 0}
        onClose={closeList}
      >
        {showAll ? (
          <SlipList
            slips={all}
            retry={copy.retry}
            onMore={(slip) => waitForList(actions.more(slip))}
            href={warningHref}
            onAct={(slip) => {
              if (slip.key === "low" || slip.id === "discovery:pot")
                setShowAll(false);
              return waitForList(actions.act(slip));
            }}
          />
        ) : null}
      </ObjectSheet>
      {review.sheet}
    </>
  );
}
