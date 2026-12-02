// 東方キャラ性格診断 — 画面まわり
(function () {
  'use strict';
  const L = window.TohoLogic;
  const CHARS = window.TOHO_CHARS || [];
  const BY_ID = new Map(CHARS.map(c => [c.id, c]));
  const app = document.getElementById('app');
  const dialog = document.getElementById('detail');
  const toastEl = document.getElementById('toast');
  // 共有用の絶対 URL(ローカルで開いたときも公開サイトの URL を共有する)
  const SITE = 'https://nishikawa251.github.io/touhou-seikaku-shindan/';
  // 言語。docs/<lang>/index.html が window.TOHO_I18N(翻訳の束。tools/build-i18n.mjs が生成)と
  // window.TOHO_ROOT('../')を置く。日本語(docs/ 直下)はどちらもなし。
  const I18N = window.TOHO_I18N || null;
  const LANG = I18N ? I18N.lang : 'ja';
  const LANG_DIR = I18N ? I18N.dir + '/' : '';
  const ROOT = window.TOHO_ROOT || '';
  const fill = (str, vars) => (vars ? String(str).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : String(str));
  // UI の文言。翻訳があればそれ、なければコード中の日本語
  const t = (key, ja, vars) => fill(I18N && I18N.ui && I18N.ui[key] != null ? I18N.ui[key] : ja, vars);
  // 翻訳の束をデータに当てる(質問・軸・選択肢・タイプ・グループ・キャラ)。ふりがなは日本語だけ
  if (I18N) {
    L.QUESTIONS.forEach((q, i) => { if (I18N.questions[i]) q.text = I18N.questions[i]; });
    L.AXES.forEach((a, i) => { const x = I18N.axes[i]; if (x) { a.negLabel = x.neg; a.posLabel = x.pos; a.negDesc = x.negDesc; a.posDesc = x.posDesc; } });
    L.CHOICES.forEach((c, i) => { if (I18N.choices[i]) c.label = I18N.choices[i]; });
    Object.entries(I18N.types).forEach(([k, v]) => { if (L.TYPES[k]) { L.TYPES[k].name = v.name; L.TYPES[k].blurb = v.blurb; } });
    Object.entries(I18N.groups).forEach(([k, v]) => { if (L.GROUPS[k]) { L.GROUPS[k].name = v.name; L.GROUPS[k].note = v.note; } });
    CHARS.forEach(c => { const x = I18N.chars[c.id]; if (x) { c.name = x.name; c.catch = x.catch; c.traits = x.traits; c.desc = x.desc; c.kana = ''; c.ruby = null; if (x.url) c.url = x.url; } });
  }
  const workLabel = w => (I18N && I18N.works && I18N.works[w]) || w;

  // ---------- 解析(GoatCounter) ----------
  // index.html の window.GOATCOUNTER_SITE にサイトコードがあるときだけ読み込む。cookie は使わない。
  // ページ送り(ハッシュの変化)とイベント(結果キャラ・モード・シェア・外部リンク)を数える。
  const GC_SITE = window.GOATCOUNTER_SITE || '';
  if (GC_SITE) {
    window.goatcounter = { no_onload: true, no_events: true };
    const sc = document.createElement('script');
    sc.async = true;
    sc.src = 'https://gc.zgo.at/count.js';
    sc.dataset.goatcounter = `https://${GC_SITE}.goatcounter.com/count`;
    document.head.appendChild(sc);
  }
  function track(path, title, event) {
    if (!GC_SITE) return;
    const gc = window.goatcounter;
    if (!gc || typeof gc.count !== 'function') { setTimeout(() => track(path, title, event), 800); return; }
    try { gc.count({ path, title: title || document.title, event: !!event }); } catch (e) { /* 計測できなくても診断は続く */ }
  }
  // ハッシュ → 計測用のパス(/, /quiz, /quiz-quick, /result, /result-quick, /zukan, /c/<id>)
  const pageOf = h => {
    const pre = I18N ? '/' + I18N.dir : '';
    if (!h || h === '#/') return pre + '/';
    const p = h.replace(/^#\//, '');
    return pre + '/' + (p.startsWith('c/') ? p : p.split('/')[0]);
  };

  // 診断モード。full = 36問、quick = ドパガキモード(5問)
  const MODES = {
    full: { key: 'toho-seikaku-answers-v1', count: L.QUESTIONS.length, quiz: '#/quiz', result: '#/result', label: t('mode.full.name', '36問') },
    quick: { key: 'toho-seikaku-quick-v1', count: L.QUICK_COUNT, quiz: '#/quiz-quick', result: '#/result-quick', label: t('mode.quick.label', 'ドパガキモード({count}問)', { count: L.QUICK_COUNT }) },
  };
  let mode = 'full';
  let answers = new Array(L.QUESTIONS.length).fill(null);
  let seed = 0;
  let qIndex = 0;
  // 最後の質問に答えた直後だけ、結果の前に「あなたのキャラクターは……？」の演出を入れる
  let pendingReveal = false;
  const M = () => MODES[mode];
  // いま出す設問。ドパガキモードは seed から選んだ5問(seed が同じなら同じ5問)
  const qsOf = () => (mode === 'quick' ? L.quickPick(seed).map(i => L.QUESTIONS[i]) : L.QUESTIONS);

  // ---------- 小物 ----------
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const portrait = (c, cls = '') => `<img class="portrait ${cls}" src="${ROOT}img/chars/${c.id}.webp" alt="" width="200" height="250" loading="lazy">`;
  const newSeed = () => Math.floor(Math.random() * 0x7fffffff);
  // {漢字|よみ} → <ruby>漢字<rt>よみ</rt></ruby>(エスケープ済みの文字列に対して行う)
  const ruby = s => esc(s).replace(/\{([^|{}]+)\|([^}]+)\}/g, '<ruby>$1<rp>(</rp><rt>$2</rt><rp>)</rp></ruby>');
  // キャラ名(読みがあればふりがな付き)
  // 姓・名ごとに読みを乗せる(c.ruby = [[文字, 読み|null], ...])。区切りがなければ全体に1つ
  const nameRuby = c => {
    if (c.ruby) return c.ruby.map(([s, r]) => (r ? `<ruby>${esc(s)}<rp>(</rp><rt>${esc(r)}</rt><rp>)</rp></ruby>` : esc(s))).join('');
    return c.kana ? `<ruby>${esc(c.name)}<rp>(</rp><rt>${esc(c.kana)}</rt><rp>)</rp></ruby>` : esc(c.name);
  };
  // 主な登場原作
  // 主な登場原作のリンク先。言語版はその言語で手に入るもの(build-i18n.mjs が組む)、日本語は tools/works.json
  const WORK_URLS = (I18N && I18N.workUrls) || window.TOHO_WORK_URLS || {};
  // リンク先ごとのツールチップ
  const workLinkTitle = u => (/steampowered/.test(u) ? t('result.garakuta.linkTitle.steam', 'Steam のページへ')
    : /akbh\.jp/.test(u) ? t('result.garakuta.linkTitle.akiba', 'アキバホビー公式通販(海外発送あり)のページへ')
    : /touhouwiki\.net|namu\.wiki|thwiki\.cc/.test(u) ? t('result.garakuta.linkTitle.wiki', 'Wiki の作品ページへ')
    : /books\.com\.tw/.test(u) ? t('result.garakuta.linkTitle.books', '博客來のページへ')
    : /aladin\.co\.kr/.test(u) ? t('result.garakuta.linkTitle.aladin', 'アラジンのページへ')
    : /douban\.com/.test(u) ? t('result.garakuta.linkTitle.douban', '豆瓣读书のページへ')
    : /yenpress\.com/.test(u) ? t('result.garakuta.linkTitle.yenpress', 'Yen Press のページへ')
    : /kadokawa\.co\.jp/.test(u) ? t('result.garakuta.linkTitle.kadokawa', 'KADOKAWA の紹介ページへ')
    : /bookwalker\.(jp|com)/.test(u) ? t('result.garakuta.linkTitle.bookwalker', 'BOOK☆WALKER のページへ')
    : /hakurei-sukeikai/.test(u) ? t('result.garakuta.linkTitle.yaoyorozu', '東方やおよろず商店のページへ')
    : /ichijinsha\.co\.jp/.test(u) ? t('result.garakuta.linkTitle.ichijinsha', '一迅社の紹介ページへ')
    : t('result.garakuta.linkTitle.default', '販売ページへ'));
  const workChip = w => (WORK_URLS[w]
    ? `<a class="work link" href="${esc(WORK_URLS[w])}" target="_blank" rel="noopener" title="${workLinkTitle(WORK_URLS[w])}">${esc(workLabel(w))}</a>`
    : `<span class="work">${esc(workLabel(w))}</span>`);
  const worksLine = c => (c.works && c.works.length
    ? `<p class="works"><span class="works-label">${t('result.works.label', '主な登場原作')}</span>${c.works.map(workChip).join('')}</p>`
    : '');

  function save() {
    try { localStorage.setItem(M().key, JSON.stringify({ a: answers, seed })); } catch (e) { /* 保存できなくても診断は続けられる */ }
  }
  // 保存した回答。古い形式(配列だけ)も読める
  function load(m = mode) {
    try {
      const raw = JSON.parse(localStorage.getItem(MODES[m].key) || 'null');
      const a = Array.isArray(raw) ? raw : raw && raw.a;
      if (Array.isArray(a) && a.length === MODES[m].count) return { a, seed: (raw && raw.seed) || 0 };
    } catch (e) { /* 無視 */ }
    return null;
  }
  const isComplete = a => a.every(v => typeof v === 'number');

  let toastTimer = 0;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  // 軸バー。user / chara は -1〜+1(どちらか片方だけでもよい)
  // サイコロの印(3の目)。ドパガキモードでサイコロで決めた軸の「あなた」の位置に使う
  const DICE_SVG = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="6" cy="6" r="1.9"/><circle cx="10" cy="10" r="1.9"/><circle cx="14" cy="14" r="1.9"/></svg>';
  // dice: ドパガキモードでサイコロで決めた軸の番号。その軸は「あなた」の印をサイコロにする
  function axisRows(user, chara, dice = []) {
    const pct = v => (50 + v * 50).toFixed(1) + '%';
    return L.AXES.map((a, i) => `
      <div class="axis${a.main ? '' : ' axis-sub'}">
        <span class="axis-label neg${(user ? user[i] : chara[i]) < 0 ? ' on' : ''}">${a.neg ? `<b>${a.neg}</b> ` : ''}${a.negLabel}</span>
        <span class="axis-track" role="img" aria-label="${esc(t('axis.aria', '{neg}と{pos}の間。{values}', { neg: a.negLabel, pos: a.posLabel, values: [user ? t('axis.aria.you', 'あなたは{n}', { n: Math.round(user[i] * 100) }) + (dice.includes(i) ? t('axis.aria.diceMark', '(サイコロで決定)') : '') : '', chara ? t('axis.aria.chara', 'キャラは{n}', { n: Math.round(chara[i] * 100) }) : ''].filter(Boolean).join(t('axis.aria.join', '、')) }))}">
          <span class="axis-mid"></span>
          ${chara ? `<span class="axis-dot chara" style="left:${pct(chara[i])}"></span>` : ''}
          ${user ? (dice.includes(i)
            ? `<span class="axis-dot user dice" style="left:${pct(user[i])}">${DICE_SVG}</span>`
            : `<span class="axis-dot user" style="left:${pct(user[i])}"></span>`) : ''}
        </span>
        <span class="axis-label pos${(user ? user[i] : chara[i]) > 0 ? ' on' : ''}">${a.posLabel}${a.pos ? ` <b>${a.pos}</b>` : ''}</span>
      </div>`).join('');
  }

  // サブ軸の向きを「泰然・策士・…」の文字列で
  function subList(vec) {
    return L.AXES.slice(4).map((a, k) => { const v = vec[4 + k]; return v === 0 ? '' : (v > 0 ? a.posLabel : a.negLabel); }).filter(Boolean);
  }
  function subLabels(vec) {
    return subList(vec).join('・');
  }
  // サブタイプの札。主属性より一段控えめな、線だけの札
  const subTags = vec => subList(vec).map(x => `<span class="tag sub">${esc(x)}</span>`).join('');
  // キャラの属性の列(共有ページ・詳細)。主属性のあとにサブタイプを並べる
  function traitTags(c) {
    const subs = subTags(c.v);
    return `<div class="tags">${c.traits.map(x => `<span class="tag strong">${esc(x)}</span>`).join('')}${subs
      ? `<span class="tags-sub"><span class="tags-sub-label">${esc(t('axis.tag.sub', 'サブ'))}</span>${subs}</span>` : ''}</div>`;
  }

  function typeBadge(mbti, big) {
    const t = L.TYPES[mbti];
    return `<span class="type-badge g-${t.group}${big ? ' big' : ''}"><b>${mbti}</b><span>${t.name}</span></span>`;
  }

  function charTile(c, extra = '') {
    return `<button type="button" class="tile" data-char="${c.id}">
      ${portrait(c)}
      <span class="tile-name">${esc(c.name)}</span>${extra}
    </button>`;
  }

  // ---------- 診断で選ばれた割合(docs/stats.json。tools/stats.mjs が GoatCounter から集計) ----------
  let STATS = null;
  const statsReady = fetch(`${ROOT}stats.json?t=${Math.floor(Date.now() / 3600000)}`)
    .then(r => (r.ok ? r.json() : null))
    .then(s => { STATS = s && s.total > 0 ? s : null; return STATS; })
    .catch(() => null);
  const pickRate = id => (STATS ? ((STATS.chars[id] || 0) / STATS.total) * 100 : null);
  const fmtPct = p => (p >= 10 ? p.toFixed(0) : p >= 1 ? p.toFixed(1) : p > 0 ? p.toFixed(2) : '0');
  const statsDate = () => (STATS ? STATS.updated.replace(/^\d{4}-(\d{2})-(\d{2})$/, (_, m, d) => `${+m}/${+d}`) : '');
  const pickBadge = id => { const p = pickRate(id); return p === null ? '' : `<span class="tile-pct" title="${esc(t('stats.badgeTitle', '診断結果に出た割合'))}">${fmtPct(p)}%</span>`; };
  const pickLine = id => { const p = pickRate(id); return p === null ? '' : `<p class="stat">${t('stats.line', '診断で選ばれた割合: <b>{pct}%</b> <small>({n}回 ／ 全{total}回、{date}時点)</small>', { pct: fmtPct(p), n: (STATS.chars[id] || 0).toLocaleString(), total: STATS.total.toLocaleString(), date: statsDate() })}</p>`; };
  // 図鑑を描いたあとに stats が届いたら、タイルに割合を足す
  function fillPickRates() {
    if (!STATS) return;
    app.querySelectorAll('.tile[data-char]').forEach(tile => {
      if (tile.querySelector('.tile-pct')) return;
      tile.insertAdjacentHTML('beforeend', pickBadge(tile.dataset.char));
    });
    const note = app.querySelector('#zukan-stats-note');
    if (note) note.textContent = ' ' + t('stats.note', '数字は診断結果に出た割合(全{total}回、{date}時点)。', { total: STATS.total.toLocaleString(), date: statsDate() });
  }

  // スペルカード風のタイプ名。グループ名(知略の者たち → 知略)を冠にして 知略「型破りの仕掛け人」
  function spellName(mbti) {
    const tp = L.TYPES[mbti];
    const suf = t('result.groupSuffixStrip', 'の者たち');
    const gName = L.GROUPS[tp.group].name;
    const g = suf && gName.endsWith(suf) ? gName.slice(0, -suf.length) : gName;
    return t('result.spell', '{group}「{typeName}」', { group: esc(g), typeName: esc(tp.name) });
  }
  // 一致度を10発の弾で。満タン=100%
  function matchBullets(sim, quick, spreadN = 1) {
    const full = Math.floor(sim / 10);
    const half = sim % 10 >= 5 ? 1 : 0;
    const dots = Array.from({ length: 10 }, (_, i) => `<i class="${i < full ? 'on' : (i === full && half ? 'half' : '')}"></i>`).join('');
    return `<p class="match" aria-label="${esc(t('result.match.aria', '一致度 {sim}%', { sim }))}"><span class="bullets" aria-hidden="true">${dots}</span><b>${sim}%</b><span>${t('result.match', '一致')}${quick ? t('result.match.maybe', '(たぶん)') : ""}</span>${spreadN > 1 ? `<small class="spread">${t('result.match.spread', '同率の{n}人から', { n: spreadN })}</small>` : ""}</p>`;
  }

  // 折りたたみ(見出しボタン + 開閉アニメーションする中身)
  function accordion(id, title, sub, body, cls = '', open = false) {
    return `
      <section class="acc ${cls}">
        <button type="button" class="acc-head${open ? ' is-open' : ''}" data-toggle="${id}" aria-expanded="${open}" aria-controls="${id}"><span class="acc-title">${esc(title)}<span class="acc-arrow" aria-hidden="true">▾</span></span><span class="acc-sub">${esc(sub)}</span></button>
        <div class="collapse${open ? ' open' : ''}" id="${id}"><div class="collapse-inner acc-body">${body}</div></div>
      </section>`;
  }
  function toggleCollapse(btn) {
    const box = document.getElementById(btn.dataset.toggle);
    if (!box) return;
    const open = !box.classList.contains('open');
    box.classList.toggle('open', open);
    btn.classList.toggle('is-open', open);
    btn.setAttribute('aria-expanded', String(open));
  }

  // ---------- 結果発表の演出 ----------
  // 暗い画面でスポットライトが回るなか、黒いかたまりがむにょむにょ動いて、だんだん結果のキャラの形に
  // 固まっていき、最後に照らし出される。SVG の feTurbulence + feDisplacementMap で絵をゆがめ、
  // ゆがみの強さを 16fps のコマ送りで弱めていく。
  const REVEAL_FPS = 16;
  function morphFrame(turb, disp, frame, p) {
    // p: 0(かたまり) → 1(本人の形)。種を毎コマ変えてむにょむにょさせる
    const ease = (1 - p) ** 1.6;
    disp.setAttribute('scale', String(Math.round(150 * ease + 8 * (1 - p))));
    turb.setAttribute('seed', String(frame));
    turb.setAttribute('baseFrequency', (0.006 + 0.016 * (1 - p)).toFixed(4) + ' ' + (0.010 + 0.018 * (1 - p)).toFixed(4));
  }
  function playReveal(c) {
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    const el = document.createElement('div');
    el.className = 'reveal';
    el.innerHTML = `
      <svg class="reveal-defs" width="0" height="0" aria-hidden="true">
        <filter id="munyo" x="-40%" y="-40%" width="180%" height="180%" color-interpolation-filters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.02 0.03" numOctaves="2" seed="1" result="n"/>
          <feDisplacementMap in="SourceGraphic" in2="n" scale="150" xChannelSelector="R" yChannelSelector="G"/>
        </filter>
      </svg>
      <div class="spot a"></div><div class="spot b"></div>
      <div class="reveal-stage">
        <img class="reveal-img morph" src="${ROOT}img/chars/${c.id}.webp" alt="" width="200" height="250">
        <p class="reveal-text">${t('reveal.title', 'あなたのキャラクターは<span class="dots"><i>.</i><i>.</i><i>.</i></span>？')}</p>
        <p class="reveal-name"></p>
      </div>
      <button type="button" class="reveal-skip">${esc(t('reveal.skip', 'スキップ'))}</button>`;
    document.body.appendChild(el);
    document.body.classList.add('no-scroll');
    const turb = el.querySelector('feTurbulence');
    const disp = el.querySelector('feDisplacementMap');
    const timers = [];
    let raf = 0, done = false;
    const finish = () => {
      if (done) return; done = true;
      timers.forEach(clearTimeout);
      clearInterval(raf);
      el.classList.add('out');
      document.body.classList.remove('no-scroll');
      setTimeout(() => el.remove(), 450);
    };
    // 0〜2.4秒: むにょむにょ → 本人の形へ(16fps)
    const MORPH_MS = 2400;
    const t0 = performance.now();
    let frame = 0;
    morphFrame(turb, disp, frame, 0);
    raf = setInterval(() => {
      frame += 1;
      const p = Math.min(1, (performance.now() - t0) / MORPH_MS);
      morphFrame(turb, disp, frame, p);
      if (p >= 1) { clearInterval(raf); el.classList.add('lock'); el.querySelector('.reveal-img').classList.remove('morph'); }
    }, 1000 / REVEAL_FPS);
    // 3.0秒: 照らし出す → 4.6秒: 閉じる
    timers.push(setTimeout(() => {
      el.classList.add('shine');
      el.querySelector('.reveal-name').textContent = c.name;
      el.querySelector('.reveal-text').textContent = t('reveal.titleDone', 'あなたのキャラクターは');
    }, 3000));
    timers.push(setTimeout(finish, 4600));
    el.querySelector('.reveal-skip').addEventListener('click', finish);
  }

  // キャラのカード(結果・共有ページ・詳細で共通)
  function charHead(c, mbti, extra = '', big = false) {
    return `
      <div class="result-head">
        <img class="card-img" src="${ROOT}img/chars/${c.id}.webp" alt="${esc(t('result.cardImg.alt', '{name}のイラスト', { name: c.name }))}" width="200" height="250">
        <div class="result-main">
          ${typeBadge(mbti, big)}
          ${extra}
        </div>
      </div>`;
  }

  // 東方我楽多叢誌「週刊東方キャラクター」へのボタン。記事がないキャラは連載の一覧へ
  const GARAKUTA_INDEX = 'https://touhougarakuta.com/index_interview/weekly_tohochara/';
  function garakutaLink(c) {
    const has = !!c.g;
    return `
      <a class="btn garakuta" href="${has ? c.g : GARAKUTA_INDEX}" target="_blank" rel="noopener">
        <span class="garakuta-eyebrow">${esc(t('result.garakuta.eyebrow', 'このキャラが登場する創作を見てみよう！'))}</span>
        <span class="garakuta-title">${has ? t('result.garakuta.titleChar', '東方我楽多叢誌「週刊東方キャラクター」の{name}のページへ', { name: esc(c.name) }) : t('result.garakuta.titleIndex', '東方我楽多叢誌「週刊東方キャラクター」の一覧へ')}</span>
      </a>`;
  }

  // ---------- 共有 ----------
  // ドパガキモードの結果は s/<id>-q.html(カード画像がスタンプ入り)を共有する
  const shareUrl = id => `${SITE}${LANG_DIR}s/${id}${isQuickShare() ? '-q' : ''}.html`;
  const HASHTAG = t('share.hashtag', '#東方キャラ性格診断');
  // 投稿本文。1行目(結果)と2行目(一致度・キャッチ)の間に URL を挟む
  function shareText(c, mbti, sim, quick) {
    const tp = L.TYPES[mbti];
    const head = t('share.text.head', '東方キャラ性格診断の結果は「{name}」でした。', { name: c.name });
    const quickNote = quick ? t('share.text.quickNote', '(ドパガキモード・{quickCount}問で無理やり判定)', { quickCount: L.QUICK_COUNT }) : '';
    const detail = t('share.text.detail', '一致度 {sim}%{quickNote} ― {catch}({mbti}・{typeName})', { sim, quickNote, catch: c.catch, mbti, typeName: tp.name });
    return { head, detail };
  }
  // X への投稿と「文章をコピー」の形: 結果 / URL / 空行 / 一致度 / ハッシュタグ
  const postText = (t, id) => `${t.head}
${shareUrl(id)}

${t.detail}
${HASHTAG}`;
  // 共有シート用(URL は別に渡すので本文に含めない)
  const shareSheetText = t => `${t.head}
${t.detail}
${HASHTAG}`;
  // 画像の種類。'' = シンプル(1200x630)、'-full' = 説明文つきの詳細版(1200x900)
  const shareKind = () => app.dataset.shareKind || '';
  const shareImageSrc = (id, kind) => `${ROOT}img/og/${LANG_DIR}${id}${kind}.jpg`;
  function sharePanel(c, text) {
    const x = `https://twitter.com/intent/tweet?text=${encodeURIComponent(postText(text, c.id))}`;
    // Bluesky は本文だけ渡す(URL は本文中のものがリンクになる)。LINE は URL スキームで本文を渡す(ハッシュタグは付けない)
    const bsky = `https://bsky.app/intent/compose?text=${encodeURIComponent(postText(text, c.id))}`;
    const line = `https://line.me/R/share?text=${encodeURIComponent(`${text.head}
${shareUrl(c.id)}

${text.detail}`)}`;
    const canFiles = !!(navigator.canShare && navigator.share);
    return `
      <button type="button" class="btn primary share-toggle" data-toggle="share-body" aria-expanded="false" aria-controls="share-body">${t('result.share.toggle', '結果をシェア <span class="dd-arrow" aria-hidden="true">▾</span>')}</button>
      <div class="collapse share" id="share-body">
        <div class="collapse-inner share-body">
          <div class="share-kind" role="radiogroup" aria-label="${esc(t('result.share.kind.aria', '画像の種類'))}">
            <button type="button" class="kind selected" data-kind="" aria-pressed="true">${esc(t('result.share.kind.simple', 'シンプル'))}</button>
            ${LANG === 'ja' ? `<button type="button" class="kind" data-kind="-full" aria-pressed="false">${esc(t('result.share.kind.full', '詳細(説明文つき)'))}</button>` : ''}
            <button type="button" class="kind" data-kind="-story" aria-pressed="false">${esc(t('result.share.kind.story', 'ストーリーズ(縦長)'))}</button>
          </div>
          <div class="share-row">
            <a class="btn primary" data-sns="x" href="${x}" target="_blank" rel="noopener">${esc(t('result.share.x', 'Xに投稿'))}</a>
            <a class="btn bsky" data-sns="bluesky" href="${bsky}" target="_blank" rel="noopener">${esc(t('result.share.bluesky', 'Blueskyに投稿'))}</a>
            ${LANG === 'ja' ? `<a class="btn line" data-sns="line" href="${line}" target="_blank" rel="noopener">${esc(t('result.share.line', 'LINEで送る'))}</a>` : ''}
            <button type="button" class="btn insta" data-act="share-instagram"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>${esc(t('result.share.instagram', 'Instagramに投稿'))}</button>
            ${canFiles ? `<button type="button" class="btn" data-act="share-image">${esc(t('result.share.image', '画像を共有'))}</button>` : ''}
            <a class="btn" id="share-dl" href="${shareImageSrc(c.id, '')}" download="toho-${c.id}.jpg">${esc(t('result.share.saveImage', '画像を保存'))}</a>
            <button type="button" class="btn" data-act="copy-link">${esc(t('result.share.copyLink', 'リンクをコピー'))}</button>
            <button type="button" class="btn ghost" data-act="copy">${esc(t('result.share.copyText', '文章をコピー'))}</button>
          </div>
          <img class="share-preview" id="share-preview" src="${shareImageSrc(c.id, '')}" alt="${esc(t('result.share.preview.alt', '共有用の画像'))}" loading="lazy">
          <p class="note">${t('result.share.note', 'リンクを貼ると、X・Discord・LINE などではシンプル版の画像つきカードが表示されます。詳細版は「画像を共有」か「画像を保存」で投稿に添えてください。')}${t('result.share.noteInsta', '「Instagramに投稿」は画像を Instagram に渡して、投稿文(キャッチ・ハッシュタグ・URL)をコピーします。Instagram 側で貼り付けてください。')}${t('result.share.noteStory', '縦長版はストーリーズ向けです。')}${isQuickShare() ? t('result.share.noteQuick', 'ドパガキモードの結果なので、リンクのカードも共有・保存する画像も「ドパガキモード判定」のスタンプ入りになります。') : ''}</p>
        </div>
      </div>`;
  }
  // ドパガキモードの結果は、共有画像に「ドパガキモード判定」のスタンプを押す(ブラウザ上で合成)
  const isQuickShare = () => app.dataset.shareQuick === '1';
  const stampCache = new Map(); // `${id}${kind}` → { blob, url }
  // スタンプの文字のフォント(言語ごとに読める書体へ)
  const STAMP_FONT = LANG === 'ko' ? '"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif'
    : LANG === 'zh-Hans' ? '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif'
    : LANG === 'zh-Hant' ? '"PingFang TC", "Microsoft JhengHei", "Noto Sans TC", sans-serif'
    : '"Zen Maru Gothic", "Yu Gothic UI", "Meiryo", sans-serif';
  function drawStamp(ctx, W, kind) {
    // 右カラムの下の空き(タグの下、URL の上)に、右端を軸に少し傾けて置く。縦長版は見出しの右の空き
    const lines = [[t('stamp.title', 'ドパガキモード判定'), 30], [t('stamp.sub', '{quickCount}問で無理やり決めた。絶対間違ってるぞ！！', { quickCount: L.QUICK_COUNT }), 17]];
    const pad = 14, gap = 6;
    const boxW = 420, boxH = pad * 2 + lines[0][1] + gap + lines[1][1];
    ctx.save();
    if (kind === '-story') ctx.translate(W - 80, 268); else ctx.translate(W - 56, 476);
    ctx.rotate(-4 * Math.PI / 180);
    ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#c1121f';
    ctx.beginPath(); ctx.roundRect(-boxW, 0, boxW, boxH, 14); ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 3; ctx.setLineDash([10, 7]);
    ctx.beginPath(); ctx.roundRect(-boxW + 7, 7, boxW - 14, boxH - 14, 9); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    let y = pad;
    for (const [t, size] of lines) {
      ctx.font = `700 ${size}px ${STAMP_FONT}`;
      ctx.fillText(t, -boxW / 2, y);
      y += size + gap;
    }
    ctx.restore();
  }
  async function stampedImage(id, kind) {
    const key = `${id}${kind}`;
    if (stampCache.has(key)) return stampCache.get(key);
    const img = new Image();
    img.src = shareImageSrc(id, kind);
    await img.decode();
    try { await document.fonts.load('700 30px "Zen Maru Gothic"'); } catch (e) { /* フォントが来なくても描く */ }
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    drawStamp(ctx, canvas.width, kind);
    const blob = await new Promise((ok, ng) => canvas.toBlob(b => (b ? ok(b) : ng(new Error('toBlob'))), 'image/jpeg', 0.9));
    const entry = { blob, url: URL.createObjectURL(blob) };
    stampCache.set(key, entry);
    return entry;
  }
  // 共有・保存に使う画像。ドパガキならスタンプ入り(合成できない環境では素の画像)
  async function shareBlobAndUrl(id, kind) {
    if (isQuickShare()) {
      try { return await stampedImage(id, kind); } catch (e) { /* file:// などで合成できないときは素の画像 */ }
    }
    const blob = await (await fetch(shareImageSrc(id, kind))).blob();
    return { blob, url: shareImageSrc(id, kind) };
  }
  const shareFileName = (id, kind) => `toho-${id}${kind}${isQuickShare() ? '-dopa' : ''}.jpg`;
  async function refreshShareImage() {
    const id = app.dataset.shareId;
    const kind = shareKind();
    const img = document.getElementById('share-preview');
    const dl = document.getElementById('share-dl');
    if (img) { img.src = shareImageSrc(id, kind); img.classList.toggle('story', kind === '-story'); }
    if (dl) { dl.href = shareImageSrc(id, kind); dl.download = shareFileName(id, kind); }
    if (!isQuickShare()) return;
    try {
      const { url } = await stampedImage(id, kind);
      // 合成中に別のキャラ・種類へ切り替わっていたら捨てる
      if (app.dataset.shareId !== id || shareKind() !== kind) return;
      if (img) img.src = url;
      if (dl) dl.href = url;
    } catch (e) { /* 素の画像のまま */ }
  }
  function setShareKind(kind) {
    app.dataset.shareKind = kind;
    app.querySelectorAll('.share-kind .kind').forEach(b => { const on = b.dataset.kind === kind; b.classList.toggle('selected', on); b.setAttribute('aria-pressed', String(on)); });
    refreshShareImage();
  }
  async function shareImage() {
    const id = app.dataset.shareId;
    const kind = shareKind();
    const text = JSON.parse(app.dataset.copy || '{"head":"","detail":""}');
    try {
      const { blob } = await shareBlobAndUrl(id, kind);
      const file = new File([blob], shareFileName(id, kind), { type: 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text: shareSheetText(text), url: shareUrl(id) });
        return;
      }
      await navigator.share({ text: shareSheetText(text), url: shareUrl(id) });
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      toast(t('toast.shareFailed', 'この環境では共有できないので、画像を保存してください'));
    }
  }
  // Instagram は投稿画面に文章を渡せない(Web からの投稿用 URL がない)ので、
  // 画像を共有シートで渡し、投稿文はクリップボードに入れておく。共有シートがない PC では画像を保存して案内する
  async function shareInstagram() {
    const id = app.dataset.shareId;
    const kind = shareKind();
    const text = JSON.parse(app.dataset.copy || '{"head":"","detail":""}');
    // クリック直後(ユーザー操作の有効なうち)にコピーを始める
    const copied = copyText(postText(text, id));
    try {
      const { blob, url } = await shareBlobAndUrl(id, kind);
      const file = new File([blob], shareFileName(id, kind), { type: 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text: shareSheetText(text) });
        toast((await copied) ? t('toast.instaCopied', '投稿文をコピーしました。Instagram で貼り付けてください') : t('toast.copyFailed', 'コピーできませんでした'));
        return;
      }
      const a = document.createElement('a');
      a.href = url; a.download = shareFileName(id, kind);
      document.body.appendChild(a); a.click(); a.remove();
      toast((await copied) ? t('toast.instaSaved', '画像を保存しました。Instagram アプリから投稿して、コピーした文章を貼り付けてください') : t('toast.instaSavedOnly', '画像を保存しました。Instagram アプリから投稿してください'));
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      toast(t('toast.shareFailed', 'この環境では共有できないので、画像を保存してください'));
    }
  }
  // クリップボードへ入れる(成否を返す)。Clipboard API が使えない・拒否される環境では、見えないテキスト欄を選択してコピーする
  function copyText(text) {
    const legacy = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
        document.body.appendChild(ta); ta.select();
        const ok = document.execCommand('copy'); ta.remove();
        return ok;
      } catch (e) { return false; }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(() => true, () => legacy());
    return Promise.resolve(legacy());
  }
  function copy(text, okMsg) {
    copyText(text).then(ok => toast(ok ? okMsg : t('toast.copyFailed', 'コピーできませんでした')));
  }

  // ---------- 更新履歴 ----------
  // トップに出す最新のお知らせと、押すと開く更新履歴(新しい順)。版を上げたらここに足す
  const UPDATE_NOTE = '12/2 更新(v1.3.3): 稗田阿求と秘封倶楽部(蓮子・メリー)の「主な登場原作」に音楽CDを足し、リンク先を Spotify にしました。';
  const UPDATES = [
    { date: '12/2', ver: 'v1.3.3', items: [
      '宇佐見蓮子とマエリベリー・ハーンの「主な登場原作」に、秘封倶楽部の音楽CDシリーズを全部(未知の花 魅知の旅・鳥船遺跡・伊弉諾物質・燕石博物誌・旧約酒場・虹色のセプテントリオン・七夕坂夢幻能・霊長新益京)足しました。',
      '稗田阿求の「主な登場原作」に「幺樂団の歴史」1〜5 を足しました。',
      '音楽CDのリンク先を Spotify(上海アリス幻樂団の公式配信)にしました。まだ配信のない霊長新益京はアキバホビー公式通販です。',
    ] },
    { date: '11/29', ver: 'v1.3.2', items: [
      '結果のシェアに「Instagramに投稿」を追加しました。画像を Instagram に渡して、投稿文をコピーします(Instagram 側で貼り付けてください)。PC では画像を保存します。',
      '共有画像に、ストーリーズ向けの縦長版(説明文つき・1080×1920)を追加しました。',
    ] },
    { date: '11/29', ver: 'v1.3.1', items: [
      '各言語版の「解説を読む」を Touhou Wiki(英語)・나무위키(韓国語)・THBWiki(中国語)にしました。',
      '各言語版の「主な登場原作」のリンク先を、その言語で手に入るものにしました(海外発送のあるアキバホビー公式通販、各国の正規版の書籍。ないものは各言語の Wiki の作品ページ)。',
    ] },
    { date: '11/29', ver: 'v1.3.0', items: [
      '英語・韓国語・簡体字・繁体字版を公開しました。ページ右上で切り替えられます。',
      '翻訳は機械翻訳を元にしています。おかしな所があればごめんなさい。',
    ] },
    { date: '11/29', ver: 'v1.2.0', items: [
      '判定を見直し、一部個性の強いキャラがほぼ出なくなっていたのを修正しました。',
      '一部キャラの「主な登場原作」を見直しました。',
      '判定調整の結果、前に出た結果と変わることがあります。',
    ] },
    { date: '11/28', ver: 'v1.1.3', items: [
      '判定を調整しました。「ややそう思う」中心の回答でも同じタイプの中で一部のキャラに偏りにくくし、一致度がいちばん高いキャラが出るようにしています。',
    ] },
    { date: '11/27', ver: '', items: [
      '結果を Bluesky・LINE でも送れるようにしました。',
      'ドパガキモードの結果は、スタンプ入りの画像つきで共有できるようにしました。',
      '図鑑に「診断で選ばれた割合」を出しました。',
      '一部キャラのキャッチコピーを見直しました。',
    ] },
  ];
  function openUpdates() {
    dialog.className = 'detail updates';
    dialog.innerHTML = `
      <button type="button" class="close" data-act="close" aria-label="閉じる">×</button>
      <h2>更新履歴</h2>
      ${UPDATES.map(u => `
        <section class="update-entry">
          <h3>${esc(u.date)}${u.ver ? ` <span class="ver">${esc(u.ver)}</span>` : ''}</h3>
          <ul>${u.items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
        </section>`).join('')}`;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }

  // ---------- トップ ----------
  function viewHome() {
    const saved = load('full');
    const hasResult = saved && isComplete(saved.a);
    const inProgress = saved && !hasResult && saved.a.some(v => typeof v === 'number');
    const quickSaved = load('quick');
    const hasQuick = quickSaved && isComplete(quickSaved.a);
    const picks = CHARS.slice().sort(() => Math.random() - 0.5).slice(0, 18);
    app.innerHTML = `
      <section class="hero">
        <h1>${t('home.heading', 'あなたは幻想郷の<br>誰に似てる？')}</h1>
        <p class="lede">${t('home.lede', '{count}の質問に答えると、あなたの性格を16タイプ×4つのサブ軸に絞り込んで診断。<br><strong>{chars}人</strong>の東方キャラクターの中から一番近いのは誰かを導き出します。', { count: L.QUESTIONS.length, chars: CHARS.length })}</p>
        <div class="cta">
          <button type="button" class="btn primary" data-act="start">${inProgress ? esc(t('home.startOver', '最初からはじめる')) : esc(t('home.start', '診断をはじめる'))}</button>
          ${inProgress ? `<button type="button" class="btn" data-act="resume">${esc(t('home.resume', '続きから'))}</button>` : ''}
          ${hasResult ? `<a class="btn" href="#/result">${esc(t('home.lastResult', '前回の結果を見る'))}</a>` : ''}
          <a class="btn ghost" href="#/zukan">${esc(t('home.zukan', 'キャラ図鑑を見る'))}</a>
        </div>
        <p class="hint">${t('home.hint', '所要時間は5分ほど。深く考えず、直感で答えるのがおすすめです。')}</p>
        <div class="dopa">
          <div class="dopa-text">
            <b>${esc(t('home.quick.title', 'ドパガキモード'))}</b>
            <span>${t('home.quick.desc', '{count}問は多い!? それならたったの{quickCount}問で無理やり決めちゃうぞ! 足りない分はサイコロで決めます。<strong>結果は絶対間違ってるぞ！！</strong>', { count: L.QUESTIONS.length, quickCount: L.QUICK_COUNT })}</span>
          </div>
          <div class="cta">
            <button type="button" class="btn dopa-btn" data-act="start-quick">${esc(t('home.quick.start', '{quickCount}問で決める', { quickCount: L.QUICK_COUNT }))}</button>
            ${hasQuick ? `<a class="btn ghost" href="#/result-quick">${esc(t('home.quick.last', '前回のドパガキ結果'))}</a>` : ''}
          </div>
        </div>
      </section>
      <div class="wall">${picks.map(c => `<button type="button" class="wall-item" data-char="${c.id}" aria-label="${esc(c.name)}">${portrait(c)}</button>`).join('')}</div>
      <section class="how">
        <h2>${esc(t('home.how.heading', '診断のしくみ'))}</h2>
        <ol class="steps">
          <li>${t('home.how.main', '<b>基本の4軸</b>外向/内向・直観/感覚・思考/感情・計画/気まま の向きで、16タイプのどれかに決まります。')}</li>
          <li>${t('home.how.sub', '<b>サブの4軸</b>泰然/繊細・策士/素直・好戦/温和・老成/無邪気 で、同じタイプの中をさらに細かく見ます。')}</li>
          <li>${t('home.how.best', '<b>いちばん近い一人</b>そのタイプに属するキャラのうち、8軸の位置があなたに最も近い一人が結果になります。')}</li>
        </ol>
      </section>
      ${LANG === 'ja' ? `<section class="updates-home"><button type="button" class="note update" data-act="updates" aria-haspopup="dialog">${esc(UPDATE_NOTE)}<span class="update-more">更新履歴 ›</span></button></section>` : ''}`;
  }

  // ---------- 設問 ----------
  function startQuiz(fresh, m = 'full') {
    mode = m;
    if (fresh) { answers = new Array(M().count).fill(null); seed = newSeed(); qIndex = 0; save(); }
    else {
      const saved = load();
      if (saved) { answers = saved.a; seed = saved.seed; }
      const next = answers.findIndex(v => typeof v !== 'number');
      qIndex = next === -1 ? 0 : next;
    }
    if (location.hash !== M().quiz) location.hash = M().quiz; else viewQuiz();
  }

  function viewQuiz() {
    const qs = qsOf();
    const total = qs.length;
    if (answers.length !== total) { answers = new Array(total).fill(null); qIndex = 0; }
    const q = qs[qIndex];
    const done = answers.filter(v => typeof v === 'number').length;
    const quick = mode === 'quick';
    app.innerHTML = `
      <section class="quiz">
        ${quick ? `<p class="dopa-banner">${t('quiz.dopaBanner', '<b>ドパガキモード</b>ランダムな{quickCount}問で無理やり決めます。絶対間違ってるぞ！！', { quickCount: L.QUICK_COUNT })}</p>` : ''}
        <div class="progress">
          <span class="progress-num">${t('quiz.progress', 'Q <b>{n}</b> / {total}', { n: qIndex + 1, total })}</span>
          <span class="progress-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}" aria-label="${esc(t('quiz.progress.aria', '回答済み'))}"><span style="width:${(done / total * 100).toFixed(1)}%"></span></span>
        </div>
        <h1 class="question" id="q-text" lang="${LANG}">${ruby(q.text)}</h1>
        <div class="choices" role="radiogroup" aria-labelledby="q-text">
          ${L.CHOICES.map((c, i) => `
            <button type="button" class="choice${answers[qIndex] === c.value ? ' selected' : ''}" role="radio" aria-checked="${answers[qIndex] === c.value}" data-value="${c.value}">
              <span class="choice-key" aria-hidden="true">${i + 1}</span>${c.label}
            </button>`).join('')}
        </div>
        <div class="quiz-nav">
          <button type="button" class="btn ghost" data-act="prev" ${qIndex === 0 ? 'disabled' : ''}>${esc(t('quiz.back', '← 前の質問'))}</button>
          ${typeof answers[qIndex] === 'number' && qIndex < total - 1 ? `<button type="button" class="btn ghost" data-act="next">${esc(t('quiz.next', '次へ →'))}</button>` : ''}
          ${isComplete(answers) ? `<a class="btn primary" href="${M().result}">${esc(t('quiz.seeResult', '結果を見る'))}</a>` : ''}
        </div>
      </section>`;
  }

  function answer(value) {
    answers[qIndex] = value;
    save();
    const total = M().count;
    if (qIndex < total - 1) { qIndex += 1; viewQuiz(); }
    else if (isComplete(answers)) { pendingReveal = true; location.hash = M().result; }
    else { qIndex = answers.findIndex(v => typeof v !== 'number'); viewQuiz(); }
  }

  // ---------- 結果 ----------
  function viewResult(m) {
    mode = m;
    const saved = load();
    if (!saved || !isComplete(saved.a)) { location.hash = '#/'; return; }
    answers = saved.a; seed = saved.seed;
    const quick = mode === 'quick';
    let user, dice = [];
    if (quick) { const qs = L.quickScore(answers, seed); user = qs.vec; dice = qs.dice; }
    else user = L.score(answers);
    const r = L.spread(L.match(user, CHARS), user);
    const c = r.best;
    const tp = L.TYPES[r.type];
    const sim = L.similarity(r.d);
    const mates = r.sameType.slice(0, 4);
    const near = r.others.slice(0, 4);
    const good = L.compat(user, CHARS, c.id).slice(0, 4);
    const text = shareText(c, r.type, sim, quick);
    app.dataset.shareQuick = quick ? '1' : '';
    track(`result-char/${c.id}`, `結果: ${c.name}`, true);
    track(`result-type/${r.type}`, `結果タイプ: ${r.type}`, true);
    track(`mode/${quick ? 'quick' : 'full'}`, quick ? 'ドパガキモード' : '36問', true);
    const diceLabels = dice.map(i => `${L.AXES[i].negLabel}/${L.AXES[i].posLabel}`);
    app.innerHTML = `
      ${quick ? `<p class="dopa-banner">${t('result.banner.quick', '<b>ドパガキモード判定</b>ランダムな{quickCount}問で無理やり決めました。絶対間違ってるぞ！！{diceNote}', { quickCount: L.QUICK_COUNT, diceNote: diceLabels.length ? t('result.banner.dice', '<small>サイコロで決めた軸: {axes}</small>', { axes: diceLabels.join(t('result.listSep', '、')) }) : '' })}</p>` : ''}
      <section class="result spell-card g-${tp.group}" data-type="${r.type}">
        <p class="spell">${spellName(r.type)}<small>${r.type}</small></p>
        <div class="result-head">
          <img class="card-img" src="${ROOT}img/chars/${c.id}.webp" alt="${esc(t('result.cardImg.alt', '{name}のイラスト', { name: c.name }))}" width="200" height="250">
          <div class="result-main">
            <p class="result-pre">${esc(t('result.pre', 'あなたにいちばん近いのは'))}</p>
            <h1>${nameRuby(c)}</h1>
            <p class="catch">${esc(c.catch)}</p>
            ${matchBullets(sim, quick, r.spread)}
          </div>
        </div>
        <div class="tags">${c.traits.map(x => `<span class="tag strong">${esc(x)}</span>`).join('')}</div>
        <p class="desc">${esc(c.desc)}</p>
        <div class="hero-actions">
          ${sharePanel(c, text)}
        </div>
        ${accordion('acc-more', t('result.more.heading', 'このキャラをもっと知る'), t('result.more.sub', '登場原作・タイプの説明・百科事典・週刊東方キャラクター'), `
          ${worksLine(c)}
          <p class="type-blurb">${t('result.more.typeBlurb', '<b>{mbti}「{typeName}」</b> {blurb}', { mbti: r.type, typeName: esc(tp.name), blurb: esc(tp.blurb) })}</p>
          <p class="more"><a href="${c.url}" target="_blank" rel="noopener">${t('result.more.pixiv', 'ピクシブ百科事典で「{name}」を読む', { name: esc(c.name) })}</a></p>
          ${garakutaLink(c)}`, '', true)}
      </section>

      <section class="panel plain">
        <h2>${esc(t('result.axes.heading', 'あなたの8軸'))}</h2>
        <p class="legend"><span class="axis-dot user inline"></span>${esc(t('result.axes.legendUser', 'あなた'))} <span class="axis-dot chara inline"></span>${esc(c.name)}${dice.length ? ` <span class="axis-dot user dice inline">${DICE_SVG}</span>${esc(t('result.axes.legendDice', 'サイコロで決めた軸'))}` : ''}</p>
        <div class="axes">${axisRows(user, c.v, dice)}</div>
        <p class="subtype">${esc(t('result.axes.subtype', 'あなたのサブタイプ'))} ${subTags(user) || `<span class="tag sub">${esc(t('result.axes.neutral', '中庸'))}</span>`}</p>
        ${quick ? `<p class="note">${t('result.axes.noteQuick', 'ドパガキモードでは、{quickCount}問を毎回ランダムに選び、答えていない軸と「どちらでもない」と答えた軸をサイコロで決めています。', { quickCount: L.QUICK_COUNT })}</p>` : ''}
      </section>

      <section class="panel plain compat">
        <h2>${esc(t('result.compat.heading', 'あなたと相性のいいキャラ'))}</h2>
        <div class="pair">
          <button type="button" class="pair-side" data-char="${c.id}">
            ${portrait(c)}
            <span class="pair-name">${esc(c.name)}</span>
            <span class="pair-role">${esc(t('result.compat.you', 'あなた'))}</span>
          </button>
          <div class="pair-link" aria-label="${esc(t('result.compat.score', '相性 {sim}%', { sim: L.similarity(good[0].d) }))}">
            <svg viewBox="0 0 200 80" preserveAspectRatio="none" aria-hidden="true"><path class="thread" d="M0,42 C30,10 50,72 80,44 S120,10 140,40 S175,70 200,38"/></svg>
            <span class="pair-heart" aria-hidden="true">♥</span>
            <span class="pair-score">${esc(t('result.compat.score', '相性 {sim}%', { sim: L.similarity(good[0].d) }))}</span>
          </div>
          <button type="button" class="pair-side" data-char="${good[0].c.id}">
            ${portrait(good[0].c)}
            <span class="pair-name">${esc(good[0].c.name)}</span>
            <span class="pair-role">${t('result.compat.pairRole', '{mbti}・{typeName}', { mbti: good[0].c.mbti, typeName: esc(L.TYPES[good[0].c.mbti].name) })}</span>
          </button>
        </div>
        <p class="note">${t('result.compat.note', '直観/感覚だけが同じで、外向/内向・思考/感情・計画/気ままとサブ4軸が反対のキャラほど相性が高くなります。似ている相手ではなく、足りないところを補い合う相手です。')}</p>
        <p class="sub-head">${esc(t('result.compat.more', 'ほかに相性のいいキャラ'))}</p>
        <div class="tiles small">${good.slice(1).map(mm => charTile(mm.c, `<span class="tile-sim">${t('result.compat.tileSim', '{mbti}・相性{sim}%', { mbti: mm.c.mbti, sim: L.similarity(mm.d) })}</span>`)).join('')}</div>
      </section>

      ${accordion('acc-near', t('result.near.heading', 'ほかの近いキャラ'), t('result.near.sub', '同じタイプ({mbti})の仲間・タイプ違いで近い人', { mbti: r.type }), `
          ${mates.length ? `
          <h3>${esc(t('result.sameType', '同じタイプ({mbti})の仲間', { mbti: r.type }))}</h3>
          <div class="tiles small">${mates.map(mm => charTile(mm.c, `<span class="tile-sim">${t('result.tileSim', '{sim}%', { sim: L.similarity(mm.d) })}</span>`)).join('')}</div>` : ''}
          <h3>${esc(t('result.near.other', 'タイプは違うけれど近いキャラ'))}</h3>
          <div class="tiles small">${near.map(mm => charTile(mm.c, `<span class="tile-sim">${t('result.tileSimType', '{mbti}・{sim}%', { mbti: mm.c.mbti, sim: L.similarity(mm.d) })}</span>`)).join('')}</div>`, 'plain-acc')}

      <div class="cta center">
        ${quick ? `<button type="button" class="btn primary" data-act="start">${esc(t('result.doFull', 'ちゃんと診断する(36問)'))}</button><button type="button" class="btn" data-act="start-quick">${esc(t('result.againQuick', 'もう一回(質問も変わる)'))}</button>` : `<button type="button" class="btn" data-act="start">${esc(t('result.again', 'もう一度診断する'))}</button><button type="button" class="btn" data-act="start-quick">${esc(t('result.playQuick', 'ドパガキモードで遊ぶ'))}</button>`}
        <a class="btn ghost" href="#/zukan">${esc(t('home.zukan', 'キャラ図鑑を見る'))}</a>
      </div>`;
    app.dataset.copy = JSON.stringify(text);
    app.dataset.shareId = c.id;
    app.dataset.shareKind = '';
    refreshShareImage();
    if (pendingReveal) { pendingReveal = false; playReveal(c); }
  }

  // ---------- 共有されたキャラのページ(#/c/<id>) ----------
  function viewShared(id) {
    const c = BY_ID.get(id);
    if (!c) { location.hash = '#/'; return; }
    const tp = L.TYPES[c.mbti];
    const mates = CHARS.filter(x => x.mbti === c.mbti && x.id !== c.id).slice(0, 8);
    app.innerHTML = `
      <section class="result g-${tp.group}">
        <p class="eyebrow">${esc(t('shared.eyebrow', 'シェアされた診断結果'))}</p>
        ${charHead(c, c.mbti, `
            <p class="result-pre">${esc(t('shared.pre', '診断した人にいちばん近いのは'))}</p>
            <h1>${nameRuby(c)}</h1>
            <p class="catch">${esc(c.catch)}</p>`, true)}
        ${traitTags(c)}
        ${worksLine(c)}
        <p class="desc">${esc(c.desc)}</p>
        <p class="type-blurb">${t('result.more.typeBlurb', '<b>{mbti}「{typeName}」</b> {blurb}', { mbti: c.mbti, typeName: esc(tp.name), blurb: esc(tp.blurb) })}</p>
        <div class="axes">${axisRows(null, c.v)}</div>
        <p class="more"><a href="${c.url}" target="_blank" rel="noopener">${t('result.more.pixiv', 'ピクシブ百科事典で「{name}」を読む', { name: esc(c.name) })}</a></p>
        ${garakutaLink(c)}
      </section>
      ${mates.length ? `
      <section class="panel">
        <h2>${esc(t('result.sameType', '同じタイプ({mbti})の仲間', { mbti: c.mbti }))}</h2>
        <div class="tiles">${mates.map(x => charTile(x)).join('')}</div>
      </section>` : ''}
      <div class="cta center">
        <button type="button" class="btn primary" data-act="start" data-from="shared-bottom">${esc(t('shared.cta.full', '自分も診断してみる(36問)'))}</button>
        <button type="button" class="btn" data-act="start-quick" data-from="shared-bottom">${esc(t('shared.cta.quick', 'ドパガキモード({quickCount}問)', { quickCount: L.QUICK_COUNT }))}</button>
        <a class="btn ghost" href="#/zukan">${esc(t('home.zukan', 'キャラ図鑑を見る'))}</a>
      </div>`;
  }

  // ---------- 図鑑 ----------
  function viewZukan() {
    const groups = ['NT', 'NF', 'SJ', 'SP'];
    app.innerHTML = `
      <section class="zukan-head">
        <p class="eyebrow">${esc(t('zukan.eyebrow', 'キャラ図鑑'))}</p>
        <h1>${esc(t('zukan.heading', '16タイプと{chars}人', { chars: CHARS.length }))}</h1>
        <p class="lede">${t('zukan.lede', 'キャラをタップすると性格の紹介と8軸の位置が見られます。')}<span id="zukan-stats-note"></span></p>
        <label class="search"><span class="sr">${esc(t('zukan.search.label', '名前で探す'))}</span><input type="search" id="zukan-q" placeholder="${esc(t('zukan.search.placeholder', '名前で探す(例: 霊夢)'))}" autocomplete="off"></label>
      </section>
      ${groups.map(g => `
        <section class="zgroup g-${g}">
          <h2 class="zgroup-title">${L.GROUPS[g].name}<small>${L.GROUPS[g].note}</small></h2>
          ${L.TYPE_ORDER.filter(ty => L.TYPES[ty].group === g).map(ty => {
            const list = CHARS.filter(c => c.mbti === ty);
            return `
            <div class="ztype" data-type="${ty}">
              <div class="ztype-head">${typeBadge(ty)}<span class="count">${esc(t('zukan.count', '{n}人', { n: list.length }))}</span></div>
              <p class="ztype-blurb">${L.TYPES[ty].blurb}</p>
              <div class="tiles">${list.map(c => charTile(c)).join('') || `<p class="note">${esc(t('zukan.emptyType', 'このタイプのキャラはいません。'))}</p>`}</div>
            </div>`;
          }).join('')}
        </section>`).join('')}
      <p class="note center" id="zukan-empty" hidden>${esc(t('zukan.noResult', '見つかりませんでした。'))}</p>`;
    const input = document.getElementById('zukan-q');
    input.addEventListener('input', () => {
      const q = input.value.trim();
      let any = false;
      app.querySelectorAll('.ztype').forEach(sec => {
        let shown = 0;
        sec.querySelectorAll('.tile').forEach(tile => {
          const hit = !q || BY_ID.get(tile.dataset.char).name.toLowerCase().includes(q.toLowerCase());
          tile.hidden = !hit;
          if (hit) shown += 1;
        });
        sec.hidden = q !== '' && shown === 0;
        if (shown) any = true;
      });
      app.querySelectorAll('.zgroup').forEach(g => { g.hidden = !g.querySelector('.ztype:not([hidden])'); });
      document.getElementById('zukan-empty').hidden = any;
    });
    statsReady.then(fillPickRates);
  }

  // ---------- 詳細ダイアログ ----------
  function openDetail(id) {
    const c = BY_ID.get(id);
    if (!c) return;
    const tp = L.TYPES[c.mbti];
    dialog.className = `detail g-${tp.group}`;
    dialog.innerHTML = `
      <button type="button" class="close" data-act="close" aria-label="${esc(t('detail.close', '閉じる'))}">×</button>
      ${charHead(c, c.mbti, `
          <h2>${nameRuby(c)}</h2>
          <p class="catch">${esc(c.catch)}</p>`)}
      ${traitTags(c)}
      ${worksLine(c)}
      <p class="desc">${esc(c.desc)}</p>
      ${pickLine(c.id)}
      <div class="axes">${axisRows(null, c.v)}</div>
      <p class="more"><a href="${c.url}" target="_blank" rel="noopener">${esc(t('result.more.pixivShort', 'ピクシブ百科事典で読む'))}</a>${esc(t('detail.linkSep', ' ／ '))}<a href="#/c/${c.id}">${esc(t('detail.page', 'このキャラのページ'))}</a></p>
      ${garakutaLink(c)}`;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }

  // ---------- ルーティングとイベント ----------
  function route() {
    const h = location.hash || '#/';
    if (dialog.open) dialog.close();
    track(pageOf(h));
    if (h === '#/quiz' || h === '#/quiz-quick') {
      const m = h === '#/quiz' ? 'full' : 'quick';
      if (mode !== m) { mode = m; const saved = load(); answers = saved ? saved.a : new Array(M().count).fill(null); seed = saved ? saved.seed : newSeed(); const next = answers.findIndex(v => typeof v !== 'number'); qIndex = next === -1 ? 0 : next; }
      viewQuiz();
    }
    else if (h === '#/result') viewResult('full');
    else if (h === '#/result-quick') viewResult('quick');
    else if (h === '#/zukan') viewZukan();
    else if (h.startsWith('#/c/')) viewShared(decodeURIComponent(h.slice(4)));
    else viewHome();
    window.scrollTo(0, 0);
  }

  // 言語の切り替え(右上のセレクト)。ハッシュを引き継ぐ
  document.addEventListener('change', e => {
    const sel = e.target.closest('.lang-select');
    if (sel) location.href = sel.value + location.hash;
  });
  document.addEventListener('click', e => {
    const choice = e.target.closest('.choice');
    if (choice) { answer(Number(choice.dataset.value)); return; }
    const tile = e.target.closest('[data-char]');
    if (tile) { openDetail(tile.dataset.char); return; }
    const kind = e.target.closest('.share-kind .kind');
    if (kind) { setShareKind(kind.dataset.kind); return; }
    const ext = e.target.closest('a.btn.garakuta, a.work.link, a.btn[download], .share-body a[data-sns]');
    if (ext) {
      if (ext.matches('.btn.garakuta')) track(`garakuta/${app.dataset.shareId || ext.href.split('/').filter(Boolean).pop()}`, '週刊東方キャラクターへ', true);
      else if (ext.matches('.work.link')) track(`work/${ext.textContent.trim()}`, '登場作品のリンク', true);
      else if (ext.matches('[download]')) track('share/save', '画像を保存', true);
      else track(`share/${ext.dataset.sns}`, ext.textContent.trim(), true);
    }
    const tog = e.target.closest('[data-toggle]');
    if (tog) { toggleCollapse(tog); if (tog.dataset.toggle === 'share-body' && tog.classList.contains('is-open')) track('share/open', 'シェアを開く', true); return; }
    const act = e.target.closest('[data-act]');
    if (!act) { if (e.target === dialog) dialog.close(); return; }
    // 診断を始めた場所(計測用): ボタンの data-from、なければ今の画面から
    const startFrom = el => el.dataset.from || (location.hash.startsWith('#/result') ? 'result' : location.hash.startsWith('#/c/') ? 'shared' : location.hash.startsWith('#/zukan') ? 'zukan' : 'home');
    switch (act.dataset.act) {
      case 'start': track('start/full', '36問をはじめる', true); track(`start-from/${startFrom(act)}`, '診断を始めた場所', true); startQuiz(true, 'full'); break;
      case 'start-quick': track('start/quick', 'ドパガキモードをはじめる', true); track(`start-from/${startFrom(act)}`, '診断を始めた場所', true); startQuiz(true, 'quick'); break;
      case 'resume': startQuiz(false, 'full'); break;
      case 'prev': if (qIndex > 0) { qIndex -= 1; viewQuiz(); } break;
      case 'next': if (qIndex < M().count - 1) { qIndex += 1; viewQuiz(); } break;
      case 'close': dialog.close(); break;
      case 'updates': track('updates/open', '更新履歴を開く', true); openUpdates(); break;
      case 'copy': copy(postText(JSON.parse(app.dataset.copy || '{"head":"","detail":""}'), app.dataset.shareId), t('toast.copied', '文章をコピーしました')); break;
      case 'copy-link': track('share/link', 'リンクをコピー', true); copy(shareUrl(app.dataset.shareId), t('toast.copiedLink', 'リンクをコピーしました')); break;
      case 'share-image': track('share/image', '画像を共有', true); shareImage(); break;
      case 'share-instagram': track('share/instagram', 'Instagramに投稿', true); shareInstagram(); break;
    }
  });

  document.addEventListener('keydown', e => {
    if ((location.hash !== '#/quiz' && location.hash !== '#/quiz-quick') || dialog.open || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key >= '1' && e.key <= '5') { answer(L.CHOICES[Number(e.key) - 1].value); e.preventDefault(); }
    else if (e.key === 'ArrowLeft' && qIndex > 0) { qIndex -= 1; viewQuiz(); }
  });

  window.addEventListener('hashchange', route);

  // 途中の回答があれば引き継ぐ(設問画面を直接開いたとき用)
  mode = location.hash === '#/quiz-quick' || location.hash === '#/result-quick' ? 'quick' : 'full';
  const saved = load();
  if (saved) {
    answers = saved.a; seed = saved.seed;
    const next = answers.findIndex(v => typeof v !== 'number');
    qIndex = next === -1 ? 0 : next;
  } else { answers = new Array(M().count).fill(null); seed = newSeed(); }
  route();
})();
