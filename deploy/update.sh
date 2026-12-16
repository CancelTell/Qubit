#!/bin/bash
set -euo pipefail
umask 077
cd /opt/cubit
[[ $1 =~ ^[0-9a-f]{7,40}$ ]]
export RELEASE="$1"
mkdir -p registry
if [[ ! -e .env ]]; then
  printf 'POSTGRES_PASSWORD=%s\nQUBIT_ADMIN_PASSWORD=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 20)" > .env
fi
if [[ ! -e app.env ]]; then
  printf 'QUBIT_REGISTRY=/registry/registry.csv\n' > app.env
fi
if [[ ! -e registry/registry.csv ]]; then
  install -m 644 "releases/$RELEASE/apps/module-d/data/registry.csv" registry/registry.csv
fi
chmod 755 registry
deploy() { docker compose --env-file /opt/cubit/.env -f "releases/$RELEASE/deploy/vps.yaml" "$@"; }
deploy build app
if [[ -f current ]]; then
  old=$(cat current)
  deploy exec -T db pg_dump -U qubit -Fc qubit > "backup-$old.dump"
fi
if deploy up -d --wait --wait-timeout 100 && curl -fsS -H 'Host: dimamoora.ru' http://127.0.0.1:33131/ready; then
  echo "$RELEASE" > current
else
  if [[ -n ${old:-} ]]; then RELEASE=$old deploy up -d --no-build --wait; fi
  exit 1
fi
