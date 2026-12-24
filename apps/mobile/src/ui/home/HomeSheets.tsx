// The sheets Home's parts open (home.md § Interactions): where the figure
// comes from, the pace, an account, a payment, a slip's detail and _À faire_,
// each the app's own `InfoSheet` over a view of `homeObjects`. A choice runs
// once, when the sheet has left.
import {
  accountRowOpens,
  capitalize,
  type HomeObjects,
  type HomeSlip,
  type Id,
  type IsoDate,
  OBJECTS_COPY,
  PACE_COPY,
  type RestBreakdown,
  type RestDetail,
  type SlipChoice,
  slipChoices,
  type TicketChoice,
  type TicketView,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { useRef, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useRelaySync } from "@/data/local-store";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { AccountBody, PaceBody, PaymentBody, RestBody } from "../objects";
import { writeErrorMessage } from "../plan/useOnline";
import { RelaySyncSheet } from "../sync/RelaySyncSheet";
import { Button } from "../system/Button";
import { type CloseSheet, InfoSheet } from "../system/InfoSheet";
import { Reveal } from "../system/Reveal";
import { RingPressable } from "../system/RingPressable";
import { RowMotion } from "../system/RowMotion";
import { useTheme } from "../theme";

export type HomeSheet =
  | { kind: "rest" }
  | { kind: "pace" }
  | { kind: "account"; id: Id }
  | { kind: "ticket"; id: string }
  | { kind: "slip"; id: string }
  | { kind: "toDo" }
  | { kind: "unsent" };

export type HomeSheetsProps = {
  sheet: HomeSheet | null;
  objects: HomeObjects;
  breakdown: RestBreakdown | null;
  slips: readonly HomeSlip[];
  /** The month's last day. */
  end: IsoDate;
  onClose: () => void;
  onRestDetail: (detail: RestDetail) => void;
  onOperations: (account: Id) => void;
  /** Opens the ticket's own sheet, from an account's. */
  onTicket: (ticket: TicketView) => void;
  onTicketChoice: (ticket: TicketView, choice: TicketChoice) => void;
  onSlip: (slip: HomeSlip) => Promise<boolean>;
  /** Opens the slip's detail, from _À faire_ or an account's payment. */
  onSlipMore: (slip: HomeSlip) => void;
  onSlipChoice: (slip: HomeSlip, choice: SlipChoice) => void;
};

export function HomeSheets(props: HomeSheetsProps) {
  const { sheet } = props;
  // One sheet, one choice: a new sheet starts over.
  return sheet ? <OpenSheet key={sheet.kind} {...props} sheet={sheet} /> : null;
}

function OpenSheet({
  sheet,
  objects,
  breakdown,
  slips,
  end,
  onClose,
  onRestDetail,
  onOperations,
  onTicket,
  onTicketChoice,
  onSlip,
  onSlipMore,
  onSlipChoice,
}: HomeSheetsProps & { sheet: HomeSheet }) {
  const status = useRelaySync();
  const acted = useRef(false);
  /** Runs `act` once the sheet has left; a second press does nothing. */
  const leave = (close: CloseSheet, act: () => void) => {
    if (acted.current) return;
    acted.current = true;
    close(() => {
      onClose();
      act();
    });
  };
  const tickets = objects.tickets?.days.flatMap((d) => d.tickets) ?? [];
  /** An account's payment, in its own sheet: the ticket or the slip on Home. */
  const accountRow = (id: string, close: CloseSheet) => {
    const opens = accountRowOpens(id, objects.tickets, slips);
    if (opens?.kind === "ticket") {
      const ticket = tickets.find((t) => t.id === opens.id);
      return ticket && (() => leave(close, () => onTicket(ticket)));
    }
    const slip = opens && slips.find((s) => s.id === opens.id);
    return slip ? () => leave(close, () => onSlipMore(slip)) : undefined;
  };
  switch (sheet.kind) {
    case "rest":
      return breakdown ? (
        <InfoSheet cross title={breakdown.title} onClose={onClose}>
          {(close) => (
            <RestBody
              view={breakdown}
              onDetail={(detail) => leave(close, () => onRestDetail(detail))}
            />
          )}
        </InfoSheet>
      ) : null;
    case "pace": {
      const { pace } = objects.figure;
      return pace ? (
        <InfoSheet cross title={PACE_COPY.title} onClose={onClose}>
          {() => <PaceBody pace={pace} end={end} />}
        </InfoSheet>
      ) : null;
    }
    case "account": {
      const view = objects.accounts?.sheets[sheet.id];
      return view ? (
        <InfoSheet cross title={view.title} onClose={onClose}>
          {(close) => (
            <AccountBody
              view={view}
              opens={(id) => accountRow(id, close)}
              onOperations={() => leave(close, () => onOperations(sheet.id))}
            />
          )}
        </InfoSheet>
      ) : null;
    }
    case "ticket": {
      const ticket = tickets.find((t) => t.id === sheet.id);
      return ticket ? (
        <InfoSheet cross title={ticket.sheet.title} onClose={onClose}>
          {(close) => (
            <PaymentBody
              ticket={ticket}
              onChoice={(choice) =>
                leave(close, () => onTicketChoice(ticket, choice))
              }
            />
          )}
        </InfoSheet>
      ) : null;
    }
    case "slip": {
      const slip = slips.find((s) => s.id === sheet.id);
      return slip ? (
        <InfoSheet cross title={slip.title} onClose={onClose}>
          {(close) => (
            <SlipDetail
              slip={slip}
              onChoice={(choice) =>
                leave(close, () => onSlipChoice(slip, choice))
              }
            />
          )}
        </InfoSheet>
      ) : null;
    }
    case "toDo":
      return (
        <ToDoSheet
          slips={slips}
          onClose={onClose}
          onSlip={onSlip}
          onMore={onSlipMore}
          leave={leave}
        />
      );
    case "unsent":
      return <RelaySyncSheet status={status} onClose={onClose} />;
  }
}

/** What a slip has no room to say, and what else can be done with it. */
function SlipDetail({
  slip,
  onChoice,
}: {
  slip: HomeSlip;
  onChoice: (choice: SlipChoice) => void;
}) {
  const { colors, pocket } = useTheme();
  const text = slip.more?.text;
  const transfer = slip.action.kind === "transfer";
  const choices = slipChoices(slip);
  return (
    <View style={styles.detail}>
      {/* A transfer's says where the money goes, then why; another's own text
          already says it all. */}
      <Text style={[textStyle("bodyLarge"), { color: colors.onSurface }]}>
        {transfer || !text ? capitalize(slip.detail) : text}
      </Text>
      {transfer && text ? (
        <Text style={[textStyle("bodyLarge"), { color: pocket.pencil }]}>
          {text}
        </Text>
      ) : null}
      {choices.length > 0 ? (
        <View style={styles.choices}>
          {choices.map((choice) => (
            <Button
              key={choice.kind}
              object
              variant="text"
              label={choice.label}
              onPress={() => onChoice(choice)}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Done where it stands, with its progress and its error; the row goes with
 * the data. A transfer then closes the list, which would cover _Annuler_.
 */
const IN_PLACE = new Set(["retry", "tip", "transfer"]);

/** _À faire_: everything that waits, in order, each with its button. */
function ToDoSheet({
  slips,
  onClose,
  onSlip,
  onMore,
  leave,
}: {
  slips: readonly HomeSlip[];
  onClose: () => void;
  onSlip: (slip: HomeSlip) => Promise<boolean>;
  onMore: (slip: HomeSlip) => void;
  leave: (close: CloseSheet, act: () => void) => void;
}) {
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; text: string } | null>(null);
  const act = async (slip: HomeSlip, close: CloseSheet) => {
    if (saving) return;
    if (!IN_PLACE.has(slip.action.kind)) {
      leave(close, () => void onSlip(slip).catch(() => {}));
      return;
    }
    setSaving(slip.id);
    setError(null);
    try {
      const done = await onSlip(slip);
      if (done && (slips.length === 1 || slip.action.kind === "transfer"))
        close();
    } catch (e) {
      setError({ id: slip.id, text: writeErrorMessage(e) });
    } finally {
      setSaving(null);
    }
  };
  return (
    <InfoSheet cross title={OBJECTS_COPY.toDo} onClose={onClose}>
      {(close) => (
        <View style={styles.list}>
          {/* A row that goes while its button works was done here: a tip
              and a retry are no write of the store's. */}
          <RowMotion scope="toDo" own={saving !== null || undefined}>
            {slips.map((slip, i) => (
              <ToDoRow
                key={slip.id}
                slip={slip}
                first={i === 0}
                saving={saving === slip.id}
                error={error?.id === slip.id ? error.text : null}
                onPress={() => void act(slip, close)}
                onMore={
                  slip.more && !saving
                    ? () => leave(close, () => onMore(slip))
                    : undefined
                }
              />
            ))}
          </RowMotion>
        </View>
      )}
    </InfoSheet>
  );
}

function ToDoRow({
  slip,
  first,
  saving,
  error,
  onPress,
  onMore,
}: {
  slip: HomeSlip;
  first: boolean;
  saving: boolean;
  error: string | null;
  onPress: () => void;
  /** Its detail, as from the pocket; none: words only. */
  onMore?: () => void;
}) {
  const { colors, pocket } = useTheme();
  const large = stacksAt(useWindowDimensions().fontScale);
  return (
    <View
      style={[
        styles.row,
        large && styles.tall,
        !first && {
          borderTopWidth: size.hairline,
          borderTopColor: colors.outlineVariant,
        },
      ]}
    >
      <View style={large ? null : styles.words}>
        <RingPressable
          ring={{ radius: corner.small }}
          accessible
          accessibilityRole={onMore ? "button" : undefined}
          accessibilityLabel={`${slip.title}, ${slip.detail}`}
          hitSlop={{ top: space[2], bottom: space[2] }}
          onPress={onMore}
        >
          <Text style={[textStyle("titleMedium"), { color: colors.onSurface }]}>
            {slip.title}
          </Text>
          <Text style={[textStyle("bodyMedium"), { color: pocket.pencil }]}>
            {slip.detail}
          </Text>
        </RingPressable>
        <Reveal open={error !== null}>
          <Text
            accessibilityLiveRegion="polite"
            style={[textStyle("titleSmall"), { color: colors.onSurface }]}
          >
            {error}
          </Text>
        </Reveal>
      </View>
      <Button
        object
        variant="tonal"
        label={slip.button}
        accessibilityLabel={slip.spoken}
        loading={saving}
        onPress={onPress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  detail: { paddingHorizontal: space[4], gap: space[3] },
  choices: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space[2],
    justifyContent: "center",
  },
  list: { paddingHorizontal: space[4] },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    minHeight: size.slip,
    paddingVertical: space[2],
  },
  tall: { flexDirection: "column", alignItems: "stretch", gap: space[1] },
  words: { flex: 1 },
});
