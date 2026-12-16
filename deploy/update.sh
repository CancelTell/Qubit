#!/bin/bash
set -euo pipefail
cd /opt/cubit
[[ $1 =~ ^[0-9a-f]{12}$ ]]
version="$1"
release="/opt/cubit/releases/$version"
test -f "$release/server.mjs"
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
systemctl daemon-reload
ln -sfn "$release" next
mv -Tf next current
systemctl enable cubit.service
systemctl restart cubit.service
for i in {1..20}; do
  if curl -fs -H 'Host: dimamoora.ru' http://127.0.0.1:33131/ready; then echo; exit 0; fi
  sleep 1
done
if [[ -n "$previous" ]]; then
  ln -sfn "$previous" current
  install -m 644 "$previous/deploy/cubit.service" /etc/systemd/system/cubit.service
  systemctl daemon-reload
  systemctl restart cubit.service
fi
exit 1
