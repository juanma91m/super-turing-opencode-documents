import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SOURCE = fileURLToPath(new URL('../../', import.meta.url)).replace(/\/$/, '');
export const DOC_ROLES = ['documenter', 'artifact-planner', 'artifact-renderer', 'content-editor', 'data-viz', 'diagram-designer', 'visual-qa'];
export const TOOL_NAMES = ['artifact-render', 'artifact-preview', 'artifact-validate', 'artifact-fonts', 'artifact-service-flow', 'artifact-narrated-sequence', 'artifact-verify-receipt', 'excalidraw-canvas'];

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
    typst: path.join(runtime, 'current/bin/tools/x86_64/typst'), d2: path.join(runtime, 'd2-current/bin/d2'),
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
