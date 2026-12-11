import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, mapUserDoc, OperationType, toMillis } from '../firebase';
import type { ChatMessage, ChatThread, ReasoningMode, UserProfile } from '../types/app';
import {
  BLUEPRINT_LIMITS,
  DEFAULT_MODEL_ID,
  clampString,
  derivePreview,
  generateSafeId,
} from '../utils/chatLogic';

function mapChatDoc(id: string, data: Record<string, unknown>): ChatThread {
  const mode = data.reasoningMode;
  const reasoningMode: ReasoningMode =
    mode === 'fast' || mode === 'balanced' || mode === 'deep' || mode === 'max' ? mode : 'balanced';

  return {
    id,
    userId: typeof data.userId === 'string' ? data.userId : '',
    userEmail: typeof data.userEmail === 'string' ? data.userEmail : '',
    userName: typeof data.userName === 'string' ? data.userName : 'User',
    title: typeof data.title === 'string' ? data.title : 'Conversation',
    modelId: typeof data.modelId === 'string' ? data.modelId : DEFAULT_MODEL_ID,
    reasoningMode,
    messageCount: typeof data.messageCount === 'number' ? data.messageCount : 0,
    lastMessagePreview: typeof data.lastMessagePreview === 'string' ? data.lastMessagePreview : '',
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
  };
}

function mapMessageDoc(id: string, chatId: string, data: Record<string, unknown>): ChatMessage {
  const mode = data.reasoningMode;
  const reasoningMode: ReasoningMode =
    mode === 'fast' || mode === 'balanced' || mode === 'deep' || mode === 'max' ? mode : 'balanced';

  return {
    id,
    chatId: typeof data.chatId === 'string' ? data.chatId : chatId,
    userId: typeof data.userId === 'string' ? data.userId : '',
    role: data.role === 'assistant' ? 'assistant' : 'user',
    content: typeof data.content === 'string' ? data.content : '',
    modelId: typeof data.modelId === 'string' ? data.modelId : DEFAULT_MODEL_ID,
    reasoningMode,
    createdAt: toMillis(data.createdAt),
  };
}

export function subscribeUserChats(
  userId: string,
  onData: (threads: ChatThread[]) => void,
  onError: (err: unknown) => void,
): () => void {
  const path = 'chats';
  const q = query(collection(db, path), where('userId', '==', userId), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapChatDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.updatedAt - a.updatedAt);
      onData(items);
    },
    (err) => {
      onError(err);
      handleFirestoreError(err, OperationType.LIST, path);
    },
  );
}

export function subscribeAllUsers(
  onData: (users: UserProfile[]) => void,
  onError: (err: unknown) => void,
): () => void {
  const path = 'users';
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapUserDoc(d.data() as Record<string, unknown>, d.id))
        .sort((a, b) => b.lastActiveAt - a.lastActiveAt);
      onData(items);
    },
    (err) => {
      onError(err);
      handleFirestoreError(err, OperationType.LIST, path);
    },
  );
}

export function subscribeAllChats(
  onData: (threads: ChatThread[]) => void,
  onError: (err: unknown) => void,
): () => void {
  const path = 'chats';
  const q = query(collection(db, path), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapChatDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.updatedAt - a.updatedAt);
      onData(items);
    },
    (err) => {
      onError(err);
      handleFirestoreError(err, OperationType.LIST, path);
    },
  );
}

export function subscribeChatMessages(
  chatId: string,
  onData: (messages: ChatMessage[]) => void,
  onError: (err: unknown) => void,
): () => void {
  const path = `chats/${chatId}/messages`;
  const q = query(collection(db, 'chats', chatId, 'messages'), orderBy('createdAt', 'asc'), limit(120));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => mapMessageDoc(d.id, chatId, d.data() as Record<string, unknown>));
      onData(items);
    },
    (err) => {
      onError(err);
      handleFirestoreError(err, OperationType.LIST, path);
    },
  );
}

export async function createChatThread(
  user: UserProfile,
  title: string,
  modelId: string,
  reasoningMode: ReasoningMode,
): Promise<ChatThread> {
  const chatId = generateSafeId('chat');
  const path = `chats/${chatId}`;
  const safeTitle = clampString(title || 'New Conversation', BLUEPRINT_LIMITS.CHAT_TITLE_MAX) || 'New Conversation';
  const safeEmail = clampString(user.email, BLUEPRINT_LIMITS.EMAIL_MAX);
  const safeName = clampString(user.displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX) || 'User';
  const safeModelId = clampString(modelId || DEFAULT_MODEL_ID, BLUEPRINT_LIMITS.MODEL_ID_MAX) || DEFAULT_MODEL_ID;

  try {
    await setDoc(doc(db, 'chats', chatId), {
      id: chatId,
      userId: user.uid,
      userEmail: safeEmail,
      userName: safeName,
      title: safeTitle,
      modelId: safeModelId,
      reasoningMode,
      messageCount: 0,
      lastMessagePreview: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  try {
    await updateDoc(doc(db, 'users', user.uid), {
      chatCount: increment(1),
      lastActiveAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
  }

  return {
    id: chatId,
    userId: user.uid,
    userEmail: safeEmail,
    userName: safeName,
    title: safeTitle,
    modelId: safeModelId,
    reasoningMode,
    messageCount: 0,
    lastMessagePreview: '',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export async function saveMessageToFirestore(params: {
  chatId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  modelId: string;
  reasoningMode: ReasoningMode;
  nextTitle?: string;
}): Promise<ChatMessage> {
  const { chatId, userId, role, content, modelId, reasoningMode, nextTitle } = params;
  const messageId = generateSafeId('msg');
  const safeContent = clampString(content, BLUEPRINT_LIMITS.MESSAGE_CONTENT_MAX) || 'Attachment';
  const safeModelId = clampString(modelId || DEFAULT_MODEL_ID, BLUEPRINT_LIMITS.MODEL_ID_MAX) || DEFAULT_MODEL_ID;
  const preview = derivePreview(safeContent);
  const msgPath = `chats/${chatId}/messages/${messageId}`;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'chats', chatId, 'messages', messageId), {
      id: messageId,
      chatId,
      userId,
      role,
      content: safeContent,
      modelId: safeModelId,
      reasoningMode,
      createdAt: serverTimestamp(),
    });

    const chatUpdates: Record<string, unknown> = {
      modelId: safeModelId,
      reasoningMode,
      messageCount: increment(1),
      lastMessagePreview: preview,
      updatedAt: serverTimestamp(),
    };
    if (nextTitle) {
      chatUpdates.title = clampString(nextTitle, BLUEPRINT_LIMITS.CHAT_TITLE_MAX) || 'Conversation';
    }
    batch.update(doc(db, 'chats', chatId), chatUpdates);

    batch.update(doc(db, 'users', userId), {
      messageCount: increment(1),
      lastActiveAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, msgPath);
  }

  return {
    id: messageId,
    chatId,
    userId,
    role,
    content: safeContent,
    modelId: safeModelId,
    reasoningMode,
    createdAt: Date.now(),
  };
}

export async function deleteChatThread(chatId: string): Promise<void> {
  const messagesPath = `chats/${chatId}/messages`;
  try {
    while (true) {
      const msgSnap = await getDocs(query(collection(db, 'chats', chatId, 'messages'), limit(200)));
      if (msgSnap.empty) break;
      const batch = writeBatch(db);
      msgSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      if (msgSnap.size < 200) break;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, messagesPath);
  }

  try {
    await deleteDoc(doc(db, 'chats', chatId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `chats/${chatId}`);
  }
}
