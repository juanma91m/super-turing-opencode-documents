import assert from 'node:assert/strict';
import { DOCUMENT_ROLES, ALL_TOOLS, roleTools, DOC_CHILDREN } from './policy.mjs';

const matches = (pattern, value) => new RegExp('^' + pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*').replaceAll('?', '.') + '$').test(value);
const effect = (rules, action, resource = '*') => rules.findLast(rule => matches(rule.action, action) && matches(rule.resource, resource))?.effect;

export async function inspectDocumenter(get, roles, project) {
  const agents = await get('/api/agent');
  for (const id of roles) {
    const agent = agents.find(item => item.id === id); assert(agent);
    for (const tool of ALL_TOOLS) assert.equal(effect(agent.permissions, tool), (roleTools[id] ?? []).includes(tool) ? 'allow' : 'deny', id + ' ' + tool);
    if (DOCUMENT_ROLES.includes(id)) {
      assert.equal(effect(agent.permissions, 'shell'), 'deny');
      assert.equal(effect(agent.permissions, 'edit', 'app/message.txt'), 'deny');
      assert.equal(effect(agent.permissions, 'edit', project + '/artifact-studio/spec.json'), id === 'documenter' ? 'allow' : 'deny');
      for (const target of DOC_CHILDREN) assert.equal(effect(agent.permissions, 'subagent', target), id === 'documenter' ? 'allow' : 'deny');
      assert.equal(effect(agent.permissions, 'atlassian-rovo_updateConfluenceContent'), 'deny');
    }
  }
  const commands = await get('/api/command');
  for (const name of ['report', 'deck', 'docx', 'artifact', 'artifact-preview', 'artifact-check', 'canvas']) assert(commands.some(item => item.name === name), 'Missing publication command');
  return { documenterRegistered: true, documenterRoles: DOCUMENT_ROLES.length, documenterTools: ALL_TOOLS.length, documenterCommands: 7,
    remotePublicationEnabled: false, independentVisualQa: 'required; real semantic review remains an operator workflow', renderedArtifacts: 0 };
}
