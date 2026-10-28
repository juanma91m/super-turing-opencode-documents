#!/usr/bin/env python3
"""Source contracts, not an intent classifier or proof of model behavior.

Native loader/effective-permission checks belong to sandbox validation. These
dependency-free assertions deliberately inspect the simple scalar blocks used
by the existing agent files; they are not a replacement YAML/config parser.
"""
from pathlib import Path
import re
import unittest


REPO = Path(__file__).resolve().parents[1]
OVERLAY = REPO / '.opencode'
ROLES = {
    'documenter', 'artifact-planner', 'artifact-renderer', 'visual-qa',
    'content-editor', 'data-viz', 'diagram-designer',
}
RENDER_TOOLS = {
    'artifact-render', 'artifact-preview', 'artifact-validate', 'artifact-fonts',
    'artifact-service-flow', 'artifact-narrated-sequence', 'artifact-verify-receipt',
}


def read(relative):
    return (REPO / relative).read_text(encoding='utf-8')


def agent(name):
    return read(f'.opencode/agent/{name}.md')


def header(text):
    return text.split('---', 2)[1]


def scalar(text, name):
    match = re.search(rf'^{re.escape(name)}: (.+)$', header(text), re.MULTILINE)
    return match.group(1) if match else None


def block(text, name):
    match = re.search(rf'^{re.escape(name)}:\n((?: +[^\n]+\n)+)', header(text), re.MULTILINE)
    return dict(re.findall(r'^  ([^:]+): (.+)$', match.group(1), re.MULTILINE)) if match else {}


class AgentRoutingContracts(unittest.TestCase):
    def test_existing_role_inventory_is_preserved(self):
        self.assertEqual({path.stem for path in (OVERLAY / 'agent').glob('*.md')}, ROLES)

    def test_primary_remains_primary_with_original_limits(self):
        text = agent('documenter')
        self.assertEqual(scalar(text, 'mode'), 'primary')
        self.assertEqual(scalar(text, 'steps'), '40')
        self.assertIsNone(scalar(text, 'model'))
        self.assertEqual({key: block(text, 'permission')[key] for key in ('bash', 'edit', 'task')},
                         {'bash': 'deny', 'edit': 'allow', 'task': 'allow'})
        tools = block(text, 'tools')
        self.assertEqual({key for key in tools if key.startswith('artifact-') or key == 'excalidraw-canvas'},
                         RENDER_TOOLS | {'excalidraw-canvas'})
        for tool in RENDER_TOOLS | {'excalidraw-canvas'}:
            self.assertEqual(tools[tool], 'true')
            self.assertEqual(block(text, 'permission')[tool], 'allow')

    def test_primary_confluence_safety_is_not_relaxed(self):
        text = agent('documenter')
        permissions = block(text, 'permission')
        for tool in ('createConfluenceContent', 'updateConfluenceContent'):
            self.assertEqual(permissions[f'atlassian-rovo_{tool}'], 'ask')
        for clause in ('Every remote creation or update requires interactive confirmation.',
                       'never create another content type or infer a parent.',
                       'read the current content immediately before changing it',
                       'Do not change restrictions, manage spaces, delete content, or write to Jira.'):
            self.assertIn(clause, text)

    def test_direct_routine_work_is_the_default_not_a_shortness_heuristic(self):
        text = agent('documenter')
        for clause in ('Handle routine planning and rendering directly',
                       'request, evidence, template and spec are sufficiently defined',
                       'no mandatory `artifact-planner` → `artifact-renderer` chain',
                       'page count, “brief” and multiple output formats are not delegation triggers',
                       'Ask for material missing information rather than inventing it'):
            self.assertIn(clause, text)

    def test_optional_planning_has_explicit_triggers(self):
        description = scalar(agent('artifact-planner'), 'description')
        self.assertTrue(description.startswith('Optional Artifact Studio planning'))
        for clause in ('complex editorial design', 'coordinated deliverables',
                       'useful separate planning context', 'explicit planning request'):
            self.assertIn(clause, description)
            self.assertIn(clause, agent('documenter'))
        text = agent('artifact-planner')
        self.assertFalse(block(text, 'tools'))
        self.assertEqual(block(text, 'permission'), {
            'read': 'allow', 'glob': 'allow', 'grep': 'allow',
            'edit': 'deny', 'bash': 'deny', 'task': 'deny',
        })
        self.assertIn('Identify missing information explicitly.', text)
        self.assertIn('Do not render, write files, invent data or delegate.', text)

    def test_optional_rendering_requires_validated_input_and_cannot_approve(self):
        text = agent('artifact-renderer')
        description = scalar(text, 'description')
        self.assertTrue(description.startswith('Optional Artifact Studio rendering from validated specs'))
        for clause in ('isolation', 'a batch', 'focused iteration', 'explicit render-only request',
                       'never changes content meaning or grants visual approval'):
            self.assertIn(clause, description)
        self.assertEqual(set(block(text, 'tools')), RENDER_TOOLS)
        self.assertTrue(all(value == 'true' for value in block(text, 'tools').values()))
        for key in ('edit', 'bash', 'task'):
            self.assertEqual(block(text, 'permission')[key], 'deny')
        for tool in RENDER_TOOLS:
            self.assertEqual(block(text, 'permission')[tool], 'allow')
        self.assertIn('Render only validated `DocumentSpec`, `ServiceFlowSpec` and `NarratedSequenceSpec` inputs', text)
        self.assertIn('never change facts or meaning.', text)
        self.assertIn('Do not delegate.', text)

    def test_specialists_remain_subagents_and_handoffs_are_bounded(self):
        for name in ROLES - {'documenter'}:
            with self.subTest(role=name):
                text = agent(name)
                self.assertEqual(scalar(text, 'mode'), 'subagent')
                self.assertEqual(block(text, 'permission')['task'], 'deny')
                self.assertIsNone(scalar(text, 'model'))
        self.assertIn('Pass a bounded brief plus relevant evidence/spec/asset paths, requested outputs, constraints and checks',
                      agent('documenter'))

    def test_independent_qa_is_required_even_for_direct_rendering(self):
        primary = agent('documenter')
        qa = agent('visual-qa')
        self.assertIn('Optional specialization does not make QA optional', primary)
        self.assertIn('independent `visual-qa` agent to inspect every page/slide', primary)
        self.assertIn("renderer's structural checks", primary)
        self.assertIn('repeat at most three times', primary)
        self.assertIn('inspect every preview page or slide', qa)
        self.assertIn('not as a substitute for perceptual review', qa)
        for key in ('edit', 'bash', 'task'):
            self.assertEqual(block(qa, 'permission')[key], 'deny')
        self.assertEqual(block(qa, 'tools')['artifact-render'], 'false')
        for key in ('artifact-preview', 'artifact-validate'):
            self.assertEqual(block(qa, 'permission')[key], 'allow')

    def test_source_privacy_editability_and_failure_guards_remain(self):
        text = agent('documenter')
        for clause in ('Never invent facts or alter meaning to solve layout.',
                       'Prefer local renderers and preserve editability.',
                       'External services require explicit user authorization.',
                       'Never copy private organizational assets into this generic addon or another Git repository.',
                       'Build and validate a sourced `DocumentSpec`',
                       'Never encode canvas coordinates in semantic publication specs.',
                       'do not mistake a preserved last-good target for the rejected candidate.',
                       'run `artifact-verify-receipt` against the committed set',
                       'include the original spec whenever its receipt binds `source-bytes`'):
            self.assertIn(clause, text)

    def test_workflow_required_stages_are_preserved_in_order(self):
        workflow = read('.opencode/skills/artifact-generation/references/workflow.md')
        stages = re.findall(r'^(\d+)\. (.*)$', workflow, re.MULTILINE)
        self.assertEqual([int(number) for number, _ in stages], list(range(1, 15)))
        self.assertEqual(stages[5][1], 'Build a conclusion-led storyline and `DocumentSpec`.')
        self.assertEqual(stages[6][1], 'Validate sources, assets and schema.')
        self.assertEqual(stages[8][1], 'Render with local Typst, PptxGenJS and/or docx.js.')
        self.assertIn('Inspect every page/slide using `visual-qa`', stages[10][1])
        self.assertIn('Repeat at most three times', stages[12][1])
        self.assertIn('artifact-studio/artifacts/output/', stages[13][1])
        for clause in ('`artifact-planner` is optional', '`artifact-renderer` is optional',
                       'including directly rendered work', 'The renderer cannot approve its own output',
                       'never broaden its Task permissions'):
            self.assertIn(clause, workflow)

    def test_seven_studio_commands_still_enter_documenter(self):
        names = {'artifact', 'report', 'deck', 'docx', 'artifact-preview', 'artifact-check', 'canvas'}
        self.assertEqual({path.stem for path in (OVERLAY / 'command').glob('*.md')}, names)
        for name in names:
            with self.subTest(command=name):
                self.assertEqual(scalar(read(f'.opencode/command/{name}.md'), 'agent'), 'documenter')
        self.assertIn('existing artifact', read('.opencode/command/artifact-preview.md'))
        self.assertIn('do not render unless explicitly requested', read('.opencode/command/artifact-check.md'))
        self.assertIn('do not generate or rerender unless requested',
                      read('.opencode/skills/artifact-generation/references/workflow.md'))

    def test_legacy_commands_keep_their_separate_shell_workflow(self):
        for name in ('publicar-documento', 'crear-diagrama'):
            self.assertIsNone(scalar(read(f'commands/{name}.md'), 'agent'))
        publication = read('commands/publicar-documento.md')
        for clause in ('PDF, DOCX u ODT', 'publish_document.py', 'QMD', 'todas'):
            self.assertIn(clause, publication)
        self.assertIn('render_diagram.py', read('commands/crear-diagrama.md'))

    def test_documentation_keeps_routing_and_qa_distinct(self):
        text = read('artifact-studio/README.md')
        for clause in ('### Routing by need', 'Independent `visual-qa` review of every',
                       'page/slide is still required', 'three QA/fix cycles',
                       'Legacy QMD/Quarto', 'attachment reading remain separate workflows',
                       'this routing changes neither tools, permissions, models nor subagent names'):
            self.assertIn(clause, text)


if __name__ == '__main__':
    unittest.main()
