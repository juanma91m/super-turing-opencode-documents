import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { inside, planTool } from '../commands.mjs';
import { runtimeEnv, run, portAvailable } from '../runtime.mjs';
import { DOC_CHILDREN, ALL_TOOLS, roleTools, documentMemoryOverrides } from '../policy.mjs';

function project(t) {
  const root = fs.mkdtempSync('/tmp/opencode/documenter-contract-');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'artifact-studio'));
  return root;
}

test('general artifact destinations preserve V1 project selection; workshop boundaries remain local to the pilot', t => {
  const root = project(t);
  for (const output of ['entrega/final', 'artifact-studio/other', 'artifacts/output']) {
    assert.equal(planTool('artifact-render', { spec: 'source.json', format: 'pdf', output }, root).argv.at(-1), path.join(root, output));
    assert.throws(() => planTool('artifact-render', { spec: 'source.json', format: 'pdf', output }, root, { workshop: true }));
  }
  assert.equal(planTool('artifact-preview', { artifact: 'source.pdf', output: 'entrega/qa' }, root).argv.at(-1), path.join(root, 'entrega/qa'));
  assert.equal(planTool('excalidraw-canvas', { action: 'export', path: 'entrega/scene.excalidraw' }, root).argv.at(-1), path.join(root, 'entrega/scene.excalidraw'));
});

test('inputs reject escape, secrets and symlinks; outputs are confined', t => {
  const root = project(t);
  fs.symlinkSync('/tmp', path.join(root, 'link'));
  for (const name of ['../outside', '/etc/passwd', '.env', 'input/.env.production', '.ssh/id_rsa', 'link/source.pdf']) assert.throws(() => inside(root, name));
  assert.equal(inside(root, 'source.pdf'), path.join(root, 'source.pdf'));
  assert.equal(inside(root, 'private/source.pdf'), path.join(root, 'private/source.pdf'));
  assert.equal(inside(root, '.env.example'), path.join(root, '.env.example'));
  fs.mkdirSync(path.join(root, 'working')); fs.symlinkSync(path.join(root, 'working'), path.join(root, 'alias'));
  assert.equal(inside(root, 'alias/source.pdf'), path.join(root, 'working/source.pdf'));
  assert.throws(() => inside(root, 'source.pdf', { output: true }));
  assert.throws(() => planTool('artifact-render', { spec: 'source.json', format: 'pdf', output: '../outside' }, root));
  assert.throws(() => planTool('artifact-preview', { artifact: 'source.pdf', output: '/etc/outside' }, root));
});

test('local commands contain argv only, original V1 defaults and explicit formats', t => {
  const root = project(t);
  const plan = planTool('artifact-render', { spec: 'source with spaces.json', format: 'all' }, root);
  assert.deepEqual(plan.argv, ['generate', path.join(root, 'source with spaces.json'), '--format', 'all', '--output', path.join(root, 'artifacts/output')]);
  assert.equal(planTool('artifact-preview', { artifact: 'source.pdf' }, root).argv.at(-1), path.join(root, 'artifacts/previews'));
  assert.equal(planTool('artifact-render', { spec: 'source.json', format: 'pdf' }, root, { workshop: true }).argv.at(-1), path.join(root, 'artifact-studio/artifacts/output'));
  for (const format of ['odt', 'remote', 'pdf; touch x']) assert.throws(() => planTool('artifact-render', { spec: 'source.json', format }, root));
  assert.throws(() => planTool('artifact-service-flow', { spec: 'source.json', name: '../escape' }, root));
  assert.throws(() => planTool('unknown-tool', {}, root));
});

test('canvas never enables share, arbitrary URLs, installation or implicit clear', t => {
  const root = project(t);
  for (const action of ['share', 'mermaid', 'install', 'serve', 'download']) assert.throws(() => planTool('excalidraw-canvas', { action }, root));
  assert.throws(() => planTool('excalidraw-canvas', { action: 'clear' }, root));
  assert.throws(() => planTool('excalidraw-canvas', { action: 'snapshot-save', snapshot: '../../other' }, root));
  assert.throws(() => planTool('excalidraw-canvas', { action: 'export', path: 'artifact-studio/scene.json' }, root));
  assert.deepEqual(planTool('excalidraw-canvas', { action: 'add', payload: '[{"id":"local"}]' }, root), { engine: 'canvas', action: 'add', argv: ['add', '-'], stdin: '[{"id":"local"}]' });
});

test('specialists have no nested authority or durable memory mutation', () => {
  assert.equal(DOC_CHILDREN.length, 6);
  assert.deepEqual(roleTools.documenter, ALL_TOOLS);
  assert.deepEqual(roleTools['visual-qa'], ['artifact-preview', 'artifact-validate']);
  for (const child of DOC_CHILDREN) assert(Object.values(documentMemoryOverrides[child]).every(effect => effect === 'deny'));
});

test('runtime environment is constructed rather than inherited', () => {
  const env = runtimeEnv({ home: '/fixture/home', typst: '/fixture/typst', d2: '/fixture/d2', browser: '/fixture/browser' }, '/fixture/project', '/fixture/canvas-home');
  for (const name of ['NODE_OPTIONS', 'LD_PRELOAD', 'OPENAI_API_KEY', 'GAMMA_API_KEY', 'HTTP_PROXY', 'HTTPS_PROXY']) assert.equal(env[name], undefined);
  assert.equal(env.HOME, '/fixture/canvas-home');
  assert.equal(env.EXCALIDRAW_NO_AUTOSTART, '1');
  assert.equal(env.HOST, '127.0.0.1');
  assert.equal(env.ARTIFACT_BROWSER, '/fixture/browser');
  assert.equal(env.EXCALIDRAW_EXPORT_DIR, '/fixture/project');
  assert.equal(runtimeEnv({ home: '/fixture/home', typst: '/fixture/typst', d2: '/fixture/d2' }, '/fixture/project', undefined, { workshop: true }).EXCALIDRAW_EXPORT_DIR, '/fixture/project/artifact-studio');
});

test('subprocess timeout and abort fail explicitly and bound owned children', async t => {
  const cwd = project(t), env = { PATH: '/usr/bin:/bin' };
  assert.equal(await run(process.execPath, ['-e', 'process.stdout.write("LOCAL_OK")'], { cwd, env }), 'LOCAL_OK');
  await assert.rejects(run(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { cwd, env, timeout: 50 }), /timed out/);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(run(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { cwd, env, signal: controller.signal }), /interrupted/);
  await portAvailable(0);
});
