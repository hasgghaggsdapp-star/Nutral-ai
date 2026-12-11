import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMcpServerConfigSnippet,
  buildWebIntegrationSnippet,
  validateMcpEndpointUrl,
} from './mcpLogic';

test('validateMcpEndpointUrl accepts public https endpoints and blocks private SSRF hosts', () => {
  const ok = validateMcpEndpointUrl('https://mcp.example.com/v1/mcp');
  assert.equal(ok.valid, true);
  assert.equal(ok.normalized, 'https://mcp.example.com/v1/mcp');

  assert.equal(validateMcpEndpointUrl('http://127.0.0.1:8080/mcp').valid, false);
  assert.equal(validateMcpEndpointUrl('http://localhost:3000/mcp').valid, false);
  assert.equal(validateMcpEndpointUrl('https://169.254.169.254/latest').valid, false);
  assert.equal(validateMcpEndpointUrl('not-a-url').valid, false);
});

test('integration snippet builders include live origin URL', () => {
  const web = buildWebIntegrationSnippet('https://nutral.example.com/');
  assert.equal(web.includes('https://nutral.example.com/api/v1/agent'), true);

  const mcpJson = buildMcpServerConfigSnippet('https://nutral.example.com');
  const parsed = JSON.parse(mcpJson) as { mcpServers: { 'nutral-ai': { url: string } } };
  assert.equal(parsed.mcpServers['nutral-ai'].url, 'https://nutral.example.com/api/mcp');
});
