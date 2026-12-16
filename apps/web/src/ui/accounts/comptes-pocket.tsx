"use client";

import {
  type ComptesView,
  COMPTES_COPY as copy,
  type Id,
  OBJECTS_COPY,
} from "@pocket/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ObjectSheet,
  Pocket,
  PocketAccountRows,
  SlipList,
  SlipStack,
} from "@/ui/objects";
import { Button } from "@/ui/system/button";
import { AccountDayReader } from "./account-day-reader";
import { accountHref } from "./accounts-view";
import styles from "./comptes-pocket.module.css";
import type { ComptesPocketProps } from "./comptes-screen";

type Slip = ComptesView["slips"]["all"][number];

// In Comptes a warning title opens the account, even while the button
// proposes a transfer. The shared stack activates titles with detail.
function withDetail(slip: Slip) {
  return slip.key === "low"
    ? { ...slip, more: { text: slip.spokenDetail, choices: [] } }
    : slip;
}
type VisibleSlip = Slip | ReturnType<typeof withDetail>;

export function slipActions(
  { onPending, onSheet }: Pick<ComptesPocketProps, "onPending" | "onSheet">,
  open: (id: Id) => void,
) {
  return {
    more(slip: VisibleSlip) {
      if (slip.key === "low") open(slip.accountId);
      else onSheet({ kind: "pending", id: slip.action.id });
    },
    act(slip: VisibleSlip) {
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
  const { focusId, all } = view.slips;
  const router = useRouter();
  const [showAll, setShowAll] = useState(false);
  const front = useRef<HTMLDivElement>(null);
  const account = useRef<HTMLAnchorElement>(null);
  const create = useRef<HTMLButtonElement>(null);
  const focusNext = lead ? account : create;
  const open = (id: Id) => router.push(accountHref(id));
  const actions = slipActions(props, open);

  // A new direct request takes precedence over a previously raised slip.
  // Do not remount on completion: the stack must finish putting it away.
  const [requested, setRequested] = useState(focusId);
  if (focusId && focusId !== requested) setRequested(focusId);
  useEffect(() => {
    if (!focusId) return;
    const target = front.current?.querySelector<HTMLElement>("[data-slip-do]");
    target?.focus({ preventScroll: true });
    front.current?.scrollIntoView({ block: "nearest" });
  }, [focusId]);
  useEffect(() => {
    if (showAll && all.length === 0) {
      setShowAll(false);
      focusNext.current?.focus({ preventScroll: true });
    }
  }, [showAll, all.length, focusNext]);

  const stack = (
    <div ref={front} className={styles.stack}>
      <SlipStack
        key={requested}
        slips={all.map(withDetail)}
        onAct={actions.act}
        onMore={actions.more}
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
          <PocketAccountRows title="" rows={others} onOpen={open} />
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
      {showAll ? (
        <ObjectSheet
          title={OBJECTS_COPY.toDo}
          open
          onClose={() => setShowAll(false)}
        >
          <SlipList
            slips={all}
            onAct={(slip) => {
              if (slip.key === "low") setShowAll(false);
              return actions.act(slip);
            }}
          />
        </ObjectSheet>
      ) : null}
    </>
  );
}
