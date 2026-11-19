import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { DOCUMENT_ROLES, DOC_CHILDREN, ALL_TOOLS, roleTools, MEMORY_WRITES } from './policy.mjs';
import { documenterInputs } from './working-inputs.mjs';

const source = fileURLToPath(new URL('../../', import.meta.url));
const plugin = fileURLToPath(new URL('./plugins/native/', import.meta.url));
const hash = value => createHash('sha256').update(value).digest('hex');

function regular(file) {
  assert(!fs.lstatSync(file).isSymbolicLink() && fs.statSync(file).isFile(), 'Documenter assets must be regular files');
  return fs.readFileSync(file);
}

export function definitions(binding, { workshop = false } = {}) {
  const process = spawnSync(binding.node, [binding.tsx, '--tsconfig', path.join(binding.studio, 'tsconfig.json'), fileURLToPath(new URL('./metadata.ts', import.meta.url))], { encoding: 'utf8', timeout: 20000,
    env: { PATH: '/usr/local/bin:/usr/bin:/bin', HOME: binding.home, LANG: 'C.UTF-8' }, maxBuffer: 1024 * 1024 });
  assert(!process.error && process.status === 0, 'Document tool metadata could not be adapted; no legacy executor invoked');
  const data = JSON.parse(process.stdout);
  assert.deepEqual(data.map(item => item.name).sort(), [...ALL_TOOLS].sort(), 'Publication tool inventory drift');
  if (workshop) for (const definition of data) {
    const output = definition.input.properties?.output;
    if (output?.default === 'artifacts/output') output.default = 'artifact-studio/artifacts/output';
    if (output?.default === 'artifacts/previews') output.default = 'artifact-studio/artifacts/previews';
  }
  return data;
}

export function documenterExtension({ binding, toolDefinitions = definitions(binding, { workshop: true }), inputOwnership = 'editable', upgradeManagedInputs = false }) {
  assert(['editable', 'managed'].includes(inputOwnership), 'Unknown Documenter input ownership');
  assert(!upgradeManagedInputs || inputOwnership === 'editable', 'Legacy mode is only for known-baseline reconstruction');
  return context => {
    const { document, instructions, assets, config, paths, mock } = context;
    const combined = new Map(assets.map(asset => [asset.file, asset]));
    const add = (relative, desired) => {
      const file = path.join(config, relative), current = combined.get(file);
      assert(!current || Buffer.from(current.desired).equals(Buffer.from(desired)), 'Documenter asset conflicts with prior ownership');
      if (!current) combined.set(file, { file, desired, tag: 'documenter' });
    };
    for (const id of DOCUMENT_ROLES) {
      const raw = regular(path.join(source, '.opencode/agent', id + '.md')).toString('utf8');
      const end = raw.indexOf('\n---\n', 4); assert(end > 0);
      const description = raw.match(/^description: (.+)$/m)?.[1]; assert(description);
      const rules = [{ action: 'shell', resource: '*', effect: 'deny' }, { action: 'edit', resource: '*', effect: 'deny' }, { action: 'subagent', resource: '*', effect: 'deny' },
        { action: 'artifact-*', resource: '*', effect: 'deny' }, { action: 'excalidraw-canvas', resource: '*', effect: 'deny' },
        { action: 'atlassian-rovo_*', resource: '*', effect: 'deny' }, { action: 'playwright_*', resource: '*', effect: 'deny' }, { action: 'codegraph_*', resource: '*', effect: 'deny' }];
      for (const dir of ['skills', 'documents']) rules.push({ action: 'external_directory', resource: path.join(config, dir, '**'), effect: 'allow' });
      if (id === 'documenter') {
        for (const value of ['artifact-studio/**', path.join(paths.project, 'artifact-studio/**')]) rules.push({ action: 'edit', resource: value, effect: 'allow' });
        for (const target of DOC_CHILDREN) rules.push({ action: 'subagent', resource: target, effect: 'allow' });
      } else for (const name of MEMORY_WRITES) rules.push({ action: name, resource: '*', effect: 'deny' });
      for (const name of roleTools[id] ?? []) rules.push({ action: name, resource: '*', effect: 'allow' });
      const header = ['---', 'description: ' + description, 'mode: ' + (id === 'documenter' ? 'primary' : 'subagent'), ...(id === 'documenter' ? ['steps: 40'] : []),
        ...(mock ? ['model: workshop-mock/mock'] : []), 'permissions:', ...rules.flatMap(rule => ['  - action: ' + JSON.stringify(rule.action), '    resource: ' + JSON.stringify(rule.resource), '    effect: ' + rule.effect]), '---'];
      add('agents/' + id + '.md', header.join('\n') + raw.slice(end + 4) + '\n\n## V2 local pilot\nUse only the native document tools for local artifacts; no shell or remote Confluence actions are enabled here. All inputs/assets stay in the authorized workspace. Private organizational templates need separate approved access, not copying into this generic addon. Canonical output/previews are under artifact-studio/artifacts/. Independent visual-qa is mandatory before claiming a deliverable reviewed. Native subagent dispatch is bounded to the document specialists; no nested delegation. Legacy QMD/Quarto (including ODT) remains a separate operator workflow, not a hidden shell executor inside this primary.\n');
    }
    const skills = [];
    function tree(dir, relative) {
      assert(!fs.lstatSync(dir).isSymbolicLink(), 'Documenter tree symlinks refused');
      for (const name of fs.readdirSync(dir)) {
        const file = path.join(dir, name), rel = path.join(relative, name); assert(!fs.lstatSync(file).isSymbolicLink());
        if (fs.statSync(file).isDirectory()) tree(file, rel);
        else add(rel, regular(file));
      }
    }
    for (const name of fs.readdirSync(path.join(source, '.opencode/skills'))) {
      tree(path.join(source, '.opencode/skills', name), 'skills/' + name); skills.push(name);
    }
    for (const name of ['publicacion-documental', 'diagramacion-tecnica']) { tree(path.join(source, 'skills', name), 'skills/' + name); skills.push(name); }
    tree(path.join(source, 'documents'), 'documents');
    const schemaProcess = spawnSync(binding.node, [binding.tsx, '--tsconfig', path.join(binding.studio, 'tsconfig.json'), fileURLToPath(new URL('./schemas.ts', import.meta.url))], { encoding: 'utf8', timeout: 20000,
      env: { PATH: '/usr/local/bin:/usr/bin:/bin', HOME: binding.home, LANG: 'C.UTF-8' }, maxBuffer: 4 * 1024 * 1024 });
    assert(!schemaProcess.error && schemaProcess.status === 0, 'Could not export public document schemas; no renderer invoked');
    for (const [name, value] of Object.entries(JSON.parse(schemaProcess.stdout))) { assert(path.basename(name) === name); add('documents/schemas/' + name, JSON.stringify(value, null, 2) + '\n'); }
    for (const file of fs.readdirSync(path.join(source, '.opencode/command'))) add('commands/' + file, regular(path.join(source, '.opencode/command', file)));
    // Keep complete legacy resources available to the operator, without granting
    // a shell route to the Bash-denied Documenter or pretending ODT is DocumentSpec.
    for (const file of ['publish_document.py', 'render_diagram.py', 'render_infographic.py']) add('scripts/' + file, regular(path.join(source, 'scripts', file)));
    const inputs = documenterInputs(paths.project);
    // Retained solely to reconstruct/test the exact pre-fix configuration. Never
    // read operator input bytes to construct a trusted baseline or permission.
    if (inputOwnership === 'managed') for (const { file, initial } of inputs) {
      assert(!combined.has(file), 'Fixture path already owned');
      combined.set(file, { file, desired: initial, tag: 'documenter' });
    }
    const next = structuredClone(document);
    next.permissions.push({ action: 'artifact-*', resource: '*', effect: 'deny' }, { action: 'excalidraw-canvas', resource: '*', effect: 'deny' });
    next.policies.push(...ALL_TOOLS.map(name => ({ action: 'tool.use', resource: name + ':*', effect: 'allow' })), { action: 'tool.use', resource: 'subagent:*', effect: 'allow' });
    for (const dir of ['skills', 'documents']) next.policies.push({ action: 'tool.use', resource: 'external_directory:' + path.join(config, dir, '**'), effect: 'allow' });
    for (const name of ['edit', 'write', 'patch']) for (const prefix of ['artifact-studio/', path.join(paths.project, 'artifact-studio/')]) next.policies.push({ action: 'tool.use', resource: `${name}:${prefix}**`, effect: 'allow' });
    next.plugins.push({ package: plugin, options: { binding, definitions: toolDefinitions, stateDir: path.join(paths.cache, 'documenter-runtime') } });
    const boundary = next.plugins.find(item => typeof item === 'object' && item.package.endsWith('/workshop-guard/')); assert(boundary);
    boundary.options.agents = [...(context.roles ?? boundary.options.agents), ...DOCUMENT_ROLES];
    boundary.options.additionalTools = [...(boundary.options.additionalTools ?? []), ...ALL_TOOLS, 'subagent'];
    boundary.options.documenter = { root: path.join(paths.project, 'artifact-studio'), actor: 'documenter',
      readActors: [...DOCUMENT_ROLES], readRoots: ['skills', 'documents'].map(dir => path.join(config, dir)) };
    for (const asset of combined.values()) boundary.options.pinned[asset.file] = hash(asset.desired);
    let previous = document;
    if (upgradeManagedInputs) {
      previous = structuredClone(next);
      const oldBoundary = previous.plugins.find(item => typeof item === 'object' && item.package.endsWith('/workshop-guard/'));
      for (const { file, initial } of inputs) oldBoundary.options.pinned[file] = hash(initial);
    }
    return { ...context, document: next, assets: [...combined.values()],
      workingInputs: [...(context.workingInputs ?? []), ...(inputOwnership === 'editable' ? inputs : [])],
      roles: boundary.options.agents, skills: [...(context.skills ?? []), ...skills], tag: upgradeManagedInputs ? 'documenter-inputs' : 'documenter',
      previousDocument: JSON.stringify(previous, null, 2) + '\n', previousInstructions: instructions,
      instructions: instructions.replace('No hay agentes/tools de publicación, DocumentSpec/renderers, canvas o escritura Confluence en este incremento.', 'El lector está integrado; el incremento Documenter agrega publicación local por herramientas separadas, no escritura remota.')
        + '\n## Documenter V2 local\nDocumenter y sus seis especialistas están disponibles. DocumentSpec validado, render local, checks y previews antes de revisión independiente visual-qa de cada página/slide; máximo tres ciclos de fixes. Los tests de renderer o receipts no sustituyen aprobación perceptual. No hay Rovo escritor, Gamma ni otros servicios externos habilitados. No se amplían delegaciones de roles técnicos: sólo Documenter puede usar subagent para sus seis targets, sin nested. Outputs/sources sólo artifact-studio/ del proyecto, sin leer credenciales o ejecutar paquetes/código del proyecto como runtime. Canvas sólo 127.0.0.1:3000 iniciado por este perfil: si está ocupado por otro servicio, fallar sin adjuntarse o detenerlo; exportar fuente editable antes de cerrar. Cierre del perfil detiene su propio canvas. Legacy QMD/ODT no se redirige a un shell oculto del Documenter.\n' };
  };
}
