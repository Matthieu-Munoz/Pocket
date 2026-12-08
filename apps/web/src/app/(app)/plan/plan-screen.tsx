"use client";

import {
  type AccountWithBalance,
  type Group,
  type Id,
  type Line,
  type LineOverride,
  type MonthKey,
  type MonthStartRule,
  newId,
  type PotWithBalance,
  type SetupStep,
} from "@pocket/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type MouseEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { api, useApiErrorHandler } from "@/lib/api";
import { createOrPatch } from "@/ui/plan/create-or-patch";
import { DiscardDialog } from "@/ui/plan/discard-dialog";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { GroupEditorDialog } from "@/ui/plan/group-editor";
import { GroupHeader } from "@/ui/plan/group-header";
import {
  type GroupLook,
  kindForGroup,
  nextGroupColor,
} from "@/ui/plan/group-style";
import { LineEditor } from "@/ui/plan/line-editor";
import { emptyLineForm, lineFormFromLine } from "@/ui/plan/line-form";
import { LineRow } from "@/ui/plan/line-row";
import { OverridesSection } from "@/ui/plan/overrides-section";
import { monthInText, PlanSummaryFigures } from "@/ui/plan/plan-summary";
import type { PlanView } from "@/ui/plan/plan-view";
import { EmptyState } from "@/ui/pocket/empty-state";
import { MoneyText } from "@/ui/pocket/money-text";
import { MonthSwitcher } from "@/ui/pocket/month-switcher";
import { Button, buttonClasses } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Dialog } from "@/ui/system/dialog";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import type { IconName } from "@/ui/system/icon-names";
import { Menu, type MenuItem } from "@/ui/system/menu";
import { useSnackbar } from "@/ui/system/snackbar";
import { TopAppBar } from "@/ui/system/top-app-bar";

export type PlanSelection =
  | { kind: "line"; line: Line; transactionCount: number }
  | { kind: "new"; groupId: Id }
  | null;

export type PlanScreenProps = {
  month: MonthKey;
  current: MonthKey;
  min: MonthKey;
  max: MonthKey;
  rules: MonthStartRule[];
  view: PlanView;
  showNotStarted: boolean;
  archivedView: boolean;
  groups: Group[];
  archivedGroups: Group[];
  lines: Line[];
  archivedLines: Line[];
  overrides: LineOverride[];
  accounts: AccountWithBalance[];
  pots: PotWithBalance[];
  defaultAccountId: Id | null;
  /** The setup step to resume, while setup isn't finished. */
  setupStep: SetupStep | null;
  selection: PlanSelection;
};

/** List-detail from 1200px (the 480px list and a 400px+ editor beside the sidebar). */
const EXPANDED = "(min-width: 1200px)";
const COLLAPSED_KEY = "pocket.plan.collapsed";

/** The line's create body, for undoing a delete (same id, same place). */
function recreateBody(line: Line) {
  const { createdAt: _c, updatedAt: _u, archivedAt: _a, ...fields } = line;
  return fields;
}

export function PlanScreen(props: PlanScreenProps) {
  const {
    month,
    current,
    view,
    groups,
    lines,
    selection,
    archivedView,
    setupStep,
  } = props;
  const router = useRouter();
  const snackbar = useSnackbar();
  const handleError = useApiErrorHandler();
  const [, startTransition] = useTransition();
  const dirty = useRef(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [marked, setMarked] = useState<Id | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [groupEditor, setGroupEditor] = useState<{
    group: Group | null;
    /** The group's id; a new group's is chosen when the editor opens, so a retry reuses it. */
    id: Id;
    look: GroupLook;
  } | null>(null);
  const [savingGroup, setSavingGroup] = useState(false);
  const [archiveAsk, setArchiveAsk] = useState<{
    group: Group;
    lines: number;
  } | null>(null);
  const [deleteAsk, setDeleteAsk] = useState<{
    line: Line;
    count: number;
  } | null>(null);

  // Collapsed groups are remembered per device; all expanded the first time.
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? "[]");
      if (Array.isArray(stored)) setCollapsed(new Set(stored.map(String)));
    } catch {}
  }, []);
  const toggle = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...next]));
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    if (!marked) return;
    const timer = setTimeout(() => setMarked(null), 1200);
    return () => clearTimeout(timer);
  }, [marked]);

  const href = useCallback(
    (extra: Record<string, string | undefined> = {}) => {
      const query = new URLSearchParams();
      if (month !== current) query.set("month", month);
      if (props.showNotStarted) query.set("all", "1");
      for (const [key, value] of Object.entries(extra)) {
        if (value === undefined) query.delete(key);
        else query.set(key, value);
      }
      const search = query.toString();
      return search ? `/plan?${search}` : "/plan";
    },
    [month, current, props.showNotStarted],
  );

  const refresh = () => startTransition(() => router.refresh());
  const go = (to: string) =>
    startTransition(() => {
      router.push(to, { scroll: false });
      router.refresh();
    });

  /** In-app navigation with unsaved changes asks first (patterns § Leaving unsaved changes). */
  const guard = (to: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (!dirty.current) return;
    event.preventDefault();
    setPendingHref(to);
  };

  const fail = (error: unknown) => {
    const message = handleError(error);
    if (message) snackbar.show(message);
  };

  // ---- groups ----

  const allGroups = [...groups, ...props.archivedGroups];
  const linesOf = (groupId: string) => [
    ...lines.filter((l) => l.groupId === groupId),
    ...props.archivedLines.filter((l) => l.groupId === groupId),
  ];

  const saveGroup = async (look: GroupLook) => {
    if (!groupEditor) return;
    setSavingGroup(true);
    try {
      if (groupEditor.group) {
        await api.groupsPatch({
          params: { id: groupEditor.group.id },
          body: look,
        });
      } else {
        const id = groupEditor.id;
        await createOrPatch({
          id,
          list: async () => (await api.groupsList()).groups,
          create: () => api.groupsCreate({ body: { id, ...look } }),
          patch: () => api.groupsPatch({ params: { id }, body: look }),
        });
      }
      setGroupEditor(null);
      refresh();
    } catch (error) {
      fail(error);
    } finally {
      setSavingGroup(false);
    }
  };

  const moveGroup = async (group: Group, by: -1 | 1) => {
    const ordered = [...groups].sort((a, b) => a.sortOrder - b.sortOrder);
    const i = ordered.findIndex((g) => g.id === group.id);
    const j = i + by;
    const other = ordered[j];
    if (i < 0 || !other) return;
    ordered[i] = other;
    ordered[j] = group;
    try {
      await Promise.all(
        ordered.map((g, index) =>
          g.sortOrder === index
            ? null
            : api.groupsPatch({
                params: { id: g.id },
                body: { sortOrder: index },
              }),
        ),
      );
      refresh();
    } catch (error) {
      fail(error);
    }
  };

  const archiveGroup = async (group: Group) => {
    try {
      await api.groupsArchive({ params: { id: group.id } });
      refresh();
    } catch (error) {
      fail(error);
    }
  };

  const deleteGroup = async (group: Group) => {
    if (linesOf(group.id).length > 0) {
      snackbar.show("Déplace ou supprime ses lignes d’abord.");
      return;
    }
    try {
      await api.groupsDelete({ params: { id: group.id } });
      refresh();
      snackbar.show("Groupe supprimé", {
        label: "Annuler",
        onAction: () => {
          api
            .groupsCreate({
              body: {
                id: group.id,
                name: group.name,
                icon: group.icon,
                color: group.color,
                sortOrder: group.sortOrder,
              },
            })
            .then(refresh, fail);
        },
      });
    } catch (error) {
      fail(error);
    }
  };

  const groupMenu = (group: Group, activeLines: number): MenuItem[] => [
    {
      label: "Modifier le groupe",
      icon: "edit",
      onSelect: () =>
        setGroupEditor({
          group,
          id: group.id,
          look: {
            name: group.name,
            icon: group.icon as IconName,
            color: group.color,
          },
        }),
    },
    {
      label: "Ajouter une ligne",
      icon: "add",
      onSelect: () => router.push(href({ line: "new", group: group.id })),
    },
    {
      label: "Monter",
      icon: "expand_less",
      onSelect: () => void moveGroup(group, -1),
    },
    {
      label: "Descendre",
      icon: "expand_more",
      onSelect: () => void moveGroup(group, 1),
    },
    {
      label: "Archiver le groupe",
      icon: "archive",
      onSelect: () =>
        activeLines > 0
          ? setArchiveAsk({ group, lines: activeLines })
          : void archiveGroup(group),
    },
    {
      label: "Supprimer",
      icon: "delete",
      destructive: true,
      onSelect: () => void deleteGroup(group),
    },
  ];

  const newGroup = () =>
    setGroupEditor({
      group: null,
      id: newId(),
      look: {
        name: "",
        icon: "cottage",
        color: nextGroupColor(allGroups.map((g) => g.color)),
      },
    });

  // ---- lines ----

  const moveLine = async (line: Line, by: -1 | 1) => {
    const siblings = lines
      .filter((l) => l.groupId === line.groupId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const i = siblings.findIndex((l) => l.id === line.id);
    const j = i + by;
    const other = siblings[j];
    if (i < 0 || !other) return;
    siblings[i] = other;
    siblings[j] = line;
    try {
      await Promise.all(
        siblings.map((l, index) =>
          l.sortOrder === index
            ? null
            : api.linesPatch({
                params: { id: l.id },
                body: { sortOrder: index },
              }),
        ),
      );
      refresh();
    } catch (error) {
      fail(error);
    }
  };

  const archiveLine = async (line: Line) => {
    try {
      await api.linesArchive({ params: { id: line.id } });
      dirty.current = false;
      go(href());
      snackbar.show("Ligne archivée", {
        label: "Annuler",
        onAction: () => {
          api.linesUnarchive({ params: { id: line.id } }).then(refresh, fail);
        },
      });
    } catch (error) {
      fail(error);
    }
  };

  const deleteLine = async (line: Line) => {
    const saved = props.overrides.filter((o) => o.lineId === line.id);
    try {
      await api.linesDelete({ params: { id: line.id } });
      dirty.current = false;
      go(href());
      snackbar.show("Ligne supprimée", {
        label: "Annuler",
        onAction: () => {
          api
            .linesCreate({ body: recreateBody(line) })
            .then(() =>
              Promise.all(
                saved.map((o) =>
                  api.lineOverridesPut({
                    params: { id: line.id, month: o.month },
                    body: { amount: o.amount },
                  }),
                ),
              ),
            )
            .then(refresh, fail);
        },
      });
    } catch (error) {
      fail(error);
    }
  };

  const lineMenu = (line: Line, count: number): MenuItem[] => [
    {
      label: "Monter",
      icon: "expand_less",
      onSelect: () => void moveLine(line, -1),
    },
    {
      label: "Descendre",
      icon: "expand_more",
      onSelect: () => void moveLine(line, 1),
    },
    {
      label: "Archiver la ligne",
      icon: "archive",
      onSelect: () => void archiveLine(line),
    },
    {
      label: "Supprimer la ligne",
      icon: "delete",
      destructive: true,
      onSelect: () =>
        count > 0 ? setDeleteAsk({ line, count }) : void deleteLine(line),
    },
  ];

  const onSaved = (line: Line) => {
    dirty.current = false;
    const expanded = window.matchMedia(EXPANDED).matches;
    setMarked(line.id);
    go(expanded ? href({ line: line.id }) : href());
  };

  const onDirtyChange = useCallback((value: boolean) => {
    dirty.current = value;
  }, []);

  // ---- render ----

  const empty = groups.length === 0 && lines.length === 0;
  const setupHref = setupStep ? `/setup/${setupStep}` : null;
  const selectedId = selection?.kind === "line" ? selection.line.id : null;
  const hasDetail = selection !== null;

  const pageMenu: MenuItem[] = [
    {
      label: "Nouvelle ligne",
      icon: "add",
      onSelect: () => {
        const groupId =
          (selection?.kind === "line" ? selection.line.groupId : undefined) ??
          groups[0]?.id;
        if (groupId) router.push(href({ line: "new", group: groupId }));
        else if (setupHref) router.push(setupHref);
      },
    },
    { label: "Nouveau groupe", icon: "add", onSelect: newGroup },
    { label: "Lignes archivées", icon: "archive", href: "/plan?archived=1" },
  ];

  if (archivedView) {
    return (
      <ArchivedLines
        groups={allGroups}
        lines={props.archivedLines}
        onUnarchive={async (line) => {
          const group = allGroups.find((g) => g.id === line.groupId);
          try {
            if (group?.archivedAt) {
              await api.groupsUnarchive({ params: { id: group.id } });
            }
            await api.linesUnarchive({ params: { id: line.id } });
            refresh();
          } catch (error) {
            fail(error);
          }
        }}
      />
    );
  }

  const list = (
    <div className="flex flex-col pb-16">
      {empty ? (
        <EmptyState
          icon="edit_note"
          title="Ton plan est vide"
          action={
            <div className="flex flex-col items-center gap-2">
              <Link
                href={setupHref ?? href({ line: "new" })}
                className={buttonClasses({ variant: "tonal" })}
              >
                <Icon name="add" size={20} />
                Ajouter une ligne
              </Link>
              {setupHref ? (
                <Link
                  href={setupHref}
                  className={buttonClasses({ variant: "text" })}
                >
                  Reprendre les premiers pas
                </Link>
              ) : null}
            </div>
          }
        />
      ) : (
        view.groups.map(({ group, rows, total }) => {
          const expanded = !collapsed.has(group.id);
          const activeLines = lines.filter(
            (l) => l.groupId === group.id,
          ).length;
          const addHref = href({ line: "new", group: group.id });
          return (
            <section key={group.id} aria-label={group.name}>
              <GroupHeader
                group={group}
                lines={rows.length}
                total={total}
                expanded={expanded}
                onToggle={() => toggle(group.id)}
                menu={
                  group.archivedAt ? undefined : groupMenu(group, activeLines)
                }
              />
              {expanded ? (
                <>
                  {rows.length > 0 ? (
                    <ul className="flex flex-col">
                      {rows.map((row) => {
                        const to = href({ line: row.line.id });
                        return (
                          <LineRow
                            key={row.line.id}
                            row={row}
                            group={group}
                            month={month}
                            current={current}
                            href={to}
                            selected={row.line.id === selectedId}
                            marked={row.line.id === marked}
                            onClick={guard(to)}
                          />
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="ps-4 pt-1 text-body-medium text-on-surface-variant">
                      Aucune ligne dans ce groupe
                    </p>
                  )}
                  {group.archivedAt ? null : (
                    <Link
                      href={addHref}
                      scroll={false}
                      aria-label={`Ajouter une ligne dans ${group.name}`}
                      onClick={guard(addHref)}
                      className={buttonClasses({
                        variant: "text",
                        className: "ms-1 self-start",
                      })}
                    >
                      <Icon name="add" size={18} />
                      Ajouter une ligne
                    </Link>
                  )}
                </>
              ) : null}
            </section>
          );
        })
      )}
      {view.notStarted && !props.showNotStarted ? (
        <Link
          href={href({ all: "1" })}
          className={buttonClasses({
            variant: "text",
            className: "mt-6 self-start",
          })}
        >
          {`${view.notStarted.count} ligne${view.notStarted.count > 1 ? "s" : ""} ne commence${view.notStarted.count > 1 ? "nt" : ""} qu’en ${monthInText(view.notStarted.month, current)}`}
        </Link>
      ) : null}
    </div>
  );

  let detail: React.ReactNode = null;
  if (selection?.kind === "line") {
    const { line, transactionCount } = selection;
    detail = (
      <LineEditor
        key={`${line.id}-${line.updatedAt}`}
        lineId={line.id}
        initial={lineFormFromLine(line)}
        title={line.name}
        groups={groups}
        accounts={props.accounts}
        pots={props.pots}
        rules={props.rules}
        month={month}
        current={current}
        menu={line.archivedAt ? undefined : lineMenu(line, transactionCount)}
        onClose={() => {
          dirty.current = false;
          router.push(href(), { scroll: false });
        }}
        onSaved={onSaved}
        onDirtyChange={onDirtyChange}
      >
        <OverridesSection
          line={line}
          overrides={props.overrides}
          month={month}
          current={current}
        />
      </LineEditor>
    );
  } else if (selection?.kind === "new") {
    const group = groups.find((g) => g.id === selection.groupId) ?? groups[0];
    if (group) {
      detail = (
        <LineEditor
          key={`new-${group.id}`}
          initial={emptyLineForm({
            groupId: group.id,
            kind: kindForGroup(group),
            startMonth: [month, current].sort()[1] ?? current,
            defaultAccountId: props.defaultAccountId,
          })}
          title="Nouvelle ligne"
          groups={groups}
          accounts={props.accounts}
          pots={props.pots}
          rules={props.rules}
          month={month}
          current={current}
          onClose={() => {
            dirty.current = false;
            router.push(href(), { scroll: false });
          }}
          onSaved={onSaved}
          onDirtyChange={onDirtyChange}
        />
      );
    }
  }

  return (
    <div className="mx-auto w-full max-w-[45rem] px-4 min-[600px]:px-6 min-[840px]:px-8 min-[1200px]:max-w-[90rem]">
      <div className={cx(hasDetail && "max-[1199px]:hidden")}>
        <TopAppBar title="Plan" topLevel actions={<Menu items={pageMenu} />} />
        <MonthSwitcher
          month={month}
          current={current}
          min={props.min}
          max={props.max}
          hrefFor={(m) => {
            const query = new URLSearchParams();
            if (m !== current) query.set("month", m);
            const search = query.toString();
            return search ? `/plan?${search}` : "/plan";
          }}
        />
        {empty ? null : (
          <PlanSummaryFigures
            summary={view.summary}
            month={month}
            current={current}
            className="mt-4"
          />
        )}
      </div>

      <div className="mt-4 min-[1200px]:flex min-[1200px]:gap-8">
        <section
          aria-label="Liste"
          className={cx(
            "min-[1200px]:w-[30rem] min-[1200px]:shrink-0",
            hasDetail && "max-[1199px]:hidden",
          )}
        >
          {list}
        </section>
        <section
          aria-label="Détail"
          className={cx(
            "min-w-0 flex-1 min-[1200px]:min-w-100 min-[1200px]:border-s min-[1200px]:border-divider min-[1200px]:ps-8",
            !hasDetail && "max-[1199px]:hidden",
          )}
        >
          {detail ?? (empty ? null : <GroupTotals view={view} />)}
        </section>
      </div>

      <GroupEditorDialog
        open={groupEditor !== null}
        initial={
          groupEditor?.look ?? { name: "", icon: "cottage", color: "ardoise" }
        }
        saving={savingGroup}
        onClose={() => setGroupEditor(null)}
        onSave={(look) => void saveGroup(look)}
      />

      <Dialog
        open={archiveAsk !== null}
        alert
        onClose={() => setArchiveAsk(null)}
        title={
          archiveAsk
            ? archiveAsk.lines > 1
              ? `Archiver « ${archiveAsk.group.name} » et ses ${archiveAsk.lines} lignes ?`
              : `Archiver « ${archiveAsk.group.name} » et sa ligne ?`
            : ""
        }
        actions={
          <>
            <Button
              variant="text"
              autoFocus
              onClick={() => setArchiveAsk(null)}
            >
              Annuler
            </Button>
            <Button
              variant="text"
              writes
              onClick={() => {
                const group = archiveAsk?.group;
                setArchiveAsk(null);
                if (group) void archiveGroup(group);
              }}
            >
              Archiver
            </Button>
          </>
        }
      />

      <Dialog
        open={deleteAsk !== null}
        alert
        onClose={() => setDeleteAsk(null)}
        title={deleteAsk ? `Supprimer « ${deleteAsk.line.name} » ?` : ""}
        actions={
          <>
            <Button
              variant="text"
              autoFocus
              writes
              onClick={() => {
                const line = deleteAsk?.line;
                setDeleteAsk(null);
                if (line) void archiveLine(line);
              }}
            >
              Archiver
            </Button>
            <Button
              variant="text"
              destructive
              writes
              onClick={() => {
                const line = deleteAsk?.line;
                setDeleteAsk(null);
                if (line) void deleteLine(line);
              }}
            >
              Supprimer
            </Button>
            <Button variant="text" onClick={() => setDeleteAsk(null)}>
              Annuler
            </Button>
          </>
        }
      >
        {deleteAsk
          ? `Ses ${deleteAsk.count} opération${deleteAsk.count > 1 ? "s" : ""} passeront hors plan. Pour garder l’historique, archive-la plutôt.`
          : null}
      </Dialog>

      <DiscardDialog
        open={pendingHref !== null}
        onContinue={() => setPendingHref(null)}
        onDiscard={() => {
          const to = pendingHref;
          setPendingHref(null);
          dirty.current = false;
          if (to) router.push(to, { scroll: false });
        }}
      />
    </div>
  );
}

/** The detail pane with nothing selected: the month's group totals (patterns § List-detail). */
function GroupTotals({ view }: { view: PlanView }) {
  return (
    <ul className="flex flex-col gap-1 pt-2">
      {view.groups.map(({ group, total }) => (
        <li
          key={group.id}
          className="flex min-h-10 items-center gap-3 text-body-large text-on-surface"
        >
          <GroupAvatar color={group.color} icon={group.icon} size="chip" />
          <span className="flex-1 truncate">{group.name}</span>
          <MoneyText cents={total} style="pencil" />
        </li>
      ))}
    </ul>
  );
}

/** _Lignes archivées_ (`?archived=1`): each with _Désarchiver_. */
function ArchivedLines({
  groups,
  lines,
  onUnarchive,
}: {
  groups: Group[];
  lines: Line[];
  onUnarchive: (line: Line) => Promise<void>;
}) {
  const [busy, setBusy] = useState<Id | null>(null);
  return (
    <div className="mx-auto w-full max-w-[45rem] px-4 min-[600px]:px-6 min-[840px]:px-8">
      <TopAppBar
        title="Lignes archivées"
        navigation={
          <IconButton icon="arrow_back" label="Retour" href="/plan" />
        }
      />
      <ul className="flex flex-col">
        {lines.map((line) => {
          const group = groups.find((g) => g.id === line.groupId);
          return (
            <li
              key={line.id}
              className="flex min-h-14 items-center gap-3 px-4 py-2"
            >
              {group ? (
                <GroupAvatar
                  color={group.color}
                  icon={group.icon}
                  size="dense"
                />
              ) : null}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-body-large text-on-surface-variant">
                  {line.name}
                </span>
                <span className="text-body-medium text-on-surface-variant">
                  Archivée
                </span>
              </span>
              <Button
                variant="text"
                writes
                loading={busy === line.id}
                aria-label={`Désarchiver ${line.name}`}
                onClick={async () => {
                  setBusy(line.id);
                  await onUnarchive(line);
                  setBusy(null);
                }}
              >
                Désarchiver
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
