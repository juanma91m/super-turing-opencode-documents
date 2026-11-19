import { Plugin } from '@opencode/plugin';
import fs from 'node:fs';
import path from 'node:path';
import { projectCatalog, technicalDocumentation, CONTRACT_TOOLS, REFERENCE_CONTRACT_TOOLS } from '../catalog-schema.mjs';

export default Plugin.define({ id: 'opencode-documents.confluence-catalog-probe', async setup(ctx) {
  await ctx.tool.hook('execute.before', event => {
    if (event.tool.startsWith('atlassian-rovo_')) throw new Error('Contract probe never executes Atlassian tools, including reads');
  });
  await ctx.command.transform(editor => editor.add({ name: 'documents-confluence-catalog', description: 'Project selected native Confluence schemas to an owned metadata receipt. No tool call, document/session content or model inference.', execute: async input => {
    const session = await ctx.session.get({ sessionID: input.sessionID });
    if (session.agent !== 'agent-design') throw new Error('Contract probe belongs to agent-design');
    const nonce = input.prompt?.text;
    if (typeof nonce !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(nonce) || input.prompt.files?.length || input.prompt.skills?.length || input.prompt.agents?.length) throw new Error('Contract probe accepts only its exact nonce, no attachments');
    await ctx.permission.assert({ sessionID: session.id, agent: session.agent, action: 'documents-confluence-catalog', resources: ['catalog:atlassian-rovo'] });
    let registry = await ctx.tool.list();
    const deadline = Date.now() + 5000;
    while (!CONTRACT_TOOLS.every(name => registry.some(tool => tool.id === name)) && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 100)); registry = await ctx.tool.list();
    }
    const references = (ctx.options as any).references === true;
    const tools = projectCatalog(registry,references ? REFERENCE_CONTRACT_TOOLS : CONTRACT_TOOLS);
    const includeDocs = (ctx.options as any).technicalDocs === true;
    if (includeDocs) for (const item of tools) {
      const raw = registry.find(tool => tool.id === item.name);
      if (raw) (item as any).documentation = technicalDocumentation(raw);
    }
    const receipt = { owner: 'opencode-documents', kind: 'confluence-tool-contract', version: 1, nonce, capturedAt: new Date().toISOString(), captureMode: references ? 'reference-structural' : includeDocs ? 'technical-docs' : 'structural', nativeVersion: ctx.app.version, tools,
      ...(references ? {relatedToolNames:registry.map(tool=>tool.id).filter(name=>/^atlassian-rovo_[A-Za-z0-9_-]{1,128}$/.test(name)&&/Confluence|[Ee]xecute|[Ff]ormat|[Ss]pace/.test(name))} : {}), toolsCalled: 0, modelRequests: 0, documentContentRead: false, writerCompatibilityProven: false };
    const directory = (ctx.options as any).receiptDir;
    if (!path.isAbsolute(directory)) throw new Error('Owned catalog receipt directory required');
    for (let current = directory;; current = path.dirname(current)) { if (fs.existsSync(current) && fs.lstatSync(current).isSymbolicLink()) throw new Error('Catalog receipt symlink refused'); if (current === path.dirname(current)) break; }
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    fs.writeFileSync(path.join(directory, nonce + '.json'), JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  } }));
} });
