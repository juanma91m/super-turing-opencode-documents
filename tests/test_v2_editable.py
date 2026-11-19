import copy
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('editable_v2', ROOT / 'v2/compatibility/editable.py')
editable = importlib.util.module_from_spec(spec)
spec.loader.exec_module(editable)


class EditableTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='document-editable-', dir='/tmp/opencode'); self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.output = self.root / 'artifact-studio/artifacts/output'; self.output.mkdir(parents=True)
        self.source = self.output / 'source.docx'; self.make_zip({'word/document.xml': '<document/>'})
        self.spec = self.root / 'artifact-studio/spec.json'; self.spec.write_text('{"version":"1.0"}')
        binary = self.root / 'converter'; binary.write_text('#!/bin/sh\nexit 99\n'); binary.chmod(0o700)
        bound = {'path': str(binary), 'sha256': hashlib.sha256(binary.read_bytes()).hexdigest()}
        self.value = {'root': str(self.root), 'source': str(self.source), 'spec': str(self.spec), 'name': 'fixture', 'binding': {key: dict(bound) for key in ('office', 'pdfinfo', 'pdftoppm')}}

    def make_zip(self, entries):
        with zipfile.ZipFile(self.source, 'w') as archive:
            for name, content in entries.items(): archive.writestr(name, content)

    def test_closed_plan_has_hashes_and_no_conversion_writes(self):
        with patch.object(editable.subprocess, 'run', side_effect=AssertionError('Must not execute')):
            result = editable.plan(self.value)
        self.assertIn('sourceSha256', result[-1]); self.assertFalse(result[3].exists()); self.assertFalse(result[4].exists())

    def test_paths_types_args_symlinks_hardlinks_and_runtime_drift_refused(self):
        for change in ({'source': '/etc/passwd'}, {'source': 'artifact-studio/source.qmd'}, {'name': '../escape'}, {'shell': 'not-allowed'}):
            with self.subTest(change=change), self.assertRaises(ValueError): editable.plan({**self.value, **change})
        self.source.rename(self.output / 'original.docx'); self.source.symlink_to(self.output / 'original.docx')
        with self.assertRaises(ValueError): editable.plan(self.value)
        self.source.unlink(); self.source.hardlink_to(self.output / 'original.docx')
        with self.assertRaises(ValueError): editable.plan(self.value)
        self.source.unlink(); (self.output / 'original.docx').rename(self.source)
        bad = copy.deepcopy(self.value); bad['binding']['office']['sha256'] = '0' * 64
        with self.assertRaises(ValueError): editable.plan(bad)

    def test_office_macro_embedded_external_duplicate_or_unsafe_entries_refused(self):
        relation = '<Relationships><Relationship TargetMode="External" Target="https://outside.invalid/image.png" Type="image"/></Relationships>'
        for bad in ({'word/vbaProject.bin': 'macro'}, {'word/embeddings/a.bin': 'embedded'}, {'../escape': 'data'}, {'word/_rels/document.xml.rels': relation}):
            self.make_zip({'word/document.xml': '<document/>', **bad})
            with self.subTest(entry=list(bad)), self.assertRaises(ValueError): editable.plan(self.value)
        self.make_zip({'word/document.xml': '<w:document xmlns:w="urn:fixture"><w:instrText>DDEAUTO untrusted</w:instrText></w:document>'})
        with self.assertRaises(ValueError): editable.plan(self.value)

    def test_input_approval_changes_existing_delivery_and_stale_lock_never_execute_converter(self):
        value = {**self.value, 'expected': editable.plan(self.value)[-1]}; self.spec.write_text('{"changed":true}')
        with patch.object(editable.subprocess, 'run', side_effect=AssertionError('Must not execute')):
            with self.assertRaises(ValueError): editable.convert(value)
            value['expected'] = editable.plan(self.value)[-1]
            lock = self.root / 'artifact-studio/.editable-fixture.lock'; lock.write_text('UNKNOWN_OWNER')
            with self.assertRaises(FileExistsError): editable.convert(value)
            self.assertEqual(lock.read_text(), 'UNKNOWN_OWNER'); lock.unlink()
            target = self.output / 'fixture-odt'; target.mkdir(); (target / 'keep').write_text('KEEP')
            with self.assertRaises(ValueError): editable.plan(value)
            self.assertEqual((target / 'keep').read_text(), 'KEEP')

    def test_converter_failure_preserves_inputs_and_does_not_publish_partial_set(self):
        value = {**self.value, 'expected': editable.plan(self.value)[-1]}; before = self.source.read_bytes()
        with self.assertRaises(ValueError): editable.convert(value)
        self.assertEqual(self.source.read_bytes(), before)
        self.assertFalse((self.output / 'fixture-odt').exists())
        self.assertFalse((self.root / 'artifact-studio/artifacts/previews/fixture-odt').exists())
        self.assertFalse(list((self.root / 'artifact-studio').glob('.editable-*')))

    def test_converter_environment_drops_credentials_proxies_and_injection(self):
        def fake_run(argv, **options):
            self.assertFalse(options.get('shell', False))
            for key in ('OPENCODE_PASSWORD', 'OPENAI_API_KEY', 'GAMMA_API_KEY', 'PYTHONPATH', 'LD_PRELOAD', 'HTTP_PROXY', 'HTTPS_PROXY'):
                self.assertNotIn(key, options['env'])
            self.assertEqual(options['env']['HOME'], str(self.root))
            return type('Result', (), {'returncode': 0, 'stdout': b'OK'})()
        with patch.object(editable.subprocess, 'run', side_effect=fake_run):
            self.assertEqual(editable.command(['/fixed/converter'], self.root, self.root), 'OK')


if __name__ == '__main__': unittest.main()
