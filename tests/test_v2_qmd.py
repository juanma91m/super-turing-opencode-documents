import copy
import base64
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import shutil
import socket
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('static_qmd', ROOT / 'v2/compatibility/qmd.py')
qmd = importlib.util.module_from_spec(spec); spec.loader.exec_module(qmd)


def bound(file):
    file = Path(file).resolve(); return {'path': str(file), 'sha256': hashlib.sha256(file.read_bytes()).hexdigest()}


class QmdTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        runtime = Path.home() / '.local/share/super-turing-opencode-documents/runtime/quarto-1.10.18'
        cls.binding = {'quartoRoot': str(runtime), 'runtimePins': {name: bound(runtime / name)['sha256'] for name in ('bin/quarto', 'bin/tools/x86_64/deno', 'bin/tools/x86_64/pandoc', 'bin/tools/x86_64/typst')}, 'sandbox': bound('/usr/bin/bwrap'), 'converters': {key: bound(file) for key, file in {'office': '/usr/bin/libreoffice', 'pdfinfo': '/usr/bin/pdfinfo', 'pdftoppm': '/usr/bin/pdftoppm'}.items()}, 'templates': {name: {'qmd': bound(ROOT / 'documents/templates' / name / 'template.qmd'), 'style': bound(ROOT / 'documents/templates' / name / 'style.typ')} for name in qmd.PROFILES}, 'filter': bound(ROOT / 'documents/filters/pagebreak.lua'), 'reference': bound(ROOT / 'documents/reference/reference.odt')}
        cls.binding['officeRegistry'] = bound('/usr/lib/libreoffice/share/.registry/main.xcd')

    def setUp(self):
        self.directory = Path(tempfile.mkdtemp(prefix='static-qmd-', dir='/tmp/opencode'))
        self.addCleanup(lambda: print('PUBLIC_QMD_EVIDENCE=' + str(self.directory)) if os.environ.get('KEEP_QMD_FIXTURE') == '1' and self._testMethodName.startswith('test_integration') else shutil.rmtree(self.directory))
        self.root = self.directory / 'project'; self.source_dir = self.root / 'artifact-studio/source'; self.source_dir.mkdir(parents=True)
        self.source = self.source_dir / 'source.qmd'
        self.baseline = (ROOT / 'documents/templates/trabajo-practico/template.qmd').read_text()
        self.source.write_text(self.baseline); shutil.copyfile(ROOT / 'documents/templates/trabajo-practico/style.typ', self.source_dir / 'style.typ')
        self.value = {'root': str(self.root), 'source': str(self.source), 'template': 'trabajo-practico', 'name': 'fixture', 'editable': 'none', 'assets': [], 'binding': copy.deepcopy(self.binding), 'scratch': str(self.directory / 'scratch')}

    def test_static_header_closed_profile_rejects_duplicate_keys_filters_engines_hooks_and_active_syntax(self):
        qmd.static_header(self.baseline, self.baseline)
        for addition in ('filters: [evil.lua]', 'engine: jupyter', 'project:\n  pre-render: arbitrary', 'title: "duplicate"', 'knitr: true'):
            bad = self.baseline.replace('lang: es', 'lang: es\n' + addition)
            with self.subTest(addition=addition), self.assertRaises(ValueError): qmd.static_header(bad, self.baseline)
        for code in ('```{python}\nprint(1)\n```', '`{python} 1 + 1`', '`r 1 + 1`', '{{< include other.qmd >}}', '```{bash}\ncommand\n```'):
            with self.subTest(code=code), self.assertRaises(ValueError): qmd.static_header(self.baseline + '\n' + code, self.baseline)
        qmd.static_header(self.baseline + '\n```{=tex}\n\\newpage\n```\n', self.baseline)

    def test_ast_rejects_raw_typst_html_active_attributes_and_external_image_resources(self):
        ast = lambda block: {'pandoc-api-version': [1, 23], 'meta': {}, 'blocks': [block]}
        qmd.validate_ast(ast({'t': 'RawBlock', 'c': ['tex', '\\newpage']}))
        for block in ({'t': 'RawBlock', 'c': ['typst', '#read("outside")']}, {'t': 'RawInline', 'c': ['html', '<script/>']}, {'t': 'Div', 'c': [['', ['cell'], [['eval', 'true']]], []]}, {'t': 'Image', 'c': [['', [], []], [], ['https://outside.invalid/x.png', '']]}, {'t': 'Cite', 'c': []}):
            with self.subTest(node=block['t']), self.assertRaises(ValueError): qmd.validate_ast(ast(block))

    def test_source_resource_hashes_scope_and_destination_refusals(self):
        first = qmd.inputs(self.value)
        value = {**self.value, 'expected': first[3]}; self.source.write_text(self.baseline + '\nchanged')
        with self.assertRaises(ValueError): qmd.inputs(value)
        self.source.write_text(self.baseline)
        for change in ({'source': '/etc/passwd'}, {'assets': ['../outside.png']}, {'assets': ['extra.lua']}, {'scratch': str(self.root / 'scratch')}, {'name': '../escape'}):
            with self.subTest(change=change), self.assertRaises(ValueError): qmd.inputs({**self.value, **change})
        (self.source_dir / 'style.typ').write_text('changed')
        with self.assertRaises(ValueError): qmd.inputs(self.value)

    def test_required_sandbox_no_network_or_host_source_visibility(self):
        work = self.directory / 'work'; (work / 'project').mkdir(parents=True); (work / 'home').mkdir()
        marker = self.root / 'HOST_PRIVATE_MARKER'; marker.write_text('MUST_NOT_BE_VISIBLE')
        listener = socket.socket(); listener.bind(('127.0.0.1', 0)); listener.listen(); self.addCleanup(listener.close)
        script = 'import os,socket; assert not os.path.exists(' + repr(str(marker)) + '); assert "OPENCODE_PASSWORD" not in os.environ; s=socket.socket(); s.settimeout(.2)\ntry: s.connect(("127.0.0.1",' + str(listener.getsockname()[1]) + ')); raise AssertionError("network escaped")\nexcept OSError: pass\nprint("ISOLATION_OK")'
        self.assertIn(b'ISOLATION_OK', qmd.sandbox(self.binding, work, ['/usr/bin/python3', '-I', '-c', script]))
        denied = copy.deepcopy(self.binding); denied['sandbox'] = bound('/usr/bin/false')
        with self.assertRaises(ValueError): qmd.sandbox(denied, work, ['/usr/bin/true'])

    def test_plain_parser_isolated_plan_does_not_publish_or_inherit_host_project_hooks(self):
        (self.root / '_quarto.yml').write_text('project:\n  pre-render: MUST_NOT_RUN\n')
        (self.root / '_metadata.yml').write_text('filters: [MUST_NOT_LOAD]\n')
        result = qmd.execute(self.value, planning=True)
        self.assertEqual(result['sourceHashes'][self.source.name], qmd.file_hash(self.source))
        self.assertFalse(Path(result['output']).exists()); self.assertFalse(Path(result['previews']).exists())
        self.assertEqual(self.source.read_text(), self.baseline)

    def test_declared_image_set_exact_and_svg_active_resources_refused(self):
        image = self.source_dir / 'tiny.png'; image.write_bytes(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jL1sAAAAASUVORK5CYII='))
        self.source.write_text(self.baseline + '\n![Public pixel](tiny.png)\n')
        value = {**self.value, 'assets': ['tiny.png']}
        result = qmd.execute(value, planning=True); self.assertEqual(result['sourceHashes']['tiny.png'], qmd.file_hash(image))
        with self.assertRaises(ValueError): qmd.execute(self.value, planning=True)
        image.unlink(); image.symlink_to('/etc/passwd')
        with self.assertRaises(ValueError): qmd.inputs(value)
        svg = self.source_dir / 'active.svg'; svg.write_text('<svg xmlns="http://www.w3.org/2000/svg"><script>not-approved</script></svg>')
        with self.assertRaises(ValueError): qmd.svg_safe(svg)

    def test_atomic_no_replace_and_stale_locks_preserve_unknown_state(self):
        stage = self.directory / 'stage'; stage.mkdir(); (stage / 'keep').write_text('KEEP')
        target = self.directory / 'target'; target.mkdir(); inode = target.stat().st_ino
        with self.assertRaises(ValueError): qmd.publish_new_directory(stage, target)
        self.assertEqual(target.stat().st_ino, inode); self.assertEqual((stage / 'keep').read_text(), 'KEEP')
        planned = qmd.execute(self.value, planning=True)
        lock = self.root / 'artifact-studio/.qmd-fixture.lock'; lock.write_text('UNKNOWN_OWNER')
        with self.assertRaises(FileExistsError): qmd.execute({**self.value, 'expected': planned['sourceHashes']})
        self.assertEqual(lock.read_text(), 'UNKNOWN_OWNER'); self.assertFalse(Path(planned['output']).exists())

    def test_integration_both_canonical_profiles_publish_preserved_sources_and_complete_previews(self):
        for index, profile in enumerate(qmd.PROFILES):
            directory = self.root / 'artifact-studio' / profile; directory.mkdir()
            text = (ROOT / 'documents/templates' / profile / 'template.qmd').read_text()
            # One fixed page break exercises the approved owner filter across PDF
            # and both Office formats without source-defined executable code.
            header = text.split('\n---\n', 1)[0].replace('date: today', 'date: "2026-11-17"')
            body = '\n\n# Muestra pública\n\nTexto sintético para comprobar la publicación local.\n\n```{=tex}\n\\newpage\n```\n\n# Segunda página\n\nNo es un informe de usuario ni una aprobación de calidad independiente.\n'
            source = directory / 'source.qmd'; source.write_text(header + '\n---\n' + body)
            shutil.copyfile(ROOT / 'documents/templates' / profile / 'style.typ', directory / 'style.typ')
            value = {**self.value, 'source': str(source), 'template': profile, 'name': profile, 'editable': 'both' if index == 0 else 'none'}
            before = source.read_bytes(); planned = qmd.execute(value, planning=True)
            result = qmd.execute({**value, 'expected': planned['sourceHashes']})
            self.assertEqual(result['visualQa'], 'pending-independent-review'); self.assertFalse(result['sourceModified'])
            self.assertEqual(source.read_bytes(), before)
            self.assertEqual((Path(result['output']) / 'source/source.qmd').read_bytes(), before)
            for kind in result['formats']:
                self.assertGreater((Path(result['output']) / (profile + '.' + kind)).stat().st_size, 0)
                self.assertEqual(len(list((Path(result['previews']) / kind).glob('page-*.png'))), result['pageCounts'][kind])
            with self.assertRaises(ValueError): qmd.execute(value, planning=True)


if __name__ == '__main__': unittest.main()
