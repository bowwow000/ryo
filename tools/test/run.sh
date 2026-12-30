#!/bin/bash
# LOCKSMITHCAD 2D・3D の全テスト。使い方: bash tools/test/run.sh [テスト名の一部]
# メーカーの DXF を読むテストは LSC_DXF（LA.dxf・AU.dxf のあるフォルダ）がないと飛ばす。図面はリポジトリに入れない
export LC_ALL=C.UTF-8 LSC_REPO="$(cd "$(dirname "$0")/../.." && pwd)" LSC_WORK="${LSC_WORK:-/tmp/lsc-test}"
C="$LSC_REPO/tools/test/cases"; mkdir -p "$LSC_WORK"/{shots,eal,r7,log,img,out}; cp -r "$LSC_REPO"/tools/test/fixtures/. "$LSC_WORK"/
[ -n "$LSC_DXF" ] && [ "$(realpath "$LSC_DXF")" != "$(realpath -m "$LSC_WORK/dxfin")" ] && { mkdir -p "$LSC_WORK/dxfin"; cp -f "$LSC_DXF"/{LA,AU}.dxf "$LSC_WORK/dxfin/"; }
up(){ curl -sf -o /dev/null http://localhost:8123/cad/ || { (cd "$LSC_REPO"; setsid python3 -m http.server 8123 >/dev/null 2>&1 </dev/null &); sleep 1; curl -sf -o /dev/null http://localhost:8123/cad/ || { echo "サーバーが起動しない"; exit 2; }; }; }
up; cd "$LSC_WORK"; ls "$C" | grep -F -- "$1" > list
if [ ! -f dxfin/LA.dxf ]; then grep -l dxfin "$C"/*.js | xargs -n1 basename | sort > skip; grep -vxFf skip list > l2; echo "図面がないので飛ばす: $(comm -12 <(sort list) skip | tr '\n' ' ')"; mv l2 list; fi
xargs -P "${JOBS:-6}" -I{} sh -c "timeout 90 node $C/{} >log/{}.log 2>&1 </dev/null; echo \"\$? {}\"" < list > res
echo "通過 $(grep -c '^0' res) / $(wc -l < res)"; up; ng=0
for f in $(grep -v '^0' res | cut -d' ' -f2); do timeout 60 node "$C/$f" >"log/$f.log" 2>&1 </dev/null && echo "再実行で通過 $f" || { ng=1; echo "NG $f"; grep -v '^ *at \|^$' "log/$f.log" | tail -5 | cut -c1-250; }; done
exit $ng
