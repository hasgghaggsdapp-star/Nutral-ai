export interface ArtifactFile {
  id: string;
  path: string;
  name: string;
  language: string;
  content: string;
  isComplete: boolean;
}

const LANG_DEFAULT_FILENAMES: Record<string, string> = {
  tsx: 'App.tsx',
  ts: 'index.ts',
  typescript: 'index.ts',
  jsx: 'App.jsx',
  js: 'index.js',
  javascript: 'index.js',
  html: 'index.html',
  css: 'styles.css',
  json: 'package.json',
  py: 'main.py',
  python: 'main.py',
  sql: 'schema.sql',
  rs: 'main.rs',
  rust: 'main.rs',
  go: 'main.go',
  sh: 'script.sh',
  bash: 'script.sh',
  yaml: 'config.yaml',
  yml: 'config.yml',
  md: 'README.md',
  xml: 'manifest.xml',
  svg: 'graphic.svg',
};

function normalizePath(raw: string): string {
  return raw
    .trim()
    .replace(/^['"`]+|['"`]+$/g, '')
    .replace(/^\.\//, '')
    .replace(/:\s*$/, '');
}

function getBaseName(filePath: string): string {
  const parts = filePath.split('/');
  return parts[parts.length - 1] || filePath;
}

function looksLikeFilePath(candidate: string): boolean {
  if (!candidate || candidate.length > 140 || /\s{2,}/.test(candidate)) return false;
  return /^(?:[a-zA-Z0-9._-]+\/)*[a-zA-Z0-9._-]+\.[a-zA-Z0-9]{1,12}$/.test(candidate);
}

function extractHeaderFilename(fenceMeta: string): { language: string; explicitPath: string | null } {
  const trimmed = fenceMeta.trim();
  if (!trimmed) return { language: '', explicitPath: null };

  // Match file="src/App.tsx" or path='...' or title="..."
  const attrMatch = trimmed.match(/(?:file|filename|path|title)\s*=\s*["']([^"']+)["']/i);
  const withoutAttr = trimmed.replace(/(?:file|filename|path|title)\s*=\s*["'][^"']+["']/gi, '').trim();
  const tokens = withoutAttr.split(/\s+/).filter(Boolean);
  const language = (tokens[0] || '').toLowerCase();

  if (attrMatch?.[1]) {
    return { language, explicitPath: normalizePath(attrMatch[1]) };
  }

  // Match colon or space path token like `tsx src/App.tsx` or `ts:server.ts`
  if (language.includes(':')) {
    const [langPart, ...rest] = language.split(':');
    const pathCandidate = normalizePath(rest.join(':'));
    if (looksLikeFilePath(pathCandidate)) {
      return { language: langPart.toLowerCase(), explicitPath: pathCandidate };
    }
  }

  if (tokens[1]) {
    const second = normalizePath(tokens[1]);
    if (looksLikeFilePath(second)) {
      return { language, explicitPath: second };
    }
  }

  return { language, explicitPath: null };
}

function extractFilenameFromPrecedingText(textBeforeFence: string): string | null {
  const lines = textBeforeFence.split('\n').slice(-4).reverse();
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    // Match `### src/App.tsx` or `**src/App.tsx**` or `` `src/App.tsx` `` or `File: src/App.tsx`
    const backtickMatch = line.match(/`([^`\s]+\.[a-zA-Z0-9]{1,12})`/);
    if (backtickMatch && looksLikeFilePath(normalizePath(backtickMatch[1]))) {
      return normalizePath(backtickMatch[1]);
    }
    const boldOrHeading = line
      .replace(/^#{1,6}\s*/, '')
      .replace(/^(?:file|path)\s*:\s*/i, '')
      .replace(/\*\*/g, '')
      .replace(/:$/, '')
      .trim();
    if (looksLikeFilePath(normalizePath(boldOrHeading))) {
      return normalizePath(boldOrHeading);
    }
    break;
  }
  return null;
}

function extractFilenameFromFirstCodeLine(code: string): { filePath: string | null; strippedCode: string } {
  const firstNewline = code.indexOf('\n');
  const firstLine = (firstNewline === -1 ? code : code.slice(0, firstNewline)).trim();

  const commentMatch = firstLine.match(
    /^(?:\/\/|#|\/\*|<!--)\s*(?:file(?:path|name)?\s*:\s*)?([a-zA-Z0-9._/-]+\.[a-zA-Z0-9]{1,12})\s*(?:\*\/|-->)?$/i,
  );
  if (commentMatch && looksLikeFilePath(normalizePath(commentMatch[1]))) {
    const strippedCode = firstNewline === -1 ? '' : code.slice(firstNewline + 1);
    return { filePath: normalizePath(commentMatch[1]), strippedCode };
  }

  return { filePath: null, strippedCode: code };
}

/**
 * Automatically parses markdown fenced code blocks (including active unclosed blocks while streaming)
 * into cleanly separated artifact files with normalized paths and languages.
 */
export function parseArtifactFiles(markdown: string): ArtifactFile[] {
  if (!markdown || !markdown.includes('```')) return [];

  const files: ArtifactFile[] = [];
  const usedPaths = new Map<string, number>();

  const registerFile = (rawPath: string | null, language: string, content: string, isComplete: boolean) => {
    const cleanLang = language || 'txt';
    let targetPath = rawPath;

    if (!targetPath) {
      const baseDefault = LANG_DEFAULT_FILENAMES[cleanLang] || `snippet.${cleanLang === 'txt' ? 'txt' : cleanLang}`;
      const count = usedPaths.get(baseDefault) ?? 0;
      if (count === 0) {
        targetPath = baseDefault;
      } else {
        const dotIdx = baseDefault.lastIndexOf('.');
        targetPath =
          dotIdx > 0
            ? `${baseDefault.slice(0, dotIdx)}_${count + 1}${baseDefault.slice(dotIdx)}`
            : `${baseDefault}_${count + 1}`;
      }
      usedPaths.set(baseDefault, count + 1);
    }

    const existingIdx = files.findIndex((f) => f.path === targetPath);
    if (existingIdx !== -1) {
      files[existingIdx] = {
        ...files[existingIdx],
        language: cleanLang,
        content,
        isComplete,
      };
      return;
    }

    files.push({
      id: `file_${files.length}_${targetPath}`,
      path: targetPath,
      name: getBaseName(targetPath),
      language: cleanLang,
      content,
      isComplete,
    });
  };

  let cursor = 0;
  while (cursor < markdown.length) {
    const openIdx = markdown.indexOf('```', cursor);
    if (openIdx === -1) break;

    const headerEnd = markdown.indexOf('\n', openIdx + 3);
    if (headerEnd === -1) {
      // Fence header line is still arriving mid-stream
      break;
    }

    const fenceMeta = markdown.slice(openIdx + 3, headerEnd);
    const { language, explicitPath } = extractHeaderFilename(fenceMeta);
    const textBefore = markdown.slice(cursor, openIdx);

    const closeIdx = markdown.indexOf('```', headerEnd + 1);
    const isComplete = closeIdx !== -1;
    const rawCode = isComplete ? markdown.slice(headerEnd + 1, closeIdx) : markdown.slice(headerEnd + 1);

    // Skip tiny single-line inline command blocks (like `npm install`) unless named as a file
    const lineCount = rawCode.trim().split('\n').length;
    const isShellOnlyOneLiner =
      (language === 'bash' || language === 'sh' || language === 'shell' || language === '') &&
      lineCount <= 1 &&
      !explicitPath &&
      rawCode.trim().length < 80;

    if (!isShellOnlyOneLiner && (rawCode.trim().length > 0 || !isComplete)) {
      const fromFirstLine = extractFilenameFromFirstCodeLine(rawCode);
      const fromHeading = extractFilenameFromPrecedingText(textBefore);
      const resolvedPath = explicitPath || fromFirstLine.filePath || fromHeading;
      const finalCode = fromFirstLine.filePath ? fromFirstLine.strippedCode : rawCode;

      registerFile(resolvedPath, language, finalCode.replace(/\n$/, ''), isComplete);
    }

    if (!isComplete) break;
    cursor = closeIdx + 3;
  }

  return files;
}

export function buildHtmlPreviewDocument(files: ArtifactFile[]): string | null {
  const htmlFile = files.find((f) => f.language === 'html' || f.path.endsWith('.html'));
  if (!htmlFile || !htmlFile.content.trim()) return null;

  let doc = htmlFile.content;
  const cssFiles = files.filter((f) => f.language === 'css' || f.path.endsWith('.css'));
  const jsFiles = files.filter(
    (f) => f.language === 'js' || f.language === 'javascript' || f.path.endsWith('.js'),
  );

  if (cssFiles.length > 0) {
    const combinedCss = cssFiles.map((c) => c.content).join('\n');
    const styleTag = `<style>\n${combinedCss}\n</style>`;
    doc = doc.includes('</head>') ? doc.replace('</head>', `${styleTag}\n</head>`) : `${styleTag}\n${doc}`;
  }

  if (jsFiles.length > 0) {
    const combinedJs = jsFiles.map((j) => j.content).join('\n');
    const scriptTag = `<script>\n${combinedJs}\n</script>`;
    doc = doc.includes('</body>') ? doc.replace('</body>', `${scriptTag}\n</body>`) : `${doc}\n${scriptTag}`;
  }

  return doc;
}
