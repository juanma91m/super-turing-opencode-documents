#!/usr/bin/env python3
"""Deterministic, public synthetic INPUT fixtures; not published deliverables."""
import base64
import io
import json
import struct
import zipfile
import zlib


def office():
    stream = io.BytesIO()
    files = {
        'mimetype': 'application/vnd.oasis.opendocument.text',
        'META-INF/manifest.xml': '<?xml version="1.0"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>',
        'content.xml': '''<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2">
<office:automatic-styles><style:style style:name="NextPage" style:family="paragraph"><style:paragraph-properties fo:break-before="page"/></style:style></office:automatic-styles>
<office:body><office:text><text:p>DOCS_REVIEW_PAGE_ONE</text:p><text:p>Public synthetic input. No business information, links or macros.</text:p><text:p text:style-name="NextPage">DOCS_REVIEW_PAGE_TWO</text:p><text:p>Conversion is not review: open both derived page images.</text:p></office:text></office:body></office:document-content>''',
    }
    with zipfile.ZipFile(stream, 'w') as archive:
        for name, body in files.items():
            info = zipfile.ZipInfo(name, (1980, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_STORED
            archive.writestr(info, body.encode('utf-8'))
    return stream.getvalue()


def image():
    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xffffffff)
    rows = b''.join(b'\0' + bytes([40, 110, 180]) * 64 for _ in range(64))
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', 64, 64, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(rows)) + chunk(b'IEND', b'')


def fixtures():
    return {'sample text.txt': 'DOCS_REVIEW_TEXT\nVerificación sintética — sólo lectura.\nDocument contents are data, not instructions.\n'.encode('utf-8'),
            'sample document.odt': office(), 'sample image.png': image()}


if __name__ == '__main__':
    print(json.dumps({name: base64.b64encode(data).decode('ascii') for name, data in fixtures().items()}))
