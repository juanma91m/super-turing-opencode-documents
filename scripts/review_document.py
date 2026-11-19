#!/usr/bin/env python3
"""Local document inspection for read-only agents; no general shell or app writes.

Converters are trusted installed binaries, not an OS sandbox. Keep them patched.
Only derived review files are written, under project tmp/document-review/.
"""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import zipfile

OFFICE = {'.odt', '.doc', '.docx', '.rtf', '.ppt', '.pptx', '.odp',
          '.xls', '.xlsx', '.ods'}
TEXT = {'.txt', '.md', '.csv', '.tsv', '.json', '.xml', '.html'}
IMAGES = {'.png', '.jpg', '.jpeg', '.webp', '.gif'}
MAX_INPUT = 50 * 1024 * 1024
MAX_TEXT = 20 * 1024 * 1024
MAX_PAGES = 1000
MAX_RENDER = 20
SENSITIVE_PARTS = {'.ssh', '.gnupg', '.aws', '.azure', '.kube', '.mcp-auth',
                   'private', 'credentials', 'credentials.json', 'stitch-api-key'}


def safe_source(value, root):
    relative = Path(value)
    if relative.is_absolute() or '..' in relative.parts:
        raise ValueError('Source must be a relative path inside the active project')
    source = (root / relative).resolve(strict=True)
    if not source.is_relative_to(root) or not source.is_file():
        raise ValueError('Source must be a regular file inside the active project')
    for part in (*relative.parts, *source.relative_to(root).parts):
        lower = part.lower()
        if lower.startswith('.env') or lower in SENSITIVE_PARTS or lower in {'id_rsa', 'id_ed25519', 'hosts.yml'} or lower.endswith(('.pem', '.key')):
            raise ValueError('Sensitive paths are not document-review inputs')
    if source.stat().st_size > MAX_INPUT:
        raise ValueError('Document exceeds the 50 MiB input limit')
    if source.suffix.lower() not in OFFICE | TEXT | IMAGES | {'.pdf'}:
        raise ValueError('Unsupported format; do not rename it to bypass validation')
    return source


def output_root(root):
    current = root
    for part in ('tmp', 'document-review'):
        current = current / part
        if current.is_symlink():
            raise ValueError('Review output directories must not be symlinks')
        current.mkdir(mode=0o700, exist_ok=True)
        if current.resolve() != current or not current.is_dir():
            raise ValueError('Review output must stay inside project tmp/document-review')
    return current


def binary(name):
    found = shutil.which(name)
    if not found:
        raise ValueError(f'Missing dependency: {name}; ask the environment owner to install it')
    return found


def run(args, cwd, timeout=120):
    # No inherited credentials, proxy configuration, GUI or user LibreOffice profile.
    env = {'PATH': os.environ.get('PATH', os.defpath), 'LANG': 'C.UTF-8', 'LC_ALL': 'C.UTF-8',
           'HOME': str(cwd), 'TMPDIR': str(cwd), 'XDG_CONFIG_HOME': str(cwd / 'config'),
           'XDG_CACHE_HOME': str(cwd / 'cache'), 'SAL_USE_VCLPLUGIN': 'svp'}
    with subprocess.Popen(args, cwd=cwd, env=env, stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE, start_new_session=True) as process:
        try:
            stdout, stderr = process.communicate(timeout=timeout)
        except subprocess.TimeoutExpired:
            os.killpg(process.pid, signal.SIGKILL)
            process.communicate()
            raise ValueError(f'{Path(args[0]).name} timed out') from None
        if process.returncode:
            detail = stderr.decode('utf-8', errors='replace')[:500]
            raise ValueError(f'{Path(args[0]).name} failed: {detail}')
        return stdout.decode('utf-8', errors='replace')


def office_pdf(source, output, scratch):
    if zipfile.is_zipfile(source):
        with zipfile.ZipFile(source) as archive:
            if sum(item.file_size for item in archive.infolist()) > 200 * 1024 * 1024:
                raise ValueError('Office archive exceeds the 200 MiB expanded limit')
    profile = scratch / 'profile'
    (profile / 'user').mkdir(parents=True)
    # Fresh profile, no trusted locations; untrusted macros disabled and links never updated.
    (profile / 'user/registrymodifications.xcu').write_text('''<?xml version="1.0"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry">
 <item oor:path="/org.openoffice.Office.Common/Security/Scripting">
  <prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop>
 </item>
 <item oor:path="/org.openoffice.Office.Writer/Content/Update">
  <prop oor:name="Link" oor:op="fuse"><value>2</value></prop>
 </item>
 <item oor:path="/org.openoffice.Office.Calc/Content/Update">
  <prop oor:name="Link" oor:op="fuse"><value>1</value></prop>
 </item>
</oor:items>''', encoding='utf-8')
    # A neutral basename prevents document filenames from becoming CLI options.
    staged = scratch / ('input' + source.suffix.lower())
    shutil.copyfile(source, staged)
    run([binary('libreoffice'), f'-env:UserInstallation={profile.as_uri()}',
         '--headless', '--nologo', '--nodefault', '--norestore',
         '--convert-to', 'pdf', '--outdir', str(output), str(staged)], scratch)
    pdf = output / 'input.pdf'
    if not pdf.is_file() or not pdf.stat().st_size:
        raise ValueError('LibreOffice produced no PDF; file may be corrupt, encrypted or unsupported')
    return pdf


def inspect_pdf(pdf, output, scratch, args):
    info = run([binary('pdfinfo'), str(pdf)], scratch, timeout=30)
    match = re.search(r'^Pages:\s+(\d+)\s*$', info, re.M)
    if not match or not 1 <= int(match[1]) <= MAX_PAGES:
        raise ValueError('PDF page count unavailable or exceeds the 1000-page limit')
    count = int(match[1])
    text = output / 'text.txt'
    run([binary('pdftotext'), '-layout', '-enc', 'UTF-8', str(pdf), str(text)], scratch)
    if text.stat().st_size > MAX_TEXT:
        raise ValueError('Extracted text exceeds the 20 MiB limit')
    page_texts = text.read_text(encoding='utf-8').split('\f')
    if page_texts and not page_texts[-1].strip():
        page_texts.pop()
    empty = [i for i, page in enumerate(page_texts, 1) if not page.strip()]
    text.write_text('\n\n'.join(f'=== Page {i} ===\n{page.rstrip()}'
                                for i, page in enumerate(page_texts, 1)), encoding='utf-8')
    warnings = ['Text extraction is not visual review; images, annotations, tracked changes, '
                'hidden content, formulas and conversion fidelity may require inspecting the original.']
    if empty:
        warnings.append('Pages without extracted text may be scans or blank pages; inspect their images.')
    images = []
    rendered = None
    if args.render:
        first = args.first_page
        last = args.last_page if args.last_page is not None else min(count, first + MAX_RENDER - 1)
        if not 1 <= first <= last <= count or last - first + 1 > MAX_RENDER:
            raise ValueError('Render range must exist and contain at most 20 pages; use multiple batches')
        pages = output / 'pages'
        pages.mkdir()
        run([binary('pdftoppm'), '-png', '-scale-to', '1800', '-f', str(first),
             '-l', str(last), str(pdf), str(pages / 'page')], scratch)
        images = [str(p) for p in sorted(pages.glob('page-*.png'))]
        if len(images) != last - first + 1:
            raise ValueError('Incomplete page rendering')
        rendered = [first, last]
    return {'pdf': str(pdf), 'text': str(text), 'page_count': count,
            'pages_without_text': empty, 'rendered_range': rendered,
            'page_images': images, 'warnings': warnings}


def review(args, root):
    root = root.resolve()
    source = safe_source(args.source, root)
    if args.first_page < 1 or (args.last_page is not None and args.last_page < args.first_page):
        raise ValueError('Invalid page range')
    if not args.render and (args.first_page != 1 or args.last_page is not None):
        raise ValueError('Page range options require --render')
    output = Path(tempfile.mkdtemp(prefix='review-', dir=output_root(root)))
    try:
        result = {'source': str(source), 'format': source.suffix.lower(),
                  'output_dir': str(output), 'warnings': []}
        with tempfile.TemporaryDirectory(prefix='work-', dir=output) as temp:
            scratch = Path(temp)
            suffix = source.suffix.lower()
            if suffix in TEXT:
                if source.stat().st_size > MAX_TEXT:
                    raise ValueError('Text document exceeds the 20 MiB limit')
                content = source.read_bytes()
                if b'\x00' in content:
                    raise ValueError('Not a supported plain-text document')
                try:
                    decoded = content.decode('utf-8-sig')
                except UnicodeDecodeError:
                    raise ValueError('Text is not UTF-8; request an explicit encoding conversion') from None
                text = output / 'text.txt'
                text.write_text(decoded, encoding='utf-8')
                result['text'] = str(text)
                if args.render:
                    result['warnings'].append('Plain text has no page render; read text.txt directly.')
            elif suffix in IMAGES:
                image = output / ('image' + suffix)
                shutil.copyfile(source, image)
                result.update(page_images=[str(image)], page_count=1,
                              warnings=['No OCR was performed; use Read on the image.'])
            else:
                if suffix == '.pdf':
                    pdf = output / 'input.pdf'
                    shutil.copyfile(source, pdf)
                else:
                    pdf = office_pdf(source, output, scratch)
                result.update(inspect_pdf(pdf, output, scratch, args))
        (output / 'review.json').write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        return result
    except BaseException:
        shutil.rmtree(output)
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', required=True, help='Document path relative to the project root')
    parser.add_argument('--render', action='store_true', help='Also render up to 20 PDF pages to PNG')
    parser.add_argument('--first-page', type=int, default=1)
    parser.add_argument('--last-page', type=int)
    args = parser.parse_args()
    try:
        result = review(args, Path.cwd())
    except (ValueError, OSError, zipfile.BadZipFile) as error:
        print(f'Document review blocked: {error}', file=sys.stderr)
        return 2
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
