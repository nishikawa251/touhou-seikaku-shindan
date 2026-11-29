// 確認用の簡易静的サーバー: node tools/serve.mjs [port]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const docs = path.join(project, 'docs');
// 公開物は docs/ から。内部用の /tools/ は、チェックページに必要なファイルだけ(トークンや .git などはこのサーバーからは出さない)
const TOOLS_ALLOW = new Set(['/tools/review.html', '/tools/overrides.json']);
const port = Number(process.argv[2]) || 4173;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon' };

http.createServer((req, res) => {
  // 自分のブラウザから localhost で開いたときだけ応える(DNS リバインディングで他サイトから読まれないように)
  const host = String(req.headers.host || '').replace(/:\d+$/, '');
  if (host !== 'localhost' && host !== '127.0.0.1' && host !== '[::1]') { res.writeHead(403); res.end('forbidden'); return; }
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400); res.end('bad request'); return; }
  if (p.endsWith('/')) p += 'index.html';
  // ドットで始まるファイル・フォルダ(.git、.goatcounter-token など)は出さない
  if (p.split('/').some(seg => seg.startsWith('.'))) { res.writeHead(404); res.end('not found'); return; }
  const root = p.startsWith('/tools/') ? project : docs;
  if (root === project && !TOOLS_ALLOW.has(p)) { res.writeHead(404); res.end('not found'); return; }
  const file = path.resolve(root, '.' + p);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end('not found'); return;
  }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}/`));
