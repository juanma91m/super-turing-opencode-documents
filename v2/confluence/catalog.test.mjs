import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { structuralSchema, projectCatalog, technicalDocumentation, CONTRACT_TOOLS, REFERENCE_CONTRACT_TOOLS } from './catalog-schema.mjs';
import { analyzeContract, fullReadInput, readCapture } from './wire-contract.mjs';
import { createHash } from 'node:crypto';
import { captureCatalog, probeConsent } from './catalog.mjs';
import { officialRuntime } from '../../../opencode-stack/v2/general/lifecycle.mjs';
import { prepare, layout } from '../../../opencode-stack/migrations/v2/staging.mjs';
import { prepareGeneral, generalEnvironment } from '../../../opencode-stack/v2/general/profile.mjs';
import { startOwnedServer } from '../../../opencode-stack/v2/general/owned-server.mjs';
import { existingV2Storage } from '../../../opencode-stack/v2/general/storage.mjs';

test('structural schema projection omits descriptions/defaults/examples, foreign tools and unreviewed literals/refs', () => {
  const schema = { type: 'object', description: 'PRIVATE_DESCRIPTION', properties: { cloudId: { type: 'string', default: 'PRIVATE_DEFAULT' }, body: { type: 'string', examples: ['PRIVATE_BODY'] }, type: { enum: ['page', 'livedoc'] } }, required: ['cloudId', 'body'], additionalProperties: false };
  const input = structuralSchema(schema); assert(input.complete); assert(!JSON.stringify(input).includes('PRIVATE')); assert.equal(input.schema.properties.type.enum[0], 'page');
  const result = projectCatalog([...CONTRACT_TOOLS.map(id => ({ id, input: schema })), { id: 'atlassian-rovo_deleteContent', input: { PRIVATE_SCHEMA: true }, description: 'PRIVATE' }]);
  assert.equal(result.length, 4); assert(!JSON.stringify(result).includes('PRIVATE')); assert(result.every(tool => tool.output.status === 'not-advertised'));
  assert.equal(structuralSchema({ type: 'object', properties: { format: { enum: ['PRIVATE_TOKEN'] } } }).complete, false);
  assert.equal(structuralSchema({ $ref: 'https://private.invalid/schema' }).complete, false);
  assert.equal(structuralSchema({ ast: { private: 'MUST_NOT_SERIALIZE' } }).schema, null);
  assert.throws(() => projectCatalog([{ id: CONTRACT_TOOLS[0] }, { id: CONTRACT_TOOLS[0] }]), /Ambiguous/);
});
test('probe CLI rejects missing/misordered consent before selectors or native application stores', () => {
  for (const flags of [[], ['--client-closed'], ['--reuse-v2-storage', '--client-closed', '--candidate-only']]) assert.throws(() => probeConsent(flags), /capture requires/);
  assert.doesNotThrow(() => probeConsent(['--candidate-only', '--client-closed', '--reuse-v2-storage']));
  const result = spawnSync(process.execPath, [new URL('./catalog.mjs', import.meta.url).pathname, 'capture'], { encoding: 'utf8', timeout: 10000, env: { PATH: '/usr/bin:/bin', HOME: '/MUST_NOT_OPEN_OR_CREATE' } });
  assert.notEqual(result.status, 0); assert(!result.stdout.includes('PRIVATE')); assert(!fs.existsSync('/MUST_NOT_OPEN_OR_CREATE'));
});
test('opt-in technical descriptions stay untrusted and omit defaults/examples and sensitive/private markers', () => {
  const tool = { description: 'Public API parameter documentation.', input: { type: 'object', properties: { body: { type: 'object', description: 'Document body container; consult the supported representation.', default: { value: 'PRIVATE_BODY' }, examples: ['PRIVATE_BODY'] }, secret: { type: 'string', description: '<private>PRIVATE_TEXT</private>' } } } };
  const report = technicalDocumentation(tool); assert(report.untrustedDocumentation); assert(report.reviewBeforeSharing); assert.equal(report.defaultOrExampleFieldsIncluded, false);
  assert(report.entries.some(row => row.path === 'input.properties.body.description')); assert.equal(report.omitted.length, 1); assert(!JSON.stringify(report).includes('PRIVATE'));
});
test('contract reader requires hash/provenance and real-profile recognition before mapping read arguments; never declares writer ready', t => {
  const root = fs.mkdtempSync('/tmp/opencode/contract-analysis-test-'); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const data = { owner: 'opencode-documents', kind: 'confluence-tool-contract', version: 1, nativeVersion: '2.2.7', toolsCalled: 0, modelRequests: 0, documentContentRead: false, writerCompatibilityProven: false, tools: CONTRACT_TOOLS.map(name => ({ name, present: true, input: { complete: true, status: 'structural-json-schema', schema: { type: 'object', properties: {} } }, output: { complete: false, schema: null } })) };
  const file = path.join(root, 'confluence-tool-contract-01234567-0123-0123-0123-0123456789ab.json'); fs.writeFileSync(file, JSON.stringify(data), { mode: 0o600 }); const digest = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  assert.throws(() => readCapture(file, '0'.repeat(64)), /SHA mismatch/); const analysis = analyzeContract(readCapture(file, digest)); assert.equal(analysis.writerReady, false); assert.equal(analysis.responseContractKnown, false); assert.equal(analysis.observedInputProfileMatched, false);
  assert.throws(() => fullReadInput(analysis, 'site', '123'), /real input profile/);
  assert.deepEqual(fullReadInput({ observedInputProfileMatched: true, knownReadRequestFields: true }, 'site', '123'), { cloudId: 'site', content_id: '123', detail: 'full', content_format: 'html', draft: false });
  fs.chmodSync(file, 0o644); assert.throws(() => readCapture(file, digest), /Unsafe/);
});
test('native public registry returns only structural contracts from fixture MCP, with zero tools/call or inference', async t => {
  const root = fs.mkdtempSync('/tmp/opencode/confluence-catalog-test-'); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const fixture = new URL('./fixtures/mcp-contract.mjs', import.meta.url).pathname, calls = path.join(root, 'MUST_NOT_CALL_TOOLS');
  const runtime = officialRuntime(path.join(os.homedir(), '.local/share/opencode-v2-clean'));
  const result = await captureCatalog({ runtime, server: { type: 'local', command: [process.execPath, fixture], environment: { FIXTURE_CALL_LOG: calls }, codemode: false }, outputParent: root });
  assert.equal(result.toolsPresent, 4); assert.equal(result.toolsCalled, 0); assert.equal(result.modelRequests, 0); assert.equal(result.writerCompatibilityProven, false); assert.equal(result.globalDeployment, false);
  const text = fs.readFileSync(result.file, 'utf8'); assert(!text.includes('PRIVATE')); assert(!text.includes('OPENCODE_PASSWORD')); assert(!fs.existsSync(calls));
  const receipt = JSON.parse(text); assert.deepEqual(receipt.tools.map(tool => tool.name), CONTRACT_TOOLS); assert.equal(fs.statSync(result.file).mode & 0o777, 0o600);
  assert.equal(result.status, 'captured-structural-inputs'); assert(receipt.tools.every(tool => tool.input.complete && tool.input.schema.properties.cloudId.type === 'string'));
  assert(!fs.readdirSync(root).some(name => name.startsWith('documents-confluence-probe-')), 'Temporary profile, owned session/host and lease must be removed');
});
test('opt-in native fixture storage reuse preserves prior session and removes only the owned schema session', async t => {
  const root = fs.mkdtempSync('/tmp/opencode/confluence-reuse-test-'); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const staging = path.join(root, 'opencode-v2-clean'); prepare(layout(staging)); const pilot = prepare(layout(path.join(staging, 'pilot')));
  const seed = prepareGeneral(path.join(root, 'seed'), { project: pilot.project });
  const runtime = officialRuntime(path.join(os.homedir(), '.local/share/opencode-v2-clean'));
  let source = await startOwnedServer(runtime.binary, { ...seed, data: pilot.data, state: pilot.state }, generalEnvironment), id, before;
  try {
    const created = await source.request('POST', '/api/session', { agent: 'master-dev', title: 'Existing synthetic session must survive', location: { directory: pilot.project } }); assert.equal(created.status, 200); id = created.value.data.id;
    before = (await source.request('GET', '/api/session/' + id)).value.data;
  } finally { await source.close(); }
  const calls = path.join(root, 'MUST_NOT_CALL_TOOLS');
  const result = await captureCatalog({ runtime, server: { type: 'local', command: [process.execPath, new URL('./fixtures/mcp-contract.mjs', import.meta.url).pathname], environment: { FIXTURE_CALL_LOG: calls }, codemode: false }, storage: existingV2Storage(staging), outputParent: root, technicalDocs: true });
  assert.equal(result.sourceStorage, 'existing-native-v2-explicitly-reused'); assert.equal(result.toolsPresent, 4); assert(!fs.existsSync(calls));
  assert.equal(result.captureMode, 'technical-docs');
  const receipt = JSON.parse(fs.readFileSync(result.file)); assert(receipt.tools.every(tool => tool.documentation.entries.some(entry => entry.path === 'tool.description'))); assert(!fs.readFileSync(result.file, 'utf8').includes('PRIVATE'));
  source = await startOwnedServer(runtime.binary, { ...seed, data: pilot.data, state: pilot.state }, generalEnvironment);
  try {
    const after = (await source.request('GET', '/api/session/' + id)).value.data; assert.deepEqual(after, before);
    const list = (await source.request('GET', '/api/session')).value.data; assert.equal(list.length, 1, 'Only pre-existing fixture session survives the metadata probe');
  } finally { await source.close(); }
});
test('reference-only metadata mode reports missing backend paths and names without calling tools or exporting prose',async t=>{
  const root=fs.mkdtempSync('/tmp/opencode/confluence-reference-catalog-');t.after(()=>fs.rmSync(root,{recursive:true,force:true}));const calls=path.join(root,'MUST_NOT_CALL_TOOLS');
  const result=await captureCatalog({runtime:officialRuntime(path.join(os.homedir(),'.local/share/opencode-v2-clean')),server:{type:'local',command:[process.execPath,new URL('./fixtures/mcp-references.mjs',import.meta.url).pathname],environment:{FIXTURE_CALL_LOG:calls},codemode:false},outputParent:root,references:true});
  const receipt=JSON.parse(fs.readFileSync(result.file));assert.equal(result.captureMode,'reference-structural');assert.deepEqual(receipt.tools.map(tool=>tool.name),REFERENCE_CONTRACT_TOOLS);assert(receipt.tools.find(tool=>tool.name==='atlassian-rovo_executeRead').present);assert(receipt.relatedToolNames.includes('atlassian-rovo_executeRead'));assert(!receipt.tools.some(tool=>tool.documentation));assert.equal(receipt.toolsCalled,0);assert(!fs.existsSync(calls));
});
