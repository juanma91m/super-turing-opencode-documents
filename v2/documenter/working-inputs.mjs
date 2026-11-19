import path from 'node:path';
import { documentSpec, serviceFlowSpec, narratedSequenceSpec } from './fixture-specs.mjs';

// Trusted templates only supply initial bytes. Files in the project remain user
// data, including invalid/in-progress edits; validation belongs to document tools.
export function documenterInputs(project) {
  return Object.entries({ 'document-spec.json': documentSpec, 'service-flow.json': serviceFlowSpec, 'narrated-sequence.json': narratedSequenceSpec })
    .map(([name, value]) => ({ file: path.join(project, 'artifact-studio/fixtures', name), initial: JSON.stringify(value, null, 2) + '\n' }));
}

export function hasManagedInputPins(document, project) {
  const boundary = document.plugins?.find(item => typeof item === 'object' && item.package.endsWith('/workshop-guard/'));
  return documenterInputs(project).some(({ file }) => Object.hasOwn(boundary?.options?.pinned ?? {}, file));
}
