#!/bin/bash
# 2D・3D の図解の説明書（PDF）を作る。使い方: bash tools/manual/cad/all.sh → /tmp/lsc-manual/2d.pdf・3d.pdf（1〜2 分）
# アプリの manual.pdf は書き換えない。中身を目で確かめてから、自分で写す。使い方の詳しい説明は tools/README.md
export LANG=C.UTF-8 LSC_REPO="$(cd "$(dirname "$0")/../../.." && pwd)"; W="${LSC_MANUAL:-/tmp/lsc-manual}"
mkdir -p "$W"/{p2,p3,font}; cp "$LSC_REPO"/tools/manual/cad/* "$W"/; cp "$LSC_REPO"/cad/logo.svg "$W"/p2/; cp "$LSC_REPO"/cad/logo.svg "$W"/p3/; cd "$W" || exit 1
python3 -c 'import pypdf,pikepdf,PIL' 2>/dev/null || pip install -q pypdf pikepdf pillow || exit 1
fc-list | grep -q 'Noto Sans CJK JP' || apt-get install -y -q fonts-noto-cjk >/dev/null 2>&1 || { apt-get update -q; apt-get install -y -q fonts-noto-cjk; } >/dev/null 2>&1 || { echo 'フォント（Noto Sans CJK JP）を入れられない'; exit 1; }
mkdir -p img
[ -f font/package/400.css ] || (cd font && npm pack @fontsource/noto-sans-jp@5.3.2 >/dev/null 2>&1 && tar xzf fontsource-*.tgz) || { echo "フォントを取れない"; exit 1; }
if [ "$1" != text ]; then   # all.sh text = 撮り直さず、文だけ直して作る
  rm -f fail-*.png; printf '%s\n' cap3\ {base,old,text,move,color,hist,insp,out,top,lock,fit,two,pivot,lesson,open} cap2\ {top,first,dim,rib} | xargs -P 4 -L 1 sh -c 'timeout 90 node $0.js $1 > log-$0-$1.txt 2>&1 || echo "NG $0 $1"'
  node cap.js > log-cap.txt 2>&1   # 上と同時に動かすと、重くて撮れない図が出る
  grep -H "FAIL\|印なし\|^PE" log-*.txt && { echo "撮れていない図がある"; exit 1; }
fi
cp p3/d[123].png p2/
# 「取り込んだ DXF どうしを比べる」の 3 枚は、公開中の PDF のそのページから取り出す（撮るにはメーカーの DXF が要る。ここには置かない）
K=$(python3 -c 'import sys,pypdf;print([i for i,p in enumerate(pypdf.PdfReader(sys.argv[1]).pages,1) if i>1 and "おすすめ配置へ" in "".join(p.extract_text().split()) and "DXFどうしを比べる" in "".join(p.extract_text().split())][0])' "$LSC_REPO"/cad/manual.pdf) || exit 1
pdfimages -png -f "$K" -l "$K" "$LSC_REPO"/cad/manual.pdf k && for i in 0 1 2; do mv k-00$i.png p2/k$i.png; done
python3 pdf3.py && python3 pdf2.py && node pdf.js m3 && node pdf.js m2 && node build.js && python3 shrink.py m21.pdf m21s.pdf 256 && mv m21s.pdf m21.pdf && python3 shrink.py m3.pdf m3s.pdf 256 && mv m3s.pdf m3.pdf && python3 join.py
