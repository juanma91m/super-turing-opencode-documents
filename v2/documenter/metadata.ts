// Read PUBLIC V1 tool metadata only; never execute a legacy tool or load auth.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { tool } from './schema-sdk/node_modules/@opencode-ai/plugin/dist/tool.js';
import { createRequire } from 'node:module';

const root = fileURLToPath(new URL('../../', import.meta.url));
const fromTsx = createRequire(fs.realpathSync(path.join(root, 'artifact-studio/node_modules/tsx/package.json')));
const { transformSync } = fromTsx('esbuild');
const result = [];
for (const file of fs.readdirSync(path.join(root, '.opencode/tools')).filter(name => name.endsWith('.ts')).sort()) {
  // Legacy .opencode has a CJS package boundary but its SDK is ESM-only. Compile
  // a metadata-only module, removing executor imports rather than changing V1's
  // package.json or loading its runner into the native server. Execute closures
  // are never invoked or exported from this adaptation process.
  const code = fs.readFileSync(path.join(root, '.opencode/tools', file), 'utf8');
  const lines = code.split('\n');
  for (const line of lines.filter(line => line.startsWith('import '))) {
    if (!/^import .+ from ["'][^"']+["'];?\s*$/.test(line)) throw new Error('Unreviewed legacy import syntax; metadata adaptation stopped');
  }
  const emitted = transformSync(lines.filter(line => !line.startsWith('import ')).join('\n'), { loader: 'ts', format: 'esm', target: 'es2022' }).code;
  const prefix = `import { tool } from ${JSON.stringify(pathToFileURL(path.join(root, 'v2/documenter/schema-sdk/node_modules/@opencode-ai/plugin/dist/tool.js')).href)};\n`;
  const definition = (await import('data:text/javascript;base64,' + Buffer.from(prefix + emitted).toString('base64'))).default;
  const schema = tool.schema.object(definition.args);
  const input = tool.schema.toJSONSchema(schema, { io: 'input' });
  const name = file.slice(0, -3);
  // Preserve PUBLIC V1 metadata including defaults. Workshop-only rewriting is
  // done by its historical composition, never imposed on the general harness.
  result.push({ name, description: definition.description, input });
}
console.log(JSON.stringify(result));
