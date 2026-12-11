# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **First-User Developer Claim (`/system/developer`)**: Only one `/system/developer` document may ever be created, only when it does not already exist (`!exists(...)`), and it cannot be updated or deleted. It stores only `uid` and `claimedAt` (no PII).
2. **User Profile & PII Isolation (`/users/{userId}`)**: Users can only read/create/update their own document (`userId == request.auth.uid`). Only the verified Developer (`system/developer.uid == request.auth.uid`) can list or read all users' profiles. No user can self-promote `role` to `'developer'` unless `/system/developer` belongs to their `uid` (checked via `getAfter` on atomic batch creation).
3. **Chat Threads (`/chats/{chatId}`)**: A chat thread belongs immutably to `userId`. Only the owner can create or update their thread; `list` queries are enforced by `resource.data.userId == request.auth.uid || isDeveloper()`.
4. **Messages (`/chats/{chatId}/messages/{messageId}`)**: Messages enforce the Master Gate (`get(/databases/.../chats/$(chatId)).data.userId == request.auth.uid`), ensuring no user can inject or read messages in another user's thread. Only the Developer can inspect all users' chat histories.
5. **Verified Email**: All write operations require `request.auth.token.email_verified == true`.
6. **Temporal & Structural Integrity**: `createdAt` and `updatedAt` must match `request.time`. All strings and IDs enforce strict length and character limits.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Privilege Escalation on Create**: Non-first user attempts `setDoc(/users/attackerUid, { ..., role: 'developer' })` without holding `/system/developer`.
2. **Privilege Escalation on Update**: Existing `'user'` attempts `updateDoc(/users/attackerUid, { role: 'developer' })`.
3. **Developer Hijack**: Second user attempts `setDoc(/system/developer, { uid: 'attackerUid', claimedAt: serverTimestamp() })` after it is already claimed.
4. **Shadow Field Injection**: User creates chat with extra undocumented field `{ ..., isAdminOverride: true }`.
5. **Unverified Email Write**: Authenticated user with `email_verified: false` tries to create a chat.
6. **PII Blanket Read**: Non-developer user attempts `getDocs(collection(db, 'users'))` or `getDoc(doc(db, 'users', 'victimUid'))`.
7. **Unauthorized Chat List**: Non-developer user queries `collection(db, 'chats')` without `where('userId', '==', uid)`.
8. **Cross-Tenant Chat Hijack**: User A tries to create a chat with `userId: 'userB'`.
9. **Cross-Tenant Message Injection**: User A tries to add a message under `/chats/userB_chatId/messages/m1`.
10. **ID Poisoning**: Attacker passes a 500-character invalid document ID containing `/` or spaces.
11. **Timestamp Forgery**: User submits `createdAt: new Date('2020-01-01')` instead of `serverTimestamp()`.
12. **Denial of Wallet Payload**: User submits a 100KB `content` string (> 32,000 maxLength) in `/chats/{chatId}/messages/{messageId}`.
