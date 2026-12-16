"""Create the VPS tarball strictly from a committed main revision."""
import io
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
        "catalog.mjs", "examples.mjs", "knowledge.mjs", "logic.mjs", "practice.mjs",
        "provider.mjs", "codex-worker.mjs", "server.mjs", "turn.mjs", "licenses.txt",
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
print(output)
