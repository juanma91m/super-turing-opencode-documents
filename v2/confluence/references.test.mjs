import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { referenceInput, supportedReferenceExecutor, registerConfluenceReferences, REFERENCE_EXECUTOR } from './references.mjs';
import { editReadInput } from './wire-contract.mjs';
import { documentsContribution } from '../general.mjs';
import { selectDocumenter } from '../documenter/preflight.mjs';
import { ticketingContribution } from '../../../super-turing-opencode-ticketing/v2/general.mjs';
import { prepareGeneral, generalEnvironment } from '../../../opencode-stack/v2/general/profile.mjs';
import { officialRuntime } from '../../../opencode-stack/v2/general/lifecycle.mjs';
import { startOwnedServer, until } from '../../../opencode-stack/v2/general/owned-server.mjs';
import { decodeList } from '../../../opencode-stack/v2/general/audit.mjs';

const backendSchema = { type: 'object', properties: { name: { type: 'string' }, cloudId: { type: 'string' }, inputs: { type: 'object', additionalProperties: true } }, required: ['name', 'cloudId', 'inputs'], additionalProperties: false };
test('reference request construction is closed and edit bases use draft only for classic pages', () => {
  assert.deepEqual(referenceInput({ operation: 'guide-create', cloudId: 'site' }), { name: 'getContentFormatGuide', cloudId: 'site', inputs: { toolName: 'createConfluencePage' } });
  assert.deepEqual(referenceInput({ operation: 'guide-update', cloudId: 'site' }).inputs, { toolName: 'updateConfluencePage' });
  assert.deepEqual(referenceInput({ operation: 'space', cloudId: 'site', spaceIdOrKey: '123' }).inputs, { spaceIdOrKey: '123' });
  assert.deepEqual(referenceInput({ operation: 'space', cloudId: 'example.atlassian.net', spaceIdOrKey: 'TEAM' }).inputs, { spaceIdOrKey: 'TEAM' });
  assert.equal(referenceInput({ operation: 'guide-create', cloudId: 'https://example.atlassian.net' }).cloudId, 'https://example.atlassian.net');
  for (const input of [{ operation: 'delete', cloudId: 'site' }, { operation: 'space', cloudId: 'site', spaceIdOrKey: '' }, { operation: 'guide-create', cloudId: '' }, { operation: 'guide-create', cloudId: 'site', spaceIdOrKey: '1' }, { operation: 'guide-create', cloudId: 'site', inputs: { name: 'getJiraIssue' } }]) assert.throws(() => referenceInput(input));
  const profile = { observedInputProfileMatched: true, knownReadRequestFields: true };
  assert.equal(editReadInput(profile, 'site', '123', 'page').draft, true);
  assert.equal(Object.hasOwn(editReadInput(profile, 'site', '123', 'live_doc'), 'draft'), false);
  assert.throws(() => editReadInput(profile, 'site', '123', 'blogpost'));
});
test('missing/unknown backend signatures, unauthorized actors and permission denial never invoke original MCP executor', async () => {
  assert(supportedReferenceExecutor(backendSchema));
  const observed={...backendSchema,properties:{...backendSchema.properties,name:{type:'string',minLength:1,maxLength:512},inputs:{type:'object',additionalProperties:{}},responseFields:{type:'array',items:{type:'string',maxLength:256},maxItems:50},view:{type:'string'}},required:['name']};
  assert(supportedReferenceExecutor(observed),'Actual Rovo metadata has optional output selectors and name constraints; fixed calls remain compatible');
  assert(!supportedReferenceExecutor({...observed,required:['name','view']}));
  assert.throws(()=>referenceInput({operation:'guide-create',cloudId:'site',view:'arbitrary'}));
  for (const change of [{ ...backendSchema, required: ['unknown'] }, { ...backendSchema, minProperties: 4 }, { ...backendSchema, properties: { ...backendSchema.properties, inputs: { type: 'object', required: ['arbitrary'] } } }, { ...backendSchema, properties: { ...backendSchema.properties, name: { type: 'string', enum: ['anything'] } } }]) assert(!supportedReferenceExecutor(change));
  let calls = 0, wrapped, reject = false;
  const ctx = { options: { confluenceReferences: { version: 1 } }, permission: { assert: async () => { if (reject) throw new Error('Synthetic rejected'); } }, tool: { transform: async callback => callback({ get: () => ({ input: backendSchema, execute: async value => { calls++; return { content: JSON.stringify(value) }; } }), update: (_name, callback) => { wrapped = { options: { codemode: false } }; callback(wrapped); } }) } };
  await registerConfluenceReferences(ctx);
  const context = { agent: 'documenter', sessionID: 'ses_fixture', messageID: 'msg_fixture', id: 'call_fixture' };
  const input = { operation: 'guide-create', cloudId: 'site' };
  await assert.rejects(() => wrapped.execute(input, { ...context, agent: 'master-dev' }), /Documenter/);
  reject = true; await assert.rejects(() => wrapped.execute(input, context), /rejected/); assert.equal(calls, 0);
  reject = false; await wrapped.execute(input, context); assert.equal(calls, 1);
  let removed;
  ctx.tool.transform = async callback => callback({ get: () => ({ input: {}, execute: async () => { calls++; } }), remove: name => { removed=name; }, update: () => assert.fail('Unsupported backend must not appear ready') });
  await registerConfluenceReferences(ctx);assert.equal(removed,REFERENCE_EXECUTOR);assert.equal(calls,1);
});

const unpack = value => { if (typeof value === 'string') { try { return unpack(JSON.parse(value)); } catch { return value; } } if (Array.isArray(value)) return unpack(value[0]); if (value?.text !== undefined) return unpack(value.text); if (value?.content !== undefined && !value.error) return unpack(value.content); return value; };
test('native narrowed reference reads work only for Documenter and do not expose general executor or writer', async t => {
  const root = fs.mkdtempSync('/tmp/opencode/confluence-reference-test-'); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const project = path.join(root, 'project'), control = path.join(root, 'control'), calls = path.join(root, 'mcp-calls.jsonl'); fs.mkdirSync(project); fs.mkdirSync(control);
  fs.writeFileSync(path.join(control, 'package.json'), '{"type":"module"}'); fs.writeFileSync(path.join(control, 'index.ts'), 'import {Plugin} from "@opencode/plugin";export default Plugin.define({id:"fixture.reference",async setup(ctx){await ctx.session.hook("title",e=>{e.result="Reference fixture"})}});');
  const trace = new Map(); let error, host;
  const model = http.createServer(async (request, response) => {
    try {
      let raw = ''; for await (const bytes of request) raw += bytes; const body = JSON.parse(raw), kind = JSON.stringify(body.messages.filter(row => row.role === 'user').at(-1)).match(/RCASE_([A-Z]+)/)?.[1]; assert(kind);
      const outputs = body.messages.filter(row => row.role === 'tool' && row.tool_call_id === kind).map(row => unpack(row.content)); trace.set(kind, { finished: outputs.length > 0, outputs });
      const name = kind === 'WRITE' ? 'atlassian-rovo_updateConfluenceContent' : REFERENCE_EXECUTOR;
      const input = kind === 'ESCAPE' ? { name: 'getJiraIssue', inputs: { issueIdOrKey: 'NEVER' }, cloudId: 'site' } : { operation: kind === 'SPACE' ? 'space' : kind === 'GUIDEUPDATE' ? 'guide-update' : 'guide-create', cloudId: 'site', ...(kind === 'SPACE' ? { spaceIdOrKey: 'TEAM' } : {}) };
      response.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const delta = outputs.length ? { role: 'assistant', content: 'FIXTURE_DONE' } : { role: 'assistant', tool_calls: [{ index: 0, id: kind, type: 'function', function: { name, arguments: JSON.stringify(input) } }] };
      response.end('data: ' + JSON.stringify({ id: 'reference-fixture', object: 'chat.completion.chunk', created: 1, model: 'mock', choices: [{ index: 0, delta, finish_reason: outputs.length ? 'stop' : 'tool_calls' }] }) + '\n\ndata: [DONE]\n\n');
    } catch { error = 'Synthetic reference provider failed; bodies suppressed'; response.writeHead(500); response.end('Fixture failure'); }
  });
  await new Promise(resolve => model.listen(0, '127.0.0.1', resolve));
  try {
    const binding = selectDocumenter(os.homedir(), path.join(os.homedir(), '.config/opencode'));
    const server = { type: 'local', command: [process.execPath, new URL('./fixtures/mcp-references.mjs', import.meta.url).pathname], environment: { FIXTURE_CALL_LOG: calls }, codemode: false };
    const p = prepareGeneral(path.join(root, 'profile'), { project, mock: 'http://127.0.0.1:' + model.address().port + '/v1', plugins: [control], contributions: [ticketingContribution({ server, confluenceReferences: true }), documentsContribution({ binding, confluenceReferences: true })] });
    const access = p.document.plugins.find(item => typeof item === 'object' && item.package.endsWith('/general/plugins/access')).options;
    assert.deepEqual(access.toolActors[REFERENCE_EXECUTOR], ['documenter']);
    host = await startOwnedServer(officialRuntime(path.join(os.homedir(), '.local/share/opencode-v2-clean')).binary, p, generalEnvironment);
    const execute = async (kind, agent = 'documenter', permissions = []) => {
      const created = await host.request('POST', '/api/session', { agent, title: 'Synthetic reference ' + kind, location: { directory: project }, model: { providerID: 'workshop-mock', id: 'mock' }, permissions }); assert.equal(created.status, 200); const id = created.value.data.id;
      await host.request('POST', '/api/session/' + id + '/prompt', { text: 'RCASE_' + kind + '\nOnly a simulated reference read; no real site/content.' });
      if (kind === 'REJECT') {
        const pending = await until(async () => decodeList((await host.request('GET', '/api/session/' + id + '/permission')).value)[0], 'Reference read permission'); assert.equal(pending.action, 'document-confluence-reference-read');
        await host.request('POST', '/api/session/' + id + '/permission/' + pending.id + '/reply', { decision: 'reject', message: 'Synthetic rejection' });
      }
      await until(() => { if (error) throw new Error(error); return trace.get(kind)?.finished; }, kind, 30000); return trace.get(kind).outputs[0];
    };
    for (const kind of ['GUIDE', 'GUIDEUPDATE', 'SPACE']) assert(!(await execute(kind)).error, kind);
    assert((await execute('REJECT', 'documenter', [{ action: 'document-confluence-reference-read', resource: '*', effect: 'ask' }])).error);
    assert((await execute('ESCAPE')).error);
    assert((await execute('ACTOR', 'master-dev', [{ action: REFERENCE_EXECUTOR, resource: '*', effect: 'allow' }, { action: 'document-confluence-reference-read', resource: '*', effect: 'allow' }])).error);
    assert((await execute('WRITE')).error);
    const rows = fs.readFileSync(calls, 'utf8').trim().split('\n').map(JSON.parse); assert.equal(rows.length, 3);
    assert.deepEqual(rows.map(row => row.arguments.name), ['getContentFormatGuide', 'getContentFormatGuide', 'getConfluenceSpace']); assert(rows.every(row => row.name === 'executeRead'));
  } finally { await host?.close(); model.closeAllConnections(); await new Promise(resolve => model.close(resolve)); }
});

test('V1 native create/update ask permissions are restored only for Documenter without a custom publication protocol', async t => {
  const root = fs.mkdtempSync('/tmp/opencode/confluence-v1-writes-'); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const project = path.join(root, 'project'), control = path.join(root, 'control'), calls = path.join(root, 'mcp-calls.jsonl'); fs.mkdirSync(project); fs.mkdirSync(control);
  fs.writeFileSync(path.join(control, 'package.json'), '{"type":"module"}'); fs.writeFileSync(path.join(control, 'index.ts'), 'import {Plugin} from "@opencode/plugin";export default Plugin.define({id:"fixture.native-writes",async setup(ctx){await ctx.session.hook("title",e=>{e.result="Native parity fixture"})}});');
  const create = 'atlassian-rovo_createConfluenceContent', update = 'atlassian-rovo_updateConfluenceContent';
  const payload = kind => kind === 'UPDATE' || kind === 'ACTOR' ? { cloudId: 'site', contentId: '123', snapshotToken: 'synthetic-draft-token', body: { format: 'html', value: '<p>Updated synthetic page</p>' } } : { cloudId: 'site', parent: { parentContentId: '123' }, contentType: 'page', title: 'Synthetic page', body: { format: 'html', value: '<p>Synthetic page</p>' } };
  const trace = new Map(); let providerError, host;
  const model = http.createServer(async (request, response) => {
    try {
      let raw = ''; for await (const bytes of request) raw += bytes; const body = JSON.parse(raw), kind = JSON.stringify(body.messages.filter(row => row.role === 'user').at(-1)).match(/WCASE_([A-Z]+)/)?.[1]; assert(kind);
      const outputs = body.messages.filter(row => row.role === 'tool' && row.tool_call_id === kind).map(row => unpack(row.content)); trace.set(kind, { finished: outputs.length > 0, outputs });
      const delta = outputs.length ? { role: 'assistant', content: 'FIXTURE_DONE' } : { role: 'assistant', tool_calls: [{ index: 0, id: kind, type: 'function', function: { name: kind === 'UPDATE' || kind === 'ACTOR' ? update : create, arguments: JSON.stringify(payload(kind)) } }] };
      response.writeHead(200, { 'Content-Type': 'text/event-stream' }); response.end('data: ' + JSON.stringify({ id: 'native-write-parity', object: 'chat.completion.chunk', created: 1, model: 'mock', choices: [{ index: 0, delta, finish_reason: outputs.length ? 'stop' : 'tool_calls' }] }) + '\n\ndata: [DONE]\n\n');
    } catch { providerError = 'Synthetic native writer provider failed; payloads suppressed'; response.writeHead(500); response.end('Fixture failure'); }
  });
  await new Promise(resolve => model.listen(0, '127.0.0.1', resolve));
  try {
    const binding = selectDocumenter(os.homedir(), path.join(os.homedir(), '.config/opencode'));
    const server = { type: 'local', command: [process.execPath, new URL('./fixtures/mcp-references.mjs', import.meta.url).pathname], environment: { FIXTURE_CALL_LOG: calls }, codemode: false };
    const p = prepareGeneral(path.join(root, 'profile'), { project, mock: 'http://127.0.0.1:' + model.address().port + '/v1', plugins: [control], contributions: [ticketingContribution({ server, confluenceReferences: true, confluenceWrites: true }), documentsContribution({ binding, confluenceReferences: true, confluenceWrites: true })] });
    const access = p.document.plugins.find(item => typeof item === 'object' && item.package.endsWith('/general/plugins/access')).options;
    for (const name of [create, update]) assert.deepEqual(access.toolActors[name], ['documenter']);
    host = await startOwnedServer(officialRuntime(path.join(os.homedir(), '.local/share/opencode-v2-clean')).binary, p, generalEnvironment);
    const execute = async (kind, agent = 'documenter', permissions = []) => {
      const created = await host.request('POST', '/api/session', { agent, title: 'Synthetic native ' + kind, location: { directory: project }, model: { providerID: 'workshop-mock', id: 'mock' }, permissions }); assert.equal(created.status, 200); const id = created.value.data.id;
      await host.request('POST', '/api/session/' + id + '/prompt', { text: 'WCASE_' + kind + '\nTransport/permission test on a simulated MCP, not real publication or semantic QA.' });
      if (kind !== 'ACTOR') {
        const permission = await until(async () => decodeList((await host.request('GET', '/api/session/' + id + '/permission')).value)[0], 'Original native write approval');
        assert.equal(permission.action, kind === 'UPDATE' ? update : create);
        await host.request('POST', '/api/session/' + id + '/permission/' + permission.id + '/reply', { decision: kind === 'REJECT' ? 'reject' : 'once', message: 'Synthetic transport approval only' });
      }
      await until(() => { if (providerError) throw new Error(providerError); return trace.get(kind)?.finished; }, kind, 30000); return trace.get(kind).outputs[0];
    };
    assert(!(await execute('CREATE')).error); assert(!(await execute('UPDATE')).error); assert((await execute('REJECT')).error);
    assert((await execute('ACTOR', 'master-dev', [{ action: update, resource: '*', effect: 'allow' }])).error);
    const rows = fs.readFileSync(calls, 'utf8').trim().split('\n').map(JSON.parse); assert.equal(rows.length, 2);
    assert.equal(rows[0].name, 'createConfluenceContent'); assert.deepEqual(rows[0].arguments, payload('CREATE'));
    assert.equal(rows[1].name, 'updateConfluenceContent'); assert.deepEqual(rows[1].arguments, payload('UPDATE'));
    assert(!rows.some(row => 'approvalId' in row.arguments || 'phase' in row.arguments), 'No invented prepare/commit protocol');
  } finally { await host?.close(); model.closeAllConnections(); await new Promise(resolve => model.close(resolve)); }
});
