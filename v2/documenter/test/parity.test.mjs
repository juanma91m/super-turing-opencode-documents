import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { documentsContribution } from '../../general.mjs';
import { selectDocumenter, publicationTools } from '../preflight.mjs';
import { prepareGeneral } from '../../../../opencode-stack/v2/general/profile.mjs';

test('unreviewed or redirected publication tools stop before compilation', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'documents-pins-'));
  t.after(() => fs.rmSync(root,{recursive:true,force:true}));
  fs.mkdirSync(path.join(root,'quarto-1.11.9/bin'),{recursive:true});
  fs.mkdirSync(path.join(root,'d2-0.9.0'));
  fs.symlinkSync('d2-0.9.0',path.join(root,'d2-current'));
  fs.symlinkSync('quarto-1.11.9',path.join(root,'current'));
  const file = path.join(root,'quarto-1.11.9/bin/quarto.js');
  fs.writeFileSync(file,'unreviewed',{mode:0o600});
  assert.throws(() => publicationTools(root),/selected pin/);
  fs.unlinkSync(file);
  fs.symlinkSync('/dev/null',file);
  assert.throws(() => publicationTools(root),/selected pin/);
  fs.unlinkSync(path.join(root,'current'));
  fs.symlinkSync('..',path.join(root,'current'));
  assert.throws(() => publicationTools(root),/Unreviewed/);
});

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
  const { quarto } = binding;
  for (const tool of [quarto,binding.d2,binding.typst]) assert.equal(fs.realpathSync(tool),tool);
  for (const [command,skill,binary] of [['publicar-documento','publicacion-documental',quarto],
    ['crear-diagrama','diagramacion-tecnica',binding.d2]]) {
    for (const file of [`commands/${command}.md`,`skills/${skill}/SKILL.md`])
      assert(fs.readFileSync(path.join(config,file),'utf8').includes(binary));
  }
  const run = (name, args) => {
    const result = spawnSync('/usr/bin/python3', [path.join(config, 'scripts', name), ...args], { cwd: project, env: { PATH: '/usr/local/bin:/usr/bin:/bin', HOME: binding.home, LANG: 'C.UTF-8', PYTHONDONTWRITEBYTECODE: '1' }, encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024 });
    assert.equal(result.status, 0, name + ' failed; public fixture logs suppressed');
  };
  run('publish_document.py', ['--source', qmd, '--output-dir', out, '--editable', 'both', '--quarto', quarto]);
  for (const extension of ['pdf', 'docx', 'odt']) assert(fs.statSync(path.join(out, 'custom.' + extension)).size > 0);
  const report = JSON.parse(fs.readFileSync(path.join(out, 'publication-report.json'))); assert(report.qa.pageCount > 0); assert.equal(report.editableQa.length, 2); assert(report.editableQa.every(item => item.status === 'generated'));
  assert.equal('quarto-'+report.quarto.version,path.basename(path.dirname(path.dirname(quarto))));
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
