"use client";

import {
  type Cents,
  FAILURE_COPY,
  type IsoDate,
  type MonthKey,
  monthSwitcherText,
} from "@pocket/shared";
import { type ReactNode, useState } from "react";
import { ClosedMonthNote } from "@/ui/bars/closed-month-note";
import { MonthHeaderSkeleton } from "@/ui/bars/month-header-skeleton";
import { Pocket } from "@/ui/objects";
import { PickRow, PickRows } from "@/ui/objects/pick-row";
import { PocketClose } from "@/ui/objects/pocket-close";
import { PocketSkeleton } from "@/ui/objects/pocket-skeleton";
import { SheetError } from "@/ui/objects/sheet-error";
import { Tray } from "@/ui/objects/tray";
import { Button } from "@/ui/system/button";

// The parts the screens share (findings ledger WS-03, RC10–RC12, RC20,
// RW11), in the kit so each can be checked against its lock alone.

function Case({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section data-case={name} className="mt-8 flex flex-col gap-3">
      <h2 className="text-title-medium text-on-surface">{name}</h2>
      <div className="w-full max-w-100">{children}</div>
    </section>
  );
}

const LATE =
  monthSwitcherText(
    "2026-11" as MonthKey,
    "2026-12-10" as IsoDate,
    [{ fromMonth: "2026-01" as MonthKey, startDay: 1 }],
    { closed: true, lateChange: -1200 as Cents },
  ).note ?? "";

export function PartsSections() {
  const [account, setAccount] = useState("courant");
  const [name, setName] = useState("");
  const [when, setWhen] = useState<"now" | "later">("now");
  const [reading, setReading] = useState(true);
  return (
    <>
      <Case name="PickRow">
        <PickRows>
          <PickRow label="Nom">
            <input
              value={name}
              placeholder="Canapé"
              onChange={(e) => setName(e.target.value)}
            />
          </PickRow>
          <PickRow label="Compte">
            <select
              value={account}
              onChange={(e) => setAccount(e.target.value)}
            >
              <option value="courant">Compte courant</option>
              <option value="livret">Livret A</option>
            </select>
          </PickRow>
        </PickRows>
        <PickRows>
          <PickRow label="De" short>
            <select defaultValue="courant">
              <option value="courant">Compte courant</option>
            </select>
          </PickRow>
        </PickRows>
      </Case>
      <Case name="Tray">
        <div className="flex min-h-60 flex-col justify-end px-4">
          <Tray
            choice={{
              label: "Quand",
              value: when,
              onChange: setWhen,
              options: [
                { value: "now", label: "Dès maintenant" },
                { value: "later", label: "Après le 5 janvier" },
              ],
            }}
            note="Pense à le résilier de ton côté."
            primary={<Button variant="primary">Arrêter Netflix</Button>}
            secondary={<Button variant="text">Le garder</Button>}
          />
        </div>
      </Case>
      <Case name="PocketClose">
        <Pocket
          pages={[
            {
              id: "close",
              name: "Courses",
              content: (
                <div className="relative min-h-28 px-pocket-inset pt-4">
                  <p className="text-object-name">
                    {reading ? "Courses" : "Toutes les dépenses"}
                  </p>
                  {reading ? (
                    <PocketClose
                      label="Tout afficher"
                      onClick={() => setReading(false)}
                    />
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      </Case>
      <Case name="SheetError">
        <SheetError message={FAILURE_COPY.server} onRetry={() => {}} />
        <SheetError message={FAILURE_COPY.server} />
      </Case>
      <Case name="ClosedMonthNote">
        <ClosedMonthNote
          href="/activity?month=2026-11&afterClose=1"
          text={LATE}
        />
      </Case>
      <Case name="PocketSkeleton, MonthHeaderSkeleton">
        <div className="@container">
          <MonthHeaderSkeleton
            month={"2026-12" as MonthKey}
            actions={[{ wide: true }]}
          />
        </div>
        <PocketSkeleton />
      </Case>
    </>
  );
}
