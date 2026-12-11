import type { McpConnector } from '../types/app';

export const MCP_STORAGE_KEY = 'nutral_mcp_connectors_v1';

export const DEFAULT_MCP_CONNECTORS: McpConnector[] = [
  {
    id: 'mcp-github-models',
    name: 'GitHub & Open Models MCP',
    endpointUrl: 'https://api.githubcopilot.com/mcp/',
    transport: 'http',
    description: 'Connect repository files, code search, and external cloud models into Nutral.ai.',
    enabled: false,
    status: 'idle',
    tools: ['search_code', 'get_file_contents', 'model_chat'],
  },
  {
    id: 'mcp-context-docs',
    name: 'Docs & Framework Context MCP',
    endpointUrl: 'https://mcp.context7.com/mcp',
    transport: 'http',
    description: 'Pull live up-to-date library documentation directly while building apps.',
    enabled: false,
    status: 'idle',
    tools: ['resolve-library-id', 'get-library-docs'],
  },
];

export function validateMcpEndpointUrl(rawUrl: string): { valid: boolean; normalized: string; error?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, normalized: '', error: 'Enter an MCP server URL.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, normalized: '', error: 'Enter a valid https:// URL.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, normalized: '', error: 'MCP endpoint must use https:// or http://.' };
  }

  const host = parsed.hostname.toLowerCase();
  const isPrivateOrLocal =
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /^169\.254\./.test(host);

  if (isPrivateOrLocal) {
    return {
      valid: false,
      normalized: '',
      error: 'Local or private network URLs cannot be connected from the cloud server.',
    };
  }

  return { valid: true, normalized: parsed.toString() };
}

export function buildWebIntegrationSnippet(originUrl: string): string {
  const cleanOrigin = originUrl.replace(/\/+$/, '');
  return `// Connect your website or app to Nutral.ai Agent
const response = await fetch("${cleanOrigin}/api/v1/agent", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    prompt: "Build a responsive pricing section in React",
    reasoningMode: "balanced"
  })
});

const data = await response.json();
console.log(data.reply);`;
}

export function buildMcpServerConfigSnippet(originUrl: string): string {
  const cleanOrigin = originUrl.replace(/\/+$/, '');
  return JSON.stringify(
    {
      mcpServers: {
        'nutral-ai': {
          type: 'http',
          url: `${cleanOrigin}/api/mcp`,
        },
      },
    },
    null,
    2,
  );
}
