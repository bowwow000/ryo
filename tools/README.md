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

画像がたくさんできるので、リポジトリの中では動かさない（`all.sh` は自分で作業用のフォルダに写す）。

### `cad/` — 2D・3D（公開中の PDF と同じもの。2D は Ver. 0.57.2、3D は 0.33.0 の画面）

```
bash tools/manual/cad/all.sh         # 画面を撮って PDF を作る（1 分ほど）→ /tmp/lsc-manual/2d.pdf・3d.pdf
bash tools/manual/cad/all.sh text    # 撮り直さず、文だけ直したとき
```

- できた PDF は、全ページを目で確かめてから `cad/manual.pdf`・`cad3d/manual.pdf` に写す。Google ドライブと Notion のリンクも直す（CLAUDE.md）
- 「はみ出し []」なら、ページからこぼれた所はない。「撮れていない図がある」と出たら、画面の変更に合わせて `cap2.js`・`cap3.js` を直す
- 表紙の版の番号は `cad/js/geom.js` から、日付は作った日が入る
- 作業用のフォルダは `LSC_MANUAL` で変えられる。フォント（Noto Sans JP）は npm から取る

| ファイル | 中身 |
|---|---|
| `pdf3.py`・`cap3.js` | 3D の全 16 ページの文と並び・画面の写真 |
| `pdf2.py`・`cap2.js` | 2D のうち 8 ページ（表紙と 1・2・5・9・20・27・28 章）の文と並び・画面の写真 |
| `join.py` | 2D は、公開中の PDF の 8 ページだけを入れ替える（ページの番号は中に書いてある） |
| `lib.js`・`pdf.js`・`start.json` | 共通の部品、PDF にする道具、図に使う見本の板 |

20 章（取り込んだ DXF どうしを比べる）の 3 枚は、公開中の PDF から取り出して使う。撮り直すにはメーカーの DXF が要る（リポジトリに入れない）。

**2D のほかの 21 ページ**（Ver. 0.53.0 のときの道具。直すときだけ使う）

「寸法」の欄が前の位置のままの写真が残っている。上の 8 ページは `pdf2.py` の方が新しい。

1. 作業用のフォルダに写し、`mkdir -p img small`、アプリを `localhost:8123` で動かす
2. `node cap.js`（`cap.js 名前` で一部だけ）、`node cap4.js`（2D→3D の図）→ `img/` に画面の写真、`marks.json` に印の位置
3. `node build.js` → 2D の PDF（全ページ）。`python3 shrink.py 元.pdf 先.pdf 256` で小さくする（`pikepdf` が要る）
4. `python3 n.py 列数 画像…` で見比べ用の一覧画像を作る
5. 使うページだけを、公開中の PDF と差し替える。`scan.jpg` は自作の見本の図

### `gate/` — GATE に「写真に黒板を入れる」を足したときの道具

元の PDF（`old.pdf`）に、撮り直したページと新しいページを差し込む。`shot.js` → `mk.js` → `join.py` の順。
GATE の説明書の全体を作った道具は、別のチャット（現場管理アプリ開発）にある。
