// 各言語版の「解説を読む」リンク先を名前から組み立て、実在を確かめて tools/i18n/wiki.json に書く
//   en: en.touhouwiki.net / ko: namu.wiki / zh-Hans・zh-Hant: thwiki.cc(THBWiki)
// 実在の確認: THBWiki は api.php、Touhou Wiki と 나무위키 は普通のブラウザ(Chrome)で開いて 404 かどうかを見る
// 使い方: node tools/wiki-links.mjs   (tools/i18n/wiki-overrides.json があれば優先)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const names = JSON.parse(fs.readFileSync(path.join(root, 'tools/i18n/names.json'), 'utf8')).chars;
const ovPath = path.join(root, 'tools/i18n/wiki-overrides.json');
const overrides = fs.existsSync(ovPath) ? JSON.parse(fs.readFileSync(ovPath, 'utf8')) : {};
const ids = Object.keys(names);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const out = {}; const unresolved = [];
for (const id of ids) out[id] = {};

// --- THBWiki: api.php で 50 件ずつ。リダイレクト先のページ名で URL を作る
{
  const titles = ids.map(id => (overrides[id] && overrides[id].zh) || names[id]['zh-Hans']);
  const found = new Map();
  for (let i = 0; i < titles.length; i += 40) {
    const batch = titles.slice(i, i + 40);
    const q = new URLSearchParams({ action: 'query', titles: batch.join('|'), redirects: '1', format: 'json' });
    const d = await (await fetch(`https://thwiki.cc/api.php?${q}`)).json();
    const redir = new Map((d.query.redirects || []).map(r => [r.from, r.to]));
    const pages = Object.values(d.query.pages || {});
    for (const t of batch) {
      const to = redir.get(t) || t;
      const p = pages.find(x => x.title === to);
      if (p && !('missing' in p)) found.set(t, to);
    }
    await sleep(400);
  }
  ids.forEach((id, k) => {
    const t = titles[k];
    if (found.has(t)) { const u = `https://thwiki.cc/${encodeURIComponent(found.get(t))}`; out[id]['zh-Hans'] = u; out[id]['zh-Hant'] = u; }
    else unresolved.push(`${id}/zh: ${t}`);
  });
  console.log('THBWiki', found.size, '/', ids.length);
}

// --- Touhou Wiki と 나무위키: Chrome で開いて確かめる
const puppeteer = require('C:/Users/nishi/AppData/Local/Temp/claude/e8d8040cd451da3d/3e6f6995-7bba-4849-814b-83ba3a864ff1/scratchpad/video/node_modules/puppeteer-core');
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage();
await page.setRequestInterception(true);
page.on('request', r => (['image', 'stylesheet', 'font', 'media'].includes(r.resourceType()) ? r.abort() : r.continue()));
async function exists(url, missingText) {
  try {
    const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    if (!res) return false;
    if (res.status() === 404) return false;
    if (res.status() >= 400) return null; // 判定不能(アクセス制限など)
    if (missingText) { const t = await page.evaluate(() => document.body.innerText.slice(0, 3000)); if (missingText.some(m => t.includes(m))) return false; }
    return true;
  } catch (e) { return null; }
}
const enCands = id => { const o = overrides[id] && overrides[id].en; if (o) return [o]; const n = names[id].en; const c = [n]; if (n.includes(',')) c.unshift(n.split(',')[0].trim()); return c.map(x => x.replace(/ /g, '_')); };
const koCands = id => { const o = overrides[id] && overrides[id].ko; if (o) return [o]; const n = names[id].ko; return [n, `${n}(동방 프로젝트)`, `${n}(동방 Project)`]; };
let enOk = 0, koOk = 0;
for (const id of ids) {
  for (const t of enCands(id)) {
    const u = `https://en.touhouwiki.net/wiki/${encodeURIComponent(t).replace(/%2C/g, ',')}`;
    const ok = await exists(u, ['There is currently no text in this page']);
    if (ok) { out[id].en = u; enOk++; break; }
    if (ok === null) { unresolved.push(`${id}/en: 判定不能 ${u}`); break; }
  }
  if (!out[id].en && !unresolved.some(x => x.startsWith(`${id}/en`))) unresolved.push(`${id}/en: ${names[id].en}`);
  await sleep(250);
  for (const t of koCands(id)) {
    const u = `https://namu.wiki/w/${encodeURIComponent(t)}`;
    const ok = await exists(u, ['해당 문서를 찾을 수 없습니다', '문서가 존재하지 않습니다']);
    if (ok) { out[id].ko = u; koOk++; break; }
    if (ok === null) { unresolved.push(`${id}/ko: 判定不能 ${u}`); break; }
  }
  if (!out[id].ko && !unresolved.some(x => x.startsWith(`${id}/ko`))) unresolved.push(`${id}/ko: ${names[id].ko}`);
  await sleep(250);
  process.stdout.write('.');
}
await browser.close();
console.log(`\nTouhou Wiki ${enOk}/${ids.length}, 나무위키 ${koOk}/${ids.length}`);
fs.writeFileSync(path.join(root, 'tools/i18n/wiki.json'), JSON.stringify({ links: out, unresolved }, null, 1) + '\n');
console.log('unresolved:', unresolved.length ? '\n' + unresolved.join('\n') : 'none');
