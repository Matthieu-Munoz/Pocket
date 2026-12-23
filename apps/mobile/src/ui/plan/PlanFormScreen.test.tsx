// Instalment and set-aside put their answer in view (plan.md § Instalment
// purchase, § Set-aside; audit P12): the result strip is pinned in the
// bottom bar, just above _Enregistrer_, while the fields scroll under it.

import { describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { render, View } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
const nav = vi.hoisted(() => ({
  back: vi.fn(),
  repeat: vi.fn(),
  disable: vi.fn(),
  prevent: null as null | ((event: { repeat: () => void }) => void),
}));
vi.mock("expo-router", () => ({
  router: { back: nav.back, canGoBack: () => true, replace() {} },
  usePreventRemove: (enabled: boolean, handler: typeof nav.prevent) => {
    nav.prevent = enabled ? handler : null;
    return nav.disable;
  },
}));
vi.mock("@/data/sync", () => ({ refresh: async () => {} }));
vi.mock("../system/ConfirmDialog", () => ({ DiscardDialog: () => null }));
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
const haptic = vi.hoisted(() => vi.fn());
vi.mock("../system/haptics", () => ({ haptic }));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
  useBackNow: () => () => false,
}));
vi.mock("../system/FormError", () => ({ FormError: () => null }));
vi.mock("./useOnline", () => ({ writeErrorMessage: String }));
vi.mock("../system/Screen", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Screen: ({ children }: { children: unknown }) => (
      <View testID="screen">{children as never}</View>
    ),
    ScreenScrollView: ({ children }: { children: unknown }) => (
      <View testID="scroll">{children as never}</View>
    ),
  };
});
vi.mock("../system/BottomBar", async () => {
  const { View } = await import("@/test/native-host");
  return {
    BottomBar: ({ children }: { children: unknown }) => (
      <View testID="bottom">{children as never}</View>
    ),
  };
});
vi.mock("../system/Button", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Button: (p: Record<string, unknown>) => (
      <View testID={`button:${p.label as string}`} />
    ),
  };
});

const { PlanFormScreen, usePlanFormSave } = await import("./PlanFormScreen");

function screen(stripScrolls?: boolean) {
  return render(
    <PlanFormScreen
      title="Paiement en plusieurs fois"
      form={{
        saving: false,
        formError: null,
        run: async () => {},
        close: () => {},
        discard: null,
        keep: () => {},
      }}
      scrollRef={{ current: null }}
      onScrollY={() => {}}
      onSave={() => {}}
      strip={<View testID="strip" />}
      stripScrolls={stripScrolls}
    >
      <View testID="field" />
    </PlanFormScreen>,
  );
}

describe("PlanFormScreen's result strip (P12)", () => {
  // Audit question 10: at 150 % and more the strip, the button and the
  // keyboard left a sliver for the fields; the instalment form's strip then
  // scrolls with it, as its last item, and the button stays pinned.
  it("scrolls with the form as its last item when asked, the button still pinned", () => {
    const tree = screen(true);
    const scroll = tree.nodes.find((n) => n.props.testID === "scroll");
    const bottom = tree.nodes.find((n) => n.props.testID === "bottom");
    const strip = tree.nodes.find((n) => n.props.testID === "strip");
    const field = tree.nodes.find((n) => n.props.testID === "field");
    const save = tree.nodes.find(
      (n) => n.props.testID === "button:Enregistrer",
    );
    expect(strip?.parent).toBe(scroll?.id);
    expect(tree.nodes.indexOf(strip as never)).toBeGreaterThan(
      tree.nodes.indexOf(field as never),
    );
    expect(save?.parent).toBe(bottom?.id);
  });

  it("sits in the bottom bar, right above Enregistrer, not in the scrolled fields", () => {
    const tree = render(
      <PlanFormScreen
        title="Provision"
        form={{
          saving: false,
          formError: null,
          run: async () => {},
          close: () => {},
          discard: null,
          keep: () => {},
        }}
        scrollRef={{ current: null }}
        onScrollY={() => {}}
        onSave={() => {}}
        strip={<View testID="strip" />}
      >
        {null}
      </PlanFormScreen>,
    );
    const bottom = tree.nodes.find((n) => n.props.testID === "bottom");
    const strip = tree.nodes.find((n) => n.props.testID === "strip");
    const save = tree.nodes.find(
      (n) => n.props.testID === "button:Enregistrer",
    );
    expect(strip?.parent).toBe(bottom?.id);
    expect(save?.parent).toBe(bottom?.id);
    expect(tree.nodes.indexOf(strip as never)).toBeLessThan(
      tree.nodes.indexOf(save as never),
    );
  });
});

type Form = ReturnType<typeof usePlanFormSave>;
function Host({
  capture,
  dirty,
}: {
  capture: (f: Form) => void;
  dirty: boolean;
}) {
  capture(usePlanFormSave(dirty));
  return null;
}

describe("instalment and set-aside navigation", () => {
  async function editor(dirty = true) {
    vi.clearAllMocks();
    let form!: Form;
    const root = await mount(
      <Host
        dirty={dirty}
        capture={(current) => {
          form = current;
        }}
      />,
    );
    let release!: () => void;
    const wait = new Promise<void>((resolve) => {
      release = resolve;
    });
    const write = vi.fn(() => wait);
    let done!: Promise<void>;
    const save = () =>
      live(() => {
        done = form.run(write);
        void form.run(write);
      });
    const finish = () =>
      live(() => {
        release();
        return done;
      });
    const ask = async (via: string) => {
      await live(() =>
        via === "header" ? form.close() : nav.prevent?.({ repeat: nav.repeat }),
      );
      const approve = form.discard;
      if (!approve) throw new Error("Missing discard action");
      return approve;
    };
    return {
      root,
      save,
      finish,
      ask,
      write,
      get form() {
        return form;
      },
    };
  }
  it.each(["header", "system"])(
    "keeps the host during a write despite repeated %s Back, then exits once",
    async (via) => {
      const h = await editor();
      try {
        const before = h.form;
        await h.save();
        expect(h.form.saving).toBe(true);
        expect(nav.prevent).not.toBeNull();
        await live(() => {
          for (let i = 0; i < 2; i++) {
            if (via === "header") before.close();
            else nav.prevent?.({ repeat: nav.repeat });
          }
        });
        expect(h.form.discard).toBeNull();
        expect(nav.back).not.toHaveBeenCalled();
        expect(nav.repeat).not.toHaveBeenCalled();
        await h.finish();
        expect(h.write).toHaveBeenCalledOnce();
        expect(nav.back).toHaveBeenCalledOnce();
        expect(nav.repeat).not.toHaveBeenCalled();
      } finally {
        await h.root.unmount();
      }
    },
  );
  it("a pending save takes precedence over an earlier discard request", async () => {
    const h = await editor();
    try {
      const approve = await h.ask("system");
      await h.save();
      await live(approve);
      expect(h.form.discard).toBeNull();
      expect(nav.repeat).not.toHaveBeenCalled();
      await h.finish();
      await live(approve);
      expect(nav.back).toHaveBeenCalledOnce();
      expect(nav.repeat).not.toHaveBeenCalled();
    } finally {
      await h.root.unmount();
    }
  });
  it("holds the guard for a prefilled unchanged draft during Save", async () => {
    const h = await editor(false);
    try {
      await h.save();
      expect(nav.prevent).not.toBeNull();
      await live(h.form.close);
      await live(h.form.cancel);
      expect(nav.back).not.toHaveBeenCalled();
      expect(h.form.discard).toBeNull();
      await h.finish();
      expect(nav.back).toHaveBeenCalledOnce();
    } finally {
      await h.root.unmount();
    }
  });
  it("restores normal dirty Back after an interrupted write fails", async () => {
    const h = await editor();
    try {
      await live(() =>
        h.form.run(async () => {
          h.form.close();
          nav.prevent?.({ repeat: nav.repeat });
          throw new Error("disk");
        }),
      );
      expect(h.form.formError).toContain("disk");
      expect(h.form.saving).toBe(false);
      expect(h.form.discard).toBeNull();
      expect(nav.back).not.toHaveBeenCalled();
      const approve = await h.ask("system");
      await live(approve);
      expect(nav.repeat).toHaveBeenCalledOnce();
    } finally {
      await h.root.unmount();
    }
  });
  it("keeps the editor after failure, then leaves once on retry", async () => {
    const h = await editor();
    try {
      await live(() =>
        h.form.run(async () => {
          throw new Error("retry");
        }),
      );
      expect(h.form.saving).toBe(false);
      expect(h.form.formError).toContain("retry");
      expect(haptic.mock.calls).toEqual([["reject"]]);
      expect(nav.back).not.toHaveBeenCalled();
      await h.save();
      await h.finish();
      expect(nav.back).toHaveBeenCalledOnce();
      expect(nav.disable).toHaveBeenCalledOnce();
      expect(h.write).toHaveBeenCalledOnce();
    } finally {
      await h.root.unmount();
    }
  });
  it("ignores an obsolete discard after Keep and replays only the newly approved action", async () => {
    const h = await editor();
    try {
      const first = await h.ask("header");
      await live(h.form.keep);
      const second = await h.ask("system");
      await live(first);
      expect(nav.back).not.toHaveBeenCalled();
      expect(nav.repeat).not.toHaveBeenCalled();
      await live(() => {
        second();
        second();
      });
      expect(nav.repeat).toHaveBeenCalledOnce();
      expect(nav.disable).not.toHaveBeenCalled();
    } finally {
      await h.root.unmount();
    }
  });
  it("leaves an unchanged form immediately without prompting", async () => {
    const h = await editor(false);
    try {
      expect(nav.prevent).toBeNull();
      await live(h.form.close);
      expect(h.form.discard).toBeNull();
      expect(nav.back).toHaveBeenCalledOnce();
    } finally {
      await h.root.unmount();
    }
  });
  it("ignores header and Save callbacks that arrive while the editor is leaving", async () => {
    const h = await editor();
    try {
      const before = h.form;
      const approve = await h.ask("header");
      await live(approve);
      await live(before.close);
      await live(() => {
        void before.run(h.write);
      });
      expect(h.form.discard).toBeNull();
      expect(h.write).not.toHaveBeenCalled();
      expect(nav.back).toHaveBeenCalledOnce();
    } finally {
      await h.root.unmount();
    }
  });
  it("does not navigate on a delayed Save after external removal", async () => {
    const h = await editor();
    await h.save();
    await h.root.unmount();
    await h.finish();
    expect(nav.back).not.toHaveBeenCalled();
  });
});
