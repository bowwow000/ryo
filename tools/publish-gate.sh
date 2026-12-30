#!/bin/bash
# GATE の公開。使い方: bash tools/publish-gate.sh "コミットの題" "本文" [開発ブランチ]
# 先に gate/app.js の APP_VER を上げる。画面に出す日時と sw.js の番号はここで合わせ、main に出し、公開ページと比べる
# CHECK=1 を付けると、確かめるだけで何も変えない
cd "$(dirname "$0")/.." || exit 1; B="${3:-$(git branch --show-current)}"
[ -n "$1" ] && [ -n "$B" ] && [ "$B" != main ] || { echo "題がないか、main にいる"; exit 1; }
git fetch -q origin main || exit 1
git fetch -q origin "$B" 2>/dev/null && [ -n "$(git log --oneline HEAD..FETCH_HEAD)" ] && { echo "開発ブランチに、手元にない変更がある"; exit 1; }
[ -n "$(git log --oneline HEAD..origin/main)" ] && { echo "main にほかの変更がある。先に取り込む:"; git log --oneline HEAD..origin/main; exit 1; }
X=$(git diff --name-only origin/main -- cad cad3d; git status --porcelain -- cad cad3d)
[ -n "$X" ] && { echo "2D・3D の変更が混ざっている:"; echo "$X"; exit 1; }
ver() { sed -nE "s/^const APP_VER = '([0-9]+\.[0-9]+\.[0-9]+)';.*/\1/p"; }
N=$(ver < gate/app.js); O=$(git show origin/main:gate/app.js | ver)
[ -n "$N" ] || { echo "gate/app.js に APP_VER がない"; exit 1; }
[ "$N" != "$O" ] && [ "$(printf '%s\n' "$O" "$N" | sort -V | tail -1)" = "$N" ] || { echo "gate/app.js の APP_VER を上げる（main は $O、手元は $N）"; exit 1; }
[ -n "$CHECK" ] && { echo "公開できる: $O → $N"; exit 0; }
sed -i -E "s/^const APP_AT = '[0-9]{12}'/const APP_AT = '$(date -u +%Y%m%d%H%M)'/" gate/app.js
sed -i -E "s/^const VERSION = '[^']*'/const VERSION = '$N'/" gate/sw.js
grep -q "^const VERSION = '$N'" gate/sw.js || { echo "gate/sw.js の番号を合わせられない"; exit 1; }
git add -A gate README.md CLAUDE.md tools; git commit -qm "$1

$2" || exit 1
F=$(git diff --name-only --diff-filter=d origin/main -- gate)
git push -q -u origin "$B" && git push -q origin "$B:main" || exit 1
for i in $(seq 30); do curl -s "https://bowwow000.github.io/ryo/gate/app.js?x=$RANDOM" | cmp -s - gate/app.js && break; sleep 8; done
n=0; while read -r f; do curl -s "https://bowwow000.github.io/ryo/$f?x=$RANDOM" | cmp -s - "$f" && n=$((n+1)) || echo "違い $f"; done <<< "$F"; echo "Ver. $N 公開ページと一致 $n"
