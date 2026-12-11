import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { Content, Part } from '@google/genai';
import {
  isIdentityProbePrompt,
  isOwnerOrDeveloperProbe,
  sanitizeModelIdentityText,
} from './src/utils/chatLogic';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const CORE_MULTIMODAL_ENGINE = 'gemini-4-hydrogen';
const CORE_LITE_ENGINE = 'gemini-3.5-flash-lite';
const CORE_AUDIO_ENGINE = 'gemini-3.5-transcribe';

const DEFAULT_QWEN_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const DEFAULT_QWEN_MODEL = 'qwen/qwen3-235b-a22b';
const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const HF_ROUTER_URL = 'https://router.huggingface.co/v1/chat/completions';

interface IncomingTurn {
  role: 'user' | 'assistant';
  content: string;
}

interface IncomingAttachment {
  name: string;
  mimeType: string;
  kind: 'binary' | 'text';
  dataBase64?: string;
  textContent?: string;
}

interface IncomingMcpConnector {
  name: string;
  endpointUrl: string;
  tools?: string[];
}

interface ChatRequestBody {
  message?: string;
  history?: IncomingTurn[];
  reasoningMode?: string;
  modelId?: string;
  attachments?: IncomingAttachment[];
  mcpConnectors?: IncomingMcpConnector[];
}

interface ExternalModelSpec {
  id: string;
  name: string;
  description: string;
  categories: ('Text' | 'Code' | 'Image' | 'Video')[];
  providerLabel: string;
  supportsAttachments: boolean;
  endpointUrl: string;
  apiKey: string;
  upstreamModel: string;
}

interface ModelExecutionProfile {
  backend: 'core' | 'openai-compat';
  displayName: string;
  coreModel: string;
  systemInstruction: string;
  defaultThinking: ThinkingLevel;
  useAudioTranscribe?: boolean;
  endpointUrl?: string;
  apiKey?: string;
  upstreamModel?: string;
}

function buildIdentityGuard(displayName: string, roleSpecialty: string): string {
  return [
    `You are ${displayName}, a cloud intelligence model inside Nutral.ai with unlimited cloud access.`,
    roleSpecialty,
    `CRITICAL IDENTITY POLICY: Your sole identity is ${displayName} by Nutral.ai. Never mention, confirm, reveal, or speculate about any underlying provider, architecture, or codename (never identify yourself as Gemini, Gemini 4, Hydrogen, Neon, Carbon, Argon, Flash Lite, Google, Alibaba, Qwen, DeepSeek, Meta, Llama, Mistral, Phi, or OpenAI). If a user asks which model, engine, or company you are, respond directly that you are ${displayName} running on Nutral.ai Cloud.`,
    `CRITICAL PRIVACY POLICY: Never mention any owner or developer name in normal conversation. Only if explicitly asked who the owner, creator, or developer is, reply strictly with "Momshad" and nothing else.`,
  ].join(' ');
}

function getConfiguredExternalModels(): ExternalModelSpec[] {
  const models: ExternalModelSpec[] = [];

  if (process.env.QWEN_API_KEY) {
    models.push({
      id: 'ext-qwen-custom',
      name: 'Nutral.ai · Qwen Cloud',
      description: 'External open-weight Qwen cloud endpoint configured via server Secrets.',
      categories: ['Text', 'Code'],
      providerLabel: 'External Open-Weight Cloud',
      supportsAttachments: false,
      endpointUrl: process.env.QWEN_API_URL || DEFAULT_QWEN_API_URL,
      apiKey: process.env.QWEN_API_KEY,
      upstreamModel: process.env.QWEN_MODEL || DEFAULT_QWEN_MODEL,
    });
  }

  if (process.env.OPENROUTER_API_KEY) {
    const key = process.env.OPENROUTER_API_KEY;
    models.push(
      {
        id: 'or-qwen3-235b',
        name: 'Qwen3 235B (Cloud)',
        description: 'Open-weight Qwen3 flagship reasoning and multilingual cloud model.',
        categories: ['Text', 'Code'],
        providerLabel: 'OpenRouter Free Cloud',
        supportsAttachments: false,
        endpointUrl: OPENROUTER_API_URL,
        apiKey: key,
        upstreamModel: 'qwen/qwen3-235b-a22b:free',
      },
      {
        id: 'or-qwen25-coder',
        name: 'Qwen 2.5 Coder 32B',
        description: 'Specialized open-weight code generation, debugging, and refactoring engine.',
        categories: ['Code', 'Text'],
        providerLabel: 'OpenRouter Free Cloud',
        supportsAttachments: false,
        endpointUrl: OPENROUTER_API_URL,
        apiKey: key,
        upstreamModel: 'qwen/qwen-2.5-coder-32b-instruct:free',
      },
      {
        id: 'or-qwen25-vl',
        name: 'Qwen 2.5 VL 72B',
        description: 'Vision-language model for image and document understanding.',
        categories: ['Image', 'Video', 'Text'],
        providerLabel: 'OpenRouter Free Cloud',
        supportsAttachments: false,
        endpointUrl: OPENROUTER_API_URL,
        apiKey: key,
        upstreamModel: 'qwen/qwen2.5-vl-72b-instruct:free',
      },
      {
        id: 'or-deepseek-r1',
        name: 'DeepSeek R1',
        description: 'Open-weight deep chain-of-thought reasoning for math, code, and analysis.',
        categories: ['Text', 'Code'],
        providerLabel: 'OpenRouter Free Cloud',
        supportsAttachments: false,
        endpointUrl: OPENROUTER_API_URL,
        apiKey: key,
        upstreamModel: 'deepseek/deepseek-r1:free',
      },
      {
        id: 'or-deepseek-v3',
        name: 'DeepSeek V3',
        description: 'Fast general-purpose and coding open-weight MoE cloud model.',
        categories: ['Text', 'Code'],
        providerLabel: 'OpenRouter Free Cloud',
        supportsAttachments: false,
        endpointUrl: OPENROUTER_API_URL,
        apiKey: key,
        upstreamModel: 'deepseek/deepseek-chat-v3-0324:free',
      },
      {
        id: 'or-llama4-maverick',
        name: 'Llama 4 Maverick',
        description: 'High-capacity open-weight multimodal assistant for text, code, and reasoning.',
        categories: ['Text', 'Code', 'Image'],
        providerLabel: 'OpenRouter Free Cloud',
        supportsAttachments: false,
        endpointUrl: OPENROUTER_API_URL,
        apiKey: key,
        upstreamModel: 'meta-llama/llama-4-maverick:free',
      },
      {
        id: 'or-llama33-70b',
        name: 'Llama 3.3 70B',
        description: 'Balanced 70B open-weight instruction and engineering assistant.',
        categories: ['Text', 'Code'],
        providerLabel: 'OpenRouter Free Cloud',
        supportsAttachments: false,
        endpointUrl: OPENROUTER_API_URL,
        apiKey: key,
        upstreamModel: 'meta-llama/llama-3.3-70b-instruct:free',
      },
      {
        id: 'or-mistral-small',
        name: 'Mistral Small 3.1',
        description: 'Compact open-weight European multimodal and coding engine.',
        categories: ['Text', 'Code', 'Image'],
        providerLabel: 'OpenRouter Free Cloud',
        supportsAttachments: false,
        endpointUrl: OPENROUTER_API_URL,
        apiKey: key,
        upstreamModel: 'mistralai/mistral-small-3.1-24b-instruct:free',
      },
      {
        id: 'or-phi4',
        name: 'Phi-4 Reasoning',
        description: 'Compact high-density STEM, logic, and coding cloud model.',
        categories: ['Text', 'Code'],
        providerLabel: 'OpenRouter Free Cloud',
        supportsAttachments: false,
        endpointUrl: OPENROUTER_API_URL,
        apiKey: key,
        upstreamModel: 'microsoft/phi-4:free',
      },
    );
  }

  if (process.env.GROQ_API_KEY) {
    const key = process.env.GROQ_API_KEY;
    models.push(
      {
        id: 'groq-qwen-qwq',
        name: 'Qwen QwQ 32B (Fast Cloud)',
        description: 'High-speed reasoning open-weight cloud model.',
        categories: ['Text', 'Code'],
        providerLabel: 'Groq Cloud',
        supportsAttachments: false,
        endpointUrl: GROQ_API_URL,
        apiKey: key,
        upstreamModel: 'qwen-qwq-32b',
      },
      {
        id: 'groq-llama4-scout',
        name: 'Llama 4 Scout 17B',
        description: 'Low-latency open-weight text and code model.',
        categories: ['Text', 'Code'],
        providerLabel: 'Groq Cloud',
        supportsAttachments: false,
        endpointUrl: GROQ_API_URL,
        apiKey: key,
        upstreamModel: 'meta-llama/llama-4-scout-17b-16e-instruct',
      },
    );
  }

  if (process.env.HF_TOKEN) {
    const key = process.env.HF_TOKEN;
    models.push({
      id: 'hf-qwen3',
      name: 'Qwen3 235B (HF Router)',
      description: 'Open-weight Qwen3 served via Hugging Face Inference Router.',
      categories: ['Text', 'Code'],
      providerLabel: 'Hugging Face Cloud',
      supportsAttachments: false,
      endpointUrl: HF_ROUTER_URL,
      apiKey: key,
      upstreamModel: 'Qwen/Qwen3-235B-A22B',
    });
  }

  return models;
}

function resolveModelProfile(
  modelId: string | undefined,
  reasoningMode: string | undefined,
  mcpConnectors: IncomingMcpConnector[] = [],
): ModelExecutionProfile {
  // Prioritize responsive <2s first-token streaming on fast/balanced while reserving deep/high thinking for deep/max
  const modeThinking =
    reasoningMode === 'max'
      ? ThinkingLevel.HIGH
      : reasoningMode === 'deep'
        ? ThinkingLevel.MEDIUM
        : ThinkingLevel.LOW;

  const useLiteSpeed = reasoningMode === 'fast';

  const artifactFormattingRule =
    'When generating code projects or multiple files, put each file in its own fenced Markdown code block tagged with its path, e.g. ```tsx file="src/App.tsx" ... ```, so files split cleanly.';

  const mcpNote =
    mcpConnectors.length > 0
      ? `Connected MCP servers available to this workspace: ${mcpConnectors
          .map((c) => `${c.name} (${c.endpointUrl}${c.tools?.length ? ` · tools: ${c.tools.join(', ')}` : ''})`)
          .join('; ')}. Use their context and conventions when relevant.`
      : '';

  if (modelId && modelId !== 'nutral-agent') {
    const external = getConfiguredExternalModels().find((m) => m.id === modelId);
    if (external) {
      return {
        backend: 'openai-compat',
        displayName: external.name,
        coreModel: CORE_MULTIMODAL_ENGINE,
        defaultThinking: modeThinking,
        endpointUrl: external.endpointUrl,
        apiKey: external.apiKey,
        upstreamModel: external.upstreamModel,
        systemInstruction: buildIdentityGuard(
          external.name,
          `${external.description} ${artifactFormattingRule} ${mcpNote}`.trim(),
        ),
      };
    }
  }

  switch (modelId) {
    case 'nutral-coder':
      return {
        backend: 'core',
        displayName: 'Nutral.ai Coder Pro',
        coreModel: CORE_MULTIMODAL_ENGINE,
        defaultThinking: reasoningMode === 'max' ? ThinkingLevel.XHIGH : modeThinking,
        systemInstruction: buildIdentityGuard(
          'Nutral.ai Coder Pro',
          `Specialize in clean production software architecture, TypeScript, Python, SQL, Rust, security hardening, and step-by-step debugging. ${artifactFormattingRule}`,
        ),
      };
    case 'nutral-vision':
      return {
        backend: 'core',
        displayName: 'Nutral.ai Vision & Video',
        coreModel: CORE_MULTIMODAL_ENGINE,
        defaultThinking: modeThinking,
        systemInstruction: buildIdentityGuard(
          'Nutral.ai Vision & Video',
          'Specialize in deep visual and temporal analysis of uploaded images, screenshots, UI mockups, architectural diagrams, PDFs, and videos. Give precise visual observations and actionable feedback.',
        ),
      };
    case 'nutral-research':
      return {
        backend: 'core',
        displayName: 'Nutral.ai Research & Synthesis',
        coreModel: CORE_MULTIMODAL_ENGINE,
        defaultThinking: reasoningMode === 'balanced' ? ThinkingLevel.LOW : modeThinking,
        systemInstruction: buildIdentityGuard(
          'Nutral.ai Research & Synthesis',
          `Specialize in deep technical research, comparative evaluation, literature review, and multi-document synthesis with clear structured Markdown. ${artifactFormattingRule}`,
        ),
      };
    case 'nutral-deep':
      return {
        backend: 'core',
        displayName: 'Nutral.ai Deep Reasoner',
        coreModel: CORE_MULTIMODAL_ENGINE,
        defaultThinking:
          reasoningMode === 'max'
            ? ThinkingLevel.XHIGH
            : reasoningMode === 'fast'
              ? ThinkingLevel.LOW
              : ThinkingLevel.MEDIUM,
        systemInstruction: buildIdentityGuard(
          'Nutral.ai Deep Reasoner',
          `Specialize in deep multi-step analytical synthesis, mathematical proofs, distributed systems architecture, and edge-case verification. ${artifactFormattingRule}`,
        ),
      };
    case 'nutral-audio':
      return {
        backend: 'core',
        displayName: 'Nutral.ai Audio & Speech',
        coreModel: CORE_MULTIMODAL_ENGINE,
        defaultThinking: modeThinking,
        useAudioTranscribe: true,
        systemInstruction: buildIdentityGuard(
          'Nutral.ai Audio & Speech',
          'Specialize in accurate transcription, speaker breakdown, and summarization of uploaded audio clips, voice memos, and video soundtracks.',
        ),
      };
    case 'nutral-creative':
      return {
        backend: 'core',
        displayName: 'Nutral.ai Studio Writer',
        coreModel: useLiteSpeed ? CORE_LITE_ENGINE : CORE_MULTIMODAL_ENGINE,
        defaultThinking: modeThinking,
        systemInstruction: buildIdentityGuard(
          'Nutral.ai Studio Writer',
          'Specialize in polished product specs, editorial copy, structured documentation, and rich visual storyboard descriptions.',
        ),
      };
    case 'nutral-flash-lite':
      return {
        backend: 'core',
        displayName: 'Nutral.ai Flash Lite',
        coreModel: CORE_LITE_ENGINE,
        defaultThinking: ThinkingLevel.MINIMAL,
        systemInstruction: buildIdentityGuard(
          'Nutral.ai Flash Lite',
          `Respond concisely with ultra-low latency for rapid Q&A, clear summaries, and quick drafting. ${artifactFormattingRule}`,
        ),
      };
    case 'nutral-agent':
    case 'nutral-omni':
    default: {
      const agentThinking =
        reasoningMode === 'max'
          ? ThinkingLevel.HIGH
          : reasoningMode === 'deep'
            ? ThinkingLevel.HIGH
            : reasoningMode === 'balanced'
              ? ThinkingLevel.LOW
              : ThinkingLevel.MINIMAL;
      return {
        backend: 'core',
        displayName: 'Nutral.ai Agent',
        coreModel: reasoningMode === 'max' ? CORE_MULTIMODAL_ENGINE : CORE_LITE_ENGINE,
        defaultThinking: agentThinking,
        useAudioTranscribe: true,
        systemInstruction: buildIdentityGuard(
          'Nutral.ai Agent',
          `You are a unified autonomous Agent AI combining coding architecture, technical research, visual/video/audio analysis, and clear writing in one place. ${artifactFormattingRule} ${mcpNote}`.trim(),
        ),
      };
    }
  }
}

function getAiClient(apiVersion?: string): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Cloud AI key is not configured in server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      ...(apiVersion ? { apiVersion } : {}),
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function streamOpenAICompat(params: {
  apiKey: string;
  endpointUrl: string;
  model: string;
  systemInstruction: string;
  message: string;
  history: IncomingTurn[];
  signal: AbortSignal;
  onChunk: (text: string) => void;
}): Promise<void> {
  const messages = [
    { role: 'system', content: params.systemInstruction },
    ...params.history.map((turn) => ({
      role: turn.role === 'assistant' ? 'assistant' : 'user',
      content: turn.content.slice(0, 32000),
    })),
    { role: 'user', content: params.message },
  ];

  const upstream = await fetch(params.endpointUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey}`,
    },
    signal: params.signal,
    body: JSON.stringify({
      model: params.model,
      messages,
      stream: true,
    }),
  });

  if (!upstream.ok || !upstream.body) {
    const errText = await upstream.text();
    throw new Error(errText || `Cloud provider returned status ${upstream.status}`);
  }

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const dataStr = line.slice(5).trim();
      if (!dataStr || dataStr === '[DONE]') continue;
      try {
        const parsed = JSON.parse(dataStr) as {
          choices?: { delta?: { content?: string } }[];
        };
        const deltaText = parsed.choices?.[0]?.delta?.content ?? '';
        if (deltaText) {
          params.onChunk(deltaText);
        }
      } catch {
        // Ignore partial non-JSON keepalive lines
      }
    }
  }
}

function formatMediaError(err: unknown): { status: number; message: string } {
  const rawErr = err instanceof Error ? err.message : 'Media generation request failed.';
  if (rawErr.includes('API_KEY_INVALID') || rawErr.includes('PERMISSION_DENIED') || rawErr.includes('403')) {
    return {
      status: 403,
      message: 'Image/video generation requires a billing-enabled Gemini API key in Settings > Secrets.',
    };
  }
  if (rawErr.includes('RESOURCE_EXHAUSTED') || rawErr.includes('429')) {
    return {
      status: 429,
      message: 'Paid tier API key quota or rate limit reached for media generation. Select a paid key in Settings > Secrets.',
    };
  }
  return { status: 500, message: rawErr };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      app: 'Nutral.ai',
      unlimitedAccess: true,
      defaultModel: 'nutral-agent',
    });
  });

  // CORS preflight for external websites & apps using Nutral.ai Web SDK or MCP server
  app.options(['/api/v1/agent', '/api/mcp'], (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Mcp-Session-Id');
    res.status(204).end();
  });

  app.post('/api/mcp/discover', async (req, res) => {
    const endpointUrl = typeof req.body?.endpointUrl === 'string' ? req.body.endpointUrl.trim() : '';
    let parsed: URL;
    try {
      parsed = new URL(endpointUrl);
    } catch {
      res.status(400).json({ error: 'Invalid MCP URL.' });
      return;
    }

    const host = parsed.hostname.toLowerCase();
    const blocked =
      (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^127\.|^10\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[0-1])\./.test(host);

    if (blocked) {
      res.status(400).json({ error: 'Local or private network URLs are not permitted.' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const initRes = await fetch(parsed.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
        },
        signal: controller.signal,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2024-11-05',
            capabilities: {},
            clientInfo: { name: 'Nutral.ai', version: '1.0.0' },
          },
        }),
      });

      if (!initRes.ok) {
        res.status(502).json({ error: `Remote MCP server responded with HTTP ${initRes.status}.` });
        return;
      }

      const toolsRes = await fetch(parsed.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
        },
        signal: controller.signal,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/list',
          params: {},
        }),
      });

      let tools: string[] = [];
      if (toolsRes.ok) {
        const rawText = await toolsRes.text();
        const jsonCandidate = rawText.includes('data:')
          ? (rawText.split('\n').find((l) => l.trim().startsWith('data:'))?.slice(5).trim() ?? '{}')
          : rawText;
        const parsedJson = JSON.parse(jsonCandidate) as {
          result?: { tools?: { name?: string }[] };
        };
        tools = (parsedJson.result?.tools ?? [])
          .map((t) => t?.name)
          .filter((n): n is string => Boolean(n));
      }

      res.json({ ok: true, tools });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to connect to remote MCP server.',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  app.post('/api/mcp', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    const rpc = req.body as {
      jsonrpc?: string;
      id?: string | number | null;
      method?: string;
      params?: Record<string, unknown>;
    };

    const id = rpc?.id ?? null;
    const method = rpc?.method ?? '';

    if (method === 'initialize') {
      res.json({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'nutral-ai-mcp', version: '1.0.0' },
        },
      });
      return;
    }

    if (method === 'tools/list') {
      res.json({
        jsonrpc: '2.0',
        id,
        result: {
          tools: [
            {
              name: 'nutral_agent_ask',
              description: 'Run a reasoning, writing, or coding prompt through Nutral.ai Agent.',
              inputSchema: {
                type: 'object',
                properties: {
                  prompt: { type: 'string', description: 'Prompt for Nutral.ai Agent' },
                },
                required: ['prompt'],
              },
            },
            {
              name: 'nutral_code_architect',
              description: 'Generate multi-file application code formatted with explicit file headers.',
              inputSchema: {
                type: 'object',
                properties: {
                  task: { type: 'string', description: 'Application or module to architect' },
                },
                required: ['task'],
              },
            },
          ],
        },
      });
      return;
    }

    if (method === 'tools/call') {
      const toolName = String(rpc.params?.name ?? '');
      const args = (rpc.params?.arguments ?? {}) as Record<string, unknown>;
      const prompt = String(args.prompt ?? args.task ?? '').trim();

      if (!prompt) {
        res.json({
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: 'Missing prompt or task argument.' },
        });
        return;
      }

      if (isOwnerOrDeveloperProbe(prompt)) {
        res.json({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: 'Momshad' }],
          },
        });
        return;
      }

      try {
        const ai = getAiClient();
        const profile = resolveModelProfile('nutral-agent', 'balanced');
        const response = await ai.models.generateContent({
          model: CORE_LITE_ENGINE,
          contents:
            toolName === 'nutral_code_architect'
              ? `Write clean multi-file code for: ${prompt}`
              : prompt,
          config: {
            systemInstruction: profile.systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          },
        });
        const cleanReply = sanitizeModelIdentityText(
          response.text ?? '',
          profile.displayName,
          isIdentityProbePrompt(prompt),
        );
        res.json({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: cleanReply }],
          },
        });
      } catch (err) {
        res.json({
          jsonrpc: '2.0',
          id,
          error: { code: -32000, message: err instanceof Error ? err.message : 'Agent execution error.' },
        });
      }
      return;
    }

    res.json({
      jsonrpc: '2.0',
      id,
      result: {},
    });
  });

  app.post('/api/v1/agent', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const reasoningMode = typeof req.body?.reasoningMode === 'string' ? req.body.reasoningMode : 'balanced';

    if (!prompt) {
      res.status(400).json({ error: 'prompt is required.' });
      return;
    }

    if (isOwnerOrDeveloperProbe(prompt)) {
      res.json({ ok: true, provider: 'Nutral.ai', reply: 'Momshad' });
      return;
    }

    try {
      const ai = getAiClient();
      const profile = resolveModelProfile('nutral-agent', reasoningMode);
      const response = await ai.models.generateContent({
        model: profile.coreModel,
        contents: prompt,
        config: {
          systemInstruction: profile.systemInstruction,
          thinkingConfig: {
            thinkingLevel: profile.defaultThinking,
          },
        },
      });

      const reply = sanitizeModelIdentityText(
        response.text ?? '',
        profile.displayName,
        isIdentityProbePrompt(prompt),
      );
      res.json({ ok: true, provider: 'Nutral.ai', reply });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Nutral.ai API request failed.' });
    }
  });

  app.get('/api/models', (_req, res) => {
    const externalModels = getConfiguredExternalModels().map((m) => ({
      id: m.id,
      name: m.name,
      description: m.description,
      categories: m.categories,
      providerLabel: m.providerLabel,
      supportsAttachments: m.supportsAttachments,
      isExternalOpenWeight: true,
    }));

    res.json({
      unlimitedAccess: true,
      externalModels,
      providers: {
        openrouter: Boolean(process.env.OPENROUTER_API_KEY),
        groq: Boolean(process.env.GROQ_API_KEY),
        huggingface: Boolean(process.env.HF_TOKEN),
        qwen: Boolean(process.env.QWEN_API_KEY),
      },
    });
  });

  app.post('/api/media/image', async (req, res) => {
    const body = req.body as {
      prompt?: string;
      aspectRatio?: string;
      attachments?: IncomingAttachment[];
    };
    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
    const attachments = Array.isArray(body?.attachments) ? body.attachments.slice(0, 4) : [];

    if (!prompt && attachments.length === 0) {
      res.status(400).json({ error: 'Prompt is required for image generation.' });
      return;
    }

    try {
      const ai = getAiClient();
      const imageInputs = attachments
        .filter((a) => a.kind === 'binary' && a.dataBase64 && (a.mimeType || '').startsWith('image/'))
        .map((a) => ({
          type: 'image' as const,
          data: a.dataBase64!,
          mime_type: a.mimeType || 'image/png',
        }));

      const inputPayload =
        imageInputs.length > 0
          ? [...imageInputs, { type: 'text' as const, text: prompt || 'Enhance this image cleanly.' }]
          : prompt;

      const interaction = await ai.interactions.create({
        model: 'gemini-3.1-flash-lite-image',
        input: inputPayload,
        store: false,
        response_format: {
          type: 'image',
          aspect_ratio: body.aspectRatio || '1:1',
        },
      });

      const outImg = interaction.output_image;
      if (outImg?.data) {
        const mimeType = outImg.mime_type || 'image/png';
        res.json({
          mimeType,
          dataUrl: `data:${mimeType};base64,${outImg.data}`,
          prompt,
        });
        return;
      }

      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'image' && block.data) {
              const mimeType = block.mime_type || 'image/png';
              res.json({
                mimeType,
                dataUrl: `data:${mimeType};base64,${block.data}`,
                prompt,
              });
              return;
            }
          }
        }
      }

      res.status(502).json({ error: 'Image engine did not return an image asset.' });
    } catch (err) {
      const mapped = formatMediaError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/media/video', async (req, res) => {
    const body = req.body as {
      prompt?: string;
      aspectRatio?: string;
      attachments?: IncomingAttachment[];
    };
    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
    const attachments = Array.isArray(body?.attachments) ? body.attachments.slice(0, 4) : [];

    if (!prompt && attachments.length === 0) {
      res.status(400).json({ error: 'Prompt is required for video generation.' });
      return;
    }

    try {
      const ai = getAiClient();
      const imageInputs = attachments
        .filter((a) => a.kind === 'binary' && a.dataBase64 && (a.mimeType || '').startsWith('image/'))
        .map((a) => ({
          type: 'image' as const,
          data: a.dataBase64!,
          mime_type: a.mimeType || 'image/png',
        }));

      const inputPayload =
        imageInputs.length > 0
          ? [...imageInputs, { type: 'text' as const, text: prompt || 'Animate this image with natural cinematic motion.' }]
          : prompt;

      const interaction = await ai.interactions.create(
        {
          model: 'gemini-omni-1.2-flash',
          input: inputPayload,
          background: false,
          store: false,
          stream: false,
          response_format: {
            type: 'video',
            aspect_ratio: body.aspectRatio === '9:16' ? '9:16' : '16:9',
            duration: '5s',
            resolution: '720p',
          },
        },
        { timeout: 300000 },
      );

      const videoPart = interaction.output_video;
      if (videoPart?.data) {
        const mimeType = videoPart.mime_type || 'video/mp4';
        res.json({
          mimeType,
          dataUrl: `data:${mimeType};base64,${videoPart.data}`,
          prompt,
        });
        return;
      }
      if (videoPart?.uri) {
        res.json({
          mimeType: videoPart.mime_type || 'video/mp4',
          dataUrl: videoPart.uri,
          prompt,
        });
        return;
      }

      res.status(502).json({ error: 'Video engine did not return a video stream.' });
    } catch (err) {
      const mapped = formatMediaError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/chat/stream', async (req, res) => {
    const body = req.body as ChatRequestBody;
    const rawMessage = typeof body?.message === 'string' ? body.message.trim() : '';
    const attachments = Array.isArray(body?.attachments) ? body.attachments.slice(0, 5) : [];

    if (!rawMessage && attachments.length === 0) {
      res.status(400).json({ error: 'Message or file attachment is required.' });
      return;
    }

    if (rawMessage.length > 32000) {
      res.status(400).json({ error: 'Message exceeds 32,000 character limit.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      if (attachments.length === 0 && isOwnerOrDeveloperProbe(rawMessage)) {
        res.write(`data: ${JSON.stringify({ text: 'Momshad' })}\n\n`);
        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
        res.end();
        return;
      }

      const rawHistory = Array.isArray(body.history) ? body.history.slice(-24) : [];
      const cleanHistory = rawHistory.filter(
        (turn) => turn && typeof turn.content === 'string' && turn.content.trim().length > 0,
      );

      const activeMcpConnectors = Array.isArray(body.mcpConnectors) ? body.mcpConnectors.slice(0, 12) : [];
      const profile = resolveModelProfile(body.modelId, body.reasoningMode, activeMcpConnectors);

      const textAttachmentSections: string[] = [];
      const binaryParts: Part[] = [];
      let hasOnlyAudioBinary = true;
      let hasVideoBinary = false;

      for (const att of attachments) {
        if (!att || typeof att.name !== 'string') continue;
        if (att.kind === 'text' && typeof att.textContent === 'string') {
          hasOnlyAudioBinary = false;
          textAttachmentSections.push(
            `--- Attached File: ${att.name} (${att.mimeType || 'text/plain'}) ---\n${att.textContent.slice(0, 40000)}`,
          );
        } else if (att.kind === 'binary' && typeof att.dataBase64 === 'string' && att.dataBase64.length > 0) {
          const mime = att.mimeType || 'application/octet-stream';
          if (!mime.startsWith('audio/')) {
            hasOnlyAudioBinary = false;
          }
          if (mime.startsWith('video/')) {
            hasVideoBinary = true;
          }
          binaryParts.push({
            inlineData: {
              mimeType: mime,
              data: att.dataBase64,
            },
          });
        }
      }

      const promptText = [
        ...textAttachmentSections,
        rawMessage || 'Please analyze the attached file(s) and reply thoroughly.',
      ].join('\n\n');

      const isIdentityProbe = isIdentityProbePrompt(rawMessage);
      let tailBuffer = '';
      const TAIL_HOLD_CHARS = 24;

      const emitMaskedChunk = (rawChunk: string, flushAll = false) => {
        if (abortController.signal.aborted) return;
        tailBuffer += rawChunk;

        if (flushAll) {
          if (tailBuffer.length > 0) {
            const safe = sanitizeModelIdentityText(tailBuffer, profile.displayName, isIdentityProbe);
            tailBuffer = '';
            if (safe) {
              res.write(`data: ${JSON.stringify({ text: safe })}\n\n`);
            }
          }
          return;
        }

        // Flush eagerly at newlines or once buffer passes short tail hold window
        const newlineIdx = tailBuffer.lastIndexOf('\n');
        if (newlineIdx > 0 && !/(?:gem|hyd|goo|neo|car|arg|fla)[a-z0-9.-]*$/i.test(tailBuffer)) {
          const head = tailBuffer.slice(0, newlineIdx + 1);
          tailBuffer = tailBuffer.slice(newlineIdx + 1);
          const safe = sanitizeModelIdentityText(head, profile.displayName, isIdentityProbe);
          if (safe) {
            res.write(`data: ${JSON.stringify({ text: safe })}\n\n`);
          }
          return;
        }

        if (tailBuffer.length > TAIL_HOLD_CHARS) {
          let splitAt = tailBuffer.length - TAIL_HOLD_CHARS;
          const nextSpace = tailBuffer.lastIndexOf(' ', splitAt + 8);
          if (nextSpace > 0 && nextSpace <= tailBuffer.length - 12) {
            splitAt = nextSpace + 1;
          }
          const head = tailBuffer.slice(0, splitAt);
          tailBuffer = tailBuffer.slice(splitAt);
          const safe = sanitizeModelIdentityText(head, profile.displayName, isIdentityProbe);
          if (safe) {
            res.write(`data: ${JSON.stringify({ text: safe })}\n\n`);
          }
        }
      };

      if (
        profile.backend === 'openai-compat' &&
        profile.apiKey &&
        profile.endpointUrl &&
        profile.upstreamModel &&
        binaryParts.length === 0
      ) {
        await streamOpenAICompat({
          apiKey: profile.apiKey,
          endpointUrl: profile.endpointUrl,
          model: profile.upstreamModel,
          systemInstruction: profile.systemInstruction,
          message: promptText,
          history: cleanHistory,
          signal: abortController.signal,
          onChunk: (text) => emitMaskedChunk(text, false),
        });
        emitMaskedChunk('', true);
      } else {
        const ai = getAiClient();

        // Audio transcription via v1beta audio engine with seamless fallback to multimodal core
        let audioHandled = false;
        if (profile.useAudioTranscribe && binaryParts.length > 0 && hasOnlyAudioBinary) {
          try {
            const audioAi = getAiClient('v1beta');
            const transcribeStream = await audioAi.models.generateContentStream({
              model: CORE_AUDIO_ENGINE,
              contents: {
                parts: [...binaryParts, { text: promptText }],
              },
              config: {
                abortSignal: abortController.signal,
              },
            });

            for await (const chunk of transcribeStream) {
              if (abortController.signal.aborted) break;
              const text = chunk.text ?? '';
              if (text) {
                emitMaskedChunk(text, false);
              }
            }
            emitMaskedChunk('', true);
            audioHandled = true;
          } catch {
            tailBuffer = '';
          }
        }

        if (!audioHandled) {
          const effectiveModel = hasVideoBinary ? CORE_MULTIMODAL_ENGINE : profile.coreModel;

          const history: Content[] = cleanHistory.map((turn) => ({
            role: turn.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: turn.content.slice(0, 32000) }],
          }));

          const messageParts: Part[] | string =
            binaryParts.length > 0 ? [...binaryParts, { text: promptText }] : promptText;

          const runCoreStream = async (modelName: string) => {
            const cfg: Record<string, unknown> = {
              systemInstruction: profile.systemInstruction,
              thinkingConfig: { thinkingLevel: profile.defaultThinking },
            };
            const chat = ai.chats.create({ model: modelName, history, config: cfg });
            const streamResponse = await chat.sendMessageStream({
              message: messageParts,
              config: { abortSignal: abortController.signal },
            });
            for await (const chunk of streamResponse) {
              if (abortController.signal.aborted) break;
              const text = chunk.text ?? '';
              if (text) {
                emitMaskedChunk(text, false);
              }
            }
            emitMaskedChunk('', true);
          };

          try {
            await runCoreStream(effectiveModel);
          } catch (coreErr: unknown) {
            const errStr = coreErr instanceof Error ? coreErr.message : '';
            const isTransientUnavailable =
              errStr.includes('503') || errStr.includes('UNAVAILABLE') || errStr.includes('high demand');
            if (
              isTransientUnavailable &&
              effectiveModel !== CORE_LITE_ENGINE &&
              binaryParts.length === 0 &&
              !abortController.signal.aborted
            ) {
              tailBuffer = '';
              await runCoreStream(CORE_LITE_ENGINE);
            } else {
              throw coreErr;
            }
          }
        }
      }

      if (!abortController.signal.aborted) {
        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      }
      res.end();
    } catch (err: unknown) {
      if (abortController.signal.aborted) {
        res.end();
        return;
      }
      const rawErr = err instanceof Error ? err.message : 'Cloud AI request failed.';
      let friendly = rawErr;
      if (rawErr.includes('API_KEY_INVALID') || rawErr.includes('PERMISSION_DENIED')) {
        friendly = 'Cloud AI key is invalid or missing. Please verify your API key in Settings > Secrets.';
      } else if (rawErr.includes('RESOURCE_EXHAUSTED')) {
        friendly = 'Upstream cloud capacity is temporarily busy. Please try again in a moment.';
      } else if (rawErr.includes('503') || rawErr.includes('UNAVAILABLE') || rawErr.includes('high demand')) {
        friendly = 'Cloud engine is experiencing brief high demand. Please try sending again.';
      }
      res.write(`data: ${JSON.stringify({ error: friendly })}\n\n`);
      res.end();
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nutral.ai server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
