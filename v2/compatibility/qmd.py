#!/usr/bin/env python3
"""Static canonical-profile QMD, isolated public runtime, immutable source sets."""
import hashlib
import ctypes
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from urllib.parse import unquote
import xml.etree.ElementTree as ET
import zipfile

PROFILES = ('trabajo-practico', 'informe-profesional')
MAX = 32 * 1024 * 1024


def require(ok, message):
    if not ok: raise ValueError(message)


def file_hash(file, limit=MAX):
    require(file.is_file() and not file.is_symlink() and file.stat().st_nlink == 1 and 0 < file.stat().st_size <= limit, 'Missing/unsafe/oversized QMD resource')
    return hashlib.sha256(file.read_bytes()).hexdigest()


def inside(root, value):
    require(isinstance(value, str) and '\x00' not in value, 'Explicit local path required')
    file = Path(os.path.abspath(root / value))
    require(file.is_relative_to(root / 'artifact-studio') and file != root / 'artifact-studio', 'Outside publication scope')
    for parent in (file, *file.parents):
        require(not parent.is_symlink(), 'QMD symlink refused')
        require(not parent.name.lower().startswith('.env') and parent.name.lower() not in ('.git', '.ssh', '.gnupg', 'private', 'credentials', 'credentials.json') and parent.suffix.lower() not in ('.pem', '.key'), 'Sensitive QMD path refused')
    return file


def pinned(item, limit=512 * 1024 * 1024):
    require(isinstance(item, dict) and set(item) == {'path', 'sha256'} and Path(item['path']).is_absolute(), 'Closed pinned resource required')
    for parent in (Path(item['path']), *Path(item['path']).parents): require(not parent.is_symlink(), 'Pinned resource symlink refused')
    require(file_hash(Path(item['path']), limit) == item['sha256'], 'Selected QMD component changed')
    return Path(item['path'])


def static_header(text, template):
    def split(value):
        require(value.startswith('---\n') and '\n---\n' in value[4:], 'Canonical QMD header required')
        return value[4:].split('\n---\n', 1)
    actual, body = split(text); expected, _ = split(template)
    lines, baseline = actual.splitlines(), expected.splitlines()
    require(len(lines) == len(baseline), 'Only canonical static header layout supported')
    for line, original in zip(lines, baseline):
        key = original.split(':', 1)[0]
        if key in ('title', 'subtitle', 'author', 'date'):
            require(line.startswith(key + ': '), 'Canonical header key/order required')
            value = line[len(key) + 2:]
            if key == 'date' and value == 'today': continue
            try: label = json.loads(value)
            except Exception: raise ValueError('Public labels must use JSON-quoted strings') from None
            require(isinstance(label, str) and 0 < len(label) <= 256 and not re.search(r'[\x00-\x1f<>{}`]', label), 'Static public header label required')
        else:
            require(line == original, 'Format/engine/filter/header extensions are not approved')
    # The structural parser below validates the document AST. This lexical gate
    # also distinguishes executable Quarto fences/inline code from inert Markdown
    # code, which Pandoc can normalize to identical AST classes.
    require('{{' not in body and not re.search(r'[`~]{3,}[ \t]*\{(?!=(?:tex|latex)\}[ \t]*$)', body, re.M) and not re.search(r'(?<!`)`(?!`)[ \t]*(?:\{|r[ \t])', body), 'Quarto executable syntax/shortcode refused')
    require(not re.search(r'^---\s*$', body, re.M), 'Additional YAML blocks are not approved')
    return body


def validate_ast(ast):
    require(isinstance(ast, dict) and set(ast) == {'pandoc-api-version', 'meta', 'blocks'}, 'Pinned Pandoc AST contract required')
    images = set()
    allowed = {'Plain', 'Para', 'LineBlock', 'CodeBlock', 'RawBlock', 'BlockQuote', 'OrderedList', 'BulletList', 'DefinitionList', 'Header', 'HorizontalRule', 'Table', 'Figure', 'Div', 'Str', 'Emph', 'Underline', 'Strong', 'Strikeout', 'Superscript', 'Subscript', 'SmallCaps', 'Quoted', 'Code', 'Space', 'SoftBreak', 'LineBreak', 'Math', 'RawInline', 'Link', 'Image', 'Note', 'Span', 'AlignDefault', 'AlignLeft', 'AlignRight', 'AlignCenter', 'ColWidthDefault', 'ColWidth', 'DefaultStyle', 'Decimal', 'LowerRoman', 'UpperRoman', 'LowerAlpha', 'UpperAlpha', 'DefaultDelim', 'Period', 'OneParen', 'TwoParens', 'SingleQuote', 'DoubleQuote', 'DisplayMath', 'InlineMath', 'MetaMap', 'MetaList', 'MetaBool', 'MetaString', 'MetaInlines', 'MetaBlocks'}
    def attrs(value):
        require(isinstance(value, list) and len(value) == 3 and isinstance(value[0], str) and isinstance(value[1], list) and value[2] == [], 'Static AST attributes required')
        require(all(item in ('unnumbered', 'unlisted') for item in value[1]), 'Unknown Quarto/AST class refused')
    def walk(value):
        if isinstance(value, list):
            for item in value: walk(item)
        if not isinstance(value, dict): return
        if 't' not in value:
            for item in value.values(): walk(item)
            return
        kind, content = value['t'], value.get('c')
        require(kind in allowed, 'Unsupported static QMD AST node; no silent downgrade')
        if kind.startswith('Meta'):
            # Metadata is already constrained byte-for-byte against the canonical
            # header. Never interpret it as execution configuration ourselves.
            walk(content); return
        if kind == 'RawBlock':
            require(content[0] in ('tex', 'latex') and content[1].strip() in ('\\newpage', '\\pagebreak', '\\newpage{}', '\\pagebreak{}'), 'Raw renderer/code block refused')
            return
        require(kind != 'RawInline', 'Raw inline renderer/code refused')
        if kind in ('Div', 'Span', 'CodeBlock', 'Code', 'Link', 'Image'): attrs(content[0])
        if kind == 'Code': require(not re.match(r'\s*(?:\{|r\s)', content[1]), 'Normalized inline execution syntax refused')
        if kind == 'Header': attrs(content[1])
        if kind in ('Table', 'Figure'): attrs(content[0])
        if kind == 'Image':
            target = unquote(content[-1][0]); require(re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_./-]*', target) is not None and '..' not in Path(target).parts and not Path(target).is_absolute(), 'Only declared relative image resources supported')
            images.add(target)
        if kind == 'Link': require(content[-1][0].startswith(('https://', 'http://', 'mailto:', '#')), 'Only passive web/mail/internal links supported')
        walk(content)
    walk(ast['blocks']); return images


def svg_safe(file):
    for node in ET.fromstring(file.read_bytes()).iter():
        require(node.tag.split('}')[-1] not in ('script', 'foreignObject'), 'Active SVG refused')
        for key, value in node.attrib.items():
            require(not key.lower().startswith('on') and (not key.endswith('}href') and key != 'href' or value.startswith('#')), 'External/active SVG refused')
        text = ' '.join([node.text or '', *node.attrib.values()])
        require('@import' not in text.lower() and all(item.strip(' \"\'').startswith('#') for item in re.findall(r'url\((.*?)\)', text, re.I)), 'External SVG style resource refused')


def binding_check(binding):
    require(set(binding) == {'quartoRoot', 'runtimePins', 'sandbox', 'converters', 'officeRegistry', 'templates', 'filter', 'reference'}, 'Closed QMD binding required')
    root = Path(binding['quartoRoot']); require(root.is_absolute() and root.name == 'quarto-1.10.18' and not root.is_symlink(), 'Managed Quarto1.10.18 required')
    expected = {'bin/quarto', 'bin/tools/x86_64/deno', 'bin/tools/x86_64/pandoc', 'bin/tools/x86_64/typst'}
    require(set(binding['runtimePins']) == expected, 'Closed runtime components required')
    for relative, sha in binding['runtimePins'].items(): pinned({'path': str(root / relative), 'sha256': sha})
    pinned(binding['sandbox'])
    require(set(binding['converters']) == {'office', 'pdfinfo', 'pdftoppm'}, 'Closed preview converter binding required')
    for item in binding['converters'].values(): pinned(item)
    pinned(binding['officeRegistry'])
    require(set(binding['templates']) == set(PROFILES), 'Closed canonical QMD profiles required')
    for resources in binding['templates'].values():
        require(set(resources) == {'qmd', 'style'}, 'Closed template resource set required')
        for item in resources.values(): pinned(item)
    pinned(binding['filter']); pinned(binding['reference'])


def sandbox(binding, work, argv, stdin=None):
    args = [str(pinned(binding['sandbox'])), '--unshare-all', '--unshare-user', '--disable-userns', '--die-with-parent', '--new-session', '--cap-drop', 'ALL', '--clearenv', '--ro-bind', '/usr', '/usr', '--symlink', 'usr/bin', '/bin', '--symlink', 'usr/lib', '/lib', '--symlink', 'usr/lib64', '/lib64', '--proc', '/proc', '--dev', '/dev', '--tmpfs', '/tmp', '--ro-bind', binding['quartoRoot'], '/runtime/quarto', '--bind', str(work), '/work', '--ro-bind', '/etc/fonts', '/etc/fonts', '--ro-bind', '/var/cache/fontconfig', '/var/cache/fontconfig', '--chdir', '/work/project']
    args += ['--chmod', '1777', '/tmp', '--dir', '/run', '--dir', '/run/user', '--dir', '/run/user/' + str(os.getuid())]
    # Debian's /usr/bin/which resolves through /etc/alternatives. Materialize only
    # this public system-tool link, never mount the host /etc or alternatives tree.
    which = Path('/usr/bin/which').resolve(); require(which.is_relative_to('/usr/bin') and which.is_file(), 'Public which implementation required')
    args += ['--symlink', str(which), '/etc/alternatives/which']
    # Only the packaged immutable registry, not machine-local /etc/libreoffice.
    args += ['--ro-bind', str(pinned(binding['officeRegistry'])), '/etc/libreoffice/registry/main.xcd']
    etc = work / 'etc'; etc.mkdir(exist_ok=True)
    for name, text in {'passwd': f'opencode:x:{os.getuid()}:{os.getgid()}:Isolated publication:/work/home:/bin/false\n', 'group': f'opencode:x:{os.getgid()}:\n', 'hosts': '127.0.0.1 localhost\n::1 localhost\n', 'nsswitch.conf': 'passwd: files\ngroup: files\nhosts: files\n', 'machine-id': '00000000000000000000000000000001\n'}.items():
        (etc / name).write_text(text); args += ['--ro-bind', str(etc / name), '/etc/' + name]
    for key, val in {'PATH': '/usr/bin:/bin', 'HOME': '/work/home', 'XDG_CONFIG_HOME': '/work/home/config', 'XDG_DATA_HOME': '/work/home/data', 'XDG_CACHE_HOME': '/work/home/cache', 'XDG_RUNTIME_DIR': '/run/user/' + str(os.getuid()), 'TMPDIR': '/tmp', 'LANG': 'C.UTF-8', 'SAL_USE_VCLPLUGIN': 'svp', 'QUARTO_RUN_NO_NETWORK': 'true'}.items(): args += ['--setenv', key, val]
    try:
        result = subprocess.run([*args, '--', *argv], cwd=work, env={'PATH': '/usr/bin:/bin'}, input=stdin, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=120)
    except subprocess.TimeoutExpired: raise ValueError('Isolated QMD operation timed out') from None
    require(result.returncode == 0 and len(result.stdout) <= 8 * 1024 * 1024 and len(result.stderr) <= 2 * 1024 * 1024, 'Isolated QMD operation failed; no fallback or raw diagnostics')
    return result.stdout


def inputs(value):
    require(set(value) <= {'root', 'source', 'template', 'name', 'editable', 'assets', 'binding', 'scratch', 'expected'} and {'root', 'source', 'template', 'name', 'editable', 'assets', 'binding', 'scratch'} <= set(value), 'Closed QMD request required')
    root = Path(value['root']); require(root.is_absolute() and str(root) == os.path.abspath(root) and root.is_dir(), 'Explicit native project required')
    source = inside(root, value['source']); require(source.suffix == '.qmd', 'Static QMD source required')
    require(value['template'] in PROFILES and value['editable'] in ('none', 'docx', 'odt', 'both') and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]{0,63}', value['name']), 'Closed profile/format/name required')
    require(isinstance(value['assets'], list) and len(value['assets']) <= 32 and len(set(value['assets'])) == len(value['assets']), 'Bounded explicit resource list required')
    binding_check(value['binding'])
    resources = value['binding']['templates'][value['template']]
    file_hash(source)
    static_header(source.read_text(encoding='utf-8'), Path(resources['qmd']['path']).read_text(encoding='utf-8'))
    files = {source.name: source, 'style.typ': inside(root, str(source.parent / 'style.typ'))}
    require(file_hash(files['style.typ']) == resources['style']['sha256'], 'Source style differs from the approved canonical profile')
    for name in value['assets']:
        require(isinstance(name, str) and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_/-]*\.(png|jpe?g|svg)', name) and '..' not in Path(name).parts and Path(name).suffix.lower() in ('.png', '.jpg', '.jpeg', '.svg'), 'Only explicit local image assets supported')
        file = inside(root, str(source.parent / name)); files[name] = file
        if file.suffix.lower() == '.svg': svg_safe(file)
    snapshots = {name: file_hash(file) for name, file in files.items()}
    require(sum(file.stat().st_size for file in files.values()) <= MAX, 'QMD source set too large')
    require('expected' not in value or value['expected'] == snapshots, 'QMD source set changed during approval')
    final = inside(root, 'artifact-studio/artifacts/output/' + value['name'] + '-qmd'); preview = inside(root, 'artifact-studio/artifacts/previews/' + value['name'] + '-qmd')
    require(not final.exists() and not preview.exists(), 'Existing QMD delivery is not overwritten/adopted')
    scratch = Path(value['scratch']); require(scratch.is_absolute() and not scratch.is_relative_to(root) and not root.is_relative_to(scratch) and not scratch.is_symlink(), 'Independent owner scratch directory required')
    for parent in scratch.parents: require(not parent.is_symlink(), 'Scratch ancestor symlink refused')
    return root, source, files, snapshots, final, preview


def prepare(value, work, source, files):
    (work / 'project').mkdir(mode=0o700); (work / 'home').mkdir(mode=0o700)
    for name, file in files.items():
        target = work / 'project' / name; target.parent.mkdir(parents=True, exist_ok=True); shutil.copyfile(file, target)
    (work / 'project/_quarto.yml').write_text('project:\n  type: default\nengine: markdown\nexecute:\n  eval: false\n')
    shutil.copyfile(value['binding']['filter']['path'], work / 'project/pagebreak.lua')
    shutil.copyfile(value['binding']['reference']['path'], work / 'project/reference.odt')
    ast = json.loads(sandbox(value['binding'], work, ['/runtime/quarto/bin/tools/x86_64/pandoc', '--from=markdown', '--to=json', '--standalone', '--sandbox', source.name]))
    require(validate_ast(ast) == set(value['assets']), 'Declared assets must exactly match static image references')


def preview_pdf(binding, work, pdf, destination):
    destination.mkdir(parents=True)
    text = sandbox(binding, work, [binding['converters']['pdfinfo']['path'], pdf]).decode()
    match = re.search(r'^Pages:\s+(\d+)\s*$', text, re.M); require(match is not None and 1 <= int(match[1]) <= 100, 'Full QMD preview requires1–100 pages')
    sandbox(binding, work, [binding['converters']['pdftoppm']['path'], '-png', '-scale-to', '1600', pdf, '/work/' + str(destination.relative_to(work)) + '/page'])
    images = sorted(destination.glob('page-*.png')); require(len(images) == int(match[1]) and all(file.stat().st_size > 0 for file in images), 'Incomplete QMD preview')
    return len(images)


def publish_new_directory(stage, target):
    # Linux is already required for bubblewrap. No rename overwrite race even
    # for an empty destination created by another actor after the last preflight.
    libc = ctypes.CDLL(None, use_errno=True)
    require(hasattr(libc, 'renameat2'), 'Atomic no-replace directory publication unavailable')
    result = libc.renameat2(-100, os.fsencode(stage), -100, os.fsencode(target), 1)
    require(result == 0, 'QMD destination appeared/changed; no overwrite')


def publish(value, work, source, files, snapshots, final, preview):
    binding, name = value['binding'], value['name']; project = work / 'project'
    output = work / 'output'; output.mkdir(mode=0o700); previews = work / 'previews'; previews.mkdir(mode=0o700)
    formats = ['pdf'] + (['docx', 'odt'] if value['editable'] == 'both' else [] if value['editable'] == 'none' else [value['editable']])
    page_counts = {}
    for kind in formats:
        if kind == 'odt':
            args = ['/runtime/quarto/bin/tools/x86_64/pandoc', source.name, '--from=markdown', '--to=odt', '--standalone', '--reference-doc=reference.odt', '--lua-filter=pagebreak.lua', '--output=' + name + '.odt']
        else:
            args = ['/runtime/quarto/bin/quarto', 'render', source.name, '--to', 'typst' if kind == 'pdf' else 'docx', '--no-execute', '--lua-filter', 'pagebreak.lua', '--output', name + '.' + kind]
        sandbox(binding, work, args)
        artifact = project / (name + '.' + kind); file_hash(artifact)
        if kind != 'pdf':
            with zipfile.ZipFile(artifact) as archive:
                entries = archive.infolist(); require(len(entries) <= 4000 and sum(entry.file_size for entry in entries) <= 200 * 1024 * 1024 and archive.testzip() is None, 'Invalid generated Office package')
            profile = project / ('office-' + kind); (profile / 'user').mkdir(parents=True)
            (profile / 'user/registrymodifications.xcu').write_text('<oor:items xmlns:oor="http://openoffice.org/2001/registry"><item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop></item><item oor:path="/org.openoffice.Office.Writer/Content/Update"><prop oor:name="Link" oor:op="fuse"><value>2</value></prop></item></oor:items>')
            office_output = project / ('qa-' + kind); office_output.mkdir()
            sandbox(binding, work, [binding['converters']['office']['path'], '-env:UserInstallation=file:///work/project/office-' + kind, '--headless', '--nologo', '--nodefault', '--norestore', '--convert-to', 'pdf', '--outdir', '/work/project/qa-' + kind, '/work/project/' + artifact.name])
            pdf = office_output / (name + '.pdf'); file_hash(pdf)
        else: pdf = artifact
        target = previews / kind
        page_counts[kind] = preview_pdf(binding, work, '/work/project/' + str(pdf.relative_to(project)), target)
        shutil.copyfile(pdf, target / 'preview.pdf'); shutil.copyfile(artifact, output / artifact.name)
    # Keep original source bytes/resources, not a converted master. Typst is derived.
    for filename, original in files.items():
        require(file_hash(project / filename) == snapshots[filename], 'Renderer changed staged source')
        target = output / 'source' / filename; target.parent.mkdir(parents=True, exist_ok=True); shutil.copyfile(original, target)
        require(file_hash(target) == snapshots[filename], 'Source changed before archival')
    for typst in (project / (name + '.typ'), project / (source.stem + '.typ')):
        if typst.exists(): shutil.copyfile(typst, output / (name + '.typ')); break
    require(sum(file.stat().st_size for file in work.rglob('*') if file.is_file()) <= 256 * 1024 * 1024, 'QMD output budget exceeded')
    inputs(value)
    report = {'version': 1, 'kind': 'static-qmd-publication', 'template': value['template'], 'sourceHashes': snapshots, 'formats': formats, 'pageCounts': page_counts, 'visualQa': 'pending-independent-review', 'sourceModified': False, 'execution': 'canonical static profile; fixed filter only', 'isolation': 'bubblewrap required; private mount/pid/ipc/network/user namespaces; system/runtime read-only', 'output': str(final), 'previews': str(preview), 'artifactHashes': {file.name: file_hash(file) for file in output.iterdir() if file.is_file()}, 'knownLimitations': ['Office pagination/styles are not PDF-identical; DOCX table-of-contents fields may require refresh before final QA', 'Pandoc ODT uses literal metadata: use an explicit quoted date in QMD rather than date: today when requesting ODT']}
    for directory in (output, previews):
        for file in directory.rglob('*'):
            require(not file.is_symlink(), 'Generated symlink refused')
            file.chmod(0o700 if file.is_dir() else 0o600)
    published = []
    try:
        final.parent.mkdir(parents=True, exist_ok=True); preview.parent.mkdir(parents=True, exist_ok=True)
        # Stage is outside the project and can be on a different filesystem. Copy
        # into an owned destination-side stage, then publish cooperatively under lock.
        for candidate, target in ((output, final), (previews, preview)):
            stage = Path(tempfile.mkdtemp(prefix='.qmd-delivery-', dir=target.parent))
            try: shutil.copytree(candidate, stage, dirs_exist_ok=True); publish_new_directory(stage, target)
            finally:
                if stage.exists(): shutil.rmtree(stage)
            published.append((target, target.stat().st_ino))
        with os.fdopen(os.open(final / 'publication.json', os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as handle:
            json.dump(report, handle, indent=2); handle.write('\n'); handle.flush(); os.fsync(handle.fileno())
        return report
    except BaseException:
        for directory, inode in reversed(published):
            if directory.exists() and not directory.is_symlink() and directory.stat().st_ino == inode: shutil.rmtree(directory)
        raise


def execute(value, planning=False):
    root, source, files, snapshots, final, preview = inputs(value)
    scratch = Path(value['scratch']); scratch.mkdir(parents=True, exist_ok=True, mode=0o700)
    require(scratch.is_dir() and scratch.stat().st_uid == os.getuid() and scratch.stat().st_mode & 0o777 == 0o700, 'Private owner scratch required')
    with tempfile.TemporaryDirectory(prefix='qmd-', dir=scratch) as temp:
        work = Path(temp); prepare(value, work, source, files)
        if planning: return {'source': str(source), 'sourceHashes': snapshots, 'output': str(final), 'previews': str(preview), 'template': value['template'], 'assets': value['assets']}
        require(value.get('expected') == snapshots, 'Explicit approved QMD source snapshot required')
        lock = inside(root, 'artifact-studio/.qmd-' + value['name'] + '.lock')
        fd = os.open(lock, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600); inode = os.fstat(fd).st_ino
        try:
            os.write(fd, b'{"owner":"opencode-documents","kind":"static-qmd-lock","version":1}\n'); os.fsync(fd)
            return publish(value, work, source, files, snapshots, final, preview)
        finally:
            os.close(fd); require(not lock.is_symlink() and lock.is_file() and lock.stat().st_ino == inode, 'QMD lock changed; unknown state retained'); lock.unlink()


if __name__ == '__main__':
    try:
        require(sys.argv[1:] in ([], ['--plan']), 'Closed QMD operation required')
        raw = sys.stdin.buffer.read(1024 * 1024 + 1); require(len(raw) <= 1024 * 1024, 'QMD request too large')
        print(json.dumps(execute(json.loads(raw), bool(sys.argv[1:]))))
    except Exception:
        print('Static QMD operation refused/failed; inspect authorized inputs/runtime explicitly; no unsafe fallback or raw diagnostics', file=sys.stderr)
        raise SystemExit(2)
