import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { documentsContribution } from '../../general.mjs';
import { selectDocumenter } from '../preflight.mjs';
import { prepareGeneral } from '../../../../opencode-stack/v2/general/profile.mjs';

test('general legacy commands keep V1 actor/scripts and execute custom QMD, D2 and Typst without prototype restrictions', t => {
  const root = fs.mkdtempSync('/tmp/opencode/documents-v1-parity-');
  t.after(() => { if (process.env.KEEP_DOCUMENTS_PARITY_FIXTURE === '1') console.log(JSON.stringify({ publicParityFixture: root, independentVisualQaClaimed: false })); else fs.rmSync(root, { recursive: true, force: true }); });
  const project = path.join(root, 'project'); fs.mkdirSync(project);
  const binding = selectDocumenter(os.homedir(), path.join(os.homedir(), '.config/opencode'));
  const p = prepareGeneral(path.join(root, 'profile'), { project, mock: 'http://127.0.0.1:1/v1', contributions: [documentsContribution({ binding })] });
  const config = path.join(p.config, 'opencode'), source = new URL('../../../', import.meta.url).pathname;
  const definitions = p.document.plugins.find(item => typeof item === 'object' && item.package.endsWith('/documenter/plugins/native')).options;
  assert.equal(definitions.qmd, undefined); assert.equal(definitions.compatibility, undefined);
  assert.equal(p.componentMetadata.documents.tools, 8);
  for (const name of ['publish_document.py', 'render_diagram.py', 'render_infographic.py']) assert.deepEqual(fs.readFileSync(path.join(config, 'scripts', name)), fs.readFileSync(path.join(source, 'scripts', name)), 'Original program must not be rewritten');
  for (const name of ['publicar-documento', 'crear-diagrama']) {
    const text = fs.readFileSync(path.join(config, 'commands', name + '.md'), 'utf8');
    assert(!/^agent:/m.test(text)); assert(text.includes('HOME=')); assert(!text.includes('document-qmd'));
  }
  const work = path.join(project, 'entrega'), out = path.join(work, 'final'); fs.mkdirSync(work);
  const qmd = path.join(work, 'custom.qmd'), style = path.join(work, 'style.typ');
  fs.writeFileSync(qmd, '---\ntitle: "Paridad legacy"\nauthor: "Fixture pública"\ndate: "2026-11-17"\nlang: es\nformat:\n  typst:\n    papersize: a5\n    fontsize: 12pt\n    keep-typ: true\n    include-in-header: style.typ\n  docx:\n    toc: false\n---\n\n# Muestra\n\nContenido sintético para probar una plantilla propia.\n');
  fs.writeFileSync(style, '#set text(fill: rgb("#204060"))\n'); const original = fs.readFileSync(qmd);
  const quarto = path.join(binding.home, '.local/share/super-turing-opencode-documents/runtime/quarto-1.10.18/bin/quarto');
  const run = (name, args) => {
    const result = spawnSync('/usr/bin/python3', [path.join(config, 'scripts', name), ...args], { cwd: project, env: { PATH: '/usr/local/bin:/usr/bin:/bin', HOME: binding.home, LANG: 'C.UTF-8', PYTHONDONTWRITEBYTECODE: '1' }, encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024 });
    assert.equal(result.status, 0, name + ' failed; public fixture logs suppressed');
  };
  run('publish_document.py', ['--source', qmd, '--output-dir', out, '--editable', 'both', '--quarto', quarto]);
  for (const extension of ['pdf', 'docx', 'odt']) assert(fs.statSync(path.join(out, 'custom.' + extension)).size > 0);
  const report = JSON.parse(fs.readFileSync(path.join(out, 'publication-report.json'))); assert(report.qa.pageCount > 0); assert.equal(report.editableQa.length, 2); assert(report.editableQa.every(item => item.status === 'generated'));
  assert.deepEqual(fs.readFileSync(qmd), original); assert.deepEqual(fs.readFileSync(path.join(out, 'style.typ')), fs.readFileSync(style));
  fs.appendFileSync(qmd, '\nRevisión explícita de la misma entrega.\n');
  run('publish_document.py', ['--source', qmd, '--output-dir', out, '--editable', 'none', '--quarto', quarto]);
  assert(fs.readFileSync(path.join(out, 'custom.qmd'), 'utf8').includes('Revisión explícita'));
  fs.writeFileSync(path.join(work, 'custom.d2'), 'a: Inicio\nb: Fin\na -> b\n');
  run('render_diagram.py', ['--source', path.join(work, 'custom.d2'), '--output-dir', path.join(out, 'diagrams'), '--profile', 'poster-dark', '--format', 'svg', '--d2', binding.d2]);
  assert(fs.statSync(path.join(out, 'diagrams/custom.svg')).size > 0);
  fs.writeFileSync(path.join(work, 'custom.typ'), '#set page(width: 12cm, height: 8cm)\n#text("Fixture Typst propia")\n');
  run('render_infographic.py', ['--source', path.join(work, 'custom.typ'), '--output-dir', path.join(out, 'infographic'), '--format', 'pdf', '--quarto', quarto]);
  assert(fs.statSync(path.join(out, 'infographic/custom.pdf')).size > 0);
});
