// ==UserScript==
// @name         Zapia Manager
// @namespace    https://github.com/luascfl/userscripts
// @version      0.5.63
// @description  Enhance Zapia's sidebar with a searchable chat catalogue, filters, selection, native actions and configurable shortcuts.
// @updateURL    https://raw.githubusercontent.com/luascfl/zapia_manager/main/zapia-manager.user.js
// @downloadURL  https://raw.githubusercontent.com/luascfl/zapia_manager/main/zapia-manager.user.js
// @match        https://app.zapia.com/chat*
// @match        https://app.zapia.com/chat/*
// @match        https://app.zapia.com/chat-info*
// @match        https://app.zapia.com/chat-info/*
// @run-at       document-start
// @grant        none
// @sandbox      DOM
// ==/UserScript==

(() => {
  'use strict';

  const SCRIPT_VERSION = '0.5.63';

  const DEFAULT_PREFERENCES = Object.freeze({
    locale: 'auto',
    prefixes: ['✔', '🟡'],
    view: { prioritizeAgents: false, prioritizeIds: false, hideCompleted: false, onlyUnprefixed: false },
    panel: { minimized: false },
    copy: { includeActivity: false },
    hiddenChats: [],
    shortcuts: {
      'prefix-check': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyC' },
      'prefix-yellow': { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyY' },
      delete: { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, code: 'KeyX' },
    },
  });

  const PREFERENCES_STORAGE_KEY = 'zapia_manager_preferences_v1';
  let preferences = structuredClone(DEFAULT_PREFERENCES);

  const SUPPORTED_LOCALES = Object.freeze(['pt-BR', 'en']);
  const LOCALE_PREFERENCES = Object.freeze(['auto', 'pt-BR', 'en']);

  const MESSAGES = Object.freeze({
    'pt-BR': Object.freeze({
      'panel.title': 'Conversas',
      'panel.loading': 'Carregando…',
      'panel.selected': '{count} selecionadas',
      'panel.selectedOne': '1 selecionada',
      'panel.filteredCount': '{shown} de {total}',
      'panel.settingsTooltip': 'Configurações',
      'panel.expand': 'Expandir painel de conversas',
      'panel.minimize': 'Minimizar painel de conversas',
      'panel.staleOne': '1 conversa não existe mais no Zapia e não pode abrir.',
      'panel.staleMany': '{count} conversas não existem mais no Zapia e não podem abrir.',
      'panel.cleanUp': 'Limpar',
      'panel.cleanUpTooltip': 'Remover estas conversas do cache local do Zapia neste navegador',
      'panel.searchPlaceholder': 'Buscar conversas',
      'panel.searchLabel': 'Buscar conversas',
      'panel.searchClear': 'Limpar busca',
      'panel.refresh': 'Atualizar lista de conversas',
      'panel.filterUnprefixed': 'Mostrar apenas conversas sem prefixo mantendo as fixadas',
      'panel.filterNumbered': 'Mostrar conversas com [nº] numérico',
      'panel.filterPrefixFirst': 'Mostrar conversas com o primeiro emoji',
      'panel.filterPrefixSecond': 'Mostrar conversas com o segundo emoji',
      'panel.filterUnread': 'Mostrar apenas conversas com mensagens não lidas',
      'panel.filtersAndPriorities': 'Filtros e prioridades',
      'panel.filtersAndPrioritiesActive': 'Filtros e prioridades • ativo',
      'panel.prioritizeAgents': 'Priorizar agentes e habilidades ({emoji})',
      'panel.prioritizeIds': 'Priorizar IDs pendentes',
      'panel.hideCompleted': 'Ocultar concluídos ({emoji})',
      'panel.loadingChats': 'Carregando conversas…',
      'panel.noChats': 'Nenhuma conversa encontrada.',
      'panel.selectChat': 'Selecionar {title}',
      'panel.openChat': 'Abrir {title}',
      'panel.moreActions': 'Mais ações para {title}',
      'panel.replying': 'Zapia está respondendo',
      'panel.unreadOne': '1 mensagem não lida',
      'panel.unreadMany': '{count} mensagens não lidas',
      'panel.batchPrefix': '{emoji} Prefixar ({shortcut})',
      'panel.batchPrefixFirstTooltip': 'Aplicar o primeiro prefixo às conversas selecionadas',
      'panel.batchPrefixSecondTooltip': 'Aplicar o segundo prefixo às conversas selecionadas',
      'panel.batchDelete': 'Excluir ({shortcut})',
      'panel.batchDeleteTooltip': 'Excluir conversas selecionadas',
      'panel.clearSelection': 'Limpar seleção',
      'panel.clearSelectionTooltip': 'Limpar seleção de conversas',
      'panel.copyContext': 'Copiar contexto',
      'panel.copyingContext': 'Copiando {progress}…',
      'panel.copyContextTooltip': 'Copiar o título e toda a conversa dos chats selecionados',
      'menu.rename': 'Renomear',
      'menu.renameTooltip': 'Renomear conversa',
      'menu.prefix': '{emoji} Prefixar',
      'menu.prefixTooltip': 'Prefixar com {emoji}',
      'menu.delete': 'Excluir',
      'menu.deleteTooltip': 'Excluir conversa',
      'settings.title': 'Configurações',
      'settings.language': 'Idioma',
      'settings.languageAuto': 'Padrão automático',
      'settings.languagePtBr': 'Português (Brasil)',
      'settings.languageEn': 'English',
      'settings.languageHint': 'Padrão automático ou English',
      'settings.firstPrefix': 'Primeiro emoji de prefixo',
      'settings.secondPrefix': 'Segundo emoji de prefixo',
      'settings.shortcutFirstPrefix': 'Atalho: primeiro prefixo',
      'settings.shortcutSecondPrefix': 'Atalho: segundo prefixo',
      'settings.shortcutDelete': 'Atalho: excluir',
      'settings.includeActivity': 'Copiar contexto: incluir atividade do agente',
      'settings.cancel': 'Cancelar',
      'settings.cancelTooltip': 'Fechar sem salvar',
      'settings.save': 'Salvar',
      'settings.saveTooltip': 'Salvar configurações',
      'settings.hiddenChats': 'Conversas ocultas',
      'settings.restore': 'Restaurar',
      'settings.restoreTooltip': 'Tornar esta conversa visível novamente na lista',
      'shortcut.invalidKey': 'Use uma letra, número ou tecla F1–F12 com Ctrl, Alt, Shift ou Meta.',
      'shortcut.reserved': '{label} é reservado pelo navegador ou sistema operacional.',
      'chatId.dismiss': 'Dispensar esta sugestão de nome',
      'chatId.renameTitle': 'Renomear conversa para "{title}"',
      'chatId.renameId': 'Renomear conversa para [{id}]',
      'chatId.renameTitleTooltip': 'Usar o título sugerido pelo assistente: {title}',
      'chatId.renameIdTooltip': 'Definir o ID desta conversa como [{id}], mantendo o prefixo de emoji',
      'chatInfo.copied': '✓ Copiado',
      'chatInfo.copyTitle': 'Copiar título',
      'chatInfo.copyTitleLabel': 'Copiar título da conversa: {title}',
      'contextDialog.title': 'Contexto da conversa pronto',
      'contextDialog.copy': 'Copiar',
      'contextDialog.copyTooltip': 'Copiar o contexto para a área de transferência',
      'contextDialog.copiedToast': 'Copiado para a área de transferência.',
      'contextDialog.close': 'Fechar',
      'contextDialog.closeTooltip': 'Fechar esta janela',
      'export.roleUser': 'Usuário',
      'export.roleAssistant': 'Assistente',
      'export.mediaImage': 'Imagem',
      'export.mediaGeneric': 'Mídia',
      'export.empty': '(sem mensagens)',
      'copy.doneCopiedOne': 'Copiada 1 conversa, {messages} mensagens.',
      'copy.doneCopiedMany': 'Copiadas {count} conversas, {messages} mensagens.',
      'copy.donePreparedOne': 'Preparada 1 conversa, {messages} mensagens.',
      'copy.donePreparedMany': 'Preparadas {count} conversas, {messages} mensagens.',
      'copy.skippedSuffix': ' Não encontradas no Zapia: {missing}.',
      'batch.verbPrefixing': 'Prefixando',
      'batch.pastPrefixed': 'Prefixadas',
      'batch.verbDeleting': 'Excluindo',
      'batch.pastDeleted': 'Excluídas',
      'batch.summaryOne': '{pastTense} 1 conversa.',
      'batch.summaryMany': '{pastTense} {count} conversas.',
      'batch.summaryFailed': '{pastTense} {done} de {total}. Falha em: {names}{more}. {reason}',
      'batch.moreFailed': ' e mais {count}',
      'stale.titleNotFound': '(título não encontrado, id {shortId})',
      'stale.more': '… e mais {count}',
      'stale.confirmOne': '1 conversa ainda aparece no Zapia, mas não existe mais no servidor e não pode ser aberta ou excluída.{listed}\n\nRemover do cache local do Zapia neste navegador? Uma cópia de segurança ficará salva e a página será recarregada.',
      'stale.confirmMany': '{count} conversas ainda aparecem no Zapia, mas não existem mais no servidor e não podem ser abertas ou excluídas.{listed}\n\nRemover do cache local do Zapia neste navegador? Uma cópia de segurança ficará salva e a página será recarregada.',
      'recovery.slowLoad': '"{title}" está demorando para carregar no Zapia. Aguarde um instante e tente novamente.',
      'recovery.defaultChatName': 'Esta conversa',
      'recovery.confirmDelete': 'O Zapia não conseguiu carregar "{title}".\n\nDeseja tentar excluir esta conversa do Zapia?\n(Se não for possível excluir, ela será ocultada no Zapia Manager e os detalhes técnicos serão registrados no console.)',
      'recovery.deleted': '"{title}" excluída.',
      'recovery.hiddenAfterFailure': 'Não foi possível excluir "{title}" no Zapia. Ela foi ocultada no Zapia Manager e os detalhes foram salvos no console.',
      'error.chatHeaderTimeout': 'Não foi possível abrir esta conversa agora. Aguarde um instante e tente novamente.',
      'error.chatNotRendered': 'Não foi possível encontrar esta conversa na barra lateral. Atualize a lista e tente novamente.',
      'error.renameDialogUnavailable': 'Não foi possível concluir a renomeação agora. Tente abrir o menu da conversa e tentar novamente.',
      'error.waitTimeout': 'O Zapia demorou para responder. Aguarde um instante e tente novamente.',
      'error.sessionExpired': 'Sua sessão do Zapia precisa ser atualizada. Abra qualquer conversa e tente novamente.',
      'error.messagesHttpError': 'Não foi possível carregar as mensagens da conversa agora. Tente novamente em instantes.',
      'error.messagesCursorLoop': 'Não foi possível carregar o histórico completo desta conversa. Tente novamente em instantes.',
      'error.apiSessionMissing': 'O Zapia ainda não carregou os dados da sessão. Abra qualquer conversa e tente novamente.',
      'error.selectedChatsNotFound': 'Nenhuma das conversas selecionadas foi encontrada na lista atual do Zapia.',
      'error.chatTitleUnconfirmed': 'Não foi possível confirmar o título da conversa. A exclusão foi bloqueada por segurança.',
      'error.duplicateChatOpenFailed': 'Não foi possível abrir "{title}" diretamente porque existe outra conversa com o mesmo título.',
      'error.scanInProgress': 'Aguarde a lista de conversas terminar de carregar.',
      'error.actionInProgress': 'Aguarde a ação atual terminar antes de iniciar outra.',
      'error.noChatsSelected': 'Selecione pelo menos uma conversa.',
      'error.nativeDialogOpen': 'Conclua ou cancele a janela aberta do Zapia antes de excluir outra conversa.',
      'error.settingsInvalidEmojis': 'Use dois emojis diferentes para os prefixos.',
      'error.settingsInvalidShortcuts': 'Use atalhos válidos e diferentes entre si.',
      'error.cacheCleanFailed': 'Não foi possível limpar o cache local do Zapia agora. Recarregue a página e tente novamente.',
      'error.copyTitleFailed': 'Não foi possível copiar o título da conversa.',
      'error.copySelectionFailed': 'Não foi possível copiar o texto selecionado.',
      'error.generic': 'Não foi possível concluir a ação agora. Aguarde um instante e tente novamente.',
    }),
    en: Object.freeze({
      'panel.title': 'Chats',
      'panel.loading': 'Loading…',
      'panel.selected': '{count} selected',
      'panel.selectedOne': '1 selected',
      'panel.filteredCount': '{shown} of {total}',
      'panel.settingsTooltip': 'Settings',
      'panel.expand': 'Expand chat panel',
      'panel.minimize': 'Minimize chat panel',
      'panel.staleOne': '1 chat no longer exists on Zapia and cannot open.',
      'panel.staleMany': '{count} chats no longer exist on Zapia and cannot open.',
      'panel.cleanUp': 'Clean up',
      'panel.cleanUpTooltip': 'Remove these chats from the Zapia cache stored in this browser',
      'panel.searchPlaceholder': 'Search chats',
      'panel.searchLabel': 'Search chats',
      'panel.searchClear': 'Clear search',
      'panel.refresh': 'Refresh the complete chat list',
      'panel.filterUnprefixed': 'Show only chats without a prefix while keeping pinned chats',
      'panel.filterNumbered': 'Show chats with a numeric [id]',
      'panel.filterPrefixFirst': 'Show chats with the first emoji',
      'panel.filterPrefixSecond': 'Show chats with the second emoji',
      'panel.filterUnread': 'Show only chats with unread messages',
      'panel.filtersAndPriorities': 'Filters and priorities',
      'panel.filtersAndPrioritiesActive': 'Filters and priorities • active',
      'panel.prioritizeAgents': 'Prioritize agents and skills ({emoji})',
      'panel.prioritizeIds': 'Prioritize pending IDs',
      'panel.hideCompleted': 'Hide completed ({emoji})',
      'panel.loadingChats': 'Loading chats…',
      'panel.noChats': 'No chats found.',
      'panel.selectChat': 'Select {title}',
      'panel.openChat': 'Open {title}',
      'panel.moreActions': 'More actions for {title}',
      'panel.replying': 'Zapia is replying',
      'panel.unreadOne': '1 unread message',
      'panel.unreadMany': '{count} unread messages',
      'panel.batchPrefix': '{emoji} Prefix ({shortcut})',
      'panel.batchPrefixFirstTooltip': 'Apply the first prefix to selected chats',
      'panel.batchPrefixSecondTooltip': 'Apply the second prefix to selected chats',
      'panel.batchDelete': 'Delete ({shortcut})',
      'panel.batchDeleteTooltip': 'Delete selected chats',
      'panel.clearSelection': 'Clear selection',
      'panel.clearSelectionTooltip': 'Clear chat selection',
      'panel.copyContext': 'Copy context',
      'panel.copyingContext': 'Copying {progress}…',
      'panel.copyContextTooltip': 'Copy the title and full conversation of the selected chats to the clipboard',
      'menu.rename': 'Rename',
      'menu.renameTooltip': 'Rename chat',
      'menu.prefix': '{emoji} Prefix',
      'menu.prefixTooltip': 'Prefix with {emoji}',
      'menu.delete': 'Delete',
      'menu.deleteTooltip': 'Delete chat',
      'settings.title': 'Settings',
      'settings.language': 'Language',
      'settings.languageAuto': 'Automatic',
      'settings.languagePtBr': 'Português (Brasil)',
      'settings.languageEn': 'English',
      'settings.languageHint': 'Automatic default or Português (Brasil)',
      'settings.firstPrefix': 'First prefix emoji',
      'settings.secondPrefix': 'Second prefix emoji',
      'settings.shortcutFirstPrefix': 'Shortcut: first prefix',
      'settings.shortcutSecondPrefix': 'Shortcut: second prefix',
      'settings.shortcutDelete': 'Shortcut: delete',
      'settings.includeActivity': 'Copy context: include agent activity',
      'settings.cancel': 'Cancel',
      'settings.cancelTooltip': 'Close without saving',
      'settings.save': 'Save',
      'settings.saveTooltip': 'Save settings',
      'settings.hiddenChats': 'Hidden chats',
      'settings.restore': 'Restore',
      'settings.restoreTooltip': 'Make this chat visible in catalogue',
      'shortcut.invalidKey': 'Use a letter, number, or F1–F12 key together with Ctrl, Alt, Shift, or Meta.',
      'shortcut.reserved': '{label} is reserved by the browser or operating system.',
      'chatId.dismiss': 'Dismiss this rename suggestion',
      'chatId.renameTitle': 'Rename chat to "{title}"',
      'chatId.renameId': 'Rename chat to [{id}]',
      'chatId.renameTitleTooltip': 'Use the title the assistant suggested: {title}',
      'chatId.renameIdTooltip': 'Set the id of this chat to [{id}], keeping its emoji prefix',
      'chatInfo.copied': '✓ Copied',
      'chatInfo.copyTitle': 'Copy title',
      'chatInfo.copyTitleLabel': 'Copy chat title: {title}',
      'contextDialog.title': 'Chat context ready',
      'contextDialog.copy': 'Copy',
      'contextDialog.copyTooltip': 'Copy the context to the clipboard',
      'contextDialog.copiedToast': 'Copied to the clipboard.',
      'contextDialog.close': 'Close',
      'contextDialog.closeTooltip': 'Close this window',
      'export.roleUser': 'User',
      'export.roleAssistant': 'Assistant',
      'export.mediaImage': 'Image',
      'export.mediaGeneric': 'Media',
      'export.empty': '(no messages)',
      'copy.doneCopiedOne': 'Copied 1 chat, {messages} messages.',
      'copy.doneCopiedMany': 'Copied {count} chats, {messages} messages.',
      'copy.donePreparedOne': 'Prepared 1 chat, {messages} messages.',
      'copy.donePreparedMany': 'Prepared {count} chats, {messages} messages.',
      'copy.skippedSuffix': ' Not found in Zapia: {missing}.',
      'batch.verbPrefixing': 'Prefixing',
      'batch.pastPrefixed': 'Prefixed',
      'batch.verbDeleting': 'Deleting',
      'batch.pastDeleted': 'Deleted',
      'batch.summaryOne': '{pastTense} 1 chat.',
      'batch.summaryMany': '{pastTense} {count} chats.',
      'batch.summaryFailed': '{pastTense} {done} of {total}. Failed: {names}{more}. {reason}',
      'batch.moreFailed': ' and {count} more',
      'stale.titleNotFound': '(title not found, id {shortId})',
      'stale.more': '… and {count} more',
      'stale.confirmOne': '1 chat is still listed by Zapia but does not exist on its servers, so it cannot open or be deleted.{listed}\n\nRemove it from the Zapia cache stored in this browser? A backup is kept in this browser\'s local storage and the page will reload.',
      'stale.confirmMany': '{count} chats are still listed by Zapia but do not exist on its servers, so they cannot open or be deleted.{listed}\n\nRemove them from the Zapia cache stored in this browser? A backup is kept in this browser\'s local storage and the page will reload.',
      'recovery.slowLoad': '"{title}" is taking long to load in Zapia. Wait a moment and try again.',
      'recovery.defaultChatName': 'This chat',
      'recovery.confirmDelete': 'Zapia could not load "{title}".\n\nDo you want to try deleting it from Zapia?\n(If Zapia cannot delete this chat, it will be hidden in Zapia Manager and diagnostic details will be logged in the console for Zapia support.)',
      'recovery.deleted': 'Deleted "{title}".',
      'recovery.hiddenAfterFailure': 'Zapia could not delete "{title}". It has been hidden in Zapia Manager and diagnostic details were logged to the console.',
      'error.chatHeaderTimeout': 'Could not open this chat right now. Wait a moment and try again.',
      'error.chatNotRendered': 'Could not find this chat in the sidebar. Refresh the list and try again.',
      'error.renameDialogUnavailable': 'Could not complete the rename right now. Try opening the chat menu and trying again.',
      'error.waitTimeout': 'Zapia took too long to respond. Wait a moment and try again.',
      'error.sessionExpired': 'Your Zapia session needs a refresh. Open any chat and try again.',
      'error.messagesHttpError': 'Could not load messages for this chat right now. Try again in a moment.',
      'error.messagesCursorLoop': 'Could not load the full history for this chat. Try again in a moment.',
      'error.apiSessionMissing': 'Zapia has not loaded session data yet. Open any chat and try again.',
      'error.selectedChatsNotFound': 'None of the selected chats were found in the current Zapia chat list.',
      'error.chatTitleUnconfirmed': 'Could not confirm the chat title. Deletion was blocked for safety.',
      'error.duplicateChatOpenFailed': 'Could not open "{title}" directly because another chat shares the same title.',
      'error.scanInProgress': 'Wait for the chat list to finish loading.',
      'error.actionInProgress': 'Wait for the current action to finish.',
      'error.noChatsSelected': 'Select at least one chat.',
      'error.nativeDialogOpen': 'Finish or cancel the open Zapia dialog before deleting another chat.',
      'error.settingsInvalidEmojis': 'Use two different emojis for the prefixes.',
      'error.settingsInvalidShortcuts': 'Use valid shortcuts that differ from one another.',
      'error.cacheCleanFailed': 'Could not clean the local Zapia cache right now. Reload the page and try again.',
      'error.copyTitleFailed': 'Could not copy the chat title.',
      'error.copySelectionFailed': 'Could not copy the selected text.',
      'error.generic': 'Could not complete this action right now. Wait a moment and try again.',
    }),
  });

  function normalizeLocaleTag(tag) {
    const raw = String(tag ?? '').trim().toLowerCase();
    if (!raw) return null;
    if (/^pt(?:[-_]|$)/u.test(raw)) return 'pt-BR';
    if (/^en(?:[-_]|$)/u.test(raw)) return 'en';
    return null;
  }

  function resolveLocale(preference, hostLang, browserLang) {
    if (preference === 'pt-BR' || preference === 'en') return preference;
    return normalizeLocaleTag(hostLang) ?? normalizeLocaleTag(browserLang) ?? 'pt-BR';
  }

  function detectHostLang() {
    if (typeof document === 'undefined') return 'pt-BR';
    const docLang = normalizeLocaleTag(document.documentElement?.lang);
    if (docLang === 'pt-BR') return 'pt-BR';
    if (document.querySelector?.('flt-semantics[aria-label="Menu de navegação"]')) return 'pt-BR';
    return docLang ?? 'pt-BR';
  }

  function activeLocale() {
    const browserLang = typeof navigator !== 'undefined' ? navigator.language : '';
    return resolveLocale(preferences.locale, detectHostLang(), browserLang);
  }

  function t(key, vars = {}, locale = activeLocale()) {
    const table = MESSAGES[locale] ?? MESSAGES['pt-BR'];
    const template = table?.[key] ?? MESSAGES['pt-BR']?.[key] ?? key;
    if (!vars || typeof vars !== 'object') return template;
    return template.replace(/\{([a-zA-Z0-9_]+)\}/gu, (match, name) => (
      Object.prototype.hasOwnProperty.call(vars, name) && vars[name] !== undefined
        ? String(vars[name])
        : match
    ));
  }

  function createCodedError(code, message, details = {}) {
    const error = new Error(message);
    error.code = code;
    if (details && Object.keys(details).length) error.details = details;
    return error;
  }

  const ERROR_CODE_TO_MESSAGE_KEY = Object.freeze({
    CHAT_HEADER_TIMEOUT: 'error.chatHeaderTimeout',
    CHAT_NOT_RENDERED: 'error.chatNotRendered',
    RENAME_DIALOG_UNAVAILABLE: 'error.renameDialogUnavailable',
    WAIT_TIMEOUT: 'error.waitTimeout',
    SESSION_EXPIRED: 'error.sessionExpired',
    MESSAGES_HTTP_ERROR: 'error.messagesHttpError',
    MESSAGES_CURSOR_LOOP: 'error.messagesCursorLoop',
    API_SESSION_MISSING: 'error.apiSessionMissing',
    SELECTED_CHATS_NOT_FOUND: 'error.selectedChatsNotFound',
    CHAT_TITLE_UNCONFIRMED: 'error.chatTitleUnconfirmed',
    DUPLICATE_CHAT_OPEN_FAILED: 'error.duplicateChatOpenFailed',
    SCAN_IN_PROGRESS: 'error.scanInProgress',
    ACTION_IN_PROGRESS: 'error.actionInProgress',
    NO_CHATS_SELECTED: 'error.noChatsSelected',
    NATIVE_DIALOG_OPEN: 'error.nativeDialogOpen',
    SETTINGS_INVALID_EMOJIS: 'error.settingsInvalidEmojis',
    SETTINGS_INVALID_SHORTCUTS: 'error.settingsInvalidShortcuts',
    CACHE_CLEAN_FAILED: 'error.cacheCleanFailed',
  });

  function formatUserError(error, locale = activeLocale()) {
    const key = error?.code ? ERROR_CODE_TO_MESSAGE_KEY[error.code] : null;
    if (key) return t(key, error.details ?? {}, locale);
    return t('error.generic', {}, locale);
  }

  const CHAT_ROW_SELECTORS = [
    'a[href*="/chat/"]',
    '[data-testid*="chat-item" i]',
    '[data-testid*="conversation-item" i]',
    '[role="listitem"][data-chat-id]',
    'flt-semantics[role="button"]',
  ];

  const NAVIGATION_ACTION_LABELS = new Set([
    'Novo Chat',
    'Novo chat',
    'Buscar',
    'Artefatos',
    'Rotinas',
    'Agendados',
    'Radar',
    'Conectar',
    'Conectores',
    'Ganhe',
    'Compartilhe e ganhe',
    'Indique e ganhe',
    'Fixados',
    'Conversas',
    'Abrir notificações',
  ]);

  const PRIMARY_NAVIGATION_LABELS = new Set([
    'Novo Chat',
    'Novo chat',
    'Buscar',
    'Artefatos',
    'Rotinas',
    'Agendados',
    'Radar',
    'Conectar',
    'Conectores',
    'Ganhe',
    'Compartilhe e ganhe',
    'Indique e ganhe',
  ]);
  const NEW_CHAT_LABEL_PATTERN = /^novo chat$/iu;
  const PROMO_NAVIGATION_PATTERN = /^(?:ganhe o zapia pro\b|ganhe$)/iu;
  const RADAR_NAVIGATION_PATTERN = /^Radar(?:\s+\d+(?:\s+não\s+lidas?)?)?$/u;

  const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/u;
  const MENU_BUTTON_PATTERN = /^(?:menu|more|options|opções|mais ações|actions)$/i;
  const DELETE_PATTERN = /(?:excluir|apagar|deletar|delete|remove)/i;
  const MENU_RENAME_ACTION = /^(?:renomear|rename)$/i;
  const MENU_DELETE_ACTION = /^(?:excluir|delete)$/i;
  const HOVER_ACTION_PATTERN = /^(?:mais ações(?:\s+para\b.*)?|more actions(?:\s+for\b.*)?)$/iu;

  const selectedChatIds = new Set();
  let deletionQueue = [];
  let batchProgress = '';
  let catalogueSearchOpen = false;
  let catalogueSearchQuery = '';
  const HEADER_CLIP_TOP = 50;
  const FALLBACK_SIDEBAR_TOP = 320;
  const PROFILE_SAFE_BOTTOM_GUTTER = 80;
  const PROFILE_BAR_PADDING = 20;
  let observerScheduled = false;
  let settingsOpen = false;

  function normalizeSpace(value) {
    return String(value ?? '').replace(/\s+/gu, ' ').trim();
  }

  function isPrimaryNavigationLabel(label) {
    const normalized = normalizeSpace(label);
    return PRIMARY_NAVIGATION_LABELS.has(normalized)
      || PROMO_NAVIGATION_PATTERN.test(normalized)
      || RADAR_NAVIGATION_PATTERN.test(normalized);
  }

  function isNewChatLabel(label) {
    return NEW_CHAT_LABEL_PATTERN.test(normalizeSpace(label));
  }

  // Zapia words the Radar prompt differently across Portuguese locales.
  const RADAR_PROMPT_PATTERN = /^(?:Diz-me|Me diga) o que fazer$/u;

  const CHAT_HEADER_BOTTOM = 70;

  function isChatHeaderControl({ parentRole, rect, navRight }) {
    return parentRole !== 'group'
      && rect.left >= navRight
      && rect.top >= 0
      && rect.top < CHAT_HEADER_BOTTOM;
  }

  // The conversation body: right of the sidebar, below the header, above the composer.
  function isChatBodyPoint({ clientX, clientY, navRight, composerTop }) {
    return clientX >= navRight
      && clientY >= CHAT_HEADER_BOTTOM
      && clientY < composerTop;
  }

  function isMenuButtonLabel(label) {
    return MENU_BUTTON_PATTERN.test(normalizeSpace(label));
  }

  function isHoverActionLabel(label) {
    return HOVER_ACTION_PATTERN.test(normalizeSpace(label));
  }

  function isNavigationActionLabel(label) {
    const normalized = normalizeSpace(label);

    if (
      NAVIGATION_ACTION_LABELS.has(normalized)
      || PROMO_NAVIGATION_PATTERN.test(normalized)
      || RADAR_NAVIGATION_PATTERN.test(normalized)
    ) {
      return true;
    }

    return normalized.includes('Logo Zapia') || EMAIL_PATTERN.test(normalized);
  }

  function cleanChatTitle(text) {
    return text
      .replace(
        /\s*(?:Renomear|Excluir|Fixar|Desafixar|Reportar|Mais ações|Compartilhar|Ouvir|Boa Resposta|Resposta ruim|Editar|Opções|Menu|Share|Delete|Rename|Pin|Unpin|Options|\.\.\.)+$/gi,
        '',
      )
      .replace(/\s+\d+\s+não\s+lidas?$/iu, '')
      .trim();
  }

  function browserTabTitle(chatTitle) {
    const title = cleanChatTitle(normalizeSpace(chatTitle)).slice(0, 120);
    return title ? `${title} | Zapia` : 'Zapia';
  }

  function isChatHeaderGeometry(rect) {
    return Boolean(rect)
      && rect.left > 280
      && rect.top >= 0
      && rect.bottom <= 70
      && rect.width > 0
      && rect.height > 0;
  }

  function isChatInfoPath(pathname) {
    return pathname === '/chat-info';
  }

  function pointInRect(rect, clientX, clientY) {
    return clientX >= rect.left
      && clientX <= rect.right
      && clientY >= rect.top
      && clientY <= rect.bottom;
  }

  function selectedChatTextForCopy({ pathname, text, rect, navRight, composerTop }) {
    if (pathname !== '/chat' || !text.trim() || !rect) return null;
    const clientX = rect.left + rect.width / 2;
    const clientY = rect.top + rect.height / 2;
    return isChatBodyPoint({ clientX, clientY, navRight, composerTop }) ? text : null;
  }

  function configuredPrefixes() {
    return [
      ...new Set([
        ...DEFAULT_PREFERENCES.prefixes,
        ...preferences.prefixes,
      ]),
    ].map((emoji) => `${emoji} `);
  }

  function stripManagedPrefix(title) {
    const escaped = configuredPrefixes()
      .map((prefix) => prefix.trim().replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'))
      .join('|');

    return String(title ?? '').replace(
      new RegExp(`^(?:${escaped})\\uFE0F?\\s*`, 'u'),
      '',
    );
  }

  function withPrefix(title, prefix) {
    if (!configuredPrefixes().includes(prefix)) {
      throw new Error(`Unsupported Zapia label: ${prefix}`);
    }

    return `${prefix}${stripManagedPrefix(title).trimStart()}`;
  }

  // Leading id of a title: `[5] Name` or `✔ [5] Name` (managed prefix first, then the id).
  function chatIdFromTitle(title) {
    const escaped = configuredPrefixes()
      .map((prefix) => prefix.trim().replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'))
      .join('|');
    const match = new RegExp(`^(?:(?:${escaped})\\uFE0F?\\s*)?\\[(\\d{1,4})\\]`, 'u').exec(String(title ?? '').trimStart());
    return match ? match[1] : null;
  }

  // Sets the leading id, keeping any managed prefix in front: `✔ [4] Name` -> `✔ [7] Name`.
  function withChatId(title, id) {
    const escaped = configuredPrefixes()
      .map((prefix) => prefix.trim().replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'))
      .join('|');
    const match = new RegExp(`^((?:${escaped})\\uFE0F?\\s*)?(?:\\[\\d{1,4}\\]\\s*)?([\\s\\S]*)$`, 'u')
      .exec(String(title ?? '').trimStart());
    const lead = match?.[1] ? match[1].replace(/\s*$/u, ' ') : '';
    return `${lead}[${id}] ${(match?.[2] ?? '').trimStart()}`.trimEnd();
  }

  // Texts in on-screen order, top to bottom. The most recent `[number]` wins: the last text
  // that contains one, and the last number inside it.
  function latestChatIdMention(texts) {
    for (let index = texts.length - 1; index >= 0; index -= 1) {
      const ids = [...String(texts[index] ?? '').matchAll(/\[(\d{1,4})\]/gu)];
      if (ids.length) return ids.at(-1)[1];
    }
    return null;
  }

  // A title the assistant proposes for the conversation, e.g.
  //   Título sugerido para esta conversa: **[1] Seminário | Psicologia**
  // The title is the bold text, and the words right before it must say it is a suggestion
  // (not just any bold text, such as the title of a task that was updated).
  function suggestedTitleFromText(text) {
    const source = String(text ?? '');
    let found = null;
    for (const match of source.matchAll(/\*\*([^*\n]{3,200}?)\*\*/gu)) {
      const before = source.slice(Math.max(0, match.index - 160), match.index);
      const sentence = before.split(/\n|[.!?]\s/u).pop();
      if (/(?:t[ií]tulo|nome|renomear)/iu.test(sentence) && /(?:sugeri|sugest|sugiro|recomend)/iu.test(sentence)) {
        const raw = match[1].trim();
        const wrapped = /^["“”'‘’][\s\S]*["“”'‘’]$/u.test(raw) && raw.length > 2 ? raw.slice(1, -1) : raw;
        const title = wrapped.replace(/[.:;]+$/u, '').trim();
        if (title.length >= 3) found = title;
      }
    }
    return found;
  }

  // Texts newest first; the first one that suggests a title wins.
  function latestTitleSuggestion(texts) {
    for (const text of texts) {
      const title = suggestedTitleFromText(text);
      if (title) return title;
    }
    return null;
  }

  function sameChatTitle(current, suggested) {
    const plain = (value) => normalizeEmoji(stripManagedPrefix(String(value ?? '').trimStart())).replace(/\s+/gu, ' ').trim();
    return plain(current) === plain(suggested);
  }

  // The managed emoji prefix of the current title stays in front of the suggested title.
  function withSuggestedTitle(current, suggested) {
    if (stripManagedPrefix(suggested) !== suggested) return suggested.trim();
    const trimmed = String(current ?? '').trimStart();
    const lead = trimmed.slice(0, trimmed.length - stripManagedPrefix(trimmed).length);
    return `${lead ? lead.replace(/\s*$/u, ' ') : ''}${suggested.trim()}`;
  }

  function normalizeEmoji(value) {
    return String(value ?? '').replace(/\uFE0F/gu, '');
  }

  function chatMatchesFilter(title, filter, prefixes) {
    const plain = normalizeEmoji(title).trimStart();

    if (filter === 'numbered') {
      const prefix = [...DEFAULT_PREFERENCES.prefixes, ...prefixes]
        .map(normalizeEmoji)
        .find((emoji) => plain.startsWith(emoji));
      return /^\[\d+\]/u.test((prefix ? plain.slice(prefix.length) : plain).trimStart());
    }

    const index = filter === 'prefix-0' ? 0 : filter === 'prefix-1' ? 1 : -1;

    return index >= 0
      && plain.startsWith(normalizeEmoji(prefixes[index]));
  }

  function filterChats(chats, filters, prefixes) {
    if (!filters.size) return chats;

    return chats.filter(({ title }) =>
      [...filters].some((filter) => chatMatchesFilter(title, filter, prefixes)),
    );
  }

  function normalizeSearchText(value) {
    return normalizeSpace(value)
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLocaleLowerCase();
  }

  function filterChatsByQuery(chats, query) {
    const normalizedQuery = normalizeSearchText(query);
    if (!normalizedQuery) return chats;
    return chats.filter(({ title }) => normalizeSearchText(title).includes(normalizedQuery));
  }

  function catalogueView(chats, filters, prefixes, view) {
    const groups = [[], [], [], []];
    const promoted = !view.onlyUnprefixed && (view.prioritizeAgents || view.prioritizeIds);
    // "unread" narrows whatever else is shown; the other filters are alternatives to one another.
    const unreadOnly = filters.has('unread');
    const typeFilters = new Set([...filters].filter((filter) => filter !== 'unread'));
    const byFilter = new Set(filterChats(chats, typeFilters, prefixes));
    for (const chat of chats) {
      const completed = chatMatchesFilter(chat.title, 'prefix-0', prefixes);
      const agent = chatMatchesFilter(chat.title, 'prefix-1', prefixes);
      const numbered = chatMatchesFilter(chat.title, 'numbered', prefixes);
      const unprefixed = chat.pinned || !(completed || agent || numbered);
      if (typeFilters.size || view.onlyUnprefixed) {
        const shown = (typeFilters.size > 0 && byFilter.has(chat))
          || (view.onlyUnprefixed && unprefixed);
        if (!shown) continue;
      }
      if (unreadOnly && !(chat.unread > 0 || chat.pending)) continue;
      // Asking explicitly for completed or unread chats beats the option that hides completed ones.
      if (view.hideCompleted && completed && !typeFilters.has('prefix-0') && !unreadOnly) continue;
      const rank = !promoted ? 0 : chat.pinned ? 0
        : view.prioritizeAgents && agent ? 1
          : view.prioritizeIds && numbered && !completed ? 2 : 3;
      groups[rank].push(chat);
    }
    return groups.flat();
  }

  function excludeHiddenChats(chats, hiddenChats = preferences.hiddenChats) {
    const hiddenIds = new Set((hiddenChats ?? []).map((item) => (typeof item === 'string' ? item : item.id)));
    return chats.filter((chat) => !hiddenIds.has(chat.id));
  }

  const SPECIAL_THREAD_KEY = /^ape@(?:home|notifications)_/u;
  const THREAD_LIST_PARAMS = new Set([
    'limit', 'before', 'has_unread', 'contact_number', 'device_id', 'user_email', 'auth_token',
  ]);

  function matchKey(text) {
    return String(text).normalize('NFC').replace(/\uFE0F/gu, '').replace(/\s+/gu, ' ').trim();
  }

  // pages: [{ before, nextCursor, hasMore, threads: [{ id, label }] }]. Returns the
  // full server thread list (Map id -> thread) only when the page chain from the
  // first page to a page with hasMore=false was observed without gaps.
  function threadListFromPages(pages) {
    const byCursor = new Map(pages.map((page) => [page.before, page]));
    const visited = new Set();
    const threads = new Map();
    let cursor = null;

    for (;;) {
      if (visited.has(cursor)) return null;
      visited.add(cursor);
      const page = byCursor.get(cursor);
      if (!page) return null;
      for (const thread of page.threads) threads.set(thread.id, thread);
      if (!page.hasMore) return threads;
      if (!page.nextCursor) return null;
      cursor = page.nextCursor;
    }
  }

  // Cached thread keys that the server no longer lists. The special home and
  // notifications threads are not part of the regular list and are never stale.
  function findStaleThreadIds(cacheKeys, serverIds) {
    if (!(serverIds?.size > 0)) return [];
    return cacheKeys.filter((key) =>
      typeof key === 'string'
      && key.startsWith('ape@')
      && !SPECIAL_THREAD_KEY.test(key)
      && !serverIds.has(key));
  }

  const MEDIA_MESSAGE_TYPES = new Set(['IMAGE', 'MEDIA']);

  // Pages arrive newest first and overlap at their boundaries.
  function mergeMessagePages(pages) {
    const byId = new Map();
    for (const page of pages) {
      for (const message of page) byId.set(message.message_id, message);
    }
    return [...byId.values()].sort((a, b) => a.sequence - b.sequence);
  }

  function formatMessageTimestamp(iso) {
    const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/u.exec(iso ?? '');
    return match ? `${match[1]} ${match[2]} UTC` : '';
  }

  // Conversation (text and media) always; agent activity (tool calls, cards,
  // drafts, intermediate notes) only on request. Returns null when skipped.
  function formatMessage(message, includeActivity, locale = 'en') {
    const type = message.message_type;
    const isMedia = MEDIA_MESSAGE_TYPES.has(type);
    if (type !== 'TEXT' && !isMedia && !includeActivity) return null;

    const time = formatMessageTimestamp(message.created_at);
    const roleLabel = message.role === 'user'
      ? t('export.roleUser', {}, locale)
      : t('export.roleAssistant', {}, locale);
    const header = `**${roleLabel}**${time ? ` · ${time}` : ''}`;
    const text = typeof message.content === 'string' ? message.content.trim() : '';
    let body;

    if (type === 'TEXT') {
      body = text;
    } else if (isMedia) {
      const caption = text || (typeof message.caption === 'string' ? message.caption.trim() : '');
      const mediaLabel = type === 'IMAGE'
        ? t('export.mediaImage', {}, locale)
        : t('export.mediaGeneric', {}, locale);
      body = [
        `[${mediaLabel}${message.file_name ? `: ${message.file_name}` : ''}]`,
        caption,
      ].filter(Boolean).join('\n');
    } else {
      body = `[${type}] ${text}`.trim();
    }

    return `${header}\n${body}`;
  }

  function formatChatContext(title, messages, includeActivity = false, locale = 'en') {
    const rendered = messages
      .map((message) => formatMessage(message, includeActivity, locale))
      .filter((entry) => entry !== null);
    return {
      count: rendered.length,
      text: `# ${title}\n\n${rendered.length ? rendered.join('\n\n') : t('export.empty', {}, locale)}`,
    };
  }

  function buildSupportDiagnosticPayload(error, context = {}) {
    return {
      timestamp: new Date().toISOString(),
      error: error?.message ?? String(error),
      errorCode: error?.code ?? null,
      chatId: context.id ?? null,
      chatTitle: context.title ?? null,
      currentUrl: context.url ?? null,
      userAgent: context.userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : null),
      instructions: 'Provide this payload to Zapia support to report an unrecoverable/unavailable chat thread.',
    };
  }

  function isUnavailableChatError(error) {
    if (!error) return false;
    if (error.code === 'CHAT_HEADER_TIMEOUT' || error.code === 'CHAT_NOT_RENDERED') {
      return true;
    }
    const message = error?.message ?? '';
    return message === 'Zapia did not expose the selected chat header.'
      || message.startsWith('Zapia did not render chat ');
  }

  // Deleting is only ever offered for a chat the server says does not exist (404). A chat that is
  // merely slow to open, or whose state is unknown, gets a warning instead.
  function shouldOfferChatDeletion(messagesStatus) {
    return messagesStatus === 404;
  }

  function pinnedBetweenSections(position, start, end) {
    return Number.isFinite(start) && Number.isFinite(end) && position >= start && position < end;
  }

  function selectedChats(chats, ids) {
    return chats.filter((chat) => ids.has(chat.id));
  }

  function assertChatTitle(title) {
    if (!title) {
      throw createCodedError('CHAT_TITLE_UNCONFIRMED', 'Unable to confirm the chat title. Deletion blocked.');
    }
  }

  function mergeChatList(existing, found) {
    const result = [...existing];
    let anchor = -1;

    for (const chat of found) {
      const at = result.findIndex(({ id }) => id === chat.id);

      if (at >= 0) {
        // Keep what only the server list knows (thread id), refresh what the sidebar shows.
        result[at] = { ...result[at], ...chat };
        anchor = at;
        continue;
      }

      let position = anchor + 1;
      if (!chat.pinned) {
        // A chat that is not pinned never goes inside the pinned block at the top.
        const firstUnpinned = result.findIndex((other) => !other.pinned);
        position = Math.max(position, firstUnpinned < 0 ? result.length : firstUnpinned);
      }
      result.splice(position, 0, chat);
      anchor = position;
    }

    return result;
  }

  function withoutChatId(chats, id) {
    return chats.filter((chat) => chat.id !== id);
  }


  function canActivateDeleteCandidate({ containerRole, label }) {
    return containerRole === 'menu'
      && DELETE_PATTERN.test(normalizeSpace(label));
  }

  function shortcutLabel(shortcut) {
    const key = shortcut.code
      .replace(/^Key/u, '')
      .replace(/^Digit/u, '');

    return [
      shortcut.ctrlKey && 'Ctrl',
      shortcut.altKey && 'Alt',
      shortcut.shiftKey && 'Shift',
      shortcut.metaKey && 'Meta',
      key,
    ]
      .filter(Boolean)
      .join('+');
  }

  function isShortcut(shortcut) {
    return shortcut
      && typeof shortcut.code === 'string'
      && /^(?:Key[A-Z]|Digit[0-9]|F(?:[1-9]|1[0-2]))$/u.test(shortcut.code)
      && Boolean(
        shortcut.ctrlKey
        || shortcut.altKey
        || shortcut.shiftKey
        || shortcut.metaKey,
      );
  }

  function currentChatShortcut(event) {
    if (event.repeat) return null;

    for (const [action, shortcut] of Object.entries(preferences.shortcuts)) {
      if (
        shortcut.code === event.code
        && shortcut.altKey === event.altKey
        && shortcut.ctrlKey === event.ctrlKey
        && shortcut.metaKey === event.metaKey
      ) {
        if (shortcut.shiftKey === event.shiftKey || (shortcut.altKey && !shortcut.ctrlKey && !shortcut.metaKey)) {
          return action;
        }
      }
    }

    return null;
  }

  function selectRootChatRows(candidates) {
    return candidates.filter((row) =>
      !candidates.some((other) => other !== row && other.contains(row)),
    );
  }

  function isManagedNode(node) {
    const element = node?.nodeType === 1 ? node : node?.parentElement;

    return Boolean(
      element?.closest?.('[data-zapia-manager-control]'),
    );
  }

  function needsRemount(records) {
    return records.some((record) => {
      if (isManagedNode(record.target)) return false;

      const changedNodes = [
        ...record.addedNodes,
        ...record.removedNodes,
      ];

      return changedNodes.some((node) => !isManagedNode(node));
    });
  }

  function shouldShowChatManager(chatRows) {
    return chatRows.length > 0;
  }

  function requestZapiaCacheRecovery(storage) {
    const recoveryMarker = 'zapia_manager_cache_recovery_v1';
    const zapiaMarker = 'zapia_cache_flushed_v7';

    try {
      if (storage.getItem(recoveryMarker)) return false;

      storage.setItem(recoveryMarker, '1');
      storage.removeItem(zapiaMarker);

      return true;
    } catch {
      return false;
    }
  }

  function loadPreferences(storage) {
    try {
      const stored = JSON.parse(
        storage.getItem(PREFERENCES_STORAGE_KEY) || 'null',
      );

      if (
        !stored
        || !Array.isArray(stored.prefixes)
        || stored.prefixes.length !== 2
      ) {
        return structuredClone(DEFAULT_PREFERENCES);
      }

      const prefixes = stored.prefixes.map((emoji) => String(emoji).trim());
      const shortcuts = stored.shortcuts;

      if (
        prefixes.some((emoji) => !emoji || emoji.length > 16)
        || new Set(prefixes).size !== 2
        || !Object.values(shortcuts || {}).every(isShortcut)
        || Object.keys(shortcuts || {}).length !== 3
      ) {
        return structuredClone(DEFAULT_PREFERENCES);
      }

      const locale = LOCALE_PREFERENCES.includes(stored.locale) ? stored.locale : DEFAULT_PREFERENCES.locale;
      const view = Object.fromEntries(Object.keys(DEFAULT_PREFERENCES.view)
        .map((key) => [key, stored.view?.[key] === true]));
      const panel = { minimized: stored.panel?.minimized === true };
      const copy = { includeActivity: stored.copy?.includeActivity === true };
      const hiddenChats = Array.isArray(stored.hiddenChats)
        ? stored.hiddenChats
            .map((item) => (typeof item === 'string' ? { id: item, title: item } : item))
            .filter((item) => item?.id && typeof item.id === 'string')
        : [];
      return { locale, prefixes, shortcuts, view, panel, copy, hiddenChats };
    } catch {
      return structuredClone(DEFAULT_PREFERENCES);
    }
  }

  function savePreferences(next, storage) {
    preferences = loadPreferences({
      getItem: () => JSON.stringify(next),
    });

    storage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify(preferences),
    );
  }

  function parseShortcut(value) {
    const parts = String(value ?? '')
      .split('+')
      .map((part) => part.trim())
      .filter(Boolean);

    const key = parts.pop()?.toUpperCase();

    const code = /^[A-Z]$/u.test(key)
      ? `Key${key}`
      : /^[0-9]$/u.test(key)
        ? `Digit${key}`
        : /^F(?:[1-9]|1[0-2])$/u.test(key)
          ? key
          : null;

    const shortcut = {
      ctrlKey: parts.some((part) => /^ctrl$/i.test(part)),
      altKey: parts.some((part) => /^alt$/i.test(part)),
      shiftKey: parts.some((part) => /^shift$/i.test(part)),
      metaKey: parts.some((part) => /^meta$/i.test(part)),
      code,
    };

    return isShortcut(shortcut) ? shortcut : null;
  }

  function shouldPassThroughShortcutKey(event) {
    if (!event) return false;
    const key = typeof event.key === 'string' ? event.key : '';
    const code = typeof event.code === 'string' ? event.code : '';
    const hasPrimaryModifier = Boolean(
      event.ctrlKey || event.altKey || event.metaKey,
    );

    if (key === 'Tab' || code === 'Tab') {
      return !hasPrimaryModifier;
    }

    if (key === 'Escape' || code === 'Escape') {
      return !hasPrimaryModifier && !event.shiftKey;
    }

    return (
      key === 'Shift'
      || key === 'Control'
      || key === 'Alt'
      || key === 'Meta'
      || /^(?:Shift|Control|Alt|Meta)(?:Left|Right)$/u.test(code)
    );
  }

  function shortcutFromEvent(event) {
    return {
      ctrlKey: event.ctrlKey,
      altKey: event.altKey,
      shiftKey: event.shiftKey,
      metaKey: event.metaKey,
      code: event.code,
    };
  }

  function shortcutValidationError(shortcut, locale = activeLocale()) {
    if (!isShortcut(shortcut)) {
      return t('shortcut.invalidKey', {}, locale);
    }

    const label = shortcutLabel(shortcut);

    if (
      [
        'Alt+F4',
        'Ctrl+W',
        'Ctrl+T',
        'Ctrl+N',
        'Ctrl+R',
        'Ctrl+L',
        'Ctrl+Shift+W',
      ].includes(label)
    ) {
      return t('shortcut.reserved', { label }, locale);
    }

    return null;
  }

  function safeProfileTop(detectedProfileTop, height, gutter = PROFILE_SAFE_BOTTOM_GUTTER) {
    if (!Number.isFinite(height) || height <= 0) return 0;
    const detectedTop = Number.isFinite(detectedProfileTop) ? detectedProfileTop : height;
    return Math.min(detectedTop, Math.max(0, height - gutter));
  }

  function pointInChatViewport(viewport, clientX, clientY) {
    const rect = viewport?.navRect;
    return Boolean(
      rect
      && Number.isFinite(clientX)
      && Number.isFinite(clientY)
      && Number.isFinite(rect.left)
      && Number.isFinite(rect.right)
      && Number.isFinite(rect.top)
      && Number.isFinite(viewport.bottom)
      && clientX >= rect.left
      && clientX < rect.right
      && clientY >= rect.top
      && clientY < viewport.bottom,
    );
  }

  // A full-height, narrow Flutter splitter is the only geometry we use when the
  // native navigation semantics are absent. Its midpoint is the sidebar edge.
  function sidebarDividerGeometry(rect, width, height) {
    if (
      !rect
      || !Number.isFinite(width)
      || !Number.isFinite(height)
      || width < 640
      || height < 400
      || !Number.isFinite(rect.left)
      || !Number.isFinite(rect.right)
      || !Number.isFinite(rect.top)
      || !Number.isFinite(rect.bottom)
      || !Number.isFinite(rect.width)
      || rect.left < 0
      || rect.right > width
      || Math.abs(rect.right - rect.left - rect.width) > 1
      || rect.width < 6
      || rect.width > 16
      || rect.top > 1
      || rect.bottom < height - 1
    ) {
      return null;
    }
    const sidebarRight = rect.left + rect.width / 2;
    if (sidebarRight < 200 || sidebarRight > Math.min(360, width * 0.45)) return null;
    return {
      left: 0, top: 0, right: sidebarRight, bottom: height,
      width: sidebarRight, height,
    };
  }

  function shouldReleaseFlutterTapOverlay({
    rect, viewportWidth, viewportHeight, role, label, hasSidebarNavigation,
  }) {
    return !hasSidebarNavigation
      && !role
      && !label
      && rect
      && rect.left <= 1
      && rect.top <= 1
      && rect.right >= viewportWidth - 1
      && rect.bottom >= viewportHeight - 1;
  }

  function sidebarPlacement(nav, topOffset, profileTop, width, height) {
    if (!nav || topOffset === null || nav.left < 0 || nav.right > width || nav.width <= 0) return null;
    const top = Math.max(0, nav.top + topOffset);
    const bottom = Math.min(nav.bottom, profileTop, height);
    if (bottom <= top) return null;
    return { left: nav.left, top, width: nav.width, height: bottom - top, right: nav.right, bottom };
  }

  function radarNavigationDirection(key) {
    if (key === 'ArrowLeft') return 'previous';
    if (key === 'ArrowRight') return 'next';
    return null;
  }

  function radarKeyboardAction(key) {
    return radarNavigationDirection(key) || (key === 'Delete' ? 'discard' : null);
  }

  function isRadarNavigationCandidate({ candidate, card, direction, label }) {
    if (!candidate || !card || !direction) return false;
    const normalized = normalizeSpace(label);
    if (direction === 'previous' && /^(?:anterior|voltar|previous|back)$/iu.test(normalized)) return true;
    if (direction === 'next' && /^(?:pr[oó]xim[ao]|next|avançar|avancar)$/iu.test(normalized)) return true;

    const candidateCenter = (candidate.top + candidate.bottom) / 2;
    const cardCenter = (card.top + card.bottom) / 2;
    if (
      candidate.width > 120
      || candidate.height > 120
      || Math.abs(candidateCenter - cardCenter) > card.height / 2
    ) {
      return false;
    }

    if (direction === 'previous') {
      return candidate.right <= card.left && card.left - candidate.right <= 180;
    }

    return candidate.left >= card.right && candidate.left - card.right <= 180;
  }

  function rectanglesOverlap(first, second) {
    return first.left < second.right && first.right > second.left
      && first.top < second.bottom && first.bottom > second.top;
  }

  function existingThreadUrl(currentUrl, threadId) {
    const url = new URL('/chat', new URL(currentUrl).origin);
    url.searchParams.set('pulsusNumber', threadId);
    return url.href;
  }

  function safeDomId(prefix, value) {
    const encoded = Array.from(String(value ?? ''), (char) => (
      /[a-zA-Z0-9_-]/.test(char) ? char : `_${char.codePointAt(0).toString(16)}_`
    )).join('');
    return `${prefix}-${encoded || 'item'}`;
  }

  function parseRowFocusKey(key) {
    if (typeof key !== 'string') return null;
    const match = key.match(/^row:(select|open|menu):(.+)$/);
    if (!match) return null;
    return { role: match[1], chatId: match[2] };
  }

  function findControlByFocusKey(root, focusKey) {
    if (!root || !focusKey) return null;
    const controls = root.querySelectorAll('[data-focus-key]');
    for (const control of controls) {
      if (control.dataset?.focusKey === focusKey || control.getAttribute?.('data-focus-key') === focusKey) {
        return control;
      }
    }
    return null;
  }

  function captureFocusSnapshot(
    panel,
    activeElement = typeof document !== 'undefined' ? document.activeElement : null,
  ) {
    if (!panel || !activeElement || !panel.contains(activeElement)) return null;
    const target = activeElement.dataset?.focusKey || activeElement.getAttribute?.('data-focus-key')
      ? activeElement
      : activeElement.closest?.('[data-focus-key]') ?? null;
    if (!target || !panel.contains(target)) return null;
    const key = target.dataset?.focusKey ?? target.getAttribute?.('data-focus-key');
    if (!key) return null;

    const parsedRow = parseRowFocusKey(key);
    let rowIndex = -1;
    if (parsedRow) {
      const row = target.closest?.('.zapia-manager-chat-option');
      if (row) {
        const attrIndex = Number(row.dataset?.rowIndex);
        if (Number.isInteger(attrIndex) && attrIndex >= 0) {
          rowIndex = attrIndex;
        } else {
          const rows = [...panel.querySelectorAll('.zapia-manager-chat-option')];
          rowIndex = rows.indexOf(row);
        }
      }
    }

    let selectionStart = null;
    let selectionEnd = null;
    let selectionDirection = null;
    if (
      typeof target.selectionStart === 'number'
      && typeof target.selectionEnd === 'number'
    ) {
      selectionStart = target.selectionStart;
      selectionEnd = target.selectionEnd;
      selectionDirection = target.selectionDirection ?? 'none';
    }

    return {
      key,
      rowRole: parsedRow?.role ?? null,
      rowIndex,
      selectionStart,
      selectionEnd,
      selectionDirection,
    };
  }

  function resolveFocusTargetKey(snapshot, controls, { minimized = false } = {}) {
    if (!snapshot?.key || !Array.isArray(controls) || !controls.length) return null;
    const enabled = controls.filter((control) => !control.disabled && !control.hidden);
    if (!enabled.length) return null;

    if (minimized) {
      return enabled.find((control) => control.key === 'panel:minimize')?.key ?? enabled[0].key;
    }

    const exact = enabled.find((control) => control.key === snapshot.key);
    if (exact) return exact.key;

    if (snapshot.rowRole && snapshot.rowIndex >= 0) {
      const rowGroups = new Map();
      for (const control of enabled) {
        if (typeof control.rowIndex === 'number' && control.rowIndex >= 0) {
          if (!rowGroups.has(control.rowIndex)) rowGroups.set(control.rowIndex, []);
          rowGroups.get(control.rowIndex).push(control);
        }
      }
      const rowIndices = [...rowGroups.keys()].sort((a, b) => a - b);
      if (rowIndices.length) {
        const targetIndex = rowIndices.find((idx) => idx >= snapshot.rowIndex)
          ?? rowIndices[rowIndices.length - 1];
        const rowControls = rowGroups.get(targetIndex) ?? [];
        const sameRole = rowControls.find((control) => control.rowRole === snapshot.rowRole);
        if (sameRole) return sameRole.key;
        if (rowControls.length) return rowControls[0].key;
      }
    }

    if (snapshot.key === 'filter:search-input') {
      const searchToggle = enabled.find((control) => control.key === 'filter:search-toggle');
      if (searchToggle) return searchToggle.key;
    }

    const toolbarFallback = enabled.find((control) => control.inToolbar);
    if (toolbarFallback) return toolbarFallback.key;

    const minimizeFallback = enabled.find((control) => control.key === 'panel:minimize');
    if (minimizeFallback) return minimizeFallback.key;

    return enabled[0].key;
  }

  function restoreFocusSnapshot(panel, snapshot, { minimized = false } = {}) {
    if (!panel || !snapshot) return null;
    const elements = [...panel.querySelectorAll('[data-focus-key]')];
    if (!elements.length) return null;
    const byKey = new Map();
    const descriptors = elements.map((element) => {
      const key = element.dataset?.focusKey ?? element.getAttribute?.('data-focus-key');
      byKey.set(key, element);
      const parsedRow = parseRowFocusKey(key);
      const row = parsedRow ? element.closest?.('.zapia-manager-chat-option') : null;
      const rowIndex = row && row.dataset?.rowIndex !== undefined ? Number(row.dataset.rowIndex) : -1;
      const inToolbar = Boolean(element.closest?.('.zapia-manager-filters'));
      const hidden = Boolean(minimized && key !== 'panel:minimize');
      return {
        key,
        disabled: Boolean(element.disabled),
        hidden,
        rowRole: parsedRow?.role ?? null,
        rowIndex: Number.isInteger(rowIndex) ? rowIndex : -1,
        inToolbar,
      };
    });

    const targetKey = resolveFocusTargetKey(snapshot, descriptors, { minimized });
    const target = targetKey ? byKey.get(targetKey) : null;
    if (!target) return null;

    target.focus({ preventScroll: true });
    if (
      targetKey === snapshot.key
      && typeof snapshot.selectionStart === 'number'
      && typeof target.setSelectionRange === 'function'
    ) {
      const max = typeof target.value === 'string' ? target.value.length : snapshot.selectionEnd;
      const start = Math.max(0, Math.min(snapshot.selectionStart, max));
      const end = Math.max(start, Math.min(snapshot.selectionEnd ?? start, max));
      try {
        target.setSelectionRange(start, end, snapshot.selectionDirection ?? 'none');
      } catch {
        // Ignore selection restoration errors on unsupported input types.
      }
    }
    return target;
  }

  function nextMenuItemIndex(currentIndex, key, itemCount) {
    if (!Number.isInteger(itemCount) || itemCount <= 0) return -1;
    if (key === 'Home') return 0;
    if (key === 'End') return itemCount - 1;
    if (key === 'ArrowDown') {
      return currentIndex < 0 ? 0 : (currentIndex + 1) % itemCount;
    }
    if (key === 'ArrowUp') {
      return currentIndex < 0 ? itemCount - 1 : (currentIndex - 1 + itemCount) % itemCount;
    }
    return currentIndex;
  }

  function createAriaMenuController({
    resolveTrigger,
    onMenuCreated,
    protectSurface,
    doc = typeof document !== 'undefined' ? document : null,
    win = typeof window !== 'undefined' ? window : null,
  } = {}) {
    let state = null;
    let menuSequence = 0;

    function currentTrigger() {
      if (!state) return null;
      const resolved = typeof resolveTrigger === 'function'
        ? resolveTrigger(state.triggerFocusKey, state.chatId)
        : null;
      if (resolved) return resolved;
      return state.triggerButton?.isConnected ? state.triggerButton : null;
    }

    function syncTriggerAttributes(trigger, open, menuId = null) {
      if (!trigger) return;
      trigger.setAttribute('aria-haspopup', 'menu');
      trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open && menuId) trigger.setAttribute('aria-controls', menuId);
      else trigger.removeAttribute('aria-controls');
    }

    function focusItem(index) {
      if (!state || !state.items.length) return;
      const clamped = ((index % state.items.length) + state.items.length) % state.items.length;
      state.activeIndex = clamped;
      state.items[clamped]?.focus({ preventScroll: true });
    }

    function close({ restoreFocus = false } = {}) {
      if (!state) return false;
      const closing = state;
      const trigger = currentTrigger();
      state = null;
      syncTriggerAttributes(trigger, false);
      if (closing.triggerButton && closing.triggerButton !== trigger) {
        syncTriggerAttributes(closing.triggerButton, false);
      }
      closing.menu.remove();
      if (restoreFocus && trigger && !trigger.disabled) {
        trigger.focus({ preventScroll: true });
      }
      return true;
    }

    function open({
      triggerButton,
      chatId,
      triggerFocusKey = null,
      items = [],
      initialFocus = 'first',
      positionMenu = null,
    }) {
      if (state && state.chatId === chatId) {
        close({ restoreFocus: true });
        return null;
      }
      close({ restoreFocus: false });

      const activeDoc = doc ?? document;
      const menuId = `zapia-manager-row-menu-${++menuSequence}`;
      const menu = activeDoc.createElement('div');
      menu.id = menuId;
      menu.className = 'zapia-manager-row-menu';
      menu.setAttribute('role', 'menu');
      menu.dataset.zapiaManagerControl = 'true';
      menu.dataset.chatId = String(chatId ?? '');
      if (triggerButton?.id) {
        menu.setAttribute('aria-labelledby', triggerButton.id);
      } else if (triggerButton?.getAttribute?.('aria-label')) {
        menu.setAttribute('aria-label', triggerButton.getAttribute('aria-label'));
      }
      if (typeof protectSurface === 'function') protectSurface(menu);

      const menuItems = [];
      for (const item of items) {
        item.setAttribute('role', 'menuitem');
        item.tabIndex = -1;
        menuItems.push(item);
        menu.append(item);
      }

      menu.addEventListener('keydown', (event) => {
        if (!state || state.menu !== menu) return;
        const enabledItems = state.items.filter((item) => !item.disabled);
        const activeElement = activeDoc.activeElement;
        const currentEnabledIndex = enabledItems.indexOf(activeElement);

        if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
          event.preventDefault();
          event.stopPropagation();
          if (!enabledItems.length) return;
          const nextIdx = nextMenuItemIndex(currentEnabledIndex, event.key, enabledItems.length);
          if (nextIdx >= 0) {
            state.activeIndex = state.items.indexOf(enabledItems[nextIdx]);
            enabledItems[nextIdx].focus({ preventScroll: true });
          }
          return;
        }
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          const target = currentEnabledIndex >= 0
            ? enabledItems[currentEnabledIndex]
            : enabledItems[0];
          target?.click();
          return;
        }
        if (event.key === 'Escape' || event.key === 'Tab') {
          event.preventDefault();
          event.stopPropagation();
          close({ restoreFocus: true });
        }
      });

      activeDoc.body.append(menu);
      syncTriggerAttributes(triggerButton, true, menuId);

      state = {
        chatId,
        menuId,
        menu,
        items: menuItems,
        triggerButton,
        triggerFocusKey: triggerFocusKey ?? triggerButton?.dataset?.focusKey ?? null,
        activeIndex: -1,
      };

      if (typeof positionMenu === 'function') {
        positionMenu(menu, triggerButton);
      } else if (triggerButton?.getBoundingClientRect && menu.getBoundingClientRect) {
        const rect = triggerButton.getBoundingClientRect();
        const menuRect = menu.getBoundingClientRect();
        const activeWin = win ?? (typeof window !== 'undefined' ? window : { innerHeight: 800 });
        const top = Math.min(rect.bottom + 4, activeWin.innerHeight - menuRect.height - 8);
        const left = Math.max(8, rect.right - menuRect.width);
        menu.style.top = `${Math.max(0, top)}px`;
        menu.style.left = `${left}px`;
      }

      if (typeof onMenuCreated === 'function') onMenuCreated(menu, state);

      const enabledIndices = menuItems
        .map((item, idx) => (item.disabled ? -1 : idx))
        .filter((idx) => idx >= 0);
      if (enabledIndices.length) {
        const targetIndex = initialFocus === 'last'
          ? enabledIndices[enabledIndices.length - 1]
          : enabledIndices[0];
        focusItem(targetIndex);
      }

      return menu;
    }

    function handleTriggerKeydown(event, openCallback) {
      if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        openCallback('first');
        return true;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        event.stopPropagation();
        openCallback('last');
        return true;
      }
      return false;
    }

    return {
      open,
      close,
      handleTriggerKeydown,
      isOpen: () => Boolean(state),
      isOpenFor: (chatId) => Boolean(state && state.chatId === chatId),
      menuId: () => state?.menuId ?? null,
      menuElement: () => state?.menu ?? null,
      contains: (node) => Boolean(state && state.menu.contains(node)),
    };
  }

  function chatInfoCopyButtonPosition(titleRect, buttonRect, viewportWidth) {
    if (!titleRect) return null;
    const width = buttonRect?.width || 72;
    const height = buttonRect?.height || 26;
    const maxLeft = Math.max(8, (viewportWidth || 1024) - width - 8);
    const left = Math.max(8, Math.min(titleRect.right + 8, maxLeft));
    const top = Math.max(4, Math.round(titleRect.top + (titleRect.height - height) / 2));
    return { left: Math.round(left), top };
  }

  function configureButtonElement(element, label, title, options = {}) {
    element.type = 'button';
    element.className = 'zapia-manager-button';
    element.dataset.zapiaManagerControl = 'true';
    element.textContent = label;
    if (title) {
      element.title = title;
      element.setAttribute('aria-label', title);
    }
    if (options.id) element.id = options.id;
    if (options.className) {
      for (const cls of options.className.split(/\s+/).filter(Boolean)) {
        element.classList.add(cls);
      }
    }
    if (options.focusKey) element.dataset.focusKey = options.focusKey;
    if (options.role) element.setAttribute('role', options.role);
    if (options.tabIndex !== undefined) element.tabIndex = options.tabIndex;
    if (options.aria) {
      for (const [name, value] of Object.entries(options.aria)) {
        if (value === null || value === undefined) continue;
        const attr = name.startsWith('aria-') ? name : `aria-${name}`;
        element.setAttribute(attr, String(value));
      }
    }
    return element;
  }

  const testApi = {
    existingThreadUrl,
    safeDomId,
    parseRowFocusKey,
    findControlByFocusKey,
    captureFocusSnapshot,
    resolveFocusTargetKey,
    restoreFocusSnapshot,
    nextMenuItemIndex,
    createAriaMenuController,
    chatInfoCopyButtonPosition,
    configureButtonElement,
    normalizeSpace,
    stripManagedPrefix,
    withPrefix,
    canActivateDeleteCandidate,
    isHoverActionLabel,
    isMenuButtonLabel,
    isChatHeaderControl,
    radarNavigationDirection,
    radarKeyboardAction,
    isRadarNavigationCandidate,
    isChatBodyPoint,
    diagnosticRect,
    isPrimaryNavigationLabel,
    isNewChatLabel,
    isNavigationActionLabel,
    shouldReleaseFlutterTapOverlay,
    sidebarDividerGeometry,
    sidebarPlacement,
    safeProfileTop,
    pointInChatViewport,
    rectanglesOverlap,
    selectRootChatRows,
    cleanChatTitle,
    browserTabTitle,
    isChatHeaderGeometry,
    isChatInfoPath,
    pointInRect,
    selectedChatTextForCopy,
    chatMatchesFilter,
    filterChats,
    normalizeSearchText,
    filterChatsByQuery,
    mergeChatList,
    catalogueView,
    pinnedBetweenSections,
    excludeHiddenChats,
    threadListFromPages,
    findStaleThreadIds,
    mergeUnreadCounts,
    parseReplyStatus,
    RADAR_PROMPT_PATTERN,
    mergeMessagePages,
    formatChatContext,
    matchKey,
    titleFromCacheText,
    reconcileChatList,
    chatRangeIds,
    chatIdFromTitle,
    withChatId,
    latestChatIdMention,
    suggestedTitleFromText,
    latestTitleSuggestion,
    sameChatTitle,
    withSuggestedTitle,
    summarizeBatch,
    buildSupportDiagnosticPayload,
    isUnavailableChatError,
    shouldOfferChatDeletion,
    selectedChats,
    assertChatTitle,
    isManagedNode,
    needsRemount,
    shouldShowChatManager,
    requestZapiaCacheRecovery,
    currentChatShortcut,
    withoutChatId,
    parseShortcut,
    shortcutLabel,
    shouldPassThroughShortcutKey,
    shortcutFromEvent,
    shortcutValidationError,
    loadPreferences,
    MESSAGES,
    t,
    resolveLocale,
    formatUserError,
    createCodedError,
    MENU_RENAME_ACTION,
    MENU_DELETE_ACTION,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = testApi;
  }

  if (
    typeof window === 'undefined'
    || typeof document === 'undefined'
  ) {
    return;
  }

  const previousRuntime = window.__zapiaManager;
  let restoredState = previousRuntime?.snapshot();
  previousRuntime?.dispose();
  if (!restoredState) {
    const savedState = sessionStorage.getItem('zapia_manager_dev_snapshot');
    if (savedState) {
      restoredState = JSON.parse(savedState);
      sessionStorage.removeItem('zapia_manager_dev_snapshot');
    }
  }

  const lifetime = new AbortController();
  const ownedTimeouts = new Set();
  const ownedIntervals = new Set();
  const ownedFrames = new Set();
  const ownedObservers = new Set();
  const pendingWork = new Set();

  function assertRuntimeActive() {
    if (lifetime.signal.aborted) {
      throw new DOMException('Userscript instance replaced.', 'AbortError');
    }
  }

  function later(callback, delay) {
    const id = window.setTimeout(() => {
      ownedTimeouts.delete(id);
      if (!lifetime.signal.aborted) callback();
    }, delay);
    ownedTimeouts.add(id);
    return id;
  }

  function every(callback, delay) {
    const id = window.setInterval(callback, delay);
    ownedIntervals.add(id);
    return id;
  }

  function frame(callback) {
    const id = window.requestAnimationFrame((time) => {
      ownedFrames.delete(id);
      if (!lifetime.signal.aborted) callback(time);
    });
    ownedFrames.add(id);
    return id;
  }

  function disposeRuntime() {
    if (lifetime.signal.aborted) return;
    if (chatActionDepth > 0) {
      throw new Error('Wait for the native chat action to finish before replacing the userscript.');
    }
    lifetime.abort();
    for (const id of ownedTimeouts) window.clearTimeout(id);
    for (const id of ownedIntervals) window.clearInterval(id);
    for (const id of ownedFrames) window.cancelAnimationFrame(id);
    for (const observer of ownedObservers) observer.disconnect();
    for (const cancel of [...pendingWork]) cancel();
    ownedTimeouts.clear();
    ownedIntervals.clear();
    ownedFrames.clear();
    ownedObservers.clear();
    document.querySelectorAll('[data-zapia-manager-control], [data-zapia-manager-style]')
      .forEach((element) => element.remove());
  }

  function runtimeSnapshot() {
    return {
      chats: knownChats,
      filters: [...activeFilters],
      selection: [...selectedChatIds],
      sidebarTopOffset,
      activeCatalogueId,
      activeCatalogueUrl,
      listScroll: document.querySelector('.zapia-manager-chat-list')?.scrollTop ?? 0,
      complete: catalogueComplete,
    };
  }
  requestZapiaCacheRecovery(window.localStorage);
  preferences = loadPreferences(window.localStorage);

  function isVisible(element) {
    if (!(element instanceof Element)) return false;

    const style = window.getComputedStyle(element);

    return style.display !== 'none'
      && style.visibility !== 'hidden'
      && element.getClientRects().length > 0;
  }

  function runtimeStatus() {
    return {
      disposed: lifetime.signal.aborted,
      chats: knownChats.length,
      scanning: chatScanRunning,
      acting: chatActionDepth > 0,
      staleThreads: staleThreadIds.length,
      threadChainComplete: Boolean(threadListFromPages([...threadPages.values()])),
      threadChainAttempts: chainAttempts,
      hasApiSession: Boolean(apiSession),
      pendingReplies: pendingThreadIds.size,
      threadPageCount: threadPages.size,
      timeouts: ownedTimeouts.size,
      intervals: ownedIntervals.size,
      frames: ownedFrames.size,
      observers: ownedObservers.size,
    };
  }

  function diagnosticRect(rect) {
    if (!rect) return null;
    return {
      left: Math.round(rect.left),
      top: Math.round(rect.top),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    };
  }

  function runtimeDiagnostics() {
    const viewport = getChatViewport();
    const panel = document.querySelector('[data-zapia-manager-panel]');
    const bounds = viewport
      ? sidebarPlacement(
        viewport.navRect,
        viewport.nav ? sidebarTopOffset : viewport.top - viewport.navRect.top,
        viewport.bottom,
        innerWidth,
        innerHeight,
      )
      : null;
    const focused = document.activeElement;
    const nativeTextEntry = focused instanceof Element
      && !focused.closest('[data-zapia-manager-control]')
      && isEditableTarget(focused)
      && viewport
      && focused.getBoundingClientRect().left < viewport.navRect.right;
    const action = visibleMenuAction(MENU_RENAME_ACTION);
    const nativeMenuOverlaps = Boolean(
      bounds
      && action
      && rectanglesOverlap(bounds, action.getBoundingClientRect()),
    );
    const hideReasons = [
      !bounds && 'no-valid-bounds',
      isRadarOverlayOpen() && 'radar-open',
      nativeTextEntry && 'native-text-entry',
      nativeMenuOverlaps && 'overlapping-native-menu',
    ].filter(Boolean);

    return Object.freeze({
      schemaVersion: 1,
      version: SCRIPT_VERSION,
      path: location.pathname,
      readyState: document.readyState,
      status: runtimeStatus(),
      catalogue: {
        complete: catalogueComplete,
        selected: selectedChatIds.size,
      },
      semantics: {
        host: Boolean(document.querySelector('flt-semantics-host')),
        placeholder: Boolean(document.querySelector('flt-semantics-placeholder[aria-label="Enable accessibility"]')),
        visibleNodes: [...document.querySelectorAll('flt-semantics')].filter(isVisible).length,
      },
      sidebar: {
        source: viewport?.nav ? 'semantic-nav' : viewport ? 'divider-fallback' : 'none',
        navigation: Boolean(viewport?.nav),
        navigationAtHome: nativeNavigationAtHome(viewport),
        navigationRect: diagnosticRect(viewport?.navRect),
        bounds: diagnosticRect(bounds),
        topOffset: sidebarTopOffset,
        panel: Boolean(panel),
        styles: Boolean(document.querySelector('[data-zapia-manager-style]')),
        hidden: panel?.classList.contains('is-sidebar-hidden') ?? null,
        minimized: panel?.classList.contains('is-minimized') ?? null,
        hideReasons,
      },
      radarOpen: isRadarOverlayOpen(),
      textEntryFocused: hasFocusedTextEntry(),
    });
  }

  function reportDiagnostics() {
    const diagnostics = runtimeDiagnostics();
    console.info('[Zapia Manager] diagnostic report:', diagnostics);
    return diagnostics;
  }

  function enableFlutterSemantics(attempt = 0) {
    const placeholder = document.querySelector(
      'flt-semantics-placeholder[aria-label="Enable accessibility"]',
    );

    if (!placeholder) return false;

    placeholder.click();

    if (attempt < 20) {
      later(() => enableFlutterSemantics(attempt + 1), 250);
    }

    return true;
  }

  function semanticSidebarNavigationVisible() {
    return [...document.querySelectorAll('flt-semantics[role="button"]')].some((node) => {
      const rect = node.getBoundingClientRect();
      return rect.left < 300 && isNavigationActionLabel(semanticLabel(node));
    });
  }

  function releaseFlutterTapOverlay() {
    const overlay = document.querySelector('flt-semantics-host > flt-semantics > flt-semantics[flt-tappable]');
    if (!overlay) return;

    if (shouldReleaseFlutterTapOverlay({
      rect: overlay.getBoundingClientRect(),
      viewportWidth: innerWidth,
      viewportHeight: innerHeight,
      role: overlay.getAttribute('role'),
      label: overlay.getAttribute('aria-label'),
      hasSidebarNavigation: semanticSidebarNavigationVisible(),
    })) {
      if (!('zapiaManagerOriginalPointerEvents' in overlay.dataset)) {
        overlay.dataset.zapiaManagerOriginalPointerEvents = overlay.style.pointerEvents;
      }
      overlay.style.pointerEvents = 'none';
      return;
    }

    if ('zapiaManagerOriginalPointerEvents' in overlay.dataset) {
      overlay.style.pointerEvents = overlay.dataset.zapiaManagerOriginalPointerEvents;
      delete overlay.dataset.zapiaManagerOriginalPointerEvents;
    }
  }

  function chatIdentity(row) {
    const link = row.matches('a[href]')
      ? row
      : row.querySelector('a[href*="/chat/"]');

    const explicitId = row.getAttribute('data-chat-id')
      || row.getAttribute('data-conversation-id');

    const rawText = normalizeSpace(
      row.textContent
      || row.getAttribute('aria-label')
      || '',
    );

    return explicitId
      || link?.href
      || `text:${cleanChatTitle(rawText)}`;
  }

  function fallbackSidebarViewport() {
    const divider = [...document.querySelectorAll('flt-semantics')].find((node) => {
      if (
        node.children.length !== 0
        || normalizeSpace(node.textContent) !== ''
        || node.hasAttribute('role')
        || node.hasAttribute('aria-label')
      ) {
        return false;
      }
      const navRect = sidebarDividerGeometry(
        node.getBoundingClientRect(), window.innerWidth, window.innerHeight,
      );
      const parent = node.parentElement;
      if (!navRect || !parent?.matches('flt-semantics')) return false;
      const parentRect = parent.getBoundingClientRect();
      const content = [...parent.children].find((child) => {
        if (child === node) return false;
        const rect = child.getBoundingClientRect();
        return rect.left >= navRect.right
          && rect.left <= navRect.right + 2
          && rect.top <= 1
          && rect.bottom >= window.innerHeight - 1;
      });
      return parentRect.left <= 1
        && parentRect.top <= 1
        && parentRect.right >= window.innerWidth - 1
        && parentRect.bottom >= window.innerHeight - 1
        && Boolean(content);
    });
    const navRect = divider && sidebarDividerGeometry(
      divider.getBoundingClientRect(), window.innerWidth, window.innerHeight,
    );
    return navRect ? {
      nav: null,
      navRect,
      top: FALLBACK_SIDEBAR_TOP,
      bottom: safeProfileTop(window.innerHeight, window.innerHeight),
    } : null;
  }

  function getChatViewport() {
    const nav = document.querySelector(
      'flt-semantics[aria-label="Menu de navegação"]',
    );

    if (!nav) return fallbackSidebarViewport();

    const navRect = nav.getBoundingClientRect();

    const buttons = [
      ...nav.querySelectorAll('flt-semantics[role="button"]'),
    ];

    const primaryBottom = buttons.reduce((bottom, button) => {
      const label = normalizeSpace(
        button.textContent
        || button.getAttribute('aria-label')
        || '',
      );

      if (isPrimaryNavigationLabel(label)) {
        return Math.max(
          bottom,
          button.getBoundingClientRect().bottom,
        );
      }

      return bottom;
    }, HEADER_CLIP_TOP);

    const detectedProfileTop = buttons.reduce((top, button) => {
      const rect = button.getBoundingClientRect();

      const label = normalizeSpace(
        button.textContent
        || button.getAttribute('aria-label')
        || '',
      );

      if (
        rect.left > navRect.left + 5
        && EMAIL_PATTERN.test(label)
      ) {
        return Math.min(top, rect.top - PROFILE_BAR_PADDING);
      }

      return top;
    }, window.innerHeight);
    const profileTop = safeProfileTop(detectedProfileTop, window.innerHeight);

    return {
      nav,
      navRect,
      top: Math.max(HEADER_CLIP_TOP, primaryBottom),
      bottom: profileTop,
    };
  }

  function isFlutterChatRow(row, viewport, clip = true) {
    if (
      !viewport?.nav
      || !row.matches('flt-semantics[role="button"]')
    ) {
      return false;
    }

    if (!viewport.nav.contains(row)) return false;

    const label = normalizeSpace(
      row.textContent
      || row.getAttribute('aria-label')
      || '',
    );

    if (
      isNavigationActionLabel(label)
      || isHoverActionLabel(label)
    ) {
      return false;
    }

    const rowRect = row.getBoundingClientRect();

    if (rowRect.height < 20 || rowRect.height > 100) {
      return false;
    }

    return !clip
      || (
        rowRect.top >= viewport.top
        && rowRect.bottom <= viewport.bottom
      );
  }

  function hasChatHoverAction(viewport) {
    if (!viewport?.nav) return false;

    return [
      ...viewport.nav.querySelectorAll(
        'flt-semantics[role="button"]',
      ),
    ].some((element) => {
      if (
        !isVisible(element)
        || !isHoverActionLabel(semanticLabel(element))
      ) {
        return false;
      }

      const rect = element.getBoundingClientRect();

      return rect.top >= viewport.top
        && rect.bottom <= viewport.bottom;
    });
  }

  function discoverChatRows(viewport = getChatViewport(), clip = true) {
    const candidates = [
      ...document.querySelectorAll(
        CHAT_ROW_SELECTORS.join(','),
      ),
    ]
      .filter((row) =>
        isVisible(row)
        && !row.closest('[data-zapia-manager-control]'),
      )
      .filter((row) => normalizeSpace(row.textContent).length > 0)
      .filter((row) => isFlutterChatRow(row, viewport, clip));

    return selectRootChatRows(candidates).sort(
      (first, second) => first.getBoundingClientRect().top - second.getBoundingClientRect().top,
    );
  }

  function chatTitle(row) {
    const named = row.querySelector(
      '[data-testid*="title" i], [data-testid*="name" i], [class*="title" i], [class*="name" i]',
    );

    const rawText = normalizeSpace(
      named?.textContent
      || row.textContent
      || row.getAttribute('aria-label')
      || '',
    );

    return cleanChatTitle(rawText) || 'Untitled chat';
  }

  function semanticLabel(element) {
    const label = normalizeSpace(
      element.textContent
      || element.getAttribute('aria-label'),
    );

    return label.replace(/^(.+?)\s+\1$/u, '$1');
  }

  function semanticButtons() {
    return [
      ...document.querySelectorAll(
        'flt-semantics[role="button"]',
      ),
    ].filter((element) =>
      isVisible(element)
      && !element.closest('[data-zapia-manager-control]'),
    );
  }

  let browserTabTitleObserver = null;
  let browserTabTitleScheduled = false;

  function currentChatHeaderTitle() {
    const heading = [...document.querySelectorAll('h1, h2, h3')].find((element) =>
      isVisible(element) && isChatHeaderGeometry(element.getBoundingClientRect()),
    );
    if (heading) return cleanChatTitle(normalizeSpace(heading.textContent));

    const header = semanticButtons().find((element) => {
      const rect = element.getBoundingClientRect();
      return isChatHeaderGeometry(rect)
        && /informações do chat/iu.test(element.getAttribute('aria-description') ?? '');
    });
    return header ? cleanChatTitle(normalizeSpace(header.textContent)) : '';
  }

  function getActiveChatTitleForBrowserTab() {
    const headerTitle = currentChatHeaderTitle();
    if (headerTitle) return headerTitle.slice(0, 120);

    const prefix = 'Informações do chat';

    const candidates = [
      ...document.querySelectorAll(
        'flt-semantics[role="button"]',
      ),
    ]
      .map((node) =>
        normalizeSpace(
          node.textContent
          || node.getAttribute('aria-label')
          || '',
        ).replace(/^(.+?)\s+\1$/u, '$1'),
      )
      .filter((label) =>
        label.startsWith(prefix)
        && label.slice(prefix.length).trim(),
      )
      .sort((first, second) =>
        first.length - second.length,
      );

    if (!candidates.length) return '';

    return cleanChatTitle(
      candidates[0].slice(prefix.length),
    ).trim().slice(0, 120);
  }

  function syncBrowserTabTitle() {
    const nextTitle = browserTabTitle(getActiveChatTitleForBrowserTab());

    if (document.title !== nextTitle) {
      document.title = nextTitle;
    }
  }

  function scheduleBrowserTabTitleSync() {
    if (browserTabTitleScheduled) return;

    browserTabTitleScheduled = true;

    frame(() => {
      browserTabTitleScheduled = false;
      syncBrowserTabTitle();
    });
  }

  function installBrowserTabTitleSync() {
    if (browserTabTitleObserver) return;

    const start = () => {
      if (!document.documentElement) {
        later(start, 50);
        return;
      }

      browserTabTitleObserver = new MutationObserver(
        scheduleBrowserTabTitleSync,
      );
      ownedObservers.add(browserTabTitleObserver);

      browserTabTitleObserver.observe(
        document.documentElement,
        {
          childList: true,
          subtree: true,
          characterData: true,
          attributes: true,
          attributeFilter: [
            'aria-label',
            'role',
            'class',
            'style',
          ],
        },
      );

      scheduleBrowserTabTitleSync();

      every(
        syncBrowserTabTitle,
        500,
      );
    };

    start();
  }

  function semanticMenuButton() {
    const nav = getChatViewport()?.nav;
    const navRight = nav?.getBoundingClientRect().right ?? 280;

    return semanticButtons().find((element) =>
      !nav?.contains(element)
      && isMenuButtonLabel(semanticLabel(element))
      && isChatHeaderControl({
        parentRole: element.parentElement?.getAttribute('role'),
        rect: element.getBoundingClientRect(),
        navRight,
      }),
    ) ?? null;
  }

  function semanticButton(pattern) {
    return semanticButtons().find((element) =>
      pattern.test(semanticLabel(element)),
    ) ?? null;
  }

  function rowMenuButton(row) {
    const candidates = [
      ...row.querySelectorAll(
        'button:not([data-zapia-manager-control])',
      ),
    ];

    return candidates.find((button) => {
      const label = [
        button.getAttribute('aria-label'),
        button.title,
        button.textContent,
      ]
        .filter(Boolean)
        .join(' ');

      return isMenuButtonLabel(label)
        || normalizeSpace(button.textContent) === '...';
    }) ?? null;
  }

  function waitFor(find, description, timeoutMs = 5000) {
    assertRuntimeActive();
    return new Promise((resolve, reject) => {
      let timeoutId;
      const cleanup = () => {
        observer.disconnect();
        ownedObservers.delete(observer);
        window.clearTimeout(timeoutId);
        ownedTimeouts.delete(timeoutId);
        pendingWork.delete(cancel);
      };
      const cancel = () => {
        cleanup();
        reject(new DOMException('Userscript instance replaced.', 'AbortError'));
      };
      const check = () => {
        const result = find();
        if (result) {
          cleanup();
          resolve(result);
        }
      };
      const observer = new MutationObserver(check);
      ownedObservers.add(observer);
      pendingWork.add(cancel);
      timeoutId = later(() => {
        cleanup();
        reject(createCodedError('WAIT_TIMEOUT', `Zapia did not render ${description}.`, { description }));
      }, timeoutMs);
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['aria-expanded', 'data-state', 'style', 'class'],
      });
      check();
    });
  }

  function visibleMenus() {
    return [
      ...document.querySelectorAll(
        '[role="menu"], [data-radix-menu-content], [data-radix-popper-content-wrapper]',
      ),
    ].filter(isVisible);
  }

  function visibleSemanticMenuAction(pattern) {
    return semanticButtons().filter((element) => {
      const group = element.parentElement;

      return group?.getAttribute('role') === 'group'
        && pattern.test(semanticLabel(element));
    }).at(-1) ?? null;
  }

  function visibleMenuAction(pattern) {
    for (const menu of visibleMenus()) {
      const action = [
        ...menu.querySelectorAll(
          '[role="menuitem"], button, [role="button"]',
        ),
      ].find((element) =>
        pattern.test(
          normalizeSpace(
            element.textContent
            || element.getAttribute('aria-label'),
          ),
        ),
      );

      if (action) return action;
    }

    return visibleSemanticMenuAction(pattern);
  }

  function nativeRenameInput() {
    const dialog = [
      ...document.querySelectorAll(
        'dialog, [role="dialog"], [data-radix-dialog-content]',
      ),
    ]
      .filter(isVisible)
      .find((candidate) =>
        candidate.querySelector(
          'input:not([type="checkbox"]):not([type="radio"]), textarea',
        ),
      );

    if (dialog) {
      return dialog.querySelector(
        'input:not([type="checkbox"]):not([type="radio"]), textarea',
      );
    }

    const focused = document.activeElement;

    if (
      (
        focused instanceof HTMLInputElement
        || focused instanceof HTMLTextAreaElement
      )
      && isVisible(focused)
      && !focused.closest('[data-zapia-manager-control]')
    ) {
      return focused;
    }

    return null;
  }

  function nativeDeleteDialog() {
    const htmlDialog = [
      ...document.querySelectorAll(
        'dialog, [role="dialog"], [data-radix-alert-dialog-content]',
      ),
    ]
      .filter(isVisible)
      .find((dialog) =>
        DELETE_PATTERN.test(normalizeSpace(dialog.textContent)),
      );

    if (htmlDialog) return htmlDialog;

    return [
      ...document.querySelectorAll('flt-semantics'),
    ]
      .filter(isVisible)
      .find((group) => {
        const labels = [
          ...group.querySelectorAll(
            ':scope flt-semantics[role="button"]',
          ),
        ].map(semanticLabel);

        return /excluir conversa\?|delete conversation\?/i.test(
          normalizeSpace(group.textContent),
        )
          && labels.some((label) =>
            /^(?:excluir|delete)$/i.test(label),
          )
          && labels.some((label) =>
            /^(?:cancelar|cancel)$/i.test(label),
          );
      }) ?? null;
  }

  function nativeDeleteDialogOpen() {
    return nativeDeleteDialog() !== null;
  }

  function nativeDeleteConfirmAction() {
    const dialog = nativeDeleteDialog();

    if (!dialog) return null;

    return [
      ...dialog.querySelectorAll(
        'button, [role="button"], flt-semantics[role="button"]',
      ),
    ].find((button) =>
      /^(?:excluir|delete)$/i.test(semanticLabel(button)),
    ) ?? null;
  }

  function setInputValue(input, value) {
    const prototype = input instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;

    const setter = Object.getOwnPropertyDescriptor(
      prototype,
      'value',
    )?.set;

    setter?.call(input, value);

    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function visibleSaveAction() {
    const htmlAction = [
      ...document.querySelectorAll(
        'dialog, [role="dialog"], [data-radix-dialog-content]',
      ),
    ]
      .filter(isVisible)
      .flatMap((dialog) => [
        ...dialog.querySelectorAll(
          'button, [role="button"]',
        ),
      ])
      .find((button) => {
        const label = normalizeSpace(
          button.textContent
          || button.getAttribute('aria-label'),
        );

        return /^(?:salvar|save|confirmar|confirm)$/i.test(label)
          && !DELETE_PATTERN.test(label);
      });

    return htmlAction
      ?? semanticButton(
        /^(?:salvar|save|confirmar|confirm|ok)$/i,
      );
  }

  function toast(message, kind = 'info') {
    if (lifetime.signal.aborted) return;
    const notice = document.createElement('output');

    notice.className = `zapia-manager-toast zapia-manager-toast-${kind}`;
    notice.dataset.zapiaManagerControl = 'true';
    notice.textContent = message;

    document.body.append(notice);

    later(() => notice.remove(), 4500);
  }

  function reportActionError(error, context = '') {
    if (error?.name === 'AbortError') return;
    console.error('[Zapia Manager]', context || 'Action failed', {
      code: error?.code ?? null,
      message: error?.message ?? String(error),
      details: error?.details ?? null,
      error,
    });
    toast(formatUserError(error), 'error');
  }

  function chatInfoSemanticTitleNode() {
    if (!isChatInfoPath(location.pathname)) return null;
    const navRight = getChatViewport()?.nav?.getBoundingClientRect().right ?? 280;
    return [...document.querySelectorAll('flt-semantics')]
      .find((node) => {
        if (!isVisible(node) || node.closest('[data-zapia-manager-control]')) return false;
        const rect = node.getBoundingClientRect();
        const title = semanticLabel(node);
        return rect.left >= navRight
          && rect.top >= 0
          && rect.bottom <= 56
          && title.length >= 3
          && title !== 'Voltar';
      }) ?? null;
  }

  function chatInfoTitleNode() {
    if (!isChatInfoPath(location.pathname)) return null;
    const heading = [...document.querySelectorAll('h1, h2, h3')].find((node) =>
      isVisible(node) && isChatHeaderGeometry(node.getBoundingClientRect()),
    );
    return heading ?? chatInfoSemanticTitleNode();
  }

  async function copyChatInfoTitle(title) {
    try {
      await navigator.clipboard.writeText(title);
      return;
    } catch {
      const source = document.createElement('textarea');
      source.value = title;
      source.setAttribute('aria-hidden', 'true');
      source.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
      document.body.append(source);
      source.select();
      const copied = document.execCommand('copy');
      source.remove();
      if (!copied) throw new Error('Clipboard unavailable');
    }
  }

  function showChatInfoTitleCopied(node) {
    const rect = node.getBoundingClientRect();
    const notice = document.createElement('output');
    notice.className = 'zapia-manager-chat-info-copy-feedback';
    notice.dataset.zapiaManagerControl = 'true';
    notice.setAttribute('role', 'status');
    notice.textContent = t('chatInfo.copied');
    notice.style.left = `${rect.left + rect.width / 2}px`;
    notice.style.top = `${rect.bottom + 8}px`;
    document.body.append(notice);
    later(() => notice.remove(), 1800);
  }

  function isChatInfoTitleEvent(event) {
    if (!event.isTrusted || !isChatInfoPath(location.pathname)) return null;
    if (event.target?.closest?.('[data-zapia-manager-control]')) return null;
    const node = chatInfoTitleNode();
    return node && pointInRect(node.getBoundingClientRect(), event.clientX, event.clientY)
      ? node
      : null;
  }

  let chatInfoTitleCopyButton = null;

  function removeChatInfoTitleCopyButton() {
    if (!chatInfoTitleCopyButton) return;
    chatInfoTitleCopyButton.remove();
    chatInfoTitleCopyButton = null;
  }

  async function triggerChatInfoTitleCopy(node = chatInfoTitleNode()) {
    if (!node) return;
    const title = semanticLabel(node);
    if (!title) return;
    try {
      await copyChatInfoTitle(title);
      showChatInfoTitleCopied(node);
    } catch (error) {
      console.error('[Zapia Manager] Failed to copy chat title:', error);
      toast(t('error.copyTitleFailed'), 'error');
    }
  }

  function syncChatInfoTitleCopyButton() {
    if (lifetime.signal.aborted) return;
    const node = chatInfoTitleNode();
    if (!node) {
      removeChatInfoTitleCopyButton();
      return;
    }
    const title = semanticLabel(node);
    const buttonText = t('chatInfo.copyTitle');
    const label = t('chatInfo.copyTitleLabel', { title });
    if (!chatInfoTitleCopyButton || !chatInfoTitleCopyButton.isConnected) {
      chatInfoTitleCopyButton = button(
        buttonText,
        label,
        () => triggerChatInfoTitleCopy(),
        {
          className: 'zapia-manager-chat-info-copy-button',
          focusKey: 'chat-info:copy-title',
        },
      );
      protectManagedSurface(chatInfoTitleCopyButton);
      chatInfoTitleCopyButton.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        event.stopPropagation();
        chatInfoTitleCopyButton.click();
      });
      document.body.append(chatInfoTitleCopyButton);
    } else {
      if (chatInfoTitleCopyButton.textContent !== buttonText) {
        chatInfoTitleCopyButton.textContent = buttonText;
      }
      if (chatInfoTitleCopyButton.title !== label) {
        chatInfoTitleCopyButton.title = label;
        chatInfoTitleCopyButton.setAttribute('aria-label', label);
      }
    }

    const pos = chatInfoCopyButtonPosition(
      node.getBoundingClientRect(),
      chatInfoTitleCopyButton.getBoundingClientRect(),
      window.innerWidth,
    );
    if (pos) {
      chatInfoTitleCopyButton.style.left = `${pos.left}px`;
      chatInfoTitleCopyButton.style.top = `${pos.top}px`;
    }
  }

  function installChatInfoTitleCopy() {
    window.addEventListener('pointerdown', (event) => {
      const node = isChatInfoTitleEvent(event);
      if (!node) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      void triggerChatInfoTitleCopy(node);
    }, { capture: true, signal: lifetime.signal });

    window.addEventListener('click', (event) => {
      if (!isChatInfoTitleEvent(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, { capture: true, signal: lifetime.signal });

    window.addEventListener('resize', syncChatInfoTitleCopyButton, { passive: true, signal: lifetime.signal });
    window.addEventListener('popstate', syncChatInfoTitleCopyButton, { signal: lifetime.signal });

    if (document.body && typeof MutationObserver !== 'undefined') {
      const observer = new MutationObserver(() => {
        syncChatInfoTitleCopyButton();
      });
      observer.observe(document.body, { childList: true, subtree: true });
      ownedObservers.add(observer);
    }

    syncChatInfoTitleCopyButton();
    every(syncChatInfoTitleCopyButton, 500);
  }

  async function dismissNativeMenu() {
    const action = visibleMenuAction(MENU_RENAME_ACTION);
    if (!action) return;
    action.focus();
    // Flutter applies semantic focus before routing keyboard events.
    await nextFrame();
    await nextFrame();
    for (const type of ['keydown', 'keyup']) {
      action.dispatchEvent(new KeyboardEvent(type, {
        key: 'Escape', code: 'Escape', keyCode: 27, which: 27,
        bubbles: true, cancelable: true,
      }));
    }
    await waitFor(() => !visibleMenuAction(MENU_RENAME_ACTION), 'the native chat menu to close');
  }

  async function activateNativeChat(row) {
    const id = chatIdentity(row);
    await dismissNativeMenu();
    if (!row.isConnected) row = await findChatRow(id);
    const before = location.href;
    const previousActiveId = activeCatalogueId;
    const previousActiveUrl = activeCatalogueUrl;
    const alreadyCurrent = activeCatalogueId === id && activeCatalogueUrl === before;
    activeCatalogueId = id;
    row.click();
    if (!alreadyCurrent) {
      try {
        await waitFor(
          () => location.href !== before ? semanticMenuButton() : null,
          'the selected chat to open', 8000,
        );
      } catch (error) {
        activeCatalogueId = previousActiveId;
        activeCatalogueUrl = previousActiveUrl;
        if (!semanticMenuButton()) {
          throw createCodedError('CHAT_HEADER_TIMEOUT', 'Zapia did not expose the selected chat header.', { id });
        }
      }
    }
    await scrollSidebarToTop();
    activeCatalogueUrl = location.href;
  }

  async function openNativeActions(row) {
    const embeddedMenuButton = rowMenuButton(row);

    if (embeddedMenuButton) {
      embeddedMenuButton.click();
      return;
    }

    await activateNativeChat(row);
    const menuButton = await waitFor(semanticMenuButton, 'the selected chat native menu');
    menuButton.click();
  }

  async function openCurrentNativeActions() {
    if (visibleMenuAction(MENU_RENAME_ACTION) || visibleMenuAction(MENU_DELETE_ACTION)) {
      return;
    }

    const menuButton = await waitFor(
      semanticMenuButton,
      'the current chat native more-actions button',
    );

    menuButton.click();
  }

  // Opens the chat's native rename dialog and saves whatever `transform` makes of its title.
  async function applyRename(row, transform) {
    if (row) {
      await openNativeActions(row);
    } else {
      await openCurrentNativeActions();
    }

    const editAction = await waitFor(
      () => visibleMenuAction(MENU_RENAME_ACTION),
      'the native rename action',
    );

    editAction.click();

    const input = await waitFor(
      nativeRenameInput,
      'the native rename dialog',
    );

    const saveAction = visibleSaveAction();

    if (!input || !saveAction) {
      throw createCodedError(
        'RENAME_DIALOG_UNAVAILABLE',
        'The native rename dialog does not expose a safe text input and save button.',
      );
    }

    setInputValue(input, transform(input.value));
    saveAction.click();

    await waitFor(
      () => !input.isConnected || !isVisible(input),
      'the native rename dialog to close',
    );
  }

  function applyPrefix(row, prefix) {
    return applyRename(row, (title) => withPrefix(title, prefix));
  }

  // A control over the open chat that applies the latest suggested title or id.
  // It appears just above the composer, on the right edge of the message column.
  // A dismissed suggestion stays hidden for this page session unless its target changes.
  let chatIdButton = null;
  const dismissedChatIdSuggestions = new Set();
  let titleSuggestion = null;
  let suggestionRequestKey = '';
  let suggestionInFlight = false;

  // Reads the latest assistant messages through the API, because it keeps the markdown that
  // marks the suggested title and reaches messages that are scrolled out of view.
  async function fetchRecentAssistantTexts(threadId) {
    const url = new URL(`/api/v1/threads/${encodeURI(threadId)}/messages`, apiSession.origin);
    for (const [name, value] of Object.entries(apiSession.params)) url.searchParams.set(name, value);
    url.searchParams.set('limit', '12');
    const response = await fetch(url, { signal: lifetime.signal });
    if (!response.ok) throw new Error(`Zapia answered ${response.status}.`);
    const body = await response.json();
    return (body.messages ?? [])
      .filter((message) => message.role === 'assistant' && message.message_type === 'TEXT' && typeof message.content === 'string')
      .sort((a, b) => b.sequence - a.sequence)
      .map((message) => message.content);
  }

  // One request per change of the visible messages; a failure waits for the next change.
  function requestTitleSuggestion(route, signature) {
    const key = `${route}|${signature}`;
    if (key === suggestionRequestKey || suggestionInFlight || !apiSession || !route || !signature) return;
    suggestionRequestKey = key;
    suggestionInFlight = true;
    fetchRecentAssistantTexts(route)
      .then((texts) => { titleSuggestion = { route, title: latestTitleSuggestion(texts) }; })
      .catch(() => {})
      .finally(() => { suggestionInFlight = false; });
  }

  function removeChatIdButton() {
    chatIdButton?.remove();
    chatIdButton = null;
  }

  function syncChatIdButton() {
    if (lifetime.signal.aborted) return;
    const navRight = getChatViewport()?.nav?.getBoundingClientRect().right ?? 280;
    const nodes = [...document.querySelectorAll('flt-semantics')];
    const composerTops = nodes
      .filter((node) => semanticLabel(node).startsWith('Adicionar anexo'))
      .map((node) => node.getBoundingClientRect().top);
    const title = currentChatHeaderTitle();
    if (!composerTops.length || !title || isRadarOverlayOpen() || visibleMenuAction(MENU_RENAME_ACTION)) {
      removeChatIdButton();
      return;
    }
    const composerTop = Math.min(...composerTops);
    const messages = nodes
      .map((node) => ({ node, rect: node.getBoundingClientRect() }))
      .filter(({ node, rect }) => (node.getAttribute('aria-label') || node.textContent || '').trim().startsWith('Mensagem de Zapia')
        && rect.left >= navRight && rect.bottom > CHAT_HEADER_BOTTOM && rect.top < composerTop)
      .sort((a, b) => a.rect.top - b.rect.top);
    const labels = messages.map(({ node }) => node.getAttribute('aria-label') || node.textContent || '');
    const id = latestChatIdMention(labels);
    const route = new URL(location.href).searchParams.get('pulsusNumber');
    requestTitleSuggestion(route, labels.map((label) => `${label.length}:${label.slice(-60)}`).join('|'));
    const suggested = titleSuggestion?.route === route && titleSuggestion.title
      && !sameChatTitle(title, titleSuggestion.title) ? titleSuggestion.title : null;
    // A suggested title (applied or not) already settles the chat's id; falling back to the
    // last `[number]` of the message would offer ids of other flows mentioned in passing.
    const hasSuggestion = titleSuggestion?.route === route && Boolean(titleSuggestion.title);
    // Until the lookup for this chat is done, an id from the visible text would just flicker.
    const lookupDone = titleSuggestion?.route === route || !apiSession;
    const idWanted = lookupDone && !hasSuggestion && id && chatIdFromTitle(title) !== id ? id : null;
    if (!suggested && !idWanted) {
      removeChatIdButton();
      return;
    }
    const action = suggested ? { kind: 'title', value: suggested } : { kind: 'id', value: idWanted };
    const actionKey = `${route}|${action.kind}|${action.value}`;
    if (dismissedChatIdSuggestions.has(actionKey)) {
      removeChatIdButton();
      return;
    }
    if (!chatIdButton) {
      chatIdButton = document.createElement('div');
      chatIdButton.className = 'zapia-manager-chat-id';
      chatIdButton.dataset.zapiaManagerControl = 'true';
      protectManagedSurface(chatIdButton);

      const apply = document.createElement('button');
      apply.type = 'button';
      apply.className = 'zapia-manager-chat-id-apply';
      apply.dataset.zapiaManagerControl = 'true';
      apply.addEventListener('click', async (event) => {
        event.preventDefault();
        const { kind, value } = chatIdButton?.dataset ?? {};
        if (!value) return;
        try {
          await runChatAction(() => applyRename(null, (current) => (kind === 'title'
            ? withSuggestedTitle(current, value)
            : withChatId(current, value))));
        } catch (error) {
          reportActionError(error, 'Apply rename suggestion failed');
        }
      });

      const dismiss = document.createElement('button');
      dismiss.type = 'button';
      dismiss.className = 'zapia-manager-chat-id-dismiss';
      dismiss.dataset.zapiaManagerControl = 'true';
      dismiss.textContent = '×';
      dismiss.title = t('chatId.dismiss');
      dismiss.setAttribute('aria-label', t('chatId.dismiss'));
      dismiss.addEventListener('click', (event) => {
        event.preventDefault();
        const { route: currentRoute, kind, value } = chatIdButton?.dataset ?? {};
        if (currentRoute && kind && value) {
          dismissedChatIdSuggestions.add(`${currentRoute}|${kind}|${value}`);
        }
        removeChatIdButton();
      });

      chatIdButton.append(apply, dismiss);
      document.body.append(chatIdButton);
    }
    chatIdButton.dataset.route = route;
    chatIdButton.dataset.kind = action.kind;
    chatIdButton.dataset.value = action.value;
    const disabled = chatActionDepth > 0;
    chatIdButton.querySelector('.zapia-manager-chat-id-apply').disabled = disabled;
    const shown = action.value.length > 46 ? `${action.value.slice(0, 45)}…` : action.value;
    const label = action.kind === 'title'
      ? t('chatId.renameTitle', { title: shown })
      : t('chatId.renameId', { id: action.value });
    const apply = chatIdButton.querySelector('.zapia-manager-chat-id-apply');
    const applyTooltip = action.kind === 'title'
      ? t('chatId.renameTitleTooltip', { title: action.value })
      : t('chatId.renameIdTooltip', { id: action.value });
    if (apply.textContent !== label || apply.title !== applyTooltip) {
      apply.textContent = label;
      apply.title = applyTooltip;
    }
    const dismiss = chatIdButton.querySelector('.zapia-manager-chat-id-dismiss');
    const dismissLabel = t('chatId.dismiss');
    if (dismiss && dismiss.title !== dismissLabel) {
      dismiss.title = dismissLabel;
      dismiss.setAttribute('aria-label', dismissLabel);
    }
    const right = messages.length ? Math.max(...messages.map(({ rect }) => rect.right)) : window.innerWidth - 24;
    chatIdButton.style.right = `${Math.max(8, window.innerWidth - Math.min(right, window.innerWidth - 8))}px`;
    chatIdButton.style.bottom = `${Math.max(8, window.innerHeight - composerTop + 10)}px`;
  }

  async function deleteChat(row, expectedOverride = '') {
    let expectedTitle = row ? '' : expectedOverride;
    const targetId = row ? chatIdentity(row) : activeCatalogueId;
    if (row) {
      expectedTitle = chatTitle(row);
      assertChatTitle(expectedTitle);
      await activateNativeChat(row);
    }
    // The native header proves which chat is open; a stale header must never
    // be mistaken for the intended one before a destructive menu action.
    const nativeTitle = await waitFor(
      () => {
        const title = currentChatHeaderTitle();
        return title && (!expectedTitle || matchKey(title) === matchKey(expectedTitle)) ? title : null;
      },
      'the selected chat header',
    ).catch(() => '');
    assertChatTitle(nativeTitle);
    await openCurrentNativeActions();

    const deleteAction = await waitFor(
      () => visibleMenuAction(MENU_DELETE_ACTION),
      'the native delete menu action',
    );

    deleteAction.click();

    const confirmAction = await waitFor(
      nativeDeleteConfirmAction,
      'the native delete confirmation',
    );

    confirmAction.click();

    await waitFor(
      () => !nativeDeleteDialogOpen(),
      'the native delete confirmation to close',
    );

    if (targetId) {
      setKnownChats(withoutChatId(knownChats, targetId));
      selectedChatIds.delete(targetId);
      if (activeCatalogueId === targetId) activeCatalogueId = null;
    }
  }

  function button(label, title, handler, options = {}) {
    const element = configureButtonElement(
      document.createElement('button'),
      label,
      title,
      options,
    );

    element.addEventListener('click', async (event) => {
      event.preventDefault();
      event.stopPropagation();

      try {
        await handler();
      } catch (error) {
        reportActionError(error, 'Button action failed');
      }
    });

    return element;
  }

  function isEditableTarget(target) {
    const candidates = [];

    if (target instanceof Element) {
      candidates.push(target);
    }

    if (document.activeElement instanceof Element) {
      candidates.push(document.activeElement);
    }

    return candidates.some((element) => {
      const role = element.getAttribute('role');
      const ariaMultiline = element.getAttribute('aria-multiline');

      return (
        element instanceof HTMLInputElement
        || element instanceof HTMLTextAreaElement
        || element instanceof HTMLSelectElement
        || element.isContentEditable
        || role === 'textbox'
        || ariaMultiline === 'true'
        || Boolean(
          element.closest(
            'input, textarea, select, [contenteditable="true"], [role="textbox"], flt-semantics[role="textbox"]',
          ),
        )
      );
    });
  }

  function hasFocusedTextEntry() {
    if (isEditableTarget(document.activeElement)) {
      return true;
    }

    return Boolean(
      document.querySelector(
        'input:focus, textarea:focus, select:focus, [contenteditable="true"]:focus, [role="textbox"]:focus, flt-semantics[role="textbox"]:focus, [aria-multiline="true"]:focus',
      ),
    );
  }

  let radarOverlayDetected = false;
  let radarInteractionActive = false;
  let radarProtectionInterval = null;

  function detectRadarOverlay() {
    let hasCloseButton = false;
    let hasRadarPrompt = false;

    const buttons = document.querySelectorAll(
      'flt-semantics[role="button"]',
    );

    for (const button of buttons) {
      const label = semanticLabel(button);

      if (label === 'Fechar') {
        hasCloseButton = true;
      }

      if (RADAR_PROMPT_PATTERN.test(label)) {
        hasRadarPrompt = true;
      }

      if (hasCloseButton && hasRadarPrompt) {
        return true;
      }
    }

    return false;
  }

  function radarTargetKind(target) {
    let element = target instanceof Element
      ? target
      : target?.parentElement;

    let depth = 0;

    while (element && depth < 12) {
      const label = normalizeSpace(
        element.textContent
        || element.getAttribute('aria-label')
        || '',
      );

      if (RADAR_PROMPT_PATTERN.test(label)) {
        return 'prompt';
      }

      if (label === 'Fechar') {
        return 'close';
      }

      if (label === 'Ações do radar') {
        return 'radar-action';
      }

      if (label === 'Seu radar de hoje') {
        return 'radar-header';
      }

      if (/^Cartão \d+ de \d+$/u.test(label)) {
        return 'radar-card';
      }

      element = element.parentElement;
      depth += 1;
    }

    return null;
  }

  function refreshRadarOverlayState() {
    const detected = detectRadarOverlay();

    if (detected) {
      radarOverlayDetected = true;
      return;
    }

    if (!radarInteractionActive) {
      radarOverlayDetected = false;
    }
  }

  function isRadarOverlayOpen() {
    return radarOverlayDetected || radarInteractionActive;
  }

  function radarCard() {
    return [...document.querySelectorAll('flt-semantics')].find(
      (node) => /^Cartão \d+ de \d+$/u.test(semanticLabel(node)),
    ) ?? null;
  }

  function radarNavigationButton(direction) {
    const card = radarCard();
    if (!card) return null;
    const cardRect = card.getBoundingClientRect();
    const candidates = [...document.querySelectorAll('flt-semantics[role="button"], flt-semantics[flt-tappable]')]
      .filter((node) => node !== card && isVisible(node))
      .map((node) => ({
        node,
        rect: node.getBoundingClientRect(),
        label: semanticLabel(node),
      }))
      .filter(({ rect, label }) => isRadarNavigationCandidate({
        candidate: rect,
        card: cardRect,
        direction,
        label,
      }));

    candidates.sort((first, second) => {
      const firstGap = direction === 'previous'
        ? cardRect.left - first.rect.right
        : first.rect.left - cardRect.right;
      const secondGap = direction === 'previous'
        ? cardRect.left - second.rect.right
        : second.rect.left - cardRect.right;
      return firstGap - secondGap;
    });
    return candidates[0]?.node ?? null;
  }

  function radarDiscardButton() {
    return [...document.querySelectorAll('flt-semantics[role="button"], flt-semantics[flt-tappable]')]
      .find((node) => isVisible(node) && /^(?:Concluído|Concluido)$/u.test(semanticLabel(node)))
      ?? null;
  }

  function installRadarKeyboardNavigation() {
    window.addEventListener('keydown', (event) => {
      const action = radarKeyboardAction(event.key);
      if (
        !action
        || event.defaultPrevented
        || event.repeat
        || hasFocusedTextEntry()
        || !isRadarOverlayOpen()
      ) {
        return;
      }

      const button = action === 'discard'
        ? radarDiscardButton()
        : radarNavigationButton(action);
      if (!button) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      button.click();
    }, { capture: true, signal: lifetime.signal });
  }

  // With Flutter accessibility on (which this script needs), the semantic text field of the
  // Radar prompt is rebuilt ~100 ms after it takes focus, which drops focus and collapses the
  // prompt. Zapia behaves the same without this script once accessibility is enabled. Keeping
  // the semantics tree invisible while the field settles lets it stay open; the field's input
  // then receives focus so typing works.
  const RADAR_PROMPT_SETTLE_MS = 900;

  function shieldRadarPrompt() {
    const host = document.querySelector('flt-semantics-host');
    if (!host || host.dataset.zapiaManagerShield) return;

    const restore = () => {
      host.style.visibility = '';
      delete host.dataset.zapiaManagerShield;
    };

    host.dataset.zapiaManagerShield = 'true';
    host.style.visibility = 'hidden';
    lifetime.signal.addEventListener('abort', restore, { once: true });
    later(() => {
      restore();
      document.querySelector('flt-semantics input, flt-semantics textarea')?.focus();
    }, RADAR_PROMPT_SETTLE_MS);
  }

  function installRadarProtection() {
    if (radarProtectionInterval) return;

    const handlePointerDown = (event) => {
      const kind = radarTargetKind(event.target);

      if (!kind) return;

      if (kind === 'prompt') shieldRadarPrompt();

      if (kind === 'close') {
        radarInteractionActive = false;
        later(
          refreshRadarOverlayState,
          350,
        );
        return;
      }

      radarInteractionActive = true;
      radarOverlayDetected = true;
    };

    const handleFocusIn = (event) => {
      const kind = radarTargetKind(event.target);

      if (kind && kind !== 'close') {
        radarInteractionActive = true;
        radarOverlayDetected = true;
      }
    };

    document.addEventListener(
      'pointerdown',
      handlePointerDown,
      {
        capture: true,
        passive: true,
        signal: lifetime.signal,
      },
    );

    document.addEventListener(
      'focusin',
      handleFocusIn,
      {
        capture: true,
        passive: true,
        signal: lifetime.signal,
      },
    );

    refreshRadarOverlayState();

    radarProtectionInterval = every(
      refreshRadarOverlayState,
      500,
    );
  }

  async function runCurrentChatShortcut(action) {
    try {
      await runChatAction(async () => {
        if (action === 'prefix-check') {
          await applyPrefix(
            null,
            `${preferences.prefixes[0]} `,
          );
        } else if (action === 'prefix-yellow') {
          await applyPrefix(
            null,
            `${preferences.prefixes[1]} `,
          );
        } else if (action === 'delete') {
          await deleteChat(null);
        }
      });
    } catch (error) {
      reportActionError(error, 'Shortcut action failed');
    }
  }

  function configurePreferences() {
    const dialog = document.createElement('dialog');

    dialog.className = 'zapia-manager-settings';
    dialog.dataset.zapiaManagerControl = 'true';
    protectManagedSurface(dialog);

    const title = document.createElement('h2');
    title.textContent = t('settings.title');

    const fields = document.createElement('div');
    fields.className = 'zapia-manager-settings-fields';

    const feedback = document.createElement('output');
    feedback.className = 'zapia-manager-settings-feedback';

    const languageWrapper = document.createElement('label');
    languageWrapper.textContent = t('settings.language');
    const languageSelect = document.createElement('select');
    languageSelect.dataset.zapiaManagerControl = 'true';
    for (const [value, labelKey] of [
      ['auto', 'settings.languageAuto'],
      ['pt-BR', 'settings.languagePtBr'],
      ['en', 'settings.languageEn'],
    ]) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = t(labelKey);
      option.selected = preferences.locale === value;
      languageSelect.append(option);
    }
    const languageHint = document.createElement('span');
    languageHint.className = 'zapia-manager-settings-hint';
    languageHint.textContent = t('settings.languageHint');
    languageWrapper.append(languageSelect, languageHint);
    fields.append(languageWrapper);

    const field = (label, value, readonly = false) => {
      const wrapper = document.createElement('label');
      wrapper.textContent = label;

      const input = document.createElement('input');
      input.value = value;
      input.readOnly = readonly;

      wrapper.append(input);
      fields.append(wrapper);

      return input;
    };

    const emojiOne = field(
      t('settings.firstPrefix'),
      preferences.prefixes[0],
    );

    const emojiTwo = field(
      t('settings.secondPrefix'),
      preferences.prefixes[1],
    );

    const shortcuts = {};

    for (const action of [
      'prefix-check',
      'prefix-yellow',
      'delete',
    ]) {
      const shortcutLabelKey = action === 'delete'
        ? 'settings.shortcutDelete'
        : action === 'prefix-check'
          ? 'settings.shortcutFirstPrefix'
          : 'settings.shortcutSecondPrefix';
      const input = field(
        t(shortcutLabelKey),
        shortcutLabel(preferences.shortcuts[action]),
        true,
      );

      shortcuts[action] = preferences.shortcuts[action];

      input.addEventListener('keydown', (event) => {
        if (shouldPassThroughShortcutKey(event)) return;

        event.preventDefault();
        event.stopPropagation();

        const shortcut = shortcutFromEvent(event);
        const error = shortcutValidationError(shortcut);

        if (error) {
          feedback.textContent = error;
          return;
        }

        shortcuts[action] = shortcut;
        input.value = shortcutLabel(shortcut);
        feedback.textContent = '';
      });
    }

    const includeActivityLabel = document.createElement('label');
    includeActivityLabel.textContent = t('settings.includeActivity');
    const includeActivity = document.createElement('input');
    includeActivity.type = 'checkbox';
    includeActivity.checked = preferences.copy.includeActivity;
    includeActivityLabel.append(includeActivity);
    fields.append(includeActivityLabel);

    const actions = document.createElement('div');
    actions.className = 'zapia-manager-settings-actions';

    const cancel = button(
      t('settings.cancel'),
      t('settings.cancelTooltip'),
      () => dialog.close(),
    );

    const save = button(
      t('settings.save'),
      t('settings.saveTooltip'),
      () => {
        const prefixes = [
          emojiOne.value.trim(),
          emojiTwo.value.trim(),
        ];

        const labels = Object.values(shortcuts).map(shortcutLabel);

        if (
          prefixes.some((emoji) => !emoji || emoji.length > 16)
          || new Set(prefixes).size !== 2
        ) {
          throw createCodedError('SETTINGS_INVALID_EMOJIS', 'Use two different emojis.');
        }

        if (
          Object.values(shortcuts).some((shortcut) => shortcutValidationError(shortcut))
          || new Set(labels).size !== labels.length
        ) {
          throw createCodedError(
            'SETTINGS_INVALID_SHORTCUTS',
            'Use valid shortcuts that differ from one another.',
          );
        }

        savePreferences(
          {
            ...preferences,
            locale: languageSelect.value,
            prefixes,
            shortcuts,
            copy: { includeActivity: includeActivity.checked },
          },
          window.localStorage,
        );

        closeRowMenu();
        dialog.close();
        mountControls();
        syncChatIdButton();
        syncChatInfoTitleCopyButton();
      },
    );

    if (preferences.hiddenChats?.length) {
      const hiddenSection = document.createElement('div');
      hiddenSection.className = 'zapia-manager-settings-hidden-section';
      const hiddenTitle = document.createElement('h3');
      hiddenTitle.textContent = t('settings.hiddenChats');
      const hiddenList = document.createElement('div');
      hiddenList.className = 'zapia-manager-settings-hidden-list';
      for (const hidden of preferences.hiddenChats) {
        const row = document.createElement('div');
        row.className = 'zapia-manager-settings-hidden-row';
        const label = document.createElement('span');
        label.textContent = hidden.title || hidden.id;
        const restore = button(t('settings.restore'), t('settings.restoreTooltip'), () => {
          unhideChat(hidden.id);
          dialog.close();
          configurePreferences();
        });
        row.append(label, restore);
        hiddenList.append(row);
      }
      hiddenSection.append(hiddenTitle, hiddenList);
      dialog.append(hiddenSection);
    }

    actions.append(cancel, save);
    dialog.append(title, fields, feedback, actions);

    dialog.addEventListener(
      'close',
      () => dialog.remove(),
      { once: true },
    );

    document.body.append(dialog);
    dialog.showModal();
  }

  // Accessibility semantics (which this script needs) put full-width transparent
  // buttons over every message, so a real click anywhere on a message acted as a tap
  // on it: opening its link or copying it. Swallowing only those semantic clicks
  // leaves Zapia's own pointer handling, which hits just the link text or the icon.
  // Clicks synthesised by this script are untrusted and keyboard activation has no
  // pointer position, so neither is affected.
  function installMessageClickGuard() {
    document.addEventListener('click', (event) => {
      if (!event.isTrusted || event.target?.tagName !== 'FLT-SEMANTICS' || isRadarOverlayOpen()) return;
      const composerTops = [...document.querySelectorAll('flt-semantics')]
        .filter((node) => semanticLabel(node).startsWith('Adicionar anexo'))
        .map((node) => node.getBoundingClientRect().top);
      // No chat composer means this is not a conversation view (Radar, empty states):
      // every control there is meant to be clicked, so the guard stays out of the way.
      if (!composerTops.length) return;
      const navRight = getChatViewport()?.nav?.getBoundingClientRect().right ?? 280;
      if (isChatBodyPoint({
        clientX: event.clientX,
        clientY: event.clientY,
        navRight,
        composerTop: Math.min(...composerTops),
      })) {
        event.stopImmediatePropagation();
        event.preventDefault();
      }
    }, { capture: true, signal: lifetime.signal });
  }

  function installSelectedChatTextCopy() {
    const selectedChatText = () => {
      const selection = window.getSelection();
      if (!selection?.rangeCount) return null;
      const composerTop = [...document.querySelectorAll('flt-semantics')]
        .filter((node) => semanticLabel(node).startsWith('Adicionar anexo'))
        .map((node) => node.getBoundingClientRect().top)
        .sort((first, second) => first - second)[0];
      const navRight = getChatViewport()?.nav?.getBoundingClientRect().right ?? 280;
      return selectedChatTextForCopy({
        pathname: location.pathname,
        text: selection.toString(),
        rect: selection.getRangeAt(0).getBoundingClientRect(),
        navRight,
        composerTop,
      });
    };

    document.addEventListener('keydown', (event) => {
      if (
        event.defaultPrevented
        || event.altKey
        || (!event.ctrlKey && !event.metaKey)
        || event.key.toLowerCase() !== 'c'
      ) return;
      const selected = selectedChatText();
      if (!selected) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      void copyChatInfoTitle(selected)
        .catch((error) => {
          console.error('[Zapia Manager] Failed to copy selected text:', error);
          toast(t('error.copySelectionFailed'), 'error');
        });
    }, { capture: true, signal: lifetime.signal });

    document.addEventListener('copy', (event) => {
      if (event.defaultPrevented) return;
      const selected = selectedChatText();
      if (!selected || !event.clipboardData) return;
      event.clipboardData.setData('text/plain', selected);
      event.preventDefault();
    }, { capture: true, signal: lifetime.signal });
  }

  function installKeyboardShortcuts() {
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && rowMenuController.isOpen()) {
        event.preventDefault();
        event.stopPropagation();
        closeRowMenu({ restoreFocus: true });
        return;
      }

      if (
        event.defaultPrevented
        || isEditableTarget(event.target)
        || hasFocusedTextEntry()
        || isRadarOverlayOpen()
      ) {
        return;
      }

      const action = currentChatShortcut(event);

      if (!action) return;

      event.preventDefault();
      event.stopPropagation();

      void runCurrentChatShortcut(action);
    }, { signal: lifetime.signal });

    document.addEventListener('pointerdown', (event) => {
      if (rowMenuController.isOpen() && !rowMenuController.contains(event.target) && !event.target.closest?.('.zapia-manager-chat-menu')) {
        closeRowMenu({ restoreFocus: false });
      }
    }, { signal: lifetime.signal, capture: true });
  }

  const SIDEBAR_SCROLL_STEP = 160;
  const activeFilters = new Set(restoredState?.filters ?? []);
  let knownChats = restoredState?.chats ?? [];
  let chatListVersion = 0;
  let chatScanRunning = false;
  let catalogueComplete = Boolean(restoredState?.complete
    && knownChats.every((chat) => typeof chat.pinned === 'boolean'));
  let chatScanStarted = catalogueComplete;
  let nativeSections = new WeakMap();
  let chatActionDepth = 0;
  let rescanTimer = null;
  let sidebarTopOffset = restoredState?.sidebarTopOffset ?? null;
  let sidebarHomePending = false;
  let activeCatalogueId = restoredState?.activeCatalogueId ?? null;
  let selectionAnchorId = null;

  // Ids of the chats between two rows of the visible list, both included (null if either is
  // not in the list, e.g. after a filter change).
  function chatRangeIds(chats, anchorId, targetId) {
    const from = chats.findIndex((chat) => chat.id === anchorId);
    const to = chats.findIndex((chat) => chat.id === targetId);
    if (from < 0 || to < 0) return null;
    return chats.slice(Math.min(from, to), Math.max(from, to) + 1).map((chat) => chat.id);
  }
  let activeCatalogueUrl = restoredState?.activeCatalogueUrl ?? location.href;
  for (const id of restoredState?.selection ?? []) selectedChatIds.add(id);

  function setKnownChats(next) {
    knownChats = next;
    chatListVersion += 1;
  }

  function pruneSelection() {
    const known = new Set(knownChats.map(({ id }) => id));

    for (const id of [...selectedChatIds]) {
      if (!known.has(id)) selectedChatIds.delete(id);
    }
  }

  function filteredChats() {
    const visibleKnownChats = excludeHiddenChats(knownChats, preferences.hiddenChats)
      .map((chat) => ({
        ...chat,
        unread: chat.threadId ? (unreadByThreadId.get(chat.threadId) ?? 0) : unreadCountForTitle(chat.title),
        pending: chat.threadId ? pendingThreadIds.has(chat.threadId) : isReplyPendingForTitle(chat.title),
      }));
    return filterChatsByQuery(
      catalogueView(visibleKnownChats, activeFilters, preferences.prefixes, preferences.view),
      catalogueSearchQuery,
    );
  }

  function nextFrame() {
    assertRuntimeActive();
    return new Promise((resolve, reject) => {
      let settled = false;
      let fallbackId;
      let frameId;
      const finish = () => {
        if (settled) return;
        settled = true;
        pendingWork.delete(cancel);
        window.clearTimeout(fallbackId);
        ownedTimeouts.delete(fallbackId);
        window.cancelAnimationFrame(frameId);
        ownedFrames.delete(frameId);
        resolve();
      };
      const cancel = () => {
        if (settled) return;
        settled = true;
        pendingWork.delete(cancel);
        window.clearTimeout(fallbackId);
        ownedTimeouts.delete(fallbackId);
        window.cancelAnimationFrame(frameId);
        ownedFrames.delete(frameId);
        reject(new DOMException('Userscript instance replaced.', 'AbortError'));
      };
      pendingWork.add(cancel);
      frameId = frame(finish);
      // rAF pauses in a backgrounded Flutter tab. This only releases the
      // liveness wait; scrollSidebar still proves a real semantic change.
      fallbackId = later(finish, 250);
    });
  }

  function captureNativeSections(viewport) {
    if (!viewport?.nav) return;
    for (const marker of viewport.nav.querySelectorAll('flt-semantics[role="button"][aria-expanded]')) {
      const label = semanticLabel(marker);
      if (label !== 'Fixados' && label !== 'Conversas') continue;
      const group = marker.parentElement;
      const bounds = nativeSections.get(group) ?? {};
      const rect = marker.getBoundingClientRect();
      const origin = group.getBoundingClientRect().top - group.scrollTop;
      if (label === 'Fixados') bounds.start = rect.bottom - origin;
      else bounds.end = rect.top - origin;
      nativeSections.set(group, bounds);
    }
  }

  function nativeChatRecord(row) {
    const group = row.parentElement;
    const bounds = nativeSections.get(group);
    const position = row.getBoundingClientRect().top - group.getBoundingClientRect().top + group.scrollTop;
    return {
      id: chatIdentity(row), title: chatTitle(row),
      pinned: pinnedBetweenSections(position, bounds?.start, bounds?.end),
    };
  }

  function collectSidebarChats() {
    const viewport = getChatViewport();
    captureNativeSections(viewport);
    return discoverChatRows(viewport, false).map(nativeChatRecord);
  }

  function sidebarSignature() {
    const rows = discoverChatRows();

    if (!rows.length) return '';

    const first = rows[0];
    const last = rows.at(-1);

    return `${chatIdentity(first)}|${
      Math.round(first.getBoundingClientRect().top)
    }|${chatIdentity(last)}|${
      Math.round(last.getBoundingClientRect().top)
    }`;
  }

  async function scrollSidebar(deltaY, timeoutMs = 600) {
    const viewport = getChatViewport();
    const view = document.querySelector('flutter-view');

    if (!viewport?.nav || !view) return false;

    const before = sidebarSignature();

    view.dispatchEvent(new WheelEvent('wheel', {
      deltaY,
      clientX: Math.round(viewport.navRect.left + viewport.navRect.width * 0.4),
      clientY: Math.round((viewport.top + viewport.bottom) / 2),
      bubbles: true,
      cancelable: true,
    }));

    const deadline = performance.now() + timeoutMs;

    while (performance.now() < deadline) {
      await nextFrame();

      if (sidebarSignature() !== before) {
        await nextFrame();
        await nextFrame();
        return true;
      }
    }

    return false;
  }

  async function scrollSidebarStep(deltaY) {
    if (await scrollSidebar(deltaY, 800)) return true;

    return scrollSidebar(deltaY, 1800);
  }

  function nativeNavigationAtHome(viewport = getChatViewport()) {
    if (!viewport?.nav) return false;
    const first = [...viewport.nav.querySelectorAll('flt-semantics[role="button"]')]
      .find((element) => isNewChatLabel(semanticLabel(element)));
    return Boolean(first && first.getBoundingClientRect().top >= viewport.navRect.top + HEADER_CLIP_TOP);
  }

  async function scrollSidebarToTop() {
    if (!getChatViewport()?.nav) return;
    while (!nativeNavigationAtHome()) {
      if (!(await scrollSidebarStep(-SIDEBAR_SCROLL_STEP * 8))) return;
    }
  }

  function visibleChatRowById(id) {
    return discoverChatRows().find(
      (row) => chatIdentity(row) === id,
    ) ?? null;
  }

  async function findChatRow(id) {
    if (!getChatViewport()?.nav) {
      throw createCodedError('CHAT_NOT_RENDERED', `Zapia did not render chat ${id}.`, { id });
    }

    // The native list loads its next page while it is scrolled, so a row far down can be
    // missing on the first pass; look again before giving up.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      assertRuntimeActive();
      let row = visibleChatRowById(id);

      if (row) return row;

      await scrollSidebarToTop();

      for (;;) {
        row = visibleChatRowById(id);

        if (row) return row;
        if (!(await scrollSidebarStep(SIDEBAR_SCROLL_STEP))) break;
      }

      row = visibleChatRowById(id);

      if (row) return row;
      await new Promise((resolve) => later(resolve, 1200));
    }

    throw createCodedError('CHAT_NOT_RENDERED', `Zapia did not render chat ${id}.`, { id });
  }

  async function scanAllChats() {
    if (chatScanRunning || chatActionDepth > 0) return;

    chatScanRunning = true;
    nativeSections = new WeakMap();
    chatListVersion += 1;

    try {
      if (!getChatViewport()?.nav) {
        if (apiSession) {
          chainAttempts = 0;
          lastThreadListRefresh = 0;
          await fetchThreadChain();
          reconcileCatalogue({ allowDuringScan: true });
        }
        return;
      }


      await scrollSidebarToTop();

      let found = [];

      for (;;) {
        found = mergeChatList(found, collectSidebarChats());

        if (!(await scrollSidebarStep(SIDEBAR_SCROLL_STEP))) break;
      }

      for (;;) {
        found = mergeChatList(found, collectSidebarChats());

        if (!(await scrollSidebarStep(-SIDEBAR_SCROLL_STEP))) break;
      }

      found = mergeChatList(found, collectSidebarChats());

      if (found.length) {
        setKnownChats(found);
        catalogueComplete = true;
        pruneSelection();
      }

      await scrollSidebarToTop();
    } catch (error) {
      if (error.name !== 'AbortError') throw error;
    } finally {
      chatScanRunning = false;
      chatListVersion += 1;
      if (!lifetime.signal.aborted) mountControls();
    }
  }

  function scheduleChatRescan() {
    if (lifetime.signal.aborted) return;
    window.clearTimeout(rescanTimer);

    rescanTimer = later(() => {
      void scanAllChats().catch((error) => reportActionError(error, 'Scheduled chat rescan failed'));
    }, 2500);
  }

  async function runChatAction(task, { refresh = true } = {}) {
    assertRuntimeActive();
    if (chatScanRunning) {
      throw createCodedError(
        'SCAN_IN_PROGRESS',
        'Wait for the chat list to finish loading.',
      );
    }
    if (chatActionDepth > 0) {
      throw createCodedError('ACTION_IN_PROGRESS', 'Wait for the current action to finish.');
    }

    chatActionDepth += 1;
    renderManagerPanel();

    try {
      await task();
    } finally {
      chatActionDepth -= 1;
      if (refresh) refreshAfterAction();
      renderManagerPanel();
    }
  }

  function queueFromSelection() {
    deletionQueue = knownChats
      .map(({ id }) => id)
      .filter((id) => selectedChatIds.has(id));
  }

  // Summary of a batch of per-chat actions; failures are listed instead of aborting the batch.
  function summarizeBatch(pastTense, total, done, failed, locale = 'en') {
    if (!failed.length) {
      return {
        kind: 'info',
        text: done === 1
          ? t('batch.summaryOne', { pastTense }, locale)
          : t('batch.summaryMany', { pastTense, count: done }, locale),
      };
    }
    const names = failed.slice(0, 3).map((item) => `"${item.title}"`).join(', ');
    const more = failed.length > 3 ? t('batch.moreFailed', { count: failed.length - 3 }, locale) : '';
    return {
      kind: done ? 'warning' : 'error',
      text: t('batch.summaryFailed', {
        pastTense,
        done,
        total,
        names,
        more,
        reason: failed[0].message,
      }, locale),
    };
  }

  // Runs one action per selected chat. A failure on one chat is recorded and the rest still
  // run; failed chats stay selected so the action can be retried on just those.
  async function runBatchAction(verb, pastTense, worker) {
    queueFromSelection();
    if (!deletionQueue.length) {
      throw createCodedError('NO_CHATS_SELECTED', 'Select at least one chat.');
    }
    const ids = [...deletionQueue];
    const failed = [];
    let done = 0;

    try {
      await runChatAction(async () => {
        for (const [index, id] of ids.entries()) {
          batchProgress = `${verb} ${index + 1}/${ids.length}`;
          renderManagerPanel();
          try {
            await worker(id);
            selectedChatIds.delete(id);
            done += 1;
          } catch (error) {
            if (error?.name === 'AbortError') throw error;
            console.error('[Zapia Manager] Batch action failed for chat:', {
              id,
              code: error?.code ?? null,
              message: error?.message ?? String(error),
              details: error?.details ?? null,
              error,
            });
            failed.push({
              id,
              title: knownChats.find((chat) => chat.id === id)?.title ?? id,
              message: formatUserError(error),
            });
            // A confirmation left open would block every following chat.
            if (nativeDeleteDialogOpen()) break;
          }
        }
      }, { refresh: false });
    } finally {
      batchProgress = '';
      deletionQueue = [];
    }

    refreshAfterAction();
    const result = summarizeBatch(pastTense, ids.length, done, failed, activeLocale());
    toast(result.text, result.kind);
    mountControls();
  }

  function applyPrefixToSelectedChats(prefix) {
    return runBatchAction(
      t('batch.verbPrefixing'),
      t('batch.pastPrefixed'),
      (id) => rediscoverAndApply(id, prefix),
    );
  }

  async function deleteSelectedChats() {
    if (nativeDeleteDialogOpen()) {
      throw createCodedError(
        'NATIVE_DIALOG_OPEN',
        'Finish or cancel the native Zapia dialog before deleting another chat.',
      );
    }

    await runBatchAction(
      t('batch.verbDeleting'),
      t('batch.pastDeleted'),
      rediscoverAndDelete,
    );
  }

  function pruneHiddenSelection() {
    const shown = new Set(filteredChats().map(({ id }) => id));

    for (const id of [...selectedChatIds]) {
      if (!shown.has(id)) selectedChatIds.delete(id);
    }
  }

  function toggleFilter(filter) {
    if (activeFilters.has(filter)) {
      activeFilters.delete(filter);
    } else {
      activeFilters.add(filter);
    }

    pruneHiddenSelection();
    renderManagerPanel();
  }

  function hideChat(chatId, chatTitle = '') {
    const current = preferences.hiddenChats ?? [];
    if (current.some((c) => c.id === chatId)) return;
    savePreferences(
      { ...preferences, hiddenChats: [...current, { id: chatId, title: chatTitle || chatId }] },
      window.localStorage,
    );
    selectedChatIds.delete(chatId);
    pruneHiddenSelection();
    renderManagerPanel();
  }

  function unhideChat(chatId) {
    const current = preferences.hiddenChats ?? [];
    savePreferences(
      { ...preferences, hiddenChats: current.filter((c) => c.id !== chatId) },
      window.localStorage,
    );
    renderManagerPanel();
  }

  function recordUnavailableChatFailure(error, chat) {
    const payload = buildSupportDiagnosticPayload(error, {
      id: chat.id,
      title: chat.title,
      url: location.href,
    });
    console.error('[Zapia Manager] Unrecoverable chat diagnostic report for Zapia support:', payload);
    hideChat(chat.id, chat.title);
    toast(
      t('recovery.hiddenAfterFailure', { title: chat.title }),
      'warning',
    );
  }

  async function promptUnavailableChatRecovery(chatId) {
    const chat = knownChats.find((c) => c.id === chatId) ?? { id: chatId, title: chatId };
    const confirmed = window.confirm(
      t('recovery.confirmDelete', { title: chat.title }),
    );
    if (!confirmed) return;

    try {
      await runChatAction(async () => {
        const row = await findChatRow(chatId);
        await deleteChat(row);
        toast(t('recovery.deleted', { title: chat.title }), 'info');
      }, { refresh: true });
    } catch (deleteError) {
      recordUnavailableChatFailure(deleteError, chat);
    }
  }

  function setViewOption(key, value) {
    savePreferences({ ...preferences, view: { ...preferences.view, [key]: value } }, window.localStorage);
    pruneHiddenSelection();
    renderManagerPanel();
  }

  function togglePanelMinimized() {
    savePreferences(
      { ...preferences, panel: { ...preferences.panel, minimized: !preferences.panel.minimized } },
      window.localStorage,
    );
    renderManagerPanel();
  }

  function openCatalogueSearch() {
    catalogueSearchOpen = true;
    renderManagerPanel({ focusKey: 'filter:search-input' });
  }

  function clearCatalogueSearch() {
    catalogueSearchOpen = false;
    catalogueSearchQuery = '';
    pruneHiddenSelection();
    renderManagerPanel({ focusKey: 'filter:search-toggle' });
  }

  function setCatalogueSearchQuery(query) {
    catalogueSearchQuery = query;
    pruneHiddenSelection();
    renderManagerPanel();
  }

  let activeRowMenu = null;

  const rowMenuController = createAriaMenuController({
    resolveTrigger: (focusKey) => {
      const panel = document.querySelector('[data-zapia-manager-panel]');
      return findControlByFocusKey(panel, focusKey);
    },
    protectSurface: protectManagedSurface,
  });

  function closeRowMenu(options = {}) {
    const restoreFocus = Boolean(options && typeof options === 'object' && options.restoreFocus);
    rowMenuController.close({ restoreFocus });
    activeRowMenu = rowMenuController.menuElement();
  }

  function openRowMenu(triggerButton, chat, { initialFocus = 'first' } = {}) {
    const renameItem = button(t('menu.rename'), t('menu.renameTooltip'), async () => {
      closeRowMenu({ restoreFocus: false });
      await runChatAction(async () => {
        const row = await openChatForAction(chat.id);
        if (row) await activateNativeChat(row);
        await openCurrentNativeActions();
        const editAction = await waitFor(
          () => visibleMenuAction(MENU_RENAME_ACTION),
          'the native rename action',
        );
        editAction.click();
      }, { refresh: false });
    }, { role: 'menuitem', tabIndex: -1 });

    const prefix0Item = button(
      t('menu.prefix', { emoji: preferences.prefixes[0] }),
      t('menu.prefixTooltip', { emoji: preferences.prefixes[0] }),
      async () => {
        closeRowMenu({ restoreFocus: false });
        await runChatAction(async () => {
          await rediscoverAndApply(chat.id, `${preferences.prefixes[0]} `);
        });
      },
      { role: 'menuitem', tabIndex: -1 },
    );

    const prefix1Item = button(
      t('menu.prefix', { emoji: preferences.prefixes[1] }),
      t('menu.prefixTooltip', { emoji: preferences.prefixes[1] }),
      async () => {
        closeRowMenu({ restoreFocus: false });
        await runChatAction(async () => {
          await rediscoverAndApply(chat.id, `${preferences.prefixes[1]} `);
        });
      },
      { role: 'menuitem', tabIndex: -1 },
    );

    const deleteItem = button(t('menu.delete'), t('menu.deleteTooltip'), async () => {
      closeRowMenu({ restoreFocus: false });
      assertChatTitle(chat.title);
      await runChatAction(async () => {
        await rediscoverAndDelete(chat.id);
      });
    }, { role: 'menuitem', tabIndex: -1, className: 'is-danger' });

    activeRowMenu = rowMenuController.open({
      triggerButton,
      chatId: chat.id,
      triggerFocusKey: `row:menu:${chat.id}`,
      items: [renameItem, prefix0Item, prefix1Item, deleteItem],
      initialFocus,
    });
  }

  async function openCatalogueChat(id) {
    try {
      await runChatAction(async () => {
        try {
          const row = await openChatForAction(id);
          if (row) await activateNativeChat(row);
        } finally {
          await scrollSidebarToTop();
        }
      }, { refresh: false });
    } catch (error) {
      if (!isUnavailableChatError(error)) throw error;
      const chat = knownChats.find((candidate) => candidate.id === id);
      const threadId = chat?.threadId ?? (chat ? threadIdsForTitle(chat.title)[0] : null);
      const status = threadId && apiSession ? await threadMessagesStatus(threadId).catch(() => null) : null;
      if (!shouldOfferChatDeletion(status)) {
        toast(
          t('recovery.slowLoad', { title: chat?.title ?? t('recovery.defaultChatName') }),
          'warning',
        );
        return;
      }
      await promptUnavailableChatRecovery(id);
    }
  }

  async function threadMessagesStatus(threadId) {
    const url = new URL(`/api/v1/threads/${encodeURI(threadId)}/messages`, apiSession.origin);
    for (const [name, value] of Object.entries(apiSession.params)) url.searchParams.set(name, value);
    url.searchParams.set('limit', '1');
    return (await fetch(url, { signal: lifetime.signal })).status;
  }

  function protectManagedSurface(element) {
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'pointercancel', 'mousedown', 'mouseup', 'click', 'wheel']) {
      element.addEventListener(type, (event) => event.stopPropagation(), { passive: true });
    }
  }

  function renderManagerPanel({ focusKey: requestedFocusKey = null } = {}) {
    let panel = document.querySelector('[data-zapia-manager-panel]');
    if (!panel) {
      panel = document.createElement('section');
      panel.className = 'zapia-manager-sidebar';
      panel.dataset.zapiaManagerPanel = 'true';
      panel.dataset.zapiaManagerControl = 'true';
      panel.setAttribute('aria-label', t('panel.title'));
      protectManagedSurface(panel);
      document.body.append(panel);
    }
    syncNativeSidebarLayout();
    const minimized = preferences.panel.minimized;
    panel.classList.toggle('is-minimized', minimized);
    const locale = activeLocale();
    const state = [
      locale,
      JSON.stringify(preferences),
      catalogueSearchOpen,
      catalogueSearchQuery,
      [...activeFilters].sort().join(','),
      chatScanRunning,
      chatActionDepth > 0,
      chatListVersion,
      activeCatalogueId,
      [...selectedChatIds].join('\u0001'),
      staleThreadIds.join(','),
      copyProgress,
      batchProgress,
      unreadSignature(),
      pendingSignature(),
    ].join('|');
    if (panel.dataset.zapiaManagerState === state) {
      if (requestedFocusKey) {
        restoreFocusSnapshot(panel, { key: requestedFocusKey, rowRole: null, rowIndex: -1 }, { minimized });
      }
      return;
    }
    const previousScroll = panel.querySelector('.zapia-manager-chat-list')?.scrollTop
      ?? restoredState?.listScroll ?? 0;
    const capturedFocus = captureFocusSnapshot(panel);
    const focusSnapshot = requestedFocusKey
      ? {
        key: requestedFocusKey,
        rowRole: parseRowFocusKey(requestedFocusKey)?.role ?? null,
        rowIndex: capturedFocus?.rowIndex ?? -1,
        selectionStart: null,
        selectionEnd: null,
        selectionDirection: null,
      }
      : capturedFocus;
    panel.dataset.zapiaManagerState = state;
    panel.setAttribute('aria-label', t('panel.title'));
    panel.replaceChildren();
    const chats = filteredChats();
    const busy = chatScanRunning || chatActionDepth > 0;

    try {
      const heading = document.createElement('div');
      heading.className = 'zapia-manager-panel-heading';
      const headingCopy = document.createElement('div');
      headingCopy.className = 'zapia-manager-panel-heading-copy';
      const title = document.createElement('strong');
      title.textContent = t('panel.title');
      const summary = document.createElement('span');
      summary.setAttribute('role', 'status');
      summary.textContent = batchProgress ? `${batchProgress}…` : chatScanRunning ? t('panel.loading')
        : selectedChatIds.size
          ? (selectedChatIds.size === 1
              ? t('panel.selectedOne')
              : t('panel.selected', { count: selectedChatIds.size }))
          : activeFilters.size || preferences.view.onlyUnprefixed || catalogueSearchQuery
            ? t('panel.filteredCount', { shown: chats.length, total: knownChats.length })
            : String(knownChats.length);
      headingCopy.append(title, document.createTextNode(' '), summary);
      const headingActions = document.createElement('div');
      headingActions.className = 'zapia-manager-panel-heading-actions';
      const settings = button('⚙', t('panel.settingsTooltip'), configurePreferences, {
        className: 'zapia-manager-settings-trigger',
        focusKey: 'panel:settings',
      });
      settings.disabled = busy;
      const minimize = button(
        minimized ? '+' : '-',
        minimized ? t('panel.expand') : t('panel.minimize'),
        togglePanelMinimized,
        {
          className: 'zapia-manager-minimize-trigger',
          focusKey: 'panel:minimize',
        },
      );
      headingActions.append(settings, minimize);
      heading.append(headingCopy, headingActions);
      panel.append(heading);
      if (minimized) return;

      if (staleThreadIds.length) {
        const notice = document.createElement('div');
        notice.className = 'zapia-manager-stale-notice';
        const message = document.createElement('span');
        message.textContent = staleThreadIds.length === 1
          ? t('panel.staleOne')
          : t('panel.staleMany', { count: staleThreadIds.length });
        const clean = button(
          t('panel.cleanUp'),
          t('panel.cleanUpTooltip'),
          purgeStaleThreads,
          { focusKey: 'stale:cleanup' },
        );
        clean.disabled = busy;
        notice.append(message, clean);
        panel.append(notice);
      }

      const filters = document.createElement('div');
      filters.className = 'zapia-manager-filters';
      if (catalogueSearchOpen) {
        const input = document.createElement('input');
        input.className = 'zapia-manager-search-input';
        input.dataset.zapiaManagerControl = 'true';
        input.dataset.focusKey = 'filter:search-input';
        input.type = 'search';
        input.value = catalogueSearchQuery;
        input.placeholder = t('panel.searchPlaceholder');
        input.setAttribute('aria-label', t('panel.searchLabel'));
        input.disabled = busy;
        input.addEventListener('input', () => setCatalogueSearchQuery(input.value));
        input.addEventListener('keydown', (event) => {
          if (event.key !== 'Escape') return;
          event.preventDefault();
          clearCatalogueSearch();
        });
        filters.append(input);
      } else {
        const unprefixed = button(
          '\u00a0',
          t('panel.filterUnprefixed'),
          () => setViewOption('onlyUnprefixed', !preferences.view.onlyUnprefixed),
          {
            className: 'zapia-manager-filter zapia-manager-unprefixed-filter',
            focusKey: 'filter:unprefixed',
            aria: { pressed: String(preferences.view.onlyUnprefixed) },
          },
        );
        unprefixed.classList.toggle('is-active', preferences.view.onlyUnprefixed);
        filters.append(unprefixed);
        for (const [key, label, hint] of [
          ['numbered', '[nº]', t('panel.filterNumbered')],
          ['prefix-0', preferences.prefixes[0], t('panel.filterPrefixFirst')],
          ['prefix-1', preferences.prefixes[1], t('panel.filterPrefixSecond')],
          ['unread', '●', t('panel.filterUnread')],
        ]) {
          const chip = button(label, hint, () => toggleFilter(key), {
            className: key === 'unread' ? 'zapia-manager-filter zapia-manager-unread-filter' : 'zapia-manager-filter',
            focusKey: `filter:${key}`,
            aria: { pressed: String(activeFilters.has(key)) },
          });
          chip.classList.toggle('is-active', activeFilters.has(key));
          filters.append(chip);
        }
      }
      const search = button(
        catalogueSearchOpen ? '×' : '🔍',
        catalogueSearchOpen ? t('panel.searchClear') : t('panel.searchLabel'),
        catalogueSearchOpen ? clearCatalogueSearch : openCatalogueSearch,
        {
          className: 'zapia-manager-search',
          focusKey: 'filter:search-toggle',
        },
      );
      search.classList.toggle('is-clear', catalogueSearchOpen);
      search.disabled = busy;
      const refresh = button('↻', t('panel.refresh'), scanAllChats, {
        className: 'zapia-manager-refresh',
        focusKey: 'filter:refresh',
      });
      refresh.disabled = busy;
      filters.append(search, refresh);
      panel.append(filters);

      const advanced = document.createElement('details');
      advanced.className = 'zapia-manager-view-options';
      advanced.open = panel.dataset.viewOptionsOpen === 'true';
      const advancedTitle = document.createElement('summary');
      advancedTitle.dataset.focusKey = 'view:summary';
      const hasActiveViewOption = Object.entries(preferences.view)
        .some(([key, value]) => key !== 'onlyUnprefixed' && value);
      advancedTitle.textContent = hasActiveViewOption
        ? t('panel.filtersAndPrioritiesActive')
        : t('panel.filtersAndPriorities');
      advanced.append(advancedTitle);
      advanced.addEventListener('toggle', () => { panel.dataset.viewOptionsOpen = String(advanced.open); });
      for (const [key, label] of [
        ['prioritizeAgents', t('panel.prioritizeAgents', { emoji: preferences.prefixes[1] })],
        ['prioritizeIds', t('panel.prioritizeIds')],
        ['hideCompleted', t('panel.hideCompleted', { emoji: preferences.prefixes[0] })],
      ]) {
        const field = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.dataset.viewOption = key;
        input.dataset.focusKey = `view:${key}`;
        input.checked = preferences.view[key];
        input.disabled = busy || (preferences.view.onlyUnprefixed && key.startsWith('prioritize'));
        input.addEventListener('change', () => setViewOption(key, input.checked));
        field.append(input, document.createTextNode(label));
        advanced.append(field);
      }
      panel.append(advanced);

      const list = document.createElement('div');
      list.className = 'zapia-manager-chat-list';
      if (!chats.length) {
        const empty = document.createElement('span');
        empty.className = 'zapia-manager-empty';
        empty.textContent = chatScanRunning ? t('panel.loadingChats') : t('panel.noChats');
        list.append(empty);
      }
      for (const [rowIndex, chat] of chats.entries()) {
        const option = document.createElement('div');
        option.className = 'zapia-manager-chat-option';
        option.classList.toggle('is-current', chat.id === activeCatalogueId);
        option.dataset.chatId = chat.id;
        option.dataset.pinned = String(chat.pinned);
        option.dataset.rowIndex = String(rowIndex);
        const select = document.createElement('input');
        select.type = 'checkbox';
        select.checked = selectedChatIds.has(chat.id);
        select.disabled = busy;
        select.dataset.focusKey = `row:select:${chat.id}`;
        select.setAttribute('aria-label', t('panel.selectChat', { title: chat.title }));
        const selectRange = (checked) => {
          const ids = chatRangeIds(chats, selectionAnchorId, chat.id);
          if (!ids) return false;
          for (const id of ids) {
            if (checked) selectedChatIds.add(id);
            else selectedChatIds.delete(id);
          }
          return true;
        };
        select.addEventListener('click', (event) => {
          const checked = select.checked;
          if (!(event.shiftKey && selectRange(checked))) {
            if (checked) selectedChatIds.add(chat.id);
            else selectedChatIds.delete(chat.id);
            selectionAnchorId = chat.id;
          }
          renderManagerPanel();
        });
        // Shift+click must extend the selection, not select the text of the rows in between.
        option.addEventListener('mousedown', (event) => {
          if (event.shiftKey) event.preventDefault();
        });
        const open = button(chat.title, t('panel.openChat', { title: chat.title }), () => openCatalogueChat(chat.id), {
          className: 'zapia-manager-chat-title',
          focusKey: `row:open:${chat.id}`,
          aria: chat.id === activeCatalogueId ? { current: 'page' } : undefined,
        });
        open.removeAttribute('title');
        open.disabled = busy;
        open.addEventListener('click', (event) => {
          if (!event.shiftKey) return;
          event.preventDefault();
          event.stopImmediatePropagation();
          if (!selectRange(true)) {
            selectedChatIds.add(chat.id);
            selectionAnchorId = chat.id;
          }
          renderManagerPanel();
        }, true);
        const menuOpenForRow = rowMenuController.isOpenFor(chat.id);
        const menu = button('⋯', t('panel.moreActions', { title: chat.title }), () => openRowMenu(menu, chat, { initialFocus: 'first' }), {
          id: safeDomId('zapia-manager-row-menu-trigger', chat.id),
          className: 'zapia-manager-chat-menu',
          focusKey: `row:menu:${chat.id}`,
          aria: {
            haspopup: 'menu',
            expanded: String(menuOpenForRow),
            controls: menuOpenForRow ? rowMenuController.menuId() : null,
          },
        });
        menu.disabled = busy;
        menu.addEventListener('keydown', (event) => {
          rowMenuController.handleTriggerKeydown(event, (initialFocus) => {
            openRowMenu(menu, chat, { initialFocus });
          });
        });
        option.append(select, open);
        if (chat.pending) {
          const spinner = document.createElement('span');
          spinner.className = 'zapia-manager-pending';
          spinner.textContent = '\u21bb';
          spinner.setAttribute('role', 'img');
          spinner.setAttribute('aria-label', t('panel.replying'));
          spinner.title = t('panel.replying');
          option.append(spinner);
        }
        if (chat.unread > 0) {
          const badge = document.createElement('span');
          badge.className = 'zapia-manager-unread';
          badge.textContent = chat.unread > 99 ? '99+' : String(chat.unread);
          badge.setAttribute(
            'aria-label',
            chat.unread === 1 ? t('panel.unreadOne') : t('panel.unreadMany', { count: chat.unread }),
          );
          option.append(badge);
        }
        option.append(menu);
        list.append(option);
      }
      panel.append(list);
      list.scrollTop = previousScroll;
      list.addEventListener('scroll', () => closeRowMenu({ restoreFocus: false }), { passive: true });

      if (selectedChatIds.size) {
        const actions = document.createElement('div');
        actions.className = 'zapia-manager-panel-actions';
        const prefixOk = button(
          t('panel.batchPrefix', {
            emoji: preferences.prefixes[0],
            shortcut: shortcutLabel(preferences.shortcuts['prefix-check']),
          }),
          t('panel.batchPrefixFirstTooltip'),
          () => applyPrefixToSelectedChats(`${preferences.prefixes[0]} `),
          { focusKey: 'batch:prefix-0' },
        );
        const prefixYellow = button(
          t('panel.batchPrefix', {
            emoji: preferences.prefixes[1],
            shortcut: shortcutLabel(preferences.shortcuts['prefix-yellow']),
          }),
          t('panel.batchPrefixSecondTooltip'),
          () => applyPrefixToSelectedChats(`${preferences.prefixes[1]} `),
          { focusKey: 'batch:prefix-1' },
        );
        const remove = button(
          t('panel.batchDelete', { shortcut: shortcutLabel(preferences.shortcuts.delete) }),
          t('panel.batchDeleteTooltip'),
          deleteSelectedChats,
          { focusKey: 'batch:delete' },
        );
        const clear = button(t('panel.clearSelection'), t('panel.clearSelectionTooltip'), () => {
          selectedChatIds.clear();
          selectionAnchorId = null;
          deletionQueue = [];
          renderManagerPanel();
        }, { focusKey: 'batch:clear' });
        for (const action of [prefixOk, prefixYellow, remove, clear]) action.disabled = busy;
        remove.disabled = busy || !selectedChatIds.size;
        const copyContext = button(
          copyProgress ? t('panel.copyingContext', { progress: copyProgress }) : t('panel.copyContext'),
          t('panel.copyContextTooltip'),
          copySelectedChatsContext,
          {
            className: 'zapia-manager-copy-context',
            focusKey: 'batch:copy-context',
          },
        );
        copyContext.disabled = Boolean(copyProgress);
        actions.append(copyContext, prefixOk, prefixYellow, remove, clear);
        panel.append(actions);
      }
    } finally {
      restoreFocusSnapshot(panel, focusSnapshot, { minimized });
    }
  }

  function removeManagerPanel() {
    document.querySelector(
      '[data-zapia-manager-panel]',
    )?.remove();
  }

  // Opens a chat for a native action. When its thread id is known the router is driven
  // directly (about 0.3 s) instead of finding and clicking its row in the native sidebar,
  // which scrolls the list from the top for every chat. The header must show the chat's
  // title before anything runs; otherwise the sidebar path is used. Returns the row to act
  // on, or null when the chat is already open.
  async function navigateToThread(threadId, title, { settle = 0 } = {}) {
    const targetUrl = existingThreadUrl(location.href, threadId);
    if (location.href !== targetUrl) {
      await dismissNativeMenu();
      history.pushState(null, '', targetUrl);
      window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
    }
    const ready = () => {
      const header = currentChatHeaderTitle();
      // Driving the router only shows the cached title; a chat that was not opened in this
      // session is not loaded and has no header actions, so those must exist too. The route
      // must be this exact thread: same-titled chats look identical in the header.
      return header
        && matchKey(header) === matchKey(title)
        && new URL(location.href).searchParams.get('pulsusNumber') === threadId
        && semanticMenuButton() ? header : null;
    };
    try {
      await waitFor(ready, 'the selected chat header', 1500);
      if (settle) {
        // With same-titled chats the previous chat's header can linger for a moment.
        await new Promise((resolve) => later(resolve, settle));
        if (!ready()) return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  async function openChatForAction(id) {
    const chat = knownChats.find((candidate) => candidate.id === id);
    const threadId = chat?.threadId ?? (chat ? threadIdsForTitle(chat.title)[0] : null);
    if (chat && threadId && await navigateToThread(threadId, chat.title, { settle: chat.duplicate ? 700 : 0 })) {
      activeCatalogueId = id;
      activeCatalogueUrl = location.href;
      return null;
    }
    if (chat?.duplicate) {
      // Same-titled rows cannot be told apart in the native sidebar; guessing could act on
      // the wrong chat, so only the exact route is allowed for them.
      throw createCodedError(
        'DUPLICATE_CHAT_OPEN_FAILED',
        `Could not open "${chat.title}" directly; it shares its title with another chat.`,
        { title: chat.title },
      );
    }
    return findChatRow(id);
  }

  // After an action the server list is the quick way to see new titles and removals; a full
  // sidebar scroll is only the fallback when no session has been captured yet.
  function refreshAfterAction() {
    if (!apiSession) {
      scheduleChatRescan();
      return;
    }
    const refresh = () => {
      chainAttempts = 0;
      lastThreadListRefresh = 0;
      void requestThreadChain();
    };
    refresh();
    // The server can still list a chat that was just deleted or renamed; ask again.
    later(refresh, 3000);
  }

  async function rediscoverAndApply(id, prefix) {
    await applyPrefix(await openChatForAction(id), prefix);
  }

  async function rediscoverAndDelete(id) {
    const title = knownChats.find((chat) => chat.id === id)?.title ?? '';
    await deleteChat(await openChatForAction(id), title);
    setKnownChats(withoutChatId(knownChats, id));
    selectedChatIds.delete(id);
    if (activeCatalogueId === id) activeCatalogueId = null;
  }
  function syncNativeSidebarLayout() {
    const panel = document.querySelector('[data-zapia-manager-panel]');
    if (!panel) return;
    const viewport = getChatViewport();
    if (nativeNavigationAtHome(viewport)) {
      sidebarTopOffset = viewport.top - viewport.navRect.top;
    }
    if (activeCatalogueUrl !== location.href) {
      activeCatalogueUrl = location.href;
      if (!chatActionDepth) activeCatalogueId = null;
    }
    const bounds = viewport
      ? sidebarPlacement(
        viewport.navRect,
        viewport.nav ? sidebarTopOffset : viewport.top - viewport.navRect.top,
        viewport.bottom,
        innerWidth,
        innerHeight,
      )
      : null;
    const focused = document.activeElement;
    const nativeEntry = focused instanceof Element
      && !focused.closest('[data-zapia-manager-control]')
      && isEditableTarget(focused)
      && viewport
      && focused.getBoundingClientRect().left < viewport.navRect.right;
    const action = visibleMenuAction(MENU_RENAME_ACTION);
    const menuOverlaps = Boolean(bounds && action && rectanglesOverlap(bounds, action.getBoundingClientRect()));
    panel.classList.toggle('is-sidebar-hidden', !bounds || isRadarOverlayOpen() || nativeEntry || menuOverlaps);
    if (bounds) {
      for (const [name, value] of Object.entries({
        left: `${bounds.left}px`, top: `${bounds.top}px`,
        width: `${bounds.width}px`, height: `${bounds.height}px`,
      })) {
        if (panel.style[name] !== value) panel.style[name] = value;
      }
    }
    if (viewport?.nav && !preferences.panel.minimized && !nativeNavigationAtHome(viewport) && !nativeEntry && !isRadarOverlayOpen()
      && !sidebarHomePending && !chatScanRunning && !chatActionDepth) {
      void scrollSidebarToTop().catch((error) => reportActionError(error, 'Scroll sidebar to top failed')).finally(() => {
        sidebarHomePending = false;
        if (!lifetime.signal.aborted) syncNativeSidebarLayout();
      });
    }
  }

  function installSidebarWheelGuard() {
    document.addEventListener('wheel', (event) => {
      if (!event.isTrusted || event.target?.closest?.('[data-zapia-manager-control]')) return;
      const panel = document.querySelector('.zapia-manager-sidebar:not(.is-sidebar-hidden):not(.is-minimized)');
      const viewport = getChatViewport();
      if (panel && pointInChatViewport(viewport, event.clientX, event.clientY)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, { capture: true, passive: false, signal: lifetime.signal });
  }

  function mountControls() {
    if (lifetime.signal.aborted) return;
    syncNativeSidebarLayout();

    if (apiSession && !chatScanStarted && !chatScanRunning && chatActionDepth === 0 && !getChatViewport()?.nav) {
      chatScanStarted = true;
      void scanAllChats().catch((error) => reportActionError(error, 'Initial chat scan failed'));
    }

    if (
      hasFocusedTextEntry()
      || isRadarOverlayOpen()
    ) {
      return;
    }

    enableFlutterSemantics();

    const viewport = getChatViewport();
    const rows = discoverChatRows(viewport);
    const hoverActionOpen = hasChatHoverAction(viewport);
    captureNativeSections(viewport);

    if (!shouldShowChatManager(rows) && !knownChats.length) {
      if (!hoverActionOpen) {
        removeManagerPanel();
      }

      return;
    }

    if (hoverActionOpen) {
      if (knownChats.length) renderManagerPanel();
      return;
    }

    if (!chatScanRunning) {
      const merged = mergeChatList(
        knownChats,
        rows.map(nativeChatRecord).filter(isOnServer),
      );

      if (merged.length !== knownChats.length
        || merged.some((chat, index) => chat.pinned !== knownChats[index]?.pinned)) {
        setKnownChats(merged);
      }
    }

    if (!chatScanStarted && rows.length && chatActionDepth === 0) {
      chatScanStarted = true;
      void scanAllChats().catch((error) => reportActionError(error, 'Sidebar chat scan failed'));
    }

    renderManagerPanel();
  }

  function scheduleMount() {
    if (observerScheduled) return;

    observerScheduled = true;

    queueMicrotask(() => {
      observerScheduled = false;
      mountControls();
    });
  }

  function installStyles() {
    const style = document.createElement('style');
    style.dataset.zapiaManagerStyle = 'true';
    style.textContent = `
      .zapia-manager-sidebar {
        position: fixed; z-index: 2147483647 !important; box-sizing: border-box;
        display: flex; flex-direction: column; overflow: hidden;
        left: 0; top: 0; width: 280px; max-height: calc(100vh - 80px);
        border: 0; border-right: 1px solid #272929; border-radius: 0;
        background: #181919; color: #f2f3f3;
        font: 13px/1.35 Inter, system-ui, sans-serif; pointer-events: auto !important;
      }
      .zapia-manager-sidebar.is-sidebar-hidden { visibility: hidden; pointer-events: none !important; }
      .zapia-manager-sidebar.is-minimized { height: auto !important; overflow: visible; border: 0; border-right: 1px solid transparent; background: transparent; pointer-events: none !important; }
      .zapia-manager-sidebar.is-minimized .zapia-manager-panel-heading { justify-content: flex-end; }
      .zapia-manager-sidebar.is-minimized .zapia-manager-panel-heading-copy,
      .zapia-manager-sidebar.is-minimized .zapia-manager-settings-trigger { display: none; }
      .zapia-manager-sidebar.is-minimized .zapia-manager-panel-heading-actions,
      .zapia-manager-sidebar.is-minimized .zapia-manager-minimize-trigger { pointer-events: auto !important; }
      .zapia-manager-panel-heading-copy { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
      .zapia-manager-panel-heading-copy strong { font-size: 13px; font-weight: 600; color: #f2f3f3; }
      .zapia-manager-panel-heading-copy span { font-size: 11px; color: #a4abaa; }
      .zapia-manager-panel-heading { flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 2px 22px 14px 12px; min-block-size: 32px; }
      .zapia-manager-filters { flex: 0 0 auto; display: flex; gap: 6px; padding: 0 12px 8px; border-bottom: 1px solid #292b2b; }
      .zapia-manager-button { border: 1px solid #373b3b; border-radius: 6px; background: transparent; color: inherit; cursor: pointer; font: inherit; min-block-size: 28px; padding: 4px 7px; pointer-events: auto !important; }
      .zapia-manager-button:hover:not(:disabled) { background: #2a2e2e; }
      .zapia-manager-button:focus-visible { outline: 2px solid #32bfa6; outline-offset: 2px; }
      .zapia-manager-button:disabled { opacity: .45; cursor: default; }
      .zapia-manager-settings-trigger, .zapia-manager-minimize-trigger { border: 0; font-size: 13px; color: #b3baba; padding: 0; min-block-size: 22px; line-height: 1; }
      .zapia-manager-minimize-trigger { display: inline-flex; align-items: center; justify-content: center; inline-size: 24px; block-size: 24px; }
      .zapia-manager-settings-trigger { padding: 2px 4px; }
      .zapia-manager-filter { min-inline-size: 32px; font-size: 12px; min-block-size: 26px; }
      .zapia-manager-filter.is-active { background: #24443d; border-color: #34a38d; }
      .zapia-manager-search { margin-inline-start: auto; min-block-size: 26px; min-inline-size: 28px; }
      .zapia-manager-search.is-clear { margin-inline-start: 0; }
      .zapia-manager-search-input { box-sizing: border-box; flex: 1 1 auto; min-inline-size: 0; border: 1px solid #454d4b; border-radius: 6px; background: #242828; color: inherit; font: inherit; padding: 4px 7px; }
      .zapia-manager-search-input:focus-visible { outline: 2px solid #32bfa6; outline-offset: 1px; }
      .zapia-manager-refresh { min-block-size: 26px; min-inline-size: 28px; }
      .zapia-manager-view-options { flex: 0 0 auto; padding: 0 12px 4px; border-bottom: 1px solid #292b2b; font-size: 11px; color: #cbd4dc; }
      .zapia-manager-view-options summary { cursor: pointer; padding: 4px 0; color: #b3baba; user-select: none; }
      .zapia-manager-view-options label { display: flex; align-items: center; gap: 7px; padding: 3px 0; line-height: 1.3; }
      .zapia-manager-view-options label:has(input:disabled) { opacity: .5; }
      .zapia-manager-view-options input { flex: 0 0 auto; inline-size: 14px; block-size: 14px; margin: 0; accent-color: #32bfa6; }
      .zapia-manager-chat-list { flex: 1 1 auto; min-block-size: 0; overflow: auto; overscroll-behavior: contain; padding: 4px 6px 8px; scrollbar-width: thin; scrollbar-color: #4e5553 transparent; }
      .zapia-manager-chat-option { display: flex; align-items: center; gap: 7px; padding: 2px 6px; min-inline-size: 0; border-radius: 7px; user-select: text; }
      .zapia-manager-chat-option:hover, .zapia-manager-chat-option.is-current { background: #2a2e2e; }
      .zapia-manager-chat-option input { flex: 0 0 auto; inline-size: 14px; block-size: 14px; margin: 0; accent-color: #32bfa6; }
      .zapia-manager-chat-title { flex: 1 1 auto; min-inline-size: 0; text-align: left; border: 0; padding: 8px 0; overflow-wrap: anywhere; user-select: text; font-size: 12px; line-height: 1.4; }
      .zapia-manager-chat-title:hover:not(:disabled) { background: transparent; }
      .zapia-manager-unread { flex: 0 0 auto; min-inline-size: 18px; padding: 0 6px; border-radius: 9px; background: #1f8f7a; color: #e9fffa; font-size: 11px; font-weight: 700; line-height: 18px; text-align: center; box-sizing: border-box; }
      .zapia-manager-unread-filter { color: #2fb59b; }
      .zapia-manager-pending { flex: 0 0 auto; inline-size: 18px; text-align: center; font-size: 15px; line-height: 18px; color: #8fa3b3; animation: zapia-manager-spin 1.4s linear infinite; }
      @keyframes zapia-manager-spin { to { transform: rotate(360deg); } }
      .zapia-manager-chat-menu { flex: 0 0 auto; border: 0; padding: 0 2px; min-inline-size: 20px; opacity: 0; }
      .zapia-manager-chat-option:hover .zapia-manager-chat-menu,
      .zapia-manager-chat-option:focus-within .zapia-manager-chat-menu,
      .zapia-manager-chat-menu[aria-expanded="true"] { opacity: 1; }
      .zapia-manager-row-menu {
        position: fixed; z-index: 2147483647; display: flex; flex-direction: column;
        min-inline-size: 148px; background: #1e2020; border: 1px solid #373b3b;
        border-radius: 8px; box-shadow: 0 8px 24px #000a; padding: 4px; gap: 2px;
        font: 13px/1.35 Inter, system-ui, sans-serif; pointer-events: auto !important;
      }
      .zapia-manager-row-menu button {
        display: flex; align-items: center; justify-content: flex-start;
        inline-size: 100%; border: 0; border-radius: 5px; background: transparent;
        color: #f2f3f3; padding: 6px 10px; font-size: 12px; text-align: left;
        cursor: pointer; min-block-size: 26px;
      }
      .zapia-manager-row-menu button:hover:not(:disabled),
      .zapia-manager-row-menu button:focus { background: #2a2e2e; }
      .zapia-manager-row-menu button:focus-visible { outline: 2px solid #32bfa6; outline-offset: -2px; }
      .zapia-manager-row-menu button:disabled { opacity: .45; cursor: default; }
      .zapia-manager-row-menu button.is-danger { color: #f28b82; }
      .zapia-manager-row-menu button.is-danger:hover:not(:disabled),
      .zapia-manager-row-menu button.is-danger:focus { background: #4a2222; }
      .zapia-manager-empty { display: block; padding: 12px 8px; color: #a4abaa; }
      .zapia-manager-panel-actions { flex: 0 0 auto; display: grid; grid-template-columns: 1fr 1fr; gap: 5px; padding: 8px; border-top: 1px solid #292b2b; font-size: 11px; }
      .zapia-manager-settings { z-index: 2147483647; inline-size: min(360px, calc(100vw - 32px)); border: 1px solid #454d4b; border-radius: 10px; background: #181919; color: #f2f3f3; box-shadow: 0 16px 40px #0008; font: 14px/1.35 Inter, system-ui, sans-serif; }
      .zapia-manager-settings::backdrop { background: #0009; }
      .zapia-manager-settings h2 { margin: 0 0 12px; font-size: 16px; }
      .zapia-manager-settings-fields { display: grid; gap: 10px; }
      .zapia-manager-settings label { display: grid; gap: 4px; color: #cbd4dc; font-size: 12px; }
      .zapia-manager-settings input, .zapia-manager-settings select { box-sizing: border-box; inline-size: 100%; border: 1px solid #454d4b; border-radius: 5px; background: #242828; color: #f2f3f3; font: inherit; padding: 7px; }
      .zapia-manager-settings-hint { color: #9aa5a3; font-size: 11px; }
      .zapia-manager-settings-feedback { display: block; min-block-size: 18px; margin-top: 8px; color: #f0b65a; font-size: 12px; }
      .zapia-manager-settings-actions { display: flex; justify-content: flex-end; gap: 7px; margin-top: 14px; }
      .zapia-manager-settings-hidden-section { margin-top: 14px; padding-top: 10px; border-top: 1px solid #373b3b; }
      .zapia-manager-settings-hidden-section h3 { margin: 0 0 8px; font-size: 13px; color: #f0b65a; }
      .zapia-manager-settings-hidden-list { display: grid; gap: 6px; max-block-size: 140px; overflow: auto; }
      .zapia-manager-settings-hidden-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; padding: 3px 0; border-bottom: 1px dashed #2a2e2e; }
      .zapia-manager-settings-hidden-row span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-inline-size: 200px; }
      .zapia-manager-toast { position: fixed; z-index: 2147483647 !important; right: 16px; bottom: 16px; max-inline-size: min(420px, calc(100vw - 32px)); padding: 10px; border-radius: 6px; background: #222; color: #fff; font: 14px system-ui, sans-serif; pointer-events: auto !important; }
      .zapia-manager-toast-error { background: #9f1d1d; }
      .zapia-manager-toast-warning { background: #7b5600; }
      .zapia-manager-chat-info-copy-feedback { position: fixed; z-index: 2147483647 !important; transform: translateX(-50%); border: 1px solid #44c29d; border-radius: 999px; background: #164f42; color: #e9fffa; box-shadow: 0 4px 14px #0009; padding: 6px 10px; font: 600 12px system-ui, sans-serif; pointer-events: none !important; }
      .zapia-manager-chat-info-copy-button { position: fixed; z-index: 2147483647 !important; border: 1px solid #373b3b; border-radius: 6px; background: #181919; color: #f2f3f3; font: 600 12px/1.2 Inter, system-ui, sans-serif; padding: 4px 8px; min-block-size: 26px; box-shadow: 0 2px 10px #0006; pointer-events: auto !important; }
      .zapia-manager-chat-info-copy-button:hover:not(:disabled) { background: #2a2e2e; }
      .zapia-manager-chat-info-copy-button:focus-visible { outline: 2px solid #32bfa6; outline-offset: 2px; }
      flt-semantics[role="group"], flt-semantics[role="group"] * {
        -webkit-user-select: text !important; user-select: text !important;
      }
      .zapia-manager-chat-id { position: fixed; z-index: 2147483647 !important; display: flex; overflow: hidden; max-inline-size: min(420px, calc(100vw - 32px)); border: 1px solid #31b8a4; border-radius: 999px; background: #1f554e; box-shadow: 0 2px 0 #000; pointer-events: auto !important; }
      .zapia-manager-chat-id-apply, .zapia-manager-chat-id-dismiss { border: 0; background: transparent; color: #fff; font: 600 14px system-ui, sans-serif; cursor: pointer; }
      .zapia-manager-chat-id-apply { overflow: hidden; padding: 8px 12px; text-overflow: ellipsis; white-space: nowrap; }
      .zapia-manager-chat-id-apply:disabled { cursor: wait; opacity: .6; }
      .zapia-manager-chat-id-dismiss { flex: 0 0 32px; border-inline-start: 1px solid rgba(255,255,255,.28); font-size: 22px; line-height: 1; }
      .zapia-manager-chat-id-dismiss:hover, .zapia-manager-chat-id-dismiss:focus-visible { background: rgba(0,0,0,.22); outline: 0; }
      .zapia-manager-stale-notice { flex: 0 0 auto; display: flex; align-items: center; gap: 8px; padding: 6px 8px; font-size: 11px; background: #3a2e12; color: #f0d9a0; border-bottom: 1px solid #292b2b; }
      .zapia-manager-stale-notice span { flex: 1; min-width: 0; }
      .zapia-manager-copy-context { grid-column: 1 / -1; }
      .zapia-manager-settings input[type="checkbox"] { inline-size: auto; justify-self: start; }
      .zapia-manager-context-dialog { inline-size: min(640px, calc(100vw - 32px)); }
      .zapia-manager-context-text { box-sizing: border-box; inline-size: 100%; block-size: min(50vh, 320px); border: 1px solid #454d4b; border-radius: 5px; background: #242828; color: #f2f3f3; font: 12px/1.4 ui-monospace, monospace; padding: 8px; resize: none; }
    `;
    document.head.append(style);
  }

  const THREAD_CACHE_DB = 'basechatsbox';
  const THREAD_CACHE_STORE = 'box';
  const STALE_BACKUP_KEY = 'zapia_manager_stale_thread_backup_v1';
  const threadPages = new Map();
  let unreadByThreadId = new Map();
  let titleIndexCache = null;
  let staleThreadIds = [];
  let staleCheckScheduled = false;
  let routeThreadId = null;
  const REPLY_STATUS_DB = 'threadreplystatusbox';
  let pendingThreadIds = new Set();
  let pendingTitleKeys = new Set();
  let threadsVersion = 0;
  let reconciledKey = '';
  let serverKeysCache = { version: -1, keys: null };
  let untitledRefreshes = 0;
  let lastUntitledRefresh = 0;
  let replyStatusWarned = false;

  // received: [{ id, unread }]. A complete has_unread=true list names every unread
  // thread, so anything absent from it is read. The chat that is open counts as read.
  function mergeUnreadCounts(current, received, { complete = false, openId = null } = {}) {
    const next = new Map(current);
    if (complete) {
      for (const id of next.keys()) next.set(id, 0);
    }
    for (const { id, unread } of received) next.set(id, unread);
    if (openId && next.has(openId)) next.set(openId, 0);
    return next;
  }

  function syncOpenThreadRead() {
    const id = new URL(location.href).searchParams.get('pulsusNumber');
    if (!id || id === routeThreadId) return;
    routeThreadId = id;
    if ((unreadByThreadId.get(id) ?? 0) > 0) {
      unreadByThreadId = mergeUnreadCounts(unreadByThreadId, [], { openId: id });
      renderManagerPanel();
    }
  }
  const SESSION_PARAMS = ['contact_number', 'device_id', 'user_email', 'auth_token'];
  let apiSession = null;
  let copyProgress = '';

  function requestUrl(input) {
    try {
      const raw = typeof input === 'string' || input instanceof URL ? String(input) : input?.url;
      return new URL(raw, location.href);
    } catch {
      return null;
    }
  }

  // Keeps the session parameters Zapia itself sends, so the copy action can read
  // the user's own chats through the same API with the same credentials.
  function captureApiSession(input) {
    const url = requestUrl(input);
    if (!url?.pathname.startsWith('/api/v1/')) return;
    const params = {};
    for (const name of SESSION_PARAMS) {
      const value = url.searchParams.get(name);
      if (!value) return;
      params[name] = value;
    }
    apiSession = { origin: url.origin, params };
  }

  function threadsPageRequest(input) {
    const url = requestUrl(input);
    if (!url || !/\/api\/v1\/threads$/u.test(url.pathname)) return null;
    for (const name of url.searchParams.keys()) {
      if (!THREAD_LIST_PARAMS.has(name)) return null;
    }
    // The has_unread=true list is a subset: it refreshes unread counts, never the page chain.
    const unreadFlag = url.searchParams.get('has_unread');
    if (unreadFlag !== null && unreadFlag !== 'true') return null;
    return { before: url.searchParams.get('before'), unreadOnly: unreadFlag === 'true' };
  }

  function recordThreadsPage(request, body) {
    if (!body || !Array.isArray(body.threads)) return;
    const received = [...(body.threads_pinned ?? []), ...body.threads]
      .filter((thread) => typeof thread?.id === 'string');
    unreadByThreadId = mergeUnreadCounts(
      unreadByThreadId,
      received.map((thread) => ({
        id: thread.id,
        unread: Number.isFinite(thread.unread_count) ? thread.unread_count : 0,
      })),
      {
        complete: request.unreadOnly && body.has_more !== true,
        openId: new URL(location.href).searchParams.get('pulsusNumber'),
      },
    );
    if (!request.unreadOnly) {
      threadPages.set(request.before, {
        before: request.before,
        nextCursor: body.next_cursor ?? null,
        hasMore: body.has_more === true,
        threads: received.map((thread) => ({
          id: thread.id,
          label: typeof thread.label === 'string' ? thread.label : '',
          pinned: (body.threads_pinned ?? []).some((pinned) => pinned?.id === thread.id),
          createdAt: typeof thread.created_at === 'string' ? thread.created_at : '',
        })),
      });
      titleIndexCache = null;
      threadsVersion += 1;
    }
    scheduleStaleCheck();
  }

  function unreadSignature() {
    return [...unreadByThreadId].filter(([, count]) => count > 0)
      .map(([id, count]) => `${id}:${count}`).join(',');
  }

  function pendingSignature() {
    return `${[...pendingThreadIds].sort().join(',')}|${[...pendingTitleKeys].sort().join(',')}`;
  }

  // Zapia keeps one record per thread whose answer it is still waiting for, e.g.
  // {"status":"pending","statusText":"Analisando",...}, possibly JSON-encoded twice.
  function parseReplyStatus(value) {
    try {
      let parsed = value;
      for (let pass = 0; pass < 2 && typeof parsed === 'string'; pass += 1) parsed = JSON.parse(parsed);
      return parsed?.status === 'pending';
    } catch {
      return false;
    }
  }

  async function readPendingThreadIds() {
    const db = await openThreadCache(REPLY_STATUS_DB);
    try {
      const store = db.transaction(THREAD_CACHE_STORE, 'readonly').objectStore(THREAD_CACHE_STORE);
      const [keys, values] = await Promise.all([idbRequest(store.getAllKeys()), idbRequest(store.getAll())]);
      return new Set(keys.filter((key, index) => parseReplyStatus(values[index])));
    } finally {
      db.close();
    }
  }

  let lastThreadListRefresh = 0;

  function isKnownThreadId(id) {
    for (const page of threadPages.values()) {
      if (page.threads.some((thread) => thread.id === id)) return true;
    }
    return false;
  }

  // Follows the paginated thread list from the first page to its end. Our own requests go
  // through the observer like Zapia's, so the observed page chain becomes complete.
  async function fetchThreadChain() {
    let before = null;
    for (let page = 0; page < 20; page += 1) {
      const url = new URL('/api/v1/threads', apiSession.origin);
      for (const [name, value] of Object.entries(apiSession.params)) url.searchParams.set(name, value);
      url.searchParams.set('limit', '50');
      if (before) url.searchParams.set('before', before);
      const response = await fetch(url, { signal: lifetime.signal });
      if (!response.ok) return;
      const body = await response.json();
      if (!body.has_more || !body.next_cursor) return;
      before = body.next_cursor;
    }
  }

  let chainAttempts = 0;

  // At most three tries in a row, so a list that never completes cannot cause endless polling.
  function requestThreadChain() {
    if (lifetime.signal.aborted || !apiSession || chainAttempts >= 3
      || Date.now() - lastThreadListRefresh <= 5000) return Promise.resolve();
    chainAttempts += 1;
    lastThreadListRefresh = Date.now();
    return fetchThreadChain().catch(() => {});
  }

  const retainedTitles = new Set();

  // The server list is the truth for which chats exist and what they are called. A chat that
  // was just created or renamed (Zapia names it after its first message) would otherwise
  // keep its old title in the panel next to the new one until the next full sidebar scan.
  // Server threads in list order -> catalogue entries, one per thread. The first chat with a
  // title keeps the plain `text:<title>` id; further chats with the same title get `#2`, `#3`.
  // Entries carry the thread id, so actions, unread counts and the copy action address the
  // exact chat even when titles repeat.
  function reconcileChatList(chats, serverThreads) {
    const threads = [...serverThreads].filter((thread) => thread.label);
    const labelCount = new Map();
    for (const thread of threads) {
      const key = matchKey(thread.label);
      labelCount.set(key, (labelCount.get(key) ?? 0) + 1);
    }
    const existing = new Map(chats.map((chat) => [chat.id, chat]));
    const seen = new Map();
    const used = new Set();
    const next = [];
    for (const thread of threads) {
      const key = matchKey(thread.label);
      const ordinal = (seen.get(key) ?? 0) + 1;
      seen.set(key, ordinal);
      const id = ordinal === 1 ? `text:${thread.label}` : `text:${thread.label}#${ordinal}`;
      const duplicate = labelCount.get(key) > 1;
      used.add(id);
      const chat = existing.get(id);
      next.push(chat
        && chat.pinned === thread.pinned
        && chat.threadId === thread.id
        && Boolean(chat.duplicate) === duplicate
        ? chat
        : { id, title: thread.label, pinned: thread.pinned, threadId: thread.id, duplicate });
    }
    const dropped = chats.filter((chat) => !used.has(chat.id));
    return { next, dropped };
  }

  // Labels of every server thread, or null while the list is incomplete or a brand-new chat
  // still has no title (Zapia names it ~15 s after the first message).
  function serverLabelKeys() {
    if (serverKeysCache.version === threadsVersion) return serverKeysCache.keys;
    const server = threadListFromPages([...threadPages.values()]);
    const threads = server ? [...server.values()] : [];
    // Only a chat created within the last minutes counts as "about to get a title".
    const waiting = threads.some((thread) => !thread.label && Date.now() - Date.parse(thread.createdAt) < 180000);
    const keys = server && threads.length && !waiting
      ? new Set(threads.filter((thread) => thread.label).map((thread) => matchKey(thread.label)))
      : null;
    serverKeysCache = { version: threadsVersion, keys };
    return keys;
  }

  // Native rows can lag behind the server (the sidebar keeps the first-message title for a
  // couple of seconds after the rename) and Flutter recycles nodes, so once the whole server
  // list is known only rows it knows are allowed into the catalogue.
  function isOnServer(chat) {
    const keys = serverLabelKeys();
    return !keys || keys.has(matchKey(chat.title));
  }

  function reconcileCatalogue({ allowDuringScan = false } = {}) {
    if ((!allowDuringScan && chatScanRunning) || chatActionDepth > 0) return;
    // Zapia delivers the generated title without refetching the list, so ask for it ourselves
    // while a new chat is untitled (every 4 s, at most 40 times).
    if (threadListFromPages([...threadPages.values()]) && !serverLabelKeys()) {
      if (apiSession && untitledRefreshes < 40 && Date.now() - lastUntitledRefresh >= 4000) {
        untitledRefreshes += 1;
        lastUntitledRefresh = Date.now();
        void fetchThreadChain().catch(() => {});
      }
    } else {
      untitledRefreshes = 0;
    }
    const key = `${chatListVersion}:${threadsVersion}`;
    if (key === reconciledKey) return;
    const server = threadListFromPages([...threadPages.values()]);
    if (!server) return;
    chainAttempts = 0;
    reconciledKey = key;
    if (!serverLabelKeys()) return;

    const { next, dropped } = reconcileChatList(knownChats, server.values());
    const signature = (list) => list.map((chat) => `${chat.id}|${chat.pinned}|${chat.threadId ?? ''}|${chat.duplicate ? 1 : 0}`).join('\n');
    catalogueComplete = true;
    chatScanStarted = true;
    if (signature(next) === signature(knownChats)) return;

    for (const chat of dropped) retainedTitles.add(chat.title);
    setKnownChats(next);
    reconciledKey = `${chatListVersion}:${threadsVersion}`;
    pruneSelection();
    if (activeCatalogueId && !next.some((chat) => chat.id === activeCatalogueId)) activeCatalogueId = null;
    renderManagerPanel();
  }

  function labelForThreadId(id) {
    for (const page of threadPages.values()) {
      const thread = page.threads.find((candidate) => candidate.id === id);
      if (thread?.label) return thread.label;
    }
    return null;
  }

  // A chat without a server title yet (just created) is matched through its cache record,
  // which holds the title the sidebar is drawing.
  async function titleKeysForUnlabeled(ids) {
    const unlabeled = ids.filter((id) => !labelForThreadId(id));
    if (!unlabeled.length) return new Set();
    try {
      const found = await staleThreadTitles(unlabeled);
      return new Set(found.filter(({ title }) => title).map(({ title }) => matchKey(title)));
    } catch {
      return new Set();
    }
  }

  async function refreshPendingReplies() {
    let next;
    try {
      next = await readPendingThreadIds();
    } catch (error) {
      if (!replyStatusWarned) {
        replyStatusWarned = true;
        console.warn('[Zapia Manager] could not read pending replies:', error);
      }
      return;
    }
    if (!lifetime.signal.aborted && [...next].some((id) => !isKnownThreadId(id))) {
      void requestThreadChain();
    }
    const titles = await titleKeysForUnlabeled([...next]);
    const signature = `${[...next].sort().join(',')}|${[...titles].sort().join(',')}`;
    if (lifetime.signal.aborted || signature === pendingSignature()) return;
    pendingThreadIds = next;
    pendingTitleKeys = titles;
    renderManagerPanel();
  }

  function isReplyPendingForTitle(title) {
    if (pendingTitleKeys.has(matchKey(title))) return true;
    return pendingThreadIds.size > 0
      && threadIdsForTitle(title).some((id) => pendingThreadIds.has(id));
  }

  // Observation only: Zapia receives the original promise untouched, and our
  // read of a cloned response can never affect its own request.
  function installThreadListObserver() {
    const originalFetch = window.fetch;
    if (typeof originalFetch !== 'function') return;
    const observedFetch = function fetch(...args) {
      const promise = originalFetch.apply(this, args);
      captureApiSession(args[0]);
      const request = threadsPageRequest(args[0]);
      if (request) {
        promise
          .then((response) => (response.ok ? response.clone().json() : null))
          .then((body) => recordThreadsPage(request, body))
          .catch(() => {});
      }
      return promise;
    };
    window.fetch = observedFetch;
    lifetime.signal.addEventListener('abort', () => {
      if (window.fetch === observedFetch) window.fetch = originalFetch;
    }, { once: true });
  }

  function idbRequest(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  // Never creates the database: opening a missing one aborts its upgrade.
  function openThreadCache(name = THREAD_CACHE_DB) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(name);
      request.onupgradeneeded = () => request.transaction.abort();
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        if (db.objectStoreNames.contains(THREAD_CACHE_STORE)) {
          resolve(db);
        } else {
          db.close();
          reject(new Error('Zapia thread cache store not found.'));
        }
      };
    });
  }

  async function readThreadCacheKeys() {
    const db = await openThreadCache();
    try {
      return await idbRequest(
        db.transaction(THREAD_CACHE_STORE, 'readonly').objectStore(THREAD_CACHE_STORE).getAllKeys(),
      );
    } finally {
      db.close();
    }
  }

  function scheduleStaleCheck() {
    if (staleCheckScheduled) return;
    staleCheckScheduled = true;
    later(() => {
      staleCheckScheduled = false;
      const incomplete = !threadListFromPages([...threadPages.values()]);
      (incomplete ? requestThreadChain() : Promise.resolve())
        .then(() => refreshStaleThreads())
        .catch((error) => {
          console.warn('[Zapia Manager] stale chat check failed:', error);
        })
        .finally(() => {
          if (lifetime.signal.aborted) return;
          reconcileCatalogue();
          if (knownChats.length) renderManagerPanel();
        });
    }, 1000);
  }

  async function refreshStaleThreads() {
    const server = threadListFromPages([...threadPages.values()]);
    const ids = server
      ? findStaleThreadIds(await readThreadCacheKeys(), new Set(server.keys()))
      : [];
    if (lifetime.signal.aborted || ids.join() === staleThreadIds.join()) return;
    staleThreadIds = ids;
    renderManagerPanel();
  }

  function bytesToBase64(value) {
    const bytes = value instanceof ArrayBuffer
      ? new Uint8Array(value)
      : new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary);
  }

  // Backs the raw entries up to localStorage first; nothing is deleted if that fails.
  async function removeStaleThreadsFromCache(ids) {
    const db = await openThreadCache();
    try {
      const store = (mode) => db.transaction(THREAD_CACHE_STORE, mode).objectStore(THREAD_CACHE_STORE);
      const entries = [];
      for (const id of ids) {
        const value = await idbRequest(store('readonly').get(id));
        if (value === undefined) continue;
        if (!(value instanceof ArrayBuffer || ArrayBuffer.isView(value))) {
          throw new Error(`Unexpected Zapia cache entry format for ${id}.`);
        }
        entries.push({ id, base64: bytesToBase64(value) });
      }
      window.localStorage.setItem(
        STALE_BACKUP_KEY,
        JSON.stringify({ savedAt: new Date().toISOString(), entries }),
      );
      await new Promise((resolve, reject) => {
        const tx = db.transaction(THREAD_CACHE_STORE, 'readwrite');
        const os = tx.objectStore(THREAD_CACHE_STORE);
        for (const id of ids) os.delete(id);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }

  // The sidebar draws chat titles from the same cache record, so the title of a stale chat
  // appears as text inside its raw bytes. The longest known title found there wins.
  function titleFromCacheText(text, titles) {
    let best = null;
    for (const title of titles) {
      if (title && title.length >= 2 && text.includes(title) && (!best || title.length > best.length)) best = title;
    }
    return best;
  }

  async function staleThreadTitles(ids) {
    const db = await openThreadCache();
    try {
      const store = db.transaction(THREAD_CACHE_STORE, 'readonly').objectStore(THREAD_CACHE_STORE);
      const known = [...knownChats.map((chat) => chat.title), ...retainedTitles];
      const decoder = new TextDecoder('utf-8');
      const found = [];
      for (const id of ids) {
        const value = await idbRequest(store.get(id));
        const bytes = value instanceof ArrayBuffer
          ? new Uint8Array(value)
          : ArrayBuffer.isView(value) ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength) : null;
        found.push({ id, title: bytes ? titleFromCacheText(decoder.decode(bytes), known) : null });
      }
      return found;
    } finally {
      db.close();
    }
  }

  async function purgeStaleThreads() {
    const server = threadListFromPages([...threadPages.values()]);
    if (!server || !staleThreadIds.length || chatActionDepth > 0) return;
    const ids = [...staleThreadIds];
    const resolved = await staleThreadTitles(ids).catch(() => ids.map((id) => ({ id, title: null })));
    const lines = resolved.map(({ id, title }) => `\u2022 ${title ?? t('stale.titleNotFound', { shortId: id.slice(-8) })}`);
    const listed = `\n\n${lines.slice(0, 12).join('\n')}${lines.length > 12 ? `\n${t('stale.more', { count: lines.length - 12 })}` : ''}`;

    const confirmMessage = ids.length === 1
      ? t('stale.confirmOne', { listed })
      : t('stale.confirmMany', { count: ids.length, listed });
    if (!window.confirm(confirmMessage)) return;

    try {
      await removeStaleThreadsFromCache(ids);
    } catch (error) {
      console.error('[Zapia Manager] Failed to clean stale Zapia cache:', error);
      toast(t('error.cacheCleanFailed'), 'error');
      return;
    }
    window.location.reload();
  }

  function titleIndex() {
    if (titleIndexCache) return titleIndexCache;
    const exact = new Map();
    const bare = new Map();
    const add = (map, key, id) => {
      const ids = map.get(key);
      if (!ids) map.set(key, [id]);
      else if (!ids.includes(id)) ids.push(id);
    };
    for (const page of threadPages.values()) {
      for (const thread of page.threads) {
        add(exact, matchKey(thread.label), thread.id);
        add(bare, matchKey(stripManagedPrefix(thread.label)), thread.id);
      }
    }
    titleIndexCache = { exact, bare };
    return titleIndexCache;
  }

  function threadIdsForTitle(title) {
    const index = titleIndex();
    const exactIds = index.exact.get(matchKey(title));
    if (exactIds) return exactIds;
    // A prefix applied here is not in the observed server label until Zapia reloads it.
    const bareIds = index.bare.get(matchKey(stripManagedPrefix(title)));
    return bareIds?.length === 1 ? bareIds : [];
  }

  function unreadCountForTitle(title) {
    return threadIdsForTitle(title).reduce((sum, id) => sum + (unreadByThreadId.get(id) ?? 0), 0);
  }

  async function fetchThreadMessages(threadId) {
    const pages = [];
    const seen = new Set();
    let before = null;

    for (;;) {
      const url = new URL(`/api/v1/threads/${encodeURI(threadId)}/messages`, apiSession.origin);
      for (const [name, value] of Object.entries(apiSession.params)) url.searchParams.set(name, value);
      url.searchParams.set('limit', '100');
      if (before) url.searchParams.set('before', before);

      const response = await fetch(url, { signal: lifetime.signal });
      if (response.status === 401 || response.status === 403) {
        apiSession = null;
        throw createCodedError(
          'SESSION_EXPIRED',
          'Zapia rejected the saved session. Open any chat once and try again.',
          { status: response.status, threadId },
        );
      }
      if (!response.ok) {
        throw createCodedError(
          'MESSAGES_HTTP_ERROR',
          `Zapia answered ${response.status} for a selected chat.`,
          { status: response.status, threadId },
        );
      }

      const page = await response.json();
      pages.push(Array.isArray(page.messages) ? page.messages : []);
      if (!page.has_more || !page.next_cursor) break;
      if (seen.has(page.next_cursor)) {
        throw createCodedError(
          'MESSAGES_CURSOR_LOOP',
          'Zapia returned a repeating message cursor.',
          { threadId, cursor: page.next_cursor },
        );
      }
      seen.add(page.next_cursor);
      before = page.next_cursor;
    }

    return mergeMessagePages(pages);
  }

  function showContextDialog(text) {
    const dialog = document.createElement('dialog');
    dialog.className = 'zapia-manager-settings zapia-manager-context-dialog';
    dialog.dataset.zapiaManagerControl = 'true';
    protectManagedSurface(dialog);

    const heading = document.createElement('h2');
    heading.textContent = t('contextDialog.title');
    const area = document.createElement('textarea');
    area.className = 'zapia-manager-context-text';
    area.readOnly = true;
    area.value = text;
    const actions = document.createElement('div');
    actions.className = 'zapia-manager-settings-actions';
    const copy = button(t('contextDialog.copy'), t('contextDialog.copyTooltip'), async () => {
      await navigator.clipboard.writeText(text);
      toast(t('contextDialog.copiedToast'));
    });
    const close = button(t('contextDialog.close'), t('contextDialog.closeTooltip'), () => dialog.close());
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    actions.append(close, copy);
    dialog.append(heading, area, actions);
    document.body.append(dialog);
    dialog.showModal();
    area.select();
  }

  async function copySelectedChatsContext() {
    const chats = selectedChats(knownChats, selectedChatIds);
    if (copyProgress || !chats.length) return;
    if (!apiSession) {
      throw createCodedError(
        'API_SESSION_MISSING',
        'Zapia has not made a request yet. Open any chat and try again.',
      );
    }

    const sections = [];
    const missing = [];
    let messageCount = 0;
    const locale = activeLocale();

    try {
      for (const [index, chat] of chats.entries()) {
        copyProgress = `${index + 1}/${chats.length}`;
        renderManagerPanel();
        const threadIds = chat.threadId ? [chat.threadId] : threadIdsForTitle(chat.title);
        if (!threadIds.length) {
          missing.push(chat.title);
          continue;
        }
        for (const threadId of threadIds) {
          const context = formatChatContext(
            chat.title,
            await fetchThreadMessages(threadId),
            preferences.copy.includeActivity,
            locale,
          );
          sections.push(context.text);
          messageCount += context.count;
        }
      }
    } finally {
      copyProgress = '';
      renderManagerPanel();
    }

    if (!sections.length) {
      throw createCodedError(
        'SELECTED_CHATS_NOT_FOUND',
        'None of the selected chats were found in the Zapia chat list.',
      );
    }
    const text = sections.join('\n\n---\n\n');
    let copied = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      copied = false;
      showContextDialog(text);
    }
    const skipped = missing.length ? t('copy.skippedSuffix', { missing: missing.join(', ') }, locale) : '';
    const doneKey = copied
      ? (sections.length === 1 ? 'copy.doneCopiedOne' : 'copy.doneCopiedMany')
      : (sections.length === 1 ? 'copy.donePreparedOne' : 'copy.donePreparedMany');
    toast(
      `${t(doneKey, { count: sections.length, messages: messageCount }, locale)}${skipped}`,
      missing.length ? 'warning' : 'info',
    );
  }

  function boot() {
    if (!location.pathname.startsWith('/chat')) return;
    console.info('[Zapia Manager] started', { version: SCRIPT_VERSION, path: location.pathname });

    enableFlutterSemantics();
    releaseFlutterTapOverlay();
    installStyles();
    installChatInfoTitleCopy();
    if (isChatInfoPath(location.pathname)) return;

    installKeyboardShortcuts();
    installMessageClickGuard();
    installSelectedChatTextCopy();
    installRadarProtection();
    installRadarKeyboardNavigation();
    installBrowserTabTitleSync();
    every(refreshPendingReplies, 2000);
    every(reconcileCatalogue, 1000);
    void refreshPendingReplies();
    if (knownChats.length) renderManagerPanel();
    installSidebarWheelGuard();
    syncNativeSidebarLayout();
    syncLoop();
  }

  function syncLoop() {
    syncOpenThreadRead();
    syncChatIdButton();
    releaseFlutterTapOverlay();
    if (!hasFocusedTextEntry() && !isRadarOverlayOpen()) mountControls();
    else syncNativeSidebarLayout();

    later(syncLoop, 500);
  }
  window.__zapiaManager = Object.freeze({
    version: SCRIPT_VERSION,
    snapshot: runtimeSnapshot,
    dispose: disposeRuntime,
    refresh: scanAllChats,
    status: runtimeStatus,
    diagnostics: runtimeDiagnostics,
    reportDiagnostics,
  });

  installThreadListObserver();

  if (document.body) {
    boot();
  } else {
    document.addEventListener(
      'DOMContentLoaded',
      boot,
      { once: true, signal: lifetime.signal },
    );
  }
})();
