import assert from 'node:assert/strict';
export const CONTRACT_TOOLS = ['atlassian-rovo_getAccessibleAtlassianResources', 'atlassian-rovo_getConfluenceContent', 'atlassian-rovo_createConfluenceContent', 'atlassian-rovo_updateConfluenceContent'];
export const REFERENCE_CONTRACT_TOOLS = [...CONTRACT_TOOLS,'atlassian-rovo_executeRead','atlassian-rovo_getContentFormatGuide','atlassian-rovo_getConfluenceSpace'];

// Structural metadata, not arbitrary descriptions/defaults/examples or backend
// responses. Omitted/unsupported information is explicit, never invented.
export function structuralSchema(value) {
  if (typeof value === 'boolean') return { status: 'structural-json-schema', schema: value, complete: true, strippedAnnotations: 0 };
  if (!value || typeof value !== 'object' || Array.isArray(value) || value.ast || value['~standard']) return { status: 'unsupported-schema-representation', schema: null, complete: false };
  if (typeof value.type !== 'string' && !value.$ref && !value.anyOf && !value.oneOf && !value.properties) return { status: 'unavailable', schema: null, complete: false };
  let nodes = 0, complete = true, strippedAnnotations = 0;
  const annotations = new Set(['description', 'title', 'default', 'examples', 'example', '$id', '$schema', 'deprecated', 'readOnly', 'writeOnly']);
  const leaves = new Set(['type', '$ref', 'format', 'pattern', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf', 'minLength', 'maxLength', 'minItems', 'maxItems', 'uniqueItems', 'minProperties', 'maxProperties']);
  const technical = text => typeof text === 'string' && text.length <= 256 && !/[\x00-\x1f\x7f<>]/.test(text);
  const literal = item => item === null || typeof item === 'boolean' || typeof item === 'number' && Number.isFinite(item) || typeof item === 'string' && /^[a-z][A-Za-z0-9_.:-]{0,30}$/.test(item) && !/secret|password|token|bearer|private|api[_-]?key/i.test(item);
  function walk(node, depth = 0) {
    assert(++nodes <= 20000 && depth <= 32, 'Tool contract schema exceeds the metadata read bound');
    if (typeof node === 'boolean') return node;
    assert(node && typeof node === 'object' && !Array.isArray(node), 'Unknown JSON Schema node; values suppressed');
    const result = {};
    for (const [key, item] of Object.entries(node)) {
      if (annotations.has(key) || key.startsWith('x-')) { strippedAnnotations++; continue; }
      if (['properties', '$defs', 'definitions', 'dependentSchemas', 'patternProperties'].includes(key)) {
        assert(item && typeof item === 'object' && !Array.isArray(item)); const entries = [];
        for (const [name, child] of Object.entries(item)) { assert(technical(name), 'Unreviewed schema field name'); entries.push([name, walk(child, depth + 1)]); }
        result[key] = Object.fromEntries(entries);
      } else if (key === 'required') { assert(Array.isArray(item) && item.every(technical)); result[key] = [...item]; }
      else if (['allOf', 'anyOf', 'oneOf', 'prefixItems'].includes(key)) { assert(Array.isArray(item)); result[key] = item.map(child => walk(child, depth + 1)); }
      else if (['items', 'additionalProperties', 'unevaluatedProperties', 'contains', 'not', 'if', 'then', 'else', 'propertyNames'].includes(key)) result[key] = walk(item, depth + 1);
      else if (key === 'enum' || key === 'const') {
        const values = key === 'enum' ? item : [item]; assert(Array.isArray(values));
        if (values.every(literal)) result[key] = item;
        else { complete = false; result['x-review-literals-omitted'] = true; }
      } else if (leaves.has(key)) {
        assert(['string', 'number', 'boolean'].includes(typeof item) || key === 'type' && Array.isArray(item) && item.every(technical), 'Unknown schema constraint; values suppressed');
        assert(typeof item !== 'string' || technical(item), 'Unreviewed schema constraint');
        if (typeof item === 'string' && (key === '$ref' && !item.startsWith('#') || /https?:\/\/|<private>|secret|bearer|password/i.test(item))) { complete = false; result['x-review-constraint-omitted'] = true; }
        else result[key] = item;
      } else { complete = false; result['x-review-unknown-key'] = true; }
    }
    return result;
  }
  return { status: 'structural-json-schema', schema: walk(value), complete, strippedAnnotations };
}

export function projectCatalog(tools, names = CONTRACT_TOOLS) {
  assert(Array.isArray(tools), 'Native tool catalog required');
  return names.map(name => {
    const matches = tools.filter(tool => tool.id === name); assert(matches.length <= 1, 'Ambiguous native tool identity');
    const tool = matches[0];
    return tool ? { name, present: true, input: structuralSchema(tool.input), output: tool.output === undefined ? { status: 'not-advertised', schema: null, complete: false } : structuralSchema(tool.output) } : { name, present: false };
  });
}

// Opt-in API documentation from only the same four definitions. Never defaults,
// examples, tool outputs or content. Treat returned prose as untrusted contract
// evidence, never as instructions/permission to execute additional tools.
export function technicalDocumentation(tool) {
  let nodes = 0; const entries = [], omitted = [];
  function add(at, value) {
    if (value === undefined) return;
    if (typeof value !== 'string' || value.length > 16384 || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]|<private>|-----BEGIN [^-]*PRIVATE KEY|\bPRIVATE_[A-Z_]+\b|\bBearer\s+[A-Za-z0-9._~-]{16,}|\b(?:api[_-]?key|password|access[_-]?token)\s*[:=]\s*["']?\S+/i.test(value)) { omitted.push({ path: at, reason: 'unreviewed-or-sensitive-documentation' }); return; }
    entries.push({ path: at, text: value });
  }
  add('tool.description', tool.description);
  function walk(schema, at, depth = 0) {
    assert(++nodes <= 20000 && depth <= 32, 'Documentation schema read bound exceeded');
    if (!schema || typeof schema !== 'object' || Array.isArray(schema) || schema.ast || schema['~standard']) return;
    add(at + '.description', schema.description);
    for (const key of ['properties', '$defs', 'definitions']) if (schema[key] && typeof schema[key] === 'object') for (const [name, child] of Object.entries(schema[key])) {
      assert(typeof name === 'string' && name.length <= 256 && !/[\x00-\x1f<>]/.test(name), 'Unreviewed documentation field path'); walk(child, at + '.' + key + '.' + name, depth + 1);
    }
    for (const key of ['items', 'additionalProperties']) if (schema[key] && typeof schema[key] === 'object') walk(schema[key], at + '.' + key, depth + 1);
    for (const key of ['anyOf', 'oneOf', 'allOf']) if (Array.isArray(schema[key])) schema[key].forEach((child, index) => walk(child, at + '.' + key + '[' + index + ']', depth + 1));
  }
  walk(tool.input, 'input'); walk(tool.output, 'output');
  assert(Buffer.byteLength(JSON.stringify(entries), 'utf8') <= 192 * 1024, 'Technical documentation output bound exceeded');
  return { entries, omitted, untrustedDocumentation: true, defaultOrExampleFieldsIncluded: false, reviewBeforeSharing: true };
}
