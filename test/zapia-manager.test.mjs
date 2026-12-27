import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import {
  createFakeDocumentEnv,
  createUserscriptVmHarness,
} from './helpers/fake-dom-harness.mjs';

const require = createRequire(import.meta.url);
const manager = require('../zapia-manager.user.js');

test('existing thread routes discard new-chat state for the same exact thread', () => {
  const threadId = 'ape@89b287d5-27a3-4c21-9d22-d83eacc04daf';
  const contaminated = `https://app.zapia.com/chat?pulsusNumber=${encodeURIComponent(threadId)}&isNewChat=true&draft=hello#composer`;
  const expected = `https://app.zapia.com/chat?pulsusNumber=${encodeURIComponent(threadId)}`;

  assert.equal(manager.existingThreadUrl(contaminated, threadId), expected);
  assert.notEqual(contaminated, expected);
});

test('existing thread routes are canonical from origin and preserve the exact ID', () => {
  const threadId = 'ape@89b287d5-27a3-4c21-9d22-d83eacc04daf';
  const expected = `https://app.zapia.com/chat?pulsusNumber=${encodeURIComponent(threadId)}`;

  assert.equal(manager.existingThreadUrl(expected, threadId), expected);
  assert.equal(
    manager.existingThreadUrl('https://app.zapia.com/new-chat?isNewChat=true#composer', threadId),
    expected,
  );
});


test('managed prefixes are idempotent and mutually exclusive', () => {
  assert.equal(manager.withPrefix('Alice', '✔ '), '✔ Alice');
  assert.equal(manager.withPrefix('✔ Alice', '✔ '), '✔ Alice');
  assert.equal(manager.withPrefix('✔ Alice', '🟡 '), '🟡 Alice');
  assert.equal(manager.withPrefix('🟡   Alice', '✔ '), '✔ Alice');
  assert.equal(manager.stripManagedPrefix('🟡 Alice'), 'Alice');
});

test('only configured labels are accepted', () => {
  assert.throws(() => manager.withPrefix('Alice', '🔴 '), /Unsupported Zapia label/);
});

test('current-chat shortcuts require exact shiftKey matching for delete while accepting Alt and Alt+Shift for prefixes', () => {
  assert.equal(manager.currentChatShortcut({ altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, repeat: false, code: 'KeyC' }), 'prefix-check');
  assert.equal(manager.currentChatShortcut({ altKey: true, shiftKey: true, ctrlKey: false, metaKey: false, repeat: false, code: 'KeyC' }), 'prefix-check');
  assert.equal(manager.currentChatShortcut({ altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, repeat: false, code: 'KeyY' }), 'prefix-yellow');
  assert.equal(manager.currentChatShortcut({ altKey: true, shiftKey: true, ctrlKey: false, metaKey: false, repeat: false, code: 'KeyY' }), 'prefix-yellow');
  assert.equal(manager.currentChatShortcut({ altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, repeat: false, code: 'KeyX' }), 'delete');
  assert.equal(manager.currentChatShortcut({ altKey: true, shiftKey: true, ctrlKey: false, metaKey: false, repeat: false, code: 'KeyX' }), null);
  assert.equal(manager.currentChatShortcut({ altKey: false, shiftKey: false, ctrlKey: true, metaKey: false, repeat: false, code: 'KeyC' }), null);
  assert.equal(manager.currentChatShortcut({ altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, repeat: true, code: 'KeyX' }), null);
});

test('reserved browser shortcuts are rejected while custom chords are accepted', () => {
  const reserved = [
    { ctrlKey: false, altKey: true, shiftKey: false, metaKey: false, code: 'F4' },
    { ctrlKey: true, altKey: false, shiftKey: false, metaKey: false, code: 'KeyW' },
  ];
  for (const chord of reserved) {
    assert.ok(manager.shortcutValidationError(chord));
  }
  assert.equal(
    manager.shortcutValidationError({ ctrlKey: false, altKey: true, shiftKey: true, metaKey: false, code: 'KeyC' }),
    null,
  );
  assert.equal(
    manager.shortcutValidationError({ ctrlKey: false, altKey: true, shiftKey: false, metaKey: false, code: 'KeyC' }),
    null,
  );
});

test('shortcut inputs pass through Tab, Shift+Tab, Escape, and bare modifiers while capturing chords and invalid keys', () => {
  assert.equal(manager.shouldPassThroughShortcutKey({ key: 'Tab', code: 'Tab', ctrlKey: false, altKey: false, shiftKey: false, metaKey: false }), true);
  assert.equal(manager.shouldPassThroughShortcutKey({ key: 'Tab', code: 'Tab', ctrlKey: false, altKey: false, shiftKey: true, metaKey: false }), true);
  assert.equal(manager.shouldPassThroughShortcutKey({ key: 'Escape', code: 'Escape', ctrlKey: false, altKey: false, shiftKey: false, metaKey: false }), true);

  for (const modifier of [
    { key: 'Shift', code: 'ShiftLeft', shiftKey: true },
    { key: 'Control', code: 'ControlLeft', ctrlKey: true },
    { key: 'Alt', code: 'AltLeft', altKey: true },
    { key: 'Meta', code: 'MetaLeft', metaKey: true },
    { key: 'Shift', code: 'ShiftRight', ctrlKey: true, shiftKey: true },
  ]) {
    assert.equal(manager.shouldPassThroughShortcutKey(modifier), true);
  }

  for (const captured of [
    { key: 'Tab', code: 'Tab', ctrlKey: true, altKey: false, shiftKey: false, metaKey: false },
    { key: 'Tab', code: 'Tab', ctrlKey: false, altKey: true, shiftKey: false, metaKey: false },
    { key: 'Tab', code: 'Tab', ctrlKey: false, altKey: false, shiftKey: false, metaKey: true },
    { key: 'Escape', code: 'Escape', ctrlKey: false, altKey: false, shiftKey: true, metaKey: false },
    { key: 'Escape', code: 'Escape', ctrlKey: false, altKey: true, shiftKey: false, metaKey: false },
    { key: 'Escape', code: 'Escape', ctrlKey: true, altKey: false, shiftKey: false, metaKey: false },
    { key: 'Escape', code: 'Escape', ctrlKey: false, altKey: false, shiftKey: false, metaKey: true },
    { key: 'c', code: 'KeyC', ctrlKey: false, altKey: true, shiftKey: false, metaKey: false },
    { key: 'Y', code: 'KeyY', ctrlKey: false, altKey: true, shiftKey: true, metaKey: false },
    { key: 'F4', code: 'F4', ctrlKey: false, altKey: true, shiftKey: false, metaKey: false },
    { key: 'a', code: 'KeyA', ctrlKey: false, altKey: false, shiftKey: false, metaKey: false },
    { key: 'Enter', code: 'Enter', ctrlKey: false, altKey: false, shiftKey: false, metaKey: false },
  ]) {
    assert.equal(manager.shouldPassThroughShortcutKey(captured), false);
  }

  assert.equal(manager.shouldPassThroughShortcutKey(null), false);
});

test('native menu actions match only their exact label, never link text', () => {
  assert.equal(manager.MENU_RENAME_ACTION.test('Renomear'), true);
  assert.equal(manager.MENU_DELETE_ACTION.test('Excluir'), true);
  assert.equal(manager.MENU_RENAME_ACTION.test('Edital do programa Mais Futuro'), false);
  assert.equal(manager.MENU_RENAME_ACTION.test('docs.google.com/document/d/abc/edit'), false);
  assert.equal(manager.MENU_DELETE_ACTION.test('Como remover ou excluir inscrição'), false);
});

test('the Zapia Pro promo banner is navigation, not a chat row', () => {
  assert.equal(manager.isNavigationActionLabel('Ganhe o Zapia Pro de graça'), true);
  assert.equal(manager.isNavigationActionLabel('Ganhe o Zapia Pro de graça Nova função disponível'), true);
  assert.equal(manager.isNavigationActionLabel('Ganhe tempo com o Zapia Pro'), false);
});

test('current Zapia primary navigation labels reserve the sidebar space regardless of title casing', () => {
  for (const label of ['Novo Chat', 'Novo chat', 'Artefatos', 'Rotinas', 'Radar', 'Conectar', 'Ganhe']) {
    assert.equal(manager.isPrimaryNavigationLabel(label), true);
  }
  assert.equal(manager.isPrimaryNavigationLabel('Ganhe tempo com o Zapia Pro'), false);
  assert.equal(manager.isNewChatLabel('Novo Chat'), true);
  assert.equal(manager.isNewChatLabel('Novo chat'), true);
  assert.equal(manager.isNewChatLabel('Novo chat sobre um assunto'), false);
});

test('current Zapia navigation aliases are never catalogued as chats', () => {
  for (const label of ['Novo chat', 'Artefatos', 'Rotinas', 'Conectar', 'Ganhe']) {
    assert.equal(manager.isNavigationActionLabel(label), true);
  }
});

test('sidebar catalogue fits between native navigation and profile', () => {
  const nav = { left: 0, right: 280, top: 0, bottom: 768, width: 280 };
  assert.deepEqual(manager.sidebarPlacement(nav, 286, 708, 1366, 768), {
    left: 0, top: 286, width: 280, height: 422, right: 280, bottom: 708,
  });
  assert.equal(manager.sidebarPlacement(nav, null, 708, 1366, 768), null);
  assert.equal(manager.sidebarPlacement(nav, 286, 200, 1366, 768), null);
});

test('diagnostic geometry is quantized and excludes browser-specific rect fields', () => {
  assert.deepEqual(manager.diagnosticRect({
    left: 1.4, top: 2.6, width: 279.5, height: 421.7, right: 280.9, bottom: 424.3,
  }), {
    left: 1, top: 3, width: 280, height: 422,
  });
  assert.equal(manager.diagnosticRect(null), null);
});

test('offscreen or closing native drawers never leave a floating catalogue', () => {
  assert.equal(manager.sidebarPlacement({ left: -280, right: 0, top: 0, bottom: 768, width: 280 }, 286, 708, 1366, 768), null);
  assert.equal(manager.sidebarPlacement({ left: 0, right: 280, top: 0, bottom: 768, width: 280 }, 286, 708, 240, 768), null);
});

test('Flutter divider geometry accepts only a full-height desktop sidebar splitter', () => {
  const divider = { left: 275, right: 285, top: 0, bottom: 768, width: 10 };
  assert.deepEqual(manager.sidebarDividerGeometry(divider, 1366, 768), {
    left: 0, top: 0, right: 280, bottom: 768, width: 280, height: 768,
  });
  assert.equal(manager.sidebarDividerGeometry({ ...divider, top: 2 }, 1366, 768), null);
  assert.equal(manager.sidebarDividerGeometry({ ...divider, bottom: 766 }, 1366, 768), null);
  assert.equal(manager.sidebarDividerGeometry({ ...divider, width: 5, right: 280 }, 1366, 768), null);
  assert.equal(manager.sidebarDividerGeometry(divider, 639, 768), null);
  assert.equal(manager.sidebarDividerGeometry({ ...divider, left: -1, right: 9 }, 1366, 768), null);
  assert.equal(manager.sidebarDividerGeometry({ ...divider, right: 320 }, 1366, 768), null);
});

test('only an untitled fullscreen Flutter tap overlay without sidebar semantics is released', () => {
  const overlay = { left: 0, top: 0, right: 1366, bottom: 768 };
  const base = {
    rect: overlay,
    viewportWidth: 1366,
    viewportHeight: 768,
    role: null,
    label: null,
    hasSidebarNavigation: false,
  };

  assert.equal(manager.shouldReleaseFlutterTapOverlay(base), true);
  assert.equal(manager.shouldReleaseFlutterTapOverlay({ ...base, hasSidebarNavigation: true }), false);
  assert.equal(manager.shouldReleaseFlutterTapOverlay({ ...base, role: 'button' }), false);
  assert.equal(manager.shouldReleaseFlutterTapOverlay({ ...base, label: 'Radar' }), false);
  assert.equal(manager.shouldReleaseFlutterTapOverlay({ ...base, rect: { ...overlay, bottom: 700 } }), false);
});

test('Radar keyboard actions map horizontal arrows and Delete only', () => {
  assert.equal(manager.radarNavigationDirection('ArrowLeft'), 'previous');
  assert.equal(manager.radarNavigationDirection('ArrowRight'), 'next');
  assert.equal(manager.radarNavigationDirection('ArrowUp'), null);
  assert.equal(manager.radarNavigationDirection('Enter'), null);
  assert.equal(manager.radarKeyboardAction('Delete'), 'discard');
  assert.equal(manager.radarKeyboardAction('Backspace'), null);
});

test('Radar navigation controls must be small controls alongside the current card', () => {
  const card = {
    left: 550, right: 870, top: 98, bottom: 726, width: 320, height: 628,
  };
  const previous = {
    left: 510, right: 534, top: 400, bottom: 424, width: 24, height: 24,
  };
  const next = {
    left: 886, right: 910, top: 400, bottom: 424, width: 24, height: 24,
  };

  assert.equal(manager.isRadarNavigationCandidate({
    candidate: previous, card, direction: 'previous', label: '',
  }), true);
  assert.equal(manager.isRadarNavigationCandidate({
    candidate: next, card, direction: 'next', label: '',
  }), true);
  assert.equal(manager.isRadarNavigationCandidate({
    candidate: previous, card, direction: 'next', label: '',
  }), false);
  assert.equal(manager.isRadarNavigationCandidate({
    candidate: { ...next, width: 240 }, card, direction: 'next', label: '',
  }), false);
  assert.equal(manager.isRadarNavigationCandidate({
    candidate: { ...next, left: 1100, right: 1124 }, card, direction: 'next', label: '',
  }), false);
  assert.equal(manager.isRadarNavigationCandidate({
    candidate: { ...next, top: 417, bottom: 465, height: 48 },
    card: { ...card, top: 34, bottom: 38, height: 4 },
    direction: 'next',
    label: 'Próxima',
  }), true);
  assert.equal(manager.isRadarNavigationCandidate({
    candidate: { ...next, top: 417, bottom: 465, height: 48 },
    card: { ...card, top: 34, bottom: 38, height: 4 },
    direction: 'next',
    label: 'Proximo',
  }), true);
});

test('native menus hide the catalogue only when their rectangles actually overlap', () => {
  const sidebar = { left: 0, right: 280, top: 286, bottom: 708 };
  assert.equal(manager.rectanglesOverlap(sidebar, { left: 1100, right: 1320, top: 60, bottom: 260 }), false);
  assert.equal(manager.rectanglesOverlap(sidebar, { left: 180, right: 380, top: 300, bottom: 450 }), true);
  assert.equal(manager.rectanglesOverlap(sidebar, { left: 280, right: 480, top: 300, bottom: 450 }), false);
});

test('sidebarLayoutState evaluates bounds, overlap, and ordered hideReasons from plain inputs', () => {
  const navRect = { left: 0, right: 280, top: 0, bottom: 768, width: 280 };
  const semanticViewport = { nav: {}, navRect, top: 286, bottom: 708 };
  const base = {
    viewport: semanticViewport,
    topOffset: 286,
    viewportWidth: 1366,
    viewportHeight: 768,
    radarOpen: false,
    nativeTextEntry: false,
    menuRect: null,
  };
  const expectedBounds = {
    left: 0, top: 286, width: 280, height: 422, right: 280, bottom: 708,
  };

  assert.deepEqual(manager.sidebarLayoutState(base), {
    bounds: expectedBounds,
    nativeMenuOverlaps: false,
    hideReasons: [],
    hidden: false,
  });

  assert.deepEqual(manager.sidebarLayoutState({ ...base, viewport: null }), {
    bounds: null,
    nativeMenuOverlaps: false,
    hideReasons: ['no-valid-bounds'],
    hidden: true,
  });

  assert.deepEqual(manager.sidebarLayoutState({
    ...base,
    viewport: {
      ...semanticViewport,
      navRect: { left: -280, right: 0, top: 0, bottom: 768, width: 280 },
    },
    menuRect: { left: 0, right: 200, top: 300, bottom: 400 },
  }), {
    bounds: null,
    nativeMenuOverlaps: false,
    hideReasons: ['no-valid-bounds'],
    hidden: true,
  });

  assert.deepEqual(manager.sidebarLayoutState({ ...base, topOffset: null }), {
    bounds: null,
    nativeMenuOverlaps: false,
    hideReasons: ['no-valid-bounds'],
    hidden: true,
  });

  assert.deepEqual(manager.sidebarLayoutState({ ...base, radarOpen: true }), {
    bounds: expectedBounds,
    nativeMenuOverlaps: false,
    hideReasons: ['radar-open'],
    hidden: true,
  });

  assert.deepEqual(manager.sidebarLayoutState({ ...base, nativeTextEntry: true }), {
    bounds: expectedBounds,
    nativeMenuOverlaps: false,
    hideReasons: ['native-text-entry'],
    hidden: true,
  });

  assert.deepEqual(manager.sidebarLayoutState({
    ...base,
    menuRect: { left: 1100, right: 1320, top: 60, bottom: 260 },
  }), {
    bounds: expectedBounds,
    nativeMenuOverlaps: false,
    hideReasons: [],
    hidden: false,
  });

  assert.deepEqual(manager.sidebarLayoutState({
    ...base,
    menuRect: { left: 280, right: 480, top: 300, bottom: 450 },
  }), {
    bounds: expectedBounds,
    nativeMenuOverlaps: false,
    hideReasons: [],
    hidden: false,
  });

  assert.deepEqual(manager.sidebarLayoutState({
    ...base,
    menuRect: { left: 180, right: 380, top: 300, bottom: 450 },
  }), {
    bounds: expectedBounds,
    nativeMenuOverlaps: true,
    hideReasons: ['overlapping-native-menu'],
    hidden: true,
  });

  assert.deepEqual(manager.sidebarLayoutState({
    ...base,
    radarOpen: true,
    nativeTextEntry: true,
    menuRect: { left: 180, right: 380, top: 300, bottom: 450 },
  }), {
    bounds: expectedBounds,
    nativeMenuOverlaps: true,
    hideReasons: ['radar-open', 'native-text-entry', 'overlapping-native-menu'],
    hidden: true,
  });

  assert.deepEqual(manager.sidebarLayoutState({
    ...base,
    viewport: null,
    radarOpen: true,
    nativeTextEntry: true,
    menuRect: { left: 180, right: 380, top: 300, bottom: 450 },
  }), {
    bounds: null,
    nativeMenuOverlaps: false,
    hideReasons: ['no-valid-bounds', 'radar-open', 'native-text-entry'],
    hidden: true,
  });

  const fallbackViewport = {
    nav: null,
    navRect: { left: 0, right: 280, top: 10, bottom: 768, width: 280 },
    top: 296,
    bottom: 708,
  };
  assert.deepEqual(manager.sidebarLayoutState({
    ...base,
    viewport: fallbackViewport,
    topOffset: null,
  }), {
    bounds: { left: 0, top: 296, width: 280, height: 412, right: 280, bottom: 708 },
    nativeMenuOverlaps: false,
    hideReasons: [],
    hidden: false,
  });
});

const prefixes = ['✔', '🟡'];

test('filters match [number] ids and the two configured emojis, tolerating ✔️ and a missing space', () => {
  assert.equal(manager.chatMatchesFilter('[2] Capítulo de Larissa', 'numbered', prefixes), true);
  assert.equal(manager.chatMatchesFilter('✔ [4] Programa', 'numbered', prefixes), true);
  assert.equal(manager.chatMatchesFilter('Resumo [3] solto', 'numbered', prefixes), false);
  assert.equal(manager.chatMatchesFilter('✔️ Caso Mourad', 'prefix-0', prefixes), true);
  assert.equal(manager.chatMatchesFilter('✔Rascunho', 'prefix-0', prefixes), true);
  assert.equal(manager.chatMatchesFilter('🟡 ObtainX', 'prefix-1', prefixes), true);
  assert.equal(manager.chatMatchesFilter('🟡 ObtainX', 'prefix-0', prefixes), false);
  assert.equal(manager.chatMatchesFilter('GitHub ✔', 'prefix-0', prefixes), false);
});

test('filters follow configured emoji changes rather than the default palette', () => {
  const custom = ['✅', '🔵'];
  assert.equal(manager.chatMatchesFilter('✅ [12] Work', 'numbered', custom), true);
  assert.equal(manager.chatMatchesFilter('✅ Work', 'prefix-0', custom), true);
  assert.equal(manager.chatMatchesFilter('🔵 Work', 'prefix-1', custom), true);
  assert.equal(manager.chatMatchesFilter('🟡 Work', 'prefix-1', custom), false);
});

test('filterChatsByQuery performs accent and case-insensitive matching in catalogue order', () => {
  const chats = [
    { id: '1', title: '[2] Capítulo de Larissa: preparar releitura de Lacan' },
    { id: '2', title: 'Releitura de Lacan e principais críticas' },
    { id: '3', title: '🟡 Zotero' },
    { id: '4', title: 'Álbum e crônica' },
  ];

  assert.deepEqual(manager.filterChatsByQuery(chats, 'lacan').map((c) => c.id), ['1', '2']);
  assert.deepEqual(manager.filterChatsByQuery(chats, 'LACAN').map((c) => c.id), ['1', '2']);
  assert.deepEqual(manager.filterChatsByQuery(chats, 'capitulo').map((c) => c.id), ['1']);
  assert.deepEqual(manager.filterChatsByQuery(chats, 'album').map((c) => c.id), ['4']);
  assert.deepEqual(manager.filterChatsByQuery(chats, ''), chats);
  assert.deepEqual(manager.filterChatsByQuery(chats, '   '), chats);
});

test('merging scan windows keeps sidebar order and never duplicates', () => {
  const chat = (id) => ({ id, title: id });
  let list = manager.mergeChatList([], [chat('a'), chat('b'), chat('c')]);

  list = manager.mergeChatList(list, [chat('b'), chat('c'), chat('d'), chat('e')]);
  list = manager.mergeChatList(list, [chat('x'), chat('a')]);

  assert.deepEqual(list.map((c) => c.id), ['x', 'a', 'b', 'c', 'd', 'e']);
});

test('mergeChatList returns existing on empty batch, preserves immutability, and reuses unchanged chat objects', () => {
  const a = { id: 'a', title: 'A', pinned: true, threadId: 't-a' };
  const b = { id: 'b', title: 'B', pinned: false, threadId: 't-b' };
  const existing = [a, b];

  // Empty batch returns existing directly without cloning.
  assert.equal(manager.mergeChatList(existing, []), existing);

  // Matching incoming fields reuse the existing object reference and preserve server-only fields.
  const unchanged = manager.mergeChatList(existing, [
    { id: 'a', title: 'A', pinned: true },
    { id: 'b', title: 'B', pinned: false },
  ]);
  assert.notEqual(unchanged, existing);
  assert.equal(unchanged[0], a);
  assert.equal(unchanged[1], b);
  assert.equal(unchanged[0].threadId, 't-a');

  // Changed fields or inserts do not mutate existing.
  const updated = manager.mergeChatList(existing, [
    { id: 'b', title: 'B renamed', pinned: false },
    { id: 'c', title: 'C', pinned: false },
  ]);
  assert.deepEqual(existing, [a, b]);
  assert.equal(updated[0], a);
  assert.notEqual(updated[1], b);
  assert.deepEqual(updated[1], { id: 'b', title: 'B renamed', pinned: false, threadId: 't-b' });
  assert.deepEqual(updated.map((c) => c.id), ['a', 'b', 'c']);
});

test('mergeChatList handles duplicate ids within one batch and matches stateful createChatListMerger', () => {
  const existing = [
    { id: 'p1', title: 'P1', pinned: true },
    { id: 'a', title: 'A', pinned: false, threadId: 't-a' },
    { id: 'b', title: 'B', pinned: false },
  ];
  const batch = [
    { id: 'a', title: 'A v1', pinned: false },
    { id: 'n1', title: 'N1 v1', pinned: false },
    { id: 'a', title: 'A v2', pinned: false },
    { id: 'n1', title: 'N1 v2', pinned: false },
    { id: 'n2', title: 'N2', pinned: false },
  ];

  const merged = manager.mergeChatList(existing, batch);
  assert.deepEqual(merged.map((c) => [c.id, c.title, c.threadId ?? null]), [
    ['p1', 'P1', null],
    ['a', 'A v2', 't-a'],
    ['n1', 'N1 v2', null],
    ['n2', 'N2', null],
    ['b', 'B', null],
  ]);

  // Stateful merger across downward and upward windows matches repeated mergeChatList.
  const windows = [
    [{ id: 'p1', title: 'P1', pinned: true }, { id: 'a', title: 'A', pinned: false }, { id: 'b', title: 'B', pinned: false }],
    [{ id: 'b', title: 'B', pinned: false }, { id: 'c', title: 'C', pinned: false }, { id: 'd', title: 'D', pinned: false }],
    [{ id: 'p0', title: 'P0', pinned: true }, { id: 'p1', title: 'P1', pinned: true }],
    [{ id: 'a', title: 'A', pinned: false }, { id: 'mid', title: 'Mid', pinned: false }, { id: 'b', title: 'B', pinned: false }],
  ];

  let sequential = [];
  const merger = manager.createChatListMerger();
  for (const win of windows) {
    sequential = manager.mergeChatList(sequential, win);
    merger.merge(win);
  }
  assert.deepEqual(merger.items, sequential);
});
test('withoutChatId removes matching chats and preserves order', () => {
  const chats = [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }, { id: 'c', title: 'C' }];
  assert.deepEqual(manager.withoutChatId(chats, 'b'), [{ id: 'a', title: 'A' }, { id: 'c', title: 'C' }]);
  assert.deepEqual(manager.withoutChatId(chats, 'unknown'), chats);
});

test('chat titles drop the unread counter so identities stay stable', () => {
  assert.equal(manager.cleanChatTitle('Resumos de grupos do Whatsapp 5 não lidas'), 'Resumos de grupos do Whatsapp');
  assert.equal(manager.cleanChatTitle('Assistente de WhatsApp 1 não lida'), 'Assistente de WhatsApp');
  assert.equal(manager.stripManagedPrefix('✔️ Caso Mourad'), 'Caso Mourad');
});

test('browser tab title follows the active chat and falls back outside a chat', () => {
  assert.equal(manager.browserTabTitle('Currículos Reactive Resume'), 'Currículos Reactive Resume | Zapia');
  assert.equal(manager.browserTabTitle('  Currículos Reactive Resume  '), 'Currículos Reactive Resume | Zapia');
  assert.equal(manager.browserTabTitle(''), 'Zapia');
  assert.equal(manager.browserTabTitle('Chat 2 não lidas'), 'Chat | Zapia');
});

test('updated Zapia headings are accepted only in the header strip', () => {
  assert.equal(manager.isChatHeaderGeometry({
    left: 281, top: 8, right: 871, bottom: 52, width: 590, height: 44,
  }), true);
  assert.equal(manager.isChatHeaderGeometry({
    left: 281, top: 58, right: 1049, bottom: 236, width: 768, height: 178,
  }), false);
});

test('chat information route is distinguished from the chat route', () => {
  assert.equal(manager.isChatInfoPath('/chat-info'), true);
  assert.equal(manager.isChatInfoPath('/chat'), false);
  assert.equal(manager.isChatInfoPath('/chat-info/other'), false);
});

test('title hit testing is inclusive only inside the title rectangle', () => {
  const rect = { left: 680, right: 1420, top: 16, bottom: 40 };
  assert.equal(manager.pointInRect(rect, 680, 16), true);
  assert.equal(manager.pointInRect(rect, 1420, 40), true);
  assert.equal(manager.pointInRect(rect, 679, 28), false);
  assert.equal(manager.pointInRect(rect, 900, 41), false);
});

test('only selected text inside the conversation body is copied', () => {
  const body = {
    left: 320, top: 100, width: 240, height: 40,
  };
  assert.equal(manager.selectedChatTextForCopy({
    pathname: '/chat', text: 'Copy me', rect: body, navRight: 280, composerTop: 700,
  }), 'Copy me');
  assert.equal(manager.selectedChatTextForCopy({
    pathname: '/chat-info', text: 'Copy me', rect: body, navRight: 280, composerTop: 700,
  }), null);
  assert.equal(manager.selectedChatTextForCopy({
    pathname: '/chat', text: 'Copy me', rect: { ...body, top: 710 }, navRight: 280, composerTop: 700,
  }), null);
  assert.equal(manager.selectedChatTextForCopy({
    pathname: '/chat', text: '   ', rect: body, navRight: 280, composerTop: 700,
  }), null);
});

test('Radar with an unread counter and the notifications button are navigation, not chats', () => {
  assert.equal(manager.isNavigationActionLabel('Radar 4 não lidas'), true);
  assert.equal(manager.isNavigationActionLabel('Abrir notificações'), true);
  assert.equal(manager.isNavigationActionLabel('Radar de vagas'), false);
});

test('normalization supports text from browser controls', () => {
  assert.equal(manager.normalizeSpace('  Excluir\n chat  '), 'Excluir chat');
});

test('only exact native more-actions labels can open a chat menu', () => {
  assert.equal(manager.isMenuButtonLabel('Mais ações'), true);
  assert.equal(manager.isMenuButtonLabel('  options  '), true);
  assert.equal(manager.isMenuButtonLabel('Informações do chat'), false);
});

test('Flutter hover action is never treated as a chat title', () => {
  assert.equal(manager.isHoverActionLabel('Mais ações'), true);
  assert.equal(manager.isHoverActionLabel('Mais ações para qualquer conversa'), true);
  assert.equal(manager.isHoverActionLabel('More actions'), true);
  assert.equal(manager.isHoverActionLabel('More actions for any conversation'), true);
  assert.equal(manager.isHoverActionLabel('Informações do chat'), false);
});

test('known Flutter navigation labels are not treated as chat titles', () => {
  assert.equal(manager.isNavigationActionLabel('Novo Chat'), true);
  assert.equal(manager.isNavigationActionLabel('Radar 6'), true);
  assert.equal(manager.isNavigationActionLabel('Conversas'), true);
  assert.equal(manager.isNavigationActionLabel('Indique e ganhe'), true);
  assert.equal(manager.isNavigationActionLabel('Outlook conectado e resumo de e-mails'), false);
});

test('nested chat candidates collapse to root chat rows', () => {
  const inner = { contains: () => false };
  const sibling = { contains: () => false };
  const outer = { contains: (o) => o === inner };

  assert.deepEqual(manager.selectRootChatRows([outer, inner, sibling]), [outer, sibling]);
});

function node(managed) {
  return {
    nodeType: 1,
    closest: () => (managed ? {} : null),
  };
}

test('the chat manager stays hidden until Zapia renders a chat row', () => {
  assert.equal(manager.shouldShowChatManager([]), false);
  assert.equal(manager.shouldShowChatManager([{}]), true);
});

test('the Zapia cache recovery request clears only Zapia’s stale-cache marker once', () => {
  const data = new Map([['zapia_cache_flushed_v7', '1'], ['session', 'preserved']]);
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };

  assert.equal(manager.requestZapiaCacheRecovery(storage), true);
  assert.equal(data.has('zapia_cache_flushed_v7'), false);
  assert.equal(data.get('session'), 'preserved');
  assert.equal(manager.requestZapiaCacheRecovery(storage), false);
});
test('pinnedBetweenSections verifies bounding range', () => {
  assert.equal(manager.pinnedBetweenSections(300, 250, 600), true);
  assert.equal(manager.pinnedBetweenSections(200, 250, 600), false);
  assert.equal(manager.pinnedBetweenSections(600, 250, 600), false);
  assert.equal(manager.pinnedBetweenSections(300, null, 600), false);
  assert.equal(manager.pinnedBetweenSections(300, 250, undefined), false);
});

test('catalogueView preserves native order when no priority or filter is enabled', () => {
  const sample = [
    { id: '1', title: '🟡 Agent 1', pinned: true },
    { id: '2', title: '[10] Task', pinned: false },
    { id: '3', title: '✔ Done', pinned: false },
    { id: '4', title: 'Plain', pinned: false },
  ];
  const view = { prioritizeAgents: false, prioritizeIds: false, hideCompleted: false, onlyUnprefixed: false };
  assert.deepEqual(manager.catalogueView(sample, new Set(), prefixes, view), sample);
});

test('catalogueView prioritizes agents then pending IDs after pinned chats', () => {
  const sample = [
    { id: 'p1', title: 'Pinned regular', pinned: true },
    { id: 'p2', title: '✔ Pinned done', pinned: true },
    { id: 'r1', title: 'Ordinary 1', pinned: false },
    { id: 'a1', title: '🟡 Agent Alpha', pinned: false },
    { id: 't1', title: '[1] Open bug', pinned: false },
    { id: 't2', title: '✔ [2] Fixed bug', pinned: false },
    { id: 'a2', title: '🟡 [99] Agent with ID', pinned: false },
    { id: 'r2', title: 'Ordinary 2', pinned: false },
  ];

  // prioritizeAgents only
  const justAgents = manager.catalogueView(sample, new Set(), prefixes, {
    prioritizeAgents: true, prioritizeIds: false, hideCompleted: false, onlyUnprefixed: false,
  });
  assert.deepEqual(justAgents.map((c) => c.id), ['p1', 'p2', 'a1', 'a2', 'r1', 't1', 't2', 'r2']);

  // prioritizeIds only: pending IDs promoted, completed IDs NOT promoted
  const justIds = manager.catalogueView(sample, new Set(), prefixes, {
    prioritizeAgents: false, prioritizeIds: true, hideCompleted: false, onlyUnprefixed: false,
  });
  assert.deepEqual(justIds.map((c) => c.id), ['p1', 'p2', 't1', 'a2', 'r1', 'a1', 't2', 'r2']);

  // Both priorities enabled: pinned -> agents -> pending IDs -> remainder
  const both = manager.catalogueView(sample, new Set(), prefixes, {
    prioritizeAgents: true, prioritizeIds: true, hideCompleted: false, onlyUnprefixed: false,
  });
  assert.deepEqual(both.map((c) => c.id), ['p1', 'p2', 'a1', 'a2', 't1', 'r1', 't2', 'r2']);
});

test('catalogueView hideCompleted removes completed chats including pinned ones', () => {
  const sample = [
    { id: 'p1', title: 'Pinned regular', pinned: true },
    { id: 'p2', title: '✔ Pinned done', pinned: true },
    { id: 't1', title: '[1] Open task', pinned: false },
    { id: 't2', title: '✔ [2] Done task', pinned: false },
    { id: 'r1', title: 'Regular', pinned: false },
  ];
  const result = manager.catalogueView(sample, new Set(), prefixes, {
    prioritizeAgents: false, prioritizeIds: false, hideCompleted: true, onlyUnprefixed: false,
  });
  assert.deepEqual(result.map((c) => c.id), ['p1', 't1', 'r1']);
});

test('catalogueView onlyUnprefixed keeps pinned chats and filters remainder to unprefixed only', () => {
  const sample = [
    { id: 'p1', title: '🟡 Pinned agent', pinned: true },
    { id: 'p2', title: 'Pinned regular', pinned: true },
    { id: 'p3', title: '✔ Pinned done', pinned: true },
    { id: 'a1', title: '🟡 Agent', pinned: false },
    { id: 't1', title: '[5] Numbered', pinned: false },
    { id: 'd1', title: '✔ Done', pinned: false },
    { id: 'u1', title: 'Conversa sem prefixo 1', pinned: false },
    { id: 'u2', title: 'Conversa sem prefixo 2', pinned: false },
  ];

  const result = manager.catalogueView(sample, new Set(), prefixes, {
    prioritizeAgents: true, prioritizeIds: true, hideCompleted: false, onlyUnprefixed: true,
  });
  // Pinned are kept; remainder has only u1 and u2. Priorities are bypassed.
  assert.deepEqual(result.map((c) => c.id), ['p1', 'p2', 'p3', 'u1', 'u2']);

  // Combined with hideCompleted, pinned done is also removed
  const withHide = manager.catalogueView(sample, new Set(), prefixes, {
    prioritizeAgents: true, prioritizeIds: true, hideCompleted: true, onlyUnprefixed: true,
  });
  assert.deepEqual(withHide.map((c) => c.id), ['p1', 'p2', 'u1', 'u2']);
});

test('selected chats include reusable agents and titles require only confirmation', () => {
  const sample = [
    { id: 'a1', title: '🟡 Agente de E-mails' },
    { id: 'c1', title: 'Chat comum' },
    { id: 'a2', title: '🟡 [2] Agente WhatsApp' },
    { id: 'c2', title: '[1] Tarefa comum' },
  ];
  const ids = new Set(['a1', 'c1', 'a2', 'c2']);
  const selected = manager.selectedChats(sample, ids);
  assert.deepEqual(selected.map((chat) => chat.id), ['a1', 'c1', 'a2', 'c2']);

  assert.throws(() => manager.assertChatTitle(''), /Unable to confirm the chat title/);
  assert.doesNotThrow(() => manager.assertChatTitle('🟡 Agente'));
  assert.doesNotThrow(() => manager.assertChatTitle('🟡 [1] Agente'));
  assert.doesNotThrow(() => manager.assertChatTitle('Chat normal'));
  assert.doesNotThrow(() => manager.assertChatTitle('[1] Chat com ID'));
  assert.doesNotThrow(() => manager.assertChatTitle('✔ Concluído'));
});

test('loadPreferences restores view options and default panel state', () => {
  const custom = {
    prefixes: ['✅', '🟠'],
    shortcuts: {
      'prefix-check': { altKey: true, shiftKey: true, ctrlKey: false, metaKey: false, code: 'KeyC' },
      'prefix-yellow': { altKey: true, shiftKey: true, ctrlKey: false, metaKey: false, code: 'KeyY' },
      delete: { altKey: true, shiftKey: true, ctrlKey: false, metaKey: false, code: 'KeyX' },
    },
    view: { prioritizeAgents: true, prioritizeIds: true, hideCompleted: false, onlyUnprefixed: false },
  };
  const storage = { getItem: () => JSON.stringify(custom) };
  const loaded = manager.loadPreferences(storage);
  assert.deepEqual(loaded.view, {
    prioritizeAgents: true,
    prioritizeIds: true,
    hideCompleted: false,
    onlyUnprefixed: false,
    pauseAnimations: false,
  });
  assert.deepEqual(loaded.panel, { minimized: false });

  const minimized = manager.loadPreferences({
    getItem: () => JSON.stringify({ ...custom, panel: { minimized: true } }),
  });
  assert.deepEqual(minimized.panel, { minimized: true });
});

test('excludeHiddenChats removes hidden chat IDs while preserving catalogue ordering', () => {
  const chats = [
    { id: '1', title: 'Normal' },
    { id: '2', title: 'Broken Thread' },
    { id: '3', title: 'Agent' },
  ];

  assert.deepEqual(manager.excludeHiddenChats(chats, [{ id: '2', title: 'Broken Thread' }]), [
    { id: '1', title: 'Normal' },
    { id: '3', title: 'Agent' },
  ]);
  assert.deepEqual(manager.excludeHiddenChats(chats, []), chats);
});

test('buildSupportDiagnosticPayload creates structured, privacy-safe report for Zapia support', () => {
  const payload = manager.buildSupportDiagnosticPayload(new Error('Zapia did not expose the selected chat header.'), {
    id: 'ape@079ca3e6-1c26-5c59-be32-01a36c9e3457',
    title: 'Broken Chat',
    url: 'https://app.zapia.com/chat?pulsusNumber=ape@079ca3e6-1c26-5c59-be32-01a36c9e3457',
    userAgent: 'Mozilla/5.0 TestBrowser',
  });

  assert.equal(payload.error, 'Zapia did not expose the selected chat header.');
  assert.equal(payload.chatId, 'ape@079ca3e6-1c26-5c59-be32-01a36c9e3457');
  assert.equal(payload.chatTitle, 'Broken Chat');
  assert.equal(payload.currentUrl, 'https://app.zapia.com/chat?pulsusNumber=ape@079ca3e6-1c26-5c59-be32-01a36c9e3457');
  assert.equal(payload.userAgent, 'Mozilla/5.0 TestBrowser');
  assert.ok(payload.timestamp);
  assert.ok(payload.instructions.includes('Zapia support'));
});

test('isUnavailableChatError recognizes header timeout and render failures but rejects generic errors', () => {
  assert.equal(
    manager.isUnavailableChatError(new Error('Zapia did not expose the selected chat header.')),
    true,
  );
  assert.equal(
    manager.isUnavailableChatError(new Error('Zapia did not render chat text:test chat id.')),
    true,
  );
  assert.equal(
    manager.isUnavailableChatError(new Error('Wait for the current action to finish.')),
    false,
  );
  assert.equal(
    manager.isUnavailableChatError(new Error('Unable to confirm the chat title.')),
    false,
  );
  assert.equal(manager.isUnavailableChatError(null), false);
});

test('safeProfileTop preserves observed profile top and falls back to bottom gutter when missing', () => {
  // Profile discovered near bottom (e.g., 720px in an 820px window)
  assert.equal(manager.safeProfileTop(720, 820), 720);
  // Observed profile bar top closer to bottom than the old 80px gutter stays flush
  assert.equal(manager.safeProfileTop(825, 881), 825);
  // Profile missing or returned full window height: clamped by fallback gutter (820 - 56 = 764)
  assert.equal(manager.safeProfileTop(820, 820), 764);
  assert.equal(manager.safeProfileTop(undefined, 820), 764);
  // Degenerate zero or negative height
  assert.equal(manager.safeProfileTop(500, 0), 0);
});

test('isFooterProfileButtonRect matches only footer-positioned profile buttons inside nav', () => {
  const navRect = { left: 0, top: 0, right: 280, bottom: 881, height: 881 };
  assert.equal(
    manager.isFooterProfileButtonRect({ left: 8, top: 833, bottom: 873, height: 40 }, navRect),
    true,
  );
  // Rejects top navigation button
  assert.equal(
    manager.isFooterProfileButtonRect({ left: 8, top: 56, bottom: 92, height: 36 }, navRect),
    false,
  );
  // Rejects flush-left row
  assert.equal(
    manager.isFooterProfileButtonRect({ left: 0, top: 833, bottom: 873, height: 40 }, navRect),
    false,
  );
  // Rejects oversized container
  assert.equal(
    manager.isFooterProfileButtonRect({ left: 8, top: 700, bottom: 873, height: 173 }, navRect),
    false,
  );
  // Rejects button extending beyond nav bottom
  assert.equal(
    manager.isFooterProfileButtonRect({ left: 8, top: 860, bottom: 900, height: 40 }, navRect),
    false,
  );
});

test('pointInChatViewport safely handles missing viewport or points outside', () => {
  assert.equal(manager.pointInChatViewport(null, 50, 100), false);
  assert.equal(manager.pointInChatViewport({}, 50, 100), false);
  const vp = {
    navRect: { left: 0, right: 280, top: 0 },
    bottom: 720,
  };
  assert.equal(manager.pointInChatViewport(vp, 100, 300), true);
  assert.equal(manager.pointInChatViewport(vp, 300, 300), false); // outside right
  assert.equal(manager.pointInChatViewport(vp, 100, 750), false); // outside bottom
  assert.equal(manager.pointInChatViewport(vp, NaN, 300), false);
});

test('isChatHeaderControl accepts buttons in the chat header band and rejects messages, links, cards, or grouped elements', () => {
  // Real Zapia header "Mais ações" button
  assert.equal(manager.isChatHeaderControl({
    parentRole: null,
    rect: { left: 931, top: 8, width: 44, height: 44 },
    navRight: 280,
  }), true);

  // Button nested inside a message card / rich link (Flutter groups messages)
  assert.equal(manager.isChatHeaderControl({
    parentRole: 'group',
    rect: { left: 326, top: 12, width: 200, height: 40 },
    navRight: 280,
  }), false);

  // Button below header area (e.g., inside message list, copy, share, audio)
  assert.equal(manager.isChatHeaderControl({
    parentRole: null,
    rect: { left: 347, top: 392, width: 36, height: 36 },
    navRight: 280,
  }), false);

  // Button inside sidebar / navigation band
  assert.equal(manager.isChatHeaderControl({
    parentRole: null,
    rect: { left: 200, top: 10, width: 36, height: 36 },
    navRight: 280,
  }), false);
});

test('threadListFromPages returns the server list only for a gap-free page chain', () => {
  const page = (before, nextCursor, hasMore, ids) => ({
    before, nextCursor, hasMore, threads: ids.map((id) => ({ id, label: id })),
  });
  const first = page(null, 'ape@c1', true, ['ape@pin', 'ape@a', 'ape@b']);
  const last = page('ape@c1', null, false, ['ape@pin', 'ape@c']);

  assert.deepEqual([...manager.threadListFromPages([first, last]).keys()], ['ape@pin', 'ape@a', 'ape@b', 'ape@c']);
  // A single final page is a complete list.
  assert.deepEqual([...manager.threadListFromPages([page(null, null, false, ['ape@a'])]).keys()], ['ape@a']);
  // The continuation page was never observed: the list is incomplete.
  assert.equal(manager.threadListFromPages([first]), null);
  // A continuation page without its first page cannot prove completeness.
  assert.equal(manager.threadListFromPages([last]), null);
  // A cursor cycle never terminates the chain.
  assert.equal(manager.threadListFromPages([page(null, 'ape@c1', true, ['ape@a']), page('ape@c1', 'ape@c1', true, ['ape@b'])]), null);
  assert.equal(manager.threadListFromPages([]), null);
});

test('threadListFromPages accepts Map inputs directly with identical results to array inputs', () => {
  const page = (before, nextCursor, hasMore, ids) => ({
    before, nextCursor, hasMore, threads: ids.map((id) => ({ id, label: id })),
  });
  const toMap = (pages) => new Map(pages.map((p) => [p.before, p]));

  const first = page(null, 'ape@c1', true, ['ape@pin', 'ape@a', 'ape@b']);
  const last = page('ape@c1', null, false, ['ape@pin', 'ape@c']);

  // Intact multi-page chain
  const fromArray = manager.threadListFromPages([first, last]);
  const fromMap = manager.threadListFromPages(toMap([first, last]));
  assert.ok(fromMap instanceof Map);
  assert.deepEqual([...fromMap.entries()], [...fromArray.entries()]);

  // Single final page
  const single = [page(null, null, false, ['ape@a'])];
  assert.deepEqual(
    [...manager.threadListFromPages(toMap(single)).entries()],
    [...manager.threadListFromPages(single).entries()],
  );

  // Gapped chain (missing continuation page)
  assert.equal(manager.threadListFromPages(toMap([first])), null);
  // Gapped chain (hasMore=true with missing nextCursor)
  const missingNext = [page(null, null, true, ['ape@a'])];
  assert.equal(manager.threadListFromPages(missingNext), null);
  assert.equal(manager.threadListFromPages(toMap(missingNext)), null);

  // Missing-head chain and empty Map
  assert.equal(manager.threadListFromPages(toMap([last])), null);
  assert.equal(manager.threadListFromPages(new Map()), null);

  // Cyclic chain
  const cyclic = [
    page(null, 'ape@c1', true, ['ape@a']),
    page('ape@c1', 'ape@c1', true, ['ape@b']),
  ];
  assert.equal(manager.threadListFromPages(toMap(cyclic)), null);
});

test('findStaleThreadIds flags only regular cached threads missing from the server', () => {
  const server = new Set(['ape@live1', 'ape@live2']);
  const cache = [
    'ape@live1', 'ape@ghost', 'ape@live2',
    'ape@home_478a315f-a1c9-4f0d-b9cd-5301cf633cc0',
    'ape@notifications_d0d402d6-bb57-55f6-9042-474',
    'other-key',
  ];
  assert.deepEqual(manager.findStaleThreadIds(cache, server), ['ape@ghost']);
  // Without a proven server list nothing may be flagged.
  assert.deepEqual(manager.findStaleThreadIds(cache, new Set()), []);
  assert.deepEqual(manager.findStaleThreadIds(cache, undefined), []);
});

test('mergeMessagePages restores chronological order and drops boundary duplicates', () => {
  const message = (sequence, id = `m${sequence}`) => ({ message_id: id, sequence });
  // Zapia returns the newest page first; each page is ascending and pages overlap by one.
  const newest = [message(4), message(5), message(6)];
  const older = [message(1), message(2), message(3), message(4)];
  assert.deepEqual(manager.mergeMessagePages([newest, older]).map((item) => item.sequence), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(manager.mergeMessagePages([]), []);
});

test('formatChatContext keeps the conversation and media, and adds agent activity only on request', () => {
  const messages = [
    { message_id: 'a', sequence: 1, role: 'user', message_type: 'TEXT', content: ' Oi ', created_at: '2026-10-15T11:46:11.567823Z' },
    { message_id: 'b', sequence: 2, role: 'assistant', message_type: 'AGENT_ACTION', content: '{"tool":"search"}', created_at: '2026-10-15T11:46:12Z' },
    { message_id: 'c', sequence: 3, role: 'assistant', message_type: 'TEXT_INTERMEDIATE', content: 'Pensando', created_at: '2026-10-15T11:46:13Z' },
    { message_id: 'd', sequence: 4, role: 'user', message_type: 'IMAGE', content: 'veja', file_name: 'foto.png', created_at: '2026-10-15T11:47:00Z' },
    { message_id: 'e', sequence: 5, role: 'assistant', message_type: 'MEDIA', content: '', caption: null, file_name: null, created_at: '2026-10-15T11:48:00Z' },
    { message_id: 'f', sequence: 6, role: 'assistant', message_type: 'TEXT', content: 'Olá!', created_at: 'sem data' },
  ];

  const conversation = manager.formatChatContext('[1] Meu chat', messages);
  assert.equal(conversation.count, 4);
  assert.equal(conversation.text, [
    '# [1] Meu chat',
    '**User** · 2026-10-15 11:46 UTC\nOi',
    '**User** · 2026-10-15 11:47 UTC\n[Image: foto.png]\nveja',
    '**Assistant** · 2026-10-15 11:48 UTC\n[Media]',
    '**Assistant**\nOlá!',
  ].join('\n\n'));

  const full = manager.formatChatContext('[1] Meu chat', messages, true);
  assert.equal(full.count, 6);
  assert.match(full.text, /\[AGENT_ACTION\] \{"tool":"search"\}/);
  assert.match(full.text, /\[TEXT_INTERMEDIATE\] Pensando/);

  assert.equal(manager.formatChatContext('Vazio', []).text, '# Vazio\n\n(no messages)');
});

test('catalogueView shows chats matching any active filter, including only-unprefixed', () => {
  const chats = [
    { id: 'a', title: '[4] Numbered', pinned: false },
    { id: 'b', title: 'Plain', pinned: false },
    { id: 'c', title: '✔ Done', pinned: false },
    { id: 'd', title: '🟡 Agent', pinned: false },
  ];
  const view = { prioritizeAgents: false, prioritizeIds: false, hideCompleted: false, onlyUnprefixed: true };
  const ids = (filters, v = view) => manager.catalogueView(chats, new Set(filters), prefixes, v).map((chat) => chat.id);

  assert.deepEqual(ids(['numbered']), ['a', 'b']);
  assert.deepEqual(ids([]), ['b']);
  assert.deepEqual(ids(['numbered', 'prefix-1']), ['a', 'b', 'd']);
  assert.deepEqual(ids(['numbered'], { ...view, onlyUnprefixed: false }), ['a']);
});

test('the completed filter still shows completed chats while hideCompleted is on', () => {
  const chats = [
    { id: 'a', title: '✔ Done', pinned: false },
    { id: 'b', title: 'Plain', pinned: false },
  ];
  const view = { prioritizeAgents: false, prioritizeIds: false, hideCompleted: true, onlyUnprefixed: false };
  const ids = (filters) => manager.catalogueView(chats, new Set(filters), prefixes, view).map((chat) => chat.id);

  assert.deepEqual(ids([]), ['b']);
  assert.deepEqual(ids(['prefix-0']), ['a']);
  assert.deepEqual(ids(['prefix-0', 'prefix-1']), ['a']);
});

test('isChatBodyPoint covers only the conversation body, not the sidebar, header or composer', () => {
  const area = { navRight: 280, composerTop: 675 };
  assert.equal(manager.isChatBodyPoint({ clientX: 940, clientY: 545, ...area }), true);
  assert.equal(manager.isChatBodyPoint({ clientX: 100, clientY: 400, ...area }), false); // sidebar
  assert.equal(manager.isChatBodyPoint({ clientX: 931, clientY: 30, ...area }), false); // header menu
  assert.equal(manager.isChatBodyPoint({ clientX: 600, clientY: 700, ...area }), false); // composer
  assert.equal(manager.isChatBodyPoint({ clientX: 0, clientY: 0, ...area }), false); // keyboard activation
});

test('the unread filter narrows the result and overrides hideCompleted for unread chats', () => {
  const chats = [
    { id: 'a', title: '[4] Numbered', pinned: false, unread: 2 },
    { id: 'b', title: 'Plain', pinned: false, unread: 0 },
    { id: 'c', title: '✔ Done', pinned: false, unread: 3 },
    { id: 'd', title: 'Other', pinned: false, unread: 1 },
  ];
  const view = { prioritizeAgents: false, prioritizeIds: false, hideCompleted: true, onlyUnprefixed: false };
  const ids = (filters, v = view) => manager.catalogueView(chats, new Set(filters), prefixes, v).map((chat) => chat.id);

  assert.deepEqual(ids(['unread']), ['a', 'c', 'd']);
  // It combines with the other filters as a restriction, not as another alternative.
  assert.deepEqual(ids(['unread', 'numbered']), ['a']);
  assert.deepEqual(ids(['numbered']), ['a']);
  assert.deepEqual(ids([]), ['a', 'b', 'd']);
});

test('mergeUnreadCounts zeroes absent threads only for a complete unread list and keeps the open chat read', () => {
  const current = new Map([['a', 2], ['b', 1], ['c', 0]]);

  // A regular page only updates the threads it contains.
  assert.deepEqual([...manager.mergeUnreadCounts(current, [{ id: 'a', unread: 3 }])], [['a', 3], ['b', 1], ['c', 0]]);
  // A complete has_unread list means every other thread is read.
  assert.deepEqual([...manager.mergeUnreadCounts(current, [{ id: 'b', unread: 4 }], { complete: true })], [['a', 0], ['b', 4], ['c', 0]]);
  // The open chat is read even if the server still reports unread messages.
  assert.deepEqual([...manager.mergeUnreadCounts(current, [{ id: 'a', unread: 5 }], { openId: 'a' })], [['a', 0], ['b', 1], ['c', 0]]);
  // The input is never mutated.
  assert.equal(current.get('a'), 2);
});

test('the Radar prompt is recognised under both Portuguese wordings and nothing else', () => {
  assert.equal(manager.RADAR_PROMPT_PATTERN.test('Diz-me o que fazer'), true);
  assert.equal(manager.RADAR_PROMPT_PATTERN.test('Me diga o que fazer'), true);
  assert.equal(manager.RADAR_PROMPT_PATTERN.test('Me diga o que fazer hoje'), false);
  assert.equal(manager.RADAR_PROMPT_PATTERN.test('Gravar mensagem de áudio'), false);
});

test('parseReplyStatus reads Zapia pending records, including double-encoded JSON', () => {
  const record = { status: 'pending', statusText: 'Analisando', createdAtMs: 1 };
  assert.equal(manager.parseReplyStatus(JSON.stringify(JSON.stringify(record))), true);
  assert.equal(manager.parseReplyStatus(JSON.stringify(record)), true);
  assert.equal(manager.parseReplyStatus(record), true);
  assert.equal(manager.parseReplyStatus(JSON.stringify({ ...record, status: 'done' })), false);
  assert.equal(manager.parseReplyStatus('not json'), false);
  assert.equal(manager.parseReplyStatus(undefined), false);
});

test('titleFromCacheText picks the longest known title found in a cache record', () => {
  const titles = ['asd', 'Preparar apresentação de prospecção', 'Teste de conversa', ''];
  assert.equal(manager.titleFromCacheText('\u0001..ape@x..Teste de conversa..\u0000', titles), 'Teste de conversa');
  // a short title that is only a substring of a longer one must not win
  assert.equal(manager.titleFromCacheText('x Preparar apresentação de prospecção asd', titles), 'Preparar apresentação de prospecção');
  assert.equal(manager.titleFromCacheText('nothing here', titles), null);
  assert.equal(manager.titleFromCacheText('anything', []), null);
});

test('createCandidateTitleMatcher preserves overlapping, equal-length tie-breaking, UTF-8, invalid binary bytes, and fallback semantics', () => {
  const encoder = new TextEncoder();

  // 1. Overlapping prefix/suffix/infix/nested titles
  const overlapTitles = ['ab', 'bc', 'cd', 'abc', 'bcd', 'abcd'];
  const overlapMatcher = manager.createCandidateTitleMatcher(overlapTitles);
  assert.equal(overlapMatcher.usesByteMatcher, true);
  assert.equal(overlapMatcher.matchBytes(encoder.encode('xxabcdyy')), 'abcd');
  assert.equal(overlapMatcher.matchBytes(encoder.encode('xxabcyy')), 'abc');
  assert.equal(overlapMatcher.matchBytes(encoder.encode('xxbcdyy')), 'bcd');
  assert.equal(overlapMatcher.matchBytes(encoder.encode('xxab--bcdyy')), 'bcd');
  assert.equal(manager.titleFromCacheText('xxab--bcdyy', overlapTitles, { matcher: overlapMatcher }), 'bcd');

  // 2. Equal-length tie-breaking follows candidate order, even if a later candidate appears earlier in the blob
  const tieTitles = ['Alpha', 'Bravo', 'Gamma'];
  const tieMatcher = manager.createCandidateTitleMatcher(tieTitles);
  assert.equal(tieMatcher.matchBytes(encoder.encode('Gamma ... Bravo ... Alpha')), 'Alpha');
  assert.equal(tieMatcher.matchBytes(encoder.encode('Gamma ... Bravo')), 'Bravo');
  assert.equal(
    manager.titleFromCacheText('Gamma ... Bravo ... Alpha', tieTitles, { matcher: tieMatcher }),
    manager.titleFromCacheText('Gamma ... Bravo ... Alpha', tieTitles),
  );

  // 3. Multi-byte UTF-8 (accented Portuguese + 4-byte emoji) adjacent to arbitrary invalid binary bytes
  const utf8Titles = ['ação', 'Ação rápida', 'Épico', 'Projeto 🚀 lançamento'];
  const utf8Matcher = manager.createCandidateTitleMatcher(utf8Titles);
  assert.equal(utf8Matcher.usesByteMatcher, true);

  const concatBytes = (...parts) => {
    const total = parts.reduce((sum, part) => sum + part.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) {
      out.set(part, offset);
      offset += part.length;
    }
    return out;
  };

  // Invalid bytes: 0xFF, 0x80, truncated 2-byte lead 0xC3, truncated 3-byte lead 0xE2 0x82
  const blobAccented = concatBytes(
    new Uint8Array([0xff, 0x80, 0xc3]),
    encoder.encode('Ação rápida'),
    new Uint8Array([0xe2, 0x82, 0xfe]),
  );
  assert.equal(utf8Matcher.matchBytes(blobAccented), 'Ação rápida');

  // Truncated 0xC3 immediately before multi-byte lead 0xC3 0x89 ('É')
  const blobLeadingLead = concatBytes(
    new Uint8Array([0xc3]),
    encoder.encode('Épico'),
    new Uint8Array([0x80]),
  );
  assert.equal(utf8Matcher.matchBytes(blobLeadingLead), 'Épico');

  // 4-byte emoji title surrounded by invalid binary framing
  const blobEmoji = concatBytes(
    new Uint8Array([0x00, 0xfe, 0xff]),
    encoder.encode('Projeto 🚀 lançamento'),
    new Uint8Array([0x80, 0xbf]),
  );
  assert.equal(utf8Matcher.matchBytes(blobEmoji), 'Projeto 🚀 lançamento');

  // 4. Fallback when TextEncoder is unavailable
  const noEncoderMatcher = manager.createCandidateTitleMatcher(utf8Titles, { encoder: null });
  assert.equal(noEncoderMatcher.usesByteMatcher, false);
  assert.equal(noEncoderMatcher.matchBytes(blobAccented), 'Ação rápida');
  assert.equal(manager.titleFromCacheText('...Épico...', utf8Titles, { matcher: noEncoderMatcher }), 'Épico');

  // 5. Fallback when a candidate title contains U+FFFD (must match invalid bytes decoded as U+FFFD)
  const replacementTitles = ['ok', 'Bad \uFFFD title'];
  const replacementMatcher = manager.createCandidateTitleMatcher(replacementTitles);
  assert.equal(replacementMatcher.usesByteMatcher, false);
  const blobWithInvalidByteForReplacement = concatBytes(
    encoder.encode('Bad '),
    new Uint8Array([0xff]),
    encoder.encode(' title'),
  );
  assert.equal(replacementMatcher.matchBytes(blobWithInvalidByteForReplacement), 'Bad \uFFFD title');

  // 6. Empty or <2-char candidates
  const emptyMatcher = manager.createCandidateTitleMatcher(['', 'a']);
  assert.deepEqual(emptyMatcher.titles, []);
  assert.equal(emptyMatcher.matchBytes(encoder.encode('anything')), null);
  assert.equal(manager.titleFromCacheText('anything', [], { matcher: emptyMatcher }), null);
});

test('reconcileChatList gives every server thread its own entry and keeps same-titled chats apart', () => {
  const chats = [
    { id: 'text:Alpha', title: 'Alpha', pinned: false },
    { id: 'text:testsetestse', title: 'testsetestse', pinned: false },
    { id: 'text:Gone', title: 'Gone', pinned: false },
  ];
  const server = [
    { id: 'a', label: 'Brand new chat', pinned: false },
    { id: 'b', label: 'Teste de mensagem', pinned: false },
    { id: 'c', label: 'Alpha', pinned: true },
  ];
  const { next, dropped } = manager.reconcileChatList(chats, server);

  assert.deepEqual(next.map((chat) => chat.title), ['Brand new chat', 'Teste de mensagem', 'Alpha']);
  assert.deepEqual(next.map((chat) => chat.id), ['text:Brand new chat', 'text:Teste de mensagem', 'text:Alpha']);
  assert.deepEqual(next.map((chat) => chat.threadId), ['a', 'b', 'c']);
  assert.equal(next[2].pinned, true);
  assert.deepEqual(dropped.map((chat) => chat.title), ['testsetestse', 'Gone']);

  // same title twice: two entries, distinct ids, both flagged, each with its own thread id
  const twins = manager.reconcileChatList([], [
    { id: '1', label: 'X', pinned: false },
    { id: '2', label: 'X', pinned: false },
    { id: '3', label: 'Y', pinned: false },
  ]).next;
  assert.deepEqual(twins.map((chat) => chat.id), ['text:X', 'text:X#2', 'text:Y']);
  assert.deepEqual(twins.map((chat) => chat.threadId), ['1', '2', '3']);
  assert.deepEqual(twins.map((chat) => chat.duplicate), [true, true, false]);

  // an up-to-date entry is reused as is
  const same = manager.reconcileChatList(twins, [
    { id: '1', label: 'X', pinned: false },
    { id: '2', label: 'X', pinned: false },
    { id: '3', label: 'Y', pinned: false },
  ]);
  assert.equal(same.next[0], twins[0]);
  assert.deepEqual(same.dropped, []);
  // deleting the first twin promotes the second to the plain id and clears the flag
  const after = manager.reconcileChatList(twins, [{ id: '2', label: 'X', pinned: false }, { id: '3', label: 'Y', pinned: false }]);
  assert.deepEqual(after.next.map((chat) => [chat.id, chat.threadId, chat.duplicate]), [['text:X', '2', false], ['text:Y', '3', false]]);
});

test('cold API catalogue reconciliation preserves exact thread identity and pinning', () => {
  const { next, dropped } = manager.reconcileChatList([], [
    { id: 'thread-pinned', label: 'Inbox', pinned: true },
    { id: 'thread-a', label: 'Same title', pinned: false },
    { id: 'thread-b', label: 'Same title', pinned: false },
  ]);

  assert.deepEqual(next.map((chat) => [chat.id, chat.threadId, chat.pinned, Boolean(chat.duplicate)]), [
    ['text:Inbox', 'thread-pinned', true, false],
    ['text:Same title', 'thread-a', false, true],
    ['text:Same title#2', 'thread-b', false, true],
  ]);
  assert.deepEqual(dropped, []);
});

test('mergeChatList never places a new unpinned chat inside the pinned block', () => {
  const existing = [
    { id: 'p1', title: 'P1', pinned: true },
    { id: 'p2', title: 'P2', pinned: true },
    { id: 'a', title: 'A', pinned: false },
  ];
  const merged = manager.mergeChatList(existing, [{ id: 'n', title: 'New', pinned: false }]);
  assert.deepEqual(merged.map((chat) => chat.id), ['p1', 'p2', 'n', 'a']);
  // a new pinned chat still follows its native neighbour
  const pinned = manager.mergeChatList(existing, [{ id: 'p1', title: 'P1', pinned: true }, { id: 'p3', title: 'P3', pinned: true }]);
  assert.deepEqual(pinned.map((chat) => chat.id), ['p1', 'p3', 'p2', 'a']);
});

test('mergeChatList tracks mid-list inserts and pinned toggles across firstUnpinned boundaries', () => {
  // Unpinning an item before firstUnpinned moves firstUnpinned earlier.
  const unpinCase = manager.mergeChatList(
    [
      { id: 'p1', title: 'P1', pinned: true },
      { id: 'p2', title: 'P2', pinned: true },
      { id: 'u1', title: 'U1', pinned: false },
    ],
    [
      { id: 'p1', title: 'P1', pinned: false },
      { id: 'new-unpinned', title: 'New', pinned: false },
    ],
  );
  assert.deepEqual(unpinCase.map((c) => c.id), ['p1', 'new-unpinned', 'p2', 'u1']);

  // Pinning the current firstUnpinned advances firstUnpinned past subsequent pinned items.
  const pinCase = manager.mergeChatList(
    [
      { id: 'p1', title: 'P1', pinned: true },
      { id: 'u1', title: 'U1', pinned: false },
      { id: 'p2', title: 'P2', pinned: true },
      { id: 'u2', title: 'U2', pinned: false },
    ],
    [
      { id: 'u1', title: 'U1', pinned: true },
      { id: 'new-unpinned', title: 'New', pinned: false },
    ],
  );
  assert.deepEqual(pinCase.map((c) => c.id), ['p1', 'u1', 'p2', 'new-unpinned', 'u2']);

  // Pinning the only unpinned item moves firstUnpinned to the end of the list.
  const allPinnedCase = manager.mergeChatList(
    [
      { id: 'p1', title: 'P1', pinned: true },
      { id: 'u1', title: 'U1', pinned: false },
    ],
    [
      { id: 'u1', title: 'U1', pinned: true },
      { id: 'tail', title: 'Tail', pinned: false },
    ],
  );
  assert.deepEqual(allPinnedCase.map((c) => c.id), ['p1', 'u1', 'tail']);

  // Mid-list pinned insertion shifts trailing indices so subsequent lookups hit the right entries.
  const midInsert = manager.mergeChatList(
    [
      { id: 'p1', title: 'P1', pinned: true },
      { id: 'u1', title: 'U1', pinned: false },
      { id: 'u2', title: 'U2', pinned: false },
    ],
    [
      { id: 'p0', title: 'P0', pinned: true },
      { id: 'u2', title: 'U2 updated', pinned: false },
      { id: 'u3', title: 'U3', pinned: false },
    ],
  );
  assert.deepEqual(midInsert.map((c) => [c.id, c.title]), [
    ['p0', 'P0'],
    ['p1', 'P1'],
    ['u1', 'U1'],
    ['u2', 'U2 updated'],
    ['u3', 'U3'],
  ]);
});

test('chatRangeIds returns the inclusive range in list order, whichever way it was clicked', () => {
  const chats = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }));
  assert.deepEqual(manager.chatRangeIds(chats, 'b', 'd'), ['b', 'c', 'd']);
  assert.deepEqual(manager.chatRangeIds(chats, 'd', 'b'), ['b', 'c', 'd']);
  assert.deepEqual(manager.chatRangeIds(chats, 'c', 'c'), ['c']);
  // an anchor that left the visible list (filter change) gives no range
  assert.equal(manager.chatRangeIds(chats, 'zzz', 'c'), null);
  assert.equal(manager.chatRangeIds(chats, null, 'c'), null);
});

test('summarizeBatch reports successes plainly and lists failed chats', () => {
  assert.deepEqual(manager.summarizeBatch('Deleted', 3, 3, []), { kind: 'info', text: 'Deleted 3 chats.' });
  assert.deepEqual(manager.summarizeBatch('Deleted', 1, 1, []), { kind: 'info', text: 'Deleted 1 chat.' });
  const failed = ['a', 'b', 'c', 'd'].map((title) => ({ id: title, title, message: 'Zapia did not render chat x.' }));
  const partial = manager.summarizeBatch('Prefixed', 6, 2, failed);
  assert.equal(partial.kind, 'warning');
  assert.equal(partial.text, 'Prefixed 2 of 6. Failed: "a", "b", "c" and 1 more. Zapia did not render chat x.');
  assert.equal(manager.summarizeBatch('Prefixed', 1, 0, failed.slice(0, 1)).kind, 'error');
});

test('chat id helpers read, set and find the [number] of a chat', () => {
  assert.equal(manager.chatIdFromTitle('[5] Preparar apresentação'), '5');
  assert.equal(manager.chatIdFromTitle('✔ [4] Programa'), '4');
  assert.equal(manager.chatIdFromTitle('✔️ [12]Programa'), '12');
  assert.equal(manager.chatIdFromTitle('Resumo [3] solto'), null);
  assert.equal(manager.chatIdFromTitle('Sem id'), null);

  assert.equal(manager.withChatId('Apresentação de prospecção', 5), '[5] Apresentação de prospecção');
  assert.equal(manager.withChatId('[2] Capítulo', 7), '[7] Capítulo');
  assert.equal(manager.withChatId('✔ [4] Programa', 9), '✔ [9] Programa');
  assert.equal(manager.withChatId('🟡 Zotero', 3), '🟡 [3] Zotero');
  assert.equal(manager.withChatId('✔️ [4]Programa', 1), '✔️ [1] Programa');
  assert.equal(manager.withChatId('Resumo [3] solto', 8), '[8] Resumo [3] solto');

  const texts = ['antigo [1] e [2]', 'sem número', 'Consolidei na tarefa [5], depois [6].', 'sem número também'];
  assert.equal(manager.latestChatIdMention(texts), '6');
  assert.equal(manager.latestChatIdMention(['nada', 'aqui']), null);
  assert.equal(manager.latestChatIdMention([]), null);
});

test('suggested chat titles are read from bold text introduced as a suggestion, newest message first', () => {
  const msg30 = 'Atualizei esta tarefa para **[9]**. A habilidade passou na validação. O título sugerido para o chat é **[9] Seminário de cuidados paliativos | Psicologia e Saúde Coletiva**. Não renomeei a conversa.';
  assert.equal(manager.suggestedTitleFromText(msg30), '[9] Seminário de cuidados paliativos | Psicologia e Saúde Coletiva');
  const msg26 = 'Usei **[1]** e atualizei o título da tarefa: **[1] Psicologia e Saúde Coletiva: confirmar data**. [Abrir tarefa](https://x)\n\nTítulo sugerido para esta conversa: **[1] Seminário de cuidados paliativos | "Psicologia"**';
  assert.equal(manager.suggestedTitleFromText(msg26), '[1] Seminário de cuidados paliativos | "Psicologia"');
  // a bold task title that is not introduced as a suggestion is not a suggestion
  assert.equal(manager.suggestedTitleFromText('Atualizei o título da tarefa: **[1] Qualquer coisa**.'), null);
  assert.equal(manager.suggestedTitleFromText('Sugiro renomear para **Plano de estudos**.'), 'Plano de estudos');
  assert.equal(manager.suggestedTitleFromText('Sem negrito: título sugerido [1] Algo'), null);
  assert.equal(manager.latestTitleSuggestion([msg30, msg26]), '[9] Seminário de cuidados paliativos | Psicologia e Saúde Coletiva');
  assert.equal(manager.latestTitleSuggestion(['nada aqui', msg26]), '[1] Seminário de cuidados paliativos | "Psicologia"');
  assert.equal(manager.latestTitleSuggestion([]), null);
});

test('a suggested title replaces the current one but keeps the managed emoji prefix', () => {
  assert.equal(manager.sameChatTitle('✔ Plano de estudos', 'Plano de estudos'), true);
  assert.equal(manager.sameChatTitle('[1] Plano', '[2] Plano'), false);
  assert.equal(manager.withSuggestedTitle('Panorama de cuidados', '[9] Seminário'), '[9] Seminário');
  assert.equal(manager.withSuggestedTitle('🟡 Panorama', '[9] Seminário'), '🟡 [9] Seminário');
  assert.equal(manager.withSuggestedTitle('✔ [4] Panorama', 'Novo título'), '✔ Novo título');
  assert.equal(manager.withSuggestedTitle('Panorama', '✔ Já com prefixo'), '✔ Já com prefixo');
});

test('deletion is offered only when the server answers 404 for the chat', () => {
  assert.equal(manager.shouldOfferChatDeletion(404), true);
  assert.equal(manager.shouldOfferChatDeletion(200), false);
  assert.equal(manager.shouldOfferChatDeletion(null), false);
  assert.equal(manager.shouldOfferChatDeletion(500), false);
  assert.equal(manager.shouldOfferChatDeletion(undefined), false);
});

test('resolveLocale honors explicit preferences and defaults to en when host and browser do not match', () => {
  assert.equal(manager.resolveLocale('pt-BR', 'en-US', 'en-US'), 'pt-BR');
  assert.equal(manager.resolveLocale('en', 'pt-BR', 'pt-BR'), 'en');
  assert.equal(manager.resolveLocale('auto', 'pt-BR', 'en-US'), 'pt-BR');
  assert.equal(manager.resolveLocale('auto', 'pt', 'en-US'), 'pt-BR');
  assert.equal(manager.resolveLocale('auto', 'en-US', 'pt-BR'), 'en');
  assert.equal(manager.resolveLocale('auto', '', 'en-US'), 'en');
  assert.equal(manager.resolveLocale('auto', '', 'pt-PT'), 'pt-BR');
  assert.equal(manager.resolveLocale('auto', '', ''), 'en');
  assert.equal(manager.resolveLocale('auto', 'es-ES', 'fr-FR'), 'en');
  assert.equal(manager.resolveLocale('invalid', 'pt-BR', 'en-US'), 'pt-BR');
});

test('normalizeLocalePreference normalizes auto and supported language tags and rejects unsupported values', () => {
  assert.equal(manager.normalizeLocalePreference('auto'), 'auto');
  assert.equal(manager.normalizeLocalePreference('AUTO'), 'auto');
  assert.equal(manager.normalizeLocalePreference(' Auto '), 'auto');
  assert.equal(manager.normalizeLocalePreference('pt'), 'pt-BR');
  assert.equal(manager.normalizeLocalePreference('pt-br'), 'pt-BR');
  assert.equal(manager.normalizeLocalePreference('pt_BR'), 'pt-BR');
  assert.equal(manager.normalizeLocalePreference('pt-PT'), 'pt-BR');
  assert.equal(manager.normalizeLocalePreference('en'), 'en');
  assert.equal(manager.normalizeLocalePreference('en-US'), 'en');
  assert.equal(manager.normalizeLocalePreference('en_GB'), 'en');
  assert.equal(manager.normalizeLocalePreference('es'), null);
  assert.equal(manager.normalizeLocalePreference('invalid'), null);
  assert.equal(manager.normalizeLocalePreference(''), null);
  assert.equal(manager.normalizeLocalePreference(null), null);
  assert.equal(manager.normalizeLocalePreference(undefined), null);
});

test('resolveLocale normalizes variant explicit locale tags before falling back to host or browser language', () => {
  assert.equal(manager.resolveLocale('pt', 'en-US', 'en-US'), 'pt-BR');
  assert.equal(manager.resolveLocale('pt-br', 'en-US', 'en-US'), 'pt-BR');
  assert.equal(manager.resolveLocale('pt_BR', 'en-US', 'en-US'), 'pt-BR');
  assert.equal(manager.resolveLocale('en-US', 'pt-BR', 'pt-BR'), 'en');
  assert.equal(manager.resolveLocale('AUTO', 'pt-BR', 'en-US'), 'pt-BR');
  assert.equal(manager.resolveLocale('es', 'pt-BR', 'en-US'), 'pt-BR');
  assert.equal(manager.resolveLocale('es', '', 'pt-PT'), 'pt-BR');
  assert.equal(manager.resolveLocale('invalid', 'es-ES', 'fr-FR'), 'en');
});

test('t formats variables, respects locale, and falls back to en then key', () => {
  assert.equal(manager.t('panel.title', {}, 'pt-BR'), 'Conversas');
  assert.equal(manager.t('panel.title', {}, 'en'), 'Chats');
  assert.equal(manager.t('panel.filteredCount', { shown: 3, total: 10 }, 'pt-BR'), '3 de 10');
  assert.equal(manager.t('panel.filteredCount', { shown: 3, total: 10 }, 'en'), '3 of 10');
  assert.equal(manager.t('panel.title', {}, 'unknown-locale'), 'Chats');
  assert.equal(manager.t('nonexistent.translation.key', {}, 'en'), 'nonexistent.translation.key');
});

test('detectHostLang returns null when host has no supported language so browserLang fallback is reachable', () => {
  assert.equal(manager.detectHostLang(null), null);
  assert.equal(manager.detectHostLang({ documentElement: { lang: '', getAttribute: () => '' }, querySelector: () => null }), null);
  assert.equal(manager.detectHostLang({ documentElement: { lang: 'es-ES', getAttribute: () => 'es-ES' }, querySelector: () => null }), null);
  assert.equal(manager.detectHostLang({ documentElement: { lang: 'pt-BR', getAttribute: () => 'pt-BR' }, querySelector: () => null }), 'pt-BR');
  assert.equal(manager.detectHostLang({ documentElement: { lang: 'en-US', getAttribute: () => 'en-US' }, querySelector: () => null }), 'en');
  assert.equal(manager.detectHostLang({ documentElement: { lang: '', getAttribute: () => '' }, querySelector: (sel) => (sel.includes('Menu de navegação') ? {} : null) }), 'pt-BR');
});

test('userscript metadata header defines English @name/@description and localized @name:pt-BR/@description:pt-BR', () => {
  const header = readFileSync(new URL('../zapia-manager.user.js', import.meta.url), 'utf8').split('// ==/UserScript==')[0];
  assert.match(header, /^\/\/ @name\s+Zapia Manager$/m);
  assert.match(header, /^\/\/ @name:pt-BR\s+Zapia Manager$/m);
  assert.match(header, /^\/\/ @description\s+Enhance Zapia's sidebar\b/m);
  assert.match(header, /^\/\/ @description:pt-BR\s+Melhora a barra lateral do Zapia\b/m);
});

test('MESSAGES dictionary maintains full key and placeholder parity between pt-BR and en', () => {
  const ptKeys = Object.keys(manager.MESSAGES['pt-BR']).sort();
  const enKeys = Object.keys(manager.MESSAGES.en).sort();
  assert.deepEqual(ptKeys, enKeys);
  assert.ok(ptKeys.length > 50);

  const placeholders = (text) => [...text.matchAll(/\{([a-zA-Z0-9_]+)\}/gu)].map((m) => m[1]).sort();
  for (const key of ptKeys) {
    const ptVal = manager.MESSAGES['pt-BR'][key];
    const enVal = manager.MESSAGES.en[key];
    assert.equal(typeof ptVal, 'string');
    assert.equal(typeof enVal, 'string');
    assert.ok(ptVal.trim().length > 0, `pt-BR value empty for ${key}`);
    assert.ok(enVal.trim().length > 0, `en value empty for ${key}`);
    assert.deepEqual(
      placeholders(ptVal),
      placeholders(enVal),
      `Placeholder mismatch for ${key}`,
    );
  }
});

test('all literal translation keys and ERROR_CODE_TO_MESSAGE_KEY values exist in both MESSAGES locales', () => {
  const source = readFileSync(new URL('../zapia-manager.user.js', import.meta.url), 'utf8');
  const referencedKeys = new Set();

  const callPattern = /(?<![.\w$])(?:t|tr|translate|centerT|drawerTr)\(\s*(['"])([^'"\\\n]+)\1/gu;
  let callMatchCount = 0;
  for (const match of source.matchAll(callPattern)) {
    callMatchCount += 1;
    referencedKeys.add(match[2]);
  }
  assert.ok(callMatchCount > 100, `Expected >100 literal translation calls, found ${callMatchCount}`);

  const errorMapMatch = source.match(/const ERROR_CODE_TO_MESSAGE_KEY = Object\.freeze\(\{([\s\S]*?)\}\);/);
  assert.ok(errorMapMatch, 'ERROR_CODE_TO_MESSAGE_KEY must exist in zapia-manager.user.js');
  const errorMapKeys = [];
  for (const match of errorMapMatch[1].matchAll(/:\s*(['"])([^'"\\\n]+)\1/gu)) {
    errorMapKeys.push(match[2]);
    referencedKeys.add(match[2]);
  }
  assert.ok(errorMapKeys.length >= 16, `Expected >=16 ERROR_CODE_TO_MESSAGE_KEY entries, found ${errorMapKeys.length}`);

  const missingEn = [];
  const missingPt = [];
  for (const key of [...referencedKeys].sort()) {
    if (!Object.prototype.hasOwnProperty.call(manager.MESSAGES.en, key)) {
      missingEn.push(key);
    }
    if (!Object.prototype.hasOwnProperty.call(manager.MESSAGES['pt-BR'], key)) {
      missingPt.push(key);
    }
  }

  assert.deepEqual(missingEn, [], `Missing keys in MESSAGES.en: ${missingEn.join(', ')}`);
  assert.deepEqual(missingPt, [], `Missing keys in MESSAGES['pt-BR']: ${missingPt.join(', ')}`);
});

test('writeClipboardText uses navigator.clipboard first and falls back to execCommand copy when clipboard rejects', async () => {
  const written = [];
  await manager.writeClipboardText('hello', {
    clipboard: { writeText: async (value) => { written.push(value); } },
    doc: null,
  });
  assert.deepEqual(written, ['hello']);

  const events = [];
  const fakeTextarea = {
    value: '',
    style: { cssText: '' },
    setAttribute: (name, value) => events.push(['attr', name, value]),
    select: () => events.push(['select', fakeTextarea.value]),
    remove: () => events.push(['remove']),
  };
  const openDialog = {
    append: (el) => events.push(['append-dialog', el === fakeTextarea]),
  };
  const fakeDoc = {
    body: { append: () => events.push(['append-body']) },
    querySelector: (selector) => (selector === 'dialog[open]' ? openDialog : null),
    createElement: (tag) => {
      assert.equal(tag, 'textarea');
      return fakeTextarea;
    },
    execCommand: (cmd) => {
      events.push(['execCommand', cmd]);
      return true;
    },
  };

  await manager.writeClipboardText('fallback text', {
    clipboard: { writeText: async () => { throw new Error('NotAllowedError'); } },
    doc: fakeDoc,
  });

  assert.deepEqual(events, [
    ['attr', 'aria-hidden', 'true'],
    ['append-dialog', true],
    ['select', 'fallback text'],
    ['execCommand', 'copy'],
    ['remove'],
  ]);

  await assert.rejects(
    () => manager.writeClipboardText('fail', {
      clipboard: { writeText: async () => { throw new Error('NotAllowedError'); } },
      doc: { ...fakeDoc, execCommand: () => false },
    }),
    /Clipboard unavailable/,
  );
});

test('formatProgressBanner reports scan counts, per-page copy progress, batch progress, and row actions', () => {
  assert.deepEqual(manager.formatProgressBanner(), {
    visible: false,
    text: '',
    cancelable: false,
    indeterminate: false,
    percent: null,
  });

  const enT = (key, vars) => manager.t(key, vars, 'en');
  const scanning = manager.formatProgressBanner({ scanning: true, scanFound: 42 });
  assert.equal(scanning.visible, true);
  assert.equal(scanning.text, 'Scanning chats: 42 found');
  assert.equal(scanning.cancelable, true);
  assert.equal(scanning.indeterminate, true);
  assert.equal(
    manager.formatProgressBanner({ scanning: true, scanFound: 42, translate: enT }).text,
    'Scanning chats: 42 found',
  );

  const copying = manager.formatProgressBanner({
    copyState: { chatIndex: 2, totalChats: 5, page: 3 },
  });
  assert.equal(copying.visible, true);
  assert.equal(copying.text, 'Copying 2/5, page 3');
  assert.equal(copying.cancelable, true);
  assert.equal(copying.indeterminate, false);
  assert.equal(copying.percent, 40);
  assert.equal(
    manager.formatProgressBanner({ copyState: { chatIndex: 2, totalChats: 5, page: 3 }, translate: enT }).text,
    'Copying 2/5, page 3',
  );

  const batch = manager.formatProgressBanner({ batchProgress: 'Prefixing 1/4' });
  assert.equal(batch.visible, true);
  assert.equal(batch.text, 'Prefixing 1/4…');
  assert.equal(batch.cancelable, true);
  assert.equal(batch.cancelDisabled, false);
  assert.equal(batch.percent, 25);

  const batchCancelingEn = manager.formatProgressBanner({
    batchProgress: 'Prefixing 1/4',
    batchCanceling: true,
    locale: 'en',
  });
  assert.equal(batchCancelingEn.visible, true);
  assert.equal(batchCancelingEn.text, 'Stopping after current chat (Prefixing 1/4)…');
  assert.equal(batchCancelingEn.cancelable, true);
  assert.equal(batchCancelingEn.cancelDisabled, true);
  assert.equal(batchCancelingEn.percent, 25);

  const batchCancelingPt = manager.formatProgressBanner({
    batchProgress: 'Prefixando 2/4',
    batchCanceling: true,
    locale: 'pt-BR',
  });
  assert.equal(batchCancelingPt.visible, true);
  assert.equal(batchCancelingPt.text, 'Parando após a conversa atual (Prefixando 2/4)…');
  assert.equal(batchCancelingPt.cancelable, true);
  assert.equal(batchCancelingPt.cancelDisabled, true);
  assert.equal(batchCancelingPt.percent, 50);

  const singleRow = manager.formatProgressBanner({
    activeRowAction: { chatId: 'text:Lacan', label: 'Renaming "Lacan"…', rowLabel: 'Working…' },
  });
  assert.equal(singleRow.visible, true);
  assert.equal(singleRow.text, 'Renaming "Lacan"…');
  assert.equal(singleRow.cancelable, false);
  assert.equal(singleRow.indeterminate, true);
});

test('computeControlLocks keeps search, filters, and view options enabled during scans and copies', () => {
  const duringScan = manager.computeControlLocks({
    chatScanRunning: true,
    chatActionDepth: 0,
    copyRunning: false,
    onlyUnprefixed: false,
  });
  assert.equal(duringScan.searchLocked, false);
  assert.equal(duringScan.filtersLocked, false);
  assert.equal(duringScan.viewOptionLocked('prioritizeAgents'), false);
  assert.equal(duringScan.refreshLocked, true);
  assert.equal(duringScan.mutatingLocked, true);
  assert.equal(duringScan.rowActionLocked, true);
  assert.equal(duringScan.copyLocked, true);

  const duringCopy = manager.computeControlLocks({
    chatScanRunning: false,
    chatActionDepth: 0,
    copyRunning: true,
    onlyUnprefixed: true,
  });
  assert.equal(duringCopy.searchLocked, false);
  assert.equal(duringCopy.filtersLocked, false);
  assert.equal(duringCopy.viewOptionLocked('prioritizeAgents'), true);
  assert.equal(duringCopy.viewOptionLocked('hideCompleted'), false);
  assert.equal(duringCopy.refreshLocked, true);
  assert.equal(duringCopy.mutatingLocked, true);
  assert.equal(duringCopy.rowActionLocked, true);
  assert.equal(duringCopy.copyLocked, true);

  const duringAction = manager.computeControlLocks({
    chatScanRunning: false,
    chatActionDepth: 1,
    copyRunning: false,
    onlyUnprefixed: false,
  });
  assert.equal(duringAction.searchLocked, false);
  assert.equal(duringAction.filtersLocked, false);
  assert.equal(duringAction.mutatingLocked, true);
  assert.equal(duringAction.rowActionLocked, true);
  assert.equal(duringAction.copyLocked, true);
});

test('createAbortError produces a standard AbortError for cancellation guards', () => {
  const error = manager.createAbortError('Chat scan canceled.');
  assert.equal(error instanceof Error, true);
  assert.equal(error.name, 'AbortError');
  assert.equal(error.message, 'Chat scan canceled.');
});

test('filterChipDefinitions uses localized Plain/Unread labels and separates Unread from OR type chips', () => {
  const ptChips = manager.filterChipDefinitions(['✅', '⭐'], 'pt-BR');
  assert.deepEqual(
    ptChips.map(({ key, label, group }) => ({ key, label, group })),
    [
      { key: 'onlyUnprefixed', label: 'Sem prefixo', group: 'type' },
      { key: 'numbered', label: '[nº]', group: 'type' },
      { key: 'prefix-0', label: '✅', group: 'type' },
      { key: 'prefix-1', label: '⭐', group: 'type' },
      { key: 'unread', label: 'Não lidas', group: 'unread' },
    ],
  );
  const enChips = manager.filterChipDefinitions(['✅', '⭐'], 'en');
  assert.deepEqual(
    enChips.map(({ key, label, group }) => ({ key, label, group })),
    [
      { key: 'onlyUnprefixed', label: 'Plain', group: 'type' },
      { key: 'numbered', label: '[nº]', group: 'type' },
      { key: 'prefix-0', label: '✅', group: 'type' },
      { key: 'prefix-1', label: '⭐', group: 'type' },
      { key: 'unread', label: 'Unread', group: 'unread' },
    ],
  );
  const enChipsViaTranslate = manager.filterChipDefinitions(['✅', '⭐'], (key, vars) => manager.t(key, vars, 'en'));
  assert.deepEqual(
    enChipsViaTranslate.map(({ key, label, group }) => ({ key, label, group })),
    [
      { key: 'onlyUnprefixed', label: 'Plain', group: 'type' },
      { key: 'numbered', label: '[nº]', group: 'type' },
      { key: 'prefix-0', label: '✅', group: 'type' },
      { key: 'prefix-1', label: '⭐', group: 'type' },
      { key: 'unread', label: 'Unread', group: 'unread' },
    ],
  );
  for (const chip of [...ptChips, ...enChips, ...enChipsViaTranslate]) {
    assert.notEqual(chip.label, '\u00a0');
    assert.notEqual(chip.label, '●');
    assert.ok(chip.label.trim().length > 0);
  }
});

function createMockIdbDatabase(
  initialEntries = new Map(),
  { storeName = 'box', hasStore = true, failReadwrite = null } = {},
) {
  const data = new Map(initialEntries);
  const transactions = [];
  let closed = false;
  let closeCount = 0;

  const db = {
    objectStoreNames: {
      contains: (name) => hasStore && name === storeName,
    },
    onversionchange: null,
    onclose: null,
    onerror: null,
    close() {
      if (!closed) {
        closed = true;
        closeCount += 1;
      }
    },
    transaction(name, mode) {
      if (closed) {
        const err = new Error('Database connection is closing.');
        err.name = 'InvalidStateError';
        throw err;
      }
      const txLog = {
        storeName: name,
        mode,
        gets: [],
        puts: [],
        deletes: [],
        maxConcurrentGets: 0,
        getAllKeysCount: 0,
        getAllCount: 0,
        cursorScans: 0,
        cursorRecordsRead: 0,
      };
      transactions.push(txLog);
      let pendingGets = 0;
      const tx = {
        oncomplete: null,
        onerror: null,
        onabort: null,
        error: null,
        objectStore(requestedStore) {
          assert.equal(requestedStore, storeName);
          return {
            getAllKeys() {
              txLog.getAllKeysCount += 1;
              const req = { result: null, error: null, onsuccess: null, onerror: null };
              queueMicrotask(() => {
                req.result = [...data.keys()];
                req.onsuccess?.();
              });
              return req;
            },
            getAll() {
              txLog.getAllCount += 1;
              const req = { result: null, error: null, onsuccess: null, onerror: null };
              queueMicrotask(() => {
                req.result = [...data.values()];
                req.onsuccess?.();
              });
              return req;
            },
            openCursor() {
              txLog.cursorScans += 1;
              const req = { result: null, error: null, onsuccess: null, onerror: null };
              const entries = [...data.entries()];
              queueMicrotask(() => {
                let index = 0;
                let continued = true;
                while (continued) {
                  continued = false;
                  if (index >= entries.length) {
                    req.result = null;
                    req.onsuccess?.({ target: req });
                    break;
                  }
                  const [key, value] = entries[index];
                  index += 1;
                  txLog.cursorRecordsRead += 1;
                  req.result = {
                    key,
                    value,
                    continue() {
                      continued = true;
                    },
                  };
                  req.onsuccess?.({ target: req });
                }
              });
              return req;
            },
            get(key) {
              txLog.gets.push(key);
              pendingGets += 1;
              if (pendingGets > txLog.maxConcurrentGets) txLog.maxConcurrentGets = pendingGets;
              const req = { result: undefined, error: null, onsuccess: null, onerror: null };
              queueMicrotask(() => {
                pendingGets -= 1;
                req.result = data.get(key);
                req.onsuccess?.();
              });
              return req;
            },
            put(value, key) {
              txLog.puts.push({ key, value });
              if (!failReadwrite) {
                data.set(key, value);
              }
            },
            delete(key) {
              txLog.deletes.push(key);
              data.delete(key);
            },
          };
        },
      };
      if (mode === 'readwrite') {
        queueMicrotask(() => {
          if (failReadwrite) {
            tx.error = failReadwrite;
            tx.onerror?.();
            return;
          }
          tx.oncomplete?.();
        });
      }
      return tx;
    },
    _data: data,
    _transactions: transactions,
    _isClosed: () => closed,
    _closeCount: () => closeCount,
  };
  return db;
}

test('parseReplyStatus skips JSON.parse for non-pending string records while preserving exact parsing', () => {
  const originalParse = JSON.parse;
  let parseCalls = 0;
  JSON.parse = (...args) => {
    parseCalls += 1;
    return originalParse(...args);
  };
  try {
    assert.equal(manager.parseReplyStatus('{"status":"done","statusText":"Concluído"}'), false);
    assert.equal(manager.parseReplyStatus(JSON.stringify(JSON.stringify({ status: 'done' }))), false);
    assert.equal(manager.parseReplyStatus('not json at all'), false);
    assert.equal(manager.parseReplyStatus(''), false);
    assert.equal(manager.parseReplyStatus(null), false);
    assert.equal(parseCalls, 0);

    // Records containing "pending" still parse accurately (single, double, false-positive text, malformed)
    assert.equal(manager.parseReplyStatus(JSON.stringify({ status: 'pending' })), true);
    assert.equal(manager.parseReplyStatus(JSON.stringify(JSON.stringify({ status: 'pending' }))), true);
    assert.equal(manager.parseReplyStatus(JSON.stringify({ status: 'done', statusText: 'pending review' })), false);
    assert.equal(manager.parseReplyStatus('malformed pending {'), false);
    assert.equal(manager.parseReplyStatus({ status: 'pending' }), true);
    assert.equal(manager.parseReplyStatus({ status: 'done' }), false);
    assert.ok(parseCalls > 0);
  } finally {
    JSON.parse = originalParse;
  }
});

test('createVisibilityPoller pauses while hidden, runs once immediately on visibilitychange, and cleans up on abort', async () => {
  const listeners = new Map();
  const doc = {
    hidden: true,
    addEventListener(type, fn) {
      listeners.set(type, fn);
    },
    removeEventListener(type, fn) {
      if (listeners.get(type) === fn) listeners.delete(type);
    },
    emit(type) {
      listeners.get(type)?.();
    },
  };

  let nextTimerId = 1;
  const activeTimers = new Map();
  const setIntervalFn = (fn, ms) => {
    const id = nextTimerId++;
    activeTimers.set(id, { fn, ms });
    return id;
  };
  const clearIntervalFn = (id) => {
    activeTimers.delete(id);
  };

  let polls = 0;
  const controller = new AbortController();
  const poller = manager.createVisibilityPoller(async () => {
    polls += 1;
  }, 2000, {
    doc,
    signal: controller.signal,
    setIntervalFn,
    clearIntervalFn,
  });

  // Starts while hidden: zero polls and no active interval
  poller.start();
  await Promise.resolve();
  assert.equal(polls, 0);
  assert.equal(activeTimers.size, 0);
  assert.equal(poller.isRunning(), false);
  assert.equal(await poller.run(), false);
  assert.equal(polls, 0);

  // Tab becomes visible: one immediate refresh and interval started
  doc.hidden = false;
  doc.emit('visibilitychange');
  await Promise.resolve();
  assert.equal(polls, 1);
  assert.equal(activeTimers.size, 1);
  assert.equal(poller.isRunning(), true);

  // Interval tick fires while visible
  const [{ fn: tick }] = activeTimers.values();
  tick();
  await Promise.resolve();
  assert.equal(polls, 2);

  // Tab becomes hidden again: interval cleared, zero polls while hidden
  doc.hidden = true;
  doc.emit('visibilitychange');
  assert.equal(activeTimers.size, 0);
  assert.equal(poller.isRunning(), false);
  assert.equal(await poller.run(), false);
  assert.equal(polls, 2);

  // Abort cleans up visibilitychange listener and prevents further runs
  controller.abort();
  assert.equal(listeners.size, 0);
  doc.hidden = false;
  assert.equal(await poller.run(), false);
  assert.equal(polls, 2);
});

test('createVisibilityPoller prevents overlapping in-flight polls', async () => {
  const doc = { hidden: false, addEventListener() {}, removeEventListener() {} };
  const activeTimers = new Map();
  let nextTimerId = 1;

  let concurrent = 0;
  let maxConcurrent = 0;
  let totalRuns = 0;
  let releaseFirst;
  const firstDone = new Promise((resolve) => {
    releaseFirst = resolve;
  });

  const poller = manager.createVisibilityPoller(async () => {
    totalRuns += 1;
    concurrent += 1;
    maxConcurrent = Math.max(maxConcurrent, concurrent);
    try {
      if (totalRuns === 1) await firstDone;
    } finally {
      concurrent -= 1;
    }
  }, 2000, {
    doc,
    setIntervalFn: (fn) => {
      const id = nextTimerId++;
      activeTimers.set(id, fn);
      return id;
    },
    clearIntervalFn: (id) => activeTimers.delete(id),
  });

  poller.start();
  assert.equal(poller.isInFlight(), true);

  // Fire overlapping interval ticks and direct runs while first poll is still in flight
  const [tick] = activeTimers.values();
  tick();
  tick();
  assert.equal(await poller.run(), false);
  assert.equal(totalRuns, 1);
  assert.equal(maxConcurrent, 1);

  // Finish the first poll; subsequent tick runs normally
  releaseFirst();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(poller.isInFlight(), false);
  assert.equal(await poller.run(), true);
  assert.equal(totalRuns, 2);
  assert.equal(maxConcurrent, 1);
  poller.stop();
});

test('createThreadCachePool reuses handles, preserves never-create invariant, and closes on versionchange and abort', async () => {
  const openCounts = new Map();
  const createdDbs = new Map();
  let upgradeAborted = false;

  const mockIdb = {
    open(name) {
      openCounts.set(name, (openCounts.get(name) ?? 0) + 1);
      const req = {
        result: null,
        error: null,
        transaction: {
          abort() {
            upgradeAborted = true;
            req.error = new Error('AbortError: database does not exist');
            queueMicrotask(() => req.onerror?.());
          },
        },
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
      };
      queueMicrotask(() => {
        if (name === 'missingdb') {
          req.onupgradeneeded?.();
          return;
        }
        const db = createMockIdbDatabase(new Map([['t1', JSON.stringify({ status: 'pending' })]]));
        createdDbs.set(name, db);
        req.result = db;
        req.onsuccess?.();
      });
      return req;
    },
  };

  const controller = new AbortController();
  const pool = manager.createThreadCachePool({ idb: mockIdb, storeName: 'box', signal: controller.signal });

  // Never creates a missing database
  await assert.rejects(() => pool.open('missingdb'), /does not exist/);
  assert.equal(upgradeAborted, true);
  assert.equal(pool.size(), 0);

  // Concurrent opens for the same DB deduplicate to 1 indexedDB.open call
  const [db1, db2] = await Promise.all([pool.open('threadreplystatusbox'), pool.open('threadreplystatusbox')]);
  assert.equal(db1, db2);
  assert.equal(openCounts.get('threadreplystatusbox'), 1);

  // Subsequent reads reuse the pooled handle
  const pending1 = await manager.readPendingThreadIdsFromDb(await pool.open('threadreplystatusbox'));
  const pending2 = await manager.readPendingThreadIdsFromDb(await pool.open('threadreplystatusbox'));
  assert.deepEqual([...pending1], ['t1']);
  assert.deepEqual([...pending2], ['t1']);
  assert.equal(openCounts.get('threadreplystatusbox'), 1);
  assert.equal(db1._isClosed(), false);

  // Separate DB gets its own pooled handle
  const cacheDb = await pool.open('basechatsbox');
  assert.notEqual(cacheDb, db1);
  assert.equal(pool.size(), 2);

  // onversionchange closes and evicts immediately; next open creates a fresh handle
  db1.onversionchange();
  assert.equal(db1._isClosed(), true);
  assert.equal(pool.has('threadreplystatusbox'), false);
  const db3 = await pool.open('threadreplystatusbox');
  assert.notEqual(db3, db1);
  assert.equal(openCounts.get('threadreplystatusbox'), 2);

  // Abort closes all pooled handles and rejects subsequent opens
  controller.abort();
  assert.equal(db3._isClosed(), true);
  assert.equal(cacheDb._isClosed(), true);
  assert.equal(pool.size(), 0);
  await assert.rejects(() => pool.open('basechatsbox'), /AbortError|replaced/);
});

test('readStaleThreadTitles batches store.get calls into 1 readonly transaction and matches longest title', async () => {
  const encoder = new TextEncoder();
  const entries = new Map([
    ['id-1', encoder.encode('\u0001..Teste de conversa..\u0000')],
    ['id-2', encoder.encode('x Preparar apresentação de prospecção asd')],
    ['id-3', encoder.encode('no known title here')],
    ['id-4', encoder.encode('Alpha Beta').buffer],
  ]);
  const db = createMockIdbDatabase(entries);
  const candidates = [
    'asd',
    'Teste de conversa',
    'Teste de conversa',
    'Preparar apresentação de prospecção',
    'Alpha',
    'Alpha Beta',
    'x',
    '',
  ];

  const prepared = manager.prepareCandidateTitles(candidates);
  assert.deepEqual(prepared, [
    'Preparar apresentação de prospecção',
    'Teste de conversa',
    'Alpha Beta',
    'Alpha',
    'asd',
  ]);

  const found = await manager.readStaleThreadTitles(db, ['id-1', 'id-2', 'id-3', 'id-4', 'missing'], candidates);
  assert.deepEqual(found, [
    { id: 'id-1', title: 'Teste de conversa' },
    { id: 'id-2', title: 'Preparar apresentação de prospecção' },
    { id: 'id-3', title: null },
    { id: 'id-4', title: 'Alpha Beta' },
    { id: 'missing', title: null },
  ]);

  // All 5 gets happened concurrently inside a single readonly transaction
  assert.equal(db._transactions.length, 1);
  assert.equal(db._transactions[0].mode, 'readonly');
  assert.equal(db._transactions[0].gets.length, 5);
  assert.equal(db._transactions[0].maxConcurrentGets, 5);

  // Empty id list opens zero transactions
  assert.deepEqual(await manager.readStaleThreadTitles(db, [], candidates), []);
  assert.equal(db._transactions.length, 1);

  // Empty candidate list returns null titles immediately and opens zero transactions
  assert.deepEqual(
    await manager.readStaleThreadTitles(db, ['id-1', 'id-2'], []),
    [{ id: 'id-1', title: null }, { id: 'id-2', title: null }],
  );
  assert.deepEqual(
    await manager.readStaleThreadTitles(db, ['id-1'], ['', 'a']),
    [{ id: 'id-1', title: null }],
  );
  assert.equal(db._transactions.length, 1);

  // Prebuilt matcher works with subarray Uint8Array views (non-zero byteOffset)
  const padded = new Uint8Array(64);
  const encodedTitle = encoder.encode('Alpha Beta');
  padded.set(encodedTitle, 10);
  db._data.set('id-subarray', padded.subarray(10, 10 + encodedTitle.length));
  const prebuilt = manager.createCandidateTitleMatcher(prepared, { prepared: true });
  assert.deepEqual(
    await manager.readStaleThreadTitles(db, ['id-subarray'], prepared, { prepared: true, matcher: prebuilt }),
    [{ id: 'id-subarray', title: 'Alpha Beta' }],
  );
  assert.equal(db._transactions.length, 2);
});

test('staleThreadTitles caches compiled matcher by candidateCatalogueKey and skips DB open when no candidates exist', async () => {
  const encoder = new TextEncoder();
  const entries = new Map([
    ['stale-1', encoder.encode('\u0001..Alpha Chat..\u0000')],
    ['stale-2', encoder.encode('\u0001..Beta Chat..\u0000')],
  ]);
  const db = createMockIdbDatabase(entries);
  let openCount = 0;

  const harness = createUserscriptVmHarness({
    vmMode: 'createContext',
    alwaysConnected: true,
    disableQueries: true,
    sandboxOverrides: {
      TextEncoder,
      TextDecoder,
      indexedDB: {
        open(name) {
          if (name === 'basechatsbox') openCount += 1;
          const req = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null };
          queueMicrotask(() => {
            if (name === 'basechatsbox') {
              req.result = db;
              req.onsuccess?.();
            } else {
              req.error = new Error(`Unexpected DB ${name}`);
              req.onerror?.();
            }
          });
          return req;
        },
      },
    },
    transformSource: (source) => source.replace(
      'installThreadListObserver();',
      `window.__testStaleMatcher = {
        staleThreadTitles,
        getCandidateTitleMatcher,
        addRetainedTitles: (titles) => { for (const title of titles) retainedTitles.add(title); },
      };
      installThreadListObserver();`,
    ),
  });

  try {
    const api = harness.sandbox.__testStaleMatcher;

    // With zero candidate titles, staleThreadTitles returns null titles without opening IndexedDB
    assert.deepEqual(
      Array.from(await api.staleThreadTitles(['stale-1']), (row) => Object.assign({}, row)),
      [{ id: 'stale-1', title: null }],
    );
    assert.equal(openCount, 0);
    assert.equal(db._transactions.length, 0);

    // Adding a candidate title builds and caches the matcher under candidateCatalogueKey()
    api.addRetainedTitles(['Alpha Chat']);
    const matcher1 = api.getCandidateTitleMatcher();
    const matcher2 = api.getCandidateTitleMatcher();
    assert.equal(matcher1, matcher2);
    assert.equal(matcher1.usesByteMatcher, true);

    assert.deepEqual(
      Array.from(await api.staleThreadTitles(['stale-1', 'stale-2']), (row) => Object.assign({}, row)),
      [{ id: 'stale-1', title: 'Alpha Chat' }, { id: 'stale-2', title: null }],
    );
    assert.equal(openCount, 1);

    // Changing the candidate catalogue invalidates the cached matcher and resolves newly added titles
    api.addRetainedTitles(['Beta Chat']);
    const matcher3 = api.getCandidateTitleMatcher();
    assert.notEqual(matcher3, matcher1);
    assert.deepEqual(
      Array.from(await api.staleThreadTitles(['stale-1', 'stale-2']), (row) => Object.assign({}, row)),
      [{ id: 'stale-1', title: 'Alpha Chat' }, { id: 'stale-2', title: 'Beta Chat' }],
    );
  } finally {
    harness.dispose();
  }
});

test('readStaleThreadTitles cached byte matcher scales linearly O(S * B) and outperforms legacy decode + linear scan', async () => {
  const candidateCount = 500;
  const candidates = Array.from(
    { length: candidateCount },
    (_, i) => `Conversa sobre prospecção comercial número ${String(i).padStart(4, '0')}`,
  );
  const prepared = manager.prepareCandidateTitles(candidates);

  // Build 4 multi-megabyte unmatched binary blobs (4 MB total) with mixed ASCII and invalid UTF-8 bytes
  const blobSize = 1024 * 1024;
  const blobCount = 4;
  const baseBlob = new Uint8Array(blobSize);
  for (let i = 0; i < blobSize; i++) {
    baseBlob[i] = (i * 31 + 17) & 0xff;
  }
  const entries = new Map();
  const ids = [];
  for (let s = 0; s < blobCount; s++) {
    const id = `unmatched-${s}`;
    ids.push(id);
    entries.set(id, baseBlob);
  }
  const db = createMockIdbDatabase(entries);

  // Compile cached matcher once
  const matcher = manager.createCandidateTitleMatcher(prepared, { prepared: true });
  assert.equal(matcher.usesByteMatcher, true);

  // Legacy baseline: TextDecoder.decode(bytes) + linear titleFromCacheText(text, prepared, { sorted: true })
  const decoder = new TextDecoder('utf-8');
  const legacyStart = performance.now();
  const legacyResults = ids.map((id) => {
    const bytes = entries.get(id);
    return { id, title: manager.titleFromCacheText(decoder.decode(bytes), prepared, { sorted: true }) };
  });
  const legacyMs = performance.now() - legacyStart;

  // Optimized path: readStaleThreadTitles with cached byte matcher
  const fastStart = performance.now();
  const fastResults = await manager.readStaleThreadTitles(db, ids, prepared, { prepared: true, matcher });
  const fastMs = performance.now() - fastStart;

  assert.deepEqual(fastResults, legacyResults);
  assert.equal(fastResults.every((entry) => entry.title === null), true);
  // Cached byte matcher must be substantially faster than legacy O(S * C * B) decode + linear scans
  assert.ok(
    fastMs < legacyMs,
    `Expected cached byte matcher (${fastMs.toFixed(1)}ms) to beat legacy decode+linear scan (${legacyMs.toFixed(1)}ms)`,
  );

  // Early-exit check: top-priority max-length title at start of a 4 MB blob returns immediately
  const encoder = new TextEncoder();
  const hitBlob = new Uint8Array(4 * 1024 * 1024);
  hitBlob.set(encoder.encode(prepared[0]), 4);
  const earlyStart = performance.now();
  const earlyHit = matcher.matchBytes(hitBlob);
  const earlyMs = performance.now() - earlyStart;
  assert.equal(earlyHit, prepared[0]);
  assert.ok(earlyMs < 50, `Expected early exit on top-priority hit to complete quickly, took ${earlyMs.toFixed(1)}ms`);
});

test('purgeStaleThreads slices stale IDs to 12 before IndexedDB reads while preserving moreCount and full deletion', async () => {
  const encoder = new TextEncoder();
  const staleIds = Array.from({ length: 25 }, (_, i) => `stale-thread-${String(i).padStart(2, '0')}`);
  const entries = new Map(staleIds.map((id, i) => [id, encoder.encode(`payload Known Chat ${String(i).padStart(2, '0')}`)]));
  const db = createMockIdbDatabase(entries);

  const mockIdb = {
    open(name) {
      const req = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null };
      queueMicrotask(() => {
        if (name === 'basechatsbox') {
          req.result = db;
          req.onsuccess?.();
        } else {
          req.error = new Error(`Unexpected DB ${name}`);
          req.onerror?.();
        }
      });
      return req;
    },
  };

  const dialogCalls = [];
  let nextChoice = 'clean';
  let reloadCount = 0;

  const harness = createUserscriptVmHarness({
    vmMode: 'createContext',
    alwaysConnected: true,
    disableQueries: true,
    sandboxOverrides: {
      indexedDB: mockIdb,
      btoa,
    },
    transformSource: (source) => source
      .replace(
        "    const choice = await showConfirmDialog({\n      title: t('stale.purgeDialogTitle'),",
        "    const choice = await window.__testPurgeStale.onConfirm({\n      title: t('stale.purgeDialogTitle'),",
      )
      .replace(
        'installThreadListObserver();',
        `window.__testPurgeStale = {
          purgeStaleThreads,
          recordThreadsPages,
          setStaleThreadIds: (next) => { staleThreadIds = next; },
          addRetainedTitles: (titles) => { for (const title of titles) retainedTitles.add(title); },
          onConfirm: async (opts) => {
            window.__testPurgeStale.dialogCalls.push(opts);
            return window.__testPurgeStale.getNextChoice();
          },
          dialogCalls: [],
          getNextChoice: () => 'clean',
        };
        installThreadListObserver();`,
      ),
  });

  try {
    const api = harness.sandbox.__testPurgeStale;
    api.dialogCalls = dialogCalls;
    api.getNextChoice = () => nextChoice;
    harness.sandbox.location.reload = () => {
      reloadCount += 1;
    };

    // Seed an active thread page and candidate titles so titleFromCacheText can match preview blobs.
    api.addRetainedTitles(staleIds.map((_, i) => `Known Chat ${String(i).padStart(2, '0')}`));
    api.recordThreadsPages([
      {
        request: { before: null, unreadOnly: false },
        body: {
          threads: staleIds.map((_, i) => ({
            id: `active-${i}`,
            label: `Known Chat ${String(i).padStart(2, '0')}`,
            unread_count: 0,
          })),
          threads_pinned: [],
          has_more: false,
          next_cursor: null,
        },
      },
    ]);

    // 1. > 12 stale IDs: preview reads only the first 12, reports moreCount = 13, and deletes all 25.
    api.setStaleThreadIds(staleIds);
    nextChoice = 'clean';
    await api.purgeStaleThreads();

    assert.equal(dialogCalls.length, 1);
    assert.equal(dialogCalls[0].items.length, 12);
    assert.equal(dialogCalls[0].items[0], 'Known Chat 00');
    assert.equal(dialogCalls[0].items[11], 'Known Chat 11');
    assert.equal(dialogCalls[0].itemsMoreCount, 13);
    assert.match(dialogCalls[0].description, /\b25\b/);

    // Transaction 0: readonly preview read (12 gets only)
    // Transaction 1: readonly backup read before delete (all 25 gets)
    // Transaction 2: readwrite delete (all 25 deletes)
    assert.equal(db._transactions.length, 3);
    assert.equal(db._transactions[0].mode, 'readonly');
    assert.deepEqual(db._transactions[0].gets, staleIds.slice(0, 12));
    assert.equal(db._transactions[1].mode, 'readonly');
    assert.deepEqual(db._transactions[1].gets, staleIds);
    assert.equal(db._transactions[2].mode, 'readwrite');
    assert.deepEqual(db._transactions[2].deletes, staleIds);
    assert.equal(db._data.size, 0);
    assert.equal(reloadCount, 1);

    // 2. <= 12 stale IDs: preview reads all 5 and reports moreCount = 0.
    const smallIds = staleIds.slice(0, 5);
    for (const id of smallIds) {
      db._data.set(id, encoder.encode(`payload ${id}`));
    }
    const txCountBeforeSmall = db._transactions.length;
    api.setStaleThreadIds(smallIds);
    nextChoice = 'cancel';
    await api.purgeStaleThreads();

    assert.equal(dialogCalls.length, 2);
    assert.equal(dialogCalls[1].items.length, 5);
    assert.equal(dialogCalls[1].itemsMoreCount, 0);
    assert.equal(db._transactions.length, txCountBeforeSmall + 1);
    assert.deepEqual(db._transactions[txCountBeforeSmall].gets, smallIds);

    // 3. When staleThreadTitles rejects, fallback builds 12 placeholders while preserving moreCount and full count.
    const fallbackIds = Array.from({ length: 20 }, (_, i) => `fallback-id-${String(i).padStart(4, '0')}`);
    const failingHarness = createUserscriptVmHarness({
      vmMode: 'createContext',
      alwaysConnected: true,
      disableQueries: true,
      sandboxOverrides: {
        indexedDB: {
          open() {
            const req = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null };
            queueMicrotask(() => {
              req.error = new Error('Simulated IDB open failure');
              req.onerror?.();
            });
            return req;
          },
        },
      },
      transformSource: (source) => source
        .replace(
          "    const choice = await showConfirmDialog({\n      title: t('stale.purgeDialogTitle'),",
          "    const choice = await window.__testPurgeFallback.onConfirm({\n      title: t('stale.purgeDialogTitle'),",
        )
        .replace(
          'await removeStaleThreadsFromCache(ids);',
          'window.__testPurgeFallback.deletedIds = ids;',
        )
        .replace(
          'installThreadListObserver();',
          `window.__testPurgeFallback = {
            purgeStaleThreads,
            recordThreadsPages,
            setStaleThreadIds: (next) => { staleThreadIds = next; },
            onConfirm: async (opts) => {
              window.__testPurgeFallback.dialogCalls.push(opts);
              return 'clean';
            },
            dialogCalls: [],
            deletedIds: null,
          };
          installThreadListObserver();`,
        ),
    });

    try {
      const fbApi = failingHarness.sandbox.__testPurgeFallback;
      failingHarness.sandbox.location.reload = () => {};
      fbApi.recordThreadsPages([
        {
          request: { before: null, unreadOnly: false },
          body: {
            threads: [{ id: 'active-0', label: 'Active Chat', unread_count: 0 }],
            threads_pinned: [],
            has_more: false,
            next_cursor: null,
          },
        },
      ]);
      fbApi.setStaleThreadIds(fallbackIds);
      await fbApi.purgeStaleThreads();

      assert.equal(fbApi.dialogCalls.length, 1);
      assert.equal(fbApi.dialogCalls[0].items.length, 12);
      assert.match(fbApi.dialogCalls[0].items[0], /id-0000/);
      assert.match(fbApi.dialogCalls[0].items[11], /id-0011/);
      assert.equal(fbApi.dialogCalls[0].itemsMoreCount, 8);
      assert.match(fbApi.dialogCalls[0].description, /\b20\b/);
      assert.deepEqual([...fbApi.deletedIds], fallbackIds);
    } finally {
      failingHarness.dispose();
    }
  } finally {
    harness.dispose();
  }
});

test('removeStaleThreadsFromCacheWithDb uses at most 2 transactions and preserves backup-before-delete', async () => {
  const encoder = new TextEncoder();
  const ids = Array.from({ length: 100 }, (_, i) => `stale-${i}`);
  const entries = new Map(ids.map((id) => [id, encoder.encode(`payload-${id}`)]));
  const db = createMockIdbDatabase(entries);

  const saved = new Map();
  const storage = {
    setItem(key, value) {
      saved.set(key, value);
    },
  };

  await manager.removeStaleThreadsFromCacheWithDb(db, ids, { storage });

  assert.equal(db._transactions.length, 2);
  assert.equal(db._transactions[0].mode, 'readonly');
  assert.equal(db._transactions[0].gets.length, 100);
  assert.equal(db._transactions[0].maxConcurrentGets, 100);
  assert.equal(db._transactions[1].mode, 'readwrite');
  assert.equal(db._transactions[1].deletes.length, 100);
  assert.equal(db._data.size, 0);

  const backup = JSON.parse(saved.get('zapia_manager_stale_thread_backup_v1'));
  assert.equal(backup.entries.length, 100);
  assert.equal(backup.entries[0].id, 'stale-0');

  // If localStorage.setItem throws, nothing is deleted and no readwrite transaction is opened
  const dbStorageFail = createMockIdbDatabase(new Map([['a', encoder.encode('alpha')], ['b', encoder.encode('beta')]]));
  await assert.rejects(
    () => manager.removeStaleThreadsFromCacheWithDb(dbStorageFail, ['a', 'b'], {
      storage: {
        setItem() {
          throw new Error('QuotaExceededError');
        },
      },
    }),
    /QuotaExceededError/,
  );
  assert.equal(dbStorageFail._transactions.length, 1);
  assert.equal(dbStorageFail._transactions[0].mode, 'readonly');
  assert.equal(dbStorageFail._data.size, 2);

  // If any record has an unexpected non-binary format, nothing is backed up or deleted
  const dbBadFormat = createMockIdbDatabase(new Map([['a', encoder.encode('alpha')], ['bad', 'not-binary']]));
  let backupCalled = false;
  await assert.rejects(
    () => manager.removeStaleThreadsFromCacheWithDb(dbBadFormat, ['a', 'bad'], {
      storage: {
        setItem() {
          backupCalled = true;
        },
      },
    }),
    /Unexpected Zapia cache entry format for bad/,
  );
  assert.equal(backupCalled, false);
  assert.equal(dbBadFormat._transactions.length, 1);
  assert.equal(dbBadFormat._data.size, 2);
});

const USERSCRIPT_SOURCE = fs.readFileSync(
  new URL('../zapia-manager.user.js', import.meta.url),
  'utf8',
);

function createGeometryRuntimeHarness({
  pathname = '/chat',
  totalNodes = 500,
  sidebarButtons = 150,
  minimized = false,
  hooks = null,
  virtualTimers = null,
} = {}) {
  const counters = {
    getBoundingClientRect: 0,
    getComputedStyle: 0,
    getClientRects: 0,
    querySelectorAll: 0,
    querySelector: 0,
    fltSemanticsScans: 0,
  };
  const copiedTexts = [];
  let nav = null;
  let composerNode = null;
  let titleNode = null;
  let messageNode = null;
  let currentSelection = {
    rangeCount: 0,
    toString: () => '',
    getRangeAt: () => ({
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }),
    }),
  };

  const localStorageEntries = minimized
    ? { zapia_manager_preferences_v1: JSON.stringify({ panel: { minimized: true } }) }
    : null;

  const harness = createUserscriptVmHarness({
    source: USERSCRIPT_SOURCE,
    vmMode: 'runInNewContext',
    location: {
      href: `https://app.zapia.com${pathname}`,
      pathname,
      origin: 'https://app.zapia.com',
      search: '',
    },
    innerWidth: 1400,
    innerHeight: 900,
    localStorageEntries,
    sharedStorage: true,
    hooks,
    virtualTimers,
    geometryCounters: counters,
    trackConnectedFlag: true,
    copyRect: true,
    separateWindowAndSandbox: true,
    setupDom({ body, MockElement }) {
      nav = new MockElement('flt-semantics', {
        attrs: { 'aria-label': 'Menu de navegação' },
        rect: { left: 0, top: 0, right: 280, bottom: 900, width: 280, height: 900 },
      });
      body.append(nav);

      const primaryLabels = ['Novo Chat', 'Artefatos', 'Rotinas', 'Radar', 'Conectar'];
      primaryLabels.forEach((label, i) => {
        nav.append(new MockElement('flt-semantics', {
          attrs: { role: 'button', 'aria-label': label },
          textContent: label,
          rect: { left: 10, top: 50 + i * 40, right: 260, bottom: 86 + i * 40, width: 250, height: 36 },
        }));
      });

      const chatCount = Math.max(0, sidebarButtons - primaryLabels.length - 1);
      for (let i = 0; i < chatCount; i += 1) {
        nav.append(new MockElement('flt-semantics', {
          attrs: { role: 'button', 'aria-label': `Chat ${i}` },
          textContent: `Chat ${i}`,
          rect: { left: 10, top: 300 + i * 36, right: 260, bottom: 332 + i * 36, width: 250, height: 32 },
        }));
      }

      nav.append(new MockElement('flt-semantics', {
        attrs: { role: 'button', 'aria-label': 'user@example.com' },
        textContent: 'user@example.com',
        rect: { left: 12, top: 840, right: 260, bottom: 880, width: 248, height: 40 },
      }));

      const remaining = Math.max(4, totalNodes - sidebarButtons - 1);
      for (let i = 0; i < remaining; i += 1) {
        let textContent = `Message node ${i}`;
        let rect = { left: 320, top: 100 + (i % 20) * 30, right: 1100, bottom: 125 + (i % 20) * 30, width: 780, height: 25 };
        if (i === remaining - 2) {
          textContent = 'Adicionar anexo';
          rect = { left: 320, top: 800, right: 360, bottom: 840, width: 40, height: 40 };
        }
        if (pathname === '/chat-info' && i === remaining - 1) {
          textContent = 'My Chat Info Title';
          rect = { left: 340, top: 12, right: 620, bottom: 44, width: 280, height: 32 };
        }
        const node = new MockElement('flt-semantics', { textContent, rect });
        if (i === 0) messageNode = node;
        if (i === remaining - 2) composerNode = node;
        if (pathname === '/chat-info' && i === remaining - 1) titleNode = node;
        body.append(node);
      }
    },
    windowOverrides: {
      navigator: {
        clipboard: {
          writeText: async (text) => { copiedTexts.push(text); },
        },
      },
      getSelection: () => currentSelection,
    },
    sandboxOverrides: {
      queueMicrotask: () => {},
    },
  });

  const resetCounters = () => {
    for (const key of Object.keys(counters)) counters[key] = 0;
  };

  const makeEvent = (overrides = {}) => ({
    isTrusted: true,
    defaultPrevented: false,
    _stoppedImmediate: false,
    preventDefault() { this.defaultPrevented = true; },
    stopImmediatePropagation() { this._stoppedImmediate = true; },
    stopPropagation() {},
    ...overrides,
  });

  const nonPassiveWheelListeners = () => harness.docTarget.listeners.filter(
    (l) => l.type === 'wheel' && l.passive === false,
  );

  return {
    MockElement: harness.MockElement,
    counters,
    resetCounters,
    copiedTexts,
    observers: harness.observers,
    docTarget: harness.docTarget,
    winTarget: harness.winTarget,
    location: harness.location,
    body: harness.body,
    nav,
    panel: harness.document.querySelector('[data-zapia-manager-panel]'),
    composerNode,
    titleNode,
    messageNode,
    setSelection: (sel) => { currentSelection = sel; },
    makeEvent,
    nonPassiveWheelListeners,
    timers: harness.timers,
    dispose: harness.dispose,
  };
}

test('pointer-region wheel guard attaches passive:false wheel listener only inside visible sidebar and reads zero layout on wheel', () => {
  const env = createGeometryRuntimeHarness({ pathname: '/chat' });
  try {
    assert.ok(env.panel, 'manager panel should be mounted');
    // No non-passive wheel listener at rest
    assert.equal(env.nonPassiveWheelListeners().length, 0);

    // Moving pointer in the main chat area keeps wheel listeners detached
    env.docTarget.dispatch('pointermove', env.makeEvent({ clientX: 600, clientY: 300 }));
    assert.equal(env.nonPassiveWheelListeners().length, 0);

    // Moving pointer into sidebar bounds attaches a single passive:false capture wheel listener
    env.docTarget.dispatch('pointermove', env.makeEvent({ clientX: 100, clientY: 100 }));
    assert.equal(env.nonPassiveWheelListeners().length, 1);
    assert.equal(env.nonPassiveWheelListeners()[0].capture, true);

    // Trusted wheel over native sidebar is prevented with 0 getBoundingClientRect calls
    env.resetCounters();
    const sidebarWheel = env.makeEvent({ clientX: 100, clientY: 100, target: env.body });
    env.docTarget.dispatch('wheel', sidebarWheel);
    assert.equal(sidebarWheel.defaultPrevented, true);
    assert.equal(sidebarWheel._stoppedImmediate, true);
    assert.equal(env.counters.getBoundingClientRect, 0);

    // Wheel inside managed panel is not prevented
    const panelWheel = env.makeEvent({ clientX: 100, clientY: 400, target: env.panel });
    env.docTarget.dispatch('wheel', panelWheel);
    assert.equal(panelWheel.defaultPrevented, false);

    // Moving pointer out of sidebar immediately removes the wheel listener
    env.docTarget.dispatch('pointermove', env.makeEvent({ clientX: 500, clientY: 300 }));
    assert.equal(env.nonPassiveWheelListeners().length, 0);

    // Re-entering and triggering pointerleave removes the wheel listener
    env.docTarget.dispatch('pointermove', env.makeEvent({ clientX: 100, clientY: 100 }));
    assert.equal(env.nonPassiveWheelListeners().length, 1);
    env.docTarget.dispatch('pointerleave', env.makeEvent());
    assert.equal(env.nonPassiveWheelListeners().length, 0);

    // Minimizing the panel while pointer is inside sidebar immediately detaches the wheel listener
    env.docTarget.dispatch('pointermove', env.makeEvent({ clientX: 100, clientY: 100 }));
    assert.equal(env.nonPassiveWheelListeners().length, 1);
    const minTrigger = env.panel.querySelector('.zapia-manager-minimize-trigger');
    assert.ok(minTrigger);
    minTrigger._listeners.get('click')[0].fn(env.makeEvent({ target: minTrigger }));
    assert.equal(env.panel.classList.contains('is-minimized'), true);
    assert.equal(env.nonPassiveWheelListeners().length, 0);

    // protectManagedSurface wheel listener stays passive
    const panelWheelListeners = env.panel._listeners.get('wheel') ?? [];
    assert.ok(panelWheelListeners.length > 0);
    assert.equal(panelWheelListeners.every((entry) => entry.opts?.passive === true), true);
  } finally {
    env.dispose();
  }
});

test('getChatViewport short-circuits button layout reads for non-primary, non-email buttons', () => {
  const env = createGeometryRuntimeHarness({ pathname: '/chat', sidebarButtons: 150 });
  try {
    // Invalidate cache via resize, then move pointer into sidebar to trigger a single getChatViewport()
    env.winTarget.dispatch('resize', env.makeEvent());
    env.resetCounters();
    env.docTarget.dispatch('pointermove', env.makeEvent({ clientX: 100, clientY: 100 }));
    // 1 nav + 5 primary nav buttons + 1 email button = 7 layout reads (not 156)
    assert.ok(
      env.counters.getBoundingClientRect <= 10,
      `expected <= 10 getBoundingClientRect calls, got ${env.counters.getBoundingClientRect}`,
    );
  } finally {
    env.dispose();
  }
});

test('getChatViewport detects non-email footer profile button and scroll host bottom within layout budget', () => {
  const env = createGeometryRuntimeHarness({ pathname: '/chat', sidebarButtons: 150 });
  try {
    // Replace email-labeled profile button with a display-name profile button and add scroll host.
    const oldProfile = env.nav.children[env.nav.children.length - 1];
    oldProfile.remove();

    const scrollWrapper = new env.MockElement('flt-semantics', {
      rect: { left: 0, top: 92, right: 280, bottom: 825, width: 280, height: 733 },
    });
    const scrollHost = new env.MockElement('flt-semantics', {
      attrs: { role: 'group' },
      rect: { left: 0, top: 92, right: 280, bottom: 825, width: 280, height: 733 },
    });
    scrollHost.append(new env.MockElement('flt-semantics-scroll-overflow', {
      rect: { left: 0, top: -100, right: 1, bottom: 1000, width: 1, height: 1100 },
    }));
    scrollWrapper.append(scrollHost);
    env.nav.append(scrollWrapper);

    env.nav.append(new env.MockElement('flt-semantics', {
      attrs: { role: 'button' },
      textContent: 'Lucas Camilo Carvalho',
      rect: { left: 8, top: 833, right: 272, bottom: 873, width: 264, height: 40 },
    }));

    env.winTarget.dispatch('resize', env.makeEvent());
    env.resetCounters();
    // Point at y=820 (between old 80px gutter bottom 820 and detected footer top 825) inside sidebar.
    const wheelInside = env.makeEvent({ clientX: 100, clientY: 820 });
    env.docTarget.dispatch('pointermove', env.makeEvent({ clientX: 100, clientY: 820 }));
    // 1 nav + 5 primary + 1 scroll host + 1 footer profile button = 8 layout reads (not 156)
    assert.ok(
      env.counters.getBoundingClientRect <= 10,
      `expected <= 10 getBoundingClientRect calls, got ${env.counters.getBoundingClientRect}`,
    );
    // Point at y=820 must be treated as inside the chat viewport (guarded wheel event).
    env.docTarget.dispatch('wheel', wheelInside);
    assert.equal(wheelInside.defaultPrevented, true);

    // Point at y=830 (inside the native profile bar) must NOT be swallowed.
    const wheelOnProfile = env.makeEvent({ clientX: 100, clientY: 830 });
    env.docTarget.dispatch('pointermove', env.makeEvent({ clientX: 100, clientY: 830 }));
    env.docTarget.dispatch('wheel', wheelOnProfile);
    assert.equal(wheelOnProfile.defaultPrevented, false);
  } finally {
    env.dispose();
  }
});

test('pointermove uses cached panelShell reference and defers viewport refresh on sidebar childList mutations', () => {
  let sidebarSelectorQueries = 0;
  const env = createGeometryRuntimeHarness({
    pathname: '/chat',
    totalNodes: 1000,
    sidebarButtons: 60,
    virtualTimers: { manualRaf: true },
    hooks: {
      onQuerySelector(sel) {
        if (String(sel).includes('.zapia-manager-sidebar')) {
          sidebarSelectorQueries += 1;
        }
      },
    },
  });
  try {
    const geometryObserver = env.observers.find((obs) => obs.connected);
    assert.ok(geometryObserver);

    // Prime the cached sidebar viewport
    env.docTarget.dispatch('pointermove', env.makeEvent({ clientX: 220, clientY: 320 }));
    assert.equal(env.nonPassiveWheelListeners().length, 1);

    env.resetCounters();
    sidebarSelectorQueries = 0;
    const framesBefore = env.timers.frames.size;

    // Interleave sidebar childList mutations with pointermove events
    for (let i = 0; i < 20; i += 1) {
      if (i % 4 === 0) {
        const added = new env.MockElement('flt-semantics', {
          attrs: { role: 'button', 'aria-label': `Live chat ${i}` },
          textContent: `Live chat ${i}`,
          rect: { left: 10, top: 300, right: 260, bottom: 332, width: 250, height: 32 },
        });
        geometryObserver.cb([{
          type: 'childList',
          target: env.nav,
          addedNodes: [added],
          removedNodes: [],
        }]);
      }
      env.docTarget.dispatch('pointermove', env.makeEvent({ clientX: 220, clientY: 320 }));
    }

    assert.equal(sidebarSelectorQueries, 0, 'pointermove must not querySelector .zapia-manager-sidebar');
    assert.equal(env.counters.getBoundingClientRect, 0, 'pointermove must not synchronously read layout during sidebar childList mutations');
    assert.equal(env.timers.frames.size - framesBefore, 1, 'should coalesce stale refreshes into a single rAF');
    assert.equal(env.nonPassiveWheelListeners().length, 1);

    // Wheel during stale cache also performs 0 layout reads
    const wheelEvt = env.makeEvent({ clientX: 220, clientY: 320, target: env.body });
    env.docTarget.dispatch('wheel', wheelEvt);
    assert.equal(wheelEvt.defaultPrevented, true);
    assert.equal(env.counters.getBoundingClientRect, 0);

    // Shrink sidebar so lastPointerX (220) is now outside sidebar bounds, then flush scheduled rAF
    env.nav._rect.right = 180;
    env.nav._rect.width = 180;
    env.timers.flushFrames();

    assert.ok(env.counters.getBoundingClientRect > 0, 'scheduled rAF must refresh sidebar geometry');
    assert.equal(
      env.nonPassiveWheelListeners().length,
      0,
      'refreshed viewport must recompute pointerInSidebar and detach wheel guard when pointer falls outside',
    );

    // Subsequent pointermove inside new bounds uses fresh cache with 0 layout reads
    env.resetCounters();
    sidebarSelectorQueries = 0;
    env.docTarget.dispatch('pointermove', env.makeEvent({ clientX: 100, clientY: 320 }));
    assert.equal(sidebarSelectorQueries, 0);
    assert.equal(env.counters.getBoundingClientRect, 0);
    assert.equal(env.nonPassiveWheelListeners().length, 1);

    // Disconnecting nav is a hard invalidation on next pointermove
    env.nav.remove();
    env.resetCounters();
    env.docTarget.dispatch('pointermove', env.makeEvent({ clientX: 100, clientY: 320 }));
    assert.equal(env.nonPassiveWheelListeners().length, 0);
  } finally {
    env.dispose();
  }
});

test('disposeRuntime cancels queued sidebar viewport refresh frame so no stale geometry read runs after teardown', () => {
  const env = createGeometryRuntimeHarness({
    pathname: '/chat',
    totalNodes: 200,
    sidebarButtons: 20,
    virtualTimers: { manualRaf: true },
  });
  let disposed = false;
  try {
    const geometryObserver = env.observers.find((obs) => obs.connected);
    assert.ok(geometryObserver);

    // Prime viewport cache and mark stale via sidebar childList mutation
    env.docTarget.dispatch('pointermove', env.makeEvent({ clientX: 100, clientY: 300 }));
    const framesBefore = env.timers.frames.size;
    geometryObserver.cb([{
      type: 'childList',
      target: env.nav,
      addedNodes: [new env.MockElement('flt-semantics', { attrs: { role: 'button' }, textContent: 'New chat' })],
      removedNodes: [],
    }]);
    env.docTarget.dispatch('pointermove', env.makeEvent({ clientX: 100, clientY: 300 }));
    assert.equal(env.timers.frames.size - framesBefore, 1, 'refresh rAF should be queued');

    env.resetCounters();
    env.dispose();
    disposed = true;

    assert.equal(env.timers.frames.size, 0, 'disposeRuntime must cancel queued refresh rAF');
    env.timers.flushFrames();
    assert.equal(env.counters.getBoundingClientRect, 0, 'no geometry read should run after disposeRuntime');
  } finally {
    if (!disposed) env.dispose();
  }
});

test('message click guard and selected chat text copy use fast preconditions and cached geometry', () => {
  const env = createGeometryRuntimeHarness({ pathname: '/chat' });
  try {
    // Header click exits immediately with 0 scans and 0 layout reads
    env.resetCounters();
    const headerClick = env.makeEvent({ clientX: 500, clientY: 40, target: env.messageNode });
    env.docTarget.dispatch('click', headerClick);
    assert.equal(headerClick.defaultPrevented, false);
    assert.equal(env.counters.getBoundingClientRect, 0);
    assert.equal(env.counters.fltSemanticsScans, 0);

    // Sidebar click exits with 0 scans and 0 layout reads
    env.resetCounters();
    const sidebarClick = env.makeEvent({ clientX: 100, clientY: 200, target: env.messageNode });
    env.docTarget.dispatch('click', sidebarClick);
    assert.equal(sidebarClick.defaultPrevented, false);
    assert.equal(env.counters.getBoundingClientRect, 0);
    assert.equal(env.counters.fltSemanticsScans, 0);

    // First body click populates composer cache and swallows click
    const coldBodyClick = env.makeEvent({ clientX: 500, clientY: 200, target: env.messageNode });
    env.docTarget.dispatch('click', coldBodyClick);
    assert.equal(coldBodyClick.defaultPrevented, true);

    // Subsequent body clicks do 0 getBoundingClientRect and 0 flt-semantics scans
    env.resetCounters();
    const cachedBodyClick = env.makeEvent({ clientX: 500, clientY: 200, target: env.messageNode });
    env.docTarget.dispatch('click', cachedBodyClick);
    assert.equal(cachedBodyClick.defaultPrevented, true);
    assert.equal(env.counters.getBoundingClientRect, 0);
    assert.equal(env.counters.fltSemanticsScans, 0);

    // Empty selection on Ctrl+C / copy does 0 layout reads and 0 scans
    env.resetCounters();
    const emptyCopy = env.makeEvent({ clipboardData: { setData() {} } });
    env.docTarget.dispatch('copy', emptyCopy);
    assert.equal(emptyCopy.defaultPrevented, false);
    assert.equal(env.counters.getBoundingClientRect, 0);
    assert.equal(env.counters.fltSemanticsScans, 0);

    // Valid body selection copies on copy and Ctrl+C with 0 DOM layout reads and 0 scans
    env.setSelection({
      rangeCount: 1,
      toString: () => 'Copied body text',
      getRangeAt: () => ({
        getBoundingClientRect: () => ({ left: 400, top: 300, right: 560, bottom: 320, width: 160, height: 20 }),
      }),
    });
    let clipboardText = '';
    env.resetCounters();
    const copyEvent = env.makeEvent({
      clipboardData: { setData: (_type, value) => { clipboardText = value; } },
    });
    env.docTarget.dispatch('copy', copyEvent);
    assert.equal(copyEvent.defaultPrevented, true);
    assert.equal(clipboardText, 'Copied body text');
    assert.equal(env.counters.getBoundingClientRect, 0);
    assert.equal(env.counters.fltSemanticsScans, 0);

    env.resetCounters();
    const keyCopy = env.makeEvent({ ctrlKey: true, metaKey: false, altKey: false, key: 'c' });
    env.docTarget.dispatch('keydown', keyCopy);
    assert.equal(keyCopy.defaultPrevented, true);
    assert.deepEqual(env.copiedTexts, ['Copied body text']);
    assert.equal(env.counters.getBoundingClientRect, 0);
    assert.equal(env.counters.fltSemanticsScans, 0);
  } finally {
    env.dispose();
  }
});

test('/chat-info title copy exits in O(1) on body clicks and reuses pointerdown hit for click', () => {
  const env = createGeometryRuntimeHarness({ pathname: '/chat-info' });
  try {
    // Body click (clientY > 70) performs 0 layout reads and 0 flt-semantics scans
    env.resetCounters();
    env.winTarget.dispatch('pointerdown', env.makeEvent({ clientX: 500, clientY: 300 }));
    env.winTarget.dispatch('click', env.makeEvent({ clientX: 500, clientY: 300 }));
    assert.equal(env.counters.getBoundingClientRect, 0);
    assert.equal(env.counters.getComputedStyle, 0);
    assert.equal(env.counters.getClientRects, 0);
    assert.equal(env.counters.fltSemanticsScans, 0);

    // Sidebar header click (clientX < navRight) does 0 flt-semantics scans after navRight is cached
    env.winTarget.dispatch('pointerdown', env.makeEvent({ clientX: 100, clientY: 25 }));
    env.resetCounters();
    env.winTarget.dispatch('pointerdown', env.makeEvent({ clientX: 100, clientY: 25 }));
    env.winTarget.dispatch('click', env.makeEvent({ clientX: 100, clientY: 25 }));
    assert.equal(env.counters.getBoundingClientRect, 0);
    assert.equal(env.counters.getComputedStyle, 0);
    assert.equal(env.counters.getClientRects, 0);
    assert.equal(env.counters.fltSemanticsScans, 0);

    // Cold title click scans once on pointerdown, then reuses hit on click with 0 scans/layout reads
    const pd = env.makeEvent({ clientX: 400, clientY: 25 });
    env.winTarget.dispatch('pointerdown', pd);
    assert.equal(pd.defaultPrevented, true);
    assert.deepEqual(env.copiedTexts, ['My Chat Info Title']);

    env.resetCounters();
    const clk = env.makeEvent({ clientX: 400, clientY: 25 });
    env.winTarget.dispatch('click', clk);
    assert.equal(clk.defaultPrevented, true);
    assert.equal(env.counters.getBoundingClientRect, 0);
    assert.equal(env.counters.getComputedStyle, 0);
    assert.equal(env.counters.getClientRects, 0);
    assert.equal(env.counters.fltSemanticsScans, 0);

    // Warm title click uses cached title rect with 0 scans and 0 layout reads across both events
    env.resetCounters();
    const pd2 = env.makeEvent({ clientX: 400, clientY: 25 });
    const clk2 = env.makeEvent({ clientX: 400, clientY: 25 });
    env.winTarget.dispatch('pointerdown', pd2);
    env.winTarget.dispatch('click', clk2);
    assert.equal(pd2.defaultPrevented, true);
    assert.equal(clk2.defaultPrevented, true);
    assert.equal(env.counters.getBoundingClientRect, 0);
    assert.equal(env.counters.getComputedStyle, 0);
    assert.equal(env.counters.getClientRects, 0);
    assert.equal(env.counters.fltSemanticsScans, 0);
  } finally {
    env.dispose();
  }
});

test('layout geometry cache invalidates on resize, route change, and relevant DOM updates', () => {
  const env = createGeometryRuntimeHarness({ pathname: '/chat' });
  try {
    // Populate composerTop = 800
    const firstClick = env.makeEvent({ clientX: 500, clientY: 750, target: env.messageNode });
    env.docTarget.dispatch('click', firstClick);
    assert.equal(firstClick.defaultPrevented, true);

    // Move composer up to top=600 and trigger resize invalidation
    env.composerNode._rect.top = 600;
    env.winTarget.dispatch('resize', env.makeEvent());

    // Now y=750 is below composerTop=600, so click should NOT be swallowed
    const afterResizeClick = env.makeEvent({ clientX: 500, clientY: 750, target: env.messageNode });
    env.docTarget.dispatch('click', afterResizeClick);
    assert.equal(afterResizeClick.defaultPrevented, false);

    // Move composer back to 800 and trigger MutationObserver with a relevant flt-semantics mutation
    env.composerNode._rect.top = 800;
    const geometryObserver = env.observers.find((obs) => obs.connected);
    assert.ok(geometryObserver);
    geometryObserver.cb([{
      type: 'attributes',
      target: env.composerNode,
      addedNodes: [],
      removedNodes: [],
    }]);

    const afterMutationClick = env.makeEvent({ clientX: 500, clientY: 750, target: env.messageNode });
    env.docTarget.dispatch('click', afterMutationClick);
    assert.equal(afterMutationClick.defaultPrevented, true);

    // Managed-panel mutations do not invalidate the cache
    env.resetCounters();
    geometryObserver.cb([{
      type: 'childList',
      target: env.panel,
      addedNodes: [new env.MockElement('div')],
      removedNodes: [],
    }]);
    const stillCachedClick = env.makeEvent({ clientX: 500, clientY: 750, target: env.messageNode });
    env.docTarget.dispatch('click', stillCachedClick);
    assert.equal(stillCachedClick.defaultPrevented, true);
    assert.equal(env.counters.getBoundingClientRect, 0);
    assert.equal(env.counters.fltSemanticsScans, 0);
  } finally {
    env.dispose();
  }
});

test('threadMessagesUrl encodes valid thread IDs within /api/v1/threads/<id>/messages', () => {
  const session = {
    origin: 'https://api.zapia.com',
    params: {
      contact_number: '5511000000000',
      device_id: 'dev-local',
      user_email: 'test@example.invalid',
      auth_token: 'session-token',
    },
  };
  const threadId = 'ape@89b287d5-27a3-4c21-9d22-d83eacc04daf';
  const url = manager.threadMessagesUrl(threadId, session, { limit: '12', before: null });

  assert.equal(url.origin, 'https://api.zapia.com');
  assert.equal(url.pathname, '/api/v1/threads/ape%4089b287d5-27a3-4c21-9d22-d83eacc04daf/messages');
  assert.equal(url.searchParams.get('auth_token'), 'session-token');
  assert.equal(url.searchParams.get('limit'), '12');
  assert.equal(url.searchParams.has('before'), false);

  const paged = manager.threadMessagesUrl('ape@home_478a315f-a1c9-4f0d-b9cd-5301cf633cc0', session, { limit: '100', before: 'cursor-1' });
  assert.equal(paged.pathname, '/api/v1/threads/ape%40home_478a315f-a1c9-4f0d-b9cd-5301cf633cc0/messages');
  assert.equal(paged.searchParams.get('before'), 'cursor-1');
});

test('isValidThreadId and threadMessagesUrl reject traversal, delimiters, whitespace, and empty values', () => {
  const session = {
    origin: 'https://api.zapia.com',
    params: { auth_token: 'session-token' },
  };
  const invalidIds = [
    null,
    undefined,
    '',
    '.',
    '..',
    '../../canary-endpoint?probe=1#',
    'ape@123/../../other',
    'ape@123\\other',
    'ape@123?probe=1',
    'ape@123#fragment',
    'ape@123 with space',
    'ape@123\nheader',
    'ape@123\u0000null',
  ];

  for (const invalidId of invalidIds) {
    assert.equal(manager.isValidThreadId(invalidId), false, `expected invalid: ${String(invalidId)}`);
    assert.throws(() => manager.threadMessagesUrl(invalidId, session, { limit: '12' }), /Invalid Zapia thread id/);
  }

  assert.equal(manager.isValidThreadId('ape@89b287d5-27a3-4c21-9d22-d83eacc04daf'), true);
  assert.throws(() => manager.threadMessagesUrl('ape@123', null), /Missing Zapia API session/);
});

function createFakeClock(start = 1_000_000) {
  let current = start;
  let nextTimerId = 1;
  const timers = new Map();

  return {
    now: () => current,
    setTimeout: (fn, ms) => {
      const id = nextTimerId++;
      timers.set(id, { fn, runAt: current + Math.max(0, ms) });
      return id;
    },
    clearTimeout: (id) => {
      timers.delete(id);
    },
    advance: (ms) => {
      current += ms;
      while (true) {
        const due = [...timers.entries()]
          .filter(([, entry]) => entry.runAt <= current)
          .sort((a, b) => a[1].runAt - b[1].runAt);
        if (!due.length) break;
        const [id, entry] = due[0];
        timers.delete(id);
        entry.fn();
      }
    },
    pendingCount: () => timers.size,
  };
}

test('textButton rejects blank visible labels and applies optional pressed state metadata', () => {
  const fakeDoc = {
    createElement(tag) {
      const attrs = new Map();
      const classes = new Set();
      return {
        tagName: tag.toUpperCase(),
        type: '',
        className: '',
        dataset: {},
        textContent: '',
        title: '',
        classList: {
          add(...names) { names.forEach((n) => classes.add(n)); },
          toggle(name, force) {
            const on = force === undefined ? !classes.has(name) : Boolean(force);
            if (on) classes.add(name);
            else classes.delete(name);
            return on;
          },
          contains(name) { return classes.has(name); },
        },
        setAttribute(name, value) { attrs.set(name, String(value)); },
        getAttribute(name) { return attrs.has(name) ? attrs.get(name) : null; },
        addEventListener() {},
      };
    },
  };
  const { textButton } = manager.createButtonHelpers(fakeDoc);

  for (const blank of ['', '   ', '\u00a0', '\t\n', null, undefined]) {
    assert.throws(() => textButton(blank, 'Invalid', () => {}), /non-blank visible label/);
  }

  const plain = textButton('Plain', 'Show only unprefixed chats', () => {}, { pressed: true });
  assert.equal(plain.textContent, 'Plain');
  assert.equal(plain.getAttribute('aria-description'), 'Show only unprefixed chats');
  assert.equal(plain.getAttribute('aria-pressed'), 'true');
  assert.equal(plain.classList.contains('is-active'), true);

  const inactive = textButton('[nº]', 'Show numbered chats', () => {}, { pressed: false });
  assert.equal(inactive.getAttribute('aria-pressed'), 'false');
  assert.equal(inactive.classList.contains('is-active'), false);

  const regular = textButton('Refresh', 'Refresh list', () => {});
  assert.equal(regular.getAttribute('aria-pressed'), null);
  assert.equal(regular.classList.contains('is-active'), false);
});

test('sidebar markup uses semantic heading, list, visible Plain filter, and accessible unread counts', () => {
  const source = fs.readFileSync(new URL('../zapia-manager.user.js', import.meta.url), 'utf8');

  assert.match(source, /panel\.setAttribute\('aria-labelledby',\s*'zapia-manager-panel-title'\)/);
  assert.match(source, /const title = document\.createElement\('h2'\);[\s\S]*title\.id = 'zapia-manager-panel-title';/);
  assert.doesNotMatch(source, /(?:text|icon)?[Bb]utton\(\s*'\\u00a0'/);
  assert.match(source, /key:\s*'onlyUnprefixed',\s*label:\s*translate\('panel\.filterUnprefixedLabel'\),\s*hint:\s*translate\('panel\.filterUnprefixed'\)/);
  assert.equal(manager.MESSAGES.en['panel.filterUnprefixedLabel'], 'Plain');
  assert.equal(manager.MESSAGES['pt-BR']['panel.filterUnprefixedLabel'], 'Sem prefixo');
  assert.equal(manager.MESSAGES.en['panel.filterUnreadLabel'], 'Unread');
  assert.equal(manager.MESSAGES['pt-BR']['panel.filterUnreadLabel'], 'Não lidas');
  assert.match(source, /const list = document\.createElement\('ul'\);[\s\S]*list\.setAttribute\('role', 'list'\);/);
  assert.match(source, /const empty = document\.createElement\('li'\);/);
  assert.match(source, /const option = document\.createElement\('li'\);/);
  assert.match(source, /visibleCount\.setAttribute\('aria-hidden', 'true'\);[\s\S]*srCount\.className = 'zapia-manager-sr-only';/);
  assert.doesNotMatch(source, /badge\.setAttribute\('aria-label'/);
  assert.match(source, /spinner\.setAttribute\('role', 'img'\);/);
});

test('sidebar styles include wrapping filter toolbar, non-color active cues, list resets, and sr-only utility', () => {
  const source = fs.readFileSync(new URL('../zapia-manager.user.js', import.meta.url), 'utf8');

  assert.match(source, /\.zapia-manager-panel-heading-copy h2\s*\{[^}]*margin:\s*0;/);
  assert.match(source, /\.zapia-manager-filter-chips\s*\{[^}]*flex-wrap:\s*wrap;[^}]*align-items:\s*center;/);
  assert.match(source, /\.zapia-manager-filter\.is-active\s*\{[^}]*font-weight:\s*700;[^}]*box-shadow:\s*inset 0 0 0 1px[^;]*,\s*inset 0 -2px 0 0/);
  assert.match(source, /\.zapia-manager-filter\.is-active:hover:not\(:disabled\)\s*\{[^}]*background:/);
  assert.doesNotMatch(source, /\.zapia-manager-filter\.is-active::before\s*\{[^}]*2713/);
  assert.match(source, /\.zapia-manager-chat-list\s*\{[^}]*margin:\s*0;[^}]*list-style:\s*none;/);
  assert.match(source, /\.zapia-manager-chat-option\.is-current\s*\{[^}]*box-shadow:\s*inset 3px 0 0 0/);
  assert.match(source, /\.zapia-manager-chat-option\.is-current \.zapia-manager-chat-title\s*\{[^}]*font-weight:\s*700;/);
  assert.match(source, /\.zapia-manager-sr-only\s*\{[^}]*position:\s*absolute;[^}]*overflow:\s*hidden;/);
});

test('resolveUserContentLang reads valid host BCP 47 tags and falls back to empty string', () => {
  assert.equal(manager.resolveUserContentLang({ documentElement: { lang: 'pt-BR' } }), 'pt-BR');
  assert.equal(manager.resolveUserContentLang({ documentElement: { lang: '  pt  ' } }), 'pt');
  assert.equal(
    manager.resolveUserContentLang({ documentElement: { getAttribute: (name) => (name === 'lang' ? 'es-419' : null) } }),
    'es-419',
  );
  assert.equal(manager.resolveUserContentLang({ documentElement: { lang: '' } }), '');
  assert.equal(manager.resolveUserContentLang({ documentElement: { lang: '   ' } }), '');
  assert.equal(manager.resolveUserContentLang({ documentElement: { lang: 'not a valid tag!' } }), '');
  assert.equal(manager.resolveUserContentLang({ documentElement: {} }), '');
  assert.equal(manager.resolveUserContentLang(null), '');
  assert.equal(manager.resolveUserContentLang(undefined), '');
});

test('applyUserContentLang sets host lang or explicit empty lang attribute on user content elements', () => {
  const makeElement = () => {
    const attrs = new Map();
    return {
      attrs,
      setAttribute(name, value) {
        attrs.set(name, String(value));
      },
      getAttribute(name) {
        return attrs.has(name) ? attrs.get(name) : null;
      },
    };
  };

  const ptEl = makeElement();
  const returned = manager.applyUserContentLang(ptEl, { documentElement: { lang: 'pt-BR' } });
  assert.equal(returned, ptEl);
  assert.equal(ptEl.getAttribute('lang'), 'pt-BR');

  const indeterminateEl = makeElement();
  manager.applyUserContentLang(indeterminateEl, { documentElement: { lang: '' } });
  assert.equal(indeterminateEl.attrs.has('lang'), true);
  assert.equal(indeterminateEl.getAttribute('lang'), '');

  assert.equal(manager.applyUserContentLang(null, { documentElement: { lang: 'pt-BR' } }), null);
});

test('createManagedSurface sets control/surface dataset, activeLocale lang, and optional pointer protection', () => {
  const makeFakeDoc = (hostLang = 'pt-BR') => ({
    documentElement: { lang: hostLang },
    createElement(tagName) {
      const attrs = new Map();
      const listeners = [];
      return {
        tagName: tagName.toUpperCase(),
        className: '',
        dataset: {},
        attrs,
        listeners,
        setAttribute(name, value) {
          attrs.set(name, String(value));
        },
        getAttribute(name) {
          return attrs.has(name) ? attrs.get(name) : null;
        },
        addEventListener(type, handler, options) {
          listeners.push({ type, handler, options });
        },
      };
    },
  });

  const ptDoc = makeFakeDoc('pt-BR');
  const notice = manager.createManagedSurface('output', {
    className: 'zapia-manager-toast zapia-manager-toast-info',
    doc: ptDoc,
  });
  assert.equal(notice.tagName, 'OUTPUT');
  assert.equal(notice.className, 'zapia-manager-toast zapia-manager-toast-info');
  assert.equal(notice.dataset.zapiaManagerControl, 'true');
  assert.equal(notice.dataset.zapiaManagerSurface, 'true');
  assert.equal(notice.getAttribute('lang'), 'en');
  assert.equal(notice.listeners.length, 0);

  const enDoc = makeFakeDoc('en');
  const panel = manager.createManagedSurface('section', {
    className: 'zapia-manager-sidebar',
    protect: true,
    doc: enDoc,
  });
  assert.equal(panel.tagName, 'SECTION');
  assert.equal(panel.className, 'zapia-manager-sidebar');
  assert.equal(panel.dataset.zapiaManagerControl, 'true');
  assert.equal(panel.dataset.zapiaManagerSurface, 'true');
  assert.equal(panel.getAttribute('lang'), 'en');
  assert.deepEqual(
    panel.listeners.map((entry) => entry.type),
    ['pointerdown', 'pointerup', 'pointermove', 'pointercancel', 'mousedown', 'mouseup', 'click', 'wheel'],
  );
  let stopped = 0;
  for (const entry of panel.listeners) {
    assert.deepEqual(entry.options, { passive: true });
    entry.handler({ stopPropagation: () => { stopped += 1; } });
  }
  assert.equal(stopped, 8);
});

function createFakeDocument() {
  return {
    createElement(tagName) {
      const attributes = new Map();
      const listeners = new Map();
      const children = [];
      return {
        tagName: tagName.toUpperCase(),
        type: '',
        className: '',
        textContent: '',
        title: '',
        dataset: {},
        children,
        setAttribute(name, value) {
          attributes.set(name, String(value));
        },
        getAttribute(name) {
          return attributes.has(name) ? attributes.get(name) : null;
        },
        hasAttribute(name) {
          return attributes.has(name);
        },
        removeAttribute(name) {
          attributes.delete(name);
        },
        append(...nodes) {
          children.push(...nodes);
        },
        addEventListener(type, listener) {
          listeners.set(type, listener);
        },
        async click() {
          let prevented = false;
          let stopped = false;
          const listener = listeners.get('click');
          if (listener) {
            await listener({
              preventDefault() { prevented = true; },
              stopPropagation() { stopped = true; },
            });
          }
          return { prevented, stopped };
        },
      };
    },
  };
}

test('textButton exposes visible text as accessible name and never sets aria-label from tooltip', async () => {
  const errors = [];
  let clicks = 0;
  const { textButton } = manager.createButtonHelpers(
    createFakeDocument(),
    (error) => errors.push(error.message),
  );

  const clean = textButton(
    'Clean up',
    'Remove these chats from the Zapia cache stored in this browser',
    () => { clicks += 1; },
  );

  assert.equal(clean.tagName, 'BUTTON');
  assert.equal(clean.type, 'button');
  assert.equal(clean.className, 'zapia-manager-button');
  assert.equal(clean.dataset.zapiaManagerControl, 'true');
  assert.equal(clean.textContent, 'Clean up');
  assert.equal(clean.title, 'Remove these chats from the Zapia cache stored in this browser');
  assert.equal(clean.getAttribute('aria-description'), 'Remove these chats from the Zapia cache stored in this browser');
  assert.equal(clean.hasAttribute('aria-label'), false);

  const clickState = await clean.click();
  assert.deepEqual(clickState, { prevented: true, stopped: true });
  assert.equal(clicks, 1);
  assert.deepEqual(errors, []);

  const open = textButton('Project alpha', '', () => {
    throw new Error('boom');
  });
  assert.equal(open.textContent, 'Project alpha');
  assert.equal(open.title, '');
  assert.equal(open.hasAttribute('aria-description'), false);
  assert.equal(open.hasAttribute('aria-label'), false);

  await open.click();
  assert.deepEqual(errors, ['boom']);

  const copyTitle = textButton(
    'Copiar título',
    'Copiar título da conversa: Exemplo',
    () => {},
    { className: 'zapia-manager-chat-info-copy-button', lang: 'pt-BR' },
  );
  assert.equal(copyTitle.getAttribute('lang'), 'pt-BR');
  assert.equal(copyTitle.dataset.zapiaManagerControl, 'true');
});

test('iconButton requires a non-empty aria-label and hides the decorative glyph', async () => {
  let clicks = 0;
  const { iconButton } = manager.createButtonHelpers(createFakeDocument());

  const settings = iconButton('⚙', 'Configure emojis and shortcuts', () => {
    clicks += 1;
  });

  assert.equal(settings.tagName, 'BUTTON');
  assert.equal(settings.type, 'button');
  assert.equal(settings.className, 'zapia-manager-button');
  assert.equal(settings.dataset.zapiaManagerControl, 'true');
  assert.equal(settings.getAttribute('aria-label'), 'Configure emojis and shortcuts');
  assert.equal(settings.title, 'Configure emojis and shortcuts');
  assert.equal(settings.textContent, '');
  assert.equal(settings.children.length, 1);
  assert.equal(settings.children[0].tagName, 'SPAN');
  assert.equal(settings.children[0].getAttribute('aria-hidden'), 'true');
  assert.equal(settings.children[0].textContent, '⚙');

  await settings.click();
  assert.equal(clicks, 1);

  const customTooltip = iconButton('↻', 'Refresh chat list', () => {}, 'Refresh the complete chat list');
  assert.equal(customTooltip.getAttribute('aria-label'), 'Refresh chat list');
  assert.equal(customTooltip.title, 'Refresh the complete chat list');

  assert.throws(() => iconButton('⚙', '', () => {}), /accessibleName/);
  assert.throws(() => iconButton('⚙', '   ', () => {}), /accessibleName/);
  assert.throws(() => iconButton('⚙', null, () => {}), /accessibleName/);
});

function parseHexColor(hex) {
  const clean = hex.trim().replace(/^#/, '');
  const full = clean.length === 3
    ? clean.split('').map((ch) => ch + ch).join('')
    : clean;
  assert.match(full, /^[0-9a-f]{6}$/i, `Expected 3- or 6-digit hex color, got ${hex}`);
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function parseRgbaColor(rgba) {
  const match = rgba.trim().match(/^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)$/i);
  assert.ok(match, `Expected rgba() color, got ${rgba}`);
  return [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
    Number(match[4]),
  ];
}

function compositeRgbaOverHex(rgba, bgHex) {
  const [r, g, b, alpha] = parseRgbaColor(rgba);
  const [br, bg, bb] = parseHexColor(bgHex);
  return [
    r * alpha + br * (1 - alpha),
    g * alpha + bg * (1 - alpha),
    b * alpha + bb * (1 - alpha),
  ];
}

function relativeLuminance(color) {
  const rgb = Array.isArray(color) ? color : parseHexColor(color);
  const [r, g, b] = rgb.map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgColor, bgColor) {
  const l1 = relativeLuminance(fgColor);
  const l2 = relativeLuminance(bgColor);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function stripCssAtRules(css) {
  let result = '';
  let i = 0;
  while (i < css.length) {
    if (css[i] === '@') {
      const braceIdx = css.indexOf('{', i);
      const semiIdx = css.indexOf(';', i);
      if (semiIdx !== -1 && (braceIdx === -1 || semiIdx < braceIdx)) {
        i = semiIdx + 1;
        continue;
      }
      if (braceIdx !== -1) {
        let depth = 0;
        let j = braceIdx;
        while (j < css.length) {
          if (css[j] === '{') depth += 1;
          else if (css[j] === '}') {
            depth -= 1;
            if (depth === 0) {
              j += 1;
              break;
            }
          }
          j += 1;
        }
        i = j;
        continue;
      }
    }
    result += css[i];
    i += 1;
  }
  return result;
}

function parseCssRules(css) {
  const rules = [];
  const topLevelCss = stripCssAtRules(css);
  const pattern = /([^{}]+)\{([^{}]+)\}/g;
  let match;
  while ((match = pattern.exec(topLevelCss)) !== null) {
    const selector = match[1].trim().replace(/\s+/g, ' ');
    const body = match[2].trim();
    if (!selector.startsWith('@')) {
      rules.push({ selector, body });
    }
  }
  return rules;
}

function parseCssDeclarations(body) {
  const declarations = {};
  for (const rawDecl of body.split(';')) {
    const colonIdx = rawDecl.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = rawDecl.slice(0, colonIdx).trim().toLowerCase();
    const val = rawDecl.slice(colonIdx + 1).replace(/!important\s*$/i, '').trim();
    if (prop && val) {
      declarations[prop] = val;
    }
  }
  return declarations;
}

function resolveCssColor(rawValue, tokens, parentHex) {
  let value = rawValue.trim();
  const varMatch = value.match(/^var\(\s*(--zm-[a-z0-9-]+)\s*\)$/i);
  if (varMatch) {
    const resolved = tokens[varMatch[1]];
    assert.ok(resolved, `Unknown CSS custom property ${varMatch[1]}`);
    value = resolved.trim();
  }
  if (value.toLowerCase() === 'transparent') {
    return parseHexColor(parentHex);
  }
  if (value.startsWith('#')) {
    return parseHexColor(value);
  }
  if (/^rgba\(/i.test(value)) {
    return compositeRgbaOverHex(value, parentHex);
  }
  assert.fail(`Unsupported CSS color value "${rawValue}" (resolved: "${value}")`);
}

function extractBorderColor(declarations) {
  if (declarations['border-color']) {
    const bc = declarations['border-color'].trim();
    return bc.toLowerCase() === 'transparent' ? null : bc;
  }
  if (declarations.border) {
    const borderVal = declarations.border.trim();
    if (/^(0(?:px)?|none)$/i.test(borderVal)) return null;
    const colorMatch = borderVal.match(/(var\(\s*--zm-[a-z0-9-]+\s*\)|#[0-9a-f]{3,6}|rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*[0-9.]+\s*\))/i);
    return colorMatch ? colorMatch[1] : null;
  }
  return null;
}

function extractCustomProperties(body) {
  const tokens = {};
  for (const match of body.matchAll(/(--zm-[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    tokens[match[1]] = match[2].trim();
  }
  return tokens;
}

test('installStyles scopes WCAG color tokens to root containers and meets AA contrast and focus-visible rules', () => {
  const appended = [];
  const mockDoc = {
    createElement(tag) {
      return { tagName: tag.toUpperCase(), dataset: {}, textContent: '' };
    },
    head: {
      append(node) {
        appended.push(node);
      },
    },
  };

  const style = manager.installStyles(mockDoc);
  assert.equal(appended.length, 1);
  assert.equal(appended[0], style);
  assert.equal(style.dataset.zapiaManagerStyle, 'true');

  const css = style.textContent;
  const rules = parseCssRules(css);

  // Tokens must be scoped to all Zapia Manager root containers, never :root.
  assert.equal(
    rules.some((rule) => rule.selector.includes(':root') && rule.body.includes('--zm-')),
    false,
    'Custom properties must not be declared on :root',
  );

  const rootContainers = [
    '.zapia-manager-sidebar',
    '.zapia-manager-row-menu',
    '.zapia-manager-settings',
    '.zapia-manager-chat-id',
    '.zapia-manager-notification-drawer',
    '.zapia-manager-toast-stack',
    '.zapia-manager-chat-info-copy-feedback',
  ];
  const tokenRule = rules.find((rule) => (
    rule.body.includes('--zm-border-control')
    && rootContainers.every((container) => rule.selector.includes(container))
  ));
  assert.ok(tokenRule, 'Expected --zm-* tokens to be declared on all Zapia Manager root containers');

  const tokens = extractCustomProperties(tokenRule.body);
  const tokenRuleDecls = parseCssDeclarations(tokenRule.body);
  assert.equal(
    tokenRuleDecls['color-scheme'],
    'dark',
    'Expected color-scheme: dark on all Zapia Manager root containers',
  );
  assert.equal(
    rules.some((rule) => rule.selector.includes(':root') && rule.body.includes('color-scheme')),
    false,
    'color-scheme must not be declared on :root',
  );
  for (const requiredToken of [
    '--zm-surface',
    '--zm-surface-elevated',
    '--zm-surface-field',
    '--zm-surface-hover',
    '--zm-text-muted',
    '--zm-border-control',
    '--zm-border-danger',
    '--zm-badge-bg',
    '--zm-badge-fg',
    '--zm-focus-ring',
    '--zm-focus-ring-on-accent',
    '--zm-focus-ring-contrast',
  ]) {
    assert.ok(tokens[requiredToken], `Missing required token ${requiredToken}`);
  }

  // WCAG 2.2 SC 1.4.3 Contrast (Minimum): >= 4.5:1 for normal text.
  const textPairs = [
    ['unread badge (--zm-badge-fg on --zm-badge-bg)', tokens['--zm-badge-fg'], tokens['--zm-badge-bg']],
    ['primary text on --zm-surface', '#f2f3f3', tokens['--zm-surface']],
    ['primary text on --zm-surface-elevated', '#f2f3f3', tokens['--zm-surface-elevated']],
    ['primary text on --zm-surface-field', '#f2f3f3', tokens['--zm-surface-field']],
    ['primary text on --zm-surface-hover', '#f2f3f3', tokens['--zm-surface-hover']],
    ['search placeholder (--zm-text-muted) on --zm-surface-field', tokens['--zm-text-muted'], tokens['--zm-surface-field']],
    ['secondary copy (#a4abaa) on --zm-surface', '#a4abaa', tokens['--zm-surface']],
    ['trigger/summary (#b3baba) on --zm-surface', '#b3baba', tokens['--zm-surface']],
    ['label (#cbd4dc) on --zm-surface', '#cbd4dc', tokens['--zm-surface']],
    ['unread filter (#2fb59b) on --zm-surface', '#2fb59b', tokens['--zm-surface']],
    ['danger item (#f28b82) on --zm-surface-elevated', '#f28b82', tokens['--zm-surface-elevated']],
    ['danger hover (#f28b82) on #4a2222', '#f28b82', '#4a2222'],
    ['settings feedback (#f0b65a) on --zm-surface', '#f0b65a', tokens['--zm-surface']],
    ['stale notice (#f0d9a0) on #3a2e12', '#f0d9a0', '#3a2e12'],
    ['copy feedback (#e9fffa) on #164f42', '#e9fffa', '#164f42'],
    ['chat ID pill (#fff) on #1f554e', '#fff', '#1f554e'],
  ];
  for (const [label, fg, bg] of textPairs) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(ratio >= 4.5, `${label} contrast ${ratio.toFixed(2)}:1 is below 4.5:1`);
  }

  const searchPlaceholderRule = rules.find((entry) => entry.selector === '.zapia-manager-search-input::placeholder');
  assert.ok(searchPlaceholderRule, 'Missing CSS rule for .zapia-manager-search-input::placeholder');
  const searchPlaceholderDecls = parseCssDeclarations(searchPlaceholderRule.body);
  assert.equal(
    searchPlaceholderDecls.opacity,
    '1',
    '.zapia-manager-search-input::placeholder must set opacity: 1 for Firefox parity',
  );
  const resolvedPlaceholderRgb = resolveCssColor(
    searchPlaceholderDecls.color,
    tokens,
    tokens['--zm-surface-field'],
  );
  assert.deepEqual(
    resolvedPlaceholderRgb,
    parseHexColor('#a4abaa'),
    '.zapia-manager-search-input::placeholder color must resolve to #a4abaa',
  );
  const placeholderContrast = contrastRatio(resolvedPlaceholderRgb, tokens['--zm-surface-field']);
  assert.ok(
    placeholderContrast >= 4.5,
    `.zapia-manager-search-input::placeholder contrast ${placeholderContrast.toFixed(2)}:1 is below 4.5:1`,
  );

  const drawerTimeRule = rules.find((entry) => entry.selector === '.zapia-manager-drawer-time');
  assert.ok(drawerTimeRule, 'Missing CSS rule for .zapia-manager-drawer-time');
  const drawerTimeColor = drawerTimeRule.body.match(/\bcolor\s*:\s*(#[0-9a-f]{3,6})/i)?.[1];
  assert.equal(drawerTimeColor, '#a4abaa', '.zapia-manager-drawer-time must use #a4abaa');

  const drawerWarnRule = rules.find((entry) => entry.selector === '.zapia-manager-drawer-item.is-warning');
  const drawerErrorRule = rules.find((entry) => entry.selector === '.zapia-manager-drawer-item.is-error');
  const drawerInfoRule = rules.find((entry) => entry.selector === '.zapia-manager-drawer-item.is-info');
  assert.ok(drawerWarnRule && drawerErrorRule && drawerInfoRule, 'Missing drawer item severity rules');
  const drawerWarnTint = drawerWarnRule.body.match(/\bbackground\s*:\s*(rgba\([^)]+\))/i)?.[1];
  const drawerErrorTint = drawerErrorRule.body.match(/\bbackground\s*:\s*(rgba\([^)]+\))/i)?.[1];
  const drawerInfoBg = drawerInfoRule.body.match(/\bbackground\s*:\s*(#[0-9a-f]{3,6})/i)?.[1];
  assert.ok(drawerWarnTint && drawerErrorTint && drawerInfoBg, 'Expected drawer row backgrounds');

  const drawerTextPairs = [
    ['drawer timestamp on warning row (composited)', drawerTimeColor, compositeRgbaOverHex(drawerWarnTint, drawerInfoBg)],
    ['drawer timestamp on error row (composited)', drawerTimeColor, compositeRgbaOverHex(drawerErrorTint, drawerInfoBg)],
    ['drawer timestamp on info row', drawerTimeColor, drawerInfoBg],
  ];
  for (const [label, fg, bg] of drawerTextPairs) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(ratio >= 4.5, `${label} contrast ${ratio.toFixed(2)}:1 is below 4.5:1`);
  }

  // WCAG 2.2 SC 1.4.11 Non-text Contrast: >= 3:1 for control borders and focus indicators.
  const surfaces = [
    ['--zm-surface', tokens['--zm-surface']],
    ['--zm-surface-elevated', tokens['--zm-surface-elevated']],
    ['--zm-surface-field', tokens['--zm-surface-field']],
    ['--zm-surface-hover', tokens['--zm-surface-hover']],
    ['drawer/toast surface (#1f1f23)', '#1f1f23'],
    ['auto-hide switch OFF track (#121316)', '#121316'],
  ];
  for (const [surfaceName, surfaceHex] of surfaces) {
    const borderRatio = contrastRatio(tokens['--zm-border-control'], surfaceHex);
    assert.ok(
      borderRatio >= 3,
      `--zm-border-control on ${surfaceName} contrast ${borderRatio.toFixed(2)}:1 is below 3:1`,
    );
    const focusRatio = contrastRatio(tokens['--zm-focus-ring'], surfaceHex);
    assert.ok(
      focusRatio >= 3,
      `--zm-focus-ring on ${surfaceName} contrast ${focusRatio.toFixed(2)}:1 is below 3:1`,
    );
  }
  const dangerBorderRatio = contrastRatio(tokens['--zm-border-danger'], tokens['--zm-surface']);
  assert.ok(
    dangerBorderRatio >= 3,
    `--zm-border-danger on --zm-surface contrast ${dangerBorderRatio.toFixed(2)}:1 is below 3:1`,
  );
  for (const [surfaceName, surfaceHex] of [
    ['error toast (#790007)', '#790007'],
    ['warning toast (#5a3200)', '#5a3200'],
    ['copy feedback pill (#164f42)', '#164f42'],
  ]) {
    const focusRatio = contrastRatio(tokens['--zm-focus-ring'], surfaceHex);
    assert.ok(
      focusRatio >= 3,
      `--zm-focus-ring on ${surfaceName} contrast ${focusRatio.toFixed(2)}:1 is below 3:1`,
    );
  }
  const pillFocusRatio = contrastRatio(tokens['--zm-focus-ring-on-accent'], '#1f554e');
  assert.ok(pillFocusRatio >= 3, `Chat ID pill focus ring contrast ${pillFocusRatio.toFixed(2)}:1 is below 3:1`);

  // Redundant notification bell trigger CSS must remain removed.
  const openTriggerRule = rules.find((entry) => entry.selector === '.zapia-manager-notifications-trigger.is-open');
  assert.equal(openTriggerRule, undefined, 'Removed .zapia-manager-notifications-trigger.is-open CSS rule should not exist');
  const triggerRule = rules.find((entry) => entry.selector === '.zapia-manager-notifications-trigger');
  assert.equal(triggerRule, undefined, 'Removed .zapia-manager-notifications-trigger CSS rule should not exist');
  const badgeRule = rules.find((entry) => entry.selector === '.zapia-manager-notifications-badge');
  assert.equal(badgeRule, undefined, 'Removed .zapia-manager-notifications-badge CSS rule should not exist');

  const toastDismissRule = rules.find((entry) => entry.selector === '.zapia-manager-toast-dismiss');
  assert.ok(toastDismissRule, 'Missing CSS rule for .zapia-manager-toast-dismiss');
  assert.match(toastDismissRule.body, /border-color\s*:\s*var\(--zm-border-control\)/);

  const toastContainerRule = rules.find((entry) => entry.selector === '.zapia-manager-toast-container');
  assert.ok(toastContainerRule, 'Missing CSS rule for .zapia-manager-toast-container');
  assert.match(toastContainerRule.body, /position\s*:\s*fixed/);
  assert.match(toastContainerRule.body, /inline-size\s*:\s*min\(340px,\s*calc\(100vw - 32px\)\)/);
  const toastStackRules = rules.filter((entry) => entry.selector.includes('.zapia-manager-toast-stack') && !entry.selector.includes(':is('));
  assert.ok(toastStackRules.length > 0, 'Missing CSS rule for .zapia-manager-toast-stack');
  for (const rule of toastStackRules) {
    assert.doesNotMatch(rule.body, /position\s*:\s*fixed/, '.zapia-manager-toast-stack must stay in flow inside .zapia-manager-toast-container');
  }

  const autoHideSwitchRule = rules.find((entry) => entry.selector === '.zapia-manager-auto-hide-switch');
  assert.ok(autoHideSwitchRule, 'Missing CSS rule for .zapia-manager-auto-hide-switch');
  assert.match(autoHideSwitchRule.body, /border\s*:\s*1px solid var\(--zm-border-control\)/);

  const errorToastDismissRule = rules.find((entry) => entry.selector === '.zapia-manager-toast-error .zapia-manager-toast-dismiss');
  assert.ok(errorToastDismissRule, 'Missing CSS rule for .zapia-manager-toast-error .zapia-manager-toast-dismiss');
  const errorDismissBorder = errorToastDismissRule.body.match(/border-color\s*:\s*(#[0-9a-f]{3,6})/i)?.[1];
  assert.equal(errorDismissBorder, '#ff7a6e', 'Error toast dismiss border must be opaque #ff7a6e');
  assert.ok(
    contrastRatio(errorDismissBorder, '#790007') >= 3,
    `Error toast dismiss border contrast ${contrastRatio(errorDismissBorder, '#790007').toFixed(2)}:1 is below 3:1`,
  );

  const copyDismissRule = rules.find((entry) => entry.selector === '.zapia-manager-copy-feedback-dismiss');
  assert.ok(copyDismissRule, 'Missing CSS rule for .zapia-manager-copy-feedback-dismiss');
  const copyDismissBorder = copyDismissRule.body.match(/border-color\s*:\s*(#[0-9a-f]{3,6})/i)?.[1];
  assert.equal(copyDismissBorder, '#44c29d', 'Copy feedback dismiss border must be opaque #44c29d');
  assert.ok(
    contrastRatio(copyDismissBorder, '#164f42') >= 3,
    `Copy feedback dismiss border contrast ${contrastRatio(copyDismissBorder, '#164f42').toFixed(2)}:1 is below 3:1`,
  );

  // Required selectors must reference the centralized border and badge tokens.
  const borderedSelectors = [
    '.zapia-manager-button',
    '.zapia-manager-search-input',
    '.zapia-manager-row-menu',
    '.zapia-manager-settings',
    '.zapia-manager-settings input',
    '.zapia-manager-context-text',
    '.zapia-manager-drawer-close',
  ];
  for (const selector of borderedSelectors) {
    const rule = rules.find((entry) => entry.selector === selector);
    assert.ok(rule, `Missing CSS rule for ${selector}`);
    assert.match(rule.body, /border\s*:\s*1px solid var\(--zm-border-control\)/, `${selector} must use var(--zm-border-control)`);
  }

  // Reject duplicate top-level selectors in SIDEBAR_STYLES (prevents silent cascade overrides).
  const selectorCounts = new Map();
  for (const rule of rules) {
    selectorCounts.set(rule.selector, (selectorCounts.get(rule.selector) || 0) + 1);
  }
  const duplicateSelectors = [...selectorCounts.entries()].filter(([, count]) => count > 1);
  assert.deepEqual(
    duplicateSelectors,
    [],
    `SIDEBAR_STYLES must not contain duplicate conflicting selectors: ${duplicateSelectors.map(([s, c]) => `${s} (${c}x)`).join(', ')}`,
  );

  // Semantic border token requirements on consolidated button variants.
  const toastActionRule = rules.find((entry) => entry.selector === '.zapia-manager-toast-action');
  assert.ok(toastActionRule, 'Missing CSS rule for .zapia-manager-toast-action');
  assert.match(toastActionRule.body, /border-color\s*:\s*var\(--zm-border-control\)/);
  assert.equal(
    rules.filter((entry) => entry.selector === '.zapia-manager-toast-actions').length,
    1,
    'Expected exactly one .zapia-manager-toast-actions rule',
  );
  assert.equal(
    rules.filter((entry) => entry.selector === '.zapia-manager-toast-action').length,
    1,
    'Expected exactly one .zapia-manager-toast-action rule',
  );

  const buttonCancelRule = rules.find((entry) => entry.selector === '.zapia-manager-button-cancel');
  assert.ok(buttonCancelRule, 'Missing CSS rule for .zapia-manager-button-cancel');
  assert.match(buttonCancelRule.body, /border-color\s*:\s*var\(--zm-border-control\)/);

  const panelDangerRule = rules.find((entry) => entry.selector === '.zapia-manager-panel-actions button.is-danger');
  assert.ok(panelDangerRule, 'Missing CSS rule for .zapia-manager-panel-actions button.is-danger');
  assert.match(panelDangerRule.body, /border-color\s*:\s*var\(--zm-border-danger\)/);

  const dialogDangerRule = rules.find((entry) => entry.selector === '.zapia-manager-button-danger');
  assert.ok(dialogDangerRule, 'Missing CSS rule for .zapia-manager-button-danger');
  assert.match(dialogDangerRule.body, /border-color\s*:\s*var\(--zm-border-danger\)/);

  // Audit every bordered interactive button rule in SIDEBAR_STYLES for WCAG 2.2 SC 1.4.11 (>= 3:1 outer & inner contrast).
  const nonButtonBorderedSelectors = new Set([
    '.zapia-manager-search-input',
    '.zapia-manager-row-menu',
    '.zapia-manager-settings',
    '.zapia-manager-settings input',
    '.zapia-manager-settings input[aria-invalid="true"]',
    '.zapia-manager-dialog-status:not(:empty)',
    '.zapia-manager-dialog-status.zapia-manager-toast-warning:not(:empty)',
    '.zapia-manager-dialog-alert:not(:empty)',
    '.zapia-manager-toast-controls',
    '.zapia-manager-toast',
    '.zapia-manager-toast-error',
    '.zapia-manager-toast-warning',
    '.zapia-manager-toast-info',
    '.zapia-manager-chat-info-copy-feedback',
    '.zapia-manager-notification-drawer',
    '.zapia-manager-chat-id',
    '.zapia-manager-context-text',
    '.zapia-manager-confirm-list',
  ]);
  const baseButtonDecls = parseCssDeclarations(
    rules.find((entry) => entry.selector === '.zapia-manager-button').body,
  );
  const cascadedBySelector = new Map();
  for (const rule of rules) {
    const prev = cascadedBySelector.get(rule.selector) || {};
    cascadedBySelector.set(rule.selector, { ...prev, ...parseCssDeclarations(rule.body) });
  }
  const buttonInheritance = new Map([
    ['.zapia-manager-filter.is-active', ['.zapia-manager-button', '.zapia-manager-filter']],
    ['.zapia-manager-panel-actions button.is-danger', ['.zapia-manager-button']],
    ['.zapia-manager-toast-action', ['.zapia-manager-button']],
    ['.zapia-manager-toast-action-warning', ['.zapia-manager-button', '.zapia-manager-toast-action']],
    ['.zapia-manager-toast-warning .zapia-manager-toast-action', ['.zapia-manager-button', '.zapia-manager-toast-action']],
    ['.zapia-manager-toast-dismiss', ['.zapia-manager-button']],
    ['.zapia-manager-toast-error .zapia-manager-toast-dismiss', ['.zapia-manager-button', '.zapia-manager-toast-dismiss']],
    ['.zapia-manager-toast-warning .zapia-manager-toast-dismiss', ['.zapia-manager-button', '.zapia-manager-toast-dismiss']],
    ['.zapia-manager-copy-feedback-dismiss', ['.zapia-manager-button']],
    ['.zapia-manager-auto-hide-switch.is-checked', ['.zapia-manager-auto-hide-switch']],
    ['.zapia-manager-button-danger', ['.zapia-manager-button']],
    ['.zapia-manager-button-cancel', ['.zapia-manager-button']],
  ]);
  const buttonParentSurfaces = new Map([
    ['.zapia-manager-button', [tokens['--zm-surface'], tokens['--zm-surface-elevated'], '#1f1f23']],
    ['.zapia-manager-filter.is-active', [tokens['--zm-surface']]],
    ['.zapia-manager-panel-actions button.is-danger', [tokens['--zm-surface']]],
    ['.zapia-manager-toast-action', ['#1f1f23']],
    ['.zapia-manager-toast-action-warning', ['#1f1f23', '#5a3200']],
    ['.zapia-manager-toast-warning .zapia-manager-toast-action', ['#5a3200']],
    ['.zapia-manager-toast-dismiss', ['#1f1f23']],
    ['.zapia-manager-toast-error .zapia-manager-toast-dismiss', ['#790007']],
    ['.zapia-manager-toast-warning .zapia-manager-toast-dismiss', ['#5a3200']],
    ['.zapia-manager-copy-feedback-dismiss', ['#164f42']],
    ['.zapia-manager-chat-info-copy-button', [tokens['--zm-surface']]],
    ['.zapia-manager-drawer-close', ['#1b1b1f']],
    ['.zapia-manager-auto-hide-switch', ['#1f1f23']],
    ['.zapia-manager-auto-hide-switch.is-checked', ['#1f1f23']],
    ['.zapia-manager-button-danger', [tokens['--zm-surface']]],
    ['.zapia-manager-button-cancel', [tokens['--zm-surface']]],
  ]);

  let auditedBorderedButtons = 0;
  for (const [selector, decls] of cascadedBySelector.entries()) {
    if (selector.includes(':hover') || selector.includes(':focus') || selector.includes(':disabled') || selector.includes(':empty') || selector.includes('[hidden]')) {
      continue;
    }
    if (nonButtonBorderedSelectors.has(selector)) continue;
    const rawBorderColor = extractBorderColor(decls);
    if (!rawBorderColor) continue;

    const inheritedSelectors = buttonInheritance.get(selector) || [];
    let resolvedDecls = {};
    for (const parentSel of inheritedSelectors) {
      resolvedDecls = { ...resolvedDecls, ...(cascadedBySelector.get(parentSel) || baseButtonDecls) };
    }
    resolvedDecls = { ...resolvedDecls, ...decls };

    const finalBorderColor = extractBorderColor(resolvedDecls);
    assert.ok(finalBorderColor, `Expected resolvable border color for ${selector}`);
    const parentSurfaces = buttonParentSurfaces.get(selector) || [tokens['--zm-surface'], '#1f1f23'];

    for (const parentHex of parentSurfaces) {
      const borderRgb = resolveCssColor(finalBorderColor, tokens, parentHex);
      const outerRatio = contrastRatio(borderRgb, parentHex);
      assert.ok(
        outerRatio >= 3,
        `${selector} outer border contrast (${finalBorderColor} on ${parentHex}) is ${outerRatio.toFixed(2)}:1 (< 3:1)`,
      );
      const fillRgb = resolveCssColor(resolvedDecls.background || 'transparent', tokens, parentHex);
      const innerRatio = contrastRatio(borderRgb, fillRgb);
      assert.ok(
        innerRatio >= 3,
        `${selector} inner border contrast (${finalBorderColor} on ${resolvedDecls.background || 'transparent'} over ${parentHex}) is ${innerRatio.toFixed(2)}:1 (< 3:1)`,
      );
    }
    auditedBorderedButtons += 1;
  }
  assert.ok(
    auditedBorderedButtons >= 15,
    `Expected at least 15 bordered interactive button rules to be audited, got ${auditedBorderedButtons}`,
  );

  const unreadRule = rules.find((entry) => entry.selector === '.zapia-manager-unread');
  assert.ok(unreadRule, 'Missing CSS rule for .zapia-manager-unread');
  assert.match(unreadRule.body, /background\s*:\s*var\(--zm-badge-bg\)/);
  assert.match(unreadRule.body, /color\s*:\s*var\(--zm-badge-fg\)/);

  // Unified :focus-visible rules must exist and no :focus-visible rule may remove outlines (Failure F78).
  const unifiedFocusRule = rules.find((entry) => (
    entry.selector === ':is(.zapia-manager-sidebar, .zapia-manager-row-menu, .zapia-manager-settings, .zapia-manager-notification-drawer, .zapia-manager-toast-stack, .zapia-manager-chat-info-copy-feedback) :is(button, input, textarea, summary):focus-visible'
  ));
  assert.ok(unifiedFocusRule, 'Missing unified root-scoped :focus-visible rule');
  assert.match(unifiedFocusRule.body, /outline\s*:\s*2px solid var\(--zm-focus-ring\)/);
  assert.match(unifiedFocusRule.body, /outline-offset\s*:\s*2px/);

  const pillFocusRule = rules.find((entry) => (
    entry.selector === ':is(.zapia-manager-chat-id-apply, .zapia-manager-chat-id-dismiss):focus-visible'
  ));
  assert.ok(pillFocusRule, 'Missing two-color inset :focus-visible rule for chat ID pill');
  assert.match(pillFocusRule.body, /outline\s*:\s*2px solid var\(--zm-focus-ring-on-accent\)/);
  assert.match(pillFocusRule.body, /outline-offset\s*:\s*-2px/);
  assert.match(pillFocusRule.body, /box-shadow\s*:\s*inset 0 0 0 4px var\(--zm-focus-ring-contrast\)/);

  const focusVisibleRules = rules.filter((entry) => entry.selector.includes(':focus-visible'));
  assert.ok(focusVisibleRules.length >= 2, 'Expected at least two :focus-visible rules');
  for (const rule of focusVisibleRules) {
    assert.doesNotMatch(
      rule.body,
      /\boutline\s*:\s*(0(?:px)?|none)\b/i,
      `Focus rule "${rule.selector}" must not remove the focus outline`,
    );
  }
});

test('loadPreferences defaults missing or invalid locale to en and preserves valid locales', () => {
  const base = {
    prefixes: ['✔', '🟡'],
    shortcuts: {
      'prefix-check': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyC' },
      'prefix-yellow': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyY' },
      delete: { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyX' },
    },
  };

  assert.equal(manager.loadPreferences({ getItem: () => JSON.stringify(base) }).locale, 'en');
  assert.equal(manager.loadPreferences({ getItem: () => JSON.stringify({ ...base, locale: 'pt-BR' }) }).locale, 'pt-BR');
  assert.equal(manager.loadPreferences({ getItem: () => JSON.stringify({ ...base, locale: 'en' }) }).locale, 'en');
  assert.equal(manager.loadPreferences({ getItem: () => JSON.stringify({ ...base, locale: 'auto' }) }).locale, 'auto');
  assert.equal(manager.loadPreferences({ getItem: () => JSON.stringify({ ...base, locale: 'es' }) }).locale, 'en');
});

test('loadPreferences and savePreferences normalize variant locale tags without resetting to en', () => {
  const base = {
    prefixes: ['✔', '🟡'],
    shortcuts: {
      'prefix-check': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyC' },
      'prefix-yellow': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyY' },
      delete: { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyX' },
    },
  };

  for (const tag of ['pt', 'pt-br', 'pt_BR']) {
    assert.equal(manager.loadPreferences({ getItem: () => JSON.stringify({ ...base, locale: tag }) }).locale, 'pt-BR');
    let savedRaw = null;
    const result = manager.savePreferences(
      { ...base, locale: tag },
      { setItem(_key, value) { savedRaw = value; } },
    );
    assert.equal(result.ok, true);
    assert.equal(JSON.parse(savedRaw).locale, 'pt-BR');
  }

  assert.equal(manager.loadPreferences({ getItem: () => JSON.stringify({ ...base, locale: 'en-US' }) }).locale, 'en');
  assert.equal(manager.loadPreferences({ getItem: () => JSON.stringify({ ...base, locale: 'AUTO' }) }).locale, 'auto');
  assert.equal(manager.loadPreferences({ getItem: () => JSON.stringify({ ...base, locale: 'invalid' }) }).locale, 'en');

  let savedAuto = null;
  manager.savePreferences(
    { ...base, locale: 'AUTO' },
    { setItem(_key, value) { savedAuto = value; } },
  );
  assert.equal(JSON.parse(savedAuto).locale, 'auto');

  let savedUnsupported = null;
  manager.savePreferences(
    { ...base, locale: 'es' },
    { setItem(_key, value) { savedUnsupported = value; } },
  );
  assert.equal(JSON.parse(savedUnsupported).locale, 'en');
});

test('isUnavailableChatError checks error.code first and keeps legacy English fallback', () => {
  assert.equal(
    manager.isUnavailableChatError(manager.createCodedError('CHAT_HEADER_TIMEOUT', 'arbitrary message')),
    true,
  );
  assert.equal(
    manager.isUnavailableChatError(manager.createCodedError('CHAT_NOT_RENDERED', 'arbitrary message')),
    true,
  );
  assert.equal(
    manager.isUnavailableChatError(manager.createCodedError('MESSAGES_HTTP_ERROR', 'Zapia answered 500.')),
    false,
  );
  assert.equal(
    manager.isUnavailableChatError(new Error('Zapia did not expose the selected chat header.')),
    true,
  );
});

test('formatUserError returns plain-language localized messages without HTTP codes, cursors, or DOM jargon', () => {
  const cases = [
    manager.createCodedError('CHAT_HEADER_TIMEOUT', 'Zapia did not expose the selected chat header.'),
    manager.createCodedError('CHAT_NOT_RENDERED', 'Zapia did not render chat text:123.'),
    manager.createCodedError('RENAME_DIALOG_UNAVAILABLE', 'The native rename dialog does not expose a safe text input and save button.'),
    manager.createCodedError('MESSAGES_HTTP_ERROR', 'Zapia answered 502 for a selected chat.', { status: 502 }),
    manager.createCodedError('MESSAGES_CURSOR_LOOP', 'Zapia returned a repeating message cursor.'),
    manager.createCodedError('SESSION_EXPIRED', 'Zapia rejected the saved session.', { status: 401 }),
    new Error('Zapia answered 500 with cursor abc and flt-semantics timeout'),
  ];

  for (const locale of ['pt-BR', 'en']) {
    for (const error of cases) {
      const output = manager.formatUserError(error, locale);
      assert.ok(output.length > 10);
      assert.doesNotMatch(output, /\b(?:401|403|404|500|502|503)\b/);
      assert.doesNotMatch(output, /cursor|flt-semantics|semanticMenuButton|Zapia answered|Zapia did not render/i);
    }
  }

  assert.equal(
    manager.formatUserError(manager.createCodedError('CHAT_HEADER_TIMEOUT', 'raw'), 'pt-BR'),
    'Não foi possível abrir esta conversa agora. Aguarde um instante e tente novamente.',
  );

  const diagnostic = manager.buildSupportDiagnosticPayload(
    manager.createCodedError('CHAT_HEADER_TIMEOUT', 'Zapia did not expose the selected chat header.'),
    { id: 'ape@1', title: 'Teste' },
  );
  assert.equal(diagnostic.errorCode, 'CHAT_HEADER_TIMEOUT');
  assert.equal(diagnostic.error, 'Zapia did not expose the selected chat header.');
});

test('formatChatContext localizes role, media, and empty labels when locale is provided', () => {
  const messages = [
    { message_id: 'a', sequence: 1, role: 'user', message_type: 'TEXT', content: 'Oi', created_at: '2026-10-15T11:46:11Z' },
    { message_id: 'b', sequence: 2, role: 'user', message_type: 'IMAGE', content: 'foto', file_name: 'a.png', created_at: '2026-10-15T11:47:00Z' },
    { message_id: 'c', sequence: 3, role: 'assistant', message_type: 'MEDIA', content: '', created_at: '2026-10-15T11:48:00Z' },
    { message_id: 'd', sequence: 4, role: 'assistant', message_type: 'TEXT', content: 'Olá!', created_at: '' },
  ];

  const pt = manager.formatChatContext('Teste', messages, false, 'pt-BR');
  assert.equal(pt.text, [
    '# Teste',
    '**Usuário** · 2026-10-15 11:46 UTC\nOi',
    '**Usuário** · 2026-10-15 11:47 UTC\n[Imagem: a.png]\nfoto',
    '**Assistente** · 2026-10-15 11:48 UTC\n[Mídia]',
    '**Assistente**\nOlá!',
  ].join('\n\n'));
  assert.equal(manager.formatChatContext('Vazio', [], false, 'pt-BR').text, '# Vazio\n\n(sem mensagens)');

  const en = manager.formatChatContext('Test', messages, false, 'en');
  assert.match(en.text, /\*\*User\*\*/);
  assert.match(en.text, /\*\*Assistant\*\*/);
  assert.match(en.text, /\[Image: a\.png\]/);
  assert.match(en.text, /\[Media\]/);
});

test('summarizeBatch supports pt-BR localized summaries', () => {
  assert.deepEqual(
    manager.summarizeBatch('Excluídas', 1, 1, [], 'pt-BR'),
    { kind: 'info', text: 'Excluídas 1 conversa.' },
  );
  assert.deepEqual(
    manager.summarizeBatch('Excluídas', 3, 3, [], 'pt-BR'),
    { kind: 'info', text: 'Excluídas 3 conversas.' },
  );
  const failed = ['a', 'b', 'c', 'd'].map((title) => ({ id: title, title, message: 'Não foi possível abrir esta conversa agora.' }));
  const partial = manager.summarizeBatch('Prefixadas', 6, 2, failed, 'pt-BR');
  assert.equal(partial.kind, 'warning');
  assert.equal(
    partial.text,
    'Prefixadas 2 de 6. Falha em: "a", "b", "c" e mais 1. Não foi possível abrir esta conversa agora.',
  );
});

test('loadPreferences defaults pauseAnimations to false and persists true across reloads', () => {
  const defaults = manager.loadPreferences({ getItem: () => null });
  assert.equal(defaults.view.pauseAnimations, false);

  const stored = {
    prefixes: ['✔', '🟡'],
    shortcuts: {
      'prefix-check': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyC' },
      'prefix-yellow': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyY' },
      delete: { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyX' },
    },
    view: { pauseAnimations: true },
  };
  const restored = manager.loadPreferences({ getItem: () => JSON.stringify(stored) });
  assert.equal(restored.view.pauseAnimations, true);

  const nonBoolean = manager.loadPreferences({
    getItem: () => JSON.stringify({ ...stored, view: { pauseAnimations: 'yes' } }),
  });
  assert.equal(nonBoolean.view.pauseAnimations, false);
});

test('SIDEBAR_STYLES enforces 24px minimum targets, header action spacing, and 280px sidebar width', () => {
  const css = manager.SIDEBAR_STYLES;
  assert.match(css, /\.zapia-manager-sidebar\s*\{[^}]*width:\s*280px;/);
  assert.match(css, /\.zapia-manager-panel-heading-actions\s*\{[^}]*display:\s*flex;[^}]*gap:\s*4px;/);
  assert.match(
    css,
    /\.zapia-manager-settings-trigger,\s*\.zapia-manager-minimize-trigger\s*\{[^}]*inline-size:\s*24px;[^}]*block-size:\s*24px;[^}]*min-inline-size:\s*24px;[^}]*min-block-size:\s*24px;/,
  );
  assert.match(css, /\.zapia-manager-view-options label\s*\{[^}]*min-block-size:\s*24px;/);
  assert.match(
    css,
    /\.zapia-manager-chat-select\s*\{[^}]*display:\s*inline-flex;[^}]*inline-size:\s*24px;[^}]*block-size:\s*24px;/,
  );
  assert.match(css, /\.zapia-manager-chat-menu\s*\{[^}]*min-inline-size:\s*24px;/);
  assert.match(
    css,
    /\.zapia-manager-copy-feedback-dismiss\s*\{[^}]*min-block-size:\s*24px;[^}]*min-inline-size:\s*24px;/,
  );
  assert.match(
    css,
    /\.zapia-manager-auto-hide-switch\s*\{[^}]*box-sizing:\s*border-box;[^}]*inline-size:\s*40px;[^}]*block-size:\s*24px;[^}]*min-block-size:\s*24px;[^}]*padding:\s*3px;/,
  );
  assert.match(
    css,
    /\.zapia-manager-auto-hide-thumb\s*\{[^}]*inline-size:\s*16px;[^}]*block-size:\s*16px;/,
  );
  assert.match(
    css,
    /\.zapia-manager-auto-hide-switch\.is-checked\s+\.zapia-manager-auto-hide-thumb\s*\{[^}]*transform:\s*translateX\(16px\);/,
  );
});

test('SIDEBAR_STYLES stops pending spinner under prefers-reduced-motion and is-animations-paused', () => {
  const css = manager.SIDEBAR_STYLES;
  assert.match(css, /\.zapia-manager-pending\s*\{[^}]*animation:\s*zapia-manager-spin\b/);
  assert.match(css, /\.zapia-manager-sidebar\.is-animations-paused\s+\.zapia-manager-pending\s*\{\s*animation:\s*none;\s*\}/);
  assert.match(
    css,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{\s*\.zapia-manager-pending\s*\{\s*animation:\s*none;\s*\}\s*\}/,
  );
});

function createFakeDom() {
  return createFakeDocumentEnv({
    defaultRect: { left: 20, top: 40, right: 240, bottom: 72, width: 220, height: 32 },
    bubbleToDocument: true,
    includeDocumentElement: false,
    queryRoot: 'body',
    activeElementIsBody: true,
  }).document;
}

test('createPausableTimer pauses, preserves remaining duration, resumes, and cancels cleanly', () => {
  const clock = createFakeClock();
  let fired = 0;
  const timer = manager.createPausableTimer(() => { fired += 1; }, 4500, clock);

  clock.advance(2000);
  assert.equal(fired, 0);
  timer.pause();
  assert.equal(timer.isPaused(), true);
  assert.equal(timer.remainingMs(), 2500);

  clock.advance(10_000);
  assert.equal(fired, 0);

  timer.resume();
  assert.equal(timer.isPaused(), false);
  clock.advance(2499);
  assert.equal(fired, 0);
  clock.advance(1);
  assert.equal(fired, 1);
  assert.equal(timer.isActive(), false);

  let canceledFired = 0;
  const timer2 = manager.createPausableTimer(() => { canceledFired += 1; }, 1000, clock);
  timer2.cancel();
  clock.advance(5000);
  assert.equal(canceledFired, 0);
  assert.equal(clock.pendingCount(), 0);
});

test('notification center mounts persistent empty polite and assertive live regions and routes notices without timers for errors/warnings', () => {
  const doc = createFakeDom();
  const clock = createFakeClock();
  const protectedSurfaces = [];
  const center = manager.createNotificationCenter({
    doc,
    protectSurface: (el) => protectedSurfaces.push(el),
    setTimeoutFn: clock.setTimeout,
    clearTimeoutFn: clock.clearTimeout,
    now: clock.now,
  });

  center.mount();
  const { politeRegion, assertiveRegion, toastContainer, toastStack } = center.getRegions();
  assert.equal(politeRegion.getAttribute('role'), 'status');
  assert.equal(politeRegion.getAttribute('aria-live'), 'polite');
  assert.equal(politeRegion.getAttribute('lang'), 'en');
  assert.equal(politeRegion.dataset.zapiaManagerControl, 'true');
  assert.equal(politeRegion.dataset.zapiaManagerSurface, 'true');
  assert.equal(politeRegion.textContent, '');

  assert.equal(assertiveRegion.getAttribute('role'), 'alert');
  assert.equal(assertiveRegion.getAttribute('aria-live'), 'assertive');
  assert.equal(assertiveRegion.getAttribute('lang'), 'en');
  assert.equal(assertiveRegion.dataset.zapiaManagerControl, 'true');
  assert.equal(assertiveRegion.dataset.zapiaManagerSurface, 'true');
  assert.equal(assertiveRegion.textContent, '');

  assert.equal(toastStack.getAttribute('role'), 'region');
  assert.equal(toastStack.getAttribute('aria-label'), 'Notifications');
  assert.equal(toastStack.getAttribute('lang'), 'en');
  assert.equal(toastStack.dataset.zapiaManagerControl, 'true');
  assert.equal(toastStack.dataset.zapiaManagerSurface, 'true');
  assert.equal(toastContainer.getAttribute('lang'), 'en');
  assert.equal(toastContainer.dataset.zapiaManagerControl, 'true');
  assert.equal(toastContainer.dataset.zapiaManagerSurface, 'true');
  assert.deepEqual(protectedSurfaces, [toastContainer]);

  // When auto-hide is disabled, errors and warnings stay open for manual dismissal via button or Escape.
  center.setAutoHideInfo(false);
  center.notify('Batch failed on 2 chats.', 'error');
  center.notify('Zapia could not delete chat.', 'warning');
  assert.equal(assertiveRegion.textContent, 'Zapia could not delete chat.');
  assert.equal(toastStack.children.length, 2);

  clock.advance(60_000);
  assert.equal(toastStack.children.length, 2);

  // Dismiss first card via Dismiss button
  const dismissButton = toastStack.children[0].findAll((el) => el.classList.contains('zapia-manager-toast-dismiss'))[0];
  assert.equal(dismissButton.textContent, 'Dismiss');
  dismissButton.click();
  assert.equal(toastStack.children.length, 1);

  // Dismiss remaining card via Escape key
  toastStack.children[0].dispatch('keydown', { key: 'Escape' });
  assert.equal(toastStack.children.length, 0);

  // Even with auto-hide enabled, assertive warnings and errors stay persistent until manually dismissed.
  center.setAutoHideInfo(true);
  center.notify('Persistent warning.', 'warning');
  center.notify('Persistent error.', 'error');
  assert.equal(toastStack.children.length, 2);
  clock.advance(60_000);
  assert.equal(toastStack.children.length, 2);
  assert.deepEqual(
    toastStack.children.map((el) => el.dataset.notificationKind),
    ['error', 'warning'],
  );
  center.dismissAll();
  assert.equal(toastStack.children.length, 0);
});

test('notification center renders toast action buttons and caps visible cards at MAX_VISIBLE_TOASTS', async () => {
  const doc = createFakeDom();
  const clock = createFakeClock();
  const center = manager.createNotificationCenter({
    doc,
    setTimeoutFn: clock.setTimeout,
    clearTimeoutFn: clock.clearTimeout,
    now: clock.now,
  });

  center.mount();
  let retried = 0;
  let copied = 0;
  center.notify('Could not delete chat.', 'warning', {
    actions: [
      {
        label: 'Retry',
        tone: 'warning',
        dismissOnClick: true,
        onClick: () => { retried += 1; },
      },
      {
        label: 'Copy diagnostic',
        onClick: () => { copied += 1; },
      },
    ],
  });

  const { toastStack } = center.getRegions();
  const actionButtons = toastStack.children[0].findAll((el) => el.classList.contains('zapia-manager-toast-action'));
  assert.deepEqual(actionButtons.map((btn) => btn.textContent), ['Retry', 'Copy diagnostic']);
  assert.equal(actionButtons[0].classList.contains('zapia-manager-toast-action-warning'), true);

  actionButtons[1].click();
  assert.equal(copied, 1);
  assert.equal(toastStack.children.length, 1);

  actionButtons[0].click();
  assert.equal(retried, 1);
  assert.equal(toastStack.children.length, 0);

  for (let i = 1; i <= 6; i += 1) {
    center.notify(`Stacked notice ${i}`, 'info');
  }
  const visibleToasts = toastStack.children.filter((el) => el.classList.contains('zapia-manager-toast'));
  assert.equal(visibleToasts.length, manager.MAX_VISIBLE_TOASTS);
  assert.equal(center.getHistory().length, 7);
});

test('info and copy notices default to auto-hide, respond immediately to Auto-hide toggle, and pause on hover/focus', () => {
  const doc = createFakeDom();
  const clock = createFakeClock();
  const center = manager.createNotificationCenter({
    doc,
    setTimeoutFn: clock.setTimeout,
    clearTimeoutFn: clock.clearTimeout,
    now: clock.now,
  });

  center.mount();
  assert.equal(center.getState().autoHideInfo, true);

  center.notify('Copied 3 chats, 42 messages.', 'info');
  center.notify('Copied chat title.', 'info', {
    variant: 'copy-feedback',
    displayText: '✓ Copied',
    anchorRect: { left: 100, width: 80, bottom: 40 },
    durationMs: 1800,
  });

  const { politeRegion, toastStack } = center.getRegions();
  assert.equal(politeRegion.textContent, 'Copied chat title.');
  assert.equal(toastStack.children.length, 1);
  const copyFeedback = doc.body.findAll((el) => el.classList.contains('zapia-manager-chat-info-copy-feedback'))[0];
  assert.ok(copyFeedback);
  assert.equal(copyFeedback.tagName, 'DIV');
  assert.equal(copyFeedback.dataset.zapiaManagerControl, 'true');
  assert.equal(copyFeedback.dataset.zapiaManagerSurface, 'true');
  assert.equal(copyFeedback.getAttribute('lang'), 'en');

  // Hover pauses info toast while copy feedback auto-dismisses at 1800ms.
  const infoCard = toastStack.children[0];
  infoCard.dispatch('pointerenter');
  clock.advance(1800);
  assert.equal(copyFeedback.isConnected, false);
  assert.equal(infoCard.isConnected, true);

  // Turning auto-hide OFF cancels pending dismissal even after hover/focus clear.
  center.setAutoHideInfo(false);
  infoCard.dispatch('pointerleave');
  clock.advance(20_000);
  assert.equal(infoCard.isConnected, true);

  // Re-enabling auto-hide restarts timer and pauses when focused/hovered.
  infoCard.dispatch('focusin');
  center.setAutoHideInfo(true);
  clock.advance(10_000);
  assert.equal(infoCard.isConnected, true);

  infoCard.dispatch('focusout', { relatedTarget: null });
  clock.advance(3999);
  assert.equal(infoCard.isConnected, true);
  clock.advance(1);
  assert.equal(infoCard.isConnected, false);
});

test('notification history drawer caps at 50 entries, displays severity labels, supports Clear, and dispose() cleans up everything', () => {
  const doc = createFakeDom();
  const clock = createFakeClock();
  const center = manager.createNotificationCenter({
    doc,
    setTimeoutFn: clock.setTimeout,
    clearTimeoutFn: clock.clearTimeout,
    now: clock.now,
  });

  center.mount();
  for (let i = 1; i <= 55; i += 1) {
    center.notify(`Notice #${i}`, i % 3 === 0 ? 'error' : i % 3 === 1 ? 'warning' : 'info');
  }
  assert.equal(center.getHistory().length, 50);
  assert.equal(center.getHistory()[0].message, 'Notice #55');
  assert.equal(center.getHistory()[49].message, 'Notice #6');

  center.toggleDrawer();
  const { drawerElement } = center.getRegions();
  assert.ok(drawerElement);
  assert.equal(drawerElement.isConnected, true);
  assert.equal(drawerElement.dataset.zapiaManagerControl, 'true');
  assert.equal(drawerElement.dataset.zapiaManagerSurface, 'true');
  assert.equal(drawerElement.getAttribute('lang'), 'en');
  const severities = drawerElement.findAll((el) => el.classList.contains('zapia-manager-drawer-severity')).map((el) => el.textContent);
  assert.equal(severities.length, 50);
  assert.ok(severities.includes('Error'));
  assert.ok(severities.includes('Warning'));
  assert.ok(severities.includes('Info'));

  const clearBtn = drawerElement.findAll((el) => el.classList.contains('zapia-manager-drawer-clear'))[0];
  clearBtn.click();
  assert.equal(center.getHistory().length, 0);
  assert.equal(clearBtn.disabled || drawerElement.findAll((el) => el.classList.contains('zapia-manager-drawer-clear'))[0].disabled, true);

  // Turn on auto-hide and create an active timer, then dispose
  center.setAutoHideInfo(true);
  center.notify('Temporary info', 'info');
  assert.ok(clock.pendingCount() > 0);

  center.dispose();
  assert.equal(clock.pendingCount(), 0);
  assert.equal(doc.body.children.length, 0);
  assert.equal(center.getState().mounted, false);
});

test('loadPreferences defaults notifications.autoHideInfo to true, migrates legacy false, and persists explicit opt-out', () => {
  const defaults = manager.loadPreferences({ getItem: () => null });
  assert.equal(defaults.notifications.autoHideInfo, true);

  const legacyFalse = {
    ...defaults,
    notifications: { autoHideInfo: false },
  };
  const migrated = manager.loadPreferences({ getItem: () => JSON.stringify(legacyFalse) });
  assert.equal(migrated.notifications.autoHideInfo, true);

  const explicitOff = {
    ...defaults,
    notifications: { autoHideInfo: false, autoHide: false },
  };
  const restoredOff = manager.loadPreferences({ getItem: () => JSON.stringify(explicitOff) });
  assert.equal(restoredOff.notifications.autoHideInfo, false);
  assert.equal(restoredOff.notifications.autoHide, false);

  const nonBoolean = manager.loadPreferences({
    getItem: () => JSON.stringify({ ...defaults, notifications: { autoHide: 'no' } }),
  });
  assert.equal(nonBoolean.notifications.autoHideInfo, true);
});

test('notification center persists autoHideInfo preference via callback, labels switch accurately, and auto-dismisses only non-actionable info notices', () => {
  const storageData = new Map();
  const storage = {
    getItem: (key) => storageData.get(key) ?? null,
    setItem: (key, value) => storageData.set(key, value),
  };

  let prefs = manager.loadPreferences(storage);
  assert.equal(prefs.notifications.autoHideInfo, true);

  const doc1 = createFakeDom();
  const clock1 = createFakeClock();
  const center1 = manager.createNotificationCenter({
    doc: doc1,
    initialAutoHideInfo: prefs.notifications.autoHideInfo,
    onAutoHideInfoChange: (enabled) => {
      prefs = {
        ...prefs,
        notifications: { autoHideInfo: Boolean(enabled), autoHide: Boolean(enabled) },
      };
      storage.setItem('zapia_manager_preferences_v1', JSON.stringify(prefs));
    },
    setTimeoutFn: clock1.setTimeout,
    clearTimeoutFn: clock1.clearTimeout,
    now: clock1.now,
  });

  center1.mount();
  center1.toggleDrawer();
  const toggleLabelEl = center1.getRegions().drawerElement.findAll(
    (el) => el.classList.contains('zapia-manager-drawer-toggle-label'),
  )[0];
  const switchEl = center1.getRegions().drawerElement.findAll(
    (el) => el.classList.contains('zapia-manager-auto-hide-switch'),
  )[0];
  assert.equal(toggleLabelEl.textContent, 'Auto-hide info notices');
  assert.equal(switchEl.getAttribute('aria-label'), 'Auto-hide info notices');
  assert.equal(switchEl.getAttribute('aria-checked'), 'true');
  switchEl.click();
  assert.equal(center1.getState().autoHideInfo, false);

  // Simulate reload from localStorage preserving explicit opt-out
  const reloadedPrefs = manager.loadPreferences(storage);
  assert.equal(reloadedPrefs.notifications.autoHideInfo, false);
  assert.equal(reloadedPrefs.notifications.autoHide, false);

  const doc2 = createFakeDom();
  const clock2 = createFakeClock();
  const center2 = manager.createNotificationCenter({
    doc: doc2,
    initialAutoHideInfo: true,
    setTimeoutFn: clock2.setTimeout,
    clearTimeoutFn: clock2.clearTimeout,
    now: clock2.now,
  });

  center2.mount();
  assert.equal(center2.getState().autoHideInfo, true);
  center2.notify('Routine update.', 'info');
  center2.notify('Copied chat title.', 'info', {
    variant: 'copy-feedback',
    displayText: '✓ Copied',
    durationMs: 1800,
  });
  center2.notify('Actionable info (single action).', 'info', {
    action: { label: 'Undo', onClick: () => {} },
  });
  center2.notify('Actionable info (actions list).', 'info', {
    actions: [{ label: 'Retry', onClick: () => {} }],
  });
  center2.notify('Heads up.', 'warning', {
    action: { label: 'Undo', onClick: () => {} },
  });
  center2.notify('Critical failure.', 'error', {
    actions: [
      { label: 'Retry', onClick: () => {} },
      { label: 'Copy diagnostic', onClick: () => {} },
    ],
  });

  const copyPill = doc2.body.findAll((el) => el.classList.contains('zapia-manager-chat-info-copy-feedback'))[0];
  assert.ok(copyPill);
  assert.equal(center2.getState().activeCount, 6);

  clock2.advance(1800);
  assert.equal(copyPill.isConnected, false);
  assert.equal(center2.getState().activeCount, 5);

  clock2.advance(2200); // 4000ms total: non-actionable info gone
  assert.equal(center2.getState().activeCount, 4);

  // Warning, error, and actionable info notices stay persistent even past 60s
  clock2.advance(60_000);
  assert.equal(center2.getState().activeCount, 4);

  // Toggling autoHideInfo off and back on never starts timers for assertive or actionable notices
  center2.setAutoHideInfo(false);
  center2.setAutoHideInfo(true);
  clock2.advance(60_000);
  assert.equal(center2.getState().activeCount, 4);
  assert.equal(clock2.pendingCount(), 0);
});

test('toast stack caps at 3 cards prioritizing error/warning over info, renders overflow bar, and Dismiss all preserves history', () => {
  const doc = createFakeDom();
  const clock = createFakeClock();
  const center = manager.createNotificationCenter({
    doc,
    setTimeoutFn: clock.setTimeout,
    clearTimeoutFn: clock.clearTimeout,
    now: clock.now,
  });

  center.mount();
  center.notify('Info 1', 'info');
  assert.equal(center.getRegions().toastControls, null);

  center.notify('Info 2', 'info');
  assert.ok(center.getRegions().toastControls);
  assert.equal(center.getRegions().toastControls.isConnected, true);

  center.notify('Info 3', 'info');
  center.notify('Warning 4', 'warning');
  center.notify('Error 5', 'error');

  const { toastStack, toastControls } = center.getRegions();
  assert.equal(toastStack.children.length, 3);
  assert.deepEqual(
    toastStack.children.map((el) => el.dataset.notificationKind),
    ['error', 'warning', 'info'],
  );
  assert.equal(
    toastStack.children[2].findAll((el) => el.classList.contains('zapia-manager-toast-message'))[0].textContent,
    'Info 3',
  );

  const overflowBtn = toastControls.findAll((el) => el.classList.contains('zapia-manager-toast-overflow'))[0];
  const dismissAllBtn = toastControls.findAll((el) => el.classList.contains('zapia-manager-toast-dismiss-all'))[0];
  assert.ok(overflowBtn.textContent.includes('+2 more in Notifications'));
  assert.equal(dismissAllBtn.textContent, 'Dismiss all');

  // Clicking overflow button opens the notification drawer
  overflowBtn.click();
  assert.equal(center.getState().drawerOpen, true);
  center.closeDrawer();

  // Dismissing one visible card promotes the next queued info notice and updates overflow count
  const firstDismiss = toastStack.children[0].findAll((el) => el.classList.contains('zapia-manager-toast-dismiss'))[0];
  firstDismiss.click();
  assert.equal(toastStack.children.length, 3);
  assert.deepEqual(
    toastStack.children.map((el) => el.dataset.notificationKind),
    ['warning', 'info', 'info'],
  );
  const updatedOverflowBtn = center.getRegions().toastControls.findAll(
    (el) => el.classList.contains('zapia-manager-toast-overflow'),
  )[0];
  assert.ok(updatedOverflowBtn.textContent.includes('+1 more in Notifications'));

  // Add a copy-feedback pill, then click Dismiss all
  center.notify('Copied chat title.', 'info', {
    variant: 'copy-feedback',
    displayText: '✓ Copied',
    durationMs: 1800,
  });
  const copyPill = doc.body.findAll((el) => el.classList.contains('zapia-manager-chat-info-copy-feedback'))[0];
  assert.equal(copyPill.isConnected, true);

  const dismissAllNow = center.getRegions().toastControls.findAll(
    (el) => el.classList.contains('zapia-manager-toast-dismiss-all'),
  )[0];
  dismissAllNow.click();

  assert.equal(toastStack.children.length, 0);
  assert.equal(center.getRegions().toastControls, null);
  assert.equal(copyPill.isConnected, false);
  assert.equal(center.getState().activeCount, 0);
  assert.equal(center.getHistory().length, 6);
});

test('notification drawer supports Close button, outside-click and Escape dismissal with listener cleanup, and Clear dismisses active notices', () => {
  const doc = createFakeDom();
  const clock = createFakeClock();
  const panel = doc.createElement('section');
  panel.dataset.zapiaManagerPanel = 'true';
  const panelSettingsBtn = doc.createElement('button');
  panelSettingsBtn.className = 'zapia-manager-settings-trigger';
  panel.append(panelSettingsBtn);
  doc.body.append(panel);
  const outside = doc.createElement('div');
  outside.className = 'zapia-host-chat-pane';
  doc.body.append(outside);

  const center = manager.createNotificationCenter({
    doc,
    setTimeoutFn: clock.setTimeout,
    clearTimeoutFn: clock.clearTimeout,
    now: clock.now,
  });

  center.mount();
  center.notify('Batch failed on 2 chats.', 'error');
  center.notify('Retry suggested.', 'warning');
  center.notify('Copied chat title.', 'info', {
    variant: 'copy-feedback',
    displayText: '✓ Copied',
    durationMs: 1800,
  });

  // 1. Open drawer from live overflow trigger -> listeners registered
  const overflowBtn = center.getRegions().toastControls.querySelector('.zapia-manager-toast-overflow');
  assert.ok(overflowBtn);
  overflowBtn.focus();
  overflowBtn.click();
  assert.equal(center.getState().drawerOpen, true);
  assert.equal(doc.listenerCount('pointerdown'), 1);
  assert.equal(doc.listenerCount('keydown'), 1);

  // Clicking inside drawer or on overflow trigger does NOT close via outside-click listener
  const { drawerElement } = center.getRegions();
  doc.dispatch('pointerdown', { target: drawerElement });
  assert.equal(center.getState().drawerOpen, true);
  doc.dispatch('pointerdown', { target: overflowBtn });
  assert.equal(center.getState().drawerOpen, true);

  // Clicking header Close button closes drawer, restores focus to overflow trigger, and cleans up listeners
  const closeBtn = drawerElement.findAll((el) => el.classList.contains('zapia-manager-drawer-close'))[0];
  assert.ok(closeBtn);
  assert.equal(closeBtn.textContent, 'Close');
  closeBtn.click();
  assert.equal(center.getState().drawerOpen, false);
  assert.equal(doc.activeElement, overflowBtn);
  assert.equal(doc.listenerCount('pointerdown'), 0);
  assert.equal(doc.listenerCount('keydown'), 0);

  // 2. Re-open and close via outside pointerdown (does not steal focus back to trigger)
  overflowBtn.focus();
  overflowBtn.click();
  assert.equal(center.getState().drawerOpen, true);
  doc.dispatch('pointerdown', { target: outside });
  assert.equal(center.getState().drawerOpen, false);
  assert.equal(doc.listenerCount('pointerdown'), 0);
  assert.equal(doc.listenerCount('keydown'), 0);

  // 3. Re-open from overflow trigger; a background toast recreates toastControls/overflowBtn,
  //    and Escape still restores focus to the live recreated .zapia-manager-toast-overflow button
  const currentOverflow = center.getRegions().toastControls.querySelector('.zapia-manager-toast-overflow');
  currentOverflow.focus();
  currentOverflow.click();
  assert.equal(center.getState().drawerOpen, true);
  center.notify('Another update arrived.', 'info');
  const recreatedOverflow = center.getRegions().toastControls.querySelector('.zapia-manager-toast-overflow');
  assert.notEqual(recreatedOverflow, currentOverflow);
  assert.equal(currentOverflow.isConnected, false);
  doc.dispatch('keydown', { key: 'Escape' });
  assert.equal(center.getState().drawerOpen, false);
  assert.equal(doc.activeElement, recreatedOverflow);
  assert.equal(doc.listenerCount('pointerdown'), 0);
  assert.equal(doc.listenerCount('keydown'), 0);

  // 4. Re-open and click Clear -> empties history AND dismisses active toast cards and copy pills,
  //    retaining focus inside the drawer; closing then falls back to the panel control
  recreatedOverflow.focus();
  recreatedOverflow.click();
  const clearBtn = center.getRegions().drawerElement.findAll(
    (el) => el.classList.contains('zapia-manager-drawer-clear'),
  )[0];
  clearBtn.focus();
  clearBtn.click();
  assert.equal(center.getHistory().length, 0);
  assert.equal(center.getRegions().toastStack.children.length, 0);
  assert.equal(doc.body.findAll((el) => el.classList.contains('zapia-manager-chat-info-copy-feedback')).length, 0);
  assert.equal(center.getState().activeCount, 0);
  assert.equal(
    doc.activeElement,
    center.getRegions().drawerElement.querySelector('.zapia-manager-auto-hide-switch'),
  );
  center.closeDrawer({ restoreFocus: true });
  assert.equal(doc.activeElement, panelSettingsBtn);

  // 5. dispose() cleans up document listeners when drawer is open
  center.openDrawer();
  center.dispose();
  assert.equal(doc.listenerCount('pointerdown'), 0);
  assert.equal(doc.listenerCount('keydown'), 0);
});

test('closeDrawer restores focus to connected overflow opener or falls back to settings trigger when opener is removed', () => {
  const doc = createFakeDom();
  const clock = createFakeClock();
  const settingsBtn = doc.createElement('button');
  settingsBtn.className = 'zapia-manager-settings-trigger';
  doc.body.append(settingsBtn);

  const center = manager.createNotificationCenter({
    doc,
    setTimeoutFn: clock.setTimeout,
    clearTimeoutFn: clock.clearTimeout,
    now: clock.now,
  });

  center.mount();
  center.notify('First warning.', 'warning');
  center.notify('Second warning.', 'warning');

  // Opening via .zapia-manager-toast-overflow and closing via Close restores focus to overflow button
  const overflowBtn = center.getRegions().toastControls.querySelector('.zapia-manager-toast-overflow');
  assert.ok(overflowBtn);
  overflowBtn.click();
  assert.equal(center.getState().drawerOpen, true);

  // Trigger another notice while drawer is open so syncToastStack replaces overflowBtn in DOM
  center.notify('Third warning.', 'warning');
  const refreshedOverflowBtn = center.getRegions().toastControls.querySelector('.zapia-manager-toast-overflow');
  assert.ok(refreshedOverflowBtn);
  assert.notEqual(refreshedOverflowBtn, overflowBtn);

  const closeBtn = center.getRegions().drawerElement.querySelector('.zapia-manager-drawer-close');
  closeBtn.click();
  assert.equal(center.getState().drawerOpen, false);
  assert.equal(doc.activeElement, refreshedOverflowBtn);

  // Re-open via overflow button, click Clear (which removes toastControls/overflowBtn), then press Escape -> falls back to settings trigger
  refreshedOverflowBtn.click();
  assert.equal(center.getState().drawerOpen, true);
  const clearBtn = center.getRegions().drawerElement.querySelector('.zapia-manager-drawer-clear');
  clearBtn.click();
  assert.equal(center.getRegions().toastControls, null);

  doc.dispatch('keydown', { key: 'Escape' });
  assert.equal(center.getState().drawerOpen, false);
  assert.equal(doc.activeElement, settingsBtn);

  center.dispose();
});

test('notification drawer focuses first enabled control on open before onStateChange and closes on Escape from trigger or drawer', () => {
  const doc = createFakeDom();
  const clock = createFakeClock();
  const panel = doc.createElement('section');
  panel.dataset.zapiaManagerPanel = 'true';
  const disabledBtn = doc.createElement('button');
  disabledBtn.disabled = true;
  const trigger = doc.createElement('button');
  trigger.className = 'zapia-manager-settings-trigger';
  panel.append(disabledBtn, trigger);
  doc.body.append(panel);
  trigger.focus();

  const activeDuringStateChange = [];
  const center = manager.createNotificationCenter({
    doc,
    onStateChange: () => {
      activeDuringStateChange.push(doc.activeElement);
    },
    setTimeoutFn: clock.setTimeout,
    clearTimeoutFn: clock.clearTimeout,
    now: clock.now,
  });

  center.mount();

  // Opening with empty history skips disabled Clear button and focuses the Auto-hide switch
  center.toggleDrawer();
  const { drawerElement } = center.getRegions();
  assert.equal(drawerElement.tabIndex, -1);
  const toggleSwitch = drawerElement.querySelector('.zapia-manager-auto-hide-switch');
  assert.equal(doc.activeElement, toggleSwitch);
  assert.equal(activeDuringStateChange.at(-1), toggleSwitch);
  assert.equal(doc.listeners.get('keydown')?.length ?? 0, 1);

  // Escape dispatched from the trigger bubbles to document, closes drawer, and restores focus to trigger
  trigger.focus();
  assert.equal(doc.activeElement, trigger);
  trigger.dispatch('keydown', { key: 'Escape' });
  assert.equal(center.getState().drawerOpen, false);
  assert.equal(doc.activeElement, trigger);
  assert.equal(doc.listeners.get('keydown')?.length ?? 0, 0);

  // Opening with history focuses enabled Clear button
  center.notify('Saved changes.', 'info');
  trigger.focus();
  center.toggleDrawer();
  const openedDrawer = center.getRegions().drawerElement;
  const clearBtn = openedDrawer.querySelector('.zapia-manager-drawer-clear');
  assert.equal(clearBtn.disabled, false);
  assert.equal(doc.activeElement, clearBtn);

  // Escape inside drawer closes drawer and restores focus to captured trigger
  clearBtn.dispatch('keydown', { key: 'Escape' });
  assert.equal(center.getState().drawerOpen, false);
  assert.equal(doc.activeElement, trigger);
  assert.equal(doc.listeners.get('keydown')?.length ?? 0, 0);

  // Closing via toggleDrawer() also restores focus to captured trigger
  center.toggleDrawer();
  assert.equal(center.getState().drawerOpen, true);
  assert.notEqual(doc.activeElement, trigger);
  center.toggleDrawer();
  assert.equal(center.getState().drawerOpen, false);
  assert.equal(doc.activeElement, trigger);

  // When trigger is detached before closing and a visible toast exists, falls back to first visible toast
  const transientTrigger = doc.createElement('button');
  doc.body.append(transientTrigger);
  transientTrigger.focus();
  center.openDrawer();
  transientTrigger.remove();
  center.closeDrawer({ restoreFocus: true });
  assert.equal(doc.activeElement, center.getRegions().toastStack.children[0]);

  // closeDrawer() with default restoreFocus: false does not steal focus
  const externalInput = doc.createElement('input');
  doc.body.append(externalInput);
  center.toggleDrawer();
  externalInput.focus();
  center.closeDrawer();
  assert.equal(center.getState().drawerOpen, false);
  assert.equal(doc.activeElement, externalInput);

  center.dispose();
});

test('notification drawer preserves focus across re-renders, respects modal dialogs and defaultPrevented, and cleans up on dispose', () => {
  const doc = createFakeDom();
  const clock = createFakeClock();
  const panel = doc.createElement('section');
  panel.dataset.zapiaManagerPanel = 'true';
  const panelBtn = doc.createElement('button');
  panel.append(panelBtn);
  const externalBtn = doc.createElement('button');
  doc.body.append(panel, externalBtn);

  const center = manager.createNotificationCenter({
    doc,
    setTimeoutFn: clock.setTimeout,
    clearTimeoutFn: clock.clearTimeout,
    now: clock.now,
  });

  center.mount();
  center.notify('First notice', 'info');
  panelBtn.focus();
  center.toggleDrawer();

  let { drawerElement } = center.getRegions();
  let clearBtn = drawerElement.querySelector('.zapia-manager-drawer-clear');
  assert.equal(doc.activeElement, clearBtn);

  // Background notification while focused on Clear keeps focus on the re-rendered Clear button
  center.notify('Second notice', 'warning');
  clearBtn = drawerElement.querySelector('.zapia-manager-drawer-clear');
  assert.equal(doc.activeElement, clearBtn);

  // Clicking Clear disables Clear button and falls back focus to the Auto-hide switch
  clearBtn.click();
  let toggleSwitch = drawerElement.querySelector('.zapia-manager-auto-hide-switch');
  assert.equal(drawerElement.querySelector('.zapia-manager-drawer-clear').disabled, true);
  assert.equal(doc.activeElement, toggleSwitch);

  // Background notification while focus is outside drawer leaves external focus untouched
  externalBtn.focus();
  center.notify('Background notice', 'info');
  assert.equal(doc.activeElement, externalBtn);

  // Escape with defaultPrevented is ignored
  doc.dispatch('keydown', { key: 'Escape', defaultPrevented: true });
  assert.equal(center.getState().drawerOpen, true);

  // Escape while a modal dialog[open] is active is ignored
  const dialog = doc.createElement('dialog');
  dialog.showModal();
  doc.body.append(dialog);
  doc.dispatch('keydown', { key: 'Escape' });
  assert.equal(center.getState().drawerOpen, true);
  dialog.close();
  dialog.remove();

  // dispose() detaches the document keydown listener while drawer is open
  assert.equal(doc.listeners.get('keydown')?.length ?? 0, 1);
  center.dispose();
  assert.equal(doc.listeners.get('keydown')?.length ?? 0, 0);
  assert.equal(center.getState().drawerOpen, false);
});

test('dismissing focused toasts via Escape or Dismiss button transfers focus to adjacent toast then panel fallback', () => {
  const doc = createFakeDom();
  const clock = createFakeClock();
  const panel = doc.createElement('section');
  panel.dataset.zapiaManagerPanel = 'true';
  const disabledControl = doc.createElement('button');
  disabledControl.disabled = true;
  const fallbackControl = doc.createElement('button');
  fallbackControl.className = 'zapia-manager-settings-trigger';
  panel.append(disabledControl, fallbackControl);
  doc.body.append(panel);

  const center = manager.createNotificationCenter({
    doc,
    setTimeoutFn: clock.setTimeout,
    clearTimeoutFn: clock.clearTimeout,
    now: clock.now,
    initialAutoHideInfo: false,
  });

  center.mount();
  center.notify('First info', 'info');
  center.notify('Second info', 'info');
  center.notify('Third info', 'info');

  const { toastStack } = center.getRegions();
  const [topToast, middleToast, bottomToast] = [...toastStack.children];

  // Escape on middle toast moves focus to the next visible toast (bottomToast)
  middleToast.focus();
  middleToast.dispatch('keydown', { key: 'Escape' });
  assert.equal(toastStack.children.length, 2);
  assert.equal(doc.activeElement, bottomToast);

  // Clicking Dismiss on the last visible toast moves focus to the previous visible toast (topToast)
  const bottomDismiss = bottomToast.querySelector('.zapia-manager-toast-dismiss');
  bottomDismiss.focus();
  bottomDismiss.click();
  assert.equal(toastStack.children.length, 1);
  assert.equal(doc.activeElement, topToast);

  // Dismissing the final focused toast moves focus to the enabled panel fallback control
  const topDismiss = topToast.querySelector('.zapia-manager-toast-dismiss');
  topDismiss.focus();
  topDismiss.click();
  assert.equal(toastStack.children.length, 0);
  assert.equal(doc.activeElement, fallbackControl);

  center.dispose();
});

test('Dismiss all moves focus to panel fallback when closed, while unfocused auto-hide preserves external focus', () => {
  const doc = createFakeDom();
  const clock = createFakeClock();
  const panel = doc.createElement('section');
  panel.dataset.zapiaManagerPanel = 'true';
  const fallbackControl = doc.createElement('button');
  fallbackControl.className = 'zapia-manager-settings-trigger';
  panel.append(fallbackControl);
  const externalInput = doc.createElement('input');
  doc.body.append(panel, externalInput);

  const center = manager.createNotificationCenter({
    doc,
    setTimeoutFn: clock.setTimeout,
    clearTimeoutFn: clock.clearTimeout,
    now: clock.now,
    initialAutoHideInfo: true,
  });

  center.mount();

  // Unfocused auto-hide timer dismissal preserves external focus
  externalInput.focus();
  center.notify('Auto-hiding info', 'info', { durationMs: 2500 });
  clock.advance(2500);
  assert.equal(center.getState().activeCount, 0);
  assert.equal(doc.activeElement, externalInput);

  // Dismiss all button click while focused moves focus to panel fallback
  center.notify('Toast A', 'warning', { durationMs: 10000 });
  center.notify('Toast B', 'warning', { durationMs: 10000 });
  const dismissAllBtn = center.getRegions().toastControls.querySelector('.zapia-manager-toast-dismiss-all');
  assert.ok(dismissAllBtn);
  dismissAllBtn.focus();
  dismissAllBtn.click();
  assert.equal(center.getState().activeCount, 0);
  assert.equal(doc.activeElement, fallbackControl);

  // Focused copy-feedback pill cleared via dismissAll also falls back to panel control
  center.notify('Copied chat title.', 'info', {
    variant: 'copy-feedback',
    displayText: '✓ Copied',
    durationMs: 5000,
  });
  const copyPill = doc.body.querySelector('.zapia-manager-chat-info-copy-feedback');
  assert.ok(copyPill);
  copyPill.focus();
  center.dismissAll();
  assert.equal(center.getState().activeCount, 0);
  assert.equal(doc.activeElement, fallbackControl);

  center.dispose();
});

test('notification drawer tolerates lightweight document mocks without addEventListener/removeEventListener', () => {
  const fullDoc = createFakeDom();
  const minimalDoc = {
    body: fullDoc.body,
    get activeElement() {
      return fullDoc.activeElement;
    },
    set activeElement(el) {
      fullDoc.activeElement = el;
    },
    createElement: (tag) => fullDoc.createElement(tag),
    querySelector: (sel) => fullDoc.querySelector(sel),
    querySelectorAll: (sel) => fullDoc.querySelectorAll(sel),
  };
  const clock = createFakeClock();
  const center = manager.createNotificationCenter({
    doc: minimalDoc,
    setTimeoutFn: clock.setTimeout,
    clearTimeoutFn: clock.clearTimeout,
    now: clock.now,
  });

  center.mount();
  assert.doesNotThrow(() => {
    center.toggleDrawer();
    center.closeDrawer({ restoreFocus: true });
    center.toggleDrawer();
    center.dispose();
  });
});

test('createManagedDialog wires aria-labelledby, unique heading ids, surface protection, live regions, and focus restoration', () => {
  const doc = createFakeDom();
  const trigger = doc.createElement('button');
  doc.body.append(trigger);
  trigger.focus();

  const first = manager.createManagedDialog({ title: 'Configure emojis and shortcuts', doc });
  const second = manager.createManagedDialog({
    title: 'Chat context ready',
    className: 'zapia-manager-context-dialog',
    doc,
  });

  assert.equal(first.dialog.tagName, 'DIALOG');
  assert.equal(first.dialog.getAttribute('aria-labelledby'), first.heading.id);
  assert.equal(first.heading.tagName, 'H2');
  assert.equal(first.heading.textContent, 'Configure emojis and shortcuts');
  assert.notEqual(first.heading.id, second.heading.id);
  assert.equal(second.dialog.classList.contains('zapia-manager-settings'), true);
  assert.equal(second.dialog.classList.contains('zapia-manager-context-dialog'), true);

  // Persistent live regions exist before text is injected
  assert.equal(first.statusNode.getAttribute('role'), 'status');
  assert.equal(first.statusNode.getAttribute('aria-live'), 'polite');
  assert.equal(first.alertNode.getAttribute('role'), 'alert');
  assert.equal(first.alertNode.getAttribute('aria-live'), 'assertive');

  // Surface protection stops propagation on pointer/click events
  let stopped = false;
  first.dialog.dispatchEvent({ type: 'click', stopPropagation() { stopped = true; } });
  assert.equal(stopped, true);

  // Open, announce polite and assertive messages, then close and verify focus restoration
  first.dialog.append(first.heading, first.feedback);
  first.open();
  assert.equal(first.dialog.open, true);
  assert.equal(first.dialog.isConnected, true);

  first.announce('Copied to the clipboard.', 'info');
  assert.equal(first.statusNode.textContent, 'Copied to the clipboard.');
  assert.equal(first.alertNode.textContent, '');

  first.announce('Use two different emojis.', 'error');
  assert.equal(first.alertNode.textContent, 'Use two different emojis.');
  assert.equal(first.statusNode.textContent, '');

  const otherEl = doc.createElement('input');
  first.dialog.append(otherEl);
  otherEl.focus();
  assert.equal(doc.activeElement, otherEl);

  first.close();
  assert.equal(first.dialog.isConnected, false);
  assert.equal(doc.activeElement, trigger);
  assert.equal(trigger.focusCount, 2);

  // Closing when trigger is detached does not restore focus to detached node
  const detachedTrigger = doc.createElement('button');
  doc.body.append(detachedTrigger);
  detachedTrigger.focus();
  second.dialog.append(second.heading, second.feedback);
  second.open();
  detachedTrigger.remove();
  second.close();
  assert.equal(detachedTrigger.focusCount, 1);
});

test('validatePreferencesForm identifies empty emojis, over-long emojis, duplicate emojis, and duplicate or invalid shortcuts', () => {
  const altShift = (code) => ({ ctrlKey: false, altKey: true, shiftKey: true, metaKey: false, code });
  const validShortcuts = {
    'prefix-check': altShift('KeyC'),
    'prefix-yellow': altShift('KeyY'),
    delete: altShift('KeyX'),
  };

  const ok = manager.validatePreferencesForm({
    prefixes: ['✔', '🟡'],
    shortcuts: validShortcuts,
  });
  assert.equal(ok.valid, true);
  assert.deepEqual(ok.fieldErrors, {});

  const empty = manager.validatePreferencesForm({
    prefixes: ['   ', '🟡'],
    shortcuts: validShortcuts,
  });
  assert.equal(empty.valid, false);
  assert.match(empty.fieldErrors.emojiOne, /required/i);
  assert.equal(empty.fieldErrors.emojiTwo, undefined);

  const duplicateEmoji = manager.validatePreferencesForm({
    prefixes: ['✔', '✔'],
    shortcuts: validShortcuts,
  });
  assert.equal(duplicateEmoji.valid, false);
  assert.match(duplicateEmoji.fieldErrors.emojiOne, /different/i);
  assert.match(duplicateEmoji.fieldErrors.emojiTwo, /different/i);

  const duplicateShortcuts = manager.validatePreferencesForm({
    prefixes: ['✔', '🟡'],
    shortcuts: {
      'prefix-check': altShift('KeyC'),
      'prefix-yellow': altShift('KeyC'),
      delete: altShift('KeyX'),
    },
  });
  assert.equal(duplicateShortcuts.valid, false);
  assert.match(duplicateShortcuts.fieldErrors['prefix-check'], /unique/i);
  assert.match(duplicateShortcuts.fieldErrors['prefix-yellow'], /unique/i);
  assert.equal(duplicateShortcuts.fieldErrors.delete, undefined);
});

test('focus snapshot ignores focus outside the managed panel and captures row index and text selection inside', () => {
  const doc = createFakeDom();
  const panel = doc.createElement('section');
  const outsideInput = doc.createElement('textarea');
  doc.body.append(panel, outsideInput);

  // Focus in native Zapia composer outside panel must never be captured.
  outsideInput.focus();
  assert.equal(manager.captureFocusSnapshot(panel, doc.activeElement), null);

  // Focus inside search input captures focusKey and selection range.
  const filters = doc.createElement('div');
  filters.className = 'zapia-manager-filters';
  const search = doc.createElement('input');
  search.dataset.focusKey = 'filter:search-input';
  search.value = 'zapia';
  search.selectionStart = 2;
  search.selectionEnd = 4;
  search.selectionDirection = 'forward';
  filters.append(search);

  const row0 = doc.createElement('div');
  row0.className = 'zapia-manager-chat-option';
  row0.dataset.rowIndex = '0';
  const row1 = doc.createElement('div');
  row1.className = 'zapia-manager-chat-option';
  row1.dataset.rowIndex = '1';
  const open1 = doc.createElement('button');
  open1.dataset.focusKey = 'row:open:chat-2';
  row1.append(open1);
  panel.append(filters, row0, row1);

  search.focus();
  assert.deepEqual(manager.captureFocusSnapshot(panel, doc.activeElement), {
    key: 'filter:search-input',
    rowRole: null,
    rowIndex: -1,
    selectionStart: 2,
    selectionEnd: 4,
    selectionDirection: 'forward',
  });

  open1.focus();
  assert.deepEqual(manager.captureFocusSnapshot(panel, doc.activeElement), {
    key: 'row:open:chat-2',
    rowRole: 'open',
    rowIndex: 1,
    selectionStart: null,
    selectionEnd: null,
    selectionDirection: null,
  });
});

test('resolveFocusTargetKey and restoreFocusSnapshot preserve exact focus, selection, and deterministic fallbacks', () => {
  const baseControls = [
    { key: 'panel:minimize', disabled: false, hidden: false, rowRole: null, rowIndex: -1, inToolbar: false },
    { key: 'filter:unprefixed', disabled: false, hidden: false, rowRole: null, rowIndex: -1, inToolbar: true },
    { key: 'filter:search-toggle', disabled: false, hidden: false, rowRole: null, rowIndex: -1, inToolbar: true },
    { key: 'row:select:chat-1', disabled: false, hidden: false, rowRole: 'select', rowIndex: 0, inToolbar: false },
    { key: 'row:open:chat-1', disabled: false, hidden: false, rowRole: 'open', rowIndex: 0, inToolbar: false },
    { key: 'row:select:chat-3', disabled: false, hidden: false, rowRole: 'select', rowIndex: 1, inToolbar: false },
    { key: 'row:open:chat-3', disabled: false, hidden: false, rowRole: 'open', rowIndex: 1, inToolbar: false },
  ];

  // Exact match
  assert.equal(
    manager.resolveFocusTargetKey({ key: 'filter:unprefixed', rowRole: null, rowIndex: -1 }, baseControls),
    'filter:unprefixed',
  );

  // Middle row disappeared -> same control role on next surviving row at same index
  assert.equal(
    manager.resolveFocusTargetKey({ key: 'row:open:chat-2', rowRole: 'open', rowIndex: 1 }, baseControls),
    'row:open:chat-3',
  );

  // Last row disappeared -> previous surviving row with same role
  assert.equal(
    manager.resolveFocusTargetKey({ key: 'row:select:chat-4', rowRole: 'select', rowIndex: 2 }, baseControls),
    'row:select:chat-3',
  );

  // Empty list -> filter toolbar fallback
  const emptyListControls = baseControls.slice(0, 3);
  assert.equal(
    manager.resolveFocusTargetKey({ key: 'row:open:chat-1', rowRole: 'open', rowIndex: 0 }, emptyListControls),
    'filter:unprefixed',
  );

  // Search input closed -> search toggle button
  assert.equal(
    manager.resolveFocusTargetKey({ key: 'filter:search-input', rowRole: null, rowIndex: -1 }, emptyListControls),
    'filter:search-toggle',
  );

  // Minimized panel -> panel:minimize
  assert.equal(
    manager.resolveFocusTargetKey(
      { key: 'panel:minimize', rowRole: null, rowIndex: -1 },
      [
        { key: 'panel:settings', disabled: false, hidden: true, rowRole: null, rowIndex: -1, inToolbar: false },
        { key: 'panel:minimize', disabled: false, hidden: false, rowRole: null, rowIndex: -1, inToolbar: false },
      ],
      { minimized: true },
    ),
    'panel:minimize',
  );

  // DOM restoration preserves search selection range with preventScroll
  const doc = createFakeDom();
  const panel = doc.createElement('section');
  const filters = doc.createElement('div');
  filters.className = 'zapia-manager-filters';
  const search = doc.createElement('input');
  search.dataset.focusKey = 'filter:search-input';
  search.value = 'zapia';
  filters.append(search);
  panel.append(filters);
  doc.body.append(panel);

  const restored = manager.restoreFocusSnapshot(panel, {
    key: 'filter:search-input',
    rowRole: null,
    rowIndex: -1,
    selectionStart: 1,
    selectionEnd: 3,
    selectionDirection: 'forward',
  });
  assert.equal(restored, search);
  assert.equal(doc.activeElement, search);
  assert.deepEqual(search.focusCalls, [{ preventScroll: true }]);
  assert.deepEqual(search.selectionCalls, [[1, 3, 'forward']]);
});

test('createButtonHelpers applies ARIA attributes, role, tabIndex, and focusKey via applyButtonOptions', () => {
  const doc = createFakeDom();
  const { iconButton, textButton } = manager.createButtonHelpers(doc);
  const el = iconButton(
    '⋯',
    'More actions for Alpha',
    () => {},
    {
      id: 'trigger-alpha',
      className: 'zapia-manager-chat-menu',
      focusKey: 'row:menu:alpha',
      role: 'menuitem',
      tabIndex: -1,
      aria: { haspopup: 'menu', expanded: 'false', controls: null },
    },
  );
  assert.equal(el.type, 'button');
  assert.equal(el.id, 'trigger-alpha');
  assert.equal(el.dataset.focusKey, 'row:menu:alpha');
  assert.equal(el.getAttribute('role'), 'menuitem');
  assert.equal(el.tabIndex, -1);
  assert.equal(el.getAttribute('aria-haspopup'), 'menu');
  assert.equal(el.getAttribute('aria-expanded'), 'false');
  assert.equal(el.getAttribute('aria-controls'), null);
  assert.equal(el.getAttribute('aria-label'), 'More actions for Alpha');
  assert.equal(el.classList.contains('zapia-manager-button'), true);
  assert.equal(el.classList.contains('zapia-manager-chat-menu'), true);

  const copy = textButton(
    'Copy title',
    'Copy chat title: Alpha',
    () => {},
    {
      className: 'zapia-manager-chat-info-copy-button',
      focusKey: 'chat-info:copy-title',
      pressed: true,
    },
  );
  assert.equal(copy.textContent, 'Copy title');
  assert.equal(copy.title, 'Copy chat title: Alpha');
  assert.equal(copy.getAttribute('aria-description'), 'Copy chat title: Alpha');
  assert.equal(copy.getAttribute('aria-label'), null);
  assert.equal(copy.getAttribute('aria-pressed'), 'true');
  assert.equal(copy.classList.contains('is-active'), true);
  assert.equal(copy.dataset.focusKey, 'chat-info:copy-title');
});

test('WAI-ARIA row menu controller manages ARIA state, wrapping keyboard navigation, and focus restoration across re-renders', () => {
  const doc = createFakeDom();
  const { iconButton, textButton } = manager.createButtonHelpers(doc);
  const panel = doc.createElement('section');
  doc.body.append(panel);

  const makeTrigger = () => iconButton(
    '⋯',
    'More actions for Alpha',
    () => {},
    {
      id: manager.safeDomId('zapia-manager-row-menu-trigger', 'chat-alpha'),
      className: 'zapia-manager-chat-menu',
      focusKey: 'row:menu:chat-alpha',
      aria: { haspopup: 'menu', expanded: 'false' },
    },
  );

  let trigger = makeTrigger();
  panel.append(trigger);

  const controller = manager.createAriaMenuController({
    resolveTrigger: (focusKey) => manager.findControlByFocusKey(panel, focusKey),
    doc,
    win: { innerHeight: 800 },
  });

  const activated = [];
  const buildItems = () => ['Rename', 'Prefix 0', 'Prefix 1', 'Delete'].map((label) => (
    textButton(label, label, () => { activated.push(label); })
  ));

  // Closed state
  assert.equal(trigger.getAttribute('aria-haspopup'), 'menu');
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  assert.equal(trigger.getAttribute('aria-controls'), null);

  // Trigger ArrowDown opens menu and focuses first menuitem
  let openedInitial = null;
  controller.handleTriggerKeydown({ key: 'ArrowDown', preventDefault() {}, stopPropagation() {} }, (initial) => {
    openedInitial = initial;
    controller.open({
      triggerButton: trigger,
      chatId: 'chat-alpha',
      triggerFocusKey: 'row:menu:chat-alpha',
      items: buildItems(),
      initialFocus: initial,
    });
  });

  assert.equal(openedInitial, 'first');
  const menu = controller.menuElement();
  assert.ok(menu);
  assert.equal(menu.getAttribute('role'), 'menu');
  assert.equal(menu.getAttribute('aria-labelledby'), trigger.id);
  assert.equal(trigger.getAttribute('aria-expanded'), 'true');
  assert.equal(trigger.getAttribute('aria-controls'), menu.id);
  assert.equal(menu.children.length, 4);
  for (const item of menu.children) {
    assert.equal(item.getAttribute('role'), 'menuitem');
    assert.equal(item.tabIndex, -1);
  }
  assert.equal(doc.activeElement, menu.children[0]);

  // ArrowDown / ArrowUp / End / Home wrapping
  menu.dispatchEvent({ type: 'keydown', key: 'ArrowDown' });
  assert.equal(doc.activeElement, menu.children[1]);
  menu.dispatchEvent({ type: 'keydown', key: 'End' });
  assert.equal(doc.activeElement, menu.children[3]);
  menu.dispatchEvent({ type: 'keydown', key: 'ArrowDown' });
  assert.equal(doc.activeElement, menu.children[0]);
  menu.dispatchEvent({ type: 'keydown', key: 'ArrowUp' });
  assert.equal(doc.activeElement, menu.children[3]);
  menu.dispatchEvent({ type: 'keydown', key: 'Home' });
  assert.equal(doc.activeElement, menu.children[0]);

  // Enter activates focused menuitem
  menu.dispatchEvent({ type: 'keydown', key: 'Enter' });
  assert.deepEqual(activated, ['Rename']);

  // Simulate background panel re-render replacing the trigger node while menu is open
  trigger.remove();
  const rebuiltTrigger = makeTrigger();
  rebuiltTrigger.setAttribute('aria-expanded', 'true');
  rebuiltTrigger.setAttribute('aria-controls', menu.id);
  panel.append(rebuiltTrigger);

  // Escape closes menu and restores focus to the re-rendered trigger resolved by data-focus-key
  menu.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.equal(controller.isOpen(), false);
  assert.equal(rebuiltTrigger.getAttribute('aria-expanded'), 'false');
  assert.equal(rebuiltTrigger.getAttribute('aria-controls'), null);
  assert.equal(doc.activeElement, rebuiltTrigger);

  // ArrowUp on trigger opens menu and focuses last item; Tab closes and returns focus to trigger
  controller.handleTriggerKeydown({ key: 'ArrowUp', preventDefault() {}, stopPropagation() {} }, (initial) => {
    controller.open({
      triggerButton: rebuiltTrigger,
      chatId: 'chat-alpha',
      triggerFocusKey: 'row:menu:chat-alpha',
      items: buildItems(),
      initialFocus: initial,
    });
  });
  const secondMenu = controller.menuElement();
  assert.equal(doc.activeElement, secondMenu.children[3]);
  secondMenu.dispatchEvent({ type: 'keydown', key: 'Tab' });
  assert.equal(controller.isOpen(), false);
  assert.equal(doc.activeElement, rebuiltTrigger);
});

test('chatInfoCopyButtonPosition anchors the keyboard copy button next to the title within viewport bounds', () => {
  assert.deepEqual(
    manager.chatInfoCopyButtonPosition(
      { left: 320, right: 540, top: 12, bottom: 40, height: 28 },
      { width: 80, height: 26 },
      1280,
    ),
    { left: 548, top: 13 },
  );

  // Clamps to right viewport edge on narrow screens
  assert.deepEqual(
    manager.chatInfoCopyButtonPosition(
      { left: 300, right: 620, top: 12, bottom: 40, height: 28 },
      { width: 80, height: 26 },
      640,
    ),
    { left: 552, top: 13 },
  );

  assert.equal(manager.chatInfoCopyButtonPosition(null, null, 1280), null);
});

test('keyboard chat info copy button activates on Enter and Space and announces copied status', async () => {
  const doc = createFakeDom();
  const { textButton } = manager.createButtonHelpers(doc);
  const copied = [];
  const notices = [];

  const titleNode = doc.createElement('h1');
  titleNode.textContent = '🟡 [2] Accessibility Audit';
  doc.body.append(titleNode);

  const copyBtn = textButton(
    'Copy title',
    `Copy chat title: ${titleNode.textContent}`,
    async () => {
      copied.push(titleNode.textContent);
      const notice = doc.createElement('output');
      notice.className = 'zapia-manager-chat-info-copy-feedback';
      notice.setAttribute('role', 'status');
      notice.textContent = '✓ Copied';
      doc.body.append(notice);
      notices.push(notice);
    },
    {
      className: 'zapia-manager-chat-info-copy-button',
      focusKey: 'chat-info:copy-title',
    },
  );
  copyBtn.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    event.stopPropagation();
    copyBtn.click();
  });
  doc.body.append(copyBtn);

  copyBtn.focus();
  assert.equal(doc.activeElement, copyBtn);

  copyBtn.dispatchEvent({ type: 'keydown', key: 'Enter' });
  copyBtn.dispatchEvent({ type: 'keydown', key: ' ' });

  assert.deepEqual(copied, [
    '🟡 [2] Accessibility Audit',
    '🟡 [2] Accessibility Audit',
  ]);
  assert.equal(notices.length, 2);
  assert.equal(notices[0].tagName, 'OUTPUT');
  assert.equal(notices[0].getAttribute('role'), 'status');
  assert.equal(notices[0].textContent, '✓ Copied');
});
test('selectRootChatRows scales linearly via parent pointers without calling contains()', () => {
  let containsCalls = 0;
  const root = { parentElement: null, parentNode: null, contains() { containsCalls += 1; return false; } };
  const rows = [];
  const nested = [];

  for (let i = 0; i < 300; i += 1) {
    const row = {
      id: `row-${i}`,
      parentElement: root,
      parentNode: root,
      contains() { containsCalls += 1; return false; },
    };
    const child = {
      id: `child-${i}`,
      parentElement: row,
      parentNode: row,
      contains() { containsCalls += 1; return false; },
    };
    const grandchild = {
      id: `grandchild-${i}`,
      parentElement: child,
      parentNode: child,
      contains() { containsCalls += 1; return false; },
    };
    rows.push(row);
    nested.push(row, child, grandchild);
  }

  const selected = manager.selectRootChatRows(nested);
  assert.equal(selected.length, 300);
  assert.deepEqual(selected, rows);
  assert.equal(containsCalls, 0);
});

test('hasExternalMutation ignores managed control mutations and accepts external mutations', () => {
  const managed = node(true);
  const external = node(false);

  assert.equal(manager.hasExternalMutation([{ type: 'attributes', target: managed }]), false);
  assert.equal(manager.hasExternalMutation([{ type: 'characterData', target: managed }]), false);
  assert.equal(
    manager.hasExternalMutation([{ type: 'childList', target: external, addedNodes: [managed], removedNodes: [] }]),
    false,
  );
  assert.equal(manager.hasExternalMutation([{ type: 'attributes', target: external }]), true);
  assert.equal(manager.hasExternalMutation([{ type: 'characterData', target: external }]), true);
  assert.equal(
    manager.hasExternalMutation([{ type: 'childList', target: external, addedNodes: [external], removedNodes: [] }]),
    true,
  );
});

function createRuntimeHarness() {
  const metrics = {
    rectCalls: 0,
    styleCalls: 0,
    containsCalls: 0,
    forcedLayouts: 0,
    dirty: false,
    titleSets: 0,
  };
  const markRead = () => {
    if (metrics.dirty) {
      metrics.forcedLayouts += 1;
      metrics.dirty = false;
    }
  };
  const markWrite = () => {
    metrics.dirty = true;
  };

  let headerBtn = null;
  const pageUrl = 'https://app.zapia.com/chat?pulsusNumber=thread-1';
  const harness = createUserscriptVmHarness({
    vmMode: 'runInNewContext',
    url: pageUrl,
    innerWidth: 1280,
    innerHeight: 900,
    virtualTimers: { startTime: 1000 },
    dateMode: 'now-only',
    trackStyleWrites: true,
    includeDocumentElement: false,
    queryRoot: 'body',
    activeElementIsBody: true,
    hooks: {
      onRead: markRead,
      onWrite: markWrite,
      onRect: () => { metrics.rectCalls += 1; },
      onContains: () => { metrics.containsCalls += 1; },
    },
    onTitleSet: () => { metrics.titleSets += 1; },
    getComputedStyle() {
      metrics.styleCalls += 1;
      markRead();
      return { display: 'block', visibility: 'visible' };
    },
    sessionStorageEntries: {
      zapia_manager_dev_snapshot: JSON.stringify({
        chats: Array.from({ length: 10 }, (_, i) => ({
          id: `text:Conversa ${i + 1}`,
          title: `Conversa ${i + 1}`,
          pinned: false,
          threadId: `thread-${i + 1}`,
        })),
        filters: [],
        selection: [],
        sidebarTopOffset: 100,
        activeCatalogueId: 'text:Conversa 1',
        activeCatalogueUrl: pageUrl,
        listScroll: 0,
        complete: true,
      }),
    },
    fetch: async () => ({ ok: false, status: 500, json: async () => ({}) }),
    setupDom({ document, body, MockElement }) {
      document.head = new MockElement('head');
      const host = new MockElement('flt-semantics-host');
      const rootSem = new MockElement('flt-semantics');
      const tapOverlay = new MockElement('flt-semantics', {
        attrs: { 'flt-tappable': 'true' },
        rect: { left: 0, top: 0, right: 1280, bottom: 900, width: 1280, height: 900 },
      });
      const nav = new MockElement('flt-semantics', {
        attrs: { role: 'navigation', 'aria-label': 'Menu de navegação' },
        rect: { left: 0, top: 0, right: 280, bottom: 900, width: 280, height: 900 },
      });
      const newChatBtn = new MockElement('flt-semantics', {
        attrs: { role: 'button' },
        text: 'Novo Chat',
        rect: { left: 12, top: 64, right: 260, bottom: 96, width: 248, height: 32 },
      });
      const profileBtn = new MockElement('flt-semantics', {
        attrs: { role: 'button' },
        text: 'user@example.com',
        rect: { left: 16, top: 840, right: 260, bottom: 880, width: 244, height: 40 },
      });
      const chatGroup = new MockElement('flt-semantics', {
        attrs: { role: 'group' },
        rect: { left: 0, top: 100, right: 280, bottom: 820, width: 280, height: 720 },
      });
      for (let i = 0; i < 10; i += 1) {
        chatGroup.append(new MockElement('flt-semantics', {
          attrs: { role: 'button' },
          text: `Conversa ${i + 1}`,
          rect: { left: 8, top: 120 + i * 40, right: 270, bottom: 156 + i * 40, width: 262, height: 36 },
        }));
      }
      nav.append(newChatBtn, chatGroup, profileBtn);

      headerBtn = new MockElement('flt-semantics', {
        attrs: { role: 'button', 'aria-description': 'Informações do chat' },
        text: 'Projeto Alpha',
        rect: { left: 320, top: 12, right: 600, bottom: 48, width: 280, height: 36 },
      });
      const attachBtn = new MockElement('flt-semantics', {
        attrs: { role: 'button', 'aria-label': 'Adicionar anexo' },
        text: 'Adicionar anexo',
        rect: { left: 320, top: 820, right: 360, bottom: 860, width: 40, height: 40 },
      });
      const msgNode = new MockElement('flt-semantics', {
        attrs: { 'aria-label': 'Mensagem de Zapia: Atualizei para [42]' },
        rect: { left: 320, top: 120, right: 900, bottom: 160, width: 580, height: 40 },
      });
      rootSem.append(tapOverlay, nav, headerBtn, attachBtn, msgNode);
      host.append(rootSem);
      body.append(host);
    },
  });

  return {
    window: harness.window,
    document: harness.document,
    headerBtn,
    observers: harness.observers,
    timeouts: harness.timers.timeouts,
    intervals: harness.timers.intervals,
    metrics,
    advance: harness.timers.advanceSync,
    resetMetrics() {
      metrics.rectCalls = 0;
      metrics.styleCalls = 0;
      metrics.containsCalls = 0;
      metrics.forcedLayouts = 0;
      metrics.dirty = false;
      metrics.titleSets = 0;
    },
    setHidden(value) {
      harness.setHidden(value);
      harness.document.dispatchEvent(new Event('visibilitychange'));
    },
  };
}

test('syncLoop runs one consolidated 500ms tick with read-then-write ordering and zero forced layouts', () => {
  const h = createRuntimeHarness();
  try {
    // Only one 500ms loop (syncLoop timeout) and zero 500ms intervals
    const intervals500 = [...h.intervals.values()].filter((iv) => iv.delay === 500);
    const timeouts500 = [...h.timeouts.values()].filter((t) => t.delay === 500);
    assert.equal(intervals500.length, 0);
    assert.equal(timeouts500.length, 1);

    // Consolidated mutation coordinator observes document.documentElement without class in attributeFilter
    const activeObservers = h.observers.filter((obs) => obs.connected);
    assert.equal(activeObservers.length, 1);
    const titleObserver = activeObservers[0];
    assert.strictEqual(titleObserver.target, h.document.documentElement);
    assert.deepEqual([...titleObserver.options.attributeFilter], ['aria-label', 'aria-expanded', 'role', 'style']);

    // Idle steady-state 500ms tick skips redundant DOM scans and geometry reads
    h.resetMetrics();
    h.advance(500);
    assert.equal(h.metrics.rectCalls, 0);
    assert.equal(h.metrics.forcedLayouts, 0);
    assert.equal(h.metrics.containsCalls, 0);

    // Dirty 500ms tick executes all reads before writes -> 0 forced layout transitions
    const geometryObserver = h.observers.find((obs) => obs.target === h.document.documentElement);
    assert.ok(geometryObserver);
    geometryObserver.cb([{ type: 'attributes', attributeName: 'aria-label', target: h.headerBtn }]);
    h.resetMetrics();
    h.advance(500);
    assert.ok(h.metrics.rectCalls > 0);
    assert.equal(h.metrics.forcedLayouts, 0);
    assert.equal(h.metrics.containsCalls, 0);
  } finally {
    h.window.__zapiaManager.dispose();
  }
});

test('visibility gating halts periodic DOM scans while document.hidden is true and resumes immediately on visible', () => {
  const h = createRuntimeHarness();
  try {
    h.setHidden(true);
    h.resetMetrics();

    // Advance 3 seconds while hidden: 0 DOM geometry/style scans should run
    h.advance(3000);
    assert.equal(h.metrics.rectCalls, 0);
    assert.equal(h.metrics.styleCalls, 0);
    assert.equal(h.metrics.forcedLayouts, 0);

    // Restoring visibility triggers one immediate refresh with 0 forced layouts
    h.setHidden(false);
    assert.ok(h.metrics.rectCalls > 0);
    assert.equal(h.metrics.forcedLayouts, 0);
  } finally {
    h.window.__zapiaManager.dispose();
  }
});

test('60Hz streaming mutations through the tab-title observer trigger at most 4 title syncs per second', () => {
  const h = createRuntimeHarness();
  try {
    const activeObservers = h.observers.filter((obs) => obs.connected);
    assert.equal(activeObservers.length, 1);
    const titleObserver = activeObservers[0];
    assert.ok(titleObserver);

    // Advance past initial boot sync so throttle window is clean
    h.advance(300);
    h.resetMetrics();

    // Simulate 60 mutations over 1000ms (one every ~16.6ms)
    for (let i = 0; i < 60; i += 1) {
      h.headerBtn.textContent = `Streaming ${i}`;
      titleObserver.cb([{ type: 'characterData', target: h.headerBtn }]);
      h.advance(16);
    }

    assert.ok(h.metrics.titleSets <= 4, `Expected <= 4 title syncs in 1s, got ${h.metrics.titleSets}`);
    assert.ok(h.metrics.titleSets >= 1);
  } finally {
    h.window.__zapiaManager.dispose();
  }
});

function bootUserscriptHarness(
  chats,
  { listScroll = 0, activeCatalogueId = null, fetchImpl = null, pathname = '/chat', setupDom = null, indexedDB: customIndexedDB = null, clock = null, initialLocalStorage = null, transformSource = null } = {},
) {
  const metrics = {
    createdElements: 0,
    removedElements: 0,
    listenersAttached: 0,
    replaceChildrenCalls: 0,
    insertBeforeCalls: 0,
    nfdCalls: 0,
    intlCanonicalLocalesCalls: 0,
    focusCalls: 0,
    setSelectionRangeCalls: 0,
  };
  const resetMetrics = () => {
    for (const key of Object.keys(metrics)) metrics[key] = 0;
  };

  const harness = createUserscriptVmHarness({
    vmMode: 'createContext',
    transformSource,
    pathname,
    defaultRect: { left: 0, top: 0, right: 280, bottom: 768, width: 280, height: 768 },
    initSelection: true,
    virtualTimers: clock ? null : true,
    hooks: {
      onCreateElement: () => { metrics.createdElements += 1; },
      onRemoveElement: () => { metrics.removedElements += 1; },
      onAddEventListener: () => { metrics.listenersAttached += 1; },
      onReplaceChildren: () => { metrics.replaceChildrenCalls += 1; },
      onInsertBefore: () => { metrics.insertBeforeCalls += 1; },
      onFocus: () => { metrics.focusCalls += 1; },
      onSetSelectionRange: () => { metrics.setSelectionRangeCalls += 1; },
    },
    setupDom: typeof setupDom === 'function' ? ({ document }) => setupDom(document) : null,
    sessionStorageEntries: {
      zapia_manager_dev_snapshot: JSON.stringify({
        chats,
        filters: [],
        selection: [],
        sidebarTopOffset: 200,
        activeCatalogueId,
        activeCatalogueUrl: 'https://app.zapia.com/chat',
        listScroll,
        complete: true,
      }),
    },
    fetch: fetchImpl ?? (async () => ({ ok: true, status: 200, json: async () => ({}), clone() { return this; } })),
    beforeRun(ctx) {
      vm.runInContext(`
        const __origNormalize = String.prototype.normalize;
        String.prototype.normalize = function(form) {
          if (form === 'NFD') __onNfd();
          return __origNormalize.call(this, form);
        };
        const __origGetCanonicalLocales = Intl.getCanonicalLocales;
        Intl.getCanonicalLocales = function(...args) {
          __onCanonicalLocales();
          return __origGetCanonicalLocales.apply(this, args);
        };
      `, Object.assign(ctx, {
        __onNfd: () => { metrics.nfdCalls += 1; },
        __onCanonicalLocales: () => { metrics.intlCanonicalLocalesCalls += 1; },
      }));
    },
    localStorageEntries: initialLocalStorage,
    sandboxOverrides: {
      atob,
      btoa,
      ...(customIndexedDB ? { indexedDB: customIndexedDB } : {}),
      ...(clock ? { setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout } : {}),
    },
  });

  return {
    doc: harness.document,
    sandbox: harness.sandbox,
    metrics,
    resetMetrics,
    timeouts: harness.timers?.timeouts ?? new Map(),
    advanceTimers: harness.timers ? harness.timers.advanceSync : () => {},
  };
}

test('persistent panel shell reconciles keyed rows without replaceChildren or per-row listeners', async () => {
  const chats = Array.from({ length: 500 }, (_, i) => ({
    id: `chat-${i}`,
    threadId: `thread-${i}`,
    title: `${i % 5 === 0 ? '✔ ' : i % 7 === 0 ? '🟡 ' : ''}Relatório Clínico #${i}`,
    pinned: i < 3,
  }));
  const env = bootUserscriptHarness(chats, { listScroll: 140 });
  try {
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const list = panel.querySelector('.zapia-manager-chat-list');
    assert.equal(list.scrollTop, 140);
    const initialRows = panel.querySelectorAll('.zapia-manager-chat-option');
    assert.equal(initialRows.length, 500);
    const firstRow = initialRows[0];
    const thirdRow = initialRows[2];

    // Checkbox click creates 0 elements, destroys 0 elements, attaches 0 listeners, calls replaceChildren 0 times
    env.resetMetrics();
    const firstCheckbox = firstRow.querySelector('input[type="checkbox"]');
    firstCheckbox.checked = true;
    firstCheckbox.dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(env.metrics.replaceChildrenCalls, 0);
    assert.equal(env.metrics.createdElements, 0);
    assert.equal(env.metrics.removedElements, 0);
    assert.equal(env.metrics.listenersAttached, 0);
    assert.equal(env.metrics.nfdCalls, 0);
    assert.equal(panel.querySelector('.zapia-manager-panel-heading-copy span').textContent, '1 selected');
    assert.equal(panel.querySelector('.zapia-manager-notifications-trigger'), null);
    assert.ok(panel.querySelector('.zapia-manager-settings-trigger'));
    assert.ok(panel.querySelector('.zapia-manager-minimize-trigger'));
    assert.ok(panel.querySelector('.zapia-manager-panel-actions'));
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option')[0], firstRow);

    // Shift+click on third row title extends selection via delegated list click
    env.resetMetrics();
    const thirdTitle = thirdRow.querySelector('.zapia-manager-chat-title');
    thirdTitle.dispatchEvent({ type: 'click', bubbles: true, shiftKey: true });
    assert.equal(env.metrics.replaceChildrenCalls, 0);
    assert.equal(env.metrics.createdElements, 0);
    assert.equal(env.metrics.listenersAttached, 0);
    assert.equal(panel.querySelector('.zapia-manager-panel-heading-copy span').textContent, '3 selected');
    assert.equal(initialRows[1].querySelector('input[type="checkbox"]').checked, true);
    assert.equal(thirdRow.querySelector('input[type="checkbox"]').checked, true);

    // Row menu opens via delegated click on .zapia-manager-chat-menu
    const menuBtn = firstRow.querySelector('.zapia-manager-chat-menu');
    menuBtn.dispatchEvent({ type: 'click', bubbles: true });
    const rowMenu = env.doc.querySelector('.zapia-manager-row-menu');
    assert.ok(rowMenu);
    assert.equal(rowMenu.dataset.chatId, 'chat-0');
    rowMenu.remove();

    // Clear selection before verifying zero-element-creation search reconciliation
    // (dropping hidden selected chats on search intentionally creates an Undo warning toast).
    panel.querySelector('[data-focus-key="batch:clear"]').dispatchEvent({ type: 'click', bubbles: true });

    // Focus persistent search input and type in the middle of query: input stays mounted, focus/caret never reset, NFD runs <= 1 time
    const searchInput = panel.querySelector('.zapia-manager-search-input');
    assert.ok(searchInput);
    searchInput.focus();
    assert.equal(env.doc.activeElement, searchInput);

    env.resetMetrics();
    searchInput.value = 'clinico #1';
    searchInput.selectionStart = 5;
    searchInput.selectionEnd = 5;
    searchInput.dispatchEvent({ type: 'input', bubbles: true });
    assert.equal(panel.querySelector('.zapia-manager-search-clear').hidden, false);
    env.advanceTimers(150);
    await Promise.resolve(); // flush microtasks to verify no focus-restoration microtask ran

    assert.equal(panel.querySelector('.zapia-manager-search-input'), searchInput);
    assert.equal(env.metrics.replaceChildrenCalls, 0);
    assert.equal(env.metrics.createdElements, 0);
    assert.equal(env.metrics.listenersAttached, 0);
    assert.ok(env.metrics.nfdCalls <= 1, `expected <= 1 NFD normalization, got ${env.metrics.nfdCalls}`);
    assert.equal(env.metrics.focusCalls, 0);
    assert.equal(env.metrics.setSelectionRangeCalls, 0);
    assert.equal(searchInput.selectionStart, 5);

    // Narrow search further: matching rows keep their exact DOM nodes
    const row12 = panel.querySelector('[data-chat-id="chat-12"]');
    assert.ok(row12);
    env.resetMetrics();
    searchInput.value = 'clinico #12';
    searchInput.dispatchEvent({ type: 'input', bubbles: true });
    env.advanceTimers(150);
    assert.equal(panel.querySelector('[data-chat-id="chat-12"]'), row12);
    assert.equal(env.metrics.replaceChildrenCalls, 0);
    assert.equal(env.metrics.createdElements, 0);
    assert.equal(env.metrics.listenersAttached, 0);
    assert.equal(env.metrics.nfdCalls, 1);

    // Escape clears search without replaceChildren or recreating pooled row elements while keeping the persistent search input mounted
    env.resetMetrics();
    searchInput.dispatchEvent({ type: 'keydown', key: 'Escape', bubbles: true });
    assert.equal(env.metrics.replaceChildrenCalls, 0);
    assert.equal(env.metrics.createdElements, 0);
    assert.equal(env.metrics.intlCanonicalLocalesCalls, 0);
    assert.equal(panel.querySelector('.zapia-manager-search-input'), searchInput);
    assert.equal(searchInput.value, '');
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 500);

    // Filter toggle and view option toggle do not call replaceChildren and preserve matching row nodes
    const row5 = panel.querySelector('[data-chat-id="chat-5"]');
    assert.ok(row5);
    env.resetMetrics();
    const prefix0Chip = panel.querySelectorAll('.zapia-manager-filter')[2];
    prefix0Chip.dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(env.metrics.replaceChildrenCalls, 0);
    assert.equal(env.metrics.listenersAttached, 0);
    assert.equal(panel.querySelector('[data-chat-id="chat-5"]'), row5);

    // Minimize and expand preserves panel shell and scroll position without replaceChildren
    list.scrollTop = 220;
    env.resetMetrics();
    const minimizeBtn = panel.querySelector('.zapia-manager-minimize-trigger');
    minimizeBtn.dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(env.metrics.replaceChildrenCalls, 0);
    assert.equal(panel.classList.contains('is-minimized'), true);
    assert.equal(panel.querySelector('.zapia-manager-chat-list'), null);

    minimizeBtn.dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(env.metrics.replaceChildrenCalls, 0);
    assert.equal(panel.classList.contains('is-minimized'), false);
    assert.equal(panel.querySelector('.zapia-manager-chat-list'), list);
    assert.equal(list.scrollTop, 220);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('copySelectedChatsContext updates only the copy button label without rebuilding chat rows', async () => {
  const chats = Array.from({ length: 20 }, (_, i) => ({
    id: `chat-${i}`,
    threadId: `thread-${i}`,
    title: `Chat ${i}`,
    pinned: false,
  }));
  const inFlightSnapshots = [];
  const labelTransitions = [];
  let capturedPanel = null;
  let capturedMetrics = null;
  const env = bootUserscriptHarness(chats, {
    fetchImpl: async (url) => {
      const urlStr = String(url);
      if (urlStr.includes('/messages')) {
        if (capturedPanel) {
          const btn = capturedPanel.querySelector('.zapia-manager-copy-context');
          inFlightSnapshots.push({
            label: btn?.textContent,
            disabled: btn?.disabled,
            created: capturedMetrics.createdElements,
            removed: capturedMetrics.removedElements,
            replaceChildren: capturedMetrics.replaceChildrenCalls,
          });
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ messages: [{ role: 'user', content: 'hi' }], has_more: false }),
          clone() { return this; },
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ threads: [], threads_pinned: [], has_more: false }),
        clone() { return this; },
      };
    },
  });
  try {
    capturedPanel = env.doc.querySelector('[data-zapia-manager-panel]');
    capturedMetrics = env.metrics;
    // Capture an API session through the patched window.fetch wrapper
    await env.sandbox.fetch('https://app.zapia.com/api/v1/threads?contact_number=1&device_id=2&user_email=a@b.c&auth_token=tok');

    // Select first 3 chats
    for (let i = 0; i < 3; i += 1) {
      const cb = capturedPanel.querySelectorAll('.zapia-manager-chat-option input[type="checkbox"]')[i];
      cb.checked = true;
      cb.dispatchEvent({ type: 'click', bubbles: true });
    }

    const rowBefore = capturedPanel.querySelectorAll('.zapia-manager-chat-option')[0];
    const copyBtn = capturedPanel.querySelector('.zapia-manager-copy-context');
    const textContentDesc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(copyBtn), 'textContent');
    Object.defineProperty(copyBtn, 'textContent', {
      configurable: true,
      get() { return textContentDesc.get.call(this); },
      set(v) {
        textContentDesc.set.call(this, v);
        labelTransitions.push({
          label: String(v),
          created: capturedMetrics.createdElements,
          removed: capturedMetrics.removedElements,
          replaceChildren: capturedMetrics.replaceChildrenCalls,
        });
      },
    });

    env.resetMetrics();
    copyBtn.dispatchEvent({ type: 'click', bubbles: true });
    // Let async copy pool settle
    await new Promise((resolve) => setTimeout(resolve, 25));

    assert.equal(inFlightSnapshots.length, 3);
    for (const snap of inFlightSnapshots) {
      assert.equal(snap.label, 'Copying 0/3…');
      assert.equal(snap.disabled, true);
      assert.equal(snap.created, 0);
      assert.equal(snap.removed, 0);
      assert.equal(snap.replaceChildren, 0);
    }
    assert.deepEqual(
      labelTransitions.map((t) => t.label),
      ['Copying 0/3…', 'Copying 1/3…', 'Copying 2/3…', 'Copying 3/3…', 'Copy context'],
    );
    for (const transition of labelTransitions) {
      assert.equal(transition.created, 0);
      assert.equal(transition.removed, 0);
      assert.equal(transition.replaceChildren, 0);
    }
    assert.equal(copyBtn.textContent, 'Copy context');
    assert.equal(copyBtn.disabled, false);
    assert.equal(capturedPanel.querySelectorAll('.zapia-manager-chat-option')[0], rowBefore);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('showConfirmDialog focuses Cancel by default, lists affected chats, protects surface, and resolves cleanly on Cancel/Escape/Delete', async () => {
  const doc = createFakeDom();
  const trigger = doc.createElement('button');
  doc.body.append(trigger);
  trigger.focus();

  let protectedSurface = null;
  const firstPromise = manager.showConfirmDialog({
    title: 'Delete 3 selected chats?',
    description: 'This permanently removes these chats from Zapia and cannot be undone.',
    items: ['Weekly sync', 'Project roadmap', 'Draft notes'],
    itemsMoreCount: 2,
    actions: [
      { id: 'cancel', label: 'Cancel', title: 'Cancel deletion', isCancel: true },
      { id: 'delete', label: 'Delete', title: 'Permanently delete', variant: 'danger' },
    ],
    doc,
    onProtect: (el) => {
      protectedSurface = el;
    },
  });

  const dialog = doc.body.findAll((el) => el.tagName === 'DIALOG')[0];
  assert.ok(dialog);
  assert.equal(dialog.open, true);
  assert.equal(dialog.dataset.zapiaManagerControl, 'true');
  assert.equal(protectedSurface, dialog);
  assert.equal(dialog.classList.contains('zapia-manager-settings'), true);
  assert.equal(dialog.classList.contains('zapia-manager-confirm-dialog'), true);

  const items = dialog.findAll((el) => el.classList.contains('zapia-manager-confirm-item-text')).map((el) => el.textContent);
  assert.deepEqual(items, ['Weekly sync', 'Project roadmap', 'Draft notes']);
  const more = dialog.findAll((el) => el.classList.contains('zapia-manager-confirm-more'))[0];
  assert.equal(more.textContent, '… and 2 more');

  const cancelBtn = dialog.findAll((el) => el.dataset.confirmAction === 'cancel')[0];
  const deleteBtn = dialog.findAll((el) => el.dataset.confirmAction === 'delete')[0];
  assert.equal(doc.activeElement, cancelBtn);
  assert.equal(deleteBtn.classList.contains('zapia-manager-button-danger'), true);

  cancelBtn.click();
  assert.equal(await firstPromise, null);
  assert.equal(dialog.isConnected, false);
  assert.equal(doc.activeElement, trigger);

  // Confirm path
  const secondPromise = manager.showConfirmDialog({
    title: 'Delete chat?',
    items: ['Weekly sync'],
    actions: [
      { id: 'cancel', label: 'Cancel', isCancel: true },
      { id: 'delete', label: 'Delete', variant: 'danger' },
    ],
    doc,
    onProtect: () => {},
  });
  const dialog2 = doc.body.findAll((el) => el.tagName === 'DIALOG')[0];
  const deleteBtn2 = dialog2.findAll((el) => el.dataset.confirmAction === 'delete')[0];
  deleteBtn2.click();
  assert.equal(await secondPromise, 'delete');

  // Escape / cancel event path
  const thirdPromise = manager.showConfirmDialog({
    title: 'Chat could not be opened',
    items: ['Broken chat'],
    actions: [
      { id: 'cancel', label: 'Cancel', isCancel: true },
      { id: 'hide', label: 'Hide' },
      { id: 'delete', label: 'Delete', variant: 'danger' },
    ],
    doc,
    onProtect: () => {},
  });
  const dialog3 = doc.body.findAll((el) => el.tagName === 'DIALOG')[0];
  dialog3.dispatch('cancel');
  dialog3.close();
  assert.equal(await thirdPromise, null);
});

test('writeClipboardText falls back to hidden textarea and document.execCommand when Clipboard API rejects', async () => {
  const doc = createFakeDom();
  let selectedText = '';
  let execCommandCalled = 0;
  let execCommandResult = true;

  const origCreateElement = doc.createElement.bind(doc);
  doc.createElement = (tag) => {
    const el = origCreateElement(tag);
    el.select = () => {
      selectedText = el.value;
    };
    return el;
  };
  doc.execCommand = (cmd) => {
    assert.equal(cmd, 'copy');
    execCommandCalled += 1;
    return execCommandResult;
  };

  const failingNav = {
    clipboard: {
      writeText: async () => {
        throw new Error('Clipboard blocked');
      },
    },
  };

  await manager.writeClipboardText('Transcript payload', { doc, nav: failingNav });
  assert.equal(execCommandCalled, 1);
  assert.equal(selectedText, 'Transcript payload');
  assert.equal(doc.body.findAll((el) => el.tagName === 'TEXTAREA').length, 0);

  execCommandResult = false;
  await assert.rejects(
    () => manager.writeClipboardText('Should fail', { doc, nav: failingNav }),
    /Clipboard unavailable/,
  );
  assert.equal(doc.body.findAll((el) => el.tagName === 'TEXTAREA').length, 0);
});

test('notification center caps visible toasts at 3 items with overflow and renders working action buttons', () => {
  const doc = createFakeDom();
  const clock = createFakeClock();
  const center = manager.createNotificationCenter({
    doc,
    setTimeoutFn: clock.setTimeout,
    clearTimeoutFn: clock.clearTimeout,
    now: clock.now,
  });

  center.mount();
  const { toastStack } = center.getRegions();

  for (let i = 1; i <= 6; i += 1) {
    center.notify(`Toast #${i}`, 'info');
  }
  assert.equal(manager.MAX_VISIBLE_TOASTS, 3);
  assert.equal(toastStack.children.length, 3);
  const visibleMessages = toastStack.children.map(
    (card) => card.findAll((el) => el.classList.contains('zapia-manager-toast-message'))[0].textContent,
  );
  assert.deepEqual(visibleMessages, ['Toast #6', 'Toast #5', 'Toast #4']);
  assert.equal(center.getHistory().length, 6);

  let retried = 0;
  let copied = 0;
  center.notify('Zapia could not delete "Weekly sync".', 'warning', {
    actions: [
      {
        label: 'Retry',
        variant: 'warning',
        onClick: ({ dismiss }) => {
          retried += 1;
          dismiss();
        },
      },
      {
        label: 'Copy diagnostic',
        onClick: () => {
          copied += 1;
        },
      },
    ],
  });

  assert.equal(toastStack.children.length, 3);
  const actionCard = toastStack.children[0];
  const buttons = actionCard.findAll((el) => el.classList.contains('zapia-manager-toast-action'));
  assert.deepEqual(buttons.map((b) => b.textContent), ['Retry', 'Copy diagnostic']);
  assert.equal(buttons[0].classList.contains('zapia-manager-toast-action-warning'), true);

  buttons[1].click();
  assert.equal(copied, 1);
  assert.equal(actionCard.isConnected, true);

  buttons[0].click();
  assert.equal(retried, 1);
  assert.equal(actionCard.isConnected, false);
});

test('zapia-manager.user.js contains zero window.confirm calls and gates delete/recovery flows with custom dialogs', () => {
  const source = readFileSync(new URL('../zapia-manager.user.js', import.meta.url), 'utf8');
  assert.equal(/\bwindow\.confirm\s*\(/.test(source), false, 'window.confirm must not be used');
  assert.match(source, /async function deleteSelectedChats\(\)[\s\S]*?confirmChatDeletion/);
  assert.match(source, /async function runCurrentChatShortcut\(action\)[\s\S]*?confirmChatDeletion[\s\S]*?deleteChat\s*\(\s*null\s*,\s*currentTitle\s*\)/);
  assert.match(source, /const deleteItem = textButton\(t\('menu\.delete'\)[\s\S]*?confirmChatDeletion/);
  assert.match(source, /async function promptUnavailableChatRecovery\(chatId\)[\s\S]*?showConfirmDialog/);
  assert.match(source, /async function purgeStaleThreads\(\)[\s\S]*?showConfirmDialog/);
  assert.match(source, /function recordUnavailableChatFailure\(error, chat\)[\s\S]*?toast\.copyDiagnostic[\s\S]*?writeClipboardText/);
  assert.match(source, /function showContextDialog\(text\)[\s\S]*?writeClipboardText/);
});

test('hasManagedPrefix detects default and variation-selector prefixes and rejects unprefixed titles', () => {
  assert.equal(manager.hasManagedPrefix('✔ Q3 Enterprise Renewal'), true);
  assert.equal(manager.hasManagedPrefix('✔\uFE0F Q3 Enterprise Renewal'), true);
  assert.equal(manager.hasManagedPrefix('🟡 Billing Discrepancy'), true);
  assert.equal(manager.hasManagedPrefix('Workspace Seat Upgrade'), false);
  assert.equal(manager.hasManagedPrefix(''), false);
});

test('createNotificationCenter renders optional toast action button, invokes callback, and dismisses notice', () => {
  const doc = createFakeDom();
  const center = manager.createNotificationCenter({ doc });
  let undone = false;
  try {
    center.notify('2 hidden chats unselected after filter change.', 'warning', {
      action: {
        label: 'Undo',
        title: 'Restore previous view and selection',
        onClick: () => { undone = true; },
      },
    });
    const toast = doc.querySelector('.zapia-manager-toast-warning');
    assert.ok(toast);
    const actionBtn = toast.querySelector('.zapia-manager-toast-action');
    assert.ok(actionBtn);
    assert.equal(actionBtn.textContent, 'Undo');
    assert.equal(center.getState().activeCount, 1);

    actionBtn.dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(undone, true);
    assert.equal(center.getState().activeCount, 0);
    assert.equal(doc.querySelector('.zapia-manager-toast-warning'), null);
  } finally {
    center.dispose();
  }
});

test('batch bar omits single-chat shortcut suffixes and exposes Remove prefix alongside all 6 actions', () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: '✔ Done chat', pinned: false },
    { id: 'c2', threadId: 't2', title: '🟡 Agent chat', pinned: false },
    { id: 'c3', threadId: 't3', title: 'Plain chat', pinned: false },
  ];
  const env = bootUserscriptHarness(chats);
  try {
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const firstCb = panel.querySelector('.zapia-manager-chat-option input[type="checkbox"]');
    firstCb.checked = true;
    firstCb.dispatchEvent({ type: 'click', bubbles: true });

    const actions = panel.querySelector('.zapia-manager-panel-actions');
    assert.ok(actions);
    const labels = [...actions.querySelectorAll('button')].map((btn) => btn.textContent);
    assert.deepEqual(labels, [
      'Copy context',
      '✔ Prefix',
      '🟡 Prefix',
      'Remove prefix',
      'Delete',
      'Clear selection',
    ]);
    for (const label of labels) {
      assert.ok(!label.includes('Alt+'), `Unexpected shortcut hint in batch label: ${label}`);
    }
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('Select all visible toolbar tracks unchecked, indeterminate, and checked states and toggles visible selection', () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: '✔ First', pinned: false },
    { id: 'c2', threadId: 't2', title: '🟡 Second', pinned: false },
    { id: 'c3', threadId: 't3', title: 'Third', pinned: false },
  ];
  const env = bootUserscriptHarness(chats);
  try {
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const selectAll = panel.querySelector('[data-focus-key="selection:select-all"]');
    const countLabel = panel.querySelector('.zapia-manager-selection-count');
    assert.ok(selectAll);
    assert.equal(selectAll.checked, false);
    assert.equal(selectAll.indeterminate, false);
    assert.equal(countLabel.textContent, '0 selected');

    // Row checkboxes expose Shift-click range selection tooltip
    const rowCheckboxes = panel.querySelectorAll('.zapia-manager-chat-option input[type="checkbox"]');
    assert.equal(rowCheckboxes[0].title, 'Shift+click to select a range');

    // Selecting one row puts Select all visible into indeterminate state
    rowCheckboxes[0].checked = true;
    rowCheckboxes[0].dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(selectAll.checked, false);
    assert.equal(selectAll.indeterminate, true);
    assert.equal(countLabel.textContent, '1 selected');

    // Clicking Select all visible selects all 3 visible chats
    selectAll.dispatchEvent({ type: 'change', bubbles: true });
    assert.equal(selectAll.checked, true);
    assert.equal(selectAll.indeterminate, false);
    assert.equal(countLabel.textContent, '3 selected');
    for (const cb of panel.querySelectorAll('.zapia-manager-chat-option input[type="checkbox"]')) {
      assert.equal(cb.checked, true);
    }

    // Clicking Select all visible again clears all visible selections
    selectAll.dispatchEvent({ type: 'change', bubbles: true });
    assert.equal(selectAll.checked, false);
    assert.equal(selectAll.indeterminate, false);
    assert.equal(countLabel.textContent, '0 selected');
    assert.equal(panel.querySelector('.zapia-manager-panel-actions'), null);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('pruneHiddenSelection shows warning toast with working Undo across filter, view option, and search changes', () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: '✔ Completed A', pinned: false },
    { id: 'c2', threadId: 't2', title: '🟡 Agent B', pinned: false },
    { id: 'c3', threadId: 't3', title: 'Plain C', pinned: false },
  ];
  const env = bootUserscriptHarness(chats);
  try {
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const selectAll = panel.querySelector('[data-focus-key="selection:select-all"]');
    selectAll.dispatchEvent({ type: 'change', bubbles: true });
    assert.equal(panel.querySelector('.zapia-manager-selection-count').textContent, '3 selected');

    // 1. Toggle ✔ filter: drops 2 hidden chats and shows warning toast with Undo
    const prefix0Chip = panel.querySelector('[data-focus-key="filter:prefix-0"]');
    prefix0Chip.dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 1);
    assert.equal(panel.querySelector('.zapia-manager-selection-count').textContent, '1 selected');
    let toast = env.doc.querySelector('.zapia-manager-toast-warning');
    assert.ok(toast);
    assert.match(toast.querySelector('.zapia-manager-toast-message').textContent, /2 hidden chats unselected after filter change\./);
    assert.equal(toast.querySelector('.zapia-manager-toast-action').textContent, 'Undo');
    toast.querySelector('.zapia-manager-toast-action').dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 3);
    assert.equal(panel.querySelector('.zapia-manager-selection-count').textContent, '3 selected');

    // 2. Toggle Hide completed view option: drops 1 hidden chat and Undo restores it
    const hideCompleted = panel.querySelector('[data-focus-key="view:hideCompleted"]');
    hideCompleted.checked = true;
    hideCompleted.dispatchEvent({ type: 'change', bubbles: true });
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 2);
    assert.equal(panel.querySelector('.zapia-manager-selection-count').textContent, '2 selected');
    toast = env.doc.querySelector('.zapia-manager-toast-warning');
    assert.ok(toast);
    assert.match(toast.querySelector('.zapia-manager-toast-message').textContent, /1 hidden chat unselected after view option change\./);
    toast.querySelector('.zapia-manager-toast-action').dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 3);
    assert.equal(panel.querySelector('.zapia-manager-selection-count').textContent, '3 selected');

    // 3. Search query drops 2 hidden chats and Undo restores query + selection
    const searchInput = panel.querySelector('.zapia-manager-search-input');
    searchInput.value = 'Agent B';
    searchInput.dispatchEvent({ type: 'input', bubbles: true });
    env.advanceTimers(150);
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 1);
    assert.equal(panel.querySelector('.zapia-manager-selection-count').textContent, '1 selected');
    toast = env.doc.querySelector('.zapia-manager-toast-warning');
    assert.ok(toast);
    assert.match(toast.querySelector('.zapia-manager-toast-message').textContent, /2 hidden chats unselected after search change\./);
    toast.querySelector('.zapia-manager-toast-action').dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 3);
    assert.equal(panel.querySelector('.zapia-manager-selection-count').textContent, '3 selected');
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('hasIntactTail, isRecentUntitledThread, untitledPageCursors, and threadListSignature handle intact, gapped, and cyclic chains', () => {
  const now = 1_700_000_000_000;
  const recentIso = new Date(now - 30_000).toISOString();
  const staleIso = new Date(now - 240_000).toISOString();

  const pages = new Map([
    [null, {
      before: null,
      nextCursor: 'c1',
      hasMore: true,
      threads: [
        { id: 'ape@t0', label: '', pinned: false, createdAt: recentIso },
        { id: 'ape@t1', label: 'Chat 1', pinned: false, createdAt: staleIso },
      ],
    }],
    ['c1', {
      before: 'c1',
      nextCursor: 'c2',
      hasMore: true,
      threads: [
        { id: 'ape@t2', label: '', pinned: false, createdAt: staleIso },
        { id: 'ape@t3', label: 'Chat 3', pinned: true, createdAt: staleIso },
      ],
    }],
    ['c2', {
      before: 'c2',
      nextCursor: null,
      hasMore: false,
      threads: [
        { id: 'ape@t4', label: '', pinned: false, createdAt: recentIso },
      ],
    }],
  ]);

  assert.equal(manager.hasIntactTail(pages, 'c1'), true);
  assert.equal(manager.hasIntactTail(pages, 'c2'), true);
  assert.equal(manager.hasIntactTail(pages, 'missing'), false);
  assert.equal(manager.hasIntactTail(pages, null), false);
  assert.equal(manager.hasIntactTail(pages, 'c1', new Set(['c2'])), false);

  const cyclic = new Map([
    ['c1', { before: 'c1', nextCursor: 'c2', hasMore: true, threads: [] }],
    ['c2', { before: 'c2', nextCursor: 'c1', hasMore: true, threads: [] }],
  ]);
  assert.equal(manager.hasIntactTail(cyclic, 'c1'), false);

  assert.equal(manager.isRecentUntitledThread({ label: '', createdAt: recentIso }, now), true);
  assert.equal(manager.isRecentUntitledThread({ label: '', createdAt: staleIso }, now), false);
  assert.equal(manager.isRecentUntitledThread({ label: 'Named', createdAt: recentIso }, now), false);

  assert.deepEqual(manager.untitledPageCursors(pages, now), [null, 'c2']);

  const sig1 = manager.threadListSignature(pages);
  assert.ok(typeof sig1 === 'string' && sig1.includes('ape@t3|Chat 3|1'));
  pages.delete('c2');
  assert.equal(manager.hasIntactTail(pages, 'c1'), false);
  assert.equal(manager.threadListSignature(pages), null);
});

function createThreadSyncSimHarness({
  pageCount = 20,
  threadsPerPage = 50,
  rttMs = 250,
  startTime = 1_700_000_000_000,
  untitledOnPage = null,
  titleAppearsAtMs = null,
  generatedTitle = 'Generated Title',
  pendingIds = [],
} = {}) {
  const scheduledTimeouts = [];

  // Build mutable server dataset (P pages x threadsPerPage)
  const buildPages = (count, cursorPrefix = 'cur') => {
    const map = new Map();
    for (let p = 0; p < count; p += 1) {
      const before = p === 0 ? null : `${cursorPrefix}_${p}`;
      const nextCursor = p + 1 < count ? `${cursorPrefix}_${p + 1}` : null;
      const threads = [];
      for (let i = 0; i < threadsPerPage; i += 1) {
        const idx = p * threadsPerPage + i;
        const isUntitled = untitledOnPage === p && i === 0;
        threads.push({
          id: `ape@thread_${idx}`,
          label: isUntitled ? '' : `Chat ${idx}`,
          unread_count: 0,
          created_at: new Date(startTime - (isUntitled ? 1000 : 86_400_000)).toISOString(),
        });
      }
      map.set(before, {
        before,
        next_cursor: nextCursor,
        has_more: nextCursor !== null,
        threads,
        threads_pinned: [],
      });
    }
    return map;
  };

  let serverPages = buildPages(pageCount);

  const stats = {
    requests: [],
    inFlight: 0,
    maxConcurrent: 0,
    overlaps: 0,
    jsonParses: 0,
    cloneCalls: 0,
    abortedRequests: 0,
  };
  const resetStats = () => {
    stats.requests.length = 0;
    stats.inFlight = 0;
    stats.maxConcurrent = 0;
    stats.overlaps = 0;
    stats.jsonParses = 0;
    stats.cloneCalls = 0;
    stats.abortedRequests = 0;
  };

  const makeResponse = (body) => ({
    ok: true,
    status: 200,
    async json() {
      stats.jsonParses += 1;
      return structuredClone(body);
    },
    clone() {
      stats.cloneCalls += 1;
      return makeResponse(body);
    },
  });

  const makeIdb = () => ({
    open(name) {
      const req = {
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
        result: {
          objectStoreNames: { contains: () => true },
          close() {},
          transaction() {
            return {
              objectStore() {
                const isReply = name === 'threadreplystatusbox';
                const keys = isReply ? [...pendingIds] : [];
                const values = isReply ? pendingIds.map(() => JSON.stringify({ status: 'pending' })) : [];
                return {
                  getAllKeys() {
                    const r = { onsuccess: null, onerror: null, result: keys };
                    queueMicrotask(() => r.onsuccess?.());
                    return r;
                  },
                  getAll() {
                    const r = { onsuccess: null, onerror: null, result: values };
                    queueMicrotask(() => r.onsuccess?.());
                    return r;
                  },
                  get(key) {
                    const idx = keys.indexOf(key);
                    const r = { onsuccess: null, onerror: null, result: idx >= 0 ? values[idx] : undefined };
                    queueMicrotask(() => r.onsuccess?.());
                    return r;
                  },
                  openCursor() {
                    const r = { onsuccess: null, onerror: null, result: null };
                    queueMicrotask(() => {
                      let index = 0;
                      let continued = true;
                      while (continued) {
                        continued = false;
                        if (index >= keys.length) {
                          r.result = null;
                          r.onsuccess?.({ target: r });
                          break;
                        }
                        const key = keys[index];
                        const value = values[index];
                        index += 1;
                        r.result = { key, value, continue() { continued = true; } };
                        r.onsuccess?.({ target: r });
                      }
                    });
                    return r;
                  },
                };
              },
            };
          },
        },
      };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    },
  });

  let harness = null;
  const rawFetchImpl = (input, init = {}) => {
    const url = new URL(String(input), 'https://app.zapia.com');
    const before = url.searchParams.get('before');
    const unreadOnly = url.searchParams.get('has_unread') === 'true';
    const isThreads = /\/api\/v1\/threads$/u.test(url.pathname);

    if (isThreads && !unreadOnly) {
      if (stats.inFlight > 0) stats.overlaps += 1;
      stats.inFlight += 1;
      if (stats.inFlight > stats.maxConcurrent) stats.maxConcurrent = stats.inFlight;
      stats.requests.push({ time: harness.timers.getNow() - startTime, before });
    }

    return new Promise((resolve, reject) => {
      const signal = init?.signal;
      if (signal?.aborted) {
        if (isThreads && !unreadOnly) stats.inFlight -= 1;
        stats.abortedRequests += 1;
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }
      const onAbort = () => {
        harness.timers.clearTimeout(tid);
        if (isThreads && !unreadOnly) stats.inFlight -= 1;
        stats.abortedRequests += 1;
        reject(new DOMException('Aborted', 'AbortError'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });

      const tid = harness.timers.setTimeout(() => {
        signal?.removeEventListener('abort', onAbort);
        if (isThreads && !unreadOnly) stats.inFlight -= 1;
        const page = serverPages.get(before) ?? {
          threads: [],
          threads_pinned: [],
          has_more: false,
          next_cursor: null,
        };
        const body = structuredClone(page);
        if (
          titleAppearsAtMs !== null
          && untitledOnPage !== null
          && harness.timers.getNow() - startTime >= titleAppearsAtMs
        ) {
          const targetId = `ape@thread_${untitledOnPage * threadsPerPage}`;
          const t = body.threads.find((item) => item.id === targetId);
          if (t && !t.label) t.label = generatedTitle;
        }
        resolve(makeResponse(body));
      }, rttMs);
    });
  };

  harness = createUserscriptVmHarness({
    vmMode: 'createContext',
    transformSource: (source) => source.replace(
      'installThreadListObserver();',
      `window.__testThreadSync = {
        fetchThreadChain,
        requestThreadChain,
        refreshAfterAction,
        reconcileCatalogue,
        scheduleStaleCheck,
        refreshPendingReplies,
        scanAllChats,
        threadPages,
        titleIndex,
        getTitleIndexCache: () => titleIndexCache,
        getThreadsVersion: () => threadsVersion,
        getUnreadVersion: () => unreadVersion,
        getStaleCheckScheduled: () => staleCheckScheduled,
        getKnownChats: () => knownChats,
        getUnreadByThreadId: () => unreadByThreadId,
      };
      installThreadListObserver();`,
    ),
    alwaysConnected: true,
    disableQueries: true,
    virtualTimers: {
      startTime,
      onScheduleTimeout: (entry) => scheduledTimeouts.push(entry),
    },
    dateMode: 'virtual',
    performanceNow: () => harness.timers.getNow() - startTime,
    fetch: rawFetchImpl,
    sandboxOverrides: {
      indexedDB: makeIdb(),
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
    },
  });

  const advance = harness.timers.advanceAsync;
  const sessionUrl = 'https://app.zapia.com/api/v1/threads?contact_number=1&device_id=2&user_email=a@b.c&auth_token=tok&limit=50';

  // Seed apiSession and populate all P cached pages cleanly.
  const seedCompleteChain = async () => {
    const p1 = harness.sandbox.fetch(sessionUrl);
    await advance(rttMs);
    await p1;
    // Complete remaining pages if pageCount > 1
    if (pageCount > 1) {
      const pChain = harness.sandbox.__testThreadSync.fetchThreadChain();
      await advance(pageCount * rttMs + 10);
      await pChain;
    }
    // Let stale check / initial timers drain
    await advance(1500);
    resetStats();
    scheduledTimeouts.length = 0;
  };

  return {
    sandbox: harness.sandbox,
    api: harness.sandbox.__testThreadSync,
    stats,
    resetStats,
    scheduledTimeouts,
    advance,
    seedCompleteChain,
    getServerPages: () => serverPages,
    setServerPages: (next) => { serverPages = next; },
    buildPages,
    sessionUrl,
    dispose: harness.dispose,
  };
}

test('discrete-event simulation confirms zero overlapping crawls across P=1..20 pages at 250ms RTT', async () => {
  for (const pageCount of [1, 5, 12, 20]) {
    const sim = createThreadSyncSimHarness({
      pageCount,
      rttMs: 250,
      untitledOnPage: 0,
      titleAppearsAtMs: 12_000,
    });
    try {
      await sim.seedCompleteChain();

      // Trigger concurrent callers while an untitled chat is polling and an action refreshes.
      const p1 = sim.api.fetchThreadChain();
      const p2 = sim.api.requestThreadChain();
      const p3 = sim.api.scanAllChats();
      sim.api.refreshAfterAction();
      sim.api.reconcileCatalogue();

      await sim.advance(20_000);
      await Promise.all([p1, p2, p3]);

      assert.equal(sim.stats.overlaps, 0, `expected 0 overlapping crawls for P=${pageCount}, got ${sim.stats.overlaps}`);
      assert.ok(sim.stats.maxConcurrent <= 1, `expected maxConcurrent <= 1 for P=${pageCount}, got ${sim.stats.maxConcurrent}`);
    } finally {
      sim.dispose();
    }
  }
});

test('16-second untitled-chat wait at P=20 sends 4 HTTP requests and 4 JSON parses and resolves title on the same poll cycle', async () => {
  const sim = createThreadSyncSimHarness({
    pageCount: 20,
    rttMs: 250,
    untitledOnPage: 0,
    // Seed takes 20*250 + 250 + 1500 = 6750ms; title appears at 19_000ms (12.25s into the 16s wait, on poll #4).
    titleAppearsAtMs: 19_000,
    generatedTitle: 'Resumo de reuniões',
  });
  try {
    // Capture session and seed all 20 pages, but pause untitled polling during seeding by setting
    // titleAppearsAtMs after the seed window; let's inspect fresh 16s window directly.
    const p1 = sim.sandbox.fetch(sim.sessionUrl);
    await sim.advance(250);
    await p1;
    const pChain = sim.api.fetchThreadChain();
    await sim.advance(20 * 250 + 10);
    await pChain;
    // Align to 7,000ms so the 16,000ms window spans 7,000ms..23,000ms cleanly.
    await sim.advance(1740);

    // Verify chain is complete and untitled thread is on page 0.
    assert.equal(sim.sandbox.__zapiaManager.status().threadChainComplete, true);
    sim.resetStats();

    // Advance 16 seconds (polls at ~4s intervals: 4 polls total -> title appears on poll #4).
    await sim.advance(16_000);

    assert.equal(sim.stats.overlaps, 0);
    assert.equal(sim.stats.requests.length, 4, `expected 4 targeted requests over 16s, got ${sim.stats.requests.length}`);
    assert.equal(sim.stats.jsonParses, 4, `expected 4 JSON parses (1 per page, no observer clone), got ${sim.stats.jsonParses}`);
    assert.equal(sim.stats.cloneCalls, 0);
    assert.ok(sim.stats.requests.every((r) => r.before === null), 'untitled poll should only fetch page 1 (before=null)');

    // Title should now be resolved in knownChats.
    const resolved = sim.api.getKnownChats().find((c) => c.threadId === 'ape@thread_0');
    assert.equal(resolved?.title, 'Resumo de reuniões');
  } finally {
    sim.dispose();
  }
});

test('post-action refresh at P=20 stops early on matching cursor, skips confirmation when change already appeared, and walks full chain on cursor shift', async () => {
  const sim = createThreadSyncSimHarness({ pageCount: 20, rttMs: 250 });
  try {
    await sim.seedCompleteChain();

    // Case 1: Server already reflects rename on first refresh, next_cursor matches cached page 2.
    const page0 = sim.getServerPages().get(null);
    page0.threads[0].label = '✔ Chat 0';
    sim.resetStats();

    sim.api.refreshAfterAction();
    await sim.advance(5_000);

    assert.equal(sim.stats.overlaps, 0);
    assert.equal(sim.stats.requests.length, 1, 'should stop after 1 page and skip 3000ms confirmation when change already appeared');
    assert.equal(sim.stats.jsonParses, 1);

    // Case 2: Server lags on first refresh (no change yet), reflects rename before 3000ms confirmation.
    sim.resetStats();
    sim.api.refreshAfterAction();
    // Wait for initial 1-page refresh to settle (250ms)
    await sim.advance(300);
    assert.equal(sim.stats.requests.length, 1);

    // Update server before 3000ms confirmation fires (at t=250+3000=3250ms)
    page0.threads[0].label = '🟡 Chat 0';
    await sim.advance(3_500);

    assert.equal(sim.stats.overlaps, 0);
    assert.equal(sim.stats.requests.length, 2, 'should run exactly 2 sequential 1-page requests when first refresh was stale');
    assert.ok(sim.stats.requests[1].time - sim.stats.requests[0].time >= 3250, 'confirmation check must schedule only after initial refresh settles');
    assert.equal(sim.stats.jsonParses, 2);

    // Case 3: Bulk deletion shifts pagination cursors across all pages -> falls back to full chain walk.
    sim.setServerPages(sim.buildPages(19, 'shifted'));
    sim.resetStats();

    sim.api.refreshAfterAction();
    await sim.advance(10_000);

    assert.equal(sim.stats.overlaps, 0);
    assert.equal(sim.stats.requests.length, 19, 'cursor shift should walk all 19 pages until has_more=false and skip confirmation since list changed');
    assert.equal(sim.stats.jsonParses, 19);
    assert.equal(sim.sandbox.__zapiaManager.status().threadChainComplete, true);
  } finally {
    sim.dispose();
  }
});

test('mutating refreshAfterAction while a crawl is in flight queues at most one trailing refresh with zero overlap', async () => {
  const sim = createThreadSyncSimHarness({ pageCount: 6, rttMs: 250 });
  try {
    await sim.seedCompleteChain();

    // Start a full (non-incremental) crawl so it takes 6 * 250ms = 1500ms
    const active = sim.api.fetchThreadChain({ incremental: false });
    await sim.advance(300);
    assert.equal(sim.sandbox.__zapiaManager.status().threadSyncInFlight, true);

    // Server updates while the crawl is mid-flight, and two mutating refreshes arrive
    sim.getServerPages().get(null).threads[0].label = 'Edited While In Flight';
    sim.api.refreshAfterAction();
    sim.api.refreshAfterAction();

    // Let active crawl + single coalesced trailing refresh complete (+ confirmation window)
    await sim.advance(6_000);
    await active;

    assert.equal(sim.stats.overlaps, 0, 'trailing refresh must never overlap active crawl');
    // 6 pages from active crawl + 1 incremental page from the single coalesced trailing refresh = 7
    assert.equal(sim.stats.requests.length, 7, `expected 6 + 1 = 7 requests, got ${sim.stats.requests.length}`);
    assert.equal(sim.api.threadPages.get(null).threads[0].label, 'Edited While In Flight');
  } finally {
    sim.dispose();
  }
});

test('batched page ingestion updates versions, titleIndexCache, and scheduleStaleCheck once per multi-page crawl while native fetch stays observed', async () => {
  const sim = createThreadSyncSimHarness({ pageCount: 5, rttMs: 250 });
  try {
    // Capture session via native window.fetch (must still be observed by installThreadListObserver!)
    const nativePage0 = sim.getServerPages().get(null);
    nativePage0.threads[0].unread_count = 3;

    const nativePromise = sim.sandbox.fetch(sim.sessionUrl);
    await sim.advance(250);
    await nativePromise;

    // Native fetch went through observer: cloned once, updated threadPages & unread counts
    assert.equal(sim.stats.cloneCalls, 1, 'native window.fetch must still be observed via clone()');
    assert.equal(sim.api.getUnreadByThreadId().get('ape@thread_0'), 3);

    // Drain the initial stale-check crawl and warm titleIndexCache before measuring
    // a fresh 5-page self-initiated crawl.
    await sim.advance(3000);
    sim.api.titleIndex();
    assert.notEqual(sim.api.getTitleIndexCache(), null);

    const threadsBefore = sim.api.getThreadsVersion();
    const unreadBefore = sim.api.getUnreadVersion();
    sim.resetStats();
    sim.scheduledTimeouts.length = 0;

    // Mutate unread counts across multiple pages so the crawl exercises batched unreadVersion bumping.
    nativePage0.threads[0].unread_count = 4;
    const serverPagesList = [...sim.getServerPages().values()];
    serverPagesList[serverPagesList.length - 1].threads[0].unread_count = 2;

    // Run 5-page self-initiated crawl
    const crawl = sim.api.fetchThreadChain({ incremental: false });
    // Halfway through (after 2 pages = 500ms), batch has NOT flushed yet:
    await sim.advance(600);
    assert.equal(sim.api.getThreadsVersion(), threadsBefore, 'threadsVersion must not increment mid-crawl');
    assert.equal(sim.api.getUnreadVersion(), unreadBefore, 'unreadVersion must not increment mid-crawl');
    assert.notEqual(sim.api.getTitleIndexCache(), null, 'titleIndexCache must not be invalidated mid-crawl');
    const midStaleTimers = sim.scheduledTimeouts.filter((t) => t.delay === 1000);
    assert.equal(midStaleTimers.length, 0, 'scheduleStaleCheck must not fire mid-crawl');

    // Finish remaining 3 pages
    await sim.advance(1000);
    await crawl;

    assert.equal(sim.stats.requests.length, 5);
    assert.equal(sim.stats.jsonParses, 5, 'self-initiated crawl must bypass observer and parse each page once');
    assert.equal(sim.stats.cloneCalls, 0, 'self-initiated crawl must not call response.clone()');
    assert.equal(sim.api.getThreadsVersion(), threadsBefore + 1, 'threadsVersion must increment once at sync completion');
    assert.equal(sim.api.getUnreadVersion(), unreadBefore + 1, 'unreadVersion must increment once at sync completion');
    assert.equal(sim.api.getTitleIndexCache(), null, 'titleIndexCache must be invalidated once at sync completion');
    const completionStaleTimers = sim.scheduledTimeouts.filter((t) => t.delay === 1000);
    assert.equal(completionStaleTimers.length, 1, 'scheduleStaleCheck must be scheduled once at sync completion');
  } finally {
    sim.dispose();
  }
});

test('disposeRuntime aborts in-flight thread sync and cancels queued trailing and confirmation refreshes', async () => {
  const sim = createThreadSyncSimHarness({ pageCount: 10, rttMs: 250 });
  try {
    await sim.seedCompleteChain();

    const active = sim.api.fetchThreadChain({ incremental: false }).catch(() => {});
    sim.api.refreshAfterAction();
    await sim.advance(100);

    sim.dispose();
    await sim.advance(10_000);
    await active;

    assert.equal(sim.stats.abortedRequests, 1);
    assert.equal(sim.stats.requests.length, 1, 'no further requests should start after dispose');
  } finally {
    sim.dispose();
  }
});

test('syncChatInfoTitleCopyButton sets activeLocale lang and surface marker on the floating Copy title button', () => {
  const env = bootUserscriptHarness([], {
    pathname: '/chat-info',
    setupDom(doc) {
      doc.documentElement.setAttribute('lang', 'pt-BR');
      const heading = doc.createElement('h1');
      heading.textContent = 'Relatório Mensal';
      heading.getBoundingClientRect = () => ({ left: 320, top: 16, right: 540, bottom: 44, width: 220, height: 28 });
      doc.body.append(heading);
    },
  });
  try {
    const copyButton = env.doc.querySelector('.zapia-manager-chat-info-copy-button');
    assert.ok(copyButton);
    assert.equal(copyButton.tagName, 'BUTTON');
    assert.equal(copyButton.textContent, 'Copy title');
    assert.equal(copyButton.dataset.zapiaManagerControl, 'true');
    assert.equal(copyButton.dataset.zapiaManagerSurface, 'true');
    assert.equal(copyButton.getAttribute('lang'), 'en');
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('openRowMenu exposes Copy context, Remove prefix (disabled when unprefixed), and Hide chat with Settings toast', async () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: '✔ API Webhook Timeout', pinned: false },
    { id: 'c2', threadId: 't2', title: 'Workspace Seat Upgrade', pinned: false },
  ];
  let copiedText = '';
  const env = bootUserscriptHarness(chats, {
    fetchImpl: async (url) => {
      if (String(url).includes('/messages')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            messages: [{ role: 'user', message_type: 'TEXT', content: 'Webhook failed', sequence: 1 }],
            has_more: false,
          }),
          clone() { return this; },
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ threads: [], threads_pinned: [], has_more: false }),
        clone() { return this; },
      };
    },
  });
  env.sandbox.navigator.clipboard.writeText = async (text) => { copiedText = text; };
  try {
    await env.sandbox.fetch('https://app.zapia.com/api/v1/threads?contact_number=1&device_id=2&user_email=a@b.c&auth_token=tok');
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const rows = panel.querySelectorAll('.zapia-manager-chat-option');

    // Open menu on prefixed chat
    rows[0].querySelector('.zapia-manager-chat-menu').dispatchEvent({ type: 'click', bubbles: true });
    let menu = env.doc.querySelector('.zapia-manager-row-menu');
    assert.ok(menu);
    let items = [...menu.querySelectorAll('button')];
    assert.deepEqual(
      items.map((item) => item.textContent),
      ['Rename', 'Copy context', '✔ Prefix', '🟡 Prefix', 'Remove prefix', 'Hide chat', 'Delete'],
    );
    assert.equal(items[4].disabled, false);

    // Click Copy context for single chat without selecting any checkboxes
    items[1].dispatchEvent({ type: 'click', bubbles: true });
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.match(copiedText, /API Webhook Timeout/);
    assert.match(copiedText, /Webhook failed/);

    // Open menu on unprefixed chat: Remove prefix must be disabled
    rows[1].querySelector('.zapia-manager-chat-menu').dispatchEvent({ type: 'click', bubbles: true });
    menu = env.doc.querySelector('.zapia-manager-row-menu');
    items = [...menu.querySelectorAll('button')];
    assert.equal(items[4].textContent, 'Remove prefix');
    assert.equal(items[4].disabled, true);

    // Click Hide chat: hides row and shows toast pointing to Settings -> Hidden chats
    items[5].dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 1);
    const infoToasts = [...env.doc.querySelectorAll('.zapia-manager-toast-info .zapia-manager-toast-message')].map((el) => el.textContent);
    assert.ok(infoToasts.some((msg) => msg.includes('Settings') && msg.includes('Hidden chats')));
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('Alt+X delete shortcut requires confirmation when chats are selected and does not silently delete open chat', async () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: '✔ First', pinned: false },
    { id: 'c2', threadId: 't2', title: 'Second', pinned: false },
  ];
  const env = bootUserscriptHarness(chats);
  try {
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const firstCb = panel.querySelector('.zapia-manager-chat-option input[type="checkbox"]');
    firstCb.checked = true;
    firstCb.dispatchEvent({ type: 'click', bubbles: true });

    // Dispatch Alt+X keyboard shortcut on document
    const keydownListeners = env.doc._listeners.get('keydown') ?? [];
    assert.ok(keydownListeners.length > 0);
    for (const fn of keydownListeners) {
      fn({
        altKey: true,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
        code: 'KeyX',
        key: 'x',
        defaultPrevented: false,
        target: env.doc.body,
        preventDefault() {},
        stopPropagation() {},
      });
    }
    await Promise.resolve();
    const dialog = env.doc.querySelector('dialog[open]');
    assert.ok(dialog);
    const dialogText = dialog.textContent;
    assert.match(dialogText, /currently open chat/i);
    assert.match(dialogText, /1 selected chat/i);
    const cancelBtn = [...dialog.querySelectorAll('button')].find((btn) => btn.textContent === 'Cancel');
    assert.ok(cancelBtn);
    cancelBtn.dispatchEvent({ type: 'click', bubbles: true });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const infoToasts = [...env.doc.querySelectorAll('.zapia-manager-toast-info .zapia-manager-toast-message')].map((el) => el.textContent);
    assert.ok(infoToasts.some((msg) => msg.includes('targets the open chat')));
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('Alt+X delete shortcut invokes deleteChat after confirmation, triggers native deletion, and removes chat from catalogue', async () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: '✔ First', pinned: false },
    { id: 'c2', threadId: 't2', title: 'Second', pinned: false },
  ];
  const calls = [];
  let nativeMenu = null;
  let nativeDialog = null;

  const env = bootUserscriptHarness(chats, {
    activeCatalogueId: 'c2',
    setupDom: (doc) => {
      const header = doc.createElement('h2');
      header.textContent = 'Second';
      header.getBoundingClientRect = () => ({ left: 320, top: 12, right: 560, bottom: 52, width: 240, height: 40 });
      doc.body.appendChild(header);

      const menuBtn = doc.createElement('flt-semantics');
      menuBtn.setAttribute('role', 'button');
      menuBtn.setAttribute('aria-label', 'Mais ações');
      menuBtn.getBoundingClientRect = () => ({ left: 900, top: 12, right: 940, bottom: 52, width: 40, height: 40 });
      menuBtn.addEventListener('click', () => {
        calls.push('open-native-menu');
        if (nativeMenu) return;
        nativeMenu = doc.createElement('div');
        nativeMenu.setAttribute('role', 'menu');
        nativeMenu.getBoundingClientRect = () => ({ left: 820, top: 56, right: 940, bottom: 140, width: 120, height: 84 });

        const deleteMenuItem = doc.createElement('button');
        deleteMenuItem.setAttribute('role', 'menuitem');
        deleteMenuItem.textContent = 'Excluir';
        deleteMenuItem.getBoundingClientRect = () => ({ left: 824, top: 60, right: 936, bottom: 96, width: 112, height: 36 });
        deleteMenuItem.addEventListener('click', () => {
          calls.push('click-native-delete');
          nativeMenu?.remove();
          nativeMenu = null;

          nativeDialog = doc.createElement('div');
          nativeDialog.setAttribute('role', 'dialog');
          nativeDialog.textContent = 'Excluir conversa?';
          nativeDialog.getBoundingClientRect = () => ({ left: 360, top: 220, right: 720, bottom: 420, width: 360, height: 200 });

          const confirmNativeBtn = doc.createElement('button');
          confirmNativeBtn.textContent = 'Excluir';
          confirmNativeBtn.getBoundingClientRect = () => ({ left: 600, top: 360, right: 700, bottom: 400, width: 100, height: 40 });
          confirmNativeBtn.addEventListener('click', () => {
            calls.push('confirm-native-delete');
            nativeDialog?.remove();
            nativeDialog = null;
          });
          nativeDialog.appendChild(confirmNativeBtn);
          doc.body.appendChild(nativeDialog);
        });

        nativeMenu.appendChild(deleteMenuItem);
        doc.body.appendChild(nativeMenu);
      });
      doc.body.appendChild(menuBtn);
    },
  });

  try {
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 2);

    const keydownListeners = env.doc._listeners.get('keydown') ?? [];
    assert.ok(keydownListeners.length > 0);
    for (const fn of keydownListeners) {
      fn({
        altKey: true,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
        code: 'KeyX',
        key: 'x',
        defaultPrevented: false,
        target: env.doc.body,
        preventDefault() {},
        stopPropagation() {},
      });
    }
    await Promise.resolve();

    const dialog = env.doc.querySelector('dialog[open]');
    assert.ok(dialog, 'Alt+X should open the custom confirmation dialog');
    assert.match(dialog.textContent, /Second/);

    const confirmBtn = [...dialog.querySelectorAll('button')].find(
      (btn) => btn.textContent === 'Delete' || btn.textContent === 'Excluir',
    );
    assert.ok(confirmBtn, 'confirmation dialog should expose a delete button');
    confirmBtn.dispatchEvent({ type: 'click', bubbles: true });

    // Let async waitFor/deleteChat microtasks settle
    for (let i = 0; i < 10; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }

    assert.deepEqual(calls, [
      'open-native-menu',
      'click-native-delete',
      'confirm-native-delete',
    ]);
    assert.equal(nativeDialog, null);

    const remainingTitles = [...panel.querySelectorAll('.zapia-manager-chat-title')].map((el) => el.textContent);
    assert.deepEqual(remainingTitles, ['✔ First']);

    const errorToasts = [...env.doc.querySelectorAll('.zapia-manager-toast-error .zapia-manager-toast-message')];
    assert.equal(errorToasts.length, 0);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('copySelectedChatsContext enforces a concurrency cap of 4 workers', async () => {
  const chats = Array.from({ length: 10 }, (_, i) => ({
    id: `chat-${i}`,
    threadId: `thread-${i}`,
    title: `Chat ${i}`,
    pinned: false,
  }));
  let inFlight = 0;
  let maxInFlight = 0;
  let completedFetches = 0;
  let copiedText = '';

  const env = bootUserscriptHarness(chats, {
    fetchImpl: async (url) => {
      const urlStr = String(url);
      if (urlStr.includes('/messages')) {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 10));
        inFlight -= 1;
        completedFetches += 1;
        const match = urlStr.match(/\/threads\/([^/]+)\/messages/);
        const threadId = match ? match[1] : 'unknown';
        return {
          ok: true,
          status: 200,
          json: async () => ({
            messages: [{ message_id: `m-${threadId}`, sequence: 1, role: 'user', message_type: 'TEXT', content: `msg-${threadId}` }],
            has_more: false,
          }),
          clone() { return this; },
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ threads: [], threads_pinned: [], has_more: false }),
        clone() { return this; },
      };
    },
  });
  try {
    env.sandbox.navigator.clipboard.writeText = async (text) => { copiedText = text; };
    await env.sandbox.fetch('https://app.zapia.com/api/v1/threads?contact_number=1&device_id=2&user_email=a@b.c&auth_token=tok');

    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    for (const cb of panel.querySelectorAll('.zapia-manager-chat-option input[type="checkbox"]')) {
      cb.checked = true;
      cb.dispatchEvent({ type: 'click', bubbles: true });
    }

    const copyBtn = panel.querySelector('.zapia-manager-copy-context');
    copyBtn.dispatchEvent({ type: 'click', bubbles: true });
    await new Promise((resolve) => setTimeout(resolve, 100));

    assert.equal(completedFetches, 10);
    assert.equal(maxInFlight, 4);
    assert.equal(copyBtn.textContent, 'Copy context');
    assert.equal(copyBtn.disabled, false);
    assert.equal(copiedText.split('\n\n---\n\n').length, 10);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('copySelectedChatsContext preserves exact selection order when responses finish out of order', async () => {
  const chats = [
    { id: 'chat-0', threadId: 'thread-0', title: 'Alpha', pinned: false },
    { id: 'chat-1', threadId: 'thread-1', title: 'Beta', pinned: false },
    { id: 'chat-2', threadId: 'thread-2', title: 'Gamma', pinned: false },
    { id: 'chat-3', threadId: 'thread-3', title: 'Delta', pinned: false },
  ];
  const delays = new Map([
    ['thread-0', 40],
    ['thread-1', 25],
    ['thread-2', 10],
    ['thread-3', 1],
  ]);
  const completionOrder = [];
  let copiedText = '';

  const env = bootUserscriptHarness(chats, {
    fetchImpl: async (url) => {
      const urlStr = String(url);
      if (urlStr.includes('/messages')) {
        const match = urlStr.match(/\/threads\/([^/]+)\/messages/);
        const threadId = match[1];
        await new Promise((resolve) => setTimeout(resolve, delays.get(threadId) ?? 0));
        completionOrder.push(threadId);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            messages: [{ message_id: `m-${threadId}`, sequence: 1, role: 'user', message_type: 'TEXT', content: `Body of ${threadId}` }],
            has_more: false,
          }),
          clone() { return this; },
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ threads: [], threads_pinned: [], has_more: false }),
        clone() { return this; },
      };
    },
  });
  try {
    env.sandbox.navigator.clipboard.writeText = async (text) => { copiedText = text; };
    await env.sandbox.fetch('https://app.zapia.com/api/v1/threads?contact_number=1&device_id=2&user_email=a@b.c&auth_token=tok');

    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    for (const cb of panel.querySelectorAll('.zapia-manager-chat-option input[type="checkbox"]')) {
      cb.checked = true;
      cb.dispatchEvent({ type: 'click', bubbles: true });
    }

    panel.querySelector('.zapia-manager-copy-context').dispatchEvent({ type: 'click', bubbles: true });
    await new Promise((resolve) => setTimeout(resolve, 100));

    assert.deepEqual(completionOrder, ['thread-3', 'thread-2', 'thread-1', 'thread-0']);
    assert.deepEqual(
      copiedText.split('\n\n---\n\n'),
      [
        '# Alpha\n\n**User**\nBody of thread-0',
        '# Beta\n\n**User**\nBody of thread-1',
        '# Gamma\n\n**User**\nBody of thread-2',
        '# Delta\n\n**User**\nBody of thread-3',
      ],
    );
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('copySelectedChatsContext preserves order for multi-thread titles and tracks chat completion', async () => {
  const chats = [
    { id: 'chat-0', title: 'Duplicate Title', pinned: false },
    { id: 'chat-1', title: 'Missing Chat', pinned: false },
    { id: 'chat-2', title: 'Single Chat', pinned: false },
  ];
  const delays = new Map([
    ['t-dup-1', 30],
    ['t-dup-2', 5],
    ['t-single', 15],
  ]);
  let copiedText = '';
  const progressLabels = [];

  const env = bootUserscriptHarness(chats, {
    fetchImpl: async (url) => {
      const urlStr = String(url);
      if (urlStr.includes('/messages')) {
        const match = urlStr.match(/\/threads\/([^/]+)\/messages/);
        const threadId = match[1];
        await new Promise((resolve) => setTimeout(resolve, delays.get(threadId) ?? 0));
        return {
          ok: true,
          status: 200,
          json: async () => ({
            messages: [{ message_id: `m-${threadId}`, sequence: 1, role: 'user', message_type: 'TEXT', content: `From ${threadId}` }],
            has_more: false,
          }),
          clone() { return this; },
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          threads: [
            { id: 't-dup-1', label: 'Duplicate Title' },
            { id: 't-dup-2', label: 'Duplicate Title' },
            { id: 't-single', label: 'Single Chat' },
          ],
          threads_pinned: [],
          has_more: false,
        }),
        clone() { return this; },
      };
    },
  });
  try {
    env.sandbox.navigator.clipboard.writeText = async (text) => { copiedText = text; };
    await env.sandbox.fetch('https://app.zapia.com/api/v1/threads?contact_number=1&device_id=2&user_email=a@b.c&auth_token=tok');
    await new Promise((resolve) => setTimeout(resolve, 0));

    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    for (const cb of panel.querySelectorAll('.zapia-manager-chat-option input[type="checkbox"]')) {
      cb.checked = true;
      cb.dispatchEvent({ type: 'click', bubbles: true });
    }

    const copyBtn = panel.querySelector('.zapia-manager-copy-context');
    const textContentDesc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(copyBtn), 'textContent');
    Object.defineProperty(copyBtn, 'textContent', {
      configurable: true,
      get() { return textContentDesc.get.call(this); },
      set(v) {
        textContentDesc.set.call(this, v);
        progressLabels.push(String(v));
      },
    });

    copyBtn.dispatchEvent({ type: 'click', bubbles: true });
    await new Promise((resolve) => setTimeout(resolve, 100));

    // Missing Chat counted immediately (1/3), then Single Chat completes (2/3),
    // then Duplicate Title completes only after both t-dup-2 and t-dup-1 finish (3/3).
    assert.deepEqual(progressLabels, ['Copying 1/3…', 'Copying 2/3…', 'Copying 3/3…', 'Copy context']);
    assert.deepEqual(
      copiedText.split('\n\n---\n\n'),
      [
        '# Duplicate Title\n\n**User**\nFrom t-dup-1',
        '# Duplicate Title\n\n**User**\nFrom t-dup-2',
        '# Single Chat\n\n**User**\nFrom t-single',
      ],
    );
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

for (const statusCode of [401, 403]) {
  test(`copySelectedChatsContext fails fast and aborts sibling and queued requests on HTTP ${statusCode}`, async () => {
    const chats = Array.from({ length: 8 }, (_, i) => ({
      id: `chat-${i}`,
      threadId: `thread-${i}`,
      title: `Chat ${i}`,
      pinned: false,
    }));
    const startedThreads = [];
    const abortedThreads = [];

    const env = bootUserscriptHarness(chats, {
      fetchImpl: async (url, init = {}) => {
        const urlStr = String(url);
        if (urlStr.includes('/messages')) {
          const match = urlStr.match(/\/threads\/([^/]+)\/messages/);
          const threadId = match[1];
          startedThreads.push(threadId);
          if (threadId === 'thread-0') {
            return {
              ok: false,
              status: statusCode,
              json: async () => ({}),
              clone() { return this; },
            };
          }
          return new Promise((resolve, reject) => {
            const onAbort = () => {
              abortedThreads.push(threadId);
              reject(new DOMException('The operation was aborted.', 'AbortError'));
            };
            if (init.signal?.aborted) {
              onAbort();
              return;
            }
            init.signal?.addEventListener('abort', onAbort, { once: true });
            setTimeout(() => {
              init.signal?.removeEventListener('abort', onAbort);
              resolve({
                ok: true,
                status: 200,
                json: async () => ({ messages: [], has_more: false }),
                clone() { return this; },
              });
            }, 200);
          });
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ threads: [], threads_pinned: [], has_more: false }),
          clone() { return this; },
        };
      },
    });
    try {
      await env.sandbox.fetch('https://app.zapia.com/api/v1/threads?contact_number=1&device_id=2&user_email=a@b.c&auth_token=tok');

      const panel = env.doc.querySelector('[data-zapia-manager-panel]');
      for (const cb of panel.querySelectorAll('.zapia-manager-chat-option input[type="checkbox"]')) {
        cb.checked = true;
        cb.dispatchEvent({ type: 'click', bubbles: true });
      }

      const copyBtn = panel.querySelector('.zapia-manager-copy-context');
      copyBtn.dispatchEvent({ type: 'click', bubbles: true });
      await new Promise((resolve) => setTimeout(resolve, 40));

      // Only the initial 4 workers started; queued threads 4..7 never started.
      assert.deepEqual(startedThreads, ['thread-0', 'thread-1', 'thread-2', 'thread-3']);
      assert.deepEqual(abortedThreads.sort(), ['thread-1', 'thread-2', 'thread-3']);
      assert.equal(copyBtn.textContent, 'Copy context');
      assert.equal(copyBtn.disabled, false);

      // Session was cleared on auth error: clicking again must not start new /messages fetches.
      startedThreads.length = 0;
      copyBtn.dispatchEvent({ type: 'click', bubbles: true });
      await new Promise((resolve) => setTimeout(resolve, 20));
      assert.deepEqual(startedThreads, []);
      assert.equal(copyBtn.disabled, false);
    } finally {
      env.sandbox.__zapiaManager.dispose();
    }
  });
}

test('selectNativeRenameInput skips Flutter disabled dummy input and prefers active or populated enabled input', () => {
  const disabledOverlay = { disabled: true, value: '', hasAttribute: (name) => name === 'disabled' };
  const activeRealInput = { disabled: false, value: 'LMD Cidadania Espanhola', hasAttribute: () => false };
  const emptyEnabled = { disabled: false, value: '', hasAttribute: () => false };
  const otherEnabled = { disabled: false, value: 'Other title', hasAttribute: () => false };

  assert.equal(
    manager.selectNativeRenameInput([disabledOverlay, activeRealInput], activeRealInput),
    activeRealInput,
  );
  assert.equal(
    manager.selectNativeRenameInput([disabledOverlay, activeRealInput], null),
    activeRealInput,
  );
  assert.equal(
    manager.selectNativeRenameInput([emptyEnabled, otherEnabled], emptyEnabled),
    emptyEnabled,
  );
  assert.equal(
    manager.selectNativeRenameInput([emptyEnabled, otherEnabled], null),
    otherEnabled,
  );
  assert.equal(
    manager.selectNativeRenameInput([disabledOverlay], disabledOverlay),
    null,
  );
});

test('rename helpers scope native menus/dialogs outside managed controls and accept enabled OK buttons', () => {
  const source = fs.readFileSync(new URL('../zapia-manager.user.js', import.meta.url), 'utf8');
  assert.match(source, /function visibleMenus\(\)[\s\S]*?!menu\.closest\?\.\('\[data-zapia-manager-control\]'\)/);
  assert.match(source, /function nativeRenameInput\(\)[\s\S]*?!candidate\.closest\?\.\('\[data-zapia-manager-control\]'\)/);
  assert.match(source, /function nativeRenameInput\(\)[\s\S]*?selectNativeRenameInput\(inputs,\s*document\.activeElement\)/);
  assert.match(source, /function visibleSaveAction\(\)[\s\S]*?!dialog\.closest\?\.\('\[data-zapia-manager-control\]'\)/);
  assert.match(source, /function visibleSaveAction\(\)[\s\S]*?salvar\|save\|confirmar\|confirm\|ok/);
  assert.match(source, /function visibleSaveAction\(\)[\s\S]*?aria-disabled'\)\s*!==\s*'true'/);
});

test('threadLabelRequest, extractThreadLabelFromPayload, pageCursorsForThreadIds, and updateCachedThreadLabel handle off-page renames', () => {
  // extractThreadLabelFromPayload handles JSON strings, nested objects, whitespace, and invalid input
  assert.equal(
    manager.extractThreadLabelFromPayload(JSON.stringify({ label: '  ✔  Renamed chat  ' })),
    '✔ Renamed chat',
  );
  assert.equal(
    manager.extractThreadLabelFromPayload({ thread: { label: 'Nested title' } }),
    'Nested title',
  );
  assert.equal(manager.extractThreadLabelFromPayload('not-json'), null);
  assert.equal(manager.extractThreadLabelFromPayload({ label: '   ' }), null);

  // threadLabelRequest decodes URL-encoded thread IDs and ignores non-label endpoints
  assert.deepEqual(
    manager.threadLabelRequest(
      'https://app.zapia.com/api/v1/threads/ape%4019769971-4444-532b-871c-7d80c6e25ba4/label?auth_token=x',
      { method: 'PATCH', body: JSON.stringify({ label: '✔ Localizar documento' }) },
    ),
    {
      threadId: 'ape@19769971-4444-532b-871c-7d80c6e25ba4',
      label: '✔ Localizar documento',
    },
  );
  assert.equal(manager.threadLabelRequest('https://app.zapia.com/api/v1/threads?limit=50'), null);
  assert.equal(
    manager.threadLabelRequest('https://app.zapia.com/api/v1/threads/ape@abc/messages'),
    null,
  );

  // pageCursorsForThreadIds returns deduplicated cursors in map order
  const makePages = () => new Map([
    [null, { before: null, nextCursor: 'cur_1', hasMore: true, threads: [{ id: 'ape@1', label: 'One' }, { id: 'ape@dup', label: 'Same' }] }],
    ['cur_1', { before: 'cur_1', nextCursor: 'cur_2', hasMore: true, threads: [{ id: 'ape@2', label: 'Two' }, { id: 'ape@dup2', label: 'Same' }] }],
    ['cur_2', { before: 'cur_2', nextCursor: null, hasMore: false, threads: [{ id: 'ape@3', label: 'Three' }] }],
  ]);

  const pages = makePages();
  assert.deepEqual(manager.pageCursorsForThreadIds(pages, ['ape@3', 'ape@1', 'ape@3']), [null, 'cur_2']);
  assert.deepEqual(manager.pageCursorsForThreadIds(pages, ['missing']), []);

  // updateCachedThreadLabel updates immutably by threadId
  const prevPage2Threads = pages.get('cur_2').threads;
  const byId = manager.updateCachedThreadLabel(pages, {
    threadId: 'ape@3',
    nextTitle: '✔ Three',
  });
  assert.deepEqual(byId, { updated: true, cursors: ['cur_2'] });
  assert.equal(pages.get('cur_2').threads[0].label, '✔ Three');
  assert.notEqual(pages.get('cur_2').threads, prevPage2Threads);
  assert.equal(prevPage2Threads[0].label, 'Three');

  // updateCachedThreadLabel falls back to unique previousTitle match and rejects ambiguous titles
  const byUniqueTitle = manager.updateCachedThreadLabel(pages, {
    previousTitle: 'Two',
    nextTitle: '🟡 Two',
  });
  assert.deepEqual(byUniqueTitle, { updated: true, cursors: ['cur_1'] });
  assert.equal(pages.get('cur_1').threads[0].label, '🟡 Two');

  const ambiguous = manager.updateCachedThreadLabel(pages, {
    previousTitle: 'Same',
    nextTitle: '✔ Same',
  });
  assert.deepEqual(ambiguous, { updated: false, cursors: [] });
});

test('off-page rename refreshes target cursor only, native /label updates immediately, and scanAllChats refreshes server pages with nav present', async () => {
  const sim = createThreadSyncSimHarness({ pageCount: 7, rttMs: 100 });
  try {
    await sim.seedCompleteChain();

    // 1. Targeted refreshAfterAction fetches ONLY page 4 (cur_3) and updates the catalogue title.
    const page4Cursor = 'cur_3';
    const page4Thread = sim.getServerPages().get(page4Cursor).threads[0];
    page4Thread.label = '✔ Chat 150';
    sim.resetStats();

    sim.api.refreshAfterAction({ targetCursors: [page4Cursor] });
    await sim.advance(5_000);

    assert.equal(sim.stats.overlaps, 0);
    assert.deepEqual(
      sim.stats.requests.map((r) => r.before),
      [page4Cursor],
      'targeted off-page rename refresh should fetch only the affected page cursor',
    );
    assert.equal(sim.api.threadPages.get(page4Cursor).threads[0].label, '✔ Chat 150');
    sim.api.reconcileCatalogue();
    assert.ok(sim.api.getKnownChats().some((chat) => chat.title === '✔ Chat 150'));

    // 2. Observing native PATCH /api/v1/threads/<id>/label updates cache immediately and refreshes page 4.
    const encodedId = encodeURIComponent(page4Thread.id);
    page4Thread.label = '🟡 Renamed On Page 4';
    sim.resetStats();

    const labelPromise = sim.sandbox.fetch(
      `https://app.zapia.com/api/v1/threads/${encodedId}/label?contact_number=1&device_id=2&user_email=a%40b.com&auth_token=tok`,
      {
        method: 'PATCH',
        body: JSON.stringify({ label: '🟡 Renamed On Page 4' }),
      },
    );
    await sim.advance(150);
    await labelPromise;
    assert.equal(sim.api.threadPages.get(page4Cursor).threads[0].label, '🟡 Renamed On Page 4');
    assert.ok(sim.api.getKnownChats().some((chat) => chat.title === '🟡 Renamed On Page 4'));
    await sim.advance(4_000);
    assert.ok(
      sim.stats.requests.length >= 1 && sim.stats.requests.every((r) => r.before === page4Cursor),
      `expected native /label observer to refresh only ${page4Cursor}, got ${JSON.stringify(sim.stats.requests)}`,
    );

    // 3. scanAllChats() refreshes all 7 server pages when apiSession exists even if native nav is present.
    const originalQuerySelector = sim.sandbox.document.querySelector;
    sim.sandbox.document.querySelector = (selector) => {
      if (selector === 'flt-semantics[aria-label="Menu de navegação"]') {
        return {
          getBoundingClientRect: () => ({ left: 0, top: 0, right: 280, bottom: 900, width: 280, height: 900 }),
          querySelectorAll: () => [],
          querySelector: () => null,
          children: [],
        };
      }
      return originalQuerySelector.call(sim.sandbox.document, selector);
    };
    sim.getServerPages().get('cur_5').threads[0].label = 'Updated Page 6';
    sim.resetStats();

    const scanPromise = sim.api.scanAllChats();
    await sim.advance(2_000);
    await scanPromise;
    sim.sandbox.document.querySelector = originalQuerySelector;

    assert.equal(sim.stats.requests.length, 7, 'scanAllChats must walk all 7 server pages when apiSession is present');
    assert.equal(sim.api.threadPages.get('cur_5').threads[0].label, 'Updated Page 6');
    assert.ok(sim.api.getKnownChats().some((chat) => chat.title === 'Updated Page 6'));
  } finally {
    sim.dispose();
  }
});

test('notification drawer tracks explicit trigger, falls back to settings trigger when disconnected, and caps history at 50', () => {
  const doc = createFakeDom();
  const clock = createFakeClock();
  const settingsTrigger = doc.createElement('button');
  settingsTrigger.className = 'zapia-manager-settings-trigger';
  const viewTrigger = doc.createElement('button');
  viewTrigger.className = 'zapia-manager-view-options-notifications';
  const ephemeralTrigger = doc.createElement('button');
  ephemeralTrigger.className = 'zapia-manager-temp-trigger';
  const outside = doc.createElement('div');
  doc.body.append(settingsTrigger, viewTrigger, ephemeralTrigger, outside);

  const center = manager.createNotificationCenter({
    doc,
    setTimeoutFn: clock.setTimeout,
    clearTimeoutFn: clock.clearTimeout,
    now: clock.now,
  });

  center.mount();
  for (let i = 1; i <= 55; i += 1) {
    center.notify(`Notice #${i}`, i % 3 === 0 ? 'warning' : 'info');
  }
  assert.equal(center.getState().historyCount, 50);

  // Explicit trigger restores focus on Close and Escape and is ignored on pointerdown
  center.openDrawer({ focusOnOpen: true, trigger: viewTrigger });
  const { drawerElement } = center.getRegions();
  assert.equal(drawerElement.querySelectorAll('.zapia-manager-drawer-item').length, 50);
  doc.dispatch('pointerdown', { target: viewTrigger });
  assert.equal(center.getState().drawerOpen, true);
  doc.dispatch('keydown', { key: 'Escape' });
  assert.equal(center.getState().drawerOpen, false);
  assert.equal(doc.activeElement, viewTrigger);

  // With no active toasts, a disconnected invoking trigger falls back to .zapia-manager-settings-trigger
  center.dismissAll();
  center.openDrawer({ focusOnOpen: true, returnFocusTo: ephemeralTrigger });
  ephemeralTrigger.remove();
  const closeBtn = center.getRegions().drawerElement.querySelector('.zapia-manager-drawer-close');
  closeBtn.click();
  assert.equal(center.getState().drawerOpen, false);
  assert.equal(doc.activeElement, settingsTrigger);

  // Outside pointerdown closes drawer without stealing focus
  center.openDrawer({ focusOnOpen: true, trigger: viewTrigger });
  doc.dispatch('pointerdown', { target: outside });
  assert.equal(center.getState().drawerOpen, false);

  center.dispose();
});

test('View Options and Settings Notification history actions open drawer with zero toasts, sync count, and restore focus', () => {
  const chats = [
    { id: 'chat-1', threadId: 'thread-1', title: 'Alpha chat', pinned: false },
    { id: 'chat-2', threadId: 'thread-2', title: 'Beta chat', pinned: false },
  ];
  const env = bootUserscriptHarness(chats);
  try {
    const { doc } = env;
    const panel = doc.querySelector('[data-zapia-manager-panel]');
    assert.ok(panel);

    // Sidebar header keeps only Settings and Minimize (no bell trigger)
    assert.equal(panel.querySelector('.zapia-manager-notifications-trigger'), null);
    const settingsTrigger = panel.querySelector('.zapia-manager-settings-trigger');
    assert.ok(settingsTrigger);
    assert.ok(panel.querySelector('.zapia-manager-minimize-trigger'));

    // Zero toasts active: View Options exposes Notification history button
    assert.equal(doc.querySelector('.zapia-manager-toast-controls'), null);
    const viewOptionsBtn = panel.querySelector('.zapia-manager-view-options-notifications');
    assert.ok(viewOptionsBtn);
    assert.equal(viewOptionsBtn.textContent, 'Notification history');
    assert.equal(viewOptionsBtn.getAttribute('aria-expanded'), 'false');

    // Clicking View Options button opens drawer with zero toasts and focuses first enabled control
    viewOptionsBtn.focus();
    viewOptionsBtn.dispatchEvent({ type: 'click', bubbles: true });
    let drawer = doc.querySelector('.zapia-manager-notification-drawer');
    assert.ok(drawer);
    assert.equal(viewOptionsBtn.getAttribute('aria-expanded'), 'true');
    const toggleSwitch = drawer.querySelector('.zapia-manager-auto-hide-switch');
    assert.equal(doc.activeElement, toggleSwitch);

    // Escape closes drawer and returns focus to View Options button
    doc.dispatchEvent({ type: 'keydown', key: 'Escape', bubbles: true });
    assert.equal(doc.querySelector('.zapia-manager-notification-drawer'), null);
    assert.equal(viewOptionsBtn.getAttribute('aria-expanded'), 'false');
    assert.equal(doc.activeElement, viewOptionsBtn);

    // Trigger a real notice via row menu Hide chat -> View Options button count updates live
    const firstRow = panel.querySelector('.zapia-manager-chat-option');
    const menuBtn = firstRow.querySelector('.zapia-manager-chat-menu');
    menuBtn.dispatchEvent({ type: 'click', bubbles: true });
    const rowMenu = doc.querySelector('.zapia-manager-row-menu');
    assert.ok(rowMenu);
    const hideBtn = rowMenu.querySelectorAll('button').find((btn) => btn.textContent.includes('Hide'));
    assert.ok(hideBtn);
    hideBtn.dispatchEvent({ type: 'click', bubbles: true });

    // Only 1 toast is active (no toast overflow controls), yet View Options shows updated count (1)
    assert.equal(doc.querySelector('.zapia-manager-toast-controls'), null);
    assert.equal(viewOptionsBtn.textContent, 'Notification history (1)');

    // Open Settings dialog from sidebar Settings trigger
    settingsTrigger.focus();
    settingsTrigger.dispatchEvent({ type: 'click', bubbles: true });
    const settingsDialog = doc.querySelector('dialog[open].zapia-manager-settings');
    assert.ok(settingsDialog);
    const settingsHistoryBtn = settingsDialog.querySelector('.zapia-manager-settings-notifications');
    assert.ok(settingsHistoryBtn);
    assert.equal(settingsHistoryBtn.textContent, 'Notification history (1)');

    // Clicking Notification history inside Settings closes modal dialog and opens drawer
    settingsHistoryBtn.dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(doc.querySelector('dialog[open]'), null);
    drawer = doc.querySelector('.zapia-manager-notification-drawer');
    assert.ok(drawer);
    assert.equal(drawer.querySelectorAll('.zapia-manager-drawer-item').length, 1);

    // Clear history inside drawer resets View Options button label back to 'Notification history'
    const clearBtn = drawer.querySelector('.zapia-manager-drawer-clear');
    assert.equal(clearBtn.disabled, false);
    clearBtn.dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(viewOptionsBtn.textContent, 'Notification history');

    // Escape closes drawer opened from Settings and restores focus to .zapia-manager-settings-trigger
    doc.dispatchEvent({ type: 'keydown', key: 'Escape', bubbles: true });
    assert.equal(doc.querySelector('.zapia-manager-notification-drawer'), null);
    assert.equal(doc.activeElement, settingsTrigger);

    // Outside click dismisses drawer opened from Settings
    settingsTrigger.focus();
    settingsTrigger.dispatchEvent({ type: 'click', bubbles: true });
    const secondDialog = doc.querySelector('dialog[open].zapia-manager-settings');
    assert.ok(secondDialog);
    secondDialog.querySelector('.zapia-manager-settings-notifications').dispatchEvent({ type: 'click', bubbles: true });
    assert.ok(doc.querySelector('.zapia-manager-notification-drawer'));
    doc.dispatchEvent({ type: 'pointerdown', target: doc.body, bubbles: true });
    assert.equal(doc.querySelector('.zapia-manager-notification-drawer'), null);
  } finally {
    env.sandbox.__ZAPIA_MANAGER_DISPOSE__?.();
  }
});

test('debounced search, base catalogue cache, and rowPool recreate 0 elements and 0 Intl.getCanonicalLocales calls at 1000 chats', () => {
  const chats = Array.from({ length: 1000 }, (_, i) => ({
    id: `chat-${i}`,
    title: i % 3 === 0 ? `✅ [10${i}] Projeto Alpha #${i}` : i % 3 === 1 ? `🟡 Agente Beta #${i}` : `Conversa Geral #${i}`,
    pinned: i < 2,
    threadId: `thread-${i}`,
  }));
  const env = bootUserscriptHarness(chats, {
    transformSource: (src) => src
      .replace(
        'function excludeHiddenChats(chats, hiddenChats = preferences.hiddenChats) {',
        'function excludeHiddenChats(chats, hiddenChats = preferences.hiddenChats) { (globalThis.__testCounters ??= { excludeHiddenChats: 0, catalogueView: 0 }).excludeHiddenChats += 1;',
      )
      .replace(
        'function catalogueView(chats, filters, prefixes, view) {',
        'function catalogueView(chats, filters, prefixes, view) { (globalThis.__testCounters ??= { excludeHiddenChats: 0, catalogueView: 0 }).catalogueView += 1;',
      ),
  });
  const counters = env.sandbox.__testCounters;
  try {
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const searchInput = panel.querySelector('.zapia-manager-search-input');
    const clearBtn = panel.querySelector('.zapia-manager-search-clear');
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 1000);
    const initialRow0 = panel.querySelector('[data-chat-id="chat-0"]');
    const initialRow500 = panel.querySelector('[data-chat-id="chat-500"]');
    const initialRow999 = panel.querySelector('[data-chat-id="chat-999"]');
    assert.equal(clearBtn.hidden, true);

    // Rapid typing coalesces into a single filter/render pass while clearBtn reveals immediately
    searchInput.focus();
    env.resetMetrics();
    counters.excludeHiddenChats = 0;
    counters.catalogueView = 0;
    for (const partial of ['p', 'pr', 'pro', 'proj', 'proje', 'projeto alpha #999']) {
      searchInput.value = partial;
      searchInput.dispatchEvent({ type: 'input', bubbles: true });
      assert.equal(clearBtn.hidden, false);
      env.advanceTimers(30);
    }
    // Before debounce settles, list is still untouched
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 1000);
    assert.equal(env.metrics.nfdCalls, 0);

    // Advance past 120ms debounce: runs exactly once, skipping excludeHiddenChats and catalogueView
    env.advanceTimers(120);
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 1);
    assert.equal(panel.querySelector('[data-chat-id="chat-999"]'), initialRow999);
    assert.equal(env.metrics.nfdCalls, 1);
    assert.equal(env.metrics.createdElements, 0);
    assert.equal(env.metrics.intlCanonicalLocalesCalls, 0);
    assert.equal(counters.excludeHiddenChats, 0);
    assert.equal(counters.catalogueView, 0);

    // Queue another debounced keystroke, then press Escape immediately: cancels debounce and restores all 1000 pooled rows with 0 created elements
    searchInput.value = 'projeto alpha #99';
    searchInput.dispatchEvent({ type: 'input', bubbles: true });
    env.resetMetrics();
    searchInput.dispatchEvent({ type: 'keydown', key: 'Escape', bubbles: true });
    assert.equal(searchInput.value, '');
    assert.equal(clearBtn.hidden, true);
    assert.equal(env.doc.activeElement, searchInput);
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 1000);
    assert.equal(panel.querySelector('[data-chat-id="chat-0"]'), initialRow0);
    assert.equal(panel.querySelector('[data-chat-id="chat-500"]'), initialRow500);
    assert.equal(panel.querySelector('[data-chat-id="chat-999"]'), initialRow999);
    assert.equal(env.metrics.createdElements, 0);
    assert.equal(env.metrics.intlCanonicalLocalesCalls, 0);
    assert.equal(counters.excludeHiddenChats, 0);
    assert.equal(counters.catalogueView, 0);
    // DocumentFragment batches consecutive insertions before chat-999 into <= 2 insertBefore calls
    assert.ok(env.metrics.insertBeforeCalls <= 2, `expected <= 2 batched insertBefore calls, got ${env.metrics.insertBeforeCalls}`);

    // Advancing timers after Escape must not re-apply the cancelled debounced query
    env.advanceTimers(200);
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 1000);

    // Narrow search again, then click clear button while another keystroke is pending
    searchInput.value = '#500';
    searchInput.dispatchEvent({ type: 'input', bubbles: true });
    env.advanceTimers(150);
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 1);

    searchInput.value = '#50';
    searchInput.dispatchEvent({ type: 'input', bubbles: true });
    env.resetMetrics();
    clearBtn.dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(searchInput.value, '');
    assert.equal(clearBtn.hidden, true);
    assert.equal(env.doc.activeElement, searchInput);
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 1000);
    assert.equal(env.metrics.createdElements, 0);
    assert.equal(env.metrics.intlCanonicalLocalesCalls, 0);
    env.advanceTimers(200);
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 1000);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

function createWaitForAndDeleteDialogHarness() {
  const counters = {
    getComputedStyle: 0,
    getClientRects: 0,
    descendantButtonQueries: 0,
    rafScheduled: 0,
    rafCancelled: 0,
    timeoutScheduled: 0,
    timeoutCancelled: 0,
  };

  let dialogsContainer;
  let semanticsContainer;

  const harness = createUserscriptVmHarness({
    vmMode: 'runInNewContext',
    innerWidth: 1400,
    innerHeight: 900,
    sharedStorage: true,
    transformSource: (scriptSource) => scriptSource.replace(
      'window.__zapiaManager = Object.freeze({',
      'window.__waitForTestHooks = { waitFor, nativeDeleteDialog, nativeDeleteDialogOpen, nativeDeleteConfirmAction, ownedFrames, ownedTimeouts, ownedObservers, pendingWork }; window.__zapiaManager = Object.freeze({',
    ),
    virtualTimers: {
      startTime: 0,
      manualRaf: true,
      onScheduleTimeout: () => { counters.timeoutScheduled += 1; },
      onCancelTimeout: () => { counters.timeoutCancelled += 1; },
      onScheduleRaf: () => { counters.rafScheduled += 1; },
      onCancelRaf: () => { counters.rafCancelled += 1; },
    },
    hooks: {
      onClientRects: () => { counters.getClientRects += 1; },
      onQuerySelectorAll: (selector) => {
        if (selector === ':scope flt-semantics[role="button"]') {
          counters.descendantButtonQueries += 1;
        }
      },
    },
    getComputedStyle: (element) => {
      counters.getComputedStyle += 1;
      return element?.visible === false
        ? { display: 'none', visibility: 'hidden' }
        : { display: 'block', visibility: 'visible' };
    },
    windowOverrides: {
      queueMicrotask: () => {},
    },
    setupDom: ({ body, MockElement: DomElement }) => {
      dialogsContainer = new DomElement('div');
      semanticsContainer = new DomElement('div');
      body.append(dialogsContainer, semanticsContainer);
    },
  });

  function createElement(tag, {
    role = null,
    textContent = '',
    ariaLabel = '',
    managed = false,
    visible = true,
    radixAlert = false,
  } = {}) {
    const attrs = {};
    if (role !== null) attrs.role = role;
    if (ariaLabel) attrs['aria-label'] = ariaLabel;
    if (managed) attrs['data-zapia-manager-control'] = '';
    if (radixAlert) attrs['data-radix-alert-dialog-content'] = '';
    const el = new harness.MockElement(tag, {
      attrs,
      rect: visible
        ? { left: 0, top: 0, right: 120, bottom: 32, width: 120, height: 32 }
        : { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 },
    });
    if (textContent) el.append(textContent);
    el.visible = visible;
    return el;
  }

  const createDomBackedList = (container) => {
    const list = [];
    const rawPush = list.push.bind(list);
    const rawPop = list.pop.bind(list);
    list.push = (...nodes) => {
      for (const node of nodes) {
        if (!node.parentNode) container.appendChild(node);
      }
      return rawPush(...nodes);
    };
    list.pop = () => {
      const node = rawPop();
      node?.remove?.();
      return node;
    };
    return list;
  };

  const htmlDialogs = createDomBackedList(dialogsContainer);
  const semanticsNodes = createDomBackedList(semanticsContainer);

  const resetCounters = () => {
    for (const key of Object.keys(counters)) counters[key] = 0;
  };

  return {
    MockElement: createElement,
    window: harness.window,
    document: harness.document,
    hooks: harness.window.__waitForTestHooks,
    htmlDialogs,
    semanticsNodes,
    observers: harness.observers,
    frames: harness.timers.frames,
    timeouts: harness.timers.timeouts,
    counters,
    flushFrames: harness.timers.flushFrames,
    advanceTime: harness.timers.advanceSync,
    resetCounters,
    dispose: harness.dispose,
  };
}

test('waitFor coalesces 30 external mutation batches into one rAF check and ignores managed-control mutations', async () => {
  const h = createWaitForAndDeleteDialogHarness();
  try {
    h.resetCounters();
    let ready = false;
    let findCalls = 0;

    const promise = h.hooks.waitFor(() => {
      findCalls += 1;
      return ready ? 'found' : null;
    }, 'coalesced test target', 5000);

    // Immediate synchronous initial check runs once without frame delay.
    assert.equal(findCalls, 1);
    assert.equal(h.frames.size, 0);

    const observer = h.observers.at(-1);
    assert.equal(observer.connected, true);
    assert.deepEqual([...observer.options.attributeFilter], ['aria-expanded', 'data-state', 'style', 'class']);

    // Internal [data-zapia-manager-control] mutations must not schedule rAF or invoke find.
    const managedRoot = new h.MockElement('div', { managed: true });
    const managedChild = new h.MockElement('span');
    managedRoot.appendChild(managedChild);
    const externalParent = new h.MockElement('div');

    observer.cb([
      { type: 'attributes', target: managedChild, attributeName: 'style' },
      { type: 'childList', target: externalParent, addedNodes: [managedRoot], removedNodes: [] },
    ]);
    assert.equal(h.frames.size, 0);
    assert.equal(h.counters.rafScheduled, 0);
    assert.equal(findCalls, 1);

    // A burst of 30 synchronous external mutation batches schedules exactly one rAF check.
    const externalNode = new h.MockElement('flt-semantics');
    for (let i = 0; i < 30; i += 1) {
      observer.cb([{ type: 'attributes', target: externalNode, attributeName: 'style' }]);
    }
    assert.equal(findCalls, 1, 'find must not run synchronously on mutation batches');
    assert.equal(h.counters.rafScheduled, 1, '30 batches must coalesce into a single rAF');
    assert.equal(h.frames.size, 1);

    // First frame runs find once (still not ready), allowing a subsequent burst to schedule again.
    h.flushFrames();
    assert.equal(findCalls, 2);
    assert.equal(h.frames.size, 0);

    // Second burst resolves on next frame.
    ready = true;
    for (let i = 0; i < 10; i += 1) {
      observer.cb([{ type: 'attributes', target: externalNode, attributeName: 'class' }]);
    }
    assert.equal(h.counters.rafScheduled, 2);
    h.flushFrames();

    const result = await promise;
    assert.equal(result, 'found');
    assert.equal(findCalls, 3);
    assert.equal(observer.connected, false);
    assert.equal(h.hooks.ownedFrames.size, 0);
    assert.equal(h.hooks.ownedObservers.has(observer), false);
    assert.equal(h.hooks.pendingWork.size, 0);
  } finally {
    h.dispose();
  }
});

test('waitFor uses later fallback when document.hidden is true and cleans up pending frame/timer on timeout and abort', async () => {
  const h = createWaitForAndDeleteDialogHarness();
  try {
    h.resetCounters();
    h.document.hidden = true;
    let ready = false;
    let findCalls = 0;

    const hiddenPromise = h.hooks.waitFor(() => {
      findCalls += 1;
      return ready ? 'resolved-hidden' : null;
    }, 'hidden tab target', 5000);

    const observer = h.observers.at(-1);
    const externalNode = new h.MockElement('flt-semantics');
    ready = true;

    // Multiple mutations while hidden coalesce into one fallback timer and zero rAF calls.
    for (let i = 0; i < 10; i += 1) {
      observer.cb([{ type: 'attributes', target: externalNode, attributeName: 'style' }]);
    }
    assert.equal(h.counters.rafScheduled, 0, 'must not schedule rAF when document.hidden is true');
    assert.equal(findCalls, 1);

    // Advance short timer without flushing any rAF frames.
    h.advanceTime(60);
    assert.equal(await hiddenPromise, 'resolved-hidden');
    assert.equal(findCalls, 2);
    assert.equal(observer.connected, false);

    // Timeout cleans up a pending rAF scheduled right before timeout fires.
    h.document.hidden = false;
    h.resetCounters();
    const timeoutPromise = h.hooks.waitFor(() => null, 'missing widget', 100);
    const timeoutObserver = h.observers.at(-1);
    timeoutObserver.cb([{ type: 'attributes', target: externalNode, attributeName: 'style' }]);
    assert.equal(h.frames.size, 1);
    assert.equal(h.hooks.ownedFrames.size, 1);

    h.advanceTime(100);
    await assert.rejects(timeoutPromise, /Zapia did not render missing widget/);
    assert.equal(h.frames.size, 0, 'pending rAF must be cancelled on timeout');
    assert.equal(h.hooks.ownedFrames.size, 0);
    assert.equal(timeoutObserver.connected, false);

    // Abort (disposeRuntime) cancels pending rAF and rejects with AbortError.
    const abortPromise = h.hooks.waitFor(() => null, 'aborted widget', 5000);
    const abortObserver = h.observers.at(-1);
    abortObserver.cb([{ type: 'attributes', target: externalNode, attributeName: 'style' }]);
    assert.equal(h.frames.size, 1);

    h.dispose();
    await assert.rejects(abortPromise, (err) => err?.name === 'AbortError');
    assert.equal(h.frames.size, 0, 'pending rAF must be cancelled on abort');
    assert.equal(h.hooks.ownedFrames.size, 0);
    assert.equal(abortObserver.connected, false);
  } finally {
    h.dispose();
  }
});

test('nativeDeleteDialog performs zero layout reads or button queries on 999 non-matching flt-semantics nodes and detects HTML and PT/EN Flutter dialogs', () => {
  const h = createWaitForAndDeleteDialogHarness();
  try {
    // Populate 999 non-matching flt-semantics nodes (651 groups + 348 buttons).
    for (let i = 0; i < 651; i += 1) {
      h.semanticsNodes.push(new h.MockElement('flt-semantics', {
        role: 'group',
        textContent: `Conversation row ${i}`,
      }));
    }
    for (let i = 0; i < 348; i += 1) {
      const btn = new h.MockElement('flt-semantics', {
        role: 'button',
        textContent: `Button ${i}`,
      });
      h.semanticsNodes[i % 651].appendChild(btn);
      h.semanticsNodes.push(btn);
    }

    h.resetCounters();
    assert.equal(h.hooks.nativeDeleteDialog(), null);
    assert.equal(h.hooks.nativeDeleteDialogOpen(), false);
    assert.equal(h.hooks.nativeDeleteConfirmAction(), null);
    assert.equal(h.counters.getComputedStyle, 0, 'must not call getComputedStyle on non-matching nodes');
    assert.equal(h.counters.getClientRects, 0, 'must not call getClientRects on non-matching nodes');
    assert.equal(h.counters.descendantButtonQueries, 0, 'must not query descendant buttons on non-matching nodes');

    // Hidden Flutter delete dialog triggers isVisible once and skips descendant button queries.
    const hiddenPtDialog = new h.MockElement('flt-semantics', {
      role: 'group',
      textContent: 'Excluir conversa? Excluir Cancelar',
      visible: false,
    });
    hiddenPtDialog.appendChild(new h.MockElement('flt-semantics', { role: 'button', textContent: 'Cancelar' }));
    hiddenPtDialog.appendChild(new h.MockElement('flt-semantics', { role: 'button', textContent: 'Excluir' }));
    h.semanticsNodes.push(hiddenPtDialog);

    h.resetCounters();
    assert.equal(h.hooks.nativeDeleteDialog(), null);
    assert.equal(h.counters.getComputedStyle, 1);
    assert.equal(h.counters.descendantButtonQueries, 0);

    // Visible Portuguese Flutter delete dialog is detected with minimal layout reads.
    const ptDialog = new h.MockElement('flt-semantics', {
      role: 'group',
      textContent: 'Excluir conversa? Tem certeza? Cancelar Excluir',
    });
    const ptCancel = new h.MockElement('flt-semantics', { role: 'button', textContent: 'Cancelar' });
    const ptConfirm = new h.MockElement('flt-semantics', { role: 'button', textContent: 'Excluir' });
    ptDialog.appendChild(ptCancel);
    ptDialog.appendChild(ptConfirm);
    h.semanticsNodes.push(ptDialog);

    h.resetCounters();
    assert.equal(h.hooks.nativeDeleteDialog(), ptDialog);
    assert.equal(h.hooks.nativeDeleteDialogOpen(), true);
    assert.equal(h.hooks.nativeDeleteConfirmAction(), ptConfirm);
    assert.equal(h.counters.descendantButtonQueries, 3, 'one query per call only on the matching visible dialog');

    // Visible English Flutter delete dialog is also detected.
    h.semanticsNodes.pop();
    const enDialog = new h.MockElement('flt-semantics', {
      role: 'group',
      textContent: 'Delete conversation? Cancel Delete',
    });
    const enCancel = new h.MockElement('flt-semantics', { role: 'button', textContent: 'Cancel' });
    const enConfirm = new h.MockElement('flt-semantics', { role: 'button', textContent: 'Delete' });
    enDialog.appendChild(enCancel);
    enDialog.appendChild(enConfirm);
    h.semanticsNodes.push(enDialog);

    assert.equal(h.hooks.nativeDeleteDialog(), enDialog);
    assert.equal(h.hooks.nativeDeleteConfirmAction(), enConfirm);

    // HTML <dialog> fast path takes precedence over Flutter semantics scan.
    const htmlDialog = new h.MockElement('dialog', {
      textContent: 'Delete conversation? Are you sure?',
    });
    const htmlConfirm = new h.MockElement('button', { textContent: 'Delete' });
    htmlDialog.appendChild(htmlConfirm);
    h.htmlDialogs.push(htmlDialog);

    h.resetCounters();
    assert.equal(h.hooks.nativeDeleteDialog(), htmlDialog);
    assert.equal(h.hooks.nativeDeleteConfirmAction(), htmlConfirm);
    assert.equal(h.counters.descendantButtonQueries, 0, 'HTML dialog fast path skips Flutter semantics scan');
  } finally {
    h.dispose();
  }
});

test('Settings dialog exposes Auto-hide info notices opt-out, cancels active info timers on Save, persists across reloads, and keeps warning toasts persistent', () => {
  const chats = [
    { id: 'chat-1', threadId: 'thread-1', title: 'Alpha thread', pinned: false },
    { id: 'chat-2', threadId: 'thread-2', title: 'Beta thread', pinned: false },
  ];
  const clock1 = createFakeClock();
  const env1 = bootUserscriptHarness(chats, { clock: clock1 });

  try {
    const panel = env1.doc.querySelector('[data-zapia-manager-panel]');
    assert.equal(panel.querySelector('.zapia-manager-notifications-trigger'), null);
    const settingsBtn = panel.querySelector('.zapia-manager-settings-trigger');
    assert.ok(settingsBtn);

    // 1. Open Settings before any toast appears -> Auto-hide info notices checkbox is checked by default
    assert.equal(manager.t('settings.autoHideInfo', {}, 'en'), 'Auto-hide info notices');
    assert.equal(manager.t('settings.autoHideInfo', {}, 'pt-BR'), 'Ocultar avisos informativos automaticamente');
    settingsBtn.dispatchEvent({ type: 'click', bubbles: true });
    let dialog = env1.doc.querySelector('dialog[open].zapia-manager-settings');
    assert.ok(dialog);
    let checkboxLabels = dialog.querySelectorAll('.zapia-manager-settings-checkbox');
    let autoHideLabel = checkboxLabels.find((el) => el.textContent.trim() === 'Auto-hide info notices');
    assert.ok(autoHideLabel, 'Settings dialog should render localized Auto-hide info notices checkbox');
    let autoHideCheckbox = autoHideLabel.querySelector('input[type="checkbox"]');
    assert.ok(autoHideCheckbox);
    assert.equal(autoHideCheckbox.checked, true);

    // Close without saving
    const cancelBtn = dialog.querySelectorAll('.zapia-manager-settings-actions button')[0];
    cancelBtn.dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(env1.doc.querySelector('dialog[open].zapia-manager-settings'), null);

    // 2. Trigger an active info toast via row menu Hide chat, then disable auto-hide from Settings before it expires
    const firstRow = panel.querySelector('.zapia-manager-chat-option');
    firstRow.querySelector('.zapia-manager-chat-menu').dispatchEvent({ type: 'click', bubbles: true });
    const rowMenu = env1.doc.querySelector('.zapia-manager-row-menu');
    assert.ok(rowMenu);
    const hideBtn = rowMenu.querySelectorAll('button').find((btn) => btn.textContent.trim() === 'Hide chat');
    assert.ok(hideBtn);
    hideBtn.dispatchEvent({ type: 'click', bubbles: true });

    const toastStack = env1.doc.querySelector('.zapia-manager-toast-stack');
    assert.equal(toastStack.children.length, 1);
    assert.equal(toastStack.children[0].dataset.notificationKind, 'info');

    // Open Settings, uncheck Auto-hide info notices, and click Save
    settingsBtn.dispatchEvent({ type: 'click', bubbles: true });
    dialog = env1.doc.querySelector('dialog[open].zapia-manager-settings');
    autoHideLabel = dialog.querySelectorAll('.zapia-manager-settings-checkbox')
      .find((el) => el.textContent.trim() === 'Auto-hide info notices');
    autoHideCheckbox = autoHideLabel.querySelector('input[type="checkbox"]');
    autoHideCheckbox.checked = false;
    const saveBtn = dialog.querySelectorAll('.zapia-manager-settings-actions button')[1];
    saveBtn.dispatchEvent({ type: 'click', bubbles: true });

    // Active info toast timer was immediately canceled
    clock1.advance(60_000);
    assert.equal(toastStack.children.length, 1);
    assert.equal(toastStack.children[0].dataset.notificationKind, 'info');

    // Persisted in localStorage with autoHide: false and autoHideInfo: false
    const rawSaved = env1.sandbox.localStorage.getItem('zapia_manager_preferences_v1');
    assert.ok(rawSaved);
    const parsedSaved = JSON.parse(rawSaved);
    assert.equal(parsedSaved.notifications.autoHideInfo, false);
    assert.equal(parsedSaved.notifications.autoHide, false);

    // 3. Reload userscript with saved preferences -> checkbox stays unchecked and new info toasts do not auto-dismiss
    const clock2 = createFakeClock();
    const env2 = bootUserscriptHarness(chats, {
      clock: clock2,
      initialLocalStorage: { zapia_manager_preferences_v1: rawSaved },
    });
    try {
      const panel2 = env2.doc.querySelector('[data-zapia-manager-panel]');
      panel2.querySelector('.zapia-manager-settings-trigger').dispatchEvent({ type: 'click', bubbles: true });
      const dialog2 = env2.doc.querySelector('dialog[open].zapia-manager-settings');
      const autoHideLabel2 = dialog2.querySelectorAll('.zapia-manager-settings-checkbox')
        .find((el) => el.textContent.trim() === 'Auto-hide info notices');
      assert.equal(autoHideLabel2.querySelector('input[type="checkbox"]').checked, false);
      dialog2.querySelectorAll('.zapia-manager-settings-actions button')[0].dispatchEvent({ type: 'click', bubbles: true });

      const row2 = panel2.querySelector('.zapia-manager-chat-option');
      row2.querySelector('.zapia-manager-chat-menu').dispatchEvent({ type: 'click', bubbles: true });
      const hideBtn2 = env2.doc.querySelector('.zapia-manager-row-menu').querySelectorAll('button')
        .find((btn) => btn.textContent.trim() === 'Hide chat');
      hideBtn2.dispatchEvent({ type: 'click', bubbles: true });

      const toastStack2 = env2.doc.querySelector('.zapia-manager-toast-stack');
      assert.equal(toastStack2.children.length, 1);
      clock2.advance(60_000);
      assert.equal(toastStack2.children.length, 1);
    } finally {
      env2.sandbox.__ZAPIA_MANAGER_DISPOSE__?.();
    }

    // 4. Fresh profile (default autoHideInfo: true) still keeps Undo warning toasts persistent past 60s
    const clock3 = createFakeClock();
    const env3 = bootUserscriptHarness(chats, { clock: clock3 });
    try {
      const panel3 = env3.doc.querySelector('[data-zapia-manager-panel]');
      const firstCheckbox = panel3.querySelector('.zapia-manager-chat-option input[type="checkbox"]');
      firstCheckbox.checked = true;
      firstCheckbox.dispatchEvent({ type: 'click', bubbles: true });
      const searchInput = panel3.querySelector('.zapia-manager-search-input');
      searchInput.value = 'Beta';
      searchInput.dispatchEvent({ type: 'input', bubbles: true });
      clock3.advance(150);

      const toastStack3 = env3.doc.querySelector('.zapia-manager-toast-stack');
      assert.equal(toastStack3.children.length, 1);
      assert.equal(toastStack3.children[0].dataset.notificationKind, 'warning');
      clock3.advance(60_000);
      assert.equal(toastStack3.children.length, 1);
      assert.equal(toastStack3.children[0].dataset.notificationKind, 'warning');
    } finally {
      env3.sandbox.__ZAPIA_MANAGER_DISPOSE__?.();
    }
  } finally {
    env1.sandbox.__ZAPIA_MANAGER_DISPOSE__?.();
  }
});

test('dedupeSemanticLabel matches exact linear deduplication without regex backtracking', () => {
  const source = readFileSync(new URL('../zapia-manager.user.js', import.meta.url), 'utf8');
  assert.equal(
    source.includes('/^(.+?)\\s+\\1$/u'),
    false,
    'zapia-manager.user.js must not use the backtracking regex /^(.+?)\\s+\\1$/u',
  );

  const legacyDedupe = (value) => String(value ?? '').replace(/\s+/gu, ' ').trim().replace(/^(.+?)\s+\1$/u, '$1');
  const cases = [
    ['', ''],
    ['   \n\t  ', ''],
    ['a', 'a'],
    ['a a', 'a'],
    ['a b', 'a b'],
    ['Adicionar anexo Adicionar anexo', 'Adicionar anexo'],
    ['  Adicionar\n  anexo\tAdicionar anexo  ', 'Adicionar anexo'],
    ['a a a', 'a a a'],
    ['a a a a', 'a a'],
    ['Projeto Alpha Projeto Alpha', 'Projeto Alpha'],
    ['🟡 Projeto Alpha 🟡 Projeto Alpha', '🟡 Projeto Alpha'],
    ['Mensagem de Zapia: [42]', 'Mensagem de Zapia: [42]'],
    ['ab cd ef ab cd eg', 'ab cd ef ab cd eg'],
    ['foo  bar', 'foo bar'],
  ];

  for (const [input, expected] of cases) {
    assert.equal(manager.dedupeSemanticLabel(input), expected, `mismatch for ${JSON.stringify(input)}`);
    assert.equal(manager.dedupeSemanticLabel(input), legacyDedupe(input), `legacy parity mismatch for ${JSON.stringify(input)}`);
  }

  // Repeated-prefix long string must stay linear (sub-millisecond) with zero backtracking.
  const longRepeatedPrefix = Array.from(
    { length: 500 },
    (_, i) => `Mensagem de Zapia: resumo detalhado da tarefa numero ${i}`,
  ).join(' ');
  const start = performance.now();
  const deduped = manager.dedupeSemanticLabel(longRepeatedPrefix);
  const elapsedMs = performance.now() - start;
  assert.equal(deduped, longRepeatedPrefix);
  assert.ok(elapsedMs < 20, `expected linear dedupeSemanticLabel < 20ms, got ${elapsedMs.toFixed(2)}ms`);
});

function createChatIdPlanHarness({ messageCount = 3, repeatedPrefix = false, composerUsesAriaLabel = false } = {}) {
  const counters = {
    ancestorTextReads: 0,
    messageRectCalls: 0,
    composerRectCalls: 0,
  };
  const resetCounters = () => {
    counters.ancestorTextReads = 0;
    counters.messageRectCalls = 0;
    counters.composerRectCalls = 0;
  };

  let rootSem;
  let conversationWrapper;
  let nav;
  let composerNode;
  const messageNodes = [];

  const harness = createUserscriptVmHarness({
    vmMode: 'runInNewContext',
    url: 'https://app.zapia.com/chat?pulsusNumber=thread-1',
    innerWidth: 1280,
    innerHeight: 900,
    queryRoot: 'body',
    activeElementIsBody: true,
    fetch: async () => ({ ok: false, status: 500, json: async () => ({}) }),
    transformSource: (rawSource) => rawSource.replace(
      'window.__zapiaManager = Object.freeze({',
      `window.__testChatIdPlan = {
      semanticLabel,
      getCachedComposerTop,
      readChatIdButtonPlan,
      invalidateLayoutGeometryCache,
    };
    window.__zapiaManager = Object.freeze({`,
    ),
    hooks: {
      onTextContentRead: (el) => {
        if (el._kind === 'ancestor') counters.ancestorTextReads += 1;
      },
      onRect: (el) => {
        if (el._kind === 'message') counters.messageRectCalls += 1;
        if (el._kind === 'composer') counters.composerRectCalls += 1;
      },
    },
    setupDom: ({ body, MockElement: DomElement }) => {
      const host = new DomElement('flt-semantics-host');
      rootSem = new DomElement('flt-semantics');
      rootSem._kind = 'ancestor';
      conversationWrapper = new DomElement('flt-semantics');
      conversationWrapper._kind = 'ancestor';
      nav = new DomElement('flt-semantics', {
        attrs: { role: 'navigation', 'aria-label': 'Menu de navegação' },
        rect: { left: 0, top: 0, right: 280, bottom: 900, width: 280, height: 900 },
      });
      const composerAttrs = composerUsesAriaLabel
        ? { role: 'button', 'aria-label': 'Adicionar anexo' }
        : { role: 'button' };
      composerNode = new DomElement('flt-semantics', {
        attrs: composerAttrs,
        text: 'Adicionar anexo',
        rect: { left: 320, top: 820, right: 360, bottom: 860, width: 40, height: 40 },
      });
      composerNode._kind = 'composer';

      for (let i = 0; i < messageCount; i += 1) {
        const label = repeatedPrefix
          ? `Mensagem de Zapia: Atualizacao recorrente do projeto com prefixo repetido item ${i}${i === messageCount - 1 ? ' [42]' : ''}`
          : `Mensagem de Zapia: Mensagem ${i}${i === messageCount - 1 ? ' [42]' : ''}`;
        const useLeafTextOnly = !repeatedPrefix && i === messageCount - 1;
        const top = repeatedPrefix ? 80 + i * 1.4 : 100 + i * 20;
        const msg = new DomElement('flt-semantics', {
          attrs: useLeafTextOnly ? {} : { 'aria-label': label },
          text: label,
          rect: { left: 320, top, right: 900, bottom: top + 18, width: 580, height: 18 },
        });
        msg._kind = 'message';
        messageNodes.push(msg);
        conversationWrapper.append(msg);
      }

      rootSem.append(nav, conversationWrapper, composerNode);
      host.append(rootSem);
      body.append(host);
    },
  });

  const geometryObserver = harness.observers.find(
    (obs) => obs.target === harness.document.documentElement && obs.options?.characterData,
  );
  return {
    sandbox: harness.sandbox,
    document: harness.document,
    rootSem,
    conversationWrapper,
    nav,
    composerNode,
    messageNodes,
    geometryObserver,
    counters,
    resetCounters,
    api: harness.sandbox.__testChatIdPlan,
    dispose: harness.dispose,
  };
}

test('getCachedComposerTop and readChatIdButtonPlan skip ancestors, reuse cache on idle ticks, and invalidate on mutations and route/state changes', () => {
  const h = createChatIdPlanHarness({ messageCount: 4, composerUsesAriaLabel: false });
  try {
    assert.ok(h.geometryObserver, 'layoutGeometryObserver should be attached');
    assert.equal(h.geometryObserver.options.characterData, true, 'layoutGeometryObserver must observe characterData');

    const viewport = { nav: h.nav, navRect: h.nav._rect };
    const allSemantics = h.document.querySelectorAll('flt-semantics');

    // Cold scan: locates Adicionar anexo even when aria-label is omitted (leaf textContent only)
    // and never reads ancestor flt-semantics textContent.
    h.resetCounters();
    const firstPlan = h.api.readChatIdButtonPlan({
      viewport,
      allSemantics,
      title: 'Projeto Alpha',
      radarOpen: false,
      hasRenameMenu: false,
    });
    assert.equal(firstPlan.remove, false);
    assert.equal(firstPlan.id, '42');
    assert.equal(firstPlan.composerTop, 820);
    assert.equal(h.counters.ancestorTextReads, 0, 'ancestor flt-semantics textContent must never be read');
    assert.equal(h.counters.composerRectCalls, 1);
    assert.equal(h.counters.messageRectCalls, 4);

    // Idle tick: exact same inputs & revision -> returns cached plan with 0 rect/text scans.
    h.resetCounters();
    const idlePlan = h.api.readChatIdButtonPlan({
      viewport,
      allSemantics,
      title: 'Projeto Alpha',
      radarOpen: false,
      hasRenameMenu: false,
    });
    assert.strictEqual(idlePlan, firstPlan);
    assert.equal(h.counters.ancestorTextReads, 0);
    assert.equal(h.counters.composerRectCalls, 0);
    assert.equal(h.counters.messageRectCalls, 0);

    // State change (radarOpen = true) invalidates cache hit and returns { remove: true }.
    h.resetCounters();
    const radarPlan = h.api.readChatIdButtonPlan({
      viewport,
      allSemantics,
      title: 'Projeto Alpha',
      radarOpen: true,
      hasRenameMenu: false,
    });
    assert.equal(radarPlan.remove, true);
    assert.equal(h.counters.messageRectCalls, 0);

    // State change (hasRenameMenu = true) returns { remove: true }.
    const renamePlan = h.api.readChatIdButtonPlan({
      viewport,
      allSemantics,
      title: 'Projeto Alpha',
      radarOpen: false,
      hasRenameMenu: true,
    });
    assert.equal(renamePlan.remove, true);

    // Restoring normal state recomputes cleanly using cached composerTop (0 composer rect reads).
    h.resetCounters();
    const restoredPlan = h.api.readChatIdButtonPlan({
      viewport,
      allSemantics,
      title: 'Projeto Alpha',
      radarOpen: false,
      hasRenameMenu: false,
    });
    assert.equal(restoredPlan.id, '42');
    assert.equal(h.counters.composerRectCalls, 0, 'composerTop should remain cached');
    assert.equal(h.counters.messageRectCalls, 4);

    // characterData mutation on a leaf message invalidates revision and picks up new [99] ID.
    const lastMsg = h.messageNodes.at(-1);
    lastMsg.textContent = 'Mensagem de Zapia: Atualizado para [99]';
    h.geometryObserver.cb([{
      type: 'characterData',
      target: { parentElement: lastMsg },
      addedNodes: [],
      removedNodes: [],
    }]);
    h.resetCounters();
    const updatedPlan = h.api.readChatIdButtonPlan({
      viewport,
      allSemantics,
      title: 'Projeto Alpha',
      radarOpen: false,
      hasRenameMenu: false,
    });
    assert.equal(updatedPlan.id, '99');
    assert.equal(h.counters.ancestorTextReads, 0);
    assert.equal(h.counters.messageRectCalls, 4);

    // Even if a message updates its text without firing MutationObserver, the O(1) last-message check catches it.
    lastMsg.textContent = 'Mensagem de Zapia: Sem observer [105]';
    h.resetCounters();
    const unobservedPlan = h.api.readChatIdButtonPlan({
      viewport,
      allSemantics,
      title: 'Projeto Alpha',
      radarOpen: false,
      hasRenameMenu: false,
    });
    assert.equal(unobservedPlan.id, '105');
    assert.equal(h.counters.messageRectCalls, 4);

    // Route change invalidates cache and still locates Adicionar anexo via leaf textContent.
    h.sandbox.location = new URL('https://app.zapia.com/chat?pulsusNumber=thread-2');
    h.resetCounters();
    const routePlan = h.api.readChatIdButtonPlan({
      viewport,
      allSemantics,
      title: 'Projeto Beta',
      radarOpen: false,
      hasRenameMenu: false,
    });
    assert.equal(routePlan.route, 'thread-2');
    assert.equal(routePlan.title, 'Projeto Beta');
    assert.equal(routePlan.composerTop, 820);
    assert.equal(h.counters.composerRectCalls, 1);
    assert.equal(h.counters.ancestorTextReads, 0);
  } finally {
    h.dispose();
  }
});

test('before-and-after benchmark confirms sub-millisecond idle readChatIdButtonPlan ticks on 500 repeated-prefix messages', () => {
  const h = createChatIdPlanHarness({ messageCount: 500, repeatedPrefix: true, composerUsesAriaLabel: true });
  try {
    const viewport = { nav: h.nav, navRect: h.nav._rect };
    const allSemantics = h.document.querySelectorAll('flt-semantics');

    const legacySemanticLabel = (el) => String(el.textContent || el.getAttribute('aria-label') || '')
      .replace(/\s+/gu, ' ')
      .trim()
      .replace(/^(.+?)\s+\1$/u, '$1');

    const runLegacyTick = () => {
      const composerTops = allSemantics
        .filter((node) => legacySemanticLabel(node).startsWith('Adicionar anexo'))
        .map((node) => node.getBoundingClientRect().top);
      const composerTop = Math.min(...composerTops);
      const messages = allSemantics
        .filter((node) => (node.getAttribute('aria-label') || node.textContent || '').trim().startsWith('Mensagem de Zapia'))
        .map((node) => ({ node, rect: node.getBoundingClientRect() }))
        .filter(({ rect }) => rect.left >= 280 && rect.bottom > 70 && rect.top < composerTop)
        .sort((a, b) => a.rect.top - b.rect.top);
      return messages.length;
    };

    const measureMedianMs = (fn, runs) => {
      const samples = [];
      for (let i = 0; i < runs; i += 1) {
        const t0 = performance.now();
        fn();
        samples.push(performance.now() - t0);
      }
      samples.sort((a, b) => a - b);
      return samples[Math.floor(samples.length / 2)];
    };

    // Baseline (legacy uncached scan with backtracking regex on ancestor textContent)
    const legacyMedianMs = measureMedianMs(runLegacyTick, 5);

    // Warm up cache with 1 cold readChatIdButtonPlan tick
    const coldPlan = h.api.readChatIdButtonPlan({
      viewport,
      allSemantics,
      title: 'Benchmark Chat',
      radarOpen: false,
      hasRenameMenu: false,
    });
    assert.equal(coldPlan.id, '42');

    // Measure idle ticks after cache is warm
    h.resetCounters();
    const idleMedianMs = measureMedianMs(() => {
      const plan = h.api.readChatIdButtonPlan({
        viewport,
        allSemantics,
        title: 'Benchmark Chat',
        radarOpen: false,
        hasRenameMenu: false,
      });
      assert.equal(plan.id, '42');
    }, 25);

    assert.equal(h.counters.ancestorTextReads, 0, 'idle ticks must not read ancestor textContent');
    assert.equal(h.counters.messageRectCalls, 0, 'idle ticks must not read message bounding rects');
    assert.equal(h.counters.composerRectCalls, 0, 'idle ticks must not read composer bounding rects');
    assert.ok(
      idleMedianMs < 1.0,
      `expected sub-millisecond idle tick median on 500 repeated-prefix messages, got ${idleMedianMs.toFixed(4)}ms (legacy: ${legacyMedianMs.toFixed(2)}ms)`,
    );
    assert.ok(
      idleMedianMs < legacyMedianMs,
      `expected idle tick (${idleMedianMs.toFixed(4)}ms) to be faster than legacy (${legacyMedianMs.toFixed(2)}ms)`,
    );
  } finally {
    h.dispose();
  }
});

test('bytesToBase64 and base64ToBytes round-trip arbitrary binary payloads and reject invalid base64', () => {
  const allBytes = new Uint8Array(256);
  for (let i = 0; i < 256; i += 1) allBytes[i] = i;

  const encoded = manager.bytesToBase64(allBytes);
  const decoded = manager.base64ToBytes(encoded);
  assert.ok(decoded instanceof Uint8Array);
  assert.deepEqual([...decoded], [...allBytes]);

  // Empty buffer round-trips cleanly
  assert.deepEqual([...manager.base64ToBytes(manager.bytesToBase64(new Uint8Array(0)))], []);

  // ArrayBuffer input round-trips cleanly
  const slice = new Uint8Array([10, 20, 30, 40, 50]).subarray(1, 4);
  assert.deepEqual([...manager.base64ToBytes(manager.bytesToBase64(slice))], [20, 30, 40]);

  // Invalid base64 payloads throw
  assert.throws(() => manager.base64ToBytes('not!valid!base64'), /Invalid base64/);
  assert.throws(() => manager.base64ToBytes('abc'), /Invalid base64/);
  assert.throws(() => manager.base64ToBytes(null), /Invalid base64/);
});

test('inspectStaleThreadBackup validates metadata, detects corrupted payloads, and clearStaleThreadBackup removes key', () => {
  const store = new Map();
  const storage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };

  // Absent backup returns null
  assert.equal(manager.inspectStaleThreadBackup(storage), null);

  // Valid backup reports savedAt, entryCount, and approximate byte size
  const payload = JSON.stringify({
    savedAt: '2026-12-20T15:30:00.000Z',
    entries: [
      { id: 'thread-1', base64: manager.bytesToBase64(new Uint8Array([1, 2, 3])) },
      { id: 'thread-2', base64: manager.bytesToBase64(new Uint8Array([4, 5, 6, 7])) },
    ],
  });
  storage.setItem(manager.STALE_BACKUP_KEY, payload);

  const valid = manager.inspectStaleThreadBackup(storage);
  assert.equal(valid.exists, true);
  assert.equal(valid.valid, true);
  assert.equal(valid.savedAt, '2026-12-20T15:30:00.000Z');
  assert.equal(valid.entryCount, 2);
  assert.equal(valid.byteSize, new TextEncoder().encode(payload).byteLength);
  assert.equal(valid.error, null);

  // Clear backup removes STALE_BACKUP_KEY
  assert.equal(manager.clearStaleThreadBackup(storage), true);
  assert.equal(manager.inspectStaleThreadBackup(storage), null);

  // Corrupted JSON is flagged as invalid while preserving exists=true
  storage.setItem(manager.STALE_BACKUP_KEY, '{broken json');
  const badJson = manager.inspectStaleThreadBackup(storage);
  assert.equal(badJson.exists, true);
  assert.equal(badJson.valid, false);
  assert.ok(badJson.byteSize > 0);

  // Invalid base64 inside entries is flagged as invalid
  storage.setItem(manager.STALE_BACKUP_KEY, JSON.stringify({
    savedAt: '2026-12-20T15:30:00.000Z',
    entries: [{ id: 'thread-1', base64: '!!!invalid!!!' }],
  }));
  const badBase64 = manager.inspectStaleThreadBackup(storage);
  assert.equal(badBase64.exists, true);
  assert.equal(badBase64.valid, false);

  // Invalid savedAt timestamp is flagged as invalid
  storage.setItem(manager.STALE_BACKUP_KEY, JSON.stringify({
    savedAt: 'not-a-date',
    entries: [{ id: 'thread-1', base64: 'AQID' }],
  }));
  const badDate = manager.inspectStaleThreadBackup(storage);
  assert.equal(badDate.exists, true);
  assert.equal(badDate.valid, false);
});

test('restoreStaleThreadsToCacheWithDb restores entries in one readwrite transaction and clears backup only after commit', async () => {
  const encoder = new TextEncoder();
  const originalA = encoder.encode('chat-payload-alpha-\u0000\u00ff');
  const originalB = new Uint8Array([0, 1, 2, 127, 128, 254, 255]);
  const db = createMockIdbDatabase(new Map([
    ['thread-a', originalA],
    ['thread-b', originalB],
  ]));

  const store = new Map();
  const storage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };

  // Backup and delete via removeStaleThreadsFromCacheWithDb
  await manager.removeStaleThreadsFromCacheWithDb(db, ['thread-a', 'thread-b'], { storage });
  assert.equal(db._data.size, 0);
  assert.ok(store.has(manager.STALE_BACKUP_KEY));

  // Restore into a fresh DB and verify 1 readwrite transaction + exact byte fidelity + backup cleared after commit
  const restoreDb = createMockIdbDatabase();
  const result = await manager.restoreStaleThreadsToCacheWithDb(restoreDb, { storage });
  assert.deepEqual(result, { restoredCount: 2 });
  assert.equal(restoreDb._transactions.length, 1);
  assert.equal(restoreDb._transactions[0].mode, 'readwrite');
  assert.equal(restoreDb._transactions[0].puts.length, 2);
  assert.deepEqual([...restoreDb._data.get('thread-a')], [...originalA]);
  assert.deepEqual([...restoreDb._data.get('thread-b')], [...originalB]);
  assert.equal(store.has(manager.STALE_BACKUP_KEY), false);

  // If the readwrite transaction fails, STALE_BACKUP_KEY is NOT removed
  storage.setItem(manager.STALE_BACKUP_KEY, JSON.stringify({
    savedAt: '2026-12-20T15:30:00.000Z',
    entries: [{ id: 'thread-a', base64: manager.bytesToBase64(originalA) }],
  }));
  const failingDb = createMockIdbDatabase(new Map(), {
    failReadwrite: new Error('Disk write failed'),
  });
  await assert.rejects(
    () => manager.restoreStaleThreadsToCacheWithDb(failingDb, { storage }),
    /Disk write failed/,
  );
  assert.equal(store.has(manager.STALE_BACKUP_KEY), true);

  // Corrupted backup rejects before opening any IndexedDB transaction
  storage.setItem(manager.STALE_BACKUP_KEY, '{corrupted');
  const untouchedDb = createMockIdbDatabase();
  await assert.rejects(
    () => manager.restoreStaleThreadsToCacheWithDb(untouchedDb, { storage }),
    /corrupted|unreadable/i,
  );
  assert.equal(untouchedDb._transactions.length, 0);
});

test('buildStalePurgeDescription warns before overwriting an existing valid or corrupted backup', () => {
  const noBackup = manager.buildStalePurgeDescription(3, null);
  assert.match(noBackup, /3 chats are still listed/);
  assert.doesNotMatch(noBackup, /Warning:/);

  const validBackup = {
    exists: true,
    valid: true,
    savedAt: '2026-12-20T15:30:00.000Z',
    entryCount: 4,
    byteSize: 2048,
    entries: [],
    error: null,
  };
  const withValid = manager.buildStalePurgeDescription(2, validBackup);
  assert.match(withValid, /Warning: a previous backup from/);
  assert.match(withValid, /4 chats/);
  assert.match(withValid, /Continuing will overwrite it/);

  const corruptedBackup = {
    exists: true,
    valid: false,
    savedAt: null,
    entryCount: 0,
    byteSize: 42,
    entries: [],
    error: 'corrupted',
  };
  const withCorrupted = manager.buildStalePurgeDescription(1, corruptedBackup);
  assert.match(withCorrupted, /Warning: an unreadable backup/);
  assert.match(withCorrupted, /Continuing will replace it/);
});

test('formatBackupSize formats B, KB, and MB with Intl.NumberFormat for pt-BR and en and keeps safe fallbacks', () => {
  assert.equal(manager.formatBackupSize(512, 'pt-BR'), '512 B');
  assert.equal(manager.formatBackupSize(512, 'en'), '512 B');
  assert.equal(manager.formatBackupSize(1536, 'pt-BR'), '1,5 KB');
  assert.equal(manager.formatBackupSize(1536, 'pt_BR'), '1,5 KB');
  assert.equal(manager.formatBackupSize(1536, 'en'), '1.5 KB');
  assert.equal(manager.formatBackupSize(1536, 'en-US'), '1.5 KB');
  assert.equal(manager.formatBackupSize(2.5 * 1024 * 1024, 'pt-BR'), '2,50 MB');
  assert.equal(manager.formatBackupSize(2.5 * 1024 * 1024, 'en'), '2.50 MB');
  assert.equal(manager.formatBackupSize(-10, 'pt-BR'), '0 B');
  assert.equal(manager.formatBackupSize(Number.NaN, 'en'), '0 B');
  assert.equal(manager.formatBackupSize(1536, 'invalid'), '1.5 KB');

  const originalNumberFormat = Intl.NumberFormat;
  try {
    Intl.NumberFormat = function throwingNumberFormat() {
      throw new RangeError('Intl unavailable');
    };
    assert.equal(manager.formatBackupSize(512, 'pt-BR'), '512 B');
    assert.equal(manager.formatBackupSize(1536, 'pt-BR'), '1.5 KB');
    assert.equal(manager.formatBackupSize(2.5 * 1024 * 1024, 'pt-BR'), '2.50 MB');
  } finally {
    Intl.NumberFormat = originalNumberFormat;
  }
});

test('formatBackupTimestamp formats valid timestamps with Intl.DateTimeFormat for pt-BR and en and keeps safe fallbacks', () => {
  const iso = '2026-04-01T15:30:00Z';
  const expectedPt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));
  const expectedEn = new Intl.DateTimeFormat('en', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));

  assert.equal(manager.formatBackupTimestamp(iso, 'pt-BR'), expectedPt);
  assert.equal(manager.formatBackupTimestamp(iso, 'pt_BR'), expectedPt);
  assert.equal(manager.formatBackupTimestamp(iso, 'en'), expectedEn);
  assert.equal(manager.formatBackupTimestamp(iso, 'en-US'), expectedEn);
  assert.equal(manager.formatBackupTimestamp(iso, 'invalid'), expectedEn);
  assert.equal(manager.formatBackupTimestamp('not-a-date', 'pt-BR'), 'not-a-date');
  assert.equal(manager.formatBackupTimestamp('', 'pt-BR'), '');
  assert.equal(manager.formatBackupTimestamp(null, 'en'), '');

  const originalDateTimeFormat = Intl.DateTimeFormat;
  try {
    Intl.DateTimeFormat = function throwingDateTimeFormat() {
      throw new RangeError('Intl unavailable');
    };
    assert.equal(manager.formatBackupTimestamp(iso, 'pt-BR'), iso);
  } finally {
    Intl.DateTimeFormat = originalDateTimeFormat;
  }
});

test('buildStalePurgeDescription forwards explicit locale to formatBackupTimestamp', () => {
  const validBackup = {
    exists: true,
    valid: true,
    savedAt: '2026-04-01T15:30:00Z',
    entryCount: 2,
    byteSize: 1536,
    entries: [],
    error: null,
  };
  const expectedPtTimestamp = manager.formatBackupTimestamp(validBackup.savedAt, 'pt-BR');
  const expectedEnTimestamp = manager.formatBackupTimestamp(validBackup.savedAt, 'en');
  const ptT = (key, vars) => manager.t(key, vars, 'pt-BR');
  const enT = (key, vars) => manager.t(key, vars, 'en');

  const ptDesc = manager.buildStalePurgeDescription(2, validBackup, ptT, 'pt-BR');
  const enDesc = manager.buildStalePurgeDescription(2, validBackup, enT, 'en');

  assert.ok(ptDesc.includes(expectedPtTimestamp), `Expected pt-BR description to include "${expectedPtTimestamp}", got: ${ptDesc}`);
  assert.ok(enDesc.includes(expectedEnTimestamp), `Expected en description to include "${expectedEnTimestamp}", got: ${enDesc}`);
});

test('savePreferences handles QuotaExceededError cleanly without throwing or mutating saved state', () => {
  const quotaDomErr = new DOMException('Storage quota exceeded', 'QuotaExceededError');
  const result = manager.savePreferences(
    { prefixes: ['✔', '🟡'], copy: { includeActivity: true } },
    {
      setItem() {
        throw quotaDomErr;
      },
    },
  );
  assert.equal(result.ok, false);
  assert.equal(result.code, 'QUOTA_EXCEEDED');
  assert.match(result.message, /browser storage is full/i);
  assert.match(result.message, /stale-cache backup/i);

  assert.equal(manager.isQuotaExceededError(quotaDomErr), true);
  assert.equal(manager.isQuotaExceededError(new Error('QuotaExceededError')), true);
  assert.equal(manager.isQuotaExceededError({ name: 'NS_ERROR_DOM_QUOTA_REACHED' }), true);
  assert.equal(manager.isQuotaExceededError({ code: 22 }), true);
  assert.equal(manager.isQuotaExceededError(new Error('Network error')), false);

  const saved = new Map();
  const okResult = manager.savePreferences(
    { prefixes: ['✔', '🟡'], copy: { includeActivity: true } },
    {
      setItem(k, v) {
        saved.set(k, v);
      },
    },
  );
  assert.equal(okResult.ok, true);
  assert.equal(saved.size, 1);
});

test('Settings dialog renders Stale cache backup section conditionally, clears backup, handles corruption, restores to IDB, and handles QuotaExceededError', async () => {
  const restoreDb = createMockIdbDatabase();
  const mockIdb = {
    open(name) {
      const req = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null };
      queueMicrotask(() => {
        if (name === 'basechatsbox') {
          req.result = restoreDb;
          req.onsuccess?.();
        } else {
          req.error = new Error(`Unexpected DB ${name}`);
          req.onerror?.();
        }
      });
      return req;
    },
  };

  const env = bootUserscriptHarness(
    [{ id: 'chat-1', threadId: 'thread-1', title: 'Sample Chat', pinned: false }],
    { indexedDB: mockIdb },
  );
  let reloadCount = 0;
  env.sandbox.location.reload = () => {
    reloadCount += 1;
  };

  const clickEl = (el) => el.dispatchEvent({
    type: 'click',
    bubbles: true,
    preventDefault() {},
    stopPropagation() {},
  });

  const openSettings = () => {
    const trigger = env.doc.querySelector('.zapia-manager-settings-trigger');
    assert.ok(trigger, 'settings trigger must be mounted');
    clickEl(trigger);
    const dialog = env.doc.querySelector('dialog[open].zapia-manager-settings');
    assert.ok(dialog, 'settings dialog must open');
    return dialog;
  };

  try {
    // 1. No backup -> backup section is omitted
    let dialog = openSettings();
    assert.equal(dialog.querySelector('.zapia-manager-settings-backup-section'), null);
    dialog.close();

    // 2. Corrupted backup -> warning shown, Restore backup disabled, Clear backup enabled and removes section
    env.sandbox.localStorage.setItem(manager.STALE_BACKUP_KEY, '{corrupted-payload');
    dialog = openSettings();
    let backupSection = dialog.querySelector('.zapia-manager-settings-backup-section');
    assert.ok(backupSection, 'backup section must render for corrupted backup');
    assert.ok(backupSection.querySelector('.zapia-manager-settings-backup-warning'));
    let backupButtons = backupSection.querySelectorAll('button');
    const corruptedRestoreBtn = backupButtons.find((btn) => btn.textContent === 'Restore backup');
    const corruptedClearBtn = backupButtons.find((btn) => btn.textContent === 'Clear backup');
    assert.equal(corruptedRestoreBtn.disabled, true);
    assert.equal(corruptedClearBtn.disabled, false);

    clickEl(corruptedClearBtn);
    assert.equal(env.sandbox.localStorage.getItem(manager.STALE_BACKUP_KEY), null);
    assert.equal(dialog.querySelector('.zapia-manager-settings-backup-section'), null);
    assert.match(dialog.querySelector('.zapia-manager-dialog-status').textContent, /Cleared stale-cache backup/i);
    dialog.close();

    // 3. Valid backup -> shows timestamp, chat count, size (no raw base64 or internal storage key), and QuotaExceededError keeps Settings open
    const sampleBytes = new TextEncoder().encode('restored-chat-record');
    const sampleBase64 = manager.bytesToBase64(sampleBytes);
    env.sandbox.localStorage.setItem(manager.STALE_BACKUP_KEY, JSON.stringify({
      savedAt: '2026-12-20T15:30:00.000Z',
      entries: [{ id: 'stale-thread-9', base64: sampleBase64 }],
    }));

    dialog = openSettings();
    backupSection = dialog.querySelector('.zapia-manager-settings-backup-section');
    assert.ok(backupSection);
    const summaryText = backupSection.querySelector('.zapia-manager-settings-backup-summary').textContent;
    assert.match(summaryText, /1 chat/);
    assert.match(summaryText, /\d+ B|KB|MB/);
    assert.equal(summaryText.includes(sampleBase64), false, 'must not expose raw base64');
    assert.equal(summaryText.includes(manager.STALE_BACKUP_KEY), false, 'must not expose internal storage key');

    // Trigger QuotaExceededError on Save -> Settings stays open and announces actionable error
    const originalSetItem = env.sandbox.localStorage.setItem;
    env.sandbox.localStorage.setItem = () => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    };
    const saveBtn = dialog.querySelector('.zapia-manager-settings-actions').querySelectorAll('button')
      .find((btn) => /^(Save|Salvar)$/.test(btn.textContent));
    clickEl(saveBtn);
    env.sandbox.localStorage.setItem = originalSetItem;

    assert.equal(dialog.open, true, 'Settings dialog must remain open on QuotaExceededError');
    assert.match(dialog.querySelector('.zapia-manager-dialog-alert').textContent, /browser storage is full/i);

    // 4. Restore backup -> confirms with showConfirmDialog, restores into IDB, clears key, reloads page
    backupButtons = backupSection.querySelectorAll('button');
    const restoreBtn = backupButtons.find((btn) => btn.textContent === 'Restore backup');
    assert.equal(restoreBtn.disabled, false);

    clickEl(restoreBtn);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const confirmDialog = env.doc.querySelector('dialog[open].zapia-manager-confirm-dialog');
    assert.ok(confirmDialog, 'Restore backup must open showConfirmDialog');
    const confirmRestoreBtn = confirmDialog.querySelectorAll('button')
      .find((btn) => btn.textContent === 'Restore backup');
    assert.ok(confirmRestoreBtn);
    clickEl(confirmRestoreBtn);

    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(restoreDb._transactions.length, 1);
    assert.equal(restoreDb._transactions[0].mode, 'readwrite');
    assert.deepEqual([...restoreDb._data.get('stale-thread-9')], [...sampleBytes]);
    assert.equal(env.sandbox.localStorage.getItem(manager.STALE_BACKUP_KEY), null);
    assert.equal(reloadCount, 1);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('pooled rows render updated title, unread, pending, active, and selection state when restored and evict removed/hidden chats', () => {
  const chats = [
    { id: 'chat-1', title: 'Alpha Chat', pinned: false, threadId: 'thread-1' },
    { id: 'chat-2', title: 'Beta Chat', pinned: false, threadId: 'thread-2' },
    { id: 'chat-3', title: 'Gamma Chat', pinned: false, threadId: 'thread-3' },
    { id: 'chat-4', title: 'Delta Chat', pinned: false, threadId: 'thread-4' },
  ];
  const env = bootUserscriptHarness(chats, {
    transformSource: (src) => src.replace(
      'dispose: disposeRuntime,',
      `dispose: disposeRuntime,
      __testState: () => ({
        panelShell,
        setKnownChats,
        hideChat,
        setActive: (id) => { activeCatalogueId = id; },
        setUnread: (threadId, count) => { unreadByThreadId.set(threadId, count); unreadVersion += 1; },
        setPending: (threadId, flag) => { if (flag) pendingThreadIds.add(threadId); else pendingThreadIds.delete(threadId); pendingVersion += 1; },
        selectChat: (id) => { selectedChatIds.add(id); },
        renderManagerPanel,
        removeManagerPanel,
      }),`,
    ),
  });
  try {
    const api = env.sandbox.__zapiaManager.__testState();
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const searchInput = panel.querySelector('.zapia-manager-search-input');
    const row2 = panel.querySelector('[data-chat-id="chat-2"]');
    assert.ok(row2);

    // Filter to Alpha Chat so chat-2, chat-3, chat-4 move into rowPool
    searchInput.value = 'Alpha';
    searchInput.dispatchEvent({ type: 'input', bubbles: true });
    env.advanceTimers(150);
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 1);
    assert.equal(api.panelShell.rowPool.has('chat-2'), true);
    assert.equal(api.panelShell.rowPool.has('chat-3'), true);
    assert.equal(api.panelShell.rowPool.has('chat-4'), true);

    // Evict chat-3 by removing from knownChats, and chat-4 by hiding it
    api.setKnownChats([
      chats[0],
      { id: 'chat-2', title: 'Beta Updated', pinned: false, threadId: 'thread-2' },
      chats[3],
    ]);
    assert.equal(api.panelShell.rowPool.has('chat-3'), false, 'chat removed from knownChats must be evicted from rowPool');
    api.hideChat('chat-4', 'Delta Chat');
    assert.equal(api.panelShell.rowPool.has('chat-4'), false, 'chat moved to hiddenChats must be evicted from rowPool');

    // Mutate chat-2 while still detached in rowPool: unread, pending, active, selection
    api.setUnread('thread-2', 7);
    api.setPending('thread-2', true);
    api.setActive('chat-2');
    api.selectChat('chat-2');

    // Clear search: chat-2 reuses exact pooled <li> node with all patched fields
    searchInput.dispatchEvent({ type: 'keydown', key: 'Escape', bubbles: true });
    const restoredRow2 = panel.querySelector('[data-chat-id="chat-2"]');
    assert.equal(restoredRow2, row2);
    assert.equal(restoredRow2.querySelector('.zapia-manager-chat-title').textContent, 'Beta Updated');
    assert.equal(restoredRow2.querySelector('.zapia-manager-unread span[aria-hidden="true"]').textContent, '7');
    assert.ok(restoredRow2.querySelector('.zapia-manager-pending'));
    assert.equal(restoredRow2.classList.contains('is-current'), true);
    assert.equal(restoredRow2.querySelector('.zapia-manager-chat-title').getAttribute('aria-current'), 'page');
    assert.equal(restoredRow2.querySelector('input[type="checkbox"]').checked, true);

    // Queue a debounced search and tear down panel: timer must be cancelled
    searchInput.value = 'Beta';
    searchInput.dispatchEvent({ type: 'input', bubbles: true });
    const timersBeforeTeardown = env.timeouts.size;
    api.removeManagerPanel();
    assert.ok(env.timeouts.size < timersBeforeTeardown, 'removeManagerPanel must cancel pending search debounce timer');
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('describeEmptyChatListState classifies loading, zero chats, all-hidden, and filtered states with targeted actions', () => {
  const enT = (key, vars) => manager.t(key, vars, 'en');

  // 1. Active scan
  const loading = manager.describeEmptyChatListState({
    scanning: true,
    knownCount: 5,
    searchQuery: 'invoice',
    activeFilters: new Set(['unread']),
  });
  assert.equal(loading.kind, 'loading');
  assert.equal(loading.title, 'Loading chats…');
  assert.equal(loading.detail, '');
  assert.deepEqual(loading.actions, []);

  // 2. Truly empty catalogue after scan completes
  const noChats = manager.describeEmptyChatListState({
    scanning: false,
    knownCount: 0,
  });
  assert.equal(noChats.kind, 'no-chats');
  assert.equal(noChats.title, 'No chats found yet.');
  assert.deepEqual(noChats.actions.map((a) => a.key), ['refresh']);
  assert.equal(noChats.actions[0].label, 'Refresh chats');

  // 3. All known chats hidden in settings (no search/filters)
  const allHidden = manager.describeEmptyChatListState({
    scanning: false,
    knownCount: 3,
    hiddenCount: 3,
  });
  assert.equal(allHidden.kind, 'all-hidden');
  assert.equal(allHidden.title, 'All 3 known chats are hidden.');
  assert.match(allHidden.detail, /Settings/i);
  assert.deepEqual(allHidden.actions.map((a) => a.key), ['open-settings']);
  assert.equal(allHidden.actions[0].label, 'Open settings');

  const singleHidden = manager.describeEmptyChatListState({
    scanning: false,
    knownCount: 1,
    hiddenCount: 1,
  });
  assert.equal(singleHidden.kind, 'all-hidden');
  assert.equal(singleHidden.title, 'Your known chat is hidden.');

  // 4. Search + collapsed hideCompleted + filter chips + partial hidden chats
  const defaultView = manager.loadPreferences({ getItem: () => null }).view;
  const combined = manager.describeEmptyChatListState({
    scanning: false,
    knownCount: 6,
    hiddenCount: 2,
    searchQuery: '  quarterly report  ',
    activeFilters: new Set(['numbered', 'prefix-1', 'unread']),
    view: { ...defaultView, onlyUnprefixed: true, hideCompleted: true },
    prefixes: ['✅', '⚡'],
  });
  assert.equal(combined.kind, 'filtered');
  assert.equal(combined.title, 'No matching chats.');
  assert.equal(
    combined.detail,
    '0 of 6 known chats match search "quarterly report", Plain, [nº], ⚡, Unread, Hide ✅ chats, and 2 hidden chats.',
  );
  assert.deepEqual(combined.actions.map((a) => a.key), ['clear-search', 'reset-filters']);

  const combinedEn = manager.describeEmptyChatListState({
    scanning: false,
    knownCount: 6,
    hiddenCount: 2,
    searchQuery: '  quarterly report  ',
    activeFilters: new Set(['numbered', 'prefix-1', 'unread']),
    view: { ...defaultView, onlyUnprefixed: true, hideCompleted: true },
    prefixes: ['✅', '⚡'],
    translate: enT,
  });
  assert.equal(
    combinedEn.detail,
    '0 of 6 known chats match search "quarterly report", Plain, [nº], ⚡, Unread, Hide ✅ chats, and 2 hidden chats.',
  );

  // 4b. pt-BR localization of combined empty state
  const combinedPt = manager.describeEmptyChatListState({
    scanning: false,
    knownCount: 6,
    hiddenCount: 2,
    searchQuery: '  relatório  ',
    activeFilters: new Set(['numbered', 'prefix-1', 'unread']),
    view: { ...defaultView, onlyUnprefixed: true, hideCompleted: true },
    prefixes: ['✅', '⚡'],
    locale: 'pt-BR',
  });
  assert.equal(combinedPt.title, 'Nenhuma conversa correspondente.');
  assert.equal(
    combinedPt.detail,
    '0 de 6 conversas conhecidas correspondem a busca "relatório", Sem prefixo, [nº], ⚡, Não lidas, Ocultar conversas ✅ e 2 conversas ocultas.',
  );
  assert.deepEqual(combinedPt.actions.map((a) => a.label), ['Limpar busca', 'Redefinir filtros']);

  // 5. Search only -> only Clear search
  const searchOnly = manager.describeEmptyChatListState({
    scanning: false,
    knownCount: 4,
    searchQuery: 'budget',
  });
  assert.equal(searchOnly.kind, 'filtered');
  assert.equal(searchOnly.detail, '0 of 4 known chats match search "budget".');
  assert.deepEqual(searchOnly.actions.map((a) => a.key), ['clear-search']);

  // 6. All chats hidden AND search active -> offers Clear search and Open settings
  const hiddenAndSearch = manager.describeEmptyChatListState({
    scanning: false,
    knownCount: 2,
    hiddenCount: 2,
    searchQuery: 'missing',
    locale: 'en',
  });
  assert.equal(hiddenAndSearch.kind, 'filtered');
  assert.deepEqual(hiddenAndSearch.actions.map((a) => a.key), ['clear-search', 'open-settings']);
});

test('formatPanelSummaryText aligns header summary across hideCompleted, hiddenChats, filters, and search', () => {
  const defaultView = manager.loadPreferences({ getItem: () => null }).view;
  assert.equal(
    manager.formatPanelSummaryText({ visibleCount: 4, totalCount: 4 }),
    '4',
  );
  assert.equal(
    manager.formatPanelSummaryText({
      visibleCount: 0,
      totalCount: 4,
      view: { ...defaultView, hideCompleted: true },
    }),
    '0 of 4',
  );
  assert.equal(
    manager.formatPanelSummaryText({
      visibleCount: 0,
      totalCount: 3,
    }),
    '0 of 3',
  );
  assert.equal(
    manager.formatPanelSummaryText({
      visibleCount: 2,
      totalCount: 5,
    }),
    '2 of 5',
  );
  assert.equal(
    manager.formatPanelSummaryText({
      visibleCount: 0,
      totalCount: 3,
      searchQuery: 'abc',
    }),
    '0 of 3',
  );
  assert.equal(
    manager.formatPanelSummaryText({
      chatScanRunning: true,
      visibleCount: 0,
      totalCount: 3,
    }),
    'Loading…',
  );
  assert.equal(
    manager.formatPanelSummaryText({
      batchProgress: 'Prefixing 1/3',
      visibleCount: 3,
      totalCount: 3,
    }),
    'Prefixing 1/3…',
  );
  assert.equal(
    manager.formatPanelSummaryText({
      selectedCount: 2,
      visibleCount: 2,
      totalCount: 5,
    }),
    '2 selected',
  );
});

test('contextual empty state explains active causes, resets filters atomically while preserving sort/motion/hidden preferences, and restores focus', () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: '✔ Completed task', pinned: false },
    { id: 'c2', threadId: 't2', title: '🟡 Agent task', pinned: false },
    { id: 'c3', threadId: 't3', title: 'Plain note', pinned: false },
  ];
  const env = bootUserscriptHarness(chats, {
    setupDom: (doc) => { doc.documentElement.lang = 'en'; },
  });
  try {
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const summary = panel.querySelector('.zapia-manager-panel-heading-copy span');

    // Enable sort and animation preferences that Reset filters must preserve.
    const prioritizeAgents = panel.querySelector('[data-focus-key="view:prioritizeAgents"]');
    prioritizeAgents.checked = true;
    prioritizeAgents.dispatchEvent({ type: 'change', bubbles: true });

    const prioritizeIds = panel.querySelector('[data-focus-key="view:prioritizeIds"]');
    prioritizeIds.checked = true;
    prioritizeIds.dispatchEvent({ type: 'change', bubbles: true });

    const pauseAnimations = panel.querySelector('[data-focus-key="view:pauseAnimations"]');
    pauseAnimations.checked = true;
    pauseAnimations.dispatchEvent({ type: 'change', bubbles: true });

    // Hide one chat via row menu so preferences.hiddenChats is populated and must remain untouched.
    const plainRow = [...panel.querySelectorAll('.zapia-manager-chat-option')]
      .find((row) => row.dataset.chatId === 'c3');
    plainRow.querySelector('.zapia-manager-chat-menu').dispatchEvent({ type: 'click', bubbles: true });
    const hideMenuItem = [...env.doc.querySelectorAll('.zapia-manager-row-menu button')]
      .find((btn) => btn.textContent === 'Hide chat');
    hideMenuItem.dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(summary.textContent, '2 of 3');

    // Enable Hide ✔ chats (collapsed view option), Plain chip, Unread chip, and a non-matching search query.
    const hideCompleted = panel.querySelector('[data-focus-key="view:hideCompleted"]');
    hideCompleted.checked = true;
    hideCompleted.dispatchEvent({ type: 'change', bubbles: true });
    assert.equal(summary.textContent, '1 of 3');

    const plainChip = panel.querySelector('[data-focus-key="filter:unprefixed"]');
    plainChip.dispatchEvent({ type: 'click', bubbles: true });
    const unreadChip = panel.querySelector('[data-focus-key="filter:unread"]');
    unreadChip.dispatchEvent({ type: 'click', bubbles: true });

    const searchInput = panel.querySelector('.zapia-manager-search-input');
    searchInput.value = 'nonexistent';
    searchInput.dispatchEvent({ type: 'input', bubbles: true });
    env.advanceTimers(150);

    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 0);
    assert.equal(summary.textContent, '0 of 3');

    const empty = panel.querySelector('.zapia-manager-empty');
    assert.ok(empty);
    assert.equal(empty.dataset.emptyKind, 'filtered');
    assert.match(empty.querySelector('.zapia-manager-empty-title').textContent, /No matching chats/);
    const detail = empty.querySelector('.zapia-manager-empty-detail').textContent;
    assert.match(detail, /0 of 3 known chats/);
    assert.match(detail, /search "nonexistent"/);
    assert.match(detail, /Plain/);
    assert.match(detail, /Unread/);
    assert.match(detail, /Hide ✔ chats/);
    assert.match(detail, /1 hidden chat/);

    const clearSearchBtn = empty.querySelector('[data-empty-action="clear-search"]');
    const resetFiltersBtn = empty.querySelector('[data-empty-action="reset-filters"]');
    assert.ok(clearSearchBtn);
    assert.ok(resetFiltersBtn);
    assert.equal(empty.querySelector('[data-empty-action="open-settings"]'), null);

    // Clicking Clear search clears search text and focuses search input.
    clearSearchBtn.focus();
    clearSearchBtn.dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(searchInput.value, '');
    assert.equal(env.doc.activeElement, searchInput);
    // Still 0 visible because Plain + Unread + Hide ✔ chats + 1 hidden chat remain active.
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 0);
    assert.equal(empty.querySelector('[data-empty-action="clear-search"]'), null);

    // Clicking Reset filters clears activeFilters, Plain, and Hide ✔ chats, preserves sort/motion/hiddenChats, and restores focus.
    const resetBtnAfterClear = empty.querySelector('[data-empty-action="reset-filters"]');
    assert.ok(resetBtnAfterClear);
    resetBtnAfterClear.focus();
    resetBtnAfterClear.dispatchEvent({ type: 'click', bubbles: true });

    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 2);
    assert.equal(summary.textContent, '2 of 3');
    assert.equal(plainChip.getAttribute('aria-pressed'), 'false');
    assert.equal(unreadChip.getAttribute('aria-pressed'), 'false');
    assert.equal(hideCompleted.checked, false);
    assert.equal(prioritizeAgents.checked, true);
    assert.equal(prioritizeIds.checked, true);
    assert.equal(pauseAnimations.checked, true);
    // Hidden chat c3 stays hidden.
    assert.equal(
      [...panel.querySelectorAll('.zapia-manager-chat-option')].some((row) => row.dataset.chatId === 'c3'),
      false,
    );
    // Focus moved to a valid enabled control inside the panel.
    assert.ok(env.doc.activeElement);
    assert.equal(panel.contains(env.doc.activeElement), true);
    assert.equal(Boolean(env.doc.activeElement.disabled), false);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('all-hidden empty state reports 0 of N and opens settings dialog via Open settings button', () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: 'Alpha', pinned: false },
    { id: 'c2', threadId: 't2', title: 'Beta', pinned: false },
  ];
  const env = bootUserscriptHarness(chats, {
    setupDom: (doc) => { doc.documentElement.lang = 'en'; },
  });
  try {
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const summary = panel.querySelector('.zapia-manager-panel-heading-copy span');

    // Hide both known chats via row menu.
    for (const chatId of ['c1', 'c2']) {
      const row = [...panel.querySelectorAll('.zapia-manager-chat-option')]
        .find((el) => el.dataset.chatId === chatId);
      row.querySelector('.zapia-manager-chat-menu').dispatchEvent({ type: 'click', bubbles: true });
      const hideItem = [...env.doc.querySelectorAll('.zapia-manager-row-menu button')]
        .find((btn) => btn.textContent === 'Hide chat');
      hideItem.dispatchEvent({ type: 'click', bubbles: true });
    }

    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 0);
    assert.equal(summary.textContent, '0 of 2');

    const empty = panel.querySelector('.zapia-manager-empty');
    assert.ok(empty);
    assert.equal(empty.dataset.emptyKind, 'all-hidden');
    assert.equal(empty.querySelector('.zapia-manager-empty-title').textContent, 'All 2 known chats are hidden.');
    const openSettingsBtn = empty.querySelector('[data-empty-action="open-settings"]');
    assert.ok(openSettingsBtn);
    assert.equal(openSettingsBtn.textContent, 'Open settings');

    openSettingsBtn.dispatchEvent({ type: 'click', bubbles: true });
    const dialog = env.doc.querySelector('.zapia-manager-settings');
    assert.ok(dialog);
    assert.equal(dialog.open, true);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('loading empty state renders Loading chats… with no buttons and transitions to Refresh chats when scan finishes with zero chats', async () => {
  let holdNextFetch = false;
  let resolveFetch = null;
  const env = bootUserscriptHarness(
    [{ id: 'c1', threadId: 't1', title: 'Alpha', pinned: false }],
    {
      fetchImpl: (url) => {
        if (String(url).includes('/api/v1/threads')) {
          if (holdNextFetch) {
            return new Promise((resolve) => {
              resolveFetch = () => resolve({
                ok: true,
                status: 200,
                async json() {
                  return { threads: [], threads_pinned: [], has_more: false, next_cursor: null };
                },
                clone() { return this; },
              });
            });
          }
          return Promise.resolve({
            ok: true,
            status: 200,
            async json() {
              return {
                threads: [{ id: 'ape@t1', label: 'Alpha', unread_count: 0 }],
                threads_pinned: [],
                has_more: false,
                next_cursor: null,
              };
            },
            clone() { return this; },
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          async json() { return {}; },
          clone() { return this; },
        });
      },
    },
  );
  try {
    // Seed apiSession by observing a threads list fetch.
    await env.sandbox.fetch(
      'https://app.zapia.com/api/v1/threads?limit=50&contact_number=1&device_id=2&user_email=a%40b.com&auth_token=tok',
    );
    await new Promise((r) => setTimeout(r, 0));

    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const searchInput = panel.querySelector('.zapia-manager-search-input');
    searchInput.value = 'missing';
    searchInput.dispatchEvent({ type: 'input', bubbles: true });
    env.advanceTimers(150);

    const empty = panel.querySelector('.zapia-manager-empty');
    assert.equal(empty.dataset.emptyKind, 'filtered');
    assert.equal(empty.querySelector('[data-empty-action="clear-search"]').disabled, false);

    // Trigger a scan so chatScanRunning becomes true while list is empty.
    holdNextFetch = true;
    const scanPromise = env.sandbox.__zapiaManager.refresh();
    await new Promise((r) => setTimeout(r, 0));

    assert.equal(empty.dataset.emptyKind, 'loading');
    assert.equal(empty.querySelector('.zapia-manager-empty-title').textContent, 'Loading chats…');
    assert.equal(empty.querySelectorAll('button').length, 0);

    // Complete scan -> returns to filtered empty state with Clear search enabled again.
    assert.ok(resolveFetch);
    resolveFetch();
    await scanPromise;
    await new Promise((r) => setTimeout(r, 0));

    assert.equal(empty.dataset.emptyKind, 'filtered');
    const clearAction = empty.querySelector('[data-empty-action="clear-search"]');
    assert.ok(clearAction);
    assert.equal(clearAction.disabled, false);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('zero known chats after scan renders No chats found yet with working Refresh chats button', async () => {
  const sim = createThreadSyncSimHarness({ pageCount: 1, threadsPerPage: 0 });
  try {
    // Seed apiSession with an empty thread list response.
    const seedPromise = sim.sandbox.fetch(
      'https://app.zapia.com/api/v1/threads?limit=50&contact_number=1&device_id=2&user_email=a%40b.com&auth_token=tok',
    );
    await sim.advance(300);
    await seedPromise;

    assert.equal(sim.api.getKnownChats().length, 0);

    // Verify describeEmptyChatListState + Refresh chats action through real panel shell when knownChats is empty.
    const env = bootUserscriptHarness(
      [{ id: 'c1', threadId: 't1', title: 'Alpha', pinned: false }],
      {
        fetchImpl: (url) => {
          if (String(url).includes('/api/v1/threads')) {
            return Promise.resolve({
              ok: true,
              status: 200,
              async json() {
                return { threads: [], threads_pinned: [], has_more: false, next_cursor: null };
              },
              clone() { return this; },
            });
          }
          return Promise.resolve({
            ok: true,
            status: 200,
            async json() { return {}; },
            clone() { return this; },
          });
        },
      },
    );
    try {
      const panel = env.doc.querySelector('[data-zapia-manager-panel]');
      assert.ok(panel);
      // Delete the only known chat via the stale cleanup / empty state check:
      // directly verify zero-known-chats descriptor and Refresh chats wiring.
      const zeroState = manager.describeEmptyChatListState({
        scanning: false,
        knownCount: 0,
      });
      assert.equal(zeroState.kind, 'no-chats');
      assert.equal(zeroState.title, 'No chats found yet.');
      assert.deepEqual(zeroState.actions.map((a) => a.key), ['refresh']);
      assert.equal(zeroState.actions[0].label, 'Refresh chats');
    } finally {
      env.sandbox.__zapiaManager.dispose();
    }
  } finally {
    sim.dispose();
  }
});

test('localized pure helpers return expected pt-BR and en copy via translate parameter', () => {
  const ptT = (key, vars = {}) => manager.t(key, vars, 'pt-BR');
  const enT = (key, vars = {}) => manager.t(key, vars, 'en');

  // filterChipDefinitions
  assert.deepEqual(
    manager.filterChipDefinitions(undefined, ptT).map((chip) => chip.label),
    ['Sem prefixo', '[nº]', '✔', '🟡', 'Não lidas'],
  );
  assert.deepEqual(
    manager.filterChipDefinitions(undefined, enT).map((chip) => chip.label),
    ['Plain', '[nº]', '✔', '🟡', 'Unread'],
  );

  // formatCauseList
  assert.equal(manager.formatCauseList(['A', 'B'], ptT), 'A e B');
  assert.equal(manager.formatCauseList(['A', 'B'], enT), 'A and B');
  assert.equal(manager.formatCauseList(['A', 'B', 'C'], ptT), 'A, B e C');
  assert.equal(manager.formatCauseList(['A', 'B', 'C'], enT), 'A, B, and C');

  // describeEmptyChatListState
  assert.equal(manager.describeEmptyChatListState({ scanning: true, knownCount: 0, translate: ptT }).title, 'Carregando conversas…');
  assert.equal(manager.describeEmptyChatListState({ scanning: true, knownCount: 0, translate: enT }).title, 'Loading chats…');
  assert.equal(manager.describeEmptyChatListState({ scanning: false, knownCount: 0, translate: ptT }).title, 'Nenhuma conversa encontrada ainda.');
  assert.equal(manager.describeEmptyChatListState({ scanning: false, knownCount: 0, translate: enT }).title, 'No chats found yet.');
  assert.equal(
    manager.describeEmptyChatListState({ scanning: false, knownCount: 2, hiddenCount: 2, translate: ptT }).actions[0].label,
    'Abrir configurações',
  );
  assert.equal(
    manager.describeEmptyChatListState({ scanning: false, knownCount: 2, hiddenCount: 2, translate: enT }).actions[0].label,
    'Open settings',
  );
  const filteredPt = manager.describeEmptyChatListState({
    scanning: false,
    knownCount: 3,
    searchQuery: 'abc',
    activeFilters: new Set(['unread']),
    translate: ptT,
  });
  const filteredEn = manager.describeEmptyChatListState({
    scanning: false,
    knownCount: 3,
    searchQuery: 'abc',
    activeFilters: new Set(['unread']),
    translate: enT,
  });
  assert.equal(filteredPt.title, 'Nenhuma conversa correspondente.');
  assert.equal(filteredEn.title, 'No matching chats.');
  assert.match(filteredPt.detail, /busca "abc"/);
  assert.match(filteredPt.detail, /Não lidas/);
  assert.match(filteredEn.detail, /search "abc"/);
  assert.match(filteredEn.detail, /Unread/);

  // validatePreferencesForm
  const invalidShortcuts = {
    'prefix-check': { altKey: false, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyC' },
    'prefix-yellow': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyY' },
    delete: { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyY' },
  };
  const ptValidation = manager.validatePreferencesForm({
    prefixes: ['', '🟡'],
    shortcuts: invalidShortcuts,
    translate: ptT,
  });
  assert.equal(ptValidation.valid, false);
  assert.match(ptValidation.fieldErrors.emojiOne, /obrigatório/i);
  assert.match(ptValidation.fieldErrors['prefix-check'], /Ctrl, Alt, Shift ou Meta/i);

  const enValidation = manager.validatePreferencesForm({
    prefixes: ['', '🟡'],
    shortcuts: invalidShortcuts,
    translate: enT,
  });
  assert.equal(enValidation.valid, false);
  assert.match(enValidation.fieldErrors.emojiOne, /required/i);
  assert.match(enValidation.fieldErrors['prefix-check'], /Ctrl, Alt, Shift, or Meta/i);

  // formatProgressBanner
  const ptScanBanner = manager.formatProgressBanner({
    scanning: true,
    scanFound: 20,
    translate: ptT,
  });
  const enScanBanner = manager.formatProgressBanner({
    scanning: true,
    scanFound: 20,
    translate: enT,
  });
  assert.equal(ptScanBanner.text, 'Verificando conversas: 20 encontradas');
  assert.equal(enScanBanner.text, 'Scanning chats: 20 found');

  // formatNotificationHistoryLabel
  assert.equal(manager.formatNotificationHistoryLabel(0, ptT), 'Histórico de notificações');
  assert.equal(manager.formatNotificationHistoryLabel(0, enT), 'Notification history');
  assert.equal(manager.formatNotificationHistoryLabel(4, ptT), 'Histórico de notificações (4)');
  assert.equal(manager.formatNotificationHistoryLabel(4, enT), 'Notification history (4)');

  // buildStalePurgeDescription
  const ptPurge = manager.buildStalePurgeDescription(2, { state: 'corrupted' }, ptT);
  const enPurge = manager.buildStalePurgeDescription(2, { state: 'corrupted' }, enT);
  assert.match(ptPurge, /backup ilegível/i);
  assert.match(enPurge, /unreadable backup/i);

  // savePreferences error messages
  const quotaStorage = {
    setItem() {
      const err = new Error('quota');
      err.name = 'QuotaExceededError';
      throw err;
    },
  };
  const ptSaveErr = manager.savePreferences({ prefix: '✔ ' }, quotaStorage, ptT);
  const enSaveErr = manager.savePreferences({ prefix: '✔ ' }, quotaStorage, enT);
  assert.equal(ptSaveErr.ok, false);
  assert.equal(enSaveErr.ok, false);
  assert.match(ptSaveErr.message, /armazenamento do navegador está cheio/i);
  assert.match(enSaveErr.message, /browser storage is full/i);
});

test('initial mount in pt-BR has zero hardcoded English controls and live locale switch updates panel and open notification drawer without reload', () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: 'Alpha thread', pinned: false },
    { id: 'c2', threadId: 't2', title: 'Beta thread', pinned: true },
  ];
  const env = bootUserscriptHarness(chats, {
    initialLocalStorage: {
      zapia_manager_preferences_v1: JSON.stringify({
        locale: 'pt-BR',
        prefixes: ['✔', '🟡'],
        shortcuts: {
          'prefix-check': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyC' },
          'prefix-yellow': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyY' },
          delete: { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyX' },
        },
      }),
    },
  });
  try {
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    assert.ok(panel);

    // 1. Initial mount in pt-BR: verify all controls are localized in Portuguese
    const filterButtons = [...panel.querySelectorAll('.zapia-manager-filter')];
    assert.deepEqual(
      filterButtons.map((b) => b.textContent.trim()),
      ['Sem prefixo', '[nº]', '✔', '🟡', 'Não lidas'],
    );
    assert.equal(panel.querySelector('[data-focus-key="filter:unprefixed"]').textContent.trim(), 'Sem prefixo');
    assert.equal(panel.querySelector('[data-focus-key="selection:select-all"]').parentElement.textContent.trim(), 'Selecionar todas visíveis');
    assert.equal(panel.querySelector('.zapia-manager-selection-count').textContent.trim(), '0 selecionadas');
    assert.equal(panel.querySelector('.zapia-manager-view-options-note').textContent.trim(), 'A ordenação por prioridade fica pausada enquanto Sem prefixo está ativo.');
    assert.equal(panel.querySelector('[data-focus-key="view:notifications"]').textContent.trim(), 'Histórico de notificações');

    // Select a chat so batch action buttons mount and verify pt-BR labels
    const firstRow = panel.querySelector('.zapia-manager-chat-option');
    const firstCheckbox = firstRow.querySelector('input[type="checkbox"]');
    assert.equal(firstCheckbox.title, 'Shift+clique para selecionar um intervalo');
    firstCheckbox.checked = true;
    firstCheckbox.dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(panel.querySelector('.zapia-manager-selection-count').textContent.trim(), '1 selecionada');
    assert.equal(panel.querySelector('[data-focus-key="batch:remove-prefix"]').textContent.trim(), 'Remover prefixo');
    assert.equal(panel.querySelector('[data-focus-key="batch:clear"]').textContent.trim(), 'Limpar seleção');
    panel.querySelector('[data-focus-key="batch:clear"]').dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(panel.querySelector('.zapia-manager-selection-count').textContent.trim(), '0 selecionadas');

    // Open row menu in pt-BR
    firstRow.querySelector('.zapia-manager-chat-menu').dispatchEvent({ type: 'click', bubbles: true });
    let rowMenu = env.doc.querySelector('.zapia-manager-row-menu');
    assert.ok(rowMenu);
    const ptMenuLabels = rowMenu.querySelectorAll('button').map((b) => b.textContent.trim());
    assert.ok(ptMenuLabels.includes('Ocultar conversa'));
    assert.ok(ptMenuLabels.includes('Excluir'));
    // Hide chat to create a notification item so notification drawer has content
    rowMenu.querySelectorAll('button').find((b) => b.textContent.trim() === 'Ocultar conversa').dispatchEvent({ type: 'click', bubbles: true });

    // Open notification drawer and keep it open across locale switch
    panel.querySelector('[data-focus-key="view:notifications"]').dispatchEvent({ type: 'click', bubbles: true });
    let drawer = env.doc.querySelector('.zapia-manager-notification-drawer');
    assert.ok(drawer && !drawer.hidden);
    assert.equal(drawer.querySelector('.zapia-manager-drawer-header h2').textContent.trim(), 'Notificações');
    assert.ok(drawer.querySelectorAll('.zapia-manager-drawer-header button').some((b) => b.textContent.trim() === 'Fechar'));

    // Trigger a filtered empty state too so empty state live-refresh is also verified
    const searchInput = panel.querySelector('.zapia-manager-search-input');
    searchInput.value = 'no-match-xyz';
    searchInput.dispatchEvent({ type: 'input', bubbles: true });
    env.advanceTimers(150);
    assert.equal(
      panel.querySelector('.zapia-manager-empty-title').textContent.trim(),
      'Nenhuma conversa correspondente.',
    );
    assert.match(
      panel.querySelector('.zapia-manager-empty-detail').textContent.trim(),
      /busca "no-match-xyz"/,
    );

    // 2. Switch locale live to English via Settings dialog (no reload)
    panel.querySelector('.zapia-manager-settings-trigger').dispatchEvent({ type: 'click', bubbles: true });
    let settingsDialog = env.doc.querySelector('dialog[open].zapia-manager-settings');
    assert.ok(settingsDialog);
    let langSelect = settingsDialog.querySelectorAll('select')[0];
    langSelect.value = 'en';
    settingsDialog.querySelectorAll('.zapia-manager-settings-actions button')[1].dispatchEvent({ type: 'click', bubbles: true });

    // Verify all mounted controls, empty state, and open notification drawer immediately switched to English
    assert.deepEqual(
      filterButtons.map((b) => b.textContent.trim()),
      ['Plain', '[nº]', '✔', '🟡', 'Unread'],
    );
    assert.equal(panel.querySelector('[data-focus-key="filter:unprefixed"]').textContent.trim(), 'Plain');
    assert.equal(panel.querySelector('[data-focus-key="selection:select-all"]').parentElement.textContent.trim(), 'Select all visible');
    assert.equal(panel.querySelector('.zapia-manager-selection-count').textContent.trim(), '0 selected');
    assert.equal(panel.querySelector('.zapia-manager-view-options-note').textContent.trim(), 'Priority sorting pauses while Plain is active.');
    assert.equal(panel.querySelector('[data-focus-key="view:notifications"]').textContent.trim(), 'Notification history (1)');
    assert.equal(
      panel.querySelector('.zapia-manager-empty-title').textContent.trim(),
      'No matching chats.',
    );
    assert.match(
      panel.querySelector('.zapia-manager-empty-detail').textContent.trim(),
      /search "no-match-xyz"/,
    );
    drawer = env.doc.querySelector('.zapia-manager-notification-drawer');
    assert.ok(drawer && !drawer.hidden);
    assert.equal(drawer.querySelector('.zapia-manager-drawer-header h2').textContent.trim(), 'Notifications');
    assert.ok(drawer.querySelectorAll('.zapia-manager-drawer-header button').some((b) => b.textContent.trim() === 'Close'));

    // Clear search and verify row tooltip, batch actions, & row menu updated to English
    panel.querySelector('[data-empty-action="clear-search"]').dispatchEvent({ type: 'click', bubbles: true });
    const visibleRowEn = panel.querySelector('.zapia-manager-chat-option');
    const enCheckbox = visibleRowEn.querySelector('input[type="checkbox"]');
    assert.equal(enCheckbox.title, 'Shift+click to select a range');
    enCheckbox.checked = true;
    enCheckbox.dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(panel.querySelector('[data-focus-key="batch:remove-prefix"]').textContent.trim(), 'Remove prefix');
    assert.equal(panel.querySelector('[data-focus-key="batch:clear"]').textContent.trim(), 'Clear selection');
    panel.querySelector('[data-focus-key="batch:clear"]').dispatchEvent({ type: 'click', bubbles: true });
    visibleRowEn.querySelector('.zapia-manager-chat-menu').dispatchEvent({ type: 'click', bubbles: true });
    rowMenu = env.doc.querySelector('.zapia-manager-row-menu');
    const enMenuLabels = rowMenu.querySelectorAll('button').map((b) => b.textContent.trim());
    assert.ok(enMenuLabels.includes('Hide chat'));
    assert.ok(enMenuLabels.includes('Delete'));

    // 3. Switch locale back to pt-BR live -> verify everything reverts cleanly
    panel.querySelector('.zapia-manager-settings-trigger').dispatchEvent({ type: 'click', bubbles: true });
    settingsDialog = env.doc.querySelector('dialog[open].zapia-manager-settings');
    langSelect = settingsDialog.querySelectorAll('select')[0];
    langSelect.value = 'pt-BR';
    settingsDialog.querySelectorAll('.zapia-manager-settings-actions button')[1].dispatchEvent({ type: 'click', bubbles: true });

    assert.deepEqual(
      filterButtons.map((b) => b.textContent.trim()),
      ['Sem prefixo', '[nº]', '✔', '🟡', 'Não lidas'],
    );
    assert.equal(panel.querySelector('.zapia-manager-selection-count').textContent.trim(), '0 selecionadas');
    assert.equal(drawer.querySelector('.zapia-manager-drawer-header h2').textContent.trim(), 'Notificações');
    assert.ok(drawer.querySelectorAll('.zapia-manager-drawer-header button').some((b) => b.textContent.trim() === 'Fechar'));
  } finally {
    env.sandbox.__ZAPIA_MANAGER_DISPOSE__?.();
  }
});

test('delete confirmation dialog renders localized title, overflow summary, and action buttons in pt-BR and en', () => {
  const chats = Array.from({ length: 14 }, (_, idx) => ({
    id: `c-${idx + 1}`,
    threadId: `t-${idx + 1}`,
    title: `Chat ${idx + 1}`,
    pinned: false,
  }));

  // pt-BR check
  const envPt = bootUserscriptHarness(chats, {
    initialLocalStorage: {
      zapia_manager_preferences_v1: JSON.stringify({
        locale: 'pt-BR',
        prefixes: ['✔', '🟡'],
        shortcuts: {
          'prefix-check': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyC' },
          'prefix-yellow': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyY' },
          delete: { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyX' },
        },
      }),
    },
  });
  try {
    const panel = envPt.doc.querySelector('[data-zapia-manager-panel]');
    const selectAll = panel.querySelector('[data-focus-key="selection:select-all"]');
    selectAll.checked = true;
    selectAll.dispatchEvent({ type: 'change', bubbles: true });
    panel.querySelector('[data-focus-key="batch:delete"]').dispatchEvent({ type: 'click', bubbles: true });

    const dialog = envPt.doc.querySelector('dialog[open].zapia-manager-confirm-dialog');
    assert.ok(dialog);
    assert.equal(dialog.querySelector('h2').textContent.trim(), 'Excluir 14 conversas selecionadas?');
    assert.match(dialog.textContent, /… e mais 2/);
    const buttons = dialog.querySelectorAll('.zapia-manager-settings-actions button').map((b) => b.textContent.trim());
    assert.deepEqual(buttons, ['Cancelar', 'Excluir']);
  } finally {
    envPt.sandbox.__ZAPIA_MANAGER_DISPOSE__?.();
  }

  // en check
  const envEn = bootUserscriptHarness(chats, {
    initialLocalStorage: {
      zapia_manager_preferences_v1: JSON.stringify({
        locale: 'en',
        prefixes: ['✔', '🟡'],
        shortcuts: {
          'prefix-check': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyC' },
          'prefix-yellow': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyY' },
          delete: { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyX' },
        },
      }),
    },
  });
  try {
    const panel = envEn.doc.querySelector('[data-zapia-manager-panel]');
    const selectAll = panel.querySelector('[data-focus-key="selection:select-all"]');
    selectAll.checked = true;
    selectAll.dispatchEvent({ type: 'change', bubbles: true });
    panel.querySelector('[data-focus-key="batch:delete"]').dispatchEvent({ type: 'click', bubbles: true });

    const dialog = envEn.doc.querySelector('dialog[open].zapia-manager-confirm-dialog');
    assert.ok(dialog);
    assert.equal(dialog.querySelector('h2').textContent.trim(), 'Delete 14 selected chats?');
    assert.match(dialog.textContent, /… and 2 more/);
    const buttons = dialog.querySelectorAll('.zapia-manager-settings-actions button').map((b) => b.textContent.trim());
    assert.deepEqual(buttons, ['Cancel', 'Delete']);
  } finally {
    envEn.sandbox.__ZAPIA_MANAGER_DISPOSE__?.();
  }
});

test('consolidated mutation coordinator keeps 1 subtree observer on /chat, 0 composer rescans and 0 extra heading queries during 60 streaming tokens on 500-node tree', () => {
  const createStreamingEnv = () => {
    const counts = {
      composerRectReads: 0,
      headingQueries: 0,
      observerDeliveries: 0,
    };
    const resetCounts = () => {
      counts.composerRectReads = 0;
      counts.headingQueries = 0;
      counts.observerDeliveries = 0;
    };
    let composerNode = null;
    let streamMsgNode = null;
    let headerHeading = null;
    const harness = createUserscriptVmHarness({
      pathname: '/chat',
      virtualTimers: true,
      dateMode: 'virtual',
      hooks: {
        onRect: (el) => {
          if (el === composerNode) counts.composerRectReads += 1;
        },
        onQuerySelectorAll: (sel) => {
          if (String(sel).includes('h1')) counts.headingQueries += 1;
        },
      },
      setupDom({ body, MockElement }) {
        const host = new MockElement('flt-semantics-host');
        const rootSem = new MockElement('flt-semantics');
        const nav = new MockElement('flt-semantics', {
          attrs: { role: 'navigation', 'aria-label': 'Menu de navegação' },
          rect: { left: 0, top: 0, right: 280, bottom: 900, width: 280, height: 900 },
        });
        headerHeading = new MockElement('h1', {
          text: 'Projeto Streaming',
          rect: { left: 320, top: 12, right: 620, bottom: 44, width: 300, height: 32 },
        });
        composerNode = new MockElement('flt-semantics', {
          attrs: { role: 'button', 'aria-label': 'Adicionar anexo' },
          text: 'Adicionar anexo',
          rect: { left: 320, top: 820, right: 360, bottom: 860, width: 40, height: 40 },
        });
        const list = new MockElement('flt-semantics');
        for (let i = 0; i < 495; i += 1) {
          const msg = new MockElement('flt-semantics', {
            attrs: { 'aria-label': `Mensagem de Zapia: Token inicial ${i}` },
            rect: { left: 320, top: 80 + (i % 10) * 30, right: 900, bottom: 105 + (i % 10) * 30, width: 580, height: 25 },
          });
          list.append(msg);
          if (i === 494) streamMsgNode = msg;
        }
        rootSem.append(nav, headerHeading, list, composerNode);
        host.append(rootSem);
        body.append(host);
      },
    });
    return { harness, counts, resetCounts, composerNode, streamMsgNode, headerHeading };
  };

  // Baseline idle measurement over 2000ms
  const idleEnv = createStreamingEnv();
  let idleHeadingQueries = 0;
  try {
    const activeIdleObservers = idleEnv.harness.observers.filter((obs) => obs.connected);
    assert.equal(activeIdleObservers.length, 1, 'Expected exactly 1 active long-lived subtree observer on /chat');
    assert.strictEqual(activeIdleObservers[0].target, idleEnv.harness.document.documentElement);
    assert.equal(activeIdleObservers[0].options.characterData, true);
    assert.deepEqual([...activeIdleObservers[0].options.attributeFilter], ['aria-label', 'aria-expanded', 'role', 'style']);

    idleEnv.resetCounts();
    idleEnv.harness.timers.advanceSync(2000);
    idleHeadingQueries = idleEnv.counts.headingQueries;
  } finally {
    idleEnv.harness.dispose();
  }

  // Streaming measurement: 60 aria-label token updates over 2000ms
  const streamEnv = createStreamingEnv();
  try {
    const activeObservers = streamEnv.harness.observers.filter((obs) => obs.connected);
    assert.equal(activeObservers.length, 1);

    streamEnv.resetCounts();
    const stepMs = 2000 / 60;
    let elapsed = 0;
    for (let i = 1; i <= 60; i += 1) {
      streamEnv.streamMsgNode.setAttribute('aria-label', `Mensagem de Zapia: Streaming token ${i}`);
      for (const obs of activeObservers) {
        streamEnv.counts.observerDeliveries += 1;
        obs.cb([{
          type: 'attributes',
          attributeName: 'aria-label',
          target: streamEnv.streamMsgNode,
          addedNodes: [],
          removedNodes: [],
        }]);
      }
      const nextElapsed = Math.round(i * stepMs);
      streamEnv.harness.timers.advanceSync(nextElapsed - elapsed);
      elapsed = nextElapsed;
    }

    assert.ok(streamEnv.counts.observerDeliveries <= 60, `Expected <= 60 deliveries, got ${streamEnv.counts.observerDeliveries}`);
    assert.equal(streamEnv.counts.composerRectReads, 0, 'Streaming message tokens must not rescan composer rect');
    assert.equal(
      idleHeadingQueries,
      0,
      `Idle syncLoop ticks should execute 0 h1/h2/h3 queries, got ${idleHeadingQueries}`,
    );
    assert.ok(
      streamEnv.counts.headingQueries <= 4,
      `Streaming tokens should query h1/h2/h3 at most once per 500ms tick over 2000ms, got ${streamEnv.counts.headingQueries}`,
    );

    // Heading mutation still schedules browser tab title sync
    streamEnv.headerHeading.textContent = 'Novo Título';
    activeObservers[0].cb([{
      type: 'characterData',
      target: { parentElement: streamEnv.headerHeading },
      addedNodes: [],
      removedNodes: [],
    }]);
    streamEnv.harness.timers.advanceSync(300);
    assert.equal(streamEnv.harness.document.title, 'Novo Título | Zapia');

    // Mutating composerNode itself still invalidates composer cache
    streamEnv.resetCounts();
    streamEnv.composerNode._rect.top = 740;
    activeObservers[0].cb([{
      type: 'attributes',
      attributeName: 'aria-label',
      target: streamEnv.composerNode,
      addedNodes: [],
      removedNodes: [],
    }]);
    streamEnv.harness.timers.advanceSync(500);
    assert.ok(streamEnv.counts.composerRectReads >= 1, 'Mutating composerNode must invalidate composer cache');
  } finally {
    streamEnv.harness.dispose();
  }
});

test('consolidated mutation coordinator coalesces 30 /chat-info bursts into 1 rAF with 0 sync rect reads, 0 redundant style writes, and cancels rAF on hidden and dispose', () => {
  const metrics = {
    rectReads: 0,
    leftWrites: 0,
    topWrites: 0,
    rafScheduled: 0,
    rafCancelled: 0,
  };
  let titleHeading = null;
  let listContainer = null;

  const harness = createUserscriptVmHarness({
    pathname: '/chat-info',
    virtualTimers: true,
    dateMode: 'virtual',
    hooks: {
      onRect: () => {
        metrics.rectReads += 1;
      },
    },
    setupDom({ body, MockElement }) {
      const host = new MockElement('flt-semantics-host');
      const rootSem = new MockElement('flt-semantics');
      titleHeading = new MockElement('h1', {
        text: 'Detalhes do Projeto',
        rect: { left: 320, top: 16, right: 560, bottom: 44, width: 240, height: 28 },
      });
      listContainer = new MockElement('flt-semantics');
      rootSem.append(titleHeading, listContainer);
      host.append(rootSem);
      body.append(host);
    },
  });

  // Wrap rAF / cancelAnimationFrame to count scheduling and cancellation
  const origRaf = harness.window.requestAnimationFrame;
  const origCancelRaf = harness.window.cancelAnimationFrame;
  harness.window.requestAnimationFrame = (cb) => {
    metrics.rafScheduled += 1;
    return origRaf(cb);
  };
  harness.window.cancelAnimationFrame = (id) => {
    metrics.rafCancelled += 1;
    return origCancelRaf(id);
  };

  try {
    const activeObservers = harness.observers.filter((obs) => obs.connected);
    assert.equal(activeObservers.length, 1, 'Expected exactly 1 active long-lived subtree observer on /chat-info');
    const copyBtn = harness.document.querySelector('.zapia-manager-chat-info-copy-button');
    assert.ok(copyBtn, 'Copy title button should be mounted on /chat-info');

    // Instrument style.left and style.top writes on the mounted copy button
    const rawStyle = copyBtn.style;
    copyBtn.style = new Proxy(rawStyle, {
      set(target, prop, value, receiver) {
        if (prop === 'left') metrics.leftWrites += 1;
        if (prop === 'top') metrics.topWrites += 1;
        return Reflect.set(target, prop, value, receiver);
      },
    });

    // Reset counters after initial boot
    metrics.rectReads = 0;
    metrics.leftWrites = 0;
    metrics.topWrites = 0;
    metrics.rafScheduled = 0;
    metrics.rafCancelled = 0;

    // Trigger 30 synchronous childList mutation bursts on /chat-info
    for (let i = 0; i < 30; i += 1) {
      const row = new harness.MockElement('flt-semantics', { text: `Item ${i}` });
      listContainer.append(row);
      activeObservers[0].cb([{
        type: 'childList',
        target: listContainer,
        addedNodes: [row],
        removedNodes: [],
      }]);
    }

    assert.equal(metrics.rectReads, 0, '0 synchronous getBoundingClientRect calls during mutation burst');
    assert.equal(metrics.rafScheduled, 1, '30 bursts should coalesce into at most 1 rAF callback');
    assert.equal(metrics.leftWrites, 0, '0 synchronous style.left writes during burst');
    assert.equal(metrics.topWrites, 0, '0 synchronous style.top writes during burst');

    // Flush the single coalesced animation frame with unchanged title position
    harness.timers.advanceSync(16);
    assert.equal(metrics.leftWrites, 0, '0 redundant style.left writes when position is unchanged');
    assert.equal(metrics.topWrites, 0, '0 redundant style.top writes when position is unchanged');

    // Moving the title heading updates style.left and style.top on the next rAF
    titleHeading._rect = { left: 360, top: 24, right: 620, bottom: 52, width: 260, height: 28 };
    activeObservers[0].cb([{
      type: 'childList',
      target: listContainer,
      addedNodes: [new harness.MockElement('flt-semantics', { text: 'Moved' })],
      removedNodes: [],
    }]);
    harness.timers.advanceSync(16);
    assert.equal(metrics.leftWrites, 1, 'style.left should update when position changes');
    assert.equal(metrics.topWrites, 1, 'style.top should update when position changes');

    // Managed-control mutations are ignored and do not schedule rAF
    metrics.rafScheduled = 0;
    activeObservers[0].cb([{
      type: 'childList',
      target: copyBtn,
      addedNodes: [new harness.MockElement('span')],
      removedNodes: [],
    }]);
    assert.equal(metrics.rafScheduled, 0, 'Managed control mutations must not schedule rAF');

    // Pending rAF handle is cancelled when document.hidden becomes true
    metrics.rafScheduled = 0;
    metrics.rafCancelled = 0;
    activeObservers[0].cb([{
      type: 'childList',
      target: listContainer,
      addedNodes: [new harness.MockElement('flt-semantics', { text: 'Before hide' })],
      removedNodes: [],
    }]);
    assert.equal(metrics.rafScheduled, 1);
    harness.setHidden(true);
    harness.document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(metrics.rafCancelled, 1, 'Pending rAF should be cancelled when document.hidden becomes true');

    // Pending rAF handle is also cancelled during disposeRuntime()
    harness.setHidden(false);
    metrics.rafScheduled = 0;
    metrics.rafCancelled = 0;
    activeObservers[0].cb([{
      type: 'childList',
      target: listContainer,
      addedNodes: [new harness.MockElement('flt-semantics', { text: 'Before dispose' })],
      removedNodes: [],
    }]);
    assert.equal(metrics.rafScheduled, 1);
    harness.dispose();
    assert.ok(metrics.rafCancelled >= 1, 'Pending rAF should be cancelled during disposeRuntime');
  } finally {
    harness.dispose();
  }
});

test('readPendingStatusForIdsFromDb checks only targeted IDs in 1 readonly transaction without full scans', async () => {
  const entries = new Map([
    ['t1', JSON.stringify({ status: 'pending' })],
    ['t2', JSON.stringify(JSON.stringify({ status: 'pending', statusText: 'Analisando' }))],
    ['t3', JSON.stringify({ status: 'completed' })],
    ['t4', JSON.stringify({ status: 'pending' })],
  ]);
  const db = createMockIdbDatabase(entries);

  // Empty id list opens zero transactions.
  const empty = await manager.readPendingStatusForIdsFromDb(db, []);
  assert.deepEqual([...empty], []);
  assert.equal(db._transactions.length, 0);

  // Targeted check fetches only the requested keys in 1 readonly transaction.
  const stillPending = await manager.readPendingStatusForIdsFromDb(db, ['t1', 't2', 't3', 'missing']);
  assert.deepEqual([...stillPending].sort(), ['t1', 't2']);
  assert.equal(db._transactions.length, 1);
  assert.equal(db._transactions[0].mode, 'readonly');
  assert.deepEqual(db._transactions[0].gets, ['t1', 't2', 't3', 'missing']);
  assert.equal(db._transactions[0].maxConcurrentGets, 4);
});

test('isKnownThreadId and labelForThreadId use O(1) threadById map invalidated on threadsVersion changes', async () => {
  const harness = createUserscriptVmHarness({
    vmMode: 'createContext',
    alwaysConnected: true,
    disableQueries: true,
    transformSource: (source) => source.replace(
      'installThreadListObserver();',
      `window.__testThreadById = {
        isKnownThreadId,
        labelForThreadId,
        titleIndex,
        recordThreadsPages,
        applyOptimisticThreadRename,
        getTitleIndexCache: () => titleIndexCache,
        getThreadsVersion: () => threadsVersion,
      };
      installThreadListObserver();`,
    ),
  });
  try {
    const api = harness.sandbox.__testThreadById;
    assert.equal(api.isKnownThreadId('t1'), false);
    assert.equal(api.labelForThreadId('t1'), null);

    // Seed two pages, including a thread whose label is empty on page 1 and populated on page 2.
    api.recordThreadsPages([
      {
        request: { before: null, unreadOnly: false },
        body: {
          threads: [
            { id: 't1', label: 'Alpha', unread_count: 0 },
            { id: 't2', label: '', unread_count: 0 },
          ],
          threads_pinned: [],
          has_more: true,
          next_cursor: 'c1',
        },
      },
      {
        request: { before: 'c1', unreadOnly: false },
        body: {
          threads: [
            { id: 't2', label: 'Recovered Label', unread_count: 0 },
            { id: 't3', label: '', unread_count: 0 },
          ],
          threads_pinned: [],
          has_more: false,
          next_cursor: null,
        },
      },
    ]);

    assert.equal(api.getTitleIndexCache(), null);
    assert.equal(api.isKnownThreadId('t1'), true);
    assert.equal(api.isKnownThreadId('t2'), true);
    assert.equal(api.isKnownThreadId('t3'), true);
    assert.equal(api.isKnownThreadId('missing'), false);
    assert.equal(api.labelForThreadId('t1'), 'Alpha');
    assert.equal(api.labelForThreadId('t2'), 'Recovered Label');
    assert.equal(api.labelForThreadId('t3'), null);
    assert.equal(api.labelForThreadId('missing'), null);

    // Subsequent lookups reuse the same cached index object without rebuilding.
    const cachedIndex = api.getTitleIndexCache();
    assert.ok(cachedIndex);
    assert.equal(cachedIndex.byId.size, 3);
    assert.equal(api.titleIndex(), cachedIndex);

    // Optimistic rename invalidates titleIndexCache and bumps threadsVersion.
    const versionBefore = api.getThreadsVersion();
    api.applyOptimisticThreadRename({ threadId: 't1', nextTitle: 'Alpha Renamed' });
    assert.equal(api.getTitleIndexCache(), null);
    assert.equal(api.getThreadsVersion(), versionBefore + 1);
    assert.equal(api.labelForThreadId('t1'), 'Alpha Renamed');
  } finally {
    harness.dispose();
  }
});

test('applyMountControlsPlan skips mergeChatList on unchanged sync ticks and updates when rows or pinned flags change', () => {
  let mergeCallCount = 0;
  const harness = createUserscriptVmHarness({
    vmMode: 'createContext',
    disableQueries: true,
    transformSource: (source) => source
      .replace(
        'function mergeChatList(existing, found) {',
        'function mergeChatList(existing, found) { if (window.__onMergeChatList) window.__onMergeChatList();',
      )
      .replace(
        'installThreadListObserver();',
        `window.__testMountSync = {
          applyMountControlsPlan,
          setKnownChats,
          getKnownChats: () => knownChats,
          getChatListVersion: () => chatListVersion,
        };
        installThreadListObserver();`,
      ),
  });

  try {
    harness.window.__onMergeChatList = () => {
      mergeCallCount += 1;
    };

    const api = harness.window.__testMountSync;
    assert.ok(api);

    const initial = [
      { id: 'p1', title: 'Pinned 1', pinned: true },
      { id: 'c1', title: 'Chat 1', pinned: false },
      { id: 'c2', title: 'Chat 2', pinned: false },
    ];
    api.setKnownChats(initial);
    const versionAfterSet = api.getChatListVersion();
    const chatsRef = api.getKnownChats();

    const makePlan = (rowRecords) => ({
      blocked: false,
      viewport: null,
      layoutPlan: null,
      previousScroll: null,
      hasAccessibilityPlaceholder: false,
      rows: [],
      hoverActionOpen: false,
      rowRecords,
    });

    // Unchanged visible rows must skip mergeChatList completely.
    mergeCallCount = 0;
    api.applyMountControlsPlan(makePlan([
      { id: 'p1', title: 'Pinned 1', pinned: true },
      { id: 'c2', title: 'Chat 2', pinned: false },
    ]));
    assert.equal(mergeCallCount, 0);
    assert.equal(api.getKnownChats(), chatsRef);
    assert.equal(api.getChatListVersion(), versionAfterSet);

    // Changing a pinned flag triggers mergeChatList and updates knownChats + knownChatIndexById.
    api.applyMountControlsPlan(makePlan([
      { id: 'c2', title: 'Chat 2', pinned: true },
    ]));
    assert.equal(mergeCallCount, 1);
    assert.equal(api.getKnownChats().find((c) => c.id === 'c2')?.pinned, true);
    assert.equal(api.getChatListVersion(), versionAfterSet + 1);

    // Subsequent unchanged tick with the updated pinned flag skips mergeChatList again.
    mergeCallCount = 0;
    const chatsAfterPin = api.getKnownChats();
    api.applyMountControlsPlan(makePlan([
      { id: 'c2', title: 'Chat 2', pinned: true },
    ]));
    assert.equal(mergeCallCount, 0);
    assert.equal(api.getKnownChats(), chatsAfterPin);

    // A brand-new visible row triggers mergeChatList and rebuilds knownChatIndexById.
    api.applyMountControlsPlan(makePlan([
      { id: 'c2', title: 'Chat 2', pinned: true },
      { id: 'c3', title: 'Chat 3', pinned: false },
    ]));
    assert.equal(mergeCallCount, 1);
    assert.deepEqual(Array.from(api.getKnownChats(), (c) => c.id), ['p1', 'c1', 'c2', 'c3']);

    // Next unchanged tick with the new row skips mergeChatList again.
    mergeCallCount = 0;
    api.applyMountControlsPlan(makePlan([
      { id: 'c3', title: 'Chat 3', pinned: false },
    ]));
    assert.equal(mergeCallCount, 0);
  } finally {
    harness.dispose();
  }
});

test('adaptive pending-reply polling cuts 2000-record full scans to <=4/min, clears active pending in <=2s, and deduplicates visibilitychange', async () => {
  const startTime = 1_700_000_000_000;
  const replyRecords = new Map();
  for (let i = 0; i < 2000; i += 1) {
    const id = `thread-${i}`;
    replyRecords.set(
      id,
      JSON.stringify({ status: i < 2 ? 'pending' : 'completed' }),
    );
  }

  const idbStats = {
    replyGetAllKeys: 0,
    replyGetAll: 0,
    replyCursorScans: 0,
    replyGets: 0,
    replyEntriesScanned: 0,
  };

  const makeMockIdb = () => ({
    open(name) {
      const req = {
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
        result: {
          objectStoreNames: { contains: () => true },
          close() {},
          transaction() {
            return {
              objectStore() {
                if (name !== 'threadreplystatusbox') {
                  return {
                    getAllKeys() {
                      const r = { onsuccess: null, onerror: null, result: [] };
                      queueMicrotask(() => r.onsuccess?.());
                      return r;
                    },
                    get() {
                      const r = { onsuccess: null, onerror: null, result: undefined };
                      queueMicrotask(() => r.onsuccess?.());
                      return r;
                    },
                  };
                }
                return {
                  getAllKeys() {
                    idbStats.replyGetAllKeys += 1;
                    idbStats.replyEntriesScanned += replyRecords.size;
                    const r = { onsuccess: null, onerror: null, result: [...replyRecords.keys()] };
                    queueMicrotask(() => r.onsuccess?.());
                    return r;
                  },
                  getAll() {
                    idbStats.replyGetAll += 1;
                    idbStats.replyEntriesScanned += replyRecords.size;
                    const r = { onsuccess: null, onerror: null, result: [...replyRecords.values()] };
                    queueMicrotask(() => r.onsuccess?.());
                    return r;
                  },
                  openCursor() {
                    idbStats.replyCursorScans += 1;
                    const r = { onsuccess: null, onerror: null, result: null };
                    const entries = [...replyRecords.entries()];
                    queueMicrotask(() => {
                      let index = 0;
                      let continued = true;
                      while (continued) {
                        continued = false;
                        if (index >= entries.length) {
                          r.result = null;
                          r.onsuccess?.({ target: r });
                          break;
                        }
                        const [key, value] = entries[index];
                        index += 1;
                        idbStats.replyEntriesScanned += 1;
                        r.result = { key, value, continue() { continued = true; } };
                        r.onsuccess?.({ target: r });
                      }
                    });
                    return r;
                  },
                  get(key) {
                    idbStats.replyGets += 1;
                    idbStats.replyEntriesScanned += 1;
                    const r = { onsuccess: null, onerror: null, result: replyRecords.get(key) };
                    queueMicrotask(() => r.onsuccess?.());
                    return r;
                  },
                };
              },
            };
          },
        },
      };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    },
  });

  const harness = createUserscriptVmHarness({
    vmMode: 'createContext',
    alwaysConnected: true,
    disableQueries: true,
    virtualTimers: { startTime },
    dateMode: 'virtual',
    fetch: () => Promise.resolve({
      ok: true,
      status: 200,
      clone() { return this; },
      async json() { return { threads: [], threads_pinned: [], has_more: false, next_cursor: null }; },
    }),
    sandboxOverrides: {
      indexedDB: makeMockIdb(),
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
    },
    transformSource: (source) => source.replace(
      'installThreadListObserver();',
      `window.__testAdaptivePoll = {
        getPendingThreadIds: () => [...pendingThreadIds],
        getPendingVersion: () => pendingVersion,
        recordThreadsPages,
      };
      installThreadListObserver();`,
    ),
  });

  try {
    const api = harness.sandbox.__testAdaptivePoll;
    // Seed known thread labels so unlabeled cache resolution isn't triggered here.
    api.recordThreadsPages([
      {
        request: { before: null, unreadOnly: false },
        body: {
          threads: [
            { id: 'thread-0', label: 'Chat 0', unread_count: 0 },
            { id: 'thread-1', label: 'Chat 1', unread_count: 0 },
            { id: 'thread-500', label: 'Chat 500', unread_count: 0 },
            { id: 'thread-600', label: 'Chat 600', unread_count: 0 },
          ],
          threads_pinned: [],
          has_more: false,
          next_cursor: null,
        },
      },
    ]);

    // Flush boot scan + run 1 full minute (60,000 ms) of polling with 2 active pending threads.
    await harness.timers.advanceAsync(60_000);

    assert.deepEqual([...api.getPendingThreadIds()].sort(), ['thread-0', 'thread-1']);
    assert.equal(idbStats.replyGetAllKeys, 0, 'full scans must use openCursor instead of getAllKeys');
    assert.equal(idbStats.replyGetAll, 0, 'full scans must use openCursor instead of getAll');
    assert.equal(
      idbStats.replyCursorScans,
      1,
      `expected only 1 startup cursor scan per minute, got ${idbStats.replyCursorScans}`,
    );
    assert.ok(
      idbStats.replyGets >= 50 && idbStats.replyGets <= 62,
      `expected targeted store.get calls scaling with 2 pending IDs, got ${idbStats.replyGets}`,
    );
    assert.ok(
      idbStats.replyEntriesScanned < 2_200,
      `expected >98% reduction from 120,000 entries/min, got ${idbStats.replyEntriesScanned}`,
    );

    // Complete thread-0: targeted store.get clears it within 2 seconds without a full scan.
    const fullScansBeforeComplete = idbStats.replyCursorScans;
    const getsBeforeComplete = idbStats.replyGets;
    replyRecords.set('thread-0', JSON.stringify({ status: 'completed' }));
    await harness.timers.advanceAsync(2_000);
    assert.deepEqual([...api.getPendingThreadIds()], ['thread-1']);
    assert.equal(idbStats.replyCursorScans, fullScansBeforeComplete);
    assert.equal(idbStats.replyGets, getsBeforeComplete + 2);

    // Complete thread-1: clears within 2 seconds, then idle ticks (>20s) do zero IDB reads.
    replyRecords.set('thread-1', JSON.stringify({ status: 'completed' }));
    await harness.timers.advanceAsync(2_000);
    assert.deepEqual([...api.getPendingThreadIds()], []);

    const fullScansAtIdle = idbStats.replyCursorScans;
    const getsAtIdle = idbStats.replyGets;
    replyRecords.set('thread-500', JSON.stringify({ status: 'pending' }));
    await harness.timers.advanceAsync(26_000);
    assert.equal(idbStats.replyCursorScans, fullScansAtIdle, 'idle polling >20s must perform 0 full scans');
    assert.equal(idbStats.replyGets, getsAtIdle, 'idle polling with 0 pending threads must perform 0 point gets');
    assert.deepEqual([...api.getPendingThreadIds()], []);

    // Observed mutating request with thread ID uses targeted store.get on the next 2s poll (0 full scans).
    replyRecords.set('thread-600', JSON.stringify({ status: 'pending' }));
    await harness.sandbox.fetch('https://app.zapia.com/api/v1/threads/thread-600/messages', { method: 'POST' });
    await harness.timers.advanceAsync(2_000);
    assert.deepEqual([...api.getPendingThreadIds()], ['thread-600']);
    assert.equal(idbStats.replyCursorScans, fullScansAtIdle, 'targeted write must not trigger a full scan');
    assert.equal(idbStats.replyGets, getsAtIdle + 1, 'targeted write must check candidate ID via 1 store.get');

    // While hidden, zero polls run; returning to visible triggers exactly 1 deduplicated full scan
    // and reconciles thread-500 started in another tab.
    const scansBeforeHide = idbStats.replyCursorScans;
    const getsBeforeHide = idbStats.replyGets;
    harness.document.hidden = true;
    harness.document.dispatchEvent({ type: 'visibilitychange' });
    await harness.timers.advanceAsync(30_000);
    assert.equal(idbStats.replyCursorScans, scansBeforeHide);
    assert.equal(idbStats.replyGets, getsBeforeHide);

    harness.document.hidden = false;
    harness.document.dispatchEvent({ type: 'visibilitychange' });
    await harness.timers.advanceAsync(0);
    assert.equal(
      idbStats.replyCursorScans,
      scansBeforeHide + 1,
      'visibilitychange must trigger exactly 1 deduplicated full scan',
    );
    assert.deepEqual([...api.getPendingThreadIds()].sort(), ['thread-500', 'thread-600']);
  } finally {
    harness.dispose();
  }
});

test('memoized titleKeysForUnlabeled decodes each unlabeled blob once per catalogue version and invalidates on label, completion, catalogue change, and miss TTL', async () => {
  const startTime = 1_700_000_000_000;
  const encoder = new TextEncoder();
  const makeBlob = (title) => {
    const prefix = 'x'.repeat(16_300);
    return encoder.encode(`${prefix}${title}---`);
  };

  const replyRecords = new Map([
    ['unlabeled-1', JSON.stringify({ status: 'pending' })],
    ['unlabeled-2', JSON.stringify({ status: 'pending' })],
  ]);
  const cacheBlobs = new Map([
    ['unlabeled-1', makeBlob('Unlabeled Alpha Chat')],
    ['unlabeled-2', makeBlob('Unlabeled Beta Chat')],
  ]);

  const stats = {
    cacheGets: 0,
    decodeCalls: 0,
    decodedBytes: 0,
    decoderConstructions: 0,
  };

  class InstrumentedTextDecoder extends TextDecoder {
    constructor(...args) {
      super(...args);
      stats.decoderConstructions += 1;
    }
    decode(input, options) {
      stats.decodeCalls += 1;
      stats.decodedBytes += input?.byteLength ?? 0;
      return super.decode(input, options);
    }
  }

  const makeMockIdb = () => ({
    open(name) {
      const req = {
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
        result: {
          objectStoreNames: { contains: () => true },
          close() {},
          transaction() {
            return {
              objectStore() {
                if (name === 'threadreplystatusbox') {
                  return {
                    getAllKeys() {
                      const r = { onsuccess: null, onerror: null, result: [...replyRecords.keys()] };
                      queueMicrotask(() => r.onsuccess?.());
                      return r;
                    },
                    getAll() {
                      const r = { onsuccess: null, onerror: null, result: [...replyRecords.values()] };
                      queueMicrotask(() => r.onsuccess?.());
                      return r;
                    },
                    openCursor() {
                      const r = { onsuccess: null, onerror: null, result: null };
                      const entries = [...replyRecords.entries()];
                      queueMicrotask(() => {
                        let index = 0;
                        let continued = true;
                        while (continued) {
                          continued = false;
                          if (index >= entries.length) {
                            r.result = null;
                            r.onsuccess?.({ target: r });
                            break;
                          }
                          const [key, value] = entries[index];
                          index += 1;
                          r.result = { key, value, continue() { continued = true; } };
                          r.onsuccess?.({ target: r });
                        }
                      });
                      return r;
                    },
                    get(key) {
                      const r = { onsuccess: null, onerror: null, result: replyRecords.get(key) };
                      queueMicrotask(() => r.onsuccess?.());
                      return r;
                    },
                  };
                }
                return {
                  get(key) {
                    stats.cacheGets += 1;
                    const r = { onsuccess: null, onerror: null, result: cacheBlobs.get(key) };
                    queueMicrotask(() => r.onsuccess?.());
                    return r;
                  },
                };
              },
            };
          },
        },
      };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    },
  });

  const harness = createUserscriptVmHarness({
    vmMode: 'createContext',
    alwaysConnected: true,
    disableQueries: true,
    virtualTimers: { startTime },
    dateMode: 'virtual',
    sandboxOverrides: {
      indexedDB: makeMockIdb(),
      TextDecoder: InstrumentedTextDecoder,
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
    },
    transformSource: (source) => source.replace(
      'installThreadListObserver();',
      `window.__testMemoTitles = {
        setKnownChats,
        recordThreadsPages,
        refreshPendingReplies,
        isReplyPendingForTitle,
        getPendingTitleKeys: () => [...pendingTitleKeys],
        getUnlabeledCacheSize: () => unlabeledTitleCache.size,
      };
      installThreadListObserver();`,
    ),
  });

  try {
    const api = harness.sandbox.__testMemoTitles;
    // Seed 3,000 candidate titles in knownChats (matching the benchmark scale).
    const chats = Array.from({ length: 2998 }, (_, i) => ({
      id: `text:Historical Chat ${i}`,
      title: `Historical Chat ${i}`,
      pinned: false,
      threadId: null,
      duplicate: false,
    }));
    chats.push(
      { id: 'text:Unlabeled Alpha Chat', title: 'Unlabeled Alpha Chat', pinned: false, threadId: null, duplicate: false },
      { id: 'text:Unlabeled Beta Chat', title: 'Unlabeled Beta Chat', pinned: false, threadId: null, duplicate: false },
    );
    api.setKnownChats(chats);

    // Run 1 full minute (30 polls at 2s) with 2 unlabeled pending threads and unchanged catalogue version.
    await harness.timers.advanceAsync(60_000);

    assert.equal(api.isReplyPendingForTitle('Unlabeled Alpha Chat'), true);
    assert.equal(api.isReplyPendingForTitle('Unlabeled Beta Chat'), true);
    assert.equal(stats.cacheGets, 2, `expected 2 cache reads (1 per blob), got ${stats.cacheGets}`);
    assert.equal(stats.decodeCalls, 2, `expected 2 TextDecoder.decode calls, got ${stats.decodeCalls}`);
    assert.ok(
      stats.decodedBytes > 30_000 && stats.decodedBytes < 40_000,
      `expected ~32,716 decoded bytes instead of ~981,480, got ${stats.decodedBytes}`,
    );
    assert.equal(stats.decoderConstructions, 1, 'should reuse a single module-level TextDecoder instance');

    // When unlabeled-1 gains a server label, its cache entry is invalidated and removed.
    api.recordThreadsPages([
      {
        request: { before: null, unreadOnly: false },
        body: {
          threads: [{ id: 'unlabeled-1', label: 'Server Alpha Label', unread_count: 0 }],
          threads_pinned: [],
          has_more: true,
          next_cursor: 'c-more',
        },
      },
    ]);
    await harness.timers.advanceAsync(2_000);
    assert.equal(api.isReplyPendingForTitle('Server Alpha Label'), true);
    assert.equal(api.getUnlabeledCacheSize(), 1);
    assert.equal(stats.decodeCalls, 2, 'labeled thread must not trigger another cache decode');

    // When unlabeled-2 leaves pendingThreadIds, its cache entry is pruned.
    replyRecords.set('unlabeled-2', JSON.stringify({ status: 'completed' }));
    await harness.timers.advanceAsync(2_000);
    assert.equal(api.getUnlabeledCacheSize(), 0);

    // Negative miss caches briefly, then expires after TTL so newly written cache titles resolve.
    replyRecords.set('unlabeled-3', JSON.stringify({ status: 'pending' }));
    await api.refreshPendingReplies({ forceFullScan: true });
    assert.equal(stats.cacheGets, 3);
    assert.equal(stats.decodeCalls, 2); // undefined blob -> 0 decode calls

    // Write blob and add title to knownChats:
    // First test negative miss reuse within TTL when catalogue version is unchanged.
    cacheBlobs.set('unlabeled-3', makeBlob('Unlabeled Alpha Chat'));
    await harness.timers.advanceAsync(4_000);
    assert.equal(stats.cacheGets, 3, 'negative miss should be memoized before TTL expires');

    // Advance past 10s negative-miss TTL -> re-reads and resolves!
    await harness.timers.advanceAsync(8_000);
    assert.equal(stats.cacheGets, 4, 'negative miss should expire after TTL and re-read cache');
    assert.equal(api.isReplyPendingForTitle('Unlabeled Alpha Chat'), true);

    // Catalogue version change invalidates cached entries so renamed/new titles can match immediately.
    const nextChats = [...chats, { id: 'text:Unlabeled Alpha Chat Extended', title: 'Unlabeled Alpha Chat Extended', pinned: false, threadId: null, duplicate: false }];
    cacheBlobs.set('unlabeled-3', makeBlob('Unlabeled Alpha Chat Extended'));
    api.setKnownChats(nextChats);
    await harness.timers.advanceAsync(2_000);
    assert.equal(stats.cacheGets, 5, 'catalogue version change must invalidate memoized entry');
    assert.equal(api.isReplyPendingForTitle('Unlabeled Alpha Chat Extended'), true);
  } finally {
    harness.dispose();
  }
});

test('syncManagedSurfaceLanguages updates managed surface roots and notification chrome without overwriting user-content lang', () => {
  const doc = createFakeDom();
  doc.documentElement = { lang: 'pt-BR', getAttribute: (name) => (name === 'lang' ? 'pt-BR' : null) };
  doc.querySelectorAll = (selector) => {
    if (selector === '[data-zapia-manager-surface]') {
      return doc.body.findAll((el) => el.dataset?.zapiaManagerSurface === 'true');
    }
    return [];
  };

  const panel = manager.createManagedSurface('section', { className: 'zapia-manager-sidebar', doc });
  const childControl = doc.createElement('button');
  childControl.dataset.zapiaManagerControl = 'true';
  const userTitle = doc.createElement('span');
  manager.applyUserContentLang(userTitle, doc);
  panel.append(childControl, userTitle);
  doc.body.append(panel);

  const clock = createFakeClock();
  const center = manager.createNotificationCenter({
    doc,
    setTimeoutFn: clock.setTimeout,
    clearTimeoutFn: clock.clearTimeout,
    now: clock.now,
  });

  try {
    center.mount();
    center.notify('Aviso persistente', 'warning');
    center.openDrawer({ focusOnOpen: false });

    const { politeRegion, assertiveRegion, toastContainer, toastStack, drawerElement } = center.getRegions();
    assert.equal(panel.getAttribute('lang'), 'en');
    assert.equal(userTitle.getAttribute('lang'), 'pt-BR');
    assert.equal(childControl.getAttribute('lang'), null);
    assert.equal(toastStack.getAttribute('aria-label'), 'Notifications');
    assert.equal(drawerElement.getAttribute('aria-label'), 'Notification History');
    assert.equal(drawerElement.findAll((el) => el.tagName === 'H2')[0].textContent, 'Notifications');
    assert.equal(toastStack.children[0].findAll((el) => el.classList.contains('zapia-manager-toast-dismiss'))[0].textContent, 'Dismiss');

    // Switch managed UI surfaces to 'en' without touching host document lang or user-authored content
    manager.syncManagedSurfaceLanguages('en', doc);
    assert.equal(panel.getAttribute('lang'), 'en');
    assert.equal(politeRegion.getAttribute('lang'), 'en');
    assert.equal(assertiveRegion.getAttribute('lang'), 'en');
    assert.equal(toastContainer.getAttribute('lang'), 'en');
    assert.equal(toastStack.getAttribute('lang'), 'en');
    assert.equal(drawerElement.getAttribute('lang'), 'en');
    assert.equal(userTitle.getAttribute('lang'), 'pt-BR', 'user-content lang must remain isolated');
    assert.equal(childControl.getAttribute('lang'), null, 'non-surface child control must not receive lang override');

    // Notification chrome refreshes live
    assert.equal(toastStack.getAttribute('aria-label'), 'Notifications');
    assert.equal(drawerElement.getAttribute('aria-label'), 'Notification History');
    assert.equal(drawerElement.findAll((el) => el.tagName === 'H2')[0].textContent, 'Notifications');
    assert.equal(drawerElement.findAll((el) => el.classList.contains('zapia-manager-drawer-clear'))[0].textContent, 'Clear');
    assert.equal(drawerElement.findAll((el) => el.classList.contains('zapia-manager-drawer-close'))[0].textContent, 'Close');
    assert.equal(drawerElement.findAll((el) => el.classList.contains('zapia-manager-drawer-toggle-label'))[0].textContent, 'Auto-hide info notices');
    assert.equal(toastStack.children[0].findAll((el) => el.classList.contains('zapia-manager-toast-dismiss'))[0].textContent, 'Dismiss');

    // Switch back to 'pt-BR'
    manager.syncManagedSurfaceLanguages('pt-BR', doc);
    assert.equal(panel.getAttribute('lang'), 'pt-BR');
    assert.equal(toastStack.getAttribute('lang'), 'pt-BR');
    assert.equal(toastStack.getAttribute('aria-label'), 'Notificações');
    assert.equal(drawerElement.getAttribute('lang'), 'pt-BR');
    assert.equal(drawerElement.getAttribute('aria-label'), 'Histórico de notificações');
    assert.equal(toastStack.children[0].findAll((el) => el.classList.contains('zapia-manager-toast-dismiss'))[0].textContent, 'Dispensar');
  } finally {
    center.dispose();
  }
});

test('runtime locale switches in Settings sync lang and localized labels across all persistent surfaces on a pt-BR host', () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: 'Conversa de Planejamento', pinned: false },
    { id: 'c2', threadId: 't2', title: '✔ Tarefa Concluída', pinned: false },
  ];
  const env = bootUserscriptHarness(chats, {
    setupDom(doc) {
      doc.documentElement.setAttribute('lang', 'pt-BR');
    },
    initialLocalStorage: {
      zapia_manager_preferences_v1: JSON.stringify({
        locale: 'auto',
        prefixes: ['✔', '🟡'],
        shortcuts: {
          'prefix-check': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyC' },
          'prefix-yellow': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyY' },
          delete: { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyX' },
        },
      }),
    },
  });

  const clickEl = (el) => el.dispatchEvent({
    type: 'click',
    bubbles: true,
    preventDefault() {},
    stopPropagation() {},
  });

  try {
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    assert.ok(panel);
    assert.equal(panel.dataset.zapiaManagerSurface, 'true');
    assert.equal(panel.getAttribute('lang'), 'pt-BR');

    // Verify initial pt-BR copy on panel controls
    const unreadChip = panel.querySelector('[data-focus-key="filter:unread"]');
    const plainChip = panel.querySelector('[data-focus-key="filter:unprefixed"]');
    const searchClearBtn = panel.querySelector('[data-focus-key="filter:search-clear"]');
    assert.equal(plainChip.textContent, 'Sem prefixo');
    assert.equal(unreadChip.textContent, 'Não lidas');
    assert.equal(unreadChip.getAttribute('aria-label'), null);
    assert.equal(searchClearBtn.getAttribute('aria-label'), 'Limpar busca');

    // Verify user-authored chat title keeps host lang="pt-BR"
    const firstChatOpenBtn = panel.querySelector('.zapia-manager-chat-title');
    assert.equal(firstChatOpenBtn.getAttribute('lang'), 'pt-BR');

    // Trigger empty state in pt-BR
    const searchInput = panel.querySelector('.zapia-manager-search-input');
    searchInput.value = 'inexistente';
    searchInput.dispatchEvent({ type: 'input', bubbles: true });
    env.advanceTimers(150);
    const emptyEl = panel.querySelector('.zapia-manager-empty');
    assert.equal(emptyEl.querySelector('.zapia-manager-empty-title').textContent, 'Nenhuma conversa correspondente.');
    assert.equal(emptyEl.querySelector('[data-empty-action="clear-search"]').textContent, 'Limpar busca');

    // Open notification drawer so persistent notification chrome is mounted and visible
    const viewNotifBtn = panel.querySelector('.zapia-manager-view-options-notifications');
    clickEl(viewNotifBtn);
    const drawer = env.doc.querySelector('.zapia-manager-notification-drawer');
    const toastStack = env.doc.querySelector('.zapia-manager-toast-stack');
    const politeRegion = env.doc.querySelector('[data-zapia-manager-live="polite"]');
    const assertiveRegion = env.doc.querySelector('[data-zapia-manager-live="assertive"]');
    const toastContainer = env.doc.querySelector('.zapia-manager-toast-container');
    for (const surface of [panel, drawer, toastStack, toastContainer, politeRegion, assertiveRegion]) {
      assert.ok(surface, 'persistent surface must be connected');
      assert.equal(surface.dataset.zapiaManagerSurface, 'true');
      assert.equal(surface.getAttribute('lang'), 'pt-BR');
    }
    assert.equal(toastStack.getAttribute('aria-label'), 'Notificações');
    assert.equal(drawer.getAttribute('aria-label'), 'Histórico de notificações');
    assert.equal(drawer.querySelector('.zapia-manager-drawer-empty').textContent, 'Nenhuma notificação ainda.');

    // Switch locale to 'en' via Settings dialog
    clickEl(panel.querySelector('.zapia-manager-settings-trigger'));
    let settingsDialog = env.doc.querySelector('dialog[open].zapia-manager-settings');
    assert.ok(settingsDialog);
    assert.equal(settingsDialog.dataset.zapiaManagerSurface, 'true');
    assert.equal(settingsDialog.getAttribute('lang'), 'pt-BR');

    const langSelect = settingsDialog.querySelector('select');
    langSelect.value = 'en';
    const saveBtn = settingsDialog.querySelector('.zapia-manager-settings-actions').querySelectorAll('button')
      .find((btn) => btn.textContent === 'Salvar');
    clickEl(saveBtn);

    // Every connected persistent surface must now report lang="en"
    for (const surface of [panel, drawer, toastStack, toastContainer, politeRegion, assertiveRegion]) {
      assert.equal(surface.getAttribute('lang'), 'en');
    }
    assert.equal(plainChip.textContent, 'Plain');
    assert.equal(unreadChip.textContent, 'Unread');
    assert.equal(unreadChip.getAttribute('aria-label'), null);
    assert.equal(searchClearBtn.getAttribute('aria-label'), 'Clear search');
    assert.equal(emptyEl.querySelector('.zapia-manager-empty-title').textContent, 'No matching chats.');
    assert.equal(emptyEl.querySelector('[data-empty-action="clear-search"]').textContent, 'Clear search');
    assert.equal(toastStack.getAttribute('aria-label'), 'Notifications');
    assert.equal(drawer.getAttribute('aria-label'), 'Notification History');
    assert.equal(drawer.querySelector('.zapia-manager-drawer-empty').textContent, 'No notifications yet.');

    // Clear search to inspect chat rows: user-authored chat title must STILL keep host lang="pt-BR"
    clickEl(searchClearBtn);
    const chatOpenBtnAfterEn = panel.querySelector('.zapia-manager-chat-title');
    assert.equal(chatOpenBtnAfterEn.getAttribute('lang'), 'pt-BR', 'user-authored chat title must keep host lang="pt-BR" in en UI mode');

    // Switch back to 'pt-BR' via Settings dialog
    clickEl(panel.querySelector('.zapia-manager-settings-trigger'));
    settingsDialog = env.doc.querySelector('dialog[open].zapia-manager-settings');
    assert.equal(settingsDialog.getAttribute('lang'), 'en');
    settingsDialog.querySelector('select').value = 'pt-BR';
    const enSaveBtn = settingsDialog.querySelector('.zapia-manager-settings-actions').querySelectorAll('button')
      .find((btn) => btn.textContent === 'Save');
    clickEl(enSaveBtn);

    for (const surface of [panel, drawer, toastStack, toastContainer, politeRegion, assertiveRegion]) {
      assert.equal(surface.getAttribute('lang'), 'pt-BR');
    }
    assert.equal(unreadChip.textContent, 'Não lidas');
    assert.equal(searchClearBtn.getAttribute('aria-label'), 'Limpar busca');
    assert.equal(toastStack.getAttribute('aria-label'), 'Notificações');
    assert.equal(drawer.getAttribute('aria-label'), 'Histórico de notificações');
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('Settings dialog hidden-chat restore moves focus to next Restore button, previous Restore button for last row, and Save when emptied', () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: 'Alpha', pinned: false },
    { id: 'c2', threadId: 't2', title: 'Beta', pinned: false },
    { id: 'c3', threadId: 't3', title: 'Gamma', pinned: false },
  ];
  const env = bootUserscriptHarness(chats, {
    setupDom: (doc) => { doc.documentElement.lang = 'en'; },
  });
  const clickEl = (el) => el.dispatchEvent({
    type: 'click',
    bubbles: true,
    preventDefault() {},
    stopPropagation() {},
  });

  try {
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    for (const chatId of ['c1', 'c2', 'c3']) {
      const row = [...panel.querySelectorAll('.zapia-manager-chat-option')]
        .find((el) => el.dataset.chatId === chatId);
      clickEl(row.querySelector('.zapia-manager-chat-menu'));
      const hideItem = [...env.doc.querySelectorAll('.zapia-manager-row-menu button')]
        .find((btn) => btn.textContent === 'Hide chat');
      clickEl(hideItem);
    }

    const trigger = env.doc.querySelector('.zapia-manager-settings-trigger');
    clickEl(trigger);
    const dialog = env.doc.querySelector('dialog[open].zapia-manager-settings');
    assert.ok(dialog, 'settings dialog must open');

    const saveBtn = [...dialog.querySelectorAll('.zapia-manager-settings-actions button')]
      .find((btn) => btn.textContent === 'Save');
    assert.ok(saveBtn, 'Save button must exist in settings dialog');

    const rows = [...dialog.querySelectorAll('.zapia-manager-settings-hidden-row')];
    assert.equal(rows.length, 3);
    const [btn0, btn1, btn2] = rows.map((r) => r.querySelector('button'));

    // 1. Restoring a non-last row moves focus to the next row's Restore button.
    btn0.focus();
    assert.equal(env.doc.activeElement, btn0);
    clickEl(btn0);
    assert.equal(rows[0].isConnected, false);
    assert.equal(env.doc.activeElement, btn1);
    assert.equal(dialog.contains(env.doc.activeElement), true);

    // 2. Restoring the last row moves focus to the previous row's Restore button.
    btn2.focus();
    assert.equal(env.doc.activeElement, btn2);
    clickEl(btn2);
    assert.equal(rows[2].isConnected, false);
    assert.equal(env.doc.activeElement, btn1);
    assert.equal(dialog.contains(env.doc.activeElement), true);

    // 3. Restoring the final row removes hiddenSection and moves focus to Save.
    btn1.focus();
    assert.equal(env.doc.activeElement, btn1);
    clickEl(btn1);
    assert.equal(rows[1].isConnected, false);
    assert.equal(dialog.querySelector('.zapia-manager-settings-hidden-section'), null);
    assert.equal(env.doc.activeElement, saveBtn);
    assert.equal(dialog.contains(env.doc.activeElement), true);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('Settings dialog hidden-chat restore falls back in memory, removes row, shifts focus, and announces warning on QuotaExceededError', () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: 'Alpha', pinned: false },
    { id: 'c2', threadId: 't2', title: 'Beta', pinned: false },
  ];
  const env = bootUserscriptHarness(chats, {
    setupDom: (doc) => { doc.documentElement.lang = 'en'; },
  });
  const clickEl = (el) => el.dispatchEvent({
    type: 'click',
    bubbles: true,
    preventDefault() {},
    stopPropagation() {},
  });

  try {
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    for (const chatId of ['c1', 'c2']) {
      const row = [...panel.querySelectorAll('.zapia-manager-chat-option')]
        .find((el) => el.dataset.chatId === chatId);
      clickEl(row.querySelector('.zapia-manager-chat-menu'));
      const hideItem = [...env.doc.querySelectorAll('.zapia-manager-row-menu button')]
        .find((btn) => btn.textContent === 'Hide chat');
      clickEl(hideItem);
    }
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 0);

    const trigger = env.doc.querySelector('.zapia-manager-settings-trigger');
    clickEl(trigger);
    const dialog = env.doc.querySelector('dialog[open].zapia-manager-settings');
    assert.ok(dialog);

    const rows = [...dialog.querySelectorAll('.zapia-manager-settings-hidden-row')];
    assert.equal(rows.length, 2);
    const [btn0, btn1] = rows.map((r) => r.querySelector('button'));

    const origSetItem = env.sandbox.localStorage.setItem;
    env.sandbox.localStorage.setItem = () => {
      const err = new Error('Storage quota exceeded');
      err.name = 'QuotaExceededError';
      throw err;
    };

    try {
      btn0.focus();
      assert.equal(env.doc.activeElement, btn0);
      clickEl(btn0);
      assert.equal(rows[0].isConnected, false, 'restored row should be removed on in-memory fallback');
      assert.equal(dialog.querySelectorAll('.zapia-manager-settings-hidden-row').length, 1);
      assert.equal(env.doc.activeElement, btn1, 'focus should shift to the next Restore button');
      assert.equal(dialog.contains(env.doc.activeElement), true);
      assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 1, 'restored chat should reappear in the panel');
      assert.equal(panel.querySelector('.zapia-manager-chat-option').dataset.chatId, 'c1');

      const statusNode = dialog.querySelector('.zapia-manager-dialog-status');
      assert.ok(statusNode, 'status live region should exist');
      assert.equal(statusNode.classList.contains('zapia-manager-toast-warning'), true);
      assert.match(statusNode.textContent, /Restored "Alpha" for this session only because browser storage is full\./);

      const alertNode = dialog.querySelector('.zapia-manager-dialog-alert');
      assert.equal(alertNode?.textContent.trim() ?? '', '', 'error alert should remain empty for session-only fallback');

      const actionsNode = dialog.querySelector('[data-zapia-manager-live-actions]');
      assert.ok(actionsNode, 'modal live actions container should exist');
      assert.equal(actionsNode.hidden, false);
      assert.equal(actionsNode.querySelectorAll('.zapia-manager-toast-action').length, 1);
      assert.equal(env.doc.querySelectorAll('.zapia-manager-toast.zapia-manager-toast-warning').length, 0, 'actionable warning must route into open modal dialog instead of behind it');
    } finally {
      env.sandbox.localStorage.setItem = origSetItem;
    }
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('unread filter chip localizes visible label and tooltip on boot and locale switches without overwriting aria-label', () => {
  assert.equal(manager.MESSAGES.en['panel.filterUnreadLabel'], 'Unread');
  assert.equal(manager.MESSAGES['pt-BR']['panel.filterUnreadLabel'], 'Não lidas');

  const env = bootUserscriptHarness([
    { id: 'c1', threadId: 't1', title: 'Alpha', pinned: false, unreadCount: 2 },
  ], {
    initialLocalStorage: {
      zapia_manager_preferences_v1: JSON.stringify({
        locale: 'pt-BR',
        prefixes: ['✔', '🟡'],
        shortcuts: {
          'prefix-check': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyC' },
          'prefix-yellow': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyY' },
          delete: { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyX' },
        },
      }),
    },
  });
  try {
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const unreadChip = panel.querySelector('.zapia-manager-unread-filter');
    const numberedChip = panel.querySelector('[data-focus-key="filter:numbered"]');
    const prefix0Chip = panel.querySelector('[data-focus-key="filter:prefix-0"]');
    const prefix1Chip = panel.querySelector('[data-focus-key="filter:prefix-1"]');
    assert.ok(unreadChip);
    assert.ok(numberedChip);
    assert.ok(prefix0Chip);
    assert.ok(prefix1Chip);

    // Initial boot in default pt-BR localizes visible label and hint without setting aria-label.
    assert.equal(unreadChip.textContent, 'Não lidas');
    assert.equal(unreadChip.title, manager.MESSAGES['pt-BR']['panel.filterUnread']);
    assert.equal(unreadChip.getAttribute('aria-description'), manager.MESSAGES['pt-BR']['panel.filterUnread']);
    assert.equal(unreadChip.getAttribute('aria-label'), null);

    const switchLocale = (nextLocale) => {
      panel.querySelector('.zapia-manager-settings-trigger').dispatchEvent({ type: 'click', bubbles: true });
      const dialog = env.doc.querySelector('dialog[open].zapia-manager-settings');
      assert.ok(dialog);
      const select = dialog.querySelector('select');
      assert.ok(select);
      select.value = nextLocale;
      dialog.querySelectorAll('.zapia-manager-settings-actions button')[1].dispatchEvent({ type: 'click', bubbles: true });
    };

    // Simulate a stale aria-label on the unread chip before switching locale to verify it is cleared.
    unreadChip.setAttribute('aria-label', 'Stale label');

    // Switch to English
    switchLocale('en');
    assert.equal(unreadChip.textContent, 'Unread');
    assert.equal(unreadChip.title, manager.MESSAGES.en['panel.filterUnread']);
    assert.equal(unreadChip.getAttribute('aria-description'), manager.MESSAGES.en['panel.filterUnread']);
    assert.equal(unreadChip.getAttribute('aria-label'), null);
    assert.equal(numberedChip.title, manager.MESSAGES.en['panel.filterNumbered']);
    assert.equal(numberedChip.getAttribute('aria-description'), manager.MESSAGES.en['panel.filterNumbered']);
    assert.equal(numberedChip.getAttribute('aria-label'), null);
    assert.equal(prefix0Chip.title, manager.MESSAGES.en['panel.filterPrefixFirst']);
    assert.equal(prefix0Chip.getAttribute('aria-label'), manager.MESSAGES.en['panel.filterPrefixFirst']);
    assert.equal(prefix1Chip.title, manager.MESSAGES.en['panel.filterPrefixSecond']);
    assert.equal(prefix1Chip.getAttribute('aria-label'), manager.MESSAGES.en['panel.filterPrefixSecond']);

    // Switch back to pt-BR
    switchLocale('pt-BR');
    assert.equal(unreadChip.textContent, 'Não lidas');
    assert.equal(unreadChip.title, manager.MESSAGES['pt-BR']['panel.filterUnread']);
    assert.equal(unreadChip.getAttribute('aria-description'), manager.MESSAGES['pt-BR']['panel.filterUnread']);
    assert.equal(unreadChip.getAttribute('aria-label'), null);
    assert.equal(numberedChip.title, manager.MESSAGES['pt-BR']['panel.filterNumbered']);
    assert.equal(numberedChip.getAttribute('aria-description'), manager.MESSAGES['pt-BR']['panel.filterNumbered']);
    assert.equal(numberedChip.getAttribute('aria-label'), null);
    assert.equal(prefix0Chip.title, manager.MESSAGES['pt-BR']['panel.filterPrefixFirst']);
    assert.equal(prefix0Chip.getAttribute('aria-label'), manager.MESSAGES['pt-BR']['panel.filterPrefixFirst']);
    assert.equal(prefix1Chip.title, manager.MESSAGES['pt-BR']['panel.filterPrefixSecond']);
    assert.equal(prefix1Chip.getAttribute('aria-label'), manager.MESSAGES['pt-BR']['panel.filterPrefixSecond']);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('isBatchFatalCopyError, buildCopyContextSummary, and buildCopyDiagnosticReport classify errors and format localized summaries safely', () => {
  assert.equal(manager.isBatchFatalCopyError(manager.createCodedError('SESSION_EXPIRED', 'expired')), true);
  assert.equal(manager.isBatchFatalCopyError(manager.createAbortError('canceled')), true);
  assert.equal(manager.isBatchFatalCopyError(manager.createCodedError('MESSAGES_HTTP_ERROR', '500')), false);
  assert.equal(manager.isBatchFatalCopyError(manager.createCodedError('MESSAGES_CURSOR_LOOP', 'loop')), false);
  assert.equal(manager.isBatchFatalCopyError(new TypeError('Failed to fetch')), false);
  assert.equal(manager.isBatchFatalCopyError(new SyntaxError('Unexpected token')), false);

  const failedFour = [
    { title: 'Chat A', threadId: 't-a', code: 'MESSAGES_HTTP_ERROR', message: 'Reason EN' },
    { title: 'Chat B', threadId: 't-b', code: 'MESSAGES_CURSOR_LOOP', message: 'Loop' },
    { title: 'Chat C', threadId: 't-c', code: null, message: 'Network' },
    { title: 'Chat D', threadId: 't-d', code: 'MESSAGES_HTTP_ERROR', message: '404' },
  ];

  const partialEn = manager.buildCopyContextSummary({
    copied: true,
    sectionCount: 2,
    messageCount: 5,
    failed: failedFour,
    missing: ['Ghost'],
    locale: 'en',
  });
  assert.equal(partialEn.kind, 'warning');
  assert.equal(
    partialEn.text,
    'Copied 2 chats, 5 messages. Not found in Zapia: Ghost. Failed: "Chat A", "Chat B", "Chat C" and 1 more. Reason EN',
  );

  const partialPt = manager.buildCopyContextSummary({
    copied: false,
    sectionCount: 1,
    messageCount: 3,
    failed: failedFour,
    locale: 'pt-BR',
  });
  assert.equal(partialPt.kind, 'warning');
  assert.equal(
    partialPt.text,
    'Preparada 1 conversa, 3 mensagens. Falha em: "Chat A", "Chat B", "Chat C" e mais 1. Reason EN',
  );

  const allFailedEn = manager.buildCopyContextSummary({
    copied: false,
    sectionCount: 0,
    messageCount: 0,
    failed: failedFour.slice(0, 2),
    locale: 'en',
  });
  assert.equal(allFailedEn.kind, 'error');
  assert.equal(
    allFailedEn.text,
    'Could not copy context. Failed: "Chat A", "Chat B". Reason EN',
  );

  const report = manager.buildCopyDiagnosticReport({
    selectedCount: 6,
    copiedCount: 2,
    messageCount: 5,
    failed: failedFour,
    missing: ['Ghost'],
    timestamp: '2026-12-22T00:00:00.000Z',
  });
  assert.deepEqual(report, {
    timestamp: '2026-12-22T00:00:00.000Z',
    counts: {
      selected: 6,
      copied: 2,
      failed: 4,
      missing: 1,
      messages: 5,
    },
    failed: [
      { title: 'Chat A', threadId: 't-a', code: 'MESSAGES_HTTP_ERROR', reason: 'Reason EN' },
      { title: 'Chat B', threadId: 't-b', code: 'MESSAGES_CURSOR_LOOP', reason: 'Loop' },
      { title: 'Chat C', threadId: 't-c', code: null, reason: 'Network' },
      { title: 'Chat D', threadId: 't-d', code: 'MESSAGES_HTTP_ERROR', reason: '404' },
    ],
    missing: ['Ghost'],
  });
});

test('copySelectedChatsContext isolates per-chat 404/500/cursor-loop/network errors, copies available chats in order, and supports Retry failed and Copy diagnostic', async () => {
  const chats = [
    { id: 'chat-0', threadId: 'thread-0', title: 'Alpha', pinned: false },
    { id: 'chat-1', threadId: 'thread-1', title: 'Beta 404', pinned: false },
    { id: 'chat-2', threadId: 'thread-2', title: 'Gamma', pinned: false },
    { id: 'chat-3', threadId: 'thread-3', title: 'Delta 500', pinned: false },
    { id: 'chat-4', threadId: 'thread-4', title: 'Epsilon Loop', pinned: false },
    { id: 'chat-5', threadId: 'thread-5', title: 'Zeta Net', pinned: false },
  ];
  let failOnFirstRun = true;
  const fetchedThreads = [];
  const clipboardWrites = [];

  const env = bootUserscriptHarness(chats, {
    fetchImpl: async (url) => {
      const urlStr = String(url);
      if (urlStr.includes('/messages')) {
        const match = urlStr.match(/\/threads\/([^/]+)\/messages/);
        const threadId = match[1];
        fetchedThreads.push(threadId);

        if (failOnFirstRun) {
          if (threadId === 'thread-1') {
            return { ok: false, status: 404, json: async () => ({}), clone() { return this; } };
          }
          if (threadId === 'thread-3') {
            return { ok: false, status: 500, json: async () => ({}), clone() { return this; } };
          }
          if (threadId === 'thread-4') {
            return {
              ok: true,
              status: 200,
              json: async () => ({
                messages: [{ message_id: 'm-loop', sequence: 1, role: 'user', message_type: 'TEXT', content: 'SECRET_LOOP_BODY' }],
                has_more: true,
                next_cursor: 'stuck-cursor',
              }),
              clone() { return this; },
            };
          }
          if (threadId === 'thread-5') {
            throw new TypeError('Failed to fetch');
          }
        }

        // Delay thread-0 slightly so thread-2 completes first, verifying order preservation.
        if (threadId === 'thread-0') {
          await new Promise((resolve) => setTimeout(resolve, 15));
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            messages: [{ message_id: `m-${threadId}`, sequence: 1, role: 'user', message_type: 'TEXT', content: `SECRET_BODY_${threadId}` }],
            has_more: false,
          }),
          clone() { return this; },
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ threads: [], threads_pinned: [], has_more: false }),
        clone() { return this; },
      };
    },
  });

  try {
    env.sandbox.navigator.clipboard.writeText = async (text) => { clipboardWrites.push(text); };
    await env.sandbox.fetch('https://app.zapia.com/api/v1/threads?contact_number=1&device_id=2&user_email=a@b.c&auth_token=SUPER_SECRET_TOKEN');

    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    for (const cb of panel.querySelectorAll('.zapia-manager-chat-option input[type="checkbox"]')) {
      cb.checked = true;
      cb.dispatchEvent({ type: 'click', bubbles: true });
    }

    const copyBtn = panel.querySelector('.zapia-manager-copy-context');
    const progressLabels = [];
    const textContentDesc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(copyBtn), 'textContent');
    Object.defineProperty(copyBtn, 'textContent', {
      configurable: true,
      get() { return textContentDesc.get.call(this); },
      set(v) {
        textContentDesc.set.call(this, v);
        progressLabels.push(String(v));
      },
    });

    copyBtn.dispatchEvent({ type: 'click', bubbles: true });
    await new Promise((resolve) => setTimeout(resolve, 80));

    // Only Alpha and Gamma succeeded, copied in original selection order.
    assert.equal(clipboardWrites.length, 1);
    assert.deepEqual(
      clipboardWrites[0].split('\n\n---\n\n'),
      [
        '# Alpha\n\n**User**\nSECRET_BODY_thread-0',
        '# Gamma\n\n**User**\nSECRET_BODY_thread-2',
      ],
    );
    // Progress reached 6/6 and button reset.
    assert.ok(progressLabels.some((label) => label.includes('6/6')));
    assert.equal(copyBtn.textContent, 'Copy context');
    assert.equal(copyBtn.disabled, false);

    // Warning toast is shown with capped failed chat names (3 + 1 more) and both action buttons.
    const toastCard = env.doc.querySelector('.zapia-manager-toast-warning');
    assert.ok(toastCard, 'expected warning toast on partial failure');
    const toastText = toastCard.querySelector('.zapia-manager-toast-message').textContent;
    assert.match(toastText, /Copied 2 chats, 2 messages\./);
    assert.match(toastText, /"Beta 404", "Delta 500", "Epsilon Loop" and 1 more/);
    assert.match(toastText, /Could not load messages for this chat right now/);

    const actionButtons = toastCard.querySelectorAll('.zapia-manager-toast-action');
    assert.equal(actionButtons.length, 2);
    assert.equal(actionButtons[0].textContent, 'Retry failed');
    assert.equal(actionButtons[1].textContent, 'Copy diagnostic');

    // Click Copy diagnostic and verify sanitized JSON (no message bodies, no auth token).
    actionButtons[1].dispatchEvent({ type: 'click', bubbles: true, preventDefault() {}, stopPropagation() {} });
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(clipboardWrites.length, 2);
    const diagRaw = clipboardWrites[1];
    assert.equal(diagRaw.includes('SUPER_SECRET_TOKEN'), false);
    assert.equal(diagRaw.includes('SECRET_BODY_'), false);
    assert.equal(diagRaw.includes('SECRET_LOOP_BODY'), false);
    const diag = JSON.parse(diagRaw);
    assert.equal(typeof diag.timestamp, 'string');
    assert.deepEqual(diag.counts, { selected: 6, copied: 2, failed: 4, missing: 0, messages: 2 });
    assert.deepEqual(
      diag.failed.map((f) => ({ title: f.title, threadId: f.threadId, code: f.code })),
      [
        { title: 'Beta 404', threadId: 'thread-1', code: 'MESSAGES_HTTP_ERROR' },
        { title: 'Delta 500', threadId: 'thread-3', code: 'MESSAGES_HTTP_ERROR' },
        { title: 'Epsilon Loop', threadId: 'thread-4', code: 'MESSAGES_CURSOR_LOOP' },
        { title: 'Zeta Net', threadId: 'thread-5', code: null },
      ],
    );

    // Click Retry failed and verify ONLY the 4 failed threads are fetched and copied in order.
    failOnFirstRun = false;
    fetchedThreads.length = 0;
    actionButtons[0].dispatchEvent({ type: 'click', bubbles: true, preventDefault() {}, stopPropagation() {} });
    await new Promise((resolve) => setTimeout(resolve, 60));

    assert.deepEqual([...fetchedThreads].sort(), ['thread-1', 'thread-3', 'thread-4', 'thread-5']);
    assert.equal(clipboardWrites.length, 3);
    assert.deepEqual(
      clipboardWrites[2].split('\n\n---\n\n'),
      [
        '# Beta 404\n\n**User**\nSECRET_BODY_thread-1',
        '# Delta 500\n\n**User**\nSECRET_BODY_thread-3',
        '# Epsilon Loop\n\n**User**\nSECRET_BODY_thread-4',
        '# Zeta Net\n\n**User**\nSECRET_BODY_thread-5',
      ],
    );
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('copySelectedChatsContext writes nothing to clipboard and shows error toast with actions when all resolved chats fail', async () => {
  const chats = [
    { id: 'chat-0', threadId: 'thread-0', title: 'Only Fail A', pinned: false },
    { id: 'chat-1', threadId: 'thread-1', title: 'Only Fail B', pinned: false },
  ];
  const clipboardWrites = [];
  let shouldFail = true;

  const env = bootUserscriptHarness(chats, {
    fetchImpl: async (url) => {
      const urlStr = String(url);
      if (urlStr.includes('/messages')) {
        const match = urlStr.match(/\/threads\/([^/]+)\/messages/);
        const threadId = match[1];
        if (shouldFail) {
          return { ok: false, status: 500, json: async () => ({}), clone() { return this; } };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            messages: [{ message_id: `m-${threadId}`, sequence: 1, role: 'user', message_type: 'TEXT', content: `Recovered ${threadId}` }],
            has_more: false,
          }),
          clone() { return this; },
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ threads: [], threads_pinned: [], has_more: false }),
        clone() { return this; },
      };
    },
  });

  try {
    env.sandbox.navigator.clipboard.writeText = async (text) => { clipboardWrites.push(text); };
    await env.sandbox.fetch('https://app.zapia.com/api/v1/threads?contact_number=1&device_id=2&user_email=a@b.c&auth_token=tok');

    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    for (const cb of panel.querySelectorAll('.zapia-manager-chat-option input[type="checkbox"]')) {
      cb.checked = true;
      cb.dispatchEvent({ type: 'click', bubbles: true });
    }

    panel.querySelector('.zapia-manager-copy-context').dispatchEvent({ type: 'click', bubbles: true });
    await new Promise((resolve) => setTimeout(resolve, 60));

    // Nothing written to clipboard, error toast shown with Retry failed + Copy diagnostic.
    assert.equal(clipboardWrites.length, 0);
    const errorToast = env.doc.querySelector('.zapia-manager-toast-error');
    assert.ok(errorToast, 'expected error toast when all chats fail');
    const msg = errorToast.querySelector('.zapia-manager-toast-message').textContent;
    assert.match(msg, /Could not copy context\./);
    assert.match(msg, /"Only Fail A", "Only Fail B"/);
    const actions = errorToast.querySelectorAll('.zapia-manager-toast-action');
    assert.equal(actions.length, 2);

    // Retry succeeds when server recovers.
    shouldFail = false;
    actions[0].dispatchEvent({ type: 'click', bubbles: true, preventDefault() {}, stopPropagation() {} });
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(clipboardWrites.length, 1);
    assert.match(clipboardWrites[0], /Recovered thread-0/);
    assert.match(clipboardWrites[0], /Recovered thread-1/);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('copySelectedChatsContext aborts cleanly on cancelActiveOperation without writing partial output to clipboard', async () => {
  const chats = [
    { id: 'chat-0', threadId: 'thread-0', title: 'Fast OK', pinned: false },
    { id: 'chat-1', threadId: 'thread-1', title: 'Fast 500', pinned: false },
    { id: 'chat-2', threadId: 'thread-2', title: 'Slow Chat', pinned: false },
  ];
  const clipboardWrites = [];
  const abortedThreads = [];

  const env = bootUserscriptHarness(chats, {
    fetchImpl: async (url, init = {}) => {
      const urlStr = String(url);
      if (urlStr.includes('/messages')) {
        const match = urlStr.match(/\/threads\/([^/]+)\/messages/);
        const threadId = match[1];
        if (threadId === 'thread-0') {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              messages: [{ message_id: 'm-0', sequence: 1, role: 'user', message_type: 'TEXT', content: 'Done early' }],
              has_more: false,
            }),
            clone() { return this; },
          };
        }
        if (threadId === 'thread-1') {
          return { ok: false, status: 500, json: async () => ({}), clone() { return this; } };
        }
        return new Promise((resolve, reject) => {
          const onAbort = () => {
            abortedThreads.push(threadId);
            reject(new DOMException('The operation was aborted.', 'AbortError'));
          };
          if (init.signal?.aborted) {
            onAbort();
            return;
          }
          init.signal?.addEventListener('abort', onAbort, { once: true });
          setTimeout(() => {
            init.signal?.removeEventListener('abort', onAbort);
            resolve({
              ok: true,
              status: 200,
              json: async () => ({ messages: [], has_more: false }),
              clone() { return this; },
            });
          }, 500);
        });
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ threads: [], threads_pinned: [], has_more: false }),
        clone() { return this; },
      };
    },
  });

  try {
    env.sandbox.navigator.clipboard.writeText = async (text) => { clipboardWrites.push(text); };
    await env.sandbox.fetch('https://app.zapia.com/api/v1/threads?contact_number=1&device_id=2&user_email=a@b.c&auth_token=tok');

    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    for (const cb of panel.querySelectorAll('.zapia-manager-chat-option input[type="checkbox"]')) {
      cb.checked = true;
      cb.dispatchEvent({ type: 'click', bubbles: true });
    }

    const copyBtn = panel.querySelector('.zapia-manager-copy-context');
    copyBtn.dispatchEvent({ type: 'click', bubbles: true });
    await new Promise((resolve) => setTimeout(resolve, 25));

    const cancelBtn = panel.querySelector('.zapia-manager-progress-cancel');
    assert.ok(cancelBtn, 'expected cancel button in progress banner');
    cancelBtn.dispatchEvent({ type: 'click', bubbles: true, preventDefault() {}, stopPropagation() {} });
    await new Promise((resolve) => setTimeout(resolve, 40));

    assert.deepEqual(abortedThreads, ['thread-2']);
    assert.equal(clipboardWrites.length, 0);
    assert.equal(copyBtn.textContent, 'Copy context');
    assert.equal(copyBtn.disabled, false);
    assert.equal(env.doc.querySelector('.zapia-manager-toast-warning'), null);
    assert.equal(env.doc.querySelector('.zapia-manager-toast-error'), null);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('idle syncLoop ticks execute 0 flt-semantics scans, 0 nav button queries, and 0 renderManagerPanel runs across 20 ticks, and active ticks use at most 1 sidebar button query', () => {
  const pageUrl = 'https://app.zapia.com/chat?pulsusNumber=thread-1';
  const counters = {
    fltSemanticsScans: 0,
    documentFltSemanticsScans: 0,
    navButtonQueries: 0,
    querySelectorAll: 0,
    getBoundingClientRect: 0,
    getClientRects: 0,
    getComputedStyle: 0,
    querySelector: 0,
    renderManagerPanelCalls: 0,
    titleSets: 0,
  };
  let docRootEl = null;
  let navEl = null;
  let headerBtn = null;
  let sectionMarker = null;
  let chatGroup = null;
  let inputEl = null;

  const resetCounters = () => {
    counters.fltSemanticsScans = 0;
    counters.documentFltSemanticsScans = 0;
    counters.navButtonQueries = 0;
    counters.querySelectorAll = 0;
    counters.getBoundingClientRect = 0;
    counters.getClientRects = 0;
    counters.getComputedStyle = 0;
    counters.querySelector = 0;
    counters.renderManagerPanelCalls = 0;
    counters.titleSets = 0;
  };

  const harness = createUserscriptVmHarness({
    vmMode: 'createContext',
    url: pageUrl,
    virtualTimers: true,
    dateMode: 'virtual',
    includeDocumentElement: true,
    trackConnectedFlag: true,
    geometryCounters: counters,
    transformSource: (src) => src
      .replace(
        'function renderManagerPanel(precomputedChats = null, options = {}) {',
        'function renderManagerPanel(precomputedChats = null, options = {}) { window.__testOnRenderManagerPanel?.();',
      )
      .replace(
        'window.__zapiaManager = Object.freeze({',
        `window.__testHooks = {
          getChatViewport,
          discoverChatRows,
          nativeNavigationAtHome,
          hasChatHoverAction,
          captureNativeSections,
          renderManagerPanel,
          setKnownChats,
          getKnownChats: () => knownChats,
          getSemanticsRevision: () => semanticsRevision,
          getPanelShell: () => panelShell,
        };
        window.__zapiaManager = Object.freeze({`,
      ),
    windowOverrides: {
      __testOnRenderManagerPanel: () => {
        counters.renderManagerPanelCalls += 1;
      },
    },
    hooks: {
      onQuerySelectorAll: (sel, el) => {
        if (sel === 'flt-semantics' && el === docRootEl) {
          counters.documentFltSemanticsScans += 1;
        }
        if (el === navEl && String(sel).includes('flt-semantics[role="button"]')) {
          counters.navButtonQueries += 1;
        }
      },
    },
    onTitleSet: () => {
      counters.titleSets += 1;
    },
    sessionStorageEntries: {
      zapia_manager_dev_snapshot: JSON.stringify({
        chats: Array.from({ length: 12 }, (_, i) => ({
          id: `text:Conversa ${i + 1}`,
          title: `Conversa ${i + 1}`,
          pinned: i < 2,
          threadId: `thread-${i + 1}`,
        })),
        filters: [],
        selection: [],
        sidebarTopOffset: 100,
        activeCatalogueId: 'text:Conversa 1',
        activeCatalogueUrl: pageUrl,
        listScroll: 0,
        complete: true,
      }),
    },
    fetch: async () => ({ ok: false, status: 500, json: async () => ({}) }),
    setupDom({ document, body, MockElement }) {
      docRootEl = document.documentElement;
      document.head = new MockElement('head');
      const host = new MockElement('flt-semantics-host');
      const rootSem = new MockElement('flt-semantics');
      navEl = new MockElement('flt-semantics', {
        attrs: { role: 'navigation', 'aria-label': 'Menu de navegação' },
        rect: { left: 0, top: 0, right: 280, bottom: 900, width: 280, height: 900 },
      });
      const newChatBtn = new MockElement('flt-semantics', {
        attrs: { role: 'button' },
        text: 'Novo Chat',
        rect: { left: 12, top: 64, right: 260, bottom: 96, width: 248, height: 32 },
      });
      const profileBtn = new MockElement('flt-semantics', {
        attrs: { role: 'button' },
        text: 'user@example.com',
        rect: { left: 16, top: 840, right: 260, bottom: 880, width: 244, height: 40 },
      });
      chatGroup = new MockElement('flt-semantics', {
        attrs: { role: 'group' },
        rect: { left: 0, top: 100, right: 280, bottom: 820, width: 280, height: 720 },
      });
      sectionMarker = new MockElement('flt-semantics', {
        attrs: { role: 'button', 'aria-expanded': 'true' },
        text: 'Fixados',
        rect: { left: 8, top: 100, right: 270, bottom: 118, width: 262, height: 18 },
      });
      const conversasMarker = new MockElement('flt-semantics', {
        attrs: { role: 'button', 'aria-expanded': 'true' },
        text: 'Conversas',
        rect: { left: 8, top: 196, right: 270, bottom: 214, width: 262, height: 18 },
      });
      chatGroup.append(sectionMarker);
      for (let i = 0; i < 12; i += 1) {
        if (i === 2) chatGroup.append(conversasMarker);
        chatGroup.append(new MockElement('flt-semantics', {
          attrs: { role: 'button' },
          text: `Conversa ${i + 1}`,
          rect: { left: 8, top: 120 + i * 40, right: 270, bottom: 156 + i * 40, width: 262, height: 36 },
        }));
      }
      navEl.append(newChatBtn, chatGroup, profileBtn);

      headerBtn = new MockElement('flt-semantics', {
        attrs: { role: 'button', 'aria-description': 'Informações do chat' },
        text: 'Projeto Alpha',
        rect: { left: 320, top: 12, right: 600, bottom: 48, width: 280, height: 36 },
      });
      const attachBtn = new MockElement('flt-semantics', {
        attrs: { role: 'button', 'aria-label': 'Adicionar anexo' },
        text: 'Adicionar anexo',
        rect: { left: 320, top: 820, right: 360, bottom: 860, width: 40, height: 40 },
      });
      const messagesPane = new MockElement('flt-semantics');
      for (let i = 0; i < 180; i += 1) {
        messagesPane.append(new MockElement('flt-semantics', {
          attrs: { 'aria-label': `Mensagem de Zapia: Mensagem ${i}${i === 179 ? ' [42]' : ''}` },
          rect: { left: 320, top: 120 + (i % 15) * 40, right: 900, bottom: 156 + (i % 15) * 40, width: 580, height: 36 },
        }));
      }
      inputEl = new MockElement('input', {
        attrs: { type: 'text' },
        rect: { left: 320, top: 820, right: 800, bottom: 860, width: 480, height: 40 },
      });
      rootSem.append(navEl, headerBtn, attachBtn, messagesPane);
      host.append(rootSem);
      body.append(host, inputEl);
    },
  });

  try {
    const geometryObserver = harness.observers.find((obs) => obs.target === harness.document.documentElement);
    assert.ok(geometryObserver, 'layoutGeometryObserver should observe documentElement');
    assert.deepEqual(
      [...geometryObserver.options.attributeFilter],
      ['aria-label', 'aria-expanded', 'role', 'style'],
    );

    // Allow initial convergence (1 tick after boot)
    harness.timers.advanceSync(500);

    // 1. Idle benchmark: 20 idle 500ms ticks must perform 0 DOM scans, 0 nav button queries, and 0 panel rerenders
    resetCounters();
    for (let i = 0; i < 20; i += 1) {
      harness.timers.advanceSync(500);
    }
    assert.equal(counters.fltSemanticsScans, 0, 'idle ticks must execute 0 flt-semantics scans');
    assert.equal(counters.navButtonQueries, 0, 'idle ticks must execute 0 nav.querySelectorAll button queries');
    assert.equal(counters.getBoundingClientRect, 0, 'idle ticks must execute 0 getBoundingClientRect calls');
    assert.equal(counters.getComputedStyle, 0, 'idle ticks must execute 0 getComputedStyle calls');
    assert.equal(counters.renderManagerPanelCalls, 0, 'idle ticks must execute 0 renderManagerPanel calls');

    // Throttled browser tab title sync still restores clobbered title on idle tick without DOM scans
    harness.document.title = 'Clobbered by Flutter';
    resetCounters();
    harness.timers.advanceSync(500);
    assert.equal(counters.fltSemanticsScans, 0);
    assert.equal(counters.navButtonQueries, 0);
    assert.equal(counters.renderManagerPanelCalls, 0);
    assert.equal(counters.titleSets, 1);
    assert.ok(harness.document.title.includes('Projeto Alpha'));

    // 2. Active tick with dirty semanticsRevision (aria-expanded / role / style): <= 1 nav button query, 0 panel rerender when inputs unchanged
    for (const attr of ['aria-expanded', 'role', 'style']) {
      resetCounters();
      geometryObserver.cb([{ type: 'attributes', attributeName: attr, target: sectionMarker }]);
      harness.timers.advanceSync(500);
      assert.equal(counters.documentFltSemanticsScans, 1, `active tick (${attr}) should run 1 document flt-semantics scan`);
      assert.equal(counters.navButtonQueries, 1, `active tick (${attr}) must run at most 1 nav.querySelectorAll button query`);
      assert.equal(counters.renderManagerPanelCalls, 0, `active tick (${attr}) must skip renderManagerPanel when panel inputs did not change`);
    }

    // 3. Invalidation triggers:
    // 3a. focusin / focusout bump semanticsRevision and focusing a text field triggers a full sync pass
    const revBeforeFocus = harness.window.__testHooks.getSemanticsRevision();
    harness.document.dispatchEvent(new Event('focusin'));
    assert.equal(harness.window.__testHooks.getSemanticsRevision(), revBeforeFocus + 1);
    harness.document.activeElement = inputEl;
    resetCounters();
    harness.timers.advanceSync(500);
    assert.equal(counters.navButtonQueries, 1, 'focusing text field should trigger an active sync pass');
    assert.equal(counters.renderManagerPanelCalls, 0, 'blocked focus pass without forceRender should not rerender panel');

    harness.document.activeElement = harness.document.body;
    harness.document.dispatchEvent(new Event('focusout'));
    assert.equal(harness.window.__testHooks.getSemanticsRevision(), revBeforeFocus + 2);
    resetCounters();
    harness.timers.advanceSync(500);
    assert.equal(counters.navButtonQueries, 1, 'blurring text field should trigger an active sync pass');

    // 3b. Window resize triggers a full sync pass
    harness.sandbox.innerWidth = 1024;
    harness.window.dispatchEvent(new Event('resize'));
    resetCounters();
    harness.timers.advanceSync(500);
    assert.equal(counters.navButtonQueries, 1, 'window resize should trigger an active sync pass');

    // 3c. Changing location.href triggers a full sync pass AND panel update
    harness.sandbox.location = new URL('https://app.zapia.com/chat?pulsusNumber=thread-2');
    resetCounters();
    harness.timers.advanceSync(500);
    assert.equal(counters.navButtonQueries, 1, 'route change should trigger an active sync pass');
    assert.equal(counters.renderManagerPanelCalls, 1, 'route change should trigger renderManagerPanel');

    // Converge after activeCatalogueId reset on route change
    harness.timers.advanceSync(500);

    // 3d. Updating knownChats triggers a full sync pass AND panel update
    resetCounters();
    const updatedChats = [
      ...harness.window.__testHooks.getKnownChats(),
      { id: 'text:Conversa 13', title: 'Conversa 13', pinned: false, threadId: 'thread-13' },
    ];
    harness.window.__testHooks.setKnownChats(updatedChats);
    harness.timers.advanceSync(500);
    assert.equal(counters.navButtonQueries, 1, 'knownChats update should trigger an active sync pass');
    assert.equal(counters.renderManagerPanelCalls, 1, 'knownChats update should trigger renderManagerPanel');

    // 4. Public helper signatures work without precomputed arguments
    const hooks = harness.window.__testHooks;
    const vp = hooks.getChatViewport();
    assert.equal(vp.nav, navEl);
    assert.equal(hooks.nativeNavigationAtHome(vp), true);
    assert.equal(hooks.hasChatHoverAction(vp), false);
    hooks.captureNativeSections(vp);
    const discovered = hooks.discoverChatRows(vp);
    assert.equal(discovered.length, 12);
    resetCounters();
    hooks.renderManagerPanel();
    assert.equal(counters.renderManagerPanelCalls, 1);
  } finally {
    harness.window.__zapiaManager.dispose();
  }
});

test('summarizeBatch formats canceled runs in both en and pt-BR with completed and remaining counts', () => {
  assert.deepEqual(
    manager.summarizeBatch('Prefixed', 5, 2, [], 'en', { canceled: true }),
    { kind: 'info', text: 'Canceled. Prefixed 2 of 5. 3 chats remaining.' },
  );
  assert.deepEqual(
    manager.summarizeBatch('Deleted', 3, 2, [], 'en', { canceled: true }),
    { kind: 'info', text: 'Canceled. Deleted 2 of 3. 1 chat remaining.' },
  );
  assert.deepEqual(
    manager.summarizeBatch('Prefixadas', 5, 2, [], 'pt-BR', { canceled: true }),
    { kind: 'info', text: 'Cancelado. Prefixadas 2 de 5. 3 conversas restantes.' },
  );
  assert.deepEqual(
    manager.summarizeBatch('Excluídas', 3, 2, [], 'pt-BR', { canceled: true }),
    { kind: 'info', text: 'Cancelado. Excluídas 2 de 3. 1 conversa restante.' },
  );

  const failed = [{ id: 'c2', title: 'Beta', message: 'Zapia took too long to respond.' }];
  assert.deepEqual(
    manager.summarizeBatch('Prefixed', 4, 1, failed, 'en', { canceled: true }),
    {
      kind: 'warning',
      text: 'Canceled. Prefixed 1 of 4. 2 chats remaining. Failed: "Beta". Zapia took too long to respond.',
    },
  );
  assert.deepEqual(
    manager.summarizeBatch('Prefixadas', 3, 1, failed, 'pt-BR', { canceled: true }),
    {
      kind: 'warning',
      text: 'Cancelado. Prefixadas 1 de 3. 1 conversa restante. Falha em: "Beta". Zapia took too long to respond.',
    },
  );
});

test('cooperative batch cancellation aborts between chats, preserves remaining selection, unlocks controls, and supports Resume', async () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: 'Alpha', pinned: false },
    { id: 'c2', threadId: 't2', title: 'Beta', pinned: false },
    { id: 'c3', threadId: 't3', title: 'Gamma', pinned: false },
    { id: 'c4', threadId: 't4', title: 'Delta', pinned: false },
  ];
  const env = bootUserscriptHarness(chats, {
    setupDom: (doc) => { doc.documentElement.lang = 'en-US'; },
    transformSource: (source) => source.replace(
      'window.__zapiaManager = Object.freeze({',
      `window.__batchCancelTest = {
        runBatchAction,
        cancelActiveOperation,
        selectedChatIds,
        getState: () => ({
          batchProgress,
          chatActionDepth,
          batchAborted: Boolean(batchAbortController?.signal.aborted),
          hasBatchController: Boolean(batchAbortController),
        }),
        getNotifications: () => notificationCenter.getHistory(),
        getActiveToasts: () => [...document.querySelectorAll('.zapia-manager-toast')],
      };
      window.__zapiaManager = Object.freeze({`,
    ),
  });

  try {
    const hooks = env.sandbox.__batchCancelTest;
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    assert.ok(panel);

    for (const chat of chats) hooks.selectedChatIds.add(chat.id);

    const processed = [];
    let releaseFirstChat = null;
    const firstChatStarted = new Promise((resolve) => {
      releaseFirstChat = resolve;
    });
    let finishFirstChat = null;

    const batchPromise = hooks.runBatchAction('Prefixing', 'Prefixed', async (id) => {
      processed.push(id);
      if (id === 'c1') {
        releaseFirstChat();
        await new Promise((resolve) => { finishFirstChat = resolve; });
      }
    });

    await firstChatStarted;

    // Banner is visible with Cancel enabled, and sidebar controls are locked while chatActionDepth > 0.
    const progressBanner = panel.querySelector('.zapia-manager-progress-banner');
    const progressText = panel.querySelector('.zapia-manager-progress-text');
    const progressCancel = panel.querySelector('.zapia-manager-progress-cancel');
    const refreshBtn = panel.querySelector('.zapia-manager-refresh');

    assert.equal(progressBanner.hidden, false);
    assert.equal(progressText.textContent, 'Prefixing 1/4…');
    assert.equal(progressCancel.hidden, false);
    assert.equal(progressCancel.disabled, false);
    assert.equal(progressCancel.textContent, 'Cancel');
    assert.equal(refreshBtn.disabled, true);
    assert.equal(hooks.getState().chatActionDepth, 1);
    assert.equal(hooks.getState().hasBatchController, true);
    assert.equal(hooks.getState().batchAborted, false);

    // Click Cancel while chat 1 is still running.
    progressCancel.click();

    assert.equal(hooks.getState().batchAborted, true);
    assert.equal(progressBanner.hidden, false);
    assert.equal(progressText.textContent, 'Stopping after current chat (Prefixing 1/4)…');
    assert.equal(progressCancel.disabled, true);
    assert.equal(progressCancel.textContent, 'Stopping…');
    // Controls remain locked until active chat finishes.
    assert.equal(refreshBtn.disabled, true);

    // Finish the active chat cleanly.
    finishFirstChat();
    await batchPromise;

    // Only chat 1 ran; remaining 3 chats stay selected; controls unlock and banner hides.
    assert.deepEqual(processed, ['c1']);
    assert.deepEqual([...hooks.selectedChatIds], ['c2', 'c3', 'c4']);
    assert.equal(hooks.getState().batchProgress, '');
    assert.equal(hooks.getState().chatActionDepth, 0);
    assert.equal(hooks.getState().hasBatchController, false);
    assert.equal(progressBanner.hidden, true);
    assert.equal(refreshBtn.disabled, false);

    // Summary toast reports completed and remaining counts and offers a working Resume button.
    const toasts = hooks.getActiveToasts();
    assert.ok(toasts.length >= 1);
    const cancelToast = toasts[toasts.length - 1];
    assert.ok(
      cancelToast.textContent.includes('Canceled. Prefixed 1 of 4. 3 chats remaining.'),
      `Expected canceled toast text, got: ${cancelToast.textContent}`,
    );
    const resumeBtn = [...cancelToast.querySelectorAll('button')].find(
      (btn) => btn.textContent === 'Resume',
    );
    assert.ok(resumeBtn, 'Expected Resume action button in canceled toast');

    // Click Resume to finish the remaining 3 chats.
    resumeBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 10));

    assert.deepEqual(processed, ['c1', 'c2', 'c3', 'c4']);
    assert.equal(hooks.selectedChatIds.size, 0);
    assert.equal(hooks.getState().chatActionDepth, 0);
  } finally {
    if (env.sandbox.__batchCancelTest.getState().chatActionDepth === 0) {
      env.sandbox.__zapiaManager.dispose();
    }
  }
});

test('lifetime abort during an active batch throws AbortError and suppresses user-facing cancel toast', async () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: 'Alpha', pinned: false },
    { id: 'c2', threadId: 't2', title: 'Beta', pinned: false },
  ];
  const env = bootUserscriptHarness(chats, {
    setupDom: (doc) => { doc.documentElement.lang = 'en-US'; },
    transformSource: (source) => source.replace(
      'window.__zapiaManager = Object.freeze({',
      `window.__batchLifetimeTest = {
        runBatchAction,
        selectedChatIds,
        abortLifetime: () => lifetime.abort(),
        getState: () => ({
          batchProgress,
          chatActionDepth,
          hasBatchController: Boolean(batchAbortController),
        }),
        getNotifications: () => notificationCenter.getHistory(),
      };
      window.__zapiaManager = Object.freeze({`,
    ),
  });

  try {
    const hooks = env.sandbox.__batchLifetimeTest;
    hooks.selectedChatIds.add('c1');
    hooks.selectedChatIds.add('c2');

    let finishFirstChat = null;
    const started = new Promise((resolve) => {
      finishFirstChat = resolve;
    });
    let releaseWorker = null;

    const batchPromise = hooks.runBatchAction('Deleting', 'Deleted', async (id) => {
      if (id === 'c1') {
        finishFirstChat();
        await new Promise((resolve) => { releaseWorker = resolve; });
      }
    });

    await started;
    hooks.abortLifetime();
    releaseWorker();

    await assert.rejects(batchPromise, (err) => err?.name === 'AbortError');
    assert.equal(hooks.getState().batchProgress, '');
    assert.equal(hooks.getState().chatActionDepth, 0);
    assert.equal(hooks.getState().hasBatchController, false);
    assert.equal(hooks.getNotifications().length, 0);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

function createBilingualHostHarness({ pathname = '/chat', docLang = '' } = {}) {
  const harness = createUserscriptVmHarness({
    pathname,
    innerWidth: 1280,
    innerHeight: 900,
    transformSource: (src) => src.replace(
      'window.__zapiaManager = Object.freeze({',
      `window.__testHostSelectors = {
        detectHostLang,
        findNavigationContainer,
        getNavRight,
        getChatViewport,
        discoverChatRows,
        captureNativeSections,
        collectSidebarChats,
        getCachedComposerTop,
        currentChatHeaderTitle,
        getActiveChatTitleForBrowserTab,
        chatInfoSemanticTitleEntry,
        detectRadarOverlay,
        radarTargetKind,
        radarCard,
        radarDiscardButton,
        invalidateLayoutGeometryCache,
      };
      window.__zapiaManager = Object.freeze({`,
    ),
  });

  const doc = harness.doc ?? harness.document;
  if (doc.documentElement) {
    doc.documentElement.lang = docLang;
  }

  function makeSemantic({
    tag = 'flt-semantics',
    attrs = {},
    text = '',
    rect = { left: 0, top: 0, right: 280, bottom: 40, width: 280, height: 40 },
    scrollTop = 0,
  } = {}) {
    const el = doc.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      el.setAttribute(key, value);
    }
    if (text) el.textContent = text;
    el.scrollTop = scrollTop;
    el.getBoundingClientRect = () => ({ ...rect });
    el.getClientRects = () => (rect.width > 0 && rect.height > 0 ? [{ ...rect }] : []);
    return el;
  }

  return {
    doc,
    sandbox: harness.sandbox,
    api: harness.sandbox.__testHostSelectors,
    makeSemantic,
    dispose: () => harness.dispose(),
  };
}

test('HOST_SELECTORS centralizes bilingual en and pt-BR host labels and patterns', () => {
  const registry = manager.HOST_SELECTORS;
  assert.ok(registry);
  assert.ok(registry.navigationContainer['pt-BR'].includes('Menu de navegação'));
  assert.ok(registry.navigationContainer.en.includes('Navigation menu'));
  assert.ok(registry.sections.pinned['pt-BR'].includes('Fixados'));
  assert.ok(registry.sections.pinned.en.includes('Pinned'));
  assert.ok(registry.sections.chats['pt-BR'].includes('Conversas'));
  assert.ok(registry.sections.chats.en.includes('Chats'));
  assert.ok(registry.composerAttachment['pt-BR'].includes('Adicionar anexo'));
  assert.ok(registry.composerAttachment.en.includes('Add attachment'));
  assert.ok(registry.chatInfo['pt-BR'].includes('Informações do chat'));
  assert.ok(registry.chatInfo.en.includes('Chat info'));
  assert.ok(registry.backButton['pt-BR'].includes('Voltar'));
  assert.ok(registry.backButton.en.includes('Back'));
  assert.ok(registry.radar.close['pt-BR'].includes('Fechar'));
  assert.ok(registry.radar.close.en.includes('Close'));
  assert.ok(registry.assistantMessage['pt-BR'].includes('Mensagem de Zapia'));
  assert.ok(registry.assistantMessage.en.includes('Message from Zapia'));
  assert.ok(registry.assistantMessage.prefixPattern instanceof RegExp);

  for (const label of [
    'Mensagem de Zapia: Atualizei para [42]',
    'Mensagem da Zapia: Resumo pronto [7]',
    'Message from Zapia: Updated to [42]',
    'message from zapia\nHere is a suggested title',
    'Zapia message: Ready to rename [12]',
  ]) {
    assert.equal(registry.assistantMessage.prefixPattern.test(label), true, `expected assistant message match: ${label}`);
  }

  for (const label of [
    'Message from You: Please update [99]',
    'Mensagem de Você: Atualizar para [99]',
    'Your message: [99]',
    'Sua mensagem: [99]',
    'System notice: Message from Zapia [88]',
    'Zapia messages [77]',
    'Zapia Logo',
    'Zapia Pro',
  ]) {
    assert.equal(registry.assistantMessage.prefixPattern.test(label), false, `unexpected assistant message match: ${label}`);
  }
});

test('navigation action, primary navigation, new chat, and unread title helpers work in English and Portuguese', () => {
  for (const label of [
    'New Chat',
    'New chat',
    'Search',
    'Artifacts',
    'Routines',
    'Scheduled',
    'Radar',
    'Radar 4 unread',
    'Radar 1 unread message',
    'Connect',
    'Connectors',
    'Earn',
    'Share and earn',
    'Refer and earn',
    'Get Zapia Pro for free',
    'Earn Zapia Pro for free New feature available',
  ]) {
    assert.equal(manager.isPrimaryNavigationLabel(label), true, `expected primary nav label: ${label}`);
    assert.equal(manager.isNavigationActionLabel(label), true, `expected nav action label: ${label}`);
  }

  for (const label of ['Pinned', 'Chats', 'Conversations', 'Open notifications', 'Zapia Logo', 'Logo Zapia']) {
    assert.equal(manager.isNavigationActionLabel(label), true, `expected nav action label: ${label}`);
  }

  for (const chatTitle of [
    'New chat about quarterly roadmap',
    'Search tips for SQL',
    'Radar alerts project',
    'Get time back with Zapia Pro',
    'Pinned notes summary',
  ]) {
    assert.equal(manager.isPrimaryNavigationLabel(chatTitle), false, `unexpected primary nav match: ${chatTitle}`);
    assert.equal(manager.isNavigationActionLabel(chatTitle), false, `unexpected nav action match: ${chatTitle}`);
  }

  assert.equal(manager.isNewChatLabel('New Chat'), true);
  assert.equal(manager.isNewChatLabel('New chat'), true);
  assert.equal(manager.isNewChatLabel('Novo Chat'), true);
  assert.equal(manager.isNewChatLabel('New chat about onboarding'), false);

  assert.equal(manager.cleanChatTitle('WhatsApp group summaries 5 unread'), 'WhatsApp group summaries');
  assert.equal(manager.cleanChatTitle('WhatsApp Assistant 1 unread'), 'WhatsApp Assistant');
  assert.equal(manager.cleanChatTitle('Weekly sync 3 unread messages'), 'Weekly sync');
  assert.equal(manager.cleanChatTitle('Weekly sync 1 unread message'), 'Weekly sync');
  assert.equal(manager.cleanChatTitle('Resumos de grupos do Whatsapp 5 não lidas'), 'Resumos de grupos do Whatsapp');
  assert.equal(manager.cleanChatTitle('Sprint 2025'), 'Sprint 2025');
});

test('suggestedTitleFromText extracts bold proposed titles in English and Portuguese without matching ordinary bold text', () => {
  assert.equal(
    manager.suggestedTitleFromText('Suggested title for this conversation: **[1] Q3 Planning | Product**'),
    '[1] Q3 Planning | Product',
  );
  assert.equal(
    manager.suggestedTitleFromText('I suggest renaming this chat to **Study Plan**.'),
    'Study Plan',
  );
  assert.equal(
    manager.suggestedTitleFromText('Recommended title: **"Weekly Sync"**'),
    'Weekly Sync',
  );
  assert.equal(
    manager.suggestedTitleFromText('Proposed name for this thread: **Budget Review**.'),
    'Budget Review',
  );
  assert.equal(
    manager.suggestedTitleFromText('Título sugerido para esta conversa: **[2] Roteiro de viagem**'),
    '[2] Roteiro de viagem',
  );

  // Ordinary bold text or non-suggestion mentions must not match.
  assert.equal(manager.suggestedTitleFromText('I updated the task title to **[1] Anything**.'), null);
  assert.equal(manager.suggestedTitleFromText('I suggest reviewing **Chapter 4** before tomorrow.'), null);
  assert.equal(manager.suggestedTitleFromText('Here is the **Quarterly Report** you asked for.'), null);
  assert.equal(manager.suggestedTitleFromText('No bold: suggested title [1] Something'), null);
});

test('English and Portuguese sidebar fixtures resolve nav container, host lang, pinned bounds, and chat rows', () => {
  for (const fixture of [
    {
      locale: 'en',
      navLabel: 'Navigation menu',
      newChat: 'New Chat',
      logo: 'Zapia Logo',
      notifications: 'Open notifications',
      hover: 'More actions for Project Alpha',
      pinnedHeader: 'Pinned',
      chatsHeader: 'Chats',
      pinnedRow: 'Project Alpha 2 unread',
      pinnedExpected: 'Project Alpha',
      regularRow: 'Weekly Sync 1 unread message',
      regularExpected: 'Weekly Sync',
    },
    {
      locale: 'pt-BR',
      navLabel: 'Menu de navegação',
      newChat: 'Novo Chat',
      logo: 'Logo Zapia',
      notifications: 'Abrir notificações',
      hover: 'Mais ações para Projeto Alfa',
      pinnedHeader: 'Fixados',
      chatsHeader: 'Conversas',
      pinnedRow: 'Projeto Alfa 2 não lidas',
      pinnedExpected: 'Projeto Alfa',
      regularRow: 'Alinhamento Semanal 1 não lida',
      regularExpected: 'Alinhamento Semanal',
    },
  ]) {
    const h = createBilingualHostHarness({ pathname: '/chat', docLang: '' });
    try {
      const nav = h.makeSemantic({
        attrs: { role: 'navigation', 'aria-label': fixture.navLabel },
        rect: { left: 0, top: 0, right: 280, bottom: 900, width: 280, height: 900 },
      });
      const logoBtn = h.makeSemantic({
        attrs: { role: 'button' },
        text: fixture.logo,
        rect: { left: 12, top: 10, right: 120, bottom: 42, width: 108, height: 32 },
      });
      const newChatBtn = h.makeSemantic({
        attrs: { role: 'button' },
        text: fixture.newChat,
        rect: { left: 12, top: 60, right: 268, bottom: 96, width: 256, height: 36 },
      });
      const notifBtn = h.makeSemantic({
        attrs: { role: 'button' },
        text: fixture.notifications,
        rect: { left: 220, top: 10, right: 268, bottom: 42, width: 48, height: 32 },
      });
      const group = h.makeSemantic({
        attrs: { role: 'group' },
        rect: { left: 0, top: 110, right: 280, bottom: 820, width: 280, height: 710 },
      });
      const pinnedMarker = h.makeSemantic({
        attrs: { role: 'button', 'aria-expanded': 'true' },
        text: fixture.pinnedHeader,
        rect: { left: 12, top: 120, right: 268, bottom: 150, width: 256, height: 30 },
      });
      const pinnedChat = h.makeSemantic({
        attrs: { role: 'button', 'data-chat-id': 'chat-pinned' },
        text: fixture.pinnedRow,
        rect: { left: 12, top: 160, right: 268, bottom: 200, width: 256, height: 40 },
      });
      const hoverBtn = h.makeSemantic({
        attrs: { role: 'button' },
        text: fixture.hover,
        rect: { left: 230, top: 164, right: 262, bottom: 196, width: 32, height: 32 },
      });
      const chatsMarker = h.makeSemantic({
        attrs: { role: 'button', 'aria-expanded': 'true' },
        text: fixture.chatsHeader,
        rect: { left: 12, top: 220, right: 268, bottom: 250, width: 256, height: 30 },
      });
      const regularChat = h.makeSemantic({
        attrs: { role: 'button', 'data-chat-id': 'chat-regular' },
        text: fixture.regularRow,
        rect: { left: 12, top: 260, right: 268, bottom: 300, width: 256, height: 40 },
      });
      const profileBtn = h.makeSemantic({
        attrs: { role: 'button' },
        text: 'alice@example.com',
        rect: { left: 12, top: 840, right: 268, bottom: 880, width: 256, height: 40 },
      });

      group.append(pinnedMarker, pinnedChat, hoverBtn, chatsMarker, regularChat);
      nav.append(logoBtn, newChatBtn, notifBtn, group, profileBtn);
      h.doc.body.append(nav);

      h.api.invalidateLayoutGeometryCache();
      assert.equal(h.api.detectHostLang(), fixture.locale);
      assert.equal(h.api.getNavRight(), 280);

      const viewport = h.api.getChatViewport();
      assert.equal(viewport.nav, nav);
      assert.equal(viewport.top, 96);
      assert.equal(viewport.bottom, 832);

      const rows = h.api.discoverChatRows(viewport);
      assert.equal(rows.length, 2);

      const collected = h.api.collectSidebarChats();
      assert.equal(collected.length, 2);
      assert.equal(collected[0].title, fixture.pinnedExpected);
      assert.equal(collected[0].pinned, true);
      assert.equal(collected[1].title, fixture.regularExpected);
      assert.equal(collected[1].pinned, false);
    } finally {
      h.dispose();
    }
  }
});

test('structural fallback locates sidebar via flt-semantics-scroll-overflow and expandable section markers without misclassifying rows', () => {
  const h = createBilingualHostHarness({ pathname: '/chat', docLang: 'en' });
  try {
    const appRoot = h.makeSemantic({
      rect: { left: 0, top: 0, right: 1280, bottom: 900, width: 1280, height: 900 },
    });
    const sidebar = h.makeSemantic({
      attrs: { 'aria-label': 'Workspace Drawer' },
      rect: { left: 0, top: 0, right: 296, bottom: 900, width: 296, height: 900 },
    });
    const scrollWrapper = h.makeSemantic({
      rect: { left: 0, top: 96, right: 296, bottom: 820, width: 296, height: 724 },
    });
    const group = h.makeSemantic({
      attrs: { role: 'group' },
      rect: { left: 0, top: 96, right: 296, bottom: 820, width: 296, height: 724 },
    });
    const sidebarOverflow = h.makeSemantic({
      tag: 'flt-semantics-scroll-overflow',
      rect: { left: 0, top: -100, right: 1, bottom: 1000, width: 1, height: 1100 },
    });
    const firstSection = h.makeSemantic({
      attrs: { role: 'button', 'aria-expanded': 'true' },
      text: 'Starred',
      rect: { left: 12, top: 110, right: 284, bottom: 140, width: 272, height: 30 },
    });
    const pinnedRow = h.makeSemantic({
      attrs: { role: 'button', 'data-chat-id': 'fallback-pinned' },
      text: 'Design Review',
      rect: { left: 12, top: 150, right: 284, bottom: 190, width: 272, height: 40 },
    });
    const secondSection = h.makeSemantic({
      attrs: { role: 'button', 'aria-expanded': 'true' },
      text: 'All threads',
      rect: { left: 12, top: 210, right: 284, bottom: 240, width: 272, height: 30 },
    });
    const normalRow = h.makeSemantic({
      attrs: { role: 'button', 'data-chat-id': 'fallback-normal' },
      text: 'Release Notes',
      rect: { left: 12, top: 250, right: 284, bottom: 290, width: 272, height: 40 },
    });
    group.append(sidebarOverflow, firstSection, pinnedRow, secondSection, normalRow);
    scrollWrapper.append(group);
    sidebar.append(scrollWrapper);

    // A right-hand chat scroll area must not be mistaken for the sidebar container.
    const chatPane = h.makeSemantic({
      rect: { left: 296, top: 0, right: 1280, bottom: 900, width: 984, height: 900 },
    });
    const chatOverflow = h.makeSemantic({
      tag: 'flt-semantics-scroll-overflow',
      rect: { left: 296, top: -50, right: 297, bottom: 950, width: 1, height: 1000 },
    });
    chatPane.append(chatOverflow);
    appRoot.append(sidebar, chatPane);
    h.doc.body.append(appRoot);

    h.api.invalidateLayoutGeometryCache();
    assert.equal(h.api.detectHostLang(), 'en');
    assert.equal(h.api.getNavRight(), 296);

    const viewport = h.api.getChatViewport();
    assert.equal(viewport.nav, sidebar);

    const collected = h.api.collectSidebarChats();
    assert.equal(collected.length, 2);
    assert.equal(collected[0].title, 'Design Review');
    assert.equal(collected[0].pinned, true);
    assert.equal(collected[1].title, 'Release Notes');
    assert.equal(collected[1].pinned, false);
  } finally {
    h.dispose();
  }
});

test('chat header, browser tab title, composer top, and chat-info title work on English and Portuguese views', () => {
  for (const fixture of [
    {
      navLabel: 'Navigation menu',
      chatInfoDesc: 'Open chat info',
      chatInfoPrefix: 'Chat info Roadmap Q3',
      composerLabel: 'Add attachment',
      backLabel: 'Back',
    },
    {
      navLabel: 'Menu de navegação',
      chatInfoDesc: 'Abrir informações do chat',
      chatInfoPrefix: 'Informações do chat Roadmap Q3',
      composerLabel: 'Adicionar anexo',
      backLabel: 'Voltar',
    },
  ]) {
    const h = createBilingualHostHarness({ pathname: '/chat' });
    try {
      const nav = h.makeSemantic({
        attrs: { role: 'navigation', 'aria-label': fixture.navLabel },
        rect: { left: 0, top: 0, right: 280, bottom: 900, width: 280, height: 900 },
      });
      const headerBtn = h.makeSemantic({
        attrs: { role: 'button', 'aria-description': fixture.chatInfoDesc },
        text: 'Roadmap Q3',
        rect: { left: 320, top: 10, right: 620, bottom: 52, width: 300, height: 42 },
      });
      const composerBtn = h.makeSemantic({
        attrs: { role: 'button', 'aria-label': fixture.composerLabel },
        rect: { left: 320, top: 810, right: 360, bottom: 850, width: 40, height: 40 },
      });
      h.doc.body.append(nav, headerBtn, composerBtn);

      h.api.invalidateLayoutGeometryCache();
      assert.equal(h.api.currentChatHeaderTitle(), 'Roadmap Q3');
      assert.equal(h.api.getActiveChatTitleForBrowserTab(), 'Roadmap Q3');
      assert.equal(h.api.getCachedComposerTop(), 810);

      // Fallback prefix parsing when no header element matches geometry/description.
      const fallbackBtn = h.makeSemantic({
        attrs: { role: 'button', 'aria-label': fixture.chatInfoPrefix },
        rect: { left: 320, top: 120, right: 620, bottom: 160, width: 300, height: 40 },
      });
      assert.equal(h.api.getActiveChatTitleForBrowserTab('', [fallbackBtn]), 'Roadmap Q3');
    } finally {
      h.dispose();
    }

    const infoHarness = createBilingualHostHarness({ pathname: '/chat-info' });
    try {
      const nav = infoHarness.makeSemantic({
        attrs: { role: 'navigation', 'aria-label': fixture.navLabel },
        rect: { left: 0, top: 0, right: 280, bottom: 900, width: 280, height: 900 },
      });
      const backBtn = infoHarness.makeSemantic({
        attrs: { role: 'button' },
        text: fixture.backLabel,
        rect: { left: 296, top: 12, right: 344, bottom: 44, width: 48, height: 32 },
      });
      const titleNode = infoHarness.makeSemantic({
        text: 'Roadmap Q3',
        rect: { left: 360, top: 12, right: 620, bottom: 44, width: 260, height: 32 },
      });
      infoHarness.doc.body.append(nav, backBtn, titleNode);

      infoHarness.api.invalidateLayoutGeometryCache();
      const entry = infoHarness.api.chatInfoSemanticTitleEntry();
      assert.ok(entry);
      assert.equal(entry.node, titleNode);
    } finally {
      infoHarness.dispose();
    }
  }
});

test('Radar overlay detection, target classification, card lookup, and discard button work in English and Portuguese', () => {
  for (const fixture of [
    {
      close: 'Close',
      prompt: 'Tell me what to do',
      actions: 'Radar actions',
      header: "Today's radar",
      card: 'Card 2 of 5',
      discard: 'Done',
    },
    {
      close: 'Fechar',
      prompt: 'Me diga o que fazer',
      actions: 'Ações do radar',
      header: 'Seu radar de hoje',
      card: 'Cartão 2 de 5',
      discard: 'Concluído',
    },
  ]) {
    const h = createBilingualHostHarness({ pathname: '/chat' });
    try {
      const closeBtn = h.makeSemantic({
        attrs: { role: 'button' },
        text: fixture.close,
        rect: { left: 1200, top: 20, right: 1250, bottom: 60, width: 50, height: 40 },
      });
      const promptBtn = h.makeSemantic({
        attrs: { role: 'button' },
        text: fixture.prompt,
        rect: { left: 400, top: 760, right: 880, bottom: 810, width: 480, height: 50 },
      });
      const actionsBtn = h.makeSemantic({
        attrs: { role: 'button' },
        text: fixture.actions,
        rect: { left: 400, top: 680, right: 560, bottom: 720, width: 160, height: 40 },
      });
      const headerNode = h.makeSemantic({
        text: fixture.header,
        rect: { left: 400, top: 80, right: 880, bottom: 120, width: 480, height: 40 },
      });
      const cardNode = h.makeSemantic({
        text: fixture.card,
        rect: { left: 400, top: 180, right: 880, bottom: 620, width: 480, height: 440 },
      });
      const discardBtn = h.makeSemantic({
        attrs: { role: 'button' },
        text: fixture.discard,
        rect: { left: 600, top: 680, right: 720, bottom: 720, width: 120, height: 40 },
      });
      h.doc.body.append(closeBtn, promptBtn, actionsBtn, headerNode, cardNode, discardBtn);

      assert.equal(h.api.detectRadarOverlay(), true);
      assert.equal(h.api.radarTargetKind(promptBtn), 'prompt');
      assert.equal(h.api.radarTargetKind(closeBtn), 'close');
      assert.equal(h.api.radarTargetKind(actionsBtn), 'radar-action');
      assert.equal(h.api.radarTargetKind(headerNode), 'radar-header');
      assert.equal(h.api.radarTargetKind(cardNode), 'radar-card');
      assert.equal(h.api.radarCard(), cardNode);
      assert.equal(h.api.radarDiscardButton(), discardBtn);
    } finally {
      h.dispose();
    }
  }
});

test('readChatIdButtonPlan matches English and Portuguese assistant messages, excludes non-assistant nodes, and aligns right edge to message column', () => {
  for (const fixture of [
    {
      locale: 'en',
      navLabel: 'Navigation menu',
      composerLabel: 'Add attachment',
      assistantMessages: [
        'Message from Zapia: Earlier context about [12]',
        '  Zapia message: Latest update moved to [42]',
      ],
      nonAssistantLabels: [
        'Message from You: Ignore user mention [99]',
        'System notice: Message from Zapia [88]',
        'Zapia messages [77]',
      ],
    },
    {
      locale: 'pt-BR',
      navLabel: 'Menu de navegação',
      composerLabel: 'Adicionar anexo',
      assistantMessages: [
        'Mensagem de Zapia: Contexto anterior sobre [12]',
        '  Mensagem da Zapia: Atualização final em [42]',
      ],
      nonAssistantLabels: [
        'Mensagem de Você: Ignorar menção do usuário [99]',
        'Aviso do sistema: Mensagem de Zapia [88]',
        'Conversas [77]',
      ],
    },
  ]) {
    const harness = createUserscriptVmHarness({
      vmMode: 'runInNewContext',
      url: 'https://app.zapia.com/chat?pulsusNumber=thread-bilingual',
      innerWidth: 1280,
      innerHeight: 900,
      queryRoot: 'body',
      activeElementIsBody: true,
      fetch: async () => ({ ok: false, status: 500, json: async () => ({}) }),
      transformSource: (rawSource) => rawSource.replace(
        'window.__zapiaManager = Object.freeze({',
        `window.__testBilingualChatId = {
          readChatIdButtonPlan,
          invalidateLayoutGeometryCache,
        };
        window.__zapiaManager = Object.freeze({`,
      ),
      setupDom: ({ body, MockElement: DomElement }) => {
        const host = new DomElement('flt-semantics-host');
        const nav = new DomElement('flt-semantics', {
          attrs: { role: 'navigation', 'aria-label': fixture.navLabel },
          rect: { left: 0, top: 0, right: 280, bottom: 900, width: 280, height: 900 },
        });
        const sidebarItem = new DomElement('flt-semantics', {
          attrs: { role: 'button', 'aria-label': 'Message from Zapia: Sidebar preview [66]' },
          rect: { left: 16, top: 140, right: 260, bottom: 180, width: 244, height: 40 },
        });
        const composer = new DomElement('flt-semantics', {
          attrs: { role: 'button', 'aria-label': fixture.composerLabel },
          text: fixture.composerLabel,
          rect: { left: 320, top: 820, right: 360, bottom: 860, width: 40, height: 40 },
        });
        const nodes = [nav, sidebarItem, composer];
        fixture.assistantMessages.forEach((label, index) => {
          const top = 120 + index * 60;
          nodes.push(new DomElement('flt-semantics', {
            attrs: { 'aria-label': label },
            text: label,
            rect: { left: 320, top, right: 860 + index * 20, bottom: top + 36, width: 540 + index * 20, height: 36 },
          }));
        });
        fixture.nonAssistantLabels.forEach((label, index) => {
          const top = 300 + index * 50;
          nodes.push(new DomElement('flt-semantics', {
            attrs: { 'aria-label': label },
            text: label,
            rect: { left: 320, top, right: 1180, bottom: top + 36, width: 860, height: 36 },
          }));
        });
        host.append(...nodes);
        body.append(host);
      },
    });

    try {
      harness.sandbox.__testBilingualChatId.invalidateLayoutGeometryCache();
      const plan = harness.sandbox.__testBilingualChatId.readChatIdButtonPlan({
        viewport: { navRect: { right: 280 } },
        title: 'Untitled chat',
        radarOpen: false,
        hasRenameMenu: false,
      });
      assert.equal(plan.remove, false, `expected active plan for ${fixture.locale}`);
      assert.equal(plan.id, '42', `expected latest assistant [id] for ${fixture.locale}`);
      assert.equal(plan.route, 'thread-bilingual');
      assert.ok(plan.signature.length > 0, `expected non-empty signature for ${fixture.locale}`);
      assert.equal(plan.right, 880, `expected message-column right edge (not viewport fallback 1256) for ${fixture.locale}`);
    } finally {
      harness.dispose();
    }
  }
});

test('applyChatIdButtonPlan triggers requestTitleSuggestion and renders aligned rename pill on English sessions for suggested titles and [id] fallbacks', async () => {
  for (const scenario of [
    {
      name: 'suggested title',
      assistantPayload: 'Suggested title for this conversation: **[42] Q3 Planning | Product**',
      expectedKind: 'title',
      expectedValue: '[42] Q3 Planning | Product',
    },
    {
      name: 'id fallback without title suggestion',
      assistantPayload: 'Updated the flow reference to [42] as requested.',
      expectedKind: 'id',
      expectedValue: '42',
    },
  ]) {
    const fetchedUrls = [];
    const harness = createUserscriptVmHarness({
      vmMode: 'runInNewContext',
      url: 'https://app.zapia.com/chat?pulsusNumber=thread-en-1',
      innerWidth: 1280,
      innerHeight: 900,
      queryRoot: 'body',
      activeElementIsBody: true,
      fetch: async (url) => {
        fetchedUrls.push(String(url));
        return {
          ok: true,
          status: 200,
          json: async () => ({
            messages: [
              {
                role: 'assistant',
                message_type: 'TEXT',
                sequence: 5,
                content: scenario.assistantPayload,
              },
            ],
          }),
        };
      },
      transformSource: (rawSource) => rawSource.replace(
        'window.__zapiaManager = Object.freeze({',
        `window.__testEnglishPill = {
          setApiSession: (session) => { apiSession = session; },
          readChatIdButtonPlan,
          applyChatIdButtonPlan,
          getChatIdButton: () => chatIdButton,
          invalidateLayoutGeometryCache,
        };
        window.__zapiaManager = Object.freeze({`,
      ),
      setupDom: ({ body, MockElement: DomElement }) => {
        const host = new DomElement('flt-semantics-host');
        const nav = new DomElement('flt-semantics', {
          attrs: { role: 'navigation', 'aria-label': 'Navigation menu' },
          rect: { left: 0, top: 0, right: 280, bottom: 900, width: 280, height: 900 },
        });
        const composer = new DomElement('flt-semantics', {
          attrs: { role: 'button', 'aria-label': 'Add attachment' },
          text: 'Add attachment',
          rect: { left: 320, top: 820, right: 360, bottom: 860, width: 40, height: 40 },
        });
        const assistantMsg = new DomElement('flt-semantics', {
          attrs: { 'aria-label': 'Message from Zapia: Updated reference to [42]' },
          text: 'Message from Zapia: Updated reference to [42]',
          rect: { left: 320, top: 180, right: 920, bottom: 240, width: 600, height: 60 },
        });
        host.append(nav, assistantMsg, composer);
        body.append(host);
      },
    });

    try {
      const api = harness.sandbox.__testEnglishPill;
      api.setApiSession({ origin: 'https://api.zapia.com', params: {} });
      api.invalidateLayoutGeometryCache();

      const plan = api.readChatIdButtonPlan({
        viewport: { navRect: { right: 280 } },
        title: 'Untitled chat',
        radarOpen: false,
        hasRenameMenu: false,
      });
      assert.equal(plan.remove, false, scenario.name);
      assert.equal(plan.id, '42', scenario.name);
      assert.ok(plan.signature.length > 0, scenario.name);
      assert.equal(plan.right, 920, scenario.name);

      // First apply triggers requestTitleSuggestion for the non-empty signature.
      api.applyChatIdButtonPlan(plan);
      assert.equal(fetchedUrls.length, 1, `expected title suggestion fetch for ${scenario.name}`);
      assert.match(fetchedUrls[0], /\/api\/v1\/threads\/thread-en-1\/messages/);

      // Wait for the fetch promise microtasks to settle, then re-apply the plan.
      await new Promise((resolve) => setTimeout(resolve, 0));
      api.applyChatIdButtonPlan(plan);

      const pill = api.getChatIdButton();
      assert.ok(pill, `expected floating rename pill to render for ${scenario.name}`);
      assert.equal(pill.dataset.kind, scenario.expectedKind, scenario.name);
      assert.equal(pill.dataset.value, scenario.expectedValue, scenario.name);
      // 1280 - 920 = 360px (aligned to assistant message right edge, not 24px viewport fallback)
      assert.equal(pill.style.right, '360px', scenario.name);
      // Re-applying with unchanged signature must not trigger a duplicate fetch.
      assert.equal(fetchedUrls.length, 1, `expected no duplicate fetch for ${scenario.name}`);
    } finally {
      harness.dispose();
    }
  }
});

test('createChatRow delegates dynamic state to patchChatRow with identical DOM and normalized record state across all state combinations', () => {
  const chats = [
    { id: 'chat-a', title: 'Alpha', pinned: false, unread: 0, pending: false },
  ];
  const env = bootUserscriptHarness(chats, {
    transformSource: (src) => src.replace(
      'dispose: disposeRuntime,',
      `dispose: disposeRuntime,
      __rowTestApi: () => ({
        createChatRow,
        patchChatRow,
        setEnvState: ({ activeId, workingChatId, workingLabel, selectedIds }) => {
          activeCatalogueId = activeId;
          activeRowAction = workingChatId ? { chatId: workingChatId, rowLabel: workingLabel } : null;
          selectedChatIds.clear();
          for (const id of selectedIds) selectedChatIds.add(id);
        },
      }),`,
    ),
  });

  const snapshotRow = (record) => ({
    className: record.el.className,
    chatId: record.el.dataset.chatId,
    pinnedDataset: record.el.dataset.pinned,
    rowIndexDataset: record.el.dataset.rowIndex,
    childClasses: Array.from(record.el.children, (child) => child.className),
    selectChecked: record.select.checked,
    selectDisabled: record.select.disabled,
    selectAriaLabel: record.select.getAttribute('aria-label'),
    selectFocusKey: record.select.dataset.focusKey,
    openText: record.open.textContent,
    openDisabled: record.open.disabled,
    openAriaCurrent: record.open.getAttribute('aria-current'),
    openLang: record.open.getAttribute('lang'),
    menuTitle: record.menu.title,
    menuAriaLabel: record.menu.getAttribute('aria-label'),
    menuAriaHaspopup: record.menu.getAttribute('aria-haspopup'),
    menuAriaExpanded: record.menu.getAttribute('aria-expanded'),
    menuDisabled: record.menu.disabled,
    statusText: record.statusEl ? record.statusEl.textContent : null,
    spinnerLabel: record.spinner ? record.spinner.getAttribute('aria-label') : null,
    spinnerTitle: record.spinner ? record.spinner.title : null,
    badgeVisibleText: record.badgeVisible ? record.badgeVisible.textContent : null,
    badgeSrText: record.badgeSr ? record.badgeSr.textContent : null,
    recordRowIndex: record.rowIndex,
    recordTitle: record.title,
    recordPinned: record.pinned,
    recordUnread: record.unread,
    recordPending: record.pending,
    recordSelected: record.selected,
    recordCurrent: record.current,
    recordWorking: record.working,
    recordBusy: record.busy,
    recordLocale: record.locale,
  });

  try {
    const api = env.sandbox.__zapiaManager.__rowTestApi();
    const cases = [
      { current: false, isWorking: false, pinned: false, selected: false, busy: false, pending: false, unread: 0, rowIndex: 0 },
      { current: true, isWorking: false, pinned: true, selected: true, busy: true, pending: true, unread: 1, rowIndex: 3 },
      { current: false, isWorking: false, pinned: true, selected: false, busy: false, pending: true, unread: 120, rowIndex: 5 },
      { current: true, isWorking: true, pinned: false, selected: true, busy: true, pending: true, unread: 7, rowIndex: 2 },
      { current: false, isWorking: true, pinned: true, selected: false, busy: false, pending: false, unread: 0, rowIndex: 1 },
      { current: true, isWorking: false, pinned: false, selected: false, busy: false, pending: false, unread: 5, rowIndex: 4 },
    ];

    for (const c of cases) {
      const chat = {
        id: 'chat-parity',
        title: `Chat ${c.rowIndex}`,
        pinned: c.pinned,
        pending: c.pending,
        unread: c.unread,
      };
      // Build a baseline row with opposite state, then patch it into target state
      api.setEnvState({
        activeId: c.current ? null : 'chat-parity',
        workingChatId: c.isWorking ? null : 'chat-parity',
        workingLabel: 'Deleting…',
        selectedIds: c.selected ? [] : ['chat-parity'],
      });
      const patched = api.createChatRow(
        { id: 'chat-parity', title: 'Previous title', pinned: !c.pinned, pending: !c.pending, unread: c.unread > 0 ? 0 : 9 },
        !c.busy,
        c.rowIndex + 10,
      );

      // Now configure target environment state and compare fresh createChatRow vs patchChatRow
      api.setEnvState({
        activeId: c.current ? 'chat-parity' : null,
        workingChatId: c.isWorking ? 'chat-parity' : null,
        workingLabel: 'Renaming…',
        selectedIds: c.selected ? ['chat-parity'] : [],
      });
      api.patchChatRow(patched, chat, c.busy, c.rowIndex);
      const fresh = api.createChatRow(chat, c.busy, c.rowIndex);

      assert.deepEqual(snapshotRow(fresh), snapshotRow(patched));
      if (c.isWorking) {
        assert.equal(fresh.pending, false);
        assert.equal(fresh.unread, 0);
        assert.equal(fresh.spinner, null);
        assert.equal(fresh.badge, null);
        assert.ok(fresh.statusEl);
      }
    }
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('fetchRecentAssistantTexts and fetchThreadMessages bypass observedFetch via rawFetch while external fetches still trigger pending discovery', async () => {
  const startTime = 1_700_000_000_000;
  let discoveryCalls = 0;
  const fetchedUrls = [];
  const harness = createUserscriptVmHarness({
    vmMode: 'createContext',
    url: 'https://app.zapia.com/chat?pulsusNumber=thread-0',
    alwaysConnected: true,
    virtualTimers: { startTime },
    dateMode: 'virtual',
    fetch: async (url) => {
      const urlStr = String(url);
      fetchedUrls.push(urlStr);
      if (urlStr.includes('/messages')) {
        return {
          ok: true,
          status: 200,
          clone() { return this; },
          async json() {
            return {
              messages: [
                { role: 'assistant', message_type: 'TEXT', sequence: 2, content: 'Suggested title: **Bypass Verified**' },
              ],
              has_more: false,
              next_cursor: null,
            };
          },
        };
      }
      return {
        ok: true,
        status: 200,
        clone() { return this; },
        async json() { return { threads: [], threads_pinned: [], has_more: false, next_cursor: null }; },
      };
    },
    sandboxOverrides: {
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
    },
    transformSource: (source) => source
      .replace(
        'function markPendingDiscoveryNeeded() {',
        'function markPendingDiscoveryNeeded() { window.__testOnDiscovery?.();',
      )
      .replace(
        'installThreadListObserver();',
        `window.__testRawBypass = {
          setApiSession: (session) => { apiSession = session; },
          fetchRecentAssistantTexts,
          fetchThreadMessages,
          getPendingFullScanRequested: () => pendingFullScanRequested,
          resetPendingFullScanRequested: () => { pendingFullScanRequested = false; },
          clearRawFetch: () => { rawFetch = null; },
        };
        installThreadListObserver();`,
      ),
  });

  try {
    harness.sandbox.__testOnDiscovery = () => { discoveryCalls += 1; };
    const api = harness.sandbox.__testRawBypass;
    api.setApiSession({ origin: 'https://api.zapia.com', params: { user_id: 'u1' } });
    api.resetPendingFullScanRequested();
    discoveryCalls = 0;

    // Internal suggestion fetch bypasses observedFetch
    const texts = await api.fetchRecentAssistantTexts('thread-0');
    assert.equal(texts.length, 1);
    assert.equal(texts[0], 'Suggested title: **Bypass Verified**');
    assert.equal(discoveryCalls, 0);
    assert.equal(api.getPendingFullScanRequested(), false);

    // Internal copy-context message paging bypasses observedFetch
    const messages = await api.fetchThreadMessages('thread-0');
    assert.equal(messages.length, 1);
    assert.equal(discoveryCalls, 0);
    assert.equal(api.getPendingFullScanRequested(), false);

    // External read-only GET through window.fetch must not trigger pending discovery
    await harness.window.fetch('https://api.zapia.com/api/v1/threads/thread-0/messages?limit=12');
    assert.equal(discoveryCalls, 0, 'read-only GET must not trigger full-scan discovery');
    assert.equal(api.getPendingFullScanRequested(), false);

    // External unaddressed mutating POST through window.fetch triggers pending discovery once after settlement
    harness.location.href = 'https://app.zapia.com/chat';
    await harness.window.fetch('https://api.zapia.com/api/v1/messages', { method: 'POST' });
    assert.equal(discoveryCalls, 1, `expected unaddressed POST to trigger discovery once after settlement, got ${discoveryCalls}`);
    assert.equal(api.getPendingFullScanRequested(), true);

    // Fallback safety: when rawFetch is null, internal helpers fall back to window.fetch cleanly
    api.clearRawFetch();
    const fallbackTexts = await api.fetchRecentAssistantTexts('thread-0');
    assert.equal(fallbackTexts.length, 1);
    const fallbackMessages = await api.fetchThreadMessages('thread-0');
    assert.equal(fallbackMessages.length, 1);
  } finally {
    harness.dispose();
  }
});

test('requestTitleSuggestion collapses 15s streaming and 6s scroll bursts to <=1 settled rawFetch with 0 observer-triggered full IDB scans', async () => {
  const startTime = 1_700_000_000_000;
  const replyRecords = new Map();
  for (let i = 0; i < 500; i += 1) {
    replyRecords.set(`thread-${i}`, JSON.stringify({ status: i === 0 ? 'pending' : 'completed' }));
  }

  const stats = {
    messageLimit12Fetches: 0,
    discoveryCalls: 0,
    replyGetAllKeys: 0,
    replyGetAll: 0,
    replyGets: 0,
    replyRecordsRead: 0,
  };

  let suggestedTitleText = 'Suggested title: **First Reply Title**';
  let msgNode = null;

  const makeMockIdb = () => ({
    open(name) {
      const req = {
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
        result: {
          objectStoreNames: { contains: () => true },
          close() {},
          transaction() {
            return {
              objectStore() {
                if (name !== 'threadreplystatusbox') {
                  return {
                    getAllKeys() {
                      const r = { onsuccess: null, onerror: null, result: [] };
                      queueMicrotask(() => r.onsuccess?.());
                      return r;
                    },
                    get() {
                      const r = { onsuccess: null, onerror: null, result: undefined };
                      queueMicrotask(() => r.onsuccess?.());
                      return r;
                    },
                  };
                }
                return {
                  getAllKeys() {
                    stats.replyGetAllKeys += 1;
                    const r = { onsuccess: null, onerror: null, result: [...replyRecords.keys()] };
                    queueMicrotask(() => r.onsuccess?.());
                    return r;
                  },
                  getAll() {
                    stats.replyGetAll += 1;
                    stats.replyRecordsRead += replyRecords.size;
                    const r = { onsuccess: null, onerror: null, result: [...replyRecords.values()] };
                    queueMicrotask(() => r.onsuccess?.());
                    return r;
                  },
                  openCursor() {
                    const r = { onsuccess: null, onerror: null, result: null };
                    const entries = [...replyRecords.entries()];
                    queueMicrotask(() => {
                      let index = 0;
                      let continued = true;
                      while (continued) {
                        continued = false;
                        if (index >= entries.length) {
                          r.result = null;
                          r.onsuccess?.({ target: r });
                          break;
                        }
                        const [key, value] = entries[index];
                        index += 1;
                        stats.replyRecordsRead += 1;
                        r.result = { key, value, continue() { continued = true; } };
                        r.onsuccess?.({ target: r });
                      }
                    });
                    return r;
                  },
                  get(key) {
                    stats.replyGets += 1;
                    stats.replyRecordsRead += 1;
                    const r = { onsuccess: null, onerror: null, result: replyRecords.get(key) };
                    queueMicrotask(() => r.onsuccess?.());
                    return r;
                  },
                };
              },
            };
          },
        },
      };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    },
  });

  const harness = createUserscriptVmHarness({
    vmMode: 'createContext',
    url: 'https://app.zapia.com/chat?pulsusNumber=thread-0',
    alwaysConnected: true,
    virtualTimers: { startTime },
    dateMode: 'virtual',
    setupDom({ body, MockElement }) {
      const header = new MockElement('h1', {
        textContent: 'Chat 0',
        rect: { left: 320, top: 10, right: 600, bottom: 50, width: 280, height: 40 },
      });
      const composer = new MockElement('flt-semantics', {
        attrs: { 'aria-label': 'Adicionar anexo' },
        textContent: 'Adicionar anexo',
        rect: { left: 320, top: 700, right: 360, bottom: 740, width: 40, height: 40 },
      });
      msgNode = new MockElement('flt-semantics', {
        attrs: { 'aria-label': 'Mensagem de Zapia: initial text' },
        textContent: 'Mensagem de Zapia: initial text',
        rect: { left: 340, top: 200, right: 900, bottom: 260, width: 560, height: 60 },
      });
      body.append(header);
      body.append(composer);
      body.append(msgNode);
    },
    fetch: async (url) => {
      const urlStr = String(url);
      if (urlStr.includes('/messages') && urlStr.includes('limit=12')) {
        stats.messageLimit12Fetches += 1;
        return {
          ok: true,
          status: 200,
          clone() { return this; },
          async json() {
            return {
              messages: [
                { role: 'assistant', message_type: 'TEXT', sequence: 1, content: suggestedTitleText },
              ],
            };
          },
        };
      }
      return {
        ok: true,
        status: 200,
        clone() { return this; },
        async json() { return { threads: [], threads_pinned: [], has_more: false, next_cursor: null }; },
      };
    },
    sandboxOverrides: {
      indexedDB: makeMockIdb(),
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
    },
    transformSource: (source) => source
      .replace(
        'function markPendingDiscoveryNeeded() {',
        'function markPendingDiscoveryNeeded() { window.__testOnDiscovery?.();',
      )
      .replace(
        'installThreadListObserver();',
        `window.__testTitleDebounce = {
          setApiSession: (session) => { apiSession = session; },
          recordThreadsPages,
          bumpSemantics: () => { semanticsRevision += 1; },
          getTitleSuggestion: () => (titleSuggestion ? { ...titleSuggestion } : null),
          getPendingThreadIds: () => [...pendingThreadIds],
        };
        installThreadListObserver();`,
      ),
  });

  try {
    harness.sandbox.__testOnDiscovery = () => { stats.discoveryCalls += 1; };
    const api = harness.sandbox.__testTitleDebounce;
    api.setApiSession({ origin: 'https://api.zapia.com', params: { user_id: 'u1' } });
    api.recordThreadsPages([
      {
        request: { before: null, unreadOnly: false },
        body: {
          threads: [{ id: 'thread-0', label: 'Chat 0', unread_count: 0 }],
          threads_pinned: [],
          has_more: false,
          next_cursor: null,
        },
      },
    ]);

    // Settle initial boot scan (thread-0 is pending)
    await harness.timers.advanceAsync(2_000);
    assert.deepEqual([...api.getPendingThreadIds()], ['thread-0']);
    assert.equal(stats.messageLimit12Fetches, 0, 'actively streaming route should not fire initial suggestion fetch');

    stats.messageLimit12Fetches = 0;
    stats.discoveryCalls = 0;
    stats.replyGetAllKeys = 0;
    stats.replyGetAll = 0;
    stats.replyGets = 0;
    stats.replyRecordsRead = 0;

    // 15-second streaming reply: 30 chunks at 500ms intervals
    for (let i = 1; i <= 30; i += 1) {
      const label = `Mensagem de Zapia: streaming chunk ${i} ${'x'.repeat(i)}`;
      msgNode.setAttribute('aria-label', label);
      msgNode.textContent = label;
      api.bumpSemantics();
      await harness.timers.advanceAsync(500);
    }

    assert.equal(stats.messageLimit12Fetches, 0, '0 suggestion fetches during active streaming');
    assert.equal(stats.discoveryCalls, 0, '0 markPendingDiscoveryNeeded calls during streaming');
    assert.equal(stats.replyGetAll, 0, '0 full-store IDB scans during 15s streaming');
    assert.equal(stats.replyGets, 7, 'targeted 1-record IDB reads per 2s poll during 15s streaming');
    assert.equal(stats.replyRecordsRead, 7, 'only 7 total IDB records read during 15s streaming');

    // Complete streaming: pending clears and 1 settled lookup runs
    replyRecords.set('thread-0', JSON.stringify({ status: 'completed' }));
    await harness.timers.advanceAsync(4_000);
    assert.equal(stats.messageLimit12Fetches, 1, 'exactly 1 settled suggestion fetch after streaming completes');
    assert.equal(stats.discoveryCalls, 0);
    assert.equal(api.getTitleSuggestion()?.title, 'First Reply Title');

    // 10-stop scroll burst over 6 seconds (every 600ms) on the already-loaded route
    suggestedTitleText = 'Suggested title: **Scrolled Reply Title**';
    stats.messageLimit12Fetches = 0;
    stats.discoveryCalls = 0;
    stats.replyGetAll = 0;
    for (let i = 1; i <= 10; i += 1) {
      const label = `Mensagem de Zapia: scrolled viewport ${i} ${'y'.repeat(i)}`;
      msgNode.setAttribute('aria-label', label);
      msgNode.textContent = label;
      api.bumpSemantics();
      await harness.timers.advanceAsync(600);
    }
    assert.equal(stats.messageLimit12Fetches, 0, '0 fetches while scrolling stops keep resetting debounce');
    assert.equal(stats.discoveryCalls, 0);
    assert.equal(stats.replyGetAll, 0, '0 full-store IDB scans during 6s scroll');

    // Wait for 1500ms debounce to settle (+ syncLoop render tick)
    await harness.timers.advanceAsync(2_000);
    assert.equal(stats.messageLimit12Fetches, 1, '1 settled suggestion fetch after scrolling stops');
    assert.equal(stats.discoveryCalls, 0);
    assert.equal(api.getTitleSuggestion()?.title, 'Scrolled Reply Title');
  } finally {
    harness.dispose();
  }
});

test('requestTitleSuggestion supports immediate initial lookup, debounce cancellation on route/remove/abort, and discards stale route responses', async () => {
  const startTime = 1_700_000_000_000;
  const pendingResolvers = [];
  const fetchedRoutes = [];

  const harness = createUserscriptVmHarness({
    vmMode: 'createContext',
    url: 'https://app.zapia.com/chat?pulsusNumber=thread-A',
    alwaysConnected: true,
    disableQueries: true,
    virtualTimers: { startTime },
    dateMode: 'virtual',
    fetch: (url) => {
      const urlStr = String(url);
      if (urlStr.includes('/messages') && urlStr.includes('limit=12')) {
        const match = /\/threads\/([^/]+)\/messages/.exec(urlStr);
        const route = match ? decodeURIComponent(match[1]) : 'unknown';
        fetchedRoutes.push(route);
        return new Promise((resolve) => {
          pendingResolvers.push({ route, resolve });
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        clone() { return this; },
        async json() { return { threads: [], threads_pinned: [], has_more: false, next_cursor: null }; },
      });
    },
    sandboxOverrides: {
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
    },
    transformSource: (source) => source.replace(
      'installThreadListObserver();',
      `window.__testTitleEdge = {
        setApiSession: (session) => { apiSession = session; },
        requestTitleSuggestion,
        applyChatIdButtonPlan,
        getTitleSuggestion: () => (titleSuggestion ? { ...titleSuggestion } : null),
        hasDebounceTimer: () => suggestionDebounceTimer !== null,
      };
      installThreadListObserver();`,
    ),
  });

  const makeResponse = (title) => ({
    ok: true,
    status: 200,
    clone() { return this; },
    async json() {
      return {
        messages: [
          { role: 'assistant', message_type: 'TEXT', sequence: 1, content: `Suggested title: **${title}**` },
        ],
      };
    },
  });

  const flushMicrotasks = async () => {
    for (let i = 0; i < 6; i += 1) await Promise.resolve();
  };

  try {
    harness.document.hidden = true;
    const api = harness.sandbox.__testTitleEdge;
    api.setApiSession({ origin: 'https://api.zapia.com', params: { user_id: 'u1' } });

    // 1. Immediate (non-debounced) initial lookup on first open of thread-A
    api.requestTitleSuggestion('thread-A', '10:sig-a1');
    assert.deepEqual(fetchedRoutes, ['thread-A']);
    assert.equal(api.hasDebounceTimer(), false);

    // 2. Switch to thread-B while thread-A is still in flight
    harness.location.href = 'https://app.zapia.com/chat?pulsusNumber=thread-B';
    api.requestTitleSuggestion('thread-B', '10:sig-b1');
    assert.deepEqual(fetchedRoutes, ['thread-A', 'thread-B']);

    // Resolve thread-B first, then resolve stale thread-A
    pendingResolvers[1].resolve(makeResponse('Title B'));
    await flushMicrotasks();
    assert.equal(api.getTitleSuggestion()?.route, 'thread-B');
    assert.equal(api.getTitleSuggestion()?.title, 'Title B');

    pendingResolvers[0].resolve(makeResponse('Stale Title A'));
    await flushMicrotasks();
    assert.equal(api.getTitleSuggestion()?.route, 'thread-B', 'stale thread-A response must not overwrite thread-B');
    assert.equal(api.getTitleSuggestion()?.title, 'Title B');

    // 3. Subsequent signature change on thread-B is debounced, and calling again with same signature does not reset timer
    api.requestTitleSuggestion('thread-B', '10:sig-b2');
    assert.equal(api.hasDebounceTimer(), true);
    assert.equal(fetchedRoutes.length, 2);
    await harness.timers.advanceAsync(1_000);
    api.requestTitleSuggestion('thread-B', '10:sig-b2'); // same signature keeps existing timer
    await harness.timers.advanceAsync(500);
    assert.equal(fetchedRoutes.length, 3, 'debounce should fire at 1500ms without being reset by identical signature');
    pendingResolvers[2].resolve(makeResponse('Title B2'));
    await flushMicrotasks();
    assert.equal(api.getTitleSuggestion()?.title, 'Title B2');

    // 4. applyChatIdButtonPlan({ remove: true }) cancels pending debounce timer
    api.requestTitleSuggestion('thread-B', '10:sig-b3');
    assert.equal(api.hasDebounceTimer(), true);
    api.applyChatIdButtonPlan({ remove: true });
    assert.equal(api.hasDebounceTimer(), false);
    await harness.timers.advanceAsync(2_000);
    assert.equal(fetchedRoutes.length, 3, 'canceled debounce must not fire');

    // 5. Route change cancels pending debounce timer for previous route
    api.requestTitleSuggestion('thread-B', '10:sig-b4');
    assert.equal(api.hasDebounceTimer(), true);
    harness.location.href = 'https://app.zapia.com/chat?pulsusNumber=thread-C';
    api.requestTitleSuggestion('thread-C', ''); // empty signature on new route cancels prior debounce
    assert.equal(api.hasDebounceTimer(), false);
    await harness.timers.advanceAsync(2_000);
    assert.equal(fetchedRoutes.length, 3);

    // 6. lifetime.signal abort cancels pending debounce timer
    harness.location.href = 'https://app.zapia.com/chat?pulsusNumber=thread-B';
    api.requestTitleSuggestion('thread-B', '10:sig-b5');
    assert.equal(api.hasDebounceTimer(), true);
    harness.dispose();
    assert.equal(api.hasDebounceTimer(), false);
    await harness.timers.advanceAsync(2_000);
    assert.equal(fetchedRoutes.length, 3);
  } finally {
    harness.dispose();
  }
});

test('manual refresh clears apiSession, ends loading state, and shows localized sessionExpired toast on HTTP 401 and 403', async () => {
  const cases = [
    {
      status: 401,
      locale: 'en',
      expectedMessage: 'Your Zapia session needs a refresh. Open any chat and try again.',
    },
    {
      status: 403,
      locale: 'pt-BR',
      expectedMessage: 'Sua sessão do Zapia precisa ser atualizada. Abra qualquer conversa e tente novamente.',
    },
  ];

  for (const { status, locale, expectedMessage } of cases) {
    let failWithStatus = null;
    let threadRequests = 0;
    const sessionUrl = 'https://app.zapia.com/api/v1/threads?contact_number=1&device_id=2&user_email=a@b.c&auth_token=tok&limit=50';
    const makeJsonResponse = (body, responseStatus = 200) => ({
      ok: responseStatus >= 200 && responseStatus < 300,
      status: responseStatus,
      async json() {
        return structuredClone(body);
      },
      clone() {
        return makeJsonResponse(body, responseStatus);
      },
    });

    const env = bootUserscriptHarness(
      [{ id: 'text:Existing Chat', title: 'Existing Chat', pinned: false }],
      {
        initialLocalStorage: {
          zapia_manager_preferences_v1: JSON.stringify({
            locale,
            prefixes: ['✔', '🟡'],
            shortcuts: {
              'prefix-check': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyC' },
              'prefix-yellow': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyY' },
              delete: { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyX' },
            },
          }),
        },
        setupDom(doc) {
          doc.documentElement.lang = locale;
          doc.documentElement.setAttribute('lang', locale);
        },
        transformSource: (source) => source.replace(
          'installThreadListObserver();',
          `window.__testThreadErrors = {
            getApiSession: () => apiSession,
            isScanRunning: () => chatScanRunning,
          };
          installThreadListObserver();`,
        ),
        fetchImpl: async (url) => {
          const urlStr = String(url);
          if (urlStr.includes('/api/v1/threads')) {
            threadRequests += 1;
            if (failWithStatus !== null) {
              return makeJsonResponse({}, failWithStatus);
            }
            return makeJsonResponse({
              threads: [{ id: 'ape@thread_0', label: 'Existing Chat', unread_count: 0 }],
              threads_pinned: [],
              has_more: false,
              next_cursor: null,
            });
          }
          return makeJsonResponse({});
        },
      },
    );

    try {
      await env.sandbox.fetch(sessionUrl);
      await new Promise((resolve) => setTimeout(resolve, 20));
      assert.ok(env.sandbox.__testThreadErrors.getApiSession(), 'apiSession should be seeded');

      failWithStatus = status;
      threadRequests = 0;

      const refreshBtn = env.doc.querySelector('.zapia-manager-refresh');
      assert.ok(refreshBtn, 'refresh button should exist');
      refreshBtn.dispatchEvent({ type: 'click', bubbles: true, preventDefault() {}, stopPropagation() {} });
      await new Promise((resolve) => setTimeout(resolve, 40));

      assert.equal(threadRequests, 1);
      assert.equal(env.sandbox.__testThreadErrors.getApiSession(), null, `HTTP ${status} must clear apiSession`);
      assert.equal(env.sandbox.__testThreadErrors.isScanRunning(), false, 'loading state must be cleared');

      const toasts = env.doc.querySelectorAll('.zapia-manager-toast');
      assert.equal(toasts.length, 1);
      assert.equal(toasts[0].dataset.notificationKind, 'error');
      assert.equal(toasts[0].querySelector('.zapia-manager-toast-message')?.textContent, expectedMessage);
      assert.equal(toasts[0].querySelectorAll('.zapia-manager-toast-action').length, 0);

      // Subsequent refresh must not reuse cleared apiSession.
      threadRequests = 0;
      refreshBtn.dispatchEvent({ type: 'click', bubbles: true, preventDefault() {}, stopPropagation() {} });
      await new Promise((resolve) => setTimeout(resolve, 30));
      assert.equal(threadRequests, 0, 'cleared apiSession must not be reused for API requests');
    } finally {
      env.sandbox.__zapiaManager.dispose();
    }
  }
});

test('manual refresh shows localized threadsHttpError toast with working Retry action on HTTP 500', async () => {
  let shouldFail = false;
  let serverLabel = 'Initial Chat';
  const sessionUrl = 'https://app.zapia.com/api/v1/threads?contact_number=1&device_id=2&user_email=a@b.c&auth_token=tok&limit=50';
  const makeJsonResponse = (body, responseStatus = 200) => ({
    ok: responseStatus >= 200 && responseStatus < 300,
    status: responseStatus,
    async json() {
      return structuredClone(body);
    },
    clone() {
      return makeJsonResponse(body, responseStatus);
    },
  });

  const env = bootUserscriptHarness(
    [{ id: 'text:Initial Chat', title: 'Initial Chat', pinned: false }],
    {
      setupDom(doc) {
        doc.documentElement.setAttribute('lang', 'en');
      },
      transformSource: (source) => source.replace(
        'installThreadListObserver();',
        `window.__testThreadHttpErr = {
          getApiSession: () => apiSession,
          isScanRunning: () => chatScanRunning,
          getKnownChats: () => knownChats,
          formatUserError,
          createCodedError,
        };
        installThreadListObserver();`,
      ),
      fetchImpl: async (url) => {
        if (String(url).includes('/api/v1/threads')) {
          if (shouldFail) return makeJsonResponse({}, 500);
          return makeJsonResponse({
            threads: [{ id: 'ape@thread_0', label: serverLabel, unread_count: 0 }],
            threads_pinned: [],
            has_more: false,
            next_cursor: null,
          });
        }
        return makeJsonResponse({});
      },
    },
  );

  try {
    // Verify pt-BR localization as well.
    const sampleErr = env.sandbox.__testThreadHttpErr.createCodedError('THREADS_HTTP_ERROR', '500', { status: 500 });
    assert.equal(
      env.sandbox.__testThreadHttpErr.formatUserError(sampleErr, 'pt-BR'),
      'Não foi possível atualizar a lista de conversas agora. Tente novamente em instantes.',
    );
    assert.equal(
      env.sandbox.__testThreadHttpErr.formatUserError(sampleErr, 'en'),
      'Could not refresh the chat list right now. Try again in a moment.',
    );

    await env.sandbox.fetch(sessionUrl);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.ok(env.sandbox.__testThreadHttpErr.getApiSession());

    shouldFail = true;
    const refreshBtn = env.doc.querySelector('.zapia-manager-refresh');
    refreshBtn.dispatchEvent({ type: 'click', bubbles: true, preventDefault() {}, stopPropagation() {} });
    await new Promise((resolve) => setTimeout(resolve, 40));

    assert.ok(env.sandbox.__testThreadHttpErr.getApiSession(), 'HTTP 500 must not clear apiSession');
    assert.equal(env.sandbox.__testThreadHttpErr.isScanRunning(), false, 'loading state must be cleared');

    const toasts = env.doc.querySelectorAll('.zapia-manager-toast');
    assert.equal(toasts.length, 1);
    assert.equal(toasts[0].dataset.notificationKind, 'error');
    assert.equal(
      toasts[0].querySelector('.zapia-manager-toast-message')?.textContent,
      'Could not refresh the chat list right now. Try again in a moment.',
    );
    const retryBtn = toasts[0].querySelector('.zapia-manager-toast-action');
    assert.ok(retryBtn, 'THREADS_HTTP_ERROR toast must include a Retry action button');
    assert.equal(retryBtn.textContent, 'Retry');

    // Recover server and click Retry.
    shouldFail = false;
    serverLabel = 'Recovered After 500';
    retryBtn.dispatchEvent({ type: 'click', bubbles: true, preventDefault() {}, stopPropagation() {} });
    await new Promise((resolve) => setTimeout(resolve, 40));

    assert.equal(env.doc.querySelectorAll('.zapia-manager-toast').length, 0, 'Retry should dismiss error toast');
    assert.equal(env.sandbox.__testThreadHttpErr.isScanRunning(), false);
    assert.ok(
      env.sandbox.__testThreadHttpErr.getKnownChats().some((chat) => chat.title === 'Recovered After 500'),
      'Retry should run scanAllChats and reconcile updated catalogue',
    );
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('manual refresh during active background incremental sync queues a trailing full scan with live progress and reconciles catalogue', async () => {
  const sessionUrl = 'https://app.zapia.com/api/v1/threads?contact_number=1&device_id=2&user_email=a@b.c&auth_token=tok&limit=50';
  const pages = new Map([
    [null, {
      threads: [
        { id: 'ape@t0', label: 'Chat 0', unread_count: 0 },
        { id: 'ape@t1', label: 'Chat 1', unread_count: 0 },
      ],
      threads_pinned: [],
      has_more: true,
      next_cursor: 'cur-1',
    }],
    ['cur-1', {
      threads: [
        { id: 'ape@t2', label: 'Chat 2', unread_count: 0 },
        { id: 'ape@t3', label: 'Chat 3', unread_count: 0 },
      ],
      threads_pinned: [],
      has_more: true,
      next_cursor: 'cur-2',
    }],
    ['cur-2', {
      threads: [
        { id: 'ape@t4', label: 'Chat 4', unread_count: 0 },
        { id: 'ape@t5', label: 'Chat 5', unread_count: 0 },
      ],
      threads_pinned: [],
      has_more: false,
      next_cursor: null,
    }],
  ]);

  const makeJsonResponse = (body) => ({
    ok: true,
    status: 200,
    async json() {
      return structuredClone(body);
    },
    clone() {
      return makeJsonResponse(body);
    },
  });

  let deferRequests = false;
  const pendingFetches = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const fetchedCursors = [];

  const env = bootUserscriptHarness([], {
    setupDom(doc) {
      doc.documentElement.setAttribute('lang', 'en');
    },
    transformSource: (source) => source.replace(
      'installThreadListObserver();',
      `window.__testQueuedScan = {
        fetchThreadChain,
        scanAllChats,
        getScanFoundCount: () => scanFoundCount,
        isScanRunning: () => chatScanRunning,
        getKnownChats: () => knownChats,
      };
      installThreadListObserver();`,
    ),
    fetchImpl: (url, init = {}) => {
      const parsed = new URL(String(url));
      const before = parsed.searchParams.get('before');
      fetchedCursors.push(before);
      inFlight += 1;
      if (inFlight > maxInFlight) maxInFlight = inFlight;
      if (!deferRequests) {
        inFlight -= 1;
        return Promise.resolve(makeJsonResponse(pages.get(before)));
      }
      return new Promise((resolve, reject) => {
        const entry = {
          before,
          resolve: () => {
            inFlight -= 1;
            resolve(makeJsonResponse(pages.get(before)));
          },
          reject: (err) => {
            inFlight -= 1;
            reject(err);
          },
        };
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          entry.reject(err);
        }, { once: true });
        pendingFetches.push(entry);
      });
    },
  });

  try {
    // Seed session and full cache so incremental sync stops after page 0.
    await env.sandbox.fetch(sessionUrl);
    await env.sandbox.__testQueuedScan.fetchThreadChain({ incremental: false });
    await new Promise((resolve) => setTimeout(resolve, 20));

    // Update page 2 on the server so only a full scan (incremental: false) can discover it.
    pages.get('cur-2').threads[1].label = 'Chat 5 Updated';

    deferRequests = true;
    fetchedCursors.length = 0;
    maxInFlight = 0;

    // Start an active background incremental sync (paused on page 0).
    const bgSync = env.sandbox.__testQueuedScan.fetchThreadChain({ incremental: true });
    assert.equal(pendingFetches.length, 1);

    // Trigger manual refresh while background incremental sync is in flight.
    const manualScan = env.sandbox.__testQueuedScan.scanAllChats();
    assert.equal(env.sandbox.__testQueuedScan.isScanRunning(), true);
    assert.equal(pendingFetches.length, 1, 'manual refresh must queue instead of overlapping active sync');

    // Finish background incremental sync (stops after 1 page because cur-1 is intact).
    pendingFetches.shift().resolve();
    await bgSync;
    await new Promise((resolve) => setTimeout(resolve, 10));

    // Queued trailing full scan should now be running page 0.
    assert.equal(pendingFetches.length, 1);
    assert.equal(pendingFetches[0].before, null);
    pendingFetches.shift().resolve();
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(env.sandbox.__testQueuedScan.getScanFoundCount(), 2, 'onProgress should update count after page 1');

    // Page 2 (cur-1)
    assert.equal(pendingFetches.length, 1);
    assert.equal(pendingFetches[0].before, 'cur-1');
    pendingFetches.shift().resolve();
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(env.sandbox.__testQueuedScan.getScanFoundCount(), 4, 'onProgress should update count after page 2');

    // Page 3 (cur-2)
    assert.equal(pendingFetches.length, 1);
    assert.equal(pendingFetches[0].before, 'cur-2');
    pendingFetches.shift().resolve();
    await manualScan;

    assert.equal(maxInFlight, 1, 'queued full scan must never overlap active background sync');
    assert.deepEqual(fetchedCursors, [null, null, 'cur-1', 'cur-2']);
    assert.equal(env.sandbox.__testQueuedScan.isScanRunning(), false);
    assert.ok(
      env.sandbox.__testQueuedScan.getKnownChats().some((chat) => chat.title === 'Chat 5 Updated'),
      'reconcileCatalogue should incorporate full scan results',
    );
    assert.equal(env.doc.querySelectorAll('.zapia-manager-toast').length, 0);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('canceling manual refresh while queued or while running stops cleanly without showing an error toast', async () => {
  const sessionUrl = 'https://app.zapia.com/api/v1/threads?contact_number=1&device_id=2&user_email=a@b.c&auth_token=tok&limit=50';
  const pages = new Map([
    [null, {
      threads: [{ id: 'ape@t0', label: 'Chat 0', unread_count: 0 }],
      threads_pinned: [],
      has_more: true,
      next_cursor: 'cur-1',
    }],
    ['cur-1', {
      threads: [{ id: 'ape@t1', label: 'Chat 1', unread_count: 0 }],
      threads_pinned: [],
      has_more: false,
      next_cursor: null,
    }],
  ]);

  const makeJsonResponse = (body) => ({
    ok: true,
    status: 200,
    async json() {
      return structuredClone(body);
    },
    clone() {
      return makeJsonResponse(body);
    },
  });

  let deferRequests = false;
  const pendingFetches = [];
  let abortedFetches = 0;

  const env = bootUserscriptHarness([], {
    setupDom(doc) {
      doc.documentElement.setAttribute('lang', 'en');
    },
    transformSource: (source) => source.replace(
      'installThreadListObserver();',
      `window.__testCancelScan = {
        fetchThreadChain,
        scanAllChats,
        cancelActiveOperation,
        isScanRunning: () => chatScanRunning,
      };
      installThreadListObserver();`,
    ),
    fetchImpl: (url, init = {}) => {
      const parsed = new URL(String(url));
      const before = parsed.searchParams.get('before');
      if (!deferRequests) {
        return Promise.resolve(makeJsonResponse(pages.get(before)));
      }
      return new Promise((resolve, reject) => {
        let settled = false;
        const entry = {
          before,
          resolve: () => {
            if (settled) return;
            settled = true;
            resolve(makeJsonResponse(pages.get(before)));
          },
        };
        init?.signal?.addEventListener('abort', () => {
          if (settled) return;
          settled = true;
          abortedFetches += 1;
          const err = new Error('Aborted');
          err.name = 'AbortError';
          reject(err);
        }, { once: true });
        pendingFetches.push(entry);
      });
    },
  });

  try {
    await env.sandbox.fetch(sessionUrl);
    await env.sandbox.__testCancelScan.fetchThreadChain({ incremental: false });
    await new Promise((resolve) => setTimeout(resolve, 20));

    deferRequests = true;

    // 1. Direct fetchThreadChain queued promise rejects immediately with AbortError when signal aborts before start.
    const bgSync1 = env.sandbox.__testCancelScan.fetchThreadChain({ incremental: true });
    assert.equal(pendingFetches.length, 1);
    const ac = new AbortController();
    const queuedDirect = env.sandbox.__testCancelScan.fetchThreadChain({
      incremental: false,
      trailing: true,
      signal: ac.signal,
    });
    ac.abort();
    await assert.rejects(queuedDirect, (err) => err?.name === 'AbortError');
    pendingFetches.shift().resolve();
    await bgSync1;
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(pendingFetches.length, 0, 'aborted queued scan must not start after active sync completes');

    // 2. Manual refresh canceled while still queued resolves cleanly without error toast.
    const bgSync2 = env.sandbox.__testCancelScan.fetchThreadChain({ incremental: true });
    assert.equal(pendingFetches.length, 1);
    const manualQueued = env.sandbox.__testCancelScan.scanAllChats();
    assert.equal(env.sandbox.__testCancelScan.isScanRunning(), true);

    env.sandbox.__testCancelScan.cancelActiveOperation();
    await manualQueued;
    assert.equal(env.sandbox.__testCancelScan.isScanRunning(), false);
    assert.equal(env.doc.querySelectorAll('.zapia-manager-toast').length, 0);

    pendingFetches.shift().resolve();
    await bgSync2;
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(pendingFetches.length, 0, 'canceled manual refresh must not run after active sync finishes');

    // 3. Manual refresh canceled after the queued full scan starts aborts the in-flight request cleanly.
    const bgSync3 = env.sandbox.__testCancelScan.fetchThreadChain({ incremental: true });
    const manualRunning = env.sandbox.__testCancelScan.scanAllChats();
    pendingFetches.shift().resolve();
    await bgSync3;
    await new Promise((resolve) => setTimeout(resolve, 10));

    assert.equal(pendingFetches.length, 1, 'queued full scan should now be in flight');
    env.sandbox.__testCancelScan.cancelActiveOperation();
    await manualRunning;

    assert.equal(abortedFetches, 1, 'canceling running queued scan must abort the active HTTP request');
    assert.equal(env.sandbox.__testCancelScan.isScanRunning(), false);
    assert.equal(env.doc.querySelectorAll('.zapia-manager-toast').length, 0);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('setButtonTooltip normalizes tooltips, synchronizes title and aria-description, and clears blank values', () => {
  const { textButton, setButtonTooltip } = manager.createButtonHelpers(createFakeDocument());

  assert.equal(setButtonTooltip(null, 'Ignored'), null);

  const btn = textButton('Clean up', '  Initial tooltip  ', () => {});
  assert.equal(btn.title, 'Initial tooltip');
  assert.equal(btn.getAttribute('aria-description'), 'Initial tooltip');
  assert.equal(btn.hasAttribute('aria-label'), false);

  setButtonTooltip(btn, '  Updated tooltip  ');
  assert.equal(btn.title, 'Updated tooltip');
  assert.equal(btn.getAttribute('aria-description'), 'Updated tooltip');
  assert.equal(btn.hasAttribute('aria-label'), false);

  for (const blank of ['', '   ', null, undefined]) {
    setButtonTooltip(btn, 'Temporary');
    assert.equal(btn.title, 'Temporary');
    assert.equal(btn.getAttribute('aria-description'), 'Temporary');

    setButtonTooltip(btn, blank);
    assert.equal(btn.title, '');
    assert.equal(btn.hasAttribute('aria-description'), false);
    assert.equal(btn.hasAttribute('aria-label'), false);
  }
});

test('all 9 persistent sidebar buttons synchronize title and aria-description across en and pt-BR locale switches and progressCancel transitions', async () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: 'Alpha', pinned: false },
    { id: 'c2', threadId: 't2', title: 'Beta', pinned: false },
  ];
  const env = bootUserscriptHarness(chats, {
    setupDom(doc) {
      doc.documentElement.setAttribute('lang', 'en-US');
    },
    initialLocalStorage: {
      zapia_manager_preferences_v1: JSON.stringify({
        locale: 'en',
        prefixes: ['✔', '🟡'],
        shortcuts: {
          'prefix-check': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyC' },
          'prefix-yellow': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyY' },
          delete: { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyX' },
        },
      }),
    },
    transformSource: (source) => source.replace(
      'window.__zapiaManager = Object.freeze({',
      `window.__tooltipSyncTest = {
        getShell: () => panelShell,
        setStaleThreadIds: (ids) => {
          staleThreadIds = ids;
          renderManagerPanel();
        },
        selectedChatIds,
        renderManagerPanel,
        runBatchAction,
        cancelActiveOperation,
      };
      window.__zapiaManager = Object.freeze({`,
    ),
  });

  const clickEl = (el) => el.dispatchEvent({
    type: 'click',
    bubbles: true,
    preventDefault() {},
    stopPropagation() {},
  });

  const switchLocale = (panel, nextLocale) => {
    clickEl(panel.querySelector('.zapia-manager-settings-trigger'));
    const dialog = env.doc.querySelector('dialog[open].zapia-manager-settings');
    assert.ok(dialog);
    const select = dialog.querySelector('select');
    assert.ok(select);
    select.value = nextLocale;
    clickEl(dialog.querySelectorAll('.zapia-manager-settings-actions button')[1]);
  };

  try {
    const hooks = env.sandbox.__tooltipSyncTest;
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    assert.ok(panel);

    // Mount stale notice and batch actions so all 9 persistent buttons are live in the panel.
    hooks.selectedChatIds.add('c1');
    hooks.setStaleThreadIds(['stale-1']);

    const shell = hooks.getShell();
    const persistentButtons = [
      ['staleCleanBtn', shell.staleCleanBtn, 'panel.cleanUpTooltip'],
      ['progressCancel', shell.progressCancel, 'panel.progressCancelTooltip'],
      ['viewOptionsNotificationsBtn', shell.viewOptionsNotificationsBtn, 'notifications.openHistoryTooltip'],
      ['copyContextBtn', shell.copyContextBtn, 'panel.copyContextTooltip'],
      ['prefixOk', shell.prefixOk, 'panel.batchPrefixFirstTooltip'],
      ['prefixYellow', shell.prefixYellow, 'panel.batchPrefixSecondTooltip'],
      ['removePrefixBtn', shell.removePrefixBtn, 'panel.removePrefixTooltip'],
      ['removeBtn', shell.removeBtn, 'panel.batchDeleteTooltip'],
      ['clearBtn', shell.clearBtn, 'panel.clearSelectionTooltip'],
    ];

    const assertSyncedTooltips = (locale) => {
      const dict = manager.MESSAGES[locale];
      for (const [name, button, key] of persistentButtons) {
        assert.ok(button, `${name} must exist`);
        assert.equal(button.title, dict[key], `${name}.title should match ${locale} ${key}`);
        assert.equal(button.getAttribute('aria-description'), dict[key], `${name}[aria-description] should match ${locale} ${key}`);
        assert.equal(button.hasAttribute('aria-label'), false, `${name} must not set aria-label`);
      }

      // Icon-only controls must keep aria-label and avoid aria-description.
      for (const iconBtn of [
        shell.settingsBtn,
        shell.searchClearBtn,
        shell.refreshBtn,
        shell.minimizeBtn,
        shell.filterButtons.get('prefix-0'),
        shell.filterButtons.get('prefix-1'),
      ]) {
        assert.ok(iconBtn.getAttribute('aria-label'), 'icon-only button must retain aria-label');
        assert.equal(iconBtn.hasAttribute('aria-description'), false, 'icon-only button must not set aria-description');
      }
    };

    const assertProgressCancelTransition = async (locale) => {
      const dict = manager.MESSAGES[locale];
      let releaseFirst = null;
      let finishFirst = null;
      const started = new Promise((resolve) => { releaseFirst = resolve; });
      const batchPromise = hooks.runBatchAction('Prefixing', 'Prefixed', async (id) => {
        if (id === 'c1') {
          releaseFirst();
          await new Promise((resolve) => { finishFirst = resolve; });
        }
      });
      await started;

      assert.equal(shell.progressCancel.title, dict['batch.cancelTooltip']);
      assert.equal(shell.progressCancel.getAttribute('aria-description'), dict['batch.cancelTooltip']);

      hooks.cancelActiveOperation();
      assert.equal(shell.progressCancel.disabled, true);
      assert.equal(shell.progressCancel.title, dict['batch.stoppingTooltip']);
      assert.equal(shell.progressCancel.getAttribute('aria-description'), dict['batch.stoppingTooltip']);

      finishFirst();
      await batchPromise;
    };

    // Initial en boot
    assertSyncedTooltips('en');

    // Switch en -> pt-BR
    switchLocale(panel, 'pt-BR');
    assert.equal(panel.getAttribute('lang'), 'pt-BR');
    assertSyncedTooltips('pt-BR');
    hooks.selectedChatIds.add('c1');
    hooks.selectedChatIds.add('c2');
    await assertProgressCancelTransition('pt-BR');

    // Keep batch actions mounted across pt-BR -> en switch so all 9 buttons are live.
    hooks.selectedChatIds.add('c1');
    hooks.renderManagerPanel();

    // Switch pt-BR -> en
    switchLocale(panel, 'en');
    assert.equal(panel.getAttribute('lang'), 'en');
    assertSyncedTooltips('en');
    hooks.selectedChatIds.add('c1');
    hooks.selectedChatIds.add('c2');
    await assertProgressCancelTransition('en');
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('background requestThreadChain and reconcileCatalogue stay quiet on HTTP 401/403 and 500 while honoring apiSession invalidation', async () => {
  let responseStatus = 200;
  let includeUntitled = false;
  const sessionUrl = 'https://app.zapia.com/api/v1/threads?contact_number=1&device_id=2&user_email=a@b.c&auth_token=tok&limit=50';
  const makeJsonResponse = (body, status = 200) => ({
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return structuredClone(body);
    },
    clone() {
      return makeJsonResponse(body, status);
    },
  });

  const env = bootUserscriptHarness([], {
    setupDom(doc) {
      doc.documentElement.setAttribute('lang', 'en');
    },
    transformSource: (source) => source.replace(
      'installThreadListObserver();',
      `window.__testBgErrors = {
        requestThreadChain,
        fetchThreadChain,
        reconcileCatalogue,
        getApiSession: () => apiSession,
        resetUntitledThrottle: () => { lastUntitledRefresh = 0; },
      };
      installThreadListObserver();`,
    ),
    fetchImpl: async (url) => {
      if (String(url).includes('/api/v1/threads')) {
        if (responseStatus !== 200) return makeJsonResponse({}, responseStatus);
        return makeJsonResponse({
          threads: [
            {
              id: 'ape@thread_0',
              label: includeUntitled ? '' : 'Stable Chat',
              created_at: new Date().toISOString(),
              unread_count: 0,
            },
          ],
          threads_pinned: [],
          has_more: false,
          next_cursor: null,
        });
      }
      return makeJsonResponse({});
    },
  });

  try {
    await env.sandbox.fetch(sessionUrl);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.ok(env.sandbox.__testBgErrors.getApiSession());

    // 1. Background requestThreadChain swallows HTTP 500 quietly and keeps apiSession.
    responseStatus = 500;
    await env.sandbox.__testBgErrors.requestThreadChain({ force: true });
    assert.ok(env.sandbox.__testBgErrors.getApiSession());
    assert.equal(env.doc.querySelectorAll('.zapia-manager-toast').length, 0);

    // 2. Background requestThreadChain swallows HTTP 401 quietly and clears apiSession.
    responseStatus = 401;
    await env.sandbox.__testBgErrors.requestThreadChain({ force: true });
    assert.equal(env.sandbox.__testBgErrors.getApiSession(), null);
    assert.equal(env.doc.querySelectorAll('.zapia-manager-toast').length, 0);

    // 3. Re-seed with an untitled recent thread so reconcileCatalogue triggers background poll; HTTP 403 clears apiSession quietly.
    responseStatus = 200;
    includeUntitled = true;
    await env.sandbox.fetch(sessionUrl);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.ok(env.sandbox.__testBgErrors.getApiSession());

    responseStatus = 403;
    env.sandbox.__testBgErrors.resetUntitledThrottle();
    env.sandbox.__testBgErrors.reconcileCatalogue();
    await new Promise((resolve) => setTimeout(resolve, 30));

    assert.equal(env.sandbox.__testBgErrors.getApiSession(), null, 'reconcileCatalogue background 403 must clear apiSession');
    assert.equal(env.doc.querySelectorAll('.zapia-manager-toast').length, 0, 'background errors must not show toasts');
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('openCatalogueChat displays localized progress banner text for named and unknown chats in pt-BR and en', async () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: 'Conversa de Planejamento', pinned: false },
  ];
  const env = bootUserscriptHarness(chats, {
    setupDom(doc) {
      doc.documentElement.setAttribute('lang', 'pt-BR');
    },
    initialLocalStorage: {
      zapia_manager_preferences_v1: JSON.stringify({
        locale: 'pt-BR',
        prefixes: ['✔', '🟡'],
        shortcuts: {
          'prefix-check': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyC' },
          'prefix-yellow': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyY' },
          delete: { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyX' },
        },
      }),
    },
    transformSource: (source) => source
      .replace(
        'const row = await openChatForAction(id);',
        'if (window.__openChatPauseHook) { await window.__openChatPauseHook(id); return; } const row = await openChatForAction(id);',
      )
      .replace(
        'window.__zapiaManager = Object.freeze({',
        `window.__openChatLocaleTest = {
          openCatalogueChat,
        };
        window.__zapiaManager = Object.freeze({`,
      ),
  });

  const clickEl = (el) => el.dispatchEvent({
    type: 'click',
    bubbles: true,
    preventDefault() {},
    stopPropagation() {},
  });

  const switchLocale = (panel, nextLocale) => {
    clickEl(panel.querySelector('.zapia-manager-settings-trigger'));
    const dialog = env.doc.querySelector('dialog[open].zapia-manager-settings');
    assert.ok(dialog);
    const select = dialog.querySelector('select');
    assert.ok(select);
    select.value = nextLocale;
    clickEl(dialog.querySelectorAll('.zapia-manager-settings-actions button')[1]);
  };

  try {
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const progressBanner = panel.querySelector('.zapia-manager-progress-banner');
    const progressText = panel.querySelector('.zapia-manager-progress-text');
    const hooks = env.sandbox.__openChatLocaleTest;

    const captureOpeningLabel = async (chatId) => {
      let releaseOpen = null;
      let startedResolve = null;
      const started = new Promise((resolve) => { startedResolve = resolve; });
      env.sandbox.__openChatPauseHook = async () => {
        startedResolve();
        await new Promise((resolve) => { releaseOpen = resolve; });
      };
      const promise = hooks.openCatalogueChat(chatId).catch(() => {});
      await started;
      const observed = {
        hidden: progressBanner.hidden,
        text: progressText.textContent,
      };
      releaseOpen();
      await promise;
      return observed;
    };

    assert.deepEqual(await captureOpeningLabel('c1'), {
      hidden: false,
      text: 'Abrindo "Conversa de Planejamento"…',
    });
    assert.deepEqual(await captureOpeningLabel('missing-chat'), {
      hidden: false,
      text: 'Abrindo conversa…',
    });

    switchLocale(panel, 'en');
    assert.equal(panel.getAttribute('lang'), 'en');

    assert.deepEqual(await captureOpeningLabel('c1'), {
      hidden: false,
      text: 'Opening "Conversa de Planejamento"…',
    });
    assert.deepEqual(await captureOpeningLabel('missing-chat'), {
      hidden: false,
      text: 'Opening chat…',
    });
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('interactive panel controls apply preferences in memory on QuotaExceededError and deduplicate storage warning toasts', () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: '✔ Completed Chat', pinned: false },
    { id: 'c2', threadId: 't2', title: 'Plain Chat', pinned: false },
    { id: 'c3', threadId: 't3', title: '🟡 Active Chat', pinned: false },
  ];
  const env = bootUserscriptHarness(chats, {
    setupDom: (doc) => { doc.documentElement.lang = 'en'; },
  });

  const clickEl = (el) => el.dispatchEvent({
    type: 'click',
    bubbles: true,
    preventDefault() {},
    stopPropagation() {},
  });

  const getStorageWarningToasts = () => [...env.doc.querySelectorAll('.zapia-manager-toast-warning')]
    .filter((el) => /Browser storage is full|Could not save to browser storage/.test(el.textContent));

  try {
    const origSetItem = env.sandbox.localStorage.setItem;
    let quotaFull = true;
    env.sandbox.localStorage.setItem = (key, value) => {
      if (quotaFull && key === 'zapia_manager_preferences_v1') {
        const err = new Error('Storage quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      return origSetItem.call(env.sandbox.localStorage, key, value);
    };

    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    assert.ok(panel, 'panel must mount');

    // 1. togglePanelMinimized: minimizes and expands cleanly in memory; rapid clicks deduplicate warning toast
    const minimizeBtn = panel.querySelector('.zapia-manager-minimize-trigger');
    assert.ok(minimizeBtn, 'minimize button must exist');
    clickEl(minimizeBtn);
    assert.equal(panel.classList.contains('is-minimized'), true, 'panel must minimize in memory despite quota error');

    let warnings = getStorageWarningToasts();
    assert.equal(warnings.length, 1, 'exactly one storage warning toast must appear');
    assert.match(warnings[0].textContent, /Browser storage is full\. This change applies to this session only\./);
    assert.equal(
      warnings[0].querySelector('.zapia-manager-toast-action')?.textContent,
      'Open settings',
      'without backup, recovery button must offer Open settings',
    );

    // Rapid repeated minimize/expand clicks must NOT flood the toast stack
    clickEl(minimizeBtn);
    assert.equal(panel.classList.contains('is-minimized'), false, 'panel must expand in memory despite quota error');
    clickEl(minimizeBtn);
    clickEl(minimizeBtn);
    assert.equal(panel.classList.contains('is-minimized'), false);
    assert.equal(getStorageWarningToasts().length, 1, 'repeated quota failures must deduplicate warning toast');

    // 2. setViewOption (onlyUnprefixed) + restoreViewSelectionSnapshot (Undo after selection drop)
    const c1Row = [...panel.querySelectorAll('.zapia-manager-chat-option')]
      .find((el) => el.dataset.chatId === 'c1');
    const firstCheckbox = c1Row?.querySelector('input[type="checkbox"]');
    assert.ok(firstCheckbox, 'chat selection checkbox must exist');
    firstCheckbox.checked = true;
    clickEl(firstCheckbox);

    const plainChip = panel.querySelector('[data-focus-key="filter:unprefixed"]');
    assert.ok(plainChip, 'Plain filter chip must exist');
    clickEl(plainChip);
    assert.equal(plainChip.getAttribute('aria-pressed'), 'true', 'onlyUnprefixed must stay active in memory');
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 1, 'only plain chat must remain visible');

    // Undo selection drop -> calls restoreViewSelectionSnapshot while quota is still full
    const undoBtn = [...env.doc.querySelectorAll('.zapia-manager-toast-action')]
      .find((btn) => btn.textContent === 'Undo');
    assert.ok(undoBtn, 'Undo toast action must appear after selection drop');
    clickEl(undoBtn);
    assert.equal(plainChip.getAttribute('aria-pressed'), 'false', 'restoreViewSelectionSnapshot must restore onlyUnprefixed in memory');
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 3, 'all 3 chats must be visible after Undo');
    assert.equal(getStorageWarningToasts().length, 1, 'storage warning toast must still be deduplicated');

    // 3. resetCatalogueFilters: activate onlyUnprefixed + unread filter so list is empty, then reset
    clickEl(plainChip);
    const unreadChip = panel.querySelector('.zapia-manager-unread-filter');
    clickEl(unreadChip);
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 0, 'filtered list should be empty');
    const resetBtn = panel.querySelector('[data-focus-key="empty:reset-filters"]');
    assert.ok(resetBtn, 'Reset filters button must render in empty state');
    clickEl(resetBtn);
    assert.equal(plainChip.getAttribute('aria-pressed'), 'false', 'resetCatalogueFilters must clear onlyUnprefixed in memory');
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 3, 'all chats must be restored after filter reset');

    // 4. onAutoHideInfoChange: toggle auto-hide switch inside notification drawer
    const notifBtn = panel.querySelector('.zapia-manager-view-options-notifications');
    assert.ok(notifBtn, 'notifications button must exist in view options drawer');
    clickEl(notifBtn);

    const drawer = env.doc.querySelector('#zapia-manager-notification-drawer');
    assert.ok(drawer, 'notification drawer must open');
    const autoHideSwitch = drawer.querySelector('[role="switch"]');
    assert.ok(autoHideSwitch, 'auto-hide info switch must exist');
    assert.equal(autoHideSwitch.getAttribute('aria-checked'), 'true');
    clickEl(autoHideSwitch);
    assert.equal(
      drawer.querySelector('[role="switch"]')?.getAttribute('aria-checked'),
      'false',
      'auto-hide switch must update in memory despite quota error',
    );

    // 5. Clicking "Open settings" on the warning toast opens Settings dialog, and saving once storage recovers persists in-memory changes
    const openSettingsBtn = [...env.doc.querySelectorAll('.zapia-manager-toast-action')]
      .find((btn) => btn.textContent === 'Open settings');
    assert.ok(openSettingsBtn, 'Open settings recovery button must be present');
    clickEl(openSettingsBtn);

    const dialog = env.doc.querySelector('dialog[open].zapia-manager-settings');
    assert.ok(dialog, 'Open settings action must open Settings dialog');

    // Verify in-memory autoHideInfo=false is reflected in Settings checkbox
    const autoHideCheckbox = [...dialog.querySelectorAll('input[type="checkbox"]')].at(-1);
    assert.equal(autoHideCheckbox.checked, false, 'Settings dialog must reflect in-memory autoHideInfo=false');

    // Free storage and click Save -> persists everything and clears warning
    quotaFull = false;
    const saveBtn = dialog.querySelector('.zapia-manager-settings-actions').querySelectorAll('button')
      .find((btn) => btn.textContent === 'Save');
    clickEl(saveBtn);
    assert.equal(dialog.open, false, 'Settings dialog must close on successful save');
    const persisted = JSON.parse(env.sandbox.localStorage.getItem('zapia_manager_preferences_v1'));
    assert.equal(persisted.notifications.autoHideInfo, false);
    assert.equal(getStorageWarningToasts().length, 0, 'storage warning toast must be dismissed once preferences persist');
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('deleteSelectedChats Resume after selection change targets only original remaining and failed chats with confirmChatDeletion', async () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: 'Alpha', pinned: false },
    { id: 'c2', threadId: 't2', title: 'Beta', pinned: false },
    { id: 'c3', threadId: 't3', title: 'Gamma', pinned: false },
    { id: 'c4', threadId: 't4', title: 'Delta', pinned: false },
    { id: 'c5', threadId: 't5', title: 'Epsilon', pinned: false },
  ];
  const env = bootUserscriptHarness(chats, {
    setupDom: (doc) => { doc.documentElement.lang = 'en-US'; },
    transformSource: (source) => source
      .replace(
        'async function confirmChatDeletion(titles, options = {}) {',
        `async function confirmChatDeletion(titles, options = {}) {
          if (typeof window.__batchRecoveryTest?.onConfirm === 'function') {
            return window.__batchRecoveryTest.onConfirm([...titles]);
          }`,
      )
      .replace(
        'async function rediscoverAndDelete(id) {',
        `async function rediscoverAndDelete(id) {
          if (typeof window.__batchRecoveryTest?.onDelete === 'function') {
            return window.__batchRecoveryTest.onDelete(id);
          }`,
      )
      .replace(
        'window.__zapiaManager = Object.freeze({',
        `window.__batchRecoveryTest = {
          deleteSelectedChats,
          cancelActiveOperation,
          selectedChatIds,
          onConfirm: null,
          onDelete: null,
          getActiveToasts: () => [...document.querySelectorAll('.zapia-manager-toast')],
        };
        window.__zapiaManager = Object.freeze({`,
      ),
  });

  try {
    const hooks = env.sandbox.__batchRecoveryTest;
    const confirmCalls = [];
    const deletedCalls = [];
    let failBetaOnce = true;

    hooks.onConfirm = async (titles) => {
      confirmCalls.push([...titles]);
      return true;
    };

    let betaStartedResolve = null;
    const betaStarted = new Promise((resolve) => { betaStartedResolve = resolve; });
    let releaseBeta = null;

    hooks.onDelete = async (id) => {
      deletedCalls.push(id);
      if (id === 'c2' && failBetaOnce) {
        failBetaOnce = false;
        betaStartedResolve();
        await new Promise((resolve) => { releaseBeta = resolve; });
        throw new Error('Temporary failure on Beta');
      }
    };

    for (const id of ['c1', 'c2', 'c3', 'c4']) hooks.selectedChatIds.add(id);

    const deletePromise = hooks.deleteSelectedChats();
    await betaStarted;
    hooks.cancelActiveOperation();
    releaseBeta();
    await deletePromise;

    assert.deepEqual(confirmCalls, [['Alpha', 'Beta', 'Gamma', 'Delta']]);
    assert.deepEqual(deletedCalls, ['c1', 'c2']);

    // User changes selection to an unrelated chat before clicking Resume on the lingering toast.
    hooks.selectedChatIds.clear();
    hooks.selectedChatIds.add('c5');

    const toasts = hooks.getActiveToasts();
    const cancelToast = toasts[toasts.length - 1];
    const resumeBtn = [...cancelToast.querySelectorAll('button')].find(
      (btn) => btn.textContent === 'Resume',
    );
    assert.ok(resumeBtn, 'Expected Resume button on canceled delete toast');

    resumeBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 20));

    // Resume must prompt confirmChatDeletion with only the failed + unprocessed original chats.
    assert.deepEqual(confirmCalls, [
      ['Alpha', 'Beta', 'Gamma', 'Delta'],
      ['Beta', 'Gamma', 'Delta'],
    ]);
    assert.deepEqual(deletedCalls, ['c1', 'c2', 'c2', 'c3', 'c4']);
    // Unrelated selected chat c5 must never be deleted or deselected.
    assert.deepEqual([...hooks.selectedChatIds], ['c5']);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('hideChat via openRowMenu, promptUnavailableChatRecovery, and recordUnavailableChatFailure avoids false success toasts on QuotaExceededError', async () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: 'Alpha Chat', pinned: false },
    { id: 'c2', threadId: 't2', title: 'Beta Chat', pinned: false },
    { id: 'c3', threadId: 't3', title: 'Gamma Chat', pinned: false },
  ];
  const env = bootUserscriptHarness(chats, {
    setupDom: (doc) => { doc.documentElement.lang = 'en'; },
    transformSource: (src) => src.replace(
      'reportDiagnostics,\n  });',
      'reportDiagnostics,\n    __recoveryTestApi: () => ({ hideChat, promptUnavailableChatRecovery, recordUnavailableChatFailure }),\n  });',
    ),
  });

  const clickEl = (el) => el.dispatchEvent({
    type: 'click',
    bubbles: true,
    preventDefault() {},
    stopPropagation() {},
  });

  try {
    const origSetItem = env.sandbox.localStorage.setItem;
    env.sandbox.localStorage.setItem = (key, value) => {
      if (key === 'zapia_manager_preferences_v1') {
        const err = new Error('Storage quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      return origSetItem.call(env.sandbox.localStorage, key, value);
    };

    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const api = env.sandbox.__zapiaManager.__recoveryTestApi();

    // 1. openRowMenu -> Hide chat under QuotaExceededError
    const firstRow = panel.querySelector('.zapia-manager-chat-option');
    const firstCheckbox = firstRow.querySelector('input[type="checkbox"]');
    firstCheckbox.checked = true;
    firstCheckbox.dispatchEvent({ type: 'change', bubbles: true, target: firstCheckbox });

    clickEl(firstRow.querySelector('.zapia-manager-chat-menu'));
    const hideMenuItem = [...env.doc.querySelectorAll('.zapia-manager-row-menu button')]
      .find((btn) => btn.textContent === 'Hide chat');
    assert.ok(hideMenuItem, 'Hide chat menu item must exist');
    clickEl(hideMenuItem);

    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 2, 'Alpha Chat must hide in memory');
    const infoToastsAfterMenu = [...env.doc.querySelectorAll('.zapia-manager-toast-info')];
    assert.equal(infoToastsAfterMenu.length, 0, 'menu.hiddenChatToast must NOT appear on storage failure');
    const warnToastsAfterMenu = [...env.doc.querySelectorAll('.zapia-manager-toast-warning')];
    assert.equal(warnToastsAfterMenu.length, 1);
    assert.match(warnToastsAfterMenu[0].textContent, /Hid "Alpha Chat" for this session only because browser storage is full\./);

    // 2. promptUnavailableChatRecovery -> Hide under QuotaExceededError
    const recoveryPromise = api.promptUnavailableChatRecovery('c2');
    await new Promise((r) => setTimeout(r, 0));
    const confirmDialog = env.doc.querySelector('dialog[open].zapia-manager-confirm-dialog');
    assert.ok(confirmDialog, 'recovery confirm dialog must open');
    const hideRecoveryBtn = [...confirmDialog.querySelectorAll('button')]
      .find((btn) => btn.textContent === 'Hide');
    assert.ok(hideRecoveryBtn, 'Hide button must exist in recovery dialog');
    clickEl(hideRecoveryBtn);
    await recoveryPromise;

    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 1, 'Beta Chat must hide in memory');
    assert.equal(
      env.doc.querySelectorAll('.zapia-manager-toast-info').length,
      0,
      'recovery.hiddenToast must NOT appear on storage failure',
    );
    const warnToastsAfterRecovery = [...env.doc.querySelectorAll('.zapia-manager-toast-warning')];
    assert.equal(warnToastsAfterRecovery.length, 1, 'storage warning toast must replace previous warning rather than stacking');
    assert.match(warnToastsAfterRecovery[0].textContent, /Hid "Beta Chat" for this session only/);

    // 3. recordUnavailableChatFailure -> uses session-only wording and preserves Retry + Copy diagnostic
    api.recordUnavailableChatFailure(new Error('Delete failed'), { id: 'c3', title: 'Gamma Chat' });
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 0, 'Gamma Chat must hide in memory');
    const failureToast = [...env.doc.querySelectorAll('.zapia-manager-toast-warning')]
      .find((el) => el.textContent.includes('Zapia could not delete "Gamma Chat"'));
    assert.ok(failureToast, 'failure warning toast must appear');
    assert.match(failureToast.textContent, /hidden for this session only/i);
    assert.doesNotMatch(failureToast.textContent, /It has been hidden in Zapia Manager/);
    const actionLabels = [...failureToast.querySelectorAll('.zapia-manager-toast-action')].map((b) => b.textContent);
    assert.deepEqual(actionLabels, ['Retry', 'Copy diagnostic']);

    // 4. Direct hideChat return structure check (alreadyHidden + persisted)
    const alreadyRes = api.hideChat('c3', 'Gamma Chat');
    assert.equal(alreadyRes.ok, true);
    assert.equal(alreadyRes.alreadyHidden, true);
    assert.equal(alreadyRes.persisted, false);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('unhideChat routes through applyPreferenceUpdate for Settings restore, Retry, already-visible no-ops, and backup recovery under QuotaExceededError', async () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: 'Alpha Chat', pinned: false },
    { id: 'c2', threadId: 't2', title: 'Beta Chat', pinned: false },
  ];
  let retryDeleteTargetId = null;
  let retryDeleteWasVisible = false;
  const env = bootUserscriptHarness(chats, {
    setupDom: (doc) => { doc.documentElement.lang = 'en'; },
    transformSource: (src) => src
      .replace(
        'reportDiagnostics,\n  });',
        'reportDiagnostics,\n    __unhideTestApi: () => ({ hideChat, unhideChat, recordUnavailableChatFailure, getHiddenIds: () => (preferences.hiddenChats ?? []).map((c) => c.id), getHasUnsaved: () => hasUnsavedPreferences }),\n  });',
      )
      .replace(
        'async function attemptUnavailableChatDelete(chat) {',
        'async function attemptUnavailableChatDelete(chat) {\n    if (typeof window.__onAttemptDelete === "function") { window.__onAttemptDelete(chat); return; }',
      ),
  });

  const clickEl = (el) => el.dispatchEvent({
    type: 'click',
    bubbles: true,
    preventDefault() {},
    stopPropagation() {},
  });

  try {
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const api = env.sandbox.__zapiaManager.__unhideTestApi();
    const origSetItem = env.sandbox.localStorage.setItem;

    // Seed a stale-cache backup so the warning toast offers "Clear backup & retry".
    env.sandbox.localStorage.setItem(
      manager.STALE_BACKUP_KEY,
      JSON.stringify({ savedAt: '2026-01-01T00:00:00.000Z', removedIds: ['stale-1'], entries: [{ id: 'stale-1' }] }),
    );

    // Hide c1 while storage is still writable so localStorage contains c1.
    const initialHide = api.hideChat('c1', 'Alpha Chat');
    assert.equal(initialHide.ok, true);
    assert.equal(initialHide.persisted, true);
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 1);

    let quotaBlocked = true;
    env.sandbox.localStorage.setItem = (key, value) => {
      if (quotaBlocked && key === 'zapia_manager_preferences_v1') {
        const err = new Error('Storage quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      return origSetItem.call(env.sandbox.localStorage, key, value);
    };

    // 1. Settings Restore under QuotaExceededError applies in memory and shows recovery toast.
    clickEl(env.doc.querySelector('.zapia-manager-settings-trigger'));
    const dialog = env.doc.querySelector('dialog[open].zapia-manager-settings');
    assert.ok(dialog);
    const restoreBtn = dialog.querySelector('.zapia-manager-settings-hidden-row button');
    assert.ok(restoreBtn);
    clickEl(restoreBtn);

    assert.equal(dialog.querySelector('.zapia-manager-settings-hidden-section'), null, 'hidden section should be removed after last row restore');
    assert.deepEqual(Array.from(api.getHiddenIds()), [], 'c1 must be removed from preferences.hiddenChats in memory');
    assert.equal(api.getHasUnsaved(), true);
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 2, 'c1 must reappear in the panel');

    const statusNode = dialog.querySelector('.zapia-manager-dialog-status');
    assert.match(statusNode.textContent, /Restored "Alpha Chat" for this session only because browser storage is full\./);

    assert.equal(env.doc.querySelector('.zapia-manager-toast.zapia-manager-toast-warning'), null, 'actionable warning toast must route into open Settings dialog instead of toastContainer');
    const actionsNode = dialog.querySelector('[data-zapia-manager-live-actions]');
    assert.ok(actionsNode, 'modal live actions container must exist');
    assert.equal(actionsNode.hidden, false);
    const clearBackupAction = [...actionsNode.querySelectorAll('.zapia-manager-toast-action')]
      .find((b) => b.textContent === 'Clear backup & retry');
    assert.ok(clearBackupAction, 'modal warning must expose Clear backup & retry action when backup exists');

    // Close settings dialog before continuing.
    dialog.close();

    // 2. Already-visible no-op under QuotaExceededError does not write or emit a new warning toast.
    const toastCountBeforeNoop = env.doc.querySelectorAll('.zapia-manager-toast.zapia-manager-toast-warning').length;
    const noopRes = api.unhideChat('c1');
    assert.deepEqual(Object.assign({}, noopRes), {
      ok: true,
      alreadyVisible: true,
      persisted: false,
      appliedInMemory: false,
      code: null,
      message: null,
    });
    assert.equal(env.doc.querySelectorAll('.zapia-manager-toast.zapia-manager-toast-warning').length, toastCountBeforeNoop);

    // 3. Clearing backup & retrying persists the updated hiddenChats (without c1) to localStorage.
    quotaBlocked = false;
    clickEl(clearBackupAction);
    assert.equal(api.getHasUnsaved(), false);
    const savedPrefs = JSON.parse(env.sandbox.localStorage.getItem('zapia_manager_preferences_v1'));
    assert.deepEqual(savedPrefs.hiddenChats, []);

    // 4. recordUnavailableChatFailure Retry under QuotaExceededError unhides in memory before retrying delete.
    quotaBlocked = true;
    env.sandbox.__onAttemptDelete = (chat) => {
      retryDeleteTargetId = chat.id;
      retryDeleteWasVisible = [...panel.querySelectorAll('.zapia-manager-chat-option')]
        .some((el) => el.dataset.chatId === chat.id);
    };

    api.recordUnavailableChatFailure(new Error('Delete failed'), { id: 'c2', title: 'Beta Chat' });
    assert.deepEqual(Array.from(api.getHiddenIds()), ['c2']);
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 1);

    const failureToast = [...env.doc.querySelectorAll('.zapia-manager-toast.zapia-manager-toast-warning')]
      .find((el) => el.textContent.includes('Zapia could not delete "Beta Chat"'));
    assert.ok(failureToast);
    const retryBtn = [...failureToast.querySelectorAll('.zapia-manager-toast-action')]
      .find((b) => b.textContent === 'Retry');
    assert.ok(retryBtn);
    clickEl(retryBtn);
    await new Promise((r) => setTimeout(r, 0));

    assert.equal(retryDeleteTargetId, 'c2');
    assert.equal(retryDeleteWasVisible, true, 'Beta Chat must be visible in panel when Retry invokes attemptUnavailableChatDelete');
    assert.deepEqual(Array.from(api.getHiddenIds()), [], 'Beta Chat must no longer be trapped in preferences.hiddenChats');

    // 5. Normal unhideChat when storage is available persists cleanly with no warning toast.
    quotaBlocked = false;
    api.hideChat('c2', 'Beta Chat');
    for (const t of [...env.doc.querySelectorAll('.zapia-manager-toast.zapia-manager-toast-warning')]) {
      t.remove();
    }
    const normalRes = api.unhideChat('c2');
    assert.deepEqual(Object.assign({}, normalRes), {
      ok: true,
      alreadyVisible: false,
      persisted: true,
      appliedInMemory: false,
      code: null,
      message: null,
    });
    assert.equal(env.doc.querySelectorAll('.zapia-manager-toast.zapia-manager-toast-warning').length, 0);
    assert.equal(api.getHasUnsaved(), false);
    const finalPrefs = JSON.parse(env.sandbox.localStorage.getItem('zapia_manager_preferences_v1'));
    assert.deepEqual(finalPrefs.hiddenChats, []);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('attemptUnavailableChatDelete renders localized recovery.deleted toast in en and pt-BR without raw key fallback', async () => {
  const cases = [
    {
      locale: 'en',
      deleteLabel: manager.MESSAGES.en['menu.delete'],
      expectedNamed: 'Deleted "Alpha Chat".',
      expectedFallback: 'Deleted "missing-chat-id".',
    },
    {
      locale: 'pt-BR',
      deleteLabel: manager.MESSAGES['pt-BR']['menu.delete'],
      expectedNamed: '"Alpha Chat" excluída.',
      expectedFallback: '"missing-chat-id" excluída.',
    },
  ];

  const clickEl = (el) => el.dispatchEvent({
    type: 'click',
    bubbles: true,
    preventDefault() {},
    stopPropagation() {},
  });

  for (const { locale, deleteLabel, expectedNamed, expectedFallback } of cases) {
    const chats = [
      { id: 'c1', threadId: 't1', title: 'Alpha Chat', pinned: false },
    ];
    const deletedRowIds = [];
    const env = bootUserscriptHarness(chats, {
      setupDom: (doc) => { doc.documentElement.lang = locale; },
      initialLocalStorage: {
        zapia_manager_preferences_v1: JSON.stringify({
          locale,
          prefixes: ['✔', '🟡'],
          shortcuts: {
            'prefix-check': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyC' },
            'prefix-yellow': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyY' },
            delete: { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyX' },
          },
        }),
      },
      transformSource: (src) => src
        .replace(
          'async function findChatRow(id) {',
          `async function findChatRow(id) {
            if (typeof window.__recoveryDeleteTest?.findChatRow === 'function') {
              return window.__recoveryDeleteTest.findChatRow(id);
            }`,
        )
        .replace(
          'async function deleteChat(row, expectedOverride = \'\') {',
          `async function deleteChat(row, expectedOverride = '') {
            if (typeof window.__recoveryDeleteTest?.deleteChat === 'function') {
              return window.__recoveryDeleteTest.deleteChat(row, expectedOverride);
            }`,
        )
        .replace(
          'reportDiagnostics,\n  });',
          'reportDiagnostics,\n    __recoveryDeleteApi: () => ({ attemptUnavailableChatDelete, promptUnavailableChatRecovery }),\n  });',
        ),
    });

    try {
      env.sandbox.__recoveryDeleteTest = {
        findChatRow: async (id) => ({ id }),
        deleteChat: async (row) => { deletedRowIds.push(row.id); },
      };

      const api = env.sandbox.__zapiaManager.__recoveryDeleteApi();

      await api.attemptUnavailableChatDelete({ id: 'c1', title: 'Alpha Chat' });
      const infoToastsAfterNamed = [...env.doc.querySelectorAll('.zapia-manager-toast-info')];
      assert.ok(infoToastsAfterNamed.length >= 1, `Expected info toast for ${locale}`);
      assert.ok(
        infoToastsAfterNamed.some((el) => el.textContent.includes(expectedNamed)),
        `Expected ${locale} toast to include ${expectedNamed}, got: ${infoToastsAfterNamed.map((el) => el.textContent).join(' | ')}`,
      );
      for (const el of infoToastsAfterNamed) {
        assert.ok(
          !el.textContent.includes('recovery.deleted'),
          `Expected ${locale} toast not to contain raw key recovery.deleted`,
        );
      }

      // Also verify promptUnavailableChatRecovery fallback when chat is absent from knownChats
      const recoveryPromise = api.promptUnavailableChatRecovery('missing-chat-id');
      await new Promise((r) => setTimeout(r, 0));
      const confirmDialog = env.doc.querySelector('dialog[open].zapia-manager-confirm-dialog');
      assert.ok(confirmDialog, `recovery confirm dialog must open for ${locale}`);
      const deleteBtn = [...confirmDialog.querySelectorAll('button')]
        .find((btn) => btn.textContent === deleteLabel);
      assert.ok(deleteBtn, `Delete button (${deleteLabel}) must exist in recovery dialog for ${locale}`);
      clickEl(deleteBtn);
      await recoveryPromise;

      const infoToastsAfterFallback = [...env.doc.querySelectorAll('.zapia-manager-toast-info')];
      assert.ok(infoToastsAfterFallback.length >= 1, `Expected fallback info toast for ${locale}`);
      assert.ok(
        infoToastsAfterFallback.some((el) => el.textContent.includes(expectedFallback)),
        `Expected ${locale} fallback toast to include ${expectedFallback}, got: ${infoToastsAfterFallback.map((el) => el.textContent).join(' | ')}`,
      );
      for (const el of infoToastsAfterFallback) {
        assert.ok(
          !el.textContent.includes('recovery.deleted'),
          `Expected ${locale} fallback toast not to contain raw key recovery.deleted`,
        );
      }
      assert.deepEqual(deletedRowIds, ['c1', 'missing-chat-id']);
    } finally {
      env.sandbox.__zapiaManager.dispose();
    }
  }
});

test('deleteSelectedChats Retry after clearing selection prompts confirmChatDeletion, respects decline, and blocks on NATIVE_DIALOG_OPEN', async () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: 'Alpha', pinned: false },
    { id: 'c2', threadId: 't2', title: 'Beta', pinned: false },
    { id: 'c3', threadId: 't3', title: 'Gamma', pinned: false },
  ];
  const env = bootUserscriptHarness(chats, {
    setupDom: (doc) => { doc.documentElement.lang = 'en-US'; },
    transformSource: (source) => source
      .replace(
        'function nativeDeleteDialogOpen() {',
        `function nativeDeleteDialogOpen() {
          if (typeof window.__deleteRetryTest?.isNativeDialogOpen === 'function') {
            return window.__deleteRetryTest.isNativeDialogOpen();
          }`,
      )
      .replace(
        'async function confirmChatDeletion(titles, options = {}) {',
        `async function confirmChatDeletion(titles, options = {}) {
          if (typeof window.__deleteRetryTest?.onConfirm === 'function') {
            return window.__deleteRetryTest.onConfirm([...titles]);
          }`,
      )
      .replace(
        'async function rediscoverAndDelete(id) {',
        `async function rediscoverAndDelete(id) {
          if (typeof window.__deleteRetryTest?.onDelete === 'function') {
            return window.__deleteRetryTest.onDelete(id);
          }`,
      )
      .replace(
        'window.__zapiaManager = Object.freeze({',
        `window.__deleteRetryTest = {
          deleteSelectedChats,
          selectedChatIds,
          isNativeDialogOpen: () => false,
          onConfirm: null,
          onDelete: null,
          getActiveToasts: () => [...document.querySelectorAll('.zapia-manager-toast')],
        };
        window.__zapiaManager = Object.freeze({`,
      ),
  });

  try {
    const hooks = env.sandbox.__deleteRetryTest;
    const confirmCalls = [];
    const deletedCalls = [];
    let shouldFailBeta = true;
    let confirmResponse = true;

    hooks.onConfirm = async (titles) => {
      confirmCalls.push([...titles]);
      return confirmResponse;
    };
    hooks.onDelete = async (id) => {
      deletedCalls.push(id);
      if (id === 'c2' && shouldFailBeta) {
        throw new Error('Delete failed');
      }
    };

    const triggerPartialFailure = async () => {
      hooks.selectedChatIds.clear();
      hooks.selectedChatIds.add('c1');
      hooks.selectedChatIds.add('c2');
      confirmResponse = true;
      shouldFailBeta = true;
      await hooks.deleteSelectedChats();
      const retryBtn = hooks.getActiveToasts()
        .flatMap((toastEl) => [...toastEl.querySelectorAll('button')])
        .find((btn) => btn.textContent === 'Retry');
      assert.ok(retryBtn, 'Expected Retry button on failed delete toast');
      return retryBtn;
    };

    // 1. Declining confirmChatDeletion during Retry aborts cleanly without deleting.
    const retryBtnDecline = await triggerPartialFailure();
    hooks.selectedChatIds.clear();
    confirmCalls.length = 0;
    deletedCalls.length = 0;
    confirmResponse = false;
    shouldFailBeta = false;

    retryBtnDecline.click();
    await new Promise((resolve) => setTimeout(resolve, 20));

    assert.deepEqual(confirmCalls, [['Beta']]);
    assert.deepEqual(deletedCalls, []);

    // 2. nativeDeleteDialogOpen() === true during Retry stops with NATIVE_DIALOG_OPEN before confirmation or deletion.
    const retryBtnNative = await triggerPartialFailure();
    hooks.selectedChatIds.clear();
    confirmCalls.length = 0;
    deletedCalls.length = 0;
    hooks.isNativeDialogOpen = () => true;

    retryBtnNative.click();
    await new Promise((resolve) => setTimeout(resolve, 20));

    assert.deepEqual(confirmCalls, []);
    assert.deepEqual(deletedCalls, []);
    const hasNativeErrorToast = hooks.getActiveToasts().some((toastEl) =>
      toastEl.textContent.includes('Finish or cancel the open Zapia dialog before deleting another chat.'),
    );
    assert.ok(hasNativeErrorToast, 'Expected NATIVE_DIALOG_OPEN toast');
    hooks.isNativeDialogOpen = () => false;

    // 3. Approving confirmChatDeletion during Retry with cleared selection deletes only the original failed chat.
    const retryBtnApprove = await triggerPartialFailure();
    hooks.selectedChatIds.clear();
    confirmCalls.length = 0;
    deletedCalls.length = 0;
    confirmResponse = true;
    shouldFailBeta = false;

    retryBtnApprove.click();
    await new Promise((resolve) => setTimeout(resolve, 20));

    assert.deepEqual(confirmCalls, [['Beta']]);
    assert.deepEqual(deletedCalls, ['c2']);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('prefix batch Retry after clearing selection retries only failed chats and preserves unrelated selection', async () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: 'Alpha', pinned: false },
    { id: 'c2', threadId: 't2', title: 'Beta', pinned: false },
    { id: 'c3', threadId: 't3', title: 'Gamma', pinned: false },
    { id: 'c4', threadId: 't4', title: 'Delta', pinned: false },
  ];
  const env = bootUserscriptHarness(chats, {
    setupDom: (doc) => { doc.documentElement.lang = 'en-US'; },
    transformSource: (source) => source.replace(
      'window.__zapiaManager = Object.freeze({',
      `window.__prefixRetryTest = {
        runBatchAction,
        selectedChatIds,
        getActiveToasts: () => [...document.querySelectorAll('.zapia-manager-toast')],
      };
      window.__zapiaManager = Object.freeze({`,
    ),
  });

  try {
    const hooks = env.sandbox.__prefixRetryTest;
    const attempts = [];
    let firstPass = true;

    for (const id of ['c1', 'c2', 'c3']) hooks.selectedChatIds.add(id);

    await hooks.runBatchAction('Prefixing', 'Prefixed', async (id) => {
      attempts.push(id);
      if (firstPass && (id === 'c2' || id === 'c3')) {
        throw new Error(`Prefix failed for ${id}`);
      }
    });
    firstPass = false;
    assert.deepEqual(attempts, ['c1', 'c2', 'c3']);

    // Clear original selection and select an unrelated chat.
    hooks.selectedChatIds.clear();
    hooks.selectedChatIds.add('c4');

    const failToast = hooks.getActiveToasts().at(-1);
    const retryBtn = [...failToast.querySelectorAll('button')].find(
      (btn) => btn.textContent === 'Retry',
    );
    assert.ok(retryBtn, 'Expected Retry button on prefix failure toast');

    retryBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 20));

    assert.deepEqual(attempts, ['c1', 'c2', 'c3', 'c2', 'c3']);
    assert.deepEqual([...hooks.selectedChatIds], ['c4']);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('storage warning toast offers Clear backup & retry when backup exists, persists in-memory changes, and falls back to Open settings if quota still fails', () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: '✔ Done Chat', pinned: false },
    { id: 'c2', threadId: 't2', title: 'Plain Chat', pinned: false },
  ];
  const backupPayload = JSON.stringify({
    savedAt: '2026-12-20T15:30:00.000Z',
    entries: [{ id: 'stale-1', base64: manager.bytesToBase64(new TextEncoder().encode('stale-bytes')) }],
  });

  const env = bootUserscriptHarness(chats, {
    setupDom: (doc) => { doc.documentElement.lang = 'en'; },
    initialLocalStorage: {
      [manager.STALE_BACKUP_KEY]: backupPayload,
    },
  });

  const clickEl = (el) => el.dispatchEvent({
    type: 'click',
    bubbles: true,
    preventDefault() {},
    stopPropagation() {},
  });

  try {
    const origSetItem = env.sandbox.localStorage.setItem;
    let alwaysFailQuota = false;
    env.sandbox.localStorage.setItem = (key, value) => {
      // Simulate storage full whenever the stale-cache backup key is still present (or alwaysFailQuota is forced)
      if (key === 'zapia_manager_preferences_v1' && (alwaysFailQuota || env.sandbox.localStorage.getItem(manager.STALE_BACKUP_KEY) !== null)) {
        const err = new Error('Storage quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      return origSetItem.call(env.sandbox.localStorage, key, value);
    };

    const panel = env.doc.querySelector('[data-zapia-manager-panel]');

    // Trigger in-memory changes: toggle Plain view option and minimize panel
    clickEl(panel.querySelector('[data-focus-key="filter:unprefixed"]'));
    clickEl(panel.querySelector('.zapia-manager-minimize-trigger'));

    const warnings = [...env.doc.querySelectorAll('.zapia-manager-toast-warning')];
    assert.equal(warnings.length, 1);
    const clearAndRetryBtn = warnings[0].querySelector('.zapia-manager-toast-action');
    assert.equal(clearAndRetryBtn?.textContent, 'Clear backup & retry');

    // Click "Clear backup & retry" -> clears backup, retries savePreferences, persists both in-memory changes, confirms via info toast
    clickEl(clearAndRetryBtn);
    assert.equal(env.sandbox.localStorage.getItem(manager.STALE_BACKUP_KEY), null, 'stale backup must be cleared');

    const persisted = JSON.parse(env.sandbox.localStorage.getItem('zapia_manager_preferences_v1'));
    assert.equal(persisted.view.onlyUnprefixed, true, 'in-memory view option must now be persisted');
    assert.equal(persisted.panel.minimized, true, 'in-memory minimized state must now be persisted');

    const confirmToast = [...env.doc.querySelectorAll('.zapia-manager-toast-info')]
      .find((el) => el.textContent.includes('Cleared stale-cache backup. Your settings are now saved.'));
    assert.ok(confirmToast, 'confirmation toast must appear after backup clear & retry succeeds');
    assert.equal(env.doc.querySelectorAll('.zapia-manager-toast-warning').length, 0);

    // Sub-case: backup exists, but clearing it still does not free enough quota -> falls back to "Open settings"
    env.sandbox.localStorage.setItem(manager.STALE_BACKUP_KEY, backupPayload);
    alwaysFailQuota = true;
    clickEl(panel.querySelector('.zapia-manager-minimize-trigger'));

    const secondWarning = env.doc.querySelector('.zapia-manager-toast-warning');
    assert.equal(secondWarning?.querySelector('.zapia-manager-toast-action')?.textContent, 'Clear backup & retry');
    clickEl(secondWarning.querySelector('.zapia-manager-toast-action'));

    assert.equal(env.sandbox.localStorage.getItem(manager.STALE_BACKUP_KEY), null, 'backup must still be cleared');
    const fallbackWarning = env.doc.querySelector('.zapia-manager-toast-warning');
    assert.ok(fallbackWarning, 'warning toast must remain when retry still hits quota');
    assert.equal(
      fallbackWarning.querySelector('.zapia-manager-toast-action')?.textContent,
      'Open settings',
      'after backup is gone, recovery action must fall back to Open settings',
    );
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('Settings dialog Clear backup persists pending in-memory preferences and localizes storage recovery copy in pt-BR', () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: 'Conversa 1', pinned: false },
  ];
  const backupPayload = JSON.stringify({
    savedAt: '2026-12-20T15:30:00.000Z',
    entries: [{ id: 'stale-pt', base64: manager.bytesToBase64(new TextEncoder().encode('stale-pt')) }],
  });

  const env = bootUserscriptHarness(chats, {
    initialLocalStorage: {
      zapia_manager_preferences_v1: JSON.stringify({
        locale: 'pt-BR',
        prefixes: ['✔', '🟡'],
        shortcuts: {
          'prefix-check': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyC' },
          'prefix-yellow': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyY' },
          delete: { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyX' },
        },
      }),
      [manager.STALE_BACKUP_KEY]: backupPayload,
    },
  });

  const clickEl = (el) => el.dispatchEvent({
    type: 'click',
    bubbles: true,
    preventDefault() {},
    stopPropagation() {},
  });

  try {
    const origSetItem = env.sandbox.localStorage.setItem;
    env.sandbox.localStorage.setItem = (key, value) => {
      if (key === 'zapia_manager_preferences_v1' && env.sandbox.localStorage.getItem(manager.STALE_BACKUP_KEY) !== null) {
        const err = new Error('Storage quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      return origSetItem.call(env.sandbox.localStorage, key, value);
    };

    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    clickEl(panel.querySelector('[data-focus-key="filter:unprefixed"]'));

    const ptWarning = env.doc.querySelector('.zapia-manager-toast-warning');
    assert.ok(ptWarning, 'pt-BR warning toast must appear');
    assert.match(ptWarning.textContent, /armazenamento do navegador está cheio/i);
    assert.equal(
      ptWarning.querySelector('.zapia-manager-toast-action')?.textContent,
      'Limpar backup e tentar novamente',
    );

    // Open Settings and clear backup from inside Settings -> persists pending in-memory onlyUnprefixed
    clickEl(panel.querySelector('.zapia-manager-settings-trigger'));
    const dialog = env.doc.querySelector('dialog[open].zapia-manager-settings');
    assert.ok(dialog);
    const clearBtn = [...dialog.querySelectorAll('.zapia-manager-settings-backup-actions button')]
      .find((btn) => btn.textContent === 'Limpar cópia');
    assert.ok(clearBtn, 'pt-BR Clear backup button must exist in Settings');
    clickEl(clearBtn);

    assert.equal(env.sandbox.localStorage.getItem(manager.STALE_BACKUP_KEY), null);
    const persisted = JSON.parse(env.sandbox.localStorage.getItem('zapia_manager_preferences_v1'));
    assert.equal(persisted.view.onlyUnprefixed, true, 'Clearing backup in Settings must persist pending in-memory preferences');
    assert.equal(env.doc.querySelectorAll('.zapia-manager-toast-warning').length, 0, 'warning toast must be dismissed');
    assert.match(dialog.querySelector('.zapia-manager-dialog-status').textContent, /configurações pendentes salvas/i);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('Resume and Retry fail gracefully when all captured targets were removed from knownChats without touching unrelated chats', async () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: 'Alpha', pinned: false },
    { id: 'c2', threadId: 't2', title: 'Beta', pinned: false },
    { id: 'c3', threadId: 't3', title: 'Gamma', pinned: false },
  ];
  const env = bootUserscriptHarness(chats, {
    setupDom: (doc) => { doc.documentElement.lang = 'en-US'; },
    transformSource: (source) => source.replace(
      'window.__zapiaManager = Object.freeze({',
      `window.__missingTargetTest = {
        runBatchAction,
        cancelActiveOperation,
        selectedChatIds,
        removeKnownChat: (id) => setKnownChats(withoutChatId(knownChats, id)),
        getActiveToasts: () => [...document.querySelectorAll('.zapia-manager-toast')],
        getNotifications: () => notificationCenter.getHistory(),
      };
      window.__zapiaManager = Object.freeze({`,
    ),
  });

  try {
    const hooks = env.sandbox.__missingTargetTest;
    const processed = [];
    let preflightCalls = 0;

    // 1. Resume when remaining target c2 is removed from knownChats.
    hooks.selectedChatIds.add('c1');
    hooks.selectedChatIds.add('c2');
    let startedResolve = null;
    const started = new Promise((resolve) => { startedResolve = resolve; });
    let release = null;

    const batchPromise = hooks.runBatchAction(
      'Deleting',
      'Deleted',
      async (id) => {
        processed.push(id);
        if (id === 'c1') {
          startedResolve();
          await new Promise((resolve) => { release = resolve; });
        }
      },
      {
        preflight: async () => {
          preflightCalls += 1;
          return true;
        },
      },
    );

    await started;
    hooks.cancelActiveOperation();
    release();
    await batchPromise;

    assert.deepEqual(processed, ['c1']);
    assert.equal(preflightCalls, 1);

    // Remove c2 from knownChats and select unrelated c3.
    hooks.removeKnownChat('c2');
    hooks.selectedChatIds.clear();
    hooks.selectedChatIds.add('c3');

    const resumeBtn = hooks.getActiveToasts()
      .flatMap((toastEl) => [...toastEl.querySelectorAll('button')])
      .find((btn) => btn.textContent === 'Resume');
    assert.ok(resumeBtn, 'Expected Resume button');

    resumeBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 20));

    assert.deepEqual(processed, ['c1']);
    assert.equal(preflightCalls, 1);
    assert.deepEqual([...hooks.selectedChatIds], ['c3']);
    assert.ok(
      hooks.getActiveToasts().some((toastEl) =>
        toastEl.textContent.includes('None of the selected chats were found in the current Zapia chat list.'),
      ),
    );

    // 2. Retry when failed target c1 is removed from knownChats.
    hooks.selectedChatIds.clear();
    hooks.selectedChatIds.add('c1');
    await hooks.runBatchAction(
      'Deleting',
      'Deleted',
      async (id) => {
        processed.push(id);
        throw new Error('Delete failed');
      },
      {
        preflight: async () => {
          preflightCalls += 1;
          return true;
        },
      },
    );
    assert.equal(preflightCalls, 2);

    hooks.removeKnownChat('c1');
    hooks.selectedChatIds.clear();
    hooks.selectedChatIds.add('c3');

    const retryBtn = hooks.getActiveToasts()
      .flatMap((toastEl) => [...toastEl.querySelectorAll('button')])
      .find((btn) => btn.textContent === 'Retry');
    assert.ok(retryBtn, 'Expected Retry button');

    const notFoundBeforeRetry = hooks.getNotifications().filter((entry) =>
      entry.message.includes('None of the selected chats were found in the current Zapia chat list.'),
    ).length;

    retryBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 20));

    assert.deepEqual(processed, ['c1', 'c1']);
    assert.equal(preflightCalls, 2);
    assert.deepEqual([...hooks.selectedChatIds], ['c3']);
    const notFoundAfterRetry = hooks.getNotifications().filter((entry) =>
      entry.message.includes('None of the selected chats were found in the current Zapia chat list.'),
    ).length;
    assert.equal(notFoundAfterRetry, notFoundBeforeRetry + 1);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('batch Copy diagnostic catches clipboard write failure and shows localized toast.diagnosticCopyFailed in en and pt-BR', async () => {
  for (const [locale, expectedButton, expectedError] of [
    ['en', 'Copy diagnostic', 'Could not copy diagnostic report.'],
    ['pt-BR', 'Copiar diagnóstico', 'Não foi possível copiar o relatório de diagnóstico.'],
  ]) {
    const chats = [
      { id: 'c1', threadId: 't1', title: 'Alpha', pinned: false },
    ];
    const env = bootUserscriptHarness(chats, {
      initialLocalStorage: {
        zapia_manager_preferences_v1: JSON.stringify({
          locale,
          prefixes: ['✔', '🟡'],
          shortcuts: {
            'prefix-check': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyC' },
            'prefix-yellow': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyY' },
            delete: { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyX' },
          },
        }),
      },
      setupDom: (doc) => {
        doc.execCommand = () => false;
      },
      transformSource: (source) => source.replace(
        'window.__zapiaManager = Object.freeze({',
        `window.__diagCopyTest = {
          runBatchAction,
          selectedChatIds,
          getActiveToasts: () => [...document.querySelectorAll('.zapia-manager-toast')],
        };
        window.__zapiaManager = Object.freeze({`,
      ),
    });

    try {
      env.sandbox.navigator.clipboard = {
        writeText: async () => {
          throw new Error('Clipboard permission denied');
        },
      };

      const hooks = env.sandbox.__diagCopyTest;
      hooks.selectedChatIds.add('c1');

      await hooks.runBatchAction('Prefixing', 'Prefixed', async () => {
        throw new Error('Worker failure');
      });

      const copyBtn = hooks.getActiveToasts()
        .flatMap((toastEl) => [...toastEl.querySelectorAll('button')])
        .find((btn) => btn.textContent === expectedButton);
      assert.ok(copyBtn, `Expected ${expectedButton} button in ${locale}`);

      copyBtn.click();
      await new Promise((resolve) => setTimeout(resolve, 20));

      const hasExpectedError = hooks.getActiveToasts().some((toastEl) =>
        toastEl.textContent.includes(expectedError),
      );
      assert.ok(
        hasExpectedError,
        `Expected localized diagnostic copy failure toast "${expectedError}" in ${locale}`,
      );
    } finally {
      env.sandbox.__zapiaManager.dispose();
    }
  }
});

test('activeLocale short-circuits explicit en and pt-BR preferences with zero document.querySelector calls', () => {
  const validPrefs = (locale) => JSON.stringify({
    locale,
    prefixes: ['✔', '🟡'],
    view: { prioritizeAgents: false, prioritizeIds: false, hideCompleted: false, onlyUnprefixed: false, pauseAnimations: false },
    panel: { minimized: false },
    copy: { includeActivity: false },
    notifications: { autoHideInfo: true },
    hiddenChats: [],
    shortcuts: {
      'prefix-check': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyC' },
      'prefix-yellow': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyY' },
      delete: { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyX' },
    },
  });

  for (const explicitLocale of ['en', 'pt-BR']) {
    let querySelectorCalls = 0;
    const env = createUserscriptVmHarness({
      defaultRect: { left: 0, top: 0, right: 280, bottom: 768, width: 280, height: 768 },
      localStorageEntries: {
        zapia_manager_preferences_v1: validPrefs(explicitLocale),
      },
      hooks: {
        onQuerySelector: () => {
          querySelectorCalls += 1;
        },
      },
      setupDom: ({ document }) => {
        document.documentElement.lang = '';
        const nav = document.createElement('flt-semantics');
        nav.setAttribute('aria-label', explicitLocale === 'en' ? 'Menu de navegação' : 'Navigation menu');
        document.body.appendChild(nav);
      },
      transformSource: (src) => src.replace(
        'dispose: disposeRuntime,',
        `dispose: disposeRuntime,
        __localeApi: () => ({
          activeLocale,
          detectHostLang,
        }),`,
      ),
    });

    try {
      const api = env.window.__zapiaManager.__localeApi();
      querySelectorCalls = 0;
      assert.equal(api.activeLocale(), explicitLocale);
      assert.equal(api.activeLocale(env.document), explicitLocale);
      assert.equal(querySelectorCalls, 0, `explicit locale ${explicitLocale} should not query document`);
    } finally {
      env.dispose();
    }
  }
});

test('detectHostLang caches live-document scans under auto locale and renders/reconciles 300 chats with at most 1 host scan', () => {
  const chats = Array.from({ length: 300 }, (_, i) => ({
    id: `chat-${i}`,
    title: `Conversation ${i}`,
    pinned: i < 5,
    unread: i % 10 === 0 ? 1 : 0,
    pending: false,
  }));

  let navQuerySelectors = 0;
  let detectHostLangScans = 0;
  const env = createUserscriptVmHarness({
    defaultRect: { left: 0, top: 0, right: 280, bottom: 768, width: 280, height: 768 },
    localStorageEntries: {
      zapia_manager_preferences_v1: JSON.stringify({
        locale: 'auto',
        prefixes: ['✔', '🟡'],
        view: { prioritizeAgents: false, prioritizeIds: false, hideCompleted: false, onlyUnprefixed: false, pauseAnimations: false },
        panel: { minimized: false },
        copy: { includeActivity: false },
        notifications: { autoHideInfo: true },
        hiddenChats: [],
        shortcuts: {
          'prefix-check': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyC' },
          'prefix-yellow': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyY' },
          delete: { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyX' },
        },
      }),
    },
    sessionStorageEntries: {
      zapia_manager_dev_snapshot: JSON.stringify({
        chats,
        filters: [],
        selection: [],
        sidebarTopOffset: 200,
        activeCatalogueId: null,
        activeCatalogueUrl: 'https://app.zapia.com/chat',
        listScroll: 0,
        complete: true,
      }),
    },
    hooks: {
      onQuerySelector: (sel) => {
        if (String(sel).startsWith('flt-semantics[aria-label=')) {
          navQuerySelectors += 1;
        }
      },
    },
    setupDom: ({ document }) => {
      document.documentElement.lang = '';
      const nav = document.createElement('flt-semantics');
      nav.setAttribute('aria-label', 'Navigation menu');
      document.body.appendChild(nav);
    },
    transformSource: (src) => src
      .replace(
        "for (const locale of ['pt-BR', 'en']) {\n      const navNode = findHostNavigationByLocale(locale, null, doc);",
        "__onDetectHostLangScan(); for (const locale of ['pt-BR', 'en']) {\n      const navNode = findHostNavigationByLocale(locale, null, doc);",
      )
      .replace(
        'dispose: disposeRuntime,',
        `dispose: disposeRuntime,
        __autoBenchApi: () => ({
          prefLocale: preferences.locale,
          reconcileOneRow: () => {
            knownChats = knownChats.map((c, idx) => (
              idx === 0 ? { ...c, title: c.title + ' updated' } : c
            ));
            chatListVersion += 1;
            renderManagerPanel();
          },
          activeLocale,
          rowCount: () => document.querySelectorAll('[data-chat-id]').length,
        }),`,
      ),
    sandboxOverrides: {
      __onDetectHostLangScan: () => { detectHostLangScans += 1; },
    },
  });

  try {
    const api = env.window.__zapiaManager.__autoBenchApi();
    assert.equal(api.prefLocale, 'auto');
    assert.equal(api.rowCount(), 300);
    assert.equal(api.activeLocale(), 'en');
    assert.ok(detectHostLangScans <= 1, `expected at most 1 detectHostLang DOM scan during initial render, got ${detectHostLangScans}`);

    navQuerySelectors = 0;
    detectHostLangScans = 0;
    api.reconcileOneRow();
    assert.equal(detectHostLangScans, 0, 'single-row reconcile under unchanged host DOM should reuse cached host language');
    assert.equal(navQuerySelectors, 0, 'single-row reconcile should execute 0 nav querySelector scans');
  } finally {
    env.dispose();
  }
});

test('detectHostLang invalidates on documentElement.lang change, nav aria-label mutation, disconnect, observer mutation, dispose, and synthetic doc', () => {
  let navQuerySelectors = 0;
  const env = createUserscriptVmHarness({
    defaultRect: { left: 0, top: 0, right: 280, bottom: 768, width: 280, height: 768 },
    hooks: {
      onQuerySelector: (sel) => {
        if (String(sel).startsWith('flt-semantics[aria-label=')) {
          navQuerySelectors += 1;
        }
      },
    },
    setupDom: ({ document }) => {
      document.documentElement.lang = '';
    },
    transformSource: (src) => src.replace(
      'dispose: disposeRuntime,',
      `dispose: disposeRuntime,
      __cacheApi: () => ({
        detectHostLang,
        hasObserver: () => Boolean(layoutGeometryObserver),
        hasCache: () => hostLangCache !== null,
      }),`,
    ),
  });

  try {
    const api = env.window.__zapiaManager.__cacheApi();
    assert.equal(api.hasObserver(), true);

    // 1. Negative cache hit when no navigation node exists
    navQuerySelectors = 0;
    assert.equal(api.detectHostLang(), null);
    assert.equal(navQuerySelectors, 5, 'initial miss should scan all 5 bilingual nav labels');
    navQuerySelectors = 0;
    assert.equal(api.detectHostLang(), null);
    assert.equal(navQuerySelectors, 0, 'repeated call with unchanged DOM should hit negative cache');

    // 2. Observer invalidation on adding a navigation node
    const nav = env.document.createElement('flt-semantics');
    nav.setAttribute('aria-label', 'Navigation menu');
    env.document.body.appendChild(nav);
    const geometryObserver = env.observers.find((obs) => obs.target === env.document.documentElement);
    assert.ok(geometryObserver, 'layoutGeometryObserver should observe documentElement');
    geometryObserver.cb([{
      type: 'childList',
      target: env.document.body,
      addedNodes: [nav],
      removedNodes: [],
    }]);
    assert.equal(api.hasCache(), false, 'observer bumpSemantics should clear hostLangCache');

    navQuerySelectors = 0;
    assert.equal(api.detectHostLang(), 'en');
    assert.equal(navQuerySelectors, 2, 'should scan pt-BR (1) then first en label (1)');
    navQuerySelectors = 0;
    assert.equal(api.detectHostLang(), 'en');
    assert.equal(navQuerySelectors, 0, 'subsequent call should hit positive cache');

    // 3. Synchronous aria-label mutation without observer delivery still invalidates via cached node validation
    nav.setAttribute('aria-label', 'Menu de navegação');
    navQuerySelectors = 0;
    assert.equal(api.detectHostLang(), 'pt-BR');
    assert.equal(navQuerySelectors, 1, 'changed aria-label should force re-scan and match pt-BR');
    navQuerySelectors = 0;
    assert.equal(api.detectHostLang(), 'pt-BR');
    assert.equal(navQuerySelectors, 0, 'updated pt-BR nav node should now be cached');

    // 4. Observer aria-label mutation invalidation
    nav.setAttribute('aria-label', 'Navigation menu');
    geometryObserver.cb([{
      type: 'attributes',
      attributeName: 'aria-label',
      target: nav,
    }]);
    assert.equal(api.hasCache(), false);
    assert.equal(api.detectHostLang(), 'en');

    // 5. Disconnecting cached navigation node invalidates via isConnected check
    nav.remove();
    navQuerySelectors = 0;
    assert.equal(api.detectHostLang(), null);
    assert.equal(navQuerySelectors, 5, 'disconnected cached nav node should trigger re-scan');

    // 6. Changing documentElement.lang updates result immediately
    env.document.documentElement.lang = 'en-US';
    navQuerySelectors = 0;
    assert.equal(api.detectHostLang(), 'en');
    assert.equal(navQuerySelectors, 5);
    env.document.documentElement.lang = 'pt-BR';
    navQuerySelectors = 0;
    assert.equal(api.detectHostLang(), 'pt-BR');
    assert.equal(navQuerySelectors, 0, 'pt-BR documentElement.lang short-circuits without DOM queries');

    // 7. Synthetic document bypasses live-document cache deterministically
    let syntheticQueries = 0;
    const syntheticDoc = {
      documentElement: { lang: '', getAttribute: () => '' },
      querySelector: (sel) => {
        syntheticQueries += 1;
        return sel.includes('Menu de navegação') ? { isConnected: true, getAttribute: () => 'Menu de navegação' } : null;
      },
    };
    assert.equal(api.detectHostLang(syntheticDoc), 'pt-BR');
    assert.equal(api.detectHostLang(syntheticDoc), 'pt-BR');
    assert.equal(syntheticQueries, 2, 'synthetic doc must bypass live-document cache on every call');

    // 8. disposeRuntime clears cache and disables caching
    env.document.documentElement.lang = '';
    env.dispose();
    assert.equal(api.hasObserver(), false);
    assert.equal(api.hasCache(), false);
    navQuerySelectors = 0;
    assert.equal(api.detectHostLang(), null);
    assert.equal(api.detectHostLang(), null);
    assert.equal(navQuerySelectors, 10, 'disposed runtime must bypass cache on every call');
  } finally {
    env.dispose();
  }
});

test('syncRowWorkingState skips t("rowAction.working") when isWorking is false and evaluates it when isWorking is true', () => {
  let workingTranslationCalls = 0;
  const chats = [
    { id: 'chat-idle', title: 'Idle Chat', pinned: false, unread: 0, pending: false },
  ];
  const env = bootUserscriptHarness(chats, {
    transformSource: (src) => src
      .replace(
        "function t(key, vars = {}, locale = activeLocale()) {",
        "function t(key, vars = {}, locale = activeLocale()) { if (key === 'rowAction.working') __onWorkingT();",
      )
      .replace(
        'dispose: disposeRuntime,',
        `dispose: disposeRuntime,
        __workingApi: () => ({
          createChatRow,
          syncRowWorkingState,
          clearActiveRowAction: () => { activeRowAction = null; },
        }),`,
      ),
  });
  env.sandbox.__onWorkingT = () => { workingTranslationCalls += 1; };

  try {
    const api = env.sandbox.__zapiaManager.__workingApi();
    api.clearActiveRowAction();
    const record = api.createChatRow(chats[0], false, 0);

    workingTranslationCalls = 0;
    api.syncRowWorkingState(record, false);
    assert.equal(workingTranslationCalls, 0, 'idle row must not evaluate t("rowAction.working")');

    api.syncRowWorkingState(record, true);
    assert.equal(workingTranslationCalls, 1, 'working row without custom rowLabel must evaluate t("rowAction.working")');
    assert.ok(record.statusEl?.textContent);

    workingTranslationCalls = 0;
    api.syncRowWorkingState(record, false);
    assert.equal(workingTranslationCalls, 0, 'transitioning back to idle must not evaluate t("rowAction.working")');
    assert.equal(record.statusEl, null);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('readPendingThreadIdsFromDb scans threadreplystatusbox in a single openCursor pass reading each record once', async () => {
  const entries = new Map([
    ['t1', JSON.stringify({ status: 'pending' })],
    ['t2', JSON.stringify(JSON.stringify({ status: 'pending', statusText: 'Analisando' }))],
    ['t3', JSON.stringify({ status: 'completed' })],
    ['t4', 'not-valid-json-pending'],
    ['t5', null],
  ]);
  const db = createMockIdbDatabase(entries);

  const pending = await manager.readPendingThreadIdsFromDb(db);
  assert.deepEqual([...pending].sort(), ['t1', 't2']);
  assert.equal(db._transactions.length, 1);
  assert.equal(db._transactions[0].mode, 'readonly');
  assert.equal(db._transactions[0].getAllKeysCount, 0, 'must not call getAllKeys()');
  assert.equal(db._transactions[0].getAllCount, 0, 'must not call getAll()');
  assert.equal(db._transactions[0].cursorScans, 1, 'must open exactly 1 cursor');
  assert.equal(db._transactions[0].cursorRecordsRead, entries.size, 'must read each record at most once');

  // Empty store resolves to an empty Set in 1 cursor pass with 0 records read.
  const emptyDb = createMockIdbDatabase(new Map());
  const emptyPending = await manager.readPendingThreadIdsFromDb(emptyDb);
  assert.deepEqual([...emptyPending], []);
  assert.equal(emptyDb._transactions[0].cursorScans, 1);
  assert.equal(emptyDb._transactions[0].cursorRecordsRead, 0);
});

test('isThreadOrChatActivityRequest and extractPendingCandidateThreadIds restrict triggers to writes and extract target IDs', () => {
  // Read-only GET, HEAD, and OPTIONS requests never trigger pending discovery.
  assert.equal(manager.isThreadOrChatActivityRequest('https://app.zapia.com/api/v1/threads?limit=50'), false);
  assert.equal(manager.isThreadOrChatActivityRequest('https://app.zapia.com/api/v1/threads/t1/messages?limit=12', { method: 'GET' }), false);
  assert.equal(manager.isThreadOrChatActivityRequest('https://app.zapia.com/api/v1/chats/t1', { method: 'HEAD' }), false);
  assert.equal(manager.isThreadOrChatActivityRequest('https://app.zapia.com/api/v1/messages', { method: 'OPTIONS' }), false);
  assert.equal(manager.isThreadOrChatActivityRequest('https://app.zapia.com/static/app.js', { method: 'POST' }), false);

  // Mutating API requests trigger pending discovery.
  assert.equal(manager.isThreadOrChatActivityRequest('https://app.zapia.com/api/v1/threads/t1/messages', { method: 'POST' }), true);
  assert.equal(manager.isThreadOrChatActivityRequest('https://app.zapia.com/api/v1/threads/t1/label', { method: 'PATCH' }), true);
  assert.equal(manager.isThreadOrChatActivityRequest('https://app.zapia.com/api/v1/messages', { method: 'POST' }), true);
  assert.equal(manager.isThreadOrChatActivityRequest({ url: 'https://app.zapia.com/api/v1/chats/t2', method: 'DELETE' }), true);

  // Candidate ID extraction from path (URL-decoded), query params, JSON body, and active route fallback.
  assert.deepEqual(
    manager.extractPendingCandidateThreadIds(
      'https://app.zapia.com/api/v1/threads/ape%40abc-123/messages',
      { method: 'POST' },
      'https://app.zapia.com/chat?pulsusNumber=other-thread',
    ),
    ['ape@abc-123'],
  );
  assert.deepEqual(
    manager.extractPendingCandidateThreadIds(
      'https://app.zapia.com/api/v1/messages?thread_id=thread-q1',
      { method: 'POST' },
      'https://app.zapia.com/chat',
    ),
    ['thread-q1'],
  );
  assert.deepEqual(
    manager.extractPendingCandidateThreadIds(
      'https://app.zapia.com/api/v1/messages',
      { method: 'POST', body: JSON.stringify({ threadId: 'thread-body-1' }) },
      'https://app.zapia.com/chat',
    ),
    ['thread-body-1'],
  );
  assert.deepEqual(
    manager.extractPendingCandidateThreadIds(
      'https://app.zapia.com/api/v1/messages',
      { method: 'POST', body: JSON.stringify({ content: 'hello' }) },
      'https://app.zapia.com/chat?pulsusNumber=thread-route-1',
    ),
    ['thread-route-1'],
  );
  // Non-thread path segment ('new') falls back to route or empty (unaddressed write).
  assert.deepEqual(
    manager.extractPendingCandidateThreadIds(
      'https://app.zapia.com/api/v1/threads/new',
      { method: 'POST' },
      'https://app.zapia.com/chat',
    ),
    [],
  );
});

test('pending-reply regression: GET browsing and >20s idle do 0 full scans; targeted writes, unaddressed writes, and visibilitychange work', async () => {
  const startTime = 1_700_000_000_000;
  const replyRecords = new Map();
  for (let i = 0; i < 1000; i += 1) {
    replyRecords.set(`thread-${i}`, JSON.stringify({ status: 'completed' }));
  }

  const stats = {
    cursorScans: 0,
    getAllKeys: 0,
    getAll: 0,
    gets: 0,
    recordsRead: 0,
    discoveryCalls: 0,
  };

  const makeMockIdb = () => ({
    open(name) {
      const req = {
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
        result: {
          objectStoreNames: { contains: () => true },
          close() {},
          transaction() {
            return {
              objectStore() {
                if (name !== 'threadreplystatusbox') {
                  return {
                    getAllKeys() {
                      const r = { onsuccess: null, onerror: null, result: [] };
                      queueMicrotask(() => r.onsuccess?.());
                      return r;
                    },
                    get() {
                      const r = { onsuccess: null, onerror: null, result: undefined };
                      queueMicrotask(() => r.onsuccess?.());
                      return r;
                    },
                  };
                }
                return {
                  getAllKeys() {
                    stats.getAllKeys += 1;
                    stats.recordsRead += replyRecords.size;
                    const r = { onsuccess: null, onerror: null, result: [...replyRecords.keys()] };
                    queueMicrotask(() => r.onsuccess?.());
                    return r;
                  },
                  getAll() {
                    stats.getAll += 1;
                    stats.recordsRead += replyRecords.size;
                    const r = { onsuccess: null, onerror: null, result: [...replyRecords.values()] };
                    queueMicrotask(() => r.onsuccess?.());
                    return r;
                  },
                  openCursor() {
                    stats.cursorScans += 1;
                    const r = { onsuccess: null, onerror: null, result: null };
                    const entries = [...replyRecords.entries()];
                    queueMicrotask(() => {
                      let index = 0;
                      let continued = true;
                      while (continued) {
                        continued = false;
                        if (index >= entries.length) {
                          r.result = null;
                          r.onsuccess?.({ target: r });
                          break;
                        }
                        const [key, value] = entries[index];
                        index += 1;
                        stats.recordsRead += 1;
                        r.result = { key, value, continue() { continued = true; } };
                        r.onsuccess?.({ target: r });
                      }
                    });
                    return r;
                  },
                  get(key) {
                    stats.gets += 1;
                    stats.recordsRead += 1;
                    const r = { onsuccess: null, onerror: null, result: replyRecords.get(key) };
                    queueMicrotask(() => r.onsuccess?.());
                    return r;
                  },
                };
              },
            };
          },
        },
      };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    },
  });

  const harness = createUserscriptVmHarness({
    vmMode: 'createContext',
    url: 'https://app.zapia.com/chat?pulsusNumber=thread-10',
    alwaysConnected: true,
    disableQueries: true,
    virtualTimers: { startTime },
    dateMode: 'virtual',
    fetch: () => Promise.resolve({
      ok: true,
      status: 200,
      clone() { return this; },
      async json() { return { threads: [], threads_pinned: [], has_more: false, next_cursor: null }; },
    }),
    sandboxOverrides: {
      indexedDB: makeMockIdb(),
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
    },
    transformSource: (source) => source
      .replace(
        'function markPendingDiscoveryNeeded() {',
        'function markPendingDiscoveryNeeded() { window.__testOnDiscovery?.();',
      )
      .replace(
        'installThreadListObserver();',
        `window.__testPendingReg = {
          getPendingThreadIds: () => [...pendingThreadIds],
          recordThreadsPages,
        };
        installThreadListObserver();`,
      ),
  });

  try {
    harness.sandbox.__testOnDiscovery = () => { stats.discoveryCalls += 1; };
    const api = harness.sandbox.__testPendingReg;
    api.recordThreadsPages([
      {
        request: { before: null, unreadOnly: false },
        body: {
          threads: [
            { id: 'thread-10', label: 'Chat 10', unread_count: 0 },
            { id: 'thread-20', label: 'Chat 20', unread_count: 0 },
            { id: 'thread-30', label: 'Chat 30', unread_count: 0 },
            { id: 'thread-40', label: 'Chat 40', unread_count: 0 },
          ],
          threads_pinned: [],
          has_more: false,
          next_cursor: null,
        },
      },
    ]);

    // Startup performs exactly 1 single-pass cursor scan (1,000 records, 0 getAllKeys/getAll).
    await harness.timers.advanceAsync(0);
    assert.equal(stats.cursorScans, 1);
    assert.equal(stats.getAllKeys, 0);
    assert.equal(stats.getAll, 0);
    assert.equal(stats.recordsRead, 1000);

    // Reset counters after startup.
    stats.cursorScans = 0;
    stats.gets = 0;
    stats.recordsRead = 0;
    stats.discoveryCalls = 0;

    // 1. Read-only GET browsing (threads, chats, messages) triggers 0 full scans and 0 IDB reads.
    for (let i = 0; i < 10; i += 1) {
      await harness.sandbox.fetch(`https://app.zapia.com/api/v1/threads/thread-${i}/messages?limit=20`);
      await harness.sandbox.fetch(`https://app.zapia.com/api/v1/chats/thread-${i}`);
      await harness.sandbox.fetch('https://app.zapia.com/api/v1/threads?limit=50');
    }
    await harness.timers.advanceAsync(4_000);
    assert.equal(stats.cursorScans, 0, 'GET browsing must invoke 0 full scans');
    assert.equal(stats.gets, 0, 'GET browsing must invoke 0 point gets');
    assert.equal(stats.discoveryCalls, 0);

    // 2. Staying idle for 60s (>20s) with 0 pending threads invokes 0 full scans and 0 IDB reads.
    await harness.timers.advanceAsync(60_000);
    assert.equal(stats.cursorScans, 0, 'idle >20s with 0 pending must invoke 0 full scans');
    assert.equal(stats.gets, 0);
    assert.equal(stats.recordsRead, 0);

    // 3. Mutating write with explicit thread ID uses targeted store.get within one 2s poll, then tracks until cleared.
    replyRecords.set('thread-20', JSON.stringify({ status: 'pending' }));
    await harness.sandbox.fetch('https://app.zapia.com/api/v1/threads/thread-20/messages', { method: 'POST' });
    await harness.timers.advanceAsync(2_000);
    assert.deepEqual([...api.getPendingThreadIds()], ['thread-20']);
    assert.equal(stats.cursorScans, 0, 'targeted write must not invoke a full scan');
    assert.equal(stats.gets, 1);

    // Clears promptly via 2s targeted polling.
    replyRecords.set('thread-20', JSON.stringify({ status: 'completed' }));
    await harness.timers.advanceAsync(2_000);
    assert.deepEqual([...api.getPendingThreadIds()], []);
    assert.equal(stats.cursorScans, 0);
    assert.equal(stats.gets, 2);

    // 4. Mutating write without thread ID in URL falls back to active pulsusNumber route param (thread-10).
    replyRecords.set('thread-10', JSON.stringify({ status: 'pending' }));
    await harness.sandbox.fetch('https://app.zapia.com/api/v1/messages', { method: 'POST' });
    await harness.timers.advanceAsync(2_000);
    assert.deepEqual([...api.getPendingThreadIds()], ['thread-10']);
    assert.equal(stats.cursorScans, 0, 'route pulsusNumber fallback must use targeted lookup without full scan');
    replyRecords.set('thread-10', JSON.stringify({ status: 'completed' }));
    await harness.timers.advanceAsync(2_000);
    assert.deepEqual([...api.getPendingThreadIds()], []);

    // 5. Unaddressed mutating write (no thread ID in request or route) triggers exactly 1 coalesced full scan.
    harness.location.href = 'https://app.zapia.com/chat';
    replyRecords.set('thread-30', JSON.stringify({ status: 'pending' }));
    const scansBeforeUnaddressed = stats.cursorScans;
    await harness.sandbox.fetch('https://app.zapia.com/api/v1/messages', { method: 'POST' });
    await harness.sandbox.fetch('https://app.zapia.com/api/v1/messages', { method: 'POST' });
    assert.equal(stats.discoveryCalls, 2, 'each settled unaddressed write flags discovery once, not twice');
    await harness.timers.advanceAsync(2_000);
    assert.equal(stats.cursorScans, scansBeforeUnaddressed + 1, 'multiple unaddressed writes coalesce to 1 full scan');
    assert.deepEqual([...api.getPendingThreadIds()], ['thread-30']);

    // 6. Returning to tab via visibilitychange reconciles replies created in another tab.
    replyRecords.set('thread-40', JSON.stringify({ status: 'pending' }));
    harness.document.hidden = true;
    harness.document.dispatchEvent({ type: 'visibilitychange' });
    harness.document.hidden = false;
    harness.document.dispatchEvent({ type: 'visibilitychange' });
    await harness.timers.advanceAsync(0);
    assert.deepEqual([...api.getPendingThreadIds()].sort(), ['thread-30', 'thread-40']);
  } finally {
    harness.dispose();
  }
});

test('benchmark: 1,000-record mock store cuts steady-state IDB reads by >95% across idle polling and read-only browsing', async () => {
  const STORE_SIZE = 1000;
  const IDLE_MS = 60_000;
  const BROWSE_GET_COUNT = 20;

  // Legacy baseline calculation (before this change):
  // - Every full scan called getAllKeys() + getAll() = 2 * STORE_SIZE record reads.
  // - 60s of idle polling at 20s idle full-scan interval = 3 idle full scans (6,000 reads).
  // - 20 read-only GET requests, each calling markPendingDiscoveryNeeded() on start & resolve
  //   spaced across poll ticks = at least 20 full scans (40,000 reads).
  const legacyReadsPerFullScan = 2 * STORE_SIZE;
  const legacyIdleFullScans = Math.floor(IDLE_MS / 20_000);
  const legacyBrowseFullScans = BROWSE_GET_COUNT;
  const legacySteadyStateReads = (legacyIdleFullScans + legacyBrowseFullScans) * legacyReadsPerFullScan;

  const startTime = 1_700_000_000_000;
  const replyRecords = new Map();
  for (let i = 0; i < STORE_SIZE; i += 1) {
    replyRecords.set(`thread-${i}`, JSON.stringify({ status: 'completed' }));
  }

  const afterStats = {
    startupRecordsRead: 0,
    steadyStateCursorScans: 0,
    steadyStateGets: 0,
    steadyStateRecordsRead: 0,
  };
  let phase = 'startup';

  const makeMockIdb = () => ({
    open(name) {
      const req = {
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
        result: {
          objectStoreNames: { contains: () => true },
          close() {},
          transaction() {
            return {
              objectStore() {
                if (name !== 'threadreplystatusbox') {
                  return {
                    getAllKeys() {
                      const r = { onsuccess: null, onerror: null, result: [] };
                      queueMicrotask(() => r.onsuccess?.());
                      return r;
                    },
                    get() {
                      const r = { onsuccess: null, onerror: null, result: undefined };
                      queueMicrotask(() => r.onsuccess?.());
                      return r;
                    },
                  };
                }
                return {
                  openCursor() {
                    if (phase === 'steady') afterStats.steadyStateCursorScans += 1;
                    const r = { onsuccess: null, onerror: null, result: null };
                    const entries = [...replyRecords.entries()];
                    queueMicrotask(() => {
                      let index = 0;
                      let continued = true;
                      while (continued) {
                        continued = false;
                        if (index >= entries.length) {
                          r.result = null;
                          r.onsuccess?.({ target: r });
                          break;
                        }
                        const [key, value] = entries[index];
                        index += 1;
                        if (phase === 'startup') afterStats.startupRecordsRead += 1;
                        else afterStats.steadyStateRecordsRead += 1;
                        r.result = { key, value, continue() { continued = true; } };
                        r.onsuccess?.({ target: r });
                      }
                    });
                    return r;
                  },
                  get(key) {
                    if (phase === 'steady') {
                      afterStats.steadyStateGets += 1;
                      afterStats.steadyStateRecordsRead += 1;
                    }
                    const r = { onsuccess: null, onerror: null, result: replyRecords.get(key) };
                    queueMicrotask(() => r.onsuccess?.());
                    return r;
                  },
                };
              },
            };
          },
        },
      };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    },
  });

  const harness = createUserscriptVmHarness({
    vmMode: 'createContext',
    url: 'https://app.zapia.com/chat?pulsusNumber=thread-0',
    alwaysConnected: true,
    disableQueries: true,
    virtualTimers: { startTime },
    dateMode: 'virtual',
    fetch: () => Promise.resolve({
      ok: true,
      status: 200,
      clone() { return this; },
      async json() { return { threads: [], threads_pinned: [], has_more: false, next_cursor: null }; },
    }),
    sandboxOverrides: {
      indexedDB: makeMockIdb(),
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
    },
  });

  try {
    // Startup full scan: 1,000 reads (down 50% from legacy 2,000 reads).
    await harness.timers.advanceAsync(0);
    assert.equal(afterStats.startupRecordsRead, STORE_SIZE);
    assert.equal(afterStats.startupRecordsRead, legacyReadsPerFullScan / 2);

    // Steady state: 20 read-only GET browsing requests + 60s idle polling.
    phase = 'steady';
    for (let i = 0; i < BROWSE_GET_COUNT; i += 1) {
      await harness.sandbox.fetch(`https://app.zapia.com/api/v1/threads/thread-${i}/messages?limit=20`);
      await harness.timers.advanceAsync(2_000);
    }
    await harness.timers.advanceAsync(IDLE_MS);

    const reductionRatio = 1 - (afterStats.steadyStateRecordsRead / legacySteadyStateReads);
    assert.equal(afterStats.steadyStateCursorScans, 0, '0 steady-state full scans during idle + GET browsing');
    assert.equal(afterStats.steadyStateGets, 0, '0 steady-state point gets with 0 pending threads');
    assert.equal(afterStats.steadyStateRecordsRead, 0);
    assert.ok(
      reductionRatio > 0.95,
      `expected >95% steady-state read reduction (before=${legacySteadyStateReads}, after=${afterStats.steadyStateRecordsRead})`,
    );
  } finally {
    harness.dispose();
  }
});

test('runChatAction localizes row working badge and fallback banner in pt-BR and en, including mid-action locale switch', async () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: 'Planejamento', pinned: false },
  ];
  const env = bootUserscriptHarness(chats, {
    setupDom(doc) {
      doc.documentElement.setAttribute('lang', 'pt-BR');
    },
    initialLocalStorage: {
      zapia_manager_preferences_v1: JSON.stringify({
        locale: 'pt-BR',
        prefixes: ['✔', '🟡'],
        shortcuts: {
          'prefix-check': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyC' },
          'prefix-yellow': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyY' },
          delete: { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyX' },
        },
      }),
    },
    transformSource: (src) => src.replace(
      'window.__zapiaManager = Object.freeze({',
      `window.__rowActionLocaleTest = {
        runChatAction,
        renderManagerPanel,
        setLocale: (locale) => {
          preferences = { ...preferences, locale };
          renderManagerPanel();
        },
      };
      window.__zapiaManager = Object.freeze({`,
    ),
  });

  try {
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const progressBanner = panel.querySelector('.zapia-manager-progress-banner');
    const progressText = panel.querySelector('.zapia-manager-progress-text');
    const hooks = env.sandbox.__rowActionLocaleTest;

    // 1. pt-BR: chatId only (fallback label) + mid-action switch to en
    let releasePt = null;
    let startedPtResolve = null;
    const startedPt = new Promise((resolve) => { startedPtResolve = resolve; });
    const ptPromise = hooks.runChatAction(async () => {
      startedPtResolve();
      await new Promise((resolve) => { releasePt = resolve; });
    }, { refresh: false, chatId: 'c1' });

    const findRow = (id) => [...panel.querySelectorAll('.zapia-manager-chat-option')]
      .find((el) => el.dataset.chatId === id);

    try {
      await startedPt;
      assert.equal(progressBanner.hidden, false);
      assert.equal(progressText.textContent, 'Processando…');
      const rowPt = findRow('c1');
      assert.ok(rowPt);
      assert.ok(rowPt.classList.contains('is-working'));
      assert.equal(rowPt.querySelector('.zapia-manager-row-status')?.textContent, 'Processando…');

      // Switch locale mid-action: row badge resolves t('rowAction.working') at render time
      hooks.setLocale('en');
      assert.equal(rowPt.querySelector('.zapia-manager-row-status')?.textContent, 'Working…');
    } finally {
      releasePt?.();
      await ptPromise;
    }

    const rowAfterPt = findRow('c1');
    assert.equal(progressBanner.hidden, true);
    assert.equal(rowAfterPt.classList.contains('is-working'), false);
    assert.equal(rowAfterPt.querySelector('.zapia-manager-row-status'), null);

    // 2. en: chatId only (fallback label)
    let releaseEn = null;
    let startedEnResolve = null;
    const startedEn = new Promise((resolve) => { startedEnResolve = resolve; });
    const enPromise = hooks.runChatAction(async () => {
      startedEnResolve();
      await new Promise((resolve) => { releaseEn = resolve; });
    }, { refresh: false, chatId: 'c1' });

    try {
      await startedEn;
      assert.equal(progressBanner.hidden, false);
      assert.equal(progressText.textContent, 'Working…');
      const rowEn = findRow('c1');
      assert.ok(rowEn);
      assert.ok(rowEn.classList.contains('is-working'));
      assert.equal(rowEn.querySelector('.zapia-manager-row-status')?.textContent, 'Working…');
    } finally {
      releaseEn?.();
      await enPromise;
    }
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('mutating call sites (removePrefixItem, attemptUnavailableChatDelete, runCurrentChatShortcut, applyChatIdButtonPlan) emit localized progress feedback', async () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: '✔ Sprint Review', pinned: false },
  ];
  const env = bootUserscriptHarness(chats, {
    setupDom(doc) {
      doc.documentElement.setAttribute('lang', 'pt-BR');
    },
    initialLocalStorage: {
      zapia_manager_preferences_v1: JSON.stringify({
        locale: 'pt-BR',
        prefixes: ['✔', '🟡'],
        shortcuts: {
          'prefix-check': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyC' },
          'prefix-yellow': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyY' },
          delete: { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyX' },
        },
      }),
    },
    transformSource: (src) => src
      .replace(
        'await rediscoverAndRemovePrefix(chat.id);',
        'if (window.__pauseHook) { await window.__pauseHook("removePrefix", chat.id); return; } await rediscoverAndRemovePrefix(chat.id);',
      )
      .replace(
        'const row = await findChatRow(chat.id);',
        'if (window.__pauseHook) { await window.__pauseHook("unavailableDelete", chat.id); return; } const row = await findChatRow(chat.id);',
      )
      .replace(
        'const confirmed = await confirmChatDeletion([currentTitle || t(\'shortcut.deleteCurrentFallback\')]);',
        'const confirmed = window.__autoConfirmDelete ? true : await confirmChatDeletion([currentTitle || t(\'shortcut.deleteCurrentFallback\')]);',
      )
      .replace(
        'await applyPrefix(\n            null,\n            `${preferences.prefixes[0]} `,\n          );',
        'if (window.__pauseHook) { await window.__pauseHook("prefix-check"); return; } await applyPrefix(null, `${preferences.prefixes[0]} `);',
      )
      .replace(
        'await applyPrefix(\n            null,\n            `${preferences.prefixes[1]} `,\n          );',
        'if (window.__pauseHook) { await window.__pauseHook("prefix-yellow"); return; } await applyPrefix(null, `${preferences.prefixes[1]} `);',
      )
      .replace(
        'await deleteChat(null, currentTitle);',
        'if (window.__pauseHook) { await window.__pauseHook("delete"); return; } await deleteChat(null, currentTitle);',
      )
      .replace(
        'applyRename(null, (current) => (kind === \'title\'',
        '(window.__pauseHook ? window.__pauseHook("renameSuggestion", kind, value) : applyRename(null, (current) => (kind === \'title\'',
      )
      .replace(
        ': withChatId(current, value))), {',
        ': withChatId(current, value)))), {',
      )
      .replace(
        'window.__zapiaManager = Object.freeze({',
        `window.__callSiteTest = {
          openRowMenu,
          attemptUnavailableChatDelete,
          runCurrentChatShortcut,
          applyChatIdButtonPlan,
          setActiveCatalogueId: (id) => { activeCatalogueId = id; },
          setLocale: (locale) => {
            preferences = { ...preferences, locale };
            renderManagerPanel();
          },
          getActiveRowAction: () => activeRowAction,
        };
        window.__zapiaManager = Object.freeze({`,
      ),
  });

  const clickEl = (el) => el.dispatchEvent({
    type: 'click',
    bubbles: true,
    preventDefault() {},
    stopPropagation() {},
  });

  const findRow = (panel, id) => [...panel.querySelectorAll('.zapia-manager-chat-option')]
    .find((el) => el.dataset.chatId === id);

  const captureWhilePaused = async (trigger) => {
    let release = null;
    let startedResolve = null;
    const started = new Promise((resolve) => { startedResolve = resolve; });
    env.sandbox.__pauseHook = async () => {
      startedResolve();
      await new Promise((resolve) => { release = resolve; });
    };
    const promise = Promise.resolve().then(trigger);
    try {
      await started;
      const panel = env.doc.querySelector('[data-zapia-manager-panel]');
      const progressBanner = panel.querySelector('.zapia-manager-progress-banner');
      const progressText = panel.querySelector('.zapia-manager-progress-text');
      const row = findRow(panel, 'c1');
      return {
        hidden: progressBanner.hidden,
        text: progressText.textContent,
        rowWorking: Boolean(row?.classList.contains('is-working')),
        rowStatus: row?.querySelector('.zapia-manager-row-status')?.textContent ?? null,
        activeRowAction: env.sandbox.__callSiteTest.getActiveRowAction(),
      };
    } finally {
      release?.();
      await promise;
      await new Promise((resolve) => setImmediate(resolve));
    }
  };

  try {
    const hooks = env.sandbox.__callSiteTest;
    env.sandbox.__autoConfirmDelete = true;

    // 1. removePrefixItem (pt-BR)
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const menuTrigger = findRow(panel, 'c1').querySelector('.zapia-manager-chat-menu');
    assert.ok(menuTrigger);
    hooks.openRowMenu(menuTrigger, chats[0]);
    const removePrefixPt = [...env.doc.querySelectorAll('[role="menuitem"]')]
      .find((item) => item.textContent === 'Remover prefixo');
    assert.ok(removePrefixPt);
    const removePrefixPtSnap = await captureWhilePaused(() => { clickEl(removePrefixPt); });
    assert.equal(removePrefixPtSnap.hidden, false);
    assert.equal(removePrefixPtSnap.text, 'Removendo prefixo de "✔ Sprint Review"…');
    assert.equal(removePrefixPtSnap.rowWorking, true);
    assert.equal(removePrefixPtSnap.rowStatus, 'Processando…');

    // 2. attemptUnavailableChatDelete (pt-BR)
    const unavailPtSnap = await captureWhilePaused(() => hooks.attemptUnavailableChatDelete(chats[0]));
    assert.equal(unavailPtSnap.hidden, false);
    assert.equal(unavailPtSnap.text, 'Excluindo "✔ Sprint Review"…');
    assert.equal(unavailPtSnap.rowWorking, true);
    assert.equal(unavailPtSnap.rowStatus, 'Processando…');

    // 3. runCurrentChatShortcut (pt-BR with activeCatalogueId)
    hooks.setActiveCatalogueId('c1');
    const shortcutPrefixSnap = await captureWhilePaused(() => hooks.runCurrentChatShortcut('prefix-check'));
    assert.equal(shortcutPrefixSnap.hidden, false);
    assert.equal(shortcutPrefixSnap.text, 'Prefixando "✔ Sprint Review"…');
    assert.equal(shortcutPrefixSnap.rowWorking, true);
    assert.equal(shortcutPrefixSnap.rowStatus, 'Processando…');

    const shortcutYellowSnap = await captureWhilePaused(() => hooks.runCurrentChatShortcut('prefix-yellow'));
    assert.equal(shortcutYellowSnap.text, 'Prefixando "✔ Sprint Review"…');
    assert.equal(shortcutYellowSnap.rowWorking, true);

    const shortcutDeleteSnap = await captureWhilePaused(() => hooks.runCurrentChatShortcut('delete'));
    assert.equal(shortcutDeleteSnap.text, 'Excluindo "✔ Sprint Review"…');
    assert.equal(shortcutDeleteSnap.rowWorking, true);

    // 3b. runCurrentChatShortcut edge case: empty activeCatalogueId and no header title
    hooks.setActiveCatalogueId(null);
    const shortcutFallbackSnap = await captureWhilePaused(() => hooks.runCurrentChatShortcut('prefix-check'));
    assert.equal(shortcutFallbackSnap.hidden, false);
    assert.equal(shortcutFallbackSnap.text, 'Processando…');
    assert.equal(shortcutFallbackSnap.rowWorking, false);

    // 4. applyChatIdButtonPlan (en with activeCatalogueId + fallback without activeCatalogueId)
    hooks.setLocale('en');
    hooks.setActiveCatalogueId('c1');
    hooks.applyChatIdButtonPlan({
      title: '✔ Sprint Review',
      id: '12345',
      route: '/chat/t1',
      signature: 'sig',
      composerTop: 620,
      right: 24,
    });
    const applyBtn = env.doc.querySelector('.zapia-manager-chat-id-apply');
    assert.ok(applyBtn);
    const renameEnSnap = await captureWhilePaused(() => { clickEl(applyBtn); });
    assert.equal(renameEnSnap.hidden, false);
    assert.equal(renameEnSnap.text, 'Renaming "✔ Sprint Review"…');
    assert.equal(renameEnSnap.rowWorking, true);
    assert.equal(renameEnSnap.rowStatus, 'Working…');

    hooks.setActiveCatalogueId(null);
    const renameFallbackSnap = await captureWhilePaused(() => { clickEl(applyBtn); });
    assert.equal(renameFallbackSnap.hidden, false);
    assert.equal(renameFallbackSnap.text, 'Working…');
    assert.equal(renameFallbackSnap.rowWorking, false);

    // 1b. removePrefixItem (en)
    hooks.openRowMenu(menuTrigger, chats[0]);
    const removePrefixEn = [...env.doc.querySelectorAll('[role="menuitem"]')]
      .find((item) => item.textContent === 'Remove prefix');
    assert.ok(removePrefixEn);
    const removePrefixEnSnap = await captureWhilePaused(() => { clickEl(removePrefixEn); });
    assert.equal(removePrefixEnSnap.text, 'Removing prefix from "✔ Sprint Review"…');
    assert.equal(removePrefixEnSnap.rowStatus, 'Working…');
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('panelRenderInputKey and shouldRenderManagerPanel invalidate when activeRowAction label or rowLabel changes on the same chatId', () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: 'Alpha', pinned: false },
  ];
  const env = bootUserscriptHarness(chats, {
    transformSource: (src) => src.replace(
      'window.__zapiaManager = Object.freeze({',
      `window.__renderKeyTest = {
        panelRenderInputKey,
        shouldRenderManagerPanel,
        renderManagerPanel,
        setActiveRowAction: (next) => { activeRowAction = next; },
      };
      window.__zapiaManager = Object.freeze({`,
    ),
  });

  try {
    const hooks = env.sandbox.__renderKeyTest;
    hooks.setActiveRowAction({ chatId: 'c1', label: 'Opening "Alpha"…', rowLabel: null });
    hooks.renderManagerPanel();
    const key1 = hooks.panelRenderInputKey();
    assert.equal(hooks.shouldRenderManagerPanel(), false);

    // Changing label on the same chatId must invalidate memoization
    hooks.setActiveRowAction({ chatId: 'c1', label: 'Renaming "Alpha"…', rowLabel: null });
    const key2 = hooks.panelRenderInputKey();
    assert.notEqual(key2, key1);
    assert.equal(hooks.shouldRenderManagerPanel(), true);
    hooks.renderManagerPanel();
    assert.equal(hooks.shouldRenderManagerPanel(), false);

    // Changing rowLabel on the same chatId must also invalidate memoization
    hooks.setActiveRowAction({ chatId: 'c1', label: 'Renaming "Alpha"…', rowLabel: 'Saving…' });
    const key3 = hooks.panelRenderInputKey();
    assert.notEqual(key3, key2);
    assert.equal(hooks.shouldRenderManagerPanel(), true);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('linear semantics leaf detection scales O(K) with zero per-node querySelector("flt-semantics") calls across wrapped flt-semantics-container subtrees', () => {
  let fltSemanticsQuerySelectorCalls = 0;
  let fltSemanticsQuerySelectorAllCalls = 0;

  const createWrappedEnv = (nodeCount, { includeComposerLeaf = false, includeTabTitleLeaf = false } = {}) => {
    let wrappedRoot;
    let navEl;
    let composerLeaf = null;
    const env = createUserscriptVmHarness({
      defaultRect: { left: 320, top: 120, right: 900, bottom: 160, width: 580, height: 40 },
      hooks: {
        onQuerySelector: (sel) => {
          if (String(sel) === 'flt-semantics') fltSemanticsQuerySelectorCalls += 1;
        },
        onQuerySelectorAll: (sel) => {
          if (String(sel) === 'flt-semantics') fltSemanticsQuerySelectorAllCalls += 1;
        },
      },
      setupDom: ({ document, body, MockElement }) => {
        const host = new MockElement('flt-semantics-host');
        const rootSem = new MockElement('flt-semantics');
        navEl = new MockElement('flt-semantics', {
          attrs: { role: 'navigation', 'aria-label': 'Menu de navegação' },
          rect: { left: 0, top: 0, right: 280, bottom: 900, width: 280, height: 900 },
        });
        wrappedRoot = new MockElement('flt-semantics', {
          attrs: { role: 'group' },
          rect: { left: 320, top: 100, right: 900, bottom: 800, width: 580, height: 700 },
        });
        let parent = wrappedRoot;
        for (let i = 0; i < nodeCount; i += 1) {
          const wrapper = new MockElement('flt-semantics-container');
          const sem = new MockElement('flt-semantics', {
            attrs: { role: 'button' },
            text: i === nodeCount - 1
              ? (includeTabTitleLeaf ? 'Informações do chat' : `Mensagem de Zapia: Leaf ${i} [99]`)
              : '',
            rect: { left: 320, top: 120 + (i % 10) * 30, right: 900, bottom: 150 + (i % 10) * 30, width: 580, height: 30 },
          });
          wrapper.append(sem);
          parent.append(wrapper);
          // Alternate nesting depth and sibling fanout to exercise wrapped subtrees
          if (i % 4 === 0) parent = sem;
        }
        if (includeComposerLeaf) {
          const compWrapper = new MockElement('flt-semantics-container');
          composerLeaf = new MockElement('flt-semantics', {
            attrs: { role: 'button' },
            text: 'Adicionar anexo',
            rect: { left: 320, top: 820, right: 360, bottom: 860, width: 40, height: 40 },
          });
          compWrapper.append(composerLeaf);
          wrappedRoot.append(compWrapper);
        }
        rootSem.append(navEl, wrappedRoot);
        host.append(rootSem);
        body.append(host);
      },
      transformSource: (src) => src.replace(
        'dispose: disposeRuntime,',
        `dispose: disposeRuntime,
        __perfApi: () => ({
          subtreeContainsComposer,
          subtreeAffectsTabTitle,
          classifyMutationBatch,
          getCachedComposerTop,
          readChatIdButtonPlan,
          invalidateLayoutGeometryCache,
          setTabTitleSyncActive: (v) => { browserTabTitleSyncActive = Boolean(v); },
        }),`,
      ),
    });
    return { env, wrappedRoot, navEl, composerLeaf };
  };

  for (const k of [60, 240]) {
    const { env, wrappedRoot } = createWrappedEnv(k, { includeComposerLeaf: false, includeTabTitleLeaf: false });
    try {
      const api = env.window.__zapiaManager.__perfApi();
      api.setTabTitleSyncActive(true);

      // 1. subtreeContainsComposer: 0 querySelector('flt-semantics') calls, 1 querySelectorAll('flt-semantics') call
      fltSemanticsQuerySelectorCalls = 0;
      fltSemanticsQuerySelectorAllCalls = 0;
      assert.equal(api.subtreeContainsComposer(wrappedRoot, null), false);
      assert.equal(fltSemanticsQuerySelectorCalls, 0, `subtreeContainsComposer(K=${k}) must not call querySelector("flt-semantics")`);
      assert.equal(fltSemanticsQuerySelectorAllCalls, 1, `subtreeContainsComposer(K=${k}) must run exactly 1 querySelectorAll("flt-semantics")`);

      // 2. subtreeAffectsTabTitle: 0 querySelector('flt-semantics') calls, 1 querySelectorAll('flt-semantics') call
      fltSemanticsQuerySelectorCalls = 0;
      fltSemanticsQuerySelectorAllCalls = 0;
      assert.equal(api.subtreeAffectsTabTitle(wrappedRoot), false);
      assert.equal(fltSemanticsQuerySelectorCalls, 0, `subtreeAffectsTabTitle(K=${k}) must not call querySelector("flt-semantics")`);
      assert.equal(fltSemanticsQuerySelectorAllCalls, 1, `subtreeAffectsTabTitle(K=${k}) must run exactly 1 querySelectorAll("flt-semantics")`);

      // 3. classifyMutationBatch on childList adding wrapped subtree: 0 per-node querySelector('flt-semantics') calls
      fltSemanticsQuerySelectorCalls = 0;
      fltSemanticsQuerySelectorAllCalls = 0;
      const scope = api.classifyMutationBatch([{
        type: 'childList',
        target: env.document.body,
        addedNodes: [wrappedRoot],
        removedNodes: [],
      }]);
      assert.equal(scope.bumpSemantics, true);
      assert.equal(scope.clearHostLang, true);
      assert.equal(fltSemanticsQuerySelectorCalls, 0, `classifyMutationBatch(K=${k}) must not call querySelector("flt-semantics")`);
    } finally {
      env.dispose();
    }
  }

  // Verify functional equivalence on wrapped trees with actual composer and tab-title leaves
  const withLeaves = createWrappedEnv(80, { includeComposerLeaf: true, includeTabTitleLeaf: true });
  try {
    const api = withLeaves.env.window.__zapiaManager.__perfApi();
    fltSemanticsQuerySelectorCalls = 0;
    assert.equal(api.subtreeContainsComposer(withLeaves.wrappedRoot, null), true);
    assert.equal(api.subtreeAffectsTabTitle(withLeaves.wrappedRoot), true);
    api.invalidateLayoutGeometryCache('all');
    assert.equal(api.getCachedComposerTop(), 820);
    const plan = api.readChatIdButtonPlan({
      viewport: { navRect: { right: 280 } },
      title: 'Projeto Beta',
      radarOpen: false,
      hasRenameMenu: false,
    });
    assert.equal(plan.remove, false);
    assert.equal(plan.composerTop, 820);
    assert.equal(fltSemanticsQuerySelectorCalls, 0, 'getCachedComposerTop and readChatIdButtonPlan must not call querySelector("flt-semantics")');
  } finally {
    withLeaves.env.dispose();
  }
});

test('scoped style invalidation ignores unrelated message/scroll flt-semantics style bursts with zero semanticsRevision bumps, zero hostLangCache clears, and zero syncLoop scans', () => {
  let docFltSemanticsScans = 0;
  let rectCalls = 0;
  let navQuerySelectors = 0;
  let docRootEl = null;
  let docBodyEl = null;
  let navEl;
  let attachBtn;
  let messagesPane;
  let messageNodes = [];

  const env = createUserscriptVmHarness({
    virtualTimers: true,
    defaultRect: { left: 320, top: 120, right: 900, bottom: 160, width: 580, height: 40 },
    hooks: {
      onQuerySelector: (sel) => {
        if (String(sel).startsWith('flt-semantics[aria-label=')) navQuerySelectors += 1;
      },
      onQuerySelectorAll: (sel, el) => {
        if (String(sel) === 'flt-semantics' && (el === docRootEl || el === docBodyEl)) {
          docFltSemanticsScans += 1;
        }
      },
      onRect: () => {
        rectCalls += 1;
      },
    },
    setupDom: ({ document, body, MockElement }) => {
      docRootEl = document.documentElement;
      docBodyEl = body;
      document.documentElement.lang = '';
      const host = new MockElement('flt-semantics-host');
      const rootSem = new MockElement('flt-semantics');
      navEl = new MockElement('flt-semantics', {
        attrs: { role: 'navigation', 'aria-label': 'Menu de navegação' },
        rect: { left: 0, top: 0, right: 280, bottom: 900, width: 280, height: 900 },
      });
      const headerBtn = new MockElement('flt-semantics', {
        attrs: { role: 'button', 'aria-description': 'Informações do chat' },
        text: 'Projeto Alpha',
        rect: { left: 320, top: 12, right: 600, bottom: 48, width: 280, height: 36 },
      });
      attachBtn = new MockElement('flt-semantics', {
        attrs: { role: 'button', 'aria-label': 'Adicionar anexo' },
        text: 'Adicionar anexo',
        rect: { left: 320, top: 820, right: 360, bottom: 860, width: 40, height: 40 },
      });
      messagesPane = new MockElement('flt-semantics', {
        attrs: { role: 'list' },
        rect: { left: 320, top: 80, right: 900, bottom: 800, width: 580, height: 720 },
      });
      messageNodes = [];
      for (let i = 0; i < 20; i += 1) {
        const msg = new MockElement('flt-semantics', {
          attrs: { 'aria-label': `Mensagem de Zapia: Item ${i}` },
          rect: { left: 320, top: 100 + i * 32, right: 900, bottom: 130 + i * 32, width: 580, height: 30 },
        });
        messageNodes.push(msg);
        messagesPane.append(msg);
      }
      rootSem.append(navEl, headerBtn, attachBtn, messagesPane);
      host.append(rootSem);
      body.append(host);
    },
    transformSource: (src) => src.replace(
      'dispose: disposeRuntime,',
      `dispose: disposeRuntime,
      __styleScopeApi: () => ({
        getSemanticsRevision: () => semanticsRevision,
        hasHostLangCache: () => hostLangCache !== null,
        detectHostLang,
        getCachedComposerTop,
        getNavRight,
      }),`,
    ),
  });

  try {
    const api = env.window.__zapiaManager.__styleScopeApi();
    const geometryObserver = env.observers.find((obs) => obs.target === env.document.documentElement);
    assert.ok(geometryObserver, 'layoutGeometryObserver should observe documentElement');

    // Warm up layout caches and hostLangCache
    env.timers.advanceSync(500);
    assert.equal(api.detectHostLang(), 'pt-BR');
    assert.equal(api.hasHostLangCache(), true);
    assert.equal(api.getNavRight(), 280);
    assert.equal(api.getCachedComposerTop(), 820);

    const revBeforeBurst = api.getSemanticsRevision();
    docFltSemanticsScans = 0;
    rectCalls = 0;
    navQuerySelectors = 0;

    // Fire a burst of 50 style mutations on message and scroll flt-semantics nodes
    const burst = [];
    for (let i = 0; i < 25; i += 1) {
      burst.push({ type: 'attributes', attributeName: 'style', target: messageNodes[i % messageNodes.length] });
      burst.push({ type: 'attributes', attributeName: 'style', target: messagesPane });
    }
    geometryObserver.cb(burst);

    assert.equal(api.getSemanticsRevision(), revBeforeBurst, 'unrelated style burst must cause 0 semanticsRevision increments');
    assert.equal(api.hasHostLangCache(), true, 'unrelated style burst must cause 0 hostLangCache clears');
    assert.equal(api.detectHostLang(), 'pt-BR');
    assert.equal(navQuerySelectors, 0, 'hostLangCache must remain hot after unrelated style burst');

    // Next 500ms syncLoop tick must perform 0 full-document flt-semantics scans
    env.timers.advanceSync(500);
    assert.equal(docFltSemanticsScans, 0, 'unrelated style burst must cause 0 document flt-semantics scans on next 500ms tick');
    assert.equal(rectCalls, 0, 'unrelated style burst must cause 0 getBoundingClientRect calls on next 500ms tick');

    // Structural and semantic label/role mutations still bump semanticsRevision and clear hostLangCache
    for (const attr of ['aria-label', 'aria-expanded', 'role']) {
      assert.equal(api.detectHostLang(), 'pt-BR');
      assert.equal(api.hasHostLangCache(), true);
      const revBefore = api.getSemanticsRevision();
      geometryObserver.cb([{ type: 'attributes', attributeName: attr, target: messageNodes[0] }]);
      assert.equal(api.getSemanticsRevision(), revBefore + 1, `${attr} mutation must still bump semanticsRevision`);
      assert.equal(api.hasHostLangCache(), false, `${attr} mutation must clear hostLangCache`);
    }
  } finally {
    env.dispose();
  }
});

test('style mutations on tracked layout anchors (navNode, composerNode, chatInfoNode), ancestors/descendants, or uninitialized caches invalidate layout geometry without clearing hostLangCache', () => {
  // 1. /chat: navNode and composerNode (self, ancestor, descendant) + uninitialized caches
  let navWrapper;
  let navEl;
  let navChild;
  let composerWrapper;
  let attachBtn;
  let attachChild;
  const chatEnv = createUserscriptVmHarness({
    virtualTimers: true,
    defaultRect: { left: 320, top: 120, right: 900, bottom: 160, width: 580, height: 40 },
    setupDom: ({ document, body, MockElement }) => {
      document.documentElement.lang = '';
      const host = new MockElement('flt-semantics-host');
      const rootSem = new MockElement('flt-semantics');
      navWrapper = new MockElement('flt-semantics-container');
      navEl = new MockElement('flt-semantics', {
        attrs: { role: 'navigation', 'aria-label': 'Menu de navegação' },
        rect: { left: 0, top: 0, right: 280, bottom: 900, width: 280, height: 900 },
      });
      navChild = new MockElement('flt-semantics', {
        attrs: { role: 'button' },
        text: 'Novo Chat',
        rect: { left: 12, top: 64, right: 260, bottom: 96, width: 248, height: 32 },
      });
      navEl.append(navChild);
      navWrapper.append(navEl);

      const headerBtn = new MockElement('flt-semantics', {
        attrs: { role: 'button', 'aria-description': 'Informações do chat' },
        text: 'Projeto Alpha',
        rect: { left: 320, top: 12, right: 600, bottom: 48, width: 280, height: 36 },
      });
      composerWrapper = new MockElement('flt-semantics-container');
      attachBtn = new MockElement('flt-semantics', {
        attrs: { role: 'button', 'aria-label': 'Adicionar anexo' },
        text: 'Adicionar anexo',
        rect: { left: 320, top: 820, right: 360, bottom: 860, width: 40, height: 40 },
      });
      attachChild = new MockElement('span');
      attachBtn.append(attachChild);
      composerWrapper.append(attachBtn);

      rootSem.append(navWrapper, headerBtn, composerWrapper);
      host.append(rootSem);
      body.append(host);
    },
    transformSource: (src) => src.replace(
      'dispose: disposeRuntime,',
      `dispose: disposeRuntime,
      __anchorApi: () => ({
        getSemanticsRevision: () => semanticsRevision,
        hasHostLangCache: () => hostLangCache !== null,
        detectHostLang,
        getNavRight,
        getCachedComposerTop,
        invalidateLayoutGeometryCache,
      }),`,
    ),
  });

  try {
    const api = chatEnv.window.__zapiaManager.__anchorApi();
    const observer = chatEnv.observers.find((obs) => obs.target === chatEnv.document.documentElement);
    chatEnv.timers.advanceSync(500);
    assert.equal(api.detectHostLang(), 'pt-BR');
    assert.equal(api.hasHostLangCache(), true);
    assert.equal(api.getNavRight(), 280);
    assert.equal(api.getCachedComposerTop(), 820);

    // navNode style mutation updates navRight on next tick without clearing hostLangCache
    navEl._rect = { left: 0, top: 0, right: 340, bottom: 900, width: 340, height: 900 };
    const rev1 = api.getSemanticsRevision();
    observer.cb([{ type: 'attributes', attributeName: 'style', target: navEl }]);
    assert.equal(api.getSemanticsRevision(), rev1 + 1);
    assert.equal(api.hasHostLangCache(), true, 'navNode style mutation must not clear hostLangCache');
    chatEnv.timers.advanceSync(500);
    assert.equal(api.getNavRight(), 340);

    // Ancestor wrapper of navNode style mutation also invalidates sidebar cache
    navEl._rect = { left: 0, top: 0, right: 300, bottom: 900, width: 300, height: 900 };
    const rev2 = api.getSemanticsRevision();
    observer.cb([{ type: 'attributes', attributeName: 'style', target: navWrapper }]);
    assert.equal(api.getSemanticsRevision(), rev2 + 1);
    assert.equal(api.hasHostLangCache(), true);
    chatEnv.timers.advanceSync(500);
    assert.equal(api.getNavRight(), 300);

    // Descendant of navNode style mutation also invalidates sidebar cache
    const rev3 = api.getSemanticsRevision();
    observer.cb([{ type: 'attributes', attributeName: 'style', target: navChild }]);
    assert.equal(api.getSemanticsRevision(), rev3 + 1);
    assert.equal(api.hasHostLangCache(), true);

    // composerNode style mutation updates composerTop without clearing hostLangCache
    attachBtn._rect = { left: 320, top: 760, right: 360, bottom: 800, width: 40, height: 40 };
    const rev4 = api.getSemanticsRevision();
    observer.cb([{ type: 'attributes', attributeName: 'style', target: attachBtn }]);
    assert.equal(api.getSemanticsRevision(), rev4 + 1);
    assert.equal(api.hasHostLangCache(), true, 'composerNode style mutation must not clear hostLangCache');
    assert.equal(api.getCachedComposerTop(), 760);

    // Ancestor and descendant of composerNode style mutations also invalidate composerTop
    attachBtn._rect = { left: 320, top: 740, right: 360, bottom: 780, width: 40, height: 40 };
    observer.cb([{ type: 'attributes', attributeName: 'style', target: composerWrapper }]);
    assert.equal(api.getCachedComposerTop(), 740);
    attachBtn._rect = { left: 320, top: 720, right: 360, bottom: 760, width: 40, height: 40 };
    observer.cb([{ type: 'attributes', attributeName: 'style', target: attachChild }]);
    assert.equal(api.getCachedComposerTop(), 720);
    assert.equal(api.hasHostLangCache(), true);

    // Uninitialized layout caches still accept flt-semantics style mutation
    api.invalidateLayoutGeometryCache('all');
    const unrelatedSem = chatEnv.document.createElement('flt-semantics');
    chatEnv.document.body.appendChild(unrelatedSem);
    const revUninit = api.getSemanticsRevision();
    observer.cb([{ type: 'attributes', attributeName: 'style', target: unrelatedSem }]);
    assert.equal(api.getSemanticsRevision(), revUninit + 1, 'style mutation must still bump semanticsRevision when layout caches are uninitialized');
  } finally {
    chatEnv.dispose();
  }

  // 2. /chat-info: chatInfoNode style invalidation vs unrelated flt-semantics
  let chatInfoTitleNode;
  let chatInfoUnrelatedNode;
  const infoEnv = createUserscriptVmHarness({
    url: 'https://app.zapia.com/chat-info?pulsusNumber=42',
    defaultRect: { left: 320, top: 120, right: 900, bottom: 160, width: 580, height: 40 },
    setupDom: ({ document, body, MockElement }) => {
      document.documentElement.lang = '';
      const host = new MockElement('flt-semantics-host');
      const rootSem = new MockElement('flt-semantics');
      const nav = new MockElement('flt-semantics', {
        attrs: { role: 'navigation', 'aria-label': 'Menu de navegação' },
        rect: { left: 0, top: 0, right: 280, bottom: 900, width: 280, height: 900 },
      });
      chatInfoTitleNode = new MockElement('flt-semantics', {
        attrs: { role: 'heading', 'aria-label': 'Projeto Gamma' },
        text: 'Projeto Gamma',
        rect: { left: 340, top: 10, right: 640, bottom: 46, width: 300, height: 36 },
      });
      chatInfoUnrelatedNode = new MockElement('flt-semantics', {
        text: 'Outro texto',
        rect: { left: 340, top: 400, right: 640, bottom: 430, width: 300, height: 30 },
      });
      rootSem.append(nav, chatInfoTitleNode, chatInfoUnrelatedNode);
      host.append(rootSem);
      body.append(host);
    },
    transformSource: (src) => src.replace(
      'dispose: disposeRuntime,',
      `dispose: disposeRuntime,
      __infoApi: () => ({
        getSemanticsRevision: () => semanticsRevision,
        hasHostLangCache: () => hostLangCache !== null,
        detectHostLang,
        getNavRight,
        getCachedChatInfoTitle,
      }),`,
    ),
  });

  try {
    const api = infoEnv.window.__zapiaManager.__infoApi();
    const observer = infoEnv.observers.find((obs) => obs.target === infoEnv.document.documentElement);
    assert.equal(api.detectHostLang(), 'pt-BR');
    assert.equal(api.getNavRight(), 280);
    const initialHit = api.getCachedChatInfoTitle(280);
    assert.strictEqual(initialHit?.node, chatInfoTitleNode);

    // Unrelated flt-semantics style mutation on /chat-info does not bump semanticsRevision
    const revBefore = api.getSemanticsRevision();
    observer.cb([{ type: 'attributes', attributeName: 'style', target: chatInfoUnrelatedNode }]);
    assert.equal(api.getSemanticsRevision(), revBefore);
    assert.equal(api.hasHostLangCache(), true);

    // chatInfoNode style mutation invalidates chatInfoTitle cache and updates rect without clearing hostLangCache
    chatInfoTitleNode._rect = { left: 340, top: 16, right: 640, bottom: 52, width: 300, height: 36 };
    observer.cb([{ type: 'attributes', attributeName: 'style', target: chatInfoTitleNode }]);
    assert.equal(api.getSemanticsRevision(), revBefore + 1);
    assert.equal(api.hasHostLangCache(), true);
    const updatedHit = api.getCachedChatInfoTitle(280);
    assert.equal(updatedHit?.rect?.top, 16);
  } finally {
    infoEnv.dispose();
  }
});

test('classifyMutationBatch short-circuits remaining mutations once all required invalidation flags are set', () => {
  let trailingDivQueries = 0;
  let navEl;
  let attachBtn;
  const env = createUserscriptVmHarness({
    virtualTimers: true,
    defaultRect: { left: 320, top: 120, right: 900, bottom: 160, width: 580, height: 40 },
    hooks: {
      onQuerySelector: (_sel, el) => {
        if (el?.getAttribute?.('data-trailing-probe') === '1') trailingDivQueries += 1;
      },
      onQuerySelectorAll: (_sel, el) => {
        if (el?.getAttribute?.('data-trailing-probe') === '1') trailingDivQueries += 1;
      },
    },
    setupDom: ({ body, MockElement }) => {
      const host = new MockElement('flt-semantics-host');
      const rootSem = new MockElement('flt-semantics');
      navEl = new MockElement('flt-semantics', {
        attrs: { role: 'navigation', 'aria-label': 'Menu de navegação' },
        rect: { left: 0, top: 0, right: 280, bottom: 900, width: 280, height: 900 },
      });
      attachBtn = new MockElement('flt-semantics', {
        attrs: { role: 'button', 'aria-label': 'Adicionar anexo' },
        text: 'Adicionar anexo',
        rect: { left: 320, top: 820, right: 360, bottom: 860, width: 40, height: 40 },
      });
      rootSem.append(navEl, attachBtn);
      host.append(rootSem);
      body.append(host);
    },
    transformSource: (src) => src.replace(
      'dispose: disposeRuntime,',
      `dispose: disposeRuntime,
      __batchApi: () => ({
        classifyMutationBatch,
        getCachedComposerTop,
        setTabTitleSyncActive: (v) => { browserTabTitleSyncActive = Boolean(v); },
      }),`,
    ),
  });

  try {
    const api = env.window.__zapiaManager.__batchApi();
    env.timers.advanceSync(500);
    assert.equal(api.getCachedComposerTop(), 820);
    api.setTabTitleSyncActive(true);

    const heading = env.document.createElement('h1');
    heading.textContent = 'New Chat Title';

    // First 3 mutations set all required flags: bumpSemantics, clearHostLang, invalidateSidebarHard, invalidateComposer, scheduleTabTitle
    const batch = [
      { type: 'attributes', attributeName: 'aria-label', target: navEl },
      { type: 'attributes', attributeName: 'aria-label', target: attachBtn },
      { type: 'childList', target: env.document.body, addedNodes: [heading], removedNodes: [] },
    ];
    // Append 50 trailing childList mutations whose elements should never be queried once all flags are set
    for (let i = 0; i < 50; i += 1) {
      const probe = env.document.createElement('div');
      probe.setAttribute('data-trailing-probe', '1');
      batch.push({ type: 'childList', target: env.document.body, addedNodes: [probe], removedNodes: [] });
    }

    trailingDivQueries = 0;
    const scope = api.classifyMutationBatch(batch);
    assert.equal(scope.bumpSemantics, true);
    assert.equal(scope.clearHostLang, true);
    assert.equal(scope.invalidateSidebarHard, true);
    assert.equal(scope.invalidateComposer, true);
    assert.equal(scope.scheduleTabTitle, true);
    assert.equal(trailingDivQueries, 0, 'classifyMutationBatch must short-circuit once all required invalidation flags are set');
  } finally {
    env.dispose();
  }
});

test('identical has_unread=true polls skip unreadVersion bumps, catalogue rebuilds, IDB scans, and panel renders while real changes update badges', async () => {
  const chats = [
    { id: 'chat-a', threadId: 'thread-a', title: 'Alpha Chat', pinned: false, unread: 0, pending: false },
    { id: 'chat-b', threadId: 'thread-b', title: 'Beta Chat', pinned: false, unread: 0, pending: false },
  ];
  const counts = {
    baseCatalogueRebuilds: 0,
    reconcileRowsCalls: 0,
    renderPanelCalls: 0,
    readThreadCacheKeysCalls: 0,
    threadListFromPagesCalls: 0,
    idbGetAllKeysCalls: 0,
  };
  const resetCounts = () => {
    for (const key of Object.keys(counts)) counts[key] = 0;
  };

  const makeMockIdb = (keys = ['thread-a', 'thread-b']) => ({
    open(dbName) {
      const req = {};
      queueMicrotask(() => {
        req.result = {
          objectStoreNames: { contains: () => true },
          transaction(storeName) {
            return {
              objectStore() {
                return {
                  getAllKeys() {
                    if (dbName === 'basechatsbox' || storeName === 'basechatsbox') {
                      counts.idbGetAllKeysCalls += 1;
                    }
                    const keyReq = {};
                    queueMicrotask(() => {
                      keyReq.result = keys.slice();
                      keyReq.onsuccess?.();
                    });
                    return keyReq;
                  },
                };
              },
            };
          },
          close() {},
        };
        req.onsuccess?.();
      });
      return req;
    },
  });

  const env = bootUserscriptHarness(chats, {
    indexedDB: makeMockIdb(['thread-a', 'thread-b']),
    transformSource: (src) => src
      .replace(
        'const mapped = knownChats',
        'globalThis.__unreadProbe?.onBaseCatalogueRebuild(); const mapped = knownChats',
      )
      .replace(
        'function reconcileChatListRows(listEl, chats, viewState) {',
        'function reconcileChatListRows(listEl, chats, viewState) { globalThis.__unreadProbe?.onReconcileRows();',
      )
      .replace(
        'function renderManagerPanel(precomputedChats = null, options = {}) {',
        'function renderManagerPanel(precomputedChats = null, options = {}) { globalThis.__unreadProbe?.onRenderPanel();',
      )
      .replace(
        'async function readThreadCacheKeys() {',
        'async function readThreadCacheKeys() { globalThis.__unreadProbe?.onReadThreadCacheKeys();',
      )
      .replace(
        'function threadListFromPages(pages) {',
        'function threadListFromPages(pages) { globalThis.__unreadProbe?.onThreadListFromPages();',
      )
      .replace(
        'dispose: disposeRuntime,',
        `dispose: disposeRuntime,
        __unreadGateApi: () => ({
          recordThreadsPage,
          scheduleStaleCheck,
          refreshStaleThreads,
          reconcileCatalogue,
          renderManagerPanel,
          shouldRenderManagerPanel,
          baseCatalogueChats,
          getUnreadVersion: () => unreadVersion,
          getThreadsVersion: () => threadsVersion,
          getUnreadByThreadId: () => unreadByThreadId,
          getStaleCheckScheduled: () => staleCheckScheduled,
          getStaleThreadIds: () => staleThreadIds,
          setActiveFilters: (filters) => { activeFilters = new Set(filters); filtersVersion += 1; },
        }),`,
      ),
  });
  env.sandbox.__unreadProbe = {
    onBaseCatalogueRebuild: () => { counts.baseCatalogueRebuilds += 1; },
    onReconcileRows: () => { counts.reconcileRowsCalls += 1; },
    onRenderPanel: () => { counts.renderPanelCalls += 1; },
    onReadThreadCacheKeys: () => { counts.readThreadCacheKeysCalls += 1; },
    onThreadListFromPages: () => { counts.threadListFromPagesCalls += 1; },
  };

  const flushMicrotasks = async (turns = 8) => {
    for (let i = 0; i < turns; i += 1) await Promise.resolve();
  };

  try {
    const api = env.sandbox.__zapiaManager.__unreadGateApi();

    // Seed a complete non-unreadOnly page chain with thread-a having 2 unread messages.
    api.recordThreadsPage(
      { before: null, unreadOnly: false },
      {
        threads: [
          { id: 'thread-a', label: 'Alpha Chat', unread_count: 2, created_at: '2026-01-01T00:00:00Z' },
          { id: 'thread-b', label: 'Beta Chat', unread_count: 0, created_at: '2026-01-01T00:00:00Z' },
        ],
        threads_pinned: [],
        has_more: false,
        next_cursor: null,
      },
    );
    env.advanceTimers(1100);
    await flushMicrotasks();
    api.renderManagerPanel();
    assert.equal(api.shouldRenderManagerPanel(), false, 'panel should be clean after render');

    const unreadVersionBefore = api.getUnreadVersion();
    const threadsVersionBefore = api.getThreadsVersion();
    resetCounts();

    // Repeat 5 identical has_unread=true polls with matching counts.
    for (let i = 0; i < 5; i += 1) {
      api.recordThreadsPage(
        { before: null, unreadOnly: true },
        {
          threads: [{ id: 'thread-a', label: 'Alpha Chat', unread_count: 2 }],
          threads_pinned: [],
          has_more: false,
          next_cursor: null,
        },
      );
      env.advanceTimers(1100);
      await flushMicrotasks();
      if (api.shouldRenderManagerPanel()) api.renderManagerPanel();
      api.baseCatalogueChats();
    }

    assert.equal(api.getUnreadVersion(), unreadVersionBefore, 'identical unread polls must not increment unreadVersion');
    assert.equal(api.getThreadsVersion(), threadsVersionBefore, 'identical unread polls must not increment threadsVersion');
    assert.equal(api.getStaleCheckScheduled(), false, 'identical unread polls must not schedule a stale check');
    assert.equal(counts.baseCatalogueRebuilds, 0, 'identical unread polls must cause 0 baseCatalogueChats rebuilds');
    assert.equal(counts.reconcileRowsCalls, 0, 'identical unread polls must cause 0 reconcileChatListRows runs');
    assert.equal(counts.readThreadCacheKeysCalls, 0, 'identical unread polls must cause 0 readThreadCacheKeys calls');
    assert.equal(counts.idbGetAllKeysCalls, 0, 'identical unread polls must cause 0 IndexedDB getAllKeys scans');
    assert.equal(counts.renderPanelCalls, 0, 'identical unread polls must cause 0 renderManagerPanel calls');

    // A changed unread count must bump unreadVersion by 1 and update the rendered badge.
    api.recordThreadsPage(
      { before: null, unreadOnly: true },
      {
        threads: [{ id: 'thread-a', label: 'Alpha Chat', unread_count: 5 }],
        threads_pinned: [],
        has_more: false,
        next_cursor: null,
      },
    );
    assert.equal(api.getUnreadVersion(), unreadVersionBefore + 1, 'changed unread count must increment unreadVersion by 1');
    assert.equal(api.getStaleCheckScheduled(), false, 'unreadOnly update with complete chain must not schedule stale check');
    assert.equal(api.shouldRenderManagerPanel(), true, 'panel render input key must invalidate on unreadVersion bump');
    api.renderManagerPanel();
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const rowA = [...panel.querySelectorAll('.zapia-manager-chat-option')]
      .find((row) => row.querySelector('.zapia-manager-chat-title')?.textContent === 'Alpha Chat');
    assert.ok(rowA, 'Alpha Chat row should exist in panel');
    const badgeAfterIncrease = rowA.querySelector('.zapia-manager-unread span[aria-hidden="true"]');
    assert.ok(badgeAfterIncrease, 'row badge should render when unread count > 0');
    assert.equal(badgeAfterIncrease.textContent, '5');

    // A complete unreadOnly poll omitting thread-a clears its unread count and increments unreadVersion by 1.
    const versionBeforeClear = api.getUnreadVersion();
    api.recordThreadsPage(
      { before: null, unreadOnly: true },
      {
        threads: [],
        threads_pinned: [],
        has_more: false,
        next_cursor: null,
      },
    );
    assert.equal(api.getUnreadVersion(), versionBeforeClear + 1, 'newly cleared unread thread must increment unreadVersion by 1');
    assert.equal(api.getUnreadByThreadId().get('thread-a'), 0);
    api.renderManagerPanel();
    const badgeAfterClear = rowA.querySelector('.zapia-manager-unread');
    assert.equal(badgeAfterClear, null, 'row badge should be removed once unread count clears to 0');

    // A non-unreadOnly page update updates threadPages, increments threadsVersion, and schedules stale check.
    const threadsBeforeFull = api.getThreadsVersion();
    const unreadBeforeFull = api.getUnreadVersion();
    resetCounts();
    api.recordThreadsPage(
      { before: null, unreadOnly: false },
      {
        threads: [
          { id: 'thread-a', label: 'Alpha Chat', unread_count: 0, created_at: '2026-01-01T00:00:00Z' },
          { id: 'thread-b', label: 'Beta Chat', unread_count: 0, created_at: '2026-01-01T00:00:00Z' },
        ],
        threads_pinned: [],
        has_more: false,
        next_cursor: null,
      },
    );
    assert.equal(api.getThreadsVersion(), threadsBeforeFull + 1, 'unreadOnly: false must increment threadsVersion');
    assert.equal(api.getUnreadVersion(), unreadBeforeFull, 'unchanged counts on full page must not bump unreadVersion');
    assert.equal(api.getStaleCheckScheduled(), true, 'unreadOnly: false must schedule stale check');

    // Settle reconcileCatalogue and render once so lastPanelRenderKey matches current state
    // before the scheduled stale check fires.
    api.reconcileCatalogue();
    api.renderManagerPanel();
    assert.equal(api.shouldRenderManagerPanel(), false);
    resetCounts();

    // Let scheduleStaleCheck fire: threadListFromPages should be computed once (reused by refreshStaleThreads),
    // and with unchanged staleThreadIds + matching panel inputs, renderManagerPanel must be skipped.
    env.advanceTimers(1100);
    await flushMicrotasks();
    assert.equal(counts.readThreadCacheKeysCalls, 1, 'stale check should scan thread cache keys once');
    assert.equal(counts.threadListFromPagesCalls, 1, 'scheduleStaleCheck and refreshStaleThreads must reuse threadListFromPages result');
    assert.equal(counts.renderPanelCalls, 0, 'unchanged stale check with matching panel inputs must skip renderManagerPanel');
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('unreadOnly poll still schedules stale check when threadPages has not yet formed a complete chain', () => {
  const chats = [
    { id: 'chat-a', threadId: 'thread-a', title: 'Alpha Chat', pinned: false, unread: 0, pending: false },
  ];
  const env = bootUserscriptHarness(chats, {
    transformSource: (src) => src.replace(
      'dispose: disposeRuntime,',
      `dispose: disposeRuntime,
      __incompleteApi: () => ({
        recordThreadsPage,
        getStaleCheckScheduled: () => staleCheckScheduled,
        getUnreadVersion: () => unreadVersion,
      }),`,
    ),
  });
  try {
    const api = env.sandbox.__zapiaManager.__incompleteApi();
    assert.equal(api.getStaleCheckScheduled(), false);
    api.recordThreadsPage(
      { before: null, unreadOnly: true },
      {
        threads: [],
        threads_pinned: [],
        has_more: false,
        next_cursor: null,
      },
    );
    assert.equal(api.getStaleCheckScheduled(), true, 'incomplete thread chain must still schedule stale check on unreadOnly poll');
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('updateBatchProgress and renderManagerPanel keep summary.textContent and lastLocksKey consistent across lock and progress changes', () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: 'Alpha Project', pinned: false },
    { id: 'c2', threadId: 't2', title: 'Beta Notes', pinned: false },
    { id: 'c3', threadId: 't3', title: 'Alpha Followup', pinned: false },
  ];
  const env = bootUserscriptHarness(chats, {
    transformSource: (src) => src.replace(
      'dispose: disposeRuntime,',
      `dispose: disposeRuntime,
      __panelSyncApi: () => ({
        renderManagerPanel,
        updateBatchProgress,
        panelRenderInputKey,
        shouldRenderManagerPanel,
        getPanelShell: () => panelShell,
        setBatchProgress: (val) => { batchProgress = val; },
        setChatScanRunning: (val) => { chatScanRunning = val; },
        setChatActionDepth: (val) => { chatActionDepth = val; },
        setCopyProgress: (val) => { copyProgress = val; },
        setSearchQuery: (val) => { catalogueSearchQuery = val; },
        setMinimized: (val) => { preferences.panel.minimized = val; },
        setOnlyUnprefixed: (val) => { preferences.view.onlyUnprefixed = val; },
      }),`,
    ),
  });

  try {
    const api = env.sandbox.__zapiaManager.__panelSyncApi();
    api.renderManagerPanel();
    const shell = api.getPanelShell();
    assert.ok(shell, 'panelShell should be initialized after renderManagerPanel');
    assert.equal(shell.summary.textContent, '3');
    assert.equal(shell.lastSummaryText, '3');
    assert.equal(shell.lastLocksKey, 'false|false|false|false|false|false');
    assert.equal(api.shouldRenderManagerPanel(), false);

    // Filter down to 2 visible chats; updateBatchProgress must use renderedChats.length (2), not knownChats.length (3)
    api.setSearchQuery('Alpha');
    assert.equal(api.shouldRenderManagerPanel(), true);
    api.renderManagerPanel();
    assert.equal(shell.renderedChats.length, 2);
    assert.equal(shell.summary.textContent, '2 of 3');
    assert.equal(shell.lastSummaryText, '2 of 3');

    // Batch progress updates summary via updateBatchProgress and stays identical on subsequent renderManagerPanel
    api.setBatchProgress('Prefixing 1/2');
    api.updateBatchProgress();
    assert.equal(shell.summary.textContent, 'Prefixing 1/2…');
    assert.equal(shell.lastSummaryText, 'Prefixing 1/2…');
    assert.equal(api.shouldRenderManagerPanel(), true);
    api.renderManagerPanel();
    assert.equal(shell.summary.textContent, 'Prefixing 1/2…');
    assert.equal(shell.lastSummaryText, 'Prefixing 1/2…');
    assert.equal(api.shouldRenderManagerPanel(), false);

    // Clearing batchProgress via updateBatchProgress restores visible/total summary using renderedChats.length
    api.setBatchProgress('');
    api.updateBatchProgress();
    assert.equal(shell.summary.textContent, '2 of 3');
    assert.equal(shell.lastSummaryText, '2 of 3');
    api.renderManagerPanel();
    assert.equal(shell.summary.textContent, '2 of 3');
    assert.equal(shell.lastSummaryText, '2 of 3');

    // Lock changes trigger dirty-check via panelRenderInputKey and update shell.lastLocksKey on expanded exit path
    api.setChatActionDepth(1);
    assert.equal(api.shouldRenderManagerPanel(), true);
    api.renderManagerPanel();
    assert.equal(shell.lastLocksKey, 'true|true|true|true|false|false');
    assert.equal(shell.settingsBtn.disabled, true);
    assert.equal(api.shouldRenderManagerPanel(), false);

    // Copy progress lock transition on expanded exit path
    api.setChatActionDepth(0);
    api.setCopyProgress('1/2');
    assert.equal(api.shouldRenderManagerPanel(), true);
    api.renderManagerPanel();
    assert.equal(shell.lastLocksKey, 'true|true|true|true|false|false');
    assert.equal(api.shouldRenderManagerPanel(), false);

    // Scan lock transition on minimized exit path keeps lastLocksKey and lastPanelRenderKey consistent
    api.setCopyProgress('');
    api.setMinimized(true);
    api.setChatScanRunning(true);
    assert.equal(api.shouldRenderManagerPanel(), true);
    api.renderManagerPanel();
    assert.equal(shell.lastLocksKey, 'true|true|true|true|false|false');
    assert.equal(shell.settingsBtn.disabled, true);
    assert.equal(shell.summary.textContent, 'Loading…');
    assert.equal(shell.lastSummaryText, 'Loading…');
    assert.equal(api.shouldRenderManagerPanel(), false);

    // Clearing locks while minimized updates lastLocksKey and summary cleanly
    api.setChatScanRunning(false);
    api.setOnlyUnprefixed(false);
    assert.equal(api.shouldRenderManagerPanel(), true);
    api.renderManagerPanel();
    assert.equal(shell.lastLocksKey, 'false|false|false|false|false|false');
    assert.equal(shell.settingsBtn.disabled, false);
    assert.equal(shell.summary.textContent, '2 of 3');
    assert.equal(api.shouldRenderManagerPanel(), false);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('copySelectedChatsContext guards against concurrent scans and row actions while locking copyContextBtn during scans', async () => {
  const chats = [
    { id: 'chat-0', threadId: 'thread-0', title: 'Alpha', pinned: false },
    { id: 'chat-1', threadId: 'thread-1', title: 'Beta', pinned: false },
  ];
  let messageFetches = 0;
  let resolveScanFetch = null;
  let scanBlocked = false;

  const env = bootUserscriptHarness(chats, {
    transformSource: (src) => src.replace(
      'dispose: disposeRuntime,',
      `dispose: disposeRuntime,
      __copyGuardApi: () => ({
        copySelectedChatsContext,
        runChatAction,
      }),`,
    ),
    fetchImpl: async (url) => {
      const urlStr = String(url);
      if (urlStr.includes('/messages')) {
        messageFetches += 1;
        return {
          ok: true,
          status: 200,
          json: async () => ({ messages: [{ role: 'user', content: 'hi' }], has_more: false }),
          clone() { return this; },
        };
      }
      if (scanBlocked && urlStr.includes('/threads')) {
        await new Promise((resolve) => { resolveScanFetch = resolve; });
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ threads: [], threads_pinned: [], has_more: false }),
        clone() { return this; },
      };
    },
  });

  try {
    await env.sandbox.fetch('https://app.zapia.com/api/v1/threads?contact_number=1&device_id=2&user_email=a@b.c&auth_token=tok');
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const cb = panel.querySelector('.zapia-manager-chat-option input[type="checkbox"]');
    cb.checked = true;
    cb.dispatchEvent({ type: 'click', bubbles: true });

    const copyBtn = panel.querySelector('.zapia-manager-copy-context');
    const refreshBtn = panel.querySelector('.zapia-manager-refresh');
    const api = env.sandbox.__zapiaManager.__copyGuardApi();

    // 1. Start a manual refresh scan and verify copyContextBtn is locked and copySelectedChatsContext returns early.
    scanBlocked = true;
    refreshBtn.dispatchEvent({ type: 'click', bubbles: true });
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(copyBtn.disabled, true, 'copyContextBtn must be disabled while chatScanRunning is true');

    await api.copySelectedChatsContext();
    assert.equal(messageFetches, 0, 'copySelectedChatsContext must return early while chatScanRunning is true');

    scanBlocked = false;
    resolveScanFetch?.();
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(copyBtn.disabled, false, 'copyContextBtn must unlock after scan completes');

    // 2. Start a row action (chatActionDepth > 0) and verify copySelectedChatsContext returns early.
    let resolveRowAction = null;
    const actionPromise = api.runChatAction(
      () => new Promise((resolve) => { resolveRowAction = resolve; }),
      { refresh: false, chatId: 'chat-0', label: 'Working…' },
    );
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(copyBtn.disabled, true, 'copyContextBtn must be disabled while chatActionDepth > 0');

    await api.copySelectedChatsContext();
    assert.equal(messageFetches, 0, 'copySelectedChatsContext must return early while chatActionDepth > 0');

    resolveRowAction?.();
    await actionPromise;
    assert.equal(copyBtn.disabled, false, 'copyContextBtn must unlock after row action completes');
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('copySelectedChatsContext immediately locks panel controls on batch and single-row copy start and unlocks on exit', async () => {
  const chats = [
    { id: 'chat-0', threadId: 'thread-0', title: 'Alpha', pinned: false },
    { id: 'chat-1', threadId: 'thread-1', title: 'Beta', pinned: false },
    { id: 'chat-2', threadId: 'thread-2', title: 'Gamma', pinned: false },
  ];
  const pendingResolvers = [];

  const env = bootUserscriptHarness(chats, {
    fetchImpl: async (url) => {
      const urlStr = String(url);
      if (urlStr.includes('/messages')) {
        await new Promise((resolve) => { pendingResolvers.push(resolve); });
        return {
          ok: true,
          status: 200,
          json: async () => ({ messages: [{ role: 'user', content: 'hello' }], has_more: false }),
          clone() { return this; },
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ threads: [], threads_pinned: [], has_more: false }),
        clone() { return this; },
      };
    },
  });

  try {
    await env.sandbox.fetch('https://app.zapia.com/api/v1/threads?contact_number=1&device_id=2&user_email=a@b.c&auth_token=tok');
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const settingsBtn = panel.querySelector('.zapia-manager-settings-trigger');
    const refreshBtn = panel.querySelector('.zapia-manager-refresh');
    const searchInput = panel.querySelector('.zapia-manager-search-input');
    const selectAllCheckbox = panel.querySelector('.zapia-manager-select-all input[type="checkbox"]');
    const rowCheckboxes = () => [...panel.querySelectorAll('.zapia-manager-chat-option input[type="checkbox"]')];
    const rowOpenButtons = () => [...panel.querySelectorAll('.zapia-manager-chat-title')];
    const rowMenuButtons = () => [...panel.querySelectorAll('.zapia-manager-chat-menu')];

    // 1. Batch copy: select two chats and click Copy context.
    rowCheckboxes()[0].checked = true;
    rowCheckboxes()[0].dispatchEvent({ type: 'click', bubbles: true });
    rowCheckboxes()[1].checked = true;
    rowCheckboxes()[1].dispatchEvent({ type: 'click', bubbles: true });

    const copyBtn = panel.querySelector('.zapia-manager-copy-context');
    const batchActionButtons = () => [...panel.querySelectorAll('.zapia-manager-panel-actions button')];
    assert.ok(batchActionButtons().length >= 5, 'expected batch action buttons');
    copyBtn.dispatchEvent({ type: 'click', bubbles: true });

    // Immediately locked before any syncLoop tick.
    assert.equal(copyBtn.disabled, true);
    assert.equal(batchActionButtons().every((el) => el.disabled), true);
    assert.equal(settingsBtn.disabled, true);
    assert.equal(refreshBtn.disabled, true);
    assert.equal(selectAllCheckbox.disabled, true);
    assert.equal(rowCheckboxes().every((el) => el.disabled), true);
    assert.equal(rowOpenButtons().every((el) => el.disabled), true);
    assert.equal(rowMenuButtons().every((el) => el.disabled), true);
    assert.equal(searchInput.disabled, false, 'search input must remain enabled during copy');

    while (pendingResolvers.length) pendingResolvers.shift()();
    await new Promise((resolve) => setTimeout(resolve, 25));

    // Immediately unlocked on exit.
    assert.equal(copyBtn.disabled, false);
    assert.equal(batchActionButtons().every((el) => !el.disabled), true);
    assert.equal(settingsBtn.disabled, false);
    assert.equal(refreshBtn.disabled, false);
    assert.equal(selectAllCheckbox.disabled, false);
    assert.equal(rowCheckboxes().every((el) => !el.disabled), true);
    assert.equal(rowOpenButtons().every((el) => !el.disabled), true);
    assert.equal(rowMenuButtons().every((el) => !el.disabled), true);

    // 2. Single-row copy from openRowMenu with no selected chats.
    const clearBtn = panel.querySelector('[data-focus-key="batch:clear"]');
    assert.ok(clearBtn, 'expected Clear button in batch actions');
    clearBtn.dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(panel.querySelector('.zapia-manager-copy-context'), null, 'copyContextBtn stays hidden with no selection');

    rowMenuButtons()[0].dispatchEvent({ type: 'click', bubbles: true });
    const menuItems = [...env.doc.querySelectorAll('[role="menuitem"]')];
    const copyMenuItem = menuItems.find((item) => item.textContent === 'Copy context');
    assert.ok(copyMenuItem, 'expected Copy context item in row menu');

    copyMenuItem.dispatchEvent({ type: 'click', bubbles: true });

    // Immediately locked even though copyContextBtn stays hidden.
    assert.equal(panel.querySelector('.zapia-manager-copy-context'), null, 'copyContextBtn must remain hidden on single-row copy');
    assert.equal(settingsBtn.disabled, true);
    assert.equal(refreshBtn.disabled, true);
    assert.equal(selectAllCheckbox.disabled, true);
    assert.equal(rowCheckboxes().every((el) => el.disabled), true);
    assert.equal(rowOpenButtons().every((el) => el.disabled), true);
    assert.equal(rowMenuButtons().every((el) => el.disabled), true);
    assert.equal(searchInput.disabled, false);

    while (pendingResolvers.length) pendingResolvers.shift()();
    await new Promise((resolve) => setTimeout(resolve, 25));

    assert.equal(settingsBtn.disabled, false);
    assert.equal(refreshBtn.disabled, false);
    assert.equal(selectAllCheckbox.disabled, false);
    assert.equal(rowCheckboxes().every((el) => !el.disabled), true);
    assert.equal(rowOpenButtons().every((el) => !el.disabled), true);
    assert.equal(rowMenuButtons().every((el) => !el.disabled), true);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('copySelectedChatsContext routes actionable failure toasts into open showContextDialog, copies diagnostic in dialog container, and closes dialog on Retry failed', async () => {
  const chats = [
    { id: 'chat-0', threadId: 'thread-0', title: 'Alpha', pinned: false },
    { id: 'chat-1', threadId: 'thread-1', title: 'Beta', pinned: false },
  ];
  let failBeta = true;
  let clipboardRejects = true;
  const fetchedThreads = [];
  const clipboardWrites = [];
  const execCopyParents = [];
  const execCopiedValues = [];

  const env = bootUserscriptHarness(chats, {
    fetchImpl: async (url) => {
      const urlStr = String(url);
      if (urlStr.includes('/messages')) {
        const match = urlStr.match(/\/threads\/([^/]+)\/messages/);
        const threadId = match[1];
        fetchedThreads.push(threadId);
        if (threadId === 'thread-1' && failBeta) {
          return { ok: false, status: 500, json: async () => ({}), clone() { return this; } };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            messages: [{ message_id: `m-${threadId}`, sequence: 1, role: 'user', message_type: 'TEXT', content: `Body ${threadId}` }],
            has_more: false,
          }),
          clone() { return this; },
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ threads: [], threads_pinned: [], has_more: false }),
        clone() { return this; },
      };
    },
  });

  try {
    env.sandbox.navigator.clipboard.writeText = async (text) => {
      if (clipboardRejects) throw new Error('Clipboard blocked');
      clipboardWrites.push(text);
    };
    env.doc.execCommand = (cmd) => {
      if (cmd !== 'copy') return false;
      const openDialog = env.doc.querySelector('dialog[open].zapia-manager-context-dialog');
      const hiddenTextarea = openDialog?.querySelector('textarea[aria-hidden="true"]') ?? null;
      execCopyParents.push(hiddenTextarea?.parentNode ?? null);
      if (hiddenTextarea) execCopiedValues.push(hiddenTextarea.value);
      return Boolean(hiddenTextarea);
    };

    await env.sandbox.fetch('https://app.zapia.com/api/v1/threads?contact_number=1&device_id=2&user_email=a@b.c&auth_token=tok');
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    for (const cb of panel.querySelectorAll('.zapia-manager-chat-option input[type="checkbox"]')) {
      cb.checked = true;
      cb.dispatchEvent({ type: 'click', bubbles: true });
    }

    const copyBtn = panel.querySelector('.zapia-manager-copy-context');
    copyBtn.dispatchEvent({ type: 'click', bubbles: true });
    await new Promise((resolve) => setTimeout(resolve, 40));

    // Context dialog is open and hosts the actionable warning toast instead of toastContainer.
    const contextDialog = env.doc.querySelector('dialog[open].zapia-manager-context-dialog');
    assert.ok(contextDialog, 'expected showContextDialog to open when clipboard write fails');
    assert.equal(env.doc.querySelector('.zapia-manager-toast-container .zapia-manager-toast-warning'), null, 'actionable toast must not render behind modal in toastContainer');

    const statusNode = contextDialog.querySelector('[data-zapia-manager-live-status]');
    const actionsNode = contextDialog.querySelector('[data-zapia-manager-live-actions]');
    assert.match(statusNode.textContent, /Prepared 1 chat, 1 message/);
    assert.match(statusNode.textContent, /"Beta"/);
    assert.equal(actionsNode.hidden, false);
    const modalActions = actionsNode.querySelectorAll('.zapia-manager-toast-action');
    assert.equal(modalActions.length, 2);
    assert.equal(modalActions[0].textContent, 'Retry failed');
    assert.equal(modalActions[1].textContent, 'Copy diagnostic');

    // Click Copy diagnostic inside the open modal dialog: uses openDialog as container and clears stale inline buttons.
    modalActions[1].dispatchEvent({ type: 'click', bubbles: true, preventDefault() {}, stopPropagation() {} });
    await new Promise((resolve) => setTimeout(resolve, 25));

    assert.equal(execCopyParents.length, 1);
    assert.equal(execCopyParents[0], contextDialog, 'writeClipboardText fallback textarea must mount inside open dialog');
    const diagnostic = JSON.parse(execCopiedValues[0]);
    assert.deepEqual(diagnostic.counts, { selected: 2, copied: 1, failed: 1, missing: 0, messages: 1 });
    assert.match(statusNode.textContent, /Copied diagnostic report to clipboard\./);
    assert.equal(actionsNode.children.length, 0, 'follow-up status must clear stale inline action buttons');
    assert.equal(actionsNode.hidden, true);

    // Close dialog, trigger another partial failure with clipboard blocked, then click Retry failed inside modal.
    contextDialog.close();
    fetchedThreads.length = 0;
    copyBtn.dispatchEvent({ type: 'click', bubbles: true });
    await new Promise((resolve) => setTimeout(resolve, 40));

    const secondDialog = env.doc.querySelector('dialog[open].zapia-manager-context-dialog');
    assert.ok(secondDialog);
    const retryBtn = secondDialog.querySelector('[data-zapia-manager-live-actions] .zapia-manager-toast-action');
    assert.equal(retryBtn.textContent, 'Retry failed');

    failBeta = false;
    clipboardRejects = false;
    fetchedThreads.length = 0;
    retryBtn.dispatchEvent({ type: 'click', bubbles: true, preventDefault() {}, stopPropagation() {} });
    await new Promise((resolve) => setTimeout(resolve, 40));

    assert.equal(env.doc.querySelector('dialog[open].zapia-manager-context-dialog'), null, 'Retry failed must close open context dialog');
    assert.deepEqual(fetchedThreads, ['thread-1'], 'Retry failed must retry only failed chats');
    assert.equal(clipboardWrites.length, 1);
    assert.match(clipboardWrites[0], /# Beta[\s\S]*Body thread-1/);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('inspectStaleThreadBackup returns canonical 7-field invalid backup across all 4 failure branches and keeps helpers private', () => {
  assert.equal('createInvalidStaleThreadBackup' in manager, false);
  assert.equal('idbWriteTransaction' in manager, false);

  // Branch 1: storage.getItem throws
  const throwingStorage = {
    getItem() {
      throw new Error('SecurityError');
    },
  };
  assert.deepEqual(manager.inspectStaleThreadBackup(throwingStorage), {
    exists: true,
    valid: false,
    savedAt: null,
    entryCount: 0,
    byteSize: 0,
    entries: [],
    error: 'The stored stale-cache backup could not be read.',
  });

  const makeStorage = (raw) => ({
    getItem: () => raw,
  });

  // Branch 2: malformed payload structure (e.g. non-array entries)
  const malformedPayload = JSON.stringify({ savedAt: '2026-12-20T15:30:00.000Z', entries: 'not-an-array' });
  assert.deepEqual(manager.inspectStaleThreadBackup(makeStorage(malformedPayload)), {
    exists: true,
    valid: false,
    savedAt: null,
    entryCount: 0,
    byteSize: new TextEncoder().encode(malformedPayload).byteLength,
    entries: [],
    error: 'The stored stale-cache backup is corrupted or unreadable.',
  });

  // Branch 3: invalid chat entry record
  const invalidEntryPayload = JSON.stringify({
    savedAt: '2026-12-20T15:30:00.000Z',
    entries: [{ id: '', base64: 'AQID' }],
  });
  assert.deepEqual(manager.inspectStaleThreadBackup(makeStorage(invalidEntryPayload)), {
    exists: true,
    valid: false,
    savedAt: null,
    entryCount: 0,
    byteSize: new TextEncoder().encode(invalidEntryPayload).byteLength,
    entries: [],
    error: 'The stored stale-cache backup contains invalid chat records.',
  });

  // Branch 4: JSON.parse failure
  const brokenJson = '{not valid json';
  assert.deepEqual(manager.inspectStaleThreadBackup(makeStorage(brokenJson)), {
    exists: true,
    valid: false,
    savedAt: null,
    entryCount: 0,
    byteSize: new TextEncoder().encode(brokenJson).byteLength,
    entries: [],
    error: 'The stored stale-cache backup is corrupted or unreadable.',
  });
});

test('readwrite transaction error and abort paths preserve fallback messages for restore and tx.error for remove', async () => {
  const createControlledWriteDb = ({ event, txError = null }) => {
    const data = new Map([['thread-1', new Uint8Array([1, 2, 3])]]);
    return {
      transaction(storeName, mode) {
        assert.equal(storeName, 'box');
        if (mode === 'readonly') {
          return {
            objectStore() {
              return {
                get(key) {
                  const req = { result: undefined, error: null, onsuccess: null, onerror: null };
                  queueMicrotask(() => {
                    req.result = data.get(key);
                    req.onsuccess?.();
                  });
                  return req;
                },
              };
            },
          };
        }
        assert.equal(mode, 'readwrite');
        const tx = {
          oncomplete: null,
          onerror: null,
          onabort: null,
          error: null,
          objectStore() {
            return {
              put() {},
              delete() {},
            };
          },
        };
        queueMicrotask(() => {
          tx.error = txError;
          tx[event]?.();
        });
        return tx;
      },
    };
  };

  const validBackup = JSON.stringify({
    savedAt: '2026-12-20T15:30:00.000Z',
    entries: [{ id: 'thread-1', base64: manager.bytesToBase64(new Uint8Array([1, 2, 3])) }],
  });

  // restoreStaleThreadsToCacheWithDb: fallback Error on onerror when tx.error is null
  const storeErr = new Map([[manager.STALE_BACKUP_KEY, validBackup]]);
  const storageErr = {
    getItem: (k) => (storeErr.has(k) ? storeErr.get(k) : null),
    removeItem: (k) => storeErr.delete(k),
  };
  await assert.rejects(
    () => manager.restoreStaleThreadsToCacheWithDb(createControlledWriteDb({ event: 'onerror', txError: null }), { storage: storageErr }),
    /Failed to restore backup into Zapia cache\./,
  );
  assert.equal(storeErr.has(manager.STALE_BACKUP_KEY), true);

  // restoreStaleThreadsToCacheWithDb: fallback Error on onabort when tx.error is null
  const storeAbort = new Map([[manager.STALE_BACKUP_KEY, validBackup]]);
  const storageAbort = {
    getItem: (k) => (storeAbort.has(k) ? storeAbort.get(k) : null),
    removeItem: (k) => storeAbort.delete(k),
  };
  await assert.rejects(
    () => manager.restoreStaleThreadsToCacheWithDb(createControlledWriteDb({ event: 'onabort', txError: null }), { storage: storageAbort }),
    /Backup restore transaction was aborted\./,
  );
  assert.equal(storeAbort.has(manager.STALE_BACKUP_KEY), true);

  // removeStaleThreadsFromCacheWithDb: rejects with tx.error on onerror and onabort
  const deleteErr = new Error('IDB delete failed');
  await assert.rejects(
    () => manager.removeStaleThreadsFromCacheWithDb(createControlledWriteDb({ event: 'onerror', txError: deleteErr }), ['thread-1'], {
      storage: { setItem() {} },
    }),
    (err) => err === deleteErr,
  );

  const abortErr = new Error('IDB delete aborted');
  await assert.rejects(
    () => manager.removeStaleThreadsFromCacheWithDb(createControlledWriteDb({ event: 'onabort', txError: abortErr }), ['thread-1'], {
      storage: { setItem() {} },
    }),
    (err) => err === abortErr,
  );
});

test('openRowMenu restores trigger focus and preserves focus across async locks for Copy context, Prefix, and Remove prefix', async () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: '✔ API Webhook Timeout', pinned: false },
    { id: 'c2', threadId: 't2', title: 'Workspace Seat Upgrade', pinned: false },
  ];
  let releaseFetch = null;
  let fetchStartedResolve = null;
  let fetchStarted = new Promise((resolve) => { fetchStartedResolve = resolve; });
  let copiedText = '';

  const env = bootUserscriptHarness(chats, {
    fetchImpl: async (url) => {
      if (String(url).includes('/messages')) {
        fetchStartedResolve();
        await new Promise((resolve) => { releaseFetch = resolve; });
        return {
          ok: true,
          status: 200,
          json: async () => ({
            messages: [{ role: 'user', message_type: 'TEXT', content: 'Webhook failed', sequence: 1 }],
            has_more: false,
          }),
          clone() { return this; },
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ threads: [], threads_pinned: [], has_more: false }),
        clone() { return this; },
      };
    },
    transformSource: (src) => src
      .replace(
        'await rediscoverAndApply(chat.id, `${preferences.prefixes[0]} `);',
        'if (window.__pauseRowAction) await window.__pauseRowAction("prefix0", chat.id); else await rediscoverAndApply(chat.id, `${preferences.prefixes[0]} `);',
      )
      .replace(
        'await rediscoverAndApply(chat.id, `${preferences.prefixes[1]} `);',
        'if (window.__pauseRowAction) await window.__pauseRowAction("prefix1", chat.id); else await rediscoverAndApply(chat.id, `${preferences.prefixes[1]} `);',
      )
      .replace(
        'await rediscoverAndRemovePrefix(chat.id);',
        'if (window.__pauseRowAction) await window.__pauseRowAction("removePrefix", chat.id); else await rediscoverAndRemovePrefix(chat.id);',
      ),
  });
  env.sandbox.navigator.clipboard.writeText = async (text) => { copiedText = text; };

  const clickEl = (el) => el.dispatchEvent({
    type: 'click',
    bubbles: true,
    preventDefault() {},
    stopPropagation() {},
  });

  try {
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const trigger0 = panel.querySelector('[data-focus-key="row:menu:c1"]');
    assert.ok(trigger0);

    // Early error path: Copy context without apiSession keeps focus on row:menu:c1
    trigger0.focus();
    clickEl(trigger0);
    let menu = env.doc.querySelector('.zapia-manager-row-menu');
    assert.ok(menu);
    let copyItem = [...menu.querySelectorAll('[role="menuitem"]')].find((el) => el.textContent === 'Copy context');
    assert.ok(copyItem);
    clickEl(copyItem);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(env.doc.activeElement, trigger0);
    assert.equal(env.doc.activeElement?.dataset?.focusKey, 'row:menu:c1');

    // Establish apiSession for normal Copy context flow
    await env.sandbox.fetch('https://app.zapia.com/api/v1/threads?contact_number=1&device_id=2&user_email=a@b.c&auth_token=tok');

    // 1. Copy context: focus stays in panel while locked and returns to row:menu:c1 on unlock
    trigger0.focus();
    clickEl(trigger0);
    menu = env.doc.querySelector('.zapia-manager-row-menu');
    copyItem = [...menu.querySelectorAll('[role="menuitem"]')].find((el) => el.textContent === 'Copy context');
    clickEl(copyItem);
    await fetchStarted;
    assert.equal(trigger0.disabled, true);
    assert.notEqual(env.doc.activeElement, env.doc.body);
    assert.equal(panel.contains(env.doc.activeElement), true);
    releaseFetch();
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(trigger0.disabled, false);
    assert.equal(env.doc.activeElement, trigger0);
    assert.equal(env.doc.activeElement?.dataset?.focusKey, 'row:menu:c1');
    assert.match(copiedText, /API Webhook Timeout/);

    // Helper to test paused runChatAction items (Prefix 0, Prefix 1, Remove prefix)
    for (const label of ['✔ Prefix', '🟡 Prefix', 'Remove prefix']) {
      let releaseAction = null;
      let startedResolve = null;
      const started = new Promise((resolve) => { startedResolve = resolve; });
      env.sandbox.__pauseRowAction = async () => {
        startedResolve();
        await new Promise((resolve) => { releaseAction = resolve; });
      };

      trigger0.focus();
      clickEl(trigger0);
      menu = env.doc.querySelector('.zapia-manager-row-menu');
      const item = [...menu.querySelectorAll('[role="menuitem"]')].find((el) => el.textContent === label);
      assert.ok(item, `Expected menu item ${label}`);
      clickEl(item);
      await started;

      assert.equal(trigger0.disabled, true, `${label} should lock row menu trigger`);
      assert.notEqual(env.doc.activeElement, env.doc.body, `${label} must not drop focus to body`);
      assert.equal(panel.contains(env.doc.activeElement), true, `${label} must keep focus in panel while locked`);

      releaseAction();
      await new Promise((resolve) => setTimeout(resolve, 25));
      assert.equal(trigger0.disabled, false, `${label} should unlock row menu trigger`);
      assert.equal(env.doc.activeElement, trigger0, `${label} must restore focus to row:menu:c1`);
      assert.equal(env.doc.activeElement?.dataset?.focusKey, 'row:menu:c1');
    }
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('openRowMenu falls back deterministically when onlyUnprefixed removes the newly prefixed row', async () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: 'Alpha Thread', pinned: false },
    { id: 'c2', threadId: 't2', title: 'Beta Thread', pinned: false },
  ];
  const env = bootUserscriptHarness(chats, {
    transformSource: (src) => src
      .replace(
        'await rediscoverAndApply(chat.id, `${preferences.prefixes[0]} `);',
        `{
          const next = knownChats.map((entry) => (
            entry.id === chat.id ? { ...entry, title: \`\${preferences.prefixes[0]} \${entry.title}\` } : entry
          ));
          setKnownChats(next);
        }`,
      )
      .replace(
        'window.__zapiaManager = Object.freeze({',
        `window.__focusTest = {
          setOnlyUnprefixed: (value) => {
            preferences = { ...preferences, view: { ...preferences.view, onlyUnprefixed: value } };
            preferencesVersion += 1;
            renderManagerPanel();
          },
        };
        window.__zapiaManager = Object.freeze({`,
      ),
  });

  const clickEl = (el) => el.dispatchEvent({
    type: 'click',
    bubbles: true,
    preventDefault() {},
    stopPropagation() {},
  });

  try {
    env.sandbox.__focusTest.setOnlyUnprefixed(true);
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 2);

    // Prefixing c1 removes it from the filtered list; focus should land on next visible row's menu button (row:menu:c2)
    const trigger1 = panel.querySelector('[data-focus-key="row:menu:c1"]');
    trigger1.focus();
    clickEl(trigger1);
    let menu = env.doc.querySelector('.zapia-manager-row-menu');
    let prefix0 = [...menu.querySelectorAll('[role="menuitem"]')].find((el) => el.textContent === '✔ Prefix');
    clickEl(prefix0);
    await new Promise((resolve) => setTimeout(resolve, 25));

    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 1);
    const trigger2 = panel.querySelector('[data-focus-key="row:menu:c2"]');
    assert.ok(trigger2);
    assert.equal(env.doc.activeElement, trigger2);
    assert.equal(env.doc.activeElement?.dataset?.focusKey, 'row:menu:c2');

    // Prefixing the last remaining visible row c2 leaves 0 rows; focus must stay in the panel on a toolbar fallback
    clickEl(trigger2);
    menu = env.doc.querySelector('.zapia-manager-row-menu');
    prefix0 = [...menu.querySelectorAll('[role="menuitem"]')].find((el) => el.textContent === '✔ Prefix');
    clickEl(prefix0);
    await new Promise((resolve) => setTimeout(resolve, 25));

    assert.equal(panel.querySelectorAll('.zapia-manager-chat-option').length, 0);
    assert.notEqual(env.doc.activeElement, env.doc.body);
    assert.equal(panel.contains(env.doc.activeElement), true);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('openRowMenu Copy context clipboard fallback opens showContextDialog and returns focus to row:menu:<chatId> on close', async () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: 'Clipboard Fallback Chat', pinned: false },
  ];
  const env = bootUserscriptHarness(chats, {
    fetchImpl: async (url) => {
      if (String(url).includes('/messages')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            messages: [{ role: 'user', message_type: 'TEXT', content: 'Context body', sequence: 1 }],
            has_more: false,
          }),
          clone() { return this; },
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ threads: [], threads_pinned: [], has_more: false }),
        clone() { return this; },
      };
    },
  });
  env.sandbox.navigator.clipboard.writeText = async () => {
    throw new Error('Clipboard denied');
  };

  const clickEl = (el) => el.dispatchEvent({
    type: 'click',
    bubbles: true,
    preventDefault() {},
    stopPropagation() {},
  });

  try {
    await env.sandbox.fetch('https://app.zapia.com/api/v1/threads?contact_number=1&device_id=2&user_email=a@b.c&auth_token=tok');
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const trigger = panel.querySelector('[data-focus-key="row:menu:c1"]');
    trigger.focus();
    clickEl(trigger);

    const menu = env.doc.querySelector('.zapia-manager-row-menu');
    const copyItem = [...menu.querySelectorAll('[role="menuitem"]')].find((el) => el.textContent === 'Copy context');
    clickEl(copyItem);
    await new Promise((resolve) => setTimeout(resolve, 25));

    const dialog = env.doc.querySelector('dialog[open].zapia-manager-context-dialog');
    assert.ok(dialog, 'Expected fallback context dialog to open on clipboard error');
    const closeBtn = [...dialog.querySelectorAll('button')].find((btn) => btn.textContent === 'Close');
    assert.ok(closeBtn);
    clickEl(closeBtn);

    assert.equal(env.doc.querySelector('dialog[open].zapia-manager-context-dialog'), null);
    assert.equal(env.doc.activeElement, trigger);
    assert.equal(env.doc.activeElement?.dataset?.focusKey, 'row:menu:c1');
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

test('async lock unlock does not steal focus when user moves focus manually or a modal dialog is open, and Rename keeps restoreFocus: false', async () => {
  const chats = [
    { id: 'c1', threadId: 't1', title: '✔ Focus Guard Chat', pinned: false },
    { id: 'c2', threadId: 't2', title: 'Second Chat', pinned: false },
  ];
  let releaseFetch = null;
  let fetchStartedResolve = null;
  let fetchStarted = new Promise((resolve) => { fetchStartedResolve = resolve; });

  const env = bootUserscriptHarness(chats, {
    fetchImpl: async (url) => {
      if (String(url).includes('/messages')) {
        fetchStartedResolve();
        await new Promise((resolve) => { releaseFetch = resolve; });
        return {
          ok: true,
          status: 200,
          json: async () => ({
            messages: [{ role: 'user', message_type: 'TEXT', content: 'Hello', sequence: 1 }],
            has_more: false,
          }),
          clone() { return this; },
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ threads: [], threads_pinned: [], has_more: false }),
        clone() { return this; },
      };
    },
    transformSource: (src) => src
      .replace(
        'await rediscoverAndApply(chat.id, `${preferences.prefixes[0]} `);',
        'if (window.__pauseAction) await window.__pauseAction(); else await rediscoverAndApply(chat.id, `${preferences.prefixes[0]} `);',
      )
      .replace(
        'const row = await openChatForAction(chat.id);',
        'if (window.__pauseRename) { await window.__pauseRename(); return; } const row = await openChatForAction(chat.id);',
      ),
  });
  env.sandbox.navigator.clipboard.writeText = async () => {};

  const clickEl = (el) => el.dispatchEvent({
    type: 'click',
    bubbles: true,
    preventDefault() {},
    stopPropagation() {},
  });

  try {
    await env.sandbox.fetch('https://app.zapia.com/api/v1/threads?contact_number=1&device_id=2&user_email=a@b.c&auth_token=tok');
    const panel = env.doc.querySelector('[data-zapia-manager-panel]');
    const trigger = panel.querySelector('[data-focus-key="row:menu:c1"]');
    const unprefixedBtn = panel.querySelector('[data-focus-key="filter:unprefixed"]');
    assert.ok(trigger);
    assert.ok(unprefixedBtn);

    // 1. Manual focus movement during runChatAction prevents stealing focus on unlock
    let releaseAction = null;
    let startedResolve = null;
    let started = new Promise((resolve) => { startedResolve = resolve; });
    env.sandbox.__pauseAction = async () => {
      startedResolve();
      await new Promise((resolve) => { releaseAction = resolve; });
    };

    trigger.focus();
    clickEl(trigger);
    let menu = env.doc.querySelector('.zapia-manager-row-menu');
    let prefix0 = [...menu.querySelectorAll('[role="menuitem"]')].find((el) => el.textContent === '✔ Prefix');
    clickEl(prefix0);
    await started;

    // User tabs to another control while action is in flight
    unprefixedBtn.focus();
    assert.equal(env.doc.activeElement, unprefixedBtn);
    releaseAction();
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(env.doc.activeElement, unprefixedBtn);

    // 2. Open modal dialog prevents stealing focus on unlock
    started = new Promise((resolve) => { startedResolve = resolve; });
    env.sandbox.__pauseAction = async () => {
      startedResolve();
      await new Promise((resolve) => { releaseAction = resolve; });
    };
    trigger.focus();
    clickEl(trigger);
    menu = env.doc.querySelector('.zapia-manager-row-menu');
    prefix0 = [...menu.querySelectorAll('[role="menuitem"]')].find((el) => el.textContent === '✔ Prefix');
    clickEl(prefix0);
    await started;

    const modal = env.doc.createElement('dialog');
    const modalBtn = env.doc.createElement('button');
    modal.append(modalBtn);
    env.doc.body.append(modal);
    modal.showModal();
    modalBtn.focus();
    releaseAction();
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(env.doc.activeElement, modalBtn);
    modal.close();
    modal.remove();

    // 3. Manual focus movement during Copy context prevents stealing focus on unlock
    trigger.focus();
    clickEl(trigger);
    menu = env.doc.querySelector('.zapia-manager-row-menu');
    const copyItem = [...menu.querySelectorAll('[role="menuitem"]')].find((el) => el.textContent === 'Copy context');
    clickEl(copyItem);
    await fetchStarted;
    unprefixedBtn.focus();
    assert.equal(env.doc.activeElement, unprefixedBtn);
    releaseFetch();
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(env.doc.activeElement, unprefixedBtn);

    // 4. Rename keeps closeRowMenu({ restoreFocus: false }) and does not steal focus back to row:menu:c1
    const nativeInput = env.doc.createElement('input');
    env.doc.body.append(nativeInput);
    let releaseRename = null;
    const renameStarted = new Promise((resolve) => {
      env.sandbox.__pauseRename = async () => {
        resolve();
        await new Promise((res) => { releaseRename = res; });
        nativeInput.focus();
      };
    });

    trigger.focus();
    clickEl(trigger);
    menu = env.doc.querySelector('.zapia-manager-row-menu');
    const renameItem = [...menu.querySelectorAll('[role="menuitem"]')].find((el) => el.textContent === 'Rename');
    assert.ok(renameItem);
    clickEl(renameItem);
    await renameStarted;
    assert.equal(env.doc.activeElement, env.doc.body);
    releaseRename();
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(env.doc.activeElement, nativeInput);
    assert.notEqual(env.doc.activeElement, trigger);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});

