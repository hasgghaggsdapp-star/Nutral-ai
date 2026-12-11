import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Code2,
  Copy,
  Globe,
  Menu,
  Play,
  Plug,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { McpConnector } from '../types/app';
import { generateSafeId } from '../utils/chatLogic';
import {
  buildMcpServerConfigSnippet,
  buildWebIntegrationSnippet,
  validateMcpEndpointUrl,
} from '../utils/mcpLogic';

interface ConnectorsViewProps {
  connectors: McpConnector[];
  onChangeConnectors: (next: McpConnector[]) => void;
  onOpenMobileMenu: () => void;
}

export const ConnectorsView: React.FC<ConnectorsViewProps> = ({
  connectors,
  onChangeConnectors,
  onOpenMobileMenu,
}) => {
  const [activeTab, setActiveTab] = useState<'mcp' | 'sdk'>('mcp');
  const [nameInput, setNameInput] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [probingId, setProbingId] = useState<string | null>(null);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [sdkTestPrompt, setSdkTestPrompt] = useState('Return a JSON greeting from Nutral.ai');
  const [sdkTestOutput, setSdkTestOutput] = useState<string | null>(null);
  const [isTestingSdk, setIsTestingSdk] = useState(false);

  const originUrl = useMemo(() => {
    if (typeof window === 'undefined') return 'https://your-nutral-app.run.app';
    return window.location.origin;
  }, []);

  const webSnippet = useMemo(() => buildWebIntegrationSnippet(originUrl), [originUrl]);
  const mcpSnippet = useMemo(() => buildMcpServerConfigSnippet(originUrl), [originUrl]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const probeConnectorEndpoint = async (connector: McpConnector): Promise<McpConnector> => {
    setProbingId(connector.id);
    try {
      const res = await fetch('/api/mcp/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpointUrl: connector.endpointUrl }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        tools?: string[];
        error?: string;
      };
      if (!res.ok) {
        return {
          ...connector,
          status: 'error',
          errorMessage: data.error || `Server returned status ${res.status}`,
          lastCheckedAt: Date.now(),
        };
      }
      return {
        ...connector,
        enabled: true,
        status: 'connected',
        tools: Array.isArray(data.tools) && data.tools.length > 0 ? data.tools : connector.tools,
        errorMessage: undefined,
        lastCheckedAt: Date.now(),
      };
    } catch (err) {
      return {
        ...connector,
        status: 'error',
        errorMessage: err instanceof Error ? err.message : 'Unable to reach MCP endpoint.',
        lastCheckedAt: Date.now(),
      };
    } finally {
      setProbingId(null);
    }
  };

  const handleAddConnector = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const check = validateMcpEndpointUrl(urlInput);
    if (!check.valid) {
      setFormError(check.error ?? 'Invalid MCP endpoint URL.');
      return;
    }

    const cleanName = nameInput.trim() || new URL(check.normalized).hostname;
    const newConnector: McpConnector = {
      id: generateSafeId('mcp'),
      name: cleanName,
      endpointUrl: check.normalized,
      transport: 'http',
      description: descInput.trim() || 'External MCP model & tool server connected to Nutral.ai Agent.',
      enabled: true,
      status: 'idle',
      tools: [],
    };

    const updatedList = [newConnector, ...connectors];
    onChangeConnectors(updatedList);
    setNameInput('');
    setUrlInput('');
    setDescInput('');

    const probed = await probeConnectorEndpoint(newConnector);
    onChangeConnectors([
      probed,
      ...connectors.filter((c) => c.id !== probed.id),
    ]);
  };

  const handleToggleConnector = (id: string) => {
    onChangeConnectors(
      connectors.map((c) => (c.id === id ? { ...c, enabled: !c.enabled } : c)),
    );
  };

  const handleRefreshConnector = async (connector: McpConnector) => {
    const probed = await probeConnectorEndpoint(connector);
    onChangeConnectors(connectors.map((c) => (c.id === probed.id ? probed : c)));
  };

  const handleRemoveConnector = (id: string) => {
    onChangeConnectors(connectors.filter((c) => c.id !== id));
  };

  const handleRunSdkTest = async () => {
    if (!sdkTestPrompt.trim()) return;
    setIsTestingSdk(true);
    setSdkTestOutput(null);
    try {
      const res = await fetch('/api/v1/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: sdkTestPrompt, reasoningMode: 'fast' }),
      });
      const data = await res.json();
      setSdkTestOutput(JSON.stringify(data, null, 2));
    } catch (err) {
      setSdkTestOutput(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setIsTestingSdk(false);
    }
  };

  const activeCount = connectors.filter((c) => c.enabled).length;

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full bg-black text-zinc-50">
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
          <div className="flex items-center gap-2 min-w-0">
            <Plug className="w-4 h-4 text-blue-400 shrink-0" />
            <h1 className="text-sm font-semibold text-zinc-100 truncate">
              Connectors · MCP &amp; Web API
            </h1>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Connector mode"
          className="flex items-center gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-lg shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'mcp'}
            onClick={() => setActiveTab('mcp')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'mcp' ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            MCP Servers ({activeCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'sdk'}
            onClick={() => setActiveTab('sdk')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'sdk' ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Use in Website &amp; App
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 md:px-6 py-6">
        <div className="max-w-4xl mx-auto space-y-6">
          {activeTab === 'mcp' ? (
            <>
              {/* Add MCP Connector Form */}
              <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
                <h2 className="text-sm font-semibold text-zinc-100">
                  Connect Model or Tool Server via MCP
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Link remote Model Context Protocol (MCP) endpoints so Nutral.ai Agent can call external models, repositories, and cloud tools directly in chat.
                </p>

                {formError && (
                  <div
                    role="alert"
                    className="mt-3 flex items-center gap-2 rounded-lg border border-red-900 bg-red-950/60 px-3 py-2 text-xs text-red-300"
                  >
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <form onSubmit={handleAddConnector} className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-3">
                  <div className="md:col-span-4">
                    <label htmlFor="mcp-name" className="block text-[11px] font-medium text-zinc-400 mb-1">
                      Connector Name
                    </label>
                    <input
                      id="mcp-name"
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder="e.g. Qwen Model MCP"
                      className="w-full px-3 py-2 text-xs bg-black border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-5">
                    <label htmlFor="mcp-url" className="block text-[11px] font-medium text-zinc-400 mb-1">
                      MCP Endpoint URL (https://)
                    </label>
                    <input
                      id="mcp-url"
                      type="url"
                      required
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="https://your-mcp-server.com/mcp"
                      className="w-full px-3 py-2 text-xs bg-black border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-3 flex items-end">
                    <button
                      type="submit"
                      className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Connect MCP</span>
                    </button>
                  </div>
                  <div className="md:col-span-12">
                    <input
                      type="text"
                      aria-label="Connector description"
                      value={descInput}
                      onChange={(e) => setDescInput(e.target.value)}
                      placeholder="Optional note about what models or tools this MCP server provides..."
                      className="w-full px-3 py-2 text-xs bg-black border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </form>
              </section>

              {/* Active / Available Connectors */}
              <section className="rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-zinc-800 flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-zinc-200">
                    Configured MCP Connectors ({connectors.length})
                  </h2>
                  <span className="text-[11px] text-zinc-500">
                    Enabled connectors inject live MCP tools into chat
                  </span>
                </div>

                <div className="divide-y divide-zinc-800/80">
                  {connectors.map((connector) => (
                    <div
                      key={connector.id}
                      className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-zinc-100">{connector.name}</span>
                          <span className="text-[11px] text-zinc-500">·</span>
                          <span
                            className={`text-[11px] font-medium ${
                              connector.status === 'connected'
                                ? 'text-emerald-400'
                                : connector.status === 'error'
                                  ? 'text-amber-400'
                                  : 'text-zinc-500'
                            }`}
                          >
                            {connector.status === 'connected'
                              ? 'Connected'
                              : connector.status === 'error'
                                ? 'Endpoint unreachable'
                                : connector.enabled
                                  ? 'Enabled for Agent'
                                  : 'Disabled'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-mono text-zinc-500 truncate">
                          {connector.endpointUrl}
                        </p>
                        <p className="mt-1 text-xs text-zinc-400">{connector.description}</p>
                        {connector.errorMessage && (
                          <p className="mt-1.5 text-[11px] text-amber-400/90">
                            {connector.errorMessage}
                          </p>
                        )}
                        {connector.tools.length > 0 && (
                          <p className="mt-1.5 text-[11px] font-mono text-zinc-500">
                            Tools: {connector.tools.join(', ')}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleRefreshConnector(connector)}
                          disabled={probingId === connector.id}
                          aria-label={`Test ${connector.name}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:text-white bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-lg transition-colors cursor-pointer"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${probingId === connector.id ? 'animate-spin' : ''}`}
                          />
                          <span>Probe</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleConnector(connector.id)}
                          aria-label={`${connector.enabled ? 'Disable' : 'Enable'} ${connector.name}`}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                            connector.enabled
                              ? 'bg-blue-600 text-white border-blue-500 hover:bg-blue-500'
                              : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:bg-zinc-800'
                          }`}
                        >
                          {connector.enabled ? 'Enabled' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveConnector(connector.id)}
                          aria-label={`Remove ${connector.name}`}
                          className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-950/30 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </>
          ) : (
            <>
              {/* Website & App SDK Connector */}
              <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <Globe className="w-4 h-4 text-blue-400 mt-0.5 shrink-0" />
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-100">
                      Connect Your Website or App to Nutral.ai
                    </h2>
                    <p className="mt-1 text-xs text-zinc-400">
                      Use this live API endpoint inside any website, React/Next.js frontend, or mobile app to power it with Nutral.ai Agent.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-800 bg-black overflow-hidden">
                  <div className="px-3.5 py-2 border-b border-zinc-800 flex items-center justify-between bg-zinc-900/60">
                    <span className="text-xs font-mono text-zinc-300">
                      POST {originUrl}/api/v1/agent
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopy('web', webSnippet)}
                      className="inline-flex items-center gap-1 text-xs text-zinc-300 hover:text-white cursor-pointer"
                    >
                      {copiedKey === 'web' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy JS</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-4 text-xs font-mono text-zinc-200 overflow-x-auto leading-relaxed">
                    <code>{webSnippet}</code>
                  </pre>
                </div>

                {/* Live Endpoint Tester */}
                <div className="pt-2 border-t border-zinc-800 space-y-2.5">
                  <label htmlFor="sdk-test-input" className="block text-xs font-medium text-zinc-300">
                    Test Live Website API Endpoint
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="sdk-test-input"
                      type="text"
                      value={sdkTestPrompt}
                      onChange={(e) => setSdkTestPrompt(e.target.value)}
                      className="flex-1 px-3 py-2 text-xs bg-black border border-zinc-800 rounded-lg text-zinc-100 focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleRunSdkTest()}
                      disabled={isTestingSdk}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>{isTestingSdk ? 'Running...' : 'Test API'}</span>
                    </button>
                  </div>
                  {sdkTestOutput && (
                    <pre className="p-3 rounded-lg bg-black border border-zinc-800 text-xs font-mono text-zinc-200 overflow-x-auto max-h-48">
                      <code>{sdkTestOutput}</code>
                    </pre>
                  )}
                </div>
              </section>

              {/* Nutral.ai MCP Server Config for External Clients */}
              <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 space-y-3">
                <div className="flex items-start gap-3">
                  <Code2 className="w-4 h-4 text-blue-400 mt-0.5 shrink-0" />
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-100">
                      Nutral.ai MCP Server URL (For Apps &amp; Code Editors)
                    </h2>
                    <p className="mt-1 text-xs text-zinc-400">
                      Add this JSON block to Cursor, Claude Desktop, VS Code, or any MCP-compatible client to expose Nutral.ai as an MCP tool server.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-800 bg-black overflow-hidden">
                  <div className="px-3.5 py-2 border-b border-zinc-800 flex items-center justify-between bg-zinc-900/60">
                    <span className="text-xs font-mono text-zinc-300">mcp.json</span>
                    <button
                      type="button"
                      onClick={() => void handleCopy('mcp', mcpSnippet)}
                      className="inline-flex items-center gap-1 text-xs text-zinc-300 hover:text-white cursor-pointer"
                    >
                      {copiedKey === 'mcp' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Config</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-4 text-xs font-mono text-zinc-200 overflow-x-auto leading-relaxed">
                    <code>{mcpSnippet}</code>
                  </pre>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
