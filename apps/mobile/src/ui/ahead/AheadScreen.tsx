import {
  capitalize,
  formatDayMonth,
  formatMoney,
  formatMonth,
  lookout,
  type MonthKey,
  monthDetails,
  monthWord,
  type Outlook,
  ofMonth,
  outlook,
  projectionText,
  projectLimit,
  projectOptions,
  timelineLabel,
} from "@pocket/shared";
import { corner, motion, space } from "@pocket/tokens";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BackHandler,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { COPY } from "../copy";
import { textStyle } from "../fonts";
import { useTodayStore } from "../home/store-data";
import { springFor } from "../motion";
import { AmountEntry } from "../objects/AmountEntry";
import { SheetKeypad, useKeypadAmount } from "../objects/SheetKeypad";
import { EmptyState } from "../pocket/EmptyState";
import { MoneyInText } from "../pocket/MoneyInText";
import { sharedMonth } from "../shared-month";
import { Button } from "../system/Button";
import { FormSheet } from "../system/FormSheet";
import { Icon, type SymbolName } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { ScrollPress } from "../system/Pressable";
import { Refreshable } from "../system/Refreshable";
import { RingPressable } from "../system/RingPressable";
import { Screen, ScreenScrollView } from "../system/Screen";
import { StoreGate } from "../system/StoreGate";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { AHEAD_COPY } from "./ahead-model";
import {
  ForecastBar,
  ForecastPocket,
  Reader,
  ring,
  style,
  useFutureSave,
} from "./Forecast";

const SKELETON_ROWS = Array.from({ length: 12 }, (_, i) => `skeleton-${i}`);
const back = () => router.setParams({ view: "lines", projection: undefined });
export function AheadScreen({ projection }: { projection?: string }) {
  const { data: view, failed } = useTodayStore(outlook);
  useFocusEffect(
    useCallback(() => {
      const listener = BackHandler.addEventListener("hardwareBackPress", () => {
        back();
        return true;
      });
      return () => listener.remove();
    }, []),
  );
  const [sheet, show] = useState<"project" | "spread" | null>(null);
  return (
    <Screen
      tab="plan"
      title="À venir"
      onBack={back}
      onReselectAtTop={back}
      actions={
        view?.kind === "plan" ? (
          <Button
            object
            variant="tonal"
            icon="add"
            label="Projet"
            onPress={() => show("project")}
          />
        ) : null
      }
    >
      <StoreGate data={view} failed={failed} skeleton={<AheadSkeleton />}>
        {(view) =>
          view.kind === "empty" ? (
            <EmptyState
              icon="calendar_view_month"
              title={AHEAD_COPY.empty}
              action={
                <Button
                  variant="tonal"
                  label={AHEAD_COPY.addLine}
                  onPress={() =>
                    router.push({
                      pathname: "/plan/line/[id]",
                      params: { id: "new" },
                    })
                  }
                />
              }
            />
          ) : (
            <>
              <Year
                view={view}
                projection={projection}
                spread={() => show("spread")}
              />
              {sheet ? (
                <Project
                  view={view}
                  spread={sheet === "spread"}
                  close={() => show(null)}
                />
              ) : null}
            </>
          )
        }
      </StoreGate>
    </Screen>
  );
}
function Year({
  view,
  spread,
  projection,
}: {
  view: Outlook;
  spread: () => void;
  projection?: string;
}) {
  const focus = view.projections.find((p) => p.id === projection);
  const initialScroll = useRef(!!focus);
  const { pocket, group } = useTheme();
  const { short, tight, months, timeline } = view;
  const [index, select] = useState<number | null>(null);
  const [open, setOpen] = useState<MonthKey | null>(focus ? view.from : null);
  const [lineMonth, read] = useState(timeline.current);
  const reduced = useReducedMotion();
  const scroll = useRef<ScrollViewInstance>(null);
  const positions = useRef(new Map<MonthKey, number>());
  const max = Math.max(1, ...months.map((m) => m.margin));
  const changes = months.flatMap((m) => m.tickets);
  const ink = { color: pocket.ink };
  function reveal(month: MonthKey) {
    setOpen(month);
    scroll.current?.scrollTo({
      y: positions.current.get(month) ?? 0,
      animated: !reduced,
    });
  }
  return (
    <Refreshable>
      <ScreenScrollView
        ref={scroll}
        nestedScrollEnabled
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 6 }}
      >
        <ForecastPocket
          chart={lookout(view, index)}
          index={index}
          read={(i) => {
            select(i);
            read(timeline.current + (i ?? 0));
          }}
          slips={
            short ? (
              <View style={[style.slip, { backgroundColor: pocket.slip }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[style.label, ink]}>
                    {capitalize(monthWord(short.month))} est trop juste
                  </Text>
                  <Text style={ink}>
                    Il manque{" "}
                    <MoneyInText>{formatMoney(-short.margin)}</MoneyInText>
                  </Text>
                </View>
                <Button
                  object
                  variant="tonal"
                  label={view.spread ? "Préparer" : "Voir"}
                  onPress={() => (view.spread ? spread() : reveal(short.month))}
                />
              </View>
            ) : null
          }
        />
        {changes.length ? (
          <>
            <Text
              accessibilityRole="header"
              style={[style.title, ink, { marginTop: 24, marginBottom: 12 }]}
            >
              Ce qui change
            </Text>
            <ScrollPress>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
              >
                {changes.map((t) => (
                  <RingPressable
                    key={t.line.id + t.month}
                    ring={ring}
                    accessibilityRole="button"
                    onPress={() => reveal(t.month)}
                    style={{
                      width: 136,
                      backgroundColor: pocket.slip,
                      borderRadius: 12,
                      overflow: "hidden",
                    }}
                  >
                    <View
                      style={[
                        style.row,
                        {
                          backgroundColor: group(t.color).fill,
                          paddingHorizontal: 10,
                        },
                      ]}
                    >
                      <Text style={[textStyle("titleLarge"), ink, { flex: 1 }]}>
                        {formatDayMonth(t.date)}
                      </Text>
                      <Icon
                        name={t.icon as SymbolName}
                        size={20}
                        color={pocket.ink}
                      />
                    </View>
                    <View style={{ padding: 12, minHeight: 104, flex: 1 }}>
                      <Text style={[ink, { flex: 1 }]}>{t.line.name}</Text>
                      <MoneyInText style={[style.money, ink]}>
                        {formatMoney(t.amount)}
                      </MoneyInText>
                      <Text style={{ color: pocket.pencil }}>{t.reason}</Text>
                    </View>
                  </RingPressable>
                ))}
              </ScrollView>
            </ScrollPress>
          </>
        ) : null}
        <View
          style={[
            style.row,
            {
              marginTop: 20,
              justifyContent: "space-between",
              flexWrap: "wrap",
            },
          ]}
        >
          <Text accessibilityRole="header" style={[style.title, ink]}>
            Mois après mois
          </Text>
          {tight.margin >= 0 ? (
            <Text style={{ color: pocket.pencil }}>
              le plus serré : {monthWord(tight.month)}
            </Text>
          ) : null}
        </View>
        {months.map((m) => (
          <View
            key={m.month}
            onLayout={(e) => {
              const y = e.nativeEvent.layout.y;
              positions.current.set(m.month, y);
              if (initialScroll.current && m.month === view.from) {
                initialScroll.current = false;
                scroll.current?.scrollTo({ y, animated: false });
              }
            }}
          >
            <ForecastBar
              name={capitalize(monthWord(m.month))}
              hint={
                m.margin < 0
                  ? "Il manque"
                  : m.tickets.map((t) => t.description).join(", ")
              }
              cents={Math.abs(m.margin)}
              short={m.margin < 0}
              ratio={Math.max(0, m.margin / max)}
              open={open === m.month}
              onPress={() => setOpen(open === m.month ? null : m.month)}
            >
              {monthDetails(m).map((r) => (
                <View
                  key={r.label}
                  style={[
                    style.row,
                    {
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      borderBottomColor: pocket.divider,
                      borderBottomWidth: StyleSheet.hairlineWidth,
                    },
                  ]}
                >
                  <Text style={ink}>{r.label}</Text>
                  <MoneyInText style={[style.money, ink]}>
                    {r.value}
                  </MoneyInText>
                </View>
              ))}
              {focus && (
                <Text style={[style.label, ink]}>
                  {projectionText(m, focus)}
                </Text>
              )}
              {m.notes.map((n) => (
                <Text key={n} style={ink}>
                  {n}
                </Text>
              ))}
              <Text style={ink}>
                À la fin du mois ·{" "}
                <MoneyInText>{formatMoney(m.aside)}</MoneyInText> de côté,{" "}
                <MoneyInText>{formatMoney(m.debt)}</MoneyInText> à rembourser.
              </Text>
              <Button
                object
                variant="tonal"
                label={`Ouvrir le plan ${ofMonth(m.month)}`}
                onPress={() => {
                  sharedMonth.set(m.month);
                  back();
                }}
              />
            </ForecastBar>
          </View>
        ))}
        <Timeline timeline={timeline} index={lineMonth} read={read} />
      </ScreenScrollView>
    </Refreshable>
  );
}

const markerSpring = {
  ...springFor(motion.standard.spatialDefault),
  overshootClamping: true,
};
function Timeline({
  timeline: t,
  index,
  read,
}: {
  timeline: Outlook["timeline"];
  index: number;
  read: (i: number) => void;
}) {
  const { pocket, group } = useTheme();
  const [expanded, toggle] = useState<string[]>([]);
  const label = timelineLabel(t.months[index] ?? t.now, t.now);
  const rows = t.rows.flatMap((r) =>
    expanded.includes(r.id) ? [r, ...(r.children ?? [])] : [r],
  );
  const reduced = useReducedMotion();
  const [width, measure] = useState(0);
  const left = useSharedValue(0);
  const step = width / t.months.length;
  useEffect(() => {
    left.value = reduced
      ? step * index
      : withSpring(step * index, markerSpring);
  }, [index, step, reduced, left]);
  const marker = useAnimatedStyle(() => ({
    transform: [{ translateX: left.value }],
  }));
  const ink = { color: pocket.ink };
  return (
    <View style={{ marginTop: 20, paddingBottom: 24 }}>
      <View
        style={[
          style.row,
          { flexWrap: "wrap", justifyContent: "space-between" },
        ]}
      >
        <Text accessibilityRole="header" style={[style.title, ink]}>
          Ligne par ligne
        </Text>
        <Text style={[style.label, ink]}>{label}</Text>
      </View>
      <View>
        {rows.map((r) => {
          const c = r.cells[index];
          const peak = Math.max(
            1,
            ...r.cells.flatMap((p) => [
              Math.abs(p.actual ?? 0),
              p.planned ?? 0,
            ]),
          );
          const fill = group(r.color).fill;
          const name = (
            <>
              <Icon name={r.icon as SymbolName} size={16} color={pocket.ink} />
              <Text style={[ink, { flexShrink: 1 }]}>{r.name}</Text>
            </>
          );
          return (
            <View
              key={r.id}
              style={[
                style.row,
                {
                  gap: 0,
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderColor: pocket.divider,
                },
              ]}
            >
              {r.children ? (
                <RingPressable
                  ring={ring}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: expanded.includes(r.id) }}
                  style={[style.row, { width: "31%", gap: 2 }]}
                  onPress={() =>
                    toggle(
                      expanded.includes(r.id)
                        ? expanded.filter((x) => x !== r.id)
                        : [...expanded, r.id],
                    )
                  }
                >
                  {name}
                  <Icon
                    name={
                      expanded.includes(r.id) ? "expand_less" : "expand_more"
                    }
                    size={14}
                    color={pocket.ink}
                  />
                </RingPressable>
              ) : (
                <View style={[style.row, { width: "31%", gap: 3 }]}>
                  {name}
                </View>
              )}
              <View
                style={{
                  width: "42%",
                  height: 32,
                  flexDirection: "row",
                  gap: 1,
                }}
                onLayout={(e) => measure(e.nativeEvent.layout.width)}
              >
                {r.cells.map((p, i) => (
                  <View
                    key={p.month}
                    style={{ flex: 1, justifyContent: "flex-end" }}
                  >
                    {i >= t.current ? (
                      <View
                        style={{
                          position: "absolute",
                          bottom: 0,
                          width: "100%",
                          height: (32 * (p.planned ?? 0)) / peak,
                          backgroundColor: withOpacity(fill, 0.42),
                        }}
                      />
                    ) : null}
                    {i <= t.current ? (
                      <View
                        style={{
                          height: (32 * Math.abs(p.actual ?? 0)) / peak,
                          backgroundColor: fill,
                        }}
                      />
                    ) : null}
                  </View>
                ))}
              </View>
              <View style={{ width: "27%", alignItems: "flex-end" }}>
                {index <= t.current && c?.actual != null ? (
                  <MoneyInText style={[style.label, ink]}>
                    {formatMoney(c.actual)}
                  </MoneyInText>
                ) : null}
                {index >= t.current &&
                c?.planned != null &&
                c.actual !== c.planned ? (
                  <Text
                    style={[
                      style.money,
                      { color: pocket.pencil, fontSize: 13 },
                    ]}
                  >
                    {index === t.current && c.actual != null ? "sur " : ""}
                    <MoneyInText widenWith={[style.money, { fontSize: 13 }]}>
                      {formatMoney(c.planned)}
                    </MoneyInText>
                  </Text>
                ) : null}
                {c?.actual == null &&
                (index < t.current || c?.planned == null) ? (
                  <Text style={ink}>—</Text>
                ) : null}
              </View>
            </View>
          );
        })}
        <Reader
          label="Mois des lignes"
          value={label}
          count={t.months.length}
          index={index}
          read={read}
          clear={() => read(t.current)}
          box={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: "31%",
            width: "42%",
          }}
        >
          <Animated.View
            style={[
              marker,
              {
                width: step,
                height: "100%",
                borderWidth: 1,
                borderRadius: 3,
                borderColor: pocket.action,
              },
            ]}
          />
        </Reader>
      </View>
      <View
        style={{
          marginLeft: "31%",
          width: "42%",
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "space-between",
        }}
      >
        {[t.months[0], t.months.at(-1)].map((m) =>
          m ? (
            <Text key={m} style={{ color: pocket.pencil, fontSize: 12 }}>
              {formatMonth(m, "short")}
            </Text>
          ) : null,
        )}
      </View>
    </View>
  );
}

function Project({
  view,
  spread,
  close,
}: {
  view: Outlook;
  spread: boolean;
  close: () => void;
}) {
  const proposal = spread ? view.spread : null;
  const keys = useKeypadAmount(null);
  const [name, setName] = useState("");
  const [target, setTarget] = useState<MonthKey | null>(null);
  const [account, setAccount] = useState(view.accounts[0]?.id);
  const { save, busy, error } = useFutureSave();
  const amount = proposal?.ticket.amount ?? keys.cents ?? 0;
  const choices = projectOptions(view.months, amount);
  const option =
    proposal?.option ?? choices.find((o) => o.month === target) ?? choices[0];
  const i = choices.findIndex((o) => o.month === option?.month);
  const title = proposal?.ticket.line.name ?? name.trim();
  const { pocket } = useTheme();
  const ink = { color: pocket.ink };
  return (
    <FormSheet
      cross
      dirty={!!name || !!keys.text}
      title={spread ? `Préparer ${title}` : "Prévoir un projet"}
      onClose={close}
      keypad={
        spread
          ? undefined
          : (bottomInset) => (
              <SheetKeypad bottomInset={bottomInset} onKey={keys.press} />
            )
      }
      action={(done) => (
        <>
          {error}
          <Button
            variant="primary"
            label={spread ? "Étaler" : "Ajouter au plan"}
            loading={busy}
            disabled={!account || !title || !option || (spread && !proposal)}
            onPress={() => {
              if (account && option)
                void save(
                  {
                    kind: "project",
                    accountId: account,
                    name: title,
                    amount,
                    month: option.month,
                    billId: proposal?.ticket.line.id,
                  },
                  done,
                );
            }}
          />
          {spread ? (
            <Button variant="text" label="Plus tard" onPress={done} />
          ) : null}
        </>
      )}
    >
      <View style={{ paddingHorizontal: 12, gap: 8 }}>
        {!spread ? (
          <AmountEntry
            label="Prix"
            text={keys.text}
            supportingText={keys.helper}
          />
        ) : null}
        {option ? (
          <View>
            {!spread ? (
              <View style={style.row}>
                <Text style={[style.title, ink, { flex: 1 }]}>
                  {i === 0 ? "Au plus tôt en " : "Pour "}
                  {formatMonth(option.month, "long")}
                </Text>
                <IconButton
                  icon="chevron_left"
                  label="Mois précédent"
                  disabled={i <= 0}
                  onPress={() => setTarget(choices[i - 1]?.month ?? null)}
                />
                <IconButton
                  icon="chevron_right"
                  label="Mois suivant"
                  disabled={i >= choices.length - 1}
                  onPress={() => setTarget(choices[i + 1]?.month ?? null)}
                />
              </View>
            ) : null}
            <Text style={[textStyle("bodyLarge"), ink]}>
              <MoneyInText widenWith={textStyle("bodyLarge")}>
                {formatMoney(option.monthly)}
              </MoneyInText>{" "}
              par mois{" "}
              {spread && proposal
                ? "de " +
                  monthWord(view.from) +
                  " à " +
                  monthWord(proposal.ticket.month)
                : `dès ${monthWord(view.from)}`}
              .{" "}
              <MoneyInText widenWith={textStyle("bodyLarge")}>
                {spread
                  ? `Au lieu de ${formatMoney(amount)} d’un coup.`
                  : "Il te restera au moins " +
                    formatMoney(option.minimum) +
                    " de marge."}
              </MoneyInText>
            </Text>
            {spread
              ? option.margins.map((m) => (
                  <Text style={[style.money, ink]} key={m.month}>
                    Marge {ofMonth(m.month)} ·{" "}
                    <MoneyInText widenWith={style.money}>
                      {formatMoney(m.margin)}
                    </MoneyInText>
                  </Text>
                ))
              : null}
          </View>
        ) : amount > 0 ? (
          <Text style={ink}>
            Trop pour les douze prochains mois. Tes marges vont jusqu’à{" "}
            <MoneyInText>{formatMoney(projectLimit(view.months))}</MoneyInText>.
          </Text>
        ) : (
          <Text style={ink}>
            {spread
              ? "Le plan a changé. Vérifie les montants."
              : "Combien ça coûte ?"}
          </Text>
        )}
        {!spread ? (
          <View style={style.row}>
            <Text style={ink}>Nom</Text>
            <TextInput
              accessibilityLabel="Nom"
              style={[style.input, ink]}
              placeholder="Canapé"
              placeholderTextColor={pocket.pencil}
              value={name}
              onChangeText={setName}
            />
          </View>
        ) : null}
        {view.accounts.length ? (
          view.accounts.map((a) => (
            <Button
              key={a.id}
              variant={account === a.id ? "tonal" : "text"}
              object
              label={a.name}
              onPress={() => setAccount(a.id)}
            />
          ))
        ) : (
          <Button
            label="Ajouter un compte d’épargne"
            variant="tonal"
            onPress={() => {
              close();
              router.navigate("/accounts");
            }}
          />
        )}
      </View>
    </FormSheet>
  );
}
/** 12 skeleton rows (ahead.md § States, Loading): static bars. */
export function AheadSkeleton() {
  const { colors } = useTheme();
  const bar = (width: number | `${number}%`, height: number) => (
    <View
      style={{
        width,
        height,
        borderRadius: corner.small,
        backgroundColor: colors.surfaceContainerHigh,
      }}
    />
  );
  return (
    <View accessible accessibilityLabel={COPY.loading} style={styles.list}>
      {SKELETON_ROWS.map((key) => (
        <View key={key} testID="skeleton-row" style={styles.skeletonRow}>
          <View style={styles.skeletonHead}>
            {bar(112, 16)}
            {bar(96, 16)}
          </View>
          {bar("100%", 6)}
          {bar(200, 12)}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  list: { paddingTop: space[2] },
  heading: {
    paddingHorizontal: space[4],
    paddingBottom: space[2],
    gap: space[1],
  },
  skeletonRow: {
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    gap: space[2],
  },
  skeletonHead: { flexDirection: "row", justifyContent: "space-between" },
});
