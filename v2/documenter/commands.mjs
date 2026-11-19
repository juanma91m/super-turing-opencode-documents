import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

export const PUBLICATION_ROOT = 'artifact-studio';
export const FINAL_OUTPUT = 'artifacts/output';
export const PREVIEW_OUTPUT = 'artifacts/previews';

export function inside(root, candidate, { output = false } = {}) {
  assert(typeof candidate === 'string' && candidate && !candidate.includes('\0'), 'Expected a project path');
  const base = fs.realpathSync(root), lexical = path.resolve(base, candidate);
  const inProject = file => file === base || file.startsWith(base + path.sep);
  assert(inProject(lexical), 'Publication path escapes the active project (value suppressed)');
  let existing = lexical; const missing = [];
  while (existing !== base) {
    try { fs.lstatSync(existing); break; }
    catch (error) { if (error.code !== 'ENOENT') throw error; missing.unshift(path.basename(existing)); existing = path.dirname(existing); }
  }
  const resolved = path.resolve(fs.realpathSync(existing), ...missing);
  assert(inProject(resolved), 'Publication symlink escapes the active project (value suppressed)');
  if (output) assert(resolved.startsWith(path.join(base, PUBLICATION_ROOT) + path.sep), 'Publication outputs must stay in the workshop publication area');
  const parts = resolved.split(path.sep);
  for (const [index, part] of parts.entries()) {
    const example = index === parts.length - 1 && part.toLowerCase() === '.env.example';
    assert((!part.toLowerCase().startsWith('.env') || example) && !['.git', '.ssh', '.gnupg', '.aws', '.kube', 'credentials', 'credentials.json', 'id_rsa', 'id_ed25519', 'hosts.yml', 'stitch-api-key'].includes(part.toLowerCase()) && !/\.(pem|key)$/i.test(part), 'Sensitive publication path refused');
  }
  return resolved;
}

const simple = value => { assert(typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(value) && !value.includes('..'), 'Simple output/snapshot name required'); return value; };

export function planTool(name, input, root, { workshop = false } = {}) {
  const args = { ...input };
  const source = value => inside(root, value);
  const output = (value, fallback) => {
    const selectedFallback = workshop && fallback ? path.join(PUBLICATION_ROOT, fallback) : fallback;
    const target = inside(root, value ?? selectedFallback, { output: workshop });
    if (workshop && selectedFallback) { const area = path.join(root, selectedFallback); assert(target === area || target.startsWith(area + path.sep), 'Output must stay in its workshop delivery/preview area'); }
    return target;
  };
  if (name === 'artifact-render') {
    assert(['pdf', 'pptx', 'docx', 'all'].includes(args.format), 'Unsupported local render format');
    const argv = ['generate', source(args.spec), '--format', args.format, '--output', output(args.output, FINAL_OUTPUT)];
    if (args.theme) { assert(['executive-light', 'executive-dark', 'technical-light'].includes(args.theme)); argv.push('--theme', args.theme); }
    return { engine: 'studio', argv };
  }
  if (name === 'artifact-preview') return { engine: 'studio', argv: ['preview', source(args.artifact), '--output', output(args.output, PREVIEW_OUTPUT)] };
  if (name === 'artifact-validate') {
    const file = source(args.input), kind = !args.kind || args.kind === 'auto' ? (path.extname(file) === '.json' ? 'spec' : 'artifact') : args.kind;
    assert(['spec', 'artifact'].includes(kind));
    return { engine: 'studio', argv: [kind === 'spec' ? 'validate' : 'check', file] };
  }
  if (name === 'artifact-fonts') return { engine: 'fonts', argv: [] };
  if (['artifact-service-flow', 'artifact-narrated-sequence'].includes(name)) {
    const format = args.format ?? 'all'; assert(['svg', 'png', 'pdf', 'all'].includes(format));
    const command = name.slice('artifact-'.length);
    return { engine: 'studio', argv: [command, source(args.spec), '--format', format, '--output', output(args.output, FINAL_OUTPUT), '--name', simple(args.name ?? command)] };
  }
  if (name === 'artifact-verify-receipt') return { engine: 'studio', argv: ['verify-receipt', source(args.receipt), ...(args.spec ? ['--spec', source(args.spec)] : [])] };
  assert(name === 'excalidraw-canvas', 'Unreviewed publication tool');
  const action = args.action;
  if (['start', 'status', 'stop', 'describe', 'query'].includes(action)) return { engine: 'canvas', action, argv: [action] };
  if (action === 'clear') { assert(args.confirmClear === true, 'clear needs confirmClear=true'); return { engine: 'canvas', action, argv: ['clear', '--yes'] }; }
  if (['add', 'apply', 'update'].includes(action)) {
    assert(typeof args.payload === 'string'); JSON.parse(args.payload);
    if (action === 'update') { assert(args.elementId); return { engine: 'canvas', action, argv: ['update', args.elementId, '--set', args.payload] }; }
    return { engine: 'canvas', action, argv: [action, '-'], stdin: args.payload };
  }
  if (action === 'delete') { assert(Array.isArray(args.elementIds) && args.elementIds.length && args.elementIds.every(value => typeof value === 'string')); return { engine: 'canvas', action, argv: ['delete', ...args.elementIds] }; }
  if (action === 'export') {
    assert(typeof args.path === 'string' && /\.excalidraw(?:\.md)?$/.test(args.path), 'Editable canvas source path required');
    return { engine: 'canvas', action, argv: ['export', '--out', output(args.path)] };
  }
  if (action === 'screenshot') {
    assert(args.path); const format = args.format ?? (args.path.endsWith('.svg') ? 'svg' : 'png'); assert(['png', 'svg'].includes(format));
    return { engine: 'canvas', action, argv: ['screenshot', '--format', format, '--out', output(args.path)] };
  }
  if (action === 'import') { assert(args.path); return { engine: 'canvas', action, argv: ['import', source(args.path), ...(args.replace ? ['--replace'] : [])] }; }
  if (action === 'snapshot-list') return { engine: 'canvas', action, argv: ['snapshot', 'list'] };
  if (['snapshot-save', 'snapshot-restore'].includes(action)) return { engine: 'canvas', action, argv: ['snapshot', action === 'snapshot-save' ? 'save' : 'restore', simple(args.snapshot)] };
  throw new Error('Unreviewed canvas operation; no share/mermaid/install or arbitrary URL');
}
