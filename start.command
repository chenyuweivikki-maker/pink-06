#!/bin/bash
# 我的老六 · 本地双击启动（Mac）
set -u

cd "$(dirname "$0")" || exit 1

PORT=4174
URL="http://127.0.0.1:${PORT}/"

if curl -fsS "$URL" >/dev/null 2>&1; then
  open "$URL"
  exit 0
fi

nohup python3 server.py --port "$PORT" --no-open >/tmp/laolao06-server.log 2>&1 &
sleep 0.8
open "$URL"
