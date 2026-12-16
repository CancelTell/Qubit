"""Package a committed main revision with its pinned PDF.js distribution."""
import io
import json
import subprocess
import tarfile
from pathlib import Path


def git(*args):
    return subprocess.check_output(["git", *args])


if git("branch", "--show-current").strip() != b"main":
    raise SystemExit("Expected main")
commit = git("rev-parse", "HEAD").decode().strip()
files = [
    "deploy/cubit.service", "deploy/cubit-ai.service", "deploy/cubit.conf", "deploy/update.sh",
    *["apps/module-d/" + name for name in (
        "web", "data/registry.csv", "data/plan.json", "system-v1.txt",
        "catalog.mjs", "internships.mjs", "examples.mjs", "knowledge.mjs", "logic.mjs", "practice.mjs",
        "materials.mjs", "retrieval.mjs", "provider.mjs", "codex-worker.mjs", "server.mjs", "turn.mjs", "licenses.txt",
    )],
]
output = Path("dist") / (commit[:12] + ".tar.gz")
output.parent.mkdir(exist_ok=True)
archive = io.BytesIO(git("archive", commit, *files))
with tarfile.open(fileobj=archive) as source, tarfile.open(output, "w:gz") as dest:
    for entry in source:
        if entry.isfile():
            stream = source.extractfile(entry)
            entry.name = entry.name.removeprefix("apps/module-d/")
            entry.mode = 0o644
            dest.addfile(entry, stream)
    pdf = Path("node_modules/pdfjs-dist")
    version = json.loads(git("show", commit + ":package.json"))["dependencies"]["pdfjs-dist"]
    if json.loads((pdf / "package.json").read_text(encoding="utf-8"))["version"] != version:
        raise SystemExit("Install the pinned PDF.js with npm ci")
    for src, name in [("build/pdf.min.mjs", "web/pdf-view.js"),
                      ("build/pdf.worker.min.mjs", "web/pdf-worker.js"),
                      ("LICENSE", "pdfjs-LICENSE.txt")]:
        with (pdf / src).open("rb") as stream:
            entry = dest.gettarinfo(fileobj=stream, arcname=name)
            entry.mode = 0o644
            dest.addfile(entry, stream)
print(output)
