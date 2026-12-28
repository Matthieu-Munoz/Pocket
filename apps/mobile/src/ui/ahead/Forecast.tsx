import {
  type Cents,
  type FutureAction,
  formatMoney,
  formatMonth,
  type MonthKey,
  monthWord,
  OUTLOOK_COPY,
  type PaidOnce,
  SUBSCRIPTIONS_COPY,
  spokenMoney,
} from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  type HostInstance,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { localController } from "@/data/local-store/device";
import { type DiscoveryPlace, DiscoverySeat } from "../discover/DiscoverySeat";
import { keepMonthChanged } from "../discover/tried";
import { textFamily, textStyle } from "../fonts";
import { timingFor } from "../motion";
import { FadedHatch } from "../objects/FadedHatch";
import { LegendLine } from "../objects/LegendLine";
import { MouthSlip } from "../objects/MouthSlip";
import { Pocket } from "../objects/Pocket";
import { PocketClose } from "../objects/PocketClose";
import { PocketFigure } from "../objects/PocketFigure";
import { SlantedLevel } from "../objects/SlantedLevel";
import { Unfold } from "../objects/Unfold";
import { ownChangeNow } from "../own-change";
import { boardRing, boardStyle } from "../plan/board-style";
import { PLAN_COPY } from "../plan/copy";
import { runOn } from "../plan/local-api";
import { widenSeparators } from "../pocket/MoneyText";
import { spokenAmount, spokenSentence } from "../pocket/spoken";
import { Counted, useJustChanged } from "../system/Counted";
import { CrossFade } from "../system/CrossFade";
import { FadeTo } from "../system/FadeTo";
import { haptic } from "../system/haptics";
import { Icon, type SymbolName } from "../system/Icon";
import {
  RingPressable,
  type RingPressableProps,
} from "../system/RingPressable";
import { SelectedLayer } from "../system/SelectedLayer";
import { SharedAxis } from "../system/SharedAxis";
import { useSnackbar } from "../system/snackbar";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";

export const ring = boardRing;
/** À venir's and Abonnements' rows, with Plan's shared look (AS-10c). */
export const style = {
  ...boardStyle,
  ...StyleSheet.create({
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: space["1half"],
      minHeight: size.touchTarget,
    },
  }),
};

/**
 * The pocket's month chart (the lock's 110 dp, its columns 106): no token
 * yet, built from `space` until one lands (contract request).
 */
const chartHeight = space[20] + space[8] - space.half;
const columnHeight = chartHeight - space[1];
const columnGap = space.half + size.hairline;

/** _**8 193,21 €** de marge d'ici là_: À venir's lock sets the amount at 600. */
function marginNote(note: string) {
  const end = note.indexOf("€") + 1;
  if (!end) return note;
  return (
    <>
      <Text style={{ fontFamily: textFamily(600) }}>
        {widenSeparators(note.slice(0, end), textStyle("bodyMedium"))}
      </Text>
      {note.slice(end)}
    </>
  );
}

export function useFutureSave() {
  const snackbar = useSnackbar();
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  type Store = Parameters<typeof runOn>[0];
  /** Runs a write; what it answers is its snackbar, with _Annuler_. */
  async function attempt(
    write: (
      store: Store,
    ) => Promise<{ message: string; undo: (() => Promise<unknown>) | null }>,
    { done, quiet }: { done?: () => void; quiet?: boolean } = {},
  ) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      const phase = localController().getPhase();
      const { undo, message } = await write(
        phase.phase === "ready" ? phase.store : null,
      );
      if (!quiet) haptic("confirm");
      done?.();
      if (undo)
        snackbar.show({
          message,
          action: {
            label: PLAN_COPY.undo,
            onPress: () => {
              void undo().catch((e) => snackbar.show({ message: e.message }));
            },
          },
        });
    } catch (e) {
      haptic("reject");
      setError(e instanceof Error ? e.message : OUTLOOK_COPY.saveFailed);
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  const save = (action: FutureAction, done?: () => void) =>
    attempt(
      async (store) => {
        const { undo, message } = await runOn<"future.save">(store, {
          type: "future.save",
          action,
        });
        return {
          message,
          undo:
            undo &&
            (() =>
              runOn<"future.save">(store, {
                type: "future.save",
                action: undo,
              })),
        };
      },
      // A reminder's choice ticked in its menu already.
      { done, quiet: action.kind === "remind" },
    );
  /** _Juste cette fois_: the month takes what was paid, the price stays. */
  const keepPrice = ({ lineId, month, amount, was }: PaidOnce) =>
    attempt(async (store) => {
      const row = await runOn<"lineOverride.put">(store, {
        type: "lineOverride.put",
        lineId,
        month,
        body: { amount },
        requireOpen: true,
      });
      keepMonthChanged(amount);
      // Only over what this wrote: a change made since stays.
      const target = {
        lineId,
        month,
        expected: row,
        requireOpen: true,
      } as const;
      return {
        message: SUBSCRIPTIONS_COPY.justOnce,
        undo: () =>
          was === null
            ? runOn<"lineOverride.delete">(store, {
                type: "lineOverride.delete",
                ...target,
              })
            : runOn<"lineOverride.put">(store, {
                type: "lineOverride.put",
                ...target,
                body: { amount: was },
              }),
      };
    });
  return { save, keepPrice, busy, error };
}

export function Reader({
  label,
  value,
  index,
  count,
  read,
  clear,
  done,
  children,
  box,
}: {
  label: string;
  value: string;
  index: number;
  count: number;
  read: (i: number) => void;
  clear?: () => void;
  /** A month was read: the finger has lifted, or TalkBack moved. */
  done?: () => void;
  children: ReactNode;
  box?: ViewStyle;
}) {
  const w = useRef(0);
  const drag = useRef<{
    x: number;
    y: number;
    initial: number;
    moved: boolean;
  } | null>(null);
  const clamp = (i: number) => Math.min(count - 1, Math.max(0, i));
  const point = (x: number) =>
    clamp(Math.floor((x * count) / Math.max(1, w.current)));
  return (
    <View
      style={box}
      accessible
      focusable
      accessibilityLabel={label}
      accessibilityRole="adjustable"
      accessibilityValue={{ min: 0, max: count - 1, now: index, text: value }}
      accessibilityActions={[
        { name: "increment", label: OUTLOOK_COPY.nextMonth },
        { name: "decrement", label: OUTLOOK_COPY.previousMonth },
        { name: "activate", label: OUTLOOK_COPY.backToAll },
      ]}
      onAccessibilityAction={(e) => {
        const action = e.nativeEvent.actionName;
        if (action === "activate") clear?.();
        else {
          read(clamp(index + (action === "increment" ? 1 : -1)));
          done?.();
        }
      }}
      onLayout={(e) => {
        w.current = e.nativeEvent.layout.width;
      }}
      onTouchStart={(e) => {
        drag.current = {
          x: e.nativeEvent.locationX,
          y: e.nativeEvent.pageY,
          initial: index,
          moved: false,
        };
      }}
      onTouchMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const x = e.nativeEvent.locationX,
          dx = Math.abs(x - d.x),
          dy = Math.abs(e.nativeEvent.pageY - d.y);
        if (!d.moved && dy > 8 && dy > dx) {
          drag.current = null;
          return;
        }
        if (dx > 6) d.moved = true;
        if (d.moved) read(point(x));
      }}
      onTouchCancel={() => {
        const moved = drag.current?.moved;
        drag.current = null;
        if (moved) done?.();
      }}
      onTouchEnd={(e) => {
        const d = drag.current;
        drag.current = null;
        if (!d) return;
        const i = point(e.nativeEvent.locationX);
        if (clear && !d.moved && d.initial === i) clear();
        else {
          read(i);
          done?.();
        }
      }}
    >
      <View pointerEvents="none" style={{ flex: 1 }}>
        {children}
      </View>
    </View>
  );
}
/** The columns' new lengths, with the figure's count (motion round, M12). */
const timing = timingFor(motion.budget.plan);
/** A month other than the one read. */
const faded = 0.4;
/** What takes another's place in the pocket fades there. */
const inPlace = () => 0 as const;
function Column({
  value,
  yellow,
  dim,
  moves,
}: {
  value: number;
  yellow: number;
  dim: boolean;
  /** The change drawn now is the person's: a sync's takes its place at once. */
  moves: boolean;
}) {
  const { pocket } = useTheme();
  const reduced = useReducedMotion();
  const h = useSharedValue(value),
    y = useSharedValue(yellow);
  const own = useRef(moves);
  own.current = moves && !reduced;
  useEffect(() => {
    h.value = own.current ? withTiming(value, timing) : value;
    y.value = own.current ? withTiming(yellow, timing) : yellow;
  }, [h, y, value, yellow]);
  const white = useAnimatedStyle(() => ({ height: h.value }));
  const kept = useAnimatedStyle(() => ({ height: y.value }));
  return (
    <FadeTo
      opacity={dim ? faded : 1}
      style={{ flex: 1, justifyContent: "flex-end", gap: size.hairline }}
    >
      <Animated.View
        style={[
          kept,
          {
            backgroundColor: pocket.heroSwipe,
            borderTopLeftRadius: corner.extraSmall,
            borderTopRightRadius: corner.extraSmall,
          },
        ]}
      />
      <Animated.View
        style={[
          white,
          {
            backgroundColor: withOpacity(pocket.onBrand, 0.86),
            borderRadius: corner.extraSmall,
          },
        ]}
      />
    </FadeTo>
  );
}
function Figure({
  amount,
  counts,
  scope,
}: {
  amount: number;
  counts: boolean;
  /** The month read: its figure follows the finger at once. */
  scope: string;
}) {
  const { pocket } = useTheme();
  return (
    <Counted cents={amount as Cents} counts={counts} scope={scope}>
      {(shown) => (
        <PocketFigure
          cents={shown}
          kind="planned"
          color={pocket.onBrand}
          accessibilityLabel={spokenAmount(amount as Cents, "planned", {
            centsMode: "always",
          })}
        />
      )}
    </Counted>
  );
}
type Chart = {
  columns: { month: MonthKey; value: number; yellow: number }[];
  label: string;
  amount: number;
  note: string;
  caption?: string;
  selectedSaving?: boolean;
};
export function ForecastPocket({
  chart,
  index,
  read,
  slips,
  discovery,
  tried = "",
}: {
  chart: Chart;
  index: number | null;
  read: (i: number | null) => void;
  slips?: ReactNode;
  /** À venir's discovery slip, in its place while there is none. */
  discovery?: DiscoveryPlace;
  /** What is being tried here: a new trial counts and moves the columns. */
  tried?: string;
}) {
  const { pocket } = useTheme();
  const figure = useRef<HostInstance | null>(null);
  const { columns, label, amount, note, caption } = chart;
  const ahead = columns.length === 13;
  const max = Math.max(
    1,
    ...columns.map((c) => Math.max(0, c.value) + c.yellow),
  );
  const color = pocket.onBrand;
  const trial = useJustChanged(tried);
  const moves = trial || ownChangeNow();
  return (
    <Pocket
      slips={
        <>
          <MouthSlip scope="slip">{slips}</MouthSlip>
          <DiscoverySeat busy={Boolean(slips)}>
            {discovery?.(figure)}
          </DiscoverySeat>
        </>
      }
      pages={[
        {
          name: label,
          key: "forecast",
          content: (
            <View style={boardStyle.inside}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Text
                  ref={figure}
                  style={[textStyle("titleMedium"), { flex: 1, color }]}
                >
                  {label}
                </Text>
                <SharedAxis
                  at={index === null ? "all" : "one"}
                  direction={inPlace}
                  style={{ alignSelf: "flex-start" }}
                >
                  {index !== null ? (
                    <PocketClose
                      color={color}
                      label={OUTLOOK_COPY.backToAll}
                      onPress={() => read(null)}
                    />
                  ) : null}
                </SharedAxis>
              </View>
              <Figure
                amount={amount}
                counts={trial && index === null}
                scope={String(index)}
              />
              <LegendLine
                swatch={
                  (ahead && columns.some((c) => c.value) && index !== 0) ||
                  (!ahead &&
                    (index === null
                      ? columns.some((c) => c.yellow)
                      : chart.selectedSaving))
                    ? pocket.heroSwipe
                    : null
                }
                style={{ color, minHeight: space[6], marginVertical: space[2] }}
              >
                {ahead ? marginNote(note) : note}
              </LegendLine>
              <Reader
                count={columns.length}
                label={OUTLOOK_COPY.monthByMonth}
                value={[
                  label,
                  spokenMoney(amount),
                  spokenSentence(note),
                  caption,
                ]
                  .filter(Boolean)
                  .join(", ")}
                index={index ?? (ahead ? 12 : 0)}
                read={read}
                clear={index === null ? undefined : () => read(null)}
                box={{ height: chartHeight }}
              >
                <View style={{ flexDirection: "row", gap: columnGap, flex: 1 }}>
                  {columns.map((c, i) => (
                    <Column
                      key={c.month}
                      value={(columnHeight * Math.max(0, c.value)) / max}
                      yellow={(columnHeight * c.yellow) / max}
                      dim={index !== null && index !== i}
                      moves={moves}
                    />
                  ))}
                </View>
              </Reader>
              <SharedAxis
                at={ahead && caption ? "one" : "all"}
                direction={inPlace}
                style={{ marginTop: space[1] }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                  }}
                >
                  {ahead ? (
                    caption ? (
                      <Text style={[boardStyle.caption, { color }]}>
                        {caption}
                      </Text>
                    ) : (
                      <>
                        <Text style={[boardStyle.caption, { color }]}>
                          {columns[0] && monthWord(columns[0].month)}
                        </Text>
                        <Text style={[boardStyle.caption, { color }]}>
                          {columns[12] &&
                            formatMonth(columns[12].month, "long")}
                        </Text>
                      </>
                    )
                  ) : (
                    columns.map((c) => (
                      <Text
                        key={c.month}
                        style={[
                          boardStyle.caption,
                          { color, flex: 1, textAlign: "center" },
                        ]}
                      >
                        {monthWord(c.month)[0]?.toUpperCase()}
                      </Text>
                    ))
                  )}
                </View>
              </SharedAxis>
            </View>
          ),
        },
      ]}
    />
  );
}
/** What a row takes to open its menu (`subscriptions/row-menu`). */
export type RowHold = Pick<
  RingPressableProps,
  "onLongPress" | "accessibilityActions" | "onAccessibilityAction"
>;
export function ForecastBar({
  name,
  hint,
  icon,
  ratio,
  cents,
  suffix = "",
  spokenSuffix = "",
  open,
  onPress,
  children,
  outline = false,
  short = false,
  hold,
  menu,
}: {
  name: string;
  hint: string;
  icon?: string;
  ratio: number;
  /** The amount, its separators widened, spoken from the cents. */
  cents: number;
  /** Shown after the amount (a renewal's ` / an`, `/an`). */
  suffix?: string;
  /** The same, as TalkBack says it: _par an_, _tous les 3 mois_. */
  spokenSuffix?: string;
  open: boolean;
  onPress: () => void;
  children: ReactNode;
  outline?: boolean;
  short?: boolean;
  /** Opens its menu by a hold, and by TalkBack's _Plus d’actions_. */
  hold?: RowHold;
  menu?: ReactNode;
}) {
  const { pocket, group, colors } = useTheme();
  const fill = icon ? group("lilas").fill : withOpacity(colors.primary, 0.18);
  const track = icon ? group("lilas").track : withOpacity(colors.primary, 0.08);
  const round = { borderRadius: corner.small };
  // The border is a layer of its own, which fades; its room stays the row's.
  const line = open || outline ? size.strokeObject : 0;
  return (
    <View style={{ marginBottom: space[2], ...round }}>
      <FadeTo
        layer
        opacity={open ? 1 : 0}
        style={[round, { backgroundColor: pocket.slip }]}
      />
      <RingPressable
        ring={ring}
        testID="forecast-row"
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={[
          name,
          hint,
          [spokenAmount(cents as Cents, "planned"), spokenSuffix]
            .filter(Boolean)
            .join(" "),
          outline ? SUBSCRIPTIONS_COPY.setAside : "",
        ]
          .filter(Boolean)
          .join(", ")}
        onPress={onPress}
        {...hold}
        style={[
          style.row,
          round,
          {
            overflow: "hidden",
            paddingHorizontal: space[3] + line,
            paddingVertical: space["1half"] + line,
          },
        ]}
      >
        <SelectedLayer on={short} style={{ backgroundColor: track }}>
          <FadedHatch ground={track} whole strong />
        </SelectedLayer>
        <SelectedLayer
          on={!short && !outline}
          style={{ backgroundColor: track }}
        >
          <SlantedLevel level={ratio} color={fill} />
        </SelectedLayer>
        <FadeTo
          layer
          opacity={outline ? 1 : 0}
          style={[
            round,
            { borderWidth: size.strokeObject, borderColor: pocket.pencil },
          ]}
        />
        <FadeTo
          layer
          opacity={open ? 1 : 0}
          style={[
            round,
            { borderWidth: size.strokeObject, borderColor: colors.primary },
          ]}
        />
        {icon ? (
          <Icon
            name={icon as SymbolName}
            size={size.iconDense}
            color={pocket.ink}
          />
        ) : null}
        <View
          style={{
            flex: 1,
            flexDirection: "row",
            alignItems: "baseline",
            flexWrap: "wrap",
            columnGap: space["1half"],
          }}
        >
          <Text style={[style.label, { color: pocket.ink }]}>{name}</Text>
          {hint ? (
            <Text style={[textStyle("bodyMedium"), { color: pocket.pencil }]}>
              {hint}
            </Text>
          ) : null}
        </View>
        <CrossFade value={cents} align="end" style={{ maxWidth: "50%" }}>
          <Text
            style={[
              style.money,
              {
                color: pocket.ink,
                textDecorationLine: outline ? "line-through" : "none",
              },
            ]}
          >
            {widenSeparators(formatMoney(cents), style.money)}
            {/* The lock's `.end small`: 14, regular, in pencil (FL-09). */}
            {suffix ? (
              <Text style={[textStyle("bodyMedium"), { color: pocket.pencil }]}>
                {suffix}
              </Text>
            ) : null}
          </Text>
        </CrossFade>
      </RingPressable>
      {menu}
      <Unfold open={open}>
        <View style={{ padding: space[3], gap: space[2] }}>{children}</View>
      </Unfold>
    </View>
  );
}
