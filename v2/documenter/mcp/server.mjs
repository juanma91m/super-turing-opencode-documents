import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL, fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js';

const identity = { name: 'super-turing-documents', version: '0.1.0' };
const allowed = {
  author: ['artifact-validate', 'artifact-preview', 'artifact-render'],
  review: ['artifact-validate', 'artifact-preview'],
};

function trustedFile(file) {
  const stat = fs.lstatSync(file);
  assert(fs.realpathSync(file) === file && stat.isFile() && stat.uid === process.getuid() &&
    !(stat.mode & 0o022), 'Expected an owned, non-writable-by-others managed asset');
  return file;
}

export function publishedDocuments(home) {
  const pointer = path.join(home, '.local/state/opencode-stack/install/current.json');
  const { generation } = JSON.parse(fs.readFileSync(trustedFile(pointer), 'utf8'));
  assert(typeof generation === 'string' && path.isAbsolute(generation) && fs.realpathSync(generation) === generation &&
    fs.statSync(generation).uid === process.getuid(), 'Expected an owned managed generation');
  trustedFile(path.join(generation, 'complete.json'));
  const profile = path.join(generation, 'profiles/private');
  const config = JSON.parse(fs.readFileSync(trustedFile(path.join(profile, 'home/.config/opencode/opencode.json')), 'utf8'));
  const source = path.join(generation, 'sources/super-turing-opencode-documents');
  const published = path.join(profile, 'bundle/documents/v2/documenter');
  const matches = config.plugins.filter(x => x?.package === path.join(published, 'plugins/native'));
  assert(matches.length === 1 && matches[0].options?.delegationMode === 'composed', 'Expected the published Documents contribution');
  const { binding, definitions } = matches[0].options;
  assert(binding?.source === source && binding.home === home && binding.studio === path.join(source, 'artifact-studio') &&
    Array.isArray(definitions), 'Published Documents binding differs');
  const guards = config.plugins.filter(x => x?.package?.endsWith('/general/plugins/access'));
  assert(guards.length === 1 && guards[0].options?.pinned, 'Missing managed integrity policy');
  for (const name of ['runtime.mjs', 'commands.mjs']) {
    const file = trustedFile(path.join(published, name));
    const actual = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    assert(actual === guards[0].options.pinned[file], 'Managed Documents runtime differs from its integrity pin');
  }
  return { binding, definitions, runtime: path.join(published, 'runtime.mjs') };
}

// The owner's runtime creates derivatives beside the declared output directories.
// Refuse aliases there; checking only the input/output arguments would miss
// existing symlinks in generated paths such as artifacts/work.
function checkArtifacts(root) {
  const queue = [path.join(root, 'artifacts')];
  let inspected = 0;
  while (queue.length) {
    const file = queue.pop();
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    if (!stat) continue;
    assert(++inspected <= 10000, 'Use a smaller document workspace');
    assert(stat.uid === process.getuid() && !(stat.mode & 0o022), 'Unsafe artifact tree ownership or mode');
    if (stat.isDirectory()) for (const name of fs.readdirSync(file)) queue.push(path.join(file, name));
    else assert(stat.isFile() && stat.nlink === 1, 'Artifact tree must not contain aliases or special files');
  }
}

export function makeServer({ root, mode, definitions, runtime }) {
  assert(path.isAbsolute(root) && root !== '/' && root !== os.homedir() &&
    fs.realpathSync(root) === root && fs.statSync(root).isDirectory(), 'Expected one explicit, physical document workspace');
  const workspace = fs.statSync(root);
  assert(workspace.uid === process.getuid() && !(workspace.mode & 0o022), 'Document workspace must be owned and not writable by others');
  assert(Object.hasOwn(allowed, mode), 'Expected author or review mode');
  const ajv = new Ajv2020({ strict: false, validateFormats: false, unicodeRegExp: true });
  const tools = new Map(allowed[mode].map(name => {
    const matches = definitions.filter(item => item.name === name);
    assert(matches.length === 1 && matches[0].input?.type === 'object', 'Published document tool schema is missing or changed');
    const publicTool = matches[0];
    const inputSchema = { ...publicTool.input, additionalProperties: false,
      properties: { ...publicTool.input.properties } };
    if (Object.hasOwn(inputSchema.properties, 'output')) {
      inputSchema.properties.output = { type: 'string', const: name === 'artifact-render' ? 'artifacts/output' : 'artifacts/previews' };
    }
    return [name, { definition: { name, description: publicTool.description, inputSchema }, validate: ajv.compile(inputSchema) }];
  }));
  const server = new Server(identity, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: [...tools.values()].map(x => x.definition) }));
  let busy = false;
  server.setRequestHandler(CallToolRequestSchema, async ({ params }, { signal }) => {
    const error = text => ({ isError: true, content: [{ type: 'text', text }] });
    const tool = tools.get(params.name);
    if (!tool || !tool.validate(params.arguments ?? {})) return error('Tool or arguments not allowed by this publication profile.');
    if (busy) return error('Wait for the current document operation to finish.');
    busy = true;
    try {
      checkArtifacts(root);
      const text = await runtime.execute(params.name, params.arguments ?? {}, signal);
      return { content: [{ type: 'text', text }] };
    } catch (cause) {
      return error(cause?.message ?? 'Local publication failed.');
    } finally {
      busy = false;
    }
  });
  return server;
}

async function main([mode, root, ...extra]) {
  assert(extra.length === 0 && typeof root === 'string' && Object.hasOwn(allowed, mode), 'Usage: node server.mjs (author|review) /physical/workspace');
  process.umask(0o077);
  const { binding, definitions, runtime: module } = publishedDocuments(os.homedir());
  const { createRuntime } = await import(pathToFileURL(module).href);
  const runtime = createRuntime(binding, root, path.join(root, 'artifacts/work'));
  const server = makeServer({ root, mode, definitions, runtime });
  await server.connect(new StdioServerTransport());
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => { console.error(`Documents MCP: ${error.message}`); process.exitCode = 1; });
}
