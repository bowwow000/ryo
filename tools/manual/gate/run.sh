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
# 報告書の見本: 1 表紙、2 配置図、3 一覧表、5 詳細、最後の 2 ページ = 履歴・使う商品。作業報告書は 1 ページ目
LAST=$(pdfinfo "$WORK/report.pdf" | awk '/Pages/{print $2}')
n=1; for k in 1 2 3 5 $((LAST-1)) $LAST; do pdftoppm -r 110 -png -f $k -l $k -singlefile "$WORK/report.pdf" "$WORK/rp-$n"; n=$((n+1)); done
pdftoppm -r 110 -png -f 1 -l 1 -singlefile "$WORK/day.pdf" "$WORK/day-1"
node "$HERE/build.js"                       # → $WORK/manual.pdf
# 画像を 256 色にして軽くする（大きさは変えない。ドライブに送れるのは約 7.5 MB まで）
python3 -c 'import pikepdf,PIL' 2>/dev/null || pip install -q pikepdf pillow
python3 "$HERE/../cad/shrink.py" "$WORK/manual.pdf" "$WORK/small.pdf" 256 && mv "$WORK/small.pdf" "$WORK/manual.pdf"
echo "できあがり: $WORK/manual.pdf（$(pdfinfo "$WORK/manual.pdf" | awk '/Pages/{print $2}') ページ）"
