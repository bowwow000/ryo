#!/bin/bash
# 2D・3D の公開。使い方: bash tools/publish.sh "コミットの題" "本文" [開発ブランチ]
# 利用者の OK をもらってから使う。先に bash tools/test/run.sh を通すこと。
# ほかのチャットの変更が main にあるときは止まる。?v= を今の時刻にして、main に出し、公開ページと比べる
cd "$(dirname "$0")/.." || exit 1; B="${3:-$(git branch --show-current)}"
[ -n "$1" ] && [ "$B" != main ] || { echo "題がないか、main にいる"; exit 1; }
git fetch -q origin main; git fetch -q origin "$B" 2>/dev/null && [ -n "$(git log --oneline HEAD..FETCH_HEAD)" ] && { echo "開発ブランチに、手元にない変更がある"; exit 1; }
[ -n "$(git log --oneline HEAD..origin/main --no-merges)" ] && { echo "main にほかの変更がある。先に取り込む:"; git log --oneline HEAD..origin/main --no-merges; exit 1; }
V=$(date -u +%Y%m%d%H%M); sed -i -E "s#\?v=20[0-9]{10}\"#?v=$V\"#" cad/index.html cad3d/index.html cad3d/fit.html
git add -A cad cad3d README.md; git commit -qm "$1

$2" || exit 1
F=$(git diff --name-only HEAD~1 -- cad cad3d)
git push -q -u origin "$B" && git push -q origin "$B:main" || exit 1
for i in $(seq 30); do curl -s "https://bowwow000.github.io/ryo/cad/index.html?x=$RANDOM" | cmp -s - cad/index.html && break; sleep 8; done
n=0; for f in $F; do curl -s "https://bowwow000.github.io/ryo/$f?x=$RANDOM" | cmp -s - "$f" && n=$((n+1)) || echo "違い $f"; done; echo "公開ページと一致 $n"
