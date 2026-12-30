# 開発の道具（アプリの利用者には関係ありません）

このフォルダも公開されます。メーカーの図面・写真・個人の情報・社内の URL は入れないでください。

## テスト（`test/`）— LOCKSMITHCAD 2D・3D

```
bash tools/test/run.sh          # 全部（159 本、5 分ほど。裏で動かす）
bash tools/test/run.sh r6j      # 名前で絞る
```

- `cases/` の 1 ファイルが 1 本。Playwright（`require('playwright')`）でアプリを実際に動かす
- 途中のファイルや画面の写真は `/tmp/lsc-test`（`LSC_WORK` で変えられる）に出る。リポジトリには入れない
- 同時に動かす数は `JOBS`（最初は 6）。落ちたテストは 1 本ずつもう一度動かす。それでも落ちたら `NG` と出る
- `LA.dxf`・`AU.dxf`（美和ロックの製品図）を読む 7 本は、図面がないと飛ばす。動かすときは、図面を入れたフォルダを `LSC_DXF=/path` で渡す。図面はリポジトリに入れない
- 画面や文言を変えて落ちたら、アプリとテストのどちらが古いかを確かめてから直す。通すためだけに消さない
- GATE とパチパチブロックのテストはない

## 公開（`publish.sh`）

利用者の OK をもらってから、`bash tools/publish.sh "題" "本文"`。2D・3D 用。番号とリリースノートは先に直す（CLAUDE.md）。

試し版だけに出すとき: 開発ブランチに push し、`gh api -X POST repos/bowwow000/ryo/actions/workflows/pages.yml/dispatches -f ref=main`。
どのブランチが試し版になるかは `.github/workflows/pages.yml` の `PREVIEW_BRANCH`。

## 図解の説明書（PDF）を作る道具（`manual/`）

作業用のフォルダに写して使う（画像がたくさんできるため）。中のフォントは IPAPGothic。

### `cad/` — 2D・3D（2D は Ver. 0.53.0 のときの道具）

公開中の PDF（2D は 0.57.2、3D は 0.33.0 の画面）は、このあと別のチャットで直したもの。作り直す前に、公開中の PDF と文章を比べて、新しい方に合わせる。

1. `mkdir -p img small`、アプリを `localhost:8123` で動かす
2. `node cap.js`（`cap.js 名前` で一部だけ）→ `img/` に画面の写真、`marks.json` に印の位置
3. `node cap4.js`（2D→3D のページ）、`node cap3.js`（3D）
4. `node build.js` → 2D の PDF。`python3 shrink.py 元.pdf 先.pdf 256` で小さくする
5. 3D は `node build3.js` → `python3 join3.py`（公開中の PDF のページを差し替える。ページ番号は中に書いてある）
6. `python3 n.py 列数 画像…` で見比べ用の一覧画像を作る

### `gate/` — GATE に「写真に黒板を入れる」を足したときの道具

元の PDF（`old.pdf`）に、撮り直したページと新しいページを差し込む。`shot.js` → `mk.js` → `join.py` の順。
GATE の説明書の全体を作った道具は、別のチャット（現場管理アプリ開発）にある。
