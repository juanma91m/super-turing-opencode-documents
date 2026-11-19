import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { documentsContribution } from '../general.mjs';
import { selectDocumenter } from '../documenter/preflight.mjs';
import { createRuntime } from '../documenter/runtime.mjs';
import { prepareGeneral, generalEnvironment } from '../../../opencode-stack/v2/general/profile.mjs';
import { officialRuntime } from '../../../opencode-stack/v2/general/lifecycle.mjs';
import { startOwnedServer, until } from '../../../opencode-stack/v2/general/owned-server.mjs';
import { decodeList } from '../../../opencode-stack/v2/general/audit.mjs';

const unpack = value => { if (typeof value === 'string') { try { return unpack(JSON.parse(value)); } catch { return value; } } if (Array.isArray(value)) return unpack(value[0]); if (value?.text !== undefined) return unpack(value.text); if (value?.content !== undefined && !value.error) return unpack(value.content); return value; };
test('official2.2.7 publishes a real ODT companion with all pages, bounded permissions and no shell/remote/overwrite', async t => {
  const root = fs.mkdtempSync('/tmp/opencode/documents-editable-');
  t.after(() => { if (process.env.KEEP_DOCUMENTS_ODT_FIXTURE === '1') console.log(JSON.stringify({ publicFixtureEvidence: root, independentVisualQaClaimed: false })); else fs.rmSync(root, { recursive: true, force: true }); });
  const project = path.join(root, 'project'), control = path.join(root, 'control'); fs.mkdirSync(project); fs.mkdirSync(control); fs.mkdirSync(path.join(project, 'artifact-studio'));
  fs.writeFileSync(path.join(control, 'package.json'), '{"type":"module"}'); fs.writeFileSync(path.join(control, 'index.ts'), 'import {Plugin} from "@opencode/plugin";export default Plugin.define({id:"fixture.editable",async setup(ctx){await ctx.session.hook("title",e=>{e.result="Editable fixture"})}});');
  const spec = { version: '1.0', meta: { title: 'Editable fixture', subtitle: 'Public synthetic conversion test', author: 'Fixture', sampleData: true }, theme: 'executive-light', sections: [
    { title: 'Local conversion', blocks: [{ type: 'paragraph', text: 'Synthetic public content. No remote service or user document is involved.', sourceIds: [] }, { type: 'table', table: { columns: ['Source', 'Companion'], rows: [['DocumentSpec and DOCX', 'ODT and preview pages']], style: 'data' } }] },
    { title: 'Second page', blocks: [{ type: 'paragraph', text: 'Every converted page must be independently reviewed before a real delivery is declared ready.', sourceIds: [] }] }], sources: [], assets: [] };
  const specPath = path.join(project, 'artifact-studio/spec.json'); fs.writeFileSync(specPath, JSON.stringify(spec));
  const binding = selectDocumenter(os.homedir(), path.join(os.homedir(), '.config/opencode'));
  const local = createRuntime(binding, project, path.join(root, 'runtime-state'));
  await local.execute('artifact-render', { spec: specPath, format: 'docx', output: 'artifact-studio/artifacts/output' }); await local.close();
  const source = path.join(project, 'artifact-studio/artifacts/output/editable-fixture.docx'), original = fs.readFileSync(source);
  const trace = new Map(); let error, calls = 0, server;
  const mock = http.createServer(async (request, response) => {
    try {
      let raw = ''; for await (const bytes of request) raw += bytes; const body = JSON.parse(raw); calls++;
      const kind = JSON.stringify(body.messages.filter(row => row.role === 'user').at(-1)).match(/ECASE_([A-Z]+)/)?.[1]; assert(kind);
      const outputs = body.messages.filter(row => row.role === 'tool' && row.tool_call_id === kind).map(row => unpack(row.content));
      const tool = !['PUBLISH', 'DIAGRAM'].includes(kind) && outputs.length === 0; trace.set(kind, { finished: !tool, outputs, documenter: JSON.stringify(body.messages.filter(row => row.role === 'system')).includes('currently operating as the \\"documenter\\" agent') });
      response.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const emit = (delta, finish_reason = null) => response.write('data: ' + JSON.stringify({ id: 'editable-fixture', object: 'chat.completion.chunk', created: 1, model: 'mock', choices: [{ index: 0, delta, finish_reason }] }) + '\n\n');
      emit(tool ? { role: 'assistant', tool_calls: [{ index: 0, id: kind, type: 'function', function: { name: 'document-editable', arguments: JSON.stringify({ source, spec: specPath, name: ['ALLOW', 'REPEAT'].includes(kind) ? 'public-fixture' : kind.toLowerCase() }) } }] } : { role: 'assistant', content: 'FIXTURE_DONE' });
      emit({}, tool ? 'tool_calls' : 'stop'); response.end('data: [DONE]\n\n');
    } catch { error = 'Editable fixture model failed; bodies suppressed'; response.writeHead(500); response.end('Fixture failure'); }
  });
  await new Promise(resolve => mock.listen(0, '127.0.0.1', resolve));
  try {
    const plan = prepareGeneral(path.join(root, 'profile'), { project, mock: 'http://127.0.0.1:' + mock.address().port + '/v1', plugins: [control], contributions: [documentsContribution({ binding, compatibilityPrototype: true })] });
    assert.equal(plan.componentMetadata.documents.commands, 9);
    server = await startOwnedServer(officialRuntime(path.join(os.homedir(), '.local/share/opencode-v2-clean')).binary, plan, generalEnvironment);
    const execute = async (kind, agent, permissions) => {
      const created = await server.request('POST', '/api/session', { agent, title: 'Synthetic editable ' + kind, location: { directory: project }, model: { providerID: 'workshop-mock', id: 'mock' }, permissions }); assert.equal(created.status, 200); const id = created.value.data.id;
      await server.request('POST', '/api/session/' + id + '/prompt', { text: 'ECASE_' + kind + '\nSynthetic local tool contract only.' });
      if (kind === 'REJECT') {
        const pending = await until(async () => decodeList((await server.request('GET', '/api/session/' + id + '/permission')).value)[0], 'Editable write permission');
        assert.equal(pending.action, 'document-editable-write');
        await server.request('POST', '/api/session/' + id + '/permission/' + pending.id + '/reply', { decision: 'reject', message: 'Synthetic rejection; do not convert or publish' });
      }
      await until(async () => { if (error) throw new Error(error); return trace.get(kind)?.finished && (await server.request('GET', '/api/session/' + id + '/context')).value.data.at(-1)?.type === 'idle'; }, kind, 60000);
      return trace.get(kind).outputs[0];
    };
    const allow = [{ action: 'document-editable-write', resource: '*', effect: 'allow' }];
    const result = await execute('ALLOW', 'documenter', allow); assert(!result.error, JSON.stringify(result)); assert.equal(result.kind, 'derived-odt-companion'); assert.equal(result.visualQa, 'pending-independent-review'); assert(result.pages >= 2); assert.equal(result.pageImages.length, result.pages); assert(fs.statSync(result.odt).size > 0); assert(fs.statSync(result.previewPdf).size > 0); assert.deepEqual(fs.readFileSync(source), original); assert.equal(fs.readFileSync(specPath, 'utf8'), JSON.stringify(spec));
    const odtBefore = fs.readFileSync(result.odt); assert((await execute('REPEAT', 'documenter', allow)).error); assert.deepEqual(fs.readFileSync(result.odt), odtBefore);
    assert((await execute('REJECT', 'documenter', [])).error);
    assert((await execute('DENY', 'artifact-renderer', [{ action: 'document-editable-write', resource: '*', effect: 'deny' }])).error);
    assert((await execute('ACTOR', 'master-dev', [{ action: 'document-editable', resource: '*', effect: 'allow' }, ...allow])).error, 'Session allow cannot grant document conversion to another actor');
    const commands = (await server.request('GET', '/api/command')).value.data;
    for (const [name, kind] of [['publicar-documento', 'PUBLISH'], ['crear-diagrama', 'DIAGRAM']]) {
      assert(commands.some(row => row.name === name));
      const created = await server.request('POST', '/api/session', { agent: 'master-dev', title: 'Synthetic command route', location: { directory: project }, model: { providerID: 'workshop-mock', id: 'mock' } });
      const invoked = await server.request('POST', '/api/session/' + created.value.data.id + '/command', { name, text: 'ECASE_' + kind }); assert(invoked.status >= 200 && invoked.status < 300);
      await until(() => { if (error) throw new Error(error); return trace.get(kind)?.finished; }, 'Native ' + name);
      assert(!trace.get(kind).documenter, 'V1 legacy command must retain the selected master-dev actor; prototype is not command replacement');
    }
    const agents = (await server.request('GET', '/api/agent')).value.data;
    const effect = (agent, action) => agents.find(row => row.id === agent).permissions.filter(row => row.action === action || row.action === '*').at(-1)?.effect;
    assert.equal(effect('documenter', 'shell'), 'deny'); assert.equal(effect('documenter', 'document-editable-write'), 'ask'); assert.equal(effect('artifact-renderer', 'document-editable-write'), 'ask');
    assert.equal(calls, 12, 'Five explicit fixture tool/final mock turns plus two slash routes; no hidden model requests');
    for (const name of ['deny', 'reject', 'actor']) assert(!fs.existsSync(path.join(project, 'artifact-studio/artifacts/output/' + name + '-odt')));
    assert.equal(fs.statSync(result.odt).mode & 0o777, 0o600); assert.equal(fs.statSync(path.dirname(result.odt)).mode & 0o777, 0o700);
    assert(!fs.readdirSync(path.join(project, 'artifact-studio')).some(name => name.startsWith('.editable-')), 'Owned staging and lock removed');
  } finally { await server?.close(); mock.closeAllConnections(); await new Promise(resolve => mock.close(resolve)); }
});
