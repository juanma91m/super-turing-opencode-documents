#!/usr/bin/env python3
"""Validate only the installed broker route; never execute a converter."""
import importlib.util
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True


def check(command):
    broker = Path(__file__).resolve().parent / 'planner_shell.py'
    spec = importlib.util.spec_from_file_location('documents_broker', broker)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    argv = module.literal_argv(command)
    if len(argv) < 5 or argv[:4] != ['python3', str(broker), 'helper', 'document-review']:
        raise ValueError('Only the installed document-review broker route is enabled')
    module.check_invocation(command, Path.cwd())


if __name__ == '__main__':
    try:
        if sys.argv[1:] != ['--check-command']:
            raise ValueError('Use --check-command with JSON stdin')
        check(json.load(sys.stdin)['command'])
    except (ValueError, KeyError, TypeError, OSError):
        print('Document reader command blocked; values suppressed; converter not executed', file=sys.stderr)
        raise SystemExit(2)
