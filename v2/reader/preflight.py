#!/usr/bin/env python3
"""Audit only current reader assets and dependency availability; no conversions."""
import json
from pathlib import Path
import shutil
import sys

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ('scripts/review_document.py', 'planner-helpers/documents.json', 'skills/lectura-documental/SKILL.md')


def inspect(config):
    config = Path(config)
    if not config.is_absolute(): raise ValueError('Explicit absolute config required')
    for relative in ASSETS:
        source, installed = ROOT / relative, config / relative
        if source.is_symlink() or installed.is_symlink() or not installed.is_file() or installed.read_bytes() != source.read_bytes():
            raise ValueError('Current reader assets require explicit reconciliation')
    deps = {name: bool(shutil.which(name)) for name in ('libreoffice', 'pdfinfo', 'pdftotext', 'pdftoppm')}
    return {'readerAssetsMatch': True, 'dependencies': deps, 'textAndImages': True,
            'pdf': all(deps[name] for name in ('pdfinfo', 'pdftotext', 'pdftoppm')),
            'office': all(deps.values()), 'installAttempted': False, 'conversionsIssued': 0}


if __name__ == '__main__':
    try:
        print(json.dumps(inspect(json.load(sys.stdin)['config'])))
    except (ValueError, KeyError, TypeError, OSError):
        print('Documents reader preflight failed; values suppressed; no install/conversion attempted', file=sys.stderr)
        raise SystemExit(2)
