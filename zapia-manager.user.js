// ==UserScript==
// @name         Zapia Manager
// @name:pt-BR   Zapia Manager
// @namespace    https://github.com/luascfl/userscripts
// @version      0.5.103
// @description  Enhance Zapia's sidebar with a searchable chat catalogue, filters, selection, native actions and configurable shortcuts.
// @description:pt-BR Melhora a barra lateral do Zapia com catálogo pesquisável de conversas, filtros, seleção, ações nativas e atalhos configuráveis.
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

  const SCRIPT_VERSION = '0.5.103';

  const DEFAULT_PREFERENCES = Object.freeze({
    locale: 'en',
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

  const PREFERENCES_STORAGE_KEY = 'zapia_manager_preferences_v1';
  let preferences = structuredClone(DEFAULT_PREFERENCES);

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
      'panel.filterUnprefixedLabel': 'Sem prefixo',
      'panel.filterUnprefixed': 'Mostrar apenas conversas sem prefixo mantendo as fixadas',
      'panel.filterNumbered': 'Mostrar conversas com [nº] numérico',
      'panel.filterPrefixFirst': 'Mostrar conversas com o primeiro emoji',
      'panel.filterPrefixSecond': 'Mostrar conversas com o segundo emoji',
      'panel.filterUnreadLabel': 'Não lidas',
      'panel.filterUnread': 'Mostrar apenas conversas com mensagens não lidas',
      'panel.progressCancel': 'Cancelar',
      'panel.progressCancelTooltip': 'Cancelar a operação atual',
      'panel.filtersAndPriorities': 'Filtros e prioridades',
      'panel.filtersAndPrioritiesActive': 'Filtros e prioridades • ativo',
      'panel.prioritizeAgents': 'Priorizar agentes e habilidades ({emoji})',
      'panel.prioritizeIds': 'Priorizar IDs pendentes',
      'panel.hideCompleted': 'Ocultar concluídos ({emoji})',
      'panel.pauseAnimations': 'Pausar animações',
      'panel.viewOptionsNote': 'A ordenação por prioridade fica pausada enquanto Sem prefixo está ativo.',
      'panel.selectAllVisible': 'Selecionar todas visíveis',
      'panel.removePrefix': 'Remover prefixo',
      'panel.removePrefixTooltip': 'Remover o prefixo de emoji gerenciado das conversas selecionadas',
      'drawer.hideCompleted': 'Ocultar conversas {emoji}',
      'panel.loadingChats': 'Carregando conversas…',
      'panel.noChats': 'Nenhuma conversa encontrada.',
      'panel.selectChat': 'Selecionar {title}',
      'panel.selectRangeTooltip': 'Shift+clique para selecionar um intervalo',
      'panel.moreActions': 'Mais ações para {title}',
      'panel.replying': 'Zapia está respondendo',
      'panel.unreadOne': '1 mensagem não lida',
      'panel.unreadMany': '{count} mensagens não lidas',
      'panel.batchPrefixFirstTooltip': 'Aplicar o primeiro prefixo às conversas selecionadas',
      'panel.batchPrefixSecondTooltip': 'Aplicar o segundo prefixo às conversas selecionadas',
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
      'menu.removePrefix': 'Remover prefixo',
      'menu.removePrefixTooltip': 'Remover o prefixo de emoji gerenciado desta conversa',
      'menu.hideChat': 'Ocultar conversa',
      'menu.hideChatTooltip': 'Ocultar esta conversa da barra lateral',
      'menu.hiddenChatToast': '"{title}" ocultada. Restaure em Configurações → Conversas ocultas.',
      'menu.delete': 'Excluir',
      'menu.deleteTooltip': 'Excluir conversa',
      'rowAction.renaming': 'Renomeando "{title}"…',
      'rowAction.prefixing': 'Prefixando "{title}"…',
      'rowAction.removingPrefix': 'Removendo prefixo de "{title}"…',
      'rowAction.deleting': 'Excluindo "{title}"…',
      'rowAction.opening': 'Abrindo "{title}"…',
      'rowAction.openingGeneric': 'Abrindo conversa…',
      'rowAction.working': 'Processando…',
      'list.pair': '{a} e {b}',
      'list.many': '{head} e {last}',
      'empty.noChatsYet': 'Nenhuma conversa encontrada ainda.',
      'empty.noChatsYetDetail': 'Atualize para verificar se há conversas no Zapia.',
      'empty.refreshChats': 'Atualizar conversas',
      'empty.causeSearch': 'busca "{query}"',
      'empty.causeHiddenOne': '1 conversa oculta',
      'empty.causeHiddenMany': '{count} conversas ocultas',
      'empty.allHiddenOne': 'Sua conversa conhecida está oculta.',
      'empty.allHiddenMany': 'Todas as {count} conversas conhecidas estão ocultas.',
      'empty.allHiddenDetail': 'Abra as Configurações para reexibir conversas no Zapia Manager.',
      'empty.openSettings': 'Abrir configurações',
      'empty.openSettingsTooltip': 'Abrir as configurações do Zapia Manager para gerenciar conversas ocultas',
      'empty.clearSearchTooltip': 'Limpar o texto de busca das conversas',
      'empty.resetFilters': 'Redefinir filtros',
      'empty.resetFiltersTooltip': 'Limpar filtros ativos, modo Sem prefixo e ocultação de concluídos',
      'empty.noMatchingTitle': 'Nenhuma conversa correspondente.',
      'empty.noMatchingDetailOne': '0 de 1 conversa conhecida corresponde a {causes}.',
      'empty.noMatchingDetailMany': '0 de {count} conversas conhecidas correspondem a {causes}.',
      'progress.scanningOne': 'Verificando conversas: 1 encontrada',
      'progress.scanningMany': 'Verificando conversas: {count} encontradas',
      'progress.stoppingScan': 'Parando verificação ({progress})…',
      'progress.copying': 'Copiando {index}/{total}, página {page}',
      'progress.stoppingCopy': 'Parando cópia ({progress})…',
      'notifications.regionLabel': 'Notificações',
      'notifications.drawerLabel': 'Histórico de notificações',
      'notifications.heading': 'Notificações',
      'notifications.history': 'Histórico de notificações',
      'notifications.historyCount': 'Histórico de notificações ({count})',
      'notifications.openHistory': 'Abrir histórico',
      'notifications.openHistoryTooltip': 'Abrir histórico de notificações',
      'notifications.overflowMore': '+{count} mais em Notificações',
      'notifications.dismiss': 'Dispensar',
      'notifications.dismissTooltip': 'Dispensar notificação',
      'notifications.dismissCopyTooltip': 'Dispensar aviso de cópia',
      'notifications.dismissAll': 'Dispensar todas',
      'notifications.dismissAllTooltip': 'Dispensar todas as notificações ativas',
      'notifications.clear': 'Limpar',
      'notifications.clearTooltip': 'Limpar histórico de notificações',
      'notifications.close': 'Fechar',
      'notifications.closeTooltip': 'Fechar notificações',
      'notifications.empty': 'Nenhuma notificação ainda.',
      'notifications.severityError': 'Erro',
      'notifications.severityWarning': 'Aviso',
      'notifications.severityInfo': 'Info',
      'notifications.timeJustNow': 'Agora mesmo',
      'notifications.timeMinutesAgo': 'há {count} min',
      'notifications.timeHoursAgo': 'há {count} h',
      'notifications.timeDaysAgo': 'há {count} d',
      'dialog.cancel': 'Cancelar',
      'dialog.confirm': 'Confirmar',
      'deleteConfirm.titleOne': 'Excluir conversa?',
      'deleteConfirm.titleMany': 'Excluir {count} conversas selecionadas?',
      'deleteConfirm.descOne': 'Isso remove permanentemente esta conversa do Zapia e não pode ser desfeito.',
      'deleteConfirm.descMany': 'Isso remove permanentemente estas conversas do Zapia e não pode ser desfeito.',
      'deleteConfirm.cancelTooltip': 'Cancelar exclusão',
      'deleteConfirm.deleteTooltip': 'Excluir permanentemente',
      'validation.emojiOneRequired': 'O primeiro emoji de prefixo é obrigatório.',
      'validation.emojiOneMaxLength': 'O primeiro emoji de prefixo deve ter no máximo 16 caracteres.',
      'validation.emojiTwoRequired': 'O segundo emoji de prefixo é obrigatório.',
      'validation.emojiTwoMaxLength': 'O segundo emoji de prefixo deve ter no máximo 16 caracteres.',
      'validation.emojisMustDiffer': 'O primeiro e o segundo emoji de prefixo devem ser diferentes.',
      'validation.shortcutDuplicate': 'Cada atalho deve ser único.',
      'toast.retry': 'Tentar novamente',
      'toast.copyDiagnostic': 'Copiar diagnóstico',
      'toast.diagnosticCopied': 'Relatório de diagnóstico copiado para a área de transferência.',
      'toast.diagnosticCopyFailed': 'Não foi possível copiar o relatório de diagnóstico.',
      'selection.reasonViewChange': 'alteração de visualização',
      'selection.reasonFilterChange': 'alteração de filtro',
      'selection.reasonViewOptionChange': 'alteração nas opções de visualização',
      'selection.reasonClearingSearch': 'limpar a busca',
      'selection.reasonResettingFilters': 'redefinir os filtros',
      'selection.reasonSearchChange': 'alteração na busca',
      'selection.droppedOne': '1 conversa ocultada foi desmarcada após {reason}.',
      'selection.droppedMany': '{count} conversas ocultadas foram desmarcadas após {reason}.',
      'selection.undo': 'Desfazer',
      'selection.undoTooltip': 'Restaurar visualização e seleção anteriores',
      'shortcut.deleteCurrentFallback': 'conversa atual',
      'shortcut.deleteCurrentTargetFallback': 'a conversa aberta atualmente',
      'shortcut.deleteCurrentDescOne': '{shortcut} exclui a conversa aberta atualmente ({target}), e não a sua 1 conversa selecionada. Use Excluir na barra de ações em lote para excluir conversas selecionadas.',
      'shortcut.deleteCurrentDescMany': '{shortcut} exclui a conversa aberta atualmente ({target}), e não as suas {count} conversas selecionadas. Use Excluir na barra de ações em lote para excluir conversas selecionadas.',
      'shortcut.deleteCurrentCancelledToast': '{shortcut} atua na conversa aberta. Use Excluir na barra de ações em lote para excluir conversas selecionadas.',
      'settings.title': 'Configurações',
      'settings.language': 'Idioma',
      'settings.languageAuto': 'Automático',
      'settings.languagePtBr': 'Português (Brasil)',
      'settings.languageEn': 'English',
      'settings.languageHint': 'English por padrão, Português (Brasil) ou Automático',
      'settings.firstPrefix': 'Primeiro emoji de prefixo',
      'settings.secondPrefix': 'Segundo emoji de prefixo',
      'settings.shortcutFirstPrefix': 'Atalho: primeiro prefixo',
      'settings.shortcutSecondPrefix': 'Atalho: segundo prefixo',
      'settings.shortcutDelete': 'Atalho: excluir',
      'settings.includeActivity': 'Copiar contexto: incluir atividade do agente',
      'settings.autoHideInfo': 'Ocultar avisos informativos automaticamente',
      'settings.cancel': 'Cancelar',
      'settings.cancelTooltip': 'Fechar sem salvar',
      'settings.save': 'Salvar',
      'settings.saveTooltip': 'Salvar configurações',
      'settings.hiddenChats': 'Conversas ocultas',
      'settings.restore': 'Restaurar',
      'settings.restoreTooltip': 'Tornar esta conversa visível novamente na lista',
      'settings.staleBackupTitle': 'Cópia de segurança do cache obsoleto',
      'settings.staleBackupSummaryOne': 'Salva em {timestamp} · 1 conversa · {size}',
      'settings.staleBackupSummaryMany': 'Salva em {timestamp} · {count} conversas · {size}',
      'settings.staleBackupCorrupted': 'A cópia de segurança do cache obsoleto está corrompida ou ilegível e não pode ser restaurada. Limpe-a para liberar espaço no navegador.',
      'settings.restoreBackup': 'Restaurar cópia',
      'settings.restoreBackupTooltip': 'Restaurar conversas salvas para o cache deste navegador e recarregar',
      'settings.restoreBackupConfirmTitle': 'Restaurar cópia do cache obsoleto?',
      'settings.restoreBackupConfirmOne': 'Restaurar 1 conversa salva em {timestamp} para o cache do Zapia neste navegador e recarregar a página?',
      'settings.restoreBackupConfirmMany': 'Restaurar {count} conversas salvas em {timestamp} para o cache do Zapia neste navegador e recarregar a página?',
      'settings.restoreBackupCancelTooltip': 'Cancelar restauração da cópia',
      'settings.restoreBackupConfirmTooltip': 'Restaurar conversas salvas e recarregar',
      'settings.restoreBackupFailed': 'Não foi possível restaurar a cópia: {reason}',
      'settings.clearBackup': 'Limpar cópia',
      'settings.clearBackupTooltip': 'Excluir a cópia de segurança do cache obsoleto do armazenamento do navegador',
      'settings.clearBackupAnnounce': 'Cópia de segurança do cache obsoleto removida do armazenamento do navegador.',
      'settings.clearBackupAndSavedAnnounce': 'Cópia de segurança do cache obsoleto removida e configurações pendentes salvas.',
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
      'copy.failedSuffix': ' Falha em: {names}{more}. {reason}',
      'copy.allFailed': 'Não foi possível copiar o contexto. Falha em: {names}{more}. {reason}',
      'copy.retryFailed': 'Tentar falhas novamente',
      'copy.retryFailedTooltip': 'Tentar copiar novamente apenas as conversas que falharam',
      'copy.canceledOne': 'Cópia cancelada. Obtidas {done} de {total}. 1 conversa restante.',
      'copy.canceledMany': 'Cópia cancelada. Obtidas {done} de {total}. {remaining} conversas restantes.',
      'copy.copyPartial': 'Copiar obtidas',
      'copy.copyPartialTooltip': 'Copiar para a área de transferência as conversas obtidas antes do cancelamento',
      'copy.resumeButton': 'Retomar',
      'copy.resumeTooltip': 'Retomar a cópia das conversas restantes',
      'copy.retryTooltip': 'Tentar copiar novamente as conversas selecionadas',
      'copy.copyDiagnostic': 'Copiar diagnóstico',
      'copy.copyDiagnosticTooltip': 'Copiar relatório de diagnóstico das falhas de cópia',
      'copy.diagnosticCopied': 'Relatório de diagnóstico copiado para a área de transferência.',
      'copy.diagnosticCopyFailed': 'Não foi possível copiar o relatório de diagnóstico.',
      'scan.canceled': 'Verificação de conversas cancelada. A lista de conversas pode estar incompleta.',
      'scan.canceledFoundOne': 'Verificação de conversas cancelada após encontrar 1 conversa. A lista de conversas pode estar incompleta.',
      'scan.canceledFoundMany': 'Verificação de conversas cancelada após encontrar {count} conversas. A lista de conversas pode estar incompleta.',
      'scan.restartButton': 'Reiniciar verificação',
      'scan.restartTooltip': 'Reiniciar a verificação da lista completa de conversas',
      'batch.verbPrefixing': 'Prefixando',
      'batch.pastPrefixed': 'Prefixadas',
      'batch.verbRemovingPrefix': 'Removendo prefixo',
      'batch.pastRemovedPrefix': 'Prefixo removido de',
      'batch.verbDeleting': 'Excluindo',
      'batch.pastDeleted': 'Excluídas',
      'batch.retryTooltip': 'Tentar novamente: {verb} conversas com falha',
      'batch.copyDiagnosticTooltip': 'Copiar relatório de diagnóstico da falha em lote',
      'batch.summaryOne': '{pastTense} 1 conversa.',
      'batch.summaryMany': '{pastTense} {count} conversas.',
      'batch.summaryFailed': '{pastTense} {done} de {total}. Falha em: {names}{more}. {reason}',
      'batch.summaryCanceledOne': 'Cancelado. {pastTense} {done} de {total}. 1 conversa restante.',
      'batch.summaryCanceledMany': 'Cancelado. {pastTense} {done} de {total}. {remaining} conversas restantes.',
      'batch.summaryCanceledFailedOne': 'Cancelado. {pastTense} {done} de {total}. 1 conversa restante. Falha em: {names}{more}. {reason}',
      'batch.summaryCanceledFailedMany': 'Cancelado. {pastTense} {done} de {total}. {remaining} conversas restantes. Falha em: {names}{more}. {reason}',
      'batch.moreFailed': ' e mais {count}',
      'batch.cancelButton': 'Cancelar',
      'batch.cancelTooltip': 'Cancelar a operação atual',
      'batch.stoppingButton': 'Parando…',
      'batch.stoppingTooltip': 'Aguardando a conversa atual terminar para cancelar',
      'batch.stoppingBanner': 'Parando após a conversa atual ({progress})…',
      'batch.resumeButton': 'Retomar',
      'batch.resumeTooltip': 'Retomar a ação nas conversas restantes selecionadas',
      'stale.titleNotFound': '(título não encontrado, id {shortId})',
      'stale.more': '… e mais {count}',
      'stale.purgeDescOne': '1 conversa ainda aparece no Zapia, mas não existe mais no servidor. Removê-la limpa o cache do Zapia neste navegador (um backup é mantido no armazenamento local) e recarrega a página.',
      'stale.purgeDescMany': '{count} conversas ainda aparecem no Zapia, mas não existem mais no servidor. Removê-las limpa o cache do Zapia neste navegador (um backup é mantido no armazenamento local) e recarrega a página.',
      'stale.purgeOverwriteValidOne': '{base} Aviso: já existe um backup salvo em {timestamp} (1 conversa) no armazenamento local. Continuar irá sobrescrevê-lo.',
      'stale.purgeOverwriteValidMany': '{base} Aviso: já existe um backup salvo em {timestamp} ({count} conversas) no armazenamento local. Continuar irá sobrescrevê-lo.',
      'stale.purgeOverwriteCorrupted': '{base} Aviso: há um backup ilegível salvo no armazenamento local. Continuar irá substituí-lo.',
      'stale.purgeDialogTitle': 'Limpar cache desatualizado do Zapia?',
      'stale.purgeCancelTooltip': 'Cancelar limpeza do cache',
      'stale.purgeConfirm': 'Limpar cache',
      'stale.purgeConfirmTooltip': 'Remover conversas desatualizadas do cache do navegador',
      'stale.purgeQuotaError': 'Não foi possível limpar o cache do Zapia: o armazenamento do navegador está cheio. Limpe o backup existente nas configurações do Zapia Manager e tente novamente.',
      'recovery.slowLoad': '"{title}" está demorando para carregar no Zapia. Aguarde um instante e tente novamente.',
      'recovery.defaultChatName': 'Esta conversa',
      'recovery.hiddenAfterFailure': 'Não foi possível excluir "{title}" no Zapia. Ela foi ocultada no Zapia Manager e os detalhes foram salvos no console.',
      'recovery.hiddenAfterFailureSessionOnly': 'Não foi possível excluir "{title}" no Zapia. Ela foi ocultada apenas nesta sessão (armazenamento do navegador indisponível) e os detalhes foram salvos no console.',
      'recovery.retryDeleteTooltip': 'Tentar excluir "{title}" novamente',
      'recovery.copyDiagnosticTooltip': 'Copiar relatório de diagnóstico para a área de transferência',
      'recovery.dialogTitle': 'Não foi possível abrir a conversa',
      'recovery.dialogDesc': 'O Zapia não conseguiu carregar esta conversa. Você pode tentar excluí-la do Zapia ou ocultá-la no Zapia Manager.',
      'recovery.cancelTooltip': 'Cancelar recuperação',
      'recovery.hide': 'Ocultar',
      'recovery.hideTooltip': 'Ocultar conversa no Zapia Manager',
      'recovery.deleteTooltip': 'Tentar excluir conversa do Zapia',
      'recovery.deleted': '"{title}" excluída.',
      'recovery.hiddenToast': '"{title}" ocultada no Zapia Manager.',
      'error.chatHeaderTimeout': 'Não foi possível abrir esta conversa agora. Aguarde um instante e tente novamente.',
      'error.chatNotRendered': 'Não foi possível encontrar esta conversa na barra lateral. Atualize a lista e tente novamente.',
      'error.renameDialogUnavailable': 'Não foi possível concluir a renomeação agora. Tente abrir o menu da conversa e tentar novamente.',
      'error.waitTimeout': 'O Zapia demorou para responder. Aguarde um instante e tente novamente.',
      'error.sessionExpired': 'Sua sessão do Zapia precisa ser atualizada. Abra qualquer conversa e tente novamente.',
      'error.threadsHttpError': 'Não foi possível atualizar a lista de conversas agora. Tente novamente em instantes.',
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
      'error.cacheCleanFailed': 'Não foi possível limpar o cache local do Zapia agora. Recarregue a página e tente novamente.',
      'error.copyTitleFailed': 'Não foi possível copiar o título da conversa.',
      'error.copySelectionFailed': 'Não foi possível copiar o texto selecionado.',
      'error.storageQuotaExceeded': 'O armazenamento do navegador está cheio. Limpe o backup do cache desatualizado nas configurações do Zapia Manager e tente salvar novamente.',
      'error.storageGeneric': 'Não foi possível salvar as configurações: {reason}.',
      'error.storageFallbackReason': 'erro de armazenamento',
      'storage.sessionOnlyQuota': 'O armazenamento do navegador está cheio. Esta alteração vale apenas nesta sessão.',
      'storage.sessionOnlyGeneric': 'Não foi possível salvar no armazenamento do navegador. Esta alteração vale apenas nesta sessão.',
      'storage.hiddenChatSessionOnlyQuota': '"{title}" ocultada apenas nesta sessão porque o armazenamento do navegador está cheio.',
      'storage.hiddenChatSessionOnlyGeneric': '"{title}" ocultada apenas nesta sessão porque não foi possível salvar no armazenamento do navegador.',
      'storage.restoredChatSessionOnlyQuota': '"{title}" restaurada apenas nesta sessão porque o armazenamento do navegador está cheio.',
      'storage.restoredChatSessionOnlyGeneric': '"{title}" restaurada apenas nesta sessão porque não foi possível salvar no armazenamento do navegador.',
      'storage.clearBackupAndRetry': 'Limpar backup e tentar novamente',
      'storage.clearBackupAndRetryTooltip': 'Limpar o backup do cache desatualizado e tentar salvar as configurações novamente',
      'storage.openSettings': 'Abrir configurações',
      'storage.openSettingsTooltip': 'Abrir as configurações do Zapia Manager para liberar espaço de armazenamento',
      'storage.backupClearedAndSaved': 'Backup do cache desatualizado limpo. Suas configurações agora estão salvas.',
      'error.unknown': 'erro desconhecido',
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
      'panel.filterUnprefixedLabel': 'Plain',
      'panel.filterUnprefixed': 'Show only chats without a prefix while keeping pinned chats',
      'panel.filterNumbered': 'Show chats with a numeric [id]',
      'panel.filterPrefixFirst': 'Show chats with the first emoji',
      'panel.filterPrefixSecond': 'Show chats with the second emoji',
      'panel.filterUnreadLabel': 'Unread',
      'panel.filterUnread': 'Show only chats with unread messages',
      'panel.progressCancel': 'Cancel',
      'panel.progressCancelTooltip': 'Cancel the current operation',
      'panel.filtersAndPriorities': 'Filters and priorities',
      'panel.filtersAndPrioritiesActive': 'Filters and priorities • active',
      'panel.prioritizeAgents': 'Prioritize agents and skills ({emoji})',
      'panel.prioritizeIds': 'Prioritize pending IDs',
      'panel.hideCompleted': 'Hide completed ({emoji})',
      'panel.pauseAnimations': 'Pause animations',
      'panel.viewOptionsNote': 'Priority sorting pauses while Plain is active.',
      'panel.selectAllVisible': 'Select all visible',
      'panel.removePrefix': 'Remove prefix',
      'panel.removePrefixTooltip': 'Remove managed emoji prefix from selected chats',
      'drawer.hideCompleted': 'Hide {emoji} chats',
      'panel.loadingChats': 'Loading chats…',
      'panel.noChats': 'No chats found.',
      'panel.selectChat': 'Select {title}',
      'panel.selectRangeTooltip': 'Shift+click to select a range',
      'panel.moreActions': 'More actions for {title}',
      'panel.replying': 'Zapia is replying',
      'panel.unreadOne': '1 unread message',
      'panel.unreadMany': '{count} unread messages',
      'panel.batchPrefixFirstTooltip': 'Apply the first prefix to selected chats',
      'panel.batchPrefixSecondTooltip': 'Apply the second prefix to selected chats',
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
      'menu.removePrefix': 'Remove prefix',
      'menu.removePrefixTooltip': 'Remove managed emoji prefix from this chat',
      'menu.hideChat': 'Hide chat',
      'menu.hideChatTooltip': 'Hide this chat from the sidebar',
      'menu.hiddenChatToast': 'Hidden "{title}". Restore it in Settings → Hidden chats.',
      'menu.delete': 'Delete',
      'menu.deleteTooltip': 'Delete chat',
      'rowAction.renaming': 'Renaming "{title}"…',
      'rowAction.prefixing': 'Prefixing "{title}"…',
      'rowAction.removingPrefix': 'Removing prefix from "{title}"…',
      'rowAction.deleting': 'Deleting "{title}"…',
      'rowAction.opening': 'Opening "{title}"…',
      'rowAction.openingGeneric': 'Opening chat…',
      'rowAction.working': 'Working…',
      'list.pair': '{a} and {b}',
      'list.many': '{head}, and {last}',
      'empty.noChatsYet': 'No chats found yet.',
      'empty.noChatsYetDetail': 'Refresh to check Zapia for conversations.',
      'empty.refreshChats': 'Refresh chats',
      'empty.causeSearch': 'search "{query}"',
      'empty.causeHiddenOne': '1 hidden chat',
      'empty.causeHiddenMany': '{count} hidden chats',
      'empty.allHiddenOne': 'Your known chat is hidden.',
      'empty.allHiddenMany': 'All {count} known chats are hidden.',
      'empty.allHiddenDetail': 'Open Settings to unhide chats in Zapia Manager.',
      'empty.openSettings': 'Open settings',
      'empty.openSettingsTooltip': 'Open Zapia Manager settings to manage hidden chats',
      'empty.clearSearchTooltip': 'Clear the chat search query',
      'empty.resetFilters': 'Reset filters',
      'empty.resetFiltersTooltip': 'Clear active filter chips, Plain mode, and hidden completed chats',
      'empty.noMatchingTitle': 'No matching chats.',
      'empty.noMatchingDetailOne': '0 of 1 known chat matches {causes}.',
      'empty.noMatchingDetailMany': '0 of {count} known chats match {causes}.',
      'progress.scanningOne': 'Scanning chats: 1 found',
      'progress.scanningMany': 'Scanning chats: {count} found',
      'progress.stoppingScan': 'Stopping scan ({progress})…',
      'progress.copying': 'Copying {index}/{total}, page {page}',
      'progress.stoppingCopy': 'Stopping copy ({progress})…',
      'notifications.regionLabel': 'Notifications',
      'notifications.drawerLabel': 'Notification History',
      'notifications.heading': 'Notifications',
      'notifications.history': 'Notification history',
      'notifications.historyCount': 'Notification history ({count})',
      'notifications.openHistory': 'Open history',
      'notifications.openHistoryTooltip': 'Open notification history',
      'notifications.overflowMore': '+{count} more in Notifications',
      'notifications.dismiss': 'Dismiss',
      'notifications.dismissTooltip': 'Dismiss notification',
      'notifications.dismissCopyTooltip': 'Dismiss copy notification',
      'notifications.dismissAll': 'Dismiss all',
      'notifications.dismissAllTooltip': 'Dismiss all active notifications',
      'notifications.clear': 'Clear',
      'notifications.clearTooltip': 'Clear notification history',
      'notifications.close': 'Close',
      'notifications.closeTooltip': 'Close notifications',
      'notifications.empty': 'No notifications yet.',
      'notifications.severityError': 'Error',
      'notifications.severityWarning': 'Warning',
      'notifications.severityInfo': 'Info',
      'notifications.timeJustNow': 'Just now',
      'notifications.timeMinutesAgo': '{count}m ago',
      'notifications.timeHoursAgo': '{count}h ago',
      'notifications.timeDaysAgo': '{count}d ago',
      'dialog.cancel': 'Cancel',
      'dialog.confirm': 'Confirm',
      'deleteConfirm.titleOne': 'Delete chat?',
      'deleteConfirm.titleMany': 'Delete {count} selected chats?',
      'deleteConfirm.descOne': 'This permanently removes this chat from Zapia and cannot be undone.',
      'deleteConfirm.descMany': 'This permanently removes these chats from Zapia and cannot be undone.',
      'deleteConfirm.cancelTooltip': 'Cancel deletion',
      'deleteConfirm.deleteTooltip': 'Permanently delete',
      'validation.emojiOneRequired': 'First prefix emoji is required.',
      'validation.emojiOneMaxLength': 'First prefix emoji must be 16 characters or fewer.',
      'validation.emojiTwoRequired': 'Second prefix emoji is required.',
      'validation.emojiTwoMaxLength': 'Second prefix emoji must be 16 characters or fewer.',
      'validation.emojisMustDiffer': 'First and second prefix emojis must be different.',
      'validation.shortcutDuplicate': 'Each shortcut must be unique.',
      'toast.retry': 'Retry',
      'toast.copyDiagnostic': 'Copy diagnostic',
      'toast.diagnosticCopied': 'Copied diagnostic report to clipboard.',
      'toast.diagnosticCopyFailed': 'Could not copy diagnostic report.',
      'selection.reasonViewChange': 'view change',
      'selection.reasonFilterChange': 'filter change',
      'selection.reasonViewOptionChange': 'view option change',
      'selection.reasonClearingSearch': 'clearing search',
      'selection.reasonResettingFilters': 'resetting filters',
      'selection.reasonSearchChange': 'search change',
      'selection.droppedOne': '1 hidden chat unselected after {reason}.',
      'selection.droppedMany': '{count} hidden chats unselected after {reason}.',
      'selection.undo': 'Undo',
      'selection.undoTooltip': 'Restore previous view and selection',
      'shortcut.deleteCurrentFallback': 'current chat',
      'shortcut.deleteCurrentTargetFallback': 'the currently open chat',
      'shortcut.deleteCurrentDescOne': '{shortcut} targets the currently open chat ({target}), not your 1 selected chat. Use Delete in the batch bar to delete selected chats.',
      'shortcut.deleteCurrentDescMany': '{shortcut} targets the currently open chat ({target}), not your {count} selected chats. Use Delete in the batch bar to delete selected chats.',
      'shortcut.deleteCurrentCancelledToast': '{shortcut} targets the open chat. Use Delete in the batch bar to delete selected chats.',
      'settings.title': 'Settings',
      'settings.language': 'Language',
      'settings.languageAuto': 'Automatic',
      'settings.languagePtBr': 'Português (Brasil)',
      'settings.languageEn': 'English',
      'settings.languageHint': 'English default, Português (Brasil), or Automatic',
      'settings.firstPrefix': 'First prefix emoji',
      'settings.secondPrefix': 'Second prefix emoji',
      'settings.shortcutFirstPrefix': 'Shortcut: first prefix',
      'settings.shortcutSecondPrefix': 'Shortcut: second prefix',
      'settings.shortcutDelete': 'Shortcut: delete',
      'settings.includeActivity': 'Copy context: include agent activity',
      'settings.autoHideInfo': 'Auto-hide info notices',
      'settings.cancel': 'Cancel',
      'settings.cancelTooltip': 'Close without saving',
      'settings.save': 'Save',
      'settings.saveTooltip': 'Save settings',
      'settings.hiddenChats': 'Hidden chats',
      'settings.restore': 'Restore',
      'settings.restoreTooltip': 'Make this chat visible in catalogue',
      'settings.staleBackupTitle': 'Stale cache backup',
      'settings.staleBackupSummaryOne': 'Saved {timestamp} · 1 chat · {size}',
      'settings.staleBackupSummaryMany': 'Saved {timestamp} · {count} chats · {size}',
      'settings.staleBackupCorrupted': 'The stored stale-cache backup is corrupted or unreadable and cannot be restored. Clear it to free browser storage.',
      'settings.restoreBackup': 'Restore backup',
      'settings.restoreBackupTooltip': 'Restore backed-up chats to this browser cache and reload',
      'settings.restoreBackupConfirmTitle': 'Restore stale-cache backup?',
      'settings.restoreBackupConfirmOne': 'Restore 1 backed-up chat from {timestamp} into this browser\'s Zapia cache and reload the page?',
      'settings.restoreBackupConfirmMany': 'Restore {count} backed-up chats from {timestamp} into this browser\'s Zapia cache and reload the page?',
      'settings.restoreBackupCancelTooltip': 'Cancel backup restore',
      'settings.restoreBackupConfirmTooltip': 'Restore backed-up chats and reload',
      'settings.restoreBackupFailed': 'Could not restore backup: {reason}',
      'settings.clearBackup': 'Clear backup',
      'settings.clearBackupTooltip': 'Delete the stored stale-cache backup from browser storage',
      'settings.clearBackupAnnounce': 'Cleared stale-cache backup from browser storage.',
      'settings.clearBackupAndSavedAnnounce': 'Cleared stale-cache backup from browser storage and saved pending settings.',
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
      'copy.failedSuffix': ' Failed: {names}{more}. {reason}',
      'copy.allFailed': 'Could not copy context. Failed: {names}{more}. {reason}',
      'copy.retryFailed': 'Retry failed',
      'copy.retryFailedTooltip': 'Retry copying the failed chats',
      'copy.canceledOne': 'Copy canceled. Fetched {done} of {total}. 1 chat remaining.',
      'copy.canceledMany': 'Copy canceled. Fetched {done} of {total}. {remaining} chats remaining.',
      'copy.copyPartial': 'Copy fetched',
      'copy.copyPartialTooltip': 'Copy the chats fetched before cancellation to the clipboard',
      'copy.resumeButton': 'Resume',
      'copy.resumeTooltip': 'Resume copying the remaining chats',
      'copy.retryTooltip': 'Retry copying the selected chats',
      'copy.copyDiagnostic': 'Copy diagnostic',
      'copy.copyDiagnosticTooltip': 'Copy context export failure diagnostic report',
      'copy.diagnosticCopied': 'Copied diagnostic report to clipboard.',
      'copy.diagnosticCopyFailed': 'Could not copy diagnostic report.',
      'scan.canceled': 'Chat scan canceled. The chat list may be incomplete.',
      'scan.canceledFoundOne': 'Chat scan canceled after finding 1 chat. The chat list may be incomplete.',
      'scan.canceledFoundMany': 'Chat scan canceled after finding {count} chats. The chat list may be incomplete.',
      'scan.restartButton': 'Restart scan',
      'scan.restartTooltip': 'Restart scanning the complete chat list',
      'batch.verbPrefixing': 'Prefixing',
      'batch.pastPrefixed': 'Prefixed',
      'batch.verbRemovingPrefix': 'Removing prefix',
      'batch.pastRemovedPrefix': 'Removed prefix from',
      'batch.verbDeleting': 'Deleting',
      'batch.pastDeleted': 'Deleted',
      'batch.retryTooltip': 'Retry {verb} failed chats',
      'batch.copyDiagnosticTooltip': 'Copy batch failure diagnostic report',
      'batch.summaryOne': '{pastTense} 1 chat.',
      'batch.summaryMany': '{pastTense} {count} chats.',
      'batch.summaryFailed': '{pastTense} {done} of {total}. Failed: {names}{more}. {reason}',
      'batch.summaryCanceledOne': 'Canceled. {pastTense} {done} of {total}. 1 chat remaining.',
      'batch.summaryCanceledMany': 'Canceled. {pastTense} {done} of {total}. {remaining} chats remaining.',
      'batch.summaryCanceledFailedOne': 'Canceled. {pastTense} {done} of {total}. 1 chat remaining. Failed: {names}{more}. {reason}',
      'batch.summaryCanceledFailedMany': 'Canceled. {pastTense} {done} of {total}. {remaining} chats remaining. Failed: {names}{more}. {reason}',
      'batch.moreFailed': ' and {count} more',
      'batch.cancelButton': 'Cancel',
      'batch.cancelTooltip': 'Cancel the current operation',
      'batch.stoppingButton': 'Stopping…',
      'batch.stoppingTooltip': 'Waiting for the current chat to finish before stopping',
      'batch.stoppingBanner': 'Stopping after current chat ({progress})…',
      'batch.resumeButton': 'Resume',
      'batch.resumeTooltip': 'Resume action on remaining selected chats',
      'stale.titleNotFound': '(title not found, id {shortId})',
      'stale.more': '… and {count} more',
      'stale.purgeDescOne': '1 chat is still listed by Zapia but does not exist on its servers. Removing it clears this browser\'s Zapia cache (a backup is kept in local storage) and reloads the page.',
      'stale.purgeDescMany': '{count} chats are still listed by Zapia but do not exist on its servers. Removing them clears this browser\'s Zapia cache (a backup is kept in local storage) and reloads the page.',
      'stale.purgeOverwriteValidOne': '{base} Warning: a previous backup from {timestamp} (1 chat) is already saved in local storage. Continuing will overwrite it.',
      'stale.purgeOverwriteValidMany': '{base} Warning: a previous backup from {timestamp} ({count} chats) is already saved in local storage. Continuing will overwrite it.',
      'stale.purgeOverwriteCorrupted': '{base} Warning: an unreadable backup is currently stored in local storage. Continuing will replace it.',
      'stale.purgeDialogTitle': 'Clean stale Zapia cache?',
      'stale.purgeCancelTooltip': 'Cancel cache cleanup',
      'stale.purgeConfirm': 'Clean cache',
      'stale.purgeConfirmTooltip': 'Remove stale chats from browser cache',
      'stale.purgeQuotaError': 'Could not clean the Zapia cache: browser storage is full. Clear the existing backup in Zapia Manager settings and try again.',
      'recovery.slowLoad': '"{title}" is taking long to load in Zapia. Wait a moment and try again.',
      'recovery.defaultChatName': 'This chat',
      'recovery.hiddenAfterFailure': 'Zapia could not delete "{title}". It has been hidden in Zapia Manager and diagnostic details were logged to the console.',
      'recovery.hiddenAfterFailureSessionOnly': 'Zapia could not delete "{title}". It is hidden for this session only (browser storage could not be saved) and diagnostic details were logged to the console.',
      'recovery.retryDeleteTooltip': 'Retry deleting "{title}"',
      'recovery.copyDiagnosticTooltip': 'Copy diagnostic report to clipboard',
      'recovery.dialogTitle': 'Chat could not be opened',
      'recovery.dialogDesc': 'Zapia could not load this chat. You can try deleting it from Zapia, or hide it in Zapia Manager.',
      'recovery.cancelTooltip': 'Cancel recovery',
      'recovery.hide': 'Hide',
      'recovery.hideTooltip': 'Hide chat in Zapia Manager',
      'recovery.deleteTooltip': 'Try deleting chat from Zapia',
      'recovery.deleted': 'Deleted "{title}".',
      'recovery.hiddenToast': 'Hid "{title}" in Zapia Manager.',
      'error.chatHeaderTimeout': 'Could not open this chat right now. Wait a moment and try again.',
      'error.chatNotRendered': 'Could not find this chat in the sidebar. Refresh the list and try again.',
      'error.renameDialogUnavailable': 'Could not complete the rename right now. Try opening the chat menu and trying again.',
      'error.waitTimeout': 'Zapia took too long to respond. Wait a moment and try again.',
      'error.sessionExpired': 'Your Zapia session needs a refresh. Open any chat and try again.',
      'error.threadsHttpError': 'Could not refresh the chat list right now. Try again in a moment.',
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
      'error.cacheCleanFailed': 'Could not clean the local Zapia cache right now. Reload the page and try again.',
      'error.copyTitleFailed': 'Could not copy the chat title.',
      'error.copySelectionFailed': 'Could not copy the selected text.',
      'error.storageQuotaExceeded': 'Browser storage is full. Clear the stale-cache backup in Zapia Manager settings and try saving again.',
      'error.storageGeneric': 'Could not save settings: {reason}.',
      'error.storageFallbackReason': 'storage error',
      'storage.sessionOnlyQuota': 'Browser storage is full. This change applies to this session only.',
      'storage.sessionOnlyGeneric': 'Could not save to browser storage. This change applies to this session only.',
      'storage.hiddenChatSessionOnlyQuota': 'Hid "{title}" for this session only because browser storage is full.',
      'storage.hiddenChatSessionOnlyGeneric': 'Hid "{title}" for this session only because browser storage could not be saved.',
      'storage.restoredChatSessionOnlyQuota': 'Restored "{title}" for this session only because browser storage is full.',
      'storage.restoredChatSessionOnlyGeneric': 'Restored "{title}" for this session only because browser storage could not be saved.',
      'storage.clearBackupAndRetry': 'Clear backup & retry',
      'storage.clearBackupAndRetryTooltip': 'Clear the stale-cache backup and retry saving settings',
      'storage.openSettings': 'Open settings',
      'storage.openSettingsTooltip': 'Open Zapia Manager settings to free storage space',
      'storage.backupClearedAndSaved': 'Cleared stale-cache backup. Your settings are now saved.',
      'error.unknown': 'unknown error',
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

  function normalizeLocalePreference(value) {
    const raw = String(value ?? '').trim().toLowerCase();
    if (!raw) return null;
    if (raw === 'auto') return 'auto';
    return normalizeLocaleTag(raw);
  }

  let hostLangCache = null;
  let hostLangRevision = 0;
  let layoutGeometryObserver = null;
  let semanticsRevision = 0;

  function invalidateHostLangCache() {
    hostLangCache = null;
    hostLangRevision += 1;
  }

  function resolveLocale(preference, hostLang, browserLang) {
    const normalizedPreference = normalizeLocalePreference(preference);
    if (normalizedPreference === 'pt-BR' || normalizedPreference === 'en') return normalizedPreference;
    return normalizeLocaleTag(hostLang) ?? normalizeLocaleTag(browserLang) ?? 'en';
  }

  function isMatchingHostNavigationNode(node, locale) {
    if (!node || !node.isConnected) return false;
    const lowerSet = NAVIGATION_CONTAINER_LOWER_BY_LOCALE[locale];
    if (!lowerSet) return false;
    const ariaLabel = normalizeSpace(node.getAttribute?.('aria-label') || '');
    return Boolean(ariaLabel) && lowerSet.has(ariaLabel.toLowerCase());
  }

  function detectHostLang(doc = typeof document !== 'undefined' ? document : null) {
    if (!doc) return null;
    const docLang = normalizeLocaleTag(doc.documentElement?.lang || doc.documentElement?.getAttribute?.('lang'));
    const canUseCache = typeof document !== 'undefined' && doc === document && Boolean(layoutGeometryObserver);
    if (docLang === 'pt-BR') {
      if (canUseCache) hostLangCache = null;
      return 'pt-BR';
    }
    if (
      canUseCache
      && hostLangCache
      && hostLangCache.docLang === docLang
      && hostLangCache.revision === hostLangRevision
    ) {
      if (!hostLangCache.navNode || isMatchingHostNavigationNode(hostLangCache.navNode, hostLangCache.locale)) {
        return hostLangCache.locale;
      }
    }
    let matchedLocale = null;
    let matchedNavNode = null;
    for (const locale of ['pt-BR', 'en']) {
      const navNode = findHostNavigationByLocale(locale, null, doc);
      if (navNode) {
        matchedLocale = locale;
        matchedNavNode = navNode;
        break;
      }
    }
    const resolved = matchedLocale ?? docLang;
    if (canUseCache) {
      hostLangCache = {
        docLang,
        revision: hostLangRevision,
        locale: resolved,
        navNode: matchedNavNode,
      };
    }
    return resolved;
  }

  function activeLocale(doc = typeof document !== 'undefined' ? document : null) {
    if (preferences.locale === 'pt-BR' || preferences.locale === 'en') {
      return preferences.locale;
    }
    const browserLang = typeof navigator !== 'undefined' ? navigator.language : '';
    return resolveLocale(preferences.locale, detectHostLang(doc), browserLang);
  }

  function t(key, vars = {}, locale = activeLocale()) {
    const table = MESSAGES[locale] ?? MESSAGES.en;
    const template = table?.[key] ?? MESSAGES.en?.[key] ?? key;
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
    THREADS_HTTP_ERROR: 'error.threadsHttpError',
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
  });

  function formatUserError(error, locale = activeLocale()) {
    const key = error?.code ? ERROR_CODE_TO_MESSAGE_KEY[error.code] : null;
    if (key) return t(key, error.details ?? {}, locale);
    return t('error.generic', {}, locale);
  }
  // Centralized bilingual (en / pt-BR) registry for Zapia Web host DOM labels and patterns.
  const HOST_SELECTORS = Object.freeze({
    navigationContainer: Object.freeze({
      'pt-BR': Object.freeze(['Menu de navegação']),
      en: Object.freeze(['Navigation menu', 'Navigation Menu', 'Navigation', 'Sidebar']),
    }),
    primaryNavigation: Object.freeze({
      'pt-BR': Object.freeze([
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
      ]),
      en: Object.freeze([
        'New Chat',
        'New chat',
        'Search',
        'Artifacts',
        'Routines',
        'Scheduled',
        'Radar',
        'Connect',
        'Connectors',
        'Earn',
        'Share and earn',
        'Refer and earn',
        'Invite and earn',
      ]),
    }),
    sections: Object.freeze({
      pinned: Object.freeze({
        'pt-BR': Object.freeze(['Fixados']),
        en: Object.freeze(['Pinned']),
      }),
      chats: Object.freeze({
        'pt-BR': Object.freeze(['Conversas']),
        en: Object.freeze(['Chats', 'Conversations']),
      }),
    }),
    notifications: Object.freeze({
      'pt-BR': Object.freeze(['Abrir notificações']),
      en: Object.freeze(['Open notifications', 'Notifications']),
    }),
    brandLogo: Object.freeze({
      'pt-BR': Object.freeze(['Logo Zapia']),
      en: Object.freeze(['Zapia Logo', 'Zapia logo']),
    }),
    newChatPattern: Object.freeze({
      'pt-BR': /^novo chat$/iu,
      en: /^new chat$/iu,
      combined: /^(?:novo chat|new chat)$/iu,
    }),
    promoNavigationPattern: Object.freeze({
      'pt-BR': /^(?:ganhe o zapia pro\b|ganhe$)/iu,
      en: /^(?:get zapia pro\b|earn zapia pro\b|earn$)/iu,
      combined: /^(?:ganhe o zapia pro\b|ganhe$|get zapia pro\b|earn zapia pro\b|earn$)/iu,
    }),
    radarNavigationPattern: Object.freeze({
      'pt-BR': /^Radar(?:\s+\d+(?:\s+não\s+lidas?)?)?$/iu,
      en: /^Radar(?:\s+\d+(?:\s+unread(?:\s+messages?)?)?)?$/iu,
      combined: /^Radar(?:\s+\d+(?:\s+(?:não\s+lidas?|unread(?:\s+messages?)?))?)?$/iu,
    }),
    unreadSuffixPattern: Object.freeze({
      'pt-BR': /\s+\d+\s+não\s+lidas?$/iu,
      en: /\s+\d+\s+unread(?:\s+messages?)?$/iu,
      combined: /\s+\d+\s+(?:não\s+lidas?|unread(?:\s+messages?)?)$/iu,
    }),
    composerAttachment: Object.freeze({
      'pt-BR': Object.freeze(['Adicionar anexo']),
      en: Object.freeze(['Add attachment', 'Attach file']),
      containsPattern: /(?:adicionar anexo|add attachment|attach file)/iu,
      prefixPattern: /^(?:adicionar anexo|add attachment|attach file)/iu,
    }),
    chatInfo: Object.freeze({
      'pt-BR': Object.freeze(['Informações do chat']),
      en: Object.freeze(['Chat information', 'Chat info']),
      descriptionPattern: /(?:informações do chat|chat info(?:rmation)?)/iu,
      prefixPattern: /^(?:informações do chat|chat information|chat info)(?:\s*[:\-–—]?\s+)(.+)$/iu,
    }),
    backButton: Object.freeze({
      'pt-BR': Object.freeze(['Voltar']),
      en: Object.freeze(['Back', 'Go back']),
    }),
    radar: Object.freeze({
      promptPattern: Object.freeze({
        'pt-BR': /^(?:Diz-me|Me diga) o que fazer$/iu,
        en: /^Tell me what to do$/iu,
        combined: /^(?:(?:Diz-me|Me diga) o que fazer|Tell me what to do)$/iu,
      }),
      close: Object.freeze({
        'pt-BR': Object.freeze(['Fechar']),
        en: Object.freeze(['Close']),
      }),
      actions: Object.freeze({
        'pt-BR': Object.freeze(['Ações do radar']),
        en: Object.freeze(['Radar actions']),
      }),
      header: Object.freeze({
        'pt-BR': Object.freeze(['Seu radar de hoje']),
        en: Object.freeze(["Your radar today", "Today's radar", "Your today's radar"]),
      }),
      cardPattern: Object.freeze({
        'pt-BR': /^Cartão \d+ de \d+$/iu,
        en: /^Card \d+ of \d+$/iu,
        combined: /^(?:Cartão \d+ de \d+|Card \d+ of \d+)$/iu,
      }),
      discardPattern: Object.freeze({
        'pt-BR': /^Conclu[ií]do$/iu,
        en: /^(?:Done|Completed|Dismiss)$/iu,
        combined: /^(?:Conclu[ií]do|Done|Completed|Dismiss)$/iu,
      }),
      previousPattern: /^(?:anterior|voltar|previous|back)$/iu,
      nextPattern: /^(?:pr[oó]xim[ao]|next|avançar|avancar)$/iu,
    }),
    titleSuggestion: Object.freeze({
      titleKeywordPattern: Object.freeze({
        'pt-BR': /(?:t[ií]tulo|nome|renomear)/iu,
        en: /\b(?:title|name|renam(?:e|ing))\b/iu,
        combined: /(?:t[ií]tulo|nome|renomear|\b(?:title|name|renam(?:e|ing))\b)/iu,
      }),
      suggestionStemPattern: Object.freeze({
        'pt-BR': /(?:sugeri|sugest|sugiro|recomend)/iu,
        en: /\b(?:suggest\w*|recommend\w*|propos\w*)\b/iu,
        combined: /(?:sugeri|sugest|sugiro|recomend|\b(?:suggest\w*|recommend\w*|propos\w*)\b)/iu,
      }),
    }),
    assistantMessage: Object.freeze({
      'pt-BR': Object.freeze(['Mensagem de Zapia', 'Mensagem da Zapia']),
      en: Object.freeze(['Message from Zapia', 'Zapia message']),
      prefixPattern: /^(?:mensagem d[ea] zapia|message from zapia|zapia message)\b/iu,
    }),
  });

  function collectBilingualLabels(entry) {
    return [...(entry?.['pt-BR'] ?? []), ...(entry?.en ?? [])];
  }

  function buildNormalizedLabelSet(labels) {
    return new Set(labels.map((label) => normalizeSpace(label).toLowerCase()));
  }

  const PRIMARY_NAVIGATION_LABELS = new Set(collectBilingualLabels(HOST_SELECTORS.primaryNavigation));
  const PRIMARY_NAVIGATION_LABELS_LOWER = buildNormalizedLabelSet([...PRIMARY_NAVIGATION_LABELS]);

  const NAVIGATION_ACTION_LABELS = new Set([
    ...PRIMARY_NAVIGATION_LABELS,
    ...collectBilingualLabels(HOST_SELECTORS.sections.pinned),
    ...collectBilingualLabels(HOST_SELECTORS.sections.chats),
    ...collectBilingualLabels(HOST_SELECTORS.notifications),
  ]);
  const NAVIGATION_ACTION_LABELS_LOWER = buildNormalizedLabelSet([...NAVIGATION_ACTION_LABELS]);

  const PINNED_SECTION_LABELS_LOWER = buildNormalizedLabelSet(
    collectBilingualLabels(HOST_SELECTORS.sections.pinned),
  );
  const CHATS_SECTION_LABELS_LOWER = buildNormalizedLabelSet(
    collectBilingualLabels(HOST_SELECTORS.sections.chats),
  );
  const BRAND_LOGO_LABELS_LOWER = collectBilingualLabels(HOST_SELECTORS.brandLogo)
    .map((label) => normalizeSpace(label).toLowerCase());
  const BACK_BUTTON_LABELS_LOWER = buildNormalizedLabelSet(
    collectBilingualLabels(HOST_SELECTORS.backButton),
  );
  const RADAR_CLOSE_LABELS_LOWER = buildNormalizedLabelSet(
    collectBilingualLabels(HOST_SELECTORS.radar.close),
  );
  const RADAR_ACTIONS_LABELS_LOWER = buildNormalizedLabelSet(
    collectBilingualLabels(HOST_SELECTORS.radar.actions),
  );
  const RADAR_HEADER_LABELS_LOWER = new Set(
    collectBilingualLabels(HOST_SELECTORS.radar.header).map((label) => (
      normalizeSpace(label).replace(/[‘’]/gu, "'").toLowerCase()
    )),
  );
  const NAVIGATION_CONTAINER_LABELS_BY_LOCALE = Object.freeze({
    'pt-BR': HOST_SELECTORS.navigationContainer['pt-BR'],
    en: HOST_SELECTORS.navigationContainer.en,
  });
  const NAVIGATION_CONTAINER_LOWER_BY_LOCALE = Object.freeze({
    'pt-BR': buildNormalizedLabelSet(HOST_SELECTORS.navigationContainer['pt-BR']),
    en: buildNormalizedLabelSet(HOST_SELECTORS.navigationContainer.en),
  });

  const NEW_CHAT_LABEL_PATTERN = HOST_SELECTORS.newChatPattern.combined;
  const PROMO_NAVIGATION_PATTERN = HOST_SELECTORS.promoNavigationPattern.combined;
  const RADAR_NAVIGATION_PATTERN = HOST_SELECTORS.radarNavigationPattern.combined;

  const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/u;
  const MENU_BUTTON_PATTERN = /^(?:menu|more|options|opções|mais ações|actions)$/i;
  const DELETE_PATTERN = /(?:excluir|apagar|deletar|delete|remove)/i;
  const MENU_RENAME_ACTION = /^(?:renomear|rename)$/i;
  const MENU_DELETE_ACTION = /^(?:excluir|delete)$/i;
  const HOVER_ACTION_PATTERN = /^(?:mais ações(?:\s+para\b.*)?|more actions(?:\s+for\b.*)?)$/iu;

  const selectedChatIds = new Set();
  let deletionQueue = [];
  let batchProgress = '';
  let catalogueSearchQuery = '';
  const HEADER_CLIP_TOP = 50;
  const FALLBACK_SIDEBAR_TOP = 320;
  const PROFILE_SAFE_BOTTOM_GUTTER = 56;
  const PROFILE_BAR_PADDING = 8;

  function normalizeSpace(value) {
    return String(value ?? '').replace(/\s+/gu, ' ').trim();
  }

  function dedupeSemanticLabel(value) {
    const label = normalizeSpace(value);
    if (label.length >= 3 && (label.length & 1) === 1) {
      const mid = (label.length - 1) >>> 1;
      if (label.charCodeAt(mid) === 32) {
        const half = label.slice(0, mid);
        if (label.endsWith(half)) return half;
      }
    }
    return label;
  }

  function isPrimaryNavigationLabel(label) {
    const normalized = normalizeSpace(label);
    return PRIMARY_NAVIGATION_LABELS.has(normalized)
      || PRIMARY_NAVIGATION_LABELS_LOWER.has(normalized.toLowerCase())
      || PROMO_NAVIGATION_PATTERN.test(normalized)
      || RADAR_NAVIGATION_PATTERN.test(normalized);
  }

  function isNewChatLabel(label) {
    return NEW_CHAT_LABEL_PATTERN.test(normalizeSpace(label));
  }

  function isPinnedSectionLabel(label) {
    return PINNED_SECTION_LABELS_LOWER.has(normalizeSpace(label).toLowerCase());
  }

  function isChatsSectionLabel(label) {
    return CHATS_SECTION_LABELS_LOWER.has(normalizeSpace(label).toLowerCase());
  }

  function isBackButtonLabel(label) {
    return BACK_BUTTON_LABELS_LOWER.has(normalizeSpace(label).toLowerCase());
  }

  function isRadarCloseLabel(label) {
    return RADAR_CLOSE_LABELS_LOWER.has(normalizeSpace(label).toLowerCase());
  }

  function isRadarActionsLabel(label) {
    return RADAR_ACTIONS_LABELS_LOWER.has(normalizeSpace(label).toLowerCase());
  }

  function isRadarHeaderLabel(label) {
    const normalized = normalizeSpace(label).replace(/[‘’]/gu, "'").toLowerCase();
    return RADAR_HEADER_LABELS_LOWER.has(normalized);
  }

  function stripChatInfoPrefix(label) {
    const match = HOST_SELECTORS.chatInfo.prefixPattern.exec(normalizeSpace(label));
    return match ? match[1].trim() : '';
  }

  function findHostNavigationByLocale(locale, allSemantics = null, doc = typeof document !== 'undefined' ? document : null) {
    const labels = NAVIGATION_CONTAINER_LABELS_BY_LOCALE[locale] ?? [];
    const lowerSet = NAVIGATION_CONTAINER_LOWER_BY_LOCALE[locale];
    if (!labels.length) return null;

    if (allSemantics) {
      return allSemantics.find((node) => {
        const ariaLabel = normalizeSpace(node.getAttribute?.('aria-label') || '');
        return Boolean(ariaLabel) && lowerSet.has(ariaLabel.toLowerCase());
      }) ?? null;
    }

    if (!doc?.querySelector) return null;
    for (const label of labels) {
      const found = doc.querySelector(`flt-semantics[aria-label="${label}"]`);
      if (found) return found;
    }
    return null;
  }

  // Zapia words the Radar prompt differently across Portuguese and English locales.
  const RADAR_PROMPT_PATTERN = HOST_SELECTORS.radar.promptPattern.combined;

  const THREAD_CACHE_DB = 'basechatsbox';
  const THREAD_CACHE_STORE = 'box';
  const STALE_BACKUP_KEY = 'zapia_manager_stale_thread_backup_v1';
  const BASE64_PATTERN = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
  const REPLY_STATUS_DB = 'threadreplystatusbox';
  const PENDING_POLL_INTERVAL_MS = 2000;
  const UNLABELED_TITLE_MISS_TTL_MS = 10_000;
  const NON_THREAD_PATH_SEGMENTS = new Set(['new', 'create', 'search', 'list']);
  const THREAD_ID_PARAM_KEYS = ['thread_id', 'threadId', 'chat_id', 'chatId', 'pulsusNumber', 'pulsus_number'];
  const UTF8_DECODER = typeof TextDecoder === 'function' ? new TextDecoder('utf-8') : null;
  const UTF8_ENCODER = typeof TextEncoder === 'function' ? new TextEncoder() : null;
  // U+FFFD or unpaired UTF-16 surrogates cannot be matched on raw UTF-8 bytes
  // with exact TextDecoder('utf-8') equivalence, so those trigger string fallback.
  const UNSAFE_BYTE_MATCH_PATTERN = /\uFFFD|(?:^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]|[\uD800-\uDBFF](?:$|[^\uDC00-\uDFFF])/;

  const CHAT_HEADER_BOTTOM = 70;

  function isChatHeaderControl({ parentRole, rect, navRight }) {
    return parentRole !== 'group'
      && rect.left >= navRight
      && rect.top >= 0
      && rect.top < CHAT_HEADER_BOTTOM;
  }

  function selectNativeRenameInput(candidates, activeElement = null) {
    const enabled = [...(candidates ?? [])].filter(
      (element) => element && !element.disabled && !element.hasAttribute?.('disabled'),
    );
    if (!enabled.length) return null;
    if (activeElement && enabled.includes(activeElement)) return activeElement;
    return enabled.find((element) => String(element.value ?? '').length > 0) ?? enabled[0];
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
    const lower = normalized.toLowerCase();

    if (
      NAVIGATION_ACTION_LABELS.has(normalized)
      || NAVIGATION_ACTION_LABELS_LOWER.has(lower)
      || PROMO_NAVIGATION_PATTERN.test(normalized)
      || RADAR_NAVIGATION_PATTERN.test(normalized)
    ) {
      return true;
    }

    return BRAND_LOGO_LABELS_LOWER.some((brandLabel) => lower.includes(brandLabel))
      || EMAIL_PATTERN.test(normalized);
  }

  function cleanChatTitle(text) {
    return text
      .replace(
        /\s*(?:Renomear|Excluir|Fixar|Desafixar|Reportar|Mais ações|Compartilhar|Ouvir|Boa Resposta|Resposta ruim|Editar|Opções|Menu|Share|Delete|Rename|Pin|Unpin|Report|More actions|Listen|Good response|Bad response|Edit|Options|\.\.\.)+$/gi,
        '',
      )
      .replace(HOST_SELECTORS.unreadSuffixPattern.combined, '')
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

  function hasManagedPrefix(title) {
    const raw = String(title ?? '');
    return stripManagedPrefix(raw) !== raw;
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
  //   Suggested title for this conversation: **[1] Q3 Planning | Product**
  // The title is the bold text, and the words right before it must say it is a suggestion
  // (not just any bold text, such as the title of a task that was updated).
  function suggestedTitleFromText(text) {
    const source = String(text ?? '');
    let found = null;
    for (const match of source.matchAll(/\*\*([^*\n]{3,200}?)\*\*/gu)) {
      const before = source.slice(Math.max(0, match.index - 160), match.index);
      const sentence = before.split(/\n|[.!?]\s/u).pop();
      if (
        HOST_SELECTORS.titleSuggestion.titleKeywordPattern.combined.test(sentence)
        && HOST_SELECTORS.titleSuggestion.suggestionStemPattern.combined.test(sentence)
      ) {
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

  function normalizeFilterPrefixes(prefixes) {
    const source = Array.isArray(prefixes) ? prefixes : [];
    return {
      normalized: source.map(normalizeEmoji),
      allNormalized: [...DEFAULT_PREFERENCES.prefixes, ...source].map(normalizeEmoji),
    };
  }

  function chatMatchesFilter(title, filter, prefixes, preparedPrefixes = null) {
    const plain = normalizeEmoji(title).trimStart();

    if (filter === 'numbered') {
      const candidates = preparedPrefixes?.allNormalized
        ?? [...DEFAULT_PREFERENCES.prefixes, ...prefixes].map(normalizeEmoji);
      const prefix = candidates.find((emoji) => plain.startsWith(emoji));
      return /^\[\d+\]/u.test((prefix ? plain.slice(prefix.length) : plain).trimStart());
    }

    const index = filter === 'prefix-0' ? 0 : filter === 'prefix-1' ? 1 : -1;
    if (index < 0) return false;
    const target = preparedPrefixes?.normalized && index < preparedPrefixes.normalized.length
      ? preparedPrefixes.normalized[index]
      : normalizeEmoji(prefixes[index]);

    return plain.startsWith(target);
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
    const preparedPrefixes = normalizeFilterPrefixes(prefixes);
    for (const chat of chats) {
      const completed = chatMatchesFilter(chat.title, 'prefix-0', prefixes, preparedPrefixes);
      const agent = chatMatchesFilter(chat.title, 'prefix-1', prefixes, preparedPrefixes);
      const numbered = chatMatchesFilter(chat.title, 'numbered', prefixes, preparedPrefixes);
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

  function filterChipDefinitions(prefixes = DEFAULT_PREFERENCES.prefixes, localeOrTranslate = activeLocale()) {
    const translate = typeof localeOrTranslate === 'function'
      ? localeOrTranslate
      : (key, vars = {}) => t(key, vars, localeOrTranslate);
    return [
      {
        key: 'onlyUnprefixed',
        label: translate('panel.filterUnprefixedLabel'),
        hint: translate('panel.filterUnprefixed'),
        group: 'type',
      },
      {
        key: 'numbered',
        label: '[nº]',
        hint: translate('panel.filterNumbered'),
        group: 'type',
      },
      {
        key: 'prefix-0',
        label: prefixes[0],
        hint: translate('panel.filterPrefixFirst'),
        group: 'type',
      },
      {
        key: 'prefix-1',
        label: prefixes[1],
        hint: translate('panel.filterPrefixSecond'),
        group: 'type',
      },
      {
        key: 'unread',
        label: translate('panel.filterUnreadLabel'),
        hint: translate('panel.filterUnread'),
        group: 'unread',
      },
    ];
  }

  function excludeHiddenChats(chats, hiddenChats = preferences.hiddenChats) {
    const hiddenIds = new Set((hiddenChats ?? []).map((item) => (typeof item === 'string' ? item : item.id)));
    return chats.filter((chat) => !hiddenIds.has(chat.id));
  }

  function formatCauseList(items, localeOrTranslate = activeLocale()) {
    const translate = typeof localeOrTranslate === 'function'
      ? localeOrTranslate
      : (key, vars = {}) => t(key, vars, localeOrTranslate);
    if (!Array.isArray(items) || !items.length) return '';
    if (items.length === 1) return items[0];
    if (items.length === 2) return translate('list.pair', { a: items[0], b: items[1] });
    return translate('list.many', {
      head: items.slice(0, -1).join(', '),
      last: items[items.length - 1],
    });
  }

  function describeEmptyChatListState({
    scanning = false,
    knownCount = 0,
    hiddenCount = 0,
    searchQuery = '',
    activeFilters = new Set(),
    view = DEFAULT_PREFERENCES.view,
    prefixes = DEFAULT_PREFERENCES.prefixes,
    translate = null,
    locale = activeLocale(),
  } = {}) {
    const tr = typeof translate === 'function'
      ? translate
      : (key, vars = {}) => t(key, vars, locale);
    if (scanning) {
      return {
        kind: 'loading',
        title: tr('panel.loadingChats'),
        detail: '',
        causes: [],
        actions: [],
      };
    }

    if (knownCount <= 0) {
      return {
        kind: 'no-chats',
        title: tr('empty.noChatsYet'),
        detail: tr('empty.noChatsYetDetail'),
        causes: [],
        actions: [
          {
            key: 'refresh',
            label: tr('empty.refreshChats'),
            title: tr('panel.refresh'),
            focusKey: 'empty:refresh',
          },
        ],
      };
    }

    const trimmedQuery = normalizeSpace(searchQuery);
    const hasSearch = Boolean(trimmedQuery);
    const filterSet = activeFilters instanceof Set ? activeFilters : new Set(activeFilters ?? []);
    const activeFilterLabels = [];
    if (view?.onlyUnprefixed) activeFilterLabels.push(tr('panel.filterUnprefixedLabel'));
    if (filterSet.has('numbered')) activeFilterLabels.push('[nº]');
    if (filterSet.has('prefix-0')) activeFilterLabels.push(prefixes[0]);
    if (filterSet.has('prefix-1')) activeFilterLabels.push(prefixes[1]);
    if (filterSet.has('unread')) activeFilterLabels.push(tr('panel.filterUnreadLabel'));
    if (view?.hideCompleted) activeFilterLabels.push(tr('drawer.hideCompleted', { emoji: prefixes[0] }));

    const hasFilters = activeFilterLabels.length > 0;
    const effectiveHiddenCount = Math.max(0, Math.min(knownCount, hiddenCount));
    const allHidden = effectiveHiddenCount >= knownCount;

    const causes = [];
    if (hasSearch) causes.push(tr('empty.causeSearch', { query: trimmedQuery }));
    causes.push(...activeFilterLabels);
    if (effectiveHiddenCount > 0) {
      causes.push(
        effectiveHiddenCount === 1
          ? tr('empty.causeHiddenOne')
          : tr('empty.causeHiddenMany', { count: effectiveHiddenCount }),
      );
    }

    if (allHidden && !hasSearch && !hasFilters) {
      return {
        kind: 'all-hidden',
        title: knownCount === 1
          ? tr('empty.allHiddenOne')
          : tr('empty.allHiddenMany', { count: knownCount }),
        detail: tr('empty.allHiddenDetail'),
        causes,
        actions: [
          {
            key: 'open-settings',
            label: tr('empty.openSettings'),
            title: tr('empty.openSettingsTooltip'),
            focusKey: 'empty:open-settings',
          },
        ],
      };
    }

    if (hasSearch || hasFilters) {
      const actions = [];
      if (hasSearch) {
        actions.push({
          key: 'clear-search',
          label: tr('panel.searchClear'),
          title: tr('empty.clearSearchTooltip'),
          focusKey: 'empty:clear-search',
        });
      }
      if (hasFilters) {
        actions.push({
          key: 'reset-filters',
          label: tr('empty.resetFilters'),
          title: tr('empty.resetFiltersTooltip'),
          focusKey: 'empty:reset-filters',
        });
      }
      if (allHidden) {
        actions.push({
          key: 'open-settings',
          label: tr('empty.openSettings'),
          title: tr('empty.openSettingsTooltip'),
          focusKey: 'empty:open-settings',
        });
      }
      const formattedCauses = formatCauseList(causes, tr);
      return {
        kind: 'filtered',
        title: tr('empty.noMatchingTitle'),
        detail: knownCount === 1
          ? tr('empty.noMatchingDetailOne', { causes: formattedCauses })
          : tr('empty.noMatchingDetailMany', { count: knownCount, causes: formattedCauses }),
        causes,
        actions,
      };
    }

    return {
      kind: 'no-chats',
      title: tr('panel.noChats'),
      detail: '',
      causes: [],
      actions: [
        {
          key: 'refresh',
          label: tr('empty.refreshChats'),
          title: tr('panel.refresh'),
          focusKey: 'empty:refresh',
        },
      ],
    };
  }

  function formatPanelSummaryText({
    batchProgress = '',
    chatScanRunning = false,
    selectedCount = 0,
    visibleCount = 0,
    totalCount = 0,
    activeFilters = new Set(),
    view = DEFAULT_PREFERENCES.view,
    searchQuery = '',
    translate = null,
  } = {}) {
    if (batchProgress) return `${batchProgress}…`;
    if (chatScanRunning) return translate ? translate('panel.loading') : 'Loading…';
    if (selectedCount > 0) {
      if (translate) {
        return selectedCount === 1
          ? translate('panel.selectedOne')
          : translate('panel.selected', { count: selectedCount });
      }
      return `${selectedCount} selected`;
    }
    const filterSize = activeFilters instanceof Set ? activeFilters.size : (activeFilters?.length ?? 0);
    const hasNarrowing = Boolean(
      filterSize
      || view?.onlyUnprefixed
      || view?.hideCompleted
      || normalizeSpace(searchQuery)
      || visibleCount < totalCount,
    );
    if (hasNarrowing) {
      return translate
        ? translate('panel.filteredCount', { shown: visibleCount, total: totalCount })
        : `${visibleCount} of ${totalCount}`;
    }
    return String(totalCount);
  }

  const SPECIAL_THREAD_KEY = /^ape@(?:home|notifications)_/u;
  const THREAD_LIST_PARAMS = new Set([
    'limit', 'before', 'has_unread', 'contact_number', 'device_id', 'user_email', 'auth_token',
  ]);

  function matchKey(text) {
    return String(text).normalize('NFC').replace(/\uFE0F/gu, '').replace(/\s+/gu, ' ').trim();
  }

  // Walks nextCursor links from startCursor over a Map (keyed by page.before) or array of
  // pages, invoking onPage(page) for each visited page. Returns true only when the chain
  // reaches a page with hasMore=false without gaps, cycles, or blocked cursors.
  function walkThreadPageChain(pages, { startCursor = null, blockedCursors = null, onPage = null } = {}) {
    const byCursor = pages instanceof Map
      ? pages
      : new Map(pages.map((page) => [page.before, page]));
    const visited = new Set();
    let cursor = startCursor;

    for (;;) {
      if (blockedCursors?.has(cursor) || visited.has(cursor)) return false;
      visited.add(cursor);
      const page = byCursor.get(cursor);
      if (!page) return false;
      if (onPage) onPage(page);
      if (!page.hasMore) return true;
      if (!page.nextCursor) return false;
      cursor = page.nextCursor;
    }
  }

  // pages: Map (keyed by page.before) or [{ before, nextCursor, hasMore, threads: [{ id, label }] }].
  // Returns the full server thread list (Map id -> thread) only when the page chain from the
  // first page to a page with hasMore=false was observed without gaps.
  function threadListFromPages(pages) {
    const threads = new Map();
    const complete = walkThreadPageChain(pages, {
      onPage(page) {
        for (const thread of page.threads) threads.set(thread.id, thread);
      },
    });
    return complete ? threads : null;
  }

  // Returns observed threads from the contiguous page prefix starting at the first page,
  // even when the chain is incomplete (for example, after an aborted scan).
  function partialThreadListFromPages(pages) {
    const threads = new Map();
    walkThreadPageChain(pages, {
      onPage(page) {
        for (const thread of page.threads) threads.set(thread.id, thread);
      },
    });
    return threads;
  }

  // Returns true when following nextCursor links from startCursor in pages reaches a page
  // with hasMore=false without gaps, cycles, or revisiting any cursor in blockedCursors.
  function hasIntactTail(pages, startCursor, blockedCursors = null) {
    if (!startCursor) return false;
    return walkThreadPageChain(pages, { startCursor, blockedCursors });
  }

  // Only a chat created within the last 180s counts as "about to get a title".
  function isRecentUntitledThread(thread, now = Date.now()) {
    return Boolean(thread) && !thread.label && now - Date.parse(thread.createdAt) < 180000;
  }

  // Walks the active null -> nextCursor chain and returns the page cursors holding
  // at least one recent untitled thread.
  function untitledPageCursors(pages, now = Date.now()) {
    const cursors = [];
    const complete = walkThreadPageChain(pages, {
      onPage(page) {
        if (page.threads.some((thread) => isRecentUntitledThread(thread, now))) {
          cursors.push(page.before);
        }
      },
    });
    return complete ? cursors : [];
  }

  // Deterministic summary of the complete server thread list, or null when incomplete.
  function threadListSignature(pages) {
    const server = threadListFromPages(pages);
    if (!server) return null;
    const parts = [];
    for (const thread of server.values()) {
      parts.push(`${thread.id}|${thread.label}|${thread.pinned ? 1 : 0}`);
    }
    return parts.join('\n');
  }

  function extractThreadLabelFromPayload(payload) {
    if (!payload) return null;
    let obj = payload;
    if (typeof obj === 'string') {
      try {
        obj = JSON.parse(obj);
      } catch {
        return null;
      }
    }
    if (!obj || typeof obj !== 'object') return null;
    for (const candidate of [obj.label, obj.thread?.label, obj.title, obj.name]) {
      if (typeof candidate === 'string') {
        const normalized = normalizeSpace(candidate);
        if (normalized) return normalized;
      }
    }
    return null;
  }

  function threadLabelRequest(input, init = null) {
    try {
      const raw = typeof input === 'string' || input instanceof URL ? String(input) : input?.url;
      if (!raw) return null;
      const base = typeof location !== 'undefined' && location?.href ? location.href : 'https://app.zapia.com';
      const url = new URL(raw, base);
      const match = url.pathname.match(/\/api\/v1\/threads\/([^/]+)\/label$/u);
      if (!match) return null;
      const threadId = decodeURIComponent(match[1]);
      if (!threadId) return null;
      return {
        threadId,
        label: extractThreadLabelFromPayload(init?.body),
      };
    } catch {
      return null;
    }
  }

  function pageCursorsForThreadIds(pages, threadIds) {
    const wanted = new Set([...(threadIds ?? [])].filter(Boolean));
    if (!wanted.size || !(pages instanceof Map)) return [];
    const seen = new Set();
    const cursors = [];
    for (const page of pages.values()) {
      if (!Array.isArray(page?.threads)) continue;
      if (!page.threads.some((thread) => wanted.has(thread?.id))) continue;
      if (seen.has(page.before)) continue;
      seen.add(page.before);
      cursors.push(page.before);
    }
    return cursors;
  }

  function updateCachedThreadLabel(pages, { threadId = null, previousTitle = null, nextTitle }) {
    const label = normalizeSpace(nextTitle);
    if (!label || !(pages instanceof Map)) return { updated: false, cursors: [] };
    const cursors = [];
    const seenCursors = new Set();
    const addCursor = (cursor) => {
      if (seenCursors.has(cursor)) return;
      seenCursors.add(cursor);
      cursors.push(cursor);
    };

    if (threadId) {
      let updated = false;
      for (const page of pages.values()) {
        if (!Array.isArray(page?.threads)) continue;
        let pageChanged = false;
        const nextThreads = page.threads.map((thread) => {
          if (thread?.id !== threadId) return thread;
          addCursor(page.before);
          if (thread.label === label) return thread;
          pageChanged = true;
          updated = true;
          return { ...thread, label };
        });
        if (pageChanged) page.threads = nextThreads;
      }
      return { updated, cursors };
    }

    if (!previousTitle) return { updated: false, cursors: [] };
    const prevKey = matchKey(previousTitle);
    if (!prevKey) return { updated: false, cursors: [] };
    const matches = [];
    for (const page of pages.values()) {
      if (!Array.isArray(page?.threads)) continue;
      for (let index = 0; index < page.threads.length; index += 1) {
        if (matchKey(page.threads[index]?.label) === prevKey) {
          matches.push({ page, index });
        }
      }
    }
    if (matches.length !== 1) return { updated: false, cursors: [] };
    const { page, index } = matches[0];
    addCursor(page.before);
    if (page.threads[index].label === label) return { updated: false, cursors };
    const nextThreads = page.threads.slice();
    nextThreads[index] = { ...nextThreads[index], label };
    page.threads = nextThreads;
    return { updated: true, cursors };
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

  function chatFieldsUnchanged(current, incoming) {
    if (current === incoming) return true;
    for (const key in incoming) {
      if (!Object.prototype.hasOwnProperty.call(incoming, key)) continue;
      if (!Object.prototype.hasOwnProperty.call(current, key) || !Object.is(current[key], incoming[key])) {
        return false;
      }
    }
    return true;
  }

  function createChatListMerger(existing = []) {
    const items = [...existing];
    const indexById = new Map();
    let firstUnpinned = items.length;

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (!indexById.has(item.id)) indexById.set(item.id, i);
      if (firstUnpinned === items.length && !item.pinned) {
        firstUnpinned = i;
      }
    }

    return {
      items,
      merge(found) {
        let anchor = -1;

        for (const chat of found) {
          const at = indexById.get(chat.id);

          if (at !== undefined) {
            const current = items[at];
            if (!chatFieldsUnchanged(current, chat)) {
              const prevPinned = Boolean(current.pinned);
              // Keep what only the server list knows (thread id), refresh what the sidebar shows.
              const next = { ...current, ...chat };
              const nextPinned = Boolean(next.pinned);
              items[at] = next;

              if (prevPinned !== nextPinned) {
                if (!nextPinned) {
                  if (at < firstUnpinned) firstUnpinned = at;
                } else if (at === firstUnpinned) {
                  let nextFirst = firstUnpinned + 1;
                  while (nextFirst < items.length && items[nextFirst].pinned) {
                    nextFirst += 1;
                  }
                  firstUnpinned = nextFirst;
                }
              }
            }
            anchor = at;
            continue;
          }

          let position = anchor + 1;
          if (!chat.pinned) {
            // A chat that is not pinned never goes inside the pinned block at the top.
            position = Math.max(position, firstUnpinned);
          }

          if (position === items.length) {
            items.push(chat);
            indexById.set(chat.id, position);
          } else {
            items.splice(position, 0, chat);
            indexById.set(chat.id, position);
            for (let i = position + 1; i < items.length; i += 1) {
              const id = items[i].id;
              if (indexById.get(id) === i - 1) {
                indexById.set(id, i);
              }
            }
          }

          if (position <= firstUnpinned && chat.pinned) {
            firstUnpinned += 1;
          }
          anchor = position;
        }

        return items;
      },
    };
  }

  function mergeChatList(existing, found) {
    if (Array.isArray(found) && found.length === 0) return existing;
    return createChatListMerger(existing).merge(found);
  }

  function withoutChatId(chats, id) {
    return chats.filter((chat) => chat.id !== id);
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
        if (
          shortcut.shiftKey === event.shiftKey
          || (action !== 'delete' && shortcut.altKey && !shortcut.ctrlKey && !shortcut.metaKey)
        ) {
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

      const locale = normalizeLocalePreference(stored.locale) ?? DEFAULT_PREFERENCES.locale;
      const view = Object.fromEntries(Object.keys(DEFAULT_PREFERENCES.view)
        .map((key) => [key, stored.view?.[key] === true]));
      const panel = { minimized: stored.panel?.minimized === true };
      const copy = { includeActivity: stored.copy?.includeActivity === true };
      const notifications = {
        autoHideInfo: stored.notifications?.autoHide === false ? false : true,
        ...(typeof stored.notifications?.autoHide === 'boolean'
          ? { autoHide: stored.notifications.autoHide }
          : {}),
      };
      const hiddenChats = Array.isArray(stored.hiddenChats)
        ? stored.hiddenChats
            .map((item) => (typeof item === 'string' ? { id: item, title: item } : item))
            .filter((item) => item?.id && typeof item.id === 'string')
        : [];
      return { locale, prefixes, shortcuts, view, panel, copy, notifications, hiddenChats };
    } catch {
      return structuredClone(DEFAULT_PREFERENCES);
    }
  }

  let preferencesVersion = 0;

  function isQuotaExceededError(error) {
    if (!error) return false;
    return (
      error.name === 'QuotaExceededError'
      || error.name === 'NS_ERROR_DOM_QUOTA_REACHED'
      || error.code === 22
      || error.code === 1014
      || /quota/i.test(String(error.message ?? ''))
    );
  }

  function savePreferences(next, storage, translate = t) {
    const normalized = loadPreferences({
      getItem: () => JSON.stringify(next),
    });

    try {
      storage.setItem(
        PREFERENCES_STORAGE_KEY,
        JSON.stringify(normalized),
      );
    } catch (error) {
      if (isQuotaExceededError(error)) {
        return {
          ok: false,
          code: 'QUOTA_EXCEEDED',
          error,
          message: translate('error.storageQuotaExceeded'),
        };
      }
      return {
        ok: false,
        code: 'STORAGE_ERROR',
        error,
        message: translate('error.storageGeneric', {
          reason: error?.message || translate('error.storageFallbackReason'),
        }),
      };
    }

    preferences = normalized;
    preferencesVersion += 1;
    return { ok: true, preferences };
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

  function shortcutValidationError(shortcut, locale = activeLocale(), translate = null) {
    const tr = typeof translate === 'function' ? translate : ((key, vars) => t(key, vars, locale));
    if (!isShortcut(shortcut)) {
      return tr('shortcut.invalidKey');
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
      return tr('shortcut.reserved', { label });
    }

    return null;
  }

  function safeProfileTop(detectedProfileTop, height, gutter = PROFILE_SAFE_BOTTOM_GUTTER) {
    if (!Number.isFinite(height) || height <= 0) return 0;
    if (Number.isFinite(detectedProfileTop) && detectedProfileTop > 0 && detectedProfileTop < height) {
      return detectedProfileTop;
    }
    return Math.max(0, height - gutter);
  }

  function isFooterProfileButtonRect(rect, navRect) {
    return Boolean(
      rect
      && navRect
      && Number.isFinite(rect.left)
      && Number.isFinite(rect.top)
      && Number.isFinite(rect.bottom)
      && Number.isFinite(rect.height)
      && Number.isFinite(navRect.left)
      && Number.isFinite(navRect.top)
      && Number.isFinite(navRect.bottom)
      && Number.isFinite(navRect.height)
      && navRect.height > 0
      && rect.left > navRect.left + 5
      && rect.height >= 24
      && rect.height <= 96
      && rect.top >= navRect.top + navRect.height * 0.5
      && rect.bottom <= navRect.bottom + 2,
    );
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
    if (direction === 'previous' && HOST_SELECTORS.radar.previousPattern.test(normalized)) return true;
    if (direction === 'next' && HOST_SELECTORS.radar.nextPattern.test(normalized)) return true;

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

  function sidebarLayoutState({
    viewport,
    topOffset = null,
    viewportWidth,
    viewportHeight,
    radarOpen = false,
    nativeTextEntry = false,
    menuRect = null,
  }) {
    const bounds = viewport
      ? sidebarPlacement(
        viewport.navRect,
        viewport.nav ? topOffset : viewport.top - viewport.navRect.top,
        viewport.bottom,
        viewportWidth,
        viewportHeight,
      )
      : null;
    const nativeMenuOverlaps = Boolean(
      bounds
      && menuRect
      && rectanglesOverlap(bounds, menuRect),
    );
    const hideReasons = [
      !bounds && 'no-valid-bounds',
      radarOpen && 'radar-open',
      nativeTextEntry && 'native-text-entry',
      nativeMenuOverlaps && 'overlapping-native-menu',
    ].filter(Boolean);
    return {
      bounds,
      nativeMenuOverlaps,
      hideReasons,
      hidden: hideReasons.length > 0,
    };
  }

  function existingThreadUrl(currentUrl, threadId) {
    const url = new URL('/chat', new URL(currentUrl).origin);
    url.searchParams.set('pulsusNumber', threadId);
    return url.href;
  }

  function isValidThreadId(threadId) {
    if (typeof threadId !== 'string' || !threadId) return false;
    if (threadId === '.' || threadId === '..') return false;
    return !/[/\\?#\s\u0000-\u001f\u007f]/u.test(threadId);
  }

  function threadMessagesUrl(threadId, session, extraParams = {}) {
    if (!isValidThreadId(threadId)) {
      throw new Error('Invalid Zapia thread id.');
    }
    if (!session?.origin || !session?.params || typeof session.params !== 'object') {
      throw new Error('Missing Zapia API session.');
    }
    const baseOrigin = new URL(session.origin).origin;
    const expectedPath = `/api/v1/threads/${encodeURIComponent(threadId)}/messages`;
    const url = new URL(expectedPath, baseOrigin);
    if (url.origin !== baseOrigin || url.pathname !== expectedPath) {
      throw new Error('Invalid Zapia thread messages URL.');
    }
    for (const [name, value] of Object.entries(session.params)) {
      url.searchParams.set(name, value);
    }
    if (extraParams && typeof extraParams === 'object') {
      for (const [name, value] of Object.entries(extraParams)) {
        if (value !== undefined && value !== null && value !== '') {
          url.searchParams.set(name, String(value));
        }
      }
    }
    return url;
  }

  let managedDialogCounter = 0;

  function protectManagedSurface(element) {
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'pointercancel', 'mousedown', 'mouseup', 'click', 'wheel']) {
      element.addEventListener(type, (event) => event.stopPropagation(), { passive: true });
    }
  }

  const managedSurfaceLocaleListeners = new Set();

  function setSurfaceLangAttribute(element, lang) {
    if (!element) return;
    if (typeof element.setAttribute === 'function') {
      if (element.getAttribute?.('lang') !== lang) {
        element.setAttribute('lang', lang);
      }
    } else {
      element.lang = lang;
    }
  }

  function createManagedSurface(
    tagName,
    {
      className = '',
      protect = false,
      lang = undefined,
      doc = typeof document !== 'undefined' ? document : null,
    } = {},
  ) {
    const element = doc.createElement(tagName);
    if (className) element.className = className;
    element.dataset.zapiaManagerControl = 'true';
    element.dataset.zapiaManagerSurface = 'true';
    const resolvedLang = lang ?? activeLocale(doc);
    setSurfaceLangAttribute(element, resolvedLang);
    if (protect) protectManagedSurface(element);
    return element;
  }

  function syncManagedSurfaceLanguages(
    locale = activeLocale(),
    doc = typeof document !== 'undefined' ? document : null,
  ) {
    const resolvedLang = normalizeLocaleTag(locale) ?? activeLocale(doc);
    let updated = 0;
    if (doc && typeof doc.querySelectorAll === 'function') {
      const surfaces = doc.querySelectorAll('[data-zapia-manager-surface]');
      for (const surface of surfaces) {
        if (surface.isConnected === false) continue;
        setSurfaceLangAttribute(surface, resolvedLang);
        updated += 1;
      }
    }
    for (const listener of managedSurfaceLocaleListeners) {
      if (!doc || listener.doc === doc) {
        listener.sync(resolvedLang);
      }
    }
    return updated;
  }

  function clearLiveRegion(container) {
    if (!container) return;
    const statusNode = container.querySelector('[data-zapia-manager-live-status]');
    const alertNode = container.querySelector('[data-zapia-manager-live-alert]');
    const actionsNode = container.querySelector('[data-zapia-manager-live-actions]');
    if (statusNode) {
      statusNode.textContent = '';
      statusNode.classList?.remove('zapia-manager-toast-warning');
    }
    if (alertNode) {
      alertNode.textContent = '';
    }
    if (actionsNode) {
      actionsNode.replaceChildren();
      actionsNode.hidden = true;
    }
  }

  function announceInLiveRegion(container, message, kind = 'info') {
    if (!container) return false;
    const text = String(message ?? '');
    const statusNode = container.querySelector('[data-zapia-manager-live-status]');
    const alertNode = container.querySelector('[data-zapia-manager-live-alert]');
    const actionsNode = container.querySelector('[data-zapia-manager-live-actions]');
    if (!statusNode && !alertNode) return false;

    if (!text) {
      clearLiveRegion(container);
      return true;
    }

    if (actionsNode) {
      actionsNode.replaceChildren();
      actionsNode.hidden = true;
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

  function focusIfAvailable(element, doc = null) {
    if (
      !element
      || element === doc?.body
      || !element.isConnected
      || element.disabled
      || typeof element.focus !== 'function'
    ) {
      return false;
    }
    element.focus();
    return true;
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

    const actionsNode = doc.createElement('div');
    actionsNode.className = 'zapia-manager-dialog-feedback-actions zapia-manager-toast-actions';
    actionsNode.dataset.zapiaManagerLiveActions = 'true';
    actionsNode.hidden = true;

    feedback.append(statusNode, alertNode, actionsNode);

    let trigger = null;
    let shouldRestoreFocus = true;

    dialog.addEventListener(
      'close',
      () => {
        dialog.remove();
        if (shouldRestoreFocus) {
          focusIfAvailable(trigger, doc);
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
      actionsNode,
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
        shouldRestoreFocus = true;
        trigger = doc.activeElement ?? null;
        doc.body.append(dialog);
        dialog.showModal();
      },
      close({ restoreFocus = true } = {}) {
        shouldRestoreFocus = Boolean(restoreFocus);
        dialog.close();
      },
    };
  }

  async function writeClipboardText(
    text,
    {
      doc = typeof document !== 'undefined' ? document : null,
      nav = typeof navigator !== 'undefined' ? navigator : null,
      clipboard = nav?.clipboard ?? null,
      container = null,
    } = {},
  ) {
    const value = String(text ?? '');
    if (clipboard && typeof clipboard.writeText === 'function') {
      try {
        await clipboard.writeText(value);
        return;
      } catch {
        // Fall back to a hidden textarea + execCommand when Clipboard API is unavailable or blocked.
      }
    }
    if (!doc || typeof doc.execCommand !== 'function') {
      throw new Error('Clipboard unavailable');
    }
    const mountTarget = container
      ?? doc.querySelector?.('dialog[open]')
      ?? doc.body;
    if (!mountTarget) {
      throw new Error('Clipboard unavailable');
    }
    const source = doc.createElement('textarea');
    source.value = value;
    source.setAttribute('aria-hidden', 'true');
    source.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    mountTarget.append(source);
    source.focus?.();
    source.select();
    let copied = false;
    try {
      copied = doc.execCommand('copy');
    } finally {
      source.remove();
    }
    if (!copied) throw new Error('Clipboard unavailable');
  }

  function showConfirmDialog({
    title,
    description = '',
    items = [],
    itemsMoreCount = 0,
    actions = null,
    doc = typeof document !== 'undefined' ? document : null,
    onProtect = protectManagedSurface,
    translate = t,
  } = {}) {
    if (!doc?.body) return Promise.resolve(null);
    if (doc.querySelector?.('dialog[open].zapia-manager-confirm-dialog')) {
      return Promise.resolve(null);
    }

    const resolvedActions = Array.isArray(actions) ? actions : [
      { id: 'cancel', label: translate('dialog.cancel'), title: translate('dialog.cancel'), isCancel: true },
      { id: 'confirm', label: translate('dialog.confirm'), title: translate('dialog.confirm'), variant: 'danger' },
    ];

    const managed = createManagedDialog({
      title,
      className: 'zapia-manager-confirm-dialog',
      doc,
      onProtect,
    });
    const { dialog, heading, feedback, idPrefix } = managed;

    const bodyNodes = [heading];

    if (description) {
      const desc = doc.createElement('p');
      desc.id = `${idPrefix}-description`;
      desc.className = 'zapia-manager-confirm-description';
      desc.textContent = description;
      dialog.setAttribute('aria-describedby', desc.id);
      bodyNodes.push(desc);
    }

    if (Array.isArray(items) && items.length > 0) {
      const list = doc.createElement('ul');
      list.className = 'zapia-manager-confirm-list';
      for (const itemTitle of items) {
        const li = doc.createElement('li');
        li.className = 'zapia-manager-confirm-item';
        const bullet = doc.createElement('span');
        bullet.className = 'zapia-manager-confirm-item-icon';
        bullet.setAttribute('aria-hidden', 'true');
        bullet.textContent = '💬';
        const label = doc.createElement('span');
        label.className = 'zapia-manager-confirm-item-text';
        applyUserContentLang(label, doc);
        label.textContent = String(itemTitle ?? '');
        li.append(bullet, label);
        list.append(li);
      }
      if (itemsMoreCount > 0) {
        const more = doc.createElement('li');
        more.className = 'zapia-manager-confirm-more';
        more.textContent = translate('stale.more', { count: itemsMoreCount });
        list.append(more);
      }
      bodyNodes.push(list);
    }

    const actionsRow = doc.createElement('div');
    actionsRow.className = 'zapia-manager-settings-actions';

    return new Promise((resolve) => {
      let settled = false;
      let cancelButton = null;

      const settle = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };

      dialog.addEventListener('cancel', () => {
        settle(null);
      }, { once: true });

      dialog.addEventListener('close', () => {
        settle(null);
      }, { once: true });

      for (const action of resolvedActions) {
        const btn = doc.createElement('button');
        btn.type = 'button';
        btn.className = 'zapia-manager-button';
        btn.dataset.zapiaManagerControl = 'true';
        btn.dataset.confirmAction = action.id;
        btn.textContent = action.label;
        if (action.title) btn.title = action.title;
        if (action.variant === 'danger') {
          btn.classList.add('zapia-manager-button-danger');
        } else if (action.isCancel) {
          btn.classList.add('zapia-manager-button-cancel');
        }
        btn.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          settle(action.isCancel ? null : action.id);
          managed.close();
        });
        if (action.isCancel && !cancelButton) {
          cancelButton = btn;
        }
        actionsRow.append(btn);
      }

      dialog.append(...bodyNodes, feedback, actionsRow);
      managed.open();
      (cancelButton ?? actionsRow.children[0])?.focus?.();
    });
  }

  function validatePreferencesForm({ prefixes, shortcuts, translate = t }) {
    const fieldErrors = {};
    const firstPrefix = String(prefixes?.[0] ?? '').trim();
    const secondPrefix = String(prefixes?.[1] ?? '').trim();

    if (!firstPrefix) {
      fieldErrors.emojiOne = translate('validation.emojiOneRequired');
    } else if (firstPrefix.length > 16) {
      fieldErrors.emojiOne = translate('validation.emojiOneMaxLength');
    }

    if (!secondPrefix) {
      fieldErrors.emojiTwo = translate('validation.emojiTwoRequired');
    } else if (secondPrefix.length > 16) {
      fieldErrors.emojiTwo = translate('validation.emojiTwoMaxLength');
    }

    if (!fieldErrors.emojiOne && !fieldErrors.emojiTwo && firstPrefix === secondPrefix) {
      const duplicateEmojiError = translate('validation.emojisMustDiffer');
      fieldErrors.emojiOne = duplicateEmojiError;
      fieldErrors.emojiTwo = duplicateEmojiError;
    }

    const actions = ['prefix-check', 'prefix-yellow', 'delete'];
    const actionsByLabel = new Map();

    for (const action of actions) {
      const shortcut = shortcuts?.[action];
      const error = shortcutValidationError(shortcut, activeLocale(), translate);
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
          fieldErrors[action] = translate('validation.shortcutDuplicate');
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
    if (typeof options.lang === 'string') {
      if (typeof element.setAttribute === 'function') {
        element.setAttribute('lang', options.lang);
      } else {
        element.lang = options.lang;
      }
    }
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

  function setButtonTooltip(button, tooltip) {
    if (!button) return button;
    const normalized = typeof tooltip === 'string' ? tooltip.trim() : '';
    if (normalized) {
      button.title = normalized;
      button.setAttribute?.('aria-description', normalized);
    } else {
      button.title = '';
      button.removeAttribute?.('aria-description');
    }
    return button;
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
      setButtonTooltip(element, tooltip);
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

    return { textButton, iconButton, setButtonTooltip };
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
      const hidden = Boolean(
        (minimized && key !== 'panel:minimize')
        || element.hidden
        || element.closest?.('[hidden]'),
      );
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

  function createAbortError(message = 'Operation canceled.') {
    const error = new Error(message);
    error.name = 'AbortError';
    return error;
  }

  function formatProgressBanner({
    scanning = false,
    scanFound = 0,
    scanCanceling = false,
    copyState = null,
    copyCanceling = false,
    batchProgress = '',
    batchCanceling = false,
    activeRowAction = null,
    translate = null,
    locale = activeLocale(),
  } = {}) {
    const tr = typeof translate === 'function'
      ? translate
      : (key, vars = {}) => t(key, vars, locale);
    if (scanning) {
      const count = Math.max(0, Number(scanFound) || 0);
      const canceling = Boolean(scanCanceling);
      const baseText = count === 1
        ? tr('progress.scanningOne')
        : tr('progress.scanningMany', { count });
      return {
        visible: true,
        text: canceling
          ? tr('progress.stoppingScan', { progress: baseText })
          : baseText,
        cancelable: true,
        cancelDisabled: canceling,
        indeterminate: true,
        percent: null,
      };
    }
    if (copyState && copyState.totalChats > 0) {
      const chatIndex = Math.max(1, Number(copyState.chatIndex) || 1);
      const totalChats = Math.max(1, Number(copyState.totalChats) || 1);
      const page = Math.max(1, Number(copyState.page) || 1);
      const canceling = Boolean(copyCanceling);
      const baseText = tr('progress.copying', { index: chatIndex, total: totalChats, page });
      return {
        visible: true,
        text: canceling
          ? tr('progress.stoppingCopy', { progress: baseText })
          : baseText,
        cancelable: true,
        cancelDisabled: canceling,
        indeterminate: false,
        percent: Math.min(100, Math.max(8, Math.round((chatIndex / totalChats) * 100))),
      };
    }
    if (batchProgress) {
      const match = /(\d+)\s*\/\s*(\d+)/.exec(batchProgress);
      const percent = match && Number(match[2]) > 0
        ? Math.min(100, Math.max(8, Math.round((Number(match[1]) / Number(match[2])) * 100)))
        : null;
      const canceling = Boolean(batchCanceling);
      return {
        visible: true,
        text: canceling
          ? tr('batch.stoppingBanner', { progress: batchProgress })
          : `${batchProgress}…`,
        cancelable: true,
        cancelDisabled: canceling,
        indeterminate: percent === null,
        percent,
      };
    }
    if (activeRowAction?.label) {
      return {
        visible: true,
        text: activeRowAction.label,
        cancelable: false,
        indeterminate: true,
        percent: null,
      };
    }
    return {
      visible: false,
      text: '',
      cancelable: false,
      indeterminate: false,
      percent: null,
    };
  }

  function computeControlLocks({
    chatScanRunning = false,
    chatActionDepth = 0,
    copyRunning = false,
    onlyUnprefixed = false,
  } = {}) {
    const actionRunning = chatActionDepth > 0;
    const mutatingLocked = Boolean(chatScanRunning || actionRunning || copyRunning);
    return {
      readLocked: false,
      searchLocked: false,
      filtersLocked: false,
      viewOptionLocked(key) {
        return Boolean(onlyUnprefixed && String(key).startsWith('prioritize'));
      },
      refreshLocked: Boolean(chatScanRunning || actionRunning || copyRunning),
      mutatingLocked,
      rowActionLocked: mutatingLocked,
      copyLocked: Boolean(chatScanRunning || copyRunning || actionRunning),
    };
  }

  const NOTIFICATION_HISTORY_LIMIT = 50;
  const MAX_VISIBLE_TOASTS = 3;
  const INFO_TOAST_DURATION_MS = 4000;
  const WARNING_TOAST_DURATION_MS = 6000;
  const ERROR_TOAST_DURATION_MS = 8000;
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

  function formatNotificationTime(timestamp, nowMs = Date.now(), translate = t) {
    const diffSeconds = Math.max(0, Math.floor((nowMs - timestamp) / 1000));
    if (diffSeconds < 60) return translate('notifications.timeJustNow');
    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) return translate('notifications.timeMinutesAgo', { count: diffMinutes });
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return translate('notifications.timeHoursAgo', { count: diffHours });
    const diffDays = Math.floor(diffHours / 24);
    return translate('notifications.timeDaysAgo', { count: diffDays });
  }

  function formatNotificationHistoryLabel(count, translate = t) {
    return count > 0
      ? translate('notifications.historyCount', { count })
      : translate('notifications.history');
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

    if (type === 'close') {
      addPath('M5 5l10 10');
      addPath('M15 5 5 15');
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
    initialAutoHideInfo = true,
    onAutoHideInfoChange = () => {},
    onStateChange = () => {},
    protectSurface = () => {},
    setTimeoutFn = (fn, ms) => setTimeout(fn, ms),
    clearTimeoutFn = (id) => clearTimeout(id),
    now = () => Date.now(),
    isDisposed = () => false,
    translate = t,
  }) {
    const DRAWER_ID = 'zapia-manager-notification-drawer';
    const SEVERITY_PRIORITY = { error: 3, warning: 2, info: 1 };
    let mounted = false;
    let syncedLocale = null;
    let politeRegion = null;
    let assertiveRegion = null;

    function resolveCenterLocale(overrideLocale = null) {
      return normalizeLocaleTag(overrideLocale) ?? syncedLocale ?? activeLocale(doc);
    }

    function tr(key, vars = {}, overrideLocale = null) {
      if (translate !== t) return translate(key, vars);
      return t(key, vars, resolveCenterLocale(overrideLocale));
    }
    let toastContainer = null;
    let toastControls = null;
    let toastStack = null;
    let drawerElement = null;
    let drawerTrigger = null;
    let drawerOpen = false;
    let drawerListenersAttached = false;
    let lastDrawerOpener = null;
    let autoHideInfo = Boolean(initialAutoHideInfo);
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

    function getActiveToastRecords() {
      const records = [];
      for (const record of activeNotices.values()) {
        if (record.variant !== 'copy-feedback') records.push(record);
      }
      records.sort((a, b) => {
        const rankDiff = (SEVERITY_PRIORITY[b.meta.kind] ?? 0) - (SEVERITY_PRIORITY[a.meta.kind] ?? 0);
        if (rankDiff !== 0) return rankDiff;
        return b.id - a.id;
      });
      return records;
    }

    function mount() {
      if (isDisposed() || !doc?.body) return;
      if (!politeRegion || !politeRegion.isConnected) {
        politeRegion = createManagedSurface('div', {
          className: 'zapia-manager-live-region zapia-manager-sr-only',
          doc,
        });
        politeRegion.dataset.zapiaManagerLive = 'polite';
        politeRegion.setAttribute('role', 'status');
        politeRegion.setAttribute('aria-live', 'polite');
        politeRegion.setAttribute('aria-atomic', 'true');
        doc.body.append(politeRegion);
      }
      if (!assertiveRegion || !assertiveRegion.isConnected) {
        assertiveRegion = createManagedSurface('div', {
          className: 'zapia-manager-live-region zapia-manager-sr-only',
          doc,
        });
        assertiveRegion.dataset.zapiaManagerLive = 'assertive';
        assertiveRegion.setAttribute('role', 'alert');
        assertiveRegion.setAttribute('aria-live', 'assertive');
        assertiveRegion.setAttribute('aria-atomic', 'true');
        doc.body.append(assertiveRegion);
      }
      if (!toastContainer || !toastContainer.isConnected) {
        toastContainer = createManagedSurface('div', {
          className: 'zapia-manager-toast-container',
          doc,
        });
        protectSurface(toastContainer);
        doc.body.append(toastContainer);
      }
      if (!toastStack || !toastStack.isConnected) {
        toastStack = createManagedSurface('div', {
          className: 'zapia-manager-toast-stack',
          doc,
        });
        toastStack.setAttribute('role', 'region');
        toastStack.setAttribute('aria-label', tr('notifications.regionLabel'));
        toastContainer.append(toastStack);
      }
      mounted = true;
    }

    function syncToastStack(localeOverride = null) {
      if (!toastContainer || !toastStack) return;
      const loc = resolveCenterLocale(localeOverride);
      const toastRecords = getActiveToastRecords();
      const visibleRecords = toastRecords.slice(0, MAX_VISIBLE_TOASTS);
      const visibleElements = visibleRecords.map((record) => record.element);
      const overflowCount = Math.max(0, toastRecords.length - visibleRecords.length);

      const currentChildren = toastStack.children;
      const changed = currentChildren.length !== visibleElements.length
        || visibleElements.some((el, idx) => currentChildren[idx] !== el);
      if (changed) {
        const previousActive = doc.activeElement;
        toastStack.replaceChildren(...visibleElements);
        if (
          previousActive
          && typeof toastStack.contains === 'function'
          && toastStack.contains(previousActive)
          && doc.activeElement !== previousActive
        ) {
          previousActive.focus?.();
        }
      }

      const showControls = overflowCount > 0 || visibleRecords.length >= 2;
      if (showControls) {
        if (!toastControls) {
          toastControls = doc.createElement('div');
          toastControls.className = 'zapia-manager-toast-controls';
          toastControls.dataset.zapiaManagerControl = 'true';
        }
        const overflowLabel = overflowCount > 0
          ? tr('notifications.overflowMore', { count: overflowCount }, loc)
          : tr('notifications.openHistory', {}, loc);
        const overflowBtn = makeButton(
          overflowLabel,
          tr('notifications.openHistoryTooltip', {}, loc),
          () => openDrawer({ focusOnOpen: true, trigger: overflowBtn }),
        );
        overflowBtn.classList.add('zapia-manager-toast-overflow');
        const dismissAllBtn = makeButton(
          tr('notifications.dismissAll', {}, loc),
          tr('notifications.dismissAllTooltip', {}, loc),
          dismissAll,
        );
        dismissAllBtn.classList.add('zapia-manager-toast-dismiss-all');
        toastControls.replaceChildren(overflowBtn, dismissAllBtn);
        if (toastContainer.children[0] !== toastControls || toastContainer.children[1] !== toastStack) {
          toastContainer.replaceChildren(toastControls, toastStack);
        }
      } else {
        if (toastControls?.isConnected) toastControls.remove();
        toastControls = null;
        if (toastContainer.children.length !== 1 || toastContainer.children[0] !== toastStack) {
          toastContainer.replaceChildren(toastStack);
        }
      }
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

    function isFocusInside(container) {
      const active = doc?.activeElement;
      if (!active || !container) return false;
      return active === container || (typeof container.contains === 'function' && container.contains(active));
    }

    function findPanelFallbackControl() {
      const panel = doc.querySelector?.('[data-zapia-manager-panel]');
      if (!panel || !panel.isConnected) return null;
      const candidates = panel.querySelectorAll?.(
        'button, input, select, textarea, a[href], [tabindex]',
      ) ?? [];
      for (const candidate of candidates) {
        if (candidate.disabled) continue;
        if (candidate.hidden || candidate.style?.display === 'none' || candidate.getAttribute?.('aria-hidden') === 'true') {
          continue;
        }
        const tabIndexAttr = candidate.getAttribute?.('tabindex');
        if (tabIndexAttr !== null && tabIndexAttr !== undefined && Number(tabIndexAttr) < 0) continue;
        if (typeof candidate.tabIndex === 'number' && candidate.tabIndex < 0) continue;
        if (candidate.isConnected && typeof candidate.focus === 'function') {
          return candidate;
        }
      }
      return null;
    }

    function restoreDrawerFocus(previousTrigger) {
      if (focusIfAvailable(previousTrigger, doc)) return true;
      const overflowBtn = toastControls?.querySelector?.('.zapia-manager-toast-overflow')
        ?? doc.querySelector?.('.zapia-manager-toast-overflow');
      if (focusIfAvailable(overflowBtn, doc)) return true;
      const firstVisibleToast = toastStack?.children?.[0] ?? null;
      if (focusIfAvailable(firstVisibleToast, doc)) return true;
      if (focusIfAvailable(findPanelFallbackControl(), doc)) return true;
      return focusIfAvailable(doc.querySelector?.('.zapia-manager-settings-trigger'), doc);
    }

    function dismissNotice(id) {
      const record = activeNotices.get(id);
      if (!record) return;
      const focusWasInNotice = isFocusInside(record.element);
      const visibleIndex = toastStack ? [...toastStack.children].indexOf(record.element) : -1;
      record.timer?.cancel();
      record.timer = null;
      record.element.remove();
      activeNotices.delete(id);
      if (activeCopyNoticeId === id) activeCopyNoticeId = null;
      syncToastStack();
      if (focusWasInNotice) {
        const visibleToasts = toastStack ? [...toastStack.children] : [];
        const nextToast = visibleIndex >= 0
          ? (visibleToasts[visibleIndex] ?? visibleToasts[visibleIndex - 1] ?? visibleToasts[0] ?? null)
          : (visibleToasts[0] ?? null);
        if (!focusIfAvailable(nextToast, doc)) {
          focusIfAvailable(findPanelFallbackControl(), doc);
        }
      }
      if (drawerOpen) renderDrawer();
      emitStateChange();
    }

    function clearAllActiveNotices() {
      if (!activeNotices.size) return false;
      let focusWasInNotices = isFocusInside(toastContainer);
      if (!focusWasInNotices) {
        for (const record of activeNotices.values()) {
          if (isFocusInside(record.element)) {
            focusWasInNotices = true;
            break;
          }
        }
      }
      for (const record of [...activeNotices.values()]) {
        record.timer?.cancel();
        record.timer = null;
        record.element?.remove();
      }
      activeNotices.clear();
      activeCopyNoticeId = null;
      syncToastStack();
      if (focusWasInNotices && !drawerOpen) {
        focusIfAvailable(findPanelFallbackControl(), doc);
      }
      return true;
    }

    function dismissAll() {
      if (!clearAllActiveNotices()) return;
      if (drawerOpen) renderDrawer();
      emitStateChange();
    }

    function canAutoHideRecord(record) {
      return Boolean(
        record
        && autoHideInfo
        && !record.meta?.isAssertive
        && !record.hasActions
        && (!Array.isArray(record.actions) || record.actions.length === 0),
      );
    }

    function startNoticeTimer(record) {
      if (!canAutoHideRecord(record)) return;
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

    function renderToastCard(record, options = {}) {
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

      const content = doc.createElement('div');
      content.className = 'zapia-manager-toast-content';
      const copy = doc.createElement('p');
      copy.className = 'zapia-manager-toast-message';
      copy.textContent = record.message;
      content.append(copy);

      if (Array.isArray(record.actions) && record.actions.length > 0) {
        const actionsRow = doc.createElement('div');
        actionsRow.className = 'zapia-manager-toast-actions';
        for (const action of record.actions) {
          if (!action || typeof action.onClick !== 'function') continue;
          const actionBtn = makeButton(
            action.label,
            action.title || action.label,
            async () => {
              if (action.dismissOnClick) dismissNotice(record.id);
              await action.onClick({ dismiss: () => dismissNotice(record.id), id: record.id });
            },
          );
          actionBtn.classList.add('zapia-manager-toast-action');
          if (action.variant === 'warning' || action.tone === 'warning') {
            actionBtn.classList.add('zapia-manager-toast-action-warning');
          }
          actionsRow.append(actionBtn);
        }
        if (actionsRow.children.length > 0) {
          content.append(actionsRow);
        }
      }

      body.append(icon, content);

      const loc = resolveCenterLocale();
      const dismiss = makeButton(
        tr('notifications.dismiss', {}, loc),
        tr('notifications.dismissTooltip', {}, loc),
        () => dismissNotice(record.id),
      );
      dismiss.classList.add('zapia-manager-toast-dismiss');

      const actionConfig = options?.action;
      if (actionConfig && typeof actionConfig.onClick === 'function' && actionConfig.label) {
        const actions = doc.createElement('div');
        actions.className = 'zapia-manager-toast-actions';
        const actionBtn = makeButton(
          actionConfig.label,
          actionConfig.title || actionConfig.label,
          () => {
            dismissNotice(record.id);
            actionConfig.onClick();
          },
        );
        actionBtn.classList.add('zapia-manager-toast-action');
        actions.append(actionBtn, dismiss);
        card.append(body, actions);
      } else {
        card.append(body, dismiss);
      }
      return card;
    }

    function renderCopyFeedback(record, { displayText, anchorRect }) {
      if (activeCopyNoticeId !== null) {
        dismissNotice(activeCopyNoticeId);
      }
      const notice = createManagedSurface('div', {
        className: 'zapia-manager-chat-info-copy-feedback',
        doc,
      });
      notice.dataset.notificationId = String(record.id);
      notice.dataset.notificationKind = 'info';
      notice.tabIndex = 0;
      if (anchorRect) {
        notice.style.left = `${anchorRect.left + anchorRect.width / 2}px`;
        notice.style.top = `${anchorRect.bottom + 8}px`;
      }
      protectSurface(notice);

      const loc = resolveCenterLocale();
      const label = doc.createElement('span');
      label.className = 'zapia-manager-copy-feedback-text';
      label.textContent = displayText || tr('chatInfo.copied', {}, loc);

      const dismiss = makeButton(
        tr('notifications.dismiss', {}, loc),
        tr('notifications.dismissCopyTooltip', {}, loc),
        () => dismissNotice(record.id),
      );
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

      const defaultDurationMs = entry.variant === 'copy-feedback'
        ? COPY_FEEDBACK_DURATION_MS
        : meta.kind === 'error'
          ? ERROR_TOAST_DURATION_MS
          : meta.kind === 'warning'
            ? WARNING_TOAST_DURATION_MS
            : INFO_TOAST_DURATION_MS;
      const durationMs = options.durationMs ?? defaultDurationMs;

      const actions = Array.isArray(options.actions) ? options.actions : [];
      const hasActions = actions.length > 0 || Boolean(options.action);
      const record = {
        id,
        message: text,
        meta,
        durationMs,
        variant: entry.variant,
        actions,
        hasActions,
        hovered: false,
        focused: false,
        timer: null,
        element: null,
      };

      record.element = entry.variant === 'copy-feedback'
        ? renderCopyFeedback(record, options)
        : renderToastCard(record, options);

      activeNotices.set(id, record);
      attachNoticeInteractions(record);
      if (entry.variant !== 'copy-feedback') {
        syncToastStack();
      }
      if (canAutoHideRecord(record)) {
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
      onAutoHideInfoChange(autoHideInfo);
      for (const record of activeNotices.values()) {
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
      const hadHistory = history.length > 0;
      const clearedActive = clearAllActiveNotices();
      if (!hadHistory && !clearedActive) return;
      history = [];
      if (drawerOpen) renderDrawer();
      emitStateChange();
    }

    function handleDocumentPointerDown(event) {
      if (!drawerOpen) return;
      const target = event?.target;
      if (target && drawerElement && typeof drawerElement.contains === 'function' && drawerElement.contains(target)) {
        return;
      }
      if (
        target
        && drawerTrigger
        && (target === drawerTrigger || (typeof drawerTrigger.contains === 'function' && drawerTrigger.contains(target)))
      ) {
        return;
      }
      if (target?.closest?.('.zapia-manager-view-options-notifications')) return;
      if (target?.closest?.('.zapia-manager-toast-overflow')) return;
      closeDrawer({ restoreFocus: false });
    }

    function handleDocumentKeyDown(event) {
      if (!drawerOpen || event?.key !== 'Escape' || event.defaultPrevented) return;
      if (doc.querySelector?.('dialog[open]')) return;
      event.preventDefault?.();
      event.stopPropagation?.();
      closeDrawer({ restoreFocus: true });
    }

    function attachDrawerDocumentListeners() {
      if (drawerListenersAttached) return;
      if (typeof doc?.addEventListener !== 'function') return;
      doc.addEventListener('pointerdown', handleDocumentPointerDown, true);
      doc.addEventListener('keydown', handleDocumentKeyDown, true);
      drawerListenersAttached = true;
    }

    function detachDrawerDocumentListeners() {
      if (!drawerListenersAttached) return;
      if (typeof doc?.removeEventListener === 'function') {
        doc.removeEventListener('pointerdown', handleDocumentPointerDown, true);
        doc.removeEventListener('keydown', handleDocumentKeyDown, true);
      }
      drawerListenersAttached = false;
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
      detachDrawerDocumentListeners();
      const previousTrigger = drawerTrigger;
      drawerTrigger = null;
      if (!drawerOpen) return;
      const opener = lastDrawerOpener;
      lastDrawerOpener = null;
      drawerOpen = false;
      drawerElement?.remove();
      drawerElement = null;
      emitStateChange();
      if (restoreFocus) {
        restoreDrawerFocus(previousTrigger ?? opener);
      }
    }

    function openDrawer({ focusOnOpen = true, trigger = null, returnFocusTo = null, opener = null } = {}) {
      if (isDisposed() || !doc?.body) return;
      const explicitTrigger = returnFocusTo ?? trigger ?? opener ?? null;
      if (drawerOpen) {
        if (explicitTrigger) {
          drawerTrigger = explicitTrigger;
          lastDrawerOpener = explicitTrigger.isConnected ? explicitTrigger : null;
        }
        renderDrawer({ focusOnOpen });
        return;
      }
      const active = doc.activeElement ?? null;
      const candidateOpener = explicitTrigger ?? (active && active !== doc.body ? active : null);
      lastDrawerOpener = candidateOpener?.isConnected ? candidateOpener : null;
      drawerTrigger = candidateOpener;
      drawerOpen = true;
      attachDrawerDocumentListeners();
      renderDrawer({ focusOnOpen });
      emitStateChange();
    }

    function renderDrawer({ focusOnOpen = false, locale = null } = {}) {
      if (isDisposed() || !doc?.body || !drawerOpen) return;
      const loc = resolveCenterLocale(locale);
      if (!drawerElement || !drawerElement.isConnected) {
        drawerElement = createManagedSurface('section', {
          className: 'zapia-manager-notification-drawer',
          lang: loc,
          doc,
        });
        drawerElement.id = DRAWER_ID;
        drawerElement.tabIndex = -1;
        drawerElement.setAttribute('aria-label', tr('notifications.drawerLabel', {}, loc));
        protectSurface(drawerElement);
        drawerElement.addEventListener('keydown', (event) => {
          if (event.key !== 'Escape' || event.defaultPrevented) return;
          if (doc.querySelector?.('dialog[open]')) return;
          event.preventDefault();
          event.stopPropagation();
          closeDrawer({ restoreFocus: true });
        });
        doc.body.append(drawerElement);
      } else {
        drawerElement.setAttribute('aria-label', tr('notifications.drawerLabel', {}, loc));
      }

      positionDrawer(drawerElement);
      const activeElement = doc.activeElement;
      const focusWasInDrawer = Boolean(
        activeElement && (activeElement === drawerElement || drawerElement.contains?.(activeElement)),
      );
      const focusedControl = !focusWasInDrawer ? null
        : activeElement.classList?.contains('zapia-manager-drawer-clear') ? 'clear'
          : activeElement.classList?.contains('zapia-manager-drawer-close') ? 'close'
            : activeElement.classList?.contains('zapia-manager-auto-hide-switch') ? 'switch'
              : activeElement === drawerElement ? 'drawer'
                : 'other';
      drawerElement.replaceChildren();

      const header = doc.createElement('div');
      header.className = 'zapia-manager-drawer-header';
      const title = doc.createElement('h2');
      title.textContent = tr('notifications.heading', {}, loc);
      const headerActions = doc.createElement('div');
      headerActions.className = 'zapia-manager-drawer-header-actions';
      const clearButton = makeButton(
        tr('notifications.clear', {}, loc),
        tr('notifications.clearTooltip', {}, loc),
        clearHistory,
      );
      clearButton.classList.add('zapia-manager-drawer-clear');
      clearButton.disabled = history.length === 0 && activeNotices.size === 0;
      const closeLabelText = tr('notifications.close', {}, loc);
      const closeButton = makeButton(
        closeLabelText,
        tr('notifications.closeTooltip', {}, loc),
        () => closeDrawer({ restoreFocus: true }),
      );
      closeButton.classList.add('zapia-manager-drawer-close');
      const closeIcon = createNotificationIcon(doc, 'close');
      const closeLabel = doc.createElement('span');
      closeLabel.textContent = closeLabelText;
      closeButton.replaceChildren(closeIcon, closeLabel);
      headerActions.append(clearButton, closeButton);
      header.append(title, headerActions);

      const autoHideText = tr('settings.autoHideInfo', {}, loc);
      const controls = doc.createElement('div');
      controls.className = 'zapia-manager-drawer-controls';
      const toggleLabel = doc.createElement('span');
      toggleLabel.className = 'zapia-manager-drawer-toggle-label';
      toggleLabel.textContent = autoHideText;
      const toggleSwitch = makeButton('', autoHideText, () => setAutoHideInfo(!autoHideInfo));
      toggleSwitch.classList.add('zapia-manager-auto-hide-switch');
      toggleSwitch.setAttribute('role', 'switch');
      toggleSwitch.setAttribute('aria-checked', String(autoHideInfo));
      toggleSwitch.setAttribute('aria-label', autoHideText);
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
        empty.textContent = tr('notifications.empty', {}, loc);
        list.append(empty);
      } else {
        const nowMs = now();
        const drawerTr = (key, vars = {}) => tr(key, vars, loc);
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
          const severityKey = item.kind === 'error'
            ? 'notifications.severityError'
            : item.kind === 'warning'
              ? 'notifications.severityWarning'
              : 'notifications.severityInfo';
          severity.textContent = drawerTr(severityKey);
          const time = doc.createElement('span');
          time.className = 'zapia-manager-drawer-time';
          time.textContent = formatNotificationTime(item.timestamp, nowMs, drawerTr);
          metaRow.append(severity, time);

          content.append(text, metaRow);
          row.append(icon, content);
          list.append(row);
        }
      }

      drawerElement.append(header, controls, list);
      const firstEnabledControl = (!clearButton.disabled ? clearButton : null)
        ?? (!toggleSwitch.disabled ? toggleSwitch : null)
        ?? drawerElement;
      if (focusOnOpen) {
        firstEnabledControl.focus?.();
      } else if (focusWasInDrawer) {
        if (focusedControl === 'clear') {
          (!clearButton.disabled ? clearButton : !toggleSwitch.disabled ? toggleSwitch : drawerElement).focus?.();
        } else if (focusedControl === 'close') {
          (!closeButton.disabled ? closeButton : drawerElement).focus?.();
        } else if (focusedControl === 'switch') {
          (!toggleSwitch.disabled ? toggleSwitch : drawerElement).focus?.();
        } else if (focusedControl === 'drawer') {
          drawerElement.focus?.();
        } else {
          firstEnabledControl.focus?.();
        }
      }
    }

    function syncLocale(locale = activeLocale(doc)) {
      if (isDisposed()) return;
      const resolvedLang = normalizeLocaleTag(locale) ?? activeLocale(doc);
      syncedLocale = resolvedLang;
      for (const surface of [politeRegion, assertiveRegion, toastContainer, toastStack, drawerElement]) {
        if (surface && surface.isConnected !== false) {
          setSurfaceLangAttribute(surface, resolvedLang);
        }
      }
      if (toastStack && toastStack.isConnected) {
        toastStack.setAttribute('aria-label', tr('notifications.regionLabel', {}, resolvedLang));
      }
      if (drawerElement && drawerElement.isConnected) {
        drawerElement.setAttribute('aria-label', tr('notifications.drawerLabel', {}, resolvedLang));
      }
      for (const record of activeNotices.values()) {
        const el = record.element;
        if (!el || !el.isConnected) continue;
        if (record.variant === 'copy-feedback') {
          setSurfaceLangAttribute(el, resolvedLang);
          const dismissBtn = el.querySelector?.('.zapia-manager-copy-feedback-dismiss')
            ?? el.findAll?.((node) => node.classList?.contains('zapia-manager-copy-feedback-dismiss'))?.[0];
          if (dismissBtn) {
            const label = tr('notifications.dismiss', {}, resolvedLang);
            const tip = tr('notifications.dismissCopyTooltip', {}, resolvedLang);
            dismissBtn.textContent = label;
            setButtonTooltip(dismissBtn, tip);
          }
        } else {
          const dismissBtn = el.querySelector?.('.zapia-manager-toast-dismiss')
            ?? el.findAll?.((node) => node.classList?.contains('zapia-manager-toast-dismiss'))?.[0];
          if (dismissBtn) {
            const label = tr('notifications.dismiss', {}, resolvedLang);
            const tip = tr('notifications.dismissTooltip', {}, resolvedLang);
            dismissBtn.textContent = label;
            setButtonTooltip(dismissBtn, tip);
          }
        }
      }
      if (toastContainer && toastStack) {
        syncToastStack(resolvedLang);
      }
      if (drawerOpen && drawerElement && drawerElement.isConnected) {
        renderDrawer({ focusOnOpen: false, locale: resolvedLang });
      }
    }

    function refreshLocale(locale = activeLocale(doc)) {
      syncLocale(locale);
    }

    const localeSyncListener = { doc, sync: syncLocale };
    managedSurfaceLocaleListeners.add(localeSyncListener);
    function toggleDrawer(options = {}) {
      if (drawerOpen) {
        closeDrawer({ restoreFocus: true });
      } else {
        openDrawer({ focusOnOpen: true, ...options });
      }
    }

    function dispose() {
      managedSurfaceLocaleListeners.delete(localeSyncListener);
      detachDrawerDocumentListeners();
      for (const id of announcementTimers) clearTimeoutFn(id);
      announcementTimers.clear();
      for (const record of [...activeNotices.values()]) {
        record.timer?.cancel();
        record.element?.remove();
      }
      activeNotices.clear();
      activeCopyNoticeId = null;
      lastDrawerOpener = null;
      drawerOpen = false;
      drawerTrigger = null;
      drawerElement?.remove();
      drawerElement = null;
      toastControls?.remove();
      toastControls = null;
      toastContainer?.remove();
      toastContainer = null;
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
      hasActiveNotice: (id) => activeNotices.has(id),
      refreshLocale,
      dismissAll,
      setAutoHideInfo,
      clearHistory,
      openDrawer,
      toggleDrawer,
      closeDrawer,
      syncLocale,
      dispose,
      getState: () => {
        const toastRecords = getActiveToastRecords();
        const visibleToastCount = Math.min(toastRecords.length, MAX_VISIBLE_TOASTS);
        return {
          mounted,
          drawerOpen,
          autoHideInfo,
          historyCount: history.length,
          historyVersion,
          activeCount: activeNotices.size,
          visibleToastCount,
          overflowCount: Math.max(0, toastRecords.length - visibleToastCount),
        };
      },
      getHistory: () => history.map((entry) => ({ ...entry })),
      getRegions: () => ({ politeRegion, assertiveRegion, toastContainer, toastControls, toastStack, drawerElement }),
    };
  }

  const SIDEBAR_STYLES = `
      .zapia-manager-sidebar,
      .zapia-manager-row-menu,
      .zapia-manager-settings,
      .zapia-manager-chat-id,
      .zapia-manager-notification-drawer,
      .zapia-manager-toast-stack,
      .zapia-manager-chat-info-copy-feedback {
        color-scheme: dark;
        --zm-surface: #181919;
        --zm-surface-elevated: #1e2020;
        --zm-surface-field: #242828;
        --zm-surface-hover: #2a2e2e;
        --zm-text-muted: #a4abaa;
        --zm-border-control: #788582;
        --zm-border-danger: #ff7a6e;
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
      .zapia-manager-sidebar [hidden] { display: none !important; }
      .zapia-manager-sidebar.is-minimized { height: auto !important; overflow: visible; border: 0; border-right: 1px solid transparent; background: transparent; pointer-events: none !important; }
      .zapia-manager-sidebar.is-minimized .zapia-manager-panel-heading { justify-content: flex-end; }
      .zapia-manager-sidebar.is-minimized .zapia-manager-panel-heading-copy,
      .zapia-manager-sidebar.is-minimized .zapia-manager-settings-trigger { display: none; }
      .zapia-manager-sidebar.is-minimized .zapia-manager-panel-heading-actions,
      .zapia-manager-sidebar.is-minimized .zapia-manager-minimize-trigger { pointer-events: auto !important; }
      .zapia-manager-panel-heading-copy { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
      .zapia-manager-panel-heading-copy h2 { margin: 0; font-size: 13px; font-weight: 600; color: #f2f3f3; line-height: inherit; }
      .zapia-manager-panel-heading-copy span { font-size: 11px; color: #a4abaa; }
      .zapia-manager-panel-heading { flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 2px 22px 14px 12px; min-block-size: 32px; }
      .zapia-manager-panel-heading-actions { display: flex; align-items: center; gap: 4px; flex: 0 0 auto; }
      .zapia-manager-filters { flex: 0 0 auto; display: flex; flex-direction: column; gap: 6px; padding: 0 10px 8px; border-bottom: 1px solid #292b2b; }
      .zapia-manager-search-row { display: flex; align-items: center; gap: 6px; min-inline-size: 0; }
      .zapia-manager-search-field { position: relative; flex: 1 1 auto; display: flex; align-items: center; min-inline-size: 0; }
      .zapia-manager-progress-banner { flex: 0 0 auto; display: flex; flex-direction: column; gap: 6px; padding: 8px 12px; background: #19312d; border-bottom: 1px solid #294641; color: #e3f5f1; font-size: 12px; }
      .zapia-manager-progress-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-inline-size: 0; }
      .zapia-manager-progress-text { flex: 1 1 auto; min-inline-size: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
      .zapia-manager-progress-cancel { flex: 0 0 auto; min-block-size: 22px; padding: 2px 8px; border-radius: 5px; border: 1px solid var(--zm-border-control); background: #181919; color: #cbd4dc; font-size: 11px; line-height: 1.2; }
      .zapia-manager-progress-cancel:hover:not(:disabled) { background: #262b2b; color: #f2f3f3; border-color: var(--zm-border-hover, var(--zm-border-control)); }
      .zapia-manager-progress-track { inline-size: 100%; block-size: 3px; border-radius: 999px; background: #293635; overflow: hidden; }
      .zapia-manager-progress-bar { block-size: 100%; inline-size: 40%; border-radius: 999px; background: #14b8a6; transition: width 160ms ease; }
      .zapia-manager-progress-bar.is-indeterminate { inline-size: 42%; animation: zapia-manager-progress-slide 1.2s ease-in-out infinite; }
      .zapia-manager-sidebar.is-animations-paused .zapia-manager-progress-bar.is-indeterminate { animation: none; }
      @media (prefers-reduced-motion: reduce) { .zapia-manager-progress-bar.is-indeterminate { animation: none; } }
      @keyframes zapia-manager-progress-slide { 0% { transform: translateX(-100%); } 100% { transform: translateX(260%); } }
      .zapia-manager-button { border: 1px solid var(--zm-border-control); border-radius: 6px; background: transparent; color: inherit; cursor: pointer; font: inherit; min-block-size: 28px; padding: 4px 7px; pointer-events: auto !important; }
      .zapia-manager-button:hover:not(:disabled) { background: var(--zm-surface-hover); }
      .zapia-manager-button:disabled { opacity: .45; cursor: default; }
      .zapia-manager-settings-trigger, .zapia-manager-minimize-trigger { display: inline-flex; align-items: center; justify-content: center; border: 0; font-size: 13px; color: #b3baba; padding: 0; inline-size: 24px; block-size: 24px; min-inline-size: 24px; min-block-size: 24px; line-height: 1; }
      .zapia-manager-filter-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; min-inline-size: 0; }
      .zapia-manager-filter-unread-group { display: inline-flex; align-items: center; gap: 5px; max-inline-size: 100%; }
      .zapia-manager-filter-separator { inline-size: 1px; block-size: 14px; background: #373b3b; flex: 0 0 auto; }
      .zapia-manager-filter { display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-inline-size: 0; max-inline-size: 100%; font-size: 11px; line-height: 1.2; min-block-size: 24px; padding: 3px 8px; border-radius: 999px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .zapia-manager-filter.is-active { background: #1e5b50; border-color: #5eead4; color: #f4fffe; font-weight: 700; box-shadow: inset 0 0 0 1px #5eead4, inset 0 -2px 0 0 #99f6e4; }
      .zapia-manager-filter.is-active:hover:not(:disabled) { background: #246d60; border-color: #71f8e4; }
      .zapia-manager-search-input { box-sizing: border-box; inline-size: 100%; min-inline-size: 0; min-block-size: 26px; border: 1px solid var(--zm-border-control); border-radius: 6px; background: var(--zm-surface-field); color: inherit; font: 12px/1.35 Inter, system-ui, sans-serif; padding: 4px 26px 4px 8px; }
      .zapia-manager-search-input::placeholder { color: var(--zm-text-muted); opacity: 1; }
      .zapia-manager-search-clear { position: absolute; inset-inline-end: 2px; border: 0; background: transparent; color: #a4abaa; min-block-size: 24px; min-inline-size: 24px; padding: 0; font-size: 13px; line-height: 1; display: inline-flex; align-items: center; justify-content: center; }
      .zapia-manager-search-clear[hidden] { display: none; }
      .zapia-manager-search-clear:hover:not(:disabled) { color: #f2f3f3; background: #333838; }
      .zapia-manager-refresh { flex: 0 0 auto; min-block-size: 26px; min-inline-size: 28px; padding: 3px 6px; }
      .zapia-manager-view-options { flex: 0 0 auto; padding: 0 12px 4px; border-bottom: 1px solid #292b2b; font-size: 11px; color: #cbd4dc; }
      .zapia-manager-view-options summary { box-sizing: border-box; cursor: pointer; min-block-size: 24px; padding: 4px 0; line-height: 16px; color: #b3baba; user-select: none; }
      .zapia-manager-view-options label { box-sizing: border-box; display: flex; align-items: center; gap: 7px; min-block-size: 24px; padding: 3px 0; line-height: 1.3; cursor: pointer; }
      .zapia-manager-view-options label:has(input:disabled) { opacity: .5; cursor: default; }
      .zapia-manager-view-options input { flex: 0 0 auto; inline-size: 14px; block-size: 14px; margin: 0; accent-color: #32bfa6; }
      .zapia-manager-view-options-note { margin: 4px 0 3px; color: #a4abaa; font-size: 11px; line-height: 1.3; }
      .zapia-manager-view-options-note[hidden] { display: none; }
      .zapia-manager-view-options-notifications { display: block; inline-size: 100%; margin: 6px 0 4px; text-align: left; font-size: 11px; min-block-size: 26px; padding: 4px 8px; }
      .zapia-manager-selection-bar {
        flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 4px 12px; border-bottom: 1px solid #292b2b; background: var(--zm-surface-elevated);
        font-size: 11px; color: #cbd4dc; min-block-size: 28px; box-sizing: border-box;
      }
      .zapia-manager-select-all {
        display: inline-flex; align-items: center; gap: 7px; min-block-size: 24px;
        cursor: pointer; user-select: none; color: #f2f3f3; font-weight: 500;
      }
      .zapia-manager-select-all:has(input:disabled) { opacity: .5; cursor: default; }
      .zapia-manager-select-all input { flex: 0 0 auto; inline-size: 14px; block-size: 14px; margin: 0; accent-color: #32bfa6; }
      .zapia-manager-selection-count { flex: 0 0 auto; color: #a4abaa; font-size: 11px; }
      .zapia-manager-chat-list { flex: 1 1 auto; min-block-size: 0; overflow: auto; overscroll-behavior: contain; margin: 0; padding: 4px 6px 8px; list-style: none; scrollbar-width: thin; scrollbar-color: #4e5553 transparent; }
      .zapia-manager-chat-option { display: flex; align-items: center; gap: 4px; margin: 0; padding: 2px 4px; min-inline-size: 0; border-radius: 7px; user-select: text; }
      .zapia-manager-chat-option:hover, .zapia-manager-chat-option.is-current { background: var(--zm-surface-hover); }
      .zapia-manager-chat-option.is-current { box-shadow: inset 3px 0 0 0 #32bfa6; }
      .zapia-manager-chat-option.is-current .zapia-manager-chat-title { font-weight: 700; }
      .zapia-manager-chat-option.is-working { background: #252b2b; }
      .zapia-manager-chat-option.is-working .zapia-manager-chat-title { color: #4fdbc8; }
      .zapia-manager-row-status { flex: 0 0 auto; font-size: 11px; color: #a4abaa; white-space: nowrap; }
      .zapia-manager-chat-select { flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; inline-size: 24px; block-size: 24px; cursor: pointer; }
      .zapia-manager-chat-select:has(input:disabled) { cursor: default; }
      .zapia-manager-chat-option input { flex: 0 0 auto; inline-size: 14px; block-size: 14px; margin: 0; accent-color: #32bfa6; }
      .zapia-manager-chat-title { flex: 1 1 auto; min-inline-size: 0; text-align: left; border: 0; padding: 8px 0; overflow-wrap: anywhere; user-select: text; font-size: 12px; line-height: 1.4; }
      .zapia-manager-chat-title:hover:not(:disabled) { background: transparent; }
      .zapia-manager-unread { flex: 0 0 auto; min-inline-size: 18px; padding: 0 6px; border-radius: 9px; background: var(--zm-badge-bg); color: var(--zm-badge-fg); font-size: 11px; font-weight: 700; line-height: 18px; text-align: center; box-sizing: border-box; }
      .zapia-manager-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); clip-path: inset(50%); white-space: nowrap; border: 0; }
      .zapia-manager-unread-filter { color: #6bd8cb; }
      .zapia-manager-unread-filter.is-active { color: #e9fffa; }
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
      .zapia-manager-row-menu button.is-danger { color: #f28b82; margin-top: 2px; border-top: 1px solid #333737; border-radius: 0 0 5px 5px; }
      .zapia-manager-row-menu button.is-danger:hover:not(:disabled),
      .zapia-manager-row-menu button.is-danger:focus { background: #4a2222; }
      .zapia-manager-empty { display: flex; flex-direction: column; gap: 8px; padding: 14px 10px; color: #a4abaa; }
      .zapia-manager-empty-title { margin: 0; color: #f2f3f3; font-size: 12px; font-weight: 600; line-height: 1.4; }
      .zapia-manager-empty-detail { margin: 0; color: #a4abaa; font-size: 12px; line-height: 1.45; overflow-wrap: anywhere; }
      .zapia-manager-empty-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 2px; }
      .zapia-manager-empty-action { font-size: 12px; color: #f2f3f3; background: var(--zm-surface-elevated); min-block-size: 28px; padding: 4px 9px; }
      .zapia-manager-panel-actions { flex: 0 0 auto; display: grid; grid-template-columns: 1fr 1fr; gap: 5px; padding: 8px; border-top: 1px solid #292b2b; font-size: 11px; }
      .zapia-manager-panel-actions button.is-danger { color: #f28b82; border-color: var(--zm-border-danger); background: rgba(121, 0, 7, 0.22); }
      .zapia-manager-panel-actions button.is-danger:hover:not(:disabled) { background: rgba(121, 0, 7, 0.38); }
      .zapia-manager-settings { z-index: 2147483647; inline-size: min(360px, calc(100vw - 32px)); max-block-size: calc(100vh - 32px); overflow-y: auto; border: 1px solid var(--zm-border-control); border-radius: 10px; background: var(--zm-surface); color: #f2f3f3; box-shadow: 0 16px 40px #0008; font: 14px/1.35 Inter, system-ui, sans-serif; }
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
      .zapia-manager-dialog-feedback-actions { margin-top: 8px; }
      .zapia-manager-dialog-feedback-actions[hidden] { display: none; }
      .zapia-manager-dialog-status { color: #9be7d8; }
      .zapia-manager-dialog-status.zapia-manager-toast-warning { color: #f0b65a; }
      .zapia-manager-dialog-status:not(:empty) { padding: 6px 8px; border-radius: 5px; background: #163832; border: 1px solid #32bfa6; }
      .zapia-manager-dialog-status.zapia-manager-toast-warning:not(:empty) { background: #3a2e12; border-color: #f0b65a; }
      .zapia-manager-dialog-alert { color: #ffd6d6; font-weight: 600; }
      .zapia-manager-dialog-alert:not(:empty) { padding: 6px 8px; border-radius: 5px; background: #3b1818; border: 1px solid #f28b82; }
      .zapia-manager-settings-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 7px; margin-top: 14px; }
      .zapia-manager-settings-notifications { justify-self: start; font-size: 12px; }
      .zapia-manager-settings-hidden-section { margin-top: 14px; padding-top: 10px; border-top: 1px solid #373b3b; }
      .zapia-manager-settings-hidden-section h3 { margin: 0 0 8px; font-size: 13px; color: #f0b65a; }
      .zapia-manager-settings-hidden-list { display: grid; gap: 6px; max-block-size: 140px; overflow: auto; }
      .zapia-manager-settings-hidden-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; padding: 3px 0; border-bottom: 1px dashed #2a2e2e; }
      .zapia-manager-settings-hidden-row span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-inline-size: 200px; }
      .zapia-manager-settings-backup-section { margin-top: 14px; padding-top: 10px; border-top: 1px solid #373b3b; }
      .zapia-manager-settings-backup-section h3 { margin: 0 0 6px; font-size: 13px; color: #f0b65a; }
      .zapia-manager-settings-backup-summary { margin: 0 0 8px; font-size: 12px; color: #cbd4dc; line-height: 1.4; }
      .zapia-manager-settings-backup-warning { margin: 0 0 8px; font-size: 12px; color: #ffd6d6; line-height: 1.4; padding: 6px 8px; border-radius: 5px; background: #3b1818; border: 1px solid #f28b82; }
      .zapia-manager-settings-backup-actions { display: flex; flex-wrap: wrap; gap: 7px; }
      .zapia-manager-toast-container {
        position: fixed; z-index: 2147483647 !important; right: 16px; bottom: 16px;
        display: flex; flex-direction: column; gap: 6px;
        inline-size: min(340px, calc(100vw - 32px));
        pointer-events: none;
      }
      .zapia-manager-toast-controls {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        box-sizing: border-box; inline-size: 100%; padding: 6px 10px;
        border-radius: 8px; border: 1px solid #3c4947;
        background: #1b1b1f; color: #e3e2e6;
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.28);
        font: 11px/1.3 Inter, system-ui, sans-serif;
        pointer-events: auto !important;
      }
      .zapia-manager-toast-overflow {
        border: 0; background: transparent; padding: 2px 6px; min-block-size: 24px;
        border-radius: 6px; color: #4fdbc8; font-size: 12px; font-weight: 500;
      }
      .zapia-manager-toast-overflow:hover:not(:disabled) { background: #292a2d; color: #71f8e4; }
      .zapia-manager-toast-overflow:focus-visible { outline: 2px solid #4fdbc8; outline-offset: 2px; }
      .zapia-manager-toast-dismiss-all {
        border: 0; background: transparent; padding: 2px 6px; min-block-size: 24px;
        border-radius: 6px; color: #c6c6cc; font-size: 12px; font-weight: 500;
      }
      .zapia-manager-toast-dismiss-all:hover:not(:disabled) { background: #292a2d; color: #e3e2e6; }
      .zapia-manager-toast-dismiss-all:focus-visible { outline: 2px solid #4fdbc8; outline-offset: 2px; }
      .zapia-manager-toast-stack {
        display: flex; flex-direction: column; gap: 6px;
        inline-size: 100%;
        pointer-events: none;
      }
      .zapia-manager-toast {
        display: flex; align-items: flex-start; justify-content: space-between; gap: 8px;
        box-sizing: border-box; inline-size: 100%; padding: 8px 10px;
        border-radius: 8px; border: 1px solid #46464c;
        background: #1f1f23; color: #e3e2e6;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
        font: 12px/1.35 Inter, system-ui, sans-serif;
        pointer-events: auto !important;
      }
      .zapia-manager-toast:focus-visible { outline: 2px solid #e3e2e6; outline-offset: 2px; }
      .zapia-manager-toast:empty { padding: 0; border: 0; margin: 0; max-block-size: 0; overflow: hidden; opacity: 0; pointer-events: none !important; }
      .zapia-manager-toast-error { background: #790007; border-color: #ff7a6e; color: #ffdad6; }
      .zapia-manager-toast-warning { background: #5a3200; border-color: #ffb77d; color: #ffdcc3; }
      .zapia-manager-toast-info { background: #1f1f23; border-color: #46464c; color: #e3e2e6; }
      .zapia-manager-toast-body { display: flex; align-items: flex-start; gap: 8px; min-inline-size: 0; flex: 1 1 auto; }
      .zapia-manager-toast-message { margin: 0; overflow-wrap: anywhere; }
      .zapia-manager-toast-action.is-warning { background: rgba(217, 119, 7, 0.25); border-color: #ffb77d; color: #ffdcc3; }
      .zapia-manager-toast-action.is-warning:hover:not(:disabled) { background: rgba(217, 119, 7, 0.38); }
      .zapia-manager-toast-action.is-danger { background: rgba(147, 0, 10, 0.45); border-color: #ff7a6e; color: #ffdad6; }
      .zapia-manager-notification-icon { flex: 0 0 auto; margin-top: 2px; }
      .zapia-manager-toast-content { display: flex; flex-direction: column; gap: 8px; min-inline-size: 0; flex: 1 1 auto; }
      .zapia-manager-toast-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; flex: 0 0 auto; }
      .zapia-manager-toast-action {
        flex: 0 0 auto; min-block-size: 26px; padding: 3px 10px; border-radius: 6px;
        font-size: 12px; font-weight: 500;
        background: #292a2d; border-color: var(--zm-border-control); color: #e3e2e6;
      }
      .zapia-manager-toast-action:hover:not(:disabled) { background: #35373c; color: #fff; }
      .zapia-manager-toast-action:focus-visible { outline: 2px solid var(--zm-focus-ring); outline-offset: 2px; }
      .zapia-manager-toast-action-warning { background: rgba(217, 119, 7, 0.25); border-color: #ffb77d; color: #ffdcc3; }
      .zapia-manager-toast-action-warning:hover:not(:disabled) { background: rgba(217, 119, 7, 0.42); color: #fff; }
      .zapia-manager-toast-warning .zapia-manager-toast-action {
        background: rgba(18, 19, 22, 0.35); border-color: #ffdcc3; color: #fff4eb;
      }
      .zapia-manager-toast-warning .zapia-manager-toast-action:hover:not(:disabled) { background: rgba(18, 19, 22, 0.55); }
      .zapia-manager-toast-dismiss {
        flex: 0 0 auto; min-block-size: 24px; padding: 2px 8px; border-radius: 6px;
        font-size: 11px; font-weight: 500;
        border-color: var(--zm-border-control); color: #c6c6cc; background: transparent;
      }
      .zapia-manager-toast-dismiss:hover:not(:disabled) { background: #292a2d; color: #e3e2e6; }
      .zapia-manager-toast-error .zapia-manager-toast-dismiss {
        background: rgba(18, 19, 22, 0.25); border-color: #ff7a6e; color: #ffdad6;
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
        min-block-size: 24px; min-inline-size: 24px; padding: 2px 7px; border-radius: 999px;
        border-color: #44c29d; background: rgba(0, 0, 0, 0.18);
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
      .zapia-manager-drawer-header-actions { display: flex; align-items: center; gap: 6px; flex: 0 0 auto; }
      .zapia-manager-drawer-clear {
        border: 0; min-block-size: 26px; padding: 4px 8px; border-radius: 6px;
        color: #c6c6cc; font-size: 12px; font-weight: 500;
      }
      .zapia-manager-drawer-clear:hover:not(:disabled) { background: #292a2d; color: #e3e2e6; }
      .zapia-manager-drawer-close {
        display: inline-flex; align-items: center; gap: 4px;
        min-block-size: 26px; padding: 4px 10px; border-radius: 6px;
        border: 1px solid var(--zm-border-control); background: #292a2d; color: #e3e2e6;
        font-size: 12px; font-weight: 500;
      }
      .zapia-manager-drawer-close .zapia-manager-notification-icon { margin-top: 0; inline-size: 14px; block-size: 14px; }
      .zapia-manager-drawer-close:hover:not(:disabled) { background: #343538; color: #f2f3f3; }
      .zapia-manager-drawer-close:focus-visible { outline: 2px solid #4fdbc8; outline-offset: 2px; }
      .zapia-manager-drawer-controls {
        display: flex; align-items: center; justify-content: space-between; gap: 12px;
        padding: 10px 16px; border-bottom: 1px solid #46464c; background: #1f1f23;
      }
      .zapia-manager-drawer-toggle-label { font-size: 12px; color: #c6c6cc; }
      .zapia-manager-auto-hide-switch {
        position: relative; box-sizing: border-box; display: inline-flex; align-items: center;
        inline-size: 40px; block-size: 24px; min-block-size: 24px; padding: 3px;
        border-radius: 999px; border: 1px solid var(--zm-border-control); background: #121316;
      }
      .zapia-manager-auto-hide-switch.is-checked { background: #24443d; border-color: #34a38d; }
      .zapia-manager-auto-hide-thumb {
        display: block; inline-size: 16px; block-size: 16px; border-radius: 999px;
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
      .zapia-manager-drawer-time { color: #a4abaa; font-weight: 500; }
      flt-semantics[role="group"], flt-semantics[role="group"] * {
        -webkit-user-select: text !important; user-select: text !important;
      }
      .zapia-manager-chat-id { position: fixed; z-index: 2147483647 !important; display: flex; overflow: hidden; max-inline-size: min(420px, calc(100vw - 32px)); border: 1px solid #31b8a4; border-radius: 999px; background: #1f554e; box-shadow: 0 2px 0 #000; pointer-events: auto !important; }
      .zapia-manager-chat-id-apply, .zapia-manager-chat-id-dismiss { border: 0; background: transparent; color: #fff; font: 600 14px system-ui, sans-serif; cursor: pointer; }
      .zapia-manager-chat-id-apply { overflow: hidden; padding: 8px 12px; text-overflow: ellipsis; white-space: nowrap; }
      .zapia-manager-chat-id-apply:disabled { cursor: wait; opacity: .6; }
      .zapia-manager-chat-id-dismiss { flex: 0 0 32px; border-inline-start: 1px solid rgba(255,255,255,.28); font-size: 22px; line-height: 1; }
      .zapia-manager-chat-id-dismiss:hover, .zapia-manager-chat-id-dismiss:focus-visible { background: rgba(0,0,0,.22); }
      :is(.zapia-manager-sidebar, .zapia-manager-row-menu, .zapia-manager-settings, .zapia-manager-notification-drawer, .zapia-manager-toast-stack, .zapia-manager-chat-info-copy-feedback) :is(button, input, textarea, summary):focus-visible { outline: 2px solid var(--zm-focus-ring); outline-offset: 2px; }
      .zapia-manager-settings select:focus-visible { outline: 2px solid var(--zm-focus-ring); outline-offset: 2px; }
      :is(.zapia-manager-chat-id-apply, .zapia-manager-chat-id-dismiss):focus-visible { outline: 2px solid var(--zm-focus-ring-on-accent); outline-offset: -2px; box-shadow: inset 0 0 0 4px var(--zm-focus-ring-contrast); }
      .zapia-manager-stale-notice { flex: 0 0 auto; display: flex; align-items: center; gap: 8px; padding: 6px 8px; font-size: 11px; background: #3a2e12; color: #f0d9a0; border-bottom: 1px solid #292b2b; }
      .zapia-manager-stale-notice span { flex: 1; min-width: 0; }
      .zapia-manager-copy-context { grid-column: 1 / -1; }
      .zapia-manager-settings input[type="checkbox"] { inline-size: auto; justify-self: start; accent-color: #32bfa6; margin-top: 2px; }
      .zapia-manager-settings .zapia-manager-settings-checkbox { display: flex; align-items: flex-start; gap: 8px; cursor: pointer; }
      .zapia-manager-context-dialog { inline-size: min(640px, calc(100vw - 32px)); }
      .zapia-manager-context-label { display: block; margin-bottom: 6px; color: #cbd4dc; font-size: 12px; }
      .zapia-manager-context-text { box-sizing: border-box; inline-size: 100%; block-size: min(50vh, 320px); border: 1px solid var(--zm-border-control); border-radius: 5px; background: var(--zm-surface-field); color: #f2f3f3; font: 12px/1.4 ui-monospace, monospace; padding: 8px; resize: none; }
      .zapia-manager-confirm-dialog { inline-size: min(380px, calc(100vw - 32px)); padding: 20px; }
      .zapia-manager-confirm-description { margin: 0 0 12px; color: #bbcac6; font-size: 13px; line-height: 1.45; }
      .zapia-manager-confirm-list { list-style: none; margin: 0 0 14px; padding: 10px 12px; display: grid; gap: 6px; max-block-size: 160px; overflow-y: auto; overscroll-behavior: contain; border-radius: 8px; border: 1px solid var(--zm-border-control); background: var(--zm-surface-field); }
      .zapia-manager-confirm-item { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #e3e2e4; min-inline-size: 0; }
      .zapia-manager-confirm-item-icon { flex: 0 0 auto; font-size: 12px; opacity: 0.8; }
      .zapia-manager-confirm-item-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .zapia-manager-confirm-more { font-size: 12px; color: #a4abaa; padding-top: 2px; }
      .zapia-manager-button-danger { background: #93000a; border-color: var(--zm-border-danger); color: #ffdad6; font-weight: 600; }
      .zapia-manager-button-danger:hover:not(:disabled) { background: #b31217; color: #fff; }
      .zapia-manager-button-cancel { background: #292a2c; border-color: var(--zm-border-control); color: #e3e2e4; font-weight: 500; }
      .zapia-manager-button-cancel:hover:not(:disabled) { background: #343537; }
    `;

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
    isValidThreadId,
    threadMessagesUrl,
    MAX_VISIBLE_TOASTS,
    createPausableTimer,
    formatNotificationHistoryLabel,
    createNotificationCenter,
    safeDomId,
    findControlByFocusKey,
    captureFocusSnapshot,
    resolveFocusTargetKey,
    restoreFocusSnapshot,
    createAriaMenuController,
    chatInfoCopyButtonPosition,
    normalizeSpace,
    stripManagedPrefix,
    hasManagedPrefix,
    withPrefix,
    isHoverActionLabel,
    isMenuButtonLabel,
    isChatHeaderControl,
    selectNativeRenameInput,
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
    sidebarLayoutState,
    safeProfileTop,
    isFooterProfileButtonRect,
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
    dedupeSemanticLabel,
    filterChatsByQuery,
    createChatListMerger,
    mergeChatList,
    catalogueView,
    filterChipDefinitions,
    pinnedBetweenSections,
    excludeHiddenChats,
    formatCauseList,
    describeEmptyChatListState,
    formatPanelSummaryText,
    threadListFromPages,
    extractThreadLabelFromPayload,
    threadLabelRequest,
    pageCursorsForThreadIds,
    updateCachedThreadLabel,
    findStaleThreadIds,
    mergeUnreadCounts,
    parseReplyStatus,
    HOST_SELECTORS,
    RADAR_PROMPT_PATTERN,
    mergeMessagePages,
    formatChatContext,
    hasIntactTail,
    isRecentUntitledThread,
    untitledPageCursors,
    threadListSignature,
    titleFromCacheText,
    prepareCandidateTitles,
    createCandidateTitleMatcher,
    createVisibilityPoller,
    createThreadCachePool,
    readPendingThreadIdsFromDb,
    readPendingStatusForIdsFromDb,
    isThreadOrChatActivityRequest,
    extractPendingCandidateThreadIds,
    readStaleThreadTitles,
    removeStaleThreadsFromCacheWithDb,
    bytesToBase64,
    base64ToBytes,
    formatBackupSize,
    formatBackupTimestamp,
    inspectStaleThreadBackup,
    clearStaleThreadBackup,
    restoreStaleThreadsToCacheWithDb,
    buildStalePurgeDescription,
    formatBackupSize,
    formatBackupTimestamp,
    isQuotaExceededError,
    savePreferences,
    STALE_BACKUP_KEY,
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
    isBatchFatalCopyError,
    buildCopyContextSummary,
    buildCopyDiagnosticReport,
    buildSupportDiagnosticPayload,
    isUnavailableChatError,
    shouldOfferChatDeletion,
    selectedChats,
    assertChatTitle,
    hasExternalMutation,
    shouldShowChatManager,
    requestZapiaCacheRecovery,
    currentChatShortcut,
    withoutChatId,
    shouldPassThroughShortcutKey,
    shortcutValidationError,
    loadPreferences,
    MESSAGES,
    t,
    normalizeLocalePreference,
    resolveLocale,
    detectHostLang,
    activeLocale,
    formatUserError,
    createCodedError,
    createAbortError,
    formatProgressBanner,
    computeControlLocks,
    resolveUserContentLang,
    applyUserContentLang,
    createManagedSurface,
    syncManagedSurfaceLanguages,
    protectManagedSurface,
    createManagedDialog,
    showConfirmDialog,
    writeClipboardText,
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
  const threadCachePool = createThreadCachePool({
    idb: typeof indexedDB !== 'undefined' ? indexedDB : null,
    storeName: THREAD_CACHE_STORE,
    signal: lifetime.signal,
  });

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

  const DEFAULT_NAV_RIGHT = 280;
  const layoutGeometryCache = {
    viewport: undefined,
    viewportStale: false,
    navRect: undefined,
    navRight: undefined,
    composerTop: undefined,
    composerNode: null,
    chatInfoTitle: undefined,
    route: null,
  };
  let lastPointerX = null;
  let lastPointerY = null;
  let pointerInSidebar = false;
  let sidebarWheelGuardAttached = false;
  let sidebarViewportRefreshFrameId = null;
  let pendingChatInfoTitleHit = null;
  let syncLoopTimer = null;
  let chatIdButtonPlanCache = null;
  let lastSyncLoopKey = null;
  let lastSyncActiveTabTitle = '';
  let lastPanelRenderKey = null;

  function cancelSidebarViewportRefreshFrame() {
    if (sidebarViewportRefreshFrameId === null) return;
    window.cancelAnimationFrame(sidebarViewportRefreshFrameId);
    ownedFrames.delete(sidebarViewportRefreshFrameId);
    sidebarViewportRefreshFrameId = null;
  }

  function clearSidebarGeometryCache() {
    cancelSidebarViewportRefreshFrame();
    layoutGeometryCache.viewport = undefined;
    layoutGeometryCache.viewportStale = false;
    layoutGeometryCache.navRect = undefined;
    layoutGeometryCache.navRight = undefined;
  }

  function markSidebarGeometryStale() {
    if (layoutGeometryCache.viewport?.nav?.isConnected) {
      layoutGeometryCache.viewportStale = true;
      return;
    }
    clearSidebarGeometryCache();
  }

  function invalidateLayoutGeometryCache(scope = 'all') {
    semanticsRevision += 1;
    if (scope === 'all') {
      chatIdButtonPlanCache = null;
    }
    if (scope === 'all' || scope === 'sidebar') {
      invalidateHostLangCache();
      clearSidebarGeometryCache();
    }
    if (scope === 'all' || scope === 'composer') {
      layoutGeometryCache.composerTop = undefined;
      layoutGeometryCache.composerNode = null;
    }
    if (scope === 'all' || scope === 'chatInfoTitle') {
      layoutGeometryCache.chatInfoTitle = undefined;
      pendingChatInfoTitleHit = null;
    }
  }

  function syncGeometryRoute() {
    const href = location.href;
    if (layoutGeometryCache.route !== href) {
      layoutGeometryCache.route = href;
      invalidateLayoutGeometryCache('all');
    }
  }

  function updateSidebarGeometryCache(viewport) {
    cancelSidebarViewportRefreshFrame();
    layoutGeometryCache.route = location.href;
    layoutGeometryCache.viewport = viewport ?? null;
    layoutGeometryCache.viewportStale = false;
    layoutGeometryCache.navRect = viewport?.nav ? viewport.navRect : null;
    layoutGeometryCache.navRight = viewport?.nav ? viewport.navRect.right : DEFAULT_NAV_RIGHT;
  }

  function scheduleSidebarViewportRefresh() {
    if (sidebarViewportRefreshFrameId !== null || lifetime.signal.aborted) return;
    sidebarViewportRefreshFrameId = frame(() => {
      sidebarViewportRefreshFrameId = null;
      if (lifetime.signal.aborted) return;
      syncGeometryRoute();
      if (layoutGeometryCache.viewport !== undefined && !layoutGeometryCache.viewportStale) {
        return;
      }
      const viewport = getChatViewport();
      updateSidebarGeometryCache(viewport);
      if (lastPointerX !== null && lastPointerY !== null) {
        const panelActive = Boolean(activeSidebarPanel());
        const nextPointerInSidebar = panelActive
          ? pointInChatViewport(viewport, lastPointerX, lastPointerY)
          : false;
        if (nextPointerInSidebar !== pointerInSidebar) {
          pointerInSidebar = nextPointerInSidebar;
          syncSidebarWheelGuard(panelActive);
        }
      }
    });
  }

  function getCachedSidebarViewport({ allowStale = false } = {}) {
    syncGeometryRoute();
    const cached = layoutGeometryCache.viewport;
    if (cached !== undefined) {
      if (cached?.nav && !cached.nav.isConnected) {
        clearSidebarGeometryCache();
      } else if (!layoutGeometryCache.viewportStale) {
        return cached;
      } else if (allowStale && cached?.nav?.isConnected) {
        scheduleSidebarViewportRefresh();
        return cached;
      }
    }
    const viewport = getChatViewport();
    updateSidebarGeometryCache(viewport);
    return viewport;
  }

  function isLeftEdgeSidebarRect(rect, viewportWidth, viewportHeight) {
    if (
      !rect
      || !Number.isFinite(rect.left)
      || !Number.isFinite(rect.right)
      || !Number.isFinite(rect.width)
      || !Number.isFinite(rect.height)
    ) {
      return false;
    }
    const maxSidebarWidth = Math.min(420, Math.max(360, viewportWidth * 0.45));
    const minSidebarHeight = Math.min(300, viewportHeight * 0.4);
    return rect.left >= 0
      && rect.left <= 24
      && rect.width >= 180
      && rect.width <= maxSidebarWidth
      && rect.right <= viewportWidth * 0.55
      && rect.height >= minSidebarHeight;
  }

  function findStructuralNavigationContainer(allSemantics = null, doc = typeof document !== 'undefined' ? document : null) {
    const viewportWidth = Number.isFinite(window?.innerWidth) && window.innerWidth > 0 ? window.innerWidth : 1280;
    const viewportHeight = Number.isFinite(window?.innerHeight) && window.innerHeight > 0 ? window.innerHeight : 720;

    let overflowNodes = [...(doc?.querySelectorAll?.('flt-semantics-scroll-overflow') ?? [])];
    if (!overflowNodes.length && allSemantics) {
      overflowNodes = [];
      for (const node of allSemantics) {
        for (const child of node.children ?? []) {
          if (String(child.tagName ?? '').toUpperCase() === 'FLT-SEMANTICS-SCROLL-OVERFLOW') {
            overflowNodes.push(child);
          }
        }
      }
    }
    if (!overflowNodes.length) return null;

    let bestCandidate = null;
    let bestScore = -Infinity;

    for (const overflow of overflowNodes) {
      let current = overflow.parentElement;
      let outermostSidebar = null;
      let outermostRect = null;

      while (current && String(current.tagName ?? '').toUpperCase() === 'FLT-SEMANTICS') {
        if (current.closest?.('[data-zapia-manager-control]')) {
          outermostSidebar = null;
          break;
        }
        const rect = current.getBoundingClientRect?.();
        if (isLeftEdgeSidebarRect(rect, viewportWidth, viewportHeight)) {
          outermostSidebar = current;
          outermostRect = rect;
        } else if (outermostSidebar) {
          break;
        }
        current = current.parentElement;
      }

      if (!outermostSidebar || !outermostRect) continue;
      const roleBonus = outermostSidebar.getAttribute?.('role') === 'navigation' ? 10_000 : 0;
      const score = roleBonus + outermostRect.height - outermostRect.left * 10;
      if (score > bestScore) {
        bestScore = score;
        bestCandidate = outermostSidebar;
      }
    }

    return bestCandidate;
  }

  function findNavigationContainer(allSemantics = null, doc = typeof document !== 'undefined' ? document : null) {
    for (const locale of ['pt-BR', 'en']) {
      const matched = findHostNavigationByLocale(locale, allSemantics, doc);
      if (matched) return matched;
    }
    return findStructuralNavigationContainer(allSemantics, doc);
  }

  function getNavRight() {
    syncGeometryRoute();
    if (
      layoutGeometryCache.navRight !== undefined
      && (!layoutGeometryCache.viewport?.nav || layoutGeometryCache.viewport.nav.isConnected)
    ) {
      return layoutGeometryCache.navRight;
    }
    if (
      layoutGeometryCache.navRect
      && Number.isFinite(layoutGeometryCache.navRect.right)
    ) {
      layoutGeometryCache.navRight = layoutGeometryCache.navRect.right;
      return layoutGeometryCache.navRight;
    }
    const nav = findNavigationContainer();
    if (nav) {
      const rect = nav.getBoundingClientRect();
      layoutGeometryCache.navRect = rect;
      layoutGeometryCache.navRight = rect.right;
      return rect.right;
    }
    layoutGeometryCache.navRect = null;
    layoutGeometryCache.navRight = DEFAULT_NAV_RIGHT;
    return DEFAULT_NAV_RIGHT;
  }

  function hasNestedSemantics(node) {
    if (!node) return false;
    const children = node.children;
    if (children) {
      if (children.length === 0) return false;
      for (let i = 0; i < children.length; i += 1) {
        if (children[i].tagName === 'FLT-SEMANTICS') return true;
      }
    }
    return Boolean(node.querySelector?.('flt-semantics'));
  }

  function collectSemanticsWithNested(nodes, stopRoot = null) {
    const withNested = new Set();
    const visitedWrappers = new Set();
    for (const node of nodes) {
      let parent = node?.parentElement;
      while (parent && parent !== stopRoot) {
        if (parent.tagName === 'FLT-SEMANTICS') {
          withNested.add(parent);
          break;
        }
        if (visitedWrappers.has(parent)) break;
        visitedWrappers.add(parent);
        parent = parent.parentElement;
      }
    }
    return withNested;
  }

  function readLeafOrAriaLabel(node, hasNested = null) {
    const ariaLabel = node.getAttribute('aria-label') || '';
    if (ariaLabel) return ariaLabel;
    if (hasNested !== null ? hasNested : hasNestedSemantics(node)) return '';
    return node.textContent || '';
  }

  function getCachedComposerTop(allSemantics = null, nestedSemantics = null) {
    syncGeometryRoute();
    if (
      layoutGeometryCache.composerTop !== undefined
      && (!layoutGeometryCache.composerNode || layoutGeometryCache.composerNode.isConnected)
    ) {
      return layoutGeometryCache.composerTop;
    }
    let minTop = Infinity;
    let composerNode = null;
    const nodes = allSemantics ?? document.querySelectorAll('flt-semantics');
    const withNested = nestedSemantics ?? collectSemanticsWithNested(nodes);
    for (const node of nodes) {
      if (withNested.has(node)) continue;
      const ariaLabel = node.getAttribute('aria-label') || '';
      const raw = ariaLabel || node.textContent || '';
      if (!HOST_SELECTORS.composerAttachment.containsPattern.test(raw)) continue;
      if (!HOST_SELECTORS.composerAttachment.prefixPattern.test(semanticLabel(node))) continue;
      const top = node.getBoundingClientRect().top;
      if (top < minTop) {
        minTop = top;
        composerNode = node;
      }
    }
    layoutGeometryCache.composerTop = Number.isFinite(minTop) ? minTop : null;
    layoutGeometryCache.composerNode = composerNode;
    return layoutGeometryCache.composerTop;
  }

  function isHeadingElement(node) {
    return node instanceof Element && (node.tagName === 'H1' || node.tagName === 'H2' || node.tagName === 'H3');
  }

  function isComposerAttachmentNode(node, hasNested = null) {
    if (!(node instanceof Element) || node.tagName !== 'FLT-SEMANTICS') return false;
    const ariaLabel = node.getAttribute('aria-label') || '';
    if (ariaLabel) return HOST_SELECTORS.composerAttachment.containsPattern.test(ariaLabel);
    if (hasNested !== null ? hasNested : hasNestedSemantics(node)) return false;
    return HOST_SELECTORS.composerAttachment.containsPattern.test(node.textContent || '');
  }

  function isChatInfoHeaderLabelNode(node, hasNested = null) {
    if (!(node instanceof Element)) return false;
    const ariaLabel = node.getAttribute('aria-label') || '';
    if (HOST_SELECTORS.chatInfo.descriptionPattern.test(ariaLabel)) return true;
    const ariaDescription = node.getAttribute('aria-description') || '';
    if (HOST_SELECTORS.chatInfo.descriptionPattern.test(ariaDescription)) return true;
    if (
      node.tagName === 'FLT-SEMANTICS'
      && (ariaLabel || (hasNested !== null ? hasNested : hasNestedSemantics(node)))
    ) {
      return false;
    }
    return HOST_SELECTORS.chatInfo.descriptionPattern.test(node.textContent || '');
  }

  function subtreeContainsComposer(node, composerNode) {
    if (!(node instanceof Element)) return false;
    if (composerNode && (node === composerNode || node.contains?.(composerNode))) return true;
    if (node.tagName === 'FLT-SEMANTICS') {
      const ariaLabel = node.getAttribute('aria-label') || '';
      if (ariaLabel && HOST_SELECTORS.composerAttachment.containsPattern.test(ariaLabel)) return true;
    }
    const descendants = node.querySelectorAll?.('flt-semantics') ?? [];
    if (descendants.length === 0) {
      return node.tagName === 'FLT-SEMANTICS' ? isComposerAttachmentNode(node, false) : false;
    }
    const nestedSemantics = collectSemanticsWithNested(descendants, node);
    for (const sem of descendants) {
      if (isComposerAttachmentNode(sem, nestedSemantics.has(sem))) return true;
    }
    return false;
  }

  function subtreeAffectsTabTitle(node) {
    if (!(node instanceof Element)) return false;
    if (isHeadingElement(node)) return true;
    if (node.tagName !== 'FLT-SEMANTICS') {
      if (isChatInfoHeaderLabelNode(node, false)) return true;
    } else {
      const ariaLabel = node.getAttribute('aria-label') || '';
      if (HOST_SELECTORS.chatInfo.descriptionPattern.test(ariaLabel)) return true;
      const ariaDescription = node.getAttribute('aria-description') || '';
      if (HOST_SELECTORS.chatInfo.descriptionPattern.test(ariaDescription)) return true;
    }
    if (node.querySelector?.('h1, h2, h3')) return true;
    const semantics = node.querySelectorAll?.('flt-semantics') ?? [];
    if (semantics.length === 0) {
      return node.tagName === 'FLT-SEMANTICS' && isChatInfoHeaderLabelNode(node, false);
    }
    const buttonsToCheck = [];
    for (const sem of semantics) {
      if (sem.getAttribute?.('role') !== 'button') continue;
      const ariaLabel = sem.getAttribute('aria-label') || '';
      if (HOST_SELECTORS.chatInfo.descriptionPattern.test(ariaLabel)) return true;
      const ariaDescription = sem.getAttribute('aria-description') || '';
      if (HOST_SELECTORS.chatInfo.descriptionPattern.test(ariaDescription)) return true;
      if (!ariaLabel) {
        buttonsToCheck.push(sem);
      }
    }
    if (buttonsToCheck.length === 0) return false;
    const nestedSemantics = collectSemanticsWithNested(semantics, node);
    for (const btn of buttonsToCheck) {
      if (!nestedSemantics.has(btn) && HOST_SELECTORS.chatInfo.descriptionPattern.test(btn.textContent || '')) {
        return true;
      }
    }
    return false;
  }

  function isAnchorOrRelated(target, anchor) {
    if (!target || !anchor) return false;
    return target === anchor || Boolean(anchor.contains?.(target)) || Boolean(target.contains?.(anchor));
  }

  function isRelevantStyleMutationTarget(targetEl, context = null) {
    if (!(targetEl instanceof Element)) return false;
    const onChatInfo = context ? context.onChatInfo : isChatInfoPath(location.pathname);
    const navNode = context ? context.navNode : (layoutGeometryCache.viewport?.nav ?? null);
    const hasSidebarCache = context
      ? context.hasSidebarCache
      : (layoutGeometryCache.viewport !== undefined || layoutGeometryCache.navRight !== undefined);
    const composerNode = context ? context.composerNode : layoutGeometryCache.composerNode;
    const hasComposerCache = context
      ? context.hasComposerCache
      : (layoutGeometryCache.composerTop !== undefined);
    const chatInfoNode = context ? context.chatInfoNode : (layoutGeometryCache.chatInfoTitle?.node ?? null);
    const hasChatInfoCache = context
      ? context.hasChatInfoCache
      : (layoutGeometryCache.chatInfoTitle !== undefined);

    if (isAnchorOrRelated(targetEl, navNode)) return true;
    if (isAnchorOrRelated(targetEl, composerNode)) return true;
    if (onChatInfo && isAnchorOrRelated(targetEl, chatInfoNode)) return true;
    if (
      targetEl.tagName === 'FLT-SEMANTICS'
      && (!hasSidebarCache || (onChatInfo ? !hasChatInfoCache : !hasComposerCache))
    ) {
      return true;
    }
    return false;
  }

  function collectExternalChangedNodes(mutation) {
    const added = mutation.addedNodes;
    const removed = mutation.removedNodes;
    const addedLen = added?.length ?? 0;
    const removedLen = removed?.length ?? 0;
    if (addedLen === 0 && removedLen === 0) return null;
    const external = [];
    for (let i = 0; i < addedLen; i += 1) {
      const node = added[i];
      if (!isManagedNode(node)) external.push(node);
    }
    for (let i = 0; i < removedLen; i += 1) {
      const node = removed[i];
      if (!isManagedNode(node)) external.push(node);
    }
    return external;
  }

  function isRelevantGeometryMutation(mutation, context = null) {
    if (!context && isManagedNode(mutation.target)) {
      return false;
    }
    if (mutation.type === 'attributes') {
      if (mutation.attributeName === 'style') {
        return isRelevantStyleMutationTarget(mutation.target, context);
      }
      return mutation.target instanceof Element && mutation.target.tagName === 'FLT-SEMANTICS';
    }
    if (mutation.type === 'characterData') {
      const parent = context
        ? context.targetEl
        : (mutation.target instanceof Element ? mutation.target : mutation.target?.parentElement);
      if (!parent || (!context && isManagedNode(parent))) return false;
      return Boolean(parent.closest('flt-semantics, h1, h2, h3'));
    }
    if (mutation.type === 'childList') {
      const externalChangedNodes = context ? context.externalChangedNodes : undefined;
      if (
        mutation.target instanceof Element
        && mutation.target.tagName === 'FLT-SEMANTICS'
        && (externalChangedNodes !== undefined
          ? externalChangedNodes.length > 0
          : Boolean(mutation.addedNodes?.length || mutation.removedNodes?.length))
      ) {
        return true;
      }
      const matchesSemanticsOrHeading = (node, alreadyFiltered) => (
        node instanceof Element
        && (alreadyFiltered || !isManagedNode(node))
        && (
          node.tagName === 'FLT-SEMANTICS'
          || node.tagName === 'FLUTTER-VIEW'
          || node.tagName === 'H1'
          || node.tagName === 'H2'
          || node.tagName === 'H3'
          || Boolean(node.querySelector?.('flt-semantics, h1, h2, h3'))
        )
      );
      if (externalChangedNodes !== undefined) {
        for (let i = 0; i < externalChangedNodes.length; i += 1) {
          if (matchesSemanticsOrHeading(externalChangedNodes[i], true)) return true;
        }
        return false;
      }
      const added = mutation.addedNodes;
      for (let i = 0; i < (added?.length ?? 0); i += 1) {
        if (matchesSemanticsOrHeading(added[i], false)) return true;
      }
      const removed = mutation.removedNodes;
      for (let i = 0; i < (removed?.length ?? 0); i += 1) {
        if (matchesSemanticsOrHeading(removed[i], false)) return true;
      }
    }
    return false;
  }

  function classifyMutationBatch(mutations) {
    const result = {
      invalidateSidebar: false,
      invalidateSidebarHard: false,
      invalidateComposer: false,
      invalidateChatInfoTitle: false,
      bumpSemantics: false,
      clearHostLang: false,
      scheduleTabTitle: false,
      scheduleChatInfoCopy: false,
    };
    const onChatInfo = isChatInfoPath(location.pathname);
    const navNode = layoutGeometryCache.viewport?.nav ?? null;
    const hasSidebarCache = layoutGeometryCache.viewport !== undefined || layoutGeometryCache.navRight !== undefined;
    const composerNode = layoutGeometryCache.composerNode;
    const hasComposerCache = layoutGeometryCache.composerTop !== undefined;
    const chatInfoNode = layoutGeometryCache.chatInfoTitle?.node ?? null;
    const hasChatInfoCache = layoutGeometryCache.chatInfoTitle !== undefined;
    const needTabTitle = browserTabTitleSyncActive && !document.hidden;
    const needChatInfoCopy = onChatInfo && !document.hidden;
    const mutationContext = {
      onChatInfo,
      navNode,
      hasSidebarCache,
      composerNode,
      hasComposerCache,
      chatInfoNode,
      hasChatInfoCache,
      targetEl: null,
      externalChangedNodes: null,
    };

    for (const mutation of mutations) {
      if (
        result.bumpSemantics
        && result.clearHostLang
        && (!hasSidebarCache || result.invalidateSidebarHard)
        && (!hasComposerCache || result.invalidateComposer)
        && (!(onChatInfo && hasChatInfoCache) || result.invalidateChatInfoTitle)
        && (!needTabTitle || result.scheduleTabTitle)
        && (!needChatInfoCopy || result.scheduleChatInfoCopy)
      ) {
        break;
      }

      if (isManagedNode(mutation.target)) continue;
      let externalChangedNodes = null;
      if (mutation.type === 'childList') {
        const collected = collectExternalChangedNodes(mutation);
        if (collected !== null) {
          if (collected.length === 0) continue;
          externalChangedNodes = collected;
        } else {
          externalChangedNodes = [];
        }
      }

      if (needChatInfoCopy) {
        result.scheduleChatInfoCopy = true;
      }

      const targetEl = mutation.target instanceof Element
        ? mutation.target
        : (mutation.target?.parentElement ?? null);

      const needGeometryCheck = (
        !result.bumpSemantics
        || !result.clearHostLang
        || (hasSidebarCache && !result.invalidateSidebarHard)
        || (hasComposerCache && !result.invalidateComposer)
        || (onChatInfo && hasChatInfoCache && !result.invalidateChatInfoTitle)
      );

      if (needGeometryCheck) {
        mutationContext.targetEl = targetEl;
        mutationContext.externalChangedNodes = externalChangedNodes ?? undefined;
        const relevantGeometry = isRelevantGeometryMutation(mutation, mutationContext);
        if (relevantGeometry) {
          const isStyleOnly = mutation.type === 'attributes' && mutation.attributeName === 'style';
          result.bumpSemantics = true;
          if (!isStyleOnly) {
            result.clearHostLang = true;
          }

          if (hasSidebarCache && !result.invalidateSidebarHard) {
            if (!navNode || !navNode.isConnected) {
              if (!isStyleOnly) {
                result.invalidateSidebar = true;
                result.invalidateSidebarHard = true;
              }
            } else if (
              (targetEl === navNode || (isStyleOnly && targetEl?.contains?.(navNode)))
              && mutation.type !== 'childList'
            ) {
              result.invalidateSidebar = true;
              result.invalidateSidebarHard = true;
            } else if (
              (mutation.type === 'childList' || isStyleOnly)
              && (targetEl === navNode || navNode.contains?.(targetEl))
            ) {
              result.invalidateSidebar = true;
            }
          }

          if (hasComposerCache && !result.invalidateComposer) {
            if (!composerNode || !composerNode.isConnected) {
              if (!isStyleOnly) {
                result.invalidateComposer = true;
              }
            } else if (
              targetEl === composerNode
              || composerNode.contains?.(targetEl)
              || (isStyleOnly && targetEl?.contains?.(composerNode))
              || (!isStyleOnly && isComposerAttachmentNode(targetEl))
            ) {
              result.invalidateComposer = true;
            } else if (
              mutation.type === 'childList'
              && externalChangedNodes?.some((node) => subtreeContainsComposer(node, composerNode))
            ) {
              result.invalidateComposer = true;
            }
          }

          if (onChatInfo && hasChatInfoCache && !result.invalidateChatInfoTitle) {
            if (
              (!isStyleOnly && (
                !chatInfoNode
                || !chatInfoNode.isConnected
                || mutation.type === 'childList'
                || isHeadingElement(targetEl)
              ))
              || (chatInfoNode && (
                targetEl === chatInfoNode
                || chatInfoNode.contains?.(targetEl)
                || (isStyleOnly && targetEl?.contains?.(chatInfoNode))
              ))
            ) {
              result.invalidateChatInfoTitle = true;
            }
          }
        }
      }

      if (needTabTitle && !result.scheduleTabTitle) {
        if (mutation.type === 'attributes') {
          if (
            mutation.attributeName !== 'style'
            && (
              mutation.attributeName === 'role'
              || isHeadingElement(targetEl)
              || isChatInfoHeaderLabelNode(targetEl)
            )
          ) {
            result.scheduleTabTitle = true;
          }
        } else if (mutation.type === 'characterData') {
          if (
            targetEl?.closest?.('h1, h2, h3')
            || isChatInfoHeaderLabelNode(targetEl)
            || HOST_SELECTORS.chatInfo.descriptionPattern.test(mutation.target?.textContent || '')
          ) {
            result.scheduleTabTitle = true;
          }
        } else if (mutation.type === 'childList') {
          if (
            targetEl?.closest?.('h1, h2, h3')
            || isChatInfoHeaderLabelNode(targetEl)
            || externalChangedNodes?.some((node) => subtreeAffectsTabTitle(node))
          ) {
            result.scheduleTabTitle = true;
          }
        }
      }
    }

    return result;
  }

  function installLayoutGeometryInvalidation() {
    layoutGeometryCache.route = location.href;
    const handleViewportChange = () => {
      invalidateLayoutGeometryCache('all');
      syncSidebarWheelGuard();
    };
    const handleFocusChange = () => {
      semanticsRevision += 1;
    };
    window.addEventListener('resize', handleViewportChange, { passive: true, signal: lifetime.signal });
    window.addEventListener('popstate', handleViewportChange, { passive: true, signal: lifetime.signal });
    window.addEventListener('hashchange', handleViewportChange, { passive: true, signal: lifetime.signal });
    document.addEventListener('focusin', handleFocusChange, { passive: true, signal: lifetime.signal });
    document.addEventListener('focusout', handleFocusChange, { passive: true, signal: lifetime.signal });

    if (layoutGeometryObserver || !document.documentElement) return;
    layoutGeometryObserver = new MutationObserver((mutations) => {
      const scope = classifyMutationBatch(mutations);
      if (scope.bumpSemantics || scope.invalidateSidebar || scope.invalidateComposer || scope.invalidateChatInfoTitle) {
        semanticsRevision += 1;
        if (scope.clearHostLang) {
          invalidateHostLangCache();
        }
        if (scope.invalidateSidebarHard) {
          clearSidebarGeometryCache();
        } else if (scope.invalidateSidebar) {
          markSidebarGeometryStale();
        }
        if (scope.invalidateComposer) {
          layoutGeometryCache.composerTop = undefined;
          layoutGeometryCache.composerNode = null;
        }
        if (scope.invalidateChatInfoTitle) {
          layoutGeometryCache.chatInfoTitle = undefined;
          pendingChatInfoTitleHit = null;
        }
      }
      if (scope.scheduleTabTitle) {
        scheduleBrowserTabTitleSync();
      }
      if (scope.scheduleChatInfoCopy) {
        scheduleChatInfoTitleCopySync();
      }
    });
    ownedObservers.add(layoutGeometryObserver);
    layoutGeometryObserver.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-label', 'aria-expanded', 'role', 'style'],
      characterData: true,
    });
  }

  function disposeRuntime() {
    if (lifetime.signal.aborted) return;
    if (chatActionDepth > 0) {
      throw new Error('Wait for the native chat action to finish before replacing the userscript.');
    }
    lifetime.abort();
    scanAbortController?.abort();
    copyAbortController?.abort();
    batchAbortController?.abort();
    closeRowMenu();
    threadCachePool.closeAll();
    sidebarWheelGuardAttached = false;
    pointerInSidebar = false;
    lastPointerX = null;
    lastPointerY = null;
    layoutGeometryObserver = null;
    invalidateHostLangCache();
    invalidateLayoutGeometryCache('all');
    lastSyncLoopKey = null;
    lastSyncActiveTabTitle = '';
    lastPanelRenderKey = null;
    syncLoopTimer = null;
    actionRefreshTimer = null;
    cancelSearchDebounce();
    if (queuedThreadSync) {
      const pendingQueue = queuedThreadSync;
      queuedThreadSync = null;
      for (const waiter of pendingQueue.waiters) {
        waiter.cleanup?.();
        waiter.cleanup = null;
        waiter.resolve();
      }
    }
    pendingRenames.clear();
    activeActionCursors = null;
    browserTabTitleSyncActive = false;
    browserTabTitleTimer = null;
    browserTabTitleScheduled = false;
    cancelSidebarViewportRefreshFrame();
    cancelChatInfoTitleCopyFrame();
    lastChatInfoCopyLeft = null;
    lastChatInfoCopyTop = null;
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
    panelShell?.rowPool?.clear();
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
      threadChainComplete: Boolean(threadListFromPages(threadPages)),
      threadChainAttempts: chainAttempts,
      threadSyncInFlight: Boolean(activeThreadSync),
      hasApiSession: Boolean(apiSession),
      pendingReplies: pendingThreadIds.size,
      threadPageCount: threadPages.size,
      threadsVersion,
      unreadVersion,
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

  function readSidebarLayoutState(viewport, {
    topOffset = sidebarTopOffset,
    radarOpen = isRadarOverlayOpen(),
    menuRect = undefined,
    buttonNodes = null,
  } = {}) {
    const focused = document.activeElement;
    const nativeTextEntry = Boolean(
      focused instanceof Element
      && !focused.closest('[data-zapia-manager-control]')
      && isEditableTarget(focused)
      && viewport
      && focused.getBoundingClientRect().left < viewport.navRect.right,
    );
    let resolvedMenuRect = menuRect;
    if (resolvedMenuRect === undefined) {
      const action = visibleMenuAction(MENU_RENAME_ACTION, buttonNodes);
      resolvedMenuRect = action ? action.getBoundingClientRect() : null;
    }
    return {
      ...sidebarLayoutState({
        viewport,
        topOffset,
        viewportWidth: innerWidth,
        viewportHeight: innerHeight,
        radarOpen,
        nativeTextEntry,
        menuRect: resolvedMenuRect,
      }),
      radarOpen,
      nativeTextEntry,
    };
  }

  function runtimeDiagnostics() {
    const viewport = getChatViewport();
    const panel = document.querySelector('[data-zapia-manager-panel]');
    const layout = readSidebarLayoutState(viewport);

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
        bounds: diagnosticRect(layout.bounds),
        topOffset: sidebarTopOffset,
        panel: Boolean(panel),
        styles: Boolean(document.querySelector('[data-zapia-manager-style]')),
        hidden: panel?.classList.contains('is-sidebar-hidden') ?? null,
        minimized: panel?.classList.contains('is-minimized') ?? null,
        hideReasons: layout.hideReasons,
      },
      radarOpen: layout.radarOpen,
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

  function getChatViewport(allSemantics = null, navButtons = null) {
    const nav = findNavigationContainer(allSemantics);

    if (!nav) return fallbackSidebarViewport(allSemantics);

    const navRect = nav.getBoundingClientRect();

    const buttons = navButtons ?? [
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

    if (detectedProfileTop === window.innerHeight) {
      const scrollHost = nav.querySelector('flt-semantics-scroll-overflow')?.parentElement;
      if (scrollHost) {
        const scrollRect = scrollHost.getBoundingClientRect();
        if (
          Number.isFinite(scrollRect.bottom)
          && scrollRect.bottom > HEADER_CLIP_TOP
          && scrollRect.bottom < navRect.bottom
        ) {
          detectedProfileTop = Math.min(detectedProfileTop, scrollRect.bottom);
        }
      }

      const directChildren = [...(nav.children ?? [])];
      for (let i = directChildren.length - 1; i >= 0; i -= 1) {
        const child = directChildren[i];
        if (child.getAttribute?.('role') !== 'button') continue;
        const label = normalizeSpace(
          child.textContent
          || child.getAttribute('aria-label')
          || '',
        );
        if (isPrimaryNavigationLabel(label) || isNewChatLabel(label)) continue;
        const childRect = child.getBoundingClientRect();
        if (isFooterProfileButtonRect(childRect, navRect)) {
          detectedProfileTop = Math.min(detectedProfileTop, childRect.top - PROFILE_BAR_PADDING);
        }
        break;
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

  function hasChatHoverAction(viewport, navButtons = null) {
    if (!viewport?.nav) return false;

    const buttons = navButtons ?? [
      ...viewport.nav.querySelectorAll(
        'flt-semantics[role="button"]',
      ),
    ];

    return buttons.some((element) => {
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

  function discoverChatRows(viewport = getChatViewport(), clip = true, rowRects = null, navButtons = null) {
    if (!viewport?.nav) return [];

    const cachedRects = rowRects ?? new Map();
    const candidates = [];
    const buttons = navButtons ?? viewport.nav.querySelectorAll('flt-semantics[role="button"]');

    for (const row of buttons) {
      if (row.closest('[data-zapia-manager-control]')) continue;
      if (row.hasAttribute?.('aria-expanded')) continue;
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
    return dedupeSemanticLabel(
      element.textContent
      || element.getAttribute('aria-label'),
    );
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
  let browserTabTitleSyncActive = false;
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
      HOST_SELECTORS.chatInfo.descriptionPattern.test(element.getAttribute('aria-description') ?? '')
      && !element.closest('[data-zapia-manager-control]')
      && isVisible(element)
      && isChatHeaderGeometry(element.getBoundingClientRect()),
    );
    return header ? cleanChatTitle(normalizeSpace(header.textContent)) : '';
  }

  function getActiveChatTitleForBrowserTab(headerTitleOverride = null, buttonNodes = null) {
    const headerTitle = headerTitleOverride ?? currentChatHeaderTitle(buttonNodes);
    if (headerTitle) return headerTitle.slice(0, 120);

    const buttons = buttonNodes ?? [...document.querySelectorAll('flt-semantics[role="button"]')];

    const candidates = buttons
      .map((node) => stripChatInfoPrefix(semanticLabel(node)))
      .filter(Boolean)
      .sort((first, second) =>
        first.length - second.length,
      );

    if (!candidates.length) return '';

    return cleanChatTitle(candidates[0]).trim().slice(0, 120);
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
    if (browserTabTitleSyncActive) return;
    browserTabTitleSyncActive = true;
    scheduleBrowserTabTitleSync();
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
      let timeoutId = null;
      let scheduledFrameId = null;
      let scheduledTimerId = null;
      let settled = false;
      const clearScheduled = () => {
        if (scheduledFrameId !== null) {
          window.cancelAnimationFrame(scheduledFrameId);
          ownedFrames.delete(scheduledFrameId);
          scheduledFrameId = null;
        }
        if (scheduledTimerId !== null) {
          window.clearTimeout(scheduledTimerId);
          ownedTimeouts.delete(scheduledTimerId);
          scheduledTimerId = null;
        }
      };
      const cleanup = () => {
        settled = true;
        observer.disconnect();
        ownedObservers.delete(observer);
        clearScheduled();
        if (timeoutId !== null) {
          window.clearTimeout(timeoutId);
          ownedTimeouts.delete(timeoutId);
          timeoutId = null;
        }
        pendingWork.delete(cancel);
      };
      const cancel = () => {
        if (settled) return;
        cleanup();
        reject(new DOMException('Userscript instance replaced.', 'AbortError'));
      };
      const check = () => {
        if (settled) return;
        try {
          const result = find();
          if (result) {
            cleanup();
            resolve(result);
          }
        } catch (error) {
          cleanup();
          reject(error);
        }
      };
      const scheduleCheck = () => {
        if (settled) return;
        if (document.hidden) {
          if (scheduledTimerId !== null) return;
          if (scheduledFrameId !== null) {
            window.cancelAnimationFrame(scheduledFrameId);
            ownedFrames.delete(scheduledFrameId);
            scheduledFrameId = null;
          }
          scheduledTimerId = later(() => {
            scheduledTimerId = null;
            check();
          }, 50);
          return;
        }
        if (scheduledFrameId !== null || scheduledTimerId !== null) return;
        scheduledFrameId = frame(() => {
          scheduledFrameId = null;
          check();
        });
      };
      const observer = new MutationObserver((records) => {
        if (settled || !hasExternalMutation(records)) return;
        scheduleCheck();
      });
      ownedObservers.add(observer);
      pendingWork.add(cancel);
      timeoutId = later(() => {
        if (settled) return;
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
    ].filter((menu) => !menu.closest?.('[data-zapia-manager-control]') && isVisible(menu));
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
    const selector = 'input:not([disabled]):not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]):not([type="hidden"]), textarea:not([disabled])';
    const dialogs = [
      ...document.querySelectorAll(
        'dialog, [role="dialog"], [data-radix-dialog-content]',
      ),
    ].filter((candidate) => !candidate.closest?.('[data-zapia-manager-control]') && isVisible(candidate));

    for (const dialog of dialogs) {
      const inputs = [...dialog.querySelectorAll(selector)].filter(
        (el) => !el.disabled && !el.hasAttribute?.('disabled') && isVisible(el),
      );
      const selected = selectNativeRenameInput(inputs, document.activeElement);
      if (selected) return selected;
    }

    const focused = document.activeElement;

    if (
      (
        focused instanceof HTMLInputElement
        || focused instanceof HTMLTextAreaElement
      )
      && !focused.disabled
      && !focused.hasAttribute?.('disabled')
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

    for (const group of document.querySelectorAll('flt-semantics')) {
      if (!/excluir conversa\?|delete conversation\?/i.test(normalizeSpace(group.textContent))) {
        continue;
      }
      if (!isVisible(group)) continue;

      let hasConfirm = false;
      let hasCancel = false;
      for (const button of group.querySelectorAll(':scope flt-semantics[role="button"]')) {
        const label = semanticLabel(button);
        if (!hasConfirm && /^(?:excluir|delete)$/i.test(label)) {
          hasConfirm = true;
        }
        if (!hasCancel && /^(?:cancelar|cancel)$/i.test(label)) {
          hasCancel = true;
        }
        if (hasConfirm && hasCancel) return group;
      }
    }

    return null;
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
    const nextValue = String(value ?? '');
    input.focus?.();
    const prototype = input instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;

    const setter = Object.getOwnPropertyDescriptor(
      prototype,
      'value',
    )?.set;

    setter?.call(input, nextValue);
    try {
      input.selectionStart = nextValue.length;
      input.selectionEnd = nextValue.length;
    } catch {
      // Non-text inputs do not expose selection offsets.
    }

    input.dispatchEvent(
      typeof InputEvent === 'function'
        ? new InputEvent('input', { bubbles: true, inputType: 'insertText', data: nextValue })
        : new Event('input', { bubbles: true }),
    );
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function visibleSaveAction() {
    const isEnabledButton = (button) => (
      button
      && !button.disabled
      && button.getAttribute?.('aria-disabled') !== 'true'
    );
    const htmlAction = [
      ...document.querySelectorAll(
        'dialog, [role="dialog"], [data-radix-dialog-content]',
      ),
    ]
      .filter((dialog) => !dialog.closest?.('[data-zapia-manager-control]') && isVisible(dialog))
      .flatMap((dialog) => [
        ...dialog.querySelectorAll(
          'button, [role="button"]',
        ),
      ])
      .find((button) => {
        if (!isEnabledButton(button)) return false;
        const label = normalizeSpace(
          button.textContent
          || button.getAttribute('aria-label'),
        );

        return /^(?:salvar|save|confirmar|confirm|ok)$/i.test(label)
          && !DELETE_PATTERN.test(label);
      });

    if (htmlAction) return htmlAction;
    const semanticAction = semanticButton(
      /^(?:salvar|save|confirmar|confirm|ok)$/i,
    );
    return isEnabledButton(semanticAction) ? semanticAction : null;
  }

  function syncViewOptionsNotificationButton(shell = panelShell) {
    if (!shell?.viewOptionsNotificationsBtn) return;
    const { historyCount, drawerOpen } = notificationCenter.getState();
    const locale = activeLocale();
    const label = formatNotificationHistoryLabel(historyCount, (key, vars) => t(key, vars, locale));
    const labelKey = `${locale}|${label}`;
    if (shell.lastNotificationHistoryLabel !== labelKey) {
      shell.viewOptionsNotificationsBtn.textContent = label;
      setButtonTooltip(shell.viewOptionsNotificationsBtn, t('notifications.openHistoryTooltip', {}, locale));
      shell.lastNotificationHistoryLabel = labelKey;
    }
    const expanded = String(Boolean(drawerOpen));
    if (shell.viewOptionsNotificationsBtn.getAttribute('aria-expanded') !== expanded) {
      shell.viewOptionsNotificationsBtn.setAttribute('aria-expanded', expanded);
    }
  }

  const notificationCenter = createNotificationCenter({
    doc: document,
    win: window,
    translate: t,
    createButton: (label, title, handler) => (
      String(label ?? '').trim()
        ? textButton(label, title, handler)
        : iconButton('', title, handler)
    ),
    initialAutoHideInfo: preferences.notifications?.autoHideInfo !== false,
    onAutoHideInfoChange: (enabled) => {
      applyPreferenceUpdate({
        ...preferences,
        notifications: {
          ...preferences.notifications,
          autoHideInfo: Boolean(enabled),
          autoHide: Boolean(enabled),
        },
      });
    },
    onStateChange: () => {
      syncViewOptionsNotificationButton();
    },
    protectSurface: (element) => protectManagedSurface(element),
    setTimeoutFn: (callback, delay) => later(callback, delay),
    clearTimeoutFn: (id) => {
      ownedTimeouts.delete(id);
      window.clearTimeout(id);
    },
    isDisposed: () => lifetime.signal.aborted,
  });

  function toast(message, kind = 'info', options = {}) {
    if (lifetime.signal.aborted) return null;
    const actionList = Array.isArray(options?.actions) ? options.actions : [];
    const singleAction = options?.action && typeof options.action.onClick === 'function' && options.action.label
      ? options.action
      : null;
    const hasActions = actionList.length > 0 || Boolean(singleAction);
    const openDialogs = [...document.querySelectorAll('dialog[open].zapia-manager-settings')];
    const openDialog = openDialogs[openDialogs.length - 1] ?? null;
    const actionsNode = openDialog?.querySelector('[data-zapia-manager-live-actions]') ?? null;
    if (openDialog && (!hasActions || actionsNode) && announceInLiveRegion(openDialog, message, kind)) {
      if (hasActions && actionsNode) {
        const dismiss = () => clearLiveRegion(openDialog);
        for (const action of actionList) {
          if (!action || typeof action.onClick !== 'function') continue;
          const actionBtn = textButton(
            action.label,
            action.title || action.label,
            async () => {
              if (action.dismissOnClick) dismiss();
              await action.onClick({ dismiss, id: null });
            },
          );
          actionBtn.classList.add('zapia-manager-toast-action');
          if (action.variant === 'warning' || action.tone === 'warning') {
            actionBtn.classList.add('zapia-manager-toast-action-warning');
          }
          actionsNode.append(actionBtn);
        }
        if (singleAction) {
          const actionBtn = textButton(
            singleAction.label,
            singleAction.title || singleAction.label,
            async () => {
              dismiss();
              await singleAction.onClick();
            },
          );
          actionBtn.classList.add('zapia-manager-toast-action');
          actionsNode.append(actionBtn);
        }
        actionsNode.hidden = actionsNode.children.length === 0;
      }
      return null;
    }
    return notificationCenter.notify(message, kind, options);
  }

  let hasUnsavedPreferences = false;
  let activeStorageWarningNotice = null;

  function markPreferencesPersisted() {
    hasUnsavedPreferences = false;
    if (activeStorageWarningNotice !== null) {
      notificationCenter.dismissNotice(activeStorageWarningNotice.id);
      activeStorageWarningNotice = null;
    }
  }

  function persistInMemoryPreferences() {
    const result = savePreferences(preferences, window.localStorage);
    if (result.ok) {
      markPreferencesPersisted();
    }
    return result;
  }

  function retrySaveAfterClearingBackup() {
    try {
      clearStaleThreadBackup(window.localStorage);
    } catch {
      // Proceed to retry persistence even if clearing the backup key throws.
    }
    const retryResult = persistInMemoryPreferences();
    if (retryResult.ok) {
      toast(t('storage.backupClearedAndSaved'), 'info');
      return retryResult;
    }
    showStorageFallbackWarning(retryResult);
    return retryResult;
  }

  function showStorageFallbackWarning(saveResult, customMessage = null) {
    const hasBackup = Boolean(inspectStaleThreadBackup(window.localStorage));
    const actionKind = hasBackup ? 'clear-backup' : 'open-settings';
    const message = customMessage || (
      saveResult?.code === 'QUOTA_EXCEEDED'
        ? t('storage.sessionOnlyQuota')
        : t('storage.sessionOnlyGeneric')
    );
    const dedupeKey = `${actionKind}|${message}`;

    if (activeStorageWarningNotice !== null) {
      if (notificationCenter.hasActiveNotice(activeStorageWarningNotice.id)) {
        if (activeStorageWarningNotice.key === dedupeKey) {
          return activeStorageWarningNotice.id;
        }
        notificationCenter.dismissNotice(activeStorageWarningNotice.id);
      }
      activeStorageWarningNotice = null;
    }

    const action = hasBackup
      ? {
          label: t('storage.clearBackupAndRetry'),
          title: t('storage.clearBackupAndRetryTooltip'),
          onClick: () => {
            activeStorageWarningNotice = null;
            retrySaveAfterClearingBackup();
          },
        }
      : {
          label: t('storage.openSettings'),
          title: t('storage.openSettingsTooltip'),
          onClick: () => {
            activeStorageWarningNotice = null;
            configurePreferences();
          },
        };

    const noticeId = toast(message, 'warning', { action });
    if (noticeId !== null) {
      activeStorageWarningNotice = { id: noticeId, key: dedupeKey };
    }
    return noticeId;
  }

  function applyPreferenceUpdate(next, { warningMessage = null } = {}) {
    const saveResult = savePreferences(next, window.localStorage);
    if (saveResult.ok) {
      markPreferencesPersisted();
      return {
        ok: true,
        persisted: true,
        appliedInMemory: false,
        preferences: saveResult.preferences,
      };
    }

    const normalized = loadPreferences({
      getItem: () => JSON.stringify(next),
    });
    preferences = normalized;
    preferencesVersion += 1;
    hasUnsavedPreferences = true;

    const resolvedMessage = typeof warningMessage === 'function'
      ? warningMessage(saveResult)
      : warningMessage;
    showStorageFallbackWarning(saveResult, resolvedMessage);

    return {
      ok: true,
      persisted: false,
      appliedInMemory: true,
      code: saveResult.code,
      error: saveResult.error,
      message: saveResult.message,
      preferences,
    };
  }

  function chatInfoSemanticTitleEntry(navRight = getNavRight()) {
    if (!isChatInfoPath(location.pathname)) return null;
    for (const node of document.querySelectorAll('flt-semantics')) {
      const title = semanticLabel(node);
      if (title.length < 3 || isBackButtonLabel(title)) continue;
      if (node.closest('[data-zapia-manager-control]')) continue;
      if (!isVisible(node)) continue;
      const rect = node.getBoundingClientRect();
      if (rect.left >= navRight && rect.top >= 0 && rect.bottom <= 56) {
        return { node, rect };
      }
    }
    return null;
  }

  function getCachedChatInfoTitle(navRight = getNavRight()) {
    syncGeometryRoute();
    if (!isChatInfoPath(location.pathname)) return null;
    if (layoutGeometryCache.chatInfoTitle !== undefined) {
      const cached = layoutGeometryCache.chatInfoTitle;
      if (!cached || cached.node?.isConnected) return cached;
    }
    for (const node of document.querySelectorAll('h1, h2, h3')) {
      if (!isVisible(node)) continue;
      const rect = node.getBoundingClientRect();
      if (isChatHeaderGeometry(rect)) {
        layoutGeometryCache.chatInfoTitle = { node, rect };
        return layoutGeometryCache.chatInfoTitle;
      }
    }
    layoutGeometryCache.chatInfoTitle = chatInfoSemanticTitleEntry(navRight);
    return layoutGeometryCache.chatInfoTitle;
  }

  function reportActionError(error, context = '') {
    if (error?.name === 'AbortError') return;
    console.error('[Zapia Manager]', context || 'Action failed', {
      code: error?.code ?? null,
      message: error?.message ?? String(error),
      details: error?.details ?? null,
      error,
    });
    const options = error?.code === 'THREADS_HTTP_ERROR'
      ? {
        actions: [
          {
            label: t('toast.retry'),
            title: t('panel.refresh'),
            dismissOnClick: true,
            onClick: () => scanAllChats(),
          },
        ],
      }
      : {};
    toast(formatUserError(error), 'error', options);
  }

  function chatInfoTitleNode() {
    return getCachedChatInfoTitle()?.node ?? null;
  }

  async function copyChatInfoTitle(title) {
    return writeClipboardText(title);
  }

  async function confirmChatDeletion(titles, options = {}) {
    const list = (Array.isArray(titles) ? titles : [titles])
      .map((item) => String(item ?? '').trim())
      .filter(Boolean);
    const count = list.length;
    const single = count <= 1;
    const heading = single
      ? t('deleteConfirm.titleOne')
      : t('deleteConfirm.titleMany', { count });
    const description = options.description || (single
      ? t('deleteConfirm.descOne')
      : t('deleteConfirm.descMany'));
    const maxListed = 12;
    const choice = await showConfirmDialog({
      title: heading,
      description,
      items: list.slice(0, maxListed),
      itemsMoreCount: Math.max(0, count - maxListed),
      actions: [
        { id: 'cancel', label: t('dialog.cancel'), title: t('deleteConfirm.cancelTooltip'), isCancel: true },
        { id: 'delete', label: t('menu.delete'), title: t('deleteConfirm.deleteTooltip'), variant: 'danger' },
      ],
    });
    return choice === 'delete';
  }

  function showChatInfoTitleCopied(node, rect = null) {
    if (lifetime.signal.aborted) return;
    const anchorRect = rect ?? node?.getBoundingClientRect?.() ?? null;
    notificationCenter.notify(t('chatInfo.copiedAnnounce'), 'info', {
      variant: 'copy-feedback',
      displayText: t('chatInfo.copied'),
      anchorRect,
      durationMs: COPY_FEEDBACK_DURATION_MS,
    });
  }

  function chatInfoTitleHit(event) {
    if (
      !event.isTrusted
      || !isChatInfoPath(location.pathname)
      || event.clientY > CHAT_HEADER_BOTTOM
      || event.target?.closest?.('[data-zapia-manager-control]')
    ) {
      return null;
    }
    const navRight = getNavRight();
    if (event.clientX < navRight) return null;
    const entry = getCachedChatInfoTitle(navRight);
    return entry && pointInRect(entry.rect, event.clientX, event.clientY)
      ? entry
      : null;
  }

  let chatInfoTitleCopyButton = null;
  let chatInfoTitleCopyFrameId = null;
  let lastChatInfoCopyLeft = null;
  let lastChatInfoCopyTop = null;

  function cancelChatInfoTitleCopyFrame() {
    if (chatInfoTitleCopyFrameId === null) return;
    window.cancelAnimationFrame(chatInfoTitleCopyFrameId);
    ownedFrames.delete(chatInfoTitleCopyFrameId);
    chatInfoTitleCopyFrameId = null;
  }

  function scheduleChatInfoTitleCopySync() {
    if (
      chatInfoTitleCopyFrameId !== null
      || lifetime.signal.aborted
      || document.hidden
      || !isChatInfoPath(location.pathname)
    ) {
      return;
    }
    chatInfoTitleCopyFrameId = frame(() => {
      chatInfoTitleCopyFrameId = null;
      if (!document.hidden && isChatInfoPath(location.pathname)) {
        syncChatInfoTitleCopyButton();
      }
    });
  }

  function removeChatInfoTitleCopyButton() {
    cancelChatInfoTitleCopyFrame();
    lastChatInfoCopyLeft = null;
    lastChatInfoCopyTop = null;
    if (!chatInfoTitleCopyButton) return;
    chatInfoTitleCopyButton.remove();
    chatInfoTitleCopyButton = null;
  }

  async function triggerChatInfoTitleCopy(node = chatInfoTitleNode(), rect = null) {
    if (!node) return;
    const title = semanticLabel(node);
    if (!title) return;
    try {
      await copyChatInfoTitle(title);
      showChatInfoTitleCopied(node, rect);
    } catch (error) {
      console.error('[Zapia Manager] Failed to copy chat title:', error);
      toast(t('error.copyTitleFailed'), 'error');
    }
  }

  function syncChatInfoTitleCopyButton() {
    if (lifetime.signal.aborted) return;
    const entry = getCachedChatInfoTitle();
    const node = entry?.node ?? null;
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
          lang: activeLocale(),
        },
      );
      chatInfoTitleCopyButton.dataset.zapiaManagerSurface = 'true';
      protectManagedSurface(chatInfoTitleCopyButton);
      chatInfoTitleCopyButton.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        event.stopPropagation();
        chatInfoTitleCopyButton.click();
      });
      lastChatInfoCopyLeft = null;
      lastChatInfoCopyTop = null;
      document.body.append(chatInfoTitleCopyButton);
    } else {
      if (chatInfoTitleCopyButton.textContent !== buttonText) {
        chatInfoTitleCopyButton.textContent = buttonText;
      }
      if (chatInfoTitleCopyButton.title !== label || chatInfoTitleCopyButton.getAttribute?.('aria-description') !== label) {
        setButtonTooltip(chatInfoTitleCopyButton, label);
      }
    }

    const pos = chatInfoCopyButtonPosition(
      entry.rect ?? node.getBoundingClientRect(),
      chatInfoTitleCopyButton.getBoundingClientRect(),
      window.innerWidth,
    );
    if (pos) {
      const nextLeft = `${pos.left}px`;
      const nextTop = `${pos.top}px`;
      if (lastChatInfoCopyLeft !== nextLeft) {
        chatInfoTitleCopyButton.style.left = nextLeft;
        lastChatInfoCopyLeft = nextLeft;
      }
      if (lastChatInfoCopyTop !== nextTop) {
        chatInfoTitleCopyButton.style.top = nextTop;
        lastChatInfoCopyTop = nextTop;
      }
    }
  }

  function installChatInfoTitleCopy() {
    window.addEventListener('pointerdown', (event) => {
      pendingChatInfoTitleHit = null;
      const hit = chatInfoTitleHit(event);
      if (!hit) return;
      pendingChatInfoTitleHit = { node: hit.node, rect: hit.rect, timestamp: Date.now() };
      event.preventDefault();
      event.stopImmediatePropagation();
      void triggerChatInfoTitleCopy(hit.node, hit.rect);
    }, { capture: true, signal: lifetime.signal });

    window.addEventListener('click', (event) => {
      if (
        !event.isTrusted
        || !isChatInfoPath(location.pathname)
        || event.clientY > CHAT_HEADER_BOTTOM
      ) {
        pendingChatInfoTitleHit = null;
        return;
      }
      const pending = pendingChatInfoTitleHit;
      pendingChatInfoTitleHit = null;
      if (
        pending
        && Date.now() - pending.timestamp < 1000
        && pointInRect(pending.rect, event.clientX, event.clientY)
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (!chatInfoTitleHit(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, { capture: true, signal: lifetime.signal });

    window.addEventListener('resize', syncChatInfoTitleCopyButton, { passive: true, signal: lifetime.signal });
    window.addEventListener('popstate', syncChatInfoTitleCopyButton, { signal: lifetime.signal });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) cancelChatInfoTitleCopyFrame();
    }, { signal: lifetime.signal });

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
  async function applyRename(row, transform, { threadId = null } = {}) {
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

    const previousTitle = input.value;
    const nextTitle = transform(previousTitle);
    setInputValue(input, nextTitle);
    await nextFrame();
    const saveAction = await waitFor(
      visibleSaveAction,
      'the native rename save button',
    );
    saveAction.click();

    await waitFor(
      () => !input.isConnected || !isVisible(input),
      'the native rename dialog to close',
    );

    const resolvedThreadId = threadId
      ?? (!row ? new URL(location.href).searchParams.get('pulsusNumber') : null);
    const cursors = applyOptimisticThreadRename({
      threadId: resolvedThreadId,
      previousTitle,
      nextTitle,
    });
    if (activeActionCursors) {
      for (const cursor of cursors) activeActionCursors.add(cursor);
    }
    return {
      threadId: resolvedThreadId,
      previousTitle,
      nextTitle,
      cursors,
    };
  }

  function applyPrefix(row, prefix, options = {}) {
    return applyRename(row, (title) => withPrefix(title, prefix), options);
  }

  function removeManagedPrefix(row, options = {}) {
    return applyRename(row, (title) => stripManagedPrefix(title).trimStart(), options);
  }

  // A control over the open chat that applies the latest suggested title or id.
  // It appears just above the composer, on the right edge of the message column.
  // A dismissed suggestion stays hidden for this page session unless its target changes.
  const TITLE_SUGGESTION_DEBOUNCE_MS = 1500;
  let chatIdButton = null;
  const dismissedChatIdSuggestions = new Set();
  let titleSuggestion = null;
  let titleSuggestionVersion = 0;
  let suggestionRequestKey = '';
  let suggestionInFlight = false;
  let suggestionDebounceTimer = null;
  let suggestionDebounceKey = '';
  let suggestionRoute = null;
  let suggestionRequestSeq = 0;

  function currentChatRoute(href = location.href) {
    try {
      const rawRoute = new URL(href).searchParams.get('pulsusNumber');
      return isValidThreadId(rawRoute) ? rawRoute : null;
    } catch {
      return null;
    }
  }

  function cancelTitleSuggestionDebounce() {
    if (suggestionDebounceTimer !== null) {
      window.clearTimeout(suggestionDebounceTimer);
      ownedTimeouts.delete(suggestionDebounceTimer);
      suggestionDebounceTimer = null;
    }
    suggestionDebounceKey = '';
  }

  lifetime.signal.addEventListener('abort', cancelTitleSuggestionDebounce, { once: true });

  // Reads the latest assistant messages through the API, because it keeps the markdown that
  // marks the suggested title and reaches messages that are scrolled out of view.
  // Bypasses observedFetch via rawFetch so internal lookups do not trigger full IDB scans.
  async function fetchRecentAssistantTexts(threadId) {
    const fetchFn = rawFetch ?? window.fetch;
    if (typeof fetchFn !== 'function') throw new Error('Fetch unavailable.');
    const url = threadMessagesUrl(threadId, apiSession, { limit: '12' });
    const response = await fetchFn.call(window, url, { signal: lifetime.signal });
    if (!response.ok) throw new Error(`Zapia answered ${response.status}.`);
    const body = await response.json();
    return (body.messages ?? [])
      .filter((message) => message.role === 'assistant' && message.message_type === 'TEXT' && typeof message.content === 'string')
      .sort((a, b) => b.sequence - a.sequence)
      .map((message) => message.content);
  }

  function dispatchTitleSuggestionFetch(route, key) {
    const requestId = ++suggestionRequestSeq;
    const startRoute = currentChatRoute();
    suggestionRequestKey = key;
    suggestionInFlight = true;
    fetchRecentAssistantTexts(route)
      .then((texts) => {
        if (lifetime.signal.aborted || requestId !== suggestionRequestSeq) return;
        const liveRoute = currentChatRoute();
        if (
          suggestionRoute !== route
          || (liveRoute !== null && liveRoute !== route)
          || (startRoute === route && liveRoute !== route)
        ) {
          return;
        }
        titleSuggestion = { route, title: latestTitleSuggestion(texts) };
        titleSuggestionVersion += 1;
      })
      .catch(() => {})
      .finally(() => {
        if (requestId === suggestionRequestSeq) suggestionInFlight = false;
      });
  }

  // Immediate on first open of a non-streaming route; debounced on subsequent signature
  // changes and gated while assistant streaming is pending for the route.
  function requestTitleSuggestion(route, signature) {
    if (!isValidThreadId(route)) return;
    if (route !== suggestionRoute) {
      cancelTitleSuggestionDebounce();
      suggestionRoute = route;
    }
    if (!apiSession || !signature) {
      cancelTitleSuggestionDebounce();
      return;
    }
    if (pendingThreadIds.has(route)) {
      cancelTitleSuggestionDebounce();
      return;
    }
    const key = `${route}|${signature}`;
    if (key === suggestionRequestKey) {
      cancelTitleSuggestionDebounce();
      return;
    }

    const isInitialLookup = titleSuggestion?.route !== route
      && !suggestionRequestKey.startsWith(`${route}|`);
    if (isInitialLookup) {
      if (suggestionInFlight && suggestionRequestKey.startsWith(`${route}|`)) return;
      cancelTitleSuggestionDebounce();
      dispatchTitleSuggestionFetch(route, key);
      return;
    }

    if (key === suggestionDebounceKey && suggestionDebounceTimer !== null) return;
    cancelTitleSuggestionDebounce();
    suggestionDebounceKey = key;
    const scheduleDebouncedFetch = () => {
      suggestionDebounceTimer = later(() => {
        suggestionDebounceTimer = null;
        if (
          lifetime.signal.aborted
          || suggestionRoute !== route
          || pendingThreadIds.has(route)
          || !apiSession
          || key === suggestionRequestKey
        ) {
          suggestionDebounceKey = '';
          return;
        }
        if (suggestionInFlight && suggestionRequestKey.startsWith(`${route}|`)) {
          scheduleDebouncedFetch();
          return;
        }
        suggestionDebounceKey = '';
        dispatchTitleSuggestionFetch(route, key);
      }, TITLE_SUGGESTION_DEBOUNCE_MS);
    };
    scheduleDebouncedFetch();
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
    syncGeometryRoute();
    const href = location.href;
    const navRight = viewport?.navRect?.right ?? 280;
    const activeTitle = title !== undefined ? title : currentChatHeaderTitle(buttonNodes);
    const renameMenuOpen = hasRenameMenu !== undefined
      ? hasRenameMenu
      : Boolean(visibleMenuAction(MENU_RENAME_ACTION, buttonNodes));
    const isRadarOpen = Boolean(radarOpen);
    const nodeCount = allSemantics ? allSemantics.length : null;
    if (
      chatIdButtonPlanCache
      && chatIdButtonPlanCache.revision === semanticsRevision
      && chatIdButtonPlanCache.href === href
      && chatIdButtonPlanCache.navRight === navRight
      && chatIdButtonPlanCache.title === activeTitle
      && chatIdButtonPlanCache.radarOpen === isRadarOpen
      && chatIdButtonPlanCache.hasRenameMenu === renameMenuOpen
      && (nodeCount === null || chatIdButtonPlanCache.nodeCount === null || chatIdButtonPlanCache.nodeCount === nodeCount)
      && (!layoutGeometryCache.composerNode || layoutGeometryCache.composerNode.isConnected)
      && (!chatIdButtonPlanCache.lastMessageNode || (
        chatIdButtonPlanCache.lastMessageNode.isConnected
        && readLeafOrAriaLabel(chatIdButtonPlanCache.lastMessageNode) === chatIdButtonPlanCache.lastMessageLabel
      ))
    ) {
      return chatIdButtonPlanCache.plan;
    }

    const cachePlan = (plan, lastMessageNode = null, lastMessageLabel = '', resolvedNodeCount = nodeCount) => {
      chatIdButtonPlanCache = {
        revision: semanticsRevision,
        href,
        navRight,
        title: activeTitle,
        radarOpen: isRadarOpen,
        hasRenameMenu: renameMenuOpen,
        nodeCount: resolvedNodeCount,
        lastMessageNode,
        lastMessageLabel,
        plan,
      };
      return plan;
    };

    if (!activeTitle || isRadarOpen || renameMenuOpen) {
      return cachePlan({ remove: true });
    }
    const composerTop = getCachedComposerTop(allSemantics);
    if (composerTop === null) {
      return cachePlan({ remove: true });
    }
    const nodes = allSemantics ?? [...document.querySelectorAll('flt-semantics')];
    const nestedSemantics = collectSemanticsWithNested(nodes);
    const messages = [];
    for (const node of nodes) {
      const label = readLeafOrAriaLabel(node, nestedSemantics.has(node));
      if (!label || !HOST_SELECTORS.assistantMessage.prefixPattern.test(label.trim())) continue;
      const rect = node.getBoundingClientRect();
      if (rect.left >= navRight && rect.bottom > CHAT_HEADER_BOTTOM && rect.top < composerTop) {
        messages.push({ node, rect, label });
      }
    }
    messages.sort((a, b) => a.rect.top - b.rect.top);
    const labels = messages.map(({ label }) => label);
    const id = latestChatIdMention(labels);
    const rawRoute = new URL(href).searchParams.get('pulsusNumber');
    const route = isValidThreadId(rawRoute) ? rawRoute : null;
    const signature = labels.map((label) => `${label.length}:${label.slice(-60)}`).join('|');
    const right = messages.length ? Math.max(...messages.map(({ rect }) => rect.right)) : window.innerWidth - 24;
    const lastMessage = messages.at(-1);
    return cachePlan(
      {
        remove: false,
        title: activeTitle,
        id,
        route,
        signature,
        composerTop,
        right,
      },
      lastMessage?.node ?? null,
      lastMessage?.label ?? '',
      nodes.length,
    );
  }

  function applyChatIdButtonPlan(plan) {
    if (!plan || lifetime.signal.aborted) return;
    if (plan.remove) {
      cancelTitleSuggestionDebounce();
      if (currentChatRoute() !== suggestionRoute) suggestionRoute = null;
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
    if (route) {
      requestTitleSuggestion(route, signature);
    } else {
      cancelTitleSuggestionDebounce();
      suggestionRoute = null;
    }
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
        const currentTitle = currentChatHeaderTitle()
          || knownChats.find((chat) => chat.id === activeCatalogueId)?.title
          || '';
        try {
          await runChatAction(() => applyRename(null, (current) => (kind === 'title'
            ? withSuggestedTitle(current, value)
            : withChatId(current, value))), {
            chatId: activeCatalogueId,
            label: currentTitle
              ? t('rowAction.renaming', { title: currentTitle })
              : t('rowAction.working'),
          });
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
    const active = document.activeElement;
    if (isEditableTarget(active)) {
      return true;
    }
    if (!active || active === document.body || active === document.documentElement) {
      return false;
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

      if (isRadarCloseLabel(label)) {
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

      if (isRadarCloseLabel(label)) {
        return 'close';
      }

      if (isRadarActionsLabel(label)) {
        return 'radar-action';
      }

      if (isRadarHeaderLabel(label)) {
        return 'radar-header';
      }

      if (HOST_SELECTORS.radar.cardPattern.combined.test(label)) {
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
      (node) => HOST_SELECTORS.radar.cardPattern.combined.test(semanticLabel(node)),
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
      .find((node) => isVisible(node) && HOST_SELECTORS.radar.discardPattern.combined.test(semanticLabel(node)))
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
      const currentTitle = currentChatHeaderTitle()
        || knownChats.find((chat) => chat.id === activeCatalogueId)?.title
        || '';
      if (action === 'delete') {
        if (selectedChatIds.size > 0) {
          const targetLabel = currentTitle ? `"${currentTitle}"` : t('shortcut.deleteCurrentTargetFallback');
          const count = selectedChatIds.size;
          const shortcut = shortcutLabel(preferences.shortcuts.delete);
          const confirmed = await confirmChatDeletion([currentTitle || t('shortcut.deleteCurrentFallback')], {
            description: count === 1
              ? t('shortcut.deleteCurrentDescOne', { shortcut, target: targetLabel })
              : t('shortcut.deleteCurrentDescMany', { shortcut, target: targetLabel, count }),
          });
          if (!confirmed) {
            toast(
              t('shortcut.deleteCurrentCancelledToast', { shortcut }),
              'info',
            );
            return;
          }
        } else {
          const confirmed = await confirmChatDeletion([currentTitle || t('shortcut.deleteCurrentFallback')]);
          if (!confirmed) return;
        }
      }
      let actionLabel = t('rowAction.working');
      if (action === 'prefix-check' || action === 'prefix-yellow') {
        actionLabel = currentTitle
          ? t('rowAction.prefixing', { title: currentTitle })
          : t('rowAction.working');
      } else if (action === 'delete') {
        actionLabel = currentTitle
          ? t('rowAction.deleting', { title: currentTitle })
          : t('rowAction.working');
      }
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
          await deleteChat(null, currentTitle);
        }
      }, { chatId: activeCatalogueId, label: actionLabel });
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
    includeActivityLabel.className = 'zapia-manager-settings-checkbox';
    includeActivityLabel.htmlFor = includeActivityId;
    const includeActivity = document.createElement('input');
    includeActivity.id = includeActivityId;
    includeActivity.type = 'checkbox';
    includeActivity.checked = preferences.copy.includeActivity;
    const includeActivityText = document.createElement('span');
    includeActivityText.textContent = t('settings.includeActivity');
    includeActivityLabel.append(includeActivity, includeActivityText);
    fields.append(includeActivityLabel);

    const autoHideInfoId = `${idPrefix}-auto-hide-info`;
    const autoHideInfoLabel = document.createElement('label');
    autoHideInfoLabel.className = 'zapia-manager-settings-checkbox';
    autoHideInfoLabel.htmlFor = autoHideInfoId;
    const autoHideInfo = document.createElement('input');
    autoHideInfo.id = autoHideInfoId;
    autoHideInfo.type = 'checkbox';
    autoHideInfo.checked = preferences.notifications?.autoHideInfo !== false;
    const autoHideInfoText = document.createElement('span');
    autoHideInfoText.textContent = t('settings.autoHideInfo');
    autoHideInfoLabel.append(autoHideInfo, autoHideInfoText);
    fields.append(autoHideInfoLabel);

    const actions = document.createElement('div');
    actions.className = 'zapia-manager-settings-actions';

    const notificationHistoryBtn = textButton(
      formatNotificationHistoryLabel(notificationCenter.getState().historyCount),
      t('notifications.openHistoryTooltip'),
      () => {
        const dialogTrigger = managed.getTrigger();
        const returnFocusTarget = (
          dialogTrigger
          && dialogTrigger !== document.body
          && dialogTrigger.isConnected
        )
          ? dialogTrigger
          : document.querySelector('.zapia-manager-settings-trigger');
        managed.close({ restoreFocus: false });
        notificationCenter.openDrawer({
          focusOnOpen: true,
          trigger: returnFocusTarget,
        });
      },
      { className: 'zapia-manager-settings-notifications' },
    );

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

        const saveResult = savePreferences(
          {
            ...preferences,
            locale: languageSelect.value,
            prefixes,
            shortcuts,
            copy: { includeActivity: includeActivity.checked },
            notifications: {
              ...preferences.notifications,
              autoHideInfo: autoHideInfo.checked,
              autoHide: autoHideInfo.checked,
            },
          },
          window.localStorage,
        );
        if (!saveResult.ok) {
          managed.announce(saveResult.message, 'error');
          return;
        }
        markPreferencesPersisted();
        notificationCenter.setAutoHideInfo(autoHideInfo.checked);
        syncManagedSurfaceLanguages(activeLocale(), document);

        closeRowMenu();
        managed.close();
        mountControls({ forceRender: true });
        applyChatIdButtonPlan(readChatIdButtonPlan());
        syncChatInfoTitleCopyButton();
        if (wasSettingsTrigger && !managed.getTrigger()?.isConnected) {
          document.querySelector('.zapia-manager-settings-trigger')?.focus();
        }
      },
    );

    let backupSection = null;
    const staleBackup = inspectStaleThreadBackup(window.localStorage);
    if (staleBackup) {
      backupSection = document.createElement('div');
      backupSection.className = 'zapia-manager-settings-backup-section';

      const backupTitle = document.createElement('h3');
      backupTitle.textContent = t('settings.staleBackupTitle');

      const backupSummary = document.createElement('p');
      if (staleBackup.valid) {
        backupSummary.className = 'zapia-manager-settings-backup-summary';
        const timestamp = formatBackupTimestamp(staleBackup.savedAt);
        const size = formatBackupSize(staleBackup.byteSize);
        backupSummary.textContent = staleBackup.entryCount === 1
          ? t('settings.staleBackupSummaryOne', { timestamp, size })
          : t('settings.staleBackupSummaryMany', { timestamp, count: staleBackup.entryCount, size });
      } else {
        backupSummary.className = 'zapia-manager-settings-backup-warning';
        backupSummary.textContent = t('settings.staleBackupCorrupted');
      }

      const backupActions = document.createElement('div');
      backupActions.className = 'zapia-manager-settings-backup-actions';

      let restoreBackupBtn = null;
      let clearBackupBtn = null;

      restoreBackupBtn = textButton(
        t('settings.restoreBackup'),
        t('settings.restoreBackupTooltip'),
        async () => {
          if (!staleBackup.valid || staleBackup.entryCount === 0) return;
          const timestamp = formatBackupTimestamp(staleBackup.savedAt);
          const choice = await showConfirmDialog({
            title: t('settings.restoreBackupConfirmTitle'),
            description: staleBackup.entryCount === 1
              ? t('settings.restoreBackupConfirmOne', { timestamp })
              : t('settings.restoreBackupConfirmMany', { count: staleBackup.entryCount, timestamp }),
            actions: [
              { id: 'cancel', label: t('settings.cancel'), title: t('settings.restoreBackupCancelTooltip'), isCancel: true },
              { id: 'restore', label: t('settings.restoreBackup'), title: t('settings.restoreBackupConfirmTooltip'), variant: 'danger' },
            ],
          });
          if (choice !== 'restore') return;

          restoreBackupBtn.disabled = true;
          clearBackupBtn.disabled = true;
          try {
            await restoreStaleThreadsFromBackup();
          } catch (error) {
            restoreBackupBtn.disabled = !staleBackup.valid || staleBackup.entryCount === 0;
            clearBackupBtn.disabled = false;
            managed.announce(
              t('settings.restoreBackupFailed', { reason: error?.message || t('error.unknown') }),
              'error',
            );
            return;
          }
          window.location.reload();
        },
      );
      restoreBackupBtn.disabled = !staleBackup.valid || staleBackup.entryCount === 0;

      clearBackupBtn = textButton(
        t('settings.clearBackup'),
        t('settings.clearBackupTooltip'),
        () => {
          clearStaleThreadBackup(window.localStorage);
          backupSection.remove();
          save.focus();
          if (hasUnsavedPreferences) {
            const retryResult = persistInMemoryPreferences();
            if (retryResult.ok) {
              managed.announce(t('settings.clearBackupAndSavedAnnounce'), 'info');
              return;
            }
          }
          managed.announce(t('settings.clearBackupAnnounce'), 'info');
        },
      );

      backupActions.append(restoreBackupBtn, clearBackupBtn);
      backupSection.append(backupTitle, backupSummary, backupActions);
    }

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
          const result = unhideChat(hidden.id);
          if (result && !result.ok) {
            managed.announce(result.message, 'error');
            return;
          }
          const nextTarget = row.nextElementSibling?.querySelector('button')
            || row.previousElementSibling?.querySelector('button')
            || null;
          row.remove();
          if (!hiddenList.children.length) hiddenSection.remove();
          if (!focusIfAvailable(nextTarget, document)) {
            focusIfAvailable(save, document);
          }
          if (result && !result.persisted) {
            const expectedMessage = result.message || (
              result.code === 'QUOTA_EXCEEDED'
                ? t('storage.sessionOnlyQuota')
                : t('storage.sessionOnlyGeneric')
            );
            if (managed.statusNode.textContent !== expectedMessage) {
              managed.announce(expectedMessage, 'warning');
            }
          }
        });
        row.append(label, restore);
        hiddenList.append(row);
      }
      hiddenSection.append(hiddenTitle, hiddenList);
    }

    fields.append(notificationHistoryBtn);
    actions.append(cancel, save);
    dialog.append(heading, fields, feedback, actions);
    if (backupSection) {
      dialog.append(backupSection);
    }
    if (hiddenSection) {
      dialog.append(hiddenSection);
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
      if (
        !event.isTrusted
        || event.target?.tagName !== 'FLT-SEMANTICS'
        || event.clientY < CHAT_HEADER_BOTTOM
        || isRadarOverlayOpen()
      ) return;
      const navRight = getNavRight();
      if (event.clientX < navRight) return;
      const composerTop = getCachedComposerTop();
      // No chat composer means this is not a conversation view (Radar, empty states):
      // every control there is meant to be clicked, so the guard stays out of the way.
      if (composerTop === null) return;
      if (isChatBodyPoint({
        clientX: event.clientX,
        clientY: event.clientY,
        navRight,
        composerTop,
      })) {
        event.stopImmediatePropagation();
        event.preventDefault();
      }
    }, { capture: true, signal: lifetime.signal });
  }

  function installSelectedChatTextCopy() {
    const selectedChatText = () => {
      if (location.pathname !== '/chat') return null;
      const selection = window.getSelection();
      if (!selection?.rangeCount) return null;
      const text = selection.toString();
      if (!text.trim()) return null;
      const rect = selection.getRangeAt(0).getBoundingClientRect();
      if (!rect) return null;
      const clientY = rect.top + rect.height / 2;
      if (clientY < CHAT_HEADER_BOTTOM) return null;
      const navRight = getNavRight();
      const clientX = rect.left + rect.width / 2;
      if (clientX < navRight) return null;
      const composerTop = getCachedComposerTop();
      if (composerTop === null) return null;
      return selectedChatTextForCopy({
        pathname: location.pathname,
        text,
        rect,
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
        || document.querySelector('dialog[open][data-zapia-manager-control]')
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
  let knownChatIndexById = new Map();
  let chatListVersion = 0;
  let normalizedTitleCache = new Map();
  let normalizedTitleCacheVersion = -1;
  let baseCatalogueCache = { key: null, chats: [] };
  let filteredChatsCache = { key: null, chats: [] };
  let chatScanRunning = false;
  let scanFoundCount = 0;
  let scanAbortController = null;
  let copyAbortController = null;
  let batchAbortController = null;
  let copyState = null;
  let activeRowAction = null;
  let isSearchComposing = false;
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

  function rebuildKnownChatIndex(chats) {
    const nextIndex = new Map();
    for (let i = 0; i < chats.length; i += 1) {
      const { id } = chats[i];
      if (!nextIndex.has(id)) nextIndex.set(id, i);
    }
    knownChatIndexById = nextIndex;
  }

  if (knownChats.length) {
    rebuildNormalizedTitleCache(knownChats);
    rebuildKnownChatIndex(knownChats);
  }

  function setKnownChats(next) {
    knownChats = next;
    chatListVersion += 1;
    rebuildNormalizedTitleCache(knownChats);
    rebuildKnownChatIndex(knownChats);
    pruneRowPool();
  }

  function pruneSelection() {
    const known = new Set(knownChats.map(({ id }) => id));

    for (const id of [...selectedChatIds]) {
      if (!known.has(id)) selectedChatIds.delete(id);
    }
  }

  function baseCatalogueCacheKey() {
    return `${chatListVersion}|${preferencesVersion}|${filtersVersion}|${unreadVersion}|${pendingVersion}|${threadsVersion}`;
  }

  function filteredChatsCacheKey() {
    return `${baseCatalogueCacheKey()}|${catalogueSearchQuery}`;
  }

  function baseCatalogueChats() {
    const key = baseCatalogueCacheKey();
    if (baseCatalogueCache.key === key) return baseCatalogueCache.chats;
    const visibleKnownChats = excludeHiddenChats(knownChats, preferences.hiddenChats)
      .map((chat) => ({
        ...chat,
        unread: chat.threadId ? (unreadByThreadId.get(chat.threadId) ?? 0) : unreadCountForTitle(chat.title),
        pending: chat.threadId ? pendingThreadIds.has(chat.threadId) : isReplyPendingForTitle(chat.title),
      }));
    const chats = catalogueView(visibleKnownChats, activeFilters, preferences.prefixes, preferences.view);
    baseCatalogueCache = { key, chats };
    return chats;
  }

  function filteredChats() {
    const key = filteredChatsCacheKey();
    if (filteredChatsCache.key === key) return filteredChatsCache.chats;
    const chats = filterChatsByQuery(
      baseCatalogueChats(),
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

  function captureNativeSections(viewport, navButtons = null) {
    if (!viewport?.nav) return;
    const rawMarkers = navButtons
      ? navButtons.filter((node) => (
        node.hasAttribute
          ? node.hasAttribute('aria-expanded')
          : node.getAttribute('aria-expanded') !== null
      ))
      : [...viewport.nav.querySelectorAll('flt-semantics[role="button"][aria-expanded]')];
    const markers = rawMarkers.filter((marker) => !marker.closest?.('[data-zapia-manager-control]'));
    if (!markers.length) return;

    let matchedByLabel = false;
    for (const marker of markers) {
      const label = semanticLabel(marker);
      const isPinned = isPinnedSectionLabel(label);
      const isChats = !isPinned && isChatsSectionLabel(label);
      if (!isPinned && !isChats) continue;
      const group = marker.parentElement;
      if (!group) continue;
      const bounds = nativeSections.get(group) ?? {};
      const rect = marker.getBoundingClientRect();
      const origin = group.getBoundingClientRect().top - group.scrollTop;
      if (isPinned) bounds.start = rect.bottom - origin;
      else bounds.end = rect.top - origin;
      nativeSections.set(group, bounds);
      matchedByLabel = true;
    }

    if (matchedByLabel) return;

    // Structural fallback when section header labels change: use the first two
    // expandable markers inside a sidebar group (pinned header, then chats header).
    const markersByGroup = new Map();
    for (const marker of markers) {
      const group = marker.parentElement;
      if (!group) continue;
      const list = markersByGroup.get(group) ?? [];
      list.push({ marker, rect: marker.getBoundingClientRect() });
      markersByGroup.set(group, list);
    }

    for (const [group, entries] of markersByGroup) {
      if (entries.length < 2) continue;
      entries.sort((first, second) => first.rect.top - second.rect.top);
      const [pinnedEntry, chatsEntry] = entries;
      const origin = group.getBoundingClientRect().top - group.scrollTop;
      const bounds = nativeSections.get(group) ?? {};
      bounds.start = pinnedEntry.rect.bottom - origin;
      bounds.end = chatsEntry.rect.top - origin;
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
    const navButtons = viewport?.nav
      ? [...viewport.nav.querySelectorAll('flt-semantics[role="button"]')]
      : null;
    captureNativeSections(viewport, navButtons);
    const rowRects = new Map();
    const groupOrigins = new Map();
    return discoverChatRows(viewport, false, rowRects, navButtons).map(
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

  async function scrollSidebar(deltaY, timeoutMs = 600, signal = null) {
    if (signal?.aborted) throw createAbortError('Chat scan canceled.');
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
      if (signal?.aborted) throw createAbortError('Chat scan canceled.');

      if (sidebarSignature() !== before) {
        await nextFrame();
        if (signal?.aborted) throw createAbortError('Chat scan canceled.');
        await nextFrame();
        if (signal?.aborted) throw createAbortError('Chat scan canceled.');
        return true;
      }
    }

    return false;
  }

  async function scrollSidebarStep(deltaY, signal = null) {
    if (signal?.aborted) throw createAbortError('Chat scan canceled.');
    if (await scrollSidebar(deltaY, 800, signal)) return true;

    return scrollSidebar(deltaY, 1800, signal);
  }

  function nativeNavigationAtHome(viewport = getChatViewport(), navButtons = null) {
    if (!viewport?.nav) return false;
    const buttons = navButtons ?? [...viewport.nav.querySelectorAll('flt-semantics[role="button"]')];
    const first = buttons.find((element) => isNewChatLabel(semanticLabel(element)));
    return Boolean(first && first.getBoundingClientRect().top >= viewport.navRect.top + HEADER_CLIP_TOP);
  }

  async function scrollSidebarToTop(signal = null) {
    if (!getChatViewport()?.nav) return;
    while (!nativeNavigationAtHome()) {
      if (signal?.aborted) throw createAbortError('Chat scan canceled.');
      if (!(await scrollSidebarStep(-SIDEBAR_SCROLL_STEP * 8, signal))) return;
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

  function createLinkedAbortController() {
    const controller = new AbortController();
    const onLifetimeAbort = () => controller.abort();
    if (lifetime.signal.aborted) {
      controller.abort();
    } else {
      lifetime.signal.addEventListener('abort', onLifetimeAbort, { once: true });
    }
    return {
      controller,
      cleanup() {
        lifetime.signal.removeEventListener('abort', onLifetimeAbort);
      },
    };
  }

  function cancelActiveOperation() {
    if (scanAbortController) {
      scanAbortController.abort();
      if (!lifetime.signal.aborted) {
        if (panelShell) syncProgressBanner(panelShell);
        else renderManagerPanel();
      }
      return;
    }
    if (copyAbortController) {
      copyAbortController.abort();
      if (!lifetime.signal.aborted) {
        updateCopyProgress();
      }
      return;
    }
    if (batchAbortController) {
      batchAbortController.abort();
      if (!lifetime.signal.aborted) {
        updateBatchProgress();
      }
    }
  }

  async function scanAllChats(options = {}) {
    if (chatScanRunning || chatActionDepth > 0) return;

    const trailing = options?.trailing !== false;
    const { controller, cleanup } = createLinkedAbortController();
    const { signal } = controller;
    scanAbortController = controller;
    chatScanRunning = true;
    scanFoundCount = 0;
    nativeSections = new WeakMap();
    chatListVersion += 1;
    renderManagerPanel();

    const merger = createChatListMerger();
    let aborted = false;
    let foundBeforeAbort = 0;

    try {
      if (apiSession) {
        if (!activeThreadSync) {
          chainAttempts = 0;
          lastThreadListRefresh = 0;
        }
        await fetchThreadChain({
          incremental: false,
          trailing,
          resetAttempts: true,
          signal,
          onProgress: (count) => {
            scanFoundCount = count;
            renderManagerPanel();
          },
        });
        if (signal.aborted) throw createAbortError('Chat scan canceled.');
        reconcileCatalogue({ allowDuringScan: true });
        return;
      }

      if (!getChatViewport()?.nav) return;

      await scrollSidebarToTop(signal);

      for (;;) {
        if (signal.aborted) throw createAbortError('Chat scan canceled.');
        merger.merge(collectSidebarChats());
        if (merger.items.length !== scanFoundCount) {
          scanFoundCount = merger.items.length;
          renderManagerPanel();
        }

        if (!(await scrollSidebarStep(SIDEBAR_SCROLL_STEP, signal))) break;
      }

      for (;;) {
        if (signal.aborted) throw createAbortError('Chat scan canceled.');
        merger.merge(collectSidebarChats());
        if (merger.items.length !== scanFoundCount) {
          scanFoundCount = merger.items.length;
          renderManagerPanel();
        }

        if (!(await scrollSidebarStep(-SIDEBAR_SCROLL_STEP, signal))) break;
      }

      merger.merge(collectSidebarChats());
      scanFoundCount = merger.items.length;

      if (merger.items.length) {
        setKnownChats(merger.items);
        catalogueComplete = true;
        pruneSelection();
      }

      await scrollSidebarToTop(signal);
    } catch (error) {
      if (error?.name === 'AbortError') {
        aborted = true;
        foundBeforeAbort = scanFoundCount;
        if (!lifetime.signal.aborted) {
          if (apiSession) {
            if (threadListFromPages(threadPages)) {
              reconcileCatalogue({ allowDuringScan: true });
            } else {
              const partialThreads = partialThreadListFromPages(threadPages);
              if (partialThreads.size) {
                const { next: partialChats } = reconcileChatList(knownChats, partialThreads.values());
                if (partialChats.length) {
                  setKnownChats(mergeChatList(knownChats, partialChats));
                  pruneSelection();
                }
              }
            }
          } else if (merger.items.length) {
            setKnownChats(mergeChatList(knownChats, merger.items));
            pruneSelection();
          }
        }
      } else {
        throw error;
      }
    } finally {
      cleanup();
      scanAbortController = null;
      chatScanRunning = false;
      scanFoundCount = 0;
      chatListVersion += 1;
      if (!lifetime.signal.aborted) {
        if (aborted) {
          renderManagerPanel();
          const locale = activeLocale();
          const cancelText = foundBeforeAbort > 0
            ? (foundBeforeAbort === 1
              ? t('scan.canceledFoundOne', {}, locale)
              : t('scan.canceledFoundMany', { count: foundBeforeAbort }, locale))
            : t('scan.canceled', {}, locale);
          toast(cancelText, 'warning', {
            actions: [
              {
                label: t('scan.restartButton', {}, locale),
                title: t('scan.restartTooltip', {}, locale),
                tone: 'info',
                dismissOnClick: true,
                onClick: () => scanAllChats({ trailing }).catch((err) => reportActionError(err, 'Chat scan failed')),
              },
            ],
          });
        } else {
          mountControls();
          if (panelShell) renderManagerPanel();
        }
      }
    }
  }

  function scheduleChatRescan() {
    if (lifetime.signal.aborted) return;
    window.clearTimeout(rescanTimer);

    rescanTimer = later(() => {
      void scanAllChats().catch((error) => reportActionError(error, 'Scheduled chat rescan failed'));
    }, 2500);
  }

  async function runChatAction(task, { refresh = true, chatId = null, label = '' } = {}) {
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
    activeRowAction = chatId || label
      ? { chatId, label: label || t('rowAction.working'), rowLabel: null }
      : null;
    const actionCursors = new Set();
    const previousActionCursors = activeActionCursors;
    activeActionCursors = actionCursors;
    renderManagerPanel();

    try {
      await task();
    } finally {
      activeActionCursors = previousActionCursors;
      chatActionDepth -= 1;
      if (chatActionDepth === 0) activeRowAction = null;
      reconcileCatalogue();
      const collectedCursors = [...actionCursors];
      if (refresh) {
        refreshAfterAction({
          targetCursors: collectedCursors.length ? collectedCursors : null,
        });
      }
      renderManagerPanel();
    }
  }

  function queueFromSelection() {
    deletionQueue = knownChats
      .map(({ id }) => id)
      .filter((id) => selectedChatIds.has(id));
  }

  // Summary of a batch of per-chat actions; failures are listed instead of aborting the batch.
  function summarizeBatch(pastTense, total, done, failed, locale = 'en', options = {}) {
    let resolvedLocale = locale;
    let resolvedOptions = options;
    if (locale && typeof locale === 'object') {
      resolvedOptions = locale;
      resolvedLocale = locale.locale ?? 'en';
    }
    const canceled = Boolean(resolvedOptions?.canceled);
    const remaining = Math.max(0, total - done - failed.length);

    if (canceled) {
      if (!failed.length) {
        return {
          kind: 'info',
          text: remaining === 1
            ? t('batch.summaryCanceledOne', { pastTense, done, total }, resolvedLocale)
            : t('batch.summaryCanceledMany', { pastTense, done, total, remaining }, resolvedLocale),
        };
      }
      const names = failed.slice(0, 3).map((item) => `"${item.title}"`).join(', ');
      const more = failed.length > 3 ? t('batch.moreFailed', { count: failed.length - 3 }, resolvedLocale) : '';
      return {
        kind: 'warning',
        text: remaining === 1
          ? t('batch.summaryCanceledFailedOne', {
            pastTense,
            done,
            total,
            names,
            more,
            reason: failed[0].message,
          }, resolvedLocale)
          : t('batch.summaryCanceledFailedMany', {
            pastTense,
            done,
            total,
            remaining,
            names,
            more,
            reason: failed[0].message,
          }, resolvedLocale),
      };
    }

    if (!failed.length) {
      return {
        kind: 'info',
        text: done === 1
          ? t('batch.summaryOne', { pastTense }, resolvedLocale)
          : t('batch.summaryMany', { pastTense, count: done }, resolvedLocale),
      };
    }
    const names = failed.slice(0, 3).map((item) => `"${item.title}"`).join(', ');
    const more = failed.length > 3 ? t('batch.moreFailed', { count: failed.length - 3 }, resolvedLocale) : '';
    return {
      kind: done ? 'warning' : 'error',
      text: t('batch.summaryFailed', {
        pastTense,
        done,
        total,
        names,
        more,
        reason: failed[0].message,
      }, resolvedLocale),
    };
  }

  // Runs one action per target chat. Explicit targetIds resolve against knownChats; otherwise the
  // live selection is queued. A failure on one chat is recorded and the rest still run; failed
  // chats stay selected and recovery toasts carry the exact remaining or failed IDs plus preflight.
  async function runBatchAction(verb, pastTense, worker, options = {}) {
    const preflight = typeof options?.preflight === 'function' ? options.preflight : null;
    const hasExplicitTargets = Array.isArray(options?.targetIds);
    const chatById = new Map(knownChats.map((chat) => [chat.id, chat]));
    let targetChats;

    if (hasExplicitTargets) {
      const seenTargetIds = new Set();
      targetChats = [];
      for (const id of options.targetIds) {
        if (seenTargetIds.has(id)) continue;
        seenTargetIds.add(id);
        const chat = chatById.get(id);
        if (chat) targetChats.push(chat);
      }
      if (!targetChats.length) {
        throw createCodedError(
          'SELECTED_CHATS_NOT_FOUND',
          'None of the original target chats were found in the current Zapia chat list.',
        );
      }
    } else {
      queueFromSelection();
      if (!deletionQueue.length) {
        throw createCodedError('NO_CHATS_SELECTED', 'Select at least one chat.');
      }
      targetChats = deletionQueue
        .map((id) => chatById.get(id))
        .filter(Boolean);
      if (!targetChats.length) {
        deletionQueue = [];
        throw createCodedError('NO_CHATS_SELECTED', 'Select at least one chat.');
      }
    }

    const ids = targetChats.map((chat) => chat.id);
    deletionQueue = [...ids];

    if (preflight) {
      let allowed;
      try {
        allowed = await preflight(targetChats);
      } catch (error) {
        deletionQueue = [];
        throw error;
      }
      if (allowed === false) {
        deletionQueue = [];
        return;
      }
    }

    const threadIdByChatId = new Map();
    const affectedThreadIds = [];
    for (const chat of targetChats) {
      const threadId = chat.threadId ?? threadIdsForTitle(chat.title)[0] ?? null;
      if (threadId) {
        threadIdByChatId.set(chat.id, threadId);
        affectedThreadIds.push(threadId);
      }
    }
    const { controller: batchController, cleanup } = createLinkedAbortController();
    batchAbortController = batchController;
    const failed = [];
    const completedIds = new Set();
    const completedThreadIds = [];
    let done = 0;
    let canceled = false;

    try {
      await runChatAction(async () => {
        try {
          for (const [index, id] of ids.entries()) {
            if (batchController.signal.aborted) {
              if (lifetime.signal.aborted) {
                throw batchController.signal.reason ?? createAbortError('Batch action canceled.');
              }
              canceled = true;
              break;
            }
            batchProgress = `${verb} ${index + 1}/${ids.length}`;
            updateBatchProgress();
            try {
              await worker(id);
              selectedChatIds.delete(id);
              completedIds.add(id);
              done += 1;
              const threadId = threadIdByChatId.get(id);
              if (threadId) completedThreadIds.push(threadId);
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
          if (!canceled && batchController.signal.aborted) {
            if (lifetime.signal.aborted) {
              throw batchController.signal.reason ?? createAbortError('Batch action canceled.');
            }
            canceled = done + failed.length < ids.length;
          }
        } finally {
          batchProgress = '';
        }
      }, { refresh: false });
    } finally {
      cleanup();
      if (batchAbortController === batchController) {
        batchAbortController = null;
      }
      batchProgress = '';
      deletionQueue = [];
    }

    const refreshThreadIds = canceled ? completedThreadIds : affectedThreadIds;
    if (!canceled || done > 0) {
      const cursors = pageCursorsForThreadIds(threadPages, refreshThreadIds);
      refreshAfterAction({ targetCursors: cursors.length ? cursors : null });
    }
    const locale = activeLocale();
    const remaining = Math.max(0, ids.length - done - failed.length);
    const resumeIds = ids.filter((id) => !completedIds.has(id));
    const retryIds = failed.map((item) => item.id);
    const result = summarizeBatch(pastTense, ids.length, done, failed, locale, { canceled });
    const actions = [];
    if (canceled && remaining > 0) {
      actions.push({
        label: t('batch.resumeButton', {}, locale),
        title: t('batch.resumeTooltip', {}, locale),
        tone: 'info',
        dismissOnClick: true,
        onClick: () => runBatchAction(verb, pastTense, worker, {
          targetIds: resumeIds,
          preflight,
        }),
      });
    } else if (failed.length) {
      actions.push({
        label: t('toast.retry', {}, locale),
        title: t('batch.retryTooltip', { verb: verb.toLowerCase() }, locale),
        tone: 'warning',
        dismissOnClick: true,
        onClick: () => runBatchAction(verb, pastTense, worker, {
          targetIds: retryIds,
          preflight,
        }),
      });
    }
    if (failed.length) {
      actions.push({
        label: t('toast.copyDiagnostic', {}, locale),
        title: t('batch.copyDiagnosticTooltip', {}, locale),
        onClick: async () => {
          const report = {
            timestamp: new Date().toISOString(),
            action: verb,
            total: ids.length,
            done,
            failed,
            currentUrl: location.href,
            userAgent: navigator.userAgent,
          };
          try {
            await writeClipboardText(JSON.stringify(report, null, 2));
            toast(t('toast.diagnosticCopied'), 'info');
          } catch {
            toast(t('toast.diagnosticCopyFailed'), 'error');
          }
        },
      });
    }
    const toastOptions = actions.length ? { actions } : {};
    toast(result.text, result.kind, toastOptions);
    mountControls();
  }

  function applyPrefixToSelectedChats(prefix) {
    return runBatchAction(
      t('batch.verbPrefixing'),
      t('batch.pastPrefixed'),
      (id) => rediscoverAndApply(id, prefix),
    );
  }

  function removePrefixFromSelectedChats() {
    return runBatchAction(
      t('batch.verbRemovingPrefix'),
      t('batch.pastRemovedPrefix'),
      rediscoverAndRemovePrefix,
    );
  }

  async function deleteSelectedChats() {
    const confirmDeleteBatch = async (targetChats) => {
      if (nativeDeleteDialogOpen()) {
        throw createCodedError(
          'NATIVE_DIALOG_OPEN',
          'Finish or cancel the native Zapia dialog before deleting another chat.',
        );
      }
      return confirmChatDeletion(targetChats.map((chat) => chat.title));
    };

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
      { preflight: confirmDeleteBatch },
    );
  }

  let lastSelectionDropNoticeId = null;

  function captureViewSelectionSnapshot() {
    return {
      filters: new Set(activeFilters),
      view: { ...preferences.view },
      searchQuery: catalogueSearchQuery,
      selection: new Set(selectedChatIds),
      anchorId: selectionAnchorId,
    };
  }

  function restoreViewSelectionSnapshot(snapshot) {
    if (!snapshot) return;
    activeFilters.clear();
    for (const filter of snapshot.filters) activeFilters.add(filter);
    filtersVersion += 1;

    const viewChanged = Object.keys(snapshot.view).some(
      (key) => preferences.view[key] !== snapshot.view[key],
    );
    if (viewChanged) {
      applyPreferenceUpdate(
        { ...preferences, view: { ...preferences.view, ...snapshot.view } },
      );
    }

    cancelSearchDebounce();
    catalogueSearchQuery = snapshot.searchQuery;

    const chats = filteredChats();
    const shown = new Set(chats.map(({ id }) => id));
    selectedChatIds.clear();
    for (const id of snapshot.selection) {
      if (shown.has(id)) selectedChatIds.add(id);
    }
    selectionAnchorId = snapshot.anchorId && selectedChatIds.has(snapshot.anchorId)
      ? snapshot.anchorId
      : null;

    renderManagerPanel(chats);
  }

  function pruneHiddenSelection(chats = filteredChats(), { undoSnapshot = null, reasonKey = 'selection.reasonViewChange' } = {}) {
    const shown = new Set(chats.map(({ id }) => id));
    let droppedCount = 0;

    for (const id of [...selectedChatIds]) {
      if (!shown.has(id)) {
        selectedChatIds.delete(id);
        droppedCount += 1;
      }
    }

    if (droppedCount > 0 && undoSnapshot) {
      if (lastSelectionDropNoticeId !== null) {
        notificationCenter.dismissNotice(lastSelectionDropNoticeId);
        lastSelectionDropNoticeId = null;
      }
      const reasonText = t(reasonKey);
      lastSelectionDropNoticeId = toast(
        droppedCount === 1
          ? t('selection.droppedOne', { reason: reasonText })
          : t('selection.droppedMany', { count: droppedCount, reason: reasonText }),
        'warning',
        {
          action: {
            label: t('selection.undo'),
            title: t('selection.undoTooltip'),
            onClick: () => {
              lastSelectionDropNoticeId = null;
              restoreViewSelectionSnapshot(undoSnapshot);
            },
          },
        },
      );
    }
    return chats;
  }

  function toggleFilter(filter) {
    const undoSnapshot = captureViewSelectionSnapshot();
    if (activeFilters.has(filter)) {
      activeFilters.delete(filter);
    } else {
      activeFilters.add(filter);
    }
    filtersVersion += 1;

    const chats = pruneHiddenSelection(filteredChats(), {
      undoSnapshot,
      reasonKey: 'selection.reasonFilterChange',
    });
    renderManagerPanel(chats);
  }

  function hideChat(chatId, chatTitle = '') {
    const current = preferences.hiddenChats ?? [];
    if (current.some((c) => c.id === chatId)) {
      return {
        ok: true,
        alreadyHidden: true,
        persisted: !hasUnsavedPreferences,
        appliedInMemory: false,
      };
    }
    const displayTitle = chatTitle || chatId;
    const result = applyPreferenceUpdate(
      { ...preferences, hiddenChats: [...current, { id: chatId, title: displayTitle }] },
      {
        warningMessage: (saveResult) => (
          saveResult.code === 'QUOTA_EXCEEDED'
            ? t('storage.hiddenChatSessionOnlyQuota', { title: displayTitle })
            : t('storage.hiddenChatSessionOnlyGeneric', { title: displayTitle })
        ),
      },
    );
    selectedChatIds.delete(chatId);
    const chats = pruneHiddenSelection();
    renderManagerPanel(chats);
    return {
      ok: true,
      alreadyHidden: false,
      persisted: result.persisted,
      appliedInMemory: result.appliedInMemory,
      code: result.code ?? null,
      message: result.message ?? null,
    };
  }

  function unhideChat(chatId) {
    const current = preferences.hiddenChats ?? [];
    const target = current.find((c) => c.id === chatId);
    if (!target) {
      return {
        ok: true,
        alreadyVisible: true,
        persisted: !hasUnsavedPreferences,
        appliedInMemory: false,
        code: null,
        message: null,
      };
    }
    const displayTitle = target.title || chatId;
    let resolvedWarningMessage = null;
    const result = applyPreferenceUpdate(
      { ...preferences, hiddenChats: current.filter((c) => c.id !== chatId) },
      {
        warningMessage: (saveResult) => {
          resolvedWarningMessage = saveResult.code === 'QUOTA_EXCEEDED'
            ? t('storage.restoredChatSessionOnlyQuota', { title: displayTitle })
            : t('storage.restoredChatSessionOnlyGeneric', { title: displayTitle });
          return resolvedWarningMessage;
        },
      },
    );
    renderManagerPanel();
    return {
      ok: true,
      alreadyVisible: false,
      persisted: result.persisted,
      appliedInMemory: result.appliedInMemory,
      code: result.code ?? null,
      message: resolvedWarningMessage ?? result.message ?? null,
    };
  }

  async function attemptUnavailableChatDelete(chat) {
    try {
      await runChatAction(async () => {
        const row = await findChatRow(chat.id);
        await deleteChat(row);
        toast(t('recovery.deleted', { title: chat.title }), 'info');
      }, {
        refresh: true,
        chatId: chat.id,
        label: chat.title ? t('rowAction.deleting', { title: chat.title }) : t('rowAction.working'),
      });
    } catch (deleteError) {
      recordUnavailableChatFailure(deleteError, chat);
    }
  }

  function recordUnavailableChatFailure(error, chat) {
    const payload = buildSupportDiagnosticPayload(error, {
      id: chat.id,
      title: chat.title,
      url: location.href,
    });
    console.error('[Zapia Manager] Unrecoverable chat diagnostic report for Zapia support:', payload);
    const hideResult = hideChat(chat.id, chat.title);
    toast(
      hideResult.persisted
        ? t('recovery.hiddenAfterFailure', { title: chat.title })
        : t('recovery.hiddenAfterFailureSessionOnly', { title: chat.title }),
      'warning',
      {
        actions: [
          {
            label: t('toast.retry'),
            title: t('recovery.retryDeleteTooltip', { title: chat.title }),
            variant: 'warning',
            onClick: async ({ dismiss }) => {
              dismiss();
              unhideChat(chat.id);
              await attemptUnavailableChatDelete(chat);
            },
          },
          {
            label: t('toast.copyDiagnostic'),
            title: t('recovery.copyDiagnosticTooltip'),
            onClick: async () => {
              try {
                await writeClipboardText(JSON.stringify(payload, null, 2));
                toast(t('toast.diagnosticCopied'), 'info');
              } catch (copyError) {
                toast(copyError?.message || t('toast.diagnosticCopyFailed'), 'error');
              }
            },
          },
        ],
      },
    );
  }

  async function promptUnavailableChatRecovery(chatId) {
    const chat = knownChats.find((c) => c.id === chatId) ?? { id: chatId, title: chatId };
    const choice = await showConfirmDialog({
      title: t('recovery.dialogTitle'),
      description: t('recovery.dialogDesc'),
      items: [chat.title],
      actions: [
        { id: 'cancel', label: t('dialog.cancel'), title: t('recovery.cancelTooltip'), isCancel: true },
        { id: 'hide', label: t('recovery.hide'), title: t('recovery.hideTooltip') },
        { id: 'delete', label: t('menu.delete'), title: t('recovery.deleteTooltip'), variant: 'danger' },
      ],
    });
    if (!choice) return;
    if (choice === 'hide') {
      const hideResult = hideChat(chat.id, chat.title);
      if (hideResult.persisted) {
        toast(t('recovery.hiddenToast', { title: chat.title }), 'info');
      }
      return;
    }
    if (choice !== 'delete') return;

    await attemptUnavailableChatDelete(chat);
  }

  function setViewOption(key, value) {
    const undoSnapshot = captureViewSelectionSnapshot();
    applyPreferenceUpdate(
      { ...preferences, view: { ...preferences.view, [key]: value } },
    );
    const chats = pruneHiddenSelection(filteredChats(), {
      undoSnapshot,
      reasonKey: 'selection.reasonViewOptionChange',
    });
    renderManagerPanel(chats);
  }

  function togglePanelMinimized() {
    const nextMinimized = !preferences.panel.minimized;
    if (nextMinimized) closeRowMenu();
    applyPreferenceUpdate(
      { ...preferences, panel: { ...preferences.panel, minimized: nextMinimized } },
    );
    renderManagerPanel();
  }

  const SEARCH_DEBOUNCE_MS = 120;
  let searchDebounceTimer = null;

  function cancelSearchDebounce() {
    if (searchDebounceTimer === null) return;
    window.clearTimeout(searchDebounceTimer);
    ownedTimeouts.delete(searchDebounceTimer);
    searchDebounceTimer = null;
  }

  function scheduleCatalogueSearchQuery(query) {
    if (panelShell) {
      const hasInput = Boolean(query);
      if (panelShell.searchClearBtn.hidden === hasInput) {
        panelShell.searchClearBtn.hidden = !hasInput;
      }
    }
    cancelSearchDebounce();
    searchDebounceTimer = later(() => {
      searchDebounceTimer = null;
      setCatalogueSearchQuery(query);
    }, SEARCH_DEBOUNCE_MS);
  }

  function clearCatalogueSearch() {
    const hadPendingDebounce = searchDebounceTimer !== null;
    cancelSearchDebounce();
    const hasInputValue = Boolean(panelShell?.searchInput?.value);
    if (!catalogueSearchQuery && !hadPendingDebounce && !hasInputValue) return;
    if (!catalogueSearchQuery) {
      isSearchComposing = false;
      if (panelShell) {
        panelShell.searchInput.value = '';
        panelShell.searchClearBtn.hidden = true;
        panelShell.searchInput.focus();
      }
      return;
    }
    const undoSnapshot = captureViewSelectionSnapshot();
    catalogueSearchQuery = '';
    isSearchComposing = false;
    const chats = pruneHiddenSelection(filteredChats(), {
      undoSnapshot,
      reasonKey: 'selection.reasonClearingSearch',
    });
    renderManagerPanel(chats, { focusKey: 'filter:search-input' });
  }

  function resetCatalogueFilters() {
    const hasChips = activeFilters.size > 0;
    const hasViewFilters = Boolean(preferences.view.onlyUnprefixed || preferences.view.hideCompleted);
    if (!hasChips && !hasViewFilters) return;
    const undoSnapshot = captureViewSelectionSnapshot();
    if (hasChips) {
      activeFilters.clear();
      filtersVersion += 1;
    }
    if (hasViewFilters) {
      applyPreferenceUpdate({
        ...preferences,
        view: {
          ...preferences.view,
          onlyUnprefixed: false,
          hideCompleted: false,
        },
      });
    }
    const chats = pruneHiddenSelection(filteredChats(), {
      undoSnapshot,
      reasonKey: 'selection.reasonResettingFilters',
    });
    const focusKey = chats.length
      ? `row:open:${chats[0].id}`
      : (catalogueSearchQuery ? 'filter:search-input' : 'filter:unprefixed');
    renderManagerPanel(chats, { focusKey });
  }

  function setCatalogueSearchQuery(query) {
    cancelSearchDebounce();
    if (catalogueSearchQuery === query) {
      if (panelShell) {
        const hasSearchQuery = Boolean(catalogueSearchQuery);
        if (panelShell.searchClearBtn.hidden === hasSearchQuery) {
          panelShell.searchClearBtn.hidden = !hasSearchQuery;
        }
      }
      return;
    }
    const undoSnapshot = captureViewSelectionSnapshot();
    catalogueSearchQuery = query;
    const chats = pruneHiddenSelection(filteredChats(), {
      undoSnapshot,
      reasonKey: 'selection.reasonSearchChange',
    });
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
      }, { refresh: false, chatId: chat.id, label: t('rowAction.renaming', { title: chat.title }) });
    }, { role: 'menuitem', tabIndex: -1 });

    const copyContextItem = textButton(t('panel.copyContext'), t('panel.copyContextTooltip'), async () => {
      closeRowMenu({ restoreFocus: false });
      await copySelectedChatsContext([chat]);
    }, { role: 'menuitem', tabIndex: -1 });

    const prefix0Item = textButton(
      t('menu.prefix', { emoji: preferences.prefixes[0] }),
      t('menu.prefixTooltip', { emoji: preferences.prefixes[0] }),
      async () => {
        closeRowMenu({ restoreFocus: false });
        await runChatAction(async () => {
          await rediscoverAndApply(chat.id, `${preferences.prefixes[0]} `);
        }, { chatId: chat.id, label: t('rowAction.prefixing', { title: chat.title }) });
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
        }, { chatId: chat.id, label: t('rowAction.prefixing', { title: chat.title }) });
      },
      { role: 'menuitem', tabIndex: -1 },
    );

    const removePrefixItem = textButton(t('menu.removePrefix'), t('menu.removePrefixTooltip'), async () => {
      closeRowMenu({ restoreFocus: false });
      await runChatAction(async () => {
        await rediscoverAndRemovePrefix(chat.id);
      }, { chatId: chat.id, label: t('rowAction.removingPrefix', { title: chat.title }) });
    }, { role: 'menuitem', tabIndex: -1 });
    if (!hasManagedPrefix(chat.title)) {
      removePrefixItem.disabled = true;
    }

    const hideItem = textButton(t('menu.hideChat'), t('menu.hideChatTooltip'), () => {
      closeRowMenu({ restoreFocus: true });
      const hideResult = hideChat(chat.id, chat.title);
      if (hideResult.persisted) {
        toast(t('menu.hiddenChatToast', { title: chat.title }), 'info');
      }
    }, { role: 'menuitem', tabIndex: -1 });

    const deleteItem = textButton(t('menu.delete'), t('menu.deleteTooltip'), async () => {
      closeRowMenu({ restoreFocus: true });
      assertChatTitle(chat.title);
      const confirmed = await confirmChatDeletion([chat.title]);
      if (!confirmed) return;
      await runChatAction(async () => {
        await rediscoverAndDelete(chat.id);
      }, { chatId: chat.id, label: t('rowAction.deleting', { title: chat.title }) });
    }, { role: 'menuitem', tabIndex: -1, className: 'is-danger' });

    activeRowMenu = rowMenuController.open({
      triggerButton,
      chatId: chat.id,
      triggerFocusKey: `row:menu:${chat.id}`,
      items: [renameItem, copyContextItem, prefix0Item, prefix1Item, removePrefixItem, hideItem, deleteItem],
      initialFocus,
    });
  }

  async function openCatalogueChat(id) {
    const targetChat = knownChats.find((candidate) => candidate.id === id);
    try {
      await runChatAction(async () => {
        try {
          const row = await openChatForAction(id);
          if (row) await activateNativeChat(row);
        } finally {
          await scrollSidebarToTop();
        }
      }, {
        refresh: false,
        chatId: id,
        label: targetChat
          ? t('rowAction.opening', { title: targetChat.title })
          : t('rowAction.openingGeneric'),
      });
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
    const url = threadMessagesUrl(threadId, apiSession, { limit: '1' });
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
    const option = document.createElement('li');
    option.className = 'zapia-manager-chat-option';
    option.dataset.chatId = chat.id;

    const selectRangeTooltip = t('panel.selectRangeTooltip');
    const selectTarget = document.createElement('label');
    selectTarget.className = 'zapia-manager-chat-select';
    selectTarget.title = selectRangeTooltip;
    const select = document.createElement('input');
    select.type = 'checkbox';
    select.title = selectRangeTooltip;
    select.dataset.focusKey = `row:select:${chat.id}`;
    selectTarget.append(select);

    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'zapia-manager-button zapia-manager-chat-title';
    open.dataset.zapiaManagerControl = 'true';
    open.dataset.focusKey = `row:open:${chat.id}`;
    applyUserContentLang(open);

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
    menu.setAttribute('aria-haspopup', 'menu');
    menu.setAttribute('aria-expanded', String(menuOpenForRow));
    if (menuOpenForRow && rowMenuController.menuId()) {
      menu.setAttribute('aria-controls', rowMenuController.menuId());
    }

    option.append(selectTarget, open, menu);

    const record = {
      id: chat.id,
      el: option,
      selectTarget,
      select,
      open,
      statusEl: null,
      menu,
      spinner: null,
      badge: null,
      badgeVisible: null,
      badgeSr: null,
      chat,
      rowIndex: null,
      title: null,
      pinned: null,
      unread: 0,
      pending: false,
      selected: false,
      current: false,
      working: false,
      busy: false,
      locale: null,
    };

    patchChatRow(record, chat, busy, rowIndex);
    return record;
  }

  function syncRowWorkingState(record, isWorking) {
    const workingLabel = isWorking ? (activeRowAction?.rowLabel || t('rowAction.working')) : null;
    if (record.working === isWorking && (!isWorking || record.statusEl?.textContent === workingLabel)) {
      return;
    }
    record.working = isWorking;
    record.el.classList.toggle('is-working', isWorking);
    if (isWorking) {
      if (!record.statusEl) {
        const statusEl = document.createElement('span');
        statusEl.className = 'zapia-manager-row-status';
        record.el.insertBefore(statusEl, record.spinner ?? record.badge ?? record.menu);
        record.statusEl = statusEl;
      }
      if (record.statusEl.textContent !== workingLabel) record.statusEl.textContent = workingLabel;
      if (record.spinner) {
        record.spinner.remove();
        record.spinner = null;
      }
      if (record.badge) {
        record.badge.remove();
        record.badge = null;
        record.badgeVisible = null;
        record.badgeSr = null;
      }
    } else if (record.statusEl) {
      record.statusEl.remove();
      record.statusEl = null;
    }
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
    const isWorking = activeRowAction?.chatId === chat.id;
    syncRowWorkingState(record, isWorking);
    if (record.pinned !== chat.pinned) {
      record.pinned = chat.pinned;
      record.el.dataset.pinned = String(chat.pinned);
    }
    if (localeChanged) {
      const selectRangeTooltip = t('panel.selectRangeTooltip');
      if (record.selectTarget) record.selectTarget.title = selectRangeTooltip;
      record.select.title = selectRangeTooltip;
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
    const showPending = Boolean(chat.pending && !isWorking);
    if (record.pending !== showPending || (showPending && !record.spinner) || (localeChanged && record.spinner)) {
      record.pending = showPending;
      if (showPending && !record.spinner) {
        const spinner = document.createElement('span');
        spinner.className = 'zapia-manager-pending';
        spinner.textContent = '\u21bb';
        spinner.setAttribute('role', 'img');
        const replyingLabel = t('panel.replying');
        spinner.setAttribute('aria-label', replyingLabel);
        spinner.title = replyingLabel;
        record.el.insertBefore(spinner, record.badge ?? record.menu);
        record.spinner = spinner;
      } else if (showPending && record.spinner && localeChanged) {
        const replyingLabel = t('panel.replying');
        record.spinner.setAttribute('aria-label', replyingLabel);
        record.spinner.title = replyingLabel;
      } else if (!showPending && record.spinner) {
        record.spinner.remove();
        record.spinner = null;
      }
    }
    const showUnread = !isWorking ? chat.unread : 0;
    if (record.unread !== showUnread || (showUnread > 0 && !record.badge) || (localeChanged && record.badgeSr)) {
      record.unread = showUnread;
      if (showUnread > 0) {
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
        record.badgeVisible.textContent = showUnread > 99 ? '99+' : String(showUnread);
        record.badgeSr.textContent = showUnread === 1 ? t('panel.unreadOne') : t('panel.unreadMany', { count: showUnread });
      } else if (record.badge) {
        record.badge.remove();
        record.badge = null;
        record.badgeVisible = null;
        record.badgeSr = null;
      }
    }
  }

  function pruneRowPool(shell = panelShell) {
    if (!shell?.rowPool) return;
    const pruneKey = `${chatListVersion}|${preferencesVersion}`;
    if (!shell.rowPool.size) {
      shell.lastRowPoolPruneKey = pruneKey;
      return;
    }
    const hiddenIds = new Set(
      (preferences.hiddenChats ?? []).map((item) => (typeof item === 'string' ? item : item.id)),
    );
    const liveIds = new Set();
    for (const chat of knownChats) {
      if (!hiddenIds.has(chat.id)) liveIds.add(chat.id);
    }
    for (const id of shell.rowPool.keys()) {
      if (!liveIds.has(id)) shell.rowPool.delete(id);
    }
    shell.lastRowPoolPruneKey = pruneKey;
  }

  function reconcileChatListRows(shell, chats, busy) {
    const { list, rowsById, rowPool, emptyEl, emptyTitleEl, emptyDetailEl, emptyActionsEl } = shell;
    const pruneKey = `${chatListVersion}|${preferencesVersion}`;
    if (!chats.length) {
      for (const [id, record] of rowsById) {
        record.el.remove();
        rowPool.set(id, record);
      }
      rowsById.clear();
      if (shell.lastRowPoolPruneKey !== pruneKey) pruneRowPool(shell);
      if (activeRowMenu) closeRowMenu({ restoreFocus: false });
      const visibleKnownCount = excludeHiddenChats(knownChats, preferences.hiddenChats).length;
      const hiddenCount = Math.max(0, knownChats.length - visibleKnownCount);
      const locale = activeLocale();
      const descriptor = describeEmptyChatListState({
        scanning: chatScanRunning,
        knownCount: knownChats.length,
        hiddenCount,
        searchQuery: catalogueSearchQuery,
        activeFilters,
        view: preferences.view,
        prefixes: preferences.prefixes,
        locale,
      });
      const emptyKey = JSON.stringify([
        locale,
        descriptor.kind,
        descriptor.title,
        descriptor.detail,
        descriptor.actions.map((action) => `${action.key}:${action.label}:${action.title}`),
      ]);
      if (shell.lastEmptyKey !== emptyKey) {
        emptyEl.dataset.emptyKind = descriptor.kind;
        emptyTitleEl.textContent = descriptor.title;
        if (emptyTitleEl.parentNode !== emptyEl) emptyEl.append(emptyTitleEl);
        if (descriptor.detail) {
          emptyDetailEl.textContent = descriptor.detail;
          if (emptyDetailEl.parentNode !== emptyEl) {
            if (emptyActionsEl.parentNode === emptyEl) {
              emptyEl.insertBefore(emptyDetailEl, emptyActionsEl);
            } else {
              emptyEl.append(emptyDetailEl);
            }
          }
        } else if (emptyDetailEl.parentNode === emptyEl) {
          emptyDetailEl.remove();
        }
        while (emptyActionsEl.firstChild) emptyActionsEl.firstChild.remove();
        const actionHandlers = {
          'clear-search': clearCatalogueSearch,
          'reset-filters': resetCatalogueFilters,
          'open-settings': configurePreferences,
          refresh: scanAllChats,
        };
        const buttons = [];
        for (const action of descriptor.actions) {
          const handler = actionHandlers[action.key];
          if (!handler) continue;
          const btn = textButton(action.label, action.title, handler, {
            className: 'zapia-manager-empty-action',
            focusKey: action.focusKey,
          });
          btn.dataset.emptyAction = action.key;
          btn.disabled = busy;
          emptyActionsEl.append(btn);
          buttons.push(btn);
        }
        shell.emptyActionButtons = buttons;
        if (buttons.length) {
          if (emptyActionsEl.parentNode !== emptyEl) emptyEl.append(emptyActionsEl);
        } else if (emptyActionsEl.parentNode === emptyEl) {
          emptyActionsEl.remove();
        }
        shell.lastEmptyKey = emptyKey;
      } else {
        for (const btn of shell.emptyActionButtons) {
          btn.disabled = busy;
        }
      }
      if (emptyEl.parentNode !== list) list.append(emptyEl);
      return;
    }

    if (emptyEl.parentNode === list) emptyEl.remove();
    shell.emptyActionButtons = [];
    shell.lastEmptyKey = null;

    const nextIds = new Set(chats.map((chat) => chat.id));
    for (const [id, record] of rowsById) {
      if (!nextIds.has(id)) {
        record.el.remove();
        rowsById.delete(id);
        rowPool.set(id, record);
      }
    }
    if (shell.lastRowPoolPruneKey !== pruneKey) pruneRowPool(shell);
    if (activeRowMenu && !nextIds.has(activeRowMenu.dataset.chatId)) {
      closeRowMenu({ restoreFocus: false });
    }

    const useFragment = typeof document.createDocumentFragment === 'function';
    let cursor = list.firstChild;
    let fragment = null;
    const flushFragment = (beforeNode) => {
      if (!fragment) return;
      list.insertBefore(fragment, beforeNode);
      fragment = null;
    };

    for (let rowIndex = 0; rowIndex < chats.length; rowIndex += 1) {
      const chat = chats[rowIndex];
      let record = rowsById.get(chat.id);
      if (!record) {
        record = rowPool.get(chat.id);
        if (record) {
          rowPool.delete(chat.id);
          patchChatRow(record, chat, busy, rowIndex);
        } else {
          record = createChatRow(chat, busy, rowIndex);
        }
        rowsById.set(chat.id, record);
      } else {
        patchChatRow(record, chat, busy, rowIndex);
      }
      if (record.el !== cursor) {
        if (useFragment) {
          if (!fragment) fragment = document.createDocumentFragment();
          fragment.append(record.el);
        } else {
          list.insertBefore(record.el, cursor);
        }
      } else {
        flushFragment(cursor);
        cursor = cursor.nextSibling;
      }
    }
    flushFragment(cursor);
  }

  function syncProgressBanner(shell) {
    if (!shell?.progressBanner) return;
    const locale = activeLocale();
    const scanCanceling = Boolean(scanAbortController?.signal.aborted && !lifetime.signal.aborted);
    const copyCanceling = Boolean(copyAbortController?.signal.aborted && !lifetime.signal.aborted);
    const batchCanceling = Boolean(batchAbortController?.signal.aborted && !lifetime.signal.aborted);
    const banner = formatProgressBanner({
      scanning: chatScanRunning,
      scanFound: scanFoundCount,
      scanCanceling,
      copyState,
      copyCanceling,
      batchProgress,
      batchCanceling,
      activeRowAction,
      locale,
    });
    const cancelDisabled = Boolean(banner.cancelDisabled);
    const cancelLabel = cancelDisabled
      ? t('batch.stoppingButton', {}, locale)
      : t('batch.cancelButton', {}, locale);
    const cancelTitle = cancelDisabled
      ? t('batch.stoppingTooltip', {}, locale)
      : t('batch.cancelTooltip', {}, locale);
    const bannerKey = `${banner.visible}|${banner.text}|${banner.cancelable}|${cancelDisabled}|${cancelLabel}|${banner.indeterminate}|${banner.percent ?? ''}|${locale}`;
    if (shell.lastBannerKey === bannerKey) return;
    shell.lastBannerKey = bannerKey;
    shell.progressBanner.hidden = !banner.visible;
    if (banner.visible) {
      if (shell.progressText.textContent !== banner.text) {
        shell.progressText.textContent = banner.text;
      }
      shell.progressCancel.hidden = !banner.cancelable;
      shell.progressCancel.disabled = cancelDisabled;
      if (shell.progressCancel.textContent !== cancelLabel) {
        shell.progressCancel.textContent = cancelLabel;
      }
      if (shell.progressCancel.title !== cancelTitle || shell.progressCancel.getAttribute?.('aria-description') !== cancelTitle) {
        setButtonTooltip(shell.progressCancel, cancelTitle);
      }
      shell.progressBar.classList.toggle('is-indeterminate', banner.indeterminate);
      shell.progressBar.style.width = banner.percent === null ? '' : `${banner.percent}%`;
    }
  }

  function applyPanelLocale(shell, locale = activeLocale()) {
    const tr = (key, vars) => t(key, vars, locale);
    shell.title.textContent = tr('panel.title');
    const settingsTooltip = tr('panel.settingsTooltip');
    shell.settingsBtn.title = settingsTooltip;
    shell.settingsBtn.setAttribute('aria-label', settingsTooltip);
    shell.staleCleanBtn.textContent = tr('panel.cleanUp');
    setButtonTooltip(shell.staleCleanBtn, tr('panel.cleanUpTooltip'));
    shell.searchInput.placeholder = tr('panel.searchPlaceholder');
    shell.searchInput.setAttribute('aria-label', tr('panel.searchLabel'));
    const searchClearLabel = tr('panel.searchClear');
    shell.searchClearBtn.title = searchClearLabel;
    shell.searchClearBtn.setAttribute('aria-label', searchClearLabel);
    const chipDefs = filterChipDefinitions(preferences.prefixes, tr);
    const chipDefsByKey = new Map(chipDefs.map((def) => [def.key, def]));
    const unprefixedDef = chipDefsByKey.get('onlyUnprefixed');
    if (unprefixedDef) {
      shell.unprefixedBtn.textContent = unprefixedDef.label;
      setButtonTooltip(shell.unprefixedBtn, unprefixedDef.hint);
    }
    for (const [key, chip] of shell.filterButtons) {
      const def = chipDefsByKey.get(key);
      if (!def) continue;
      if (key === 'unread') {
        chip.textContent = def.label;
        chip.removeAttribute?.('aria-label');
      }
      if (key === 'prefix-0' || key === 'prefix-1') {
        chip.title = def.hint;
        chip.setAttribute('aria-label', def.hint);
      } else {
        setButtonTooltip(chip, def.hint);
      }
    }
    const refreshLabel = tr('panel.refresh');
    shell.refreshBtn.title = refreshLabel;
    shell.refreshBtn.setAttribute('aria-label', refreshLabel);
    shell.progressCancel.textContent = tr('panel.progressCancel');
    setButtonTooltip(shell.progressCancel, tr('panel.progressCancelTooltip'));
    shell.viewOptionsNote.textContent = tr('panel.viewOptionsNote');
    setButtonTooltip(shell.viewOptionsNotificationsBtn, tr('notifications.openHistoryTooltip'));
    shell.lastNotificationHistoryLabel = null;
    syncViewOptionsNotificationButton(shell);
    shell.selectAllText.textContent = tr('panel.selectAllVisible');
    shell.removePrefixBtn.textContent = tr('panel.removePrefix');
    setButtonTooltip(shell.removePrefixBtn, tr('panel.removePrefixTooltip'));
    shell.clearBtn.textContent = tr('panel.clearSelection');
    setButtonTooltip(shell.clearBtn, tr('panel.clearSelectionTooltip'));
    shell.lastLocale = locale;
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
    const settingsBtn = iconButton('⚙', t('panel.settingsTooltip'), configurePreferences, {
      className: 'zapia-manager-settings-trigger',
      focusKey: 'panel:settings',
    });
    const minimizeBtn = iconButton('-', t('panel.minimize'), togglePanelMinimized, {
      className: 'zapia-manager-minimize-trigger',
      focusKey: 'panel:minimize',
    });
    headingActions.append(settingsBtn, minimizeBtn);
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

    const searchRow = document.createElement('div');
    searchRow.className = 'zapia-manager-search-row';
    const searchField = document.createElement('div');
    searchField.className = 'zapia-manager-search-field';
    const searchInput = document.createElement('input');
    searchInput.className = 'zapia-manager-search-input';
    searchInput.dataset.zapiaManagerControl = 'true';
    searchInput.dataset.focusKey = 'filter:search-input';
    searchInput.type = 'text';
    searchInput.value = catalogueSearchQuery;
    searchInput.placeholder = t('panel.searchPlaceholder');
    searchInput.setAttribute('aria-label', t('panel.searchLabel'));
    searchInput.addEventListener('compositionstart', () => {
      isSearchComposing = true;
    });
    searchInput.addEventListener('compositionend', () => {
      isSearchComposing = false;
      setCatalogueSearchQuery(searchInput.value);
    });
    searchInput.addEventListener('input', () => {
      if (isSearchComposing) return;
      scheduleCatalogueSearchQuery(searchInput.value);
    });
    searchInput.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || (!catalogueSearchQuery && !searchInput.value && searchDebounceTimer === null)) return;
      event.preventDefault();
      clearCatalogueSearch();
    });
    const searchClearBtn = iconButton('×', t('panel.searchClear'), clearCatalogueSearch, {
      className: 'zapia-manager-search-clear',
      focusKey: 'filter:search-clear',
    });
    searchClearBtn.hidden = !catalogueSearchQuery;
    searchField.append(searchInput, searchClearBtn);

    const refreshBtn = iconButton('↻', t('panel.refresh'), scanAllChats, {
      className: 'zapia-manager-refresh',
      focusKey: 'filter:refresh',
    });
    searchRow.append(searchField, refreshBtn);

    const chipRow = document.createElement('div');
    chipRow.className = 'zapia-manager-filter-chips';
    const unreadGroup = document.createElement('div');
    unreadGroup.className = 'zapia-manager-filter-unread-group';
    const separator = document.createElement('span');
    separator.className = 'zapia-manager-filter-separator';
    separator.setAttribute('aria-hidden', 'true');
    unreadGroup.append(separator);

    let unprefixed = null;
    const filterButtons = new Map();
    for (const def of filterChipDefinitions(preferences.prefixes, locale)) {
      const isPlain = def.key === 'onlyUnprefixed';
      const isEmoji = def.key === 'prefix-0' || def.key === 'prefix-1';
      const isUnread = def.key === 'unread';
      const active = isPlain ? preferences.view.onlyUnprefixed : activeFilters.has(def.key);
      const classNames = ['zapia-manager-filter'];
      if (isPlain) classNames.push('zapia-manager-unprefixed-filter');
      if (isUnread) classNames.push('zapia-manager-unread-filter');
      const chipOptions = {
        className: classNames.join(' '),
        focusKey: isPlain ? 'filter:unprefixed' : `filter:${def.key}`,
        pressed: active,
      };
      const onClick = isPlain
        ? () => setViewOption('onlyUnprefixed', !preferences.view.onlyUnprefixed)
        : () => toggleFilter(def.key);
      const chipLabel = isUnread ? t('panel.filterUnreadLabel') : def.label;
      const chipHint = isUnread ? t('panel.filterUnread') : def.hint;
      const chip = isEmoji
        ? iconButton(chipLabel, chipHint, onClick, chipOptions)
        : textButton(chipLabel, chipHint, onClick, chipOptions);
      if (isPlain) {
        unprefixed = chip;
      } else {
        filterButtons.set(def.key, chip);
      }
      if (def.group === 'unread') {
        unreadGroup.append(chip);
      } else {
        chipRow.append(chip);
      }
    }
    chipRow.append(unreadGroup);
    filters.append(searchRow, chipRow);

    const progressBanner = document.createElement('div');
    progressBanner.className = 'zapia-manager-progress-banner';
    progressBanner.setAttribute('role', 'status');
    progressBanner.setAttribute('aria-live', 'polite');
    progressBanner.hidden = true;
    const progressRow = document.createElement('div');
    progressRow.className = 'zapia-manager-progress-row';
    const progressText = document.createElement('span');
    progressText.className = 'zapia-manager-progress-text';
    const progressCancel = textButton(
      t('panel.progressCancel'),
      t('panel.progressCancelTooltip'),
      cancelActiveOperation,
      {
        className: 'zapia-manager-progress-cancel',
        focusKey: 'progress:cancel',
      },
    );
    progressRow.append(progressText, progressCancel);
    const progressTrack = document.createElement('div');
    progressTrack.className = 'zapia-manager-progress-track';
    const progressBar = document.createElement('div');
    progressBar.className = 'zapia-manager-progress-bar';
    progressTrack.append(progressBar);
    progressBanner.append(progressRow, progressTrack);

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
    const viewOptionsNote = document.createElement('p');
    viewOptionsNote.className = 'zapia-manager-view-options-note';
    viewOptionsNote.textContent = t('panel.viewOptionsNote');
    viewOptionsNote.hidden = !preferences.view.onlyUnprefixed;
    const initialHistoryLabel = formatNotificationHistoryLabel(notificationCenter.getState().historyCount);
    const viewOptionsNotificationsBtn = textButton(
      initialHistoryLabel,
      t('notifications.openHistoryTooltip'),
      () => notificationCenter.openDrawer({
        focusOnOpen: true,
        trigger: viewOptionsNotificationsBtn,
      }),
      {
        className: 'zapia-manager-view-options-notifications',
        focusKey: 'view:notifications',
      },
    );
    viewOptionsNotificationsBtn.setAttribute('aria-controls', notificationCenter.DRAWER_ID);
    viewOptionsNotificationsBtn.setAttribute('aria-expanded', String(Boolean(notificationCenter.getState().drawerOpen)));
    advanced.append(viewOptionsNote, viewOptionsNotificationsBtn);

    const selectionBar = document.createElement('div');
    selectionBar.className = 'zapia-manager-selection-bar';
    const selectAllLabel = document.createElement('label');
    selectAllLabel.className = 'zapia-manager-select-all';
    const selectAllCheckbox = document.createElement('input');
    selectAllCheckbox.type = 'checkbox';
    selectAllCheckbox.dataset.zapiaManagerControl = 'true';
    selectAllCheckbox.dataset.focusKey = 'selection:select-all';
    const selectAllText = document.createElement('span');
    selectAllText.textContent = t('panel.selectAllVisible');
    selectAllLabel.append(selectAllCheckbox, selectAllText);
    const selectionCount = document.createElement('span');
    selectionCount.className = 'zapia-manager-selection-count';
    selectionBar.append(selectAllLabel, selectionCount);

    const list = document.createElement('ul');
    list.className = 'zapia-manager-chat-list';
    list.setAttribute('role', 'list');
    const empty = document.createElement('li');
    empty.className = 'zapia-manager-empty';
    const emptyTitleEl = document.createElement('p');
    emptyTitleEl.className = 'zapia-manager-empty-title';
    const emptyDetailEl = document.createElement('p');
    emptyDetailEl.className = 'zapia-manager-empty-detail';
    const emptyActionsEl = document.createElement('div');
    emptyActionsEl.className = 'zapia-manager-empty-actions';

    const actions = document.createElement('div');
    actions.className = 'zapia-manager-panel-actions';
    const copyContextBtn = textButton(
      t('panel.copyContext'),
      t('panel.copyContextTooltip'),
      copySelectedChatsContext,
      {
        className: 'zapia-manager-copy-context',
        focusKey: 'batch:copy-context',
      },
    );
    const prefixOk = textButton(
      t('menu.prefix', { emoji: preferences.prefixes[0] }),
      t('panel.batchPrefixFirstTooltip'),
      () => applyPrefixToSelectedChats(`${preferences.prefixes[0]} `),
      { focusKey: 'batch:prefix-0' },
    );
    const prefixYellow = textButton(
      t('menu.prefix', { emoji: preferences.prefixes[1] }),
      t('panel.batchPrefixSecondTooltip'),
      () => applyPrefixToSelectedChats(`${preferences.prefixes[1]} `),
      { focusKey: 'batch:prefix-1' },
    );
    const removePrefixBtn = textButton(
      t('panel.removePrefix'),
      t('panel.removePrefixTooltip'),
      removePrefixFromSelectedChats,
      { focusKey: 'batch:remove-prefix' },
    );
    const removeBtn = textButton(
      t('menu.delete'),
      t('panel.batchDeleteTooltip'),
      deleteSelectedChats,
      { className: 'is-danger', focusKey: 'batch:delete' },
    );
    const clearBtn = textButton(t('panel.clearSelection'), t('panel.clearSelectionTooltip'), () => {
      selectedChatIds.clear();
      selectionAnchorId = null;
      deletionQueue = [];
      renderManagerPanel();
    }, { focusKey: 'batch:clear' });
    actions.append(copyContextBtn, prefixOk, prefixYellow, removePrefixBtn, removeBtn, clearBtn);

    panel.append(heading, filters, progressBanner, advanced, selectionBar, list);
    document.body.append(panel);

    const shell = {
      panel,
      heading,
      title,
      summary,
      settingsBtn,
      minimizeBtn,
      staleNotice,
      staleMessage,
      staleCleanBtn,
      filters,
      searchInput,
      searchClearBtn,
      unprefixedBtn: unprefixed,
      filterButtons,
      refreshBtn,
      progressBanner,
      progressText,
      progressCancel,
      progressBar,
      lastBannerKey: null,
      advanced,
      advancedTitle,
      viewOptionControls,
      viewOptionsNote,
      viewOptionsNotificationsBtn,
      lastNotificationHistoryLabel: null,
      selectionBar,
      selectAllCheckbox,
      selectAllText,
      selectionCount,
      list,
      emptyEl: empty,
      emptyTitleEl,
      emptyDetailEl,
      emptyActionsEl,
      emptyActionButtons: [],
      lastEmptyKey: null,
      actions,
      copyContextBtn,
      prefixOk,
      prefixYellow,
      removePrefixBtn,
      removeBtn,
      clearBtn,
      rowsById: new Map(),
      rowPool: new Map(),
      lastRowPoolPruneKey: null,
      renderedChats: [],
      savedScrollTop: restoredState?.listScroll ?? 0,
      initialScrollPending: Boolean(restoredState?.listScroll),
      lastLocale: locale,
      lastMinimized: null,
      lastSummaryText: null,
      lastSelectionBarKey: null,
      lastBusy: null,
      lastLocksKey: null,
      lastWorkingChatId: null,
      lastStaleKey: null,
      lastStaleCount: -1,
      lastFiltersKey: null,
      lastViewOptionsKey: null,
      lastListKey: null,
      lastActiveCatalogueId: undefined,
      lastSelectedIds: new Set(),
      lastActionsVisible: false,
      lastActionsPrefsKey: null,
      lastCopyProgressKey: null,
    };

    selectAllCheckbox.addEventListener('change', () => {
      if (selectAllCheckbox.disabled) return;
      const visible = shell.renderedChats;
      if (!visible.length) return;
      const allVisibleSelected = visible.every((chat) => selectedChatIds.has(chat.id));
      if (allVisibleSelected) {
        for (const chat of visible) selectedChatIds.delete(chat.id);
        if (!selectedChatIds.size) {
          selectionAnchorId = null;
          deletionQueue = [];
        }
      } else {
        for (const chat of visible) selectedChatIds.add(chat.id);
      }
      renderManagerPanel();
    });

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

    applyPanelLocale(shell, locale);
    panelShell = shell;
    return shell;
  }

  function syncPanelSummary(shell, visibleCount) {
    const summaryText = formatPanelSummaryText({
      batchProgress,
      chatScanRunning,
      selectedCount: selectedChatIds.size,
      visibleCount,
      totalCount: knownChats.length,
      activeFilters,
      view: preferences.view,
      searchQuery: catalogueSearchQuery,
      translate: t,
    });
    if (shell.lastSummaryText !== summaryText) {
      shell.summary.textContent = summaryText;
      shell.lastSummaryText = summaryText;
    }
  }

  function updateBatchProgress() {
    if (!panelShell) {
      renderManagerPanel();
      return;
    }
    syncPanelSummary(panelShell, panelShell.renderedChats.length);
    syncProgressBanner(panelShell);
  }

  function updateCopyProgress() {
    if (!panelShell) {
      renderManagerPanel();
      return;
    }
    const { locks, locksKey } = resolvePanelControlLocks();
    const copyProgressKey = `${copyProgress ?? ''}|${activeLocale()}|${locksKey}`;
    if (panelShell.lastCopyProgressKey !== copyProgressKey) {
      panelShell.copyContextBtn.textContent = copyProgress
        ? t('panel.copyingContext', { progress: copyProgress })
        : t('panel.copyContext');
      panelShell.copyContextBtn.disabled = locks.copyLocked;
      panelShell.lastCopyProgressKey = copyProgressKey;
    }
    syncProgressBanner(panelShell);
  }

  function isPanelShellConnected() {
    return Boolean(panelShell && panelShell.panel.isConnected !== false && panelShell.panel.parentNode);
  }

  function resolvePanelControlLocks() {
    const copyRunning = Boolean(copyState || copyProgress);
    const locks = computeControlLocks({
      chatScanRunning,
      chatActionDepth,
      copyRunning,
      onlyUnprefixed: preferences.view.onlyUnprefixed,
    });
    const locksKey = `${locks.mutatingLocked}|${locks.rowActionLocked}|${locks.refreshLocked}|${locks.copyLocked}|${locks.searchLocked}|${locks.filtersLocked}`;
    return { locks, locksKey };
  }

  function panelRenderInputKey() {
    const selectionKey = selectedChatIds.size === 0 ? '' : [...selectedChatIds].join('\0');
    const { locksKey } = resolvePanelControlLocks();
    return [
      filteredChatsCacheKey(),
      locksKey,
      selectionKey,
      activeLocale(),
      preferences.panel.minimized ? '1' : '0',
      location.href,
      activeCatalogueId ?? '',
      activeRowAction?.chatId ?? '',
      activeRowAction?.label ?? '',
      activeRowAction?.rowLabel ?? '',
      chatScanRunning ? '1' : '0',
      scanFoundCount,
      batchProgress,
      copyProgress,
      staleThreadIds.length,
      isSearchComposing ? '1' : '0',
      searchDebounceTimer !== null ? '1' : '0',
    ].join('\x1f');
  }

  function shouldRenderManagerPanel(forceRender = false) {
    if (forceRender || !isPanelShellConnected()) return true;
    return panelRenderInputKey() !== lastPanelRenderKey;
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
    if (minimized) {
      notificationCenter.closeDrawer();
      closeRowMenu();
    }
    const minimizedChanged = shell.lastMinimized !== minimized;
    if (!skipLayoutSync && (!hadShell || minimizedChanged)) {
      syncNativeSidebarLayout();
    }
    const { locks, locksKey } = resolvePanelControlLocks();
    const busy = locks.mutatingLocked;
    const chats = precomputedChats ?? filteredChats();

    try {
      panel.classList.toggle('is-minimized', minimized);
      panel.classList.toggle('is-animations-paused', preferences.view.pauseAnimations);
      syncSidebarWheelGuard();

      if (localeChanged) {
        syncManagedSurfaceLanguages(locale, document);
        applyPanelLocale(shell, locale);
      }

      syncPanelSummary(shell, chats.length);

      if (shell.lastLocksKey !== locksKey) {
        shell.settingsBtn.disabled = locks.mutatingLocked;
      }

      if (shell.lastMinimized !== minimized || localeChanged) {
        setButtonGlyph(shell.minimizeBtn, minimized ? '+' : '-');
        const minimizeHint = minimized ? t('panel.expand') : t('panel.minimize');
        shell.minimizeBtn.title = minimizeHint;
        shell.minimizeBtn.setAttribute('aria-label', minimizeHint);
        if (shell.lastMinimized !== minimized) {
          if (minimized) {
            if (shell.list.parentNode === panel) shell.savedScrollTop = shell.list.scrollTop;
            for (const section of [shell.staleNotice, shell.filters, shell.progressBanner, shell.advanced, shell.selectionBar, shell.list, shell.actions]) {
              if (section.parentNode === panel) section.remove();
            }
          } else {
            if (shell.filters.parentNode !== panel) panel.append(shell.filters);
            if (shell.progressBanner.parentNode !== panel) panel.append(shell.progressBanner);
            if (shell.advanced.parentNode !== panel) panel.append(shell.advanced);
            if (shell.selectionBar.parentNode !== panel) panel.append(shell.selectionBar);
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
        shell.lastLocksKey = locksKey;
        lastPanelRenderKey = panelRenderInputKey();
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
        if (shell.staleCleanBtn.disabled !== locks.mutatingLocked) {
          shell.staleCleanBtn.disabled = locks.mutatingLocked;
        }
      } else if (shell.staleNotice.parentNode === panel) {
        shell.staleNotice.remove();
        shell.lastStaleKey = `0|${locale}`;
      }

      // Filters / Search bar section
      if (!isSearchComposing && searchDebounceTimer === null && shell.searchInput.value !== catalogueSearchQuery) {
        shell.searchInput.value = catalogueSearchQuery;
      }
      const hasSearchQuery = Boolean((isSearchComposing || searchDebounceTimer !== null) ? shell.searchInput.value : catalogueSearchQuery);
      if (shell.searchClearBtn.hidden === hasSearchQuery) {
        shell.searchClearBtn.hidden = !hasSearchQuery;
      }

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

      if (shell.lastLocksKey !== locksKey) {
        shell.searchInput.disabled = locks.searchLocked;
        shell.searchClearBtn.disabled = locks.searchLocked;
        shell.refreshBtn.disabled = locks.refreshLocked;
        shell.unprefixedBtn.disabled = locks.filtersLocked;
        for (const chip of shell.filterButtons.values()) {
          chip.disabled = locks.filtersLocked;
        }
      }

      syncProgressBanner(shell);

      // View options <details> section
      const viewOptionsKey = `${preferencesVersion}|${locksKey}|${locale}`;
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
          control.input.disabled = locks.viewOptionLocked(key);
          if (control.textNode.nodeValue !== viewLabels[key]) {
            control.textNode.nodeValue = viewLabels[key];
          }
        }
        shell.viewOptionsNote.hidden = !preferences.view.onlyUnprefixed;
        shell.lastViewOptionsKey = viewOptionsKey;
      }
      syncViewOptionsNotificationButton(shell);

      // Chat list section
      const workingChatId = activeRowAction?.chatId ?? null;
      const listKey = `${filteredChatsCacheKey()}|${chatScanRunning}|${locale}`;
      if (shell.lastListKey !== listKey) {
        reconcileChatListRows(shell, chats, locks.rowActionLocked);
        shell.renderedChats = chats;
        shell.lastListKey = listKey;
        shell.lastActiveCatalogueId = activeCatalogueId;
        shell.lastWorkingChatId = workingChatId;
        shell.lastSelectedIds = new Set(selectedChatIds);
        if (shell.initialScrollPending) {
          shell.list.scrollTop = shell.savedScrollTop;
          shell.initialScrollPending = false;
        }
      } else {
        if (shell.lastBusy !== locks.rowActionLocked) {
          for (const record of shell.rowsById.values()) {
            if (record.busy !== locks.rowActionLocked) {
              record.busy = locks.rowActionLocked;
              record.select.disabled = locks.rowActionLocked;
              record.open.disabled = locks.rowActionLocked;
              record.menu.disabled = locks.rowActionLocked;
            }
          }
          for (const btn of shell.emptyActionButtons) {
            btn.disabled = busy;
          }
        }
        if (shell.lastWorkingChatId !== workingChatId) {
          const prevWorking = shell.lastWorkingChatId ? shell.rowsById.get(shell.lastWorkingChatId) : null;
          if (prevWorking) patchChatRow(prevWorking, prevWorking.chat, locks.rowActionLocked, prevWorking.rowIndex);
          const nextWorking = workingChatId ? shell.rowsById.get(workingChatId) : null;
          if (nextWorking) patchChatRow(nextWorking, nextWorking.chat, locks.rowActionLocked, nextWorking.rowIndex);
          shell.lastWorkingChatId = workingChatId;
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

      // Selection bar section
      let visibleSelectedCount = 0;
      for (const chat of chats) {
        if (selectedChatIds.has(chat.id)) visibleSelectedCount += 1;
      }
      const selectionBarKey = `${chats.length}|${visibleSelectedCount}|${busy}|${locale}`;
      if (shell.lastSelectionBarKey !== selectionBarKey) {
        const allSelected = chats.length > 0 && visibleSelectedCount === chats.length;
        const someSelected = visibleSelectedCount > 0 && visibleSelectedCount < chats.length;
        shell.selectAllCheckbox.checked = allSelected;
        shell.selectAllCheckbox.indeterminate = someSelected;
        shell.selectAllCheckbox.disabled = busy || chats.length === 0;
        shell.selectionCount.textContent = visibleSelectedCount === 1
          ? t('panel.selectedOne', {}, locale)
          : t('panel.selected', { count: visibleSelectedCount }, locale);
        shell.lastSelectionBarKey = selectionBarKey;
      }

      // Bottom actions section
      const actionsVisible = selectedChatIds.size > 0;
      if (actionsVisible) {
        if (shell.actions.parentNode !== panel) {
          panel.append(shell.actions);
        }
        const actionsPrefsKey = `${preferencesVersion}|${locale}`;
        if (shell.lastActionsPrefsKey !== actionsPrefsKey) {
          shell.prefixOk.textContent = t('menu.prefix', { emoji: preferences.prefixes[0] });
          setButtonTooltip(shell.prefixOk, t('panel.batchPrefixFirstTooltip'));
          shell.prefixYellow.textContent = t('menu.prefix', { emoji: preferences.prefixes[1] });
          setButtonTooltip(shell.prefixYellow, t('panel.batchPrefixSecondTooltip'));
          shell.removeBtn.textContent = t('menu.delete');
          setButtonTooltip(shell.removeBtn, t('panel.batchDeleteTooltip'));
          shell.clearBtn.textContent = t('panel.clearSelection');
          setButtonTooltip(shell.clearBtn, t('panel.clearSelectionTooltip'));
          setButtonTooltip(shell.copyContextBtn, t('panel.copyContextTooltip'));
          shell.lastActionsPrefsKey = actionsPrefsKey;
        }
        if (shell.lastLocksKey !== locksKey || !shell.lastActionsVisible) {
          for (const action of [shell.prefixOk, shell.prefixYellow, shell.removePrefixBtn, shell.removeBtn, shell.clearBtn]) {
            action.disabled = locks.mutatingLocked;
          }
          shell.removeBtn.disabled = locks.mutatingLocked || !selectedChatIds.size;
        }
        const copyProgressKey = `${copyProgress ?? ''}|${locale}|${locksKey}`;
        if (shell.lastCopyProgressKey !== copyProgressKey) {
          shell.copyContextBtn.textContent = copyProgress
            ? t('panel.copyingContext', { progress: copyProgress })
            : t('panel.copyContext');
          shell.copyContextBtn.disabled = locks.copyLocked;
          shell.lastCopyProgressKey = copyProgressKey;
        }
      } else if (shell.actions.parentNode === panel) {
        shell.actions.remove();
      }
      shell.lastActionsVisible = actionsVisible;
      shell.lastBusy = locks.rowActionLocked;
      shell.lastLocksKey = locksKey;
      lastPanelRenderKey = panelRenderInputKey();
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
          || Boolean(previousActive.hidden)
          || Boolean(previousActive.closest?.('[hidden]'))
          || (minimized && capturedFocus.key !== 'panel:minimize');
        if (focusLost) {
          restoreFocusSnapshot(panel, capturedFocus, { minimized });
        }
      }
    }
  }

  function removeManagerPanel() {
    cancelSearchDebounce();
    closeRowMenu();
    panelShell?.rowPool?.clear();
    panelShell?.panel.remove();
    panelShell = null;
    lastPanelRenderKey = null;
    document.querySelector(
      '[data-zapia-manager-panel]',
    )?.remove();
    syncSidebarWheelGuard();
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
  function refreshAfterAction({ isChangeVisible = null, targetCursors = null } = {}) {
    if (!apiSession) {
      scheduleChatRescan();
      return;
    }
    if (actionRefreshTimer !== null) {
      window.clearTimeout(actionRefreshTimer);
      ownedTimeouts.delete(actionRefreshTimer);
      actionRefreshTimer = null;
    }
    const generation = ++actionRefreshGeneration;
    const baselineSignature = threadListSignature(threadPages);
    const hasObservedChange = () => {
      if (typeof isChangeVisible === 'function') return Boolean(isChangeVisible());
      const now = Date.now();
      for (const [id, pending] of pendingRenames.entries()) {
        if (now >= pending.until) pendingRenames.delete(id);
      }
      if (pendingRenames.size > 0) return false;
      const currentSignature = threadListSignature(threadPages);
      return currentSignature !== null && currentSignature !== baselineSignature;
    };

    void requestThreadChain({ force: true, incremental: true, trailing: true, targetCursors })
      .finally(() => {
        if (lifetime.signal.aborted || generation !== actionRefreshGeneration) return;
        if (hasObservedChange()) return;
        // The server can still list a chat that was just deleted or renamed; confirm once after settling.
        actionRefreshTimer = later(() => {
          actionRefreshTimer = null;
          if (generation !== actionRefreshGeneration || hasObservedChange()) return;
          void requestThreadChain({ force: true, incremental: true, trailing: true, targetCursors });
        }, 3000);
      });
  }

  async function rediscoverAndApply(id, prefix) {
    const chat = knownChats.find((candidate) => candidate.id === id);
    const threadId = chat?.threadId ?? (chat ? threadIdsForTitle(chat.title)[0] : null);
    await applyPrefix(await openChatForAction(id), prefix, { threadId });
  }

  async function rediscoverAndRemovePrefix(id) {
    const chat = knownChats.find((candidate) => candidate.id === id);
    if (chat && !hasManagedPrefix(chat.title)) return;
    const threadId = chat?.threadId ?? (chat ? threadIdsForTitle(chat.title)[0] : null);
    await removeManagedPrefix(await openChatForAction(id), { threadId });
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
    updateSidebarGeometryCache(viewport);
    const atHome = navAtHome !== undefined ? navAtHome : nativeNavigationAtHome(viewport);
    const nextSidebarTopOffset = atHome && viewport ? viewport.top - viewport.navRect.top : sidebarTopOffset;
    const layout = readSidebarLayoutState(viewport, {
      topOffset: nextSidebarTopOffset,
      radarOpen,
      menuRect: renameMenuActionRect,
      buttonNodes,
    });
    const shouldScrollHome = Boolean(
      viewport?.nav && !preferences.panel.minimized && !atHome && !layout.nativeTextEntry && !layout.radarOpen
      && !sidebarHomePending && !chatScanRunning && !chatActionDepth,
    );
    return {
      viewport,
      atHome,
      nextSidebarTopOffset,
      bounds: layout.bounds,
      hidden: layout.hidden,
      shouldScrollHome,
    };
  }

  function applyNativeSidebarLayoutPlan(plan) {
    if (!plan) {
      syncSidebarWheelGuard();
      return;
    }
    const panel = document.querySelector('[data-zapia-manager-panel]');
    if (!panel) {
      syncSidebarWheelGuard();
      return;
    }
    if (plan.atHome) {
      sidebarTopOffset = plan.nextSidebarTopOffset;
    }
    if (activeCatalogueUrl !== location.href) {
      activeCatalogueUrl = location.href;
      if (!chatActionDepth) activeCatalogueId = null;
    }
    panel.classList.toggle('is-sidebar-hidden', plan.hidden);
    if (lastPointerX !== null && lastPointerY !== null) {
      pointerInSidebar = pointInChatViewport(plan.viewport, lastPointerX, lastPointerY);
    }
    syncSidebarWheelGuard();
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

  function activeSidebarPanel() {
    const panel = panelShell?.panel;
    if (!panel || panel.isConnected === false || !panel.parentNode) return null;
    if (panel.classList.contains('is-sidebar-hidden') || panel.classList.contains('is-minimized')) {
      return null;
    }
    return panel;
  }

  function handleSidebarWheel(event) {
    if (!event.isTrusted || event.target?.closest?.('[data-zapia-manager-control]')) return;
    const panelActive = Boolean(activeSidebarPanel());
    if (!panelActive) {
      pointerInSidebar = false;
      syncSidebarWheelGuard(false);
      return;
    }
    const viewport = getCachedSidebarViewport({ allowStale: true });
    if (pointInChatViewport(viewport, event.clientX, event.clientY)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    } else {
      pointerInSidebar = false;
      syncSidebarWheelGuard(panelActive);
    }
  }

  function syncSidebarWheelGuard(panelActive = undefined) {
    const shouldAttach = Boolean(
      !lifetime.signal.aborted
      && pointerInSidebar
      && (panelActive ?? activeSidebarPanel()),
    );
    if (shouldAttach && !sidebarWheelGuardAttached) {
      document.addEventListener('wheel', handleSidebarWheel, {
        capture: true,
        passive: false,
        signal: lifetime.signal,
      });
      sidebarWheelGuardAttached = true;
    } else if (!shouldAttach && sidebarWheelGuardAttached) {
      document.removeEventListener('wheel', handleSidebarWheel, { capture: true });
      sidebarWheelGuardAttached = false;
    }
  }

  function installSidebarWheelGuard() {
    document.addEventListener('pointermove', (event) => {
      lastPointerX = event.clientX;
      lastPointerY = event.clientY;
      const panelActive = Boolean(activeSidebarPanel());
      if (!panelActive) {
        pointerInSidebar = false;
        syncSidebarWheelGuard(false);
        return;
      }
      const viewport = getCachedSidebarViewport({ allowStale: true });
      pointerInSidebar = pointInChatViewport(viewport, event.clientX, event.clientY);
      syncSidebarWheelGuard(panelActive);
    }, { capture: true, passive: true, signal: lifetime.signal });

    document.addEventListener('pointerleave', () => {
      lastPointerX = null;
      lastPointerY = null;
      pointerInSidebar = false;
      syncSidebarWheelGuard(false);
    }, { passive: true, signal: lifetime.signal });
  }

  function readMountControlsPlan({
    viewport = getChatViewport(),
    focusedTextEntry = hasFocusedTextEntry(),
    radarOpen = isRadarOverlayOpen(),
    sidebarLayoutPlan = null,
    navButtons = null,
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
    const sidebarButtons = navButtons ?? (
      viewport?.nav ? [...viewport.nav.querySelectorAll('flt-semantics[role="button"]')] : null
    );
    const rowRects = new Map();
    const rows = discoverChatRows(viewport, true, rowRects, sidebarButtons);
    const hoverActionOpen = hasChatHoverAction(viewport, sidebarButtons);
    captureNativeSections(viewport, sidebarButtons);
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
      void scanAllChats({ trailing: false }).catch((error) => reportActionError(error, 'Initial chat scan failed'));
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
      if (knownChats.length && shouldRenderManagerPanel(forceRender)) {
        renderManagerPanel({ skipLayoutSync: true, previousScroll });
      }
      applyNativeSidebarLayoutPlan(layoutPlan);
      return;
    }

    let knownChatsChanged = false;
    if (!chatScanRunning && rowRecords) {
      let needsMerge = false;
      for (const record of rowRecords) {
        if (!isOnServer(record)) continue;
        const index = knownChatIndexById.get(record.id);
        if (index === undefined || knownChats[index]?.pinned !== record.pinned) {
          needsMerge = true;
          break;
        }
      }

      if (needsMerge) {
        const merged = mergeChatList(
          knownChats,
          rowRecords.filter(isOnServer),
        );

        if (merged.length !== knownChats.length
          || merged.some((chat, index) => chat.pinned !== knownChats[index]?.pinned)) {
          setKnownChats(merged);
          knownChatsChanged = true;
        }
      }
    }

    if (!chatScanStarted && rows.length && chatActionDepth === 0) {
      chatScanStarted = true;
      void scanAllChats({ trailing: false }).catch((error) => reportActionError(error, 'Sidebar chat scan failed'));
    }

    if (shouldRenderManagerPanel(forceRender || knownChatsChanged)) {
      renderManagerPanel({ skipLayoutSync: true, previousScroll });
    }
    applyNativeSidebarLayoutPlan(layoutPlan);
  }

  function mountControls(options = {}) {
    if (lifetime.signal.aborted) return;
    applyMountControlsPlan(readMountControlsPlan(), options);
  }

  function installStyles(doc = document) {
    const style = doc.createElement('style');
    style.dataset.zapiaManagerStyle = 'true';
    style.textContent = SIDEBAR_STYLES;
    doc.head.append(style);
    return style;
  }

  const threadPages = new Map();
  const pendingRenames = new Map();
  let activeActionCursors = null;
  let unreadByThreadId = new Map();
  let unreadVersion = 0;
  let titleIndexCache = null;
  let staleThreadIds = [];
  let staleCheckScheduled = false;
  let routeThreadId = null;
  let pendingThreadIds = new Set();
  let pendingTitleKeys = new Set();
  let pendingVersion = 0;
  let threadsVersion = 0;
  let reconciledKey = '';
  let serverKeysCache = { version: -1, keys: null };
  let candidateTitlesCache = { key: '', titles: [], matcher: null };
  const unlabeledTitleCache = new Map();
  let untitledRefreshes = 0;
  let lastUntitledRefresh = 0;
  let replyStatusWarned = false;
  let pendingRepliesInFlight = false;
  let lastFullPendingScanAt = 0;
  let pendingFullScanRequested = false;
  const pendingCandidateThreadIds = new Set();
  let rawFetch = null;
  let activeThreadSync = null;
  let queuedThreadSync = null;
  let actionRefreshTimer = null;
  let actionRefreshGeneration = 0;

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

  function didUnreadCountsChange(previous, next) {
    for (const [id, count] of next) {
      if ((previous.get(id) ?? 0) !== (count ?? 0)) return true;
    }
    for (const [id, count] of previous) {
      if (!next.has(id) && (count ?? 0) !== 0) return true;
    }
    return false;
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
      if (!raw) return null;
      const base = typeof location !== 'undefined' && location?.href ? location.href : 'https://app.zapia.com';
      return new URL(raw, base);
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

  function applyThreadsPageEntry(request, body, openId) {
    if (!body || !Array.isArray(body.threads)) {
      return { recorded: false, updatedPages: false, unreadChanged: false };
    }
    const received = [...(body.threads_pinned ?? []), ...body.threads]
      .filter((thread) => typeof thread?.id === 'string');
    const previousUnread = unreadByThreadId;
    const nextUnread = mergeUnreadCounts(
      previousUnread,
      received.map((thread) => ({
        id: thread.id,
        unread: Number.isFinite(thread.unread_count) ? thread.unread_count : 0,
      })),
      {
        complete: request.unreadOnly && body.has_more !== true,
        openId,
      },
    );
    const unreadChanged = didUnreadCountsChange(previousUnread, nextUnread);
    unreadByThreadId = nextUnread;
    if (!request.unreadOnly) {
      const now = Date.now();
      threadPages.set(request.before, {
        before: request.before,
        nextCursor: body.next_cursor ?? null,
        hasMore: body.has_more === true,
        threads: received.map((thread) => {
          let label = typeof thread.label === 'string' ? thread.label : '';
          const pending = pendingRenames.get(thread.id);
          if (pending) {
            if (now < pending.until) {
              if (matchKey(label) === matchKey(pending.label)) {
                pendingRenames.delete(thread.id);
              } else {
                label = pending.label;
              }
            } else {
              pendingRenames.delete(thread.id);
            }
          }
          return {
            id: thread.id,
            label,
            pinned: (body.threads_pinned ?? []).some((pinned) => pinned?.id === thread.id),
            createdAt: typeof thread.created_at === 'string' ? thread.created_at : '',
          };
        }),
      });
      return { recorded: true, updatedPages: true, unreadChanged };
    }
    return { recorded: true, updatedPages: false, unreadChanged };
  }

  function applyOptimisticThreadRename({ threadId = null, previousTitle = null, nextTitle }) {
    const label = normalizeSpace(nextTitle);
    if (!label) return [];
    if (threadId) {
      pendingRenames.set(threadId, { label, until: Date.now() + 5000 });
    }
    const { updated, cursors } = updateCachedThreadLabel(threadPages, {
      threadId,
      previousTitle,
      nextTitle: label,
    });
    if (updated) {
      titleIndexCache = null;
      threadsVersion += 1;
    } else if (knownChats.length) {
      let targetIndex = -1;
      if (threadId) {
        targetIndex = knownChats.findIndex((chat) => chat.threadId === threadId);
      } else if (previousTitle) {
        const prevKey = matchKey(previousTitle);
        const matches = [];
        for (let i = 0; i < knownChats.length; i += 1) {
          if (matchKey(knownChats[i].title) === prevKey) matches.push(i);
        }
        if (matches.length === 1) targetIndex = matches[0];
      }
      if (targetIndex >= 0) {
        const target = knownChats[targetIndex];
        const nextId = `text:${label}`;
        const nextList = knownChats.slice();
        nextList[targetIndex] = { ...target, id: nextId, title: label };
        setKnownChats(nextList);
        if (activeCatalogueId === target.id) activeCatalogueId = nextId;
      }
    }
    return cursors;
  }

  function recordThreadsPages(entries) {
    if (!entries?.length) return false;
    const openId = new URL(location.href).searchParams.get('pulsusNumber');
    let recordedAny = false;
    let updatedPages = false;
    let unreadChanged = false;
    for (const { request, body } of entries) {
      const result = applyThreadsPageEntry(request, body, openId);
      if (result.recorded) recordedAny = true;
      if (result.updatedPages) updatedPages = true;
      if (result.unreadChanged) unreadChanged = true;
    }
    if (!recordedAny) return false;
    if (unreadChanged) unreadVersion += 1;
    if (updatedPages) {
      titleIndexCache = null;
      threadsVersion += 1;
    }
    if (updatedPages || !threadListFromPages(threadPages)) {
      scheduleStaleCheck();
    }
    return true;
  }

  function recordThreadsPage(request, body) {
    recordThreadsPages([{ request, body }]);
  }

  function pendingSignature() {
    return `${[...pendingThreadIds].sort().join(',')}|${[...pendingTitleKeys].sort().join(',')}`;
  }

  // Zapia keeps one record per thread whose answer it is still waiting for, e.g.
  // {"status":"pending","statusText":"Analisando",...}, possibly JSON-encoded twice.
  function parseReplyStatus(value) {
    if (!value) return false;
    if (typeof value === 'string' && !value.includes('pending')) return false;
    try {
      let parsed = value;
      for (let pass = 0; pass < 2 && typeof parsed === 'string'; pass += 1) parsed = JSON.parse(parsed);
      return parsed?.status === 'pending';
    } catch {
      return false;
    }
  }

  async function readPendingThreadIdsFromDb(db, storeName = THREAD_CACHE_STORE) {
    const store = db.transaction(storeName, 'readonly').objectStore(storeName);
    return new Promise((resolve, reject) => {
      const pending = new Set();
      const request = store.openCursor();
      request.onsuccess = (event) => {
        try {
          const cursor = event?.target?.result ?? request.result;
          if (!cursor) {
            resolve(pending);
            return;
          }
          if (parseReplyStatus(cursor.value)) {
            pending.add(cursor.key);
          }
          cursor.continue();
        } catch (error) {
          reject(error);
        }
      };
      request.onerror = () => reject(request.error);
    });
  }

  async function readPendingStatusForIdsFromDb(db, ids, storeName = THREAD_CACHE_STORE) {
    const idList = [...ids];
    if (!idList.length) return new Set();
    const store = db.transaction(storeName, 'readonly').objectStore(storeName);
    const values = await Promise.all(idList.map((id) => idbRequest(store.get(id))));
    const stillPending = new Set();
    for (let i = 0; i < idList.length; i += 1) {
      if (parseReplyStatus(values[i])) stillPending.add(idList[i]);
    }
    return stillPending;
  }

  async function readPendingThreadIds() {
    return withThreadCache(REPLY_STATUS_DB, (db) => readPendingThreadIdsFromDb(db));
  }

  async function readPendingStatusForIds(ids) {
    const idList = [...ids];
    if (!idList.length) return new Set();
    return withThreadCache(REPLY_STATUS_DB, (db) => readPendingStatusForIdsFromDb(db, idList));
  }

  let lastThreadListRefresh = 0;

  function isKnownThreadId(id) {
    return titleIndex().byId.has(id);
  }

  // Follows the paginated thread list with single-flight deduplication, optional targeted
  // page cursors, and incremental stopping once next_cursor reconnects to an intact cached tail.
  // Self-initiated fetches bypass the window.fetch observer so each page is parsed once and
  // recorded in a single batch at sync completion.
  function runThreadChain({
    targetCursors = null,
    incremental = false,
    resetAttempts = false,
    signal = null,
    onProgress = null,
  } = {}) {
    if (lifetime.signal.aborted || !apiSession) return Promise.resolve();
    const fetchFn = rawFetch ?? window.fetch;
    if (typeof fetchFn !== 'function') return Promise.resolve();

    if (resetAttempts) chainAttempts = 0;
    lastThreadListRefresh = Date.now();

    const startCursors = targetCursors?.length ? [...targetCursors] : [null];
    const fetchedEntries = [];
    const visited = new Set();
    const activeSignal = signal ?? lifetime.signal;

    const promise = (async () => {
      let pagesFetched = 0;
      let totalThreads = 0;
      try {
        for (const startCursor of startCursors) {
          let before = startCursor;
          while (pagesFetched < 20) {
            if (signal?.aborted) throw createAbortError('Chat scan canceled.');
            if (lifetime.signal.aborted) return;
            if (visited.has(before)) break;
            visited.add(before);

            const url = new URL('/api/v1/threads', apiSession.origin);
            for (const [name, value] of Object.entries(apiSession.params)) {
              url.searchParams.set(name, value);
            }
            url.searchParams.set('limit', '50');
            if (before) url.searchParams.set('before', before);

            const response = await fetchFn.call(window, url, { signal: activeSignal });
            pagesFetched += 1;
            if (response.status === 401 || response.status === 403) {
              apiSession = null;
              throw createCodedError(
                'SESSION_EXPIRED',
                'Zapia rejected the saved session. Open any chat once and try again.',
                { status: response.status, before },
              );
            }
            if (!response.ok) {
              throw createCodedError(
                'THREADS_HTTP_ERROR',
                `Zapia answered ${response.status} while loading the chat list.`,
                { status: response.status, before },
              );
            }
            const body = await response.json();
            fetchedEntries.push({ request: { before, unreadOnly: false }, body });
            if (Array.isArray(body.threads)) {
              totalThreads += body.threads.length;
              onProgress?.(totalThreads);
            }
            if (!body.has_more || !body.next_cursor) break;
            if (incremental && hasIntactTail(threadPages, body.next_cursor, visited)) break;
            before = body.next_cursor;
          }
        }
      } finally {
        if (!lifetime.signal.aborted && fetchedEntries.length) {
          recordThreadsPages(fetchedEntries);
        }
        if (activeThreadSync === promise) activeThreadSync = null;
        if (queuedThreadSync) {
          const next = queuedThreadSync;
          queuedThreadSync = null;
          const activeWaiters = [];
          for (const waiter of next.waiters) {
            waiter.cleanup?.();
            waiter.cleanup = null;
            if (waiter.signal?.aborted) {
              waiter.reject(createAbortError('Chat scan canceled.'));
            } else {
              activeWaiters.push(waiter);
            }
          }
          if (!activeWaiters.length) {
            // All queued callers aborted before the trailing sync started.
          } else if (lifetime.signal.aborted) {
            for (const waiter of activeWaiters) waiter.resolve();
          } else if (!apiSession) {
            const sessionError = createCodedError(
              'SESSION_EXPIRED',
              'Zapia rejected the saved session. Open any chat once and try again.',
            );
            for (const waiter of activeWaiters) waiter.reject(sessionError);
          } else {
            const progressCallbacks = activeWaiters
              .map((waiter) => waiter.onProgress)
              .filter((fn) => typeof fn === 'function');
            const queuedOnProgress = progressCallbacks.length
              ? (count) => {
                for (const cb of progressCallbacks) cb(count);
              }
              : null;
            const signalWaiters = activeWaiters.filter((waiter) => waiter.signal);
            let queuedSignal = null;
            let cleanupSignalBridge = null;
            if (signalWaiters.length === 1) {
              queuedSignal = signalWaiters[0].signal;
            } else if (signalWaiters.length > 1) {
              const bridge = new AbortController();
              const listeners = [];
              const onAnyAbort = () => {
                if (signalWaiters.every((waiter) => waiter.signal.aborted)) {
                  bridge.abort(createAbortError('Chat scan canceled.'));
                }
              };
              for (const waiter of signalWaiters) {
                waiter.signal.addEventListener('abort', onAnyAbort, { once: true });
                listeners.push([waiter.signal, onAnyAbort]);
              }
              cleanupSignalBridge = () => {
                for (const [sig, fn] of listeners) sig.removeEventListener('abort', fn);
              };
              queuedSignal = bridge.signal;
            }
            runThreadChain({
              ...next.options,
              signal: queuedSignal,
              onProgress: queuedOnProgress,
            }).then(
              (value) => {
                cleanupSignalBridge?.();
                for (const waiter of activeWaiters) waiter.resolve(value);
              },
              (error) => {
                cleanupSignalBridge?.();
                for (const waiter of activeWaiters) waiter.reject(error);
              },
            );
          }
        }
      }
    })();

    activeThreadSync = promise;
    return promise;
  }

  function fetchThreadChain({
    targetCursors = null,
    incremental = false,
    trailing = false,
    resetAttempts = false,
    signal = null,
    onProgress = null,
  } = {}) {
    if (lifetime.signal.aborted || !apiSession) return Promise.resolve();
    if (signal?.aborted) return Promise.reject(createAbortError('Chat scan canceled.'));
    if (activeThreadSync) {
      if (!trailing) return activeThreadSync;
      if (queuedThreadSync) {
        if (!targetCursors?.length) queuedThreadSync.options.targetCursors = null;
        else if (queuedThreadSync.options.targetCursors) {
          for (const cursor of targetCursors) {
            if (!queuedThreadSync.options.targetCursors.includes(cursor)) {
              queuedThreadSync.options.targetCursors.push(cursor);
            }
          }
        }
        if (!incremental) queuedThreadSync.options.incremental = false;
        if (resetAttempts) queuedThreadSync.options.resetAttempts = true;
      } else {
        queuedThreadSync = {
          options: {
            targetCursors: targetCursors?.length ? [...targetCursors] : null,
            incremental,
            resetAttempts,
          },
          waiters: new Set(),
        };
      }
      const queueEntry = queuedThreadSync;
      return new Promise((resolve, reject) => {
        const waiter = {
          resolve,
          reject,
          signal,
          onProgress,
          cleanup: null,
        };
        if (signal) {
          const onAbort = () => {
            waiter.cleanup?.();
            waiter.cleanup = null;
            queueEntry.waiters.delete(waiter);
            if (queuedThreadSync === queueEntry && queueEntry.waiters.size === 0) {
              queuedThreadSync = null;
            }
            reject(createAbortError('Chat scan canceled.'));
          };
          signal.addEventListener('abort', onAbort, { once: true });
          waiter.cleanup = () => signal.removeEventListener('abort', onAbort);
        }
        queueEntry.waiters.add(waiter);
      });
    }
    return runThreadChain({ targetCursors, incremental, resetAttempts, signal, onProgress });
  }

  let chainAttempts = 0;

  // At most three tries in a row, so a list that never completes cannot cause endless polling.
  function requestThreadChain({ force = false, incremental = true, trailing = false, targetCursors = null } = {}) {
    if (lifetime.signal.aborted || !apiSession) return Promise.resolve();
    if (activeThreadSync && !trailing) return activeThreadSync.catch(() => {});
    if (!force && (chainAttempts >= 3 || Date.now() - lastThreadListRefresh <= 5000)) {
      return Promise.resolve();
    }
    if (!force) chainAttempts += 1;
    return fetchThreadChain({
      targetCursors,
      incremental,
      trailing,
      resetAttempts: force,
    }).catch(() => {});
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
    const server = threadListFromPages(threadPages);
    const threads = server ? [...server.values()] : [];
    // Only a chat created within the last minutes counts as "about to get a title".
    const waiting = threads.some((thread) => isRecentUntitledThread(thread));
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
    const server = threadListFromPages(threadPages);
    const keys = server ? serverLabelKeys() : null;
    // Zapia delivers the generated title without refetching the list, so ask for only the
    // page(s) holding untitled recent threads (every 4 s, at most 40 times).
    if (server && !keys) {
      untitledRefreshPending = true;
      if (apiSession && !activeThreadSync && untitledRefreshes < 40 && Date.now() - lastUntitledRefresh >= 4000) {
        untitledRefreshes += 1;
        lastUntitledRefresh = Date.now();
        const targetCursors = untitledPageCursors(threadPages);
        void fetchThreadChain({
          targetCursors: targetCursors.length ? targetCursors : null,
          incremental: true,
        }).catch(() => {});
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
    if (activeCatalogueId && !next.some((chat) => chat.id === activeCatalogueId)) {
      const previousActive = knownChats.find((chat) => chat.id === activeCatalogueId);
      const renamedActive = previousActive?.threadId
        ? next.find((chat) => chat.threadId === previousActive.threadId)
        : null;
      activeCatalogueId = renamedActive ? renamedActive.id : null;
    }
    renderManagerPanel();
  }

  function labelForThreadId(id) {
    return titleIndex().byId.get(id)?.label || null;
  }

  function candidateCatalogueKey() {
    return `${chatListVersion}:${retainedTitles.size}`;
  }

  function getPreparedCandidateTitles() {
    const key = candidateCatalogueKey();
    if (candidateTitlesCache.key === key) return candidateTitlesCache.titles;
    const titles = prepareCandidateTitles([
      ...knownChats.map((chat) => chat.title),
      ...retainedTitles,
    ]);
    candidateTitlesCache = { key, titles, matcher: null };
    return titles;
  }

  function getCandidateTitleMatcher() {
    const key = candidateCatalogueKey();
    if (candidateTitlesCache.key === key && candidateTitlesCache.matcher) {
      return candidateTitlesCache.matcher;
    }
    const titles = getPreparedCandidateTitles();
    const matcher = createCandidateTitleMatcher(titles, { prepared: true });
    candidateTitlesCache = { key, titles, matcher };
    return matcher;
  }

  // A chat without a server title yet (just created) is matched through its cache record,
  // which holds the title the sidebar is drawing.
  async function titleKeysForUnlabeled(ids) {
    const activeSet = new Set(ids);
    for (const cachedId of [...unlabeledTitleCache.keys()]) {
      if (!activeSet.has(cachedId)) unlabeledTitleCache.delete(cachedId);
    }

    const catalogueKey = candidateCatalogueKey();
    const now = Date.now();
    const result = new Set();
    const toResolve = [];

    for (const id of activeSet) {
      if (labelForThreadId(id)) {
        unlabeledTitleCache.delete(id);
        continue;
      }
      const cached = unlabeledTitleCache.get(id);
      if (cached && cached.catalogueKey === catalogueKey && now < cached.expiresAt) {
        if (cached.titleKey) result.add(cached.titleKey);
        continue;
      }
      toResolve.push(id);
    }

    if (!toResolve.length) return result;
    try {
      const found = await staleThreadTitles(toResolve);
      const resolvedAt = Date.now();
      const foundMap = new Map(found.map(({ id, title }) => [id, title]));
      for (const id of toResolve) {
        const title = foundMap.get(id) ?? null;
        const titleKey = title ? matchKey(title) : null;
        unlabeledTitleCache.set(id, {
          titleKey,
          catalogueKey,
          expiresAt: titleKey ? Infinity : resolvedAt + UNLABELED_TITLE_MISS_TTL_MS,
        });
        if (titleKey) result.add(titleKey);
      }
      return result;
    } catch {
      return result;
    }
  }

  function createVisibilityPoller(task, intervalMs, {
    doc = typeof document !== 'undefined' ? document : null,
    signal = null,
    setIntervalFn = (fn, ms) => setInterval(fn, ms),
    clearIntervalFn = (id) => clearInterval(id),
  } = {}) {
    let timerId = null;
    let inFlight = false;
    let started = false;
    let stopped = false;

    const clearTimer = () => {
      if (timerId !== null) {
        clearIntervalFn(timerId);
        timerId = null;
      }
    };

    const run = async (context) => {
      if (stopped || signal?.aborted || doc?.hidden || inFlight) return false;
      inFlight = true;
      try {
        await task(context);
      } catch {
        // Task handles its own error reporting; keep the scheduler alive.
      } finally {
        inFlight = false;
      }
      return true;
    };

    const ensureTimer = () => {
      if (timerId === null && !stopped && !signal?.aborted && !doc?.hidden) {
        timerId = setIntervalFn(() => {
          void run({ reason: 'interval' });
        }, intervalMs);
      }
    };

    const onVisibilityChange = () => {
      if (stopped || signal?.aborted) return;
      if (doc?.hidden) {
        clearTimer();
      } else {
        ensureTimer();
        void run({ reason: 'visibilitychange' });
      }
    };

    const stop = () => {
      if (stopped) return;
      stopped = true;
      clearTimer();
      if (doc && typeof doc.removeEventListener === 'function') {
        doc.removeEventListener('visibilitychange', onVisibilityChange);
      }
    };

    const start = () => {
      if (started || stopped || signal?.aborted) return;
      started = true;
      if (signal && typeof signal.addEventListener === 'function') {
        signal.addEventListener('abort', stop, { once: true });
      }
      if (doc && typeof doc.addEventListener === 'function') {
        doc.addEventListener('visibilitychange', onVisibilityChange);
      }
      if (!doc?.hidden) {
        ensureTimer();
        void run({ reason: 'start' });
      }
    };

    return {
      start,
      stop,
      run,
      isRunning: () => timerId !== null,
      isInFlight: () => inFlight,
    };
  }

  function extractRouteThreadId(href = typeof location !== 'undefined' ? location?.href : null) {
    if (!href) return null;
    try {
      const id = new URL(href, 'https://app.zapia.com').searchParams.get('pulsusNumber');
      const trimmed = typeof id === 'string' ? id.trim() : '';
      return trimmed || null;
    } catch {
      return null;
    }
  }

  function isThreadOrChatActivityRequest(input, init = null) {
    const url = requestUrl(input);
    if (!url || !/^\/api\/v\d+\//iu.test(url.pathname)) return false;
    const method = String(init?.method ?? input?.method ?? 'GET').toUpperCase();
    return method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';
  }

  function extractPendingCandidateThreadIds(
    input,
    init = null,
    href = typeof location !== 'undefined' ? location?.href : null,
  ) {
    const candidates = new Set();
    const addCandidate = (value) => {
      if (typeof value !== 'string') return;
      const trimmed = value.trim();
      if (trimmed) candidates.add(trimmed);
    };

    const url = requestUrl(input);
    if (url) {
      const pathMatch = url.pathname.match(/\/api\/v\d+\/(?:threads|chats?)\/([^/]+)/iu);
      if (pathMatch?.[1]) {
        let decoded = pathMatch[1];
        try {
          decoded = decodeURIComponent(pathMatch[1]);
        } catch {
          // Keep raw segment if percent-encoding is malformed.
        }
        if (!NON_THREAD_PATH_SEGMENTS.has(decoded.toLowerCase())) {
          addCandidate(decoded);
        }
      }
      for (const key of THREAD_ID_PARAM_KEYS) {
        addCandidate(url.searchParams.get(key));
      }
    }

    const body = init?.body;
    if (typeof body === 'string') {
      try {
        const parsed = JSON.parse(body);
        if (parsed && typeof parsed === 'object') {
          for (const key of THREAD_ID_PARAM_KEYS) {
            addCandidate(parsed[key]);
          }
        }
      } catch {
        // Ignore non-JSON request payloads.
      }
    } else if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) {
      for (const key of THREAD_ID_PARAM_KEYS) {
        addCandidate(body.get(key));
      }
    }

    if (candidates.size === 0) {
      addCandidate(extractRouteThreadId(href));
    }

    return [...candidates];
  }

  function markPendingDiscoveryNeeded() {
    if (!lifetime.signal.aborted) pendingFullScanRequested = true;
  }

  function markPendingCandidatesNeeded(candidateIds) {
    if (lifetime.signal.aborted) return;
    let added = false;
    for (const id of candidateIds ?? []) {
      if (typeof id === 'string' && id.trim()) {
        pendingCandidateThreadIds.add(id.trim());
        added = true;
      }
    }
    if (!added) {
      markPendingDiscoveryNeeded();
    }
  }

  async function refreshPendingReplies({ forceFullScan = false } = {}) {
    if (lifetime.signal.aborted) return;
    if (forceFullScan) pendingFullScanRequested = true;
    if (pendingRepliesInFlight || document.hidden) return;
    const needsFullScan = forceFullScan
      || pendingFullScanRequested
      || lastFullPendingScanAt === 0;
    if (!needsFullScan && pendingCandidateThreadIds.size === 0 && pendingThreadIds.size === 0) return;

    pendingRepliesInFlight = true;
    try {
      let next;
      try {
        if (needsFullScan) {
          pendingFullScanRequested = false;
          pendingCandidateThreadIds.clear();
          next = await readPendingThreadIds();
          lastFullPendingScanAt = Date.now();
        } else {
          const idsToCheck = new Set(pendingThreadIds);
          for (const id of pendingCandidateThreadIds) idsToCheck.add(id);
          pendingCandidateThreadIds.clear();
          next = await readPendingStatusForIds(idsToCheck);
        }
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
    } finally {
      pendingRepliesInFlight = false;
    }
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
    rawFetch = originalFetch;
    const observedFetch = function fetch(...args) {
      const promise = originalFetch.apply(this, args);
      captureApiSession(args[0]);
      if (isThreadOrChatActivityRequest(args[0], args[1])) {
        const dispatchCandidates = extractPendingCandidateThreadIds(args[0], args[1]);
        promise.then(() => {
          if (dispatchCandidates.length) {
            markPendingCandidatesNeeded(dispatchCandidates);
            return;
          }
          const routeThreadIdAtSettle = extractRouteThreadId();
          if (routeThreadIdAtSettle) {
            markPendingCandidatesNeeded([routeThreadIdAtSettle]);
          } else {
            markPendingDiscoveryNeeded();
          }
        }, () => {});
      }
      const request = threadsPageRequest(args[0]);
      if (request) {
        promise
          .then((response) => (response.ok ? response.clone().json() : null))
          .then((body) => recordThreadsPage(request, body))
          .catch(() => {});
      }
      const labelReq = threadLabelRequest(args[0], args[1]);
      if (labelReq) {
        promise
          .then(async (response) => {
            if (!response.ok || lifetime.signal.aborted) return;
            const responseBody = await response.clone().json().catch(() => null);
            const nextLabel = labelReq.label || extractThreadLabelFromPayload(responseBody);
            const cursors = nextLabel
              ? applyOptimisticThreadRename({ threadId: labelReq.threadId, nextTitle: nextLabel })
              : pageCursorsForThreadIds(threadPages, [labelReq.threadId]);
            if (nextLabel) {
              reconcileCatalogue();
              if (panelShell) renderManagerPanel();
            }
            const targetCursors = cursors.length
              ? cursors
              : pageCursorsForThreadIds(threadPages, [labelReq.threadId]);
            refreshAfterAction({ targetCursors: targetCursors.length ? targetCursors : null });
          })
          .catch(() => {});
      }
      return promise;
    };
    window.fetch = observedFetch;
    lifetime.signal.addEventListener('abort', () => {
      if (window.fetch === observedFetch) window.fetch = originalFetch;
      if (rawFetch === originalFetch) rawFetch = null;
    }, { once: true });
  }

  function idbRequest(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function idbWriteTransaction(db, storeName, run, { errorMessage = null, abortMessage = null } = {}) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      run(store, tx);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || (errorMessage ? new Error(errorMessage) : tx.error));
      tx.onabort = () => reject(tx.error || (abortMessage ? new Error(abortMessage) : tx.error));
    });
  }

  // Pools open IDBDatabase handles per database name while never creating missing databases.
  function createThreadCachePool({
    idb = typeof indexedDB !== 'undefined' ? indexedDB : null,
    storeName = THREAD_CACHE_STORE,
    signal = null,
  } = {}) {
    const openHandles = new Map();
    const openingPromises = new Map();
    let closed = false;

    const closeHandle = (name, expectedDb = null) => {
      const db = openHandles.get(name);
      if (!db || (expectedDb && db !== expectedDb)) return;
      openHandles.delete(name);
      db.onversionchange = null;
      db.onclose = null;
      db.onerror = null;
      try {
        db.close();
      } catch {
        // Ignore errors when closing an already-closed handle.
      }
    };

    const closeAll = () => {
      closed = true;
      for (const name of [...openHandles.keys()]) closeHandle(name);
      openingPromises.clear();
    };

    if (signal && typeof signal.addEventListener === 'function') {
      if (signal.aborted) closed = true;
      else signal.addEventListener('abort', closeAll, { once: true });
    }

    const open = (name = THREAD_CACHE_DB) => {
      if (closed || signal?.aborted) {
        return Promise.reject(new DOMException('Userscript instance replaced.', 'AbortError'));
      }
      if (!idb) {
        return Promise.reject(new Error('IndexedDB is unavailable.'));
      }
      const existing = openHandles.get(name);
      if (existing) return Promise.resolve(existing);
      const pending = openingPromises.get(name);
      if (pending) return pending;

      const promise = new Promise((resolve, reject) => {
        const request = idb.open(name);
        request.onupgradeneeded = () => request.transaction.abort();
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          if (closed || signal?.aborted) {
            try { db.close(); } catch {}
            reject(new DOMException('Userscript instance replaced.', 'AbortError'));
            return;
          }
          if (!db.objectStoreNames.contains(storeName)) {
            try { db.close(); } catch {}
            reject(new Error('Zapia thread cache store not found.'));
            return;
          }
          const evict = () => closeHandle(name, db);
          db.onversionchange = evict;
          db.onclose = evict;
          db.onerror = evict;
          openHandles.set(name, db);
          resolve(db);
        };
      });

      openingPromises.set(name, promise);
      const clearOpening = () => {
        if (openingPromises.get(name) === promise) openingPromises.delete(name);
      };
      promise.then(clearOpening, clearOpening);
      return promise;
    };

    return {
      open,
      evict: closeHandle,
      closeAll,
      size: () => openHandles.size,
      has: (name) => openHandles.has(name),
    };
  }

  // Never creates the database: opening a missing one aborts its upgrade.
  function openThreadCache(name = THREAD_CACHE_DB) {
    return threadCachePool.open(name);
  }

  async function withThreadCache(name, operation) {
    const db = await openThreadCache(name);
    try {
      return await operation(db);
    } catch (error) {
      if (error?.name === 'InvalidStateError') {
        threadCachePool.evict(name, db);
      }
      throw error;
    }
  }

  async function readThreadCacheKeys() {
    return withThreadCache(THREAD_CACHE_DB, (db) => idbRequest(
      db.transaction(THREAD_CACHE_STORE, 'readonly').objectStore(THREAD_CACHE_STORE).getAllKeys(),
    ));
  }

  function scheduleStaleCheck() {
    if (staleCheckScheduled) return;
    staleCheckScheduled = true;
    later(() => {
      staleCheckScheduled = false;
      const server = threadListFromPages(threadPages);
      (server ? Promise.resolve() : requestThreadChain())
        .then(() => refreshStaleThreads(server ?? threadListFromPages(threadPages)))
        .catch((error) => {
          console.warn('[Zapia Manager] stale chat check failed:', error);
        })
        .finally(() => {
          if (lifetime.signal.aborted) return;
          reconcileCatalogue();
          if (knownChats.length && shouldRenderManagerPanel()) renderManagerPanel();
        });
    }, 1000);
  }

  async function refreshStaleThreads(server = threadListFromPages(threadPages)) {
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

  function base64ToBytes(base64) {
    if (typeof base64 !== 'string' || !BASE64_PATTERN.test(base64)) {
      throw new Error('Invalid base64 backup data.');
    }
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  function formatBackupSize(bytes, locale = activeLocale()) {
    const numericBytes = Number(bytes);
    const size = Number.isFinite(numericBytes) ? Math.max(0, numericBytes) : 0;
    const resolvedLocale = normalizeLocaleTag(locale) ?? 'en';
    let value;
    let unit;
    let fractionDigits;
    if (size < 1024) {
      value = Math.round(size);
      unit = 'B';
      fractionDigits = 0;
    } else if (size < 1024 * 1024) {
      value = size / 1024;
      unit = 'KB';
      fractionDigits = 1;
    } else {
      value = size / (1024 * 1024);
      unit = 'MB';
      fractionDigits = 2;
    }
    try {
      const formatted = new Intl.NumberFormat(resolvedLocale, {
        minimumFractionDigits: fractionDigits,
        maximumFractionDigits: fractionDigits,
      }).format(value);
      return `${formatted} ${unit}`;
    } catch {
      return `${fractionDigits === 0 ? value : value.toFixed(fractionDigits)} ${unit}`;
    }
  }

  function formatBackupTimestamp(isoString, locale = activeLocale()) {
    const parsed = Date.parse(isoString);
    if (!isoString || Number.isNaN(parsed)) return String(isoString ?? '');
    const resolvedLocale = normalizeLocaleTag(locale) ?? 'en';
    try {
      return new Intl.DateTimeFormat(resolvedLocale, {
        dateStyle: 'short',
        timeStyle: 'short',
      }).format(new Date(parsed));
    } catch {
      return String(isoString);
    }
  }

  function createInvalidStaleThreadBackup(error, byteSize = 0) {
    return {
      exists: true,
      valid: false,
      savedAt: null,
      entryCount: 0,
      byteSize,
      entries: [],
      error,
    };
  }

  function inspectStaleThreadBackup(
    storage = typeof window !== 'undefined' ? window.localStorage : null,
    { backupKey = STALE_BACKUP_KEY } = {},
  ) {
    if (!storage || typeof storage.getItem !== 'function') return null;
    let raw;
    try {
      raw = storage.getItem(backupKey);
    } catch {
      return createInvalidStaleThreadBackup('The stored stale-cache backup could not be read.');
    }
    if (raw === null || raw === undefined) return null;

    const rawText = String(raw);
    const byteSize = typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(rawText).byteLength
      : rawText.length;

    try {
      const parsed = JSON.parse(rawText);
      if (
        !parsed
        || typeof parsed !== 'object'
        || Array.isArray(parsed)
        || typeof parsed.savedAt !== 'string'
        || Number.isNaN(Date.parse(parsed.savedAt))
        || !Array.isArray(parsed.entries)
      ) {
        return createInvalidStaleThreadBackup('The stored stale-cache backup is corrupted or unreadable.', byteSize);
      }

      for (const entry of parsed.entries) {
        if (
          !entry
          || typeof entry !== 'object'
          || typeof entry.id !== 'string'
          || !entry.id
          || typeof entry.base64 !== 'string'
          || !BASE64_PATTERN.test(entry.base64)
        ) {
          return createInvalidStaleThreadBackup('The stored stale-cache backup contains invalid chat records.', byteSize);
        }
      }

      return {
        exists: true,
        valid: true,
        savedAt: parsed.savedAt,
        entryCount: parsed.entries.length,
        byteSize,
        entries: parsed.entries,
        error: null,
      };
    } catch {
      return createInvalidStaleThreadBackup('The stored stale-cache backup is corrupted or unreadable.', byteSize);
    }
  }

  function clearStaleThreadBackup(
    storage = typeof window !== 'undefined' ? window.localStorage : null,
    { backupKey = STALE_BACKUP_KEY } = {},
  ) {
    if (!storage || typeof storage.removeItem !== 'function') return false;
    storage.removeItem(backupKey);
    return true;
  }

  async function restoreStaleThreadsToCacheWithDb(db, {
    storage = typeof window !== 'undefined' ? window.localStorage : null,
    storeName = THREAD_CACHE_STORE,
    backupKey = STALE_BACKUP_KEY,
  } = {}) {
    const backup = inspectStaleThreadBackup(storage, { backupKey });
    if (!backup) {
      throw new Error('No stale-cache backup found.');
    }
    if (!backup.valid) {
      throw new Error(backup.error || 'The stored stale-cache backup is corrupted or unreadable.');
    }
    const decoded = backup.entries.map((entry) => ({
      id: entry.id,
      bytes: base64ToBytes(entry.base64),
    }));
    await idbWriteTransaction(
      db,
      storeName,
      (os) => {
        for (const { id, bytes } of decoded) {
          os.put(bytes, id);
        }
      },
      {
        errorMessage: 'Failed to restore backup into Zapia cache.',
        abortMessage: 'Backup restore transaction was aborted.',
      },
    );
    clearStaleThreadBackup(storage, { backupKey });
    return { restoredCount: decoded.length };
  }

  async function restoreStaleThreadsFromBackup() {
    return withThreadCache(THREAD_CACHE_DB, (db) => restoreStaleThreadsToCacheWithDb(db));
  }

  function buildStalePurgeDescription(count, existingBackup, translate = t, locale = activeLocale()) {
    const base = count === 1
      ? translate('stale.purgeDescOne')
      : translate('stale.purgeDescMany', { count });
    if (!existingBackup) return base;
    if (existingBackup.valid) {
      const timestamp = formatBackupTimestamp(existingBackup.savedAt, locale);
      return existingBackup.entryCount === 1
        ? translate('stale.purgeOverwriteValidOne', { base, timestamp })
        : translate('stale.purgeOverwriteValidMany', { base, timestamp, count: existingBackup.entryCount });
    }
    return translate('stale.purgeOverwriteCorrupted', { base });
  }

  // Backs the raw entries up to localStorage first; nothing is deleted if that fails.
  async function removeStaleThreadsFromCacheWithDb(db, ids, {
    storage = typeof window !== 'undefined' ? window.localStorage : null,
    storeName = THREAD_CACHE_STORE,
    backupKey = STALE_BACKUP_KEY,
  } = {}) {
    if (!ids.length) return;
    const readStore = db.transaction(storeName, 'readonly').objectStore(storeName);
    const values = await Promise.all(ids.map((id) => idbRequest(readStore.get(id))));
    const entries = [];
    for (let index = 0; index < ids.length; index += 1) {
      const id = ids[index];
      const value = values[index];
      if (value === undefined) continue;
      if (!(value instanceof ArrayBuffer || ArrayBuffer.isView(value))) {
        throw new Error(`Unexpected Zapia cache entry format for ${id}.`);
      }
      entries.push({ id, base64: bytesToBase64(value) });
    }
    storage.setItem(
      backupKey,
      JSON.stringify({ savedAt: new Date().toISOString(), entries }),
    );
    await idbWriteTransaction(db, storeName, (os) => {
      for (const id of ids) os.delete(id);
    });
  }

  async function removeStaleThreadsFromCache(ids) {
    if (!ids.length) return;
    return withThreadCache(THREAD_CACHE_DB, (db) => removeStaleThreadsFromCacheWithDb(db, ids));
  }

  function toUint8ArrayView(value) {
    if (value instanceof Uint8Array) return value;
    if (value instanceof ArrayBuffer) return new Uint8Array(value);
    if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    return null;
  }

  function prepareCandidateTitles(titles) {
    const unique = new Set();
    for (const title of titles) {
      if (title && title.length >= 2) unique.add(title);
    }
    return [...unique].sort((a, b) => b.length - a.length);
  }

  // Compiles prepared candidate titles into a UTF-8 byte Aho-Corasick automaton.
  // Ranks follow prepared title order (longest UTF-16 length first, then earliest
  // candidate order), so tracking the minimum matched rank preserves exact
  // longest-match and equal-length tie-breaking semantics in O(B) per blob.
  function createCandidateTitleMatcher(titles, {
    prepared = false,
    encoder = UTF8_ENCODER,
  } = {}) {
    const known = prepared ? [...(titles ?? [])] : prepareCandidateTitles(titles ?? []);
    if (!known.length) {
      return {
        titles: known,
        usesByteMatcher: false,
        matchBytes() { return null; },
        matchText() { return null; },
      };
    }

    const canUseByteMatcher = Boolean(encoder)
      && !known.some((title) => title && title.length >= 2 && UNSAFE_BYTE_MATCH_PATTERN.test(title));

    if (!canUseByteMatcher) {
      const matchTextFallback = (text) => {
        if (!text) return null;
        for (const title of known) {
          if (title && title.length >= 2 && text.includes(title)) return title;
        }
        return null;
      };
      return {
        titles: known,
        usesByteMatcher: false,
        matchBytes(bytes) {
          const view = toUint8ArrayView(bytes);
          if (!view || !view.length) return null;
          const decoder = UTF8_DECODER ?? new TextDecoder('utf-8');
          return matchTextFallback(decoder.decode(view));
        },
        matchText: matchTextFallback,
      };
    }

    const rootNext = new Int32Array(256);
    const children = [null];
    const outArr = [-1];
    let topRank = -1;

    for (let index = 0; index < known.length; index++) {
      const title = known[index];
      if (!title || title.length < 2) continue;
      const encoded = encoder.encode(title);
      if (!encoded.length) continue;
      if (topRank === -1) topRank = index;

      let state = 0;
      for (let j = 0; j < encoded.length; j++) {
        const b = encoded[j];
        let next;
        if (state === 0) {
          next = rootNext[b];
          if (next === 0) {
            next = outArr.length;
            rootNext[b] = next;
            children.push(null);
            outArr.push(-1);
          }
        } else {
          let map = children[state];
          next = map ? map.get(b) : undefined;
          if (next === undefined) {
            if (!map) {
              map = new Map();
              children[state] = map;
            }
            next = outArr.length;
            map.set(b, next);
            children.push(null);
            outArr.push(-1);
          }
        }
        state = next;
      }
      if (outArr[state] === -1) outArr[state] = index;
    }

    if (topRank === -1) {
      return {
        titles: [],
        usesByteMatcher: false,
        matchBytes() { return null; },
        matchText() { return null; },
      };
    }

    const numStates = outArr.length;
    const singleByte = new Int16Array(numStates);
    singleByte.fill(-1);
    const singleNext = new Int32Array(numStates);
    const multiNext = new Array(numStates);

    for (let s = 1; s < numStates; s++) {
      const map = children[s];
      if (!map || map.size === 0) continue;
      if (map.size === 1) {
        for (const [b, next] of map) {
          singleByte[s] = b;
          singleNext[s] = next;
        }
      } else {
        singleByte[s] = -2;
        multiNext[s] = map;
      }
    }

    const fail = new Int32Array(numStates);
    const out = Int32Array.from(outArr);
    const queue = new Int32Array(numStates);
    let qHead = 0;
    let qTail = 0;

    for (let b = 0; b < 256; b++) {
      const child = rootNext[b];
      if (child !== 0) {
        queue[qTail++] = child;
      }
    }

    const stepState = (state, b) => {
      while (state !== 0) {
        const sb = singleByte[state];
        if (sb === b) return singleNext[state];
        if (sb === -2) {
          const next = multiNext[state].get(b);
          if (next !== undefined) return next;
        }
        state = fail[state];
      }
      return rootNext[b];
    };

    while (qHead < qTail) {
      const u = queue[qHead++];
      const sb = singleByte[u];
      if (sb >= 0) {
        const v = singleNext[u];
        const f = stepState(fail[u], sb);
        fail[v] = f;
        const fOut = out[f];
        if (fOut !== -1 && (out[v] === -1 || fOut < out[v])) out[v] = fOut;
        queue[qTail++] = v;
      } else if (sb === -2) {
        for (const [b, v] of multiNext[u]) {
          const f = stepState(fail[u], b);
          fail[v] = f;
          const fOut = out[f];
          if (fOut !== -1 && (out[v] === -1 || fOut < out[v])) out[v] = fOut;
          queue[qTail++] = v;
        }
      }
    }

    const matchBytes = (bytes) => {
      const view = toUint8ArrayView(bytes);
      if (!view || !view.length) return null;
      let state = 0;
      let best = -1;
      for (let i = 0; i < view.length; i++) {
        const b = view[i];
        if (state === 0) {
          state = rootNext[b];
        } else {
          while (state !== 0) {
            const sb = singleByte[state];
            if (sb === b) {
              state = singleNext[state];
              break;
            }
            if (sb === -2) {
              const next = multiNext[state].get(b);
              if (next !== undefined) {
                state = next;
                break;
              }
            }
            state = fail[state];
          }
          if (state === 0) state = rootNext[b];
        }
        if (state !== 0) {
          const match = out[state];
          if (match !== -1 && (best === -1 || match < best)) {
            best = match;
            if (best === topRank) break;
          }
        }
      }
      return best === -1 ? null : known[best];
    };

    return {
      titles: known,
      usesByteMatcher: true,
      matchBytes,
      matchText(text) {
        if (!text) return null;
        return matchBytes(encoder.encode(text));
      },
    };
  }

  // The sidebar draws chat titles from the same cache record, so the title of a stale chat
  // appears as text inside its raw bytes. The longest known title found there wins.
  function titleFromCacheText(text, titles, { sorted = false, matcher = null } = {}) {
    if (!text) return null;
    if (matcher) return matcher.matchText(text);
    if (sorted) {
      for (const title of titles) {
        if (title && title.length >= 2 && text.includes(title)) return title;
      }
      return null;
    }
    let best = null;
    for (const title of titles) {
      if (title && title.length >= 2 && text.includes(title) && (!best || title.length > best.length)) best = title;
    }
    return best;
  }

  async function readStaleThreadTitles(db, ids, candidateTitles, {
    storeName = THREAD_CACHE_STORE,
    prepared = false,
    matcher = null,
  } = {}) {
    if (!ids.length) return [];
    const resolvedMatcher = matcher ?? createCandidateTitleMatcher(candidateTitles ?? [], { prepared });
    if (!resolvedMatcher.titles.length) {
      return ids.map((id) => ({ id, title: null }));
    }
    const store = db.transaction(storeName, 'readonly').objectStore(storeName);
    const values = await Promise.all(ids.map((id) => idbRequest(store.get(id))));
    return ids.map((id, index) => {
      const bytes = toUint8ArrayView(values[index]);
      return { id, title: bytes ? resolvedMatcher.matchBytes(bytes) : null };
    });
  }

  async function staleThreadTitles(ids) {
    if (!ids.length) return [];
    const matcher = getCandidateTitleMatcher();
    if (!matcher.titles.length) {
      return ids.map((id) => ({ id, title: null }));
    }
    return withThreadCache(
      THREAD_CACHE_DB,
      (db) => readStaleThreadTitles(db, ids, matcher.titles, { prepared: true, matcher }),
    );
  }

  const STALE_PURGE_PREVIEW_LIMIT = 12;

  async function purgeStaleThreads() {
    const server = threadListFromPages(threadPages);
    if (!server || !staleThreadIds.length || chatActionDepth > 0) return;
    const ids = [...staleThreadIds];
    const previewIds = ids.slice(0, STALE_PURGE_PREVIEW_LIMIT);
    const resolved = await staleThreadTitles(previewIds).catch(() => previewIds.map((id) => ({ id, title: null })));
    const items = resolved.map(({ id, title }) => title ?? t('stale.titleNotFound', { shortId: id.slice(-8) }));
    const moreCount = Math.max(0, ids.length - previewIds.length);

    const existingBackup = inspectStaleThreadBackup(window.localStorage);
    const choice = await showConfirmDialog({
      title: t('stale.purgeDialogTitle'),
      description: buildStalePurgeDescription(ids.length, existingBackup),
      items,
      itemsMoreCount: moreCount,
      actions: [
        { id: 'cancel', label: t('dialog.cancel'), title: t('stale.purgeCancelTooltip'), isCancel: true },
        { id: 'clean', label: t('stale.purgeConfirm'), title: t('stale.purgeConfirmTooltip'), variant: 'danger' },
      ],
    });
    if (choice !== 'clean') return;

    try {
      await removeStaleThreadsFromCache(ids);
    } catch (error) {
      console.error('[Zapia Manager] Failed to clean stale Zapia cache:', error);
      toast(
        isQuotaExceededError(error)
          ? t('stale.purgeQuotaError')
          : t('error.cacheCleanFailed'),
        'error',
      );
      return;
    }
    window.location.reload();
  }

  function titleIndex() {
    if (titleIndexCache && titleIndexCache.version === threadsVersion) return titleIndexCache;
    const exact = new Map();
    const bare = new Map();
    const byId = new Map();
    const add = (map, key, id) => {
      const ids = map.get(key);
      if (!ids) map.set(key, [id]);
      else if (!ids.includes(id)) ids.push(id);
    };
    for (const page of threadPages.values()) {
      for (const thread of page.threads) {
        add(exact, matchKey(thread.label), thread.id);
        add(bare, matchKey(stripManagedPrefix(thread.label)), thread.id);
        const existing = byId.get(thread.id);
        if (!existing || (!existing.label && thread.label)) {
          byId.set(thread.id, thread);
        }
      }
    }
    titleIndexCache = { exact, bare, byId, version: threadsVersion };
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

  const COPY_CONTEXT_CONCURRENCY = 4;

  async function fetchThreadMessages(threadId, options = {}) {
    const signal = options && typeof options.aborted === 'boolean' ? options : (options?.signal ?? null);
    const onPage = options && typeof options.onPage === 'function' ? options.onPage : null;
    const pages = [];
    const seen = new Set();
    let before = null;
    const activeSignal = signal ?? lifetime.signal;
    const fetchFn = rawFetch ?? window.fetch;
    if (typeof fetchFn !== 'function') {
      throw createCodedError(
        'MESSAGES_NETWORK_ERROR',
        'Fetch is unavailable for a selected chat.',
        { threadId },
      );
    }

    for (;;) {
      if (activeSignal.aborted) {
        throw activeSignal.reason ?? createAbortError('Copy canceled.');
      }
      onPage?.(pages.length + 1);
      const url = threadMessagesUrl(threadId, apiSession, { limit: '100', before });

      const response = await fetchFn.call(window, url, { signal: activeSignal });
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
        await writeClipboardText(text, { container: dialog });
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

  function isBatchFatalCopyError(error) {
    return error?.code === 'SESSION_EXPIRED' || error?.name === 'AbortError';
  }

  function buildCopyContextSummary({
    copied = true,
    sectionCount = 0,
    messageCount = 0,
    failed = [],
    missing = [],
    locale = 'pt-BR',
  } = {}) {
    const names = failed.slice(0, 3).map((item) => `"${item.title}"`).join(', ');
    const more = failed.length > 3 ? t('batch.moreFailed', { count: failed.length - 3 }, locale) : '';
    const reason = failed[0]?.message ?? '';
    const skipped = missing.length ? t('copy.skippedSuffix', { missing: missing.join(', ') }, locale) : '';

    if (!sectionCount && failed.length) {
      return {
        kind: 'error',
        text: `${t('copy.allFailed', { names, more, reason }, locale)}${skipped}`,
      };
    }

    const doneKey = copied
      ? (sectionCount === 1 ? 'copy.doneCopiedOne' : 'copy.doneCopiedMany')
      : (sectionCount === 1 ? 'copy.donePreparedOne' : 'copy.donePreparedMany');
    const failedSuffix = failed.length
      ? t('copy.failedSuffix', { names, more, reason }, locale)
      : '';

    return {
      kind: (missing.length || failed.length) ? 'warning' : 'info',
      text: `${t(doneKey, { count: sectionCount, messages: messageCount }, locale)}${skipped}${failedSuffix}`,
    };
  }

  function buildCopyDiagnosticReport({
    selectedCount = 0,
    copiedCount = 0,
    messageCount = 0,
    failed = [],
    missing = [],
    timestamp = new Date().toISOString(),
  } = {}) {
    return {
      timestamp,
      counts: {
        selected: selectedCount,
        copied: copiedCount,
        failed: failed.length,
        missing: missing.length,
        messages: messageCount,
      },
      failed: failed.map((item) => ({
        title: item.title,
        threadId: item.threadId,
        code: item.code ?? null,
        reason: item.message,
      })),
      missing: [...missing],
    };
  }

  async function copySelectedChatsContext(explicitChats = null) {
    const chats = Array.isArray(explicitChats) ? explicitChats : selectedChats(knownChats, selectedChatIds);
    if (copyProgress || copyState || chatScanRunning || chatActionDepth > 0 || !chats.length) return;
    if (!apiSession) {
      throw createCodedError(
        'API_SESSION_MISSING',
        'Zapia has not made a request yet. Open any chat and try again.',
      );
    }

    const jobs = [];
    const missing = [];
    const failed = [];
    const missingChatIndices = new Set();
    const failedChatIndices = new Set();
    const completedChatIndices = new Set();
    const locale = activeLocale();
    const remainingThreadsByChat = new Array(chats.length).fill(0);
    let completedChats = 0;

    for (const [chatIndex, chat] of chats.entries()) {
      const threadIds = chat.threadId ? [chat.threadId] : threadIdsForTitle(chat.title);
      if (!threadIds.length) {
        missing.push(chat.title);
        missingChatIndices.add(chatIndex);
        completedChats += 1;
        continue;
      }
      remainingThreadsByChat[chatIndex] = threadIds.length;
      for (const threadId of threadIds) {
        jobs.push({
          outputIndex: jobs.length,
          chatIndex,
          chat,
          title: chat.title,
          threadId,
        });
      }
    }

    const sections = [];
    let messageCount = 0;
    let aborted = false;

    if (jobs.length) {
      const includeActivity = preferences.copy.includeActivity;
      const results = new Array(jobs.length);
      const { controller: batchController, cleanup } = createLinkedAbortController();
      copyAbortController = batchController;

      let nextJobIndex = 0;
      let firstError = null;

      function markJobFinished(chatIndex, succeeded = true) {
        if (!succeeded) failedChatIndices.add(chatIndex);
        remainingThreadsByChat[chatIndex] -= 1;
        if (remainingThreadsByChat[chatIndex] === 0) {
          if (!failedChatIndices.has(chatIndex)) {
            completedChatIndices.add(chatIndex);
          }
          completedChats += 1;
          copyProgress = `${completedChats}/${chats.length}`;
          copyState = {
            chatIndex: Math.min(chats.length, completedChats),
            totalChats: chats.length,
            page: copyState?.page ?? 1,
          };
          updateCopyProgress();
        }
      }

      async function worker() {
        while (!batchController.signal.aborted) {
          const jobIndex = nextJobIndex;
          if (jobIndex >= jobs.length) return;
          nextJobIndex += 1;
          const job = jobs[jobIndex];
          try {
            const messages = await fetchThreadMessages(job.threadId, {
              signal: batchController.signal,
              onPage: (page) => {
                copyState = {
                  chatIndex: Math.min(chats.length, completedChats + 1),
                  totalChats: chats.length,
                  page,
                };
                updateCopyProgress();
              },
            });
            if (batchController.signal.aborted) return;
            results[job.outputIndex] = formatChatContext(job.title, messages, includeActivity, locale);
            markJobFinished(job.chatIndex, true);
          } catch (error) {
            if (isBatchFatalCopyError(error)) {
              if (error?.name === 'AbortError' && batchController.signal.aborted && !firstError) {
                return;
              }
              if (!firstError) firstError = error;
              if (!batchController.signal.aborted) batchController.abort(error);
              return;
            }
            if (batchController.signal.aborted) return;
            console.error('[Zapia Manager] Failed to copy chat context:', {
              chatId: job.chat?.id ?? null,
              title: job.title,
              threadId: job.threadId,
              code: error?.code ?? null,
              message: error?.message ?? String(error),
              details: error?.details ?? null,
              error,
            });
            failed.push({
              outputIndex: job.outputIndex,
              chatIndex: job.chatIndex,
              chat: job.chat,
              title: job.title,
              threadId: job.threadId,
              code: error?.code ?? null,
              message: formatUserError(error, locale),
            });
            markJobFinished(job.chatIndex, false);
          }
        }
      }

      try {
        copyProgress = `${completedChats}/${chats.length}`;
        copyState = { chatIndex: Math.min(chats.length, completedChats + 1), totalChats: chats.length, page: 1 };
        renderManagerPanel();
        const workerCount = Math.min(COPY_CONTEXT_CONCURRENCY, jobs.length);
        await Promise.all(Array.from({ length: workerCount }, () => worker()));
        if (firstError) throw firstError;
        if (batchController.signal.aborted) {
          if (lifetime.signal.aborted) {
            throw batchController.signal.reason ?? createAbortError('Copy canceled.');
          }
          aborted = true;
        }
      } finally {
        cleanup();
        copyAbortController = null;
        copyState = null;
        copyProgress = '';
        if (!lifetime.signal.aborted) {
          renderManagerPanel();
        }
      }

      for (const context of results) {
        if (!context) continue;
        sections.push(context.text);
        messageCount += context.count;
      }

      if (aborted) {
        if (lifetime.signal.aborted) return;
        const doneCount = completedChatIndices.size;
        const remainingCount = Math.max(0, chats.length - doneCount - failedChatIndices.size - missingChatIndices.size);
        const resumeChats = chats.filter(
          (_, idx) => !completedChatIndices.has(idx) && !missingChatIndices.has(idx),
        );
        const restartTargets = resumeChats.length ? resumeChats : chats;
        const cancelText = remainingCount === 1
          ? t('copy.canceledOne', { done: doneCount, total: chats.length }, locale)
          : t('copy.canceledMany', { done: doneCount, total: chats.length, remaining: remainingCount }, locale);
        const actions = [];
        if (sections.length) {
          const partialText = sections.join('\n\n---\n\n');
          const partialSectionCount = sections.length;
          const partialMessageCount = messageCount;
          actions.push({
            label: t('copy.copyPartial', {}, locale),
            title: t('copy.copyPartialTooltip', {}, locale),
            onClick: async () => {
              let copiedPartial = true;
              try {
                await navigator.clipboard.writeText(partialText);
              } catch {
                copiedPartial = false;
                showContextDialog(partialText);
              }
              const summary = buildCopyContextSummary({
                copied: copiedPartial,
                sectionCount: partialSectionCount,
                messageCount: partialMessageCount,
                failed: [],
                missing: [],
                locale,
              });
              toast(summary.text, summary.kind);
            },
          });
          if (resumeChats.length) {
            actions.push({
              label: t('copy.resumeButton', {}, locale),
              title: t('copy.resumeTooltip', {}, locale),
              tone: 'info',
              dismissOnClick: true,
              onClick: () => {
                for (const openContextDialog of document.querySelectorAll('dialog[open].zapia-manager-context-dialog')) {
                  openContextDialog.close();
                }
                return copySelectedChatsContext(resumeChats).catch((err) => reportActionError(err, 'Copy context failed'));
              },
            });
          }
        } else {
          actions.push({
            label: t('toast.retry', {}, locale),
            title: t('copy.retryTooltip', {}, locale),
            tone: 'warning',
            dismissOnClick: true,
            onClick: () => {
              for (const openContextDialog of document.querySelectorAll('dialog[open].zapia-manager-context-dialog')) {
                openContextDialog.close();
              }
              return copySelectedChatsContext(restartTargets).catch((err) => reportActionError(err, 'Copy context failed'));
            },
          });
        }
        toast(cancelText, 'warning', { actions });
        return;
      }
    }

    failed.sort((a, b) => a.outputIndex - b.outputIndex);

    const failedChats = [];
    const seenFailedChatIndices = new Set();
    for (const item of failed) {
      if (seenFailedChatIndices.has(item.chatIndex)) continue;
      seenFailedChatIndices.add(item.chatIndex);
      failedChats.push(item.chat);
    }

    const toastOptions = failed.length
      ? {
        actions: [
          {
            label: t('copy.retryFailed', {}, locale),
            title: t('copy.retryFailedTooltip', {}, locale),
            tone: 'warning',
            dismissOnClick: true,
            onClick: () => {
              for (const openContextDialog of document.querySelectorAll('dialog[open].zapia-manager-context-dialog')) {
                openContextDialog.close();
              }
              return copySelectedChatsContext(failedChats);
            },
          },
          {
            label: t('copy.copyDiagnostic', {}, locale),
            title: t('copy.copyDiagnosticTooltip', {}, locale),
            onClick: async () => {
              const report = buildCopyDiagnosticReport({
                selectedCount: chats.length,
                copiedCount: sections.length,
                messageCount,
                failed,
                missing,
              });
              const openDialogs = [...document.querySelectorAll('dialog[open].zapia-manager-settings')];
              const openDialog = openDialogs[openDialogs.length - 1] ?? null;
              try {
                await writeClipboardText(JSON.stringify(report, null, 2), { container: openDialog });
                toast(t('copy.diagnosticCopied', {}, locale), 'info');
              } catch {
                toast(t('copy.diagnosticCopyFailed', {}, locale), 'error');
              }
            },
          },
        ],
      }
      : {};

    if (!sections.length) {
      if (!failed.length) {
        throw createCodedError(
          'SELECTED_CHATS_NOT_FOUND',
          Array.isArray(explicitChats) && explicitChats.length === 1
            ? 'This chat was not found in the Zapia chat list.'
            : 'None of the selected chats were found in the Zapia chat list.',
        );
      }
      const summary = buildCopyContextSummary({
        copied: false,
        sectionCount: 0,
        messageCount: 0,
        failed,
        missing,
        locale,
      });
      toast(summary.text, summary.kind, toastOptions);
      return;
    }

    const text = sections.join('\n\n---\n\n');
    let copied = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      copied = false;
      showContextDialog(text);
    }
    const summary = buildCopyContextSummary({
      copied,
      sectionCount: sections.length,
      messageCount,
      failed,
      missing,
      locale,
    });
    toast(summary.text, summary.kind, toastOptions);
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
      lastSyncLoopKey = null;
      reconcileCatalogue();
      syncLoop();
    }, { signal: lifetime.signal });
  }

  function boot() {
    if (!location.pathname.startsWith('/chat')) return;
    console.info('[Zapia Manager] started', { version: SCRIPT_VERSION, path: location.pathname });

    enableFlutterSemantics();
    releaseFlutterTapOverlay();
    installStyles();
    installLayoutGeometryInvalidation();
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
    const pendingRepliesPoller = createVisibilityPoller(
      (context) => refreshPendingReplies({
        forceFullScan: context?.reason === 'start' || context?.reason === 'visibilitychange',
      }),
      PENDING_POLL_INTERVAL_MS,
      {
        doc: document,
        signal: lifetime.signal,
        setIntervalFn: every,
        clearIntervalFn: (id) => {
          window.clearInterval(id);
          ownedIntervals.delete(id);
        },
      },
    );
    pendingRepliesPoller.start();
    every(() => {
      if (!document.hidden) reconcileCatalogue();
    }, 1000);
    if (knownChats.length) renderManagerPanel();
    installSidebarWheelGuard();
    installVisibilitySync();
    syncLoop();
  }

  function readSyncLoopKey(focusedTextEntry) {
    return [
      semanticsRevision,
      location.href,
      `${window.innerWidth}x${window.innerHeight}`,
      focusedTextEntry ? '1' : '0',
      isRadarOverlayOpen() ? '1' : '0',
      chatScanRunning ? '1' : '0',
      chatActionDepth,
      baseCatalogueCacheKey(),
      catalogueSearchQuery,
      activeCatalogueId ?? '',
      selectedChatIds.size === 0 ? '' : [...selectedChatIds].join('\0'),
      isPanelShellConnected() ? '1' : '0',
      apiSession ? '1' : '0',
      chatScanStarted ? '1' : '0',
      sidebarHomePending ? '1' : '0',
      staleThreadIds.length,
      batchProgress,
      copyProgress,
      copyState ? '1' : '0',
      activeRowAction?.chatId ?? '',
      titleSuggestionVersion,
    ].join('\x1f');
  }

  function syncLoop() {
    cancelSyncLoopTimer();
    if (lifetime.signal.aborted || document.hidden) return;

    // Phase 1: DOM reads only (no style/class/DOM mutations)
    const openThreadReadChanged = syncOpenThreadRead({ deferRender: true });
    const focusedTextEntry = hasFocusedTextEntry();
    const syncKey = readSyncLoopKey(focusedTextEntry);
    if (!openThreadReadChanged && syncKey === lastSyncLoopKey) {
      if (Date.now() - lastBrowserTabTitleSyncAt >= BROWSER_TAB_TITLE_THROTTLE_MS) {
        applyBrowserTabTitle(lastSyncActiveTabTitle);
      }
      if (!lifetime.signal.aborted && !document.hidden) {
        syncLoopTimer = later(syncLoop, 500);
      }
      return;
    }

    const allSemantics = [...document.querySelectorAll('flt-semantics')];
    const buttonNodes = allSemantics.filter((node) => node.getAttribute('role') === 'button');
    refreshRadarOverlayState(buttonNodes);
    const radarOpen = isRadarOverlayOpen();
    const nav = findNavigationContainer(allSemantics);
    const navButtons = nav ? [...nav.querySelectorAll('flt-semantics[role="button"]')] : null;
    const viewport = getChatViewport(allSemantics, navButtons);
    const navAtHome = nativeNavigationAtHome(viewport, navButtons);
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
      navButtons,
    });

    // Phase 2: DOM writes only (no geometry reads)
    lastSyncActiveTabTitle = activeTabTitle;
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

    lastSyncLoopKey = syncKey;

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
