// 共有用の静的ページと、OGP 画像を描くための og-data.json を作る(日本語 + 各言語)
//   日本語: docs/s/<id>.html, docs/s/<id>-q.html, docs/img/og/og-data.json
//   各言語: docs/<lang>/s/<id>.html, docs/<lang>/s/<id>-q.html, docs/img/og/<lang>/og-data.json
// 使い方: node tools/build-share.mjs  →  そのあと powershell -File tools/og.ps1 (-Lang en など) で画像を描く
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { LANGS, bundleFor } from './build-i18n.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const L = require(path.join(root, 'docs/logic.js'));
const SITE = 'https://nishikawa251.github.io/touhou-seikaku-shindan/';

const data = fs.readFileSync(path.join(root, 'docs/data.js'), 'utf8');
const chars = JSON.parse(data.match(/window\.TOHO_CHARS\s*=\s*(\[[\s\S]*?\]);/)[1]);
const uiJa = JSON.parse(fs.readFileSync(path.join(root, 'tools/i18n/ui.ja.json'), 'utf8'));

// style.css のグループ色(ライトテーマ)
const COLORS = {
  NT: { main: '#5a48b5', soft: '#ebe7fa' },
  NF: { main: '#c22f6c', soft: '#fbe3ec' },
  SJ: { main: '#2c6aa6', soft: '#e1eef9' },
  SP: { main: '#b96a0c', soft: '#fbecd2' },
};

const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const fill = (s, vars) => String(s).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));

// 1つの言語ぶんを書き出す。lang = null が日本語
function build(lang) {
  const cfg = lang ? LANGS[lang] : null;
  const b = lang ? bundleFor(lang) : null;
  const ui = lang ? b.ui : uiJa;
  const dir = cfg ? cfg.dir + '/' : '';
  const htmlLang = cfg ? cfg.html : 'ja';
  const outDir = path.join(root, 'docs', dir, 's');
  const imgDir = path.join(root, 'docs/img/og', dir);
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(imgDir, { recursive: true });
  // 言語ごとの表示用の値
  const view = c => (b ? { ...c, ...b.chars[c.id] } : c);
  const typeName = m => (b ? b.types[m].name : L.TYPES[m].name);
  const typeBlurb = m => (b ? b.types[m].blurb : L.TYPES[m].blurb);
  const vars = { chars: chars.length, quickCount: L.QUICK_COUNT };

  const og = [];
  for (const c0 of chars) {
    const c = view(c0);
    const t = L.TYPES[c.mbti];
    for (const quick of [false, true]) {
      const file = `${c.id}${quick ? '-q' : ''}`;
      const v = { ...vars, name: c.name, mbti: c.mbti, typeName: typeName(c.mbti), catch: c.catch };
      const title = fill(ui[quick ? 'sharePage.ogTitleQuick' : 'sharePage.ogTitle'], v);
      const desc = fill(ui[quick ? 'sharePage.descQuick' : 'sharePage.desc'], v);
      const html = `<!doctype html>
<html lang="${htmlLang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fill(ui['sharePage.title'], v))}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="noindex">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(ui['index.og.siteName'])}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${SITE}img/og/${dir}${file}.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:url" content="${SITE}${dir}s/${file}.html">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${SITE}img/og/${dir}${file}.jpg">
<link rel="canonical" href="${SITE}${dir}#/c/${c.id}">
<script>location.replace('../#/c/${c.id}');</script>
<style>body{font-family:sans-serif;padding:24px;text-align:center}img{max-width:100%;height:auto}</style>
</head>
<body>
<p><a href="../#/c/${c.id}">${esc(fill(ui['sharePage.link'], v))}</a></p>
<img src="../${dir ? '../' : ''}img/og/${dir}${file}.jpg" alt="${esc(title)}" width="1200" height="630">
</body>
</html>
`;
      fs.writeFileSync(path.join(outDir, `${file}.html`), html);
    }
    og.push({ id: c.id, name: c.name, mbti: c.mbti, typeName: typeName(c.mbti), catch: c.catch, traits: c.traits, desc: c.desc, typeBlurb: typeBlurb(c.mbti), color: COLORS[t.group].main, soft: COLORS[t.group].soft });
  }
  // og.ps1 は ASCII だけで書いてあるので、画像に描く文字はここから渡す
  const labels = {
    title: ui['og.title'],
    pre: ui['og.pre'],
    siteEyebrow: ui['og.siteEyebrow'],
    siteMeta: fill(ui['og.siteMeta'], vars),
    siteTitle: ui['og.siteTitle'],
    siteSub: ui['og.siteSub'],
    credit: ui['og.credit'],
    credit2: ui['og.credit2'],
    stampTitle: ui['og.stampTitle'],
    stampSub: fill(ui['og.stampSub'], vars),
  };
  // 詳細版(説明文つき 1200x900)と縦長版(Instagram ストーリーズ用 1080x1920)は日本語だけ。各言語はシンプル版とドパガキ版のみ(画像の量を抑える)
  const meta = { site: SITE, lang: lang || 'ja', dir, font: cfg ? cfg.font : 'Zen Maru Gothic', full: !lang, story: !lang, labels, chars: og };
  fs.writeFileSync(path.join(imgDir, 'og-data.json'), JSON.stringify(meta, null, 2) + '\n');
  console.log(`${lang || 'ja'}: 共有ページ ${og.length} 件 × 2 を ${dir}s/ に、og-data.json を img/og/${dir} に書き出しました`);
}

build(null);
for (const lang of Object.keys(LANGS)) build(lang);
