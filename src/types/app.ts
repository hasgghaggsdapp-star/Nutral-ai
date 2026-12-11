export type ReasoningMode = 'fast' | 'balanced' | 'deep' | 'max';

export type UserRole = 'developer' | 'user';

export interface FileAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'binary' | 'text';
  dataBase64?: string;
  textContent?: string;
}

export interface GeneratedMediaItem {
  kind: 'image' | 'video';
  dataUrl: string;
  mimeType: string;
  prompt: string;
}

export interface McpConnector {
  id: string;
  name: string;
  endpointUrl: string;
  transport: 'http' | 'sse';
  description: string;
  enabled: boolean;
  status: 'connected' | 'idle' | 'error';
  tools: string[];
  lastCheckedAt?: number;
  errorMessage?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: UserRole;
  chatCount: number;
  messageCount: number;
  createdAt: number;
  lastActiveAt: number;
}

export interface ChatThread {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  title: string;
  modelId: string;
  reasoningMode: ReasoningMode;
  messageCount: number;
  lastMessagePreview: string;
  createdAt: number;
  updatedAt: number;
}

export interface ChatMessage {
  id: string;
  chatId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  modelId: string;
  reasoningMode: ReasoningMode;
  createdAt: number;
  generatedMedia?: GeneratedMediaItem;
}

export interface ReasoningOption {
  id: ReasoningMode;
  label: string;
  description: string;
}
