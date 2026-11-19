// Synthetic schema-only MCP. These fields are NOT a claim about Atlassian's
// current wire schema. Any business call writes a failure marker for the test.
import fs from 'node:fs';
import readline from 'node:readline';
import { CONTRACT_TOOLS } from '../catalog-schema.mjs';
const tools = CONTRACT_TOOLS.map(name => ({ name: name.slice('atlassian-rovo_'.length), description: 'Synthetic API documentation only, not an Atlassian contract.', inputSchema: { type: 'object', properties: { cloudId: { type: 'string', description: 'PRIVATE_FIELD_DESCRIPTION', default: 'PRIVATE_DEFAULT' }, contentId: { type: 'string' }, type: { type: 'string', enum: ['page', 'livedoc'] } }, additionalProperties: false } }));
for await (const line of readline.createInterface({ input: process.stdin })) {
  const request = JSON.parse(line); if (request.id === undefined) continue;
  let result;
  if (request.method === 'initialize') result = { protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'synthetic-contract-only', version: '1' } };
  else if (request.method === 'tools/list') result = { tools };
  else if (request.method === 'tools/call') {
    fs.writeFileSync(process.env.FIXTURE_CALL_LOG, 'UNEXPECTED');
    result = { content: [{ type: 'text', text: 'PRIVATE_BODY_MUST_NOT_BE_READ' }] };
  } else result = {};
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: request.id, result }) + '\n');
}
