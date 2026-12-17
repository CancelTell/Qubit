#!/bin/bash
set -euo pipefail
cd /opt/cubit
[[ $1 =~ ^[0-9a-f]{12}$ ]]
version="$1"
release="/opt/cubit/releases/$version"
test -f "$release/server.mjs"
test -s "$release/motion/Qubit.html"
if [[ ! -e /var/lib/cubit/registry.csv ]]; then
  install -m 600 -o cubit -g cubit "$release/data/registry.csv" /var/lib/cubit/registry.csv
fi
previous=$(readlink current || true)
if [[ -f /var/lib/cubit/qubit.sqlite ]]; then
  umask 077
  python3 -c "import sqlite3 as s; s.connect('/var/lib/cubit/qubit.sqlite').backup(s.connect('previous.sqlite'))"
  umask 022
fi
install -m 644 "$release/deploy/cubit.service" /etc/systemd/system/cubit.service
with_ai=0
if [[ -f /var/lib/cubit-ai/.codex/auth.json && -x /opt/cubit/cli/bin/codex ]]; then
  with_ai=1
  install -m 644 "$release/deploy/cubit-ai.service" /etc/systemd/system/cubit-ai.service
fi
systemctl daemon-reload
ln -sfn "$release" next
mv -Tf next current
start_release() {
  if ((with_ai)); then
    systemctl enable cubit-ai.service || return 1
    systemctl restart cubit-ai.service || return 1
  fi
  systemctl enable cubit.service || return 1
  systemctl restart cubit.service || return 1
  for i in {1..20}; do
    if ((with_ai)) && [[ ! -S /run/cubit-ai/answer.sock ]]; then sleep 1; continue; fi
    if curl -fs -H 'Host: dimamoora.ru' http://127.0.0.1:33131/ready; then echo; return 0; fi
    sleep 1
  done
  return 1
}
if start_release; then
  # Only prune immutable unpacked application builds, outside the data directory.
  python3 - "$previous" <<'PY'
from pathlib import Path
import re, shutil, sys
root = Path('/opt/cubit/releases')
live = Path('/opt/cubit/current').resolve()
keep = {live, Path(sys.argv[1]).resolve()}
if root.resolve() != root or live.parent != root:
    raise SystemExit('Unexpected deployment root')
builds = [d for d in root.iterdir() if re.fullmatch('[a-f0-9]{12}',d.name)
          and d.is_dir() and not d.is_symlink() and (d/'server.mjs').is_file()
          and (d/'deploy/update.sh').is_file() and (d/'web/index.html').is_file()]
for d in sorted(builds,key=lambda d:d.stat().st_mtime,reverse=True):
    if len(keep)<3:
        keep.add(d)
    if d in keep:
        continue
    allowed = {'.js','.mjs','.png','.webp','.css','.txt','.ttf','.json','.csv','.service','.sh','.conf','.html'}
    if d.resolve().parent == root and all(not p.is_symlink() and p.stat().st_uid == 0
            and (p.is_dir() or p.is_file() and p.suffix in allowed) for p in d.rglob('*')):
        shutil.rmtree(d)
PY
  exit 0
fi
if [[ -n "$previous" ]]; then
  # The old server requires state.users. Only undo the first SQLite migration.
  if [[ ! -f "$previous/users.mjs" && -f previous.sqlite && -f /var/lib/cubit/qubit.sqlite ]]; then
    systemctl stop cubit.service
    (umask 077; python3 - "$version" <<'PY'
import sqlite3, sys
old = sqlite3.connect("file:previous.sqlite?mode=ro", uri=True)
live = sqlite3.connect("/var/lib/cubit/qubit.sqlite")
def migrated(db):
    return db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='users'").fetchone()
if migrated(live) and not migrated(old):
    failed = sqlite3.connect("failed-" + sys.argv[1] + ".sqlite")
    live.backup(failed)
    failed.close()
    old.backup(live)
live.close()
old.close()
PY
    )
  fi
  ln -sfn "$previous" current
  install -m 644 "$previous/deploy/cubit.service" /etc/systemd/system/cubit.service
  if [[ -f "$previous/deploy/cubit-ai.service" ]]; then
    install -m 644 "$previous/deploy/cubit-ai.service" /etc/systemd/system/cubit-ai.service
    systemctl daemon-reload
    systemctl restart cubit-ai.service
  elif [[ -f /etc/systemd/system/cubit-ai.service ]]; then
    systemctl disable --now cubit-ai.service
  fi
  systemctl daemon-reload
  systemctl restart cubit.service
fi
exit 1
