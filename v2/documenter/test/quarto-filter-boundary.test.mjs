// Negative control for the Quarto pin used by the original publisher. The fixture is plain text and the
// explicitly selected test filter only raises a fixed error: no source commands,
// shell, PDF compilation, user config/profile or real document is executed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { publicationTools } from '../preflight.mjs';

test('selected Quarto no-execute is not a filter-execution boundary; fixed negative control stops before publication', t => {
  const root = fs.mkdtempSync('/tmp/opencode/legacy-contract-'); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const project = path.join(root, 'project'), home = path.join(root, 'home'), cache = path.join(root, 'cache'), tmp = path.join(root, 'tmp');
  for (const dir of [project, home, cache, tmp]) fs.mkdirSync(dir, { mode: 0o700 });
  const { quarto: binary } = publicationTools(path.join(os.homedir(), '.local/share/super-turing-opencode-documents/runtime'));
  assert(fs.statSync(binary).isFile(), 'Selected managed Quarto pin is required; no install/fallback');
  const env = { PATH: '/usr/local/bin:/usr/bin:/bin', HOME: home, XDG_CONFIG_HOME: path.join(home, '.config'), XDG_DATA_HOME: path.join(home, '.local/share'), XDG_CACHE_HOME: cache, TMPDIR: tmp, LANG: 'C.UTF-8', QUARTO_RUN_NO_NETWORK: 'true' };
  const invoke = args => spawnSync(binary, args, { cwd: project, env, encoding: 'utf8', timeout: 30000, maxBuffer: 2 * 1024 * 1024 });
  const version = invoke(['--version']); assert.equal(version.status, 0);
  assert.equal('quarto-'+version.stdout.trim(),path.basename(path.dirname(path.dirname(binary))));
  fs.writeFileSync(path.join(project, 'source.qmd'), '---\ntitle: "Public static fixture"\n---\n\nPlain synthetic text, without code cells or source-defined filters.\n');
  fs.writeFileSync(path.join(project, 'probe.lua'), 'function Meta(meta)\n  error("LEGACY_FILTER_BOUNDARY_CONFIRMED")\nend\n');
  const result = invoke(['render', 'source.qmd', '--to', 'typst', '--no-execute', '--lua-filter', path.join(project, 'probe.lua')]);
  assert.equal(result.error, undefined, 'Owned negative control must complete without timeout; raw logs suppressed');
  assert.notEqual(result.status, 0, 'The fixed probe intentionally aborts the filter stage');
  assert((result.stderr + result.stdout).includes('LEGACY_FILTER_BOUNDARY_CONFIRMED'), 'If the public pin changes, reassess the execution boundary instead of assuming safety');
  assert(!fs.readdirSync(project).some(name => /\.(pdf|docx|odt)$/.test(name)), 'No publication or Office renderer should run');
});
