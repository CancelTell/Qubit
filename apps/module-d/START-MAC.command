#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null; then echo "Установите Node.js 24 и повторите запуск"; read -r; exit 1; fi
(sleep 2; open http://127.0.0.1:3131) &
node server.mjs
