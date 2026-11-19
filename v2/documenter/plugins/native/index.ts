import { Plugin } from '@opencode/plugin';
import { createRuntime } from '../../runtime.mjs';
import { roleTools, DOC_CHILDREN, DOCUMENT_ROLES } from '../../policy.mjs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export default Plugin.define({ id: 'opencode-documents.native', async setup(ctx) {
  const options = ctx.options as any;
  const mode = options.delegationMode ?? 'documenter-only';
  if (!['documenter-only', 'composed'].includes(mode)) throw new Error('Unreviewed document delegation mode');
  const stateDir = options.projectScopedState ? path.join(options.stateDir, createHash('sha256').update(ctx.location.directory).digest('hex').slice(0, 24)) : options.stateDir;
  const runtime = createRuntime(options.binding, ctx.location.directory, stateDir, { workshop: mode === 'documenter-only' });
  if (options.compatibility) { const { registerEditable } = await import('../../../compatibility/native.mjs'); await registerEditable(ctx, runtime); }
  if (options.qmd) { const { registerQmd } = await import('../../../compatibility/qmd-native.mjs'); await registerQmd(ctx); }
  if (options.confluenceReferences) {
    const { registerConfluenceReferences } = await import('../../../confluence/references.mjs');
    await registerConfluenceReferences(ctx);
  }
  await ctx.tool.transform(editor => {
    for (const definition of options.definitions) editor.add({
      name: definition.name, description: definition.description, input: definition.input,
      options: { codemode: false },
      execute: async (input: any, context: any) => {
        if (!(roleTools[context.agent] ?? []).includes(definition.name)) throw new Error('Document tool is outside the executing role');
        await ctx.permission.assert({ sessionID: context.sessionID, agent: context.agent,
          source: { type: 'tool', messageID: context.messageID, id: context.id }, action: definition.name, resources: ['*'] });
        return { content: await runtime.execute(definition.name, input, context.signal) };
      },
    });
  });
  await ctx.session.hook('context', event => {
    if (mode === 'documenter-only' && event.agent !== 'documenter') delete event.tools.subagent;
  });
  await ctx.tool.hook('execute.before', async event => {
    if (mode === 'composed' && DOCUMENT_ROLES.includes(event.agent)) {
      if (event.tool === 'shell') throw new Error('Document roles do not have shell; use approved native document tools');
    }
    if (event.tool !== 'subagent') return;
    if (event.agent !== 'documenter') {
      if (mode === 'composed') return; // Other roles remain bounded by Core + the general contract.
      throw new Error('Only Documenter may dispatch document specialists in this pilot');
    }
    // Native schema is validated by Core. The guard recognizes the native
    // single-target shape and never broadens an unknown shape by guessing.
    const input = event.input as any;
    const target = input.agent;
    if (typeof target !== 'string' || !DOC_CHILDREN.includes(target)) throw new Error('Documenter subagent target is outside the approved document roles');
    if (input.sessionID) {
      const child = await ctx.session.get({ sessionID: input.sessionID });
      if (child.parentID !== (event as any).sessionID || child.agent !== target) throw new Error('Documenter cannot resume an unrelated child/session');
    }
  });
  return () => runtime.close();
} });
