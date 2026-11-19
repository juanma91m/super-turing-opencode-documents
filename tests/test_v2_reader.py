import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class ReaderV2Tests(unittest.TestCase):
    def test_fixture_generation_is_deterministic_and_input_only(self):
        fixtures = load('reader_fixtures', ROOT / 'v2/reader/fixtures.py')
        first, second = fixtures.fixtures(), fixtures.fixtures()
        self.assertEqual(first, second)
        self.assertEqual(set(first), {'sample text.txt', 'sample document.odt', 'sample image.png'})
        self.assertTrue(first['sample image.png'].startswith(b'\x89PNG'))
        self.assertTrue(first['sample document.odt'].startswith(b'PK'))

    def test_preflight_compares_only_reader_assets_and_does_not_convert_or_install(self):
        preflight = load('reader_preflight', ROOT / 'v2/reader/preflight.py')
        with tempfile.TemporaryDirectory() as temp:
            config = Path(temp)
            for relative in preflight.ASSETS:
                target = config / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(ROOT / relative, target)
            result = preflight.inspect(str(config))
            self.assertTrue(result['readerAssetsMatch'])
            self.assertFalse(result['installAttempted'])
            self.assertEqual(result['conversionsIssued'], 0)
            with (config / 'scripts/review_document.py').open('a') as output: output.write('\n# Drift fixture\n')
            with self.assertRaises(ValueError): preflight.inspect(str(config))

    def test_checker_uses_canonical_broker_without_executing_helper(self):
        core = ROOT.parent / 'opencode-stack'
        if not (core / 'scripts/planner_shell.py').is_file(): self.skipTest('Core source required')
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            config = root / 'config'
            (config / 'scripts').mkdir(parents=True)
            (config / 'planner-helpers').mkdir()
            shutil.copyfile(core / 'scripts/planner_shell.py', config / 'scripts/planner_shell.py')
            shutil.copyfile(ROOT / 'scripts/review_document.py', config / 'scripts/review_document.py')
            shutil.copyfile(ROOT / 'planner-helpers/documents.json', config / 'planner-helpers/documents.json')
            checker = config / 'scripts/document_review_check.py'
            shutil.copyfile(ROOT / 'v2/reader/check-helper.py', checker)
            command = f'python3 {config / "scripts/planner_shell.py"} helper document-review --source "not-created.odt" --render'
            def check(value):
                return subprocess.run(['python3', str(checker), '--check-command'], input=json.dumps({'command': value}), cwd=root,
                                      capture_output=True, text=True, timeout=10)
            self.assertEqual(check(command).returncode, 0)
            self.assertFalse((root / 'tmp').exists(), 'Validator must not run the reader')
            for bad in (command + '; touch app.py', command + ' --output app.py', command.replace('not-created.odt', '../outside.odt'), command.replace('helper document-review', 'helper unknown')):
                self.assertNotEqual(check(bad).returncode, 0)
            self.assertFalse((root / 'tmp').exists())


if __name__ == '__main__': unittest.main()
