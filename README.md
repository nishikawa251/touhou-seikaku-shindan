# 東方キャラ性格診断

36問の質問に答えると、16タイプ分類をさらに細分化して、東方Projectのキャラクター137人の中からいちばん近い1人を出す診断です。

東方Projectの非公式ファン作品です。公式のMBTI®検査ではありません。

## 遊び方

公開物は `docs/` にまとまっています(GitHub Pages はこのフォルダを配信)。`docs/index.html` をブラウザで開くだけで動きます。ビルドは不要です。`tools/` は内部用で、公開サイトからは見えません。

ローカルサーバーで開く場合:

```bash
node tools/serve.mjs 4173
```

## 仕組み

- 基本4軸(外向/内向・直観/感覚・思考/感情・計画/気まま)で16タイプを決めます。
- サブ4軸(泰然/繊細・策士/素直・好戦/温和・老成/無邪気)を加えた8軸で、同じタイプの中からいちばん近いキャラを選びます。
- 設問と判定ロジックは `logic.js`、画面は `app.js` と `style.css` にあります。

## データの直し方

`data.js` は生成物なので直接編集しません。

1. `tools/profiles/part*.json`(各キャラの8軸スコアと紹介文)か `tools/overrides.json`(個別の上書き)を編集する
2. `node tools/build-data.mjs` で `data.js` を作り直す
3. `node tools/test.mjs` で全キャラが結果に出うることを確認する

全キャラの表示テキスト(名前・読み・タイプ・サブタイプ・キャッチ・主属性・紹介文・登場原作・8軸の値・各リンク)は `tools/review.html` で一覧できます(`node tools/serve.mjs 4173` のあと http://localhost:4173/tools/review.html 。公開サイトには含まれません)。字数や読みの抜け、リンクのない登場原作などの気になる点には自動で印が付き、検索・タイプ別・「注意があるキャラだけ」で絞り込めます。チェックの目安はファイル内の `CHECKS` で変えられます。

「編集モード」にすると、キャッチ・主属性・紹介文をその場で書き換えられます(字数や印もその場で更新)。直した内容はそのブラウザに一時保存され、「変更を書き出す」で `tools/overrides.json`(いまの中身＋直した分)をダウンロード・コピーできます。そのファイルで `tools/overrides.json` を置き換えて `node tools/build-data.mjs` を実行すると `data.js` に反映されます(中身をチャットに貼って頼んでもよい)。

結果と図鑑の詳細には、東方我楽多叢誌「週刊東方キャラクター」のキャラ記事へのボタンを出します(対応表は `tools/garakuta.json`。記事がない名無しの本読み妖怪と稗田阿求は連載の一覧へ)。

キャラ画像は `tools/import-art.mjs` で素材フォルダから `tools/art-src/<id>.png`(原本)に取り込み、`node tools/webp.mjs` で `docs/img/chars/<id>.webp`(公開用、約1/3の容量)にしています(対応表は `tools/art-map.json`。`npm install` で sharp が入ります)。

## クレジット

- イラスト: 粗茶 https://x.com/socha1980
- 性格の参考: ピクシブ百科事典の各キャラクター記事 https://dic.pixiv.net/
- 東方Projectの二次創作ガイドライン(https://touhou-project.news/guideline/)の範囲内で作っています

イラストの著作権は作者に帰属します。無断での転載・再配布はしないでください。

## ドパガキモード

36問が多い人向けに、5問だけで無理やり決めるモードです(`logic.js` の `QUICK_COUNT`・`quickPick`・`quickScore`)。5問は毎回ランダムに選びます(基本4軸から1問ずつ、サブ4軸のうち1軸から1問)。残りの軸と「どちらでもない」だった軸はサイコロで決めるので、結果は当たりません。

## 共有(SNS・OGP)

結果ページの「結果をシェア」から、X・Bluesky・LINE・Instagram への投稿・画像の共有/保存・リンクのコピーができます。Instagram は Web から投稿画面に文章を渡せないので、「Instagramに投稿」は画像を共有シートで Instagram に渡し、投稿文をクリップボードにコピーします(共有シートのない PC では画像を保存して案内)。

- `s/<id>.html`: キャラごとの共有ページ。OGP タグ(`og:image` など)を持ち、開くと `#/c/<id>` に移動します。
- `img/og/<id>.jpg`: 共有用の 1200×630 の画像(シンプル版。OGP にも使う)。`img/og/<id>-full.jpg` は紹介文入りの 1200×900 の詳細版、`img/og/<id>-story.jpg` は Instagram ストーリーズ向けの 1080×1920 の縦長版(紹介文入り。上下 250px は Instagram の UI が重なるので空けてある)、`img/og/site.jpg` はトップページ用です。
- 作り直すときは `node tools/build-share.mjs` のあと `powershell -ExecutionPolicy Bypass -File tools/og.ps1` を実行します(フォントは Zen Maru Gothic、なければ Yu Gothic UI)。縦長版だけ描き直すなら `-StoryOnly` を付けます。

結果ページには「あなたと相性のいいキャラ」も出します。直観/感覚だけが同じで、ほかの7軸が反対のキャラほど上に来ます(`logic.js` の `compat`)。

`docs/index.html` が読み込む CSS/JS には `?v=日時` を付けています。GitHub Pages は10分キャッシュするので、見た目や動きを変えたときはこの値を更新してください(更新しないと、しばらく古い CSS/JS で表示されます)。

キャラ名の読みと主な登場原作は `tools/meta.json` にあります(読みは漢字を含む名前だけ。作品は初登場を先頭に2〜4件。秘封倶楽部の2人と稗田阿求だけは音楽CDシリーズを全部載せる。今は手に入らない旧作(靈異伝・封魔録・幻想郷・夢時空・怪綺談)は載せない)。直したら `node tools/build-data.mjs` で `data.js` に反映されます。

登場原作のリンク先は `tools/works.json` にあります。ゲームは Steam(なければ東方やおよろず商店)、音楽CD(秘封倶楽部のシリーズ・幺樂団の歴史)は Spotify のアルバムページ(上海アリス幻樂団の公式配信)、書籍・漫画は単行本1巻(シリーズ最初の巻)の KADOKAWA か BOOK☆WALKER の紹介ページ、どちらにもない一迅社の本(求聞史紀・求聞口授)は一迅社の書誌ページです。

日本語以外の版では、`tools/build-i18n.mjs` がそのリンク先をその言語で手に入るものに置き換えます(材料は `tools/i18n/works-overseas.json` と `tools/i18n/works-shops.json`)。Steam と Spotify はそのまま。東方やおよろず商店の品(海外発送なし)はアキバホビー公式通販(shop.akbh.jp。海外発送あり。英語・簡体字・繁体字のページ、韓国語は英語ページ)の同じ品、置いていない妖々夢はその言語の Wiki の作品ページ(非想天則は入荷待ちのページ)。書籍はその言語の正規版の販売・紹介ページ(Yen Press・BOOK☆WALKER(英語)、博客來(繁体字)、豆瓣读书(簡体字)、알라딘(韓国語))、正規版がない言語はその言語の Wiki の作品ページ(Touhou Wiki・나무위키・THBWiki)です。

姓と名で分けたふりがなは `tools/ruby.json` にあります(`[["博麗","はくれい"],["霊夢","れいむ"]]` の形。読みのない部分は `null`)。

フォントは Google Fonts に接続せず `docs/fonts/` から配信しています(日本語・英語: Zen Maru Gothic、韓国語: Noto Sans KR、簡体字: Noto Sans SC、繁体字: Noto Sans TC。取り込みは `node tools/fonts.mjs`)。内部用のテキストチェックページは `node tools/serve.mjs 4173` のあと http://localhost:4173/tools/review.html で開けます(公開サイトには含まれません)。

## 言語(英語・韓国語・中国語)

- 日本語が `docs/` 直下、各言語は `docs/en/`・`docs/ko/`・`docs/zh-hans/`・`docs/zh-hant/`。中身は同じ app.js で、各言語の index.html が `i18n/<lang>.js`(翻訳の束)を先に読み込む。
- 翻訳の元は `tools/i18n/`: `source.ja.json`(日本語の元データ)、`<lang>.part1.json`・`part2.json`(質問・タイプ・キャラ)、`ui.<lang>.json`(画面の文言)、`names.json`(キャラ名と作品名の各言語表記。Touhou Wiki・THBWiki・나무위키で照合)。
- 直したら `node tools/build-i18n.mjs`(束と index.html) → `node tools/build-share.mjs`(共有ページ) → `powershell -File tools/og.ps1 -Lang en` など(画像)。各言語の共有画像はシンプル版・ドパガキ版・縦長版(ストーリーズ用)で、詳細版(説明文つき)は日本語のみ。
- ふりがなは日本語だけ。言語の切り替えはヘッダー右上のセレクト(ハッシュを引き継ぐ)。

## 解析(GoatCounter)

`docs/index.html` の `window.GOATCOUNTER_SITE` にサイトコード(`xxxx.goatcounter.com` の `xxxx`)を入れると計測が始まります(空のままなら何も送りません。cookie は使いません)。数えているもの: ページ(`/`, `/quiz`, `/quiz-quick`, `/result`, `/result-quick`, `/zukan`, `/c/<id>`)と、イベント(`start/full|quick`、`result-char/<id>`、`result-type/<MBTI>`、`mode/full|quick`、`share/open|x|image|save|link`、`garakuta/<id>`、`work/<作品名>`、`updates/open`)。

## ライセンス

- プログラム(HTML・CSS・JavaScript、tools/ のスクリプト)は MIT License(LICENSE を参照)。
- キャラクターイラストの著作権は粗茶さんにあり、このリポジトリのライセンスには含まれません。無断での転載・再配布はしないでください。
- キャラクターの紹介文・判定データは本サイト用に書き起こしたもので、東方Projectの二次創作ガイドラインの範囲内で作った二次創作物です。
- Zen Maru Gothic と Noto Sans KR / SC / TC は SIL Open Font License 1.1 で配布されているフォントです(docs/fonts/)。

作者: [@nishikawa_huton](https://x.com/nishikawa_huton)
