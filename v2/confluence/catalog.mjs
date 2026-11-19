import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { prepareGeneral, generalEnvironment, noLinks } from '../../../opencode-stack/v2/general/profile.mjs';
import { officialRuntime, checkCandidate } from '../../../opencode-stack/v2/general/lifecycle.mjs';
import { existingV2Storage, bindV2Storage } from '../../../opencode-stack/v2/general/storage.mjs';
import { acquireCandidateLease } from '../../../opencode-stack/v2/general/launch.mjs';
import { startOwnedServer, until } from '../../../opencode-stack/v2/general/owned-server.mjs';
import { selectedRovoServer } from '../../../super-turing-opencode-ticketing/v2/selected-server.mjs';
import { CONTRACT_TOOLS,REFERENCE_CONTRACT_TOOLS } from './catalog-schema.mjs';
import { readCapture, analyzeContract, describeCapture } from './wire-contract.mjs';

export function probeConsent(flags) {
  assert(JSON.stringify(flags) === JSON.stringify(['--candidate-only', '--client-closed', '--reuse-v2-storage']), 'capture requires --candidate-only --client-closed --reuse-v2-storage; operator must close other V2 clients first');
}
export async function captureCatalog({ runtime, server: rovo, storage, outputParent = '/tmp/opencode', parentEnvironment = generalEnvironment, technicalDocs = false, references = false }) {
  assert(path.isAbsolute(outputParent) && !rovo.disabled, 'Owned local output parent and enabled selected Rovo wiring required'); noLinks(outputParent); assert(fs.statSync(outputParent).isDirectory());
  const root = fs.mkdtempSync(path.join(outputParent, 'documents-confluence-probe-')), project = path.join(root, 'project'); fs.mkdirSync(project);
  let host, sessionID, release;
  const nonce = randomUUID(), receiptDir = path.join(root, 'profile/home/.cache/confluence-contract');
  try {
    const p = prepareGeneral(path.join(root, 'profile'), { project, contributions: [{ id: 'confluence-contract-probe', apply(ctx) {
      ctx.document.mcp.servers['atlassian-rovo'] = rovo;
      ctx.document.permissions.push({ action: 'atlassian-rovo_*', resource: '*', effect: 'deny' });
      ctx.document.policies.push({ action: 'mcp.use', resource: 'atlassian-rovo', effect: 'allow' }, { action: 'tool.use', resource: 'atlassian-rovo_*:*', effect: 'deny' });
      ctx.document.policies.push({ action: 'provider.use', resource: '*', effect: 'deny' });
      ctx.agents['agent-design'].permissions.push({ action: 'documents-confluence-catalog', resource: '*', effect: 'allow' });
      for (const name of ['catalog-schema.mjs', 'probe/index.ts', 'probe/package.json']) ctx.addBundle('documents', 'v2/confluence/' + name, ctx.readAsset(fileURLToPath(new URL('./' + name, import.meta.url))));
      ctx.document.plugins.push({ package: ctx.bundlePath('documents', 'v2/confluence/probe'), options: { receiptDir, technicalDocs, references } });
    } }] });
    checkCandidate(p, runtime, { generalOnly: true });
    release = acquireCandidateLease(p.root);
    checkCandidate(p, runtime, { generalOnly: true });
    const active = storage ? bindV2Storage(p, storage, { clientClosed: true, reuseV2Storage: true }) : p;
    host = await startOwnedServer(runtime.binary, active, parentEnvironment);
    await until(async () => {
      const response = await host.request('GET', '/api/mcp');
      const rows = response.value?.data; assert(Array.isArray(rows) && rows.every(item => item.name === 'atlassian-rovo'), 'Unexpected MCP startup outside the selected schema probe');
      const row = rows.find(item => item.name === 'atlassian-rovo');
      if (['failed', 'needs_auth', 'needs_client_registration'].includes(row?.status?.status)) throw new Error('Rovo catalog unavailable/auth not ready; no login or fallback was attempted');
      return row?.status?.status === 'connected';
    }, 'Selected Rovo catalog readiness', 30000);
    const created = await host.request('POST', '/api/session', { agent: 'agent-design', title: 'Owned Confluence schema-only probe', location: { directory: project } });
    assert(created.status === 200 && /^ses_[A-Za-z0-9]+$/.test(created.value?.data?.id), 'Could not create owned schema probe'); sessionID = created.value.data.id;
    const invoked = await host.request('POST', '/api/session/' + sessionID + '/command', { name: 'documents-confluence-catalog', text: nonce }); assert(invoked.status >= 200 && invoked.status < 300, 'Schema metadata command failed; no inference fallback');
    const file = path.join(receiptDir, nonce + '.json'); await until(() => fs.existsSync(file), 'Native schema receipt'); noLinks(file);
    const stat = fs.statSync(file); assert(stat.isFile() && stat.nlink === 1 && stat.size <= 1024 * 1024 && (stat.mode & 0o777) === 0o600, 'Invalid owned schema receipt');
    const result = JSON.parse(fs.readFileSync(file));
    assert(result.owner === 'opencode-documents' && result.kind === 'confluence-tool-contract' && result.version === 1 && result.nonce === nonce && result.nativeVersion === '2.2.7' && JSON.stringify(result.tools?.map(tool => tool.name)) === JSON.stringify(references?REFERENCE_CONTRACT_TOOLS:CONTRACT_TOOLS) && result.toolsCalled === 0 && result.modelRequests === 0 && result.documentContentRead === false && result.writerCompatibilityProven === false, 'Unknown schema receipt; do not infer writer compatibility');
    assert(result.captureMode === (references?'reference-structural':technicalDocs ? 'technical-docs' : 'structural'), 'Unexpected documentation disclosure mode');
    const exported = path.join(outputParent, 'confluence-tool-contract-' + nonce + '.json'); noLinks(exported);
    fs.writeFileSync(exported, JSON.stringify(result, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    return { status: result.tools.every(tool => tool.present && tool.input.complete) ? 'captured-structural-inputs' : 'captured-incomplete-review-required', captureMode: result.captureMode, file: exported, sha256: createHash('sha256').update(fs.readFileSync(exported)).digest('hex'), toolsPresent: result.tools.filter(tool => tool.present).length, outputSchemasAdvertised: result.tools.filter(tool => tool.output?.status !== 'not-advertised' && tool.output?.schema).length, toolsCalled: 0, modelRequests: 0, writerCompatibilityProven: false, sourceStorage: storage ? 'existing-native-v2-explicitly-reused' : 'isolated-fixture', globalDeployment: false };
  } finally {
    try { if (host && sessionID) { const deleted = await host.request('DELETE', '/api/session/' + sessionID); assert(deleted.status === 204, 'Owned schema session cleanup failed; no other session removed'); } }
    finally { try { await host?.close(); } finally { release?.(); fs.rmSync(root, { recursive: true, force: true }); } }
  }
}

async function main() {
  const [action, ...flags] = process.argv.slice(2);
  assert(['plan', 'capture', 'capture-docs', 'capture-references', 'analyze', 'describe'].includes(action), 'Usage: catalog.mjs plan | capture|capture-docs|capture-references --candidate-only --client-closed --reuse-v2-storage | analyze|describe --file PATH --sha256 SHA');
  if (action === 'analyze' || action === 'describe') {
    assert(flags.length === 4 && flags[0] === '--file' && flags[2] === '--sha256', 'analyze requires explicit artifact path and SHA');
    const data = readCapture(flags[1], flags[3]);
    console.log(action === 'describe' ? describeCapture(data) : JSON.stringify(analyzeContract(data), null, 2)); return;
  }
  if (['capture','capture-docs','capture-references'].includes(action)) probeConsent(flags); else assert(flags.length === 0, 'plan has no mutation/reuse flags');
  if (action === 'plan') {
    console.log(JSON.stringify({ action, requiredTools: CONTRACT_TOOLS, captureNeedsOperatorWindow: true, technicalDocsOptIn: 'capture-docs: same four tool definitions, untrusted descriptions; still no tool call/page', existingV2StorageOptIn: true, startsOnlySelectedRovoMcp: true, documentContentRead: false, toolsCalled: 0, modelRequests: 0, writerCompatibilityProven: false, hostStarted: false, writesPerformed: 0 }, null, 2)); return;
  }
  const staging = path.join(os.homedir(), '.local/share/opencode-v2-clean'), selected = selectedRovoServer(os.homedir(), path.join(os.homedir(), '.config/opencode'));
  const runtime = officialRuntime(staging), storage = existingV2Storage(staging);
  const report = await captureCatalog({ runtime, server: selected.server, storage, technicalDocs: action === 'capture-docs',references:action==='capture-references' });
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== 'captured-structural-inputs') process.exitCode = 2;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch(() => { console.error('Confluence catalog probe refused/failed; inspect consent/readiness/owned cleanup. No writer, login or unsafe fallback enabled.'); process.exitCode = 1; });
