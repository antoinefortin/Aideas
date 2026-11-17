#!/usr/bin/env sh
# Serves Bille locally and opens it in the browser.
# Usage: ./run.sh [port]
set -e
cd "$(dirname "$0")"
PORT="${1:-8756}"
URL="http://localhost:$PORT/"
echo "Bille → $URL  (Ctrl+C to stop)"
( sleep 1; (command -v open >/dev/null && open "$URL") || (command -v xdg-open >/dev/null && xdg-open "$URL") || true ) &
exec python3 -m http.server "$PORT"
