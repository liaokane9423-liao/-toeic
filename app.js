/* 多益練習：獨立網頁版。進度存在 localStorage，不連任何伺服器。 */
{
const D = window.DATA;
const main = document.getElementById('main');
const nav = document.getElementById('nav');
const toastEl = document.getElementById('toast');
const KEY = 'toeic-app-v1';
const LET = 'ABCD';
const IV = [0, 1, 2, 4, 7, 15, 30, 60]; // 單字複習間隔（天）
const VER = '2026-12-26b'; // 改版時跟 sw.js 的 VERSION 一起換
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const dnum = s => { const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
const dstr = n => { const d = new Date(n * 864e5); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); };
const today = () => ymd();
const tn = () => dnum(today());
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pct = (c, t) => t ? Math.round(c / t * 100) : 0;
const ITEM = {};
for (const [p, part] of Object.entries(D.parts)) part.items.forEach(it => { ITEM[it.id] = { p, it }; });
const LPARTS = ['p1', 'p2', 'p3', 'p4'], RPARTS = ['p5', 'p6', 'p7'];
const ICON_PLAY = '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="23" fill="#fff"/><path d="M19 15l15 9-15 9z" fill="#2541d4"/></svg>';
const ICON_SPK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/></svg>';

/* ---------- 狀態與儲存 ---------- */
const defaults = () => ({ v: 1, u: 0, set: { exam: '', target: 0, nw: 10, rate: 0.9, goal: 20 }, srs: {}, days: {}, ps: {}, seen: {}, wrong: {}, fixed: {}, recent: { L: [], R: [] }, mocks: [] });
let S = defaults(), saveOk = true;
try { const raw = localStorage.getItem(KEY); if (raw) S = clean(JSON.parse(raw)); } catch (e) { }
/* 進度只存在這台裝置，不會上傳。S.u：最後一次改動的時間。S.bk：上次備份的時間。 */
function save() {
  S.u = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(S)); saveOk = true; }
  catch (e) { if (saveOk) toast('這台裝置存不進進度，請先備份'); saveOk = false; }
}

/* ---------- 備份與還原 ----------
   備份碼 = "TOEIC1." + 進度 JSON 的 base64url。還原是逐項合併，不會蓋掉手機上比較新的進度。 */
const MARK = 'TOEIC1.';
function encode(x) {
  const b = new TextEncoder().encode(JSON.stringify(x)); let s = '';
  for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096));
  return MARK + btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/* 看不懂就回傳 null */
function decode(text) {
  try {
    let t = String(text).trim();
    if (t[0] !== '{') {
      const m = t.replace(/\s+/g, '').match(/TOEIC1\.([\w-]+)/); if (!m) return null;
      t = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
    }
    const x = JSON.parse(t);
    return x && x.v === 1 && typeof x.srs === 'object' && typeof x.days === 'object' ? clean(x) : null;
  } catch (e) { return null; }
}
/* 只留下認得的欄位和合理的數字，壞掉的備份不會弄壞畫面 */
function clean(x) {
  const d = defaults(), o = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, arr = v => Array.isArray(v) ? v : [];
  const num = (v, lo, hi, def) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi ? v : def;
  const int = (v, hi = 1e15) => Math.floor(num(v, 0, hi, 0));
  const has = (x, k) => Object.prototype.hasOwnProperty.call(x, k);
  const isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(s);
  const each = (src, ok, f) => { const r = {}; for (const [k, v] of Object.entries(o(src))) if (ok(k)) r[k] = f(v); return r; };
  const isQ = q => { const [id, k] = q.split('#'); return has(ITEM, id) && has(ITEM[id].it.qs, k); };
  const s = o(x.set), rc = o(x.recent);
  return {
    v: 1, u: int(x.u), bk: int(x.bk),
    set: { exam: isDay(s.exam) ? s.exam : '', target: int(s.target, 990), nw: num(s.nw, 1, 100, d.set.nw), rate: num(s.rate, 0.5, 1.5, d.set.rate), goal: num(s.goal, 1, 500, d.set.goal) },
    srs: each(x.srs, i => /^\d+$/.test(i) && has(D.words, i), v => [int(arr(v)[0], IV.length - 1), int(arr(v)[1], 1e6), int(arr(v)[2])]),
    days: each(x.days, isDay, v => ({ q: int(o(v).q), c: int(o(v).c), w: int(o(v).w), n: int(o(v).n) })),
    ps: each(x.ps, p => has(D.parts, p), v => [int(arr(v)[0]), int(arr(v)[1])]),
    seen: each(x.seen, i => has(ITEM, i), v => int(v)),
    wrong: each(x.wrong, isQ, v => ({ n: int(o(v).n), t: int(o(v).t) })),
    fixed: each(x.fixed, isQ, v => int(v)),
    recent: { L: arr(rc.L).slice(-60).map(v => v ? 1 : 0), R: arr(rc.R).slice(-60).map(v => v ? 1 : 0) },
    mocks: arr(x.mocks).map(o).filter(m => isDay(m.d)).slice(-50).map(m => ({ d: m.d, l: int(m.l, 495), r: int(m.r, 495), lc: int(m.lc), lt: int(m.lt), rc: int(m.rc), rt: int(m.rt), m: int(m.m) })),
  };
}
const started = x => !!(Object.keys(x.srs).length || Object.keys(x.days).length || x.mocks.length);
function mergeState(a, b) {
  const [N, O] = a.u >= b.u ? [a, b] : [b, a]; // 設定、最近答題用比較新的那份
  const out = clean(JSON.parse(JSON.stringify(N)));
  if (!started(N)) { out.set = { ...O.set }; out.recent = O.recent; } // 剛裝好還沒開始用：整組設定照舊的
  if (!out.set.exam) out.set.exam = O.set.exam || N.set.exam;
  if (!out.set.target) out.set.target = O.set.target || N.set.target;
  for (const i in O.srs) if (!out.srs[i] || O.srs[i][2] > out.srs[i][2]) out.srs[i] = O.srs[i]; // 複習次數多的比較新
  for (const d in O.days) { const x = O.days[d], y = out.days[d] || {}; out.days[d] = {}; for (const k of ['q', 'c', 'w', 'n']) out.days[d][k] = Math.max(x[k] || 0, y[k] || 0); }
  for (const p in O.ps) if (!out.ps[p] || O.ps[p][1] > out.ps[p][1]) out.ps[p] = O.ps[p];
  for (const i in O.seen) out.seen[i] = Math.max(O.seen[i], out.seen[i] || 0);
  for (const q in O.fixed) out.fixed[q] = Math.max(O.fixed[q], out.fixed[q] || 0);
  for (const q in O.wrong) if (!out.wrong[q] || O.wrong[q].t > out.wrong[q].t) out.wrong[q] = O.wrong[q];
  for (const q in out.wrong) if (out.fixed[q] >= out.wrong[q].t) delete out.wrong[q]; // 訂正得比答錯晚
  const have = new Set(out.mocks.map(m => JSON.stringify(m)));
  out.mocks = [...O.mocks.filter(m => !have.has(JSON.stringify(m))), ...out.mocks].sort((x, y) => x.d < y.d ? -1 : x.d > y.d ? 1 : 0).slice(-50);
  out.bk = Math.max(a.bk || 0, b.bk || 0);
  return out;
}
function restore(text) {
  const x = decode(text);
  if (!x) { toast('讀不懂這份備份，請確認整段都有貼到'); return false; }
  S = mergeState(S, x); save(); closeModal(); render();
  toast(`已帶入：單字 ${Object.keys(x.srs).length} 個、答題 ${Object.values(x.ps).reduce((n, v) => n + v[1], 0)} 題`);
  return true;
}
const backed = () => { S.bk = Date.now(); save(); };
const backupName = () => '多益練習備份-' + today() + '.txt';
function sheet(html) {
  closeModal();
  const m = document.createElement('div'); m.className = 'modal'; m.id = 'modal';
  m.innerHTML = `<div role="dialog" aria-modal="true" class="sheet">${html}</div>`;
  document.body.appendChild(m);
}
function openBackup() {
  sheet(`<h2>備份進度</h2><p class="note">換圖示或換手機前先備份。把備份碼貼到「備忘錄」，或存成檔案。</p>
  <textarea id="bkcode" readonly rows="4" aria-label="備份碼">${encode(S)}</textarea>
  <button class="btn wide" data-act="bk-copy">複製備份碼</button><button class="btn ghost wide" data-act="bk-file">存成檔案</button><button class="btn ghost wide" data-act="modal-no">關閉</button>`);
}
function openRestore() {
  sheet(`<h2>帶入進度</h2><p class="note">貼上備份碼，或選備份檔案。會跟現在的進度合併，不會蓋掉。</p>
  <textarea id="rscode" rows="4" placeholder="在這裡貼上備份碼" aria-label="備份碼" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></textarea>
  <button class="btn wide" data-act="rs-go">帶入</button><label class="btn ghost wide">選備份檔案<input id="rsfile" type="file" accept=".txt,.json,text/plain,application/json" class="vh"></label><button class="btn ghost wide" data-act="modal-no">關閉</button>`);
}
async function copyBackup() {
  const t = document.getElementById('bkcode');
  try { await navigator.clipboard.writeText(t.value); }
  catch (e) { t.focus(); t.setSelectionRange(0, t.value.length); let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { } if (!ok) { toast('請長按上面的備份碼，全選後複製'); return; } }
  backed(); toast('已複製，貼到備忘錄存起來');
}
async function fileBackup() {
  const text = encode(S), f = new File([text], backupName(), { type: 'text/plain' });
  if (navigator.canShare && navigator.canShare({ files: [f] })) {
    try { await navigator.share({ files: [f] }); backed(); toast('已備份'); } catch (e) { if (e.name !== 'AbortError') toast('存檔失敗，請改用複製備份碼'); }
    return;
  }
  const l = document.createElement('a'); l.href = URL.createObjectURL(f); l.download = f.name; document.body.appendChild(l); l.click(); l.remove();
  setTimeout(() => URL.revokeObjectURL(l.href), 10000); backed(); toast('已下載備份檔');
}

/* ---------- 離線與主畫面 ---------- */
const standalone = () => navigator.standalone === true || !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let offline = 'checking';
async function initOffline() {
  try {
    if (!('serviceWorker' in navigator)) { offline = 'no'; return; }
    await navigator.serviceWorker.register('sw.js');
    await navigator.serviceWorker.ready;
    offline = 'yes';
    if (standalone() && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
  } catch (e) { offline = 'no'; }
  finally { const n = document.getElementById('offnote'); if (n) n.textContent = offText(); }
}
const offText = () => offline === 'yes' ? '已存到這台裝置，沒網路也能開。' : offline === 'checking' ? '正在存到這台裝置…' : '還沒存到這台裝置，要有網路才能開。';

/* ---------- 每日紀錄 ---------- */
const day = () => (S.days[today()] = S.days[today()] || { q: 0, c: 0, w: 0, n: 0 });
const dayRec = s => S.days[s] || { q: 0, c: 0, w: 0, n: 0 };
function streak() {
  const act = n => { const r = S.days[dstr(n)]; return r && (r.q || r.w); };
  let n = tn(), k = 0;
  if (!act(n)) n--;
  while (act(n)) { k++; n--; }
  return k;
}
function record(p, qid, ok, fromWrong) {
  const sec = D.parts[p].sec;
  const a = S.ps[p] || [0, 0]; S.ps[p] = [a[0] + (ok ? 1 : 0), a[1] + 1];
  const r = S.recent[sec]; r.push(ok ? 1 : 0); if (r.length > 60) r.splice(0, r.length - 60);
  const d = day(); d.q++; if (ok) d.c++;
  if (!ok) S.wrong[qid] = { n: ((S.wrong[qid] && S.wrong[qid].n) || 0) + 1, t: Math.max(Date.now(), (S.fixed[qid] || 0) + 1) };
  else if (fromWrong && S.wrong[qid]) { S.fixed[qid] = Math.max(Date.now(), S.wrong[qid].t); delete S.wrong[qid]; }
}
const scale = acc => Math.max(5, Math.min(495, Math.round((5 + 490 * acc) / 5) * 5));
function est(sec) { const r = S.recent[sec]; if (r.length < 8) return null; return scale(r.reduce((a, b) => a + b, 0) / r.length); }

/* ---------- 單字間隔複習 ---------- */
const dueWords = () => { const t = tn(); return Object.keys(S.srs).filter(i => S.srs[i][1] <= t).map(Number); };
const learned = () => Object.keys(S.srs).length;
const mastered = () => Object.values(S.srs).filter(v => v[0] >= 4).length;
const newLeft = () => Math.max(0, Math.min(S.set.nw - dayRec(today()).n, D.words.length - learned()));
const newWords = k => D.words.filter(w => !(w.i in S.srs)).slice(0, k).map(w => w.i);
function grade(i, g) {
  const t = tn(); const isNew = !(i in S.srs);
  const v = isNew ? [0, t, 0] : [...S.srs[i]];
  if (g === 0) { v[0] = 0; v[1] = t; }
  else if (g === 1) { v[0] = Math.max(1, v[0]); v[1] = t + 1; }
  else { v[0] = Math.min(v[0] + 1, IV.length - 1); v[1] = t + IV[v[0]]; }
  v[2]++; S.srs[i] = v;
  const d = day(); d.w++; if (isNew) d.n++;
  save();
}

/* ---------- 語音 ---------- */
const syn = window.speechSynthesis;
let voices = [];
const loadVoices = () => { try { voices = syn.getVoices().filter(v => /^en/i.test(v.lang)); } catch (e) { voices = []; } };
if (syn) { loadVoices(); try { syn.addEventListener('voiceschanged', loadVoices); } catch (e) { } }
/* 挑自然的人聲：照順序優先，高品質（Premium / Enhanced）再優先；機器人、搞笑音效類的聲音一律不用 */
const BAD = /\b(eddy|reed|flo|rocko|sandy|shelley|grandma|grandpa|fred|albert|zarvox|bahh|bells|boing|bubbles|cellos|wobble|jester|organ|superstar|trinoids|whisper|ralph|kathy|junior|princess|hysterical|deranged)\b|good news|bad news/i;
const FEMP = ['samantha', 'ava', 'allison', 'susan', 'zoe', 'nicky', 'jenny', 'aria', 'google us english', 'karen', 'moira', 'tessa', 'serena', 'victoria', 'zira'];
const MALP = ['aaron', 'nathan', 'evan', 'tom', 'alex', 'daniel', 'guy', 'david', 'oliver', 'arthur', 'rishi'];
function bestOf(list, pref) {
  let best = null, bs = Infinity;
  for (const v of list) {
    const n = v.name.toLowerCase(), i = pref.findIndex(x => n.includes(x));
    if (i < 0) continue;
    const sc = i + (/premium/.test(n) ? -40 : /enhanced/.test(n) ? -25 : 0) + (/en[-_]US/i.test(v.lang) ? 0 : 15);
    if (sc < bs) { bs = sc; best = v; }
  }
  return best;
}
function pickVoice(g) {
  const ok = voices.filter(v => !BAD.test(v.name));
  if (!ok.length) return null; // 只剩怪聲音時交給系統預設的英文聲音
  const fem = bestOf(ok, FEMP) || ok.find(v => /en[-_]US/i.test(v.lang)) || ok[0];
  if (g === 'M') return bestOf(ok, MALP) || fem; // 沒有自然的男聲就用清楚的女聲
  return fem;
}
/* 一句一句念，句子之間停頓 gap 毫秒（以前全部排進佇列，選項會黏在一起聽不清楚） */
let speakRun = 0;
const hush = () => { speakRun++; try { syn && syn.cancel(); } catch (e) { } };
function speak(segs, rate) {
  if (!syn || typeof SpeechSynthesisUtterance === 'undefined') { toast('這個瀏覽器沒有語音朗讀，請改用 Safari 或 Chrome'); return false; }
  if (!voices.length) loadVoices();
  hush();
  const run = speakRun, fv = pickVoice('W');
  let k = 0;
  const one = () => {
    if (run !== speakRun || k >= segs.length) return;
    const [t, g, gap] = segs[k++];
    const u = new SpeechSynthesisUtterance(t);
    const v = pickVoice(g);
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US';
    u.rate = rate || S.set.rate;
    u.pitch = g === 'M' && (!v || v === fv) ? 0.9 : 1;
    let done = false, safety = 0;
    const go = () => { if (done) return; done = true; clearTimeout(safety); if (run === speakRun) setTimeout(one, gap == null ? 500 : gap); };
    u.onend = go; u.onerror = go;
    safety = setTimeout(go, 2500 + t.length * 110 / u.rate);
    syn.speak(u);
  };
  one();
  return true;
}
const sayWord = i => speak([[D.words[i].w, 'W']], Math.min(1, S.set.rate));

/* ---------- 共用 UI ---------- */
let toastT;
function toast(t) { toastEl.textContent = t; toastEl.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 2600); }
let confirmFn = null;
function ask(text, okLabel, fn) {
  confirmFn = fn;
  const m = document.createElement('div'); m.className = 'modal'; m.id = 'modal';
  m.innerHTML = `<div role="dialog" aria-modal="true"><p>${esc(text)}</p><div class="acts"><button class="btn ghost" data-act="modal-no">取消</button><button class="btn acc" data-act="modal-yes">${esc(okLabel)}</button></div></div>`;
  document.body.appendChild(m);
  m.querySelector('[data-act=modal-yes]').focus();
}
const closeModal = () => { const m = document.getElementById('modal'); if (m) m.remove(); };

/* ---------- 畫面狀態 ---------- */
let view = 'home';
let ov = null; // 覆蓋畫面：{k:'session'|'cards'|'quiz'|'result'|'mockres', ...}
let vfilter = { topic: '全部', q: '' };
const busy = () => !!ov;
const daysLeft = () => S.set.exam ? dnum(S.set.exam) - tn() : null;

function partAcc(p) { const a = S.ps[p]; return a && a[1] ? a[0] / a[1] : -1; }
function weakest(parts) { return parts.slice().sort((a, b) => partAcc(a) - partAcc(b))[0]; }

function phase() {
  if (daysLeft() == null) return ['先設定考試日期', '到「紀錄」填考試日期和目標分數，這裡會照剩下的時間告訴你該練什麼。'];
  const wk = Math.ceil(daysLeft() / 7);
  if (daysLeft() < 0) return ['考完了嗎？', '到「紀錄」把考試日期改成下一次就好。'];
  if (wk > 16) return ['打底期：單字＋Part 1、2、5', '每天 10 個新字和複習，聽力先練照片和應答，閱讀先練句子填空的文法。'];
  if (wk > 6) return ['加強期：長對話和長閱讀', '單字照常，重心移到 Part 3、4、6、7，抓關鍵字和同義換句。'];
  return ['衝刺期：模考＋錯題', '每週至少一次迷你模考，其他時間把錯題本清空。'];
}

/* ---------- 今天 ---------- */
function vHome() {
  const dl = daysLeft(), L = est('L'), R = est('R');
  const tot = L != null && R != null ? L + R : null;
  const due = dueWords().length, nl = newLeft();
  const d = dayRec(today());
  const goalPct = Math.min(100, pct(d.q, S.set.goal));
  const wl = weakest(LPARTS), wr = weakest(RPARTS);
  const ph = phase();
  const bars = [];
  let mx = 1;
  for (let k = 6; k >= 0; k--) { const s = dstr(tn() - k); const r = dayRec(s); bars.push([s, r.q + r.w]); mx = Math.max(mx, r.q + r.w); }
  const wkday = '日一二三四五六';
  const goalS = S.set.target, gpos = Math.min(100, goalS / 990 * 100);
  const wordsDone = (d.w > 0 && due === 0 && nl === 0);
  return `<div class="hero">
  <div class="hrow"><div><small>距離多益考試</small>${dl == null ? '<div style="margin-top:8px"><a class="pill" href="#me">設定考試日期</a></div>' : `<div class="big">${dl >= 0 ? dl : 0}<span style="font-size:22px;font-weight:700"> 天</span></div><small class="num">${esc(S.set.exam.replace(/-/g, '/'))}</small>`}</div>
  <div class="pill">連續 ${streak()} 天</div></div>
  <div class="gauge"><div class="hrow"><b>預估分數</b><span class="num" style="font-size:28px;font-weight:800">${tot != null ? tot : '—'}${goalS ? `<span style="font-size:15px;font-weight:500"> / 目標 ${goalS}</span>` : ''}</span></div>
  <div class="gbar"><i style="width:${tot != null ? Math.min(100, tot / 990 * 100) : 0}%"></i>${goalS ? `<b style="left:${gpos}%"></b>` : ''}</div>
  <div class="gl"><span>${tot != null ? `聽力 ${L}・閱讀 ${R}` : '聽力、閱讀各答 8 題以上就能估分'}</span><span>粗估</span></div></div>
  </div>
  ${intro()}
  <section><h2>今天要做的</h2><div class="panel">
   <div class="task"><span class="check ${wordsDone ? 'done' : ''}">${wordsDone ? '✓' : '1'}</span><div class="t"><b>單字：複習 ${due} 個、新字 ${nl} 個</b><span>間隔複習，忘記的會很快再出現</span></div><button class="btn" data-act="cards" ${due + nl ? '' : 'disabled'}>開始</button></div>
   <div class="task"><span class="check">2</span><div class="t"><b>聽力：${D.parts[wl].n} ${D.parts[wl].zh}</b><span>${partAcc(wl) < 0 ? '還沒練過' : '你目前最弱的聽力題型，答對率 ' + Math.round(partAcc(wl) * 100) + '%'}</span></div><button class="btn ghost" data-act="part" data-p="${wl}">練習</button></div>
   <div class="task"><span class="check">3</span><div class="t"><b>閱讀：${D.parts[wr].n} ${D.parts[wr].zh}</b><span>${partAcc(wr) < 0 ? '還沒練過' : '你目前最弱的閱讀題型，答對率 ' + Math.round(partAcc(wr) * 100) + '%'}</span></div><button class="btn ghost" data-act="part" data-p="${wr}">練習</button></div>
   <div style="margin-top:6px"><div class="gl" style="opacity:1;color:var(--mut)"><span>今天答題 ${d.q} / ${S.set.goal}</span><span>${goalPct}%</span></div><div class="track" style="margin-top:6px"><i style="width:${goalPct}%"></i></div></div>
  </div></section>
  <section><h2>${esc(ph[0])}</h2><p style="margin:0;color:var(--mut)">${esc(ph[1])}</p></section>
  <section><h2>這 7 天</h2><div class="bars">${bars.map(([s, v], k) => `<div class="${k === 6 ? 'today' : ''}"><span class="num">${v || ''}</span><i style="height:${Math.max(3, v / mx * 100)}%"></i>${k === 6 ? '今天' : wkday[new Date(dnum(s) * 864e5).getUTCDay()]}</div>`).join('')}</div><p class="note">單字次數＋答題數</p></section>
  <section><h2>各題型答對率</h2>${partRows()}</section>
  ${syncNote()}`;
}
/* 第一次打開時的提示；在 Safari 裡先提醒加到主畫面，因為兩邊的進度是分開的 */
function intro() {
  const install = isIOS && !standalone(), fresh = !started(S);
  if (!install && !fresh) return '';
  return `<section><div class="panel">${install ? '<b>先加到主畫面再開始用</b><p style="margin:4px 0 0;color:var(--mut)">點「分享」，再點「加入主畫面」。Safari 裡的進度跟主畫面那個是分開的。</p>' : '<b>有以前的進度嗎？</b><p style="margin:4px 0 12px;color:var(--mut)">貼上備份碼就能接著練。沒有的話直接開始就好。</p><button class="btn" data-act="restore">帶入進度</button>'}</div></section>`;
}
function partRows() {
  const wl = weakest(LPARTS), wr = weakest(RPARTS);
  return Object.entries(D.parts).map(([p, pt]) => { const a = S.ps[p]; const v = a && a[1] ? pct(a[0], a[1]) : null;
    return `<div class="prow ${(p === wl || p === wr) && v != null ? 'weak' : ''}"><span>${pt.n}<br><small>${pt.zh}</small></span><div class="track"><i style="width:${v || 0}%"></i></div><span class="num">${v != null ? v + '%' : '—'}</span></div>`; }).join('');
}
const syncNote = () => `<p class="note" style="margin-top:24px">${saveOk ? '進度只存在這台裝置，不會上傳。' : '這台裝置存不進進度，請先備份。'}</p>`;

/* ---------- 單字 ---------- */
function vVocab() {
  const due = dueWords().length, nl = newLeft();
  const topics = ['全部', '學過的', ...D.topics.map(t => t[0])];
  const q = vfilter.q.trim().toLowerCase();
  const list = D.words.filter(w => (vfilter.topic === '全部' || (vfilter.topic === '學過的' ? w.i in S.srs : w.t === vfilter.topic)) && (!q || w.w.toLowerCase().includes(q) || w.zh.includes(q)));
  return `<div class="top"><h1>單字</h1></div>
  <div class="stats"><div class="stat"><b>${learned()}</b><span>已學 / ${D.words.length}</span></div><div class="stat"><b>${mastered()}</b><span>已熟記</span></div><div class="stat"><b>${due}</b><span>今天待複習</span></div></div>
  <section style="margin-top:16px;display:grid;gap:10px"><button class="btn wide" data-act="cards" ${due + nl ? '' : 'disabled'}>背今天的單字（${due + nl} 張）</button>
  <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px"><button class="btn ghost" data-act="quiz" data-k="zh">看英文選意思</button><button class="btn ghost" data-act="quiz" data-k="ear">聽發音選意思</button></div>
  ${due + nl ? '' : '<p class="note" style="margin:0">今天的單字都背完了，想多背可以到「紀錄」把每天新字調多。</p>'}</section>
  <section><h2>單字表</h2><div class="chips">${topics.map(t => `<button class="chip ${vfilter.topic === t ? 'on' : ''}" data-act="topic" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div>
  <input id="wsearch" class="search" type="search" placeholder="搜尋英文或中文" value="${esc(vfilter.q)}" autocomplete="off">
  <div id="wlist">${wordRows(list)}</div></section>`;
}
function wordRows(list) {
  if (!list.length) return '<p class="note">沒有符合的單字。</p>';
  return list.map(w => { const b = w.i in S.srs ? S.srs[w.i][0] : -1;
    return `<button class="row" data-act="sayw" data-i="${w.i}"><div class="mid"><div class="w">${esc(w.w)} <span class="z">${esc(w.p)}</span></div><div class="z">${esc(w.zh)}</div></div><div class="dots" aria-label="熟練度">${[1, 2, 3, 4, 5].map(k => `<i class="${b >= k ? 'on' : ''}"></i>`).join('')}</div></button>`; }).join('');
}

/* 單字卡 */
function startCards() {
  const due = shuffle(dueWords()), nw = newWords(newLeft());
  const queue = [...due, ...nw];
  if (!queue.length) { toast('今天的單字都完成了'); return; }
  ov = { k: 'cards', queue, done: 0, total: queue.length, flip: false, again: 0 };
  render(); sayWord(queue[0]);
}
function vCards() {
  const o = ov, i = o.queue[0], w = D.words[i];
  const isNew = !(i in S.srs);
  return `<div class="sbar"><button class="x" data-act="exit">結束</button><div class="ttl">單字卡 <span class="num">${o.done} / ${o.total}</span><div class="prog"><i style="width:${pct(o.done, o.total)}%"></i></div></div></div>
  <div class="fc ${o.flip ? 'flip' : ''}"><div class="fcin">
   <div class="face front" data-act="flip" role="button" tabindex="0" aria-label="翻面"><span class="tag" style="color:#fff;opacity:.8">${isNew ? '新單字' : '複習'}・${esc(w.t)}</span><div class="w">${esc(w.w)}</div><div class="en" style="opacity:.85">${esc(w.p)}</div><button class="say" data-act="sayw" data-i="${i}">${ICON_SPK}發音</button><small style="opacity:.75">點卡片看意思</small></div>
   <div class="face back" data-act="flip" role="button" tabindex="0" aria-label="翻回正面"><div class="w en" style="font-weight:800;font-size:22px;color:var(--pri)">${esc(w.w)}</div><div class="z">${esc(w.zh)}</div><div class="exs">${esc(w.ex)}</div><button class="say" data-act="sayex" data-i="${i}">${ICON_SPK}聽例句</button></div>
  </div></div>
  ${o.flip ? `<div class="grade"><button class="g0" data-act="grade" data-g="0">不會</button><button data-act="grade" data-g="1">有點模糊</button><button class="g2" data-act="grade" data-g="2">記得</button></div><p class="note" style="text-align:center">「不會」的卡等一下會再出現</p>` : `<button class="btn wide" data-act="flip">翻面看意思</button>`}`;
}
function doGrade(g) {
  const o = ov, i = o.queue.shift();
  grade(i, g);
  if (g === 0) { o.queue.splice(Math.min(3, o.queue.length), 0, i); }
  else o.done++;
  o.flip = false;
  if (!o.queue.length) { ov = { k: 'result', title: '單字完成', big: o.total, unit: '個單字', sub: '明天回來複習到期的卡片，記憶會更牢。', again: null }; render(); return; }
  render(); sayWord(o.queue[0]);
}

/* 單字測驗 */
function startQuiz(kind) {
  let pool = Object.keys(S.srs).map(Number);
  if (pool.length < 8) pool = D.words.slice(0, 40).map(w => w.i);
  const pick = shuffle(pool.slice()).slice(0, 10);
  const list = pick.map(i => { const others = shuffle(D.words.filter(w => w.i !== i && w.zh !== D.words[i].zh).map(w => w.i)).slice(0, 3); const opts = shuffle([i, ...others]); return { i, opts, a: opts.indexOf(i) }; });
  ov = { k: 'quiz', kind, list, n: 0, right: 0, picked: null };
  render(); if (kind === 'ear') sayWord(list[0].i);
}
function vQuiz() {
  const o = ov, it = o.list[o.n], w = D.words[it.i];
  const ans = o.picked != null;
  return `<div class="sbar"><button class="x" data-act="exit">結束</button><div class="ttl">${o.kind === 'ear' ? '聽發音選意思' : '看英文選意思'} <span class="num">${o.n + 1} / ${o.list.length}</span><div class="prog"><i style="width:${pct(o.n, o.list.length)}%"></i></div></div></div>
  ${o.kind === 'ear' ? `<button class="play" data-act="sayw" data-i="${it.i}">${ICON_PLAY}<div><b>再聽一次</b><br><small>${ans ? esc(w.w) : '聽完選出中文意思'}</small></div></button>` : `<div class="passage" style="text-align:center;font-size:32px;font-weight:800;white-space:normal">${esc(w.w)}<div class="note" style="font-size:14px;font-weight:400">${esc(w.p)}</div></div>`}
  <div class="qb">${it.opts.map((i, k) => `<button class="opt ${ans ? (k === it.a ? 'ok' : k === o.picked ? 'no' : '') : ''}" data-act="qpick" data-k="${k}" ${ans ? 'disabled' : ''}><span class="l">${LET[k]}</span><span>${esc(D.words[i].zh)}</span></button>`).join('')}
  ${ans ? `<div class="ex ${o.picked === it.a ? 'ok' : 'no'}"><b>${o.picked === it.a ? '答對了' : '再記一下'}</b><span class="en">${esc(w.w)}</span>：${esc(w.zh)}<br><span class="en">${esc(w.ex)}</span></div>` : ''}</div>
  ${ans ? `<div class="foot"><button class="btn wide" data-act="qnext">${o.n + 1 < o.list.length ? '下一題' : '看結果'}</button></div>` : ''}`;
}

/* ---------- 題目練習 ---------- */
function pickItems(p, k) { const it = shuffle(D.parts[p].items.slice()); it.sort((a, b) => (S.seen[a.id] || 0) - (S.seen[b.id] || 0)); return it.slice(0, k); }
const unitsOf = (p, items) => items.map(it => ({ p, it, qi: it.qs.map((_, i) => i) }));
const isL = p => D.parts[p].sec === 'L';
function startSession(mode, title, units, extra) {
  if (!units.length) { toast('目前沒有題目'); return; }
  ov = { k: 'session', mode, title, units, u: 0, ans: {}, played: {}, start: Date.now(), ...extra };
  render(); autoPlay();
}
function startPart(p) { startSession('practice', D.parts[p].n + ' ' + D.parts[p].zh, unitsOf(p, pickItems(p, D.parts[p].set)), { part: p }); }
function startWrong() {
  const ids = Object.keys(S.wrong).filter(q => ITEM[q.split('#')[0]]);
  const g = {};
  ids.forEach(q => { const [id, k] = q.split('#'); (g[id] = g[id] || []).push(+k); });
  const units = shuffle(Object.keys(g)).slice(0, 12).map(id => ({ p: ITEM[id].p, it: ITEM[id].it, qi: g[id].sort() }));
  units.sort((a, b) => a.p.localeCompare(b.p));
  startSession('wrong', '錯題本', units);
}
function startMock() {
  const plan = [['p1', 3], ['p2', 7], ['p3', 2], ['p4', 1], ['p5', 12], ['p6', 1], ['p7', 2]];
  const units = plan.flatMap(([p, k]) => unitsOf(p, pickItems(p, k)));
  startSession('mock', '迷你模考', units, { limit: 35 * 60 });
  startTimer();
}
const qidOf = (u, k) => u.it.id + '#' + k;
const qTotal = o => o.units.reduce((a, u) => a + u.qi.length, 0);
const qBefore = o => o.units.slice(0, o.u).reduce((a, u) => a + u.qi.length, 0);

function segsFor(u) {
  const it = u.it, p = u.p;
  const opts = o => o.flatMap((t, k) => [[LET[k] + '.', 'M', 350], [t, 'M', 1300]]);
  if (p === 'p1') return opts(it.qs[0].o);
  if (p === 'p2') return [[it.say, 'W', 1500], ...opts(it.qs[0].o)];
  if (p === 'p3') return it.lines.map(([s, t]) => [t, s, 700]);
  if (p === 'p4') { // 獨白也一句一句念；Dr. / Mr. 這類縮寫後面不斷句
    const parts = it.say.split(/(?<=[.!?])\s+(?=[A-Z])/), out = [];
    for (const x of parts) { if (out.length && /\b(Dr|Mr|Ms|Mrs)\.$/.test(out[out.length - 1])) out[out.length - 1] += ' ' + x; else out.push(x); }
    return out.map(t => [t, 'W', 600]);
  }
  return [];
}
function playUnit() {
  const o = ov; if (!o || o.k !== 'session') return;
  const u = o.units[o.u]; if (!isL(u.p)) return;
  if (o.mode === 'mock' && o.played[o.u]) return;
  if (speak(segsFor(u))) { o.played[o.u] = true; if (o.mode === 'mock') { const b = document.getElementById('playbtn'); if (b) { b.disabled = true; b.querySelector('b').textContent = '播放中（模考只播一次）'; } } }
}
function autoPlay() { const o = ov; if (o && o.k === 'session' && isL(o.units[o.u].p) && !o.played[o.u]) playUnit(); }

function stemOf(u, k) { const s = u.it.qs[k].q; if (s) return s; return u.p === 'p1' ? '選出最符合情境的描述' : '選出最適合的回應'; }
function vSession() {
  const o = ov, u = o.units[o.u], it = u.it, p = u.p, pt = D.parts[p];
  const mock = o.mode === 'mock';
  const total = qTotal(o), before = qBefore(o);
  const unitDone = u.qi.every(k => o.ans[qidOf(u, k)] != null);
  const peek = !mock && !!(o.peek && o.peek[o.u]);
  const reveal = !mock && (unitDone || peek);
  let head = `<span class="tag">${pt.n}・${pt.zh}</span>`;
  if (isL(p)) {
    const lock = mock && o.played[o.u];
    head += `<button class="play" id="playbtn" data-act="play" ${lock ? 'disabled' : ''}>${ICON_PLAY}<div><b>${lock ? '已播放（模考只播一次）' : o.played[o.u] ? '再聽一次' : '播放音檔'}</b><br><small>${p === 'p3' ? '兩人對話' : p === 'p4' ? esc(it.kind) : p === 'p2' ? '聽問句和三個回應' : '聽四個描述'}・語速 ${S.set.rate}</small></div></button>`;
    if (!mock && !reveal) head += `<button class="btn ghost wide" data-act="peek" style="margin-bottom:14px">聽不清楚？看原文</button>`;
    if (p === 'p1') head += `<div class="scene"><b>情境</b>（正式考試會是一張照片）<br>${esc(it.scene)}</div>`;
  }
  if (p === 'p6' || p === 'p7') {
    head += `<div class="tag" style="color:var(--mut)">${esc(it.title)}</div><div class="passage">${esc(it.text).replace(/__(\d)__/g, '<mark>$1</mark>')}</div>`;
  }
  const qs = u.qi.map(k => {
    const qq = it.qs[k], qid = qidOf(u, k), a = o.ans[qid];
    const answered = a != null;
    const show = !mock && answered;
    const hideText = (p === 'p1' || p === 'p2') && !(show || reveal);
    const opts = qq.o.map((t, j) => {
      let c = '';
      if (show) c = j === qq.a ? 'ok' : j === a ? 'no' : '';
      else if (mock && a === j) c = 'pick';
      return `<button class="opt ${c}" data-act="pick" data-q="${esc(qid)}" data-j="${j}" ${show ? 'disabled' : ''} aria-label="選項 ${LET[j]}"><span class="l">${LET[j]}</span>${hideText ? '' : `<span>${esc(t)}</span>`}</button>`;
    }).join('');
    return `<div class="qb"><div class="stem">${p === 'p5' ? esc(qq.q).replace('____', '<mark style="background:none;color:var(--pri)">_____</mark>') : esc(stemOf(u, k))}</div>
    <div class="${hideText ? 'letters' : ''}">${opts}</div>
    ${show ? `<div class="ex ${a === qq.a ? 'ok' : 'no'}"><b>${a === qq.a ? '答對了' : '正確答案是 ' + LET[qq.a]}</b>${esc(qq.ex)}${p === 'p5' && it.tag ? `<br><span class="note">考點：${esc(it.tag)}</span>` : ''}</div>` : ''}</div>`;
  }).join('');
  let script = '';
  if (reveal && isL(p)) {
    const lines = p === 'p3' ? it.lines.map(([s, t]) => `<p><b>${s === 'W' ? '女' : '男'}：</b>${esc(t)}</p>`).join('') : p === 'p4' ? `<p>${esc(it.say)}</p>` : p === 'p2' ? `<p><b>問：</b>${esc(it.say)}</p>` : '';
    if (lines) script = `<details class="script" open><summary>聽力原文</summary>${lines}</details>`;
  }
  const last = o.u === o.units.length - 1;
  const canNext = mock || unitDone;
  const timer = mock ? `<span class="timer" id="timer">${fmtLeft()}</span>` : '';
  return `<div class="sbar"><button class="x" data-act="exit">${mock ? '離開' : '結束'}</button><div class="ttl">${esc(o.title)} <span class="num">${Math.min(total, before + u.qi.length)} / ${total}</span><div class="prog"><i style="width:${pct(before, total)}%"></i></div></div>${timer}</div>
  ${head}${qs}${script}
  <div class="foot">${canNext ? `<button class="btn wide ${last && mock ? 'acc' : ''}" data-act="next">${last ? (mock ? '交卷' : '看結果') : '下一題'}</button>` : `<p class="note" style="margin:0;text-align:center">${isL(p) && !o.played[o.u] ? '先按上面的播放鍵，聽完再作答' : '作答後會顯示解析'}</p>`}</div>`;
}
function pick(qid, j) {
  const o = ov; const u = o.units[o.u];
  if (o.mode === 'mock') { o.ans[qid] = j; render(); return; }
  if (o.ans[qid] != null) return;
  o.ans[qid] = j;
  const k = +qid.split('#')[1];
  const ok = u.it.qs[k].a === j;
  record(u.p, qid, ok, o.mode === 'wrong');
  if (u.qi.every(x => o.ans[qidOf(u, x)] != null)) S.seen[u.it.id] = (S.seen[u.it.id] || 0) + 1;
  save();
  const y = window.scrollY; render(); window.scrollTo(0, y);
}
function next() {
  const o = ov;
  hush();
  if (o.u < o.units.length - 1) { o.u++; render(); window.scrollTo(0, 0); autoPlay(); return; }
  if (o.mode === 'mock') { finishMock(); return; }
  let right = 0, tot = 0;
  o.units.forEach(u => u.qi.forEach(k => { tot++; if (o.ans[qidOf(u, k)] === u.it.qs[k].a) right++; }));
  ov = { k: 'result', title: o.mode === 'wrong' ? '錯題複習完成' : o.title, big: right + ' / ' + tot, unit: '題答對', sub: right === tot ? '全對，很穩。' : o.mode === 'wrong' ? '答對的已經從錯題本移除，答錯的會留著。' : '答錯的題目已經放進錯題本。', again: o.part ? ['part', o.part] : o.mode === 'wrong' && Object.keys(S.wrong).length ? ['wrong'] : null };
  render(); window.scrollTo(0, 0);
}

/* 模考 */
let timerI = null;
function fmtLeft() { const o = ov; if (!o || !o.limit) return ''; const left = Math.max(0, o.limit - Math.floor((Date.now() - o.start) / 1000)); return pad(Math.floor(left / 60)) + ':' + pad(left % 60); }
function startTimer() {
  clearInterval(timerI);
  timerI = setInterval(() => {
    const o = ov; if (!o || o.mode !== 'mock' || o.k !== 'session') { clearInterval(timerI); return; }
    const left = o.limit - Math.floor((Date.now() - o.start) / 1000);
    const t = document.getElementById('timer'); if (t) { t.textContent = fmtLeft(); t.classList.toggle('low', left < 300); }
    if (left <= 0) { clearInterval(timerI); toast('時間到，自動交卷'); finishMock(); }
  }, 1000);
}
function finishMock() {
  clearInterval(timerI);
  hush();
  const o = ov; const per = {}; let lc = 0, lt = 0, rc = 0, rt = 0;
  o.units.forEach(u => {
    u.qi.forEach(k => {
      const qid = qidOf(u, k), ok = o.ans[qid] === u.it.qs[k].a;
      record(u.p, qid, ok, false);
      per[u.p] = per[u.p] || [0, 0]; per[u.p][1]++; if (ok) per[u.p][0]++;
      if (isL(u.p)) { lt++; if (ok) lc++; } else { rt++; if (ok) rc++; }
    });
    S.seen[u.it.id] = (S.seen[u.it.id] || 0) + 1;
  });
  const l = scale(lt ? lc / lt : 0), r = scale(rt ? rc / rt : 0);
  const mins = Math.round((Date.now() - o.start) / 60000);
  S.mocks.push({ d: today(), l, r, lc, lt, rc, rt, m: mins });
  if (S.mocks.length > 50) S.mocks.shift();
  save();
  ov = { k: 'mockres', l, r, lc, lt, rc, rt, per, mins, units: o.units, ans: o.ans };
  render(); window.scrollTo(0, 0);
}
function vMockRes() {
  const o = ov, tot = o.l + o.r, goalS = S.set.target, gap = goalS - tot;
  const review = o.units.map(u => u.qi.map(k => {
    const qq = u.it.qs[k], a = o.ans[qidOf(u, k)], ok = a === qq.a;
    const stem = u.p === 'p2' ? u.it.say : u.p === 'p1' ? u.it.scene : (qq.q || '');
    return `<details class="script" style="border-bottom:1px solid var(--line)"><summary><span style="color:${ok ? 'var(--ok)' : 'var(--bad)'};margin-right:8px">${ok ? '對' : '錯'}</span>${D.parts[u.p].n}・${esc(stem.length > 34 ? stem.slice(0, 34) + '…' : stem || '題目')}</summary>
    <p>${esc(stem)}</p>${qq.o.map((t, j) => `<p style="color:${j === qq.a ? 'var(--ok)' : j === a ? 'var(--bad)' : 'var(--mut)'}">${LET[j]}. ${esc(t)}${j === qq.a ? '（正解）' : j === a ? '（你的答案）' : ''}</p>`).join('')}${a == null ? '<p style="color:var(--bad)">沒有作答</p>' : ''}<p class="note">${esc(qq.ex)}</p></details>`;
  }).join('')).join('');
  return `<div class="sbar"><button class="x" data-act="exit">完成</button><div class="ttl">模考結果</div></div>
  <div class="result"><small class="note">預估總分（粗估）</small><div class="big">${tot}</div><p style="margin:4px 0 0">${!goalS ? '到「紀錄」設定目標分數，就會顯示還差幾分' : gap > 0 ? `離目標 ${goalS} 還差 ${gap} 分` : `已經達到目標 ${goalS}，保持下去`}</p></div>
  <div class="scores"><div class="stat"><b>${o.l}</b><span>聽力（${o.lc}/${o.lt}）</span></div><div class="stat"><b>${o.r}</b><span>閱讀（${o.rc}/${o.rt}）</span></div><div class="stat"><b>${o.mins}</b><span>分鐘</span></div></div>
  <section><h2>各題型</h2>${Object.entries(o.per).map(([p, a]) => `<div class="prow"><span>${D.parts[p].n}<br><small>${D.parts[p].zh}</small></span><div class="track"><i style="width:${pct(a[0], a[1])}%"></i></div><span class="num">${a[0]}/${a[1]}</span></div>`).join('')}</section>
  <p class="note">分數是用答對率換算的粗估，正式考試有 200 題、各題難度不同，請當成參考。答錯和沒作答的題目都已經放進錯題本。</p>
  <section><h2>逐題檢討</h2>${review}</section>`;
}

/* 結果 */
function vResult() {
  const o = ov;
  return `<div class="sbar"><button class="x" data-act="exit">完成</button><div class="ttl">${esc(o.title)}</div></div>
  <div class="result"><div class="big" style="font-size:clamp(56px,18vw,88px)">${esc(String(o.big))}</div><p style="margin:6px 0 0;font-weight:700">${esc(o.unit)}</p><p class="note" style="font-size:15px">${esc(o.sub)}</p></div>
  <div style="display:grid;gap:10px">${o.again ? `<button class="btn wide" data-act="again">再來一組</button>` : ''}<button class="btn ghost wide" data-act="exit">回到${view === 'home' ? '今天' : '上一頁'}</button></div>`;
}

/* ---------- 練習 ---------- */
function vPractice() {
  const card = p => { const pt = D.parts[p], a = S.ps[p];
    return `<button class="pc" data-act="part" data-p="${p}"><span class="en">${pt.n}</span><b>${pt.zh}</b><span>${a && a[1] ? '答對率 ' + pct(a[0], a[1]) + '%・' + a[1] + ' 題' : '還沒練過'}</span></button>`; };
  const wn = Object.keys(S.wrong).length;
  return `<div class="top"><h1>練習</h1></div>
  <section style="margin-top:8px"><h2>聽力</h2><div class="grid">${LPARTS.map(card).join('')}</div>
  <div class="set"><label for="rate2">朗讀語速</label><select id="rate2" data-set="rate">${[0.75, 0.9, 1].map(v => `<option value="${v}" ${S.set.rate == v ? 'selected' : ''}>${v === 0.75 ? '慢' : v === 0.9 ? '稍慢' : '正常'}</option>`).join('')}</select></div>
  <p class="note">聽力用手機內建的英文語音朗讀。iPhone 如果沒聲音，請關掉靜音開關、把音量調大。</p></section>
  <section><h2>閱讀</h2><div class="grid">${RPARTS.map(card).join('')}</div></section>
  <section><h2>錯題本</h2><div class="panel"><div class="task"><div class="t"><b>${wn} 題待訂正</b><span>重做答對就會移除，答錯的會一直留著</span></div><button class="btn" data-act="wrong" ${wn ? '' : 'disabled'}>重做</button></div></div></section>`;
}

/* ---------- 模考 ---------- */
function vMock() {
  const ms = S.mocks.slice(-8).reverse(), goalS = S.set.target;
  return `<div class="top"><h1>迷你模考</h1></div>
  <div class="panel" style="margin-top:8px"><p style="margin-top:0">照正式多益的順序出題，<b>聽力 19 題＋閱讀 22 題</b>，限時 35 分鐘。聽力音檔只播一次，中途不會顯示對錯，交卷後才看結果和預估分數。</p>
  <button class="btn acc wide" data-act="mock">開始模考</button></div>
  <section><h2>歷次成績</h2>${ms.length ? ms.map(m => `<div class="mock"><span class="num">${esc(m.d.slice(5).replace('-', '/'))}</span><div class="track"><i style="width:${(m.l + m.r) / 990 * 100}%;${goalS && m.l + m.r >= goalS ? 'background:var(--ok)' : ''}"></i></div><b class="num">${m.l + m.r}</b></div>`).join('') + (goalS ? `<p class="note">綠色代表達到 ${goalS}。</p>` : '') : '<p class="note">還沒考過，考完會記在這裡。</p>'}</section>
  <section><h2>小提醒</h2><p style="margin:0;color:var(--mut)">題庫是原創題，數量有限，重複考會遇到做過的題目。建議衝刺期每週考一次，其他時間用「練習」和「錯題本」補弱點。</p></section>`;
}

/* ---------- 紀錄與設定 ---------- */
function vMe() {
  const tq = Object.values(S.ps).reduce((a, b) => a + b[1], 0), tc = Object.values(S.ps).reduce((a, b) => a + b[0], 0);
  const best = S.mocks.reduce((m, x) => Math.max(m, x.l + x.r), 0);
  return `<div class="top"><h1>紀錄</h1></div>
  <div class="stats"><div class="stat"><b>${streak()}</b><span>連續天數</span></div><div class="stat"><b>${tq}</b><span>累積答題</span></div><div class="stat"><b>${tq ? pct(tc, tq) + '%' : '—'}</b><span>答對率</span></div>
  <div class="stat"><b>${learned()}</b><span>學過單字</span></div><div class="stat"><b>${Object.keys(S.wrong).length}</b><span>錯題</span></div><div class="stat"><b>${best || '—'}</b><span>模考最高</span></div></div>
  <section><h2>各題型答對率</h2>${partRows()}</section>
  <section><h2>設定</h2>
  <div class="set"><label for="exam">考試日期</label><input id="exam" type="date" data-set="exam" value="${esc(S.set.exam)}"></div>
  <div class="set"><label for="target">目標分數</label><input id="target" type="number" inputmode="numeric" min="10" max="990" step="5" placeholder="例如 600" style="width:7.5em" data-set="target" value="${S.set.target || ''}"></div>
  <div class="set"><label for="nw">每天新單字</label><select id="nw" data-set="nw">${[5, 10, 15, 20, 30].map(v => `<option ${S.set.nw == v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
  <div class="set"><label for="goal">每天答題目標</label><select id="goal" data-set="goal">${[10, 20, 30, 40, 60].map(v => `<option ${S.set.goal == v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
  <div class="set"><label for="rate">朗讀語速</label><select id="rate" data-set="rate">${[0.75, 0.9, 1].map(v => `<option value="${v}" ${S.set.rate == v ? 'selected' : ''}>${v === 0.75 ? '慢' : v === 0.9 ? '稍慢' : '正常'}</option>`).join('')}</select></div>
  <div class="set"><span style="flex:1">試聽語音<br><span class="note" id="vname">按播放會顯示目前用的聲音</span></span><button class="btn ghost" data-act="testvoice">播放</button></div></section>
  <section><h2>備份</h2><p class="note" style="margin-top:0">${saveOk ? '進度只存在這台裝置，不會上傳。' : '這台裝置存不進進度，請先備份。'}從主畫面刪掉 App 時進度會一起刪掉，刪之前先備份。${S.bk ? '上次備份：' + ymd(new Date(S.bk)).replace(/-/g, '/') : '還沒備份過。'}</p>
  <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px"><button class="btn" data-act="backup">備份進度</button><button class="btn ghost" data-act="restore">帶入進度</button></div></section>
  <section><h2>其他</h2><p class="note"><span id="offnote">${offText()}</span><br>版本 ${VER}</p><button class="btn ghost" data-act="reset" style="color:var(--bad);box-shadow:inset 0 0 0 2px var(--bad)">清除所有進度</button></section>`;
}

/* ---------- 畫面輸出 ---------- */
function render() {
  closeModal();
  nav.classList.toggle('hide', !!ov);
  if (ov) {
    main.innerHTML = ov.k === 'cards' ? vCards() : ov.k === 'quiz' ? vQuiz() : ov.k === 'session' ? vSession() : ov.k === 'mockres' ? vMockRes() : vResult();
    return;
  }
  main.innerHTML = view === 'vocab' ? vVocab() : view === 'practice' ? vPractice() : view === 'mock' ? vMock() : view === 'me' ? vMe() : vHome();
  nav.querySelectorAll('a').forEach(a => a.classList.toggle('on', a.dataset.tab === view));
}
function route() {
  const h = location.hash.slice(1);
  view = ['home', 'vocab', 'practice', 'mock', 'me'].includes(h) ? h : 'home';
  if (!ov) { render(); window.scrollTo(0, 0); }
}
function exitOv() {
  clearInterval(timerI);
  hush();
  ov = null; render(); window.scrollTo(0, 0);
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  const a = el.dataset.act;
  if (a === 'modal-no') { closeModal(); return; }
  if (a === 'modal-yes') { const f = confirmFn; confirmFn = null; closeModal(); if (f) f(); return; }
  if (a === 'cards') startCards();
  else if (a === 'flip') { ov.flip = !ov.flip; render(); }
  else if (a === 'grade') doGrade(+el.dataset.g);
  else if (a === 'sayw') sayWord(+el.dataset.i);
  else if (a === 'sayex') speak([[D.words[+el.dataset.i].ex, 'W']]);
  else if (a === 'topic') { vfilter.topic = el.dataset.t; render(); }
  else if (a === 'quiz') startQuiz(el.dataset.k);
  else if (a === 'qpick') {
    const o = ov, it = o.list[o.n]; if (o.picked != null) return;
    o.picked = +el.dataset.k;
    if (o.picked === it.a) o.right++;
    else { S.srs[it.i] = [0, tn(), (S.srs[it.i] ? S.srs[it.i][2] : 0) + 1]; }
    day().w++; save(); render();
    if (o.kind === 'zh') sayWord(it.i);
  }
  else if (a === 'qnext') {
    const o = ov;
    if (o.n + 1 < o.list.length) { o.n++; o.picked = null; render(); if (o.kind === 'ear') sayWord(o.list[o.n].i); }
    else { ov = { k: 'result', title: '單字測驗', big: o.right + ' / ' + o.list.length, unit: '題答對', sub: o.right === o.list.length ? '全對。' : '答錯的字已經排進今天的複習。', again: ['quiz', o.kind] }; render(); }
  }
  else if (a === 'part') startPart(el.dataset.p);
  else if (a === 'wrong') startWrong();
  else if (a === 'mock') startMock();
  else if (a === 'play') playUnit();
  else if (a === 'peek') { ov.peek = ov.peek || {}; ov.peek[ov.u] = true; const y = window.scrollY; render(); window.scrollTo(0, y); }
  else if (a === 'pick') pick(el.dataset.q, +el.dataset.j);
  else if (a === 'next') {
    if (ov.mode === 'mock' && ov.u === ov.units.length - 1) {
      const un = qTotal(ov) - Object.keys(ov.ans).length;
      if (un > 0) { ask(`還有 ${un} 題沒作答，確定要交卷嗎？`, '交卷', finishMock); return; }
    }
    next();
  }
  else if (a === 'again') { const g = ov.again; if (g[0] === 'part') startPart(g[1]); else if (g[0] === 'wrong') startWrong(); else if (g[0] === 'quiz') startQuiz(g[1]); }
  else if (a === 'exit') {
    if (ov && ov.k === 'session' && ov.mode === 'mock') { ask('離開的話這次模考不會計分，確定要離開嗎？', '離開', exitOv); return; }
    exitOv();
  }
  else if (a === 'testvoice') {
    if (speak([['Welcome to your TOEIC practice. Good luck on the test!', 'W', 600], ['Thank you. I will study every day.', 'M']])) {
      const f = pickVoice('W'), m = pickVoice('M'), n = document.getElementById('vname');
      const txt = f ? `女聲：${f.name}・男聲：${m && m !== f ? m.name : f.name + '（沒有自然的男聲）'}` : '用的是系統預設的英文聲音';
      if (n) n.textContent = txt;
    }
  }
  else if (a === 'backup') openBackup();
  else if (a === 'restore') openRestore();
  else if (a === 'bk-copy') copyBackup();
  else if (a === 'bk-file') fileBackup();
  else if (a === 'rs-go') restore(document.getElementById('rscode').value);
  else if (a === 'reset') ask('所有單字、答題紀錄、錯題和模考成績都會刪除，而且救不回來。確定嗎？', '全部清除', () => { const { set, bk } = S; S = { ...defaults(), set, bk }; save(); render(); toast('已清除'); });
});
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.face')) { e.preventDefault(); ov.flip = !ov.flip; render(); }
  if (e.key === 'Escape') closeModal();
});
document.addEventListener('input', e => {
  if (e.target.id === 'wsearch') { vfilter.q = e.target.value; const q = vfilter.q.trim().toLowerCase();
    const list = D.words.filter(w => (vfilter.topic === '全部' || (vfilter.topic === '學過的' ? w.i in S.srs : w.t === vfilter.topic)) && (!q || w.w.toLowerCase().includes(q) || w.zh.includes(q)));
    document.getElementById('wlist').innerHTML = wordRows(list); }
});
document.addEventListener('change', e => {
  if (e.target.id === 'rsfile') { const f = e.target.files[0]; if (f) f.text().then(restore, () => toast('讀不到這個檔案')); return; }
  const k = e.target.dataset.set; if (!k) return;
  let v = e.target.value;
  if (k === 'exam') { if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return; }
  else if (k === 'target') { v = Math.round(Number(v) / 5) * 5; if (v && !(v >= 10 && v <= 990)) { toast('目標分數要在 10 到 990 之間'); e.target.value = S.set.target || ''; return; } e.target.value = v || ''; }
  else v = Number(v);
  S.set[k] = v; save(); toast('已更新');
});
window.addEventListener('hashchange', route);
route();
initOffline();
}
