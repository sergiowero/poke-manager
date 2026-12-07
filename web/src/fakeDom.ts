/**
 * A just-enough DOM to mount a React tree and press its buttons in bun tests (the web package has no DOM library).
 * Elements record attributes, children and listeners; `click` runs React's own root listener on the element.
 */
type Listener = (event: unknown) => void;

export class FakeNode {
  parentNode: FakeNode | null = null;
  childNodes: FakeNode[] = [];
  listeners = new Map<string, Listener[]>();
  attributes: Record<string, string> = {};
  style: Record<string, string> = {};
  textContent = "";
  nodeType = 1;
  focused = false;
  readonly ownerDocument = fakeDocument;
  constructor(readonly nodeName: string) {}
  get tagName() { return this.nodeName.toUpperCase(); }
  /** React's change plugin reads `type` to tell a checkbox (which reports changes on click) from a text input. */
  get type() { return this.attributes.type ?? "text"; }
  get firstChild() { return this.childNodes[0] ?? null; }
  /** What a <select> reads to mark its chosen <option>. */
  get options(): FakeNode[] { return this.querySelectorAll("option"); }
  get nextSibling(): FakeNode | null { return this.parentNode?.childNodes[this.parentNode.childNodes.indexOf(this) + 1] ?? null; }
  appendChild(child: FakeNode) { return this.insertBefore(child, null); }
  insertBefore(child: FakeNode, before: FakeNode | null) {
    child.parentNode?.removeChild(child);
    const at = before ? this.childNodes.indexOf(before) : this.childNodes.length;
    this.childNodes.splice(at < 0 ? this.childNodes.length : at, 0, child);
    child.parentNode = this;
    return child;
  }
  removeChild(child: FakeNode) {
    this.childNodes.splice(this.childNodes.indexOf(child), 1);
    child.parentNode = null;
    return child;
  }
  setAttribute(name: string, value: string) { this.attributes[name] = String(value); }
  removeAttribute(name: string) { delete this.attributes[name]; }
  getAttribute(name: string) { return this.attributes[name] ?? null; }
  addEventListener(type: string, listener: Listener) { this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]); }
  removeEventListener(type: string, listener: Listener) { this.listeners.set(type, (this.listeners.get(type) ?? []).filter((l) => l !== listener)); }
  focus() { this.focused = true; }
  scrollIntoView() {}
  contains(node: FakeNode | null): boolean { return node === this || this.childNodes.some((c) => c.contains(node)); }
  querySelector(selector: string): FakeNode | null { return this.querySelectorAll(selector)[0] ?? null; }
  querySelectorAll(selector: string): FakeNode[] {
    return this.childNodes.flatMap((c) => [...(c.matches(selector) ? [c] : []), ...c.querySelectorAll(selector)]);
  }
  /** Tag name, `.class` or `tag.class`: all the tests need. */
  matches(selector: string) {
    const [tag, ...classes] = selector.split(".");
    const own = (this.attributes.class ?? "").split(" ");
    return (!tag || this.nodeName === tag) && classes.every((c) => own.includes(c));
  }
  /** The text of the subtree. */
  get text(): string { return this.childNodes.length === 0 ? this.textContent : this.childNodes.map((c) => c.text).join(""); }
}

export class FakeText extends FakeNode {
  nodeType = 3;
  constructor(text: string) { super("#text"); this.textContent = text; }
  get nodeValue() { return this.textContent; }
  set nodeValue(value: string) { this.textContent = value; }
}

const fakeDocument = {
  nodeType: 9,
  body: null as FakeNode | null,
  createElement: (name: string) => new FakeNode(name),
  createElementNS: (_ns: string, name: string) => new FakeNode(name),
  createTextNode: (text: string) => new FakeText(text),
  addEventListener() {},
  removeEventListener() {},
  get activeElement(): FakeNode | null { return fakeDocument.body; },
};
fakeDocument.body = new FakeNode("body");

/** Makes `window` and `document` exist for React DOM; call the returned function to take them away again. */
export function installFakeDom() {
  const g = globalThis as Record<string, unknown>;
  const before = { window: g.window, document: g.document, act: g.IS_REACT_ACT_ENVIRONMENT };
  g.window = {
    HTMLIFrameElement: class {}, document: fakeDocument, addEventListener() {}, removeEventListener() {},
    /** The vertical offset of the page; `scrollTo` moves it. */
    scrollY: 0,
    scrollTo(this: { scrollY: number }, _x: number, y: number) { this.scrollY = y; },
  };
  g.document = fakeDocument;
  g.IS_REACT_ACT_ENVIRONMENT = true;
  return () => {
    g.window = before.window;
    g.document = before.document;
    g.IS_REACT_ACT_ENVIRONMENT = before.act;
  };
}

export const fakeContainer = () => new FakeNode("div");

/** Presses a button: runs the click listener React registered on the root, aimed at that button. */
export function click(container: FakeNode, button: FakeNode) {
  const event = {
    type: "click", target: button, currentTarget: container, bubbles: true, cancelable: true, defaultPrevented: false,
    timeStamp: 0, isTrusted: true, eventPhase: 3, button: 0, detail: 1,
    preventDefault() { this.defaultPrevented = true; }, stopPropagation() {}, composedPath: () => [button],
  };
  for (const listener of container.listeners.get("click") ?? []) listener(event);
}

/**
 * The handlers React attached to an element. Typing and key presses go through them directly: React's own input and key
 * plugins need a focus model (and `oninput` support) that this fake document does not have.
 */
const handlersOf = (node: FakeNode) => {
  const key = Object.keys(node).find((k) => k.startsWith("__reactProps$"));
  return (key ? (node as unknown as Record<string, Record<string, (event: unknown) => void>>)[key] : {});
};

/** Types into a text input: runs its onChange with the new value. */
export function typeInto(input: FakeNode, value: string) {
  (input as FakeNode & { value: string }).value = value;
  handlersOf(input).onChange?.({ target: input, currentTarget: input });
}

/** Presses a key with the focus on `target`: runs its onKeyDown and those of its ancestors, as a browser bubbles it. */
export function pressKey(target: FakeNode, key: string) {
  for (let node: FakeNode | null = target; node; node = node.parentNode) {
    handlersOf(node).onKeyDown?.({ key, target, currentTarget: node, preventDefault() {}, stopPropagation() {} });
  }
}

/**
 * Drops a dragged payload (mime type → data) on `target`: runs its onDragOver and then its onDrop, as a browser does.
 * Like a browser, it only drops when the dragover was prevented (the target accepts the drop); returns whether it did.
 */
export function dropOn(target: FakeNode, data: Record<string, string>, altKey = false) {
  const dataTransfer = { types: Object.keys(data), getData: (type: string) => data[type] ?? "" };
  let accepted = false;
  const event = { target, currentTarget: target, dataTransfer, altKey, preventDefault() { accepted = true; }, stopPropagation() {} };
  handlersOf(target).onDragOver?.(event);
  if (!accepted) return false;
  handlersOf(target).onDrop?.(event);
  return true;
}

/** Picks a file in a file input: runs its onChange with the files a browser would report. */
export function chooseFile(input: FakeNode, file: File | null) {
  handlersOf(input).onChange?.({ target: { files: file ? [file] : [] }, currentTarget: input });
}

/** Makes an image fail to load: runs its onError, as a browser does on a 404. */
export function failToLoad(image: FakeNode) {
  handlersOf(image).onError?.({ target: image, currentTarget: image });
}
