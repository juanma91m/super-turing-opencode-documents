import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { run } from '../documenter/runtime.mjs';
import { inside } from '../documenter/commands.mjs';

const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
export function qmdRuntime(home, converters) {
  const quartoRoot = path.join(home, '.local/share/super-turing-opencode-documents/runtime/quarto-1.10.18');
  const runtimePins = Object.fromEntries(['bin/quarto', 'bin/tools/x86_64/deno', 'bin/tools/x86_64/pandoc', 'bin/tools/x86_64/typst'].map(name => [name, hash(path.join(quartoRoot, name))]));
  const sandbox = fs.realpathSync('/usr/bin/bwrap');
  const registry = '/usr/lib/libreoffice/share/.registry/main.xcd';
  return { quartoRoot, runtimePins, sandbox: { path: sandbox, sha256: hash(sandbox) }, converters, officeRegistry: { path: registry, sha256: hash(registry) } };
}
export async function executeQmd(ctx, input, context) {
  assert(context.agent === 'documenter', 'Static QMD publication belongs to Documenter; no actor/session bypass');
  const approved = ctx.options.qmd, source = inside(ctx.location.directory, input.source);
  const request = { root: ctx.location.directory, source, template: input.template, name: input.name, editable: input.editable ?? 'none', assets: input.assets ?? [], binding: approved.binding, scratch: approved.scratch };
  const worker = async (planning, value) => {
    for (let current = approved.script;; current = path.dirname(current)) { assert(!fs.lstatSync(current).isSymbolicLink(), 'QMD helper symlink refused'); if (current === path.dirname(current)) break; }
    assert(hash(approved.script) === approved.sha256, 'Trusted static QMD helper changed');
    try { return JSON.parse(await run('/usr/bin/python3', ['-I', '-B', approved.script, ...(planning ? ['--plan'] : [])], { cwd: ctx.location.directory, env: { PATH: '/usr/bin:/bin' }, stdin: JSON.stringify(value), signal: context.signal, timeout: 600000 })); }
    catch { throw new Error('Static QMD refused/failed: inspect scope/profile/runtime or incomplete delivery explicitly; no raw diagnostics or unsafe fallback'); }
  };
  const planned = await worker(true, request);
  await ctx.permission.assert({ sessionID: context.sessionID, agent: context.agent, source: { type: 'tool', messageID: context.messageID, id: context.id }, action: 'document-qmd-publish', resources: [planned.source, 'profile:' + planned.template, 'sha256:' + createHash('sha256').update(JSON.stringify(planned.sourceHashes)).digest('hex'), planned.output, planned.previews] });
  return worker(false, { ...request, expected: planned.sourceHashes });
}
export async function registerQmd(ctx) {
  await ctx.tool.transform(editor => editor.add({ name: 'document-qmd', description: 'Publish an explicitly requested existing static QMD under one of two canonical Documents profiles, preserving source/style/resources. Fixed pinned filter only, required filesystem/network isolation, permission and complete previews. No arbitrary QMD code/hooks/extensions, shell, remote publication, source rewriting or overwrite; independent visual QA remains required.', options: { codemode: false }, input: { type: 'object', properties: { source: { type: 'string' }, template: { type: 'string', enum: ['trabajo-practico', 'informe-profesional'] }, name: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$' }, editable: { type: 'string', enum: ['none', 'docx', 'odt', 'both'] }, assets: { type: 'array', items: { type: 'string' }, maxItems: 32 } }, required: ['source', 'template', 'name'], additionalProperties: false }, execute: async (input, context) => ({ content: JSON.stringify(await executeQmd(ctx, input, context)) }) }));
}
