// Test only: a live React root for component tests that need state to last
// across renders (a typed amount, an open sheet, a sync landing meanwhile).
// `@/test/native-host` renders once on the server renderer, which can't
// re-render; here React DOM's client renderer runs on a bare container.
// The native-host's View, Text and Pressable render no tags (only their
// children), so the only nodes React creates are text nodes: the fake
// document below covers exactly what that needs. Imported by *.test.tsx
// files only (Y11: Add and Home's move sheet under a sync).
import type { ReactNode } from "react";

class FakeNode {
  childNodes: FakeNode[] = [];
  parentNode: FakeNode | null = null;
  nodeValue: string | null = null;
  nodeName = "#text";
  tagName = "";
  namespaceURI = "http://www.w3.org/1999/xhtml";
  constructor(
    readonly nodeType: number,
    readonly ownerDocument: unknown,
  ) {}
  appendChild(child: FakeNode) {
    return this.insertBefore(child, null);
  }
  insertBefore(child: FakeNode, before: FakeNode | null) {
    child.parentNode?.removeChild(child);
    child.parentNode = this;
    const at = before ? this.childNodes.indexOf(before) : -1;
    if (at < 0) this.childNodes.push(child);
    else this.childNodes.splice(at, 0, child);
    return child;
  }
  removeChild(child: FakeNode) {
    const at = this.childNodes.indexOf(child);
    if (at >= 0) this.childNodes.splice(at, 1);
    child.parentNode = null;
    return child;
  }
  addEventListener() {}
  removeEventListener() {}
  get firstChild() {
    return this.childNodes[0] ?? null;
  }
  get nextSibling(): FakeNode | null {
    const p = this.parentNode;
    return p ? (p.childNodes[p.childNodes.indexOf(this) + 1] ?? null) : null;
  }
  get textContent(): string {
    return this.nodeType === 3
      ? (this.nodeValue ?? "")
      : this.childNodes.map((c) => c.textContent).join("");
  }
  set textContent(text: string) {
    for (const c of [...this.childNodes]) this.removeChild(c);
    if (text) this.appendChild(fakeDocument.createTextNode(text));
  }
}

const fakeDocument = {
  nodeType: 9,
  activeElement: null,
  defaultView: { HTMLIFrameElement: class {} },
  addEventListener() {},
  removeEventListener() {},
  createTextNode(text: string) {
    const node = new FakeNode(3, fakeDocument);
    node.nodeValue = text;
    return node;
  },
};

const g = globalThis as Record<string, unknown>;
g.window ??= fakeDocument.defaultView;
g.document ??= fakeDocument;
g.IS_REACT_ACT_ENVIRONMENT = true;

export type Live = {
  /** Renders `element` again in the same root (same position: state kept). */
  rerender(element: ReactNode): Promise<void>;
  unmount(): Promise<void>;
};

/** Mounts `element` in a live root; every call is wrapped in `act`. */
export async function mount(element: ReactNode): Promise<Live> {
  const { act } = await import("react");
  const { createRoot } = await import("react-dom/client");
  const container = new FakeNode(1, fakeDocument);
  container.nodeName = "DIV";
  container.tagName = "DIV";
  const root = createRoot(container as unknown as Element);
  await act(async () => root.render(element));
  return {
    rerender: (next) => act(async () => root.render(next)),
    unmount: () => act(async () => root.unmount()),
  };
}

/** Runs `fn` (a press, a typed key, a store change) inside `act`. */
export async function live(fn: () => unknown): Promise<void> {
  const { act } = await import("react");
  await act(async () => {
    await fn();
  });
}
