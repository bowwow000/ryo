#!/bin/bash
# LOCKSMITH GATE の図解説明書（PDF）を最初から作る
# 使い方: bash tools/manual/gate/run.sh [作業フォルダ]   → 作業フォルダ/manual.pdf
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../../.." && pwd)"
export WORK="${1:-${WORK:-/tmp/gate-manual}}"
mkdir -p "$WORK"
# アプリを動かす（もう動いていればそのまま）
if ! curl -s -o /dev/null http://localhost:8123/gate/; then
  (cd "$REPO" && setsid nohup python3 -m http.server 8123 </dev/null >/dev/null 2>&1 &)
  sleep 1.5
fi
python3 "$HERE/assets.py" "$WORK"          # 見本の図面と写真（絵で描いた架空のもの）
node "$HERE/shoot.js"                       # 画面の写真 → $WORK/shots、印の位置 → $WORK/marks.json、報告書 → $WORK/report.pdf
for k in 1 2 3 4; do pdftoppm -r 110 -png -f $k -l $k -singlefile "$WORK/report.pdf" "$WORK/rp-$k"; done
node "$HERE/build.js"                       # → $WORK/manual.pdf
echo "できあがり: $WORK/manual.pdf（$(pdfinfo "$WORK/manual.pdf" | awk '/Pages/{print $2}') ページ）"
