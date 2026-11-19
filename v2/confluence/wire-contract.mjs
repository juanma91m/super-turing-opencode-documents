// Readiness/known read-input mapping only. No credentials, server calls or writer
// construction. Open objects and missing response contracts are not guessed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { CONTRACT_TOOLS } from './catalog-schema.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
// Curated structural fingerprints from the operator's real four-tool capture,
// SHA33053f4010664ea5bcdc9b0377e1a9f65359e4fbb3ddb32992476a8809bf8c9a.
// This pins input shape only, NOT semantics of parent/body/edits or a writer grant.
export const OBSERVED_INPUT_PROFILE = Object.freeze({
  'atlassian-rovo_getAccessibleAtlassianResources': 'efddc7bd8bbcef73a14eb1ace1ffdaec81e518ef1e13c1e9271d0b8acb694a49',
  'atlassian-rovo_getConfluenceContent': 'aed2976db192dc544e5e1ec42fa41af21a04fc88dd65c5ac93b3931f5bfeed21',
  'atlassian-rovo_createConfluenceContent': '6f551385db6c772408d40ea06a1b1c5170b49c11919069d14f2fe6ea8e16ebd5',
  'atlassian-rovo_updateConfluenceContent': '3362a7d9dcb2de3a12722e013187fc4614f7ea56225337a876daaca20d8ce33f',
});
function canonical(value, depth = 0) {
  assert(depth <= 32, 'Contract nesting bound exceeded');
  if (Array.isArray(value)) return value.map(item => canonical(item, depth + 1));
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key], depth + 1)]));
  return value;
}
export function readCapture(file, expectedSha256) {
  assert(path.isAbsolute(file) && /^confluence-tool-contract-[a-f0-9-]+\.json$/.test(path.basename(file)) && /^[a-f0-9]{64}$/.test(expectedSha256), 'Explicit owned contract path and expected SHA required');
  for (let current = file;; current = path.dirname(current)) { assert(!fs.lstatSync(current).isSymbolicLink(), 'Contract symlink refused'); if (current === path.dirname(current)) break; }
  const stat = fs.statSync(file); assert(stat.isFile() && stat.nlink === 1 && stat.size <= 1024 * 1024 && stat.uid === process.getuid() && (stat.mode & 0o777) === 0o600, 'Unsafe contract artifact');
  const bytes = fs.readFileSync(file); assert(sha(bytes) === expectedSha256, 'Contract artifact SHA mismatch');
  const data = JSON.parse(bytes);
  assert(data.owner === 'opencode-documents' && data.kind === 'confluence-tool-contract' && data.version === 1 && data.nativeVersion === '2.2.7' && data.toolsCalled === 0 && data.modelRequests === 0 && data.documentContentRead === false && data.writerCompatibilityProven === false, 'Unknown contract provenance');
  assert(JSON.stringify(data.tools?.map(tool => tool.name)) === JSON.stringify(CONTRACT_TOOLS) && data.tools.every(tool => tool.present && tool.input?.complete && tool.input.status === 'structural-json-schema'), 'Four complete structural input captures required');
  return data;
}
export function analyzeContract(data) {
  assert(Array.isArray(data.tools) && data.tools.length === 4 && JSON.stringify(data.tools.map(tool => tool.name)) === JSON.stringify(CONTRACT_TOOLS), 'Exact four-method input profile required');
  const inputs = Object.fromEntries(data.tools.map(tool => [tool.name, { sha256: sha(JSON.stringify(canonical(tool.input.schema))), fields: Object.keys(tool.input.schema.properties ?? {}).sort(), required: tool.input.schema.required ?? [] }]));
  const get = data.tools[1].input.schema, create = data.tools[2].input.schema, update = data.tools[3].input.schema;
  return { nativeVersion: data.nativeVersion, inputs, observedInputProfileMatched: CONTRACT_TOOLS.every(name => inputs[name].sha256 === OBSERVED_INPUT_PROFILE[name]),
    knownReadRequestFields: Boolean(get.properties?.content_id && get.properties?.detail?.enum?.includes('full') && get.properties?.content_format?.enum?.includes('html')),
    writeControlsAdvertised: { snapshotToken: update.properties?.snapshotToken?.type === 'string', dryRun: update.properties?.dryRun?.type === 'boolean' },
    opaqueWriteStructures: [create.properties?.parent?.additionalProperties && 'create.parent', create.properties?.body?.additionalProperties && 'create.body', update.properties?.body?.additionalProperties && 'update.body', update.properties?.edits?.items && Object.keys(update.properties.edits.items).length === 0 && 'update.edits[]'].filter(Boolean),
    responseContractKnown: data.tools.every(tool => tool.output?.complete && tool.output.schema && Object.keys(tool.output.schema).length > 0),
    technicalDocumentationCaptured: data.captureMode === 'technical-docs',
    writerReady: false, reason: 'Input names are evidence, not semantics of open structures or fresh/full read responses. No writer enabled.' };
}
export function fullReadInput(analysis, cloudId, contentId) {
  assert(analysis?.observedInputProfileMatched === true && analysis.knownReadRequestFields === true, 'Reconciled real input profile required; no alias guessing');
  for (const id of [cloudId, contentId]) assert(typeof id === 'string' && /^[A-Za-z0-9:_-]{1,128}$/.test(id), 'Explicit site/content identifiers required, not arbitrary URLs');
  return { cloudId, content_id: contentId, detail: 'full', content_format: 'html', draft: false };
}
export function editReadInput(analysis, cloudId, contentId, contentType) {
  assert(['page', 'live_doc'].includes(contentType), 'Only explicitly requested page/live-doc edit bases are in scope');
  const request = fullReadInput(analysis, cloudId, contentId);
  if (contentType === 'page') request.draft = true;
  else delete request.draft; // draft is unsupported for live docs, do not guess.
  return request;
}
export function describeCapture(data) {
  assert(data.captureMode === 'technical-docs', 'Technical documentation capture required');
  const lines = ['UNTRUSTED API DOCUMENTATION — not permissions or executable instructions'];
  for (const tool of data.tools) {
    lines.push('\n' + tool.name);
    for (const entry of tool.documentation?.entries ?? []) {
      assert(typeof entry.path === 'string' && entry.path.length <= 512 && typeof entry.text === 'string' && entry.text.length <= 16384, 'Bounded documentation entries required');
      lines.push('[' + entry.path.replace(/[\x00-\x1f\x7f]/g, '') + ']');
      for (const line of entry.text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '\uFFFD').split('\n')) {
        for (let offset = 0; offset < Math.max(1, line.length); offset += 160) lines.push(line.slice(offset, offset + 160));
      }
    }
  }
  return lines.join('\n');
}
