import {
  ACCOUNT_KIND_LABELS,
  balancesAsOf,
  type ComptesSubject,
  type ComptesView,
  comptesPage,
  COMPTES_COPY as copy,
  type Id,
  type LocalState,
} from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { type ScrollViewInstance, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBundle } from "@/data/local-store";
import { deviceToday } from "@/data/today";
import { TitleHeader } from "../bars/Headers";
import { usePocketData } from "../plan/pocket-store";
import { Arrival, Arrive } from "../system/Arrive";
import { Button } from "../system/Button";
import { BAR_ACTION_END } from "../system/button-look";
import { FormError } from "../system/FormError";
import {
  BAR_MENU_ANCHOR,
  type MenuItem,
  OverflowMenu,
} from "../system/OverflowMenu";
import { Refreshable } from "../system/Refreshable";
import { RowMotion } from "../system/RowMotion";
import { Screen, ScreenScrollView } from "../system/Screen";
import { SharedAxis } from "../system/SharedAxis";
import { StoreFailed } from "../system/StoreGate";
import { type ReaderRef, useReadingDismissal } from "./AccountDayReader";
import { useAccountSave } from "./account-sheet-save";
import { type AccountSheetRequest, BalanceSheet } from "./BalanceSheet";
import { ComptesSections, type ComptesSectionsProps } from "./ComptesSections";
import { type DetailAction, saveDetail } from "./comptes-detail-save";
import { SubjectMenuProvider } from "./hold-menu";
import { RepaymentBar } from "./RepaymentBar";
import { openArchived, openNewAccount, openNewPot } from "./routes";
import { useSubjectMenu } from "./subject-menu";
import { useComptesRequest, useLoanBack } from "./useComptesRequest";

type PendingResult = "done" | "ignore" | false;
export type ListPocketProps = {
  view: ComptesView;
  onSheet: (sheet: AccountSheetRequest) => undefined | Promise<PendingResult>;
  onCreateAccount: () => void;
  request?: { id: string | null };
};
type ListProps = Pick<ComptesSectionsProps, "renderPot"> & {
  renderPocket: (p: ListPocketProps & { readerRef: ReaderRef }) => ReactNode;
  loading: ReactNode;
};
type RowSave = { subject: ComptesSubject; action: DetailAction };

const inPlace = () => 0 as const;

export function ComptesList({ renderPot, renderPocket, loading }: ListProps) {
  const { readerRef, onStartShouldSetResponderCapture } = useReadingDismissal();
  const { top } = useSafeAreaInsets();
  const today = deviceToday();
  const { data, failed } = usePocketData(today);
  const scroll = useRef<ScrollViewInstance | null>(null);
  const [request, setRequest] = useState<ListPocketProps["request"]>();
  const [open, setOpen] = useState<Id | null>(null);
  const [focus, setFocus] = useState<Id | null>(null);
  const [menu, setMenu] = useState<"add" | "kinds" | null>(null);
  // Whether _Ajouter_ opened the menu: the pocket's empty state opens the
  // kinds too, and the bar's button is not expanded then.
  const [fromBar, setFromBar] = useState(false);
  const [sheet, setSheet] = useState<AccountSheetRequest | null>(null);
  const review = useRef<{
    id: Id;
    result: PendingResult;
    resolve: (result: PendingResult) => void;
  } | null>(null);
  const read = useCallback(
    (state: LocalState) => comptesPage(state, today),
    [today],
  );
  const page = useBundle(read);
  const view = page?.view;
  const save = useAccountSave<RowSave>(
    (store, { subject, action }) => saveDetail(store, subject, action),
    ({ subject, action }) => {
      if (subject.kind !== "loan" || action.kind !== "delete") return;
      setOpen(null);
      setFocus(null);
    },
  );
  const subjectMenu = useSubjectMenu({
    onSheet: (next) => void openSheet(next),
    submit: (subject, action) => void save.submit({ subject, action }),
  });
  const ids = view
    ? (view.debts?.rows.filter((d) => d.kind === "loan").map((d) => d.id) ?? [])
    : null;
  useComptesRequest(ids, (request) => {
    const loan = request.kind === "loan" ? request.id : null;
    setFocus(loan);
    setOpen(loan);
    const requested =
      request.kind === "pending"
        ? view?.slips.all.find(
            (s) => s.key === "transfer" && s.action.id === request.id,
          )
        : null;
    setRequest({ id: requested?.id ?? null });
    if (!loan) scroll.current?.scrollTo({ y: 0, animated: false });
  });
  const active =
    open && view?.debts?.rows.some((d) => d.id === open) ? open : null;
  useEffect(() => {
    if (!view) return;
    if (open && !active) setOpen(null);
    if (focus && !view.debts?.rows.some((d) => d.id === focus)) setFocus(null);
  }, [active, focus, open, view]);
  // Back listeners run newest first. A sync must leave this one below a
  // day the reader pinned after the panel opened.
  const closeLoan = useCallback(() => {
    setOpen(null);
    setFocus(active);
  }, [active]);
  useLoanBack(!!active && !sheet && !subjectMenu.asking && !menu, closeLoan);
  // A review finishes after native exit. The shared stack holds its
  // slip through the write and the close, including a failed retry.
  const openSheet: ListPocketProps["onSheet"] = (next) => {
    if (review.current) return;
    setSheet(next);
    if (next.kind === "pending") {
      return new Promise<PendingResult>((resolve) => {
        review.current = { id: next.id, result: false, resolve };
      });
    }
  };
  useEffect(
    () => () => {
      review.current?.resolve(false);
      review.current = null;
    },
    [],
  );
  const kinds = () => setMenu("kinds");
  const add: MenuItem[] = [
    { label: copy.newAccount, onPress: kinds },
    { label: copy.newPot, onPress: () => openNewPot() },
    { label: copy.newLoan, onPress: () => openNewAccount("loan") },
  ];
  const types = (["current", "savings", "mealVoucher", "cash"] as const).map(
    (kind) => ({
      label: ACCOUNT_KIND_LABELS[kind],
      onPress: () => openNewAccount(kind),
    }),
  );
  const header = (
    <View style={styles.column}>
      <TitleHeader
        title={copy.title}
        subtitle={balancesAsOf(today)}
        sync={data}
        actions={
          <View style={styles.add}>
            <Button
              label={copy.add}
              icon="add"
              variant="tonal"
              // _+ Ajouter ▾_: it opens the menu (AM17, accounts.md).
              menu={{ expanded: menu !== null && fromBar }}
              onPress={() => {
                setFromBar(true);
                setMenu("add");
              }}
              disabled={!view}
            />
          </View>
        }
      />
    </View>
  );
  return (
    <GestureHandlerRootView
      style={styles.screen}
      onStartShouldSetResponderCapture={onStartShouldSetResponderCapture}
    >
      <Screen header={header} tab="accounts">
        {/* The skeleton dissolves into the arrival, which mounts with the page:
              around the swap, it was over before the page came. */}
        <SharedAxis
          at={view ? "page" : failed ? "failed" : "loading"}
          direction={inPlace}
          style={styles.screen}
        >
          {page && view ? (
            <SubjectMenuProvider value={subjectMenu.items}>
              <Arrival>
                <Refreshable>
                  <ScreenScrollView
                    nestedScrollEnabled
                    ref={(node) => {
                      scroll.current = node;
                    }}
                    contentContainerStyle={[styles.column, styles.content]}
                  >
                    <Arrive index={0}>
                      {renderPocket({
                        readerRef,
                        view,
                        onSheet: openSheet,
                        request,
                        onCreateAccount: () => {
                          setFromBar(false);
                          kinds();
                        },
                      })}
                    </Arrive>
                    <ComptesSections
                      view={view}
                      openLoan={active}
                      focusLoan={active === focus ? focus : null}
                      onToggleLoan={(id) => {
                        setFocus(null);
                        setOpen((active) => (active === id ? null : id));
                      }}
                      onCreatePot={openNewPot}
                      onSheet={setSheet}
                      onKeepPayment={(id, lineId, amount) =>
                        void save.submit({
                          subject: { kind: "loan", id },
                          action: { kind: "keepPayment", lineId, amount },
                        })
                      }
                      keeping={save.busy?.action.kind === "keepPayment"}
                      renderPot={renderPot}
                      renderBar={(props) => (
                        <RepaymentBar
                          {...props}
                          focus={
                            props.focus || (!open && focus === props.row.id)
                          }
                          scroll={scroll}
                        />
                      )}
                    />
                    <FormError
                      message={save.error?.message ?? null}
                      onRetry={save.retry}
                    />
                    <RowMotion scope="archives">
                      {view.archives ? (
                        <Arrive key="archives" index={3} style={styles.archive}>
                          <Button
                            label={copy.archived}
                            variant="text"
                            tone="muted"
                            flush="start"
                            onPress={openArchived}
                          />
                        </Arrive>
                      ) : null}
                    </RowMotion>
                  </ScreenScrollView>
                </Refreshable>
              </Arrival>
            </SubjectMenuProvider>
          ) : failed ? (
            <StoreFailed />
          ) : (
            <View style={styles.column}>{loading}</View>
          )}
        </SharedAxis>
      </Screen>
      <OverflowMenu
        key={menu}
        open={!!menu}
        anchor={[BAR_MENU_ANCHOR, { top: top + size.monthHeader }]}
        onClose={() => setMenu(null)}
        groups={[menu === "kinds" ? types : add]}
      />
      {subjectMenu.dialog}
      {sheet ? (
        <BalanceSheet
          request={sheet}
          onClose={() => {
            const waiting = review.current;
            review.current = null;
            setSheet(null);
            waiting?.resolve(waiting.result);
          }}
          onPendingSaved={(id, action) => {
            const waiting = review.current;
            if (waiting?.id === id) waiting.result = action;
          }}
        />
      ) : null}
    </GestureHandlerRootView>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { width: "100%", maxWidth: 540, alignSelf: "center" },
  content: { paddingHorizontal: space[4], paddingBottom: space[8] },
  add: { marginEnd: BAR_ACTION_END },
  archive: { alignSelf: "flex-start", marginTop: space[4] },
});
