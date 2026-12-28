"use client";
import { type DiscoverySlip, discoveryUnderstood } from "@pocket/shared";
import { type ReactNode, useMemo, useRef } from "react";
import { SlipStack } from "@/ui/objects/slip-stack";
import { useMedia } from "@/ui/system/use-compact";
import type { DiscoveryMouthProps } from "./discovery-mouth";
import { focusAfterSheet } from "./focus-after";
import * as kit from "./kit";
import { useSlipSheet } from "./slip-sheet";
import { useSlipOf } from "./use-discovery-slip";

/** Its detail is a sentence: a tip's height (Découverte, locked). */
const tall = () => true;

/**
 * The one discovery slip in the mouth of a pocket that has no stack of its
 * own (Activité, Plan, À venir, Rapports), in Home's: the same slip, its
 * same way behind the pocket.
 */
export default function Mouth({
  screen,
  today,
  colours,
  onOpen,
}: DiscoveryMouthProps): ReactNode {
  const root = useRef<HTMLDivElement>(null);
  const mouse = useMedia("(hover: hover) and (pointer: fine)");
  const slip = useSlipOf(kit, {
    screen,
    today,
    colours,
    mouse,
    within: root,
  });
  const slips = useMemo(() => (slip ? [slip] : []), [slip]);
  const { more, sheet } = useSlipSheet(kit.putAway);
  // Put away, the focus goes to what the pocket holds.
  const pocket = useMemo(
    () => ({
      get current() {
        const front = root.current?.parentElement?.querySelector(".obj-front");
        return (
          front?.querySelector<HTMLElement>(
            ":is(a[href], button, input, [tabindex='0']):not([inert] *)",
          ) ?? null
        );
      },
    }),
    [],
  );
  const act = ({ action }: DiscoverySlip) => {
    if (discoveryUnderstood(action.slip)) {
      kit.putAway(action.slip);
      return Promise.resolve(true);
    }
    if (action.slip === "project") focusAfterSheet(() => pocket.current);
    onOpen?.();
    return undefined;
  };
  return (
    <div ref={root}>
      <SlipStack
        slips={slips}
        onAct={act}
        onMore={more}
        tall={tall}
        onAll={() => {}}
        focusNext={pocket}
      />
      {sheet}
    </div>
  );
}
