import React, { useEffect, useMemo, useState } from 'react';
import { Check, Code2, Copy, Download, Eye, FileCode2, X } from 'lucide-react';
import { type ArtifactFile, buildHtmlPreviewDocument } from '../utils/artifactParser';

interface CodeArtifactPanelProps {
  files: ArtifactFile[];
  isStreaming: boolean;
  onClose: () => void;
}

export const CodeArtifactPanel: React.FC<CodeArtifactPanelProps> = ({
  files,
  isStreaming,
  onClose,
}) => {
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [viewMode, setViewMode] = useState<'code' | 'preview'>('code');
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  // Follow the latest streaming file automatically while code is actively arriving
  useEffect(() => {
    if (files.length === 0) return;
    if (isStreaming) {
      const activeFile = files.find((f) => !f.isComplete) ?? files[files.length - 1];
      if (activeFile) {
        setSelectedPath(activeFile.path);
      }
      return;
    }
    if (!files.some((f) => f.path === selectedPath)) {
      setSelectedPath(files[0].path);
    }
  }, [files, isStreaming, selectedPath]);

  const activeFile = useMemo(
    () => files.find((f) => f.path === selectedPath) ?? files[0] ?? null,
    [files, selectedPath],
  );

  const previewHtml = useMemo(() => buildHtmlPreviewDocument(files), [files]);

  if (!activeFile) return null;

  const lines = activeFile.content.split('\n');

  const handleCopyFile = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedPath(activeFile.path);
      window.setTimeout(() => setCopiedPath(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadFile = () => {
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.name;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <aside
      aria-label="Multi-file code artifact workspace"
      data-testid="code-artifact-panel"
      className="fixed inset-0 z-40 lg:static lg:z-auto lg:w-[48%] xl:w-[50%] h-full bg-zinc-950 border-l border-zinc-800 flex flex-col shrink-0"
    >
      {/* Artifact Header */}
      <div className="h-14 px-4 border-b border-zinc-800 bg-black flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Code2 className="w-4 h-4 text-blue-400 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-xs font-semibold text-zinc-50 truncate">
              Code Artifact · {files.length} {files.length === 1 ? 'file' : 'files'}
            </h2>
            <p className="text-[11px] text-zinc-500 truncate">{activeFile.path}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {previewHtml && (
            <div className="flex items-center gap-0.5 p-0.5 bg-zinc-900 border border-zinc-800 rounded-lg mr-1">
              <button
                type="button"
                onClick={() => setViewMode('code')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  viewMode === 'code' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>Code</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('preview')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  viewMode === 'preview' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleCopyFile}
            aria-label={`Copy ${activeFile.name}`}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:text-white bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedPath === activeFile.path ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Copy</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadFile}
            aria-label={`Download ${activeFile.name}`}
            className="p-1.5 text-zinc-400 hover:text-white bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close code artifact panel"
            className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-900 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Auto-Split Multi-File Tabs */}
      <div
        role="tablist"
        aria-label="Generated artifact files"
        className="flex items-center gap-1.5 px-3 py-2 border-b border-zinc-800 bg-zinc-950 overflow-x-auto shrink-0"
      >
        {files.map((file) => {
          const isSelected = file.path === activeFile.path;
          return (
            <button
              key={file.path}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => {
                setSelectedPath(file.path);
                setViewMode('code');
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isSelected
                  ? 'bg-zinc-900 text-zinc-50 border-zinc-700'
                  : 'bg-black/40 text-zinc-400 border-zinc-800/80 hover:text-zinc-200 hover:bg-zinc-900/60'
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span>{file.path}</span>
              {!file.isComplete && isStreaming && (
                <span className="text-[10px] font-sans text-blue-400 ml-0.5">writing</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Code or Live HTML Preview Viewport */}
      <div className="flex-1 overflow-auto bg-black">
        {viewMode === 'preview' && previewHtml ? (
          <iframe
            title="Artifact live HTML preview"
            sandbox="allow-scripts"
            srcDoc={previewHtml}
            className="w-full h-full bg-white border-0"
          />
        ) : (
          <div className="p-4 font-mono text-xs leading-6 text-zinc-100">
            <table className="w-full border-collapse">
              <tbody>
                {lines.map((line, idx) => (
                  <tr key={idx} className="hover:bg-zinc-900/40">
                    <td className="select-none pr-4 text-right text-zinc-600 tabular-nums w-10 align-top">
                      {idx + 1}
                    </td>
                    <td className="whitespace-pre text-zinc-100">{line || ' '}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </aside>
  );
};
