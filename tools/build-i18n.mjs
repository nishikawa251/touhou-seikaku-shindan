// tools/i18n/*.json → docs/i18n/<lang>.js(翻訳の束)と docs/<lang>/index.html(言語別のトップ)
// 言語: en, ko, zh-hans, zh-hant。日本語は docs/ 直下のまま(翻訳の束は読まない)。
// names.json(キャラ名の照合結果)があれば、キャラ名と作品名はそちらを優先する。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const SITE = 'https://nishikawa251.github.io/touhou-seikaku-shindan/';

// 言語コード → ディレクトリ名 / html lang / 翻訳ファイルのキー / OGP 画像のフォント(og.ps1 用)
export const LANGS = {
  'en': { dir: 'en', html: 'en', file: 'en', font: 'Zen Maru Gothic', name: 'English' },
  'ko': { dir: 'ko', html: 'ko', file: 'ko', font: 'Malgun Gothic', name: '한국어', fontCss: 'noto-sans-kr.css' },
  'zh-Hans': { dir: 'zh-hans', html: 'zh-Hans', file: 'zh-Hans', font: 'Microsoft YaHei', name: '简体中文', fontCss: 'noto-sans-sc.css' },
  'zh-Hant': { dir: 'zh-hant', html: 'zh-Hant', file: 'zh-Hant', font: 'Microsoft JhengHei', name: '繁體中文', fontCss: 'noto-sans-tc.css' },
};
const JA = { dir: '', html: 'ja', name: '日本語' };

const names = fs.existsSync(path.join(root, 'tools/i18n/names.json')) ? read('tools/i18n/names.json') : null;
// 各言語の「解説を読む」リンク(tools/wiki-links.mjs が実在を確かめて書く)。ないキャラはピクシブ百科事典のまま
const wiki = fs.existsSync(path.join(root, 'tools/i18n/wiki.json')) ? read('tools/i18n/wiki.json').links : {};
const src = read('tools/i18n/source.ja.json');
// 各言語の「主な登場原作」リンク先。日本語の tools/works.json を元に置き換える(材料は tools/i18n/works-overseas.json と works-shops.json)
//   Steam はそのまま / 東方やおよろず商店(海外発送なし) → アキバホビー公式通販の同じ品、ない品はその言語の Wiki の作品ページ
//   書籍 → その言語の正規版(works-shops.json の verified のもの)、ない言語はその言語の Wiki の作品ページ。どれもなければ日本語のまま
const worksJa = Object.fromEntries(Object.entries(read('tools/works.json')).filter(([k]) => !k.startsWith('_')));
const overseas = fs.existsSync(path.join(root, 'tools/i18n/works-overseas.json')) ? read('tools/i18n/works-overseas.json') : null;
const shops = fs.existsSync(path.join(root, 'tools/i18n/works-shops.json')) ? read('tools/i18n/works-shops.json') : {};
function workUrlsFor(lang) {
  const out = {};
  const wikiUrl = w => {
    const t = overseas && overseas.wiki[w];
    if (!t) return '';
    return lang === 'en' ? `https://en.touhouwiki.net/wiki/${t.en}` : lang === 'ko' ? `https://namu.wiki/w/${encodeURIComponent(t.ko)}` : `https://thwiki.cc/${encodeURIComponent(t.zh)}`;
  };
  for (const [w, ja] of Object.entries(worksJa)) {
    if (/steampowered|open\.spotify\.com/.test(ja)) { out[w] = ja; continue; } // Steam と Spotify は全言語共通
    if (/hakurei-sukeikai|shop\.akbh\.jp/.test(ja)) { // やおよろず商店(とアキバホビー)の品はアキバホビーのその言語のページへ
      const h = overseas && overseas.akiba[w];
      out[w] = h ? `https://shop.akbh.jp/${overseas.akibaLocale[lang]}/products/${h}` : (wikiUrl(w) || ja);
      continue;
    }
    const s = shops[w] && shops[w][lang];
    out[w] = (s && s.verified && s.url) || wikiUrl(w) || ja;
  }
  return out;
}
const uiJa = read('tools/i18n/ui.ja.json');
const chars = (() => { const w = {}; new Function('window', fs.readFileSync(path.join(root, 'docs/data.js'), 'utf8'))(w); return w.TOHO_CHARS; })();
const cacheVer = (fs.readFileSync(path.join(root, 'docs/index.html'), 'utf8').match(/\?v=(\d{12})/) || [])[1] || '';
const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const fill = (s, vars = {}) => String(s).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));

export function bundleFor(lang) {
  const cfg = LANGS[lang];
  const p1 = read(`tools/i18n/${cfg.file}.part1.json`);
  const p2 = read(`tools/i18n/${cfg.file}.part2.json`);
  const ui = read(`tools/i18n/ui.${cfg.file}.json`);
  // キャラ: part1 → part2 の順。同じ id は part1 を採用
  const byId = new Map();
  for (const c of [...p1.chars, ...p2.chars]) if (!byId.has(c.id)) byId.set(c.id, c);
  const missing = src.chars.filter(c => !byId.has(c.id)).map(c => c.id);
  if (missing.length) throw new Error(`${lang}: 翻訳がないキャラ ${missing.join(', ')}`);
  const out = {};
  for (const c of src.chars) {
    const tr = byId.get(c.id);
    const name = (names && names.chars[c.id] && names.chars[c.id][lang]) || tr.name;
    const url = (wiki[c.id] && wiki[c.id][lang]) || '';
    out[c.id] = { name, catch: tr.catch, traits: tr.traits, desc: tr.desc, ...(url ? { url } : {}) };
  }
  const works = {};
  for (const w of src.works) works[w] = (names && names.works[w] && names.works[w][lang]) || (p1.works && p1.works[w]) || w;
  const quick = { name: ui['mode.quick.name'], stampTitle: ui['stamp.title'], stampSub: ui['stamp.sub'] };
  return {
    lang, dir: cfg.dir, ui,
    axes: p1.axes.map(a => ({ key: a.key, neg: a.neg, pos: a.pos, negDesc: a.negDesc, posDesc: a.posDesc })),
    choices: p1.choices,
    questions: p1.questions.map(q => q.text),
    groups: p1.groups,
    types: Object.fromEntries(Object.entries(p1.types).map(([k, t]) => [k, { name: t.name, blurb: t.blurb }])),
    works, workUrls: workUrlsFor(lang), chars: out, quick,
  };
}

function indexHtml(lang, b) {
  const cfg = LANGS[lang];
  const u = b.ui;
  const vars = { chars: chars.length, count: 36, quickCount: 5 };
  const alt = [['ja', SITE], ...Object.entries(LANGS).map(([l, c]) => [c.html, `${SITE}${c.dir}/`])];
  const langSelect = '    <select class="lang-select" aria-label="Language">\n' + [['', JA.name, 'ja'], ...Object.entries(LANGS).map(([l, c]) => [c.dir + '/', c.name, l])].map(([p, label, l]) => `      <option value="../${p}" lang="${l === 'ja' ? 'ja' : LANGS[l].html}"${l === lang ? ' selected' : ''}>${label}</option>`).join('\n') + '\n    </select>';
  const footer = (key, links) => fill(u[key], links);
  const a = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
  return `<!doctype html>
<html lang="${cfg.html}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(u['index.og.title'])}</title>
<meta name="description" content="${esc(fill(u['index.description'], vars))}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(u['index.og.siteName'])}">
<meta property="og:title" content="${esc(u['index.og.title'])}">
<meta property="og:description" content="${esc(fill(u['index.og.description'], vars))}">
<meta property="og:image" content="${SITE}img/og/${cfg.dir}/site.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:url" content="${SITE}${cfg.dir}/">
<meta property="og:locale" content="${cfg.html.replace('-', '_')}">
<meta name="twitter:card" content="summary_large_image">
${alt.map(([l, href]) => `<link rel="alternate" hreflang="${l}" href="${href}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${SITE}">
<link rel="icon" href="../favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="../apple-touch-icon.png">
<meta name="theme-color" content="#cf2f6b">
<link rel="stylesheet" href="../fonts/zen-maru-gothic.css">
${cfg.fontCss ? `<link rel="stylesheet" href="../fonts/${cfg.fontCss}">
` : ''}<link rel="stylesheet" href="../style.css?v=${cacheVer}">
</head>
<body>
<header class="top">
  <a class="brand" href="#/" aria-label="${esc(u['index.brand.aria'])}">
    <span class="brand-mark" aria-hidden="true">${u['index.brand.mark']}</span>
    <span class="brand-text">${u['index.brand.text']}</span>
  </a>
  <nav class="top-nav">
    <a href="#/zukan">${esc(u['index.nav.zukan'])}</a>
${langSelect}
  </nav>
</header>

<main id="app" tabindex="-1"></main>

<footer class="foot">
  <p>${footer('index.footer.disclaimer', { guidelineLink: a('https://touhou-project.news/guideline/', esc(u['index.footer.guidelineLink'])) })}</p>
  <p>${footer('index.footer.artCredit', { artist: a('https://x.com/socha1980', esc(u['index.footer.artist'])), pixiv: a('https://dic.pixiv.net/a/%E6%9D%B1%E6%96%B9Project%E3%81%AE%E7%99%BB%E5%A0%B4%E4%BA%BA%E7%89%A9', esc(u['index.footer.pixivLink'])) })}</p>
  <p>${footer('index.footer.author', { handle: a('https://x.com/nishikawa_huton', '@nishikawa_huton'), garakutaLink: a('https://touhougarakuta.com/index_interview/weekly_tohochara/', esc(u['index.footer.garakutaLink'])) })}</p>
  <p class="tech">${footer('index.footer.tech', { fontLink: a('https://fonts.google.com/specimen/Zen+Maru+Gothic', 'Zen Maru Gothic') + (cfg.fontCss ? ' / ' + a('https://fonts.google.com/noto', cfg.fontCss.replace('noto-sans-', 'Noto Sans ').toUpperCase().replace('NOTO SANS ', 'Noto Sans ').replace('.CSS', '')) : ''), goatLink: a('https://www.goatcounter.com/', 'GoatCounter') })}</p>
</footer>

<dialog id="detail" class="detail" aria-label="${esc(u['index.detail.aria'])}"></dialog>
<div id="toast" class="toast" role="status" aria-live="polite"></div>

<script>window.GOATCOUNTER_SITE = 'nishikawa251'; window.TOHO_ROOT = '../';</script>
<script src="../data.js?v=${cacheVer}"></script>
<script src="../logic.js?v=${cacheVer}"></script>
<script src="../i18n/${cfg.dir}.js?v=${cacheVer}"></script>
<script src="../app.js?v=${cacheVer}"></script>
</body>
</html>
`;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  fs.mkdirSync(path.join(root, 'docs/i18n'), { recursive: true });
  for (const lang of Object.keys(LANGS)) {
    const b = bundleFor(lang);
    const js = `// tools/build-i18n.mjs が生成。手で編集せず、tools/i18n/ を直して再生成する。\nwindow.TOHO_I18N = ${JSON.stringify(b)};\n`;
    fs.writeFileSync(path.join(root, `docs/i18n/${LANGS[lang].dir}.js`), js);
    fs.mkdirSync(path.join(root, `docs/${LANGS[lang].dir}`), { recursive: true });
    fs.writeFileSync(path.join(root, `docs/${LANGS[lang].dir}/index.html`), indexHtml(lang, b));
    console.log(`${lang}: docs/i18n/${LANGS[lang].dir}.js (${(js.length / 1024).toFixed(0)} KB), docs/${LANGS[lang].dir}/index.html, キャラ ${Object.keys(b.chars).length}, 名前の照合 ${names ? 'あり' : 'なし'}`);
  }
}
