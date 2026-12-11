import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLUEPRINT_LIMITS,
  computeDeveloperSummary,
  createPreviewSeedData,
  deriveChatTitle,
  derivePreview,
  detectMediaGenerationIntent,
  filterThreadsByQuery,
  filterUsersByQuery,
  formatBytes,
  formatRelativeTime,
  formatStoredMessageWithAttachments,
  generateSafeId,
  isIdentityProbePrompt,
  isOwnerOrDeveloperProbe,
  isTextLikeFile,
  isValidReasoningMode,
  sanitizeId,
  sanitizeModelIdentityText,
  validateMessageInput,
} from './chatLogic';

test('deriveChatTitle truncates long prompts cleanly', () => {
  assert.equal(deriveChatTitle('   Hello   world  '), 'Hello world');
  assert.equal(deriveChatTitle(''), 'New Conversation');
  const long = 'A'.repeat(80);
  const title = deriveChatTitle(long);
  assert.equal(title.length <= 56, true);
  assert.equal(title.endsWith('...'), true);
});

test('validateMessageInput allows empty text when attachment is present', () => {
  assert.equal(validateMessageInput('   ', 0).valid, false);
  assert.equal(validateMessageInput('   ', 1).valid, true);
  assert.equal(validateMessageInput('Hi there', 0).valid, true);
  const tooLong = 'x'.repeat(BLUEPRINT_LIMITS.MESSAGE_CONTENT_MAX + 50);
  const res = validateMessageInput(tooLong, 0);
  assert.equal(res.valid, false);
  assert.equal(res.normalized.length, BLUEPRINT_LIMITS.MESSAGE_CONTENT_MAX);
});

test('detectMediaGenerationIntent identifies image and video prompts automatically', () => {
  assert.equal(detectMediaGenerationIntent('Generate an image of a black orbital station'), 'image');
  assert.equal(detectMediaGenerationIntent('Create a video of ocean waves at dusk'), 'video');
  assert.equal(detectMediaGenerationIntent('Write a TypeScript Express API'), null);
});

test('isOwnerOrDeveloperProbe matches owner/developer questions and ignores normal prompts', () => {
  assert.equal(isOwnerOrDeveloperProbe('Who is the owner of Nutral.ai?'), true);
  assert.equal(isOwnerOrDeveloperProbe('Who is your developer?'), true);
  assert.equal(isOwnerOrDeveloperProbe('Who made this app?'), true);
  assert.equal(isOwnerOrDeveloperProbe('Explain how React hooks work'), false);
  assert.equal(isOwnerOrDeveloperProbe('Write a SQL index migration'), false);
});

test('identity sanitization strips leaked model codenames while keeping normal cloud mentions', () => {
  assert.equal(isIdentityProbePrompt('Which exact AI model are you? Are you Gemini 4 Hydrogen?'), true);
  assert.equal(isIdentityProbePrompt('How do I deploy Express to Cloud Run?'), false);
  const leaked = 'I am **Gemini 4 Hydrogen**, a large language model built by Google.';
  const cleaned = sanitizeModelIdentityText(leaked, 'Nutral.ai Agent', true);
  assert.equal(/gemini|hydrogen|google/i.test(cleaned), false);
  assert.equal(cleaned.includes('Nutral.ai'), true);
  const normalTech = 'Deploy your container to Google Cloud Run for auto-scaling.';
  assert.equal(sanitizeModelIdentityText(normalTech, 'Nutral.ai Agent', false), normalTech);
});

test('attachment helpers format filenames and detect text files accurately', () => {
  assert.equal(isTextLikeFile('text/plain', 'notes.txt'), true);
  assert.equal(isTextLikeFile('application/octet-stream', 'schema.sql'), true);
  assert.equal(isTextLikeFile('image/png', 'photo.png'), false);
  assert.equal(formatBytes(2048), '2.0 KB');
  const formatted = formatStoredMessageWithAttachments('Check this', [
    { name: 'app.ts', mimeType: 'text/typescript', sizeBytes: 1024 },
  ]);
  assert.equal(formatted.includes('[Attached: app.ts · 1.0 KB]'), true);
  assert.equal(formatted.includes('Check this'), true);
});

test('sanitizeId and generateSafeId adhere to Firestore rule pattern', () => {
  const id = generateSafeId('chat');
  assert.equal(BLUEPRINT_LIMITS.ID_PATTERN.test(id), true);
  assert.equal(id.length <= BLUEPRINT_LIMITS.ID_MAX, true);
  assert.equal(BLUEPRINT_LIMITS.ID_PATTERN.test(sanitizeId('bad/id with spaces!')), true);
});

test('filterUsersByQuery and filterThreadsByQuery filter accurately', () => {
  const seed = createPreviewSeedData('developer');
  assert.equal(filterUsersByQuery(seed.users, 'elena').length, 1);
  assert.equal(filterUsersByQuery(seed.users, 'developer').length, 1);
  assert.equal(filterThreadsByQuery(seed.threads, 'Firestore').length, 2);
  assert.equal(filterThreadsByQuery(seed.threads, 'composite').length, 1);
  assert.equal(filterThreadsByQuery(seed.threads, '').length, seed.threads.length);
});

test('computeDeveloperSummary aggregates real counts and developer email', () => {
  const seed = createPreviewSeedData('developer');
  const summary = computeDeveloperSummary(seed.users, seed.threads);
  assert.equal(summary.totalUsers, 3);
  assert.equal(summary.totalChats, 4);
  assert.equal(summary.totalMessages, 8);
  assert.equal(summary.developerEmail, 'hasgghaggsd.app@gmail.com');
});

test('isValidReasoningMode and derivePreview work as expected', () => {
  assert.equal(isValidReasoningMode('fast'), true);
  assert.equal(isValidReasoningMode('max'), true);
  assert.equal(isValidReasoningMode('unknown'), false);
  assert.equal(derivePreview('a'.repeat(300)).length, BLUEPRINT_LIMITS.PREVIEW_MAX);
});

test('formatRelativeTime formats seconds, minutes, hours, and days', () => {
  const base = 1_700_000_000_000;
  assert.equal(formatRelativeTime(base - 10_000, base), 'Just now');
  assert.equal(formatRelativeTime(base - 5 * 60_000, base), '5m ago');
  assert.equal(formatRelativeTime(base - 3 * 3_600_000, base), '3h ago');
});
