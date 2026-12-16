"use client";

import {
  type AccountSheetView,
  OBJECTS_COPY,
  PACE_COPY,
  type PaceView,
  type SlipView,
  type TicketView,
  toDoLabel,
} from "@pocket/shared";
import { type ReactNode, useRef, useState } from "react";
import {
  AccountPath,
  AccountSheet,
  FigureButton,
  FilledPocket,
  FilledPockets,
  LevelCards,
  ObjectSheet,
  PaceRow,
  PaceSheet,
  PaymentSheet,
  Pocket,
  PocketAccountRows,
  PurchaseSheet,
  RestSheet,
  SlipDetail,
  SlipList,
  SlipStack,
  SpendingBars,
  Tickets,
} from "@/ui/objects";
import { Button } from "@/ui/system/button";
import type { ObjectsData } from "./objects-data";

// The Pocket objects (docs/design/components/pocket-objects.md) as Home lays
// them out, then their other states. Headings name components, as in
// gallery.tsx; everything inside an object comes from @pocket/shared.

function Case({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section data-case={name} className="mt-8 flex flex-col gap-3">
      <h2 className="text-title-medium text-on-surface">{name}</h2>
      <div className="w-full max-w-100">{children}</div>
    </section>
  );
}

type Open =
  | { kind: "rest" | "pace" | "todo" }
  | { kind: "account"; view: AccountSheetView }
  | { kind: "ticket"; ticket: TicketView }
  | { kind: "slip"; slip: SlipView }
  | null;

const later = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The kit's own names for the answers a save can give; `stays`: saved, and still to do. */
type Save = "saves" | "slow" | "fails" | "stays";

export function ObjectsSections({ data }: { data: ObjectsData }) {
  const { month, accounts, tickets, lines, pots } = data;
  const [open, setOpen] = useState<Open>(null);
  // A closing sheet keeps what it shows until it has left.
  const [last, setLast] = useState<Open>(null);
  const show = (next: Open) => {
    if (next) setLast(next);
    setOpen(next);
  };
  const [slips, setSlips] = useState<SlipView[]>(data.slips);
  const [save, setSave] = useState<Save>("saves");
  const [todo, setTodo] = useState<SlipView[]>(data.manySlips);
  const [saves, setSaves] = useState(0);
  const figure = useRef<HTMLButtonElement>(null);
  const pace = data.figure.pace;
  const account = (id: string) => {
    const view = accounts?.sheets[id as keyof typeof accounts.sheets];
    if (view) show({ kind: "account", view });
  };
  // Saved, and the list reads it again: a month still short.
  const readAgain = (slip: SlipView) => (all: SlipView[]) =>
    all.map((s) => (s.id === slip.id ? { ...s } : s));
  const act = async (slip: SlipView) => {
    setSaves((n) => n + 1);
    await later(save === "slow" ? 900 : 120);
    if (save === "fails") throw new Error("kit");
    setSlips(
      save === "stays"
        ? readAgain(slip)
        : (all) => all.filter((s) => s.id !== slip.id),
    );
    return true;
  };
  // A list that hears of the save a moment after it succeeded.
  const actLate = async (slip: SlipView) => {
    setSaves((n) => n + 1);
    await later(20);
    setTimeout(
      () =>
        setTodo(
          save === "stays"
            ? readAgain(slip)
            : (all) => all.filter((s) => s.id !== slip.id),
        ),
      600,
    );
    return true;
  };
  const shown = open ?? last;
  const pages = (row: PaceView | null, view = data.figure) => [
    {
      id: "rest",
      name: view.label,
      content: (
        <>
          <FigureButton
            view={view}
            month={month}
            onOpen={() => show({ kind: "rest" })}
            buttonRef={view === data.figure ? figure : undefined}
          />
          {row ? (
            <PaceRow view={row} onOpen={() => show({ kind: "pace" })} />
          ) : null}
        </>
      ),
    },
    {
      id: "accounts",
      name: OBJECTS_COPY.accounts,
      content: (
        <PocketAccountRows
          rows={accounts?.rows ?? []}
          note={accounts?.rowsNote}
          onOpen={account}
        />
      ),
    },
  ];

  return (
    <>
      <div data-kit-saves={saves} />
      <Case name="Pocket, SlipStack">
        <Pocket
          slips={
            <SlipStack
              slips={slips}
              onAct={act}
              onMore={(slip) => show({ kind: "slip", slip })}
              onAll={() => show({ kind: "todo" })}
              focusNext={figure}
            />
          }
          pages={pages(pace)}
        />
        <div className="mt-3 flex flex-wrap gap-2">
          {(["saves", "slow", "fails", "stays"] as const).map((way) => (
            <Button
              key={way}
              variant="text"
              aria-pressed={save === way}
              onClick={() => {
                setSave(way);
                setSlips(data.slips);
              }}
            >
              {way}
            </Button>
          ))}
        </div>
      </Case>

      <Case name="SpendingBars">
        <SpendingBars
          bars={lines.bars}
          unplanned={lines.unplanned}
          onAction={() => {}}
        />
      </Case>

      {tickets ? (
        <section data-case="Tickets" className="mt-8 flex flex-col gap-3">
          <h2 className="text-title-medium text-on-surface">Tickets</h2>
          <Tickets
            view={tickets}
            allHref="/ahead"
            onOpen={(ticket) => show({ kind: "ticket", ticket })}
          />
        </section>
      ) : null}

      {accounts ? (
        <Case name="AccountPath, LevelCards">
          <div className="flex flex-col gap-(--spacing-object-gap)">
            <AccountPath
              view={accounts.path}
              onOpen={() => account(accounts.path.id)}
            />
            <LevelCards cards={accounts.cards} onOpen={account} />
          </div>
        </Case>
      ) : null}

      {pots ? (
        <Case name="FilledPockets">
          <FilledPockets
            pots={pots.pots}
            all={pots.all}
            allHref="/accounts"
            hrefOf={(pot) => `/pots/${pot.id}`}
          />
        </Case>
      ) : null}

      <Case name="Pocket, short">
        <Pocket
          slips={
            <SlipStack
              slips={data.manySlips}
              onAct={() => undefined}
              onAll={() => show({ kind: "todo" })}
            />
          }
          pages={pages(null, data.short)}
        />
      </Case>
      <Case name="Pocket, long">
        <Pocket
          slips={
            <SlipStack
              slips={data.tips}
              onAct={() => undefined}
              tall={() => true}
              onAll={() => show({ kind: "todo" })}
            />
          }
          pages={pages(pace, data.long)}
        />
      </Case>
      <Case name="Pocket, zero">
        <Pocket pages={pages(null, data.zero)} />
      </Case>
      <Case name="Pocket, future">
        <Pocket
          look="future"
          pages={[
            {
              id: "rest",
              name: data.future.figure.label,
              content: (
                <>
                  <FigureButton view={data.future.figure} month={month} />
                  {data.future.figure.pace ? (
                    <PaceRow view={data.future.figure.pace} />
                  ) : null}
                </>
              ),
            },
          ]}
        />
        <div className="mt-6">
          <SpendingBars bars={data.future.lines.bars} onAction={() => {}} />
        </div>
      </Case>
      <Case name="Pocket, past">
        <Pocket
          look="past"
          pages={[
            {
              id: "rest",
              name: data.past.figure.label,
              content: (
                <FigureButton
                  view={data.past.figure}
                  month={month}
                  onOpen={() => {}}
                />
              ),
            },
          ]}
        />
        <div className="mt-6">
          <SpendingBars
            bars={data.past.lines.bars}
            unplanned={data.past.lines.unplanned}
            onAction={() => {}}
          />
        </div>
      </Case>
      <Case name="Pocket, one page with a line">
        <Pocket
          pages={[
            {
              id: "accounts",
              name: OBJECTS_COPY.accounts,
              content: (
                <PocketAccountRows
                  rows={(accounts?.rows ?? []).map((row) => ({
                    ...row,
                    planned: null,
                  }))}
                  onOpen={account}
                />
              ),
            },
          ]}
          line={accounts?.rowsNote}
        />
      </Case>
      {data.below ? (
        <Case name="AccountPath, below zero">
          <AccountPath view={data.below} onOpen={() => {}} />
        </Case>
      ) : null}
      {accounts ? (
        <Case name="AccountPath, reading a day">
          <ReadDay view={accounts.path} />
        </Case>
      ) : null}
      {accounts ? (
        <Case name="LevelCards, below zero, wide">
          <LevelCards
            cards={accounts.cards.slice(0, 1).map((card) => ({
              ...card,
              level: null,
              below: true,
              wide: true,
            }))}
            onOpen={() => {}}
          />
        </Case>
      ) : null}
      {pots ? (
        <Case name="FilledPocket, later, lid">
          <div className="grid grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] gap-(--spacing-object-gap)">
            {pots.pots.map((pot, i) => (
              <FilledPocket
                key={pot.id}
                pot={i === 0 ? { ...pot, laterLevel: 0.8 } : pot}
                lid={i === 1}
                href={`/pots/${pot.id}`}
              />
            ))}
          </div>
        </Case>
      ) : null}
      {/* Last: the figure on screen before a change is the last one drawn. */}
      <Case name="FigureButton, synced">
        <SyncedFigure data={data} />
      </Case>
      <ObjectSheet
        open={open !== null}
        onClose={() => setOpen(null)}
        title={titleOf(shown, todo.length, data)}
      >
        {shown?.kind === "rest" && data.breakdown ? (
          <RestSheet view={data.breakdown} />
        ) : null}
        {shown?.kind === "pace" && pace ? (
          <PaceSheet view={pace} end={data.monthEnd} />
        ) : null}
        {shown?.kind === "account" ? (
          <AccountSheet view={shown.view} onOperations={() => setOpen(null)} />
        ) : null}
        {shown?.kind === "ticket" ? (
          <PaymentSheet ticket={shown.ticket} onChoose={() => setOpen(null)} />
        ) : null}
        {shown?.kind === "slip" ? (
          <SlipDetail slip={shown.slip} onChoose={() => setOpen(null)} />
        ) : null}
        {shown?.kind === "todo" ? (
          <SlipList slips={todo} onAct={actLate} />
        ) : null}
      </ObjectSheet>
    </>
  );
}

/** What Add's second action opens: a new test every time. */
export function TestPurchase({
  data,
  open,
  onClose,
}: {
  data: ObjectsData;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <ObjectSheet open={open} onClose={onClose} title={OBJECTS_COPY.test}>
      {open ? (
        <PurchaseSheet
          input={data.purchase}
          onAdd={onClose}
          onBought={onClose}
        />
      ) : null}
    </ObjectSheet>
  );
}

function titleOf(open: Open, count: number, data: ObjectsData): string {
  switch (open?.kind) {
    case "pace":
      return PACE_COPY.title;
    case "todo":
      return toDoLabel(count);
    case "account":
      return open.view.title;
    case "ticket":
      return open.ticket.sheet.title;
    case "slip":
      return open.slip.title;
    default:
      return data.breakdown?.title ?? "";
  }
}

/** Its figure changes as a sync changes it: without the person's own change. */
function SyncedFigure({ data }: { data: ObjectsData }) {
  const [name, setName] = useState<keyof typeof views>("figure");
  const views = {
    figure: data.figure,
    "two digits": data.small,
    "four digits": data.thousand,
  };
  const view = views[name];
  return (
    <>
      <Pocket
        pages={[
          {
            id: "rest",
            name: view.label,
            content: (
              <>
                <FigureButton
                  view={view}
                  month={data.month}
                  onOpen={() => {}}
                />
                {data.figure.pace ? (
                  <PaceRow view={data.figure.pace} onOpen={() => {}} />
                ) : null}
              </>
            ),
          },
        ]}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        {(Object.keys(views) as (keyof typeof views)[]).map((way) => (
          <Button
            key={way}
            variant="text"
            aria-pressed={name === way}
            onClick={() => setName(way)}
          >
            {way}
          </Button>
        ))}
      </div>
    </>
  );
}

function ReadDay({
  view,
}: {
  view: NonNullable<ObjectsData["accounts"]>["path"];
}) {
  const [day, setDay] = useState<string | null>(null);
  return (
    <div data-read-day={day}>
      <AccountPath view={view} onReadDay={setDay} />
    </div>
  );
}
