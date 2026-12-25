// _Tes 12 mots de récupération_ (recovery-phrase.md): one screen, the words
// visible at once, _C’est noté_, no check. The words here are made up.
import { ApiError } from "@pocket/shared";
import { createElement, type ReactNode, useEffect } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { drawn, played, reset } from "@/test/motion-host";
import { flatten } from "@/test/native-host";

const WORDS = Array.from({ length: 12 }, (_, i) => `mot${i + 1}`);

const seen = vi.hoisted(() => ({
  params: {} as { first?: string; after?: string },
  kept: null as {
    words: string[];
    noted: boolean;
    doubted?: boolean;
    waiting?: boolean;
    change?: boolean;
    waits?: "unchanged" | "unsure";
  } | null,
  /** The vault answers when this does. */
  read: null as Promise<void> | null,
  /** The window's flag, as the screen asks for it; `secured` when it is on. */
  secure: [] as string[],
  secured: Promise.resolve() as Promise<void>,
  fontScale: 1,
  /** What the screen did, in order. */
  done: [] as string[],
  markFails: false,
  /** The last render's pieces. */
  grid: null as readonly string[] | null,
  buttons: new Map<string, { onPress: () => void; disabled?: boolean }>(),
  page: {} as Record<string, unknown>,
  paras: [] as string[],
  /** What the relay does with a change's words. */
  send: async (): Promise<void> => {},
  /** … with a key change's. */
  keyChange: async (): Promise<{ landed: boolean; note: string | null }> => ({
    landed: true,
    note: null,
  }),
  /** The words moved elsewhere: the page reads them again. */
  told: () => {},
  notes: [] as string[],
  said: null as string | null,
}));

vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => ({
    ...m.reactNative,
    useWindowDimensions: () => ({ fontScale: seen.fontScale }),
  })),
);
vi.mock("expo-router", () => ({
  router: {
    replace: (href: string) => seen.done.push(`replace ${href}`),
    dismissTo: (href: string) => seen.done.push(`dismissTo ${href}`),
    push: (href: string) => seen.done.push(`push ${href}`),
    dismiss: (count: number) => seen.done.push(`back ${count}`),
    back: () => seen.done.push("back"),
    canGoBack: () => true,
  },
  useLocalSearchParams: () => seen.params,
}));
vi.mock("@/safety/BackupParts", () => ({
  saveBackupNow: async () => {
    seen.done.push("save");
  },
}));
vi.mock("@/safety/secure-device", () => ({
  secureWindow: {
    hold: () => {
      seen.secure.push("on");
      return { ready: seen.secured, release: () => seen.secure.push("off") };
    },
  },
}));
vi.mock("@/ui/system/snackbar", () => ({
  useSnackbar: () => ({
    show: ({ message }: { message: string }) => {
      seen.done.push("snackbar");
      seen.notes.push(message);
    },
  }),
}));
vi.mock("@/ui/system/haptics", () => ({ haptic: () => {} }));
vi.mock("@/ui/system/Button", () => ({
  Button: (props: { label: string; onPress: () => void }) => {
    seen.buttons.set(props.label, props);
    return null;
  },
}));
vi.mock("../parts", () => ({
  Page: ({
    children,
    footer,
    ...props
  }: {
    children: ReactNode;
    footer: ReactNode;
  }) => {
    seen.page = props;
    return (
      <>
        {children}
        {footer}
      </>
    );
  },
  Para: ({ children }: { children: string }) => {
    seen.paras.push(children);
    return null;
  },
  Note: ({ text }: { text: string | null }) => {
    seen.said = text;
    return null;
  },
  WordGrid: ({ words }: { words: readonly string[] }) => {
    useEffect(() => {
      seen.grid = words;
      return () => {
        seen.grid = null;
      };
    }, [words]);
    return null;
  },
}));
vi.mock("../services", () => ({
  currentKey: async () => ({ pocketId: "p" }),
  wordsShown: async () => {
    await seen.read;
    return seen.kept;
  },
  noteWords: (pocketId: string) => {
    seen.done.push(`noted ${pocketId}`);
    return seen.markFails
      ? Promise.reject(new Error("keystore"))
      : Promise.resolve();
  },
  noteKeyChange: async () => {
    seen.done.push("key change");
    return seen.keyChange();
  },
  subscribeKeptWords: (listener: () => void) => {
    seen.told = listener;
    return () => {};
  },
  notePhoneWordsChange: () => seen.send(),
  printRecoveryKit: async (change: boolean) => {
    seen.done.push(change ? "print change" : "print");
  },
}));

const { WordsChangedElsewhereError, WordsUnsureError } = await import(
  "../words-change"
);
const { PhraseScreen } = await import("./PhraseScreen");

async function open(
  params: { first?: string; after?: string; change?: string } = {},
) {
  seen.params = params;
  return mount(createElement(PhraseScreen));
}

function press(label: string, times = 1) {
  return live(() => {
    const button = seen.buttons.get(label);
    if (!button) throw new Error(`no button ${label}`);
    if (button.disabled) return;
    for (let i = 0; i < times; i++) button.onPress();
  });
}

beforeEach(() => {
  seen.kept = { words: WORDS, noted: false };
  seen.read = null;
  seen.fontScale = 1;
  seen.secure = [];
  seen.secured = Promise.resolve();
  seen.done = [];
  seen.markFails = false;
  seen.grid = null;
  seen.buttons.clear();
  seen.paras = [];
  seen.notes = [];
  seen.send = async () => {};
  seen.keyChange = async () => ({ landed: true, note: null });
});

describe("words that aren't the Pocket's, or not yet", () => {
  it("a key change's: said in place of the intro; noted or printed as ever", async () => {
    seen.kept = { words: WORDS, noted: false, waiting: true };
    const root = await open();
    expect(seen.paras).toContain(
      "Note ces nouveaux mots\u00a0: ils remplaceront les anciens. D’ici là, garde les deux.",
    );
    expect(seen.buttons.size).toBe(2);
    expect(seen.said).toBeNull();
    await root.unmount();
  });

  const UNSURE =
    "Pocket ne sait pas encore si tes mots ont changé. Garde les anciens et les nouveaux.";
  const UNCHANGED =
    "Tes mots n’ont pas changé\u00a0: les anciens ouvrent toujours ton budget. Pocket réessaiera\u00a0: garde aussi les nouveaux.";

  it("a key change's, noted: the page stays until it is through, saying which words count", async () => {
    seen.kept = { words: WORDS, noted: false, waiting: true };
    seen.keyChange = async () => {
      seen.kept = { words: WORDS, noted: true, waiting: true, waits: "unsure" };
      return { landed: false, note: UNSURE };
    };
    const root = await open();
    await press("C’est noté");
    expect(seen.said).toBe(UNSURE);
    expect(seen.grid).toEqual(WORDS);
    expect(seen.done).toEqual(["key change"]);
    // Again, and it is through.
    seen.keyChange = async () => ({ landed: true, note: null });
    await press("C’est noté");
    expect(seen.done).toEqual(["key change", "key change", "dismissTo /"]);
    await root.unmount();
  });

  it("opened again while they wait: said at once; through meanwhile, nothing more is said", async () => {
    seen.kept = {
      words: WORDS,
      noted: true,
      waiting: true,
      waits: "unchanged",
    };
    const root = await open();
    expect(seen.said).toBe(UNCHANGED);
    seen.kept = { words: WORDS, noted: true };
    await live(() => seen.told());
    expect(seen.said).toBeNull();
    expect(seen.buttons.size).toBe(2);
    await root.unmount();
  });

  it("another device's change took their place: they stay on screen, and are no more to note", async () => {
    seen.kept = { words: WORDS, noted: false, waiting: true };
    const root = await open();
    seen.kept = null;
    seen.buttons.clear();
    seen.paras = [];
    await live(() => seen.told());
    expect(seen.grid).toEqual(WORDS);
    expect(seen.buttons.size).toBe(0);
    expect(seen.paras).toContain(
      "Ces mots n’ouvrent peut-être plus ton budget. Change-les dans Réglages.",
    );
    await root.unmount();
  });

  it("new words of _Changer mes mots_: _C’est noté_ waits for the relay, and stays with them when it couldn't be done", async () => {
    seen.kept = { words: WORDS, noted: false, waiting: true, change: true };
    seen.send = async () => {
      throw new WordsUnsureError();
    };
    const root = await open({ change: "1" });
    await press("Imprimer le kit de récupération");
    await press("C’est noté");
    expect(seen.done).toEqual(["print change"]);
    expect(seen.said).toBe(
      "Pocket ne sait pas encore si tes mots ont changé. Garde les anciens et les nouveaux.",
    );
    seen.send = async () => {
      throw new ApiError(400, "bad_request", "…");
    };
    await press("C’est noté");
    expect(seen.said).toBe(
      "Tes mots n’ont pas changé\u00a0: les anciens ouvrent toujours ton budget. Réessaie.",
    );
    expect(seen.grid).toEqual(WORDS);
    seen.done = [];
    seen.send = async () => {};
    await press("C’est noté");
    expect(seen.done).toEqual(["dismissTo /"]);
    await root.unmount();
  });

  it("changed on another device meanwhile: said, and the page goes", async () => {
    seen.kept = { words: WORDS, noted: false, waiting: true, change: true };
    seen.send = async () => {
      throw new WordsChangedElsewhereError();
    };
    const root = await open({ change: "1" });
    await press("C’est noté");
    expect(seen.done).toEqual(["snackbar", "back"]);
    await root.unmount();
  });

  it("words to check: shown, never printed nor noted", async () => {
    seen.kept = { words: WORDS, noted: true, doubted: true };
    let answer = () => {};
    seen.read = new Promise((done) => {
      answer = done;
    });
    const root = await open();
    seen.buttons.clear();
    await live(() => answer());
    expect(seen.grid).toEqual(WORDS);
    expect(seen.paras.filter((p) => p.startsWith("Ces mots"))).toContain(
      "Ces mots n’ouvrent peut-être plus ton budget. Change-les dans Réglages.",
    );
    expect(seen.buttons.size).toBe(0);
    await root.unmount();
  });
});

describe("the 12 words on one screen", () => {
  it("shows them at once, with nothing to open first, the heading taking the focus", async () => {
    const root = await open();
    expect(seen.grid).toEqual(WORDS);
    expect([...seen.buttons.keys()].sort()).toEqual([
      "C’est noté",
      "Imprimer le kit de récupération",
    ]);
    expect(seen.page.heading).toBe("Tes 12 mots de récupération");
    expect(seen.page.focusHeading).toBe(true);
    await root.unmount();
  });

  it("their room is there before them, empty and out of reach; they fade in", async () => {
    let answer = () => {};
    seen.read = new Promise((done) => {
      answer = done;
    });
    reset();
    const root = await open();
    /** The boxes the grid and the print button stand in, last drawn. */
    const rooms = () =>
      drawn
        .filter((d) => d.type === "View" && d.props.pointerEvents)
        .slice(-2)
        .map((d) => [d.props.pointerEvents, d.props.importantForAccessibility]);
    const opacities = () =>
      drawn
        .filter((d) => d.type === "Animated.View")
        .slice(-2)
        .map((d) => flatten(d.props.style).opacity);
    expect(seen.grid).toHaveLength(12);
    expect(seen.grid?.every((word) => word.trim() === "")).toBe(true);
    expect(seen.buttons.has("Imprimer le kit de récupération")).toBe(true);
    expect(rooms()).toEqual([
      ["none", "no-hide-descendants"],
      ["none", "no-hide-descendants"],
    ]);
    expect(opacities()).toEqual([0, 0]);
    expect(played()).toEqual([]);
    await live(() => answer());
    expect(seen.grid).toEqual(WORDS);
    expect(rooms()).toEqual([
      ["auto", "auto"],
      ["auto", "auto"],
    ]);
    expect(played()).toEqual([
      ["spring", 1],
      ["spring", 1],
    ]);
    await root.unmount();
    expect(seen.grid).toBeNull();
  });

  it("no screenshot while it is there: the words wait for it, and it goes with the page", async () => {
    let secured = () => {};
    seen.secured = new Promise((done) => {
      secured = done;
    });
    const root = await open();
    expect(seen.secure).toEqual(["on"]);
    expect(seen.grid?.every((word) => word.trim() === "")).toBe(true);
    await live(() => secured());
    expect(seen.grid).toEqual(WORDS);
    await press("C’est noté");
    expect(seen.secure).toEqual(["on"]);
    await root.unmount();
    expect(seen.secure).toEqual(["on", "off"]);
  });

  it("C’est noté: noted once on a double tap, then Home, with no snackbar", async () => {
    const root = await open();
    await press("C’est noté", 2);
    expect(seen.done).toEqual(["noted p", "dismissTo /"]);
    await root.unmount();
  });

  it("a tap landing after the words are noted, before the screen is gone, does nothing more", async () => {
    const root = await open({ after: "backup" });
    await press("C’est noté");
    await press("C’est noté");
    expect(seen.done).toEqual(["noted p", "back 1", "save"]);
    await root.unmount();
  });

  it("from turning sync off: back, whose own button saves", async () => {
    const root = await open({ after: "back" });
    await press("C’est noté");
    expect(seen.done).toEqual(["noted p", "back 1"]);
    await root.unmount();
  });

  it("from the backup, not kept as noted: back, with no save that would ask for them again", async () => {
    seen.markFails = true;
    const root = await open({ after: "backup" });
    await press("C’est noté");
    expect(seen.done).toEqual(["noted p", "back 1"]);
    await root.unmount();
  });

  it("nothing to note until the words are read", async () => {
    seen.kept = null;
    const root = await open();
    expect(seen.grid).toBeNull();
    await press("C’est noté");
    expect(seen.done).toEqual([]);
    await root.unmount();
  });

  it("the words can't be marked noted: on to Home all the same, whose reminder asks again", async () => {
    seen.markFails = true;
    const root = await open();
    await press("C’est noté");
    expect(seen.done).toEqual(["noted p", "dismissTo /"]);
    await root.unmount();
  });

  it("words already noted read again the same way", async () => {
    seen.kept = { words: WORDS, noted: true };
    const root = await open();
    expect(seen.grid).toEqual(WORDS);
    await root.unmount();
  });
});

describe("the first run (first=1)", () => {
  it.each([1, 2])(
    "at %s× text, Plus tard goes Home without noting them",
    async (fontScale) => {
      seen.fontScale = fontScale;
      const root = await open({ first: "1" });
      expect(seen.grid).toEqual(WORDS);
      await press("Plus tard");
      expect(seen.done).toEqual(["replace /"]);
      await root.unmount();
    },
  );

  it("anywhere else there is no Plus tard: back is the way out", async () => {
    const root = await open();
    expect(seen.buttons.has("Plus tard")).toBe(false);
    await root.unmount();
  });
});

describe("sent by Sauvegarder maintenant (after=backup)", () => {
  it("C’est noté goes back once, to where the save began, and the save starts", async () => {
    const root = await open({ after: "backup" });
    await press("C’est noté", 2);
    expect(seen.done).toEqual(["noted p", "back 1", "save"]);
    await root.unmount();
  });
});
