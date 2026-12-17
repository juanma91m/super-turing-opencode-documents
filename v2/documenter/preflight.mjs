import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SOURCE = fileURLToPath(new URL('../../', import.meta.url)).replace(/\/$/, '');
export const DOC_ROLES = ['documenter', 'artifact-planner', 'artifact-renderer', 'content-editor', 'data-viz', 'diagram-designer', 'visual-qa'];
export const TOOL_NAMES = ['artifact-render', 'artifact-preview', 'artifact-validate', 'artifact-fonts', 'artifact-service-flow', 'artifact-narrated-sequence', 'artifact-verify-receipt', 'excalidraw-canvas'];

// Installed Linux x64 assets, not download checksums. Resolve the operator's
// links once, never follow a later change from an archived command or tool.
const quartoJS = new Map([
  ['quarto-1.10.18','34f291359d2fc61c308193e546b76efba6f0ffcd74d1d3be0ae9264f30ce6b1d'],
  ['quarto-1.11.9','fbb7456e925293053ccd7e6846404ad7e70f3f07c876155e370acd7c6c5dca3d'],
]);
const d2Binaries = new Map([
  ['d2-0.7.1','48db68dfb42b76970a6769f038ec60da932adbb058257e07c50f5baaa3046016'],
  ['d2-0.9.0','32494f164e751a0da93c0f0016500b9ae3dddc95ad061060871da6c7989a7a6e'],
]);

export function publicationTools(runtime) {
  function selected(link, pins) {
    const dir = fs.realpathSync(path.join(runtime,link));
    assert(path.dirname(dir) === runtime && pins.has(path.basename(dir)), 'Unreviewed document runtime');
    return dir;
  }
  function checked(file, sha, executable = true) {
    const st = fs.lstatSync(file);
    assert(fs.realpathSync(file) === file && st.isFile() && st.nlink === 1 &&
      [0,process.getuid()].includes(st.uid) && !(st.mode & 0o022) && st.size < 64 * 1024 * 1024 &&
      createHash('sha256').update(fs.readFileSync(file)).digest('hex') === sha, 'Document tool differs from selected pin');
    if (executable) fs.accessSync(file, fs.constants.X_OK);
    return file;
  }
  const q = selected('current',quartoJS), d = selected('d2-current',d2Binaries);
  checked(path.join(q,'bin/quarto.js'), quartoJS.get(path.basename(q)), false);
  return {
    quarto: checked(path.join(q,'bin/quarto'),'72632b5b855ffec9db28a098cf62b9b83a80c57174bfa733b2b399a7bdef037f'),
    typst: checked(path.join(q,'bin/tools/x86_64/typst'),'29273eaa04f6d00edd0c2bec578f565fc9c65be856bfbffc894567c68ed0b237'),
    d2: checked(path.join(d,'bin/d2'),d2Binaries.get(path.basename(d))),
  };
}

export function selectDocumenter(home, config, { sourceUpdate = false } = {}) {
  assert(path.isAbsolute(home) && path.isAbsolute(config), 'Explicit runtime paths required');
  const source = JSON.parse(fs.readFileSync(path.join(config, 'opencode.json')));
  for (const name of TOOL_NAMES) assert(source.tools?.[name] === false, 'Current publication visibility needs reconciliation (values suppressed)');
  for (const role of DOC_ROLES) {
    const before = fs.readFileSync(path.join(SOURCE, '.opencode/agent', role + '.md'));
    assert(fs.readFileSync(path.join(config, 'agents', role + '.md')).equals(before), 'Installed document actor drift; reconcile explicitly');
  }
  const marker = JSON.parse(fs.readFileSync(path.join(config, '.opencode-documents-addon.json')));
  assert(marker.repoDir === SOURCE || sourceUpdate && typeof marker.repoDir === 'string' && path.isAbsolute(marker.repoDir) && fs.statSync(marker.repoDir).isDirectory(), 'Installed Documents checkout differs; explicit source update required');
  // The caller selected an immutable published source generation. Every actor
  // above was compared to its public canonical bytes; no user config is rewritten.
  const studio = path.join(SOURCE, 'artifact-studio');
  const runtime = path.join(home, '.local/share/super-turing-opencode-documents/runtime');
  const canvas = path.join(runtime, 'excalidraw-current/node_modules/mcp-excalidraw-server');
  const binding = { home, studio, source: SOURCE, node: process.execPath,
    tsx: path.join(studio, 'node_modules/tsx/dist/cli.mjs'),
    ...publicationTools(runtime),
    canvas: path.join(canvas, 'dist/bin.js'), canvasServer: path.join(canvas, 'dist/server.js') };
  // SVG geometry uses the browser's standalone --dump-dom CLI, not Playwright's
  // automation transport. The installed Playwright Chromium can hang on this
  // CLI while remaining healthy through MCP; do not rebind that separate MCP.
  const browser = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']
    .find(file => fs.existsSync(file) && fs.statSync(file).isFile());
  if (browser) binding.browser = browser;
  for (const key of ['tsx', 'typst', 'd2', 'canvas', 'canvasServer']) assert(fs.statSync(binding[key]).isFile(), 'Installed publication runtime incomplete; no install attempted');
  assert(JSON.parse(fs.readFileSync(path.join(canvas, 'package.json'))).version === '2.0.0', 'Canvas pin differs');
  assert(fs.existsSync(path.join(studio, 'node_modules/.modules.yaml')), 'Locked Artifact Studio dependencies missing');
  return binding;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let raw = ''; for await (const chunk of process.stdin) raw += chunk;
  try { const input = JSON.parse(raw); console.log(JSON.stringify(selectDocumenter(input.home, input.config))); }
  catch { console.error('Documenter preflight failed; values suppressed; no installation/render/server attempted'); process.exitCode = 2; }
}
