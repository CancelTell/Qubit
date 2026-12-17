"""Package a committed main revision with pinned browser dependencies."""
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
    "motion/Qubit.html",
    "deploy/cubit.service", "deploy/cubit-ai.service", "deploy/cubit.conf", "deploy/update.sh",
    *["apps/module-d/" + name for name in (
        "web", "browser-assets.json", "data/registry.csv", "data/plan.json", "system-v1.txt",
        "catalog.mjs", "internships.mjs", "examples.mjs", "knowledge.mjs", "logic.mjs", "practice.mjs",
        "audio.mjs", "materials.mjs", "storage.mjs", "retrieval.mjs", "provider.mjs", "codex-worker.mjs", "users.mjs", "server.mjs", "turn.mjs", "licenses.txt",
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
    deps = json.loads(git("show", commit + ":package.json"))["dependencies"]
    assets = json.loads(git("show", commit + ":apps/module-d/browser-assets.json"))
    for package in {src.split("/")[0] for src in assets.values()}:
        package_file = Path("node_modules") / package / "package.json"
        if json.loads(package_file.read_text(encoding="utf-8"))["version"] != deps[package]:
            raise SystemExit("Install pinned browser libraries with npm ci")
    for name, src in assets.items():
        with (Path("node_modules") / src).open("rb") as stream:
            entry = dest.gettarinfo(fileobj=stream, arcname="web/" + name)
            entry.mode = 0o644
            dest.addfile(entry, stream)
print(output)
