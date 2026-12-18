import {
  type FutureAction,
  formatMoney,
  formatMonth,
  type MonthKey,
  monthWord,
  spokenMoney,
} from "@pocket/shared";
import { motion } from "@pocket/tokens";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { localController } from "@/data/local-store/device";
import { amountTextStyle, textStyle } from "../fonts";
import { springFor } from "../motion";
import { FadedHatch } from "../objects/FadedHatch";
import { Pocket } from "../objects/Pocket";
import { SlantedLevel } from "../objects/SlantedLevel";
import { Unfold } from "../objects/Unfold";
import { runOn } from "../plan/local-api";
import { MoneyInText } from "../pocket/MoneyInText";
import { widenSeparators } from "../pocket/MoneyText";
import { spokenAmount } from "../pocket/spoken";
import { Icon, type SymbolName } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { RingPressable } from "../system/RingPressable";
import { useSnackbar } from "../system/snackbar";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";

export const ring = { radius: 8, inside: true };
export const style = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 48 },
  title: { ...textStyle("titleMedium"), fontSize: 18, lineHeight: 24 },
  money: { ...amountTextStyle("pot", "planned"), fontSize: 16, lineHeight: 22 },
  label: { ...textStyle("titleMedium"), fontSize: 16, flexShrink: 1 },
  slip: {
    marginHorizontal: 8,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 24,
    flexDirection: "row",
    alignItems: "center",
  },
  input: { ...textStyle("bodyLarge"), minHeight: 48, flex: 1 },
});

export function useFutureSave() {
  const snackbar = useSnackbar();
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { pocket } = useTheme();
  async function save(action: FutureAction, done?: () => void) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      const phase = localController().getPhase();
      const store = phase.phase === "ready" ? phase.store : null;
      const { undo, message } = await runOn<"future.save">(store, {
        type: "future.save",
        action,
      });
      done?.();
      if (undo)
        snackbar.show({
          message,
          action: {
            label: "Annuler",
            onPress: () => {
              void runOn<"future.save">(store, {
                type: "future.save",
                action: undo,
              }).catch((e) => snackbar.show({ message: e.message }));
            },
          },
        });
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Impossible d’enregistrer. Réessaie.",
      );
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return {
    save,
    busy,
    error: error ? (
      <Text accessibilityRole="alert" style={{ color: pocket.ink }}>
        {error}
      </Text>
    ) : null,
  };
}

export function Reader({
  label,
  value,
  index,
  count,
  read,
  clear,
  children,
  box,
}: {
  label: string;
  value: string;
  index: number;
  count: number;
  read: (i: number) => void;
  clear?: () => void;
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
        { name: "increment", label: "Mois suivant" },
        { name: "decrement", label: "Mois précédent" },
        { name: "activate", label: "Revenir" },
      ]}
      onAccessibilityAction={(e) => {
        const action = e.nativeEvent.actionName;
        if (action === "activate") clear?.();
        else read(clamp(index + (action === "increment" ? 1 : -1)));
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
        drag.current = null;
      }}
      onTouchEnd={(e) => {
        const d = drag.current;
        drag.current = null;
        if (!d) return;
        const i = point(e.nativeEvent.locationX);
        if (clear && !d.moved && d.initial === i) clear();
        else read(i);
      }}
    >
      <View pointerEvents="none" style={{ flex: 1 }}>
        {children}
      </View>
    </View>
  );
}
const timing = {
  duration: motion.budget.plan,
  easing: Easing.bezier(0.2, 0, 0, 1),
};
function Column({
  value,
  yellow,
  dim,
}: {
  value: number;
  yellow: number;
  dim: boolean;
}) {
  const { pocket } = useTheme();
  const reduced = useReducedMotion();
  const h = useSharedValue(value),
    y = useSharedValue(yellow),
    opacity = useSharedValue(1);
  useEffect(() => {
    h.value = reduced ? value : withTiming(value, timing);
    y.value = reduced ? yellow : withTiming(yellow, timing);
    opacity.value = reduced
      ? dim
        ? 0.4
        : 1
      : withSpring(dim ? 0.4 : 1, springFor(motion.standard.effectsDefault));
  }, [h, y, value, yellow, reduced, opacity, dim]);
  const white = useAnimatedStyle(() => ({ height: h.value }));
  const kept = useAnimatedStyle(() => ({ height: y.value }));
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      style={[fade, { flex: 1, justifyContent: "flex-end", gap: 1 }]}
    >
      <Animated.View
        style={[
          kept,
          {
            backgroundColor: pocket.heroSwipe,
            borderTopLeftRadius: 4,
            borderTopRightRadius: 4,
          },
        ]}
      />
      <Animated.View
        style={[
          white,
          {
            backgroundColor: withOpacity(pocket.onBrand, 0.86),
            borderRadius: 3,
          },
        ]}
      />
    </Animated.View>
  );
}
function Figure({ amount, animate }: { amount: number; animate: boolean }) {
  const { pocket } = useTheme();
  const reduced = useReducedMotion();
  const [shown, show] = useState(amount);
  const paint = useRef(amount);
  useEffect(() => {
    if (reduced || !animate || paint.current === amount) {
      paint.current = amount;
      show(amount);
      return;
    }
    let frame = 0;
    const start = performance.now(),
      from = paint.current;
    const tick = () => {
      const t = Math.min(1, (performance.now() - start) / motion.budget.plan);
      paint.current = Math.round(amount + (from - amount) * (1 - t) ** 3);
      show(paint.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [amount, reduced, animate]);
  const [whole, cents] = formatMoney(animate && !reduced ? shown : amount, {
    centsMode: "always",
  }).split(",");
  return (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      accessibilityLabel={spokenMoney(amount)}
      style={{
        fontFamily: "PocketNum-PencilSemiBold",
        fontSize: 52,
        lineHeight: 64,
        color: pocket.onBrand,
      }}
    >
      {widenSeparators(whole ?? "", { fontSize: 52 })}
      <Text style={{ fontSize: 28 }}>,{cents}</Text>
    </Text>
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
  animate = false,
}: {
  chart: Chart;
  index: number | null;
  read: (i: number | null) => void;
  slips?: ReactNode;
  animate?: boolean;
}) {
  const { pocket } = useTheme();
  const { columns, label, amount, note, caption } = chart;
  const ahead = columns.length === 13;
  const max = Math.max(
    1,
    ...columns.map((c) => Math.max(0, c.value) + c.yellow),
  );
  const color = pocket.onBrand;
  return (
    <Pocket
      slips={slips}
      pages={[
        {
          name: label,
          key: "forecast",
          content: (
            <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Text style={[textStyle("titleMedium"), { flex: 1, color }]}>
                  {label}
                </Text>
                {index !== null ? (
                  <View style={{ marginVertical: -12, marginRight: -12 }}>
                    <IconButton
                      icon="close"
                      color={color}
                      label="Revenir à la vue d’ensemble"
                      onPress={() => read(null)}
                    />
                  </View>
                ) : null}
              </View>
              <Figure amount={amount} animate={animate && index === null} />
              <Text
                style={[
                  textStyle("bodyMedium"),
                  { color, minHeight: 24, marginVertical: 8 },
                ]}
              >
                {(ahead && columns.some((c) => c.value) && index !== 0) ||
                (!ahead &&
                  (index === null
                    ? columns.some((c) => c.yellow)
                    : chart.selectedSaving)) ? (
                  <Text style={{ color: pocket.heroSwipe }}>■ </Text>
                ) : null}
                {note}
              </Text>
              <Reader
                count={columns.length}
                label="Mois par mois"
                value={[label, spokenMoney(amount), note, caption]
                  .filter(Boolean)
                  .join(", ")}
                index={index ?? (ahead ? 12 : 0)}
                read={read}
                clear={index === null ? undefined : () => read(null)}
                box={{ height: 110 }}
              >
                <View style={{ flexDirection: "row", gap: 3, flex: 1 }}>
                  {columns.map((c, i) => (
                    <Column
                      key={c.month}
                      value={(106 * Math.max(0, c.value)) / max}
                      yellow={(106 * c.yellow) / max}
                      dim={index !== null && index !== i}
                    />
                  ))}
                </View>
              </Reader>
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  marginTop: 4,
                }}
              >
                {ahead ? (
                  caption ? (
                    <Text style={{ color }}>{caption}</Text>
                  ) : (
                    <>
                      <Text style={{ color }}>
                        {columns[0] && monthWord(columns[0].month)}
                      </Text>
                      <Text style={{ color }}>
                        {columns[12] && formatMonth(columns[12].month, "long")}
                      </Text>
                    </>
                  )
                ) : (
                  columns.map((c) => (
                    <Text
                      key={c.month}
                      style={{ color, flex: 1, textAlign: "center" }}
                    >
                      {monthWord(c.month)[0]?.toUpperCase()}
                    </Text>
                  ))
                )}
              </View>
            </View>
          ),
        },
      ]}
    />
  );
}
export function ForecastBar({
  name,
  hint,
  icon,
  ratio,
  cents,
  suffix = "",
  open,
  onPress,
  children,
  outline = false,
  short = false,
}: {
  name: string;
  hint: string;
  icon?: string;
  ratio: number;
  /** The amount, set through MoneyInText and spoken from the cents. */
  cents: number;
  /** Words after the amount (a renewal's ` / an`). */
  suffix?: string;
  open: boolean;
  onPress: () => void;
  children: ReactNode;
  outline?: boolean;
  short?: boolean;
}) {
  const { pocket, group, colors } = useTheme();
  const fill = icon ? group("lilas").fill : withOpacity(colors.primary, 0.18);
  const track = icon ? group("lilas").track : withOpacity(colors.primary, 0.08);
  return (
    <View
      style={{
        marginBottom: 8,
        backgroundColor: open ? pocket.slip : undefined,
        borderRadius: 8,
      }}
    >
      <RingPressable
        ring={ring}
        testID="forecast-row"
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={[
          name,
          hint,
          spokenAmount(cents, "planned") + suffix,
          outline ? "mis de côté" : "",
        ]
          .filter(Boolean)
          .join(", ")}
        onPress={onPress}
        style={[
          style.row,
          {
            backgroundColor: outline ? undefined : track,
            overflow: "hidden",
            borderRadius: 8,
            borderWidth: open || outline ? 1.5 : 0,
            borderColor: open ? colors.primary : pocket.pencil,
            paddingHorizontal: 12,
            paddingVertical: 6,
          },
        ]}
      >
        {short ? (
          <FadedHatch ground={track} whole strong />
        ) : outline ? null : (
          <SlantedLevel level={ratio} color={fill} />
        )}
        {icon ? (
          <Icon name={icon as SymbolName} size={20} color={pocket.ink} />
        ) : null}
        <View
          style={{
            flex: 1,
            flexDirection: "row",
            alignItems: "baseline",
            flexWrap: "wrap",
            columnGap: 6,
          }}
        >
          <Text style={[style.label, { color: pocket.ink }]}>{name}</Text>
          {hint ? (
            <Text style={[textStyle("bodyMedium"), { color: pocket.pencil }]}>
              {hint}
            </Text>
          ) : null}
        </View>
        <MoneyInText
          style={[
            style.money,
            {
              color: pocket.ink,
              maxWidth: "50%",
              textDecorationLine: outline ? "line-through" : "none",
            },
          ]}
        >
          {formatMoney(cents) + suffix}
        </MoneyInText>
      </RingPressable>
      <Unfold open={open}>
        <View style={{ padding: 12, gap: 8 }}>{children}</View>
      </Unfold>
    </View>
  );
}
