import assert from 'node:assert/strict';

export async function inspectReader(get) {
  assert((await get('/api/skill')).some(item => item.id === 'lectura-documental'), 'Document reader skill missing');
  const agents = await get('/api/agent');
  assert(!agents.some(item => ['documenter', 'artifact-renderer', 'visual-qa'].includes(item.id)), 'Publication roles do not belong in the reader increment');
  return { documentReader: 'registered broker helper + skill; conversion is tested separately', documentPublicationEnabled: false,
    conversionsIssued: 0, sourceDocumentsMutated: 0 };
}
