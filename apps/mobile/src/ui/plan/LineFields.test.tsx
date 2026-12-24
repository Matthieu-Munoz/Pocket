// The line editor's _Jour_ (plan.md § Fields by kind): a select under
// _Fréquence_, only for _Chaque semaine_, _Pas de jour fixe_ then _Lundi_ …
// _Dimanche_; cleared when the line stops being weekly (a kind that can't be
// weekly, or another frequency). The controls are recorders: each records
// its label, value, options and `onChange` on a host View.

import { type MonthKey, NARROW_NBSP } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it, vi } from "vitest";
import {
  type HostNode,
  render,
  render as renderTree,
} from "@/test/native-host";
import { InlineFields } from "../system/FieldFrame";
import { LineFields } from "./LineFields";
import { emptyLineForm, type LineForm, lineBody } from "./line-form";

// _Changer_ opens the group through local state, which a static render can't
// press: `kind.open` starts an existing line's _Genre_ opened, as after it.
const kind = vi.hoisted(() => ({ open: false }));
vi.mock("react", async (importOriginal) => {
  const React = await importOriginal<typeof import("react")>();
  return {
    ...React,
    useState: (init: unknown) => {
      const state = React.useState(init);
      return kind.open && init === false ? [true, state[1]] : state;
    },
  };
});
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("./FieldAnchor", () => ({
  FieldAnchor: ({ children }: { children: unknown }) => children,
}));
vi.mock("../system/SelectField", async () => {
  const { View } = await import("@/test/native-host");
  return {
    SelectField: (p: Record<string, unknown>) => (
      <View testID={`select:${p.label as string}`} {...p} />
    ),
  };
});
vi.mock("../system/RadioGroup", async () => {
  const { View } = await import("@/test/native-host");
  return {
    RadioGroup: (p: Record<string, unknown>) => (
      <View testID={`radio:${p.legend as string}`} {...p} />
    ),
  };
});
vi.mock("../system/TextField", async () => {
  const { View } = await import("@/test/native-host");
  return {
    TextField: (p: Record<string, unknown>) => (
      <View testID={`text:${p.label as string}`} {...p} />
    ),
  };
});
vi.mock("../system/AmountField", async () => {
  const { View } = await import("@/test/native-host");
  return {
    AmountField: (p: Record<string, unknown>) => (
      <View testID={`amount:${p.label as string}`} {...p} />
    ),
  };
});
vi.mock("../system/FieldFrame", async () => ({
  InlineFields: (await import("react")).createContext(false),
}));
vi.mock("../system/FieldRow", async () => {
  const { View } = await import("@/test/native-host");
  return {
    FieldRow: (p: Record<string, unknown>) => (
      <View testID={`field-row:${p.label as string}`} {...p} />
    ),
  };
});
vi.mock("../system/Switch", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Switch: (p: Record<string, unknown>) => (
      <View testID={`switch:${p.label as string}`} {...p} />
    ),
  };
});
vi.mock("../system/Button", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Button: (p: Record<string, unknown>) => (
      <View testID={`button:${p.label as string}`} {...p} />
    ),
  };
});
vi.mock("./LineIconField", async () => {
  const { View } = await import("@/test/native-host");
  return {
    LineIconField: (p: Record<string, unknown>) => (
      <View testID="line-icon" {...p} />
    ),
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const DEC = "2026-12" as MonthKey;

const spending = (patch: Partial<LineForm>): LineForm => ({
  ...emptyLineForm({
    groupId: exampleIds.groups.courses,
    kind: "spending",
    startMonth: DEC,
  }),
  name: "Courses",
  amount: 3500,
  frequency: "weekly",
  ...patch,
});

const QUAND = `radio:Quand${NARROW_NBSP}?`;

type Option = { value: string; label: string; description?: string };

function fields(
  form: LineForm,
  update = vi.fn(),
  order: "existing" | "new" = "new",
  moreOpen = false,
  inline = false,
) {
  const tree = render(
    <InlineFields value={inline}>
      <LineFields
        order={order}
        form={form}
        update={update}
        errors={{}}
        readOnly={false}
        groups={exampleWorld.groups}
        accounts={[]}
        pots={[]}
        current={DEC}
        moreOpen={moreOpen}
        onMoreOpen={() => {}}
      />
    </InlineFields>,
  );
  const find = (testID: string): HostNode | undefined =>
    tree.nodes.find((n) => n.props.testID === testID);
  const get = (testID: string): HostNode => {
    const node = find(testID);
    if (!node) throw new Error(`no ${testID}`);
    return node;
  };
  return { tree, find, get, update };
}

/** The controls in order, without the frames they open in. */
const controls = (tree: { nodes: HostNode[] }) =>
  tree.nodes.flatMap((n) => (n.props.testID ? [String(n.props.testID)] : []));
const optionsOf = (node: HostNode) => node.props.options as Option[];
const chosenLabel = (node: HostNode) =>
  optionsOf(node).find((o) => o.value === node.props.value)?.label;
const optionValue = (node: HostNode, label: string) => {
  const option = optionsOf(node).find((o) => o.label === label);
  if (!option) throw new Error(`no option ${label}`);
  return option.value;
};

describe("LineFields: _Jour_ of a weekly line", () => {
  it("shows _Jour_ under _Fréquence_ only for _Chaque semaine_", () => {
    const { tree, get } = fields(spending({ weekDay: 3 }));
    get("select:Jour");
    const ids = controls(tree);
    expect(ids[ids.indexOf("select:Fréquence") + 1]).toBe("select:Jour");
    for (const f of ["monthly", "every2", "yearly", "once"] as const) {
      expect(fields(spending({ frequency: f })).find("select:Jour")).toBe(
        undefined,
      );
    }
  });

  it("offers _Pas de jour fixe_ then _Lundi_ … _Dimanche_; the value is the day", () => {
    const day = fields(spending({ weekDay: 3 })).get("select:Jour");
    expect(optionsOf(day).map((o) => o.label)).toEqual([
      "Pas de jour fixe",
      "Lundi",
      "Mardi",
      "Mercredi",
      "Jeudi",
      "Vendredi",
      "Samedi",
      "Dimanche",
    ]);
    expect(chosenLabel(day)).toBe("Mercredi");
    expect(
      chosenLabel(fields(spending({ weekDay: null })).get("select:Jour")),
    ).toBe("Pas de jour fixe");
  });

  it("picking a day sets it; _Pas de jour fixe_ clears it", () => {
    const { get, update } = fields(spending({ weekDay: null }));
    const day = get("select:Jour");
    const onChange = day.props.onChange as (v: string) => void;
    onChange(optionValue(day, "Mercredi"));
    expect(update).toHaveBeenLastCalledWith({ weekDay: 3 });
    onChange(optionValue(day, "Pas de jour fixe"));
    expect(update).toHaveBeenLastCalledWith({ weekDay: null });
  });

  it("a kind change that resets weekly to monthly also clears the day", () => {
    const { get, update } = fields(spending({ weekDay: 3 }));
    const timing = get(QUAND).props.onChange as (t: string) => void;
    timing("fixed");
    expect(update).toHaveBeenLastCalledWith(
      expect.objectContaining({ frequency: "monthly", weekDay: null }),
    );
  });

  it("leaving _Chaque semaine_ clears the day", () => {
    const { get, update } = fields(spending({ weekDay: 3 }));
    const frequency = get("select:Fréquence").props.onChange as (
      f: string,
    ) => void;
    frequency("monthly");
    expect(update).toHaveBeenLastCalledWith({
      frequency: "monthly",
      weekDay: null,
    });
  });
});

describe("LineFields: the order follows what's edited (plan.md § Line editor, audit P11)", () => {
  const loyer: LineForm = {
    ...emptyLineForm({
      groupId: exampleIds.groups.logement,
      kind: "bill",
      startMonth: DEC,
    }),
    name: "Loyer",
    amount: 78000,
    dueDay: "5",
  };
  const at = (tree: ReturnType<typeof fields>, testID: string) =>
    tree.tree.nodes.indexOf(tree.get(testID));

  it("an existing line: Montant, Fréquence and the day first, then Nom, Genre in one row, Groupe", () => {
    const f = fields(loyer, vi.fn(), "existing");
    const order = [
      "amount:Montant",
      "select:Fréquence",
      "text:Prélevé le",
      "text:Nom",
      "button:Changer",
      "select:Groupe",
    ].map((id) => at(f, id));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // Genre is one row: the kind's name and _Changer_, no radio group.
    expect(f.find("radio:Genre")).toBeUndefined();
    const kind = f.tree.nodes.find(
      (n) => n.type === "Text" && n.text === "Dépense à date fixe",
    );
    expect(kind?.props.accessibilityLabel).toBe(
      "Genre\u00A0: Dépense à date fixe",
    );
    expect(f.get("button:Changer").props.accessibilityLabel).toBe(
      "Changer le genre",
    );
  });

  it("a new line keeps the full radio group first: Nom, Genre, Groupe, then Montant", () => {
    const f = fields(loyer, vi.fn(), "new");
    const order = [
      "text:Nom",
      "radio:Genre",
      "select:Groupe",
      "amount:Montant",
      "select:Fréquence",
    ].map((id) => at(f, id));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(f.find("button:Changer")).toBeUndefined();
  });

  it("_Changer_ opens the group focused on the chosen kind (TalkBack keeps its place)", () => {
    kind.open = true;
    try {
      const f = fields(loyer, vi.fn(), "existing");
      expect(f.find("button:Changer")).toBeUndefined();
      expect(f.get("radio:Genre").props.focusOnMount).toBe(true);
    } finally {
      kind.open = false;
    }
  });

  it("a new line's group, on screen from the start, takes no focus", () => {
    expect(
      fields(loyer, vi.fn(), "new").get("radio:Genre").props.focusOnMount,
    ).toBe(false);
  });
});

describe("LineFields: one _Dépense_, then _Quand ?_ (owner round 3)", () => {
  const loyer: LineForm = {
    ...emptyLineForm({
      groupId: exampleIds.groups.logement,
      kind: "bill",
      startMonth: DEC,
    }),
    name: "Loyer",
    amount: 78000,
    dueDay: "5",
    automatic: false,
  };
  /** The form after picking `value` in the group `testID`. */
  const pick = (form: LineForm, testID: string, value: string): LineForm => {
    const update = vi.fn();
    const onChange = fields(form, update).get(testID).props.onChange as (
      v: string,
    ) => void;
    onChange(value);
    return { ...form, ...(update.mock.lastCall?.[0] as Partial<LineForm>) };
  };

  it("_Genre_ has three radios; _Dépense_ shows _Quand ?_ right under it, with helpers", () => {
    const f = fields(loyer);
    const genre = f.get("radio:Genre");
    expect(optionsOf(genre).map((o) => o.label)).toEqual([
      "Revenu",
      "Dépense",
      "Épargne",
    ]);
    expect(chosenLabel(genre)).toBe("Dépense");
    const quand = f.get(QUAND);
    const ids = controls(f.tree);
    expect(ids[ids.indexOf("radio:Genre") + 1]).toBe(QUAND);
    expect(
      optionsOf(quand).map((o) => [
        o.label,
        o.description?.replace(/\u00a0/g, " "),
      ]),
    ).toEqual([
      [
        "À date fixe",
        "Loyer, abonnements : retiré du reste à dépenser dès le début du mois.",
      ],
      [
        "Sans date fixe",
        "Coiffeur, cadeau : un seul achat, le jour que tu veux.",
      ],
      ["Au fil du mois", "Courses, essence : retiré quand tu dépenses."],
    ]);
    expect(chosenLabel(quand)).toBe("À date fixe");
  });

  it("_Revenu_ and _Épargne_ ask nothing more", () => {
    for (const kind of ["income", "savings"] as const)
      expect(fields({ ...loyer, kind }).find(QUAND)).toBeUndefined();
  });

  it("_À date fixe_: its day, _Abonnement_, _Payé avec une poche_; saves `bill`", () => {
    const f = fields(loyer, vi.fn(), "new", true);
    for (const id of [
      "text:Prélevé le",
      "switch:Abonnement",
      "switch:Payé avec une poche",
    ])
      expect(f.find(id), id).toBeDefined();
    expect(f.find("switch:Reporter le reste au mois suivant")).toBeUndefined();
    expect(
      optionsOf(f.get("select:Fréquence")).map((o) => o.label),
    ).not.toContain("Chaque semaine");
    expect(lineBody(loyer).kind).toBe("bill");
  });

  it("_Au fil du mois_: _Chaque semaine_ and _Report_; saves `spending` with no day", () => {
    const flowing = pick(loyer, QUAND, "flowing");
    const f = fields(flowing, vi.fn(), "new", true);
    expect(f.find("text:Prélevé le")).toBeUndefined();
    expect(f.find("switch:Abonnement")).toBeUndefined();
    expect(f.find("switch:Reporter le reste au mois suivant")).toBeDefined();
    expect(optionsOf(f.get("select:Fréquence")).map((o) => o.label)).toContain(
      "Chaque semaine",
    );
    expect(lineBody(flowing)).toMatchObject({ kind: "spending", dueDay: null });
  });

  it("_Sans date fixe_: a new one is _Une seule fois_, its month in sight, no week and no _Report_", () => {
    const once = pick(loyer, QUAND, "undated");
    const f = fields(once, vi.fn(), "new", true);
    expect(chosenLabel(f.get(QUAND))).toBe("Sans date fixe");
    expect(f.get("select:Mois").props.value).toBe(DEC);
    expect(f.find("text:Prélevé le")).toBeUndefined();
    expect(f.find("switch:Reporter le reste au mois suivant")).toBeUndefined();
    expect(
      optionsOf(f.get("select:Fréquence")).map((o) => o.label),
    ).not.toContain("Chaque semaine");
    expect(lineBody(once)).toMatchObject({
      kind: "spending",
      undated: true,
      frequency: "once",
      anchorMonth: DEC,
      dueDay: null,
    });
    expect(lineBody(pick(once, QUAND, "fixed"))).toEqual(lineBody(loyer));
  });

  it("there and back keeps everything typed", () => {
    const back = pick(pick(loyer, QUAND, "flowing"), QUAND, "fixed");
    expect(lineBody(back)).toEqual(lineBody(loyer));
    const viaIncome = pick(
      pick(loyer, "radio:Genre", "income"),
      "radio:Genre",
      "expense",
    );
    expect(lineBody(viaIncome)).toEqual(lineBody(loyer));
  });

  it("only _Genre_ takes TalkBack's focus when _Changer_ opens it", () => {
    kind.open = true;
    try {
      const f = fields(loyer, vi.fn(), "existing");
      expect(f.get(QUAND).props.focusOnMount).toBeFalsy();
    } finally {
      kind.open = false;
    }
  });
});

// In the line editor the fields are the lock's inline rows (`.pick`): each
// on the one before, a hairline apart, no gap (RC28, AP-07); _Genre_ is a
// field row like the others (FieldRow, AS-09).
describe("LineFields as the line editor's inline rows", () => {
  const loyer: LineForm = {
    ...emptyLineForm({
      groupId: exampleIds.groups.logement,
      kind: "bill",
      startMonth: DEC,
    }),
    name: "Loyer",
    amount: 78000,
    dueDay: "5",
  };

  it("leaves no gap between inline rows; a sheet's fields keep theirs", () => {
    const inline = fields(loyer, vi.fn(), "existing", false, true);
    expect(inline.get("line-fields").style.gap).toBe(0);
    const sheet = fields(loyer, vi.fn(), "existing");
    expect(sheet.get("line-fields").style.gap).toBe(16);
  });

  it("draws Genre as a field row that opens the kinds", () => {
    const f = fields(loyer, vi.fn(), "existing", false, true);
    const row = f.get("field-row:Genre");
    expect(row.props.value).toBe("Dépense à date fixe");
    expect(row.props.onPress).toBeTypeOf("function");
    expect(f.find("button:Changer")).toBeUndefined();
  });
});

// A line's own icon (D14.6): the editor's _Icône_ row under _Plus d’options_,
// on the line's group's icon; not in setup's quick sheet.
describe("LineFields: _Icône_", () => {
  const editor = {
    amount: () => null,
    day: null,
    more: null,
    groupLabel: (g: { name: string }) => g.name,
    placeholder: "",
  };
  const render = (form: LineForm, moreOpen: boolean, update = vi.fn()) => {
    const tree = renderTree(
      <InlineFields value={true}>
        <LineFields
          order="existing"
          form={form}
          update={update}
          errors={{}}
          readOnly={false}
          groups={exampleWorld.groups}
          accounts={[]}
          pots={[]}
          current={DEC}
          moreOpen={moreOpen}
          onMoreOpen={() => {}}
          editor={editor}
        />
      </InlineFields>,
    );
    return tree.nodes.find((n) => n.props.testID === "line-icon");
  };

  it("stacks the rows with no gap, each centred between its hairlines (FX-05)", () => {
    const tree = renderTree(
      <InlineFields value={true}>
        <LineFields
          order="existing"
          form={spending({ name: "Courses" })}
          update={() => {}}
          errors={{}}
          readOnly={false}
          groups={exampleWorld.groups}
          accounts={[]}
          pots={[]}
          current={DEC}
          moreOpen={false}
          onMoreOpen={() => {}}
          editor={editor}
        />
      </InlineFields>,
    );
    const rows = tree.nodes.find((n) => n.props.testID === "line-fields");
    expect(rows?.style.gap).toBe(0);
  });

  it("shows under _Plus d’options_, on the group's icon", () => {
    const form = spending({ name: "Courses" });
    expect(render(form, false)).toBeUndefined();
    const row = render(form, true);
    const group = exampleWorld.groups.find((g) => g.id === form.groupId);
    expect(row?.props.groupIcon).toBe(group?.icon);
    expect(row?.props.value).toBe(null);
    expect(row?.props.name).toBe("Courses");
  });

  it("sets the line's icon, and null for the group's", () => {
    const update = vi.fn();
    const row = render(spending({ icon: "bolt" }), true, update);
    expect(row?.props.value).toBe("bolt");
    const onChange = row?.props.onChange as (icon: string | null) => void;
    onChange(null);
    expect(update).toHaveBeenLastCalledWith({ icon: null });
    onChange("cottage");
    expect(update).toHaveBeenLastCalledWith({ icon: "cottage" });
  });

  it("is not in setup's quick sheet", () => {
    expect(
      fields(spending({}), vi.fn(), "existing", true).find("line-icon"),
    ).toBeUndefined();
  });
});

// B1: the first account was shown for a line that follows the default one.
// PL-31, PL-44 to PL-46: a picker ends with what makes another.
describe("LineFields: the account, the pot and what the pickers can make", () => {
  const accounts = exampleWorld.accounts.map((a) => ({ ...a, balance: 0 }));
  const pots = exampleWorld.pots.map((p) => ({ ...p, balance: 0 }));
  const draw = (
    form: LineForm,
    extra: Partial<Parameters<typeof LineFields>[0]> = {},
  ) => {
    const update = vi.fn();
    const tree = renderTree(
      <LineFields
        order="new"
        form={form}
        update={update}
        errors={{}}
        readOnly={false}
        groups={exampleWorld.groups}
        accounts={accounts as never}
        pots={pots as never}
        current={DEC}
        moreOpen
        onMoreOpen={() => {}}
        {...extra}
      />,
    );
    const get = (testID: string): HostNode => {
      const node = tree.nodes.find((n) => n.props.testID === testID);
      if (!node) throw new Error(`no ${testID}`);
      return node;
    };
    const choose = (testID: string, value: string) =>
      (get(testID).props.onChange as (v: string) => void)(value);
    return { get, choose, update };
  };
  const bill = spending({ kind: "bill", frequency: "monthly" });

  it("a line with no account of its own says Compte par défaut, and can go back to it", () => {
    const own = accounts[0]?.id as string;
    const f = draw({ ...bill, defaultAccountId: null });
    expect(chosenLabel(f.get("select:Compte"))).toBe("Compte par défaut");
    f.choose("select:Compte", own);
    expect(f.update).toHaveBeenLastCalledWith({ defaultAccountId: own });
    f.choose(
      "select:Compte",
      optionValue(f.get("select:Compte"), "Compte par défaut"),
    );
    expect(f.update).toHaveBeenLastCalledWith({ defaultAccountId: null });
  });

  it("the new group is chosen once made, and nothing changes until then", () => {
    let made: ((id: string) => void) | undefined;
    const f = draw(bill, {
      onNewGroup: (then) => {
        made = then;
      },
    });
    const groups = f.get("select:Groupe");
    expect(optionsOf(groups).at(-1)?.label).toBe("Nouveau groupe");
    f.choose("select:Groupe", optionValue(groups, "Nouveau groupe"));
    expect(f.update).not.toHaveBeenCalled();
    made?.("g-new");
    expect(f.update).toHaveBeenCalledWith({ groupId: "g-new" });
  });

  it("with no pot, the pot field and the switch make one", () => {
    const onNewPot = vi.fn((then: (id: string) => void) => then("p-new"));
    const saving = draw(
      { ...bill, kind: "savings", potId: null },
      {
        pots: [],
        onNewPot,
      },
    );
    const field = saving.get("select:Vers la poche");
    expect(field.props.disabled).toBe(false);
    saving.choose("select:Vers la poche", optionValue(field, "Nouvelle poche"));
    expect(saving.update).toHaveBeenLastCalledWith({ potId: "p-new" });

    const paid = draw({ ...bill, paidFromPotId: null }, { pots: [], onNewPot });
    (
      paid.get("switch:Payé avec une poche").props.onChange as (
        on: boolean,
      ) => void
    )(true);
    expect(paid.update).toHaveBeenLastCalledWith({ paidFromPotId: "p-new" });
  });

  it("where nothing can be made, the pickers only choose", () => {
    const f = draw({ ...bill, kind: "savings" }, { pots: [] });
    expect(f.get("select:Vers la poche").props.disabled).toBe(true);
    expect(optionsOf(f.get("select:Groupe")).at(-1)?.label).not.toBe(
      "Nouveau groupe",
    );
  });

  it("the months reach ten years ahead, thirty for a loan's payment (PL-47)", () => {
    const last = (form: LineForm) =>
      optionsOf(draw(form).get("select:Jusqu’à")).at(-1)?.value;
    expect(last(bill)).toBe("2036-12");
    expect(last({ ...bill, loanAccountId: "loan" })).toBe("2056-12");
  });
});

describe("typing through a new line (SY-82)", () => {
  it("the name, the amount, then the day where there is one", () => {
    const goesOn = (form: LineForm) => {
      const { tree } = fields(form);
      return tree.nodes.flatMap((n) =>
        /^(text|amount):/.test(String(n.props.testID))
          ? [[n.props.testID, n.props.onNext !== undefined]]
          : [],
      );
    };
    expect(goesOn(spending({}))).toEqual([
      ["text:Nom", true],
      ["amount:Montant", false],
    ]);
    const bill = goesOn(spending({ kind: "bill", frequency: "monthly" }));
    expect(bill.map(([, next]) => next)).toEqual([true, true, false]);
  });
});
