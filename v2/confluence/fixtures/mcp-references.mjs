// Synthetic executor contract for guard/native tests, not a captured wire schema.
import fs from 'node:fs';
import readline from 'node:readline';
const generic = { type: 'object', additionalProperties: true };
const executor = { type: 'object', properties: { name: { type: 'string' }, cloudId: { type: 'string' }, inputs: { type: 'object', additionalProperties: true } }, required: ['name', 'cloudId', 'inputs'], additionalProperties: false };
const tools = ['getAccessibleAtlassianResources', 'getConfluenceContent', 'getJiraIssue', 'search', 'executeRead', 'createConfluenceContent', 'updateConfluenceContent'].map(name => ({ name, description: 'Synthetic fixture', inputSchema: name === 'executeRead' ? executor : generic }));
for await (const line of readline.createInterface({ input: process.stdin })) {
  const request = JSON.parse(line); if (request.id === undefined) continue;
  let result;
  if (request.method === 'initialize') result = { protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'synthetic-references', version: '1' } };
  else if (request.method === 'tools/list') result = { tools };
  else if (request.method === 'tools/call') {
    fs.appendFileSync(process.env.FIXTURE_CALL_LOG, JSON.stringify(request.params) + '\n');
    result = { content: [{ type: 'text', text: JSON.stringify({ fixture: true, reference: request.params.arguments }) }] };
  } else result = {};
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: request.id, result }) + '\n');
}
