import { supabase, isSupabaseReady } from './supabase.js';

function tryLoadImage(urls, onOk, onFail) {
  let idx = 0;
  const next = () => {
    if (idx >= urls.length) { onFail(); return; }
    const u = urls[idx++];
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => onOk(img, u);
    img.onerror = next;
    img.src = u;
  };
  next();
}

const imgUrl = (f) => '/images/' + encodeURIComponent(f);

const DEFAULT_ART = {
  frame: imgUrl('frame.png'),
  lamb: imgUrl('lumb.png'),
  curtain: imgUrl('curtain.png'),
  wallpaper: imgUrl('wall paper.png')
};

const STICKER_PALETTE = [
  { id: 'star', label: '星', src: imgUrl('star.png') },
  { id: 'sun', label: '太陽', src: imgUrl('sun.png'), enclosedCleanup: true },
  { id: 'cloud', label: '雲', src: imgUrl('cloud.png') },
  { id: 'frag', label: '旗', src: imgUrl('frag.png'), enclosedCleanup: true },
  { id: 'candle', label: 'ろうそく', src: imgUrl('candle.png') },
  { id: 'horse', label: '馬', src: imgUrl('horse.png') },
  { id: 'castle1', label: '城', src: imgUrl('castle1.png') },
  { id: 'tyle2', label: '飾り1', src: imgUrl('tyle2.png') },
  { id: 'tyle3', label: '飾り2', src: imgUrl('tyle3.png') },
  { id: 'tyle4', label: '飾り3', src: imgUrl('tyle4.png') },
  { id: 'tyle5', label: '飾り4', src: imgUrl('tyle5.png') }
];

const DEFAULT_COVER_SETTINGS = {
  frameScale: 100, topTrimPct: 0, bottomTrimPct: 0, leftTrimPct: 0,
  rightTrimPct: 0, eraserPct: 0, colorizeFrame: true, mirrorFrame: false
};

const DEFAULT_WALLPAPER_SVG = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 420" width="240" height="420">' +
  '<g fill="#000"><circle cx="120" cy="46" r="14"/><circle cx="120" cy="374" r="14"/></g></svg>'
);

function buildAmbientStars() {
  const host = document.getElementById('ambientStars');
  if (!host) return;
  const starSvg = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 1 L14.4 9.6 L23 12 L14.4 14.4 L12 23 L9.6 14.4 L1 12 L9.6 9.6 Z"/></svg>';
  let html = '';
  for (let i = 0; i < 42; i++) {
    const l = (Math.random() * 98 + 1).toFixed(1);
    const t = (Math.random() * 96 + 2).toFixed(1);
    const twDur = (3.4 + Math.random() * 4.4).toFixed(2) + 's';
    const twDel = (-Math.random() * 5).toFixed(2) + 's';
    const drDur = (9 + Math.random() * 8).toFixed(2) + 's';
    const drDel = (-Math.random() * 7).toFixed(2) + 's';
    const dy = (Math.random() > 0.5 ? -1 : 1) * (4 + Math.round(Math.random() * 7)) + 'px';
    const dx = (Math.random() > 0.5 ? -1 : 1) * (3 + Math.round(Math.random() * 5)) + 'px';
    const rot = Math.round(Math.random() * 45) + 'deg';
    const opMax = (0.55 + Math.random() * 0.4).toFixed(2);
    const st = `left:${l}%;top:${t}%;--tw-dur:${twDur};--tw-del:${twDel};--dr-dur:${drDur};--dr-del:${drDel};--dy:${dy};--dx:${dx};--st-rot:${rot};--op-min:0.12;--op-max:${opMax};`;
    if (i % 3 !== 0) {
      const sz = (6 + Math.random() * 7).toFixed(1) + 'px';
      html += `<span class="amb-star" style="${st}width:${sz};height:${sz};">${starSvg}</span>`;
    } else {
      const sz = (2.2 + Math.random() * 2.4).toFixed(1) + 'px';
      html += `<span class="amb-dot" style="${st}width:${sz};height:${sz};"></span>`;
    }
  }
  host.innerHTML = html;

  const csHost = document.getElementById('coverSparkles');
  if (csHost) {
    const spots = [[11,14,10],[88,12,9],[14,84,8],[86,86,11],[7,46,7],[93,42,8],[26,9,6],[74,91,7],[19,26,6],[82,24,6],[18,72,6],[83,70,7]];
    csHost.innerHTML = spots.map(([l, t, sz], idx) =>
      `<span class="cs" style="left:${l}%;top:${t}%;width:${sz}px;height:${sz}px;--tw-dur:${(3.2+(idx%4)*0.9).toFixed(1)}s;--tw-del:${(-idx*0.55).toFixed(2)}s;--op-min:0.15;--op-max:0.8;">${starSvg}</span>`
    ).join('');
  }
}

const cleanedStickerCache = new Map();

function sampleBorderBgColor(d, w, h) {
  const samples = [];
  const push = (x, y) => {
    const i = (y * w + x) * 4;
    if (d[i + 3] < 160) return;
    samples.push({ r: d[i], g: d[i+1], b: d[i+2], lum: 0.299*d[i] + 0.587*d[i+1] + 0.114*d[i+2] });
  };
  const sx = Math.max(1, Math.floor(w / 20)), sy = Math.max(1, Math.floor(h / 20));
  for (let x = 0; x < w; x += sx) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y += sy) { push(0, y); push(w - 1, y); }
  if (!samples.length) return { r: 255, g: 255, b: 255, lum: 255, transparent: true };
  samples.sort((a, b) => b.lum - a.lum);
  const topN = samples.slice(0, Math.max(1, Math.ceil(samples.length * 0.45)));
  const r = topN.reduce((s, p) => s + p.r, 0) / topN.length;
  const g = topN.reduce((s, p) => s + p.g, 0) / topN.length;
  const b = topN.reduce((s, p) => s + p.b, 0) / topN.length;
  return { r, g, b, lum: 0.299*r + 0.587*g + 0.114*b, transparent: false };
}

function removeStickerBackground(src, enclosedCleanup = false) {
  if (!src) return Promise.resolve(src);
  const cacheKey = src + (enclosedCleanup ? '#enc' : '');
  if (cleanedStickerCache.has(cacheKey)) return Promise.resolve(cleanedStickerCache.get(cacheKey));
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const scale = Math.min(1, 440 / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      const id = ctx.getImageData(0, 0, w, h), d = id.data;
      const ca = [d[3], d[(w-1)*4+3], d[(h-1)*w*4+3], d[((h-1)*w+(w-1))*4+3]];
      const alreadyTransparent = ca.filter(a => a < 140).length >= 3;
      const bg = sampleBorderBgColor(d, w, h);
      const dist = (i) => Math.hypot(d[i]-bg.r, d[i+1]-bg.g, d[i+2]-bg.b);

      if (!alreadyTransparent && !bg.transparent) {
        const visited = new Uint8Array(w * h), q = [];
        const TOL_SOLID = enclosedCleanup ? 82 : 70;
        const TOL_SOFT = enclosedCleanup ? 118 : 104;
        const tryPush = (x, y) => {
          if (x < 0 || x >= w || y < 0 || y >= h) return;
          const p = y * w + x; if (visited[p]) return;
          const ds = dist(p * 4);
          if (ds < TOL_SOLID) { visited[p] = 1; q.push(p); }
          else if (ds < TOL_SOFT) { visited[p] = 2; d[p*4+3] = Math.round(d[p*4+3] * ((ds - TOL_SOLID) / (TOL_SOFT - TOL_SOLID))); }
        };
        for (let x = 0; x < w; x++) { tryPush(x, 0); tryPush(x, h - 1); }
        for (let y = 0; y < h; y++) { tryPush(0, y); tryPush(w - 1, y); }
        let head = 0;
        while (head < q.length) {
          const p = q[head++]; d[p*4+3] = 0;
          const x = p % w, y = (p - x) / w;
          tryPush(x+1,y); tryPush(x-1,y); tryPush(x,y+1); tryPush(x,y-1);
        }
        if (enclosedCleanup) {
          for (let i = 0; i < d.length; i += 4) {
            if (d[i+3] === 0) continue;
            const sat = Math.max(d[i],d[i+1],d[i+2]) - Math.min(d[i],d[i+1],d[i+2]);
            const lum = 0.299*d[i] + 0.587*d[i+1] + 0.114*d[i+2];
            if ((dist(i) < 62 && sat < 36) || (lum > Math.max(210, bg.lum - 24) && sat < 30)) d[i+3] = 0;
          }
        }
        ctx.putImageData(id, 0, 0);
      } else if (enclosedCleanup) {
        for (let i = 0; i < d.length; i += 4) {
          if (d[i+3] < 20) continue;
          const sat = Math.max(d[i],d[i+1],d[i+2]) - Math.min(d[i],d[i+1],d[i+2]);
          const lum = 0.299*d[i] + 0.587*d[i+1] + 0.114*d[i+2];
          if (lum > 226 && sat < 26) d[i+3] = 0;
        }
        ctx.putImageData(id, 0, 0);
      }

      const tid = ctx.getImageData(0, 0, w, h).data;
      let minX = w, minY = h, maxX = -1, maxY = -1;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (tid[(y*w+x)*4+3] > 24) { if (x<minX) minX=x; if (x>maxX) maxX=x; if (y<minY) minY=y; if (y>maxY) maxY=y; }
      }
      let outUrl = '';
      if (maxX > minX && maxY > minY) {
        const pad = 4, sx = Math.max(0, minX-pad), sy = Math.max(0, minY-pad);
        const sw = Math.min(w-sx, maxX-minX+1+pad*2), sh = Math.min(h-sy, maxY-minY+1+pad*2);
        const out = document.createElement('canvas'); out.width = sw; out.height = sh;
        out.getContext('2d').drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
        outUrl = out.toDataURL('image/png');
      } else {
        outUrl = canvas.toDataURL('image/png');
      }
      cleanedStickerCache.set(cacheKey, outUrl);
      cleanedStickerCache.set(src, outUrl);
      resolve(outUrl);
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });
}

const isEnclosedStickerSrc = (src = '') =>
  STICKER_PALETTE.some(s => s.enclosedCleanup && s.src === src) || /\/(sun|frag)\.png/i.test(src);

const DB_NAME = 'master_plan_2027_db', STORE_NAME = 'kv';
let dbPromise = null;
function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((res, rej) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE_NAME)) req.result.createObjectStore(STORE_NAME); };
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
  return dbPromise;
}
async function dbGet(k) {
  try { const db = await openDB(); return await new Promise((res, rej) => { const r = db.transaction(STORE_NAME,'readonly').objectStore(STORE_NAME).get(k); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
  catch { return localStorage.getItem(k); }
}
async function dbSet(k, v) {
  try { const db = await openDB(); await new Promise((res, rej) => { const r = db.transaction(STORE_NAME,'readwrite').objectStore(STORE_NAME).put(v, k); r.onsuccess = () => res(); r.onerror = () => rej(r.error); }); }
  catch { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch {} }
}

const CATEGORY_PLACEHOLDERS = {
  health: '例：23時半には寝て、週2回はピラティスを続ける。肩こりとむくみをなくしたい。',
  lifestyle: '例：週に一度は部屋に花を飾る。年始に着ていない服をまとめて手放す。',
  career: '例：毎朝10分、英語のPodcastを聴く。秋ごろの旅行で簡単な会話ができるようにする。',
  finance: '例：毎月3万円を先取りで貯金する。安いからという理由だけで服を買わない。',
  hobby: '例：季節ごとにフィルムカメラで写真を撮って、年に2回は少し遠出をする。',
  growth: '例：SNSを見て焦る時間を減らす。月1回は一人でカフェに行って考えを整理する。'
};

function createBlankPlan() {
  return {
    version: 5, onboardingDone: false, theme: 'icecrimson',
    cover: { topLabel: 'MASTER PLAN', year: '2027', edition: 'Year of the Lamb', ownerName: '', ...DEFAULT_COVER_SETTINGS },
    stickers: {},
    year: {
      prologue: '',
      categories: [
        { id: 'health', en: 'Health', jp: '健康', body: '', focus: true },
        { id: 'lifestyle', en: 'Lifestyle', jp: '暮らし', body: '', focus: false },
        { id: 'career', en: 'Career & Study', jp: '仕事・学び', body: '', focus: true },
        { id: 'finance', en: 'Finance', jp: 'お金', body: '', focus: false },
        { id: 'hobby', en: 'Hobby', jp: '趣味', body: '', focus: false },
        { id: 'growth', en: 'Personal Growth', jp: '自分の時間', body: '', focus: true }
      ],
      rules: [''],
      becomingGoals: [
        { id: 'g1', categoryId: 'health', headline: '', vision: '', why: '', trigger: '', minimum: '' },
        { id: 'g2', categoryId: 'career', headline: '', vision: '', why: '', trigger: '', minimum: '' },
        { id: 'g3', categoryId: 'growth', headline: '', vision: '', why: '', trigger: '', minimum: '' }
      ],
      livingItems: [{ id: 'l1', text: '', done: false }]
    },
    months: [{
      id: 'm1', label: '1月', title: '2027年 1月', theme: '',
      becomingTasks: [{ id: 'bt1', text: '', category: 'Health', type: '習慣', done: false }],
      livingTasks: [{ id: 'lt1', text: '', done: false }], memo: ''
    }],
    activeMonthId: 'm1',
    book: {
      epilogue: {
        becomingStats: [
          { id: 'bs1', num: '0', unit: 'つ', title: '達成した目標', detail: '' },
          { id: 'bs2', num: '0', unit: 'つ', title: '継続できた習慣', detail: '' },
          { id: 'bs3', num: '0', unit: 'つ', title: '身につけたスキル', detail: '' }
        ],
        livingStats: [
          { id: 'ls1', num: '0', unit: '個', title: '初めて経験したこと', detail: '' },
          { id: 'ls2', num: '0', unit: 'か所', title: '訪れた場所', detail: '' },
          { id: 'ls3', num: '0', unit: 'つ', title: '新しく好きになったもの', detail: '' }
        ],
        photo: '', photoCaption: '', essay: ''
      },
      archive: [{ id: 'a1', photo: '', date: '2027.01', kind: '訪れた場所', title: '', body: '' }]
    }
  };
}

function createSamplePlan() {
  const s = createBlankPlan();
  s.onboardingDone = true; s.cover.ownerName = 'Miyu';
  s.year.prologue = '「無理して詰め込まず、決めたことだけを自分のペースでやり切る。」';
  s.year.categories = [
    { id: 'health', en: 'Health', jp: '健康', body: '23時半には寝て、週2回はピラティスを続ける。', focus: true },
    { id: 'lifestyle', en: 'Lifestyle', jp: '暮らし', body: '週に一度は部屋に花を飾る。', focus: false },
    { id: 'career', en: 'Career & Study', jp: '仕事・学び', body: '毎朝10分、英語のPodcastを聴く。', focus: true },
    { id: 'finance', en: 'Finance', jp: 'お金', body: '毎月3万円を先取りで貯金する。', focus: false },
    { id: 'hobby', en: 'Hobby', jp: '趣味', body: '季節ごとにフィルムカメラで写真を撮る。', focus: false },
    { id: 'growth', en: 'Personal Growth', jp: '自分の時間', body: '月1回は一人でカフェに行って整理する。', focus: true }
  ];
  s.year.rules = ['寝る前のベッドでスマホを見続けない','気乗りしない誘いに無理して行かない'];
  s.year.becomingGoals[0].headline = '姿勢と睡眠を整えて、朝すっきり起きられる体をつくる';
  s.year.becomingGoals[1].headline = '秋の海外旅行で困らないくらい、英語の耳と口を慣らす';
  s.year.becomingGoals[2].headline = '月1回自分の考えを整理する時間をつくる';
  s.year.livingItems = [
    { id: 'sl1', text: '春になったら、友達と代々木公園でピクニックをする', done: false },
    { id: 'sl2', text: '清澄白河の古本屋と喫茶店に行く', done: true }
  ];
  s.months = [{
    id: 'sm1', label: '1月', title: '2027年 1月',
    theme: '「夜23時にスマホを置くことだけ定着させる。」',
    becomingTasks: [{ id: 'sbt1', text: 'ピラティス体験に行く', category: 'Health', type: '単発タスク', done: true }],
    livingTasks: [{ id: 'slt1', text: '喫茶店と古本屋に行く', done: true }], memo: ''
  }];
  s.activeMonthId = 'sm1';
  s.book.epilogue.essay = '毎日が少し過ごしやすくなり、思いがけず豊かな一年になったと思う。';
  s.book.archive = [{ id: 'sa1', photo: '', date: '2027.01.18', kind: '訪れた場所', title: '清澄白河の喫茶店', body: 'ゆっくり本が読めた。' }];
  return s;
}

function normalizePlan(p) {
  const base = createBlankPlan();
  if (!p || typeof p !== 'object') return base;
  const merged = { ...base, ...p, cover: { ...base.cover, ...(p.cover || {}) } };
  if (!p.version || p.version < 5) { merged.cover = { ...merged.cover, ...DEFAULT_COVER_SETTINGS }; merged.version = 5; }
  if (!['icecrimson', 'sage', 'primrose'].includes(merged.theme)) merged.theme = 'icecrimson';
  merged.stickers = p.stickers && typeof p.stickers === 'object' ? p.stickers : {};
  if (typeof p.onboardingDone !== 'boolean') {
    const nm = (merged.cover.ownerName || '').trim();
    merged.onboardingDone = Boolean(nm && nm !== 'Your Name');
  }
  return merged;
}

const PLAN_KEY = 'master_plan_2027_user_v4';
const LAMB_KEY = 'design_study_lamb_v6';
const FLORAL_KEY = 'design_study_floral_v20';
const CURTAIN_KEY = 'design_study_curtain_v20';
const WALLPAPER_KEY = 'design_study_wallpaper_v13';
const SCREEN_ORDER = ['cover', 'index', 'year', 'path', 'book', 'back'];

let isOwnerMode = new URLSearchParams(window.location.search).get('owner') === '1';
let ownerPreviewTheme = null;
let currentUser = null, lastLoadedUserId = null, authMode = 'login';
let userPlan = createBlankPlan(), samplePlan = createSamplePlan();
let isSampleMode = false, isEditMode = false;
let currentScreen = 'cover', currentYearSub = 'deck', currentBookSub = 'epilogue';
let guideStep = 1, isTurningPage = false;
let rawLambMask = '', customFloralUrl = '', customCurtainUrl = '', customWallpaperMask = '';
let selectedStickerId = null, activePhotoCallback = null, saveTimer = null, curtainTimer = null;

// Zoom state for desktop full-page viewing
let zoomMode = 'fit', manualZoom = 0.85, currentAppliedZoom = 1;

const getActivePlan = () => (isSampleMode ? samplePlan : userPlan);
const getCurrentStickerPageKey = () =>
  currentScreen === 'year' ? `year-${currentYearSub}` :
  currentScreen === 'path' ? `path-${getActivePlan().activeMonthId || 'm1'}` :
  currentScreen === 'book' ? `book-${currentBookSub}` : null;
const escapeHtml = (s) => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const uid = (p = 'id') => p + '_' + Math.random().toString(36).slice(2, 9);
const autoGrowTextarea = (el) => { if (!el) return; el.style.height = 'auto'; el.style.height = (el.scrollHeight + 2) + 'px'; };
const autoGrowAll = () => document.querySelectorAll('.book-textarea').forEach(autoGrowTextarea);
const lerpRgb = (c1, c2, t) => [Math.round(c1[0]+(c2[0]-c1[0])*t), Math.round(c1[1]+(c2[1]-c1[1])*t), Math.round(c1[2]+(c2[2]-c1[2])*t)];

function applyBookZoom() {
  const outer = document.getElementById('bookZoomOuter');
  const vp = document.getElementById('bookViewport');
  const fitBtn = document.getElementById('zoomFitBtn');
  const label = document.getElementById('zoomLabel');
  if (!outer || !vp) return;

  if (window.innerWidth <= 600) {
    currentAppliedZoom = 1;
    vp.style.transform = '';
    outer.style.height = '';
    if (label) label.textContent = '100%';
    return;
  }

  const activeStage = screens[currentScreen];
  const naturalH = activeStage ? activeStage.scrollHeight : vp.scrollHeight;
  let scale = manualZoom;
  if (zoomMode === 'fit') {
    const bar = document.querySelector('.study-bar-wrap');
    const barH = bar ? bar.getBoundingClientRect().height : 120;
    const availH = Math.max(420, window.innerHeight - barH - 42);
    scale = naturalH > 0 ? Math.min(1, Math.max(0.54, availH / naturalH)) : 0.85;
  }
  currentAppliedZoom = +scale.toFixed(3);
  vp.style.transform = `scale(${currentAppliedZoom})`;
  if (naturalH > 0) outer.style.height = Math.ceil(naturalH * currentAppliedZoom) + 'px';
  if (fitBtn) fitBtn.classList.toggle('is-active', zoomMode === 'fit');
  if (label) label.textContent = Math.round(currentAppliedZoom * 100) + '%';
}

window.addEventListener('resize', () => applyBookZoom());

function setSaveStatus(text, autoClear = false) {
  const el = document.getElementById('saveStatus'); if (!el) return; el.textContent = text;
  if (autoClear) setTimeout(() => { if (el.textContent === text) el.textContent = ''; }, 2200);
}

function scheduleSave() {
  if (isSampleMode) return;
  setSaveStatus('保存中…'); clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    await dbSet(PLAN_KEY, userPlan);
    if (supabase && currentUser) {
      const { error } = await supabase.from('user_plans').upsert(
        { user_id: currentUser.id, plan_data: userPlan, updated_at: new Date().toISOString() },
        { onConflict: 'user_id' }
      );
      if (error) { setSaveStatus('同期エラー'); return; }
      setSaveStatus('クラウド保存済み', true);
    } else setSaveStatus('端末に保存済み', true);
  }, 420);
}

const isPlanMostlyEmpty = (p) => !(p.year.prologue||'').trim() && !p.year.categories.some(c => (c.body||'').trim()) && !p.year.becomingGoals.some(g => (g.headline||'').trim());

function showOnboardingIfNeeded() {
  const ov = document.getElementById('onboardingOverlay');
  const forceWelcome = new URLSearchParams(window.location.search).get('welcome') === '1';
  const name = (userPlan.cover.ownerName || '').trim();
  const open = (forceWelcome || !userPlan.onboardingDone || !name || name === 'Your Name') && !isSampleMode;
  ov.classList.toggle('open', open);
  document.body.classList.toggle('is-onboarding', open);
  if (open) {
    document.getElementById('onboardNameInput').value = (name && name !== 'Your Name') ? name : '';
    document.getElementById('onboardPreviewName').textContent = (name && name !== 'Your Name') ? name : 'Your Name';
    const activeTheme = userPlan.theme || 'icecrimson';
    document.body.setAttribute('data-theme', activeTheme);
    document.querySelectorAll('[data-onboard-theme]').forEach(b => b.classList.toggle('active', b.dataset.onboardTheme === activeTheme));
  }
}

function translateAuthError(msg = '') {
  const m = msg.toLowerCase();
  if (m.includes('invalid login credentials')) return 'メールアドレスまたはパスワードが違います。';
  if (m.includes('email not confirmed')) return 'メール確認がまだ終わっていません。';
  if (m.includes('user already registered')) return 'このメールアドレスはすでに登録されています。';
  if (m.includes('password')) return 'パスワードは6文字以上で入力してください。';
  return msg || 'エラーが発生しました。';
}

function openAuthModal(mode = 'login') {
  authMode = mode;
  document.getElementById('authMessage').textContent = '';
  document.getElementById('authMessage').className = 'auth-msg';
  document.getElementById('authModal').classList.add('open');
  updateAuthModalTabs();
}
const closeAuthModal = () => document.getElementById('authModal').classList.remove('open');
function updateAuthModalTabs() {
  const isLogin = authMode === 'login';
  document.getElementById('authTabLogin').classList.toggle('active', isLogin);
  document.getElementById('authTabSignup').classList.toggle('active', !isLogin);
  document.getElementById('authSubmitBtn').textContent = isLogin ? 'ログイン' : '無料で登録する';
  document.getElementById('authPassword').setAttribute('autocomplete', isLogin ? 'current-password' : 'new-password');
}

function renderAuthBar() {
  const slot = document.getElementById('authBarSlot'); if (!slot) return;
  if (!isSupabaseReady) { slot.innerHTML = '<span class="save-status">Supabase未設定</span>'; return; }
  if (currentUser) {
    slot.innerHTML = `<span class="auth-email-badge">${escapeHtml(currentUser.email || '')}</span><button class="tool-btn" id="logoutBtn">ログアウト</button>`;
    document.getElementById('logoutBtn').addEventListener('click', async () => { await supabase.auth.signOut(); });
  } else {
  slot.innerHTML = '<button type="button" class="ui-btn" id="openAuthBtn"><svg viewBox="0 0 24 24"><path d="M20 21a8 8 0 0 0-16 0"/><circle cx="12" cy="8" r="4"/></svg><span>ログイン / 新規登録</span></button>';
    document.getElementById('openAuthBtn').addEventListener('click', () => openAuthModal('login'));
  }
}

async function loadCloudPlanForUser(user) {
  if (!supabase || !user) return;
  setSaveStatus('読み込み中…');
  const { data, error } = await supabase.from('user_plans').select('plan_data').eq('user_id', user.id).maybeSingle();
  if (error) { setSaveStatus('読込エラー'); return; }
  if (data && data.plan_data && data.plan_data.year) {
    userPlan = normalizePlan(data.plan_data);
    await dbSet(PLAN_KEY, userPlan);
    setSaveStatus('同期済み', true);
  } else {
    await supabase.from('user_plans').upsert({ user_id: user.id, plan_data: userPlan, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    setSaveStatus('マイノート準備完了', true);
  }
  showOnboardingIfNeeded();
  renderEverything();
}

const screens = {
  cover: document.getElementById('screen-cover'),
  index: document.getElementById('screen-index'),
  year: document.getElementById('screen-year'),
  path: document.getElementById('screen-path'),
  book: document.getElementById('screen-book'),
  back: document.getElementById('screen-back')
};

function switchYearSub(sub) {
  currentYearSub = sub;
  selectedStickerId = null;
  document.querySelectorAll('[data-year-sub]').forEach(x => x.classList.toggle('active', x.dataset.yearSub === sub));
  ['deck','becoming','living'].forEach(id => document.getElementById('year-'+id).classList.toggle('active', id === sub));
  setTimeout(() => { autoGrowAll(); applyBookZoom(); }, 20);
}

function switchBookSub(sub) {
  currentBookSub = sub;
  selectedStickerId = null;
  document.querySelectorAll('[data-book-sub]').forEach(x => x.classList.toggle('active', x.dataset.bookSub === sub));
  ['epilogue','archive'].forEach(id => document.getElementById('book-'+id).classList.toggle('active', id === sub));
  document.getElementById('replayCurtainBtn').style.display = sub === 'archive' ? 'inline-block' : 'none';
  if (sub === 'archive') triggerArchiveCurtains();
  setTimeout(() => { autoGrowAll(); applyBookZoom(); }, 20);
}

function showScreen(name, instant = false) {
  if (!screens[name] || (name === currentScreen && !instant) || isTurningPage) return;
  const prevEl = screens[currentScreen], nextEl = screens[name];
  const goingForward = SCREEN_ORDER.indexOf(name) >= SCREEN_ORDER.indexOf(currentScreen);
  selectedStickerId = null; currentScreen = name;
  document.querySelectorAll('.study-tab').forEach(t => t.classList.toggle('active', t.dataset.screen === name));

  const onArrived = () => {
    const prevBtn = document.getElementById('turnPagePrev'), nextBtn = document.getElementById('turnPageNext');
    if (prevBtn) prevBtn.hidden = name === 'cover';
    if (nextBtn) nextBtn.hidden = name === 'back';
    if (name === 'book' && currentBookSub === 'archive') triggerArchiveCurtains();
    setTimeout(() => { autoGrowAll(); applyBookZoom(); }, 40);
    if (name === 'cover' || name === 'index' || name === 'back') {
      document.getElementById('stickerDrawer').classList.remove('open');
      document.getElementById('stickerToggleBtn').classList.remove('is-active');
    }
  };
  if (instant || !prevEl || prevEl === nextEl) {
    Object.entries(screens).forEach(([k, el]) => {
      el.classList.remove('is-leaving','is-leaving-back','is-entering','is-entering-back');
      el.classList.toggle('active', k === name);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' }); onArrived(); return;
  }
  isTurningPage = true;
  window.scrollTo({ top: 0, behavior: 'smooth' });
  prevEl.classList.remove('active');
  if (goingForward) { prevEl.classList.add('is-leaving'); nextEl.classList.add('active', 'is-entering'); }
  else { prevEl.classList.add('is-leaving-back'); nextEl.classList.add('active', 'is-entering-back'); }
  onArrived();
  setTimeout(() => {
    prevEl.classList.remove('is-leaving','is-leaving-back');
    nextEl.classList.remove('is-entering','is-entering-back');
    isTurningPage = false;
    applyBookZoom();
  }, 1220);
}

function updateModeUI() {
  const canEdit = isEditMode && !isSampleMode;
  document.body.classList.toggle('is-editing', canEdit);
  document.body.classList.toggle('is-sample-viewing', isSampleMode);
  document.body.classList.toggle('is-owner', isOwnerMode);
  const eb = document.getElementById('editModeBtn');
  eb.classList.toggle('is-active', canEdit); eb.disabled = isSampleMode;
  const ebLbl = eb.querySelector('.ui-btn-label');
  if (ebLbl) ebLbl.textContent = canEdit ? '閲覧に戻る' : '編集';
  const sb = document.getElementById('sampleToggleBtn');
  const sbLbl = sb.querySelector('.ui-btn-label');
  if (sbLbl) sbLbl.textContent = isSampleMode ? '自分に戻る' : '見本を見る';
  document.getElementById('stickerToggleBtn').disabled = isSampleMode;
  renderAuthBar();

  const ribbon = document.getElementById('contextRibbon');
  if (isSampleMode) {
    ribbon.style.display = 'flex';
    ribbon.innerHTML = '<span><strong>記入例サンプル</strong>を表示中です</span><div class="context-ribbon-actions"><button class="ribbon-btn" id="copySampleBtn">自分にコピー</button><button class="ribbon-btn primary" id="exitSampleBtn">自分に戻る</button></div>';
    document.getElementById('exitSampleBtn').onclick = () => toggleSampleMode(false);
    document.getElementById('copySampleBtn').onclick = () => {
      if (confirm('見本の内容をコピーしますか？')) {
        const kn = userPlan.cover.ownerName;
        userPlan = normalizePlan(JSON.parse(JSON.stringify(samplePlan)));
        if (kn) userPlan.cover.ownerName = kn;
        userPlan.onboardingDone = true; isSampleMode = false; isEditMode = true;
        scheduleSave(); renderEverything();
      }
    };
  } else if (!currentUser && isSupabaseReady) {
    ribbon.style.display = 'flex';
    ribbon.innerHTML = '<span>ログイン（無料登録）すると内容・写真・シールが自動保存されます。</span><div class="context-ribbon-actions"><button class="ribbon-btn primary" id="ribbonLoginBtn">ログイン / 登録</button><button class="ribbon-btn" id="ribbonSampleBtn">見本を見る</button></div>';
    document.getElementById('ribbonLoginBtn').onclick = () => openAuthModal('signup');
    document.getElementById('ribbonSampleBtn').onclick = () => toggleSampleMode(true);
  } else if (isPlanMostlyEmpty(userPlan)) {
    ribbon.style.display = 'flex';
    ribbon.innerHTML = '<span>準備完了！<strong>「ガイド」</strong>か<strong>「✎ 編集モード」</strong>で書き始めましょう。</span><div class="context-ribbon-actions"><button class="ribbon-btn primary" id="ribbonGuideBtn">ガイドで始める</button><button class="ribbon-btn" id="ribbonSampleBtn">見本を見る</button></div>';
    document.getElementById('ribbonGuideBtn').onclick = openGuide;
    document.getElementById('ribbonSampleBtn').onclick = () => toggleSampleMode(true);
  } else ribbon.style.display = 'none';
}

const toggleSampleMode = (v) => { isSampleMode = typeof v === 'boolean' ? v : !isSampleMode; selectedStickerId = null; renderEverything(); };
const toggleEditMode = (v) => { if (isSampleMode) return; isEditMode = typeof v === 'boolean' ? v : !isEditMode; if (!isEditMode) selectedStickerId = null; renderEverything(); };

async function buildStickerDrawer() {
  const grid = document.getElementById('stickerDrawerGrid');
  grid.innerHTML = '<button type="button" class="sticker-upload-btn" id="uploadCustomStickerBtn">＋<br>自分の<br>画像</button>' +
    STICKER_PALETTE.map(s => `<button type="button" class="sticker-pick-btn" data-add-sticker="${escapeHtml(s.src)}" title="${escapeHtml(s.label)}"><img src="${s.src}" data-raw-stk="${escapeHtml(s.src)}" data-enc="${s.enclosedCleanup?'1':'0'}" alt="${escapeHtml(s.label)}" onerror="this.parentElement.style.display='none'"></button>`).join('');
  document.getElementById('uploadCustomStickerBtn').addEventListener('click', () => document.getElementById('customStickerInput').click());
  grid.querySelectorAll('[data-add-sticker]').forEach(btn => btn.addEventListener('click', () => addStickerToCurrentPage(btn.dataset.addSticker)));
  for (const imgEl of grid.querySelectorAll('[data-raw-stk]')) {
    const cleaned = await removeStickerBackground(imgEl.dataset.rawStk, imgEl.dataset.enc === '1');
    if (cleaned) imgEl.src = cleaned;
  }
}

async function addStickerToCurrentPage(rawSrc) {
  if (isSampleMode) return;
  if (currentScreen === 'cover' || currentScreen === 'index' || currentScreen === 'back') showScreen('year');
  if (!isEditMode) isEditMode = true;
  const pageKey = getCurrentStickerPageKey() || 'year-deck';
  if (!userPlan.stickers[pageKey]) userPlan.stickers[pageKey] = [];
  const off = (userPlan.stickers[pageKey].length % 5) * 4;
  const item = { id: uid('stk'), src: rawSrc, x: 76 - off, y: 24 + off, size: 92, rotate: 0 };
  userPlan.stickers[pageKey].push(item); selectedStickerId = item.id;
  scheduleSave(); renderEverything();
}

function renderStickerLayerHtml(pageKey) {
  const list = (getActivePlan().stickers && getActivePlan().stickers[pageKey]) || [];
  return `<div class="sticker-layer" data-sticker-layer="${escapeHtml(pageKey)}">` + list.map(st => {
    const enc = isEnclosedStickerSrc(st.src);
    const cached = cleanedStickerCache.get(st.src + (enc ? '#enc' : '')) || cleanedStickerCache.get(st.src) || st.src;
    return `<div class="placed-sticker ${st.id === selectedStickerId ? 'is-selected' : ''}" data-stk-id="${escapeHtml(st.id)}" data-stk-page="${escapeHtml(pageKey)}" style="left:${st.x}%;top:${st.y}%;--stk-size:${st.size||92}px;--stk-rot:${st.rotate||0}deg;">` +
      '<button type="button" class="stk-handle stk-rotate-handle" data-stk-handle="rotate">↻</button>' +
      '<button type="button" class="stk-handle stk-del-handle" data-stk-handle="del">×</button>' +
      '<div class="stk-handle stk-resize-handle" data-stk-handle="resize">⤢</div>' +
      `<img src="${escapeHtml(cached)}" data-placed-src="${escapeHtml(st.src)}" alt=""></div>`;
  }).join('') + '</div>';
}

function bindStickerInteractions(container) {
  container.querySelectorAll('[data-placed-src]').forEach(imgEl => {
    const raw = imgEl.dataset.placedSrc, enc = isEnclosedStickerSrc(raw), k = raw + (enc ? '#enc' : '');
    if (!cleanedStickerCache.has(k)) removeStickerBackground(raw, enc).then(c => { if (c) imgEl.src = c; });
  });
  if (!isEditMode || isSampleMode) return;
  container.querySelectorAll('.placed-sticker').forEach(el => {
    const pageKey = el.dataset.stkPage, stkId = el.dataset.stkId, layer = el.closest('.sticker-layer');
    const getItem = () => (userPlan.stickers[pageKey] || []).find(s => s.id === stkId);
    const selectMe = () => {
      if (selectedStickerId !== stkId) {
        selectedStickerId = stkId;
        document.querySelectorAll('.placed-sticker.is-selected').forEach(x => x.classList.remove('is-selected'));
        el.classList.add('is-selected');
      }
    };
    const del = el.querySelector('[data-stk-handle="del"]');
    del.addEventListener('pointerdown', e => e.stopPropagation());
    del.addEventListener('click', e => {
      e.stopPropagation(); userPlan.stickers[pageKey] = (userPlan.stickers[pageKey] || []).filter(s => s.id !== stkId);
      selectedStickerId = null; scheduleSave(); renderStickersOnly(pageKey);
    });
    const res = el.querySelector('[data-stk-handle="resize"]');
    let rs = false, rsd = 0, rss = 92, rcx = 0, rcy = 0;
    res.addEventListener('pointerdown', e => {
      e.stopPropagation(); const it = getItem(); if (!it) return; selectMe();
      const rc = el.getBoundingClientRect(); rcx = rc.left + rc.width/2; rcy = rc.top + rc.height/2;
      rsd = Math.max(12, Math.hypot(e.clientX - rcx, e.clientY - rcy)); rss = it.size || 92; rs = true;
      res.setPointerCapture(e.pointerId);
    });
    res.addEventListener('pointermove', e => {
      if (!rs) return; const it = getItem(); if (!it) return;
      it.size = Math.round(Math.max(32, Math.min(280, rss * (Math.hypot(e.clientX - rcx, e.clientY - rcy) / rsd))));
      el.style.setProperty('--stk-size', it.size + 'px');
    });
    res.addEventListener('pointerup', e => { if (!rs) return; rs = false; try { res.releasePointerCapture(e.pointerId); } catch {} scheduleSave(); });

    const rot = el.querySelector('[data-stk-handle="rotate"]');
    let rt = false, tcx = 0, tcy = 0;
    rot.addEventListener('pointerdown', e => {
      e.stopPropagation(); const it = getItem(); if (!it) return; selectMe();
      const rc = el.getBoundingClientRect(); tcx = rc.left + rc.width/2; tcy = rc.top + rc.height/2; rt = true;
      rot.setPointerCapture(e.pointerId);
    });
    rot.addEventListener('pointermove', e => {
      if (!rt) return; const it = getItem(); if (!it) return;
      it.rotate = Math.round(Math.atan2(e.clientY - tcy, e.clientX - tcx) * (180 / Math.PI) + 90);
      el.style.setProperty('--stk-rot', it.rotate + 'deg');
    });
    rot.addEventListener('pointerup', e => { if (!rt) return; rt = false; try { rot.releasePointerCapture(e.pointerId); } catch {} scheduleSave(); });

    let mv = false, sx = 0, sy = 0, ox = 0, oy = 0;
    el.addEventListener('pointerdown', e => {
      if (e.target.closest('[data-stk-handle]')) return; e.stopPropagation();
      const it = getItem(); if (!it || !layer) return; selectMe();
      mv = true; sx = e.clientX; sy = e.clientY; ox = it.x; oy = it.y; el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', e => {
      if (!mv || !layer) return; const it = getItem(); if (!it) return;
      const rc = layer.getBoundingClientRect(); if (!rc.width || !rc.height) return;
      it.x = Math.max(4, Math.min(96, +(ox + ((e.clientX - sx) / rc.width) * 100).toFixed(2)));
      it.y = Math.max(4, Math.min(96, +(oy + ((e.clientY - sy) / rc.height) * 100).toFixed(2)));
      el.style.left = it.x + '%'; el.style.top = it.y + '%';
    });
    el.addEventListener('pointerup', e => { if (!mv) return; mv = false; try { el.releasePointerCapture(e.pointerId); } catch {} scheduleSave(); });
  });
}

function renderStickersOnly(pageKey) {
  const ex = document.querySelector(`[data-sticker-layer="${pageKey}"]`); if (!ex) return;
  const p = ex.parentElement; ex.outerHTML = renderStickerLayerHtml(pageKey); bindStickerInteractions(p);
}

function syncOwnerSliders() {
  const c = getActivePlan().cover;
  document.getElementById('frameScaleRange').value = c.frameScale ?? 100;
  document.getElementById('topTrimRange').value = c.topTrimPct ?? 0;
  document.getElementById('bottomTrimRange').value = c.bottomTrimPct ?? 0;
  document.getElementById('leftTrimRange').value = c.leftTrimPct ?? 0;
  document.getElementById('rightTrimRange').value = c.rightTrimPct ?? 0;
  document.getElementById('eraserSizeRange').value = c.eraserPct ?? 0;
  document.getElementById('colorizeFrameCheck').checked = c.colorizeFrame !== false;
  document.getElementById('mirrorFrameCheck').checked = Boolean(c.mirrorFrame);
}

function renderThemeAndFooters() {
  const p = getActivePlan(), c = p.cover;
  document.body.setAttribute('data-theme', ownerPreviewTheme || p.theme || 'icecrimson');
  document.documentElement.style.setProperty('--frame-scale', (c.frameScale ?? 100) + '%');
  syncOwnerSliders();
  document.querySelectorAll('.footer-year-label').forEach(el => el.textContent = (c.year || '2027') + '年 マスタープラン');
  renderAllArtworkWithTheme();
}

function renderCoverAndBack() {
  const c = getActivePlan().cover, ed = isEditMode && !isSampleMode;
  const coverEl = document.getElementById('coverStageContent');
  coverEl.innerHTML = (ed
    ? `<div class="cover-title-block">
        <input class="cover-inline-input cover-small-top" data-cover-field="topLabel" value="${escapeHtml(c.topLabel)}" style="width:72%;margin-bottom:2px;">
        <input class="cover-inline-input cover-year-hero" data-cover-field="year" value="${escapeHtml(c.year)}" style="width:76%;">
        <input class="cover-inline-input cover-edition-line" data-cover-field="edition" value="${escapeHtml(c.edition)}" style="width:72%;display:block;margin:4px auto 0;font-style:italic;">
        <input class="cover-inline-input cover-owner-line" data-cover-field="ownerName" value="${escapeHtml(c.ownerName)}" placeholder="Your Name" style="width:58%;display:block;margin:4px auto 0;font-style:italic;">
      </div>`
    : `<div class="cover-title-block">
        <p class="cover-small-top">${escapeHtml(c.topLabel||'MASTER PLAN')}</p>
        <h1 class="cover-year-hero">${escapeHtml(c.year||'2027')}</h1>
        <p class="cover-edition-line">${escapeHtml(c.edition||'Year of the Lamb')}</p>
        <p class="cover-owner-line">${escapeHtml(c.ownerName||'Your Name')}</p>
      </div>`)
    + `<div class="lamb-drop-zone" id="lambDropZone"><img id="lambPreviewImg" style="${rawLambMask?'display:block;':'display:none;'}" alt="Lamb"></div>`
    + '<button class="open-folio-btn" id="openBookBtn">OPEN</button>';

  document.getElementById('openBookBtn').addEventListener('click', () => showScreen('index'));
  document.getElementById('lambDropZone').addEventListener('click', () => { if (isOwnerMode && ed) document.getElementById('lambFileInput').click(); });
  coverEl.querySelectorAll('[data-cover-field]').forEach(inp => inp.addEventListener('input', e => {
    userPlan.cover[e.target.dataset.coverField] = e.target.value; scheduleSave();
    const by = document.getElementById('backYearDisplay'), bn = document.getElementById('backNameDisplay');
    if (by) by.textContent = userPlan.cover.year || '2027';
    if (bn) bn.textContent = userPlan.cover.ownerName || '';
    document.querySelectorAll('.footer-year-label').forEach(el => el.textContent = (userPlan.cover.year || '2027') + '年 マスタープラン');
  }));

  const backEl = document.getElementById('backStageContent');
  backEl.innerHTML = `<div style="height:1px;"></div><div class="back-center-minimal"><p class="back-year-only" id="backYearDisplay">${escapeHtml(c.year||'2027')}</p><p class="back-name-only" id="backNameDisplay">${escapeHtml(c.ownerName||'')}</p></div><div class="back-nav-row"><button class="open-folio-btn" data-screen-jump="book">← MY BOOK</button><button class="open-folio-btn" data-screen-jump="cover">COVER</button></div>`;
  backEl.querySelectorAll('[data-screen-jump]').forEach(el => el.addEventListener('click', () => showScreen(el.dataset.screenJump)));
}

function renderIndexPage() {
  const root = document.getElementById('indexDynamicRoot');
  if (!root) return;
  const plan = getActivePlan();
  const activeMonth = plan.months.find(m => m.id === plan.activeMonthId) || plan.months[0];
  const monthLabel = activeMonth ? activeMonth.title : '2027年 1月';
  const items = [
    { num: '01. THE DECK', desc: '今年のテーマと、かなえたい6つのこと', screen: 'year', sub: 'deck' },
    { num: '02. THE ART OF BECOMING', desc: '今年本気で叶えたい目標（習慣と行動）', screen: 'year', sub: 'becoming' },
    { num: '03. THE ART OF LIVING', desc: '今年やってみたいこと・楽しみのリスト', screen: 'year', sub: 'living' },
    { num: '04. THE MONTHS (MY PATH)', desc: `月ごとの計画・今月の取り組み（現在：${monthLabel}）`, screen: 'path' },
    { num: '05. EPILOGUE', desc: '一年の総まとめ・叶えた記録', screen: 'book', sub: 'epilogue' },
    { num: '06. THE ARCHIVE', desc: '写真と言葉で残す思い出の記録', screen: 'book', sub: 'archive' }
  ];
  const prologueText = (plan.year.prologue || '').trim();
  root.innerHTML = `
    <header class="editorial-lead">
      <h2 class="chapter-title-main">Index — 目次</h2>
      <p class="chapter-sub-jp" style="margin-bottom:0;">開きたいページを選ぶと、すぐに移動できます</p>
    </header>
    <div class="index-toc-list">
      ${items.map(it => `
        <button type="button" class="index-toc-item" data-toc-screen="${it.screen}" ${it.sub ? `data-toc-sub="${it.sub}"` : ''}>
          <div>
            <span class="index-toc-num">${escapeHtml(it.num)}</span>
            <span class="index-toc-sub">${escapeHtml(it.desc)}</span>
          </div>
          <span class="index-toc-arrow">→</span>
        </button>
      `).join('')}
    </div>
    <div class="index-divider-note">
      <strong style="letter-spacing:0.1em;font-size:0.72rem;">PROLOGUE</strong><br>
      ${prologueText ? escapeHtml(prologueText) : '<span class="empty-hint">「01. THE DECK」や「ガイド」から今年のテーマを書き込めます。</span>'}
    </div>
  `;
  root.querySelectorAll('[data-toc-screen]').forEach(btn => {
    btn.addEventListener('click', () => {
      const sc = btn.dataset.tocScreen;
      const sub = btn.dataset.tocSub;
      if (sc === 'year' && sub) switchYearSub(sub);
      if (sc === 'book' && sub) switchBookSub(sub);
      showScreen(sc);
    });
  });
}

function renderYearPage() {
  const plan = getActivePlan(), y = plan.year, ed = isEditMode && !isSampleMode;
  const deckEl = document.getElementById('year-deck');
  const cats = y.categories.map((cat, idx) =>
    `<article class="category-frame-box ${cat.focus?'is-focus':''}"><div class="cat-box-head"><h3 class="cat-box-title">${escapeHtml(cat.en)} <span class="cat-box-jp">${escapeHtml(cat.jp)}</span></h3>${ed?`<button class="focus-toggle-btn ${cat.focus?'is-on':''}" data-toggle-focus="${idx}">${cat.focus?'★ 重点':'☆ 重点にする'}</button>`:(cat.focus?'<span class="focus-mark-jp">★ 重点</span>':'')}</div>${ed?`<textarea class="book-textarea cat-box-body" data-cat-body="${idx}" rows="2" placeholder="${escapeHtml(CATEGORY_PLACEHOLDERS[cat.id]||'')}">${escapeHtml(cat.body)}</textarea>`:`<p class="cat-box-body">${cat.body?escapeHtml(cat.body):`<span class="empty-hint">${escapeHtml(CATEGORY_PLACEHOLDERS[cat.id]||'編集モードで記入できます')}</span>`}</p>`}</article>`
  ).join('');
  const rules = y.rules.map((r, idx) => ed
    ? `<li><input class="book-input" data-rule-idx="${idx}" value="${escapeHtml(r)}" placeholder="例：寝る前のベッドでスマホを見続けない"><button class="mini-del-btn" data-del-rule="${idx}">×</button></li>`
    : (r ? `<li><span>${escapeHtml(r)}</span></li>` : '')).join('');
  deckEl.innerHTML = `<div class="sticker-page-host"><header class="editorial-lead"><h2 class="chapter-title-main">01. The Deck</h2><p class="chapter-sub-jp">今年のテーマと、かなえたい6つのこと</p><div class="motto-block"><div class="motto-label">PROLOGUE — ${escapeHtml(plan.cover.year||'2027')}年のテーマ</div>${ed?`<textarea class="book-textarea motto-sentence" id="prologueInput" rows="1" placeholder="今年のテーマ">${escapeHtml(y.prologue)}</textarea>`:`<p class="motto-sentence">${y.prologue?escapeHtml(y.prologue):'<span class="empty-hint">今年のテーマ（編集モードまたはガイドで書けます）</span>'}</p>`}</div></header><section class="six-boxes-grid">${cats}</section><div><h3 class="aside-title-jp">大切にしたいこと・やらないこと</h3>${ed?`<ul class="plain-dash-list">${rules}</ul><button class="add-line-btn" id="addRuleBtn">＋ 項目を追加</button>`:(y.rules.some(r=>r.trim())?`<ul class="plain-dash-list">${rules}</ul>`:'<p class="empty-hint" style="font-size:0.8rem;margin:0;">まだ書かれていません</p>')}</div>${renderStickerLayerHtml('year-deck')}</div>`;
  bindStickerInteractions(deckEl);
  if (ed) {
    document.getElementById('prologueInput').addEventListener('input', e => { userPlan.year.prologue = e.target.value; autoGrowTextarea(e.target); scheduleSave(); });
    deckEl.querySelectorAll('[data-cat-body]').forEach(ta => ta.addEventListener('input', e => { userPlan.year.categories[+e.target.dataset.catBody].body = e.target.value; autoGrowTextarea(e.target); scheduleSave(); }));
    deckEl.querySelectorAll('[data-toggle-focus]').forEach(b => b.addEventListener('click', () => { const i = +b.dataset.toggleFocus; userPlan.year.categories[i].focus = !userPlan.year.categories[i].focus; scheduleSave(); renderYearPage(); }));
    deckEl.querySelectorAll('[data-rule-idx]').forEach(inp => inp.addEventListener('input', e => { userPlan.year.rules[+e.target.dataset.ruleIdx] = e.target.value; scheduleSave(); }));
    deckEl.querySelectorAll('[data-del-rule]').forEach(b => b.addEventListener('click', () => { userPlan.year.rules.splice(+b.dataset.delRule, 1); if (!userPlan.year.rules.length) userPlan.year.rules.push(''); scheduleSave(); renderYearPage(); }));
    document.getElementById('addRuleBtn').addEventListener('click', () => { userPlan.year.rules.push(''); scheduleSave(); renderYearPage(); });
  }

  const becEl = document.getElementById('year-becoming'), fcs = y.categories.filter(c => c.focus);
  const goals = y.becomingGoals.map((g, idx) => {
    const co = y.categories.find(c => c.id === g.categoryId) || y.categories[0], ns = String(idx+1).padStart(2,'0');
    const row = (lb, f, ph, v) => ed ? `<span class="goal-meta-label">${lb}</span><textarea class="book-textarea goal-meta-val" data-goal-field="${idx}:${f}" rows="1" placeholder="${ph}">${escapeHtml(v)}</textarea>` : `<span class="goal-meta-label">${lb}</span><p class="goal-meta-val">${v?escapeHtml(v):'<span class="empty-hint">未記入</span>'}</p>`;
    return `<article class="goal-featured">${ed?`<div class="goal-head-row"><div class="goal-cat-kicker" style="display:flex;align-items:center;gap:8px;"><span>${ns}.</span><select class="book-select" data-goal-cat="${idx}" style="width:auto;padding:2px 8px;">${y.categories.map(c=>`<option value="${c.id}" ${c.id===g.categoryId?'selected':''}>${escapeHtml(c.en)}（${escapeHtml(c.jp)}）${c.focus?' ★':''}</option>`).join('')}</select></div><button class="mini-del-btn" data-del-goal="${idx}">×</button></div>`:`<div class="goal-cat-kicker">${ns}. ${escapeHtml(co.en)} <span>${escapeHtml(co.jp)}</span></div>`}${ed?`<input class="book-input goal-headline" data-goal-field="${idx}:headline" value="${escapeHtml(g.headline)}" placeholder="叶えたい目標のタイトル">`:`<h3 class="goal-headline">${g.headline?escapeHtml(g.headline):'<span class="empty-hint">叶えたい目標のタイトル</span>'}</h3>`}<div class="goal-meta-grid">${row('叶った状態','vision','例：平均7時間睡眠',g.vision)}${row('なぜやりたいか','why','例：体調を整えたい',g.why)}${row('毎日のきっかけ','trigger','例：23時に白湯を飲む',g.trigger)}${row('疲れた日の最低ライン','minimum','例：3分肩回しで合格',g.minimum)}</div></article>`;
  }).join('');
  becEl.innerHTML = `<div class="sticker-page-host"><header class="editorial-lead"><h2 class="chapter-title-main">02. The Art of Becoming</h2><p class="chapter-sub-jp" style="margin-bottom:0;">今年本気で叶えたい目標</p>${ed&&fcs.length?`<div style="margin-top:12px;"><button class="add-line-btn" id="syncFocusToGoalsBtn" style="margin-top:0;">★ 01の重点（${fcs.map(c=>c.jp).join('・')}）を見出しに反映</button></div>`:''}</header>${goals}${ed?'<button class="add-line-btn" id="addGoalBtn">＋ 目標を追加</button>':''}${renderStickerLayerHtml('year-becoming')}</div>`;
  bindStickerInteractions(becEl);
  if (ed) {
    becEl.querySelectorAll('[data-goal-cat]').forEach(s => s.addEventListener('change', e => { userPlan.year.becomingGoals[+e.target.dataset.goalCat].categoryId = e.target.value; scheduleSave(); }));
    becEl.querySelectorAll('[data-goal-field]').forEach(el => el.addEventListener('input', e => { const [i,f] = e.target.dataset.goalField.split(':'); userPlan.year.becomingGoals[+i][f] = e.target.value; if (e.target.tagName==='TEXTAREA') autoGrowTextarea(e.target); scheduleSave(); }));
    becEl.querySelectorAll('[data-del-goal]').forEach(b => b.addEventListener('click', () => { userPlan.year.becomingGoals.splice(+b.dataset.delGoal, 1); scheduleSave(); renderYearPage(); }));
    document.getElementById('addGoalBtn').addEventListener('click', () => { userPlan.year.becomingGoals.push({ id: uid('g'), categoryId: y.categories[0].id, headline:'', vision:'', why:'', trigger:'', minimum:'' }); scheduleSave(); renderYearPage(); });
    const sb = document.getElementById('syncFocusToGoalsBtn');
    if (sb) sb.addEventListener('click', () => { fcs.forEach((fc,i) => { if (userPlan.year.becomingGoals[i]) userPlan.year.becomingGoals[i].categoryId = fc.id; else userPlan.year.becomingGoals.push({ id: uid('g'), categoryId: fc.id, headline:'', vision:'', why:'', trigger:'', minimum:'' }); }); scheduleSave(); renderYearPage(); });
  }

  const livEl = document.getElementById('year-living');
  const livRows = y.livingItems.map((it, idx) => ed
    ? `<div class="action-item ${it.done?'done':''}"><button class="action-check-btn" data-toggle-living="${idx}">${it.done?'■':'□'}</button><input class="book-input action-text" data-living-text="${idx}" value="${escapeHtml(it.text)}" placeholder="例：代々木公園でピクニック"><button class="mini-del-btn" data-del-living="${idx}">×</button></div>`
    : (it.text.trim() ? `<div class="action-item ${it.done?'done':''}"><button class="action-check-btn" data-toggle-living="${idx}">${it.done?'■':'□'}</button><div><span class="action-text">${escapeHtml(it.text)}</span></div></div>` : '')).join('');
  livEl.innerHTML = `<div class="sticker-page-host"><header class="editorial-lead"><h2 class="chapter-title-main">03. The Art of Living</h2><p class="chapter-sub-jp" style="margin-bottom:0;">今年やってみたいこと・楽しみのリスト</p></header><div class="path-group"><h3 class="path-group-title">経験・場所・楽しみ</h3>${livRows||'<p class="empty-hint" style="font-size:0.84rem;">まだリストが空です</p>'}${ed?'<button class="add-line-btn" id="addLivingBtn">＋ 楽しみを追加</button>':''}</div>${renderStickerLayerHtml('year-living')}</div>`;
  bindStickerInteractions(livEl);
  livEl.querySelectorAll('[data-toggle-living]').forEach(b => b.addEventListener('click', () => { if (isSampleMode) return; const i = +b.dataset.toggleLiving; userPlan.year.livingItems[i].done = !userPlan.year.livingItems[i].done; scheduleSave(); renderYearPage(); }));
  if (ed) {
    livEl.querySelectorAll('[data-living-text]').forEach(inp => inp.addEventListener('input', e => { userPlan.year.livingItems[+e.target.dataset.livingText].text = e.target.value; scheduleSave(); }));
    livEl.querySelectorAll('[data-del-living]').forEach(b => b.addEventListener('click', () => { userPlan.year.livingItems.splice(+b.dataset.delLiving, 1); scheduleSave(); renderYearPage(); }));
    document.getElementById('addLivingBtn').addEventListener('click', () => { userPlan.year.livingItems.push({ id: uid('l'), text:'', done:false }); scheduleSave(); renderYearPage(); });
  }
  setTimeout(() => { autoGrowAll(); applyBookZoom(); }, 10);
}

function renderPathPage() {
  const plan = getActivePlan(), ed = isEditMode && !isSampleMode, months = plan.months;
  let am = months.find(m => m.id === plan.activeMonthId) || months[0];
  if (!am) { am = { id:'m1', label:'1月', title:'2027年 1月', theme:'', becomingTasks:[], livingTasks:[], memo:'' }; months.push(am); }
  plan.activeMonthId = am.id;
  const pageKey = `path-${am.id}`;
  document.getElementById('pathFooterLabel').textContent = am.title || am.label;
  const tabs = months.map(m => `<span style="display:inline-flex;align-items:center;gap:2px;"><button class="month-tab-btn ${m.id===am.id?'active':''}" data-switch-month="${m.id}">${escapeHtml(m.label)}</button>${ed&&months.length>1?`<button class="mini-del-btn" data-del-month="${m.id}" style="font-size:0.72rem;padding:0 2px;">×</button>`:''}</span>`).join('');
  const bt = am.becomingTasks.map((t,i) => ed
    ? `<div class="action-item ${t.done?'done':''}"><button class="action-check-btn" data-toggle-bt="${i}">${t.done?'■':'□'}</button><div style="flex:1;min-width:0;"><input class="book-input action-text" data-bt-field="${i}:text" value="${escapeHtml(t.text)}" placeholder="今月やること"><div style="display:flex;gap:6px;margin-top:4px;"><input class="book-input" style="width:45%;font-size:0.72rem;" data-bt-field="${i}:category" value="${escapeHtml(t.category)}" placeholder="カテゴリ"><input class="book-input" style="width:55%;font-size:0.72rem;" data-bt-field="${i}:type" value="${escapeHtml(t.type)}" placeholder="種類"></div></div><button class="mini-del-btn" data-del-bt="${i}">×</button></div>`
    : (t.text.trim() ? `<div class="action-item ${t.done?'done':''}"><button class="action-check-btn" data-toggle-bt="${i}">${t.done?'■':'□'}</button><div><span class="action-text">${escapeHtml(t.text)}</span>${(t.category||t.type)?`<span class="action-cat-note">${escapeHtml([t.category,t.type].filter(Boolean).join(' · '))}</span>`:''}</div></div>` : '')).join('');
  const lt = am.livingTasks.map((t,i) => ed
    ? `<div class="action-item ${t.done?'done':''}"><button class="action-check-btn" data-toggle-lt="${i}">${t.done?'■':'□'}</button><input class="book-input action-text" data-lt-text="${i}" value="${escapeHtml(t.text)}" placeholder="小さな楽しみ"><button class="mini-del-btn" data-del-lt="${i}">×</button></div>`
    : (t.text.trim() ? `<div class="action-item ${t.done?'done':''}"><button class="action-check-btn" data-toggle-lt="${i}">${t.done?'■':'□'}</button><div><span class="action-text">${escapeHtml(t.text)}</span></div></div>` : '')).join('');
  const root = document.getElementById('pathDynamicRoot');
  root.innerHTML = `<header class="editorial-lead"><h2 class="chapter-title-main">04. The Months</h2><div class="month-switch-row">${ed?`<input class="book-input month-current" id="monthTitleInput" value="${escapeHtml(am.title)}" style="width:170px;">`:`<h3 class="month-current">${escapeHtml(am.title)}</h3>`}<div class="month-ghost-links">${tabs}${ed?'<button class="month-tab-btn" id="addMonthBtn" style="color:var(--foil);">＋ 月を追加</button>':''}</div></div><div class="motto-block"><div class="motto-label">今月のテーマ</div>${ed?`<textarea class="book-textarea motto-sentence" id="monthThemeInput" rows="1">${escapeHtml(am.theme)}</textarea>`:`<p class="motto-sentence">${am.theme?escapeHtml(am.theme):'<span class="empty-hint">今月のテーマ</span>'}</p>`}</div></header><div class="path-group"><h3 class="path-group-title">THE ART OF BECOMING</h3><p class="path-group-sub">目標に向けて、今月やること・続けている習慣</p>${bt||'<p class="empty-hint" style="font-size:0.84rem;">まだタスクがありません</p>'}${ed?'<button class="add-line-btn" id="addBtBtn">＋ アクションを追加</button>':''}</div><div class="path-group"><h3 class="path-group-title">THE ART OF LIVING</h3><p class="path-group-sub">今月やってみたいこと・小さな楽しみ</p>${lt||'<p class="empty-hint" style="font-size:0.84rem;">まだ楽しみリストがありません</p>'}${ed?'<button class="add-line-btn" id="addLtBtn">＋ 楽しみを追加</button>':''}</div><div style="margin-top:22px;"><h3 class="aside-title-jp">今月の振り返りメモ</h3>${ed?`<textarea class="book-textarea" id="monthMemoInput" rows="2" style="font-size:0.84rem;">${escapeHtml(am.memo)}</textarea>`:`<p style="font-size:0.84rem;margin:0;color:var(--ink-soft);">${am.memo?escapeHtml(am.memo):'<span class="empty-hint">月末に気づきを書き残せます</span>'}</p>`}</div>${renderStickerLayerHtml(pageKey)}`;
  bindStickerInteractions(root);
  root.querySelectorAll('[data-switch-month]').forEach(b => b.addEventListener('click', () => { plan.activeMonthId = b.dataset.switchMonth; selectedStickerId = null; if (!isSampleMode) scheduleSave(); renderPathPage(); renderIndexPage(); }));
  root.querySelectorAll('[data-toggle-bt]').forEach(b => b.addEventListener('click', () => { if (isSampleMode) return; am.becomingTasks[+b.dataset.toggleBt].done = !am.becomingTasks[+b.dataset.toggleBt].done; scheduleSave(); renderPathPage(); }));
  root.querySelectorAll('[data-toggle-lt]').forEach(b => b.addEventListener('click', () => { if (isSampleMode) return; am.livingTasks[+b.dataset.toggleLt].done = !am.livingTasks[+b.dataset.toggleLt].done; scheduleSave(); renderPathPage(); }));
  if (ed) {
    document.getElementById('monthTitleInput').addEventListener('input', e => { am.title = e.target.value; const m = e.target.value.match(/(\d+\s*月)/); if (m) am.label = m[1].replace(/\s+/g,''); document.getElementById('pathFooterLabel').textContent = am.title; scheduleSave(); });
    document.getElementById('monthThemeInput').addEventListener('input', e => { am.theme = e.target.value; autoGrowTextarea(e.target); scheduleSave(); });
    document.getElementById('monthMemoInput').addEventListener('input', e => { am.memo = e.target.value; autoGrowTextarea(e.target); scheduleSave(); });
    document.getElementById('addMonthBtn').addEventListener('click', () => { const n = (userPlan.months.length%12)+1; const nm = { id: uid('m'), label:`${n}月`, title:`${userPlan.cover.year||'2027'}年 ${n}月`, theme:'', becomingTasks:[{id:uid('bt'),text:'',category:'',type:'習慣',done:false}], livingTasks:[{id:uid('lt'),text:'',done:false}], memo:'' }; userPlan.months.push(nm); userPlan.activeMonthId = nm.id; scheduleSave(); renderPathPage(); renderIndexPage(); });
    root.querySelectorAll('[data-del-month]').forEach(b => b.addEventListener('click', () => { if (userPlan.months.length<=1) return; userPlan.months = userPlan.months.filter(m => m.id !== b.dataset.delMonth); userPlan.activeMonthId = userPlan.months[0].id; scheduleSave(); renderPathPage(); renderIndexPage(); }));
    root.querySelectorAll('[data-bt-field]').forEach(el => el.addEventListener('input', e => { const [i,f] = e.target.dataset.btField.split(':'); am.becomingTasks[+i][f] = e.target.value; scheduleSave(); }));
    root.querySelectorAll('[data-del-bt]').forEach(b => b.addEventListener('click', () => { am.becomingTasks.splice(+b.dataset.delBt, 1); scheduleSave(); renderPathPage(); }));
    document.getElementById('addBtBtn').addEventListener('click', () => { am.becomingTasks.push({ id: uid('bt'), text:'', category:'', type:'習慣', done:false }); scheduleSave(); renderPathPage(); });
    root.querySelectorAll('[data-lt-text]').forEach(el => el.addEventListener('input', e => { am.livingTasks[+e.target.dataset.ltText].text = e.target.value; scheduleSave(); }));
    root.querySelectorAll('[data-del-lt]').forEach(b => b.addEventListener('click', () => { am.livingTasks.splice(+b.dataset.delLt, 1); scheduleSave(); renderPathPage(); }));
    document.getElementById('addLtBtn').addEventListener('click', () => { am.livingTasks.push({ id: uid('lt'), text:'', done:false }); scheduleSave(); renderPathPage(); });
  }
  setTimeout(() => { autoGrowAll(); applyBookZoom(); }, 10);
}

function renderBookPage() {
  const plan = getActivePlan(), ed = isEditMode && !isSampleMode, ep = plan.book.epilogue;
  const statCol = (gk, arr) => arr.map((st, i) => ed
    ? `<div class="reflection-stat"><span class="stat-numeral"><input class="book-input" data-stat="${gk}:${i}:num" value="${escapeHtml(st.num)}" style="width:42px;text-align:center;font-size:1.5rem;padding:1px 2px;"><small>${escapeHtml(st.unit)}</small></span><div style="flex:1;min-width:0;"><p class="stat-detail-title">${escapeHtml(st.title)}</p><input class="book-input stat-detail-list" data-stat="${gk}:${i}:detail" value="${escapeHtml(st.detail)}" placeholder="詳細"></div></div>`
    : `<div class="reflection-stat"><span class="stat-numeral">${escapeHtml(st.num)}<small>${escapeHtml(st.unit)}</small></span><div><p class="stat-detail-title">${escapeHtml(st.title)}</p><p class="stat-detail-list">${st.detail?escapeHtml(st.detail):'<span class="empty-hint">年末に振り返って記入</span>'}</p></div></div>`).join('');
  const epEl = document.getElementById('book-epilogue');
  epEl.innerHTML = `<div class="sticker-page-host"><header class="editorial-lead"><h2 class="chapter-title-main">05. Epilogue</h2><p class="chapter-sub-jp" style="margin-bottom:0;">${escapeHtml(plan.cover.year||'2027')}年、叶えたことと新しく出会えたもの</p></header><div class="epilogue-dual-grid"><section><h3 class="epilogue-col-title">THE ART OF BECOMING</h3><p class="epilogue-col-sub">本気で決めた目標を実現した記録</p>${statCol('becomingStats', ep.becomingStats)}</section><section><h3 class="epilogue-col-title">THE ART OF LIVING</h3><p class="epilogue-col-sub">予定の外から、人生が広がった記録</p>${statCol('livingStats', ep.livingStats)}</section></div><div class="epilogue-closing-spread"><div><div class="archive-photo-plate" id="epiloguePhotoPlate" style="margin-bottom:6px;">${ep.photo?`<img src="${ep.photo}" alt="今年の1枚">`:'<span style="font-size:0.75rem;color:var(--ink-soft);">今年の1枚の写真</span>'}<div class="archive-photo-overlay">写真を選ぶ</div></div>${ed?`<input class="book-input" id="epPhotoCapInput" value="${escapeHtml(ep.photoCaption)}" style="font-size:0.72rem;text-align:center;" placeholder="キャプション">`:`<p style="font-size:0.72rem;color:var(--ink-soft);margin:0;text-align:center;">${escapeHtml(ep.photoCaption||'')}</p>`}</div><div><h3 class="epilogue-essay-title">一年のまとめ</h3>${ed?`<textarea class="book-textarea epilogue-essay" id="epEssayInput" rows="3">${escapeHtml(ep.essay)}</textarea>`:`<p class="epilogue-essay">${ep.essay?escapeHtml(ep.essay):'<span class="empty-hint">一年の終わりに書き留められます。</span>'}</p>`}</div></div>${renderStickerLayerHtml('book-epilogue')}</div>`;
  bindStickerInteractions(epEl);
  if (ed) {
    epEl.querySelectorAll('[data-stat]').forEach(el => el.addEventListener('input', e => { const [g,i,f] = e.target.dataset.stat.split(':'); userPlan.book.epilogue[g][+i][f] = e.target.value; scheduleSave(); }));
    document.getElementById('epPhotoCapInput').addEventListener('input', e => { userPlan.book.epilogue.photoCaption = e.target.value; scheduleSave(); });
    document.getElementById('epEssayInput').addEventListener('input', e => { userPlan.book.epilogue.essay = e.target.value; autoGrowTextarea(e.target); scheduleSave(); });
    document.getElementById('epiloguePhotoPlate').addEventListener('click', () => { activePhotoCallback = u => { userPlan.book.epilogue.photo = u; scheduleSave(); renderBookPage(); }; document.getElementById('photoUploadInput').click(); });
  }

  const arch = document.getElementById('archiveDynamicRoot');
  const entries = plan.book.archive.map((en, i) => ed
    ? `<article class="archive-entry"><div class="archive-photo-plate" data-arch-photo="${i}">${en.photo?`<img src="${en.photo}" alt="">`:'<span style="font-size:0.75rem;color:var(--ink-soft);">クリックして写真を追加</span>'}<div class="archive-photo-overlay">写真を選ぶ</div></div><div class="archive-meta-row"><input class="book-input archive-date" data-arch-field="${i}:date" value="${escapeHtml(en.date)}" style="width:42%;font-size:0.72rem;"><input class="book-input archive-kind" data-arch-field="${i}:kind" value="${escapeHtml(en.kind)}" style="width:48%;font-size:0.72rem;"><button class="mini-del-btn" data-del-arch="${i}">×</button></div><input class="book-input archive-title" data-arch-field="${i}:title" value="${escapeHtml(en.title)}" style="margin-bottom:6px;" placeholder="タイトル"><textarea class="book-textarea archive-body" data-arch-field="${i}:body" rows="2" placeholder="メモ">${escapeHtml(en.body)}</textarea></article>`
    : `<article class="archive-entry"><div class="archive-photo-plate">${en.photo?`<img src="${en.photo}" alt="">`:'<span style="font-size:0.75rem;color:var(--ink-soft);">写真</span>'}</div><div class="archive-meta-row"><span class="archive-date">${escapeHtml(en.date)}</span><span class="archive-kind">${escapeHtml(en.kind)}</span></div><h3 class="archive-title">${en.title?escapeHtml(en.title):'<span class="empty-hint">タイトル未記入</span>'}</h3><p class="archive-body">${en.body?escapeHtml(en.body):'<span class="empty-hint">編集モードで記入</span>'}</p></article>`).join('');
  arch.innerHTML = `<header class="editorial-lead"><h2 class="chapter-title-main">06. The Archive</h2><p class="chapter-sub-jp" style="margin-bottom:0;">写真と言葉で残した、${escapeHtml(plan.cover.year||'2027')}年の記録</p>${ed?'<button class="add-line-btn" id="addArchBtn" style="margin-top:10px;">＋ 思い出を追加</button>':''}</header><div class="archive-spread">${entries}</div>${renderStickerLayerHtml('book-archive')}`;
  bindStickerInteractions(arch);
  if (ed) {
    arch.querySelectorAll('[data-arch-photo]').forEach(pl => pl.addEventListener('click', () => { const i = +pl.dataset.archPhoto; activePhotoCallback = u => { userPlan.book.archive[i].photo = u; scheduleSave(); renderBookPage(); }; document.getElementById('photoUploadInput').click(); }));
    arch.querySelectorAll('[data-arch-field]').forEach(el => el.addEventListener('input', e => { const [i,f] = e.target.dataset.archField.split(':'); userPlan.book.archive[+i][f] = e.target.value; if (e.target.tagName==='TEXTAREA') autoGrowTextarea(e.target); scheduleSave(); }));
    arch.querySelectorAll('[data-del-arch]').forEach(b => b.addEventListener('click', () => { userPlan.book.archive.splice(+b.dataset.delArch, 1); scheduleSave(); renderBookPage(); }));
    document.getElementById('addArchBtn').addEventListener('click', () => { userPlan.book.archive.push({ id: uid('a'), photo:'', date:(userPlan.cover.year||'2027')+'.01', kind:'訪れた場所', title:'', body:'' }); scheduleSave(); renderBookPage(); });
  }
  setTimeout(() => { autoGrowAll(); applyBookZoom(); }, 10);
}

function renderEverything() {
  updateModeUI();
  renderCoverAndBack();
  renderIndexPage();
  renderThemeAndFooters();
  renderYearPage();
  renderPathPage();
  renderBookPage();
  setTimeout(() => { autoGrowAll(); applyBookZoom(); }, 30);
}

function openGuide() { if (isSampleMode) isSampleMode = false; isEditMode = true; guideStep = 1; document.getElementById('guideModal').classList.add('open'); renderGuide(); renderEverything(); }
function closeGuide() { document.getElementById('guideModal').classList.remove('open'); renderEverything(); }
function renderGuide() {
  const dots = document.getElementById('guideStepDots');
  dots.innerHTML = [1,2,3,4,5].map(s => `<button class="guide-dot ${guideStep===s?'active':''}" data-gstep="${s}">${s}</button>`).join('') + `<span style="font-size:0.74rem;color:var(--ink-soft);margin-left:6px;">Step ${guideStep} / 5</span>`;
  dots.querySelectorAll('[data-gstep]').forEach(b => b.addEventListener('click', () => { guideStep = +b.dataset.gstep; renderGuide(); }));
  document.getElementById('guidePrevBtn').style.visibility = guideStep === 1 ? 'hidden' : 'visible';
  document.getElementById('guideNextBtn').textContent = guideStep === 5 ? '完了 ✓' : '次へ →';
  const body = document.getElementById('guideBody'), p = userPlan;
  if (guideStep === 1) {
    body.innerHTML = `<p class="guide-kicker">STEP 1 · COVER & PROLOGUE</p><h3 class="guide-title">名前と今年のテーマを決めよう</h3><div class="guide-field"><label class="guide-label">あなたのお名前</label><input class="book-input" id="gOwnerName" value="${escapeHtml(p.cover.ownerName)}"></div><div class="guide-field"><label class="guide-label">2027年のテーマ</label><textarea class="book-textarea" id="gPrologue" rows="2">${escapeHtml(p.year.prologue)}</textarea></div>`;
    document.getElementById('gOwnerName').addEventListener('input', e => { p.cover.ownerName = e.target.value; scheduleSave(); renderCoverAndBack(); renderIndexPage(); renderAllArtworkWithTheme(); });
    document.getElementById('gPrologue').addEventListener('input', e => { p.year.prologue = e.target.value; autoGrowTextarea(e.target); scheduleSave(); renderYearPage(); renderIndexPage(); });
  } else if (guideStep === 2) {
    body.innerHTML = `<p class="guide-kicker">STEP 2 · 01. THE DECK</p><h3 class="guide-title">6つの領域にひとこと書こう</h3>${p.year.categories.map((c,i)=>`<div class="guide-field"><label class="guide-label">${escapeHtml(c.en)}（${escapeHtml(c.jp)}）</label><textarea class="book-textarea" data-gcat="${i}" rows="2" placeholder="${escapeHtml(CATEGORY_PLACEHOLDERS[c.id]||'')}">${escapeHtml(c.body)}</textarea></div>`).join('')}`;
    body.querySelectorAll('[data-gcat]').forEach(ta => ta.addEventListener('input', e => { p.year.categories[+e.target.dataset.gcat].body = e.target.value; autoGrowTextarea(e.target); scheduleSave(); renderYearPage(); }));
  } else if (guideStep === 3) {
    body.innerHTML = `<p class="guide-kicker">STEP 3 · 02. BECOMING</p><h3 class="guide-title">重点を3つ選ぼう</h3><div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px;">${p.year.categories.map((c,i)=>`<button class="focus-toggle-btn ${c.focus?'is-on':''}" data-gfocus="${i}">${c.focus?'★':'☆'} ${escapeHtml(c.jp)}</button>`).join('')}</div>${p.year.becomingGoals.slice(0,3).map((g,i)=>{const co=p.year.categories.find(c=>c.id===g.categoryId)||p.year.categories[0];return `<div class="guide-card"><label class="guide-label">目標${i+1}：${escapeHtml(co.jp)}</label><input class="book-input" data-ggoal="${i}:headline" value="${escapeHtml(g.headline)}" style="margin-bottom:6px;" placeholder="目標タイトル"><input class="book-input" data-ggoal="${i}:trigger" value="${escapeHtml(g.trigger)}" style="font-size:0.78rem;margin-bottom:6px;" placeholder="毎日のきっかけ"><input class="book-input" data-ggoal="${i}:minimum" value="${escapeHtml(g.minimum)}" style="font-size:0.78rem;" placeholder="最低ライン"></div>`;}).join('')}`;
    body.querySelectorAll('[data-gfocus]').forEach(b => b.addEventListener('click', () => { const i = +b.dataset.gfocus; p.year.categories[i].focus = !p.year.categories[i].focus; p.year.categories.filter(c=>c.focus).slice(0,3).forEach((fc,gi)=>{if(p.year.becomingGoals[gi])p.year.becomingGoals[gi].categoryId=fc.id;}); scheduleSave(); renderGuide(); renderYearPage(); }));
    body.querySelectorAll('[data-ggoal]').forEach(inp => inp.addEventListener('input', e => { const [i,f] = e.target.dataset.ggoal.split(':'); p.year.becomingGoals[+i][f] = e.target.value; scheduleSave(); renderYearPage(); }));
  } else if (guideStep === 4) {
    body.innerHTML = `<p class="guide-kicker">STEP 4 · 03. LIVING</p><h3 class="guide-title">楽しみを並べよう</h3>${p.year.livingItems.map((it,i)=>`<div style="display:flex;gap:6px;margin-bottom:8px;align-items:center;"><input class="book-input" data-gliving="${i}" value="${escapeHtml(it.text)}"><button class="mini-del-btn" data-gdel-living="${i}">×</button></div>`).join('')}<button class="add-line-btn" id="gAddLivingBtn">＋ 楽しみを増やす</button>`;
    body.querySelectorAll('[data-gliving]').forEach(inp => inp.addEventListener('input', e => { p.year.livingItems[+e.target.dataset.gliving].text = e.target.value; scheduleSave(); renderYearPage(); }));
    body.querySelectorAll('[data-gdel-living]').forEach(b => b.addEventListener('click', () => { p.year.livingItems.splice(+b.dataset.gdelLiving,1); if(!p.year.livingItems.length)p.year.livingItems.push({id:uid('l'),text:'',done:false}); scheduleSave(); renderGuide(); renderYearPage(); }));
    document.getElementById('gAddLivingBtn').addEventListener('click', () => { p.year.livingItems.push({id:uid('l'),text:'',done:false}); scheduleSave(); renderGuide(); renderYearPage(); });
  } else {
    const m = p.months.find(x => x.id === p.activeMonthId) || p.months[0];
    if (!m.becomingTasks.length) m.becomingTasks.push({id:uid('bt'),text:'',category:'',type:'習慣',done:false});
    if (!m.livingTasks.length) m.livingTasks.push({id:uid('lt'),text:'',done:false});
    body.innerHTML = `<p class="guide-kicker">STEP 5 · 04. THE MONTHS</p><h3 class="guide-title">今月の一歩を決めよう</h3><div class="guide-field"><label class="guide-label">${escapeHtml(m.label)}のテーマ</label><input class="book-input" id="gMonthTheme" value="${escapeHtml(m.theme)}"></div><div class="guide-field"><label class="guide-label">今月やること</label><input class="book-input" id="gMonthBt" value="${escapeHtml(m.becomingTasks[0].text)}"></div><div class="guide-field"><label class="guide-label">小さな楽しみ</label><input class="book-input" id="gMonthLt" value="${escapeHtml(m.livingTasks[0].text)}"></div>`;
    document.getElementById('gMonthTheme').addEventListener('input', e => { m.theme = e.target.value; scheduleSave(); renderPathPage(); });
    document.getElementById('gMonthBt').addEventListener('input', e => { m.becomingTasks[0].text = e.target.value; scheduleSave(); renderPathPage(); });
    document.getElementById('gMonthLt').addEventListener('input', e => { m.livingTasks[0].text = e.target.value; scheduleSave(); renderPathPage(); });
  }
  setTimeout(autoGrowAll, 15);
}

function triggerArchiveCurtains() {
  const box = document.getElementById('archiveStageBox'); if (!box) return;
  clearTimeout(curtainTimer);
  box.classList.add('is-resetting'); box.classList.remove('curtains-open');
  void box.offsetWidth;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    box.classList.remove('is-resetting');
    curtainTimer = setTimeout(() => box.classList.add('curtains-open'), 460);
  }));
}

const ANTIQUE_CURTAIN_RGB = {
  icecrimson: { dark: [63, 16, 34], mid: [110, 32, 62], hi: [169, 115, 135] },
  sage:       { dark: [30, 38, 27], mid: [72, 86, 62],  hi: [138, 148, 122] },
  primrose:   { dark: [34, 34, 54], mid: [76, 76, 108], hi: [176, 164, 120] }
};

function applyArchiveCurtains(dataUrl) {
  const pal = ANTIQUE_CURTAIN_RGB[ownerPreviewTheme || getActivePlan().theme || 'icecrimson'] || ANTIQUE_CURTAIN_RGB.icecrimson;
  const cLeft = document.getElementById('curtainLeft'), cRight = document.getElementById('curtainRight');
  const valance = document.getElementById('theaterValance');
  const candidates = dataUrl && dataUrl.startsWith('data:')
    ? [dataUrl]
    : [dataUrl || imgUrl('cartan.png'), imgUrl('cartan.jpg'), imgUrl('cartan.jpeg'), imgUrl('cartan.webp')];

  tryLoadImage(candidates, (img) => {
    const w = img.width, h = img.height, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0);
    const id = ctx.getImageData(0, 0, w, h), d = id.data;
    const bg = sampleBorderBgColor(d, w, h);
    if (d[3] >= 160 && !bg.transparent && bg.lum > 195) {
      const vis = new Uint8Array(w * h), q = [];
      const ds = (i) => Math.hypot(d[i]-bg.r, d[i+1]-bg.g, d[i+2]-bg.b);
      const push = (x, y) => { if (x<0||x>=w||y<0||y>=h) return; const p=y*w+x; if (vis[p]) return; if (ds(p*4)<52){vis[p]=1;q.push(p);} };
      for (let x=0;x<w;x++){push(x,0);push(x,h-1);} for (let y=0;y<h;y++){push(0,y);push(w-1,y);}
      let hd=0; while(hd<q.length){const p=q[hd++];d[p*4+3]=0;const x=p%w,y=(p-x)/w;push(x+1,y);push(x-1,y);push(x,y+1);push(x,y-1);}
    }

    let mnL=255, mxL=0;
    for (let i=0;i<d.length;i+=4){ if(d[i+3]<24) continue; const l=0.299*d[i]+0.587*d[i+1]+0.114*d[i+2]; if(l<mnL)mnL=l; if(l>mxL)mxL=l; }
    const rg = Math.max(30, mxL - mnL);
    for (let i=0;i<d.length;i+=4){
      if(d[i+3]<24) continue;
      const rawT = Math.max(0, Math.min(1, ((0.299*d[i]+0.587*d[i+1]+0.114*d[i+2]) - mnL) / rg));
      const t = Math.pow(rawT, 1.08);
      const rgb = t < 0.58 ? lerpRgb(pal.dark, pal.mid, t/0.58) : lerpRgb(pal.mid, pal.hi, (t-0.58)/0.42);
      d[i]=rgb[0]; d[i+1]=rgb[1]; d[i+2]=rgb[2];
    }
    ctx.putImageData(id, 0, 0);

    let mnX=w, mxX=-1, mnY=h, mxY=-1;
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) if(d[(y*w+x)*4+3]>28){if(x<mnX)mnX=x;if(x>mxX)mxX=x;if(y<mnY)mnY=y;if(y>mxY)mxY=y;}
    if(mxX<=mnX||mxY<=mnY){mnX=0;mxX=w-1;mnY=0;mxY=h-1;}
    const cw=mxX-mnX+1, ch=mxY-mnY+1, hw=Math.ceil(cw/2);
    const half = (sx,sw) => { const hc=document.createElement('canvas'); hc.width=sw; hc.height=ch; hc.getContext('2d').drawImage(cv,sx,mnY,sw,ch,0,0,sw,ch); return hc.toDataURL('image/png'); };
    cLeft.innerHTML = `<img src="${half(mnX,hw)}" alt="">`;
    cRight.innerHTML = `<img src="${half(mnX+hw,cw-hw)}" alt="">`;
    if (valance) valance.style.display = 'none';
  }, () => { if (valance) valance.style.display = 'block'; });
}

function applyFloralCover(dataUrl) {
  const c = getActivePlan().cover;
  const theme = ownerPreviewTheme || getActivePlan().theme || 'icecrimson';
  const fw = document.getElementById('coverFloralWrap'), fi = document.getElementById('coverFloralImg'), fb = document.getElementById('coverCleanBorder');
  const bw = document.getElementById('backFloralWrap'), bi = document.getElementById('backFloralImg'), bb = document.getElementById('backCleanBorder');

  const v = '?v=' + Date.now();
  const candidates = dataUrl && dataUrl.startsWith('data:')
    ? [dataUrl]
    : [imgUrl('frame.png') + v, imgUrl('frame.jpg') + v, imgUrl('frame.jpeg') + v, imgUrl('frame.webp') + v, imgUrl('frame.PNG') + v];

  tryLoadImage(candidates, (img, foundUrl) => {
    fi.src = foundUrl; fw.style.display = 'flex'; fb.style.display = 'none';
    bi.src = foundUrl; bw.style.display = 'flex'; bb.style.display = 'none';

    try {
      const sw = img.width, sh = img.height;
      const sy = Math.round(sh * ((c.topTrimPct ?? 0) / 100));
      const ex = Math.round(sw * ((c.rightTrimPct ?? 0) / 100));
      const ey = Math.round(sh * ((c.bottomTrimPct ?? 0) / 100));
      const w = Math.max(40, sw - ex * 2), h = Math.max(40, sh - sy - ey);

      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d', { willReadFrequently: true });

      const rw = Math.ceil(sw / 2) - ex;
      const rightStartX = Math.max(0, sw - ex - rw);
      ctx.drawImage(img, rightStartX, sy, rw, h, w - rw, 0, rw, h);
      ctx.save();
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(img, rightStartX, sy, rw, h, w - rw, 0, rw, h);
      ctx.restore();

      const id = ctx.getImageData(0, 0, w, h), d = id.data;

      // Step 1: Cut out the center oval BEFORE recoloring so boundary edges stay smooth without jagged dark artifacts
      const cx = Math.floor(w * 0.5), cy = Math.floor(h * 0.46);
      const si = (cy * w + cx) * 4;
      const cr = d[si], cg = d[si + 1], cb = d[si + 2];
      const visited = new Uint8Array(w * h);
      const q = [];
      const inBounds = (x, y) => {
        const dx = (x - w * 0.5) / (w * 0.44);
        const dy = (y - h * 0.50) / (h * 0.49);
        return (dx * dx + dy * dy) <= 1.0;
      };
      const ds = (i) => Math.hypot(d[i] - cr, d[i + 1] - cg, d[i + 2] - cb);
      const push = (x, y) => {
        if (x < 0 || x >= w || y < 0 || y >= h || !inBounds(x, y)) return;
        const p = y * w + x; if (visited[p]) return;
        const dd = ds(p * 4);
        if (dd < 46) { visited[p] = 1; q.push(p); }
        else if (dd < 72) { visited[p] = 2; d[p * 4 + 3] = Math.round(d[p * 4 + 3] * ((dd - 46) / 26)); }
      };
      push(cx, cy);
      let hd = 0;
      let ovalTop = h, ovalBot = 0;
      while (hd < q.length) {
        const p = q[hd++];
        d[p * 4 + 3] = 0;
        const x = p % w, y = (p - x) / w;
        if (y < ovalTop) ovalTop = y;
        if (y > ovalBot) ovalBot = y;
        push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
      }

      // Step 2: Recolor only the remaining frame pixels in muted antique dusty blue
      if (c.colorizeFrame !== false) {
        const framePal = {
          icecrimson: { dark: [104, 126, 152], mid: [162, 184, 208], hi: [222, 232, 242] },
          sage:       { dark: [118, 138, 108], mid: [172, 188, 158], hi: [232, 236, 224] },
          primrose:   { dark: [104, 108, 156], mid: [178, 178, 206], hi: [242, 238, 222] }
        }[theme] || { dark: [104, 126, 152], mid: [162, 184, 208], hi: [222, 232, 242] };

        let mnL = 255, mxL = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i+3] < 24) continue;
          const l = 0.299*d[i] + 0.587*d[i+1] + 0.114*d[i+2];
          if (l < mnL) mnL = l; if (l > mxL) mxL = l;
        }
        const rg = Math.max(30, mxL - mnL);
        for (let i = 0; i < d.length; i += 4) {
          if (d[i+3] < 24) continue;
          const rawT = Math.max(0, Math.min(1, ((0.299*d[i]+0.587*d[i+1]+0.114*d[i+2]) - mnL) / rg));
          const t = Math.pow(rawT, 0.78);
          const rgb = t < 0.52 ? lerpRgb(framePal.dark, framePal.mid, t/0.52) : lerpRgb(framePal.mid, framePal.hi, (t-0.52)/0.48);
          d[i] = rgb[0]; d[i+1] = rgb[1]; d[i+2] = rgb[2];
        }
      }

      ctx.putImageData(id, 0, 0);

      let finalCv = cv;
      if (ovalBot > ovalTop) {
        const ovalMid = (ovalTop + ovalBot) / 2;
        const rawShift = Math.round(h * 0.5 - ovalMid);
        const shiftY = Math.max(-Math.round(h * 0.06), Math.min(Math.round(h * 0.08), rawShift));
        if (Math.abs(shiftY) > 2) {
          const out = document.createElement('canvas'); out.width = w; out.height = h;
          const octx = out.getContext('2d');
          if (shiftY > 0) octx.drawImage(cv, 0, 0, w, 4, 0, 0, w, shiftY + 4);
          else octx.drawImage(cv, 0, h - 4, w, 4, 0, h + shiftY - 4, w, -shiftY + 4);
          octx.drawImage(cv, 0, shiftY);
          finalCv = out;
        }
      }

      const outUrl = finalCv.toDataURL('image/png');
      fi.style.mixBlendMode = '';
      bi.style.mixBlendMode = '';
      fi.src = outUrl;
      bi.src = outUrl;
    } catch (err) {
      console.warn('Cover frame processing skipped:', err);
    }
  }, () => {
    fw.style.display = 'none'; bw.style.display = 'none';
    fb.style.display = 'block'; bb.style.display = 'block';
  });
}

function extractInkMaskFromSrc(src, cb) {
  const img = new Image();
  img.onload = () => {
    const s = Math.min(1, 640/Math.max(img.width, img.height)), w = Math.round(img.width*s), h = Math.round(img.height*s);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d'); ctx.drawImage(img,0,0,w,h);
    const id = ctx.getImageData(0,0,w,h), d = id.data;
    if (d[3]<180) { for(let i=0;i<d.length;i+=4){d[i]=0;d[i+1]=0;d[i+2]=0;} }
    else {
      const bgL = 0.299*d[0]+0.587*d[1]+0.114*d[2], cut = Math.max(115, bgL-18);
      for(let i=0;i<d.length;i+=4){ const l=0.299*d[i]+0.587*d[i+1]+0.114*d[i+2]; d[i]=0;d[i+1]=0;d[i+2]=0; d[i+3]=Math.round(Math.max(0,Math.min(1,(cut-l)/55))*255); }
    }
    ctx.putImageData(id,0,0); cb(cv.toDataURL('image/png'));
  };
  img.onerror = () => cb(''); img.src = src;
}
const extractInkMaskFromFile = (f, cb) => { const r = new FileReader(); r.onload = e => extractInkMaskFromSrc(e.target.result, cb); r.readAsDataURL(f); };
function tintMaskToElement(mask, hex, el, done) {
  const b = new Image(); b.onload = () => {
    const c = document.createElement('canvas'); c.width=b.width; c.height=b.height;
    const ctx = c.getContext('2d'); ctx.drawImage(b,0,0);
    ctx.globalCompositeOperation='source-in'; ctx.fillStyle=hex; ctx.fillRect(0,0,c.width,c.height);
    el.src = c.toDataURL('image/png'); if(done) done();
  }; b.src = mask;
}
function applyWallpaperMask() {
  const m = customWallpaperMask || DEFAULT_WALLPAPER_SVG;
  document.querySelectorAll('.wallpaper-pattern-layer').forEach(el => { el.style.webkitMaskImage=`url("${m}")`; el.style.maskImage=`url("${m}")`; });
}
function renderAllArtworkWithTheme() {
  const hex = getComputedStyle(document.body).getPropertyValue('--lamb-hex').trim() || '#5a1831';
  const li = document.getElementById('lambPreviewImg');
  if (rawLambMask && li) tintMaskToElement(rawLambMask, hex, li, () => { li.style.display='block'; });
  if (customFloralUrl) applyFloralCover(customFloralUrl);
  if (customCurtainUrl) applyArchiveCurtains(customCurtainUrl);
  applyWallpaperMask();
}

document.addEventListener('keydown', e => { if (e.ctrlKey && e.shiftKey && e.key.toLowerCase()==='e') { e.preventDefault(); isOwnerMode = !isOwnerMode; updateModeUI(); } });
document.getElementById('exitOwnerBtn').addEventListener('click', () => { isOwnerMode = false; updateModeUI(); });
document.getElementById('copyCoverSettingsBtn').addEventListener('click', () => {
  const c = getActivePlan().cover;
  const txt = JSON.stringify({ frameScale:c.frameScale, topTrimPct:c.topTrimPct, bottomTrimPct:c.bottomTrimPct, leftTrimPct:c.leftTrimPct, rightTrimPct:c.rightTrimPct, eraserPct:c.eraserPct, colorizeFrame:c.colorizeFrame, mirrorFrame:c.mirrorFrame });
  navigator.clipboard?.writeText(txt).then(()=>alert('コピーしました:\n'+txt)).catch(()=>prompt('コピーしてください:',txt));
});
document.addEventListener('pointerdown', e => {
  if (selectedStickerId && !e.target.closest('.placed-sticker') && !e.target.closest('.sticker-drawer')) {
    selectedStickerId = null; document.querySelectorAll('.placed-sticker.is-selected').forEach(x => x.classList.remove('is-selected'));
  }
});

document.getElementById('onboardNameInput').addEventListener('input', e => { document.getElementById('onboardPreviewName').textContent = e.target.value || 'Your Name'; });
document.querySelectorAll('[data-onboard-theme]').forEach(btn => btn.addEventListener('click', () => {
  userPlan.theme = btn.dataset.onboardTheme;
  ownerPreviewTheme = null;
  document.body.setAttribute('data-theme', userPlan.theme);
  document.querySelectorAll('[data-onboard-theme]').forEach(b => b.classList.toggle('active', b === btn));
  renderAllArtworkWithTheme();
}));
document.getElementById('onboardStartBtn').addEventListener('click', () => {
  userPlan.cover.ownerName = document.getElementById('onboardNameInput').value.trim() || 'Your Name';
  userPlan.onboardingDone = true; showOnboardingIfNeeded(); scheduleSave(); renderEverything(); showScreen('cover', true);
});
document.getElementById('onboardLoginBtn').addEventListener('click', () => openAuthModal('login'));

document.querySelectorAll('.study-tab').forEach(t => t.addEventListener('click', () => showScreen(t.dataset.screen)));
const turnPageBy = (delta) => {
  const idx = SCREEN_ORDER.indexOf(currentScreen) + delta;
  if (idx >= 0 && idx < SCREEN_ORDER.length) showScreen(SCREEN_ORDER[idx]);
};
document.getElementById('turnPagePrev')?.addEventListener('click', () => turnPageBy(-1));
document.getElementById('turnPageNext')?.addEventListener('click', () => turnPageBy(1));

// Touch swipe page-turn (safe: ignores text inputs & sticker dragging)
(() => {
  const area = document.getElementById('bookZoomOuter');
  if (!area) return;
  let sx = 0, sy = 0, tracking = false;
  area.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) { tracking = false; return; }
    if (e.target.closest('input, textarea, select, button, .placed-sticker, .sticker-drawer-grid')) { tracking = false; return; }
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; tracking = true;
  }, { passive: true });
  area.addEventListener('touchend', e => {
    if (!tracking || !e.changedTouches.length) return;
    tracking = false;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.6) {
      turnPageBy(dx < 0 ? 1 : -1);
    }
  }, { passive: true });
})();
document.querySelectorAll('[data-screen-jump]').forEach(el => el.addEventListener('click', () => showScreen(el.dataset.screenJump)));
document.querySelectorAll('[data-year-sub]').forEach(b => b.addEventListener('click', () => switchYearSub(b.dataset.yearSub)));
document.querySelectorAll('[data-book-sub]').forEach(b => b.addEventListener('click', () => switchBookSub(b.dataset.bookSub)));

document.getElementById('zoomFitBtn').addEventListener('click', () => { zoomMode = 'fit'; applyBookZoom(); });
document.getElementById('zoomOutBtn').addEventListener('click', () => { zoomMode = 'manual'; manualZoom = Math.max(0.54, +(currentAppliedZoom - 0.1).toFixed(2)); applyBookZoom(); });
document.getElementById('zoomInBtn').addEventListener('click', () => { zoomMode = 'manual'; manualZoom = Math.min(1.15, +(currentAppliedZoom + 0.1).toFixed(2)); applyBookZoom(); });

document.getElementById('replayCurtainBtn').addEventListener('click', triggerArchiveCurtains);
document.getElementById('editModeBtn').addEventListener('click', () => toggleEditMode());
document.getElementById('sampleToggleBtn').addEventListener('click', () => { document.getElementById('helpPopover').classList.remove('open'); toggleSampleMode(); });
document.getElementById('helpMenuBtn').addEventListener('click', e => {
  e.stopPropagation();
  document.getElementById('helpPopover').classList.toggle('open');
});
document.addEventListener('click', e => {
  const pop = document.getElementById('helpPopover');
  if (pop && !e.target.closest('.help-menu-wrap')) pop.classList.remove('open');
});
document.getElementById('exitSampleTopBtn').addEventListener('click', () => toggleSampleMode(false));
document.querySelectorAll('[data-owner-theme]').forEach(btn => btn.addEventListener('click', () => {
  ownerPreviewTheme = btn.dataset.ownerTheme;
  document.querySelectorAll('[data-owner-theme]').forEach(b => b.classList.toggle('is-active', b === btn));
  renderThemeAndFooters();
}));
document.getElementById('openGuideBtn').addEventListener('click', () => { document.getElementById('helpPopover').classList.remove('open'); openGuide(); });
document.getElementById('closeGuideBtn').addEventListener('click', closeGuide);
document.getElementById('guideModal').addEventListener('click', e => { if (e.target.id === 'guideModal') closeGuide(); });
document.getElementById('guidePrevBtn').addEventListener('click', () => { if (guideStep > 1) { guideStep--; renderGuide(); } });
document.getElementById('guideNextBtn').addEventListener('click', () => { if (guideStep < 5) { guideStep++; renderGuide(); } else { closeGuide(); showScreen('year'); } });

document.getElementById('stickerToggleBtn').addEventListener('click', () => {
  if (isSampleMode) return;
  const dr = document.getElementById('stickerDrawer'), open = !dr.classList.contains('open');
  dr.classList.toggle('open', open); document.getElementById('stickerToggleBtn').classList.toggle('is-active', open);
  if (open && !isEditMode) { isEditMode = true; renderEverything(); }
  if (open && (currentScreen==='cover'||currentScreen==='index'||currentScreen==='back')) showScreen('year');
});
document.getElementById('closeStickerDrawerBtn').addEventListener('click', () => {
  document.getElementById('stickerDrawer').classList.remove('open');
  document.getElementById('stickerToggleBtn').classList.remove('is-active');
});

document.getElementById('closeAuthBtn').addEventListener('click', closeAuthModal);
document.getElementById('authModal').addEventListener('click', e => { if (e.target.id === 'authModal') closeAuthModal(); });
document.getElementById('authTabLogin').addEventListener('click', () => { authMode='login'; updateAuthModalTabs(); });
document.getElementById('authTabSignup').addEventListener('click', () => { authMode='signup'; updateAuthModalTabs(); });
document.getElementById('authForm').addEventListener('submit', async e => {
  e.preventDefault(); if (!supabase) return;
  const email = document.getElementById('authEmail').value.trim(), password = document.getElementById('authPassword').value;
  const msg = document.getElementById('authMessage'), btn = document.getElementById('authSubmitBtn');
  msg.textContent=''; msg.className='auth-msg'; btn.disabled=true;
  try {
    if (authMode==='login') {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) { msg.textContent=translateAuthError(error.message); msg.classList.add('is-error'); } else closeAuthModal();
    } else {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) { msg.textContent=translateAuthError(error.message); msg.classList.add('is-error'); }
      else if (data.session) closeAuthModal();
      else { msg.textContent='確認メールを送信しました。リンクを開いてログインしてください。'; msg.classList.add('is-ok'); }
    }
  } finally { btn.disabled=false; }
});

const bindSlider = (id, key) => document.getElementById(id).addEventListener('input', e => {
  userPlan.cover[key] = Number(e.target.value);
  if (key==='frameScale') document.documentElement.style.setProperty('--frame-scale', e.target.value+'%');
  else if (customFloralUrl) applyFloralCover(customFloralUrl);
  scheduleSave();
});
bindSlider('frameScaleRange','frameScale'); bindSlider('topTrimRange','topTrimPct'); bindSlider('bottomTrimRange','bottomTrimPct');
bindSlider('leftTrimRange','leftTrimPct'); bindSlider('rightTrimRange','rightTrimPct'); bindSlider('eraserSizeRange','eraserPct');
document.getElementById('colorizeFrameCheck').addEventListener('change', e => { userPlan.cover.colorizeFrame = e.target.checked; if (customFloralUrl) applyFloralCover(customFloralUrl); scheduleSave(); });
document.getElementById('mirrorFrameCheck').addEventListener('change', e => { userPlan.cover.mirrorFrame = e.target.checked; if (customFloralUrl) applyFloralCover(customFloralUrl); scheduleSave(); });

document.getElementById('lambFileInput').addEventListener('change', e => { const f=e.target.files[0]; if(!f)return; extractInkMaskFromFile(f, async m=>{rawLambMask=m;await dbSet(LAMB_KEY,m);renderCoverAndBack();renderAllArtworkWithTheme();}); });
document.getElementById('floralUploadBtn').addEventListener('click', () => document.getElementById('floralFileInput').click());
document.getElementById('floralFileInput').addEventListener('change', e => {
  const f=e.target.files[0]; if(!f)return; const r=new FileReader();
  r.onload=ev=>{const im=new Image();im.onload=async()=>{const s=Math.min(1,960/im.height),c=document.createElement('canvas');c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);c.getContext('2d').drawImage(im,0,0,c.width,c.height);customFloralUrl=c.toDataURL('image/png');await dbSet(FLORAL_KEY,customFloralUrl);applyFloralCover(customFloralUrl);};im.src=ev.target.result;}; r.readAsDataURL(f);
});
document.getElementById('curtainUploadBtn').addEventListener('click', () => document.getElementById('curtainFileInput').click());
document.getElementById('curtainFileInput').addEventListener('change', e => {
  const f=e.target.files[0]; if(!f)return; const r=new FileReader();
  r.onload=ev=>{const im=new Image();im.onload=async()=>{const s=Math.min(1,960/im.height),c=document.createElement('canvas');c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);c.getContext('2d').drawImage(im,0,0,c.width,c.height);customCurtainUrl=c.toDataURL('image/png');await dbSet(CURTAIN_KEY,customCurtainUrl);applyArchiveCurtains(customCurtainUrl);};im.src=ev.target.result;}; r.readAsDataURL(f);
});
document.getElementById('wallpaperUploadBtn').addEventListener('click', () => document.getElementById('wallpaperFileInput').click());
document.getElementById('wallpaperFileInput').addEventListener('change', e => { const f=e.target.files[0]; if(!f)return; extractInkMaskFromFile(f, async m=>{customWallpaperMask=m;await dbSet(WALLPAPER_KEY,m);applyWallpaperMask();}); });

document.getElementById('customStickerInput').addEventListener('change', e => {
  const f=e.target.files[0]; e.target.value=''; if(!f)return; const r=new FileReader();
  r.onload=async ev=>{
    const cu=await removeStickerBackground(ev.target.result,true);
    if(supabase&&currentUser){setSaveStatus('シールを保存中…');const blob=await(await fetch(cu)).blob(),p=`${currentUser.id}/sticker-${Date.now()}-${Math.random().toString(36).slice(2,6)}.png`;const{error}=await supabase.storage.from('plan-photos').upload(p,blob,{contentType:'image/png',upsert:true});if(error){addStickerToCurrentPage(cu);return;}setSaveStatus('シールを追加しました',true);addStickerToCurrentPage(supabase.storage.from('plan-photos').getPublicUrl(p).data.publicUrl);}
    else addStickerToCurrentPage(cu);
  }; r.readAsDataURL(f);
});

document.getElementById('photoUploadInput').addEventListener('change', e => {
  const f=e.target.files[0]; e.target.value=''; if(!f||!activePhotoCallback)return;
  const cb=activePhotoCallback; activePhotoCallback=null; const r=new FileReader();
  r.onload=ev=>{const im=new Image();im.onload=()=>{const s=Math.min(1,1080/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);c.getContext('2d').drawImage(im,0,0,c.width,c.height);
    if(supabase&&currentUser){setSaveStatus('写真をアップロード中…');c.toBlob(async blob=>{if(!blob)return;const p=`${currentUser.id}/photo-${Date.now()}-${Math.random().toString(36).slice(2,6)}.jpg`;const{error}=await supabase.storage.from('plan-photos').upload(p,blob,{contentType:'image/jpeg',upsert:true});if(error){setSaveStatus('写真アップ失敗');alert('写真のアップロードに失敗しました。');return;}setSaveStatus('写真を保存しました',true);cb(supabase.storage.from('plan-photos').getPublicUrl(p).data.publicUrl);},'image/jpeg',0.84);}
    else cb(c.toDataURL('image/jpeg',0.84));
  };im.src=ev.target.result;}; r.readAsDataURL(f);
});

document.getElementById('exportJsonBtn').addEventListener('click', () => { const b=new Blob([JSON.stringify(userPlan,null,2)],{type:'application/json'}),u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=`master-plan-${userPlan.cover.year||'2027'}.json`;a.click();URL.revokeObjectURL(u); });
document.getElementById('importJsonBtn').addEventListener('click', () => document.getElementById('jsonImportInput').click());
document.getElementById('jsonImportInput').addEventListener('change', e => {
  const f=e.target.files[0]; e.target.value=''; if(!f)return; const r=new FileReader();
  r.onload=async ev=>{try{const p=JSON.parse(ev.target.result);if(!p||!p.year||!p.months||!p.book){alert('マスタープランのJSONファイルではないようです。');return;}userPlan=normalizePlan(p);userPlan.onboardingDone=true;isSampleMode=false;scheduleSave();showOnboardingIfNeeded();renderEverything();}catch{alert('JSONファイルの読み込みに失敗しました。');}}; r.readAsText(f);
});

async function initApp() {
  buildAmbientStars();
  buildStickerDrawer();
  const saved = await dbGet(PLAN_KEY);
  if (saved && typeof saved === 'object' && saved.year) userPlan = normalizePlan(saved);
  customFloralUrl = DEFAULT_ART.frame;
  customCurtainUrl = DEFAULT_ART.curtain;
  rawLambMask = (await dbGet(LAMB_KEY)) || '';
  if (!rawLambMask) extractInkMaskFromSrc(DEFAULT_ART.lamb, m => { if (m) { rawLambMask = m; renderCoverAndBack(); renderAllArtworkWithTheme(); } });
  customWallpaperMask = (await dbGet(WALLPAPER_KEY)) || '';
  if (!customWallpaperMask) extractInkMaskFromSrc(DEFAULT_ART.wallpaper, m => { if (m) { customWallpaperMask = m; applyWallpaperMask(); } });
  renderEverything();
  showOnboardingIfNeeded();

  const vp = document.getElementById('bookViewport');
  if (vp && typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => applyBookZoom()).observe(vp);
  }

  if (supabase) {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) {
      currentUser = session.user;
      lastLoadedUserId = session.user.id;
      await loadCloudPlanForUser(session.user);
    }
    supabase.auth.onAuthStateChange(async (_event, session) => {
      const nextUser = session?.user || null;
      const changed = (nextUser?.id || null) !== lastLoadedUserId;
      currentUser = nextUser;
      if (nextUser && changed) {
        lastLoadedUserId = nextUser.id;
        await loadCloudPlanForUser(nextUser);
      } else if (!nextUser) {
        lastLoadedUserId = null;
        renderEverything();
      } else {
        updateModeUI();
      }
    });
  }
}

initApp();