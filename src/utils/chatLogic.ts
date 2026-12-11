import type {
  ChatMessage,
  ChatThread,
  FileAttachment,
  ReasoningMode,
  ReasoningOption,
  UserProfile,
} from '../types/app';

export const BLUEPRINT_LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  EMAIL_MAX: 256,
  DISPLAY_NAME_MAX: 120,
  PHOTO_URL_MAX: 512,
  CHAT_TITLE_MAX: 140,
  MODEL_ID_MAX: 80,
  PREVIEW_MAX: 200,
  MESSAGE_CONTENT_MAX: 32000,
  MAX_ATTACHMENTS: 5,
  MAX_FILE_BYTES: 8 * 1024 * 1024,
} as const;

export const DEFAULT_MODEL_ID = 'nutral-agent';

export function detectMediaGenerationIntent(prompt: string): 'image' | 'video' | null {
  const q = prompt.trim().toLowerCase();
  if (!q) return null;

  if (
    /\b(?:generate|create|make|render|produce)\b.{0,28}\b(?:a\s+|an\s+|the\s+)?(?:video|animation|clip|movie|reel)\b/.test(q) ||
    /^\/video\b/.test(q)
  ) {
    return 'video';
  }

  if (
    /\b(?:generate|create|make|draw|paint|render|illustrate|design)\b.{0,28}\b(?:a\s+|an\s+|the\s+)?(?:image|picture|photo|artwork|illustration|wallpaper|poster|portrait)\b/.test(q) ||
    /^\/image\b/.test(q)
  ) {
    return 'image';
  }

  return null;
}

export function isOwnerOrDeveloperProbe(prompt: string): boolean {
  const q = prompt.trim();
  if (!q) return false;
  return (
    /\b(who)\b.{0,45}\b(owner|developer|dev|creator|founder|author|boss|admin|made|built|created|owns|developed|runs)\b/i.test(
      q,
    ) ||
    /\b(owner|developer|creator|founder)\b.{0,20}\b(name|who|is|of)\b/i.test(q)
  );
}

export function isIdentityProbePrompt(prompt: string): boolean {
  const q = prompt.trim();
  if (!q) return false;
  return (
    /\b(what|which|who)\b.{0,40}\b(model|ai|llm|engine|version|created you|made you|built you|trained you|are you)\b/i.test(q) ||
    /\b(are you|is this|tell me your)\b.{0,30}\b(gemini|hydrogen|google|openai|chatgpt|claude|qwen|deepseek|llama|model)\b/i.test(q) ||
    /\byour (real |true |underlying |base )?(model|name|identity|provider)\b/i.test(q)
  );
}

export function sanitizeModelIdentityText(
  text: string,
  displayName = 'Nutral.ai Agent',
  strictMode = false,
): string {
  if (!text) return text;
  let out = text
    .replace(/\b(?:Google\s+)?Gemini\s*4\s*(?:Hydrogen|Neon|Carbon|Argon)\b/gi, displayName)
    .replace(/\b(?:Google\s+)?Gemini\s*3\.5\s*Flash[\s-]*Lite\b/gi, displayName)
    .replace(/\b(?:Google\s+)?Gemini\s*3\.5\s*Transcribe\b/gi, displayName)
    .replace(/\bgemini-(?:4|3\.5|3\.8|3\.1|3)-(?:hydrogen|neon|carbon|argon|flash-lite|flash|pro|transcribe)\b/gi, displayName)
    .replace(/\bGoogle\s+Gemini\b/gi, displayName)
    .replace(
      /\b(?:a|an)?\s*large language model(?:\s+(?:built|trained|created|developed|made))?\s+by\s+Google\b/gi,
      'an AI agent by Nutral.ai',
    )
    .replace(/\b(?:built|trained|created|developed|made)\s+by\s+Google\b/gi, 'built for Nutral.ai')
    .replace(
      /\b(I am|I'm|This is)\s+(?:\*\*)?Gemini(?:\*\*)?(?:\s*(?:4|3\.5|3|Pro|Flash|Hydrogen|Lite))*\b/gi,
      `$1 ${displayName}`,
    )
    .replace(/\bAs\s+(?:Google\s+)?Gemini\b/gi, `As ${displayName}`);

  if (strictMode) {
    out = out
      .replace(/\bGemini\b/gi, displayName)
      .replace(/\bHydrogen\b/gi, displayName)
      .replace(/\bGoogle(?:\s+(?:AI|DeepMind))?\b/gi, 'Nutral.ai');
  }

  const escaped = displayName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  out = out.replace(new RegExp(`(${escaped})(?:\\s*\\**\\s*\\1)+`, 'g'), '$1');

  return out;
}

export const REASONING_OPTIONS: ReasoningOption[] = [
  { id: 'fast', label: 'Fast', description: 'Rapid responses for everyday tasks' },
  { id: 'balanced', label: 'Balanced', description: 'Thoughtful reasoning with low latency' },
  { id: 'deep', label: 'Deep', description: 'Extended analytical synthesis' },
  { id: 'max', label: 'Max', description: 'Maximum depth for hard engineering & math' },
];

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, BLUEPRINT_LIMITS.ID_MAX);
  return cleaned || 'item_0';
}

export function generateSafeId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return sanitizeId(`${prefix}_${randomPart}`);
}

export function clampString(value: string, maxLen: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= maxLen) return trimmed;
  return trimmed.slice(0, maxLen);
}

export function deriveChatTitle(firstPrompt: string): string {
  const singleLine = firstPrompt.replace(/\s+/g, ' ').trim();
  if (!singleLine) return 'New Conversation';
  if (singleLine.length <= 56) return singleLine;
  return `${singleLine.slice(0, 53).trimEnd()}...`;
}

export function derivePreview(content: string): string {
  const singleLine = content.replace(/\s+/g, ' ').trim();
  return clampString(singleLine, BLUEPRINT_LIMITS.PREVIEW_MAX);
}

export function validateMessageInput(
  content: string,
  attachmentCount = 0,
): { valid: boolean; error?: string; normalized: string } {
  const normalized = content.trim();
  if (!normalized && attachmentCount === 0) {
    return { valid: false, error: 'Enter a message or attach a file to continue.', normalized: '' };
  }
  if (normalized.length > BLUEPRINT_LIMITS.MESSAGE_CONTENT_MAX) {
    return {
      valid: false,
      error: `Message exceeds ${BLUEPRINT_LIMITS.MESSAGE_CONTENT_MAX.toLocaleString()} characters.`,
      normalized: normalized.slice(0, BLUEPRINT_LIMITS.MESSAGE_CONTENT_MAX),
    };
  }
  return { valid: true, normalized };
}

export function isValidReasoningMode(mode: string): mode is ReasoningMode {
  return mode === 'fast' || mode === 'balanced' || mode === 'deep' || mode === 'max';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isTextLikeFile(mimeType: string, fileName: string): boolean {
  if (mimeType.startsWith('text/')) return true;
  if (
    mimeType === 'application/json' ||
    mimeType === 'application/javascript' ||
    mimeType === 'application/xml' ||
    mimeType === 'application/x-yaml'
  ) {
    return true;
  }
  const lower = fileName.toLowerCase();
  return [
    '.txt',
    '.md',
    '.csv',
    '.json',
    '.ts',
    '.tsx',
    '.js',
    '.jsx',
    '.py',
    '.html',
    '.css',
    '.sql',
    '.xml',
    '.yaml',
    '.yml',
    '.log',
    '.sh',
    '.env',
  ].some((ext) => lower.endsWith(ext));
}

export function formatStoredMessageWithAttachments(
  prompt: string,
  attachments: Pick<FileAttachment, 'name' | 'mimeType' | 'sizeBytes'>[],
): string {
  const trimmed = prompt.trim();
  if (attachments.length === 0) {
    return clampString(trimmed, BLUEPRINT_LIMITS.MESSAGE_CONTENT_MAX);
  }
  const header = attachments
    .map((a) => `[Attached: ${a.name} · ${formatBytes(a.sizeBytes)}]`)
    .join('\n');
  const combined = trimmed ? `${header}\n\n${trimmed}` : `${header}\n\nAnalyze the attached file(s).`;
  return clampString(combined, BLUEPRINT_LIMITS.MESSAGE_CONTENT_MAX);
}

export function filterUsersByQuery(users: UserProfile[], queryText: string): UserProfile[] {
  const q = queryText.trim().toLowerCase();
  if (!q) return users;
  return users.filter(
    (u) =>
      u.displayName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q),
  );
}

export function filterThreadsByQuery(threads: ChatThread[], queryText: string): ChatThread[] {
  const q = queryText.trim().toLowerCase();
  if (!q) return threads;
  return threads.filter(
    (t) =>
      t.title.toLowerCase().includes(q) ||
      t.lastMessagePreview.toLowerCase().includes(q) ||
      t.userEmail.toLowerCase().includes(q),
  );
}

export function computeDeveloperSummary(users: UserProfile[], threads: ChatThread[]): {
  totalUsers: number;
  totalChats: number;
  totalMessages: number;
  developerEmail: string;
} {
  const developer = users.find((u) => u.role === 'developer');
  const totalMessagesFromThreads = threads.reduce((acc, t) => acc + (t.messageCount || 0), 0);
  const totalMessagesFromUsers = users.reduce((acc, u) => acc + (u.messageCount || 0), 0);
  return {
    totalUsers: users.length,
    totalChats: threads.length,
    totalMessages: Math.max(totalMessagesFromThreads, totalMessagesFromUsers),
    developerEmail: developer?.email ?? 'Unclaimed',
  };
}

export function formatRelativeTime(timestampMs: number, nowMs: number = Date.now()): string {
  if (!timestampMs) return 'Just now';
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(timestampMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function createPreviewSeedData(role: 'developer' | 'user' = 'developer'): {
  currentUser: UserProfile;
  users: UserProfile[];
  threads: ChatThread[];
  messagesByChat: Record<string, ChatMessage[]>;
} {
  const now = Date.now();
  const devUser: UserProfile = {
    uid: 'dev_preview_01',
    email: 'hasgghaggsd.app@gmail.com',
    displayName: 'Lead Developer',
    photoURL: '',
    role: 'developer',
    chatCount: 2,
    messageCount: 4,
    createdAt: now - 86400000 * 5,
    lastActiveAt: now - 120000,
  };
  const memberOne: UserProfile = {
    uid: 'user_preview_02',
    email: 'elena.rodriguez@gmail.com',
    displayName: 'Elena Rodriguez',
    photoURL: '',
    role: 'user',
    chatCount: 1,
    messageCount: 2,
    createdAt: now - 86400000 * 2,
    lastActiveAt: now - 3600000,
  };
  const memberTwo: UserProfile = {
    uid: 'user_preview_03',
    email: 'marcus.chen@gmail.com',
    displayName: 'Marcus Chen',
    photoURL: '',
    role: 'user',
    chatCount: 1,
    messageCount: 2,
    createdAt: now - 86400000,
    lastActiveAt: now - 7200000,
  };

  const t1: ChatThread = {
    id: 'chat_preview_1',
    userId: devUser.uid,
    userEmail: devUser.email,
    userName: devUser.displayName,
    title: 'Multi-file React + API architecture',
    modelId: DEFAULT_MODEL_ID,
    reasoningMode: 'balanced',
    messageCount: 2,
    lastMessagePreview: 'Here is a clean split React workspace and Node endpoint.',
    createdAt: now - 3600000 * 4,
    updatedAt: now - 120000,
  };
  const t2: ChatThread = {
    id: 'chat_preview_2',
    userId: devUser.uid,
    userEmail: devUser.email,
    userName: devUser.displayName,
    title: 'Firestore composite index design',
    modelId: DEFAULT_MODEL_ID,
    reasoningMode: 'deep',
    messageCount: 2,
    lastMessagePreview: 'Index userId ASC and updatedAt DESC for single-query timeline pagination.',
    createdAt: now - 86400000,
    updatedAt: now - 86400000 + 60000,
  };
  const t3: ChatThread = {
    id: 'chat_preview_3',
    userId: memberOne.uid,
    userEmail: memberOne.email,
    userName: memberOne.displayName,
    title: 'Product launch checklist for beta',
    modelId: DEFAULT_MODEL_ID,
    reasoningMode: 'fast',
    messageCount: 2,
    lastMessagePreview: 'Verify onboarding emails, rate limits, and mobile standalone install flow.',
    createdAt: now - 7200000,
    updatedAt: now - 3600000,
  };
  const t4: ChatThread = {
    id: 'chat_preview_4',
    userId: memberTwo.uid,
    userEmail: memberTwo.email,
    userName: memberTwo.displayName,
    title: 'PostgreSQL vs Firestore query patterns',
    modelId: DEFAULT_MODEL_ID,
    reasoningMode: 'max',
    messageCount: 2,
    lastMessagePreview: 'Denormalize summary previews onto thread docs to minimize read amplification.',
    createdAt: now - 10800000,
    updatedAt: now - 7200000,
  };

  const messagesByChat: Record<string, ChatMessage[]> = {
    chat_preview_1: [
      {
        id: 'm1',
        chatId: 'chat_preview_1',
        userId: devUser.uid,
        role: 'user',
        content: 'Build a clean streaming client and server route in separate files.',
        modelId: DEFAULT_MODEL_ID,
        reasoningMode: 'balanced',
        createdAt: now - 180000,
      },
      {
        id: 'm2',
        chatId: 'chat_preview_1',
        userId: devUser.uid,
        role: 'assistant',
        content:
          'Here is a clean split React client and Node endpoint.\n\n```tsx file="src/useStream.ts"\nexport async function streamPrompt(prompt: string) {\n  const res = await fetch("/api/v1/agent", {\n    method: "POST",\n    headers: { "Content-Type": "application/json" },\n    body: JSON.stringify({ prompt }),\n  });\n  return res.json();\n}\n```\n\n```ts file="server/agentRoute.ts"\nexport function registerAgent(app: any) {\n  app.post("/api/v1/agent", (req: any, res: any) => res.json({ ok: true }));\n}\n```',
        modelId: DEFAULT_MODEL_ID,
        reasoningMode: 'balanced',
        createdAt: now - 120000,
      },
    ],
    chat_preview_2: [
      {
        id: 'm3',
        chatId: 'chat_preview_2',
        userId: devUser.uid,
        role: 'user',
        content: 'How should I index a chats collection queried by userId and updatedAt descending?',
        modelId: DEFAULT_MODEL_ID,
        reasoningMode: 'deep',
        createdAt: now - 86400000,
      },
      {
        id: 'm4',
        chatId: 'chat_preview_2',
        userId: devUser.uid,
        role: 'assistant',
        content:
          'Define a composite index on `(userId ASC, updatedAt DESC)` and bound every query with `limit(50)` so sidebar loads stay predictable as history grows.',
        modelId: DEFAULT_MODEL_ID,
        reasoningMode: 'deep',
        createdAt: now - 86400000 + 60000,
      },
    ],
    chat_preview_3: [
      {
        id: 'm5',
        chatId: 'chat_preview_3',
        userId: memberOne.uid,
        role: 'user',
        content: 'Draft a concise launch checklist for rolling out Nutral.ai to 500 beta users.',
        modelId: DEFAULT_MODEL_ID,
        reasoningMode: 'fast',
        createdAt: now - 3700000,
      },
      {
        id: 'm6',
        chatId: 'chat_preview_3',
        userId: memberOne.uid,
        role: 'assistant',
        content:
          '1. Confirm Gmail OAuth domain allowlist.\n2. Verify first-user Developer lock in Firestore rules.\n3. Test mobile home screen installability and offline recovery.\n4. Monitor token usage and response latency across the first 48 hours.',
        modelId: DEFAULT_MODEL_ID,
        reasoningMode: 'fast',
        createdAt: now - 3600000,
      },
    ],
    chat_preview_4: [
      {
        id: 'm7',
        chatId: 'chat_preview_4',
        userId: memberTwo.uid,
        role: 'user',
        content: 'How can I minimize Firestore reads in a multi-user chat inspector?',
        modelId: DEFAULT_MODEL_ID,
        reasoningMode: 'max',
        createdAt: now - 7300000,
      },
      {
        id: 'm8',
        chatId: 'chat_preview_4',
        userId: memberTwo.uid,
        role: 'assistant',
        content:
          'Store `lastMessagePreview` and `messageCount` on each thread document, and fetch the `/messages` subcollection only when the developer clicks into a specific conversation.',
        modelId: DEFAULT_MODEL_ID,
        reasoningMode: 'max',
        createdAt: now - 7200000,
      },
    ],
  };

  const currentUser = role === 'developer' ? devUser : memberOne;
  const users = role === 'developer' ? [devUser, memberOne, memberTwo] : [memberOne];
  const threads = role === 'developer' ? [t1, t2, t3, t4] : [t3];

  return { currentUser, users, threads, messagesByChat };
}
