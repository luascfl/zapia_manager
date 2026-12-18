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
    view: { prioritizeAgents: false, prioritizeIds: false, hideCompleted: false, onlyUnprefixed: false, pauseAnimations: false },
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
      'panel.notifications': 'Notificações',
      'panel.notificationsCount': 'Notificações ({count})',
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
      'panel.filterUnprefixedLabel': 'Sem prefixo',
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
      'panel.pauseAnimations': 'Pausar animações',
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
      'chatInfo.copiedAnnounce': 'Título da conversa copiado.',
      'chatInfo.copyTitle': 'Copiar título',
      'chatInfo.copyTitleLabel': 'Copiar título da conversa: {title}',
      'contextDialog.title': 'Contexto da conversa pronto',
      'contextDialog.transcriptLabel': 'Transcrição do contexto da conversa',
      'contextDialog.copy': 'Copiar',
      'contextDialog.copyTooltip': 'Copiar o contexto para a área de transferência',
      'contextDialog.copiedToast': 'Copiado para a área de transferência.',
      'contextDialog.copyFailed': 'Não foi possível copiar para a área de transferência.',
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
      'panel.notifications': 'Notifications',
      'panel.notificationsCount': 'Notifications ({count})',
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
      'panel.filterUnprefixedLabel': 'Plain',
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
      'panel.pauseAnimations': 'Pause animations',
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
      'chatInfo.copiedAnnounce': 'Copied chat title.',
      'chatInfo.copyTitle': 'Copy title',
      'chatInfo.copyTitleLabel': 'Copy chat title: {title}',
      'contextDialog.title': 'Chat context ready',
      'contextDialog.transcriptLabel': 'Chat context transcript',
      'contextDialog.copy': 'Copy',
      'contextDialog.copyTooltip': 'Copy the context to the clipboard',
      'contextDialog.copiedToast': 'Copied to the clipboard.',
      'contextDialog.copyFailed': 'Could not copy to the clipboard.',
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

  function filterChatsByQuery(chats, query, searchKeyForChat = null) {
    const normalizedQuery = normalizeSearchText(query);
    if (!normalizedQuery) return chats;
    if (searchKeyForChat) {
      return chats.filter((chat) => searchKeyForChat(chat).includes(normalizedQuery));
    }
    return chats.filter(({ title }) => normalizeSearchText(title).includes(normalizedQuery));
  }

  function catalogueView(chats, filters, prefixes, view) {
    const groups = [[], [], [], []];
    const promoted = !view.onlyUnprefixed && (view.prioritizeAgents || view.prioritizeIds);
    // "unread" narrows whatever else is shown; the other filters are alternatives to one another.
    const unreadOnly = filters.has('unread');
    const hasPrefix0Filter = filters.has('prefix-0');
    const hasPrefix1Filter = filters.has('prefix-1');
    const hasNumberedFilter = filters.has('numbered');
    let hasTypeFilters = hasPrefix0Filter || hasPrefix1Filter || hasNumberedFilter;
    if (!hasTypeFilters && filters.size > (unreadOnly ? 1 : 0)) {
      hasTypeFilters = true;
    }
    for (const chat of chats) {
      const completed = chatMatchesFilter(chat.title, 'prefix-0', prefixes);
      const agent = chatMatchesFilter(chat.title, 'prefix-1', prefixes);
      const numbered = chatMatchesFilter(chat.title, 'numbered', prefixes);
      const unprefixed = chat.pinned || !(completed || agent || numbered);
      if (hasTypeFilters || view.onlyUnprefixed) {
        const matchesTypeFilter = (hasPrefix0Filter && completed)
          || (hasPrefix1Filter && agent)
          || (hasNumberedFilter && numbered);
        const shown = (hasTypeFilters && matchesTypeFilter)
          || (view.onlyUnprefixed && unprefixed);
        if (!shown) continue;
      }
      if (unreadOnly && !(chat.unread > 0 || chat.pending)) continue;
      // Asking explicitly for completed or unread chats beats the option that hides completed ones.
      if (view.hideCompleted && completed && !hasPrefix0Filter && !unreadOnly) continue;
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
    if (candidates.length <= 1) return [...candidates];

    const hasParentPointers = candidates.every(
      (row) => row && ('parentElement' in row || 'parentNode' in row),
    );
    if (!hasParentPointers) {
      return candidates.filter((row) =>
        !candidates.some((other) => other !== row && other.contains(row)),
      );
    }

    const candidateSet = new Set(candidates);
    return candidates.filter((row) => {
      let ancestor = row.parentElement ?? row.parentNode ?? null;
      while (ancestor) {
        if (candidateSet.has(ancestor)) return false;
        ancestor = ancestor.parentElement ?? ancestor.parentNode ?? null;
      }
      return true;
    });
  }

  function isManagedNode(node) {
    const element = node?.nodeType === 1 ? node : node?.parentElement;

    return Boolean(
      element?.closest?.('[data-zapia-manager-control]'),
    );
  }

  function hasExternalMutation(records) {
    return records.some((record) => {
      if (isManagedNode(record.target)) return false;
      if (record.type === 'childList') {
        const changedNodes = [
          ...(record.addedNodes ?? []),
          ...(record.removedNodes ?? []),
        ];
        return changedNodes.length === 0 || changedNodes.some((node) => !isManagedNode(node));
      }
      return true;
    });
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

  let preferencesVersion = 0;

  function savePreferences(next, storage) {
    preferences = loadPreferences({
      getItem: () => JSON.stringify(next),
    });
    preferencesVersion += 1;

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

  let managedDialogCounter = 0;

  function protectManagedSurface(element) {
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'pointercancel', 'mousedown', 'mouseup', 'click', 'wheel']) {
      element.addEventListener(type, (event) => event.stopPropagation(), { passive: true });
    }
  }

  function createManagedSurface(
    tagName,
    {
      className = '',
      protect = false,
      lang = MANAGED_UI_LANG,
      doc = typeof document !== 'undefined' ? document : null,
    } = {},
  ) {
    const element = doc.createElement(tagName);
    if (className) element.className = className;
    element.dataset.zapiaManagerControl = 'true';
    if (typeof element.setAttribute === 'function') {
      element.setAttribute('lang', lang);
    } else {
      element.lang = lang;
    }
    if (protect) protectManagedSurface(element);
    return element;
  }

  function clearLiveRegion(container) {
    if (!container) return;
    const statusNode = container.querySelector('[data-zapia-manager-live-status]');
    const alertNode = container.querySelector('[data-zapia-manager-live-alert]');
    if (statusNode) {
      statusNode.textContent = '';
      statusNode.classList?.remove('zapia-manager-toast-warning');
    }
    if (alertNode) {
      alertNode.textContent = '';
    }
  }

  function announceInLiveRegion(container, message, kind = 'info') {
    if (!container) return false;
    const text = String(message ?? '');
    const statusNode = container.querySelector('[data-zapia-manager-live-status]');
    const alertNode = container.querySelector('[data-zapia-manager-live-alert]');
    if (!statusNode && !alertNode) return false;

    if (!text) {
      clearLiveRegion(container);
      return true;
    }

    if (kind === 'error') {
      if (statusNode) {
        statusNode.textContent = '';
        statusNode.classList?.remove('zapia-manager-toast-warning');
      }
      if (alertNode) {
        alertNode.textContent = text;
      }
      return true;
    }

    if (alertNode) {
      alertNode.textContent = '';
    }
    if (statusNode) {
      statusNode.classList?.toggle('zapia-manager-toast-warning', kind === 'warning');
      statusNode.textContent = text;
    }
    return true;
  }

  function ensureToastRegion(doc = document) {
    let region = doc.querySelector('[data-zapia-manager-toast-region]');
    if (region) return region;

    region = createManagedSurface('div', {
      className: 'zapia-manager-toast-region',
      doc,
    });
    region.dataset.zapiaManagerToastRegion = 'true';

    const statusNode = doc.createElement('div');
    statusNode.className = 'zapia-manager-toast zapia-manager-toast-status';
    statusNode.setAttribute('role', 'status');
    statusNode.setAttribute('aria-live', 'polite');
    statusNode.setAttribute('aria-atomic', 'true');
    statusNode.dataset.zapiaManagerLiveStatus = 'true';

    const alertNode = doc.createElement('div');
    alertNode.className = 'zapia-manager-toast zapia-manager-toast-alert zapia-manager-toast-error';
    alertNode.setAttribute('role', 'alert');
    alertNode.setAttribute('aria-live', 'assertive');
    alertNode.setAttribute('aria-atomic', 'true');
    alertNode.dataset.zapiaManagerLiveAlert = 'true';

    region.append(statusNode, alertNode);
    doc.body.append(region);
    return region;
  }

  function routeToast(
    message,
    kind = 'info',
    { doc = document, scheduleClear = null, cancelClear = null } = {},
  ) {
    const openDialogs = [...doc.querySelectorAll('dialog[open].zapia-manager-settings')];
    const openDialog = openDialogs[openDialogs.length - 1] ?? null;
    if (openDialog && announceInLiveRegion(openDialog, message, kind)) {
      return { target: 'dialog', container: openDialog };
    }

    const region = ensureToastRegion(doc);
    if (typeof cancelClear === 'function') cancelClear();
    announceInLiveRegion(region, message, kind);
    if (typeof scheduleClear === 'function') {
      scheduleClear(() => clearLiveRegion(region), 4500);
    }
    return { target: 'body', container: region };
  }

  function createManagedDialog({
    title,
    className = '',
    doc = document,
    onProtect = protectManagedSurface,
  } = {}) {
    const idPrefix = `zapia-manager-dialog-${++managedDialogCounter}`;
    const headingId = `${idPrefix}-title`;
    const alertId = `${idPrefix}-alert`;
    const statusId = `${idPrefix}-status`;

    const dialog = createManagedSurface('dialog', {
      className: className
        ? `zapia-manager-settings ${className}`
        : 'zapia-manager-settings',
      doc,
    });
    dialog.setAttribute('aria-labelledby', headingId);
    if (typeof onProtect === 'function') onProtect(dialog);

    const heading = doc.createElement('h2');
    heading.id = headingId;
    heading.textContent = title ?? '';

    const feedback = doc.createElement('div');
    feedback.className = 'zapia-manager-dialog-feedback';

    const statusNode = doc.createElement('div');
    statusNode.id = statusId;
    statusNode.className = 'zapia-manager-dialog-status';
    statusNode.setAttribute('role', 'status');
    statusNode.setAttribute('aria-live', 'polite');
    statusNode.setAttribute('aria-atomic', 'true');
    statusNode.dataset.zapiaManagerLiveStatus = 'true';

    const alertNode = doc.createElement('div');
    alertNode.id = alertId;
    alertNode.className = 'zapia-manager-dialog-alert';
    alertNode.setAttribute('role', 'alert');
    alertNode.setAttribute('aria-live', 'assertive');
    alertNode.setAttribute('aria-atomic', 'true');
    alertNode.dataset.zapiaManagerLiveAlert = 'true';

    feedback.append(statusNode, alertNode);

    let trigger = null;

    dialog.addEventListener(
      'close',
      () => {
        dialog.remove();
        if (
          trigger
          && trigger !== doc.body
          && trigger.isConnected
          && typeof trigger.focus === 'function'
        ) {
          trigger.focus();
        }
      },
      { once: true },
    );

    return {
      dialog,
      heading,
      headingId,
      idPrefix,
      feedback,
      statusNode,
      statusId,
      alertNode,
      alertId,
      getTrigger() {
        return trigger;
      },
      announce(message, kind = 'info') {
        announceInLiveRegion(dialog, message, kind);
      },
      clearFeedback() {
        clearLiveRegion(dialog);
      },
      open() {
        trigger = doc.activeElement ?? null;
        doc.body.append(dialog);
        dialog.showModal();
      },
      close() {
        dialog.close();
      },
    };
  }

  function validatePreferencesForm({ prefixes, shortcuts }) {
    const fieldErrors = {};
    const firstPrefix = String(prefixes?.[0] ?? '').trim();
    const secondPrefix = String(prefixes?.[1] ?? '').trim();

    if (!firstPrefix) {
      fieldErrors.emojiOne = 'First prefix emoji is required.';
    } else if (firstPrefix.length > 16) {
      fieldErrors.emojiOne = 'First prefix emoji must be 16 characters or fewer.';
    }

    if (!secondPrefix) {
      fieldErrors.emojiTwo = 'Second prefix emoji is required.';
    } else if (secondPrefix.length > 16) {
      fieldErrors.emojiTwo = 'Second prefix emoji must be 16 characters or fewer.';
    }

    if (!fieldErrors.emojiOne && !fieldErrors.emojiTwo && firstPrefix === secondPrefix) {
      const duplicateEmojiError = 'First and second prefix emojis must be different.';
      fieldErrors.emojiOne = duplicateEmojiError;
      fieldErrors.emojiTwo = duplicateEmojiError;
    }

    const actions = ['prefix-check', 'prefix-yellow', 'delete'];
    const actionsByLabel = new Map();

    for (const action of actions) {
      const shortcut = shortcuts?.[action];
      const error = shortcutValidationError(shortcut);
      if (error) {
        fieldErrors[action] = error;
        continue;
      }
      const label = shortcutLabel(shortcut);
      const group = actionsByLabel.get(label) ?? [];
      group.push(action);
      actionsByLabel.set(label, group);
    }

    for (const group of actionsByLabel.values()) {
      if (group.length > 1) {
        for (const action of group) {
          fieldErrors[action] = 'Each shortcut must be unique.';
        }
      }
    }

    const summaryMessages = [...new Set(Object.values(fieldErrors))];
    return {
      valid: summaryMessages.length === 0,
      fieldErrors,
      summary: summaryMessages.join(' '),
    };
  }

  function applyButtonOptions(element, options = {}) {
    if (!options || typeof options !== 'object') return element;
    if (options.id) element.id = options.id;
    if (options.className) {
      const classes = options.className.split(/\s+/).filter(Boolean);
      if (element.classList) {
        for (const cls of classes) element.classList.add(cls);
      } else {
        element.className = [element.className, ...classes].filter(Boolean).join(' ');
      }
    }
    if (options.focusKey) element.dataset.focusKey = options.focusKey;
    if (options.role) element.setAttribute('role', options.role);
    if (options.tabIndex !== undefined) element.tabIndex = options.tabIndex;
    if (typeof options.pressed === 'boolean') {
      element.setAttribute('aria-pressed', String(options.pressed));
      if (element.classList) {
        element.classList.toggle('is-active', options.pressed);
      } else if (options.pressed) {
        element.className = [element.className, 'is-active'].filter(Boolean).join(' ');
      }
    }
    if (options.aria) {
      for (const [name, value] of Object.entries(options.aria)) {
        if (value === null || value === undefined) continue;
        const attr = name.startsWith('aria-') ? name : `aria-${name}`;
        element.setAttribute(attr, String(value));
      }
    }
    return element;
  }

  function createButtonHelpers(doc, onError = () => {}) {
    function createBaseButton(handler, options = {}) {
      const element = doc.createElement('button');

      element.type = 'button';
      element.className = 'zapia-manager-button';
      element.dataset.zapiaManagerControl = 'true';
      applyButtonOptions(element, options);

      element.addEventListener('click', async (event) => {
        event.preventDefault();
        event.stopPropagation();

        try {
          await handler();
        } catch (error) {
          onError(error);
        }
      });

      return element;
    }

    function textButton(label, tooltip, handler, options = {}) {
      const visibleLabel = String(label ?? '');
      if (!visibleLabel.trim()) {
        throw new Error('Button requires a non-blank visible label.');
      }
      const element = createBaseButton(handler, options);
      element.textContent = visibleLabel;
      if (typeof tooltip === 'string' && tooltip.trim()) {
        element.title = tooltip;
        element.setAttribute('aria-description', tooltip);
      }
      return element;
    }

    function iconButton(icon, accessibleName, handler, tooltipOrOptions, maybeOptions) {
      const name = typeof accessibleName === 'string' ? accessibleName.trim() : '';
      if (!name) {
        throw new Error('iconButton requires a non-empty accessibleName.');
      }
      const hasOptionsAsFourth = Boolean(tooltipOrOptions && typeof tooltipOrOptions === 'object');
      const tooltip = hasOptionsAsFourth ? '' : tooltipOrOptions;
      const options = hasOptionsAsFourth ? tooltipOrOptions : maybeOptions;
      const element = createBaseButton(handler, options);
      const glyph = doc.createElement('span');
      glyph.setAttribute('aria-hidden', 'true');
      glyph.textContent = icon;
      element.append(glyph);
      element.setAttribute('aria-label', name);
      element.title = typeof tooltip === 'string' && tooltip.trim() ? tooltip : name;
      return element;
    }

    return { textButton, iconButton };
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
      const menu = createManagedSurface('div', {
        className: 'zapia-manager-row-menu',
        doc: activeDoc,
      });
      menu.id = menuId;
      menu.setAttribute('role', 'menu');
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
    if (typeof options.pressed === 'boolean') {
      element.setAttribute('aria-pressed', String(options.pressed));
      if (element.classList) {
        element.classList.toggle('is-active', options.pressed);
      } else if (options.pressed) {
        element.className = [element.className, 'is-active'].filter(Boolean).join(' ');
      }
    }
    if (options.aria) {
      for (const [name, value] of Object.entries(options.aria)) {
        if (value === null || value === undefined) continue;
        const attr = name.startsWith('aria-') ? name : `aria-${name}`;
        element.setAttribute(attr, String(value));
      }
    }
    return element;
  }

  const NOTIFICATION_HISTORY_LIMIT = 50;
  const INFO_TOAST_DURATION_MS = 4500;
  const COPY_FEEDBACK_DURATION_MS = 1800;

  function notificationSeverityMeta(kind) {
    if (kind === 'error') {
      return { kind: 'error', label: 'Error', politeness: 'assertive', isAssertive: true };
    }
    if (kind === 'warning') {
      return { kind: 'warning', label: 'Warning', politeness: 'assertive', isAssertive: true };
    }
    return { kind: 'info', label: 'Info', politeness: 'polite', isAssertive: false };
  }

  function formatNotificationTime(timestamp, nowMs = Date.now()) {
    const diffSeconds = Math.max(0, Math.floor((nowMs - timestamp) / 1000));
    if (diffSeconds < 60) return 'Just now';
    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d ago`;
  }

  function createPausableTimer(callback, delay, clock = {}) {
    const schedule = clock.setTimeout ?? ((fn, ms) => setTimeout(fn, ms));
    const unschedule = clock.clearTimeout ?? ((id) => clearTimeout(id));
    const now = clock.now ?? (() => Date.now());
    let remaining = Math.max(0, Number(delay) || 0);
    let startedAt = null;
    let timeoutId = null;
    let paused = false;
    let done = false;

    function clearPending() {
      if (timeoutId !== null) {
        unschedule(timeoutId);
        timeoutId = null;
      }
    }

    function start() {
      if (done || paused || timeoutId !== null) return;
      startedAt = now();
      timeoutId = schedule(() => {
        timeoutId = null;
        done = true;
        remaining = 0;
        callback();
      }, remaining);
    }

    function pause() {
      if (done || paused) return;
      paused = true;
      if (startedAt !== null) {
        remaining = Math.max(0, remaining - Math.max(0, now() - startedAt));
        startedAt = null;
      }
      clearPending();
    }

    function resume() {
      if (done || !paused) return;
      paused = false;
      start();
    }

    function cancel() {
      if (done) return;
      done = true;
      paused = false;
      startedAt = null;
      clearPending();
    }

    start();

    return {
      pause,
      resume,
      cancel,
      isActive: () => !done,
      isPaused: () => paused,
      remainingMs: () => {
        if (done) return 0;
        if (paused || startedAt === null) return remaining;
        return Math.max(0, remaining - Math.max(0, now() - startedAt));
      },
    };
  }

  function createNotificationIcon(doc, type) {
    const svgNs = 'http://www.w3.org/2000/svg';
    const svg = typeof doc.createElementNS === 'function'
      ? doc.createElementNS(svgNs, 'svg')
      : doc.createElement('span');
    svg.setAttribute('aria-hidden', 'true');
    if (typeof doc.createElementNS !== 'function') {
      svg.className = `zapia-manager-notification-icon is-${type}`;
      return svg;
    }
    svg.setAttribute('viewBox', '0 0 20 20');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.7');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.classList.add('zapia-manager-notification-icon', `is-${type}`);

    const addPath = (d) => {
      const path = doc.createElementNS(svgNs, 'path');
      path.setAttribute('d', d);
      svg.append(path);
    };

    if (type === 'bell') {
      addPath('M15 8a5 5 0 0 0-10 0c0 4.5-2 6-2 6h14s-2-1.5-2-6');
      addPath('M8.5 17a1.8 1.8 0 0 0 3 0');
    } else if (type === 'pin') {
      addPath('M12 3l5 5-2 2-1.5-1.5-3.5 3.5.5 2.5-1.5 1.5-3-3-3 3 3-3-3-3L4.5 8.5 7 9l3.5-3.5L9 4z');
    } else if (type === 'error') {
      addPath('M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z');
      addPath('M10 6v4.5');
      addPath('M10 13.8h.01');
    } else if (type === 'warning') {
      addPath('M10 3 2.5 16.5h15L10 3Z');
      addPath('M10 8v4');
      addPath('M10 14.3h.01');
    } else {
      addPath('M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z');
      addPath('M10 9v4.5');
      addPath('M10 6.5h.01');
    }

    return svg;
  }

  function createNotificationCenter({
    doc,
    win = null,
    createButton,
    onStateChange = () => {},
    protectSurface = () => {},
    setTimeoutFn = (fn, ms) => setTimeout(fn, ms),
    clearTimeoutFn = (id) => clearTimeout(id),
    now = () => Date.now(),
    isDisposed = () => false,
  }) {
    const DRAWER_ID = 'zapia-manager-notification-drawer';
    let mounted = false;
    let politeRegion = null;
    let assertiveRegion = null;
    let toastStack = null;
    let drawerElement = null;
    let drawerOpen = false;
    let autoHideInfo = false;
    let history = [];
    let historyVersion = 0;
    let nextId = 1;
    let activeCopyNoticeId = null;
    const activeNotices = new Map();
    const announcementTimers = new Set();

    function makeButton(label, title, handler) {
      if (createButton) return createButton(label, title, handler);
      const el = doc.createElement('button');
      el.type = 'button';
      el.className = 'zapia-manager-button';
      el.dataset.zapiaManagerControl = 'true';
      el.textContent = label;
      el.title = title;
      el.setAttribute('aria-label', title);
      el.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        handler();
      });
      return el;
    }

    function emitStateChange() {
      historyVersion += 1;
      onStateChange();
    }

    function mount() {
      if (isDisposed() || !doc?.body) return;
      if (!politeRegion || !politeRegion.isConnected) {
        politeRegion = doc.createElement('div');
        politeRegion.className = 'zapia-manager-live-region zapia-manager-sr-only';
        politeRegion.dataset.zapiaManagerControl = 'true';
        politeRegion.dataset.zapiaManagerLive = 'polite';
        politeRegion.setAttribute('role', 'status');
        politeRegion.setAttribute('aria-live', 'polite');
        politeRegion.setAttribute('aria-atomic', 'true');
        doc.body.append(politeRegion);
      }
      if (!assertiveRegion || !assertiveRegion.isConnected) {
        assertiveRegion = doc.createElement('div');
        assertiveRegion.className = 'zapia-manager-live-region zapia-manager-sr-only';
        assertiveRegion.dataset.zapiaManagerControl = 'true';
        assertiveRegion.dataset.zapiaManagerLive = 'assertive';
        assertiveRegion.setAttribute('role', 'alert');
        assertiveRegion.setAttribute('aria-live', 'assertive');
        assertiveRegion.setAttribute('aria-atomic', 'true');
        doc.body.append(assertiveRegion);
      }
      if (!toastStack || !toastStack.isConnected) {
        toastStack = doc.createElement('div');
        toastStack.className = 'zapia-manager-toast-stack';
        toastStack.dataset.zapiaManagerControl = 'true';
        toastStack.setAttribute('aria-label', 'Notifications');
        protectSurface(toastStack);
        doc.body.append(toastStack);
      }
      mounted = true;
    }

    function announce(message, meta) {
      mount();
      const region = meta.isAssertive ? assertiveRegion : politeRegion;
      if (!region) return;
      const text = String(message ?? '');
      if (region.textContent === text && text !== '') {
        region.textContent = '';
        const id = setTimeoutFn(() => {
          announcementTimers.delete(id);
          if (!isDisposed() && region.isConnected) {
            region.textContent = text;
          }
        }, 0);
        announcementTimers.add(id);
      } else {
        region.textContent = text;
      }
    }

    function dismissNotice(id) {
      const record = activeNotices.get(id);
      if (!record) return;
      record.timer?.cancel();
      record.timer = null;
      record.element.remove();
      activeNotices.delete(id);
      if (activeCopyNoticeId === id) activeCopyNoticeId = null;
    }

    function startNoticeTimer(record) {
      if (!record || record.meta.isAssertive || !autoHideInfo) return;
      record.timer?.cancel();
      record.timer = createPausableTimer(
        () => dismissNotice(record.id),
        record.durationMs,
        { setTimeout: setTimeoutFn, clearTimeout: clearTimeoutFn, now },
      );
      if (record.hovered || record.focused) {
        record.timer.pause();
      }
    }

    function attachNoticeInteractions(record) {
      const { element, id } = record;
      element.addEventListener('pointerenter', () => {
        record.hovered = true;
        record.timer?.pause();
      });
      element.addEventListener('pointerleave', () => {
        record.hovered = false;
        if (!record.focused) record.timer?.resume();
      });
      element.addEventListener('focusin', () => {
        record.focused = true;
        record.timer?.pause();
      });
      element.addEventListener('focusout', (event) => {
        const nextTarget = event?.relatedTarget;
        if (nextTarget && typeof element.contains === 'function' && element.contains(nextTarget)) return;
        record.focused = false;
        if (!record.hovered) record.timer?.resume();
      });
      element.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        dismissNotice(id);
      });
    }

    function renderToastCard(record) {
      const card = doc.createElement('div');
      card.className = `zapia-manager-toast zapia-manager-toast-${record.meta.kind}`;
      card.dataset.zapiaManagerControl = 'true';
      card.dataset.notificationId = String(record.id);
      card.dataset.notificationKind = record.meta.kind;
      card.tabIndex = 0;

      const body = doc.createElement('div');
      body.className = 'zapia-manager-toast-body';
      const iconType = record.meta.kind === 'error' ? 'pin' : record.meta.kind;
      const icon = createNotificationIcon(doc, iconType);
      const copy = doc.createElement('p');
      copy.className = 'zapia-manager-toast-message';
      copy.textContent = record.message;
      body.append(icon, copy);

      const dismiss = makeButton('Dismiss', 'Dismiss notification', () => dismissNotice(record.id));
      dismiss.classList.add('zapia-manager-toast-dismiss');

      card.append(body, dismiss);
      toastStack.append(card);
      return card;
    }

    function renderCopyFeedback(record, { displayText, anchorRect }) {
      if (activeCopyNoticeId !== null) {
        dismissNotice(activeCopyNoticeId);
      }
      const notice = doc.createElement('div');
      notice.className = 'zapia-manager-chat-info-copy-feedback';
      notice.dataset.zapiaManagerControl = 'true';
      notice.dataset.notificationId = String(record.id);
      notice.dataset.notificationKind = 'info';
      notice.tabIndex = 0;
      if (anchorRect) {
        notice.style.left = `${anchorRect.left + anchorRect.width / 2}px`;
        notice.style.top = `${anchorRect.bottom + 8}px`;
      }
      protectSurface(notice);

      const label = doc.createElement('span');
      label.className = 'zapia-manager-copy-feedback-text';
      label.textContent = displayText || '✓ Copied';

      const dismiss = makeButton('Dismiss', 'Dismiss copy notification', () => dismissNotice(record.id));
      dismiss.classList.add('zapia-manager-copy-feedback-dismiss');

      notice.append(label, dismiss);
      doc.body.append(notice);
      activeCopyNoticeId = record.id;
      return notice;
    }

    function notify(message, kind = 'info', options = {}) {
      if (isDisposed() || !doc?.body) return null;
      mount();
      const meta = notificationSeverityMeta(kind);
      const text = String(message ?? '');
      const id = nextId++;
      const entry = {
        id,
        message: text,
        kind: meta.kind,
        severityLabel: meta.label,
        timestamp: now(),
        variant: options.variant ?? 'toast',
      };

      history = [entry, ...history].slice(0, NOTIFICATION_HISTORY_LIMIT);
      announce(text, meta);

      const durationMs = options.durationMs
        ?? (entry.variant === 'copy-feedback' ? COPY_FEEDBACK_DURATION_MS : INFO_TOAST_DURATION_MS);

      const record = {
        id,
        message: text,
        meta,
        durationMs,
        variant: entry.variant,
        hovered: false,
        focused: false,
        timer: null,
        element: null,
      };

      record.element = entry.variant === 'copy-feedback'
        ? renderCopyFeedback(record, options)
        : renderToastCard(record);

      activeNotices.set(id, record);
      attachNoticeInteractions(record);
      if (!meta.isAssertive && autoHideInfo) {
        startNoticeTimer(record);
      }

      if (drawerOpen) renderDrawer();
      emitStateChange();
      return id;
    }

    function setAutoHideInfo(enabled) {
      const next = Boolean(enabled);
      if (autoHideInfo === next) return;
      autoHideInfo = next;
      for (const record of activeNotices.values()) {
        if (record.meta.isAssertive) continue;
        if (autoHideInfo) {
          startNoticeTimer(record);
        } else {
          record.timer?.cancel();
          record.timer = null;
        }
      }
      if (drawerOpen) renderDrawer();
      emitStateChange();
    }

    function clearHistory() {
      if (!history.length) return;
      history = [];
      if (drawerOpen) renderDrawer();
      emitStateChange();
    }

    function positionDrawer(drawer) {
      const panel = doc.querySelector('[data-zapia-manager-panel]');
      const panelRect = panel?.getBoundingClientRect?.();
      const viewportWidth = win?.innerWidth ?? 1280;
      const viewportHeight = win?.innerHeight ?? 800;
      const drawerWidth = Math.min(380, Math.max(260, viewportWidth - 32));
      const desiredLeft = panelRect ? Math.round(panelRect.right + 8) : 288;
      const left = Math.max(12, Math.min(desiredLeft, viewportWidth - drawerWidth - 12));
      const top = Math.max(12, Math.min(panelRect ? Math.round(panelRect.top) : 12, viewportHeight - 180));
      drawer.style.left = `${left}px`;
      drawer.style.top = `${top}px`;
    }

    function closeDrawer({ restoreFocus = false } = {}) {
      if (!drawerOpen) return;
      drawerOpen = false;
      drawerElement?.remove();
      drawerElement = null;
      emitStateChange();
      if (restoreFocus) {
        doc.querySelector('.zapia-manager-notifications-trigger')?.focus?.();
      }
    }

    function renderDrawer() {
      if (isDisposed() || !doc?.body || !drawerOpen) return;
      if (!drawerElement || !drawerElement.isConnected) {
        drawerElement = doc.createElement('section');
        drawerElement.id = DRAWER_ID;
        drawerElement.className = 'zapia-manager-notification-drawer';
        drawerElement.dataset.zapiaManagerControl = 'true';
        drawerElement.setAttribute('aria-label', 'Notification History');
        protectSurface(drawerElement);
        drawerElement.addEventListener('keydown', (event) => {
          if (event.key !== 'Escape') return;
          event.preventDefault();
          event.stopPropagation();
          closeDrawer({ restoreFocus: true });
        });
        doc.body.append(drawerElement);
      }

      positionDrawer(drawerElement);
      const wasFocusedOnSwitch = doc.activeElement?.classList?.contains('zapia-manager-auto-hide-switch');
      drawerElement.replaceChildren();

      const header = doc.createElement('div');
      header.className = 'zapia-manager-drawer-header';
      const title = doc.createElement('h2');
      title.textContent = 'Notifications';
      const clearButton = makeButton('Clear', 'Clear notification history', clearHistory);
      clearButton.classList.add('zapia-manager-drawer-clear');
      clearButton.disabled = history.length === 0;
      header.append(title, clearButton);

      const controls = doc.createElement('div');
      controls.className = 'zapia-manager-drawer-controls';
      const toggleLabel = doc.createElement('span');
      toggleLabel.className = 'zapia-manager-drawer-toggle-label';
      toggleLabel.textContent = 'Auto-hide info notices';
      const toggleSwitch = makeButton('', 'Auto-hide info notices', () => setAutoHideInfo(!autoHideInfo));
      toggleSwitch.classList.add('zapia-manager-auto-hide-switch');
      toggleSwitch.setAttribute('role', 'switch');
      toggleSwitch.setAttribute('aria-checked', String(autoHideInfo));
      toggleSwitch.setAttribute('aria-label', 'Auto-hide info notices');
      toggleSwitch.classList.toggle('is-checked', autoHideInfo);
      const thumb = doc.createElement('span');
      thumb.className = 'zapia-manager-auto-hide-thumb';
      toggleSwitch.replaceChildren(thumb);
      controls.append(toggleLabel, toggleSwitch);

      const list = doc.createElement('div');
      list.className = 'zapia-manager-drawer-list';
      if (!history.length) {
        const empty = doc.createElement('p');
        empty.className = 'zapia-manager-drawer-empty';
        empty.textContent = 'No notifications yet.';
        list.append(empty);
      } else {
        const nowMs = now();
        for (const item of history) {
          const row = doc.createElement('div');
          row.className = `zapia-manager-drawer-item is-${item.kind}`;
          row.dataset.notificationKind = item.kind;

          const icon = createNotificationIcon(doc, item.kind);
          const content = doc.createElement('div');
          content.className = 'zapia-manager-drawer-item-content';

          const text = doc.createElement('p');
          text.className = 'zapia-manager-drawer-item-message';
          text.textContent = item.message;

          const metaRow = doc.createElement('div');
          metaRow.className = 'zapia-manager-drawer-item-meta';
          const severity = doc.createElement('span');
          severity.className = `zapia-manager-drawer-severity is-${item.kind}`;
          severity.textContent = item.severityLabel;
          const time = doc.createElement('span');
          time.className = 'zapia-manager-drawer-time';
          time.textContent = formatNotificationTime(item.timestamp, nowMs);
          metaRow.append(severity, time);

          content.append(text, metaRow);
          row.append(icon, content);
          list.append(row);
        }
      }

      drawerElement.append(header, controls, list);
      if (wasFocusedOnSwitch) {
        toggleSwitch.focus?.();
      }
    }

    function toggleDrawer() {
      if (drawerOpen) {
        closeDrawer();
      } else {
        drawerOpen = true;
        renderDrawer();
        emitStateChange();
      }
    }

    function dispose() {
      for (const id of announcementTimers) clearTimeoutFn(id);
      announcementTimers.clear();
      for (const record of [...activeNotices.values()]) {
        record.timer?.cancel();
        record.element?.remove();
      }
      activeNotices.clear();
      activeCopyNoticeId = null;
      drawerOpen = false;
      drawerElement?.remove();
      drawerElement = null;
      toastStack?.remove();
      toastStack = null;
      politeRegion?.remove();
      politeRegion = null;
      assertiveRegion?.remove();
      assertiveRegion = null;
      mounted = false;
    }

    return {
      DRAWER_ID,
      mount,
      notify,
      dismissNotice,
      setAutoHideInfo,
      clearHistory,
      toggleDrawer,
      closeDrawer,
      dispose,
      getState: () => ({
        mounted,
        drawerOpen,
        autoHideInfo,
        historyCount: history.length,
        historyVersion,
        activeCount: activeNotices.size,
      }),
      getHistory: () => history.map((entry) => ({ ...entry })),
      getRegions: () => ({ politeRegion, assertiveRegion, toastStack, drawerElement }),
    };
  }

  const SIDEBAR_STYLES = `
      .zapia-manager-sidebar,
      .zapia-manager-row-menu,
      .zapia-manager-settings,
      .zapia-manager-chat-id {
        --zm-surface: #181919;
        --zm-surface-elevated: #1e2020;
        --zm-surface-field: #242828;
        --zm-surface-hover: #2a2e2e;
        --zm-border-control: #788582;
        --zm-badge-bg: #146c5c;
        --zm-badge-fg: #ffffff;
        --zm-focus-ring: #32bfa6;
        --zm-focus-ring-on-accent: #ffffff;
        --zm-focus-ring-contrast: #181919;
      }
      .zapia-manager-sidebar {
        position: fixed; z-index: 2147483647 !important; box-sizing: border-box;
        display: flex; flex-direction: column; overflow: hidden;
        left: 0; top: 0; width: 280px; max-height: calc(100vh - 80px);
        border: 0; border-right: 1px solid #272929; border-radius: 0;
        background: var(--zm-surface); color: #f2f3f3;
        font: 13px/1.35 Inter, system-ui, sans-serif; pointer-events: auto !important;
      }
      .zapia-manager-sidebar.is-sidebar-hidden { visibility: hidden; pointer-events: none !important; }
      .zapia-manager-sidebar.is-minimized { height: auto !important; overflow: visible; border: 0; border-right: 1px solid transparent; background: transparent; pointer-events: none !important; }
      .zapia-manager-sidebar.is-minimized .zapia-manager-panel-heading { justify-content: flex-end; }
      .zapia-manager-sidebar.is-minimized .zapia-manager-panel-heading-copy,
      .zapia-manager-sidebar.is-minimized .zapia-manager-notifications-trigger,
      .zapia-manager-sidebar.is-minimized .zapia-manager-settings-trigger { display: none; }
      .zapia-manager-sidebar.is-minimized .zapia-manager-panel-heading-actions,
      .zapia-manager-sidebar.is-minimized .zapia-manager-minimize-trigger { pointer-events: auto !important; }
      .zapia-manager-panel-heading-copy { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
      .zapia-manager-panel-heading-copy h2 { margin: 0; font-size: 13px; font-weight: 600; color: #f2f3f3; line-height: inherit; }
      .zapia-manager-panel-heading-copy span { font-size: 11px; color: #a4abaa; }
      .zapia-manager-panel-heading { flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 2px 22px 14px 12px; min-block-size: 32px; }
      .zapia-manager-panel-heading-actions { display: flex; align-items: center; gap: 4px; flex: 0 0 auto; }
      .zapia-manager-notifications-trigger {
        position: relative; display: inline-flex; align-items: center; justify-content: center;
        inline-size: 26px; block-size: 26px; min-block-size: 26px; padding: 0;
        border: 1px solid transparent; border-radius: 6px; color: #b3baba;
      }
      .zapia-manager-notifications-trigger.is-open { background: #292a2d; border-color: #46464c; color: #f2f3f3; }
      .zapia-manager-notifications-badge {
        position: absolute; top: -3px; right: -4px; display: inline-flex; align-items: center; justify-content: center;
        min-inline-size: 16px; block-size: 16px; padding: 0 4px; box-sizing: border-box;
        border-radius: 999px; background: #790007; border: 1px solid #ff7a6e;
        color: #ffdad6; font-size: 10px; font-weight: 600; line-height: 1;
      }
      .zapia-manager-filters { flex: 0 0 auto; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 0 12px 8px; border-bottom: 1px solid #292b2b; }
      .zapia-manager-button { border: 1px solid var(--zm-border-control); border-radius: 6px; background: transparent; color: inherit; cursor: pointer; font: inherit; min-block-size: 28px; padding: 4px 7px; pointer-events: auto !important; }
      .zapia-manager-button:hover:not(:disabled) { background: var(--zm-surface-hover); }
      .zapia-manager-button:disabled { opacity: .45; cursor: default; }
      .zapia-manager-settings-trigger, .zapia-manager-minimize-trigger { display: inline-flex; align-items: center; justify-content: center; border: 0; font-size: 13px; color: #b3baba; padding: 0; inline-size: 24px; block-size: 24px; min-inline-size: 24px; min-block-size: 24px; line-height: 1; }
      .zapia-manager-filter { display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-inline-size: 32px; font-size: 12px; min-block-size: 26px; }
      .zapia-manager-filter.is-active { background: #24443d; border-color: #34a38d; font-weight: 700; box-shadow: inset 0 -2px 0 0 #5eead4; }
      .zapia-manager-filter.is-active::before { content: '\\2713'; font-size: 11px; line-height: 1; }
      .zapia-manager-search { margin-inline-start: auto; min-block-size: 26px; min-inline-size: 28px; }
      .zapia-manager-search.is-clear { margin-inline-start: 0; }
      .zapia-manager-search-input { box-sizing: border-box; flex: 1 1 0; min-inline-size: 0; border: 1px solid var(--zm-border-control); border-radius: 6px; background: var(--zm-surface-field); color: inherit; font: inherit; padding: 4px 7px; }
      .zapia-manager-refresh { min-block-size: 26px; min-inline-size: 28px; }
      .zapia-manager-view-options { flex: 0 0 auto; padding: 0 12px 4px; border-bottom: 1px solid #292b2b; font-size: 11px; color: #cbd4dc; }
      .zapia-manager-view-options summary { box-sizing: border-box; cursor: pointer; min-block-size: 24px; padding: 4px 0; line-height: 16px; color: #b3baba; user-select: none; }
      .zapia-manager-view-options label { box-sizing: border-box; display: flex; align-items: center; gap: 7px; min-block-size: 24px; padding: 3px 0; line-height: 1.3; cursor: pointer; }
      .zapia-manager-view-options label:has(input:disabled) { opacity: .5; cursor: default; }
      .zapia-manager-view-options input { flex: 0 0 auto; inline-size: 14px; block-size: 14px; margin: 0; accent-color: #32bfa6; }
      .zapia-manager-chat-list { flex: 1 1 auto; min-block-size: 0; overflow: auto; overscroll-behavior: contain; margin: 0; padding: 4px 6px 8px; list-style: none; scrollbar-width: thin; scrollbar-color: #4e5553 transparent; }
      .zapia-manager-chat-option { display: flex; align-items: center; gap: 4px; margin: 0; padding: 2px 4px; min-inline-size: 0; border-radius: 7px; user-select: text; }
      .zapia-manager-chat-option:hover, .zapia-manager-chat-option.is-current { background: var(--zm-surface-hover); }
      .zapia-manager-chat-option.is-current { box-shadow: inset 3px 0 0 0 #32bfa6; }
      .zapia-manager-chat-option.is-current .zapia-manager-chat-title { font-weight: 700; }
      .zapia-manager-chat-select { flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; inline-size: 24px; block-size: 24px; cursor: pointer; }
      .zapia-manager-chat-select:has(input:disabled) { cursor: default; }
      .zapia-manager-chat-option input { flex: 0 0 auto; inline-size: 14px; block-size: 14px; margin: 0; accent-color: #32bfa6; }
      .zapia-manager-chat-title { flex: 1 1 auto; min-inline-size: 0; text-align: left; border: 0; padding: 8px 0; overflow-wrap: anywhere; user-select: text; font-size: 12px; line-height: 1.4; }
      .zapia-manager-chat-title:hover:not(:disabled) { background: transparent; }
      .zapia-manager-unread { flex: 0 0 auto; min-inline-size: 18px; padding: 0 6px; border-radius: 9px; background: var(--zm-badge-bg); color: var(--zm-badge-fg); font-size: 11px; font-weight: 700; line-height: 18px; text-align: center; box-sizing: border-box; }
      .zapia-manager-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); clip-path: inset(50%); white-space: nowrap; border: 0; }
      .zapia-manager-unread-filter { color: #2fb59b; }
      .zapia-manager-pending { flex: 0 0 auto; inline-size: 18px; text-align: center; font-size: 15px; line-height: 18px; color: #8fa3b3; animation: zapia-manager-spin 1.4s linear infinite; }
      .zapia-manager-sidebar.is-animations-paused .zapia-manager-pending { animation: none; }
      @keyframes zapia-manager-spin { to { transform: rotate(360deg); } }
      @media (prefers-reduced-motion: reduce) {
        .zapia-manager-pending { animation: none; }
      }
      .zapia-manager-chat-menu { flex: 0 0 auto; border: 0; padding: 0 2px; min-inline-size: 24px; opacity: 0; }
      .zapia-manager-chat-option:hover .zapia-manager-chat-menu,
      .zapia-manager-chat-option:focus-within .zapia-manager-chat-menu,
      .zapia-manager-chat-menu[aria-expanded="true"] { opacity: 1; }
      .zapia-manager-row-menu {
        position: fixed; z-index: 2147483647; display: flex; flex-direction: column;
        min-inline-size: 148px; background: var(--zm-surface-elevated); border: 1px solid var(--zm-border-control);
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
      .zapia-manager-row-menu button:focus { background: var(--zm-surface-hover); }
      .zapia-manager-row-menu button:focus-visible { outline: 2px solid var(--zm-focus-ring); outline-offset: -2px; }
      .zapia-manager-row-menu button:disabled { opacity: .45; cursor: default; }
      .zapia-manager-row-menu button.is-danger { color: #f28b82; }
      .zapia-manager-row-menu button.is-danger:hover:not(:disabled),
      .zapia-manager-row-menu button.is-danger:focus { background: #4a2222; }
      .zapia-manager-empty { display: block; padding: 12px 8px; color: #a4abaa; }
      .zapia-manager-panel-actions { flex: 0 0 auto; display: grid; grid-template-columns: 1fr 1fr; gap: 5px; padding: 8px; border-top: 1px solid #292b2b; font-size: 11px; }
      .zapia-manager-settings { z-index: 2147483647; inline-size: min(360px, calc(100vw - 32px)); border: 1px solid var(--zm-border-control); border-radius: 10px; background: var(--zm-surface); color: #f2f3f3; box-shadow: 0 16px 40px #0008; font: 14px/1.35 Inter, system-ui, sans-serif; }
      .zapia-manager-settings::backdrop { background: #0009; }
      .zapia-manager-settings h2 { margin: 0 0 12px; font-size: 16px; }
      .zapia-manager-settings-fields { display: grid; gap: 10px; }
      .zapia-manager-settings-field { display: grid; gap: 4px; }
      .zapia-manager-settings label { display: grid; gap: 4px; color: #cbd4dc; font-size: 12px; }
      .zapia-manager-settings input { box-sizing: border-box; inline-size: 100%; border: 1px solid var(--zm-border-control); border-radius: 5px; background: var(--zm-surface-field); color: #f2f3f3; font: inherit; padding: 7px; }
      .zapia-manager-settings select { box-sizing: border-box; inline-size: 100%; border: 1px solid var(--zm-border-control); border-radius: 5px; background: var(--zm-surface-field); color: #f2f3f3; font: inherit; padding: 7px; }
      .zapia-manager-settings-hint { color: #9aa5a3; font-size: 11px; }
      .zapia-manager-settings input[aria-invalid="true"] { border-color: #f28b82; outline: 1px solid #f28b82; }
      .zapia-manager-field-error { color: #f28b82; font-size: 12px; line-height: 1.35; }
      .zapia-manager-field-error:not(:empty) { margin-top: 2px; }
      .zapia-manager-dialog-feedback { margin-top: 10px; font-size: 12px; line-height: 1.4; }
      .zapia-manager-dialog-status { color: #9be7d8; }
      .zapia-manager-dialog-status.zapia-manager-toast-warning { color: #f0b65a; }
      .zapia-manager-dialog-status:not(:empty) { padding: 6px 8px; border-radius: 5px; background: #163832; border: 1px solid #32bfa6; }
      .zapia-manager-dialog-status.zapia-manager-toast-warning:not(:empty) { background: #3a2e12; border-color: #f0b65a; }
      .zapia-manager-dialog-alert { color: #ffd6d6; font-weight: 600; }
      .zapia-manager-dialog-alert:not(:empty) { padding: 6px 8px; border-radius: 5px; background: #3b1818; border: 1px solid #f28b82; }
      .zapia-manager-settings-actions { display: flex; justify-content: flex-end; gap: 7px; margin-top: 14px; }
      .zapia-manager-settings-hidden-section { margin-top: 14px; padding-top: 10px; border-top: 1px solid #373b3b; }
      .zapia-manager-settings-hidden-section h3 { margin: 0 0 8px; font-size: 13px; color: #f0b65a; }
      .zapia-manager-settings-hidden-list { display: grid; gap: 6px; max-block-size: 140px; overflow: auto; }
      .zapia-manager-settings-hidden-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; padding: 3px 0; border-bottom: 1px dashed #2a2e2e; }
      .zapia-manager-settings-hidden-row span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-inline-size: 200px; }
      .zapia-manager-toast-region { position: fixed; z-index: 2147483647 !important; right: 16px; bottom: 16px; display: grid; gap: 6px; max-inline-size: min(420px, calc(100vw - 32px)); pointer-events: none; }
      .zapia-manager-toast-stack {
        position: fixed; z-index: 2147483647 !important; right: 16px; bottom: 16px;
        display: flex; flex-direction: column; gap: 10px;
        inline-size: min(420px, calc(100vw - 32px));
        pointer-events: none;
      }
      .zapia-manager-toast {
        display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
        box-sizing: border-box; inline-size: 100%; padding: 12px 14px;
        border-radius: 10px; border: 1px solid #46464c;
        background: #1f1f23; color: #e3e2e6;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
        font: 13px/1.45 Inter, system-ui, sans-serif;
        pointer-events: auto !important;
      }
      .zapia-manager-toast:focus-visible { outline: 2px solid #e3e2e6; outline-offset: 2px; }
      .zapia-manager-toast:empty { padding: 0; border: 0; margin: 0; max-block-size: 0; overflow: hidden; opacity: 0; pointer-events: none !important; }
      .zapia-manager-toast-error { background: #790007; border-color: #ff7a6e; color: #ffdad6; }
      .zapia-manager-toast-warning { background: #5a3200; border-color: #ffb77d; color: #ffdcc3; }
      .zapia-manager-toast-info { background: #1f1f23; border-color: #46464c; color: #e3e2e6; }
      .zapia-manager-toast-body { display: flex; align-items: flex-start; gap: 8px; min-inline-size: 0; flex: 1 1 auto; }
      .zapia-manager-toast-message { margin: 0; overflow-wrap: anywhere; }
      .zapia-manager-notification-icon { flex: 0 0 auto; margin-top: 2px; }
      .zapia-manager-toast-dismiss {
        flex: 0 0 auto; min-block-size: 28px; padding: 4px 10px; border-radius: 6px;
        font-size: 12px; font-weight: 500;
        border-color: #46464c; color: #c6c6cc; background: transparent;
      }
      .zapia-manager-toast-dismiss:hover:not(:disabled) { background: #292a2d; color: #e3e2e6; }
      .zapia-manager-toast-error .zapia-manager-toast-dismiss {
        background: rgba(18, 19, 22, 0.25); border-color: rgba(255, 218, 214, 0.45); color: #ffdad6;
      }
      .zapia-manager-toast-error .zapia-manager-toast-dismiss:hover:not(:disabled) { background: rgba(18, 19, 22, 0.4); }
      .zapia-manager-toast-warning .zapia-manager-toast-dismiss {
        background: rgba(18, 19, 22, 0.25); border-color: rgba(255, 220, 195, 0.45); color: #ffdcc3;
      }
      .zapia-manager-toast-warning .zapia-manager-toast-dismiss:hover:not(:disabled) { background: rgba(18, 19, 22, 0.4); }
      .zapia-manager-chat-info-copy-feedback {
        position: fixed; z-index: 2147483647 !important; transform: translateX(-50%);
        display: inline-flex; align-items: center; gap: 8px;
        border: 1px solid #44c29d; border-radius: 999px;
        background: #164f42; color: #e9fffa; box-shadow: 0 4px 14px #0009;
        padding: 4px 8px 4px 12px; font: 600 12px/1.3 Inter, system-ui, sans-serif;
        pointer-events: auto !important;
      }
      .zapia-manager-chat-info-copy-feedback:focus-visible { outline: 2px solid #e9fffa; outline-offset: 2px; }
      .zapia-manager-copy-feedback-dismiss {
        min-block-size: 22px; padding: 2px 7px; border-radius: 999px;
        border-color: rgba(233, 255, 250, 0.35); background: rgba(0, 0, 0, 0.18);
        color: #e9fffa; font-size: 11px; font-weight: 500;
      }
      .zapia-manager-copy-feedback-dismiss:hover:not(:disabled) { background: rgba(0, 0, 0, 0.34); }
      .zapia-manager-chat-info-copy-button { position: fixed; z-index: 2147483647 !important; border: 1px solid #788582; border-radius: 6px; background: #181919; color: #f2f3f3; font: 600 12px/1.2 Inter, system-ui, sans-serif; padding: 4px 8px; min-block-size: 26px; box-shadow: 0 2px 10px #0006; pointer-events: auto !important; }
      .zapia-manager-chat-info-copy-button:hover:not(:disabled) { background: #2a2e2e; }
      .zapia-manager-chat-info-copy-button:focus-visible { outline: 2px solid #32bfa6; outline-offset: 2px; }
      .zapia-manager-notification-drawer {
        position: fixed; z-index: 2147483647 !important;
        inline-size: min(380px, calc(100vw - 32px));
        border-radius: 10px; border: 1px solid #46464c;
        background: #1f1f23; color: #e3e2e6;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
        font: 13px/1.4 Inter, system-ui, sans-serif;
        overflow: hidden; pointer-events: auto !important;
      }
      .zapia-manager-drawer-header {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 12px 16px; border-bottom: 1px solid #46464c; background: #1b1b1f;
      }
      .zapia-manager-drawer-header h2 { margin: 0; font-size: 15px; font-weight: 600; color: #e3e2e6; }
      .zapia-manager-drawer-clear {
        border: 0; min-block-size: 26px; padding: 4px 8px; border-radius: 6px;
        color: #c6c6cc; font-size: 12px; font-weight: 500;
      }
      .zapia-manager-drawer-clear:hover:not(:disabled) { background: #292a2d; color: #e3e2e6; }
      .zapia-manager-drawer-controls {
        display: flex; align-items: center; justify-content: space-between; gap: 12px;
        padding: 10px 16px; border-bottom: 1px solid #46464c; background: #1f1f23;
      }
      .zapia-manager-drawer-toggle-label { font-size: 12px; color: #c6c6cc; }
      .zapia-manager-auto-hide-switch {
        position: relative; display: inline-flex; align-items: center;
        inline-size: 36px; block-size: 20px; min-block-size: 20px; padding: 2px;
        border-radius: 999px; border: 1px solid #46464c; background: #121316;
      }
      .zapia-manager-auto-hide-switch.is-checked { background: #24443d; border-color: #34a38d; }
      .zapia-manager-auto-hide-thumb {
        display: block; inline-size: 14px; block-size: 14px; border-radius: 999px;
        background: #c6c6cc; transition: transform 150ms ease;
      }
      .zapia-manager-auto-hide-switch.is-checked .zapia-manager-auto-hide-thumb {
        transform: translateX(16px); background: #e9fffa;
      }
      .zapia-manager-drawer-list { max-block-size: 420px; overflow-y: auto; overscroll-behavior: contain; }
      .zapia-manager-drawer-empty { margin: 0; padding: 20px 16px; font-size: 12px; color: #a4abaa; text-align: center; }
      .zapia-manager-drawer-item {
        display: flex; align-items: flex-start; gap: 8px;
        padding: 12px 16px; border-bottom: 1px solid #46464c; border-left: 3px solid transparent;
      }
      .zapia-manager-drawer-item:last-child { border-bottom: 0; }
      .zapia-manager-drawer-item.is-error { background: rgba(121, 0, 7, 0.28); border-left-color: #ff7a6e; }
      .zapia-manager-drawer-item.is-error .zapia-manager-notification-icon,
      .zapia-manager-drawer-severity.is-error { color: #ff7a6e; }
      .zapia-manager-drawer-item.is-warning { background: rgba(217, 119, 7, 0.16); border-left-color: #ffb77d; }
      .zapia-manager-drawer-item.is-warning .zapia-manager-notification-icon,
      .zapia-manager-drawer-severity.is-warning { color: #ffb77d; }
      .zapia-manager-drawer-item.is-info { background: #1f1f23; }
      .zapia-manager-drawer-item.is-info .zapia-manager-notification-icon,
      .zapia-manager-drawer-severity.is-info { color: #c6c6cc; }
      .zapia-manager-drawer-item-content { flex: 1 1 auto; min-inline-size: 0; }
      .zapia-manager-drawer-item-message { margin: 0; color: #e3e2e6; font-size: 13px; line-height: 1.45; overflow-wrap: anywhere; }
      .zapia-manager-drawer-item-meta { display: flex; align-items: center; gap: 8px; margin-top: 4px; font-size: 11px; font-weight: 600; }
      .zapia-manager-drawer-time { color: #909096; font-weight: 500; }
      flt-semantics[role="group"], flt-semantics[role="group"] * {
        -webkit-user-select: text !important; user-select: text !important;
      }
      .zapia-manager-chat-id { position: fixed; z-index: 2147483647 !important; display: flex; overflow: hidden; max-inline-size: min(420px, calc(100vw - 32px)); border: 1px solid #31b8a4; border-radius: 999px; background: #1f554e; box-shadow: 0 2px 0 #000; pointer-events: auto !important; }
      .zapia-manager-chat-id-apply, .zapia-manager-chat-id-dismiss { border: 0; background: transparent; color: #fff; font: 600 14px system-ui, sans-serif; cursor: pointer; }
      .zapia-manager-chat-id-apply { overflow: hidden; padding: 8px 12px; text-overflow: ellipsis; white-space: nowrap; }
      .zapia-manager-chat-id-apply:disabled { cursor: wait; opacity: .6; }
      .zapia-manager-chat-id-dismiss { flex: 0 0 32px; border-inline-start: 1px solid rgba(255,255,255,.28); font-size: 22px; line-height: 1; }
      .zapia-manager-chat-id-dismiss:hover, .zapia-manager-chat-id-dismiss:focus-visible { background: rgba(0,0,0,.22); }
      :is(.zapia-manager-sidebar, .zapia-manager-row-menu, .zapia-manager-settings) :is(button, input, textarea, summary):focus-visible { outline: 2px solid var(--zm-focus-ring); outline-offset: 2px; }
      .zapia-manager-settings select:focus-visible { outline: 2px solid var(--zm-focus-ring); outline-offset: 2px; }
      :is(.zapia-manager-chat-id-apply, .zapia-manager-chat-id-dismiss):focus-visible { outline: 2px solid var(--zm-focus-ring-on-accent); outline-offset: -2px; box-shadow: inset 0 0 0 4px var(--zm-focus-ring-contrast); }
      .zapia-manager-stale-notice { flex: 0 0 auto; display: flex; align-items: center; gap: 8px; padding: 6px 8px; font-size: 11px; background: #3a2e12; color: #f0d9a0; border-bottom: 1px solid #292b2b; }
      .zapia-manager-stale-notice span { flex: 1; min-width: 0; }
      .zapia-manager-copy-context { grid-column: 1 / -1; }
      .zapia-manager-settings input[type="checkbox"] { inline-size: auto; justify-self: start; }
      .zapia-manager-context-dialog { inline-size: min(640px, calc(100vw - 32px)); }
      .zapia-manager-context-label { display: block; margin-bottom: 6px; color: #cbd4dc; font-size: 12px; }
      .zapia-manager-context-text { box-sizing: border-box; inline-size: 100%; block-size: min(50vh, 320px); border: 1px solid var(--zm-border-control); border-radius: 5px; background: var(--zm-surface-field); color: #f2f3f3; font: 12px/1.4 ui-monospace, monospace; padding: 8px; resize: none; }
    `;

  const MANAGED_UI_LANG = 'en';

  function resolveUserContentLang(doc = typeof document !== 'undefined' ? document : null) {
    const raw = doc?.documentElement?.lang ?? doc?.documentElement?.getAttribute?.('lang') ?? '';
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (!trimmed) return '';
    try {
      Intl.getCanonicalLocales(trimmed);
      return trimmed;
    } catch {
      return '';
    }
  }

  function applyUserContentLang(element, doc = typeof document !== 'undefined' ? document : null) {
    if (!element) return element;
    const lang = resolveUserContentLang(doc);
    if (typeof element.setAttribute === 'function') {
      element.setAttribute('lang', lang);
    } else {
      element.lang = lang;
    }
    return element;
  }

  const testApi = {
    createButtonHelpers,
    existingThreadUrl,
    NOTIFICATION_HISTORY_LIMIT,
    createPausableTimer,
    notificationSeverityMeta,
    formatNotificationTime,
    createNotificationCenter,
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
    hasExternalMutation,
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
    MANAGED_UI_LANG,
    resolveUserContentLang,
    applyUserContentLang,
    createManagedSurface,
    protectManagedSurface,
    announceInLiveRegion,
    clearLiveRegion,
    ensureToastRegion,
    routeToast,
    createManagedDialog,
    validatePreferencesForm,
    installStyles,
    SIDEBAR_STYLES,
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

  let syncLoopTimer = null;

  function disposeRuntime() {
    if (lifetime.signal.aborted) return;
    if (chatActionDepth > 0) {
      throw new Error('Wait for the native chat action to finish before replacing the userscript.');
    }
    lifetime.abort();
    syncLoopTimer = null;
    browserTabTitleTimer = null;
    browserTabTitleScheduled = false;
    notificationCenter.dispose();
    for (const id of ownedTimeouts) window.clearTimeout(id);
    for (const id of ownedIntervals) window.clearInterval(id);
    for (const id of ownedFrames) window.cancelAnimationFrame(id);
    for (const observer of ownedObservers) observer.disconnect();
    for (const cancel of [...pendingWork]) cancel();
    ownedTimeouts.clear();
    ownedIntervals.clear();
    ownedFrames.clear();
    ownedObservers.clear();
    panelShell = null;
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
      listScroll: document.querySelector('.zapia-manager-chat-list')?.scrollTop ?? panelShell?.savedScrollTop ?? 0,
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

  function semanticSidebarNavigationVisible(buttonNodes = null) {
    const buttons = buttonNodes ?? [...document.querySelectorAll('flt-semantics[role="button"]')];
    return buttons.some((node) => {
      if (!isNavigationActionLabel(semanticLabel(node))) return false;
      return node.getBoundingClientRect().left < 300;
    });
  }

  function readFlutterTapOverlayPlan(buttonNodes = null) {
    const overlay = document.querySelector('flt-semantics-host > flt-semantics > flt-semantics[flt-tappable]');
    if (!overlay) return null;

    const shouldRelease = shouldReleaseFlutterTapOverlay({
      rect: overlay.getBoundingClientRect(),
      viewportWidth: innerWidth,
      viewportHeight: innerHeight,
      role: overlay.getAttribute('role'),
      label: overlay.getAttribute('aria-label'),
      hasSidebarNavigation: semanticSidebarNavigationVisible(buttonNodes),
    });

    return { overlay, shouldRelease };
  }

  function applyFlutterTapOverlayPlan(plan) {
    if (!plan) return;
    const { overlay, shouldRelease } = plan;

    if (shouldRelease) {
      if (!('zapiaManagerOriginalPointerEvents' in overlay.dataset)) {
        overlay.dataset.zapiaManagerOriginalPointerEvents = overlay.style.pointerEvents;
      }
      if (overlay.style.pointerEvents !== 'none') {
        overlay.style.pointerEvents = 'none';
      }
      return;
    }

    if ('zapiaManagerOriginalPointerEvents' in overlay.dataset) {
      overlay.style.pointerEvents = overlay.dataset.zapiaManagerOriginalPointerEvents;
      delete overlay.dataset.zapiaManagerOriginalPointerEvents;
    }
  }

  function releaseFlutterTapOverlay(buttonNodes = null) {
    applyFlutterTapOverlayPlan(readFlutterTapOverlayPlan(buttonNodes));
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

  function fallbackSidebarViewport(allSemantics = null) {
    const nodes = allSemantics ?? [...document.querySelectorAll('flt-semantics')];
    const divider = nodes.find((node) => {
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

  function getChatViewport(allSemantics = null) {
    const nav = allSemantics
      ? allSemantics.find((node) => node.getAttribute('aria-label') === 'Menu de navegação')
      : document.querySelector('flt-semantics[aria-label="Menu de navegação"]');

    if (!nav) return fallbackSidebarViewport(allSemantics);

    const navRect = nav.getBoundingClientRect();

    const buttons = [
      ...nav.querySelectorAll('flt-semantics[role="button"]'),
    ];

    let primaryBottom = HEADER_CLIP_TOP;
    let detectedProfileTop = window.innerHeight;

    for (const button of buttons) {
      const label = normalizeSpace(
        button.textContent
        || button.getAttribute('aria-label')
        || '',
      );

      const isPrimary = isPrimaryNavigationLabel(label);
      const isProfile = EMAIL_PATTERN.test(label);
      if (!isPrimary && !isProfile) continue;

      const rect = button.getBoundingClientRect();
      if (isPrimary) {
        primaryBottom = Math.max(primaryBottom, rect.bottom);
      }
      if (isProfile && rect.left > navRect.left + 5) {
        detectedProfileTop = Math.min(detectedProfileTop, rect.top - PROFILE_BAR_PADDING);
      }
    }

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
        !isHoverActionLabel(semanticLabel(element))
        || !isVisible(element)
      ) {
        return false;
      }

      const rect = element.getBoundingClientRect();

      return rect.top >= viewport.top
        && rect.bottom <= viewport.bottom;
    });
  }

  function discoverChatRows(viewport = getChatViewport(), clip = true, rowRects = null) {
    if (!viewport?.nav) return [];

    const cachedRects = rowRects ?? new Map();
    const candidates = [];

    for (const row of viewport.nav.querySelectorAll('flt-semantics[role="button"]')) {
      if (row.closest('[data-zapia-manager-control]')) continue;
      const rawText = normalizeSpace(row.textContent);
      if (rawText.length === 0) continue;

      const label = rawText || normalizeSpace(row.getAttribute('aria-label') || '');
      if (isNavigationActionLabel(label) || isHoverActionLabel(label)) continue;
      if (!isVisible(row)) continue;

      const rowRect = row.getBoundingClientRect();
      if (rowRect.height < 20 || rowRect.height > 100) continue;
      if (clip && (rowRect.top < viewport.top || rowRect.bottom > viewport.bottom)) continue;

      cachedRects.set(row, rowRect);
      candidates.push(row);
    }

    return selectRootChatRows(candidates).sort(
      (first, second) => cachedRects.get(first).top - cachedRects.get(second).top,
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

  const BROWSER_TAB_TITLE_THROTTLE_MS = 250;
  let browserTabTitleObserver = null;
  let browserTabTitleScheduled = false;
  let browserTabTitleTimer = null;
  let lastBrowserTabTitleSyncAt = 0;

  function currentChatHeaderTitle(buttonNodes = null) {
    const heading = [...document.querySelectorAll('h1, h2, h3')].find((element) =>
      isVisible(element) && isChatHeaderGeometry(element.getBoundingClientRect()),
    );
    if (heading) return cleanChatTitle(normalizeSpace(heading.textContent));

    const buttons = buttonNodes ?? [...document.querySelectorAll('flt-semantics[role="button"]')];
    const header = buttons.find((element) =>
      /informações do chat/iu.test(element.getAttribute('aria-description') ?? '')
      && !element.closest('[data-zapia-manager-control]')
      && isVisible(element)
      && isChatHeaderGeometry(element.getBoundingClientRect()),
    );
    return header ? cleanChatTitle(normalizeSpace(header.textContent)) : '';
  }

  function getActiveChatTitleForBrowserTab(headerTitleOverride = null, buttonNodes = null) {
    const headerTitle = headerTitleOverride ?? currentChatHeaderTitle(buttonNodes);
    if (headerTitle) return headerTitle.slice(0, 120);

    const prefix = 'Informações do chat';
    const buttons = buttonNodes ?? [...document.querySelectorAll('flt-semantics[role="button"]')];

    const candidates = buttons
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

  function cancelBrowserTabTitleTimer() {
    if (browserTabTitleTimer !== null) {
      window.clearTimeout(browserTabTitleTimer);
      ownedTimeouts.delete(browserTabTitleTimer);
      browserTabTitleTimer = null;
    }
    browserTabTitleScheduled = false;
  }

  function applyBrowserTabTitle(activeTitle) {
    cancelBrowserTabTitleTimer();
    lastBrowserTabTitleSyncAt = Date.now();
    const nextTitle = browserTabTitle(activeTitle);

    if (document.title !== nextTitle) {
      document.title = nextTitle;
    }
  }

  function syncBrowserTabTitle(activeTitleOverride = null) {
    const activeTitle = activeTitleOverride ?? getActiveChatTitleForBrowserTab();
    applyBrowserTabTitle(activeTitle);
  }

  function scheduleBrowserTabTitleSync() {
    if (browserTabTitleScheduled || lifetime.signal.aborted || document.hidden) return;

    browserTabTitleScheduled = true;
    const elapsed = Date.now() - lastBrowserTabTitleSyncAt;
    const delay = Math.max(0, BROWSER_TAB_TITLE_THROTTLE_MS - elapsed);

    browserTabTitleTimer = later(() => {
      browserTabTitleTimer = null;
      browserTabTitleScheduled = false;
      if (!document.hidden) syncBrowserTabTitle();
    }, delay);
  }

  function installBrowserTabTitleSync() {
    if (browserTabTitleObserver) return;

    const start = () => {
      const target = document.querySelector('flt-semantics-host') || document.body;
      if (!target) {
        later(start, 50);
        return;
      }

      browserTabTitleObserver = new MutationObserver((records) => {
        if (document.hidden || !hasExternalMutation(records)) return;
        scheduleBrowserTabTitleSync();
      });
      ownedObservers.add(browserTabTitleObserver);

      browserTabTitleObserver.observe(
        target,
        {
          childList: true,
          subtree: true,
          characterData: true,
          attributes: true,
          attributeFilter: [
            'aria-label',
            'role',
          ],
        },
      );

      scheduleBrowserTabTitleSync();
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

  function visibleSemanticMenuAction(pattern, buttonNodes = null) {
    const buttons = buttonNodes ?? [...document.querySelectorAll('flt-semantics[role="button"]')];
    return buttons.filter((element) => {
      const group = element.parentElement;

      return group?.getAttribute('role') === 'group'
        && pattern.test(semanticLabel(element))
        && !element.closest('[data-zapia-manager-control]')
        && isVisible(element);
    }).at(-1) ?? null;
  }

  function visibleMenuAction(pattern, buttonNodes = null) {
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

    return visibleSemanticMenuAction(pattern, buttonNodes);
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

  const notificationCenter = createNotificationCenter({
    doc: document,
    win: window,
    createButton: (label, title, handler) => (
      String(label ?? '').trim()
        ? textButton(label, title, handler)
        : iconButton('', title, handler)
    ),
    onStateChange: () => {
      if (document.querySelector('[data-zapia-manager-panel]')) {
        renderManagerPanel();
      }
    },
    protectSurface: (element) => protectManagedSurface(element),
    setTimeoutFn: (callback, delay) => later(callback, delay),
    clearTimeoutFn: (id) => {
      ownedTimeouts.delete(id);
      window.clearTimeout(id);
    },
    isDisposed: () => lifetime.signal.aborted,
  });

  function toast(message, kind = 'info') {
    if (lifetime.signal.aborted) return;
    const openDialogs = [...document.querySelectorAll('dialog[open].zapia-manager-settings')];
    const openDialog = openDialogs[openDialogs.length - 1] ?? null;
    if (openDialog && announceInLiveRegion(openDialog, message, kind)) {
      return;
    }
    notificationCenter.notify(message, kind);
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
    if (lifetime.signal.aborted) return;
    const anchorRect = node?.getBoundingClientRect?.() ?? null;
    notificationCenter.notify(t('chatInfo.copiedAnnounce'), 'info', {
      variant: 'copy-feedback',
      displayText: t('chatInfo.copied'),
      anchorRect,
      durationMs: COPY_FEEDBACK_DURATION_MS,
    });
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
      chatInfoTitleCopyButton = textButton(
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
        chatInfoTitleCopyButton.setAttribute('aria-description', label);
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
      const observer = new MutationObserver((records) => {
        if (document.hidden || !isChatInfoPath(location.pathname) || !hasExternalMutation(records)) return;
        syncChatInfoTitleCopyButton();
      });
      observer.observe(document.body, { childList: true, subtree: true });
      ownedObservers.add(observer);
    }

    syncChatInfoTitleCopyButton();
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

  function readChatIdButtonPlan({
    viewport = getChatViewport(),
    allSemantics = null,
    title = undefined,
    radarOpen = isRadarOverlayOpen(),
    hasRenameMenu = undefined,
    buttonNodes = null,
  } = {}) {
    if (lifetime.signal.aborted) return null;
    const navRight = viewport?.navRect?.right ?? 280;
    const nodes = allSemantics ?? [...document.querySelectorAll('flt-semantics')];
    const composerTops = nodes
      .filter((node) => semanticLabel(node).startsWith('Adicionar anexo'))
      .map((node) => node.getBoundingClientRect().top);
    const activeTitle = title !== undefined ? title : currentChatHeaderTitle(buttonNodes);
    const renameMenuOpen = hasRenameMenu !== undefined
      ? hasRenameMenu
      : Boolean(visibleMenuAction(MENU_RENAME_ACTION, buttonNodes));
    if (!composerTops.length || !activeTitle || radarOpen || renameMenuOpen) {
      return { remove: true };
    }
    const composerTop = Math.min(...composerTops);
    const messages = nodes
      .filter((node) => (node.getAttribute('aria-label') || node.textContent || '').trim().startsWith('Mensagem de Zapia'))
      .map((node) => ({ node, rect: node.getBoundingClientRect() }))
      .filter(({ rect }) => rect.left >= navRight && rect.bottom > CHAT_HEADER_BOTTOM && rect.top < composerTop)
      .sort((a, b) => a.rect.top - b.rect.top);
    const labels = messages.map(({ node }) => node.getAttribute('aria-label') || node.textContent || '');
    const id = latestChatIdMention(labels);
    const route = new URL(location.href).searchParams.get('pulsusNumber');
    const signature = labels.map((label) => `${label.length}:${label.slice(-60)}`).join('|');
    const right = messages.length ? Math.max(...messages.map(({ rect }) => rect.right)) : window.innerWidth - 24;
    return {
      remove: false,
      title: activeTitle,
      id,
      route,
      signature,
      composerTop,
      right,
    };
  }

  function applyChatIdButtonPlan(plan) {
    if (!plan || lifetime.signal.aborted) return;
    if (plan.remove) {
      removeChatIdButton();
      return;
    }
    const {
      title,
      id,
      route,
      signature,
      composerTop,
      right,
    } = plan;
    requestTitleSuggestion(route, signature);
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
      chatIdButton = createManagedSurface('div', {
        className: 'zapia-manager-chat-id',
        protect: true,
      });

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
      if (action.kind === 'title') {
        const [prefix, suffix = ''] = t('chatId.renameTitle', { title: '\u0000' }).split('\u0000');
        const suggestedTitle = document.createElement('span');
        applyUserContentLang(suggestedTitle);
        suggestedTitle.textContent = shown;
        apply.replaceChildren(
          document.createTextNode(prefix),
          suggestedTitle,
          document.createTextNode(suffix),
        );
      } else {
        apply.textContent = label;
      }
      apply.title = applyTooltip;
    }
    const dismiss = chatIdButton.querySelector('.zapia-manager-chat-id-dismiss');
    const dismissLabel = t('chatId.dismiss');
    if (dismiss && dismiss.title !== dismissLabel) {
      dismiss.title = dismissLabel;
      dismiss.setAttribute('aria-label', dismissLabel);
    }
    chatIdButton.style.right = `${Math.max(8, window.innerWidth - Math.min(right, window.innerWidth - 8))}px`;
    chatIdButton.style.bottom = `${Math.max(8, window.innerHeight - composerTop + 10)}px`;
  }

  function syncChatIdButton() {
    applyChatIdButtonPlan(readChatIdButtonPlan());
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

  const { textButton, iconButton } = createButtonHelpers(
    document,
    (error) => reportActionError(error, 'Button action failed'),
  );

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
  let radarProtectionInstalled = false;

  function detectRadarOverlay(buttonNodes = null) {
    let hasCloseButton = false;
    let hasRadarPrompt = false;

    const buttons = buttonNodes ?? document.querySelectorAll(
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

  function refreshRadarOverlayState(buttonNodes = null) {
    const detected = detectRadarOverlay(buttonNodes);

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
    if (radarProtectionInstalled) return;
    radarProtectionInstalled = true;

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
    const managed = createManagedDialog({
      title: t('settings.title'),
    });
    const { dialog, heading, feedback, idPrefix } = managed;

    const fields = document.createElement('div');
    fields.className = 'zapia-manager-settings-fields';

    const fieldRefs = {};

    const languageField = document.createElement('div');
    languageField.className = 'zapia-manager-settings-field';
    const languageId = `${idPrefix}-language`;
    const languageLabel = document.createElement('label');
    languageLabel.htmlFor = languageId;
    languageLabel.textContent = t('settings.language');
    const languageSelect = document.createElement('select');
    languageSelect.id = languageId;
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
    languageField.append(languageLabel, languageSelect, languageHint);
    fields.append(languageField);

    const clearFieldError = (key) => {
      const ref = fieldRefs[key];
      if (!ref) return;
      ref.input.removeAttribute('aria-invalid');
      ref.input.removeAttribute('aria-describedby');
      ref.errorEl.textContent = '';
      const hasAnyError = Object.values(fieldRefs).some(
        (entry) => entry.input.getAttribute('aria-invalid') === 'true',
      );
      if (!hasAnyError) {
        managed.clearFeedback();
      }
    };

    const setFieldError = (key, message) => {
      const ref = fieldRefs[key];
      if (!ref) return;
      ref.input.setAttribute('aria-invalid', 'true');
      ref.input.setAttribute('aria-describedby', ref.errorId);
      ref.errorEl.textContent = message;
    };

    const field = (key, label, value, readonly = false) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'zapia-manager-settings-field';
      const inputId = `${idPrefix}-${key}`;
      const errorId = `${inputId}-error`;

      const labelEl = document.createElement('label');
      labelEl.htmlFor = inputId;
      labelEl.textContent = label;

      const input = document.createElement('input');
      input.id = inputId;
      input.value = value;
      input.readOnly = readonly;

      const errorEl = document.createElement('span');
      errorEl.id = errorId;
      errorEl.className = 'zapia-manager-field-error';

      wrapper.append(labelEl, input, errorEl);
      fields.append(wrapper);

      fieldRefs[key] = { input, errorEl, errorId };
      return input;
    };

    const emojiOne = field(
      'emojiOne',
      t('settings.firstPrefix'),
      preferences.prefixes[0],
    );
    emojiOne.addEventListener('input', () => clearFieldError('emojiOne'));

    const emojiTwo = field(
      'emojiTwo',
      t('settings.secondPrefix'),
      preferences.prefixes[1],
    );
    emojiTwo.addEventListener('input', () => clearFieldError('emojiTwo'));

    const shortcuts = {};
    const shortcutActions = ['prefix-check', 'prefix-yellow', 'delete'];

    for (const action of shortcutActions) {
      const shortcutLabelKey = action === 'delete'
        ? 'settings.shortcutDelete'
        : action === 'prefix-check'
          ? 'settings.shortcutFirstPrefix'
          : 'settings.shortcutSecondPrefix';
      const input = field(
        action,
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
          setFieldError(action, error);
          managed.announce(error, 'error');
          return;
        }

        shortcuts[action] = shortcut;
        input.value = shortcutLabel(shortcut);
        clearFieldError(action);
      });
    }

    const includeActivityId = `${idPrefix}-include-activity`;
    const includeActivityLabel = document.createElement('label');
    includeActivityLabel.htmlFor = includeActivityId;
    includeActivityLabel.textContent = t('settings.includeActivity');
    const includeActivity = document.createElement('input');
    includeActivity.id = includeActivityId;
    includeActivity.type = 'checkbox';
    includeActivity.checked = preferences.copy.includeActivity;
    includeActivityLabel.append(includeActivity);
    fields.append(includeActivityLabel);

    const actions = document.createElement('div');
    actions.className = 'zapia-manager-settings-actions';

    const cancel = textButton(
      t('settings.cancel'),
      t('settings.cancelTooltip'),
      () => managed.close(),
    );

    const save = textButton(
      t('settings.save'),
      t('settings.saveTooltip'),
      () => {
        const prefixes = [
          emojiOne.value.trim(),
          emojiTwo.value.trim(),
        ];

        for (const key of Object.keys(fieldRefs)) {
          clearFieldError(key);
        }
        managed.clearFeedback();

        const validation = validatePreferencesForm({ prefixes, shortcuts });
        if (!validation.valid) {
          let firstInvalidInput = null;
          for (const key of ['emojiOne', 'emojiTwo', ...shortcutActions]) {
            const error = validation.fieldErrors[key];
            if (!error) continue;
            setFieldError(key, error);
            if (!firstInvalidInput) {
              firstInvalidInput = fieldRefs[key].input;
            }
          }
          managed.announce(validation.summary, 'error');
          firstInvalidInput?.focus();
          return;
        }

        const wasSettingsTrigger = managed.getTrigger()?.classList?.contains('zapia-manager-settings-trigger');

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
        managed.close();
        mountControls();
        syncChatIdButton();
        syncChatInfoTitleCopyButton();
        if (wasSettingsTrigger && !managed.getTrigger()?.isConnected) {
          document.querySelector('.zapia-manager-settings-trigger')?.focus();
        }
      },
    );

    let hiddenSection = null;
    if (preferences.hiddenChats?.length) {
      hiddenSection = document.createElement('div');
      hiddenSection.className = 'zapia-manager-settings-hidden-section';
      const hiddenTitle = document.createElement('h3');
      hiddenTitle.textContent = t('settings.hiddenChats');
      const hiddenList = document.createElement('div');
      hiddenList.className = 'zapia-manager-settings-hidden-list';
      for (const hidden of preferences.hiddenChats) {
        const row = document.createElement('div');
        row.className = 'zapia-manager-settings-hidden-row';
        const label = document.createElement('span');
        applyUserContentLang(label);
        label.textContent = hidden.title || hidden.id;
        const restore = textButton(t('settings.restore'), t('settings.restoreTooltip'), () => {
          unhideChat(hidden.id);
          managed.close();
          configurePreferences();
        });
        row.append(label, restore);
        hiddenList.append(row);
      }
      hiddenSection.append(hiddenTitle, hiddenList);
    }

    actions.append(cancel, save);
    if (hiddenSection) {
      dialog.append(heading, fields, hiddenSection, feedback, actions);
    } else {
      dialog.append(heading, fields, feedback, actions);
    }

    managed.open();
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
  let filtersVersion = 0;
  let knownChats = restoredState?.chats ?? [];
  let chatListVersion = 0;
  let normalizedTitleCache = new Map();
  let normalizedTitleCacheVersion = -1;
  let filteredChatsCache = { key: null, chats: [] };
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

  function rebuildNormalizedTitleCache(chats) {
    const nextCache = new Map();
    for (const chat of chats) {
      const prev = normalizedTitleCache.get(chat.id);
      if (prev && prev.title === chat.title) {
        nextCache.set(chat.id, prev);
      } else {
        nextCache.set(chat.id, { title: chat.title, normalized: normalizeSearchText(chat.title) });
      }
    }
    normalizedTitleCache = nextCache;
    normalizedTitleCacheVersion = chatListVersion;
  }

  function normalizedSearchKeyForChat(chat) {
    if (normalizedTitleCacheVersion !== chatListVersion) {
      rebuildNormalizedTitleCache(knownChats);
    }
    let entry = normalizedTitleCache.get(chat.id);
    if (!entry || entry.title !== chat.title) {
      entry = { title: chat.title, normalized: normalizeSearchText(chat.title) };
      normalizedTitleCache.set(chat.id, entry);
    }
    return entry.normalized;
  }

  if (knownChats.length) {
    rebuildNormalizedTitleCache(knownChats);
  }

  function setKnownChats(next) {
    knownChats = next;
    chatListVersion += 1;
    rebuildNormalizedTitleCache(knownChats);
  }

  function pruneSelection() {
    const known = new Set(knownChats.map(({ id }) => id));

    for (const id of [...selectedChatIds]) {
      if (!known.has(id)) selectedChatIds.delete(id);
    }
  }

  function filteredChatsCacheKey() {
    return `${chatListVersion}|${preferencesVersion}|${filtersVersion}|${catalogueSearchQuery}|${unreadVersion}|${pendingVersion}|${threadsVersion}`;
  }

  function filteredChats() {
    const key = filteredChatsCacheKey();
    if (filteredChatsCache.key === key) return filteredChatsCache.chats;
    const visibleKnownChats = excludeHiddenChats(knownChats, preferences.hiddenChats)
      .map((chat) => ({
        ...chat,
        unread: chat.threadId ? (unreadByThreadId.get(chat.threadId) ?? 0) : unreadCountForTitle(chat.title),
        pending: chat.threadId ? pendingThreadIds.has(chat.threadId) : isReplyPendingForTitle(chat.title),
      }));
    const chats = filterChatsByQuery(
      catalogueView(visibleKnownChats, activeFilters, preferences.prefixes, preferences.view),
      catalogueSearchQuery,
      normalizedSearchKeyForChat,
    );
    filteredChatsCache = { key, chats };
    return chats;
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

  function nativeChatRecord(row, rowRects = null, groupOrigins = null) {
    const group = row.parentElement;
    const bounds = nativeSections.get(group);
    const rowTop = rowRects?.get(row)?.top ?? row.getBoundingClientRect().top;
    let groupOrigin;
    if (groupOrigins?.has(group)) {
      groupOrigin = groupOrigins.get(group);
    } else {
      groupOrigin = group.getBoundingClientRect().top - group.scrollTop;
      groupOrigins?.set(group, groupOrigin);
    }
    const position = rowTop - groupOrigin;
    return {
      id: chatIdentity(row), title: chatTitle(row),
      pinned: pinnedBetweenSections(position, bounds?.start, bounds?.end),
    };
  }

  function collectSidebarChats() {
    const viewport = getChatViewport();
    captureNativeSections(viewport);
    const rowRects = new Map();
    const groupOrigins = new Map();
    return discoverChatRows(viewport, false, rowRects).map(
      (row) => nativeChatRecord(row, rowRects, groupOrigins),
    );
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
          updateBatchProgress();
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

  function pruneHiddenSelection(chats = filteredChats()) {
    const shown = new Set(chats.map(({ id }) => id));

    for (const id of [...selectedChatIds]) {
      if (!shown.has(id)) selectedChatIds.delete(id);
    }
    return chats;
  }

  function toggleFilter(filter) {
    if (activeFilters.has(filter)) {
      activeFilters.delete(filter);
    } else {
      activeFilters.add(filter);
    }
    filtersVersion += 1;

    const chats = pruneHiddenSelection();
    renderManagerPanel(chats);
  }

  function hideChat(chatId, chatTitle = '') {
    const current = preferences.hiddenChats ?? [];
    if (current.some((c) => c.id === chatId)) return;
    savePreferences(
      { ...preferences, hiddenChats: [...current, { id: chatId, title: chatTitle || chatId }] },
      window.localStorage,
    );
    selectedChatIds.delete(chatId);
    const chats = pruneHiddenSelection();
    renderManagerPanel(chats);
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
    const chats = pruneHiddenSelection();
    renderManagerPanel(chats);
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
    const chats = pruneHiddenSelection();
    renderManagerPanel(chats, { focusKey: 'filter:search-toggle' });
  }

  function setCatalogueSearchQuery(query) {
    catalogueSearchQuery = query;
    const chats = pruneHiddenSelection();
    renderManagerPanel(chats);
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
    const renameItem = textButton(t('menu.rename'), t('menu.renameTooltip'), async () => {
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

    const prefix0Item = textButton(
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

    const prefix1Item = textButton(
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

    const deleteItem = textButton(t('menu.delete'), t('menu.deleteTooltip'), async () => {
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

  let panelShell = null;

  function closestWithClass(node, className) {
    if (typeof node?.closest === 'function') return node.closest(`.${className}`);
    let current = node;
    while (current) {
      if (current.classList?.contains?.(className)) return current;
      current = current.parentElement ?? current.parentNode ?? null;
    }
    return null;
  }

  function setButtonGlyph(element, glyphText) {
    const first = element.firstChild;
    if (first && first.nodeType === 1 && first.getAttribute?.('aria-hidden') === 'true') {
      first.textContent = glyphText;
      return;
    }
    element.textContent = glyphText;
  }

  function createChatRow(chat, busy, rowIndex = 0) {
    const locale = activeLocale();
    const option = document.createElement('li');
    option.className = 'zapia-manager-chat-option';
    const current = chat.id === activeCatalogueId;
    option.classList.toggle('is-current', current);
    option.dataset.chatId = chat.id;
    option.dataset.pinned = String(chat.pinned);
    option.dataset.rowIndex = String(rowIndex);

    const selectTarget = document.createElement('label');
    selectTarget.className = 'zapia-manager-chat-select';
    const select = document.createElement('input');
    select.type = 'checkbox';
    const selected = selectedChatIds.has(chat.id);
    select.checked = selected;
    select.disabled = busy;
    select.dataset.focusKey = `row:select:${chat.id}`;
    select.setAttribute('aria-label', t('panel.selectChat', { title: chat.title }));
    selectTarget.append(select);

    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'zapia-manager-button zapia-manager-chat-title';
    open.dataset.zapiaManagerControl = 'true';
    open.dataset.focusKey = `row:open:${chat.id}`;
    open.textContent = chat.title;
    applyUserContentLang(open);
    open.disabled = busy;
    if (current) open.setAttribute('aria-current', 'page');

    const menuOpenForRow = rowMenuController.isOpenFor(chat.id);
    const menu = document.createElement('button');
    menu.type = 'button';
    menu.id = safeDomId('zapia-manager-row-menu-trigger', chat.id);
    menu.className = 'zapia-manager-button zapia-manager-chat-menu';
    menu.dataset.zapiaManagerControl = 'true';
    menu.dataset.focusKey = `row:menu:${chat.id}`;
    const menuGlyph = document.createElement('span');
    menuGlyph.setAttribute('aria-hidden', 'true');
    menuGlyph.textContent = '⋯';
    menu.append(menuGlyph);
    const menuLabel = t('panel.moreActions', { title: chat.title });
    menu.title = menuLabel;
    menu.setAttribute('aria-label', menuLabel);
    menu.setAttribute('aria-haspopup', 'menu');
    menu.setAttribute('aria-expanded', String(menuOpenForRow));
    if (menuOpenForRow && rowMenuController.menuId()) {
      menu.setAttribute('aria-controls', rowMenuController.menuId());
    }
    menu.disabled = busy;

    option.append(selectTarget, open);

    let spinner = null;
    if (chat.pending) {
      spinner = document.createElement('span');
      spinner.className = 'zapia-manager-pending';
      spinner.textContent = '\u21bb';
      spinner.setAttribute('role', 'img');
      const replyingLabel = t('panel.replying');
      spinner.setAttribute('aria-label', replyingLabel);
      spinner.title = replyingLabel;
      option.append(spinner);
    }

    let badge = null;
    let badgeVisible = null;
    let badgeSr = null;
    if (chat.unread > 0) {
      badge = document.createElement('span');
      badge.className = 'zapia-manager-unread';
      const visibleCount = document.createElement('span');
      visibleCount.setAttribute('aria-hidden', 'true');
      visibleCount.textContent = chat.unread > 99 ? '99+' : String(chat.unread);
      const srCount = document.createElement('span');
      srCount.className = 'zapia-manager-sr-only';
      srCount.textContent = chat.unread === 1 ? t('panel.unreadOne') : t('panel.unreadMany', { count: chat.unread });
      badge.append(visibleCount, srCount);
      badgeVisible = visibleCount;
      badgeSr = srCount;
      option.append(badge);
    }

    option.append(menu);

    return {
      id: chat.id,
      el: option,
      select,
      open,
      menu,
      spinner,
      badge,
      badgeVisible,
      badgeSr,
      chat,
      rowIndex,
      title: chat.title,
      pinned: chat.pinned,
      unread: chat.unread,
      pending: chat.pending,
      selected,
      current,
      busy,
      locale,
    };
  }

  function patchChatRow(record, chat, busy, rowIndex = 0) {
    const locale = activeLocale();
    const localeChanged = record.locale !== locale;
    record.chat = chat;
    record.locale = locale;
    if (record.rowIndex !== rowIndex) {
      record.rowIndex = rowIndex;
      record.el.dataset.rowIndex = String(rowIndex);
    }
    const current = chat.id === activeCatalogueId;
    if (record.current !== current) {
      record.current = current;
      record.el.classList.toggle('is-current', current);
      if (current) record.open.setAttribute('aria-current', 'page');
      else record.open.removeAttribute('aria-current');
    }
    if (record.pinned !== chat.pinned) {
      record.pinned = chat.pinned;
      record.el.dataset.pinned = String(chat.pinned);
    }
    if (record.title !== chat.title || localeChanged) {
      record.title = chat.title;
      record.select.setAttribute('aria-label', t('panel.selectChat', { title: chat.title }));
      record.open.textContent = chat.title;
      const menuLabel = t('panel.moreActions', { title: chat.title });
      record.menu.title = menuLabel;
      record.menu.setAttribute('aria-label', menuLabel);
    }
    const selected = selectedChatIds.has(chat.id);
    if (record.selected !== selected) {
      record.selected = selected;
      record.select.checked = selected;
    }
    if (record.busy !== busy) {
      record.busy = busy;
      record.select.disabled = busy;
      record.open.disabled = busy;
      record.menu.disabled = busy;
    }
    if (record.pending !== chat.pending || (localeChanged && record.spinner)) {
      record.pending = chat.pending;
      if (chat.pending && !record.spinner) {
        const spinner = document.createElement('span');
        spinner.className = 'zapia-manager-pending';
        spinner.textContent = '\u21bb';
        spinner.setAttribute('role', 'img');
        const replyingLabel = t('panel.replying');
        spinner.setAttribute('aria-label', replyingLabel);
        spinner.title = replyingLabel;
        record.el.insertBefore(spinner, record.badge ?? record.menu);
        record.spinner = spinner;
      } else if (chat.pending && record.spinner && localeChanged) {
        const replyingLabel = t('panel.replying');
        record.spinner.setAttribute('aria-label', replyingLabel);
        record.spinner.title = replyingLabel;
      } else if (!chat.pending && record.spinner) {
        record.spinner.remove();
        record.spinner = null;
      }
    }
    if (record.unread !== chat.unread || (localeChanged && record.badgeSr)) {
      record.unread = chat.unread;
      if (chat.unread > 0) {
        if (!record.badge) {
          const badge = document.createElement('span');
          badge.className = 'zapia-manager-unread';
          const visibleCount = document.createElement('span');
          visibleCount.setAttribute('aria-hidden', 'true');
          const srCount = document.createElement('span');
          srCount.className = 'zapia-manager-sr-only';
          badge.append(visibleCount, srCount);
          record.el.insertBefore(badge, record.menu);
          record.badge = badge;
          record.badgeVisible = visibleCount;
          record.badgeSr = srCount;
        }
        record.badgeVisible.textContent = chat.unread > 99 ? '99+' : String(chat.unread);
        record.badgeSr.textContent = chat.unread === 1 ? t('panel.unreadOne') : t('panel.unreadMany', { count: chat.unread });
      } else if (record.badge) {
        record.badge.remove();
        record.badge = null;
        record.badgeVisible = null;
        record.badgeSr = null;
      }
    }
  }

  function reconcileChatListRows(shell, chats, busy) {
    const { list, rowsById, emptyEl } = shell;
    if (!chats.length) {
      for (const record of rowsById.values()) record.el.remove();
      rowsById.clear();
      const emptyText = chatScanRunning ? t('panel.loadingChats') : t('panel.noChats');
      if (emptyEl.textContent !== emptyText) emptyEl.textContent = emptyText;
      if (emptyEl.parentNode !== list) list.append(emptyEl);
      return;
    }

    if (emptyEl.parentNode === list) emptyEl.remove();

    const nextIds = new Set(chats.map((chat) => chat.id));
    for (const [id, record] of rowsById) {
      if (!nextIds.has(id)) {
        record.el.remove();
        rowsById.delete(id);
      }
    }

    let cursor = list.firstChild;
    for (let rowIndex = 0; rowIndex < chats.length; rowIndex += 1) {
      const chat = chats[rowIndex];
      let record = rowsById.get(chat.id);
      if (!record) {
        record = createChatRow(chat, busy, rowIndex);
        rowsById.set(chat.id, record);
      } else {
        patchChatRow(record, chat, busy, rowIndex);
      }
      if (record.el !== cursor) {
        list.insertBefore(record.el, cursor);
      } else {
        cursor = cursor.nextSibling;
      }
    }
  }

  function ensureManagerPanelShell() {
    if (panelShell && panelShell.panel.isConnected !== false && panelShell.panel.parentNode) {
      return panelShell;
    }
    document.querySelector('[data-zapia-manager-panel]')?.remove();

    const locale = activeLocale();
    const panel = createManagedSurface('section', {
      className: 'zapia-manager-sidebar',
      protect: true,
    });
    panel.dataset.zapiaManagerPanel = 'true';
    panel.setAttribute('aria-labelledby', 'zapia-manager-panel-title');

    const heading = document.createElement('div');
    heading.className = 'zapia-manager-panel-heading';
    const headingCopy = document.createElement('div');
    headingCopy.className = 'zapia-manager-panel-heading-copy';
    const title = document.createElement('h2');
    title.id = 'zapia-manager-panel-title';
    title.textContent = t('panel.title');
    const summary = document.createElement('span');
    summary.setAttribute('role', 'status');
    headingCopy.append(title, document.createTextNode(' '), summary);
    const headingActions = document.createElement('div');
    headingActions.className = 'zapia-manager-panel-heading-actions';
    const notificationsTrigger = iconButton(
      '',
      t('panel.notifications'),
      () => notificationCenter.toggleDrawer(),
      {
        className: 'zapia-manager-notifications-trigger',
        focusKey: 'panel:notifications',
        aria: {
          expanded: 'false',
          controls: notificationCenter.DRAWER_ID,
        },
      },
    );
    notificationsTrigger.firstChild?.remove?.();
    notificationsTrigger.append(createNotificationIcon(document, 'bell'));
    const settingsBtn = iconButton('⚙', t('panel.settingsTooltip'), configurePreferences, {
      className: 'zapia-manager-settings-trigger',
      focusKey: 'panel:settings',
    });
    const minimizeBtn = iconButton('-', t('panel.minimize'), togglePanelMinimized, {
      className: 'zapia-manager-minimize-trigger',
      focusKey: 'panel:minimize',
    });
    headingActions.append(notificationsTrigger, settingsBtn, minimizeBtn);
    heading.append(headingCopy, headingActions);

    const staleNotice = document.createElement('div');
    staleNotice.className = 'zapia-manager-stale-notice';
    const staleMessage = document.createElement('span');
    const staleCleanBtn = textButton(
      t('panel.cleanUp'),
      t('panel.cleanUpTooltip'),
      purgeStaleThreads,
      { focusKey: 'stale:cleanup' },
    );
    staleNotice.append(staleMessage, staleCleanBtn);

    const filters = document.createElement('div');
    filters.className = 'zapia-manager-filters';
    const searchInput = document.createElement('input');
    searchInput.className = 'zapia-manager-search-input';
    searchInput.dataset.zapiaManagerControl = 'true';
    searchInput.dataset.focusKey = 'filter:search-input';
    searchInput.type = 'search';
    searchInput.placeholder = t('panel.searchPlaceholder');
    searchInput.setAttribute('aria-label', t('panel.searchLabel'));
    searchInput.addEventListener('input', () => setCatalogueSearchQuery(searchInput.value));
    searchInput.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      clearCatalogueSearch();
    });

    const unprefixed = textButton(
      t('panel.filterUnprefixedLabel'),
      t('panel.filterUnprefixed'),
      () => setViewOption('onlyUnprefixed', !preferences.view.onlyUnprefixed),
      {
        className: 'zapia-manager-filter zapia-manager-unprefixed-filter',
        focusKey: 'filter:unprefixed',
        pressed: preferences.view.onlyUnprefixed,
      },
    );

    const filterButtons = new Map();
    const filterChipList = [unprefixed];
    for (const [key, label, hint, isIcon] of [
      ['numbered', '[nº]', t('panel.filterNumbered'), false],
      ['prefix-0', preferences.prefixes[0], t('panel.filterPrefixFirst'), true],
      ['prefix-1', preferences.prefixes[1], t('panel.filterPrefixSecond'), true],
      ['unread', '●', t('panel.filterUnread'), true],
    ]) {
      const chipOptions = {
        className: key === 'unread' ? 'zapia-manager-filter zapia-manager-unread-filter' : 'zapia-manager-filter',
        focusKey: `filter:${key}`,
        pressed: activeFilters.has(key),
      };
      const chip = isIcon
        ? iconButton(label, hint, () => toggleFilter(key), chipOptions)
        : textButton(label, hint, () => toggleFilter(key), chipOptions);
      filterButtons.set(key, chip);
      filterChipList.push(chip);
    }

    const searchBtn = iconButton(
      '🔍',
      t('panel.searchLabel'),
      () => (catalogueSearchOpen ? clearCatalogueSearch() : openCatalogueSearch()),
      {
        className: 'zapia-manager-search',
        focusKey: 'filter:search-toggle',
      },
    );
    const refreshBtn = iconButton('↻', t('panel.refresh'), scanAllChats, {
      className: 'zapia-manager-refresh',
      focusKey: 'filter:refresh',
    });
    filters.append(...filterChipList, searchBtn, refreshBtn);

    const advanced = document.createElement('details');
    advanced.className = 'zapia-manager-view-options';
    advanced.open = panel.dataset.viewOptionsOpen === 'true';
    const advancedTitle = document.createElement('summary');
    advancedTitle.dataset.focusKey = 'view:summary';
    advanced.append(advancedTitle);
    advanced.addEventListener('toggle', () => { panel.dataset.viewOptionsOpen = String(advanced.open); });
    const viewOptionControls = new Map();
    for (const [key, label] of [
      ['prioritizeAgents', t('panel.prioritizeAgents', { emoji: preferences.prefixes[1] })],
      ['prioritizeIds', t('panel.prioritizeIds')],
      ['hideCompleted', t('panel.hideCompleted', { emoji: preferences.prefixes[0] })],
      ['pauseAnimations', t('panel.pauseAnimations')],
    ]) {
      const field = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.dataset.viewOption = key;
      input.dataset.focusKey = `view:${key}`;
      input.addEventListener('change', () => setViewOption(key, input.checked));
      const textNode = document.createTextNode(label);
      field.append(input, textNode);
      advanced.append(field);
      viewOptionControls.set(key, { input, textNode });
    }

    const list = document.createElement('ul');
    list.className = 'zapia-manager-chat-list';
    list.setAttribute('role', 'list');
    const empty = document.createElement('li');
    empty.className = 'zapia-manager-empty';

    const actions = document.createElement('div');
    actions.className = 'zapia-manager-panel-actions';
    const prefixOk = textButton(
      t('panel.batchPrefix', {
        emoji: preferences.prefixes[0],
        shortcut: shortcutLabel(preferences.shortcuts['prefix-check']),
      }),
      t('panel.batchPrefixFirstTooltip'),
      () => applyPrefixToSelectedChats(`${preferences.prefixes[0]} `),
      { focusKey: 'batch:prefix-0' },
    );
    const prefixYellow = textButton(
      t('panel.batchPrefix', {
        emoji: preferences.prefixes[1],
        shortcut: shortcutLabel(preferences.shortcuts['prefix-yellow']),
      }),
      t('panel.batchPrefixSecondTooltip'),
      () => applyPrefixToSelectedChats(`${preferences.prefixes[1]} `),
      { focusKey: 'batch:prefix-1' },
    );
    const removeBtn = textButton(
      t('panel.batchDelete', { shortcut: shortcutLabel(preferences.shortcuts.delete) }),
      t('panel.batchDeleteTooltip'),
      deleteSelectedChats,
      { focusKey: 'batch:delete' },
    );
    const clearBtn = textButton(t('panel.clearSelection'), t('panel.clearSelectionTooltip'), () => {
      selectedChatIds.clear();
      selectionAnchorId = null;
      deletionQueue = [];
      renderManagerPanel();
    }, { focusKey: 'batch:clear' });
    const copyContextBtn = textButton(
      t('panel.copyContext'),
      t('panel.copyContextTooltip'),
      copySelectedChatsContext,
      {
        className: 'zapia-manager-copy-context',
        focusKey: 'batch:copy-context',
      },
    );
    actions.append(copyContextBtn, prefixOk, prefixYellow, removeBtn, clearBtn);

    panel.append(heading, filters, advanced, list);
    document.body.append(panel);

    const shell = {
      panel,
      heading,
      title,
      summary,
      notificationsTrigger,
      notificationsBadge: null,
      lastNotificationKey: null,
      settingsBtn,
      minimizeBtn,
      staleNotice,
      staleMessage,
      staleCleanBtn,
      filters,
      searchInput,
      unprefixedBtn: unprefixed,
      filterButtons,
      filterChipList,
      searchBtn,
      refreshBtn,
      advanced,
      advancedTitle,
      viewOptionControls,
      list,
      emptyEl: empty,
      actions,
      copyContextBtn,
      prefixOk,
      prefixYellow,
      removeBtn,
      clearBtn,
      rowsById: new Map(),
      renderedChats: [],
      savedScrollTop: restoredState?.listScroll ?? 0,
      initialScrollPending: Boolean(restoredState?.listScroll),
      lastLocale: locale,
      lastMinimized: null,
      lastSummaryText: null,
      lastBusy: null,
      lastStaleKey: null,
      lastSearchOpen: false,
      lastFiltersKey: null,
      lastViewOptionsKey: null,
      lastListKey: null,
      lastActiveCatalogueId: undefined,
      lastSelectedIds: new Set(),
      lastActionsVisible: false,
      lastActionsPrefsKey: null,
      lastCopyProgressKey: null,
    };

    list.addEventListener('scroll', () => closeRowMenu({ restoreFocus: false }), { passive: true });
    list.addEventListener('mousedown', (event) => {
      if (event.shiftKey && closestWithClass(event.target, 'zapia-manager-chat-option')) {
        event.preventDefault();
      }
    });
    list.addEventListener('keydown', (event) => {
      const menuBtn = closestWithClass(event.target, 'zapia-manager-chat-menu');
      if (!menuBtn || menuBtn.disabled) return;
      const option = closestWithClass(menuBtn, 'zapia-manager-chat-option');
      const chatId = option?.dataset?.chatId;
      if (!chatId) return;
      const record = shell.rowsById.get(chatId);
      const chat = record?.chat ?? knownChats.find((candidate) => candidate.id === chatId);
      if (!chat) return;
      rowMenuController.handleTriggerKeydown(event, (initialFocus) => {
        try {
          openRowMenu(menuBtn, chat, { initialFocus });
        } catch (error) {
          reportActionError(error, 'Open row menu failed');
        }
      });
    });
    list.addEventListener('click', (event) => {
      const target = event.target;
      const option = closestWithClass(target, 'zapia-manager-chat-option');
      if (!option) return;
      const chatId = option.dataset?.chatId;
      if (!chatId) return;

      const selectRange = (checked) => {
        const ids = chatRangeIds(shell.renderedChats, selectionAnchorId, chatId);
        if (!ids) return false;
        for (const id of ids) {
          if (checked) selectedChatIds.add(id);
          else selectedChatIds.delete(id);
        }
        return true;
      };

      if (target?.tagName === 'INPUT' && target.type === 'checkbox') {
        if (target.disabled) return;
        const checked = Boolean(target.checked);
        if (!(event.shiftKey && selectRange(checked))) {
          if (checked) selectedChatIds.add(chatId);
          else selectedChatIds.delete(chatId);
          selectionAnchorId = chatId;
        }
        renderManagerPanel();
        return;
      }

      const openBtn = closestWithClass(target, 'zapia-manager-chat-title');
      if (openBtn) {
        if (openBtn.disabled) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.shiftKey) {
          if (!selectRange(true)) {
            selectedChatIds.add(chatId);
            selectionAnchorId = chatId;
          }
          renderManagerPanel();
          return;
        }
        void Promise.resolve(openCatalogueChat(chatId)).catch((error) => reportActionError(error, 'Open chat failed'));
        return;
      }

      const menuBtn = closestWithClass(target, 'zapia-manager-chat-menu');
      if (menuBtn) {
        if (menuBtn.disabled) return;
        event.preventDefault();
        event.stopPropagation();
        const record = shell.rowsById.get(chatId);
        const chat = record?.chat ?? knownChats.find((candidate) => candidate.id === chatId);
        if (chat) {
          try {
            openRowMenu(menuBtn, chat, { initialFocus: 'first' });
          } catch (error) {
            reportActionError(error, 'Open row menu failed');
          }
        }
      }
    });

    panelShell = shell;
    return shell;
  }

  function formatSummaryText(shownCount) {
    if (batchProgress) return `${batchProgress}…`;
    if (chatScanRunning) return t('panel.loading');
    if (selectedChatIds.size) {
      return selectedChatIds.size === 1
        ? t('panel.selectedOne')
        : t('panel.selected', { count: selectedChatIds.size });
    }
    if (activeFilters.size || preferences.view.onlyUnprefixed || catalogueSearchQuery) {
      return t('panel.filteredCount', { shown: shownCount, total: knownChats.length });
    }
    return String(knownChats.length);
  }

  function updateBatchProgress() {
    if (!panelShell) {
      renderManagerPanel();
      return;
    }
    const summaryText = formatSummaryText(panelShell.renderedChats.length);
    if (panelShell.lastSummaryText !== summaryText) {
      panelShell.summary.textContent = summaryText;
      panelShell.lastSummaryText = summaryText;
    }
  }

  function updateCopyProgress() {
    if (!panelShell) {
      renderManagerPanel();
      return;
    }
    const copyProgressKey = `${copyProgress ?? ''}|${activeLocale()}`;
    if (panelShell.lastCopyProgressKey !== copyProgressKey) {
      panelShell.copyContextBtn.textContent = copyProgress
        ? t('panel.copyingContext', { progress: copyProgress })
        : t('panel.copyContext');
      panelShell.copyContextBtn.disabled = Boolean(copyProgress);
      panelShell.lastCopyProgressKey = copyProgressKey;
    }
  }

  function renderManagerPanel(precomputedChats = null, options = {}) {
    let skipLayoutSync = Boolean(options?.skipLayoutSync);
    let requestedFocusKey = options?.focusKey ?? null;
    if (precomputedChats && !Array.isArray(precomputedChats) && typeof precomputedChats === 'object') {
      skipLayoutSync = Boolean(precomputedChats.skipLayoutSync);
      requestedFocusKey = precomputedChats.focusKey ?? null;
      precomputedChats = precomputedChats.chats ?? null;
    }
    const hadShell = Boolean(panelShell && panelShell.panel.isConnected !== false && panelShell.panel.parentNode);
    const shell = ensureManagerPanelShell();
    const { panel } = shell;

    const previousActive = typeof document !== 'undefined' ? document.activeElement : null;
    const activeInPanel = Boolean(
      hadShell
      && previousActive
      && previousActive !== document.body
      && previousActive !== document.documentElement
      && panel.contains(previousActive),
    );
    const capturedFocus = activeInPanel ? captureFocusSnapshot(panel, previousActive) : null;

    const locale = activeLocale();
    const localeChanged = shell.lastLocale !== locale;
    const minimized = preferences.panel.minimized;
    if (minimized) notificationCenter.closeDrawer();
    const minimizedChanged = shell.lastMinimized !== minimized;
    if (!skipLayoutSync && (!hadShell || minimizedChanged)) {
      syncNativeSidebarLayout();
    }
    const busy = chatScanRunning || chatActionDepth > 0;
    const chats = precomputedChats ?? filteredChats();

    try {
      panel.classList.toggle('is-minimized', minimized);
      panel.classList.toggle('is-animations-paused', preferences.view.pauseAnimations);

      if (localeChanged) {
        shell.title.textContent = t('panel.title');
        const settingsTooltip = t('panel.settingsTooltip');
        shell.settingsBtn.title = settingsTooltip;
        shell.settingsBtn.setAttribute('aria-label', settingsTooltip);
        shell.staleCleanBtn.textContent = t('panel.cleanUp');
        shell.staleCleanBtn.title = t('panel.cleanUpTooltip');
        shell.searchInput.placeholder = t('panel.searchPlaceholder');
        shell.searchInput.setAttribute('aria-label', t('panel.searchLabel'));
        shell.unprefixedBtn.textContent = t('panel.filterUnprefixedLabel');
        shell.unprefixedBtn.title = t('panel.filterUnprefixed');
        const filterHints = {
          numbered: t('panel.filterNumbered'),
          'prefix-0': t('panel.filterPrefixFirst'),
          'prefix-1': t('panel.filterPrefixSecond'),
          unread: t('panel.filterUnread'),
        };
        for (const [key, chip] of shell.filterButtons) {
          chip.title = filterHints[key];
          if (key !== 'numbered') chip.setAttribute('aria-label', filterHints[key]);
        }
        const refreshLabel = t('panel.refresh');
        shell.refreshBtn.title = refreshLabel;
        shell.refreshBtn.setAttribute('aria-label', refreshLabel);
        shell.lastLocale = locale;
      }

      const notificationState = notificationCenter.getState();
      const notificationKey = `${locale}|${notificationState.drawerOpen}|${notificationState.historyCount}|${notificationState.historyVersion}`;
      if (shell.lastNotificationKey !== notificationKey) {
        const triggerLabel = notificationState.historyCount
          ? t('panel.notificationsCount', { count: notificationState.historyCount })
          : t('panel.notifications');
        shell.notificationsTrigger.title = triggerLabel;
        shell.notificationsTrigger.setAttribute('aria-label', triggerLabel);
        shell.notificationsTrigger.setAttribute('aria-expanded', String(notificationState.drawerOpen));
        shell.notificationsTrigger.classList.toggle('is-open', notificationState.drawerOpen);
        if (notificationState.historyCount > 0) {
          if (!shell.notificationsBadge) {
            const badge = document.createElement('span');
            badge.className = 'zapia-manager-notifications-badge';
            shell.notificationsTrigger.append(badge);
            shell.notificationsBadge = badge;
          }
          shell.notificationsBadge.textContent = String(notificationState.historyCount);
        } else if (shell.notificationsBadge) {
          shell.notificationsBadge.remove();
          shell.notificationsBadge = null;
        }
        shell.lastNotificationKey = notificationKey;
      }

      const summaryText = formatSummaryText(chats.length);
      if (shell.lastSummaryText !== summaryText) {
        shell.summary.textContent = summaryText;
        shell.lastSummaryText = summaryText;
      }

      if (shell.lastBusy !== busy) {
        shell.settingsBtn.disabled = busy;
      }

      if (shell.lastMinimized !== minimized || localeChanged) {
        setButtonGlyph(shell.minimizeBtn, minimized ? '+' : '-');
        const minimizeHint = minimized ? t('panel.expand') : t('panel.minimize');
        shell.minimizeBtn.title = minimizeHint;
        shell.minimizeBtn.setAttribute('aria-label', minimizeHint);
        if (shell.lastMinimized !== minimized) {
          if (minimized) {
            if (shell.list.parentNode === panel) shell.savedScrollTop = shell.list.scrollTop;
            for (const section of [shell.staleNotice, shell.filters, shell.advanced, shell.list, shell.actions]) {
              if (section.parentNode === panel) section.remove();
            }
          } else {
            if (shell.filters.parentNode !== panel) panel.append(shell.filters);
            if (shell.advanced.parentNode !== panel) panel.append(shell.advanced);
            if (shell.list.parentNode !== panel) {
              panel.append(shell.list);
              shell.list.scrollTop = shell.savedScrollTop;
            }
          }
          shell.lastMinimized = minimized;
        }
      }

      if (minimized) {
        shell.lastBusy = busy;
        return;
      }

      // Stale notice section
      const staleCount = staleThreadIds.length;
      const staleKey = `${staleCount}|${locale}`;
      if (staleCount > 0) {
        if (shell.staleNotice.parentNode !== panel) {
          panel.insertBefore(shell.staleNotice, shell.filters);
        }
        if (shell.lastStaleKey !== staleKey) {
          shell.staleMessage.textContent = staleCount === 1
            ? t('panel.staleOne')
            : t('panel.staleMany', { count: staleCount });
          shell.lastStaleKey = staleKey;
        }
        if (shell.staleCleanBtn.disabled !== busy) {
          shell.staleCleanBtn.disabled = busy;
        }
      } else if (shell.staleNotice.parentNode === panel) {
        shell.staleNotice.remove();
        shell.lastStaleKey = `0|${locale}`;
      }

      // Filters / Search bar section
      if (shell.lastSearchOpen !== catalogueSearchOpen || localeChanged) {
        if (catalogueSearchOpen) {
          for (const chip of shell.filterChipList) {
            if (chip.parentNode === shell.filters) chip.remove();
          }
          if (shell.searchInput.parentNode !== shell.filters) {
            shell.filters.insertBefore(shell.searchInput, shell.searchBtn);
          }
          setButtonGlyph(shell.searchBtn, '×');
          const clearLabel = t('panel.searchClear');
          shell.searchBtn.title = clearLabel;
          shell.searchBtn.setAttribute('aria-label', clearLabel);
          shell.searchBtn.classList.add('is-clear');
        } else {
          if (shell.searchInput.parentNode === shell.filters) shell.searchInput.remove();
          for (const chip of shell.filterChipList) {
            if (chip.parentNode !== shell.filters) {
              shell.filters.insertBefore(chip, shell.searchBtn);
            }
          }
          setButtonGlyph(shell.searchBtn, '🔍');
          const searchLabel = t('panel.searchLabel');
          shell.searchBtn.title = searchLabel;
          shell.searchBtn.setAttribute('aria-label', searchLabel);
          shell.searchBtn.classList.remove('is-clear');
        }
        shell.lastSearchOpen = catalogueSearchOpen;
      }

      if (catalogueSearchOpen) {
        if (shell.searchInput.value !== catalogueSearchQuery) {
          shell.searchInput.value = catalogueSearchQuery;
        }
        if (shell.searchInput.disabled !== busy) {
          shell.searchInput.disabled = busy;
        }
      } else {
        const filtersKey = `${preferencesVersion}|${filtersVersion}`;
        if (shell.lastFiltersKey !== filtersKey) {
          shell.unprefixedBtn.classList.toggle('is-active', preferences.view.onlyUnprefixed);
          shell.unprefixedBtn.setAttribute('aria-pressed', String(preferences.view.onlyUnprefixed));
          setButtonGlyph(shell.filterButtons.get('prefix-0'), preferences.prefixes[0]);
          setButtonGlyph(shell.filterButtons.get('prefix-1'), preferences.prefixes[1]);
          for (const [key, chip] of shell.filterButtons) {
            const active = activeFilters.has(key);
            chip.classList.toggle('is-active', active);
            chip.setAttribute('aria-pressed', String(active));
          }
          shell.lastFiltersKey = filtersKey;
        }
      }

      if (shell.lastBusy !== busy) {
        shell.searchBtn.disabled = busy;
        shell.refreshBtn.disabled = busy;
      }

      // View options <details> section
      const viewOptionsKey = `${preferencesVersion}|${busy}|${locale}`;
      if (shell.lastViewOptionsKey !== viewOptionsKey) {
        const hasActiveViewOption = Object.entries(preferences.view)
          .some(([key, value]) => key !== 'onlyUnprefixed' && value);
        shell.advancedTitle.textContent = hasActiveViewOption
          ? t('panel.filtersAndPrioritiesActive')
          : t('panel.filtersAndPriorities');
        const viewLabels = {
          prioritizeAgents: t('panel.prioritizeAgents', { emoji: preferences.prefixes[1] }),
          prioritizeIds: t('panel.prioritizeIds'),
          hideCompleted: t('panel.hideCompleted', { emoji: preferences.prefixes[0] }),
          pauseAnimations: t('panel.pauseAnimations'),
        };
        for (const [key, control] of shell.viewOptionControls) {
          control.input.checked = preferences.view[key];
          control.input.disabled = (key !== 'pauseAnimations' && busy)
            || (preferences.view.onlyUnprefixed && key.startsWith('prioritize'));
          if (control.textNode.nodeValue !== viewLabels[key]) {
            control.textNode.nodeValue = viewLabels[key];
          }
        }
        shell.lastViewOptionsKey = viewOptionsKey;
      }

      // Chat list section
      const listKey = `${filteredChatsCacheKey()}|${chatScanRunning}|${locale}`;
      if (shell.lastListKey !== listKey) {
        reconcileChatListRows(shell, chats, busy);
        shell.renderedChats = chats;
        shell.lastListKey = listKey;
        shell.lastActiveCatalogueId = activeCatalogueId;
        shell.lastSelectedIds = new Set(selectedChatIds);
        if (shell.initialScrollPending) {
          shell.list.scrollTop = shell.savedScrollTop;
          shell.initialScrollPending = false;
        }
      } else {
        if (shell.lastBusy !== busy) {
          for (const record of shell.rowsById.values()) {
            if (record.busy !== busy) {
              record.busy = busy;
              record.select.disabled = busy;
              record.open.disabled = busy;
              record.menu.disabled = busy;
            }
          }
        }
        if (shell.lastActiveCatalogueId !== activeCatalogueId) {
          const prevRecord = shell.lastActiveCatalogueId ? shell.rowsById.get(shell.lastActiveCatalogueId) : null;
          if (prevRecord) {
            prevRecord.current = false;
            prevRecord.el.classList.remove('is-current');
            prevRecord.open.removeAttribute('aria-current');
          }
          const nextRecord = activeCatalogueId ? shell.rowsById.get(activeCatalogueId) : null;
          if (nextRecord) {
            nextRecord.current = true;
            nextRecord.el.classList.add('is-current');
            nextRecord.open.setAttribute('aria-current', 'page');
          }
          shell.lastActiveCatalogueId = activeCatalogueId;
        }
        let selectionChanged = false;
        for (const id of shell.lastSelectedIds) {
          if (!selectedChatIds.has(id)) {
            selectionChanged = true;
            const record = shell.rowsById.get(id);
            if (record && record.selected) {
              record.selected = false;
              record.select.checked = false;
            }
          }
        }
        for (const id of selectedChatIds) {
          if (!shell.lastSelectedIds.has(id)) {
            selectionChanged = true;
            const record = shell.rowsById.get(id);
            if (record && !record.selected) {
              record.selected = true;
              record.select.checked = true;
            }
          }
        }
        if (selectionChanged) {
          shell.lastSelectedIds = new Set(selectedChatIds);
        }
      }

      // Bottom actions section
      const actionsVisible = selectedChatIds.size > 0;
      if (actionsVisible) {
        if (shell.actions.parentNode !== panel) {
          panel.append(shell.actions);
        }
        const actionsPrefsKey = `${preferencesVersion}|${locale}`;
        if (shell.lastActionsPrefsKey !== actionsPrefsKey) {
          shell.prefixOk.textContent = t('panel.batchPrefix', {
            emoji: preferences.prefixes[0],
            shortcut: shortcutLabel(preferences.shortcuts['prefix-check']),
          });
          shell.prefixOk.title = t('panel.batchPrefixFirstTooltip');
          shell.prefixYellow.textContent = t('panel.batchPrefix', {
            emoji: preferences.prefixes[1],
            shortcut: shortcutLabel(preferences.shortcuts['prefix-yellow']),
          });
          shell.prefixYellow.title = t('panel.batchPrefixSecondTooltip');
          shell.removeBtn.textContent = t('panel.batchDelete', {
            shortcut: shortcutLabel(preferences.shortcuts.delete),
          });
          shell.removeBtn.title = t('panel.batchDeleteTooltip');
          shell.clearBtn.textContent = t('panel.clearSelection');
          shell.clearBtn.title = t('panel.clearSelectionTooltip');
          shell.copyContextBtn.title = t('panel.copyContextTooltip');
          shell.lastActionsPrefsKey = actionsPrefsKey;
        }
        if (shell.lastBusy !== busy || !shell.lastActionsVisible) {
          for (const action of [shell.prefixOk, shell.prefixYellow, shell.removeBtn, shell.clearBtn]) {
            action.disabled = busy;
          }
          shell.removeBtn.disabled = busy || !selectedChatIds.size;
        }
        const copyProgressKey = `${copyProgress ?? ''}|${locale}`;
        if (shell.lastCopyProgressKey !== copyProgressKey) {
          shell.copyContextBtn.textContent = copyProgress
            ? t('panel.copyingContext', { progress: copyProgress })
            : t('panel.copyContext');
          shell.copyContextBtn.disabled = Boolean(copyProgress);
          shell.lastCopyProgressKey = copyProgressKey;
        }
      } else if (shell.actions.parentNode === panel) {
        shell.actions.remove();
      }
      shell.lastActionsVisible = actionsVisible;
      shell.lastBusy = busy;
    } finally {
      if (requestedFocusKey) {
        restoreFocusSnapshot(
          panel,
          {
            key: requestedFocusKey,
            rowRole: parseRowFocusKey(requestedFocusKey)?.role ?? null,
            rowIndex: capturedFocus?.rowIndex ?? -1,
            selectionStart: null,
            selectionEnd: null,
            selectionDirection: null,
          },
          { minimized },
        );
      } else if (capturedFocus) {
        const focusLost = !previousActive
          || !panel.contains(previousActive)
          || Boolean(previousActive.disabled)
          || (minimized && capturedFocus.key !== 'panel:minimize');
        if (focusLost) {
          restoreFocusSnapshot(panel, capturedFocus, { minimized });
        }
      }
    }
  }

  function removeManagerPanel() {
    panelShell?.panel.remove();
    panelShell = null;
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
  function readNativeSidebarLayoutPlan({
    viewport = getChatViewport(),
    navAtHome = undefined,
    radarOpen = isRadarOverlayOpen(),
    renameMenuActionRect = undefined,
    buttonNodes = null,
    requirePanel = false,
  } = {}) {
    if (requirePanel && !(panelShell?.panel ?? document.querySelector('[data-zapia-manager-panel]'))) {
      return null;
    }
    const atHome = navAtHome !== undefined ? navAtHome : nativeNavigationAtHome(viewport);
    const nextSidebarTopOffset = atHome && viewport ? viewport.top - viewport.navRect.top : sidebarTopOffset;
    const bounds = viewport
      ? sidebarPlacement(
        viewport.navRect,
        viewport.nav ? nextSidebarTopOffset : viewport.top - viewport.navRect.top,
        viewport.bottom,
        innerWidth,
        innerHeight,
      )
      : null;
    const focused = document.activeElement;
    const nativeEntry = focused instanceof Element
      && !focused.closest('[data-zapia-manager-control]')
      && isEditableTarget(focused)
      && Boolean(viewport)
      && focused.getBoundingClientRect().left < viewport.navRect.right;
    let actionRect = renameMenuActionRect;
    if (actionRect === undefined) {
      const action = visibleMenuAction(MENU_RENAME_ACTION, buttonNodes);
      actionRect = action ? action.getBoundingClientRect() : null;
    }
    const menuOverlaps = Boolean(bounds && actionRect && rectanglesOverlap(bounds, actionRect));
    const hidden = !bounds || radarOpen || nativeEntry || menuOverlaps;
    const shouldScrollHome = Boolean(
      viewport?.nav && !preferences.panel.minimized && !atHome && !nativeEntry && !radarOpen
      && !sidebarHomePending && !chatScanRunning && !chatActionDepth,
    );
    return {
      atHome,
      nextSidebarTopOffset,
      bounds,
      hidden,
      shouldScrollHome,
    };
  }

  function applyNativeSidebarLayoutPlan(plan) {
    if (!plan) return;
    const panel = document.querySelector('[data-zapia-manager-panel]');
    if (!panel) return;
    if (plan.atHome) {
      sidebarTopOffset = plan.nextSidebarTopOffset;
    }
    if (activeCatalogueUrl !== location.href) {
      activeCatalogueUrl = location.href;
      if (!chatActionDepth) activeCatalogueId = null;
    }
    panel.classList.toggle('is-sidebar-hidden', plan.hidden);
    if (plan.bounds) {
      for (const [name, value] of Object.entries({
        left: `${plan.bounds.left}px`, top: `${plan.bounds.top}px`,
        width: `${plan.bounds.width}px`, height: `${plan.bounds.height}px`,
      })) {
        if (panel.style[name] !== value) panel.style[name] = value;
      }
    }
    if (plan.shouldScrollHome) {
      sidebarHomePending = true;
      void scrollSidebarToTop().catch((error) => reportActionError(error, 'Scroll sidebar to top failed')).finally(() => {
        sidebarHomePending = false;
        if (!lifetime.signal.aborted) syncNativeSidebarLayout();
      });
    }
  }

  function syncNativeSidebarLayout() {
    const plan = readNativeSidebarLayoutPlan({ requirePanel: true });
    applyNativeSidebarLayoutPlan(plan);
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

  function readMountControlsPlan({
    viewport = getChatViewport(),
    focusedTextEntry = hasFocusedTextEntry(),
    radarOpen = isRadarOverlayOpen(),
    sidebarLayoutPlan = null,
  } = {}) {
    const previousScroll = document.querySelector('[data-zapia-manager-panel] .zapia-manager-chat-list')?.scrollTop ?? null;
    const layoutPlan = sidebarLayoutPlan ?? readNativeSidebarLayoutPlan({ viewport, radarOpen });
    if (focusedTextEntry || radarOpen) {
      return {
        blocked: true,
        viewport,
        layoutPlan,
        previousScroll,
      };
    }

    const hasAccessibilityPlaceholder = Boolean(
      document.querySelector('flt-semantics-placeholder[aria-label="Enable accessibility"]'),
    );
    const rowRects = new Map();
    const rows = discoverChatRows(viewport, true, rowRects);
    const hoverActionOpen = hasChatHoverAction(viewport);
    captureNativeSections(viewport);
    const groupOrigins = new Map();
    const rowRecords = !chatScanRunning && !hoverActionOpen
      ? rows.map((row) => nativeChatRecord(row, rowRects, groupOrigins))
      : null;

    return {
      blocked: false,
      viewport,
      layoutPlan,
      previousScroll,
      hasAccessibilityPlaceholder,
      rows,
      hoverActionOpen,
      rowRecords,
    };
  }

  function applyMountControlsPlan(plan, { forceRender = false } = {}) {
    if (!plan || lifetime.signal.aborted) return;
    const {
      blocked,
      viewport,
      layoutPlan,
      previousScroll,
      hasAccessibilityPlaceholder,
      rows,
      hoverActionOpen,
      rowRecords,
    } = plan;

    if (apiSession && !chatScanStarted && !chatScanRunning && chatActionDepth === 0 && !viewport?.nav) {
      chatScanStarted = true;
      void scanAllChats().catch((error) => reportActionError(error, 'Initial chat scan failed'));
    }

    if (blocked) {
      if (forceRender) {
        renderManagerPanel({ skipLayoutSync: true, previousScroll });
      }
      applyNativeSidebarLayoutPlan(layoutPlan);
      return;
    }

    if (hasAccessibilityPlaceholder) {
      enableFlutterSemantics();
    }

    if (!shouldShowChatManager(rows) && !knownChats.length) {
      if (!hoverActionOpen) {
        removeManagerPanel();
      } else {
        applyNativeSidebarLayoutPlan(layoutPlan);
      }
      return;
    }

    if (hoverActionOpen) {
      if (knownChats.length) {
        renderManagerPanel({ skipLayoutSync: true, previousScroll });
      }
      applyNativeSidebarLayoutPlan(layoutPlan);
      return;
    }

    if (!chatScanRunning && rowRecords) {
      const merged = mergeChatList(
        knownChats,
        rowRecords.filter(isOnServer),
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

    renderManagerPanel({ skipLayoutSync: true, previousScroll });
    applyNativeSidebarLayoutPlan(layoutPlan);
  }

  function mountControls() {
    if (lifetime.signal.aborted) return;
    applyMountControlsPlan(readMountControlsPlan());
  }

  function scheduleMount() {
    if (observerScheduled) return;

    observerScheduled = true;

    queueMicrotask(() => {
      observerScheduled = false;
      mountControls();
    });
  }

  function installStyles(doc = document) {
    const style = doc.createElement('style');
    style.dataset.zapiaManagerStyle = 'true';
    style.textContent = SIDEBAR_STYLES;
    doc.head.append(style);
    return style;
  }

  const THREAD_CACHE_DB = 'basechatsbox';
  const THREAD_CACHE_STORE = 'box';
  const STALE_BACKUP_KEY = 'zapia_manager_stale_thread_backup_v1';
  const threadPages = new Map();
  let unreadByThreadId = new Map();
  let unreadVersion = 0;
  let titleIndexCache = null;
  let staleThreadIds = [];
  let staleCheckScheduled = false;
  let routeThreadId = null;
  const REPLY_STATUS_DB = 'threadreplystatusbox';
  let pendingThreadIds = new Set();
  let pendingTitleKeys = new Set();
  let pendingVersion = 0;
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

  function syncOpenThreadRead({ deferRender = false } = {}) {
    const id = new URL(location.href).searchParams.get('pulsusNumber');
    if (!id || id === routeThreadId) return false;
    routeThreadId = id;
    if ((unreadByThreadId.get(id) ?? 0) > 0) {
      unreadByThreadId = mergeUnreadCounts(unreadByThreadId, [], { openId: id });
      unreadVersion += 1;
      if (!deferRender) renderManagerPanel();
      return true;
    }
    return false;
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
    unreadVersion += 1;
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

  let untitledRefreshPending = false;

  function reconcileCatalogue({ allowDuringScan = false } = {}) {
    if ((!allowDuringScan && chatScanRunning) || chatActionDepth > 0) return;
    const key = `${chatListVersion}:${threadsVersion}`;
    if (key === reconciledKey && !untitledRefreshPending) return;
    const server = threadListFromPages([...threadPages.values()]);
    const keys = server ? serverLabelKeys() : null;
    // Zapia delivers the generated title without refetching the list, so ask for it ourselves
    // while a new chat is untitled (every 4 s, at most 40 times).
    if (server && !keys) {
      untitledRefreshPending = true;
      if (apiSession && untitledRefreshes < 40 && Date.now() - lastUntitledRefresh >= 4000) {
        untitledRefreshes += 1;
        lastUntitledRefresh = Date.now();
        void fetchThreadChain().catch(() => {});
      }
      if (key === reconciledKey) return;
      chainAttempts = 0;
      reconciledKey = key;
      return;
    }
    untitledRefreshPending = false;
    untitledRefreshes = 0;
    if (key === reconciledKey || !server) return;
    chainAttempts = 0;
    reconciledKey = key;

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
    pendingVersion += 1;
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
    const managed = createManagedDialog({
      title: t('contextDialog.title'),
      className: 'zapia-manager-context-dialog',
    });
    const { dialog, heading, feedback, idPrefix } = managed;

    const textareaId = `${idPrefix}-context-text`;
    const label = document.createElement('label');
    label.className = 'zapia-manager-context-label';
    label.htmlFor = textareaId;
    label.textContent = t('contextDialog.transcriptLabel');

    const area = document.createElement('textarea');
    area.id = textareaId;
    area.className = 'zapia-manager-context-text';
    applyUserContentLang(area);
    area.readOnly = true;
    area.value = text;

    const actions = document.createElement('div');
    actions.className = 'zapia-manager-settings-actions';
    const copy = textButton(t('contextDialog.copy'), t('contextDialog.copyTooltip'), async () => {
      try {
        await navigator.clipboard.writeText(text);
        managed.announce(t('contextDialog.copiedToast'), 'info');
      } catch (error) {
        console.error('[Zapia Manager] Failed to copy context:', error);
        managed.announce(t('contextDialog.copyFailed'), 'error');
      }
    });
    const close = textButton(t('contextDialog.close'), t('contextDialog.closeTooltip'), () => managed.close());
    actions.append(close, copy);
    dialog.append(heading, label, area, feedback, actions);
    managed.open();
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
        updateCopyProgress();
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
      updateCopyProgress();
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

  function cancelSyncLoopTimer() {
    if (syncLoopTimer !== null) {
      window.clearTimeout(syncLoopTimer);
      ownedTimeouts.delete(syncLoopTimer);
      syncLoopTimer = null;
    }
  }

  function installVisibilitySync() {
    document.addEventListener('visibilitychange', () => {
      if (lifetime.signal.aborted) return;
      if (document.hidden) {
        cancelSyncLoopTimer();
        cancelBrowserTabTitleTimer();
        return;
      }
      reconcileCatalogue();
      void refreshPendingReplies();
      syncLoop();
    }, { signal: lifetime.signal });
  }

  function boot() {
    if (!location.pathname.startsWith('/chat')) return;
    console.info('[Zapia Manager] started', { version: SCRIPT_VERSION, path: location.pathname });

    enableFlutterSemantics();
    releaseFlutterTapOverlay();
    installStyles();
    notificationCenter.mount();
    installChatInfoTitleCopy();
    if (isChatInfoPath(location.pathname)) {
      every(() => {
        if (!document.hidden) syncChatInfoTitleCopyButton();
      }, 500);
      return;
    }

    installKeyboardShortcuts();
    installMessageClickGuard();
    installSelectedChatTextCopy();
    installRadarProtection();
    installRadarKeyboardNavigation();
    installBrowserTabTitleSync();
    every(() => {
      if (!document.hidden) void refreshPendingReplies();
    }, 2000);
    every(() => {
      if (!document.hidden) reconcileCatalogue();
    }, 1000);
    if (!document.hidden) void refreshPendingReplies();
    if (knownChats.length) renderManagerPanel();
    installSidebarWheelGuard();
    installVisibilitySync();
    syncLoop();
  }

  function syncLoop() {
    cancelSyncLoopTimer();
    if (lifetime.signal.aborted || document.hidden) return;

    // Phase 1: DOM reads only (no style/class/DOM mutations)
    const openThreadReadChanged = syncOpenThreadRead({ deferRender: true });
    const allSemantics = [...document.querySelectorAll('flt-semantics')];
    const buttonNodes = allSemantics.filter((node) => node.getAttribute('role') === 'button');
    refreshRadarOverlayState(buttonNodes);
    const radarOpen = isRadarOverlayOpen();
    const focusedTextEntry = hasFocusedTextEntry();
    const viewport = getChatViewport(allSemantics);
    const navAtHome = nativeNavigationAtHome(viewport);
    const headerTitle = currentChatHeaderTitle(buttonNodes);
    const activeTabTitle = getActiveChatTitleForBrowserTab(headerTitle, buttonNodes);
    const renameMenuAction = visibleMenuAction(MENU_RENAME_ACTION, buttonNodes);
    const renameMenuActionRect = renameMenuAction ? renameMenuAction.getBoundingClientRect() : null;
    const tapOverlayPlan = readFlutterTapOverlayPlan(buttonNodes);
    const chatIdPlan = readChatIdButtonPlan({
      viewport,
      allSemantics,
      title: headerTitle,
      radarOpen,
      hasRenameMenu: Boolean(renameMenuAction),
      buttonNodes,
    });
    const sidebarLayoutPlan = readNativeSidebarLayoutPlan({
      viewport,
      navAtHome,
      radarOpen,
      renameMenuActionRect,
      buttonNodes,
    });
    const mountPlan = readMountControlsPlan({
      viewport,
      focusedTextEntry,
      radarOpen,
      sidebarLayoutPlan,
    });

    // Phase 2: DOM writes only (no geometry reads)
    if (Date.now() - lastBrowserTabTitleSyncAt >= BROWSER_TAB_TITLE_THROTTLE_MS) {
      applyBrowserTabTitle(activeTabTitle);
    }
    applyFlutterTapOverlayPlan(tapOverlayPlan);
    applyChatIdButtonPlan(chatIdPlan);
    applyMountControlsPlan(mountPlan, { forceRender: openThreadReadChanged });
    if (isChatInfoPath(location.pathname)) {
      syncChatInfoTitleCopyButton();
    } else if (chatInfoTitleCopyButton) {
      removeChatInfoTitleCopyButton();
    }

    if (!lifetime.signal.aborted && !document.hidden) {
      syncLoopTimer = later(syncLoop, 500);
    }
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
