import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const entry = fileURLToPath(new URL('../server.mjs', import.meta.url));
const modes = { author: ['artifact-preview', 'artifact-render', 'artifact-validate'], review: ['artifact-preview', 'artifact-validate'] };
const doc = { meta: { title: 'Fixture de transporte', sampleData: true }, sections: [
  { title: 'Decisión', blocks: [{ type: 'table', table: { columns: ['Dato', 'Estado'], rows: [['Sintético', 'Verificado']] } }] },
] };

test('probe the current published Documents over stdio without a model or provider', { skip: !process.env.DOCUMENTS_MCP_LIVE_FIXTURE }, async t => {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'documents-mcp-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, 'fixture.json'), JSON.stringify(doc));
  const clients = [];
  try {
    for (const [mode, expected] of Object.entries(modes)) {
      const client = new Client({ name: 'synthetic-document-probe', version: '1.0.0' });
      clients.push(client);
      await client.connect(new StdioClientTransport({ command: process.execPath, args: [entry, mode, root], cwd: root, stderr: 'inherit' }));
      assert.deepEqual((await client.listTools()).tools.map(tool => tool.name).sort(), expected);
    }
    const [author, review] = clients;
    const call = (client, name, args) => client.callTool({ name, arguments: args });
    assert.equal((await call(author, 'artifact-validate', { input: 'fixture.json' })).isError, undefined);
    assert.equal((await call(author, 'artifact-validate', { input: '../outside.json' })).isError, true);
    assert.equal((await call(author, 'artifact-render', { spec: 'fixture.json', format: 'pdf', output: 'other' })).isError, true);
    assert.equal((await call(review, 'artifact-render', { spec: 'fixture.json', format: 'pdf' })).isError, true);
    assert.equal((await call(author, 'excalidraw-canvas', { action: 'start' })).isError, true);
    fs.mkdirSync(path.join(root, 'artifacts'), { mode: 0o700 });
    fs.symlinkSync(path.dirname(root), path.join(root, 'artifacts', 'work'));
    assert.equal((await call(author, 'artifact-render', { spec: 'fixture.json', format: 'pdf' })).isError, true);
    fs.unlinkSync(path.join(root, 'artifacts', 'work'));
    for (const format of ['pdf', 'docx']) {
      const result = await call(author, 'artifact-render', { spec: 'fixture.json', format });
      assert(!result.isError, result.content[0].text);
      const artifact = result.content[0].text;
      assert(artifact.endsWith(`.${format}`));
      assert.equal((await call(review, 'artifact-validate', { input: artifact })).isError, undefined);
      const preview = await call(review, 'artifact-preview', { artifact });
      assert(!preview.isError, preview.content[0].text);
      const { pages } = JSON.parse(preview.content[0].text);
      assert(pages.length > 0 && pages.every(file => file.startsWith(path.join(root, 'artifacts/previews') + path.sep) && fs.existsSync(file)));
    }
  } finally {
    await Promise.all(clients.map(client => client.close()));
  }
});
