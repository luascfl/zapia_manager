import fs from 'node:fs';
import vm from 'node:vm';

const DEFAULT_USERSCRIPT_URL = new URL('../../zapia-manager.user.js', import.meta.url);
let cachedUserscriptSource = null;

export function getUserscriptSource() {
  if (cachedUserscriptSource === null) {
    cachedUserscriptSource = fs.readFileSync(DEFAULT_USERSCRIPT_URL, 'utf8');
  }
  return cachedUserscriptSource;
}

export class MockClassList {
  constructor({ onWrite = null } = {}) {
    this._set = new Set();
    this._onWrite = onWrite;
  }

  _sync(str) {
    this._set = new Set(String(str ?? '').split(/\s+/).filter(Boolean));
  }

  add(...names) {
    this._onWrite?.();
    for (const name of names) {
      if (name) this._set.add(name);
    }
  }

  remove(...names) {
    this._onWrite?.();
    for (const name of names) {
      this._set.delete(name);
    }
  }

  toggle(name, force) {
    this._onWrite?.();
    const next = force === undefined ? !this._set.has(name) : Boolean(force);
    if (next) this._set.add(name);
    else this._set.delete(name);
    return next;
  }

  contains(name) {
    return this._set.has(name);
  }

  toString() {
    return [...this._set].join(' ');
  }
}

export class MockNode {
  constructor(nodeType, { ownerDocument = null, hooks = null, alwaysConnected = false, trackConnectedFlag = false } = {}) {
    this.nodeType = nodeType;
    this.parentNode = null;
    this.childNodes = [];
    this.ownerDocument = ownerDocument;
    this._hooks = hooks;
    this._alwaysConnected = alwaysConnected;
    this._trackConnectedFlag = trackConnectedFlag;
    this._connectedFlag = true;
  }

  get parentElement() {
    return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
  }

  set parentElement(value) {
    this.parentNode = value ?? null;
  }

  get isConnected() {
    if (this._alwaysConnected) return true;
    if (this._trackConnectedFlag || !this.ownerDocument) return this._connectedFlag;
    let cur = this;
    while (cur) {
      if (
        cur === this.ownerDocument.body
        || (this.ownerDocument.documentElement && cur === this.ownerDocument.documentElement)
        || (this.ownerDocument.head && cur === this.ownerDocument.head)
      ) {
        return true;
      }
      cur = cur.parentNode;
    }
    return false;
  }

  set isConnected(value) {
    this._connectedFlag = Boolean(value);
  }

  get firstChild() {
    return this.childNodes[0] ?? null;
  }

  get nextSibling() {
    if (!this.parentNode) return null;
    const idx = this.parentNode.childNodes.indexOf(this);
    return idx >= 0 ? (this.parentNode.childNodes[idx + 1] ?? null) : null;
  }

  get previousSibling() {
    if (!this.parentNode) return null;
    const idx = this.parentNode.childNodes.indexOf(this);
    return idx > 0 ? (this.parentNode.childNodes[idx - 1] ?? null) : null;
  }

  get nextElementSibling() {
    if (!this.parentNode) return null;
    const siblings = this.parentNode.childNodes;
    const idx = siblings.indexOf(this);
    if (idx < 0) return null;
    for (let i = idx + 1; i < siblings.length; i += 1) {
      if (siblings[i]?.nodeType === 1) return siblings[i];
    }
    return null;
  }

  get previousElementSibling() {
    if (!this.parentNode) return null;
    const siblings = this.parentNode.childNodes;
    const idx = siblings.indexOf(this);
    if (idx <= 0) return null;
    for (let i = idx - 1; i >= 0; i -= 1) {
      if (siblings[i]?.nodeType === 1) return siblings[i];
    }
    return null;
  }

  remove() {
    this._hooks?.onWrite?.();
    if (!this.parentNode) {
      this._connectedFlag = false;
      return;
    }
    const idx = this.parentNode.childNodes.indexOf(this);
    if (idx >= 0) {
      this.parentNode.childNodes.splice(idx, 1);
      if (this.ownerDocument && this.ownerDocument.body && this.nodeType === 1) {
        const active = this.ownerDocument.activeElement;
        if (active === this || (typeof this.contains === 'function' && this.contains(active))) {
          this.ownerDocument.activeElement = this.ownerDocument.body;
        }
      }
      this.parentNode = null;
      this._connectedFlag = false;
      if (this.nodeType === 1) this._hooks?.onRemoveElement?.(this);
      return;
    }
    this.parentNode = null;
    this._connectedFlag = false;
  }
}

export class MockText extends MockNode {
  constructor(text, options = {}) {
    super(3, options);
    this.nodeValue = String(text);
  }

  get textContent() {
    return this.nodeValue;
  }

  set textContent(value) {
    this.nodeValue = String(value);
  }
}

function splitTopLevel(str, delimiter) {
  const parts = [];
  let current = '';
  let bracketDepth = 0;
  let parenDepth = 0;
  let quote = null;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (quote) {
      current += ch;
      if (ch === quote && str[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === '\'') {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '[') bracketDepth += 1;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);
    else if (ch === '(') parenDepth += 1;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);

    if (ch === delimiter && bracketDepth === 0 && parenDepth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  parts.push(current);
  return parts;
}

function parseCombinatorSequence(selector) {
  const tokens = [];
  let current = '';
  let bracketDepth = 0;
  let parenDepth = 0;
  let quote = null;
  let pendingCombinator = null;

  const flushSimple = () => {
    const trimmed = current.trim();
    if (trimmed) {
      if (tokens.length > 0) {
        tokens.push({ type: 'combinator', value: pendingCombinator ?? ' ' });
      }
      tokens.push({ type: 'simple', value: trimmed });
      pendingCombinator = null;
    }
    current = '';
  };

  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i];
    if (quote) {
      current += ch;
      if (ch === quote && selector[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === '\'') {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '[') {
      bracketDepth += 1;
      current += ch;
      continue;
    }
    if (ch === ']') {
      bracketDepth = Math.max(0, bracketDepth - 1);
      current += ch;
      continue;
    }
    if (ch === '(') {
      parenDepth += 1;
      current += ch;
      continue;
    }
    if (ch === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
      current += ch;
      continue;
    }
    if (bracketDepth === 0 && parenDepth === 0) {
      if (ch === '>') {
        flushSimple();
        pendingCombinator = '>';
        continue;
      }
      if (/\s/.test(ch)) {
        if (current.trim()) {
          flushSimple();
          pendingCombinator = pendingCombinator ?? ' ';
        }
        continue;
      }
    }
    current += ch;
  }
  flushSimple();
  return tokens;
}

function matchesSimple(el, sel, scopeRoot = null) {
  sel = sel.trim();
  if (!sel) return false;
  if (sel.includes(':not(')) {
    const [base, ...nots] = sel.split(':not(');
    if (base && !matchesSimple(el, base, scopeRoot)) return false;
    for (const n of nots) {
      if (matchesSimple(el, n.replace(/\)$/, ''), scopeRoot)) return false;
    }
    return true;
  }
  if (sel.includes(':scope')) {
    const expectedScope = scopeRoot ?? el;
    if (el !== expectedScope) return false;
    const rest = sel.replace(/:scope/g, '').trim();
    if (!rest) return true;
    sel = rest;
  }
  const tokens = sel.match(/(#[a-zA-Z0-9_-]+|\.[a-zA-Z0-9_-]+|\[[^\]]+\]|[a-zA-Z0-9_-]+)/g) ?? [];
  if (!tokens.length) return false;
  for (const tok of tokens) {
    if (tok.startsWith('.')) {
      if (!el.classList?.contains(tok.slice(1))) return false;
    } else if (tok.startsWith('#')) {
      const id = tok.slice(1);
      if (el.id !== id && el.getAttribute?.('id') !== id) return false;
    } else if (tok.startsWith('[')) {
      const m = tok.match(/^\[([^=\]]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]$/);
      if (!m) return false;
      const attr = m[1].trim();
      const val = m[2] ?? m[3] ?? m[4];
      const actual = el.getAttribute?.(attr);
      if (actual === null || actual === undefined) return false;
      if (val !== undefined && actual !== val) return false;
    } else if (el.tagName !== tok.toUpperCase()) {
      return false;
    }
  }
  return true;
}

export function matchesSelector(el, selector, scopeRoot = null) {
  if (!el || el.nodeType !== 1 || !selector) return false;
  const parentForMatch = (node) => node.parentElement ?? (scopeRoot && node.parentNode === scopeRoot ? scopeRoot : null);
  return splitTopLevel(String(selector), ',').some((rawPart) => {
    const tokens = parseCombinatorSequence(rawPart.trim());
    if (!tokens.length) return false;
    let idx = tokens.length - 1;
    if (tokens[idx].type !== 'simple' || !matchesSimple(el, tokens[idx].value, scopeRoot)) {
      return false;
    }
    let cur = parentForMatch(el);
    idx -= 1;
    while (idx >= 1) {
      const combinator = tokens[idx].value;
      const targetSimple = tokens[idx - 1].value;
      if (combinator === '>') {
        if (!cur || !matchesSimple(cur, targetSimple, scopeRoot)) return false;
        cur = parentForMatch(cur);
      } else {
        while (cur && !matchesSimple(cur, targetSimple, scopeRoot)) {
          cur = parentForMatch(cur);
        }
        if (!cur) return false;
        cur = parentForMatch(cur);
      }
      idx -= 2;
    }
    return true;
  });
}

export function closest(el, selector) {
  let cur = el;
  while (cur && cur.nodeType === 1) {
    if (typeof cur.matches === 'function' ? cur.matches(selector) : matchesSelector(cur, selector)) {
      return cur;
    }
    cur = cur.parentElement;
  }
  return null;
}

export function querySelectorAll(root, selector) {
  const results = [];
  const walk = (node) => {
    for (const child of node.childNodes ?? []) {
      if (child && child.nodeType === 1) {
        if (typeof child.matches === 'function' ? child.matches(selector, root) : matchesSelector(child, selector, root)) {
          results.push(child);
        }
        walk(child);
      }
    }
  };
  walk(root);
  return results;
}

export function querySelector(root, selector) {
  return querySelectorAll(root, selector)[0] ?? null;
}

function toDataAttr(prop) {
  return `data-${String(prop).replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`;
}

function fromDataAttr(attr) {
  return attr.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

function createStyleObject({ onWrite = null, trackWrites = false } = {}) {
  const base = {
    setProperty(prop, val) {
      onWrite?.();
      this[prop] = val;
    },
    removeProperty(prop) {
      onWrite?.();
      delete this[prop];
    },
  };
  if (!trackWrites) return base;
  return new Proxy(base, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return '';
    },
    set(target, prop, value) {
      onWrite?.();
      target[prop] = value;
      return true;
    },
  });
}

export class MockElement extends MockNode {
  constructor(tagName, options = {}) {
    const {
      attrs = {},
      textContent,
      text,
      rect = null,
      parent = null,
      ownerDocument = null,
      hooks = null,
      defaultRect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 },
      alwaysConnected = false,
      trackConnectedFlag = false,
      trackStyleWrites = false,
      disableQueries = false,
      bubbleToDocument = false,
      copyRect = false,
      initSelection = false,
    } = options;

    super(1, { ownerDocument, hooks, alwaysConnected, trackConnectedFlag });
    this.tagName = String(tagName).toUpperCase();
    this.attributes = new Map();
    this.attrs = this.attributes;
    this._rect = rect ?? { ...defaultRect };
    this._copyRect = copyRect;
    this._disableQueries = disableQueries;
    this._bubbleToDocument = bubbleToDocument;
    this._textContent = textContent !== undefined ? String(textContent) : (text !== undefined ? String(text) : '');
    this.parentNode = parent;
    this.classList = new MockClassList({ onWrite: hooks?.onWrite ?? null });
    this.style = createStyleObject({ onWrite: hooks?.onWrite ?? null, trackWrites: trackStyleWrites });
    this._listeners = new Map();
    this.listeners = this._listeners;
    this.value = '';
    this.checked = false;
    this._disabled = false;
    this._hidden = false;
    this.type = '';
    this.title = '';
    this.id = '';
    this.tabIndex = 0;
    this.open = false;
    this.scrollTop = 0;
    if (initSelection) {
      this.selectionStart = 0;
      this.selectionEnd = 0;
    }
    this.focused = false;
    this.focusCount = 0;
    this.focusCalls = [];
    this.selectionCalls = [];

    this.dataset = new Proxy({}, {
      get: (_, prop) => {
        if (typeof prop === 'symbol') return undefined;
        return this.attributes.get(toDataAttr(prop));
      },
      set: (_, prop, value) => {
        this.attributes.set(toDataAttr(prop), String(value));
        return true;
      },
      deleteProperty: (_, prop) => {
        this.attributes.delete(toDataAttr(prop));
        return true;
      },
      has: (_, prop) => {
        if (typeof prop === 'symbol') return false;
        return this.attributes.has(toDataAttr(prop));
      },
      ownKeys: () => [...this.attributes.keys()]
        .filter((k) => k.startsWith('data-'))
        .map(fromDataAttr),
      getOwnPropertyDescriptor: (_, prop) => {
        if (typeof prop === 'symbol') return undefined;
        const key = toDataAttr(prop);
        if (!this.attributes.has(key)) return undefined;
        return { configurable: true, enumerable: true, value: this.attributes.get(key) };
      },
    });

    for (const [k, v] of Object.entries(attrs)) {
      this.setAttribute(k, v);
    }
  }

  get className() {
    return this.classList.toString();
  }

  set className(value) {
    this._hooks?.onWrite?.();
    this.classList._sync(value);
  }

  get children() {
    return this.childNodes.filter((n) => n && n.nodeType === 1);
  }

  get textContent() {
    this._hooks?.onTextContentRead?.(this);
    if (!this.childNodes.length) return this._textContent;
    return this.childNodes.map((n) => n.textContent).join('');
  }

  set textContent(value) {
    for (const child of this.childNodes) {
      if (child && typeof child === 'object') {
        child.parentNode = null;
        if (child.nodeType === 1) this._hooks?.onRemoveElement?.(child);
      }
    }
    this.childNodes = [];
    this._textContent = String(value ?? '');
  }

  get disabled() {
    return this._disabled;
  }

  set disabled(value) {
    const next = Boolean(value);
    this._disabled = next;
    if (next && this.ownerDocument && this.ownerDocument.activeElement === this) {
      this.focused = false;
      this.ownerDocument.activeElement = this.ownerDocument.body ?? null;
    }
  }

  get hidden() {
    return this._hidden;
  }

  set hidden(value) {
    const next = Boolean(value);
    this._hidden = next;
    if (next) {
      this.attributes.set('hidden', '');
    } else {
      this.attributes.delete('hidden');
    }
    if (
      next
      && this.ownerDocument
      && this.ownerDocument.activeElement
      && this.contains(this.ownerDocument.activeElement)
    ) {
      this.ownerDocument.activeElement.focused = false;
      this.ownerDocument.activeElement = this.ownerDocument.body ?? null;
    }
  }

  setAttribute(name, value) {
    const str = String(value);
    this.attributes.set(name, str);
    if (name === 'id') this.id = str;
    if (name === 'class') this.classList._sync(str);
    if (name === 'title') this.title = str;
    if (name === 'open') this.open = true;
    if (name === 'hidden') this.hidden = true;
  }

  getAttribute(name) {
    if (name === 'id' && this.id) return this.id;
    if (name === 'class') return this.className || null;
    if (name === 'type' && this.type) return this.type;
    if (name === 'open' && this.open && !this.attributes.has('open')) return '';
    return this.attributes.has(name) ? this.attributes.get(name) : null;
  }

  removeAttribute(name) {
    this.attributes.delete(name);
    if (name === 'id') this.id = '';
    if (name === 'class') this.classList._sync('');
    if (name === 'title') this.title = '';
    if (name === 'open') this.open = false;
    if (name === 'hidden') this._hidden = false;
  }

  hasAttribute(name) {
    return this.getAttribute(name) !== null;
  }

  showModal() {
    this.open = true;
    this.attributes.set('open', '');
  }

  close() {
    this.open = false;
    this.attributes.delete('open');
    this.dispatchEvent({ type: 'close' });
  }

  append(...nodes) {
    this._hooks?.onWrite?.();
    for (const node of nodes) {
      if (node === null || node === undefined) continue;
      const child = typeof node === 'string'
        ? new MockText(node, {
          ownerDocument: this.ownerDocument,
          hooks: this._hooks,
          alwaysConnected: this._alwaysConnected,
          trackConnectedFlag: this._trackConnectedFlag,
        })
        : node;
      if (!child || typeof child !== 'object') continue;
      if (child.nodeType === 11) {
        const moved = [...child.childNodes];
        child.childNodes = [];
        for (const fragChild of moved) {
          fragChild.parentNode = this;
          if (this._trackConnectedFlag) fragChild._connectedFlag = this.isConnected;
          this.childNodes.push(fragChild);
        }
        continue;
      }
      if (child.parentNode && typeof child.remove === 'function') {
        child.remove();
      }
      child.parentNode = this;
      if (this._trackConnectedFlag) child._connectedFlag = this.isConnected;
      this.childNodes.push(child);
    }
  }

  appendChild(node) {
    this.append(node);
    return node;
  }

  insertBefore(node, ref) {
    this._hooks?.onWrite?.();
    this._hooks?.onInsertBefore?.(this);
    if (!node || typeof node !== 'object') return node;
    if (node.nodeType === 11) {
      const moved = [...node.childNodes];
      node.childNodes = [];
      const insertIdx = ref ? this.childNodes.indexOf(ref) : -1;
      for (let i = 0; i < moved.length; i += 1) {
        const fragChild = moved[i];
        fragChild.parentNode = this;
        if (this._trackConnectedFlag) fragChild._connectedFlag = this.isConnected;
        if (insertIdx < 0) this.childNodes.push(fragChild);
        else this.childNodes.splice(insertIdx + i, 0, fragChild);
      }
      return node;
    }
    if (node.parentNode) {
      const oldIdx = node.parentNode.childNodes.indexOf(node);
      if (oldIdx >= 0) node.parentNode.childNodes.splice(oldIdx, 1);
    }
    node.parentNode = this;
    if (this._trackConnectedFlag) node._connectedFlag = this.isConnected;
    if (!ref) {
      this.childNodes.push(node);
      return node;
    }
    const idx = this.childNodes.indexOf(ref);
    if (idx < 0) this.childNodes.push(node);
    else this.childNodes.splice(idx, 0, node);
    return node;
  }

  replaceChildren(...nodes) {
    this._hooks?.onWrite?.();
    this._hooks?.onReplaceChildren?.(this);
    for (const child of this.childNodes) {
      if (child && typeof child === 'object') {
        child.parentNode = null;
        if (child.nodeType === 1) this._hooks?.onRemoveElement?.(child);
      }
    }
    this.childNodes = [];
    this._textContent = '';
    this.append(...nodes);
  }

  contains(other) {
    this._hooks?.onContains?.(this, other);
    let cur = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentNode;
    }
    return false;
  }

  matches(selector, scopeRoot = null) {
    return matchesSelector(this, selector, scopeRoot);
  }

  closest(selector) {
    return closest(this, selector);
  }

  querySelectorAll(selector) {
    this._hooks?.onQuerySelectorAll?.(selector, this);
    if (this._disableQueries) return [];
    return querySelectorAll(this, selector);
  }

  querySelector(selector) {
    this._hooks?.onQuerySelector?.(selector, this);
    if (this._disableQueries) return null;
    return this.querySelectorAll(selector)[0] ?? null;
  }

  findAll(predicate, results = []) {
    for (const child of this.children) {
      if (predicate(child)) results.push(child);
      child.findAll(predicate, results);
    }
    return results;
  }

  addEventListener(type, listener, opts = {}) {
    this._hooks?.onAddEventListener?.(type, listener, opts, this);
    if (!this._listeners.has(type)) this._listeners.set(type, []);
    const capture = typeof opts === 'boolean' ? opts : Boolean(opts?.capture);
    const once = typeof opts === 'object' && opts !== null ? Boolean(opts.once) : false;
    const entry = { fn: listener, listener, capture, once, opts };
    this._listeners.get(type).push(entry);
    if (opts && typeof opts === 'object' && opts.signal) {
      opts.signal.addEventListener('abort', () => {
        const list = this._listeners.get(type);
        if (!list) return;
        const idx = list.indexOf(entry);
        if (idx >= 0) list.splice(idx, 1);
      }, { once: true });
    }
  }

  removeEventListener(type, listener, opts = {}) {
    const list = this._listeners.get(type);
    if (!list) return;
    const capture = typeof opts === 'boolean' ? opts : Boolean(opts?.capture);
    this._listeners.set(
      type,
      list.filter((entry) => !(entry.fn === listener && entry.capture === capture)),
    );
  }

  dispatch(type, event = {}) {
    return this.dispatchEvent({ type, ...event });
  }

  dispatchEvent(event) {
    event.target = event.target ?? this;
    event.preventDefault = event.preventDefault ?? (() => { event.defaultPrevented = true; });
    event.stopPropagation = event.stopPropagation ?? (() => {
      event._stopped = true;
      event.propagationStopped = true;
    });
    event.stopImmediatePropagation = event.stopImmediatePropagation ?? (() => {
      event._stopped = true;
      event.propagationStopped = true;
      event._immediateStopped = true;
    });

    const path = [];
    let cur = this;
    while (cur) {
      path.push(cur);
      cur = cur.parentNode;
    }

    const invokeList = (node, wantCapture) => {
      const list = [...(node._listeners?.get(event.type) ?? [])];
      for (const item of list) {
        if (Boolean(item.capture) !== wantCapture) continue;
        if (item.once) {
          const curList = node._listeners?.get(event.type);
          const idx = curList ? curList.indexOf(item) : -1;
          if (idx >= 0) curList.splice(idx, 1);
        }
        item.fn.call(node, event);
        if (event._immediateStopped) break;
      }
    };

    for (let i = path.length - 1; i >= 0 && !event._stopped && !event.propagationStopped; i -= 1) {
      invokeList(path[i], true);
    }
    for (let i = 0; i < path.length && !event._stopped && !event.propagationStopped; i += 1) {
      invokeList(path[i], false);
      if (event.bubbles === false) break;
    }

    if (
      this._bubbleToDocument
      && !event._stopped
      && !event.propagationStopped
      && event.bubbles !== false
      && this.ownerDocument
      && path[path.length - 1] === this.ownerDocument.body
    ) {
      this.ownerDocument.dispatchEvent?.(event);
    }
    return !event.defaultPrevented;
  }

  focus(options) {
    if (this.disabled || this.hidden || this.closest?.('[hidden]')) return;
    this._hooks?.onFocus?.(this, options);
    this.focused = true;
    this.focusCount += 1;
    this.focusCalls.push(options ?? null);
    if (this.ownerDocument) {
      this.ownerDocument.activeElement = this;
    }
  }

  click() {
    if (this.disabled) return;
    this.dispatchEvent({ type: 'click' });
  }

  select() {}

  setSelectionRange(start, end, direction = 'none') {
    this._hooks?.onSetSelectionRange?.(this, start, end, direction);
    this.selectionStart = start;
    this.selectionEnd = end;
    this.selectionDirection = direction;
    this.selectionCalls.push([start, end, direction]);
  }

  getBoundingClientRect() {
    this._hooks?.onRect?.(this);
    this._hooks?.onRead?.();
    return this._copyRect ? { ...this._rect } : this._rect;
  }

  getClientRects() {
    this._hooks?.onClientRects?.(this);
    this._hooks?.onRead?.();
    if (this._rect.width > 0 && this._rect.height > 0) {
      return [this._copyRect ? { ...this._rect } : this._rect];
    }
    return [];
  }
}

export function createMockStorage(initialEntries = null) {
  const map = initialEntries instanceof Map
    ? initialEntries
    : new Map(initialEntries ? Object.entries(initialEntries) : []);
  return {
    _map: map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
    clear: () => { map.clear(); },
  };
}

export class MockMutationObserver {
  constructor(cb, registry = null) {
    this.cb = cb;
    this.connected = false;
    this.disconnected = false;
    this.target = null;
    this.options = null;
    if (Array.isArray(registry)) registry.push(this);
  }

  observe(target, options) {
    this.target = target;
    this.options = options;
    this.connected = true;
    this.disconnected = false;
  }

  disconnect() {
    this.connected = false;
    this.disconnected = true;
  }
}

export function createMutationObserverClass(observers = []) {
  return class BoundMockMutationObserver extends MockMutationObserver {
    constructor(cb) {
      super(cb, observers);
    }
  };
}

export function createEventTarget() {
  const listeners = [];
  const listenersByType = new Map();
  const rawListenersByType = new Map();

  const removeEntry = (entry) => {
    const idx = listeners.indexOf(entry);
    if (idx >= 0) listeners.splice(idx, 1);
    const typed = listenersByType.get(entry.type);
    if (typed) {
      const tIdx = typed.indexOf(entry);
      if (tIdx >= 0) typed.splice(tIdx, 1);
    }
    const raw = rawListenersByType.get(entry.type);
    if (raw) {
      const rIdx = raw.indexOf(entry.fn);
      if (rIdx >= 0) raw.splice(rIdx, 1);
    }
  };

  return {
    listeners,
    listenersByType,
    rawListenersByType,
    addEventListener(type, fn, opts = false) {
      const capture = typeof opts === 'boolean' ? opts : Boolean(opts?.capture);
      const passive = typeof opts === 'object' && opts !== null ? opts.passive : undefined;
      const once = typeof opts === 'object' && opts !== null ? Boolean(opts.once) : false;
      const entry = { type, fn, listener: fn, capture, passive, once, opts };
      listeners.push(entry);
      if (!listenersByType.has(type)) listenersByType.set(type, []);
      listenersByType.get(type).push(entry);
      if (!rawListenersByType.has(type)) rawListenersByType.set(type, []);
      rawListenersByType.get(type).push(fn);
      if (opts && typeof opts === 'object' && opts.signal) {
        opts.signal.addEventListener('abort', () => removeEntry(entry), { once: true });
      }
    },
    removeEventListener(type, fn, opts = false) {
      const capture = typeof opts === 'boolean' ? opts : Boolean(opts?.capture);
      for (let i = listeners.length - 1; i >= 0; i -= 1) {
        const entry = listeners[i];
        if (entry.type === type && entry.fn === fn && entry.capture === capture) {
          removeEntry(entry);
        }
      }
    },
    dispatchEvent(event) {
      const matching = [...(listenersByType.get(event.type) ?? [])];
      const ordered = [
        ...matching.filter((e) => e.capture),
        ...matching.filter((e) => !e.capture),
      ];
      for (const entry of ordered) {
        if (event._stoppedImmediate) break;
        if (entry.once) removeEntry(entry);
        entry.fn(event);
      }
      return !event.defaultPrevented;
    },
    dispatch(type, event = {}) {
      const ev = event && typeof event === 'object' ? event : {};
      if (!ev.type) ev.type = type;
      return this.dispatchEvent(ev);
    },
    listenerCount(type) {
      return (listenersByType.get(type) ?? []).length;
    },
  };
}

export function createVirtualDate(getNow) {
  return class VirtualDate extends Date {
    constructor(...args) {
      if (args.length === 0) super(getNow());
      else super(...args);
    }

    static now() {
      return getNow();
    }
  };
}

export function createVirtualTimers({
  startTime = 1000,
  manualRaf = false,
  onScheduleTimeout = null,
  onCancelTimeout = null,
  onScheduleRaf = null,
  onCancelRaf = null,
} = {}) {
  let now = startTime;
  let nextTimerId = 1;
  const timeouts = new Map();
  const intervals = new Map();
  const frames = new Map();

  const setTimeout = (fn, delay = 0) => {
    const id = nextTimerId++;
    const safeDelay = Math.max(0, Number(delay) || 0);
    onScheduleTimeout?.({ id, delay: safeDelay, scheduledAt: now });
    timeouts.set(id, { id, fn, delay: safeDelay, runAt: now + safeDelay });
    return id;
  };

  const clearTimeout = (id) => {
    if (timeouts.delete(id)) {
      onCancelTimeout?.({ id, cancelledAt: now });
    }
  };

  const setInterval = (fn, delay = 0) => {
    const id = nextTimerId++;
    const safeDelay = Math.max(1, Number(delay) || 1);
    intervals.set(id, { id, fn, delay: safeDelay, nextAt: now + safeDelay });
    return id;
  };

  const clearInterval = (id) => {
    intervals.delete(id);
  };

  const requestAnimationFrame = manualRaf
    ? (fn) => {
      const id = nextTimerId++;
      onScheduleRaf?.({ id, scheduledAt: now });
      frames.set(id, fn);
      return id;
    }
    : (fn) => {
      const id = setTimeout(() => fn(now), 16);
      onScheduleRaf?.({ id, scheduledAt: now });
      return id;
    };

  const cancelAnimationFrame = manualRaf
    ? (id) => {
      if (frames.delete(id)) {
        onCancelRaf?.({ id, cancelledAt: now });
      }
    }
    : (id) => {
      if (timeouts.delete(id)) {
        onCancelRaf?.({ id, cancelledAt: now });
      }
    };

  const flushFrames = () => {
    const entries = [...frames.entries()];
    frames.clear();
    for (const [, fn] of entries) fn(now);
  };

  const pickNextDue = (target) => {
    let nextDue = Infinity;
    let kind = null;
    let entryId = null;
    for (const [id, t] of timeouts) {
      if (t.runAt <= target && (t.runAt < nextDue || (t.runAt === nextDue && id < entryId))) {
        nextDue = t.runAt;
        kind = 'timeout';
        entryId = id;
      }
    }
    for (const [id, iv] of intervals) {
      if (iv.nextAt <= target && (iv.nextAt < nextDue || (iv.nextAt === nextDue && id < entryId))) {
        nextDue = iv.nextAt;
        kind = 'interval';
        entryId = id;
      }
    }
    return kind ? { kind, entryId, nextDue } : null;
  };

  const advanceSync = (ms) => {
    const target = now + ms;
    while (true) {
      const next = pickNextDue(target);
      if (!next) break;
      now = next.nextDue;
      if (next.kind === 'timeout') {
        const t = timeouts.get(next.entryId);
        timeouts.delete(next.entryId);
        t.fn();
      } else {
        const iv = intervals.get(next.entryId);
        iv.nextAt = now + iv.delay;
        iv.fn();
      }
    }
    now = target;
  };

  const flushMicrotasks = async () => {
    for (let i = 0; i < 8; i += 1) await Promise.resolve();
  };

  const advanceAsync = async (ms) => {
    const target = now + ms;
    await flushMicrotasks();
    while (true) {
      const next = pickNextDue(target);
      if (!next) break;
      now = next.nextDue;
      if (next.kind === 'timeout') {
        const t = timeouts.get(next.entryId);
        timeouts.delete(next.entryId);
        t.fn();
      } else {
        const iv = intervals.get(next.entryId);
        iv.nextAt = now + iv.delay;
        iv.fn();
      }
      await flushMicrotasks();
    }
    now = target;
    await flushMicrotasks();
  };

  return {
    getNow: () => now,
    timeouts,
    intervals,
    frames,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    requestAnimationFrame,
    cancelAnimationFrame,
    flushFrames,
    advanceSync,
    advanceAsync,
    flushMicrotasks,
  };
}

export function createFakeDocumentEnv({
  hooks = null,
  defaultRect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 },
  alwaysConnected = false,
  trackConnectedFlag = false,
  trackStyleWrites = false,
  disableQueries = false,
  bubbleToDocument = false,
  copyRect = false,
  initSelection = false,
  queryRoot = 'documentElement',
  includeDocumentElement = true,
  activeElementIsBody = false,
  title = 'Zapia',
  hidden = false,
  readyState = 'complete',
  onTitleSet = null,
  execCommand = () => true,
} = {}) {
  const docTarget = createEventTarget();
  let isHidden = hidden;
  let docTitle = title;

  const doc = {};
  const elementDefaults = {
    defaultRect,
    alwaysConnected,
    trackConnectedFlag,
    trackStyleWrites,
    disableQueries,
    bubbleToDocument,
    copyRect,
    initSelection,
    ownerDocument: doc,
    hooks,
  };

  function BoundMockElement(tagName, opts = {}) {
    return new MockElement(tagName, { ...elementDefaults, ...opts });
  }
  BoundMockElement.prototype = MockElement.prototype;

  function BoundMockText(text) {
    return new MockText(text, {
      ownerDocument: doc,
      hooks,
      alwaysConnected,
      trackConnectedFlag,
    });
  }
  BoundMockText.prototype = MockText.prototype;

  const body = new BoundMockElement('body');
  const head = includeDocumentElement ? new BoundMockElement('head') : null;
  const html = includeDocumentElement ? new BoundMockElement('html') : null;
  if (html) {
    html.append(head, body);
  }

  const getQueryRoot = () => {
    if (queryRoot === 'body') return body;
    return html ?? body;
  };

  Object.defineProperties(doc, {
    hidden: {
      enumerable: true,
      configurable: true,
      get: () => isHidden,
      set: (v) => { isHidden = Boolean(v); },
    },
    title: {
      enumerable: true,
      configurable: true,
      get: () => docTitle,
      set: (v) => {
        onTitleSet?.(v);
        docTitle = String(v);
      },
    },
  });

  Object.assign(doc, {
    readyState,
    body,
    head,
    documentElement: html ?? body,
    activeElement: activeElementIsBody ? body : null,
    listeners: docTarget.listenersByType,
    _listeners: docTarget.rawListenersByType,
    createElement(tag) {
      hooks?.onCreateElement?.(tag);
      return new BoundMockElement(tag);
    },
    createElementNS(_ns, tag) {
      hooks?.onCreateElement?.(tag);
      return new BoundMockElement(tag);
    },
    createTextNode(text) {
      return new BoundMockText(text);
    },
    createDocumentFragment() {
      const frag = new BoundMockElement('#document-fragment');
      frag.nodeType = 11;
      return frag;
    },
    querySelector(selector) {
      if (disableQueries) return null;
      return getQueryRoot().querySelector(selector);
    },
    querySelectorAll(selector) {
      if (disableQueries) return [];
      return getQueryRoot().querySelectorAll(selector);
    },
    addEventListener(type, listener, options = false) {
      docTarget.addEventListener(type, listener, options);
    },
    removeEventListener(type, listener, options = false) {
      docTarget.removeEventListener(type, listener, options);
    },
    dispatchEvent(event) {
      if (!(event instanceof Event)) {
        event.target = event.target ?? doc;
        event.preventDefault = event.preventDefault ?? (() => { event.defaultPrevented = true; });
        event.stopPropagation = event.stopPropagation ?? (() => { event.propagationStopped = true; });
      }
      return docTarget.dispatchEvent(event);
    },
    dispatch(type, event = {}) {
      return doc.dispatchEvent({ type, ...event });
    },
    listenerCount(type) {
      return docTarget.listenerCount(type);
    },
    execCommand,
  });

  return {
    document: doc,
    html,
    head,
    body,
    docTarget,
    MockElement: BoundMockElement,
    MockText: BoundMockText,
    setHidden: (value) => { isHidden = Boolean(value); },
  };
}

export function createUserscriptVmHarness({
  source = null,
  transformSource = null,
  vmMode = 'createContext',
  beforeRun = null,
  pathname = '/chat',
  url = null,
  location = null,
  innerWidth = 1366,
  innerHeight = 768,
  localStorageEntries = null,
  sessionStorageEntries = null,
  sharedStorage = false,
  hooks = null,
  geometryCounters = null,
  defaultRect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 },
  alwaysConnected = false,
  trackConnectedFlag = false,
  trackStyleWrites = false,
  disableQueries = false,
  bubbleToDocument = false,
  copyRect = false,
  initSelection = false,
  queryRoot = 'documentElement',
  includeDocumentElement = true,
  activeElementIsBody = false,
  onTitleSet = null,
  setupDom = null,
  virtualTimers = null,
  dateMode = 'native',
  performanceNow = null,
  getComputedStyle = null,
  fetch = null,
  separateWindowAndSandbox = false,
  windowOverrides = {},
  sandboxOverrides = {},
} = {}) {
  const observers = [];
  const winTarget = createEventTarget();
  const BoundMutationObserver = createMutationObserverClass(observers);

  const mergedHooks = {
    ...hooks,
    onRect: (el) => {
      if (geometryCounters) geometryCounters.getBoundingClientRect += 1;
      hooks?.onRect?.(el);
    },
    onClientRects: (el) => {
      if (geometryCounters) geometryCounters.getClientRects += 1;
      hooks?.onClientRects?.(el);
    },
    onQuerySelector: (sel, el) => {
      if (geometryCounters) geometryCounters.querySelector += 1;
      hooks?.onQuerySelector?.(sel, el);
    },
    onQuerySelectorAll: (sel, el) => {
      if (geometryCounters) {
        geometryCounters.querySelectorAll += 1;
        if (String(sel).includes('flt-semantics')) geometryCounters.fltSemanticsScans += 1;
      }
      hooks?.onQuerySelectorAll?.(sel, el);
    },
  };

  const domEnv = createFakeDocumentEnv({
    hooks: mergedHooks,
    defaultRect,
    alwaysConnected,
    trackConnectedFlag,
    trackStyleWrites,
    disableQueries,
    bubbleToDocument,
    copyRect,
    initSelection,
    queryRoot,
    includeDocumentElement,
    activeElementIsBody,
    onTitleSet,
  });

  if (typeof setupDom === 'function') {
    setupDom(domEnv);
  }

  const localStorage = createMockStorage(localStorageEntries);
  const sessionStorage = sharedStorage ? localStorage : createMockStorage(sessionStorageEntries);

  const timers = virtualTimers
    ? createVirtualTimers(typeof virtualTimers === 'object' ? virtualTimers : {})
    : null;

  const resolvedLocation = location ?? new URL(url ?? `https://app.zapia.com${pathname}`);

  let resolvedDate = Date;
  if (dateMode === 'virtual' && timers) {
    resolvedDate = createVirtualDate(timers.getNow);
  } else if (dateMode === 'now-only' && timers) {
    resolvedDate = { now: () => timers.getNow(), parse: Date.parse };
  }

  const resolvedPerformance = performanceNow
    ? { now: performanceNow }
    : (timers ? { now: () => timers.getNow() } : performance);

  const computedStyleFn = getComputedStyle ?? (() => {
    if (geometryCounters) geometryCounters.getComputedStyle += 1;
    mergedHooks.onRead?.();
    return { display: 'block', visibility: 'visible' };
  });

  const baseGlobals = {
    document: domEnv.document,
    location: resolvedLocation,
    innerWidth,
    innerHeight,
    localStorage,
    sessionStorage,
    Element: domEnv.MockElement,
    HTMLElement: domEnv.MockElement,
    HTMLInputElement: class {},
    HTMLTextAreaElement: class {},
    HTMLSelectElement: class {},
    Node: MockNode,
    MutationObserver: BoundMutationObserver,
    AbortController,
    DOMException,
    URL,
    Event,
    CustomEvent: Event,
    WheelEvent: class { constructor(type, opts) { this.type = type; Object.assign(this, opts); } },
    PopStateEvent: class { constructor(type, opts) { this.type = type; Object.assign(this, opts); } },
    KeyboardEvent: class { constructor(type, opts) { this.type = type; Object.assign(this, opts); } },
    structuredClone,
    queueMicrotask,
    TextDecoder,
    Date: resolvedDate,
    performance: resolvedPerformance,
    getComputedStyle: computedStyleFn,
    setTimeout: timers ? timers.setTimeout : () => 1,
    clearTimeout: timers ? timers.clearTimeout : () => {},
    setInterval: timers ? timers.setInterval : () => 1,
    clearInterval: timers ? timers.clearInterval : () => {},
    requestAnimationFrame: timers ? timers.requestAnimationFrame : () => 1,
    cancelAnimationFrame: timers ? timers.cancelAnimationFrame : () => {},
    fetch: fetch ?? (async () => ({ ok: true, status: 200, json: async () => ({}), clone() { return this; } })),
    indexedDB: { open: () => ({}) },
    console: { info() {}, warn() {}, error() {}, log() {} },
    navigator: { clipboard: { writeText: async () => {} } },
    history: { pushState() {}, replaceState() {} },
    addEventListener: winTarget.addEventListener,
    removeEventListener: winTarget.removeEventListener,
    dispatchEvent: winTarget.dispatchEvent,
  };

  let windowObj;
  let sandbox;
  if (separateWindowAndSandbox) {
    windowObj = {
      ...baseGlobals,
      ...windowOverrides,
    };
    windowObj.window = windowObj;
    sandbox = {
      ...baseGlobals,
      window: windowObj,
      navigator: windowObj.navigator,
      setTimeout: windowObj.setTimeout,
      clearTimeout: windowObj.clearTimeout,
      setInterval: windowObj.setInterval,
      clearInterval: windowObj.clearInterval,
      requestAnimationFrame: windowObj.requestAnimationFrame,
      cancelAnimationFrame: windowObj.cancelAnimationFrame,
      ...sandboxOverrides,
    };
  } else {
    sandbox = {
      ...baseGlobals,
      ...windowOverrides,
      ...sandboxOverrides,
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    windowObj = sandbox;
  }

  let scriptSource = source ?? getUserscriptSource();
  if (typeof transformSource === 'function') {
    scriptSource = transformSource(scriptSource);
  }

  let ctx = null;
  if (vmMode === 'runInNewContext') {
    if (typeof beforeRun === 'function') beforeRun(sandbox, sandbox);
    vm.runInNewContext(scriptSource, sandbox);
  } else {
    ctx = vm.createContext(sandbox);
    if (typeof beforeRun === 'function') beforeRun(ctx, sandbox);
    vm.runInContext(scriptSource, ctx);
  }

  return {
    ...domEnv,
    window: windowObj,
    sandbox,
    ctx,
    location: resolvedLocation,
    localStorage,
    sessionStorage,
    observers,
    winTarget,
    timers,
    dispose: () => windowObj.__zapiaManager?.dispose(),
  };
}
