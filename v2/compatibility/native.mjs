import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { run } from '../documenter/runtime.mjs';
import { inside } from '../documenter/commands.mjs';

export const EDITABLE_ACTORS = ['documenter', 'artifact-renderer'];
export function converterBinding() {
  return Object.fromEntries(Object.entries({ office: '/usr/bin/libreoffice', pdfinfo: '/usr/bin/pdfinfo', pdftoppm: '/usr/bin/pdftoppm' }).map(([key, file]) => {
    const actual = fs.realpathSync(file); assert(fs.statSync(actual).isFile(), 'Local editable converter unavailable; no installation attempted');
    return [key, { path: actual, sha256: createHash('sha256').update(fs.readFileSync(actual)).digest('hex') }];
  }));
}
export async function executeEditable(ctx, runtime, input, context) {
  assert(EDITABLE_ACTORS.includes(context.agent), 'Editable conversion outside actor contract');
  const source = inside(ctx.location.directory, input.source), spec = inside(ctx.location.directory, input.spec);
  const approved = ctx.options.compatibility;
  const request = { root: ctx.location.directory, source, spec, name: input.name, binding: approved.binding };
  const worker = async (planning, value) => {
    for (let current = approved.script;; current = path.dirname(current)) { assert(!fs.lstatSync(current).isSymbolicLink(), 'Editable helper symlink refused'); if (current === path.dirname(current)) break; }
    assert(createHash('sha256').update(fs.readFileSync(approved.script)).digest('hex') === approved.sha256, 'Trusted editable helper changed');
    try { return JSON.parse(await run('/usr/bin/python3', ['-I', '-B', approved.script, ...(planning ? ['--plan'] : [])], { cwd: ctx.location.directory, env: { PATH: '/usr/local/bin:/usr/bin:/bin' }, stdin: JSON.stringify(value), signal: context.signal, timeout: 300000 })); }
    catch { throw new Error('Local editable operation refused/failed; inputs, runtime or delivery may need explicit reconciliation; raw diagnostics suppressed'); }
  };
  const planned = await worker(true, request);
  await ctx.permission.assert({ sessionID: context.sessionID, agent: context.agent, source: { type: 'tool', messageID: context.messageID, id: context.id }, action: 'document-editable-write', resources: [planned.source, planned.spec, planned.output, planned.previews] });
  // Validation uses the existing pinned owner runtime, not an agent assertion.
  try { await runtime.execute('artifact-validate', { input: spec, kind: 'spec' }, context.signal); }
  catch { throw new Error('DocumentSpec invalid or validator failed; inspect the authorized source explicitly, no raw diagnostics returned'); }
  return worker(false, { ...request, expected: { sourceSha256: planned.sourceSha256, specSha256: planned.specSha256 } });
}
export async function registerEditable(ctx, runtime) {
  await ctx.tool.transform(editor => editor.add({ name: 'document-editable', description: 'Convert an explicit generated DOCX plus validated DocumentSpec into an ODT companion and all preview pages, within the project publication area. No QMD/Quarto/shell/remote service; independent visual QA still required. Never overwrites an existing delivery.', options: { codemode: false }, input: { type: 'object', properties: { source: { type: 'string' }, spec: { type: 'string' }, name: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$' } }, required: ['source', 'spec', 'name'], additionalProperties: false }, execute: async (input, context) => ({ content: JSON.stringify(await executeEditable(ctx, runtime, input, context)) }) }));
}
