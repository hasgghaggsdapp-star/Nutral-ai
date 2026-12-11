import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import type { User } from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { UserProfile, UserRole } from './types/app';
import { BLUEPRINT_LIMITS, clampString } from './utils/chatLogic';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();

export function toMillis(value: unknown): number {
  if (value instanceof Timestamp) {
    return value.toMillis();
  }
  if (typeof value === 'number') {
    return value;
  }
  return Date.now();
}

export function mapUserDoc(data: Record<string, unknown>, fallbackUid: string): UserProfile {
  return {
    uid: typeof data.uid === 'string' ? data.uid : fallbackUid,
    email: typeof data.email === 'string' ? data.email : '',
    displayName: typeof data.displayName === 'string' ? data.displayName : 'User',
    photoURL: typeof data.photoURL === 'string' ? data.photoURL : '',
    role: data.role === 'developer' ? 'developer' : 'user',
    chatCount: typeof data.chatCount === 'number' ? data.chatCount : 0,
    messageCount: typeof data.messageCount === 'number' ? data.messageCount : 0,
    createdAt: toMillis(data.createdAt),
    lastActiveAt: toMillis(data.lastActiveAt),
  };
}

export async function ensureUserProfileAndRole(user: User): Promise<UserProfile> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const devRef = doc(db, 'system', 'developer');

  const safeEmail = clampString(user.email || '', BLUEPRINT_LIMITS.EMAIL_MAX);
  const safeName = clampString(
    user.displayName || safeEmail.split('@')[0] || 'Gmail User',
    BLUEPRINT_LIMITS.DISPLAY_NAME_MAX,
  );
  const safePhoto = clampString(user.photoURL || '', BLUEPRINT_LIMITS.PHOTO_URL_MAX);

  let existingUserSnap;
  try {
    existingUserSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  let devClaimSnap;
  try {
    devClaimSnap = await getDoc(devRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'system/developer');
  }

  const isSingletonDeveloper =
    devClaimSnap.exists() && (devClaimSnap.data() as { uid?: string })?.uid === user.uid;

  if (existingUserSnap.exists()) {
    const profile = mapUserDoc(existingUserSnap.data() as Record<string, unknown>, user.uid);
    try {
      await updateDoc(userRef, {
        displayName: safeName,
        photoURL: safePhoto,
        lastActiveAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
    return {
      ...profile,
      role: isSingletonDeveloper ? 'developer' : 'user',
      displayName: safeName,
      photoURL: safePhoto,
      lastActiveAt: Date.now(),
    };
  }

  if (!devClaimSnap.exists()) {
    try {
      const batch = writeBatch(db);
      batch.set(devRef, {
        uid: user.uid,
        claimedAt: serverTimestamp(),
      });
      batch.set(userRef, {
        uid: user.uid,
        email: safeEmail,
        displayName: safeName,
        photoURL: safePhoto,
        role: 'developer' as UserRole,
        chatCount: 0,
        messageCount: 0,
        createdAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
      });
      await batch.commit();

      return {
        uid: user.uid,
        email: safeEmail,
        displayName: safeName,
        photoURL: safePhoto,
        role: 'developer',
        chatCount: 0,
        messageCount: 0,
        createdAt: Date.now(),
        lastActiveAt: Date.now(),
      };
    } catch (batchErr) {
      // Check if another user claimed developer concurrently
      const recheckSnap = await getDoc(devRef);
      if (!recheckSnap.exists()) {
        handleFirestoreError(batchErr, OperationType.WRITE, 'system/developer');
      }
    }
  }

  // Standard user registration (developer already claimed)
  try {
    await setDoc(userRef, {
      uid: user.uid,
      email: safeEmail,
      displayName: safeName,
      photoURL: safePhoto,
      role: 'user' as UserRole,
      chatCount: 0,
      messageCount: 0,
      createdAt: serverTimestamp(),
      lastActiveAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, userPath);
  }

  return {
    uid: user.uid,
    email: safeEmail,
    displayName: safeName,
    photoURL: safePhoto,
    role: 'user',
    chatCount: 0,
    messageCount: 0,
    createdAt: Date.now(),
    lastActiveAt: Date.now(),
  };
}
