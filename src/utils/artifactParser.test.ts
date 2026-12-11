import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHtmlPreviewDocument, parseArtifactFiles } from './artifactParser';

test('parseArtifactFiles splits multi-file code blocks using fence file attribute and headings', () => {
  const markdown = [
    'Here is your project structure:',
    '',
    '```tsx file="src/App.tsx"',
    'export function App() { return <div>Hello</div>; }',
    '```',
    '',
    '### `src/styles.css`',
    '```css',
    'body { background: #000; color: #fff; }',
    '```',
  ].join('\n');

  const files = parseArtifactFiles(markdown);
  assert.equal(files.length, 2);
  assert.equal(files[0].path, 'src/App.tsx');
  assert.equal(files[0].name, 'App.tsx');
  assert.equal(files[0].language, 'tsx');
  assert.equal(files[0].isComplete, true);
  assert.equal(files[1].path, 'src/styles.css');
  assert.equal(files[1].language, 'css');
});

test('parseArtifactFiles handles leading filepath comments and unclosed streaming blocks', () => {
  const streamingMarkdown = [
    'Building backend handler...',
    '```ts',
    '// filepath: server/routes.ts',
    'export const ok = true;',
  ].join('\n');

  const files = parseArtifactFiles(streamingMarkdown);
  assert.equal(files.length, 1);
  assert.equal(files[0].path, 'server/routes.ts');
  assert.equal(files[0].content, 'export const ok = true;');
  assert.equal(files[0].isComplete, false);
});

test('parseArtifactFiles skips short one-line bash commands and builds HTML preview', () => {
  const markdown = [
    '```bash',
    'npm install lucide-react',
    '```',
    '```html file="index.html"',
    '<!doctype html><html><head></head><body><h1>Hi</h1></body></html>',
    '```',
    '```css file="app.css"',
    'h1 { color: white; }',
    '```',
  ].join('\n');

  const files = parseArtifactFiles(markdown);
  assert.equal(files.length, 2);
  const preview = buildHtmlPreviewDocument(files);
  assert.ok(preview && preview.includes('h1 { color: white; }'));
});
