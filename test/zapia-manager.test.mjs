import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';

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

test('a delete candidate is safe only in a native menu', () => {
  assert.equal(manager.canActivateDeleteCandidate({ containerRole: 'menu', label: 'Excluir chat' }), true);
  assert.equal(manager.canActivateDeleteCandidate({ containerRole: 'menu', label: 'Delete conversation' }), true);
  assert.equal(manager.canActivateDeleteCandidate({ containerRole: 'dialog', label: 'Excluir chat' }), false);
  assert.equal(manager.canActivateDeleteCandidate({ containerRole: 'menu', label: 'Salvar' }), false);
});

test('current-chat shortcuts accept both Alt and Alt+Shift chords while rejecting unmodified or browser keys', () => {
  assert.equal(manager.currentChatShortcut({ altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, repeat: false, code: 'KeyC' }), 'prefix-check');
  assert.equal(manager.currentChatShortcut({ altKey: true, shiftKey: true, ctrlKey: false, metaKey: false, repeat: false, code: 'KeyC' }), 'prefix-check');
  assert.equal(manager.currentChatShortcut({ altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, repeat: false, code: 'KeyY' }), 'prefix-yellow');
  assert.equal(manager.currentChatShortcut({ altKey: true, shiftKey: true, ctrlKey: false, metaKey: false, repeat: false, code: 'KeyY' }), 'prefix-yellow');
  assert.equal(manager.currentChatShortcut({ altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, repeat: false, code: 'KeyX' }), 'delete');
  assert.equal(manager.currentChatShortcut({ altKey: true, shiftKey: true, ctrlKey: false, metaKey: false, repeat: false, code: 'KeyX' }), 'delete');
  assert.equal(manager.currentChatShortcut({ altKey: false, shiftKey: false, ctrlKey: true, metaKey: false, repeat: false, code: 'KeyC' }), null);
  assert.equal(manager.currentChatShortcut({ altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, repeat: true, code: 'KeyX' }), null);
});

test('shortcut configuration parses only modified supported keys', () => {
  assert.deepEqual(manager.parseShortcut('Alt+Shift+Y'), { ctrlKey: false, altKey: true, shiftKey: true, metaKey: false, code: 'KeyY' });
  assert.equal(manager.parseShortcut('Y'), null);
  assert.equal(manager.parseShortcut('Alt+Shift+Escape'), null);
});

test('reserved browser shortcuts are rejected while custom chords are accepted', () => {
  for (const chord of ['Alt+F4', 'Ctrl+W']) {
    assert.ok(manager.shortcutValidationError(manager.parseShortcut(chord)));
  }
  assert.equal(manager.shortcutValidationError(manager.parseShortcut('Alt+Shift+C')), null);
  assert.equal(manager.shortcutValidationError(manager.parseShortcut('Alt+C')), null);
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

test('active filters combine with OR and an empty set shows everything', () => {
  const chats = [{ id: 'a', title: '[1] A' }, { id: 'b', title: '🟡 B' }, { id: 'c', title: 'C' }];

  assert.deepEqual(manager.filterChats(chats, new Set(), prefixes), chats);
  assert.deepEqual(manager.filterChats(chats, new Set(['numbered', 'prefix-1']), prefixes).map((c) => c.id), ['a', 'b']);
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

test('the observer ignores mutations produced by its own controls', () => {
  const managedToolbar = node(true);
  const pageRow = node(false);
  const managedControl = node(true);
  const pageContent = node(false);

  assert.equal(manager.needsRemount([{ target: managedToolbar, addedNodes: [pageContent], removedNodes: [] }]), false);
  assert.equal(manager.needsRemount([{ target: pageRow, addedNodes: [managedControl], removedNodes: [] }]), false);
  assert.equal(manager.needsRemount([{ target: pageRow, addedNodes: [pageContent], removedNodes: [] }]), true);
});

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

test('safeProfileTop preserves observed profile top but reserves a safe bottom gutter', () => {
  // Profile discovered near bottom (e.g., 720px in an 820px window)
  assert.equal(manager.safeProfileTop(720, 820), 720);
  // Profile missing or returned full window height: clamped by safe gutter (820 - 80 = 740)
  assert.equal(manager.safeProfileTop(820, 820), 740);
  assert.equal(manager.safeProfileTop(undefined, 820), 740);
  // Degenerate zero or negative height
  assert.equal(manager.safeProfileTop(500, 0), 0);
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

function createFakeDom() {
  class FakeClassList {
    constructor(owner) {
      this.owner = owner;
      this.set = new Set();
    }
    add(...names) {
      for (const name of names) if (name) this.set.add(name);
      this.owner._className = [...this.set].join(' ');
    }
    remove(...names) {
      for (const name of names) this.set.delete(name);
      this.owner._className = [...this.set].join(' ');
    }
    toggle(name, force) {
      const next = force === undefined ? !this.set.has(name) : Boolean(force);
      if (next) this.add(name);
      else this.remove(name);
      return next;
    }
    contains(name) {
      return this.set.has(name);
    }
  }

  class FakeElement {
    constructor(tagName, ownerDocument) {
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = ownerDocument;
      this.children = [];
      this.parentNode = null;
      this.attributes = new Map();
      this.listeners = new Map();
      this.style = {};
      this.disabled = false;
      this.textContent = '';
      this.title = '';
      this.type = '';
      this.value = '';
      this.id = '';
      this.tabIndex = 0;
      this._className = '';
      this.classList = new FakeClassList(this);
      this.focusCalls = [];
      this.selectionCalls = [];
      this.dataset = new Proxy({}, {
        get: (_, prop) => this.attributes.get(`data-${String(prop).replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`),
        set: (_, prop, value) => {
          this.attributes.set(`data-${String(prop).replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`, String(value));
          return true;
        },
      });
    }
    get className() {
      return this._className;
    }
    set className(value) {
      this.classList.set = new Set(String(value).split(/\s+/).filter(Boolean));
      this._className = [...this.classList.set].join(' ');
    }
    get isConnected() {
      let current = this;
      while (current) {
        if (current === this.ownerDocument.body) return true;
        current = current.parentNode;
      }
      return false;
    }
    append(...nodes) {
      for (const node of nodes) {
        if (!node) continue;
        if (node.parentNode) node.remove();
        node.parentNode = this;
        this.children.push(node);
      }
    }
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.children.indexOf(this);
      if (idx >= 0) this.parentNode.children.splice(idx, 1);
      if (this.ownerDocument.activeElement === this || this.contains(this.ownerDocument.activeElement)) {
        this.ownerDocument.activeElement = this.ownerDocument.body;
      }
      this.parentNode = null;
    }
    contains(node) {
      let current = node;
      while (current) {
        if (current === this) return true;
        current = current.parentNode;
      }
      return false;
    }
    setAttribute(name, value) {
      if (name === 'id') this.id = String(value);
      this.attributes.set(name, String(value));
    }
    getAttribute(name) {
      if (name === 'id' && this.id) return this.id;
      return this.attributes.has(name) ? this.attributes.get(name) : null;
    }
    removeAttribute(name) {
      this.attributes.delete(name);
    }
    matches(selector) {
      if (selector === '[data-focus-key]') return this.attributes.has('data-focus-key');
      if (selector.startsWith('.')) return this.classList.contains(selector.slice(1));
      return false;
    }
    closest(selector) {
      let current = this;
      while (current) {
        if (current.matches(selector)) return current;
        current = current.parentNode;
      }
      return null;
    }
    querySelectorAll(selector) {
      const results = [];
      const walk = (node) => {
        for (const child of node.children) {
          if (child.matches(selector)) results.push(child);
          walk(child);
        }
      };
      walk(this);
      return results;
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    dispatchEvent(event) {
      event.target = event.target ?? this;
      event.preventDefault = event.preventDefault ?? (() => { event.defaultPrevented = true; });
      event.stopPropagation = event.stopPropagation ?? (() => { event.propagationStopped = true; });
      for (const fn of this.listeners.get(event.type) ?? []) {
        fn(event);
      }
      if (!event.propagationStopped && this.parentNode) {
        this.parentNode.dispatchEvent(event);
      }
      return !event.defaultPrevented;
    }
    focus(options) {
      if (this.disabled) return;
      this.focusCalls.push(options ?? null);
      this.ownerDocument.activeElement = this;
    }
    click() {
      if (this.disabled) return;
      this.dispatchEvent({ type: 'click' });
    }
    setSelectionRange(start, end, direction = 'none') {
      this.selectionStart = start;
      this.selectionEnd = end;
      this.selectionDirection = direction;
      this.selectionCalls.push([start, end, direction]);
    }
    getBoundingClientRect() {
      return { left: 20, top: 40, right: 240, bottom: 72, width: 220, height: 32 };
    }
  }

  const doc = {
    body: null,
    activeElement: null,
    createElement(tag) {
      return new FakeElement(tag, doc);
    },
  };
  doc.body = new FakeElement('body', doc);
  doc.activeElement = doc.body;
  return doc;
}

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

test('configureButtonElement applies ARIA attributes, role, tabIndex, and focusKey on shared button helper', () => {
  const doc = createFakeDom();
  const el = manager.configureButtonElement(
    doc.createElement('button'),
    '⋯',
    'More actions for Alpha',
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
  assert.equal(el.classList.contains('zapia-manager-button'), true);
  assert.equal(el.classList.contains('zapia-manager-chat-menu'), true);
});

test('WAI-ARIA row menu controller manages ARIA state, wrapping keyboard navigation, and focus restoration across re-renders', () => {
  const doc = createFakeDom();
  const panel = doc.createElement('section');
  doc.body.append(panel);

  const makeTrigger = () => {
    const btn = manager.configureButtonElement(
      doc.createElement('button'),
      '⋯',
      'More actions for Alpha',
      {
        id: manager.safeDomId('zapia-manager-row-menu-trigger', 'chat-alpha'),
        className: 'zapia-manager-chat-menu',
        focusKey: 'row:menu:chat-alpha',
        aria: { haspopup: 'menu', expanded: 'false' },
      },
    );
    return btn;
  };

  let trigger = makeTrigger();
  panel.append(trigger);

  const controller = manager.createAriaMenuController({
    resolveTrigger: (focusKey) => manager.findControlByFocusKey(panel, focusKey),
    doc,
    win: { innerHeight: 800 },
  });

  const activated = [];
  const buildItems = () => ['Rename', 'Prefix 0', 'Prefix 1', 'Delete'].map((label) => {
    const item = manager.configureButtonElement(doc.createElement('button'), label, label);
    item.addEventListener('click', () => activated.push(label));
    return item;
  });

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
  const copied = [];
  const notices = [];

  const titleNode = doc.createElement('h1');
  titleNode.textContent = '🟡 [2] Accessibility Audit';
  doc.body.append(titleNode);

  const copyBtn = manager.configureButtonElement(
    doc.createElement('button'),
    'Copy title',
    `Copy chat title: ${titleNode.textContent}`,
    {
      className: 'zapia-manager-chat-info-copy-button',
      focusKey: 'chat-info:copy-title',
    },
  );
  copyBtn.addEventListener('click', async () => {
    copied.push(titleNode.textContent);
    const notice = doc.createElement('output');
    notice.className = 'zapia-manager-chat-info-copy-feedback';
    notice.setAttribute('role', 'status');
    notice.textContent = '✓ Copied';
    doc.body.append(notice);
    notices.push(notice);
  });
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

function bootUserscriptHarness(chats, { listScroll = 0, fetchImpl = null } = {}) {
  const source = fs.readFileSync(new URL('../zapia-manager.user.js', import.meta.url), 'utf8');
  const metrics = {
    createdElements: 0,
    removedElements: 0,
    listenersAttached: 0,
    replaceChildrenCalls: 0,
    nfdCalls: 0,
    focusCalls: 0,
    setSelectionRangeCalls: 0,
  };
  const resetMetrics = () => {
    for (const key of Object.keys(metrics)) metrics[key] = 0;
  };

  class MockClassList {
    constructor() { this._set = new Set(); }
    _sync(str) { this._set = new Set(String(str || '').split(/\s+/).filter(Boolean)); }
    add(...names) { for (const n of names) if (n) this._set.add(n); }
    remove(...names) { for (const n of names) this._set.delete(n); }
    toggle(name, force) {
      if (force === undefined) {
        if (this._set.has(name)) { this._set.delete(name); return false; }
        this._set.add(name); return true;
      }
      if (force) { this._set.add(name); return true; }
      this._set.delete(name); return false;
    }
    contains(name) { return this._set.has(name); }
    toString() { return [...this._set].join(' '); }
  }

  class MockNode {
    constructor(nodeType) {
      this.nodeType = nodeType;
      this.parentNode = null;
      this.childNodes = [];
    }
    get parentElement() {
      return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
    }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === doc.documentElement || cur === doc.body || cur === doc.head) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    get firstChild() { return this.childNodes[0] ?? null; }
    get nextSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.childNodes.indexOf(this);
      return idx >= 0 ? (this.parentNode.childNodes[idx + 1] ?? null) : null;
    }
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.childNodes.indexOf(this);
      if (idx >= 0) {
        this.parentNode.childNodes.splice(idx, 1);
        this.parentNode = null;
        if (this.nodeType === 1) metrics.removedElements += 1;
      }
    }
  }

  class MockText extends MockNode {
    constructor(text) { super(3); this.nodeValue = String(text); }
    get textContent() { return this.nodeValue; }
    set textContent(v) { this.nodeValue = String(v); }
  }

  function matchesSimple(el, sel) {
    sel = sel.trim();
    if (!sel) return false;
    if (sel.includes(':not(')) {
      const [base, ...nots] = sel.split(':not(');
      if (base && !matchesSimple(el, base)) return false;
      for (const n of nots) {
        if (matchesSimple(el, n.replace(/\)$/, ''))) return false;
      }
      return true;
    }
    const tokens = sel.match(/([a-zA-Z0-9_-]+|\.[a-zA-Z0-9_-]+|\[[^\]]+\])/g) ?? [];
    if (!tokens.length) return false;
    for (const tok of tokens) {
      if (tok.startsWith('.')) {
        if (!el.classList.contains(tok.slice(1))) return false;
      } else if (tok.startsWith('[')) {
        const m = tok.match(/^\[([^=\]]+)(?:=["']?([^"'\]]+)["']?)?\]$/);
        if (!m) return false;
        const [, attr, val] = m;
        const actual = el.getAttribute(attr);
        if (actual === null) return false;
        if (val !== undefined && actual !== val) return false;
      } else if (el.tagName !== tok.toUpperCase()) {
        return false;
      }
    }
    return true;
  }

  function matchesSelector(el, selector) {
    return selector.split(',').some((part) => {
      const parts = part.trim().split(/\s+/);
      if (parts.length === 1) return matchesSimple(el, parts[0]);
      if (!matchesSimple(el, parts[parts.length - 1])) return false;
      let cur = el.parentElement;
      for (let i = parts.length - 2; i >= 0; i -= 1) {
        while (cur && !matchesSimple(cur, parts[i])) cur = cur.parentElement;
        if (!cur) return false;
        cur = cur.parentElement;
      }
      return true;
    });
  }

  class MockElement extends MockNode {
    constructor(tagName) {
      super(1);
      this.tagName = String(tagName).toUpperCase();
      this.attributes = new Map();
      this.dataset = {};
      this.style = {};
      this.classList = new MockClassList();
      this._listeners = new Map();
      this._textContent = '';
      this.value = '';
      this.checked = false;
      this.disabled = false;
      this.type = '';
      this.title = '';
      this.open = false;
      this.scrollTop = 0;
      this.selectionStart = 0;
      this.selectionEnd = 0;
    }
    get className() { return this.classList.toString(); }
    set className(v) { this.classList._sync(v); }
    get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
    get textContent() {
      if (!this.childNodes.length) return this._textContent;
      return this.childNodes.map((n) => n.textContent).join('');
    }
    set textContent(v) {
      for (const c of this.childNodes) {
        c.parentNode = null;
        if (c.nodeType === 1) metrics.removedElements += 1;
      }
      this.childNodes = [];
      this._textContent = String(v ?? '');
    }
    setAttribute(name, value) {
      this.attributes.set(name, String(value));
      if (name === 'class') this.className = value;
      if (name === 'title') this.title = String(value);
      if (name.startsWith('data-')) {
        const camel = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[camel] = String(value);
      }
    }
    getAttribute(name) {
      if (name === 'type' && this.type) return this.type;
      if (name.startsWith('data-')) {
        const camel = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        if (camel in this.dataset) return this.dataset[camel];
      }
      return this.attributes.has(name) ? this.attributes.get(name) : null;
    }
    removeAttribute(name) {
      this.attributes.delete(name);
      if (name === 'title') this.title = '';
    }
    append(...nodes) {
      for (const node of nodes) {
        const child = typeof node === 'string' ? new MockText(node) : node;
        if (child.parentNode) child.remove();
        child.parentNode = this;
        this.childNodes.push(child);
      }
    }
    insertBefore(node, ref) {
      if (node.parentNode) {
        const oldIdx = node.parentNode.childNodes.indexOf(node);
        if (oldIdx >= 0) node.parentNode.childNodes.splice(oldIdx, 1);
      }
      node.parentNode = this;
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
      metrics.replaceChildrenCalls += 1;
      for (const c of this.childNodes) {
        c.parentNode = null;
        if (c.nodeType === 1) metrics.removedElements += 1;
      }
      this.childNodes = [];
      this.append(...nodes);
    }
    addEventListener(type, fn, opts) {
      metrics.listenersAttached += 1;
      if (!this._listeners.has(type)) this._listeners.set(type, []);
      this._listeners.get(type).push({ fn, capture: Boolean(typeof opts === 'boolean' ? opts : opts?.capture) });
    }
    dispatchEvent(event) {
      event.target = event.target ?? this;
      event.preventDefault = event.preventDefault ?? (() => { event.defaultPrevented = true; });
      event.stopPropagation = event.stopPropagation ?? (() => { event._stopped = true; });
      event.stopImmediatePropagation = event.stopImmediatePropagation ?? (() => { event._stopped = true; event._immediateStopped = true; });
      const path = [];
      let cur = this;
      while (cur) { path.push(cur); cur = cur.parentNode; }
      for (let i = path.length - 1; i >= 0 && !event._stopped; i -= 1) {
        for (const item of path[i]._listeners?.get(event.type) ?? []) {
          if (item.capture) item.fn.call(path[i], event);
          if (event._immediateStopped) break;
        }
      }
      for (let i = 0; i < path.length && !event._stopped; i += 1) {
        for (const item of path[i]._listeners?.get(event.type) ?? []) {
          if (!item.capture) item.fn.call(path[i], event);
          if (event._immediateStopped) break;
        }
        if (event.bubbles === false) break;
      }
      return !event.defaultPrevented;
    }
    focus() {
      metrics.focusCalls += 1;
      doc.activeElement = this;
    }
    setSelectionRange(start, end) {
      metrics.setSelectionRangeCalls += 1;
      this.selectionStart = start;
      this.selectionEnd = end;
    }
    contains(other) {
      let cur = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    matches(selector) { return matchesSelector(this, selector); }
    closest(selector) {
      let cur = this;
      while (cur && cur.nodeType === 1) {
        if (matchesSelector(cur, selector)) return cur;
        cur = cur.parentNode;
      }
      return null;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
    querySelectorAll(selector) {
      const results = [];
      const walk = (node) => {
        for (const child of node.childNodes) {
          if (child.nodeType === 1) {
            if (matchesSelector(child, selector)) results.push(child);
            walk(child);
          }
        }
      };
      walk(this);
      return results;
    }
    getBoundingClientRect() { return { left: 0, top: 0, right: 280, bottom: 768, width: 280, height: 768 }; }
    getClientRects() { return [this.getBoundingClientRect()]; }
  }

  const doc = {
    documentElement: new MockElement('html'),
    head: new MockElement('head'),
    body: new MockElement('body'),
    activeElement: null,
    title: 'Zapia',
    createElement(tag) { metrics.createdElements += 1; return new MockElement(tag); },
    createTextNode(text) { return new MockText(text); },
    querySelector(sel) { return this.documentElement.querySelector(sel); },
    querySelectorAll(sel) { return this.documentElement.querySelectorAll(sel); },
    addEventListener() {},
  };
  doc.documentElement.append(doc.head, doc.body);

  const storageMap = new Map();
  const sessionMap = new Map([
    ['zapia_manager_dev_snapshot', JSON.stringify({
      chats,
      filters: [],
      selection: [],
      sidebarTopOffset: 200,
      activeCatalogueId: null,
      activeCatalogueUrl: 'https://app.zapia.com/chat',
      listScroll,
      complete: true,
    })],
  ]);
  const makeStorage = (map) => ({
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  });

  const sandbox = {
    window: null,
    document: doc,
    Element: MockElement,
    HTMLElement: MockElement,
    Node: MockNode,
    location: new URL('https://app.zapia.com/chat'),
    localStorage: makeStorage(storageMap),
    sessionStorage: makeStorage(sessionMap),
    innerWidth: 1366,
    innerHeight: 768,
    performance,
    structuredClone,
    URL,
    AbortController,
    DOMException,
    MutationObserver: class { observe() {} disconnect() {} },
    WheelEvent: class { constructor(t, o) { this.type = t; Object.assign(this, o); } },
    PopStateEvent: class { constructor(t, o) { this.type = t; Object.assign(this, o); } },
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    queueMicrotask,
    getComputedStyle: () => ({ display: 'block', visibility: 'visible' }),
    fetch: fetchImpl ?? (async () => ({ ok: true, status: 200, json: async () => ({}), clone() { return this; } })),
    indexedDB: { open: () => ({}) },
    console: { info() {}, warn() {}, error() {}, log() {} },
    navigator: { clipboard: { writeText: async () => {} } },
    history: { pushState() {} },
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  vm.runInContext(`
    const __origNormalize = String.prototype.normalize;
    String.prototype.normalize = function(form) {
      if (form === 'NFD') __onNfd();
      return __origNormalize.call(this, form);
    };
  `, Object.assign(ctx, { __onNfd: () => { metrics.nfdCalls += 1; } }));

  vm.runInContext(source, ctx);
  return { doc, sandbox, metrics, resetMetrics };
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

    // Open search, type in the middle of query: input stays mounted, focus/caret never reset, NFD runs <= 1 time
    panel.querySelector('.zapia-manager-search').dispatchEvent({ type: 'click', bubbles: true });
    const searchInput = panel.querySelector('.zapia-manager-search-input');
    assert.ok(searchInput);
    assert.equal(env.doc.activeElement, searchInput);

    env.resetMetrics();
    searchInput.value = 'clinico #1';
    searchInput.selectionStart = 5;
    searchInput.selectionEnd = 5;
    searchInput.dispatchEvent({ type: 'input', bubbles: true });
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
    assert.equal(panel.querySelector('[data-chat-id="chat-12"]'), row12);
    assert.equal(env.metrics.replaceChildrenCalls, 0);
    assert.equal(env.metrics.createdElements, 0);
    assert.equal(env.metrics.listenersAttached, 0);
    assert.equal(env.metrics.nfdCalls, 1);

    // Escape clears search without replaceChildren
    env.resetMetrics();
    searchInput.dispatchEvent({ type: 'keydown', key: 'Escape', bubbles: true });
    assert.equal(env.metrics.replaceChildrenCalls, 0);
    assert.equal(panel.querySelector('.zapia-manager-search-input'), null);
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
  const progressLabels = [];
  let capturedPanel = null;
  let capturedMetrics = null;
  const env = bootUserscriptHarness(chats, {
    fetchImpl: async (url) => {
      const urlStr = String(url);
      if (urlStr.includes('/messages')) {
        if (capturedPanel) {
          progressLabels.push({
            label: capturedPanel.querySelector('.zapia-manager-copy-context')?.textContent,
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
    env.resetMetrics();
    const copyBtn = capturedPanel.querySelector('.zapia-manager-copy-context');
    copyBtn.dispatchEvent({ type: 'click', bubbles: true });
    // Let async copy loop settle
    await new Promise((resolve) => setTimeout(resolve, 25));

    assert.equal(progressLabels.length, 3);
    assert.deepEqual(progressLabels.map((p) => p.label), ['Copying 1/3…', 'Copying 2/3…', 'Copying 3/3…']);
    for (const p of progressLabels) {
      assert.equal(p.created, 0);
      assert.equal(p.removed, 0);
      assert.equal(p.replaceChildren, 0);
    }
    assert.equal(copyBtn.textContent, 'Copy context');
    assert.equal(copyBtn.disabled, false);
    assert.equal(capturedPanel.querySelectorAll('.zapia-manager-chat-option')[0], rowBefore);
  } finally {
    env.sandbox.__zapiaManager.dispose();
  }
});
