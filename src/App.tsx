import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  LogOut,
  MessageSquare,
  Plug,
  Plus,
  Search,
  Shield,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { auth, ensureUserProfileAndRole, googleProvider } from './firebase';
import {
  createChatThread,
  deleteChatThread,
  saveMessageToFirestore,
  subscribeAllChats,
  subscribeAllUsers,
  subscribeChatMessages,
  subscribeUserChats,
} from './services/firestoreService';
import type {
  ChatMessage,
  ChatThread,
  FileAttachment,
  GeneratedMediaItem,
  McpConnector,
  ReasoningMode,
  UserProfile,
} from './types/app';
import {
  DEFAULT_MODEL_ID,
  createPreviewSeedData,
  deriveChatTitle,
  derivePreview,
  detectMediaGenerationIntent,
  filterThreadsByQuery,
  formatRelativeTime,
  formatStoredMessageWithAttachments,
  generateSafeId,
} from './utils/chatLogic';
import { DEFAULT_MCP_CONNECTORS, MCP_STORAGE_KEY } from './utils/mcpLogic';
import { ChatWorkspace } from './components/ChatWorkspace';
import { ConnectorsView } from './components/ConnectorsView';
import { DeveloperConsole } from './components/DeveloperConsole';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NutralLogo } from './components/NutralLogo';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SignInView } from './components/SignInView';

type ActiveSection = 'chat' | 'connectors' | 'developer';

function loadSavedMcpConnectors(): McpConnector[] {
  try {
    const raw = window.localStorage.getItem(MCP_STORAGE_KEY);
    if (!raw) return DEFAULT_MCP_CONNECTORS;
    const parsed = JSON.parse(raw) as McpConnector[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_MCP_CONNECTORS;
  } catch {
    return DEFAULT_MCP_CONNECTORS;
  }
}

function MainApp() {
  const urlParams = useMemo(() => {
    if (typeof window === 'undefined') return new URLSearchParams();
    return new URLSearchParams(window.location.search);
  }, []);

  const isPreviewMode = urlParams.get('autostart') === '1';
  const previewRole = urlParams.get('role') === 'user' ? 'user' : 'developer';
  const requestedView = urlParams.get('view');
  const initialView: ActiveSection =
    isPreviewMode && requestedView === 'developer' && previewRole === 'developer'
      ? 'developer'
      : isPreviewMode && requestedView === 'connectors'
        ? 'connectors'
        : 'chat';

  const [authReady, setAuthReady] = useState(isPreviewMode);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<ActiveSection>(initialView);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [reasoningMode, setReasoningMode] = useState<ReasoningMode>('balanced');
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  // MCP Connectors state persisted locally per browser
  const [mcpConnectors, setMcpConnectors] = useState<McpConnector[]>(() => loadSavedMcpConnectors());

  // Developer console state
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allThreads, setAllThreads] = useState<ChatThread[]>([]);
  const [devSelectedThreadId, setDevSelectedThreadId] = useState<string | null>(null);
  const [devMessages, setDevMessages] = useState<ChatMessage[]>([]);
  const [isLoadingDevMessages, setIsLoadingDevMessages] = useState(false);

  // Preview-only local message store
  const [previewMessagesMap, setPreviewMessagesMap] = useState<Record<string, ChatMessage[]>>({});

  // Media assets cache (kept out of Firestore 32KB docs while showing rich playable cards in session)
  const [mediaByMessageId, setMediaByMessageId] = useState<Record<string, GeneratedMediaItem>>({});
  const [mediaGenerationStatus, setMediaGenerationStatus] = useState<{
    kind: 'image' | 'video';
    prompt: string;
    isGenerating: boolean;
    error?: string | null;
  } | null>(null);

  // Streaming state
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);

  const handleUpdateMcpConnectors = (next: McpConnector[]) => {
    setMcpConnectors(next);
    try {
      window.localStorage.setItem(MCP_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  // Initialize deterministic preview state if ?autostart=1
  useEffect(() => {
    if (!isPreviewMode) return;
    const seed = createPreviewSeedData(previewRole);
    setCurrentUser(seed.currentUser);
    const userOwnedThreads = seed.threads.filter((t) => t.userId === seed.currentUser.uid);
    setThreads(userOwnedThreads);
    const startEmpty = urlParams.get('new') === '1';
    setActiveThreadId(startEmpty ? null : (userOwnedThreads[0]?.id ?? null));
    setAllUsers(seed.users);
    setAllThreads(seed.threads);
    setDevSelectedThreadId(seed.threads[0]?.id ?? null);
    setPreviewMessagesMap(seed.messagesByChat);
    setAuthReady(true);
  }, [isPreviewMode, previewRole, urlParams]);

  // Real Firebase Auth listener
  useEffect(() => {
    if (isPreviewMode) return;
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setCurrentUser(null);
        setThreads([]);
        setMessages([]);
        setAllUsers([]);
        setAllThreads([]);
        setActiveThreadId(null);
        setActiveSection('chat');
        setAuthReady(true);
        return;
      }

      try {
        const profile = await ensureUserProfileAndRole(firebaseUser);
        setCurrentUser(profile);
        setAuthError(null);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Failed to load user profile.');
      } finally {
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, [isPreviewMode]);

  // Subscribe to current user's chats
  useEffect(() => {
    if (isPreviewMode || !authReady || !currentUser?.uid) return;
    const unsubscribe = subscribeUserChats(
      currentUser.uid,
      (items) => {
        setThreads(items);
        setActiveThreadId((prev) => {
          if (prev && items.some((t) => t.id === prev)) return prev;
          return items[0]?.id ?? null;
        });
      },
      (err) => {
        setChatError(err instanceof Error ? err.message : 'Unable to sync conversations.');
      },
    );
    return unsubscribe;
  }, [isPreviewMode, authReady, currentUser?.uid]);

  // Subscribe to messages for active thread
  useEffect(() => {
    if (isPreviewMode) {
      setMessages(activeThreadId ? previewMessagesMap[activeThreadId] ?? [] : []);
      setIsLoadingMessages(false);
      return;
    }
    if (!authReady || !currentUser?.uid || !activeThreadId) {
      setMessages([]);
      setIsLoadingMessages(false);
      return;
    }
    setIsLoadingMessages(true);
    const unsubscribe = subscribeChatMessages(
      activeThreadId,
      (items) => {
        setMessages(items);
        setIsLoadingMessages(false);
      },
      (err) => {
        setIsLoadingMessages(false);
        setChatError(err instanceof Error ? err.message : 'Failed to load messages.');
      },
    );
    return unsubscribe;
  }, [isPreviewMode, previewMessagesMap, authReady, currentUser?.uid, activeThreadId]);

  // Developer Console subscriptions
  useEffect(() => {
    if (isPreviewMode || !authReady || currentUser?.role !== 'developer') return;
    const unsubUsers = subscribeAllUsers(
      (usersList) => setAllUsers(usersList),
      (err) => setChatError(err instanceof Error ? err.message : 'Failed to load users list.'),
    );
    const unsubChats = subscribeAllChats(
      (chatsList) => {
        setAllThreads(chatsList);
        setDevSelectedThreadId((prev) => {
          if (prev && chatsList.some((c) => c.id === prev)) return prev;
          return chatsList[0]?.id ?? null;
        });
      },
      (err) => setChatError(err instanceof Error ? err.message : 'Failed to load all conversations.'),
    );
    return () => {
      unsubUsers();
      unsubChats();
    };
  }, [isPreviewMode, authReady, currentUser?.role]);

  // Developer selected thread messages
  useEffect(() => {
    if (isPreviewMode) {
      setDevMessages(devSelectedThreadId ? previewMessagesMap[devSelectedThreadId] ?? [] : []);
      setIsLoadingDevMessages(false);
      return;
    }
    if (!authReady || currentUser?.role !== 'developer' || !devSelectedThreadId) {
      setDevMessages([]);
      setIsLoadingDevMessages(false);
      return;
    }
    setIsLoadingDevMessages(true);
    const unsubscribe = subscribeChatMessages(
      devSelectedThreadId,
      (items) => {
        setDevMessages(items);
        setIsLoadingDevMessages(false);
      },
      () => {
        setIsLoadingDevMessages(false);
      },
    );
    return unsubscribe;
  }, [isPreviewMode, previewMessagesMap, authReady, currentUser?.role, devSelectedThreadId]);

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (msg.includes('popup-closed-by-user')) {
        setAuthError('Sign-in popup was closed before completing.');
      } else {
        setAuthError(msg);
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    if (isPreviewMode) {
      window.location.href = '/';
      return;
    }
    await signOut(auth);
  };

  const handleNewChat = () => {
    setActiveThreadId(null);
    setMessages([]);
    setActiveSection('chat');
    setMobileMenuOpen(false);
    setChatError(null);
    setMediaGenerationStatus(null);
  };

  const handleDeleteThread = async (threadId: string) => {
    if (isPreviewMode) {
      setThreads((prev) => prev.filter((t) => t.id !== threadId));
      setAllThreads((prev) => prev.filter((t) => t.id !== threadId));
      if (activeThreadId === threadId) setActiveThreadId(null);
      if (devSelectedThreadId === threadId) setDevSelectedThreadId(null);
      return;
    }
    try {
      await deleteChatThread(threadId);
      if (activeThreadId === threadId) {
        setActiveThreadId(null);
        setMessages([]);
      }
      if (devSelectedThreadId === threadId) {
        setDevSelectedThreadId(null);
      }
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to delete conversation.');
    }
  };

  const handleClearAllThreads = async () => {
    setConfirmClearAll(false);
    if (threads.length === 0) return;
    if (isPreviewMode && currentUser) {
      setThreads([]);
      setAllThreads((prev) => prev.filter((t) => t.userId !== currentUser.uid));
      setActiveThreadId(null);
      setMessages([]);
      return;
    }
    try {
      const idsToDelete = threads.map((t) => t.id);
      for (const id of idsToDelete) {
        await deleteChatThread(id);
      }
      setActiveThreadId(null);
      setMessages([]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to clear conversations.');
    }
  };

  const handleSendMessage = async (content: string, attachments: FileAttachment[]) => {
    if (!currentUser) return;
    setChatError(null);
    setMediaGenerationStatus(null);

    const mediaIntent = detectMediaGenerationIntent(content);

    const storedUserText = formatStoredMessageWithAttachments(content, attachments);
    let targetChatId = activeThreadId;
    const isFirstTurn = !targetChatId || messages.length === 0;
    const derivedTitle = deriveChatTitle(content || attachments[0]?.name || 'New Conversation');

    const controller = new AbortController();
    streamAbortRef.current = controller;

    try {
      if (!targetChatId) {
        if (isPreviewMode) {
          const newThread: ChatThread = {
            id: generateSafeId('chat'),
            userId: currentUser.uid,
            userEmail: currentUser.email,
            userName: currentUser.displayName,
            title: derivedTitle,
            modelId: DEFAULT_MODEL_ID,
            reasoningMode,
            messageCount: 0,
            lastMessagePreview: '',
            createdAt: Date.now(),
            updatedAt: Date.now(),
          };
          targetChatId = newThread.id;
          setThreads((prev) => [newThread, ...prev]);
          setAllThreads((prev) => [newThread, ...prev]);
          setActiveThreadId(newThread.id);
        } else {
          const created = await createChatThread(
            currentUser,
            derivedTitle,
            DEFAULT_MODEL_ID,
            reasoningMode,
          );
          targetChatId = created.id;
          setActiveThreadId(created.id);
        }
      }

      const historyPayload = messages.map((m) => ({
        role: m.role,
        content: m.content,
      }));

      if (isPreviewMode) {
        const userMsg: ChatMessage = {
          id: generateSafeId('msg'),
          chatId: targetChatId,
          userId: currentUser.uid,
          role: 'user',
          content: storedUserText,
          modelId: DEFAULT_MODEL_ID,
          reasoningMode,
          createdAt: Date.now(),
        };
        setPreviewMessagesMap((prev) => ({
          ...prev,
          [targetChatId!]: [...(prev[targetChatId!] ?? []), userMsg],
        }));
        const updateUserMeta = (list: ChatThread[]) =>
          list.map((t) =>
            t.id === targetChatId
              ? {
                  ...t,
                  messageCount: t.messageCount + 1,
                  lastMessagePreview: derivePreview(storedUserText),
                  updatedAt: Date.now(),
                }
              : t,
          );
        setThreads(updateUserMeta);
        setAllThreads(updateUserMeta);
      } else {
        await saveMessageToFirestore({
          chatId: targetChatId,
          userId: currentUser.uid,
          role: 'user',
          content: storedUserText,
          modelId: DEFAULT_MODEL_ID,
          reasoningMode,
          nextTitle: isFirstTurn ? derivedTitle : undefined,
        });
      }

      // Automatic Image / Video Generation with animated particle box
      if (mediaIntent) {
        setMediaGenerationStatus({
          kind: mediaIntent,
          prompt: content,
          isGenerating: true,
        });

        const endpoint = mediaIntent === 'video' ? '/api/media/video' : '/api/media/image';
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            prompt: content,
            attachments: attachments.map((a) => ({
              name: a.name,
              mimeType: a.mimeType,
              kind: a.kind,
              dataBase64: a.dataBase64,
            })),
          }),
        });

        const data = (await res.json()) as {
          mimeType?: string;
          dataUrl?: string;
          prompt?: string;
          error?: string;
        };

        if (!res.ok || !data.dataUrl) {
          setMediaGenerationStatus({
            kind: mediaIntent,
            prompt: content,
            isGenerating: false,
            error: data.error || `Unable to generate ${mediaIntent}.`,
          });
          return;
        }

        const mediaAsset: GeneratedMediaItem = {
          kind: mediaIntent,
          dataUrl: data.dataUrl,
          mimeType: data.mimeType || (mediaIntent === 'video' ? 'video/mp4' : 'image/png'),
          prompt: content,
        };
        setMediaGenerationStatus(null);

        const summaryContent =
          mediaIntent === 'video'
            ? `[Generated Video: ${content.slice(0, 140)}]`
            : `[Generated Image: ${content.slice(0, 140)}]`;

        if (isPreviewMode) {
          const msgId = generateSafeId('msg');
          const aiMsg: ChatMessage = {
            id: msgId,
            chatId: targetChatId,
            userId: currentUser.uid,
            role: 'assistant',
            content: summaryContent,
            modelId: DEFAULT_MODEL_ID,
            reasoningMode,
            createdAt: Date.now(),
            generatedMedia: mediaAsset,
          };
          setMediaByMessageId((prev) => ({ ...prev, [msgId]: mediaAsset }));
          setPreviewMessagesMap((prev) => ({
            ...prev,
            [targetChatId!]: [...(prev[targetChatId!] ?? []), aiMsg],
          }));
        } else {
          const savedMsg = await saveMessageToFirestore({
            chatId: targetChatId,
            userId: currentUser.uid,
            role: 'assistant',
            content: summaryContent,
            modelId: DEFAULT_MODEL_ID,
            reasoningMode,
          });
          if (savedMsg?.id) {
            setMediaByMessageId((prev) => ({ ...prev, [savedMsg.id]: mediaAsset }));
          }
        }
        return;
      }

      // Unified Agent Streaming Chat + Auto Multi-File Code Artifacts
      setIsStreaming(true);
      setStreamingText('');

      const activeConnectorsPayload = mcpConnectors
        .filter((c) => c.enabled)
        .map((c) => ({
          name: c.name,
          endpointUrl: c.endpointUrl,
          tools: c.tools,
        }));

      const response = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          message: content,
          history: historyPayload,
          modelId: DEFAULT_MODEL_ID,
          reasoningMode,
          mcpConnectors: activeConnectorsPayload,
          attachments: attachments.map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            kind: a.kind,
            dataBase64: a.dataBase64,
            textContent: a.textContent,
          })),
        }),
      });

      if (!response.ok || !response.body) {
        const errBody = await response.text();
        throw new Error(errBody || `Server responded with ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulated = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const evt of events) {
          const line = evt.trim();
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;
          const payload = JSON.parse(jsonStr) as { text?: string; error?: string; done?: boolean };
          if (payload.error) {
            throw new Error(payload.error);
          }
          if (payload.text) {
            accumulated += payload.text;
            setStreamingText(accumulated);
          }
        }
      }

      if (accumulated.trim()) {
        if (isPreviewMode) {
          const aiMsg: ChatMessage = {
            id: generateSafeId('msg'),
            chatId: targetChatId,
            userId: currentUser.uid,
            role: 'assistant',
            content: accumulated,
            modelId: DEFAULT_MODEL_ID,
            reasoningMode,
            createdAt: Date.now(),
          };
          setPreviewMessagesMap((prev) => ({
            ...prev,
            [targetChatId!]: [...(prev[targetChatId!] ?? []), aiMsg],
          }));
          const updateAiMeta = (list: ChatThread[]) =>
            list.map((t) =>
              t.id === targetChatId
                ? {
                    ...t,
                    messageCount: t.messageCount + 1,
                    lastMessagePreview: derivePreview(accumulated),
                    updatedAt: Date.now(),
                  }
                : t,
            );
          setThreads(updateAiMeta);
          setAllThreads(updateAiMeta);
        } else {
          await saveMessageToFirestore({
            chatId: targetChatId,
            userId: currentUser.uid,
            role: 'assistant',
            content: accumulated,
            modelId: DEFAULT_MODEL_ID,
            reasoningMode,
          });
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        // User aborted stream cleanly
      } else {
        let message = err instanceof Error ? err.message : 'Cloud AI request failed.';
        try {
          const parsed = JSON.parse(message) as { error?: string };
          if (parsed?.error) message = parsed.error;
        } catch {
          // Keep original string
        }
        setChatError(message);
      }
    } finally {
      setIsStreaming(false);
      setStreamingText('');
      streamAbortRef.current = null;
    }
  };

  const handleStopStreaming = () => {
    streamAbortRef.current?.abort();
  };

  const filteredSidebarThreads = useMemo(
    () => filterThreadsByQuery(threads, sidebarSearch),
    [threads, sidebarSearch],
  );

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) ?? null,
    [threads, activeThreadId],
  );

  const enabledConnectorCount = useMemo(
    () => mcpConnectors.filter((c) => c.enabled).length,
    [mcpConnectors],
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center p-6">
        <div className="text-sm font-medium text-zinc-400">Loading Nutral.ai...</div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <SignInView
          onSignIn={handleGoogleSignIn}
          isSigningIn={isSigningIn}
          authError={authError}
        />
        <OfflineIndicator />
      </>
    );
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-zinc-950 border-r border-zinc-800 w-[272px]">
      <div className="h-14 px-4 border-b border-zinc-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <NutralLogo size={22} className="text-zinc-50 shrink-0" />
          <span className="font-display text-base font-bold tracking-tight text-zinc-50 whitespace-nowrap">
            Nutral.ai
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleNewChat}
            aria-label="New conversation"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
            className="md:hidden p-1.5 text-zinc-400 hover:text-zinc-50 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Menu Navigation: AI Chat + Connectors (MCP) for every user, plus Developer ONLY for first Gmail user */}
      <div className="p-3 border-b border-zinc-800 space-y-1">
        <button
          type="button"
          onClick={() => {
            setActiveSection('chat');
            setMobileMenuOpen(false);
          }}
          className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
            activeSection === 'chat'
              ? 'bg-zinc-900 text-zinc-50 border border-zinc-800'
              : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/50 border border-transparent'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5 shrink-0" />
          <span>AI Chat</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveSection('connectors');
            setMobileMenuOpen(false);
          }}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
            activeSection === 'connectors'
              ? 'bg-zinc-900 text-zinc-50 border border-zinc-800'
              : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/50 border border-transparent'
          }`}
        >
          <span className="inline-flex items-center gap-2.5">
            <Plug className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            <span>Connectors · MCP</span>
          </span>
          {enabledConnectorCount > 0 && (
            <span className="text-[11px] font-mono text-blue-400 tabular-nums">
              {enabledConnectorCount}
            </span>
          )}
        </button>

        {currentUser.role === 'developer' && (
          <button
            type="button"
            onClick={() => {
              setActiveSection('developer');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
              activeSection === 'developer'
                ? 'bg-zinc-900 text-zinc-50 border border-zinc-800'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/50 border border-transparent'
            }`}
          >
            <Shield className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            <span>Developer</span>
          </button>
        )}
      </div>

      {/* Search History & Clear All */}
      <div className="px-3 pt-3 pb-2 space-y-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Search conversations"
            value={sidebarSearch}
            onChange={(e) => setSidebarSearch(e.target.value)}
            placeholder="Search chats..."
            className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-zinc-900 border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
          />
        </div>
        {threads.length > 0 && (
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[11px] font-medium text-zinc-500">
              {threads.length} {threads.length === 1 ? 'chat' : 'chats'}
            </span>
            {confirmClearAll ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleClearAllThreads()}
                  className="text-[11px] font-semibold text-red-400 hover:text-red-300 cursor-pointer"
                >
                  Confirm clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="text-[11px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                aria-label="Clear all chats"
                onClick={() => setConfirmClearAll(true)}
                className="text-[11px] text-zinc-400 hover:text-red-400 transition-colors cursor-pointer"
              >
                Clear all
              </button>
            )}
          </div>
        )}
      </div>

      {/* Thread List */}
      <nav aria-label="Chat history" className="flex-1 overflow-y-auto px-2 py-1 space-y-0.5">
        {filteredSidebarThreads.length === 0 ? (
          <p className="px-3 py-6 text-xs text-zinc-500 text-center">
            {threads.length === 0 ? 'No conversations yet' : 'No matching chats'}
          </p>
        ) : (
          filteredSidebarThreads.map((thread) => {
            const isActive = activeSection === 'chat' && activeThreadId === thread.id;
            return (
              <div
                key={thread.id}
                className={`group flex items-center justify-between gap-1 rounded-lg px-2.5 py-2 transition-colors ${
                  isActive
                    ? 'bg-zinc-900 border border-zinc-800'
                    : 'hover:bg-zinc-900/60 border border-transparent'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveThreadId(thread.id);
                    setActiveSection('chat');
                    setMobileMenuOpen(false);
                  }}
                  className="flex-1 text-left min-w-0 cursor-pointer"
                >
                  <p className="text-xs font-medium text-zinc-100 truncate">{thread.title}</p>
                  <p className="text-[11px] text-zinc-500 truncate mt-0.5 tabular-nums">
                    {formatRelativeTime(thread.updatedAt)}
                  </p>
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${thread.title}`}
                  title="Delete chat"
                  onClick={() => void handleDeleteThread(thread.id)}
                  className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-950/40 rounded transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </nav>

      {/* Account Footer */}
      <div className="p-3 border-t border-zinc-800 bg-black shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {currentUser.photoURL ? (
              <img
                src={currentUser.photoURL}
                alt={currentUser.displayName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-lg object-cover border border-zinc-800 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0">
                <UserIcon className="w-4 h-4 text-zinc-400" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-zinc-100 truncate">
                  {currentUser.displayName}
                </span>
                {currentUser.role === 'developer' && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 bg-blue-950 text-blue-300 border border-blue-800/70">
                    Developer
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-500 truncate">{currentUser.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            aria-label="Sign out"
            title="Sign out"
            className="p-2 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 rounded-lg transition-colors shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-black text-zinc-50">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex shrink-0 h-full">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 h-full">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 h-full">
        {activeSection === 'developer' && currentUser.role === 'developer' ? (
          <DeveloperConsole
            users={allUsers}
            allThreads={allThreads}
            selectedThreadId={devSelectedThreadId}
            selectedThreadMessages={devMessages}
            isLoadingMessages={isLoadingDevMessages}
            onSelectThread={setDevSelectedThreadId}
            onDeleteThread={handleDeleteThread}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
          />
        ) : activeSection === 'connectors' ? (
          <ConnectorsView
            connectors={mcpConnectors}
            onChangeConnectors={handleUpdateMcpConnectors}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
          />
        ) : (
          <ChatWorkspace
            activeThread={activeThread}
            messages={messages}
            mediaByMessageId={mediaByMessageId}
            reasoningMode={reasoningMode}
            onChangeReasoningMode={setReasoningMode}
            onSendMessage={handleSendMessage}
            onDeleteThread={handleDeleteThread}
            onStopStreaming={handleStopStreaming}
            isStreaming={isStreaming}
            streamingText={streamingText}
            mediaGenerationStatus={mediaGenerationStatus}
            chatError={chatError}
            onClearError={() => setChatError(null)}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            isLoadingMessages={isLoadingMessages}
          />
        )}
      </main>

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
