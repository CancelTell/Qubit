#!/bin/sh
cd "$(dirname "$0")" || exit 1
(sleep 2; xdg-open http://127.0.0.1:3131) &
node server.mjs
