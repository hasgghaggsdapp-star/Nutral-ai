import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  Check,
  Code2,
  Copy,
  FileText,
  Film,
  Image as ImageIcon,
  Menu,
  Plus,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  ChatThread,
  FileAttachment,
  GeneratedMediaItem,
  ReasoningMode,
} from '../types/app';
import { type ArtifactFile, parseArtifactFiles } from '../utils/artifactParser';
import {
  BLUEPRINT_LIMITS,
  REASONING_OPTIONS,
  formatBytes,
  formatRelativeTime,
  generateSafeId,
  isTextLikeFile,
  validateMessageInput,
} from '../utils/chatLogic';
import { CodeArtifactPanel } from './CodeArtifactPanel';
import { MediaGenerationBox } from './MediaGenerationBox';
import { MessageContent } from './MessageContent';
import { NutralLogo } from './NutralLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface MediaGenerationStatus {
  kind: 'image' | 'video';
  prompt: string;
  isGenerating: boolean;
  error?: string | null;
}

interface ChatWorkspaceProps {
  activeThread: ChatThread | null;
  messages: ChatMessage[];
  mediaByMessageId: Record<string, GeneratedMediaItem>;
  reasoningMode: ReasoningMode;
  onChangeReasoningMode: (mode: ReasoningMode) => void;
  onSendMessage: (content: string, attachments: FileAttachment[]) => Promise<void>;
  onDeleteThread: (threadId: string) => Promise<void>;
  onStopStreaming: () => void;
  isStreaming: boolean;
  streamingText: string;
  mediaGenerationStatus: MediaGenerationStatus | null;
  chatError: string | null;
  onClearError: () => void;
  onOpenMobileMenu: () => void;
  isLoadingMessages: boolean;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx !== -1 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export const ChatWorkspace: React.FC<ChatWorkspaceProps> = ({
  activeThread,
  messages,
  mediaByMessageId,
  reasoningMode,
  onChangeReasoningMode,
  onSendMessage,
  onDeleteThread,
  onStopStreaming,
  isStreaming,
  streamingText,
  mediaGenerationStatus,
  chatError,
  onClearError,
  onOpenMobileMenu,
  isLoadingMessages,
}) => {
  const [draft, setDraft] = useState('');
  const [attachments, setAttachments] = useState<FileAttachment[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteActive, setConfirmDeleteActive] = useState(false);

  // Automatic multi-file Code Artifact panel state
  const [artifactOpen, setArtifactOpen] = useState(false);
  const [pinnedArtifactMsgId, setPinnedArtifactMsgId] = useState<string | null>(null);
  const userClosedForStreamRef = useRef(false);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setConfirmDeleteActive(false);
    setArtifactOpen(false);
    setPinnedArtifactMsgId(null);
  }, [activeThread?.id]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streamingText, mediaGenerationStatus?.isGenerating]);

  const streamingArtifactFiles = useMemo(
    () => (isStreaming && streamingText ? parseArtifactFiles(streamingText) : []),
    [isStreaming, streamingText],
  );

  // Reset manual close flag when a new stream starts
  useEffect(() => {
    if (isStreaming) {
      userClosedForStreamRef.current = false;
    }
  }, [isStreaming]);

  // Automatically open Artifact Workspace as soon as code begins streaming
  useEffect(() => {
    if (isStreaming && streamingArtifactFiles.length > 0 && !userClosedForStreamRef.current) {
      setPinnedArtifactMsgId(null);
      setArtifactOpen(true);
    }
  }, [isStreaming, streamingArtifactFiles.length]);

  const messageArtifactsMap = useMemo(() => {
    const map: Record<string, ArtifactFile[]> = {};
    for (const msg of messages) {
      if (msg.role === 'assistant') {
        const files = parseArtifactFiles(msg.content);
        if (files.length > 0) {
          map[msg.id] = files;
        }
      }
    }
    return map;
  }, [messages]);

  const latestCompletedArtifactMsgId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.role === 'assistant' && messageArtifactsMap[m.id]?.length) {
        return m.id;
      }
    }
    return null;
  }, [messages, messageArtifactsMap]);

  const activeArtifactFiles: ArtifactFile[] = useMemo(() => {
    if (pinnedArtifactMsgId && messageArtifactsMap[pinnedArtifactMsgId]) {
      return messageArtifactsMap[pinnedArtifactMsgId];
    }
    if (isStreaming && streamingArtifactFiles.length > 0) {
      return streamingArtifactFiles;
    }
    if (latestCompletedArtifactMsgId && messageArtifactsMap[latestCompletedArtifactMsgId]) {
      return messageArtifactsMap[latestCompletedArtifactMsgId];
    }
    return [];
  }, [
    pinnedArtifactMsgId,
    messageArtifactsMap,
    isStreaming,
    streamingArtifactFiles,
    latestCompletedArtifactMsgId,
  ]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (fileList.length === 0) return;

    setValidationError(null);

    if (attachments.length + fileList.length > BLUEPRINT_LIMITS.MAX_ATTACHMENTS) {
      setValidationError(`You can attach up to ${BLUEPRINT_LIMITS.MAX_ATTACHMENTS} files per message.`);
      return;
    }

    const nextItems: FileAttachment[] = [];
    for (const file of fileList) {
      if (file.size > BLUEPRINT_LIMITS.MAX_FILE_BYTES) {
        setValidationError(
          `${file.name} is ${formatBytes(file.size)}. Maximum file size is ${formatBytes(BLUEPRINT_LIMITS.MAX_FILE_BYTES)}.`,
        );
        return;
      }

      const mimeType = file.type || 'application/octet-stream';
      if (isTextLikeFile(mimeType, file.name)) {
        const textContent = await file.text();
        nextItems.push({
          id: generateSafeId('att'),
          name: file.name,
          mimeType,
          sizeBytes: file.size,
          kind: 'text',
          textContent: textContent.slice(0, 40000),
        });
      } else {
        const dataBase64 = await readFileAsBase64(file);
        nextItems.push({
          id: generateSafeId('att'),
          name: file.name,
          mimeType,
          sizeBytes: file.size,
          kind: 'binary',
          dataBase64,
        });
      }
    }

    setAttachments((prev) => [...prev, ...nextItems]);
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isStreaming || mediaGenerationStatus?.isGenerating) return;
    const check = validateMessageInput(draft, attachments.length);
    if (!check.valid) {
      setValidationError(check.error ?? 'Invalid message.');
      return;
    }
    setValidationError(null);
    onClearError();
    const toSend = check.normalized;
    const filesToSend = [...attachments];
    setDraft('');
    setAttachments([]);
    await onSendMessage(toSend, filesToSend);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const isBusy = isStreaming || Boolean(mediaGenerationStatus?.isGenerating);
  const showEmptyState = !isLoadingMessages && messages.length === 0 && !isBusy;

  return (
    <div className="flex-1 flex min-w-0 h-full bg-black text-zinc-50 overflow-hidden">
      {/* Primary Chat Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full bg-black">
        {/* Top Bar */}
        <header className="h-14 px-4 md:px-6 border-b border-zinc-800 flex items-center justify-between gap-4 shrink-0 bg-black">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={onOpenMobileMenu}
              className="md:hidden p-2 -ml-2 text-zinc-400 hover:text-zinc-50 rounded-lg hover:bg-zinc-900"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm font-semibold text-zinc-100 truncate">
              {activeThread ? activeThread.title : 'New Conversation'}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeArtifactFiles.length > 0 && (
              <button
                type="button"
                onClick={() => setArtifactOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                  artifactOpen
                    ? 'bg-zinc-800 text-white border-zinc-700'
                    : 'bg-zinc-900 text-zinc-300 hover:text-white border-zinc-800'
                }`}
              >
                <Code2 className="w-3.5 h-3.5 text-blue-400" />
                <span>Files ({activeArtifactFiles.length})</span>
              </button>
            )}

            {activeThread &&
              (confirmDeleteActive ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Confirm delete current chat"
                    onClick={() => {
                      setConfirmDeleteActive(false);
                      void onDeleteThread(activeThread.id);
                    }}
                    className="px-2.5 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    aria-label="Cancel delete current chat"
                    onClick={() => setConfirmDeleteActive(false)}
                    className="px-2 py-1 text-xs font-medium text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  aria-label="Delete current chat"
                  title="Remove this chat"
                  onClick={() => setConfirmDeleteActive(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-400 hover:text-red-400 hover:bg-zinc-900 border border-zinc-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Delete</span>
                </button>
              ))}

            <div
              role="group"
              aria-label="Cloud reasoning mode"
              className="hidden sm:flex items-center gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-lg"
            >
              {REASONING_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.description}
                  onClick={() => onChangeReasoningMode(opt.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    reasoningMode === opt.id
                      ? 'bg-zinc-800 text-zinc-50'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <PWAInstallButton />
          </div>
        </header>

        {/* Mobile Reasoning Selector */}
        <div className="sm:hidden px-4 py-2 border-b border-zinc-800 bg-zinc-950 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-zinc-400">Reasoning</span>
          <div className="flex items-center gap-1">
            {REASONING_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeReasoningMode(opt.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                  reasoningMode === opt.id
                    ? 'bg-zinc-800 text-zinc-50 border border-zinc-700'
                    : 'text-zinc-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Message Stream */}
        <div className="flex-1 overflow-y-auto px-4 md:px-6 py-6">
          <div className="max-w-3xl mx-auto h-full flex flex-col">
            {isLoadingMessages ? (
              <div className="space-y-4 py-8">
                <div className="h-16 bg-zinc-900 rounded-xl animate-pulse" />
                <div className="h-28 bg-zinc-950 border border-zinc-800 rounded-xl animate-pulse" />
              </div>
            ) : showEmptyState ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-4 select-none">
                <NutralLogo size={54} className="text-zinc-100" />
                <h2 className="font-display text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight text-white text-center">
                  Nutral Ai
                </h2>
              </div>
            ) : (
              <div className="space-y-6 pb-4">
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const msgMedia = msg.generatedMedia || mediaByMessageId[msg.id];
                  const msgFiles = messageArtifactsMap[msg.id];
                  return (
                    <article
                      key={msg.id}
                      className={
                        isUser
                          ? 'ml-auto max-w-[85%] rounded-2xl bg-zinc-900 border border-zinc-800 px-4 py-3 text-zinc-100'
                          : 'border-b border-zinc-800/80 pb-6'
                      }
                    >
                      {!isUser && (
                        <div className="flex items-center justify-between gap-4 mb-2">
                          <div className="flex items-center gap-2 text-xs text-zinc-400">
                            <span className="font-semibold text-zinc-100">Nutral.ai</span>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize">{msg.reasoningMode} mode</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{formatRelativeTime(msg.createdAt)}</span>
                          </div>
                          <div className="flex items-center gap-3">
                            {msgFiles && msgFiles.length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPinnedArtifactMsgId(msg.id);
                                  setArtifactOpen(true);
                                }}
                                className="inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 font-medium cursor-pointer"
                              >
                                <Code2 className="w-3.5 h-3.5" />
                                <span>
                                  Open Files ({msgFiles.length})
                                </span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleCopyMessage(msg.id, msg.content)}
                              aria-label="Copy response"
                              className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100 transition-colors cursor-pointer"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                      {msgMedia ? (
                        <MediaGenerationBox
                          kind={msgMedia.kind}
                          prompt={msgMedia.prompt}
                          isGenerating={false}
                          media={msgMedia}
                        />
                      ) : (
                        <MessageContent content={msg.content} />
                      )}
                    </article>
                  );
                })}

                {/* Active Media Generation Animated Particle Box */}
                {mediaGenerationStatus && (
                  <article className="border-b border-zinc-800/80 pb-6" aria-live="polite">
                    <div className="flex items-center gap-2 text-xs text-zinc-400 mb-2">
                      <span className="font-semibold text-zinc-100">Nutral.ai</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-blue-400 font-medium">
                        {mediaGenerationStatus.isGenerating
                          ? mediaGenerationStatus.kind === 'video'
                            ? 'Synthesizing video'
                            : 'Generating image'
                          : 'Media status'}
                      </span>
                    </div>
                    <MediaGenerationBox
                      kind={mediaGenerationStatus.kind}
                      prompt={mediaGenerationStatus.prompt}
                      isGenerating={mediaGenerationStatus.isGenerating}
                      error={mediaGenerationStatus.error}
                    />
                  </article>
                )}

                {/* Active Text / Code Streaming */}
                {isStreaming && (
                  <article className="border-b border-zinc-800/80 pb-6" aria-live="polite">
                    <div className="flex items-center gap-2 text-xs text-zinc-400 mb-2">
                      <span className="font-semibold text-zinc-100">Nutral.ai</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-blue-400 font-medium">Agent responding...</span>
                    </div>
                    {streamingText ? (
                      <MessageContent content={streamingText} />
                    ) : (
                      <div className="flex items-center gap-2 text-sm text-zinc-400 py-1">
                        <span>Thinking...</span>
                      </div>
                    )}
                  </article>
                )}
                <div ref={scrollEndRef} />
              </div>
            )}
          </div>
        </div>

        {/* Composer — Clean + File Upload & Send only */}
        <div className="px-4 md:px-6 pb-5 pt-2 bg-black border-t border-zinc-900 shrink-0">
          <div className="max-w-3xl mx-auto">
            {(validationError || chatError) && (
              <div
                role="alert"
                className="mb-2.5 flex items-center justify-between gap-2 rounded-lg border border-red-900 bg-red-950/60 px-3 py-2 text-xs text-red-300"
              >
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{validationError || chatError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setValidationError(null);
                    onClearError();
                  }}
                  className="text-red-300 hover:underline font-medium shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              multiple
              aria-label="Upload files for AI analysis"
              accept="image/*,video/*,audio/*,.pdf,.txt,.md,.csv,.json,.ts,.tsx,.js,.jsx,.py,.html,.css,.sql,.xml,.yaml,.yml,.log"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />

            <form
              onSubmit={handleSubmit}
              className="rounded-xl border border-zinc-800 bg-zinc-950 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500/30 transition-all"
            >
              {attachments.length > 0 && (
                <div className="px-3.5 pt-3 flex flex-wrap gap-2">
                  {attachments.map((att) => {
                    const isImg = att.mimeType.startsWith('image/');
                    const isVid = att.mimeType.startsWith('video/');
                    return (
                      <div
                        key={att.id}
                        className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-xs text-zinc-200 max-w-[240px]"
                      >
                        {isImg ? (
                          <ImageIcon className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : isVid ? (
                          <Film className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        ) : (
                          <FileText className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                        )}
                        <span className="truncate font-medium">{att.name}</span>
                        <span className="text-zinc-500 shrink-0 tabular-nums">
                          {formatBytes(att.sizeBytes)}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove ${att.name}`}
                          onClick={() => handleRemoveAttachment(att.id)}
                          className="p-0.5 text-zinc-400 hover:text-zinc-50 cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <label htmlFor="chat-composer" className="sr-only">
                Message Nutral.ai
              </label>
              <textarea
                id="chat-composer"
                rows={2}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                onKeyDown={handleKeyDown}
                placeholder="Ask Nutral.ai anything, attach files with +, or describe an app, image, or video..."
                className="w-full resize-none bg-transparent px-4 pt-3 pb-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
              />

              <div className="px-3 pb-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Add files"
                    title="Attach images, videos, PDFs, or code files"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-200 hover:bg-zinc-800 hover:text-white transition-colors cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                  </button>

                  <span className="hidden md:inline text-xs text-zinc-500 tabular-nums ml-1">
                    {draft.length.toLocaleString()} / {BLUEPRINT_LIMITS.MESSAGE_CONTENT_MAX.toLocaleString()}
                  </span>
                </div>

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={onStopStreaming}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    Stop
                  </button>
                ) : (
                  <button
                    type="submit"
                    aria-label="Send message"
                    disabled={isBusy}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:bg-blue-700/50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Send</span>
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Automatic Multi-File Code Artifact Panel */}
      {artifactOpen && activeArtifactFiles.length > 0 && (
        <CodeArtifactPanel
          files={activeArtifactFiles}
          isStreaming={isStreaming && !pinnedArtifactMsgId}
          onClose={() => {
            if (isStreaming) {
              userClosedForStreamRef.current = true;
            }
            setArtifactOpen(false);
          }}
        />
      )}
    </div>
  );
};
