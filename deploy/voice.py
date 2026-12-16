"""Prepare reusable browser recognition assets separately from Qubit's release archives."""
import base64
import hashlib
import io
import re
import tarfile
import urllib.request
import zipfile
from pathlib import Path

output = Path("dist/voice")
output.mkdir(exist_ok=True, parents=True)


def fetch(name, url, expected):
    target = Path("dist") / name
    data = target.read_bytes() if target.exists() else urllib.request.urlopen(url, timeout=180).read()
    if hashlib.sha256(data).hexdigest() != expected:
        raise SystemExit("Invalid checksum for " + name)
    if not target.exists():
        target.write_bytes(data)
    return io.BytesIO(data)


# Use the packaged worker directly, without the base64 loader or a blob worker on the page.
with tarfile.open(fileobj=fetch(
    "vosk-browser-0.0.8.tgz",
    "https://registry.npmjs.org/vosk-browser/-/vosk-browser-0.0.8.tgz",
    "fd16fc7e64c935d7a79cf07c8f67d84232b6485376a59144af8a234979a9a4b4",
)) as package:
    js = package.extractfile("package/dist/vosk.js").read()
    source = re.search(rb"var WorkerFactory = createBase64WorkerFactory\('([^']+)'", js)
    worker = base64.b64decode(source[1], validate=True)
    (output / "voice-008.js").write_bytes(worker)

# The Vosk WebAssembly loader strips the enclosing directory of a gzip-compressed tar.
with zipfile.ZipFile(fetch(
    "voice-ru.zip",
    "https://alphacephei.com/vosk/models/vosk-model-small-ru-0.22.zip",
    "961d5ff98a17f4aa6de69864d0aa71fa5bac682301d2b5d17a3f24c5c99a46d4",
)) as model, tarfile.open(output / "voice-ru-022.tar.gz", "w:gz", compresslevel=5) as archive:
    for item in model.infolist():
        if item.is_dir():
            entry = tarfile.TarInfo(item.filename)
            entry.type = tarfile.DIRTYPE
            entry.mode = 0o755
            archive.addfile(entry)
        else:
            entry = tarfile.TarInfo(item.filename)
            entry.size = item.file_size
            with model.open(item) as stream:
                archive.addfile(entry, stream)
license_text = Path("node_modules/pdfjs-dist/LICENSE").read_text(encoding="utf-8")
(output / "voice-license.txt").write_text(
    "Vosk API and vosk-model-small-ru-0.22, Alpha Cephei. https://alphacephei.com/vosk/\n"
    "vosk-browser 0.0.8. https://github.com/ccoreilly/vosk-browser\n"
    "Worker extracted from the package. Model repacked from ZIP to tar.gz.\n"
    + license_text, encoding="utf-8")
print(output)
