// The 12 fields of _J’ai mes 12 mots_ and of the restore (pairing.md § J’ai
// mes 12 mots; actions round SY-46 to SY-50): several words pasted fill the
// fields, a word is completed as its field is left, _Suivant_ goes to the
// next one, and the first in error takes the focus.
import { notInList } from "@pocket/shared";
import { createElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

type Props = {
  value: string;
  errorText: string | null;
  returnKeyType: string;
  onChangeText: (text: string) => void;
  onBlur: () => void;
  onSubmit?: (text: string) => void;
  ref: (field: { focus: () => void } | null) => void;
};
const seen = vi.hoisted(() => ({
  fields: [] as Props[],
  focused: [] as number[],
}));
vi.mock("expo-router", () => ({ usePreventRemove: () => {} }));
vi.mock("@/ui/system/ConfirmDialog", () => ({ DiscardDialog: () => null }));
vi.mock("@/ui/system/TextField", () => ({
  TextField: (p: Props) => {
    seen.fields.push(p);
    return null;
  },
}));

const { WordFields, useWordEntry } = await import("./WordFields");
type Entry = ReturnType<typeof useWordEntry>;
let entry: Entry;

function Form() {
  entry = useWordEntry();
  return createElement(WordFields, { entry });
}
const field = (n: number): Props => {
  const found = seen.fields[seen.fields.length - 12 + n - 1];
  if (!found) throw new Error(`no field ${n}`);
  return found;
};
async function form() {
  const root = await mount(createElement(Form));
  for (let n = 1; n <= 12; n++) {
    field(n).ref({ focus: () => seen.focused.push(n) });
  }
  return root;
}

beforeEach(() => {
  seen.fields = [];
  seen.focused = [];
});

describe("the 12 word fields", () => {
  it("several words pasted fill the fields from there on, the next blank one focused (SY-46)", async () => {
    const root = await form();
    await live(() => field(1).onChangeText("abri"));
    await live(() => field(2).onChangeText("2. ecole\n3. abei\n4. zzzzz"));
    expect(entry.typed.slice(0, 5)).toEqual([
      "abri",
      "école",
      "abeille",
      "zzzzz",
      "",
    ]);
    expect(seen.focused).toEqual([5]);
    await root.unmount();
  });

  it("a paste over a field that holds a word replaces it: no word lost or shifted (SY-46)", async () => {
    const root = await form();
    const four = ["abeille", "zeste", "école", "abandon"];
    for (const held of ["abeille", "a", "abandon"]) {
      await live(() => field(1).onChangeText(held));
      await live(() => field(1).onChangeText("abeille zeste école abandon"));
      expect(entry.typed.slice(0, 5)).toEqual([...four, ""]);
    }
    await root.unmount();
  });

  it("typed letters, a space and one word pasted stay in their field", async () => {
    const root = await form();
    await live(() => field(1).onChangeText("abri"));
    await live(() => field(1).onChangeText("abri "));
    await live(() => field(1).onChangeText("abri zinc"));
    expect(field(1).value).toBe("abri zinc");
    expect(field(2).value).toBe("");
    expect(seen.focused).toEqual([]);
    await root.unmount();
  });

  it("a word is completed as its field is left (SY-48)", async () => {
    const root = await form();
    await live(() => field(3).onChangeText("abei"));
    expect(field(3).value).toBe("abei");
    await live(() => field(3).onBlur());
    expect(field(3).value).toBe("abeille");
    await root.unmount();
  });

  it("Suivant focuses the next field; the last says Terminé (SY-49, B2)", async () => {
    const root = await form();
    expect(field(4).returnKeyType).toBe("next");
    await live(() => field(4).onSubmit?.(""));
    expect(seen.focused).toEqual([5]);
    expect(field(12).returnKeyType).toBe("done");
    expect(field(12).onSubmit).toBeUndefined();
    await root.unmount();
  });

  it("checked: each field says what is wrong, the first takes the focus (SY-47, SY-50, B3)", async () => {
    const root = await form();
    await live(() => field(1).onChangeText("abri"));
    await live(() => field(3).onChangeText("zzzzz"));
    let words: string[] | null = [];
    await live(() => {
      words = entry.check();
    });
    expect(words).toBeNull();
    expect(field(1).errorText).toBeNull();
    expect(field(2).errorText).toBe("Les 4 premières lettres suffisent.");
    expect(field(3).errorText).toBe(notInList("zzzzz"));
    expect(seen.focused).toEqual([2]);
    // Put right and left: its error goes.
    await live(() => field(3).onChangeText("ecole"));
    await live(() => field(3).onBlur());
    expect(field(3).errorText).toBeNull();
    await root.unmount();
  });

  it("12 words of the list: checked, whole", async () => {
    const root = await form();
    await live(() =>
      field(1).onChangeText(Array.from({ length: 12 }, () => "ecol").join(" ")),
    );
    // Every field filled: the last one is focused.
    expect(seen.focused).toEqual([12]);
    let words: string[] | null = null;
    await live(() => {
      words = entry.check();
    });
    expect(words).toEqual(Array.from({ length: 12 }, () => "école"));
    await root.unmount();
  });
});
