import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  Menu,
  MessageSquare,
  Search,
  Shield,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import type { ChatMessage, ChatThread, UserProfile } from '../types/app';
import {
  computeDeveloperSummary,
  filterThreadsByQuery,
  filterUsersByQuery,
  formatRelativeTime,
} from '../utils/chatLogic';
import { MessageContent } from './MessageContent';

interface DeveloperConsoleProps {
  users: UserProfile[];
  allThreads: ChatThread[];
  selectedThreadId: string | null;
  selectedThreadMessages: ChatMessage[];
  isLoadingMessages: boolean;
  onSelectThread: (threadId: string | null) => void;
  onDeleteThread: (threadId: string) => Promise<void>;
  onOpenMobileMenu: () => void;
}

export const DeveloperConsole: React.FC<DeveloperConsoleProps> = ({
  users,
  allThreads,
  selectedThreadId,
  selectedThreadMessages,
  isLoadingMessages,
  onSelectThread,
  onDeleteThread,
  onOpenMobileMenu,
}) => {
  const [userSearch, setUserSearch] = useState('');
  const [threadSearch, setThreadSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const summary = useMemo(
    () => computeDeveloperSummary(users, allThreads),
    [users, allThreads],
  );

  const filteredUsers = useMemo(
    () => filterUsersByQuery(users, userSearch),
    [users, userSearch],
  );

  const activeUser = useMemo(() => {
    if (selectedUserId) {
      return users.find((u) => u.uid === selectedUserId) ?? null;
    }
    return filteredUsers[0] ?? users[0] ?? null;
  }, [selectedUserId, users, filteredUsers]);

  const userThreads = useMemo(() => {
    const base = activeUser
      ? allThreads.filter((t) => t.userId === activeUser.uid)
      : allThreads;
    return filterThreadsByQuery(base, threadSearch);
  }, [activeUser, allThreads, threadSearch]);

  const activeThread = useMemo(
    () => allThreads.find((t) => t.id === selectedThreadId) ?? null,
    [allThreads, selectedThreadId],
  );

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full bg-black text-zinc-50">
      {/* Top Bar */}
      <header className="h-14 px-4 md:px-6 border-b border-zinc-800 bg-black flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            aria-label="Open navigation menu"
            onClick={onOpenMobileMenu}
            className="md:hidden p-2 -ml-2 text-zinc-400 hover:text-zinc-50 rounded-lg hover:bg-zinc-900"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <Shield className="w-4 h-4 text-blue-400 shrink-0" />
            <h1 className="text-sm font-semibold text-zinc-100 truncate">
              Developer Console — Users &amp; Chat History
            </h1>
          </div>
        </div>
        <span className="text-xs text-zinc-500 whitespace-nowrap hidden sm:inline">
          Single First-User Developer Access
        </span>
      </header>

      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
        {/* Summary KPI Strip */}
        <section aria-label="Workspace overview" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
            <p className="text-xs font-medium text-zinc-400">Registered Gmail Users</p>
            <p className="mt-1.5 text-2xl font-bold text-zinc-50 font-mono tabular-nums">
              {summary.totalUsers}
            </p>
          </div>
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
            <p className="text-xs font-medium text-zinc-400">Total Conversations</p>
            <p className="mt-1.5 text-2xl font-bold text-zinc-50 font-mono tabular-nums">
              {summary.totalChats}
            </p>
          </div>
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
            <p className="text-xs font-medium text-zinc-400">Total Messages</p>
            <p className="mt-1.5 text-2xl font-bold text-zinc-50 font-mono tabular-nums">
              {summary.totalMessages}
            </p>
          </div>
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
            <p className="text-xs font-medium text-zinc-400">Developer Account</p>
            <p className="mt-1.5 text-sm font-semibold text-zinc-100 truncate" title={summary.developerEmail}>
              {summary.developerEmail}
            </p>
          </div>
        </section>

        {/* Inspector Grid: Users -> User's Threads -> Transcript */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[520px]">
          {/* Column 1: Registered Users */}
          <div className="lg:col-span-4 bg-zinc-950 border border-zinc-800 rounded-xl flex flex-col overflow-hidden">
            <div className="p-3.5 border-b border-zinc-800">
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="text-sm font-semibold text-zinc-100">All Users</h2>
                <span className="text-xs text-zinc-500 font-mono tabular-nums">
                  {filteredUsers.length} shown
                </span>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  aria-label="Search registered users"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Filter by name, Gmail, or role..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-zinc-800 rounded-lg bg-zinc-900 text-zinc-100 placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/70">
              {filteredUsers.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-500">
                  No users match your search.
                </div>
              ) : (
                filteredUsers.map((user) => {
                  const isSelected = activeUser?.uid === user.uid;
                  const threadCount = allThreads.filter((t) => t.userId === user.uid).length;
                  return (
                    <button
                      key={user.uid}
                      type="button"
                      onClick={() => {
                        setSelectedUserId(user.uid);
                        const firstThread = allThreads.find((t) => t.userId === user.uid);
                        onSelectThread(firstThread?.id ?? null);
                      }}
                      className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isSelected ? 'bg-blue-950/35' : 'hover:bg-zinc-900/70'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {user.photoURL ? (
                          <img
                            src={user.photoURL}
                            alt={user.displayName}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-lg object-cover shrink-0 border border-zinc-800"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0">
                            <UserIcon className="w-4 h-4 text-zinc-400" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-zinc-100 truncate">
                              {user.displayName}
                            </span>
                            {user.role === 'developer' && (
                              <span className="text-[11px] font-medium px-1.5 py-0.5 rounded shrink-0 bg-blue-950 text-blue-300 border border-blue-800/70">
                                Developer
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-400 truncate">{user.email}</p>
                          <p className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                            {threadCount} {threadCount === 1 ? 'chat' : 'chats'} · Active {formatRelativeTime(user.lastActiveAt)}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-zinc-600 shrink-0" />
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Column 2: Selected User's Conversations */}
          <div className="lg:col-span-4 bg-zinc-950 border border-zinc-800 rounded-xl flex flex-col overflow-hidden">
            <div className="p-3.5 border-b border-zinc-800">
              <div className="flex items-center justify-between mb-2.5 gap-2">
                <h2 className="text-sm font-semibold text-zinc-100 truncate">
                  {activeUser ? `${activeUser.displayName}'s Chats` : 'Conversations'}
                </h2>
                <span className="text-xs text-zinc-500 font-mono tabular-nums shrink-0">
                  {userThreads.length}
                </span>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  aria-label="Filter user conversations"
                  value={threadSearch}
                  onChange={(e) => setThreadSearch(e.target.value)}
                  placeholder="Search conversation title..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-zinc-800 rounded-lg bg-zinc-900 text-zinc-100 placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/70">
              {userThreads.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-500">
                  No conversations recorded for this user yet.
                </div>
              ) : (
                userThreads.map((thread) => {
                  const isSelected = selectedThreadId === thread.id;
                  return (
                    <div
                      key={thread.id}
                      className={`px-4 py-3 flex items-start justify-between gap-2 transition-colors ${
                        isSelected ? 'bg-blue-950/35' : 'hover:bg-zinc-900/70'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectThread(thread.id)}
                        className="flex-1 text-left min-w-0 cursor-pointer"
                      >
                        <p className="text-sm font-medium text-zinc-100 truncate">
                          {thread.title}
                        </p>
                        <p className="text-xs text-zinc-400 truncate mt-0.5">
                          {thread.lastMessagePreview || 'Empty conversation'}
                        </p>
                        <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">
                          {thread.messageCount} messages · {formatRelativeTime(thread.updatedAt)}
                        </p>
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete conversation ${thread.title}`}
                        onClick={() => void onDeleteThread(thread.id)}
                        className="p-1.5 text-zinc-500 hover:text-red-400 rounded-lg hover:bg-red-950/50 transition-colors shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Column 3: Conversation Transcript Viewer */}
          <div className="lg:col-span-4 bg-zinc-950 border border-zinc-800 rounded-xl flex flex-col overflow-hidden">
            <div className="p-3.5 border-b border-zinc-800">
              <h2 className="text-sm font-semibold text-zinc-100 truncate">
                {activeThread ? activeThread.title : 'Chat Transcript'}
              </h2>
              {activeThread && (
                <p className="text-xs text-zinc-400 truncate mt-0.5">
                  {activeThread.userEmail} · {activeThread.reasoningMode} mode
                </p>
              )}
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/70">
              {!activeThread ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
                  <MessageSquare className="w-6 h-6 text-zinc-700 mb-2" />
                  <p className="text-xs text-zinc-500">
                    Select a user and conversation to inspect full message history.
                  </p>
                </div>
              ) : isLoadingMessages ? (
                <div className="p-4 space-y-3">
                  <div className="h-12 bg-zinc-900 rounded-lg animate-pulse" />
                  <div className="h-20 bg-zinc-900/60 rounded-lg animate-pulse" />
                </div>
              ) : selectedThreadMessages.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-8">
                  No messages stored in this conversation.
                </p>
              ) : (
                selectedThreadMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`p-4 ${msg.role === 'user' ? 'bg-zinc-900/50' : 'bg-zinc-950'}`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400 mb-1.5">
                      <span className="font-semibold text-zinc-100">
                        {msg.role === 'user' ? activeThread.userName : 'Nutral.ai'}
                      </span>
                      <span className="tabular-nums">{formatRelativeTime(msg.createdAt)}</span>
                    </div>
                    <MessageContent content={msg.content} />
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
