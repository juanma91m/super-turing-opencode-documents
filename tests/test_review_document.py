#!/usr/bin/env python3
"""Document reader boundary tests and local converter smoke tests (synthetic data)."""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET

REPO = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('review_document', REPO / 'scripts/review_document.py')
reader = importlib.util.module_from_spec(spec)
spec.loader.exec_module(reader)


def args(source, **kwargs):
    return argparse.Namespace(source=source, render=kwargs.get('render', False),
                              first_page=kwargs.get('first_page', 1),
                              last_page=kwargs.get('last_page'))


class BoundaryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        (self.root / 'document with spaces.txt').write_text('Synthetic review evidence', encoding='utf-8')

    def test_text_and_original_preserved(self):
        source = self.root / 'document with spaces.txt'
        before = hashlib.sha256(source.read_bytes()).hexdigest()
        result = reader.review(args(source.name), self.root)
        self.assertEqual(Path(result['text']).read_text(), 'Synthetic review evidence')
        self.assertTrue(Path(result['text']).is_relative_to(self.root / 'tmp/document-review'))
        self.assertEqual(before, hashlib.sha256(source.read_bytes()).hexdigest())
        self.assertTrue(Path(result['output_dir'], 'review.json').is_file())

    def test_reject_absolute_and_traversal(self):
        for source in ('/etc/passwd', '../document.txt'):
            with self.subTest(source=source), self.assertRaises(ValueError):
                reader.review(args(source), self.root)

    def test_reject_outside_symlink(self):
        (self.root / 'external.txt').symlink_to('/etc/hosts')
        with self.assertRaises(ValueError):
            reader.review(args('external.txt'), self.root)

    def test_reject_sensitive_inputs_even_via_alias(self):
        (self.root / '.env.local.txt').write_text('not a real secret')
        (self.root / 'alias.txt').symlink_to(self.root / '.env.local.txt')
        for source in ('.env.local.txt', 'alias.txt'):
            with self.subTest(source=source), self.assertRaises(ValueError):
                reader.review(args(source), self.root)

    def test_reject_output_symlink(self):
        (self.root / 'tmp').symlink_to(self.root, target_is_directory=True)
        with self.assertRaises(ValueError):
            reader.review(args('document with spaces.txt'), self.root)

    def test_reject_nested_output_symlink(self):
        (self.root / 'tmp').mkdir()
        (self.root / 'tmp/document-review').symlink_to(self.root, target_is_directory=True)
        with self.assertRaises(ValueError):
            reader.review(args('document with spaces.txt'), self.root)

    def test_reject_unsupported(self):
        (self.root / 'payload.sh').write_text('exit 0')
        with self.assertRaises(ValueError):
            reader.review(args('payload.sh'), self.root)

    def test_reject_size_and_binary_text(self):
        with patch.object(reader, 'MAX_INPUT', 1), self.assertRaises(ValueError):
            reader.review(args('document with spaces.txt'), self.root)
        (self.root / 'binary.txt').write_bytes(b'\x00\xff')
        with self.assertRaises(ValueError):
            reader.review(args('binary.txt'), self.root)

    def test_invalid_page_options(self):
        for values in ({'first_page': 0}, {'first_page': 2}, {'last_page': 2}):
            with self.subTest(values=values), self.assertRaises(ValueError):
                reader.review(args('document with spaces.txt', **values), self.root)

    def test_failed_review_cleans_own_output(self):
        (self.root / 'bad.pdf').write_bytes(b'not a PDF')
        with patch.object(reader, 'run', side_effect=ValueError('invalid PDF')), self.assertRaises(ValueError):
            reader.review(args('bad.pdf'), self.root)
        self.assertEqual(list((self.root / 'tmp/document-review').iterdir()), [])

    def test_office_profile_security_values(self):
        source = self.root / 'sample.rtf'
        source.write_text(r'{\rtf1 Synthetic}')
        scratch = self.root / 'scratch'
        scratch.mkdir()

        def fake_convert(command, cwd):
            profile = ET.parse(cwd / 'profile/user/registrymodifications.xcu')
            settings = {item.attrib['{http://openoffice.org/2001/registry}path']:
                        item.find('prop/value').text for item in profile.getroot()}
            self.assertEqual(settings['/org.openoffice.Office.Common/Security/Scripting'], '3')
            # Never is 2 in Writer but 1 in Calc (not UNO UpdateDocMode=0).
            self.assertEqual(settings['/org.openoffice.Office.Writer/Content/Update'], '2')
            self.assertEqual(settings['/org.openoffice.Office.Calc/Content/Update'], '1')
            (self.root / 'input.pdf').write_bytes(b'%PDF synthetic')

        with patch.object(reader, 'binary', return_value='libreoffice'), patch.object(reader, 'run', side_effect=fake_convert):
            reader.office_pdf(source, self.root, scratch)

    def test_broker_registration_preserves_shell_boundary(self):
        broker_path = Path.home() / '.config/opencode/scripts/planner_shell.py'
        if not broker_path.exists():
            self.skipTest('Core planner broker not installed')
        broker_spec = importlib.util.spec_from_file_location('planner_shell', broker_path)
        broker = importlib.util.module_from_spec(broker_spec)
        broker_spec.loader.exec_module(broker)
        config = self.root / 'trusted-config'
        (config / 'scripts').mkdir(parents=True)
        (config / 'planner-helpers').mkdir()
        shutil.copyfile(REPO / 'scripts/review_document.py', config / 'scripts/review_document.py')
        shutil.copyfile(REPO / 'planner-helpers/documents.json', config / 'planner-helpers/documents.json')
        command = f'python3 {broker_path} helper document-review --source "document with spaces.txt" --render'
        broker.check_invocation(command, self.root, project=self.root, config=config)
        for bad in (command + '; touch app.py', command + ' --output app.py',
                    command.replace('document with spaces.txt', '../outside.odt'),
                    'python3 -c "print(1)"'):
            with self.subTest(command=bad), self.assertRaises(ValueError):
                broker.check_invocation(bad, self.root, config=config)
        with self.assertRaises(ValueError):
            broker.check_invocation(command, self.root, project=self.root / 'different-project', config=config)


@unittest.skipUnless(all(shutil.which(cmd) for cmd in ('libreoffice', 'pdfinfo', 'pdftotext', 'pdftoppm')),
                     'Local LibreOffice and Poppler are required for integration')
class ConverterTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.root = Path(cls.temp.name).resolve()
        cls.original = cls.root / 'synthetic attachment.rtf'
        cls.original.write_text(r'{\rtf1\ansi Synthetic DOCUMENT REVIEW TEST\par First page.\page Second page evidence.}', encoding='ascii')
        cls.scratch = cls.root / 'conversion'
        cls.scratch.mkdir()
        # Derive real binary DOC/OOXML DOCX/ODT from synthetic RTF; no private fixtures.
        for extension in ('odt', 'doc', 'docx'):
            reader.run([reader.binary('libreoffice'),
                        f'-env:UserInstallation={(cls.scratch / "profile").as_uri()}',
                        '--headless', '--convert-to', extension, '--outdir', str(cls.root),
                        str(cls.original)], cls.scratch)
            if not (cls.root / f'synthetic attachment.{extension}').is_file():
                raise AssertionError(f'Could not create {extension} fixture')

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def test_office_formats_text_pages_and_previews(self):
        for extension in ('rtf', 'odt', 'doc', 'docx'):
            source = self.root / f'synthetic attachment.{extension}'
            before = source.read_bytes()
            with self.subTest(format=extension):
                result = reader.review(args(source.name, render=True), self.root)
                text = Path(result['text']).read_text()
                self.assertIn('DOCUMENT REVIEW TEST', text)
                self.assertIn('Second page evidence.', text)
                self.assertIn('=== Page 2 ===', text)
                self.assertEqual(result['page_count'], 2)
                self.assertEqual(len(result['page_images']), 2)
                for page in result['page_images']:
                    self.assertTrue(Path(page).read_bytes().startswith(b'\x89PNG\r\n\x1a\n'))
                self.assertEqual(source.read_bytes(), before)
                self.assertFalse(list(Path(result['output_dir']).glob('work-*')))

    def test_pdf_and_page_range(self):
        converted = reader.review(args('synthetic attachment.odt'), self.root)
        pdf = Path(converted['pdf'])
        result = reader.review(args(str(pdf.relative_to(self.root)), render=True, first_page=2, last_page=2), self.root)
        self.assertEqual(result['rendered_range'], [2, 2])
        self.assertEqual(len(result['page_images']), 1)
        with self.assertRaises(ValueError):
            reader.review(args(str(pdf.relative_to(self.root)), render=True, last_page=21), self.root)

    def test_installed_broker_end_to_end(self):
        config = Path.home() / '.config/opencode'
        broker = config / 'scripts/planner_shell.py'
        if not broker.exists() or not (config / 'planner-helpers/documents.json').exists():
            self.skipTest('Installed Documents helper not available')
        command = ['python3', str(broker), 'helper', 'document-review',
                   '--source', 'synthetic attachment.odt', '--render']
        result = subprocess.run(command, cwd=self.root, capture_output=True, text=True, timeout=60)
        self.assertEqual(result.returncode, 0, result.stderr)
        report = json.loads(result.stdout)
        self.assertIn('DOCUMENT REVIEW TEST', Path(report['text']).read_text())
        self.assertEqual(len(report['page_images']), 2)


if __name__ == '__main__':
    unittest.main(verbosity=2)
