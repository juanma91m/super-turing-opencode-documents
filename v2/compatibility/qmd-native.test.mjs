import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { documentsContribution } from '../general.mjs';
import { selectDocumenter } from '../documenter/preflight.mjs';
import { prepareGeneral, generalEnvironment } from '../../../opencode-stack/v2/general/profile.mjs';
import { officialRuntime } from '../../../opencode-stack/v2/general/lifecycle.mjs';
import { startOwnedServer, until } from '../../../opencode-stack/v2/general/owned-server.mjs';
import { decodeList } from '../../../opencode-stack/v2/general/audit.mjs';

const unpack = value => { if (typeof value === 'string') { try { return unpack(JSON.parse(value)); } catch { return value; } } if (Array.isArray(value)) return unpack(value[0]); if (value?.text !== undefined) return unpack(value.text); if (value?.content !== undefined && !value.error) return unpack(value.content); return value; };
test('official2.2.7 gives static QMD to Documenter, not master-dev, with explicit permission, refusal/recheck and unchanged sources', async t => {
  const root = fs.mkdtempSync('/tmp/opencode/qmd-native-'); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const project = path.join(root, 'project'), control = path.join(root, 'control'), input = path.join(project, 'artifact-studio/source'); fs.mkdirSync(input, { recursive: true }); fs.mkdirSync(control);
  const owner = new URL('../../documents/templates/trabajo-practico/', import.meta.url).pathname;
  const source = path.join(input, 'source.qmd'); fs.copyFileSync(path.join(owner, 'template.qmd'), source); fs.copyFileSync(path.join(owner, 'style.typ'), path.join(input, 'style.typ'));
  const original = fs.readFileSync(source); const unsafe = path.join(input, 'unsafe.qmd'); fs.writeFileSync(unsafe, original.toString().replace('lang: es', 'lang: es\nfilters: [MUST_NOT_RUN.lua]'));
  const changed = path.join(input, 'changed.qmd'); fs.writeFileSync(changed, original);
  fs.writeFileSync(path.join(control, 'package.json'), '{"type":"module"}'); fs.writeFileSync(path.join(control, 'index.ts'), 'import {Plugin} from "@opencode/plugin";export default Plugin.define({id:"fixture.qmd",async setup(ctx){await ctx.session.hook("title",e=>{e.result="Static QMD fixture"})}});');
  const trace = new Map(); let error, calls = 0, server;
  const mock = http.createServer(async (request, response) => {
    try {
      let raw = ''; for await (const bytes of request) raw += bytes; const body = JSON.parse(raw); calls++;
      const kind = JSON.stringify(body.messages.filter(row => row.role === 'user').at(-1)).match(/QCASE_([A-Z]+)/)?.[1]; assert(kind);
      const outputs = body.messages.filter(row => row.role === 'tool' && row.tool_call_id === kind).map(row => unpack(row.content)); const tool = !outputs.length; trace.set(kind, { finished: !tool, outputs });
      response.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const emit = (delta, finish_reason = null) => response.write('data: ' + JSON.stringify({ id: 'static-qmd-fixture', object: 'chat.completion.chunk', created: 1, model: 'mock', choices: [{ index: 0, delta, finish_reason }] }) + '\n\n');
      emit(tool ? { role: 'assistant', tool_calls: [{ index: 0, id: kind, type: 'function', function: { name: 'document-qmd', arguments: JSON.stringify({ source: kind === 'UNSAFE' ? unsafe : kind === 'CHANGE' ? changed : source, template: 'trabajo-practico', name: ['ALLOW', 'REPEAT'].includes(kind) ? 'public-fixture' : kind.toLowerCase(), editable: 'none' }) } }] } : { role: 'assistant', content: 'FIXTURE_DONE' });
      emit({}, tool ? 'tool_calls' : 'stop'); response.end('data: [DONE]\n\n');
    } catch { error = 'Static QMD mock failed; bodies suppressed'; response.writeHead(500); response.end('Fixture failure'); }
  });
  await new Promise(resolve => mock.listen(0, '127.0.0.1', resolve));
  try {
    const binding = selectDocumenter(os.homedir(), path.join(os.homedir(), '.config/opencode'));
    const plan = prepareGeneral(path.join(root, 'profile'), { project, mock: 'http://127.0.0.1:' + mock.address().port + '/v1', plugins: [control], contributions: [documentsContribution({ binding, compatibilityPrototype: true })] });
    assert.equal(plan.componentMetadata.documents.tools, 10); assert.equal(plan.componentMetadata.documents.compatibilityPrototype, true);
    const access = plan.document.plugins.find(plugin => typeof plugin === 'object' && plugin.package.endsWith('/general/plugins/access')).options;
    assert.deepEqual(access.toolActors['document-qmd'], ['documenter']);
    server = await startOwnedServer(officialRuntime(path.join(os.homedir(), '.local/share/opencode-v2-clean')).binary, plan, generalEnvironment);
    const execute = async (kind, agent, permissions) => {
      const created = await server.request('POST', '/api/session', { agent, title: 'Synthetic static QMD ' + kind, location: { directory: project }, model: { providerID: 'workshop-mock', id: 'mock' }, permissions }); assert.equal(created.status, 200); const id = created.value.data.id;
      await server.request('POST', '/api/session/' + id + '/prompt', { text: 'QCASE_' + kind + '\nOnly the explicit public fixture; no remote or new code execution.' });
      if (['REJECT', 'CHANGE'].includes(kind)) {
        const pending = await until(async () => decodeList((await server.request('GET', '/api/session/' + id + '/permission')).value)[0], 'Static QMD publish permission'); assert.equal(pending.action, 'document-qmd-publish');
        if (kind === 'CHANGE') fs.appendFileSync(changed, '\nDeliberate fixture edit during approval.\n');
        await server.request('POST', '/api/session/' + id + '/permission/' + pending.id + '/reply', { decision: kind === 'REJECT' ? 'reject' : 'once', message: 'Synthetic permission response' });
      }
      await until(async () => { if (error) throw new Error(error); return trace.get(kind)?.finished && (await server.request('GET', '/api/session/' + id + '/context')).value.data.at(-1)?.type === 'idle'; }, kind, 60000);
      return trace.get(kind).outputs[0];
    };
    const allow = [{ action: 'document-qmd-publish', resource: '*', effect: 'allow' }];
    const result = await execute('ALLOW', 'documenter', allow); assert(!result.error, JSON.stringify(result)); assert.equal(result.kind, 'static-qmd-publication'); assert.equal(result.visualQa, 'pending-independent-review'); assert.deepEqual(fs.readFileSync(source), original); assert.deepEqual(fs.readFileSync(path.join(result.output, 'source/source.qmd')), original);
    const pdf = path.join(result.output, 'public-fixture.pdf'), before = fs.readFileSync(pdf);
    for (const [kind, agent, permissions] of [['REPEAT', 'documenter', allow], ['DENY', 'documenter', [{ action: 'document-qmd-publish', resource: '*', effect: 'deny' }]], ['REJECT', 'documenter', []], ['CHANGE', 'documenter', []], ['UNSAFE', 'documenter', allow], ['ACTOR', 'master-dev', [{ action: 'document-qmd', resource: '*', effect: 'allow' }, ...allow]]]) assert((await execute(kind, agent, permissions)).error, kind);
    assert.deepEqual(fs.readFileSync(pdf), before); assert.equal(calls, 14, 'Only explicit task/operator fixture turns, no hidden inference');
    for (const name of ['deny', 'reject', 'change', 'unsafe', 'actor']) assert(!fs.existsSync(path.join(project, 'artifact-studio/artifacts/output/' + name + '-qmd')));
    const agents = (await server.request('GET', '/api/agent')).value.data;
    const doc = agents.find(item => item.id === 'documenter'); assert.equal(doc.permissions.filter(rule => rule.action === 'shell').at(-1).effect, 'deny'); assert.equal(doc.permissions.filter(rule => rule.action === 'document-qmd-publish').at(-1).effect, 'ask');
  } finally { await server?.close(); mock.closeAllConnections(); await new Promise(resolve => mock.close(resolve)); }
});
