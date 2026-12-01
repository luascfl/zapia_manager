# Graph Report - zapia_manager  (2026-12-01)

## Corpus Check
- 4 files · ~30,239 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 252 nodes · 601 edges · 20 communities detected
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 1 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- [[_COMMUNITY_Community 0|Community 0]]
- [[_COMMUNITY_Community 1|Community 1]]
- [[_COMMUNITY_Community 2|Community 2]]
- [[_COMMUNITY_Community 3|Community 3]]
- [[_COMMUNITY_Community 4|Community 4]]
- [[_COMMUNITY_Community 5|Community 5]]
- [[_COMMUNITY_Community 6|Community 6]]
- [[_COMMUNITY_Community 7|Community 7]]
- [[_COMMUNITY_Community 8|Community 8]]
- [[_COMMUNITY_Community 9|Community 9]]
- [[_COMMUNITY_Community 10|Community 10]]
- [[_COMMUNITY_Community 11|Community 11]]
- [[_COMMUNITY_Community 12|Community 12]]
- [[_COMMUNITY_Community 13|Community 13]]
- [[_COMMUNITY_Community 14|Community 14]]
- [[_COMMUNITY_Community 15|Community 15]]
- [[_COMMUNITY_Community 16|Community 16]]
- [[_COMMUNITY_Community 17|Community 17]]
- [[_COMMUNITY_Community 18|Community 18]]
- [[_COMMUNITY_Community 19|Community 19]]

## God Nodes (most connected - your core abstractions)
1. `renderManagerPanel()` - 24 edges
2. `boot()` - 18 edges
3. `mountControls()` - 17 edges
4. `normalizeSpace()` - 16 edges
5. `getChatViewport()` - 14 edges
6. `syncNativeSidebarLayout()` - 13 edges
7. `runtimeDiagnostics()` - 12 edges
8. `syncChatIdButton()` - 12 edges
9. `scanAllChats()` - 11 edges
10. `deleteChat()` - 10 edges

## Surprising Connections (you probably didn't know these)
- `ids()` --calls--> `catalogueView()`  [INFERRED]
  test/zapia-manager.test.mjs → zapia-manager.user.js

## Communities

### Community 0 - "Community 0"
Cohesion: 0.08
Nodes (14): fetchRecentAssistantTexts(), formatMessage(), formatMessageTimestamp(), frame(), isChatBodyPoint(), latestTitleSuggestion(), radarCard(), radarKeyboardAction() (+6 more)

### Community 1 - "Community 1"
Cohesion: 0.1
Nodes (28): button(), clearCatalogueSearch(), closeRowMenu(), configurePreferences(), copySelectedChatsContext(), excludeHiddenChats(), fetchThreadMessages(), filteredChats() (+20 more)

### Community 2 - "Community 2"
Cohesion: 0.12
Nodes (27): activateNativeChat(), applyPrefix(), applyRename(), assertChatTitle(), assertRuntimeActive(), chatIdentity(), chatTitle(), deleteChat() (+19 more)

### Community 3 - "Community 3"
Cohesion: 0.12
Nodes (27): diagnosticRect(), fallbackSidebarViewport(), getChatViewport(), hasFocusedTextEntry(), isEditableTarget(), isRadarOverlayOpen(), latestChatIdMention(), nativeNavigationAtHome() (+19 more)

### Community 4 - "Community 4"
Cohesion: 0.13
Nodes (21): applyPrefixToSelectedChats(), buildSupportDiagnosticPayload(), enableFlutterSemantics(), hideChat(), isUnavailableChatError(), later(), openCatalogueChat(), promptUnavailableChatRecovery() (+13 more)

### Community 5 - "Community 5"
Cohesion: 0.15
Nodes (17): browserTabTitle(), canActivateDeleteCandidate(), cleanChatTitle(), currentChatHeaderTitle(), filterChatsByQuery(), getActiveChatTitleForBrowserTab(), isFlutterChatRow(), isHoverActionLabel() (+9 more)

### Community 6 - "Community 6"
Cohesion: 0.18
Nodes (16): captureNativeSections(), collectSidebarChats(), discoverChatRows(), fetchThreadChain(), hasChatHoverAction(), mergeChatList(), mountControls(), pruneSelection() (+8 more)

### Community 7 - "Community 7"
Cohesion: 0.17
Nodes (16): bytesToBase64(), findStaleThreadIds(), idbRequest(), isOnServer(), openThreadCache(), purgeStaleThreads(), readPendingThreadIds(), readThreadCacheKeys() (+8 more)

### Community 8 - "Community 8"
Cohesion: 0.15
Nodes (14): boot(), detectRadarOverlay(), every(), installBrowserTabTitleSync(), installChatInfoTitleCopy(), installKeyboardShortcuts(), installMessageClickGuard(), installRadarKeyboardNavigation() (+6 more)

### Community 9 - "Community 9"
Cohesion: 0.23
Nodes (12): chatIdFromTitle(), configuredPrefixes(), isReplyPendingForTitle(), matchKey(), reconcileChatList(), stripManagedPrefix(), threadIdsForTitle(), titleIndex() (+4 more)

### Community 10 - "Community 10"
Cohesion: 0.2
Nodes (5): ids(), catalogueView(), chatMatchesFilter(), filterChats(), normalizeEmoji()

### Community 11 - "Community 11"
Cohesion: 0.6
Nodes (5): chatInfoSemanticTitleNode(), chatInfoTitleNode(), isChatInfoPath(), isChatInfoTitleEvent(), pointInRect()

### Community 12 - "Community 12"
Cohesion: 0.67
Nodes (4): captureApiSession(), installThreadListObserver(), requestUrl(), threadsPageRequest()

### Community 13 - "Community 13"
Cohesion: 0.5
Nodes (4): deleteSelectedChats(), nativeDeleteConfirmAction(), nativeDeleteDialog(), nativeDeleteDialogOpen()

### Community 14 - "Community 14"
Cohesion: 0.5
Nodes (4): mergeUnreadCounts(), recordThreadsPage(), scheduleStaleCheck(), syncOpenThreadRead()

### Community 15 - "Community 15"
Cohesion: 0.83
Nodes (3): evaluate(), send(), waitForState()

### Community 16 - "Community 16"
Cohesion: 0.67
Nodes (3): releaseFlutterTapOverlay(), semanticSidebarNavigationVisible(), shouldReleaseFlutterTapOverlay()

### Community 17 - "Community 17"
Cohesion: 0.67
Nodes (3): isShortcut(), parseShortcut(), shortcutValidationError()

### Community 18 - "Community 18"
Cohesion: 1.0
Nodes (2): inspect(), send()

### Community 19 - "Community 19"
Cohesion: 1.0
Nodes (2): isVisible(), nativeRenameInput()

## Knowledge Gaps
- **Thin community `Community 18`** (3 nodes): `smoke-zapia.mjs`, `inspect()`, `send()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 19`** (2 nodes): `isVisible()`, `nativeRenameInput()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `catalogueView()` connect `Community 10` to `Community 0`, `Community 1`?**
  _High betweenness centrality (0.046) - this node is a cross-community bridge._
- **Why does `renderManagerPanel()` connect `Community 1` to `Community 0`, `Community 3`, `Community 4`, `Community 6`, `Community 7`, `Community 8`, `Community 14`?**
  _High betweenness centrality (0.004) - this node is a cross-community bridge._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.08 - nodes in this community are weakly interconnected._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.1 - nodes in this community are weakly interconnected._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.12 - nodes in this community are weakly interconnected._
- **Should `Community 3` be split into smaller, more focused modules?**
  _Cohesion score 0.12 - nodes in this community are weakly interconnected._
- **Should `Community 4` be split into smaller, more focused modules?**
  _Cohesion score 0.13 - nodes in this community are weakly interconnected._