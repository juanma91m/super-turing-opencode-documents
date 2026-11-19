#!/usr/bin/env python3
"""Closed DOCX -> ODT companion conversion. No QMD/Quarto, shell or remote service."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
import zipfile

MAX_FILE = 50 * 1024 * 1024


def require(condition, message):
    if not condition:
        raise ValueError(message)


def confined(root, value, area):
    require(isinstance(value, str) and '\x00' not in value, 'Explicit publication path required')
    candidate = Path(os.path.abspath(root / value))
    require(candidate.is_relative_to(root / area) and candidate != root / area, 'Path outside approved publication area')
    for part in candidate.parts:
        require(not part.lower().startswith('.env') and part.lower() not in ('.git', '.ssh', '.gnupg', 'private', 'credentials', 'credentials.json') and not part.lower().endswith(('.key', '.pem')), 'Sensitive path refused')
    for parent in [candidate, *candidate.parents]:
        require(not parent.is_symlink(), 'Publication symlink refused')
    if candidate.exists() and candidate.is_file():
        require(candidate.stat().st_nlink == 1, 'Publication hardlink refused')
    return candidate


def digest(file):
    require(file.is_file() and 0 < file.stat().st_size <= MAX_FILE, 'Missing/oversized publication input or artifact')
    return hashlib.sha256(file.read_bytes()).hexdigest()


def package(file, kind):
    with zipfile.ZipFile(file) as archive:
        entries = archive.infolist()
        require(0 < len(entries) <= 4000 and sum(entry.file_size for entry in entries) <= 200 * 1024 * 1024, 'Oversized Office package')
        require(len({entry.filename for entry in entries}) == len(entries), 'Duplicate Office package entry')
        for entry in entries:
            name = entry.filename.lower()
            require(not entry.flag_bits & 1 and not name.startswith('/') and '..' not in Path(name).parts and '\\' not in name, 'Unsafe Office package entry')
            require((entry.external_attr >> 16) & 0o170000 != 0o120000, 'Office package symlink refused')
            require(not any(term in name for term in ('vbaproject', 'macros/', 'basic/', 'scripts/', 'embeddings/', 'oleobject')), 'Active/embedded Office content refused')
            if name.endswith('.rels'):
                require(entry.file_size <= 2 * 1024 * 1024, 'Oversized Office relationship metadata')
                for relation in ET.fromstring(archive.read(entry)).iter():
                    if relation.attrib.get('TargetMode') == 'External':
                        target = relation.attrib.get('Target', '')
                        require(relation.attrib.get('Type', '').endswith('/hyperlink') and target.startswith(('https://', 'http://', 'mailto:')), 'External Office resource refused')
            if kind == 'docx' and name.startswith('word/') and name.endswith('.xml'):
                require(entry.file_size <= 8 * 1024 * 1024, 'Oversized DOCX XML')
                for node in ET.fromstring(archive.read(entry)).iter():
                    instructions = [node.text or ''] if node.tag.endswith('}instrText') else []
                    if node.tag.endswith('}fldSimple'):
                        instructions += [value for key, value in node.attrib.items() if key.endswith('}instr')]
                    require(not any(re.search(r'\b(DDEAUTO|DDE|INCLUDETEXT|INCLUDEPICTURE|LINK|DATABASE|IMPORT)\b', text, re.I) for text in instructions), 'Active/external DOCX field refused')
        names = {entry.filename for entry in entries}
        require('word/document.xml' in names if kind == 'docx' else {'content.xml', 'mimetype'}.issubset(names), 'Unexpected Office package format')
        if kind == 'odt':
            require(archive.read('mimetype') == b'application/vnd.oasis.opendocument.text', 'Unexpected ODT media type')
            for name in ('content.xml', 'styles.xml'):
                if name in names:
                    require(archive.getinfo(name).file_size <= 8 * 1024 * 1024, 'Oversized ODT XML')
                    for node in ET.fromstring(archive.read(name)).iter():
                        for key, value in node.attrib.items():
                            if key.endswith('}href'):
                                require(node.tag.endswith('}a') or not value.startswith(('http:', 'https:', 'file:', '/', '../')), 'External ODT resource refused')


def plan(value):
    require(isinstance(value, dict) and set(value) <= {'root', 'source', 'spec', 'name', 'binding', 'expected'} and {'root', 'source', 'spec', 'name', 'binding'} <= set(value), 'Closed editable request required')
    root = Path(value['root'])
    require(root.is_absolute() and str(root) == os.path.abspath(root) and root.is_dir() and not root.is_symlink(), 'Explicit project directory required')
    require(isinstance(value['name'], str) and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]{0,63}', value['name']), 'Simple delivery name required')
    source = confined(root, value['source'], 'artifact-studio/artifacts/output')
    spec = confined(root, value['spec'], 'artifact-studio')
    require(source.suffix.lower() == '.docx' and spec.suffix.lower() == '.json', 'DOCX and validated DocumentSpec JSON required; no QMD executor')
    observed = {'sourceSha256': digest(source), 'specSha256': digest(spec)}
    package(source, 'docx')
    require(isinstance(json.loads(spec.read_bytes()), dict), 'DocumentSpec JSON required')
    if 'expected' in value:
        require(value['expected'] == observed, 'Publication inputs changed while approval pending')
    final = confined(root, 'artifact-studio/artifacts/output/' + value['name'] + '-odt', 'artifact-studio')
    previews = confined(root, 'artifact-studio/artifacts/previews/' + value['name'] + '-odt', 'artifact-studio')
    require(not final.exists() and not previews.exists(), 'Delivery already exists; no implicit overwrite/cleanup')
    require(set(value['binding']) == {'office', 'pdfinfo', 'pdftoppm'}, 'Closed local converter binding required')
    for key, item in value['binding'].items():
        require(set(item) == {'path', 'sha256'} and Path(item['path']).is_absolute() and not Path(item['path']).is_symlink() and os.access(item['path'], os.X_OK), 'Selected local converter unavailable')
        require(hashlib.sha256(Path(item['path']).read_bytes()).hexdigest() == item['sha256'], 'Selected local converter changed')
    return root, source, spec, final, previews, observed


def command(argv, cwd, home):
    env = {'PATH': '/usr/local/bin:/usr/bin:/bin', 'HOME': str(home), 'LANG': 'C.UTF-8', 'LC_ALL': 'C.UTF-8', 'TMPDIR': str(home), 'SAL_USE_VCLPLUGIN': 'svp'}
    try:
        result = subprocess.run(argv, cwd=cwd, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=120)
    except subprocess.TimeoutExpired:
        raise ValueError('Local editable conversion timed out; no delivery published') from None
    require(result.returncode == 0 and len(result.stdout) <= 2 * 1024 * 1024, 'Local editable conversion failed; raw diagnostics suppressed')
    return result.stdout.decode('utf-8', errors='replace')


def convert_locked(value):
    root, source, spec, final, previews, observed = plan(value)
    require(value.get('expected') == observed, 'Approved input snapshot required')
    work = Path(tempfile.mkdtemp(prefix='.editable-', dir=root / 'artifact-studio'))
    published = []
    try:
        output = work / 'output'; output.mkdir(mode=0o700); preview = work / 'previews'; preview.mkdir(mode=0o700)
        profile = work / 'profile'; (profile / 'user').mkdir(parents=True)
        (profile / 'user/registrymodifications.xcu').write_text('''<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry">
 <item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop></item>
 <item oor:path="/org.openoffice.Office.Writer/Content/Update"><prop oor:name="Link" oor:op="fuse"><value>2</value></prop></item>
 <item oor:path="/org.openoffice.Office.Calc/Content/Update"><prop oor:name="Link" oor:op="fuse"><value>1</value></prop></item>
</oor:items>''')
        staged = work / (value['name'] + '.docx'); shutil.copyfile(source, staged)
        require(digest(staged) == observed['sourceSha256'], 'DOCX changed while staging')
        office = [value['binding']['office']['path'], '-env:UserInstallation=' + profile.as_uri(), '--headless', '--nologo', '--nodefault', '--norestore']
        command([*office, '--convert-to', 'odt:writer8', '--outdir', str(output), str(staged)], work, work)
        odt = output / (value['name'] + '.odt'); digest(odt); package(odt, 'odt')
        command([*office, '--convert-to', 'pdf:writer_pdf_Export', '--outdir', str(preview), str(odt)], work, work)
        pdf = preview / (value['name'] + '.pdf'); digest(pdf)
        info = command([value['binding']['pdfinfo']['path'], str(pdf)], work, work)
        match = re.search(r'^Pages:\s+(\d+)\s*$', info, re.M)
        require(match is not None and 1 <= int(match[1]) <= 100, 'ODT preview page count missing or above 100; no partial QA delivery')
        count = int(match[1])
        command([value['binding']['pdftoppm']['path'], '-png', '-scale-to', '1600', str(pdf), str(preview / 'page')], work, work)
        images = sorted(preview.glob('page-*.png'))
        require(len(images) == count and all(image.is_file() and image.stat().st_size for image in images), 'Incomplete ODT preview pages')
        require(sum(item.stat().st_size for item in preview.iterdir()) <= 200 * 1024 * 1024, 'ODT preview output too large')
        # Recheck caller inputs/destinations/bindings before either publication.
        plan(value)
        report = {'version': 1, 'kind': 'derived-odt-companion', **observed, 'odtSha256': digest(odt), 'pages': count,
                  'sourceProvenance': 'explicit DOCX plus validated spec; hash binding, not semantic correspondence proof',
                  'visualQa': 'pending-independent-review', 'canonicalPdfReplaced': False, 'sourceModified': False,
                  'odt': str(final / odt.name), 'previewPdf': str(previews / pdf.name), 'pageImages': [str(previews / image.name) for image in images]}
        for directory in (output, preview):
            for file in directory.iterdir():
                require(file.is_file() and not file.is_symlink() and file.stat().st_nlink == 1, 'Unexpected generated artifact')
                file.chmod(0o600)
        final.parent.mkdir(parents=True, exist_ok=True); previews.parent.mkdir(parents=True, exist_ok=True)
        # Cooperative, no-clobber publication; a crash between directories/receipt
        # can leave an incomplete set, which future calls refuse to adopt/clean.
        os.rename(output, final); published.append((final, final.stat().st_ino))
        os.rename(preview, previews); published.append((previews, previews.stat().st_ino))
        with os.fdopen(os.open(final / 'conversion.json', os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as handle:
            json.dump(report, handle, indent=2); handle.write('\n'); handle.flush(); os.fsync(handle.fileno())
        return report
    except BaseException:
        for directory, inode in reversed(published):
            if not directory.is_symlink() and directory.stat().st_ino == inode:
                shutil.rmtree(directory)
        raise
    finally:
        shutil.rmtree(work)


def convert(value):
    root, _, _, _, _, _ = plan(value)
    lock = confined(root, 'artifact-studio/.editable-' + value['name'] + '.lock', 'artifact-studio')
    fd = os.open(lock, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    inode = os.fstat(fd).st_ino
    try:
        os.write(fd, b'{"owner":"opencode-documents","kind":"editable-delivery-lock","version":1}\n')
        os.fsync(fd)
        return convert_locked(value)
    finally:
        os.close(fd)
        require(not lock.is_symlink() and lock.is_file() and lock.stat().st_ino == inode, 'Editable lock changed; unknown state retained')
        lock.unlink()


if __name__ == '__main__':
    try:
        require(sys.argv[1:] in ([], ['--plan']), 'Closed editable operation required')
        raw = sys.stdin.buffer.read(1024 * 1024 + 1); require(len(raw) <= 1024 * 1024, 'Oversized editable request')
        value = json.loads(raw)
        if sys.argv[1:]:
            root, source, spec, final, previews, observed = plan(value)
            result = {**observed, 'source': str(source), 'spec': str(spec), 'output': str(final), 'previews': str(previews)}
        else:
            result = convert(value)
        print(json.dumps(result))
    except Exception:
        print('Local editable operation refused/failed; no implicit retry, raw diagnostics suppressed', file=sys.stderr)
        raise SystemExit(2)
