#!/usr/bin/env bash
# 启动本地静态服务器（ES module + importmap 必须走 http，不能直接 file:// 打开）
set -euo pipefail
cd "$(dirname "$0")"
PORT="${1:-5173}"
echo "→ http://127.0.0.1:${PORT}/"
exec python3 -m http.server "$PORT"
