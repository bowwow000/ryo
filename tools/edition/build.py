#!/usr/bin/env python3
"""2D だけ・3D だけの一式を作る。使い方: python3 tools/edition/build.py [2d|3d|all] [出す場所（最初は /tmp/lsc-edition）]

いつもの cad/・cad3d/ は書き換えない。写しを作り、<html data-edition="2d"> の印を付けるだけ。
画面の側は、この印（cad/js/geom.js の EDITION）を見て、もう片方へ移るボタンを出さない。
"""
import re, shutil, sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
SKETCH = ['index.html', 'style.css', 'ribbon.css', 'logo.svg', 'sw.js', 'js']   # 3D だけの一式に入れる 2D のファイル（スケッチ画面と共用の部品）


def edit(path, pairs):
    s = path.read_text(encoding='utf8')
    for a, b in pairs:
        if a not in s:
            sys.exit(f'止めました: {path.name} に「{a}」がない。build.py を画面の変更に合わせて直してください')
        s = s.replace(a, b)
    path.write_text(s, encoding='utf8')


def mark(path, ed):
    edit(path, [('<html lang="ja">', f'<html lang="ja" data-edition="{ed}">')])


def own_scope(path):   # インストールしたときの範囲。両方そろった版は 2D・3D をまたぐので、自分だけに戻す
    edit(path, [('"scope": "../cad"', '"scope": "./"')])


def door(out, to):   # 一番上を開いたら、アプリへ
    (out / 'index.html').write_text(f'<!doctype html><html lang="ja"><meta charset="utf-8"><title>LOCKSMITHCAD</title><meta http-equiv="refresh" content="0;url={to}"><a href="{to}">開く</a></html>\n', encoding='utf8')


def copy(src, dst):
    if src.is_dir():
        shutil.copytree(src, dst)
    else:
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)


def build2d(out):
    copy(REPO / 'cad', out / 'cad')
    mark(out / 'cad/index.html', '2d')
    own_scope(out / 'cad/manifest.webmanifest')
    door(out, 'cad/')


def build3d(out):
    copy(REPO / 'cad3d', out / 'cad3d')
    for f in SKETCH:
        copy(REPO / 'cad' / f, out / 'cad' / f)
    mark(out / 'cad3d/index.html', '3d')
    mark(out / 'cad3d/fit.html', '3d')
    own_scope(out / 'cad3d/manifest.webmanifest')
    # スケッチ画面: 単独で開いたら 3D へ移す。説明書とリリースノートは 3D のものを開く
    mark(out / 'cad/index.html', '3d')
    edit(out / 'cad/index.html', [
        ('<meta charset="utf-8">', '<meta charset="utf-8">\n  <script>if (!new URLSearchParams(location.search).has("embed")) location.replace("../cad3d/");</script>'),
        ('  <link rel="manifest" href="manifest.webmanifest">\n', ''),
        ('  <link rel="apple-touch-icon" href="icons/icon-180.png">\n', ''),
        ('href="manual.pdf"', 'href="../cad3d/manual.pdf"'), ('href="notes.html"', 'href="../cad3d/notes.html"')])
    edit(out / 'cad/js/app.js', [("'manual.pdf'", "'../cad3d/manual.pdf'")])
    edit(out / 'cad/js/help.js', [('href="manual.pdf"', 'href="../cad3d/manual.pdf"')])
    # 入れていないファイルを、オフライン用の保存の一覧からも外す
    edit(out / 'cad/sw.js', [(" './notes.html',", ''), (" './manifest.webmanifest',", ''), ("  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',\n", '')])
    door(out, 'cad3d/')
    # 使っている部品の使用条件（配るときに付ける決まりのもの）
    v = REPO / 'cad3d/vendor'
    parts = [('Open CASCADE Technology（replicad-opencascadejs 1.2.1）', 'opencascade'), ('replicad 1.2.2', 'replicad'), ('manifold-3d 4.0.0', 'manifold'), ('three.js 0.188.0', 'three'), ('M PLUS 1p Bold（書体）', 'mplus1p')]
    have = {re.sub(r'^LICENSE-|\.txt$', '', p.name) for p in v.glob('LICENSE-*.txt')}
    if have != {k for _, k in parts}:
        sys.exit(f'止めました: vendor の LICENSE と一覧が合わない {sorted(have)}')
    head = 'LOCKSMITHCAD 3D は、次の部品を使っています。それぞれの使用条件を下に載せます。\nThis software uses facilities of Open CASCADE Technology, replicad, Manifold, three.js and the M PLUS 1p font. Their licenses follow.\n\n' + ''.join(f'- {n}: cad3d/vendor/\n' for n, _ in parts)
    (out / 'LICENSES.txt').write_text(head + ''.join(f'\n\n{"=" * 70}\n{n}\n{"=" * 70}\n\n' + (v / f'LICENSE-{k}.txt').read_text(encoding='utf8') for n, k in parts), encoding='utf8')


if __name__ == '__main__':
    which = sys.argv[1] if len(sys.argv) > 1 else 'all'
    base = Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/lsc-edition').resolve()
    if which not in ('2d', '3d', 'all') or base == REPO or REPO in base.parents:
        sys.exit(__doc__)
    for ed in ('2d', '3d') if which == 'all' else (which,):
        out = base / ed
        if out.exists() and not (out / '.lsc-edition').exists():
            sys.exit(f'止めました: {out} に、この道具が作ったのではないものがある')
        shutil.rmtree(out, ignore_errors=True)
        out.mkdir(parents=True)
        (out / '.lsc-edition').write_text(ed)
        (build2d if ed == '2d' else build3d)(out)
        print(ed, out, f'{sum(p.stat().st_size for p in out.rglob("*") if p.is_file()) / 1e6:.1f} MB')
