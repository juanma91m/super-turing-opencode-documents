// Pure schema exports from the existing application; no renderer invocation.
import { documentSpecJsonSchema } from '../../artifact-studio/src/spec/index.ts';
import { serviceFlowJsonSchema } from '../../artifact-studio/src/diagrams/service-flow.ts';
import { narratedSequenceJsonSchema } from '../../artifact-studio/src/diagrams/narrated-sequence.ts';
console.log(JSON.stringify({ 'document-spec.schema.json': documentSpecJsonSchema(), 'service-flow.schema.json': serviceFlowJsonSchema(), 'narrated-sequence.schema.json': narratedSequenceJsonSchema() }));
