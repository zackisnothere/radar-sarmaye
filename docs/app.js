/* رادار سرمایه — Telegram Mini App front-end (static). Data contract: DATA_SCHEMA.md */
(() => {
'use strict';
const TG = window.Telegram && window.Telegram.WebApp;
const OWNER = 5736326972;
const BOT = 'Erwinharksellbuybot';
const inTG = !!(TG && TG.initData);
const ver = v => !!(inTG && TG.isVersionAtLeast && TG.isVersionAtLeast(v));
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const hash = Object.fromEntries(location.hash.replace(/^#/, '').split('&').filter(Boolean).map(p => p.split('=').map(decodeURIComponent)));

/* ---------------- haptics ---------------- */
const H = {
  sel() { if (inTG) try { TG.HapticFeedback.selectionChanged(); } catch (e) {} },
  imp(s = 'light') { if (inTG) try { TG.HapticFeedback.impactOccurred(s); } catch (e) {} },
  note(t) { if (inTG) try { TG.HapticFeedback.notificationOccurred(t); } catch (e) {} },
};

/* ---------------- formatting ---------------- */
const FA = '۰۱۲۳۴۵۶۷۸۹';
const fa = s => String(s).replace(/\d/g, d => FA[d]);
const NA = '<span class="dim">ناموجود</span>';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const faToEn = s => String(s).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const isNum = x => typeof x === 'number' && isFinite(x);
function nfmt(x, dec = 0) {
  if (!isNum(x)) return null;
  const s = Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  return (x < 0 ? '−' : '') + fa(s.replace(/,/g, '٬').replace(/\./g, '٫'));
}
const pdec = p => (Math.abs(p) >= 1000 ? 0 : Math.abs(p) >= 10 ? 2 : 3);
const price = p => (isNum(p) ? nfmt(p, pdec(p)) : null);
const priceH = p => price(p) || NA;
function pct(c, dec = 2) {
  if (!isNum(c)) return NA;
  const s = (c > 0 ? '+' : c < 0 ? '−' : '') + fa(Math.abs(c).toFixed(dec)).replace('.', '٫') + '٪';
  return `<span dir="ltr" class="num ${c > 0 ? 'up' : c < 0 ? 'down' : 'mut'}">${s}</span>`;
}
const signed = (v, dec = 0) => isNum(v) ? (v > 0 ? '+' : '') + nfmt(v, dec) : null;
function toman(x) {
  if (!isNum(x)) return NA;
  if (Math.abs(x) >= 1e9) return nfmt(x / 1e9, 2) + ' میلیارد';
  if (Math.abs(x) >= 1e7) return nfmt(x / 1e6, 1) + ' میلیون';
  return nfmt(Math.round(x));
}
const usd = (x, dec = 0) => isNum(x) ? `<span dir="ltr" class="num">$${nfmt(x, dec)}</span>` : NA;
const faS = s => fa(String(s == null ? '' : s)).replace(/,/g, '٬').replace(/(\d)\.(?=[۰-۹])/g, '$1٫');
const tk = s => `<bdi class="tk">${esc(s)}</bdi>`;
const deFa = s => String(s || '').replace(/[۰-۹]/g, d => FA.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٬,\s]/g, '').replace('٫', '.');
const numIn = s => { const v = parseFloat(deFa(s)); return isFinite(v) ? v : null; };

/* time */
function parseT(s) {
  if (!s) return null;
  let d = new Date(s);
  if (!isNaN(d)) return d;
  const m = String(s).match(/(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (m) {
    let h = +m[2]; if (m[4]) { if (/pm/i.test(m[4]) && h < 12) h += 12; if (/am/i.test(m[4]) && h === 12) h = 0; }
    d = new Date(`${m[1]}T${String(h).padStart(2, '0')}:${m[3]}:00+03:30`);
    if (!isNaN(d)) return d;
  }
  return null;
}
function rel(s) {
  const d = parseT(s); if (!d) return null;
  const m = Math.round((Date.now() - d) / 60000);
  if (m < 0) { const dd = Math.ceil(-m / 1440); return dd <= 1 ? 'فردا' : fa(dd) + ' روز دیگر'; }
  if (m < 1) return 'لحظاتی پیش';
  if (m < 60) return fa(m) + ' دقیقه پیش';
  const h = Math.round(m / 60); if (h < 24) return fa(h) + ' ساعت پیش';
  return fa(Math.round(h / 24)) + ' روز پیش';
}
function ageMin(s) { const d = parseT(s); return d ? (Date.now() - d) / 60000 : Infinity; }
function age(s, staleMin = 30) {
  const r = rel(s); if (!r) return '<span class="age stale">زمان نامعلوم</span>';
  return `<span class="age ${ageMin(s) > staleMin ? 'stale' : ''}" data-ts="${esc(s)}" data-st="${staleMin}">${r}</span>`;
}
const JDF = (o) => new Intl.DateTimeFormat('fa-IR-u-ca-persian', Object.assign({ timeZone: 'Asia/Tehran' }, o));
const jdate = (s, o) => { const d = parseT(s.length === 10 ? s + 'T12:00+03:30' : s); return d ? JDF(o).format(d) : fa(s); };

/* ---------------- storage ---------------- */
const Store = {
  cloud: ver('6.9') && TG.CloudStorage,
  get(k) {
    return new Promise(res => {
      const local = localStorage.getItem('cs_' + k);
      if (!this.cloud) return res(local);
      try { TG.CloudStorage.getItem(k, (e, v) => res(e ? local : (v === '' || v == null ? local : v))); } catch (e) { res(local); }
    });
  },
  set(k, v) {
    try { localStorage.setItem('cs_' + k, v); } catch (e) {}
    if (this.cloud) try { TG.CloudStorage.setItem(k, v, () => {}); } catch (e) {}
  },
  async getJSON(k, def) {
    const n = parseInt(await this.get(k + '_n'), 10);
    let s = null;
    if (n > 0) { s = ''; for (let i = 0; i < n; i++) s += (await this.get(k + '_' + i)) || ''; }
    if (!s) return def;
    try { return JSON.parse(s); } catch (e) { return def; }
  },
  setJSON(k, o) {
    const s = JSON.stringify(o), parts = s.match(/[\s\S]{1,3500}/g) || [''];
    parts.forEach((p, i) => this.set(k + '_' + i, p));
    this.set(k + '_n', String(parts.length));
  },
};
const Cache = {
  key: 'radar_cache_v1',
  read() {
    try { const v = localStorage.getItem(this.key); if (v) return Promise.resolve(JSON.parse(v)); } catch (e) {}
    if (ver('9.0') && TG.DeviceStorage) return new Promise(res => { try { TG.DeviceStorage.getItem(this.key, (e, v) => { try { res(v ? JSON.parse(v) : null); } catch (x) { res(null); } }); } catch (e) { res(null); } });
    return Promise.resolve(null);
  },
  write(d) {
    const s = JSON.stringify(d);
    try { localStorage.setItem(this.key, s); } catch (e) {}
    if (ver('9.0') && TG.DeviceStorage) try { TG.DeviceStorage.setItem(this.key, s, () => {}); } catch (e) {}
  },
};

/* ---------------- state ---------------- */
const S = {
  data: null, tab: 'today', filter: 'all', preset: 'none', sortBy: 'score', tkq: '', calFilter: 'all', hub: null, range: 30,
  holdings: [], journal: [], paper: { cash: 10000, trades: [] }, rate: null, review: '',
  prevPx: {}, checks: 0, earnedSeen: {},
};
const LENS = { trend: 'روند', momentum: 'مومنتوم', valuation: 'ارزش‌گذاری', flow: 'جریان پول', sentiment: 'احساسات', macro: 'کلان', risk: 'ریسک', structure: 'ساختار قیمت', classm: 'مدل ویژه بازار' };
const MKT = { crypto: 'کریپتو', gold: 'فلزات', oil: 'نفت', stock: 'سهام', index: 'سهام', fx: 'ارز', iran: 'ایران', macro: 'کلان' };
const FILTERS = [['all', 'همه'], ['stock', 'سهام'], ['crypto', 'کریپتو'], ['gold', 'فلزات'], ['oil', 'نفت'], ['fx', 'ارز و اوراق'], ['iran', 'ایران']];
const PAL = ['#9945FF', '#14F195', '#E8B54A', '#5AA9FF', '#FF5C7A', '#B98CFF', '#7FE7C4', '#A6A1B8'];
const monthKey = () => new Date().toISOString().slice(0, 7).replace('-', '');

/* ---------------- data loading ---------------- */
const isSchema = d => d && d.assets && Object.values(d.assets).some(a => a && a.score);
async function fetchJSON(u) { try { const r = await fetch(u + (u.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch (e) { return null; } }
async function loadChangelog() { const c = await fetchJSON('./changelog.json'); if (Array.isArray(c)) { S.changelog = c; } }
async function loadData() {
  await loadChangelog();
  const live = await fetchJSON('./data.json');
  if (isSchema(live)) { live._src = 'live'; return live; }
  const sample = await fetchJSON('./sample.json');
  if (!sample) return null;
  sample._src = 'sample';
  if (live && live.prices) {
    const ts = live.updated || sample.updated;
    let n = 0;
    for (const [k, p] of Object.entries(live.prices)) {
      const a = sample.assets[k];
      if (!a || !p || !isNum(p.price)) continue;
      a.price = p.price; a.chg = isNum(p.chg) ? p.chg : null; a.asof = ts;
      if (a.spark && a.spark.length > 1) { a.spark[a.spark.length - 1] = p.price; if (isNum(p.chg)) a.spark[a.spark.length - 2] = p.price / (1 + p.chg / 100); }
      n++;
    }
    if (n) { sample._src = 'mixed'; sample.updated = ts; }
    if (isNum(live.fng_crypto)) sample.fng.crypto = live.fng_crypto;
    if (live.health) sample.health = Object.assign({}, sample.health, live.health);
  }
  return sample;
}
function provPill(d = S.data) {
  const s = d && d._src;
  if (s === 'live') return '<span class="prov live"><i></i>زنده</span>';
  if (s === 'mixed') return '<span class="prov late"><i></i>قیمت زنده · تحلیل نمونه</span>';
  return '<span class="prov sim"><i></i>شبیه‌سازی</span>';
}

/* ---------------- svg helpers ---------------- */
let gid = 0;
function sparkSVG(arr, w, h, opt = {}) {
  const a = (arr || []).filter(isNum);
  if (a.length < 2) return `<svg class="${opt.cls || ''}" viewBox="0 0 ${w} ${h}"><line x1="0" y1="${h / 2}" x2="${w}" y2="${h / 2}" stroke="#2B2638" stroke-dasharray="3 3"/></svg>`;
  const mn = Math.min(...a), mx = Math.max(...a), rg = mx - mn || 1, pad = opt.pad || 2;
  const pts = a.map((v, i) => [i / (a.length - 1) * w, pad + (1 - (v - mn) / rg) * (h - pad * 2)]);
  const up = a[a.length - 1] >= a[0];
  const col = opt.color || (up ? '#14F195' : '#FF5C7A');
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
  const id = 'g' + (++gid);
  const last = pts[pts.length - 1];
  return `<svg class="${opt.cls || ''}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".16"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
    <path d="${d}L${w} ${h}L0 ${h}Z" fill="url(#${id})"/>
    <path d="${d}" fill="none" stroke="${col}" stroke-width="${opt.sw || 1.5}" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
    ${opt.dot ? `<circle cx="${last[0]}" cy="${last[1]}" r="3.5" fill="${col}"/><circle cx="${last[0]}" cy="${last[1]}" r="7" fill="${col}" opacity=".18"/>` : ''}
  </svg>`;
}
const polar = (cx, cy, r, a) => [cx + r * Math.cos(a * Math.PI / 180), cy + r * Math.sin(a * Math.PI / 180)];
function arc(cx, cy, r, a0, a1) {
  const [x0, y0] = polar(cx, cy, r, a0), [x1, y1] = polar(cx, cy, r, a1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}
function fngSVG(v) {
  const segs = [['#FF5C7A', 0, 25], ['#E8925A', 25, 45], ['#8A85A0', 45, 55], ['#7FE7C4', 55, 75], ['#14F195', 75, 100]];
  const a = x => 180 + x / 100 * 180;
  let s = '<svg viewBox="0 0 120 70" style="direction:ltr">';
  segs.forEach(([c, f, t]) => { s += `<path d="${arc(60, 62, 48, a(f) + 1.5, a(t) - 1.5)}" stroke="${c}" stroke-width="7" fill="none" stroke-linecap="round" opacity="${isNum(v) && v >= f && v <= t ? 1 : .28}"/>`; });
  if (isNum(v)) { const [x, y] = polar(60, 62, 48, a(v)); s += `<circle cx="${x}" cy="${y}" r="6" fill="#0B0A10" stroke="#F5F3FA" stroke-width="2.5"/>`; }
  return s + '</svg>';
}
const fngCls = v => !isNum(v) ? 'mut' : v < 25 ? 'down' : v < 45 ? 'warn' : v <= 55 ? 'mut' : 'up';
function gaugeSVG(v) {
  const C = [110, 100], R = 84, A0 = 160, SPAN = 220;
  const cols = ['#FF5C7A', 'rgba(255,92,122,.55)', '#4A4560', 'rgba(20,241,149,.55)', '#14F195'];
  let s = `<svg viewBox="0 0 220 160" aria-hidden="true" direction="ltr" style="direction:ltr">`;
  cols.forEach((c, i) => { const a0 = A0 + i * SPAN / 5 + 2, a1 = A0 + (i + 1) * SPAN / 5 - 2; s += `<path d="${arc(C[0], C[1], R, a0, a1)}" stroke="${c}" stroke-width="10" fill="none" stroke-linecap="round"/>`; });
  [-100, 0, 100].forEach(t => { const [x, y] = polar(C[0], C[1], R + 16, A0 + (t + 100) / 200 * SPAN); s += `<text x="${x}" y="${y + 4}" fill="#8A85A0" font-size="10" text-anchor="middle" font-family="Vazirmatn">${t > 0 ? '+' : ''}${fa(t).replace('-', '−')}</text>`; });
  if (isNum(v)) {
    s += `<g class="needle" id="needle" style="transform:rotate(-110deg)"><path d="M${C[0] - 3} ${C[1]}L${C[0]} ${C[1] - R + 18}L${C[0] + 3} ${C[1]}Z" fill="#F5F3FA"/></g>`;
  }
  s += `<circle cx="${C[0]}" cy="${C[1]}" r="7" fill="#0B0A10" stroke="#F5F3FA" stroke-width="2.5"/>`;
  s += `<text x="110" y="148" text-anchor="middle" fill="${!isNum(v) ? '#8A85A0' : v >= 20 ? '#14F195' : v <= -20 ? '#FF5C7A' : '#F5F3FA'}" font-size="${isNum(v) ? 30 : 16}" font-weight="800" font-family="Vazirmatn">${isNum(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + fa(Math.abs(v)) : 'داده ناکافی'}</text>`;
  return s + '</svg>';
}
const needleAngle = v => (v + 100) / 200 * 220 - 110;

/* ---------------- digit roll ---------------- */
function rollHTML(str) {
  return [...str].map(ch => {
    const i = FA.indexOf(ch);
    if (i < 0) return `<span class="s">${esc(ch)}</span>`;
    return `<span class="d"><span class="col" style="transform:translateY(-${i * 1.15}em)">${[...FA].map(x => `<span>${x}</span>`).join('')}</span></span>`;
  }).join('');
}
function roll(el, str) {
  if (!el) return;
  const old = el.dataset.v; el.dataset.v = str;
  if (old != null && old.length === str.length && el.children.length === str.length) {
    [...str].forEach((ch, k) => {
      const c = el.children[k], i = FA.indexOf(ch);
      if (i >= 0 && c.classList.contains('d')) c.firstChild.style.transform = `translateY(-${i * 1.15}em)`;
      else if (c.textContent !== ch) c.textContent = ch;
    });
  } else el.innerHTML = rollHTML(str);
}
const rollSpan = (str, cls = '') => `<span class="roll num ${cls}" data-v="${esc(str)}">${rollHTML(str)}</span>`;

/* ---------------- score helpers ---------------- */
function scoreCls(v) { return !isNum(v) ? 'ghost' : v >= 20 ? 'up' : v <= -20 ? 'down' : 'neu'; }
function scoreChip(sc) {
  const v = sc && sc.value;
  return `<span class="score chip ${scoreCls(v)}" dir="ltr">${isNum(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + fa(Math.abs(v)) : '—'}</span>`;
}
const STATE = {
  aligned_up: ['همسو ↑', 'up'], aligned_down: ['همسو ↓', 'down'], mixed: ['اختلاف لنزها', 'warn'],
  neutral: ['بدون جهت', 'neu'], insufficient: ['داده ناکافی', 'ghost'],
};
function stateChip(sc) { const [l, c] = STATE[(sc && sc.state) || 'insufficient'] || STATE.insufficient; return `<span class="chip ${c}">${l}</span>`; }
function lensInfo(sc) {
  const L = (sc && sc.lenses) || {};
  const vals = Object.values(L).map(x => x && x.v).filter(isNum);
  const sg = isNum(sc && sc.value) ? Math.sign(sc.value) : 0;
  const agree = sg ? vals.filter(v => v * sg > 0).length : 0;
  return { n: vals.length, agree, sg };
}
function earned(a) {
  const sc = a && a.score; if (!sc || !/^aligned/.test(sc.state || '')) return false;
  const { n, agree } = lensInfo(sc);
  return n >= 5 && agree === n;
}

/* ---------------- header: market clock ---------------- */
function zparts(now, zone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hour12: false, weekday: 'short', hour: '2-digit', minute: '2-digit' }).formatToParts(now).map(x => [x.type, x.value]));
  return { wd: p.weekday, t: (+p.hour % 24) * 60 + +p.minute };
}
function marketsOpen(now = new Date()) {
  const th = zparts(now, 'Asia/Tehran'), ny = zparts(now, 'America/New_York');
  const tse = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed'].includes(th.wd) && th.t >= 540 && th.t < 750;
  const nyse = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(ny.wd) && ny.t >= 570 && ny.t < 960;
  let gold = !(ny.wd === 'Sat' || (ny.wd === 'Sun' && ny.t < 1080) || (ny.wd === 'Fri' && ny.t >= 1020) || (ny.t >= 1020 && ny.t < 1080));
  return { tse, nyse, gold, crypto: true };
}
function renderClock() {
  const now = new Date(), o = marketsOpen(now);
  $('#tclock').textContent = JDF({ hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
  const jp = Object.fromEntries(JDF({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).formatToParts(now).map(x => [x.type, x.value]));
  $('#jdate').textContent = `${jp.weekday} ${jp.day} ${jp.month} ${jp.year}`;
  const M = [['tse', 'بورس تهران'], ['nyse', 'نیویورک'], ['gold', 'طلا'], ['crypto', 'کریپتو']];
  $('#clock').innerHTML = M.map(([k, l]) => `<span class="mkt ${o[k] ? 'open' : ''}" title="${o[k] ? 'باز' : 'بسته'}"><i class="dot"></i>${l}</span>`).join('');
}

/* ---------------- tabs ---------------- */
function placePill() {
  const b = $(`.tab[data-tab="${S.tab}"]`), p = $('#tabPill'); if (!b) return;
  p.style.left = b.offsetLeft + 4 + 'px'; p.style.width = b.offsetWidth - 8 + 'px';
}
function setTab(t, silent) {
  if (!t || t === S.tab && !silent) return;
  S.tab = t;
  $$('.tab').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  $$('.view').forEach(v => v.hidden = v.dataset.tab !== t);
  placePill();
  $('#scroller').scrollTop = 0;
  if (!silent) H.sel();
  render();
}

/* ---------------- views ---------------- */
function skeleton() {
  const row = '<div class="sk" style="height:62px;margin-bottom:6px;border-radius:10px"></div>';
  return `<div class="sk" style="height:150px;margin-top:6px"></div>
  <div class="sk" style="height:96px;margin-top:10px"></div>
  <div class="grid2" style="margin-top:10px"><div class="sk" style="height:132px"></div><div class="sk" style="height:132px"></div></div>
  <div class="grid2" style="margin-top:10px"><div class="sk" style="height:104px"></div><div class="sk" style="height:104px"></div><div class="sk" style="height:104px"></div><div class="sk" style="height:104px"></div></div>
  <div style="margin-top:22px">${row}${row}${row}</div>`;
}
const sec = (title, extra = '') => `<div class="sec"><div class="h2">${title}</div><div class="micro">${extra}</div></div>`;
const soon = (what) => `<div class="card"><div class="between"><span class="mut" style="font-size:13.5px">${what}</span><span class="soon">به‌زودی</span></div></div>`;
const disclaimer = () => `<div class="disc">${esc((S.data && S.data.disclaimer) || 'سیگنال‌اند، نه توصیه خرید و فروش.')}<br>بازده گذشته تضمین آینده نیست.</div>`;

function mcard(sym) {
  const a = S.data.assets[sym]; if (!a) return '';
  return `<div class="card mcard pressable ${earned(a) ? 'earned' : ''}" data-hub="${sym}">
    <div class="between"><span class="name">${esc(a.name)}</span>${scoreChip(a.score)}</div>
    <div class="price num">${priceH(a.price)}</div>
    <div class="between">${pct(a.chg)}${age(a.asof)}</div>
    ${sparkSVG(a.spark, 120, 30, { cls: 'sp' })}
  </div>`;
}
function trow(sym) {
  const a = S.data.assets[sym]; if (!a) return '';
  const ps = price(a.price);
  const w = isNum(a.whale) ? `<span class="wsc" title="امتیاز نهنگ">نهنگ <b dir="ltr" class="${a.whale > 0 ? 'up' : a.whale < 0 ? 'down' : ''}">${signed(a.whale)}</b></span>` : '';
  return `<div class="trow ${earned(a) ? 'earned' : ''}" data-hub="${sym}" data-sym="${sym}">
    <div class="glyph">${esc(sym.slice(0, 4))}<b>${MKT[a.market] || ''}</b></div>
    <div class="nm"><div>${esc(a.name)}</div><div>${tk(sym)}${w}</div></div>
    ${sparkSVG(a.spark, 56, 24, { cls: 'sp' })}
    <div class="px"><div>${ps ? rollSpan(ps, 'px-roll') : NA}</div><div>${pct(a.chg)}</div></div>
    ${scoreChip(a.score)}
  </div>`;
}
const REG = [['trend', 'رونددار'], ['range', 'رنج'], ['volatile', 'پرتلاطم']];
function regimeKey(r) { const c = (r && r.code) || ''; return /trend/.test(c) ? 'trend' : /range/.test(c) ? 'range' : /vol/.test(c) ? 'volatile' : null; }
const SRC_CLS = { 'SEC': 'brand', 'کنگره': 'warn', 'آن‌چین': 'up', 'EIA': 'neu', 'ETF': 'neu' };

function viewToday() {
  const d = S.data, A = d.assets;
  let h = '';
  const dg = d.digest;
  h += `<div class="card digest" style="margin-top:6px">
    <div class="between"><div class="row"><span class="h2">${esc((dg && dg.title) || 'خلاصه‌ی صبح')}</span>${dg && dg.bias ? `<span class="chip warn">${esc(dg.bias)}</span>` : ''}</div>${dg ? age(dg.time, 24 * 60) : ''}</div>
    ${dg && dg.lines ? `<div class="lines">${dg.lines.map(l => `<div>${esc(l)}</div>`).join('')}</div>` : '<div class="note">خلاصه‌ی صبح هنوز ساخته نشده؛ ساعت ۸ صبح به وقت تهران می‌رسد.</div>'}
  </div>`;
  const ib = (d.inbox || []).slice(0, 8);
  h += `<div class="card"><div class="between"><span class="h2">اعلان‌ها</span><span class="chip">${ib.length ? faS(String(ib.length)) : '۰'}</span></div>
    ${ib.length ? `<div class="list">${ib.map(n => `<div class="it"><div class="main"><div style="white-space:pre-line;font-size:13px">${n.big ? '🔴 ' : ''}${esc(n.text.length > 280 ? n.text.slice(0, 280) + '…' : n.text)}</div><div class="micro">${age(n.time, 24 * 60)}</div></div></div>`).join('')}</div>` : '<div class="note">اعلان تازه‌ای نیست. فقط تغییرات خیلی بزرگ به تلگرام هم فرستاده می‌شن.</div>'}
  </div>`;
  const cl = (S.changelog || []).slice(0, 5);
  if (cl.length) h += `<div class="card"><div class="h2">تازه‌های اپ</div><div class="list">${cl.map(c => `<div class="it"><div class="main"><div style="font-size:13px">${esc(c.text)}</div><div class="micro">${esc(c.date || '')}</div></div></div>`).join('')}</div></div>`;
  const rk = regimeKey(d.regime);
  h += `<div class="card"><div class="between"><span class="lbl">وضعیت بازار</span>${provPill()}</div>
    <div class="h1" style="margin-top:2px">${esc((d.regime && d.regime.label) || 'نامشخص')}</div>
    <div class="regime-bar">${REG.map(([k, l]) => `<span class="${rk === k ? 'on' : ''}">${l}</span>`).join('')}</div>
    ${d.regime && d.regime.note ? `<div class="note">${esc(d.regime.note)}</div>` : ''}</div>`;
  const f = d.fng || {};
  const fcard = (t, v, l, p) => `<div class="card fng"><div class="lbl" style="align-self:stretch;text-align:right">${t}</div>${fngSVG(v)}<div class="v num ${fngCls(v)}">${isNum(v) ? fa(v) : '—'}</div><div class="l ${fngCls(v)}">${isNum(v) ? esc(l || '') : 'ناموجود'}</div><div class="micro">${isNum(p) ? 'دیروز ' + fa(p) : '&nbsp;'}</div></div>`;
  h += sec('ترس و طمع', '<span class="dim">کم = ترس</span>') + `<div class="grid2">${fcard('کریپتو', f.crypto, f.crypto_label, f.crypto_prev)}${fcard('سهام آمریکا', f.stocks, f.stocks_label, f.stocks_prev)}</div>`;
  h += sec('بازارهای کلیدی', provPill()) + `<div class="grid2">${['BTC', 'GOLD', 'BRENT', 'SPX'].map(mcard).join('')}</div>`;
  const mets = Object.keys(d.assets || {}).filter(k => d.assets[k].market === 'gold');
  if (mets.length > 2) h += sec('فلزات', '<span class="dim">طلا، نقره، مس، پلاتین، پالادیوم، آلومینیوم، روی</span>') + `<div class="grid2">${mets.map(mcard).join('')}</div>`;
  const ir = d.iran;
  const iv = (k, v, c, u = 'تومان') => `<div><div class="k">${k}</div><div class="v num">${toman(v)} <span class="u">${isNum(v) ? u : ''}</span></div><div>${pct(c)}</div></div>`;
  h += sec('بازار ایران', ir ? age(ir.asof, 60) : '');
  if (ir) {
    const b = ir.coin_bubble_pct;
    h += `<div class="card"><div class="grid2 iran">${iv('دلار آزاد', ir.usd, ir.usd_chg)}${iv('تتر', ir.usdt, ir.usdt_chg)}${iv('سکه امامی', ir.coin_emami, ir.coin_chg)}${iv('طلای ۱۸ (گرم)', ir.gold18, ir.gold18_chg)}</div>
      <div class="between" style="margin-top:10px"><span class="lbl">حباب سکه امامی</span>${isNum(b) ? `<span class="chip ${b > 10 ? 'down' : b > 5 ? 'warn' : 'up'}">${fa(b.toFixed(1)).replace('.', '٫')}٪ ${b > 10 ? 'بالا' : b > 5 ? 'متوسط' : 'پایین'}</span>` : NA}</div>
      <div class="micro" style="margin-top:4px">منبع: ${esc(ir.source || '—')} · تتر منهای دلار = ${isNum(ir.usdt) && isNum(ir.usd) ? toman(ir.usdt - ir.usd) + ' تومان' : 'ناموجود'}</div></div>`;
  } else h += soon('دلار آزاد، سکه امامی، طلای ۱۸، تتر و حباب سکه');
  const top = Object.keys(A).filter(k => isNum(A[k].score && A[k].score.value)).sort((x, y) => Math.abs(A[y].score.value) - Math.abs(A[x].score.value)).slice(0, 3);
  h += sec('قوی‌ترین امتیازها', '<a data-tabgo="radar">همه در رادار</a>') + top.map(trow).join('');
  h += sec('فید سیگنال‌ها', 'SEC · کنگره · آن‌چین · EIA');
  h += d.signals && d.signals.length ? `<div class="card">${d.signals.map(s => `<div class="feed pressable" data-link="${esc(s.link || '')}">
      <span class="src chip ${SRC_CLS[s.source] || 'neu'}">${esc(s.source)}</span>
      <div style="flex:1;min-width:0"><div class="t">${esc(s.title)}</div><div class="m">${s.sym ? tk(s.sym) : ''}${s.dir ? `<span class="${s.dir === 'up' ? 'up' : 'down'}" style="font-size:12px">${s.dir === 'up' ? '▲ مثبت' : '▼ منفی'}</span>` : ''}${age(s.time, 24 * 60)}</div></div></div>`).join('')}</div>` : soon('سیگنال‌های SEC، کنگره، آن‌چین و EIA');
  h += sec('کتابخانه', 'نامه‌ها و یادداشت‌های تازه');
  h += d.library && d.library.length ? `<div class="card">${d.library.map(l => `<div class="feed lib pressable" data-link="${esc(l.link || '')}"><div style="flex:1;min-width:0"><div class="who">${esc(l.source)}</div><div class="t">${esc(l.title)}</div>${l.summary ? `<div class="s">${esc(l.summary)}</div>` : ''}</div></div>`).join('')}</div>` : soon('نامه‌های بافت، مارکس، دالیو، دامودران و هاوسل');
  h += sec('اخبار');
  h += d.news && d.news.length ? `<div class="card">${d.news.map(n => `<div class="feed pressable" data-link="${esc(n.link || '')}"><div style="flex:1;min-width:0"><div class="t" dir="auto" style="text-align:right">${esc(n.title)}</div><div class="m"><span class="micro">${esc(n.source || '')}</span>${n.also && n.also.length ? `<span class="micro" style="color:var(--accent,#14f195);margin-inline-start:6px">✓ تأیید ${faS(n.also.length + 1)} منبع</span>` : ''}${(n.tags || []).map(x => `<span class="micro" style="color:var(--accent,#14f195);margin-inline-start:6px">#${esc(x)}</span>`).join('')}${n.time ? age(n.time, 24 * 60) : ''}</div></div></div>`).join('')}</div>` : soon('اخبار');
  if (d.impact && d.impact.length) {
    const pc = v => isNum(v) ? `<span class="${v >= 0 ? 'up' : 'down'}">${v >= 0 ? '+' : ''}${faS(v.toFixed(1))}٪</span>` : 'ناموجود';
    h += sec('اثر تاریخی خبرها', 'میانگین حرکت ۲۴ ساعت بعد از خبر (از شروع ثبت)');
    h += `<div class="card"><table style="width:100%;font-size:12px;text-align:center"><tr><th>رویداد</th><th>تعداد</th><th>بیت‌کوین</th><th>S&amp;P</th><th>طلا</th><th>برنت</th></tr>${d.impact.map(r => `<tr><td>#${esc(r.tag)}</td><td>${faS(r.done)}/${faS(r.n)}</td><td>${pc(r.BTC)}</td><td>${pc(r.SPX)}</td><td>${pc(r.GOLD)}</td><td>${pc(r.BRENT)}</td></tr>`).join('')}</table></div>`;
  }
  const hl = d.health || {};
  const hd = d.health_detail || {};
  const bad = Object.entries(hl).filter(([k, v]) => !v);
  if (bad.length) h += `<div class="card"><div class="micro" style="text-align:center">منابع ناپاسخ‌گو: ${bad.map(([k]) => { const r = hd[k] || {}; return `${esc(k)} (${r.fails ? faS(r.fails) + ' بار پیاپی' : ''}${r.last_ok ? '، آخرین موفقیت ' + age(r.last_ok, 30) : ''})`; }).join(' · ')}</div></div>`;
  h += `<div class="micro" style="margin-top:18px;text-align:center">منابع: ${Object.entries(hl).map(([k, v]) => `<span style="white-space:nowrap"><span class="${v ? 'up' : 'down'}">●</span> ${esc(k)}</span>`).join(' · ')}<br>به‌روزرسانی ${age(d.updated, 30)}</div>`;
  return h + disclaimer();
}

function viewRadar() {
  const A = S.data.assets;
  const keys = Object.keys(A).filter(k => S.filter === 'all' || (S.filter === 'stock' ? ['stock', 'index'].includes(A[k].market) : A[k].market === S.filter));
  const PRE = [['none', 'همه'], ['aligned', 'همسو'], ['oversold', 'فروش‌افراطی'], ['strong', 'امتیاز بالا'], ['weak', 'امتیاز پایین'], ['whale', 'نهنگ مثبت']];
  const sv = k => { const sc = A[k].score; return sc && isNum(sc.value) ? sc.value : -999; };
  const rsiOf = k => { const m = (A[k].score && A[k].score.lenses && A[k].score.lenses.momentum); const r = m && /RSI/.test(m.note || '') ? Number(faToEn(m.note).replace(/[^0-9.]/g, '')) : null; return r; };
  const pf = { aligned: k => /^aligned/.test((A[k].score || {}).state || ''), oversold: k => { const r = rsiOf(k); return r != null && r <= 35; }, strong: k => sv(k) >= 30, weak: k => sv(k) <= -30 && sv(k) > -999, whale: k => isNum(A[k].whale) && A[k].whale > 0 };
  let ks = keys.filter(k => S.preset === 'none' || (pf[S.preset] && pf[S.preset](k)));
  const SORT = { score: k => -sv(k), chg: k => -(isNum(A[k].chg) ? A[k].chg : -999), whale: k => -(isNum(A[k].whale) ? A[k].whale : -999) };
  ks = ks.sort((x, y) => SORT[S.sortBy](x) - SORT[S.sortBy](y));
  keys.length = 0; ks.forEach(k => keys.push(k));
  let h = `<div class="between" style="margin:6px 2px 10px"><span class="h1">رادار</span>${provPill()}</div>`;
  h += `<div class="card" style="margin-bottom:10px"><div class="micro" style="margin-bottom:6px">هر نماد دلخواه (مثلاً NVDA یا SOL)</div><div class="row"><input id="tkq" dir="ltr" value="${esc(S.tkq)}" placeholder="AAPL" style="flex:1;background:var(--s3);color:var(--t1);border:0;border-radius:10px;padding:9px 12px;font-size:14px"><button class="chip brand" id="tkgo">تحلیل</button></div><div class="micro" style="margin-top:6px">ارز دیجیتال: قیمت و تغییرات زنده از CoinGecko؛ سهام: چارت و فاندامنتال در TradingView. امتیاز هاب فقط برای نمادهای رادار است.</div></div>${uniResCard()}${tkResCard()}`;
  h += mmapCard(); h += topgCard(); h += cmapCard(); h += scrCard();
  h += `<div class="seg" id="presetSeg" style="margin-bottom:8px;overflow-x:auto">${PRE.map(([k, l]) => `<button data-p="${k}" class="${S.preset === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  h += `<div class="seg" id="sortSeg" style="margin-bottom:10px">${[['score', 'مرتب: امتیاز'], ['chg', 'تغییر'], ['whale', 'نهنگ']].map(([k, l]) => `<button data-s="${k}" class="${S.sortBy === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  h += `<div class="seg" id="radarSeg" style="margin-bottom:12px">${FILTERS.map(([k, l]) => `<button data-f="${k}" class="${S.filter === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  h += `<div class="between micro" style="margin:0 4px 6px"><span>دارایی</span><span>قیمت · امتیاز هاب</span></div>`;
  h += keys.length ? keys.map(trow).join('') : `<div class="card empty">دلار، سکه، طلای ۱۸ و تتر به تومان در کارت «بازار ایران» تب امروز هستن.</div>`;
  h += `<div class="micro" style="text-align:center;margin-top:12px">امتیاز هاب از −۱۰۰ تا +۱۰۰ · «نهنگ» = جهت پول هوشمند<br>قاب رنگین یعنی همه‌ی لنزها همسو هستند</div>`;
  return h + disclaimer();
}

function viewWhales() {
  const d = S.data;
  let h = `<div class="between" style="margin:6px 2px 4px"><span class="h1">نهنگ‌ها</span>${provPill()}</div><div class="note" style="margin-top:0">پول هوشمند کجا می‌رود؟ خرید مدیران، کنگره، صندوق‌ها و کیف‌های بزرگ.</div>`;
  h += sec('خرید خوشه‌ای مدیران', 'فرم ۴ · OpenInsider');
  h += d.insiders && d.insiders.length ? `<div class="card list">${d.insiders.map(i => `<div class="it"><div class="glyph">${esc(String(i.ticker).slice(0, 4))}</div><div class="main"><div dir="ltr" style="text-align:right">${esc(i.company)}</div><div class="micro">${fa(i.insiders)} مدیر · ${jdate(i.date, { day: 'numeric', month: 'long' })} · قیمت <span dir="ltr">${esc(faS(i.price))}</span></div></div><div class="end"><span class="num up" dir="ltr" style="font-weight:700;font-size:13.5px">${esc(faS(i.value))}</span></div></div>`).join('')}</div>` : soon('خریدهای خوشه‌ای فرم ۴');
  h += sec('معاملات نمایندگان کنگره', 'Capitol Trades');
  h += d.congress && d.congress.length ? `<div class="card list">${d.congress.map(c => `<div class="it"><div class="glyph">${esc(c.ticker)}</div><div class="main"><div dir="ltr" style="text-align:right">${esc(c.member)} <span class="dim">(${esc(c.party)})</span></div><div class="micro">${jdate(c.date, { day: 'numeric', month: 'long' })} · <span dir="ltr">${esc(faS(c.amount))}</span></div></div><div class="end"><span class="chip ${c.type === 'خرید' ? 'up' : 'down'}">${esc(c.type)}</span></div></div>`).join('')}</div>` : soon('معاملات کنگره');
  h += sec('صندوق‌های بزرگ (13F)', 'Dataroma');
  h += d.funds && d.funds.length ? `<div class="card list">${d.funds.map(f => `<div class="it"><div class="glyph">${esc(f.ticker)}</div><div class="main"><div dir="ltr" style="text-align:right">${esc(f.manager)} · <span class="dim">${esc(f.fund)}</span></div><div class="micro">${esc(f.quarter)} · ${esc(f.note || '')}</div></div><div class="end"><span class="chip ${/فروش|کاهش/.test(f.move) ? 'down' : 'up'}">${esc(f.move)}</span></div></div>`).join('')}</div>` : soon('تغییرات ۱۳F صندوق‌ها');
  const cf = d.crypto_flows;
  h += sec('جریان ETFهای کریپتو', cf && cf.asof ? 'Farside · ' + jdate(cf.asof, { day: 'numeric', month: 'long' }) : 'Farside');
  if (cf && cf.etf && cf.etf.length) {
    const btc = cf.etf.filter(e => e.asset === 'BTC').slice().reverse();
    const mx = Math.max(...btc.map(e => Math.abs(e.net_musd)), 1);
    const sum = btc.reduce((s, e) => s + e.net_musd, 0);
    h += `<div class="card"><div class="between"><span class="lbl">بیت‌کوین · خالص روزانه (میلیون دلار)</span><span class="num ${sum >= 0 ? 'up' : 'down'}" dir="ltr" style="font-weight:700">${sum >= 0 ? '+' : '−'}$${nfmt(Math.abs(sum), 0)}M</span></div>
      <div class="flows">${btc.map(e => `<div><i style="height:${Math.max(4, Math.abs(e.net_musd) / mx * 54)}px;background:${e.net_musd >= 0 ? '#14F195' : '#FF5C7A'};opacity:.85"></i><small>${jdate(e.date, { day: 'numeric' })}</small></div>`).join('')}</div>
      ${cf.etf.filter(e => e.asset === 'ETH').length ? `<div class="between" style="margin-top:8px"><span class="lbl">اتریوم · آخرین روز</span>${(() => { const e = cf.etf.find(x => x.asset === 'ETH'); return `<span class="num ${e.net_musd >= 0 ? 'up' : 'down'}" dir="ltr">${e.net_musd >= 0 ? '+' : '−'}$${nfmt(Math.abs(e.net_musd), 1)}M</span>`; })()}</div>` : ''}</div>`;
  } else h += soon('جریان ورود و خروج ETFها');
  h += sec('جابه‌جایی نهنگ‌های کریپتو', 'Whale Alert');
  h += cf && cf.whales && cf.whales.length ? `<div class="card list">${cf.whales.map(w => `<div class="it"><div class="glyph">${esc(w.asset)}</div><div class="main"><div><span dir="ltr" class="num">${esc(faS(w.amount))}</span> <span class="dim" dir="ltr">(${esc(faS(w.usd))})</span></div><div class="micro">${esc(w.from)} ← ${esc(w.to)} · ${age(w.time, 24 * 60)}</div></div><div class="end"><span class="${w.dir === 'up' ? 'up' : w.dir === 'down' ? 'down' : 'dim'}" style="font-size:12px">${w.dir === 'up' ? '▲ مثبت' : w.dir === 'down' ? '▼ فشار فروش' : '◆ انتقال'}</span></div></div>`).join('')}</div>` : soon('حرکت کیف‌های بزرگ');
  h += sec('آزادسازی توکن‌ها', 'Token Unlocks');
  h += d.unlocks && d.unlocks.length ? `<div class="card list">${d.unlocks.map(u => `<div class="it"><div class="glyph">${esc(u.token)}</div><div class="main"><div><span dir="ltr" class="num">${esc(faS(u.amount))}</span> · <span class="dim" dir="ltr">${esc(faS(u.usd))}</span></div><div class="micro">${jdate(u.date, { weekday: 'long', day: 'numeric', month: 'long' })}</div></div><div class="end"><span class="chip ${u.pct_supply >= 2 ? 'warn' : 'neu'}">${fa(String(u.pct_supply)).replace('.', '٫')}٪ عرضه</span></div></div>`).join('')}</div>` : soon('آزادسازی توکن‌ها');
  return h + disclaimer();
}

/* ---------------- portfolio ---------------- */
function folioCalc() {
  const A = S.data.assets;
  const rows = S.holdings.map(x => {
    const a = A[x.sym]; const px = a && isNum(a.price) ? a.price : (isNum(x.manual) ? x.manual : null);
    const val = isNum(px) ? px * x.qty : null, cost = isNum(x.cost) ? x.cost * x.qty : null;
    return Object.assign({}, x, { a, px, val, cost, pl: isNum(val) && isNum(cost) ? val - cost : null });
  });
  const total = rows.reduce((s, r) => s + (r.val || 0), 0);
  const cost = rows.reduce((s, r) => s + (r.cost || 0), 0);
  rows.forEach(r => r.w = total ? (r.val || 0) / total : 0);
  rows.sort((a, b) => b.w - a.w);
  const crypto = rows.filter(r => r.a && r.a.market === 'crypto').reduce((s, r) => s + (r.val || 0), 0);
  const hedge = rows.filter(r => r.a && ['gold', 'iran'].includes(r.a.market)).reduce((s, r) => s + (r.val || 0), 0);
  return { rows, total, cost, crypto, hedge };
}
function behaviorWarnings() {
  const out = [], J = S.journal, now = Date.now();
  const wk = J.filter(j => now - new Date(j.date) < 7 * 864e5);
  if (wk.length > 3) out.push(`این هفته ${fa(wk.length)} معامله ثبت کرده‌ای؛ معامله‌ی زیاد معمولاً بازده را می‌خورد.`);
  const nostop = J.filter(j => !isNum(j.stop)).length;
  if (nostop) out.push(`${fa(nostop)} معامله بدون حد ضرر ثبت شده.`);
  const fomo = J.filter(j => j.side === 'buy' && isNum(j.chg_at) && j.chg_at > 5).length;
  if (fomo) out.push(`${fa(fomo)} خرید بعد از رشد بیش از ۵٪ همان روز بوده؛ مراقب ترس از جا ماندن (FOMO) باش.`);
  const skip = J.filter(j => isNum(j.checks) && j.checks < 6).length;
  if (skip) out.push(`${fa(skip)} معامله بدون تیک همه‌ی موارد چک‌لیست ثبت شده.`);
  return out;
}
function viewFolio() {
  const A = S.data.assets, F = folioCalc(), rate = S.rate;
  let h = `<div class="between" style="margin:6px 2px 10px"><span class="h1">سبد من</span><span class="micro">${Store.cloud ? 'ذخیره در فضای ابری تلگرام' : 'ذخیره روی همین دستگاه'}</span></div>`;
  const pl = F.total - F.cost;
  h += `<div class="card raised"><div class="lbl">ارزش کل سبد</div>
    <div class="bigpx num" style="font-size:30px;line-height:38px">${F.rows.length ? usd(F.total) : usd(0)}</div>
    <div class="between"><span class="mut num">${isNum(rate) && F.total ? toman(F.total * rate) + ' تومان' : 'معادل تومانی: نرخ دلار را وارد کن'}</span>${F.cost ? `<span>${pct(pl / F.cost * 100)}</span>` : ''}</div>
    <button class="btn small" data-act="rate" style="margin-top:10px;width:100%">نرخ دلار: ${isNum(rate) ? nfmt(rate) + ' تومان' : 'وارد نشده'} · ویرایش</button>
    ${F.rows.length ? `<div class="alloc">${F.rows.map((r, i) => `<i style="width:${(r.w * 100).toFixed(2)}%;background:${PAL[i % PAL.length]}"></i>`).join('')}</div>
    <div class="legend">${F.rows.map((r, i) => `<span><b style="background:${PAL[i % PAL.length]}"></b>${tk(r.sym)} ${fa(Math.round(r.w * 100))}٪</span>`).join('')}</div>` : ''}
  </div>`;
  // toman-adjusted return: USD return x dollar move since baseline rate
  if (F.cost > 0 && F.total > 0) {
    const mk = isNum(S.data.iran && S.data.iran.usd) ? S.data.iran.usd : rate, r0 = S.rate0;
    if (isNum(mk) && isNum(r0) && r0 > 0) {
      const ru = F.total / F.cost - 1, rd = mk / r0 - 1, rt = (1 + ru) * (1 + rd) - 1;
      h += `<div class="card" style="margin-top:10px"><div class="between"><span class="lbl">بازده تومانی سبد</span><span>${pct(rt * 100)}</span></div>
        <div class="grid3" style="margin-top:8px"><div class="kv"><div class="k">بازده دلاری</div><div class="v">${pct(ru * 100)}</div></div><div class="kv"><div class="k">تغییر دلار از نرخ مبنا</div><div class="v">${pct(rd * 100)}</div></div><div class="kv"><div class="k">نرخ مبنا</div><div class="v num">${nfmt(r0)}</div></div></div>
        <div class="micro" style="margin-top:6px">بازده تومانی = (۱ + بازده دلاری) × (۱ + تغییر دلار) − ۱. نرخ مبنا اولین نرخی است که ثبت کرده‌ای؛ با «نرخ دلار» می‌توانی عوض کنی. نرخ فعلی: دلار آزاد بازار.</div>
        <button class="btn small" data-act="rate0" style="margin-top:8px;width:100%">ثبت نرخ فعلی به‌عنوان نرخ مبنا</button></div>`;
    }
  }
  const warns = [];
  const big = F.rows.find(r => r.w > 0.4);
  if (big) warns.push(`تمرکز بالا: ${esc((big.a && big.a.name) || big.sym)} ${fa(Math.round(big.w * 100))}٪ سبد است (بیش از ۴۰٪).`);
  if (F.total && F.hedge / F.total > 0.5) warns.push(`طلا، نقره و دلار با هم هم‌بسته‌اند و یک «سبد پوشش» حساب می‌شوند: ${fa(Math.round(F.hedge / F.total * 100))}٪ سبد.`);
  if (F.total && F.crypto / F.total > 0.5) warns.push(`بیت‌کوین، اتریوم و سولانا بسیار هم‌بسته‌اند: ${fa(Math.round(F.crypto / F.total * 100))}٪ سبد در کریپتو.`);
  behaviorWarnings().forEach(w => warns.push(w));
  if (warns.length) h += `<div style="margin-top:10px">${warns.map(w => `<div class="warnbox"><span>⚠︎</span><span>${w}</span></div>`).join('')}</div>`;
  // drawdown circuit breaker (method after tradermonty/claude-trading-skills, MIT; reimplemented)
  if (F.total > 0) {
    if (!isNum(S.peak) || F.total > S.peak) { S.peak = F.total; Store.set('peak', String(F.total)); }
    const dd = (F.total / S.peak - 1) * 100, ad = Math.abs(dd);
    const lv = ad < 5 ? ['ok', 'عادی', 'اندازه‌ی معاملات طبق برنامه'] : ad < 10 ? ['warn', 'احتیاط', 'اندازه‌ی معاملات جدید را نصف کن'] : ad < 15 ? ['down', 'ترمز', 'فقط کاهش ریسک؛ خرید جدید نکن'] : ['down', 'توقف', 'معامله‌ی جدید نکن؛ سبد و دلیل افت را مرور کن'];
    h += `<div class="card" style="margin-top:10px"><div class="between"><span class="lbl">قطع‌کننده‌ی افت سبد</span><span class="chip ${lv[0] === 'ok' ? 'up' : lv[0]}">${lv[1]}</span></div>
      <div class="grid3" style="margin-top:8px"><div class="kv"><div class="k">افت از سقف ثبت‌شده</div><div class="v ${ad >= 5 ? 'down' : ''}">${fa(ad.toFixed(1))}٪</div></div><div class="kv"><div class="k">سقف سبد</div><div class="v">${usd(S.peak)}</div></div></div>
      <div class="micro" style="margin-top:6px">${lv[2]}. آستانه‌ها: ۵٪ احتیاط، ۱۰٪ ترمز، ۱۵٪ توقف. فقط یک قاعده‌ی نظم است، نه توصیه.</div></div>`;
  }
  // pre-trade discipline gate (method after tradermonty/claude-trading-skills, MIT; reimplemented)
  { const G = S.gate || (S.gate = {}), items = [['thesis', 'دلیل خرید را در یک جمله نوشته‌ام'], ['stop', 'حد ضرر و محل خروج را قبل از ورود تعیین کرده‌ام'], ['risk', 'ریسک این معامله ≤ ۱ تا ۲٪ کل سبد است'], ['fomo', 'به‌خاطر ترس از جا ماندن (FOMO) یا خبر داغ وارد نمی‌شوم'], ['plan', 'اندازه‌ی پوزیشن را با ماشین‌حساب ریسک حساب کرده‌ام']];
    const auto = []; if (F.total > 0 && isNum(S.peak)) { const ad = Math.abs((F.total / S.peak - 1) * 100); auto.push([ad < 10, 'افت سبد زیر ۱۰٪ است (قطع‌کننده اجازه می‌دهد)']); }
    if (big) auto.push([false, 'سبد روی یک دارایی متمرکز است (بیش از ۴۰٪)']); else if (F.rows.length) auto.push([true, 'تمرکز تک‌دارایی زیر ۴۰٪ است']);
    const done = items.filter(i => G[i[0]]).length, okAuto = auto.every(a => a[0]), pass = done === items.length && okAuto;
    h += `<div class="card" style="margin-top:10px"><div class="between"><span class="lbl">دروازه‌ی نظم پیش از معامله</span><span class="chip ${pass ? 'up' : 'warn'}">${pass ? 'آماده' : fa(done) + '/' + fa(items.length)}</span></div>
      ${items.map(i => `<div class="hrow" data-act="gate" data-id="${i[0]}" style="min-height:34px"><span style="font-size:16px">${G[i[0]] ? '☑' : '☐'}</span><div style="flex:1;font-size:13px">${i[1]}</div></div>`).join('')}
      ${auto.map(a => `<div class="micro" style="line-height:24px"><span class="${a[0] ? 'up' : 'down'}">${a[0] ? '✓' : '✗'}</span> ${a[1]}</div>`).join('')}
      <div class="micro" style="margin-top:6px">${pass ? 'همه‌ی شروط برقرار است؛ تصمیم نهایی با خودت.' : 'تا همه‌ی موارد تیک نخورده، معامله‌ی جدید نکن.'} فقط ابزار نظم است، نه توصیه.</div></div>`; }
  h += sec('دارایی‌ها', '<a data-act="holding">+ افزودن</a>');
  h += F.rows.length ? `<div class="card">${F.rows.map(r => `<div class="hrow" data-act="holding" data-id="${r.id}">
      <div class="glyph">${esc(r.sym.slice(0, 4))}</div>
      <div style="flex:1;min-width:0"><div style="font-size:14px;font-weight:600">${esc((r.a && r.a.name) || r.sym)}</div><div class="micro num">${nfmt(r.qty, r.qty < 10 ? 4 : 2)} واحد · میانگین ${isNum(r.cost) ? '$' + price(r.cost) : '—'}</div></div>
      <div style="text-align:left"><div class="num" style="font-weight:700">${usd(r.val)}</div><div style="font-size:12px">${isNum(r.pl) && r.cost ? pct(r.pl / r.cost * 100) : ''}</div></div></div>`).join('')}</div>`
    : `<div class="card empty">هنوز دارایی‌ای ثبت نکرده‌ای.<br><button class="btn primary small" data-act="holding" style="margin:10px auto 0;padding:0 20px">افزودن اولین دارایی</button></div>`;
  // portfolio intelligence (corr / risk parity)
  h += sec('هوش سبد', 'همبستگی و توزیع ریسک');
  const PF = S.data.portfolio, hs = F.rows.filter(r => PF && PF.syms && PF.syms.includes(r.sym) && r.val);
  if (PF && hs.length >= 2 && F.total) {
    const ix = hs.map(r => PF.syms.indexOf(r.sym)), tw = hs.reduce((s, r) => s + r.val, 0);
    const w = hs.map(r => r.val / tw), vol = hs.map(r => PF.vol[r.sym]);
    let v2 = 0; hs.forEach((_, i) => hs.forEach((_, j) => { const c = PF.matrix[ix[i]][ix[j]]; v2 += w[i] * w[j] * vol[i] * vol[j] * (c == null ? (i === j ? 1 : 0) : c); }));
    const pvol = Math.sqrt(v2), wavg = w.reduce((s, x, i) => s + x * vol[i], 0), dr = pvol ? wavg / pvol : null;
    const invs = hs.map((r, i) => 1 / vol[i]), it = invs.reduce((a, b) => a + b, 0);
    let pairs = []; hs.forEach((a, i) => hs.forEach((b, j) => { if (j > i) { const c = PF.matrix[ix[i]][ix[j]]; if (c != null) pairs.push([a.sym, b.sym, c]); } }));
    pairs.sort((x, y) => y[2] - x[2]);
    h += `<div class="card"><div class="grid3"><div class="kv"><div class="k">نوسان سالانه سبد</div><div class="v">${fa(pvol.toFixed(1))}٪</div></div><div class="kv"><div class="k">ضریب تنوع</div><div class="v">${dr ? fa(dr.toFixed(2)) : 'ناموجود'}</div></div><div class="kv"><div class="k">بدترین افت (۶ ماه)</div><div class="v down">${fa(Math.min(...hs.map(r => PF.mdd[r.sym])).toFixed(0))}٪</div></div></div>
    ${PF.beta && PF.beta.SPX !== undefined ? (() => { let pb = 0, pr = 0, okb = true; hs.forEach((r, i) => { const b = PF.beta[r.sym]; if (b === undefined) okb = false; else pb += w[i] * b; const q = PF.ret && PF.ret[r.sym]; if (q !== undefined) pr += w[i] * q; }); const sp = PF.ret && PF.ret.SPX; return `<div class="grid3" style="margin-top:10px"><div class="kv"><div class="k">بتا نسبت به S&amp;P</div><div class="v">${okb ? fa(pb.toFixed(2)) : 'ناموجود'}</div></div><div class="kv"><div class="k">بازده ۶ ماه سبد*</div><div class="v">${pct(pr, 1)}</div></div><div class="kv"><div class="k">بازده ۶ ماه S&amp;P</div><div class="v">${isNum(sp) ? pct(sp, 1) : 'ناموجود'}</div></div></div><div class="micro">*با وزن فعلی، تقریبی</div>`; })() : ''}
    ${pairs.length ? `<div class="lbl" style="margin-top:10px">هم‌بسته‌ترین‌ها</div>${pairs.slice(0, 3).map(p => `<div class="micro" style="font-size:12px;line-height:22px">${tk(p[0])} ↔ ${tk(p[1])} · ${fa(p[2].toFixed(2))}${p[2] > 0.7 ? ' <span class="warn">تنوع واقعی نیست</span>' : ''}</div>`).join('')}` : ''}
    <div class="lbl" style="margin-top:10px">وزن پیشنهادی برابری ریسک (در برابر وزن فعلی)</div>
    ${hs.map((r, i) => { const t = invs[i] / it, d = (t - w[i]) * 100; return `<div class="between micro" style="font-size:12.5px;line-height:26px"><span>${tk(r.sym)}</span><span class="num">${fa(Math.round(w[i] * 100))}٪ ← ${fa(Math.round(t * 100))}٪ <span class="${Math.abs(d) < 5 ? 'dim' : d > 0 ? 'up' : 'down'}">${Math.abs(d) < 5 ? 'تراز' : d > 0 ? 'افزایش' : 'کاهش'}</span></span></div>`; }).join('')}
    <div class="micro" style="margin-top:6px">قانون بازتراز: اگر وزن هر دارایی بیش از ۵ درصد‌امتیاز از هدف دور شد. این فقط محاسبه است، نه توصیه.</div></div>`;
    if (PF.ret && hs.every(r => PF.ret[r.sym] !== undefined)) {
      const pr = hs.reduce((a, r, i) => a + w[i] * PF.ret[r.sym], 0), ann = pr * 252 / (PF.days || 120);
      const sh = pvol ? ann / pvol : null, pdd = PF.mdd ? hs.reduce((a, r, i) => a + w[i] * (PF.mdd[r.sym] || 0), 0) : null;
      const bm = [['SPX', 'S&P 500'], ['GOLD', 'طلا'], ['BTC', 'بیت‌کوین']].filter(b => PF.ret[b[0]] !== undefined);
      h += `<div class="lbl" style="margin-top:10px">عملکرد ${fa(PF.days || 120)} روز اخیر در برابر شاخص‌ها</div>
      <div class="grid3"><div class="kv"><div class="k">بازده سبد</div><div class="v ${pr >= 0 ? 'up' : 'down'}">${pct(pr, 1)}</div></div><div class="kv"><div class="k">نسبت شارپ (تقریبی)</div><div class="v">${sh == null ? 'ناموجود' : fa(sh.toFixed(2))}</div></div><div class="kv"><div class="k">افت تقریبی از سقف</div><div class="v down">${pdd == null ? 'ناموجود' : fa(pdd.toFixed(1)) + '٪'}</div></div></div>
      ${bm.map(b => { const d = pr - PF.ret[b[0]]; return `<div class="between micro" style="font-size:12.5px;line-height:26px"><span>${b[1]} ${pct(PF.ret[b[0]], 1)}</span><span class="${d >= 0 ? 'up' : 'down'}">${d >= 0 ? 'جلوتر' : 'عقب‌تر'} ${fa(Math.abs(d).toFixed(1))} درصدامتیاز</span></div>`; }).join('')}
      <div class="micro">تقریبی: وزن فعلی روی تاریخچه‌ی هر دارایی؛ ریسک‌فری صفر.</div>`;
    }
  } else h += `<div class="card empty">با ثبت دست‌کم دو دارایی، همبستگی و وزن متعادل نمایش داده می‌شود.</div>`;
  // scenarios
  h += sec('سناریوهای تومانی', 'اگر فردا…');
  if (F.total && isNum(rate)) {
    const base = F.total * rate;
    const sc = [['دلار ۲۰٪ گران شود', F.total * rate * 1.2], ['کریپتو ۳۰٪ بریزد', (F.total - F.crypto * 0.3) * rate], ['هر دو با هم', (F.total - F.crypto * 0.3) * rate * 1.2], ['دلار ۱۵٪ ارزان شود', F.total * rate * 0.85]];
    h += `<div class="card list">${sc.map(([l, v]) => `<div class="it"><div class="main"><div>${l}</div></div><div class="end num" style="font-weight:700">${toman(v)} <span class="micro">تومان</span></div><div style="width:64px;text-align:left">${pct((v / base - 1) * 100, 1)}</div></div>`).join('')}</div>`;
  } else h += `<div class="card empty">برای دیدن سناریوها، دارایی و نرخ دلار را وارد کن.</div>`;
  // alerts
  { const al = (S.data.alerts || []); h += sec('آلارم‌های قیمت', `${fa(al.length)} فعال`);
    h += `<div class="card list">${al.length ? al.map((a, i) => `<div class="it"><div class="main"><div>${esc((S.data.assets[a.sym] || {}).name || a.sym)} ${alDesc(a)}</div></div><button class="btn small" data-act="al-del" data-i="${i + 1}">حذف</button></div>`).join('') : '<div class="empty">آلارمی نداری.</div>'}</div>`;
    h += `<div class="btns"><button class="btn primary" data-act="alert-new">آلارم جدید</button></div>`; }
  // journal
  h += sec('ژورنال معاملات', `${fa(S.journal.length)} مورد`);
  h += `<div class="btns"><button class="btn" data-act="checklist">چک‌لیست پیش از معامله</button><button class="btn primary" data-act="journal">ثبت معامله</button></div>`;
  if (S.journal.length) h += `<div class="card list" style="margin-top:10px">${S.journal.slice().reverse().slice(0, 8).map(j => {
    const rr = isNum(j.stop) && isNum(j.target) && isNum(j.price) && j.price !== j.stop ? Math.abs((j.target - j.price) / (j.price - j.stop)) : null;
    return `<div class="it"><span class="chip ${j.side === 'buy' ? 'up' : 'down'}">${j.side === 'buy' ? 'خرید' : 'فروش'}</span><div class="main"><div>${tk(j.sym)} <span class="mut" style="font-size:12.5px">${esc(j.reason || 'بدون دلیل')}</span></div><div class="micro">${jdate(j.date, { day: 'numeric', month: 'long' })} · ورود ${price(j.price) || '—'} · حد ضرر ${price(j.stop) || '<span class="warn">ندارد</span>'} · هدف ${price(j.target) || '—'}${rr ? ' · R ' + fa(rr.toFixed(1)).replace('.', '٫') : ''}</div></div></div>`;
  }).join('')}</div>`;
  // paper
  const P = paperCalc();
  h += sec('معامله‌ی کاغذی', 'تمرین بدون پول واقعی');
  h += `<div class="card"><div class="grid3">
      <div class="kv"><div class="k">ارزش</div><div class="v">${usd(P.equity)}</div></div>
      <div class="kv"><div class="k">نقد</div><div class="v">${usd(P.cash)}</div></div>
      <div class="kv"><div class="k">سود/زیان</div><div class="v">${pct((P.equity / 10000 - 1) * 100, 1)}</div></div></div>
    ${P.pos.length ? `<div class="list" style="margin-top:10px">${P.pos.map(p => `<div class="it"><div class="main"><div>${tk(p.sym)} <span class="micro num">${nfmt(p.qty, 4)}</span></div></div><div class="end">${usd(p.val)}</div></div>`).join('')}</div>` : ''}
    <button class="btn small" data-act="paper" style="width:100%;margin-top:10px">معامله‌ی کاغذی جدید</button></div>`;
  // scorecard
  const sc = S.data.scorecard;
  h += sec('کارنامه‌ی سیگنال‌ها', 'درست‌ها و اشتباه‌ها');
  if (sc && isNum(sc.signals)) {
    const hr = sc.signals ? sc.hits / sc.signals : 0;
    h += `<div class="card"><div class="grid3"><div class="kv"><div class="k">سیگنال</div><div class="v">${fa(sc.signals)}</div></div><div class="kv"><div class="k">درست</div><div class="v up">${fa(sc.hits)}</div></div><div class="kv"><div class="k">میانگین ۵ روزه</div><div class="v">${pct(sc.avg_ret, 1)}</div></div></div>
      <div class="scbar"><i style="width:${(hr * 100).toFixed(1)}%"></i></div><div class="micro" style="margin-top:4px">نرخ موفقیت ${fa(Math.round(hr * 100))}٪ · ${fa(sc.signals - sc.hits)} اشتباه</div>
      ${sc.recent && sc.recent.length ? `<div class="list" style="margin-top:8px">${sc.recent.map(r => { const ok = (r.label === 'فروش' ? -1 : 1) * r.ret_5d > 0; return `<div class="it"><span class="${ok ? 'up' : 'down'}" style="font-weight:800">${ok ? '✓' : '✗'}</span><div class="main"><div>${tk(r.sym)} <span class="mut" style="font-size:12.5px">${esc(r.label)}</span></div><div class="micro">${jdate(r.date, { day: 'numeric', month: 'long' })}</div></div><div class="end">${pct(r.ret_5d, 1)}</div></div>`; }).join('')}</div>` : ''}
      ${sc.misses && sc.misses.length ? `<div class="lbl" style="margin-top:8px">چرا اشتباه شد؟</div>${sc.misses.map(m => `<div class="micro" style="font-size:12px;line-height:22px">${tk(m.sym)} · ${esc(m.why || '')}</div>`).join('')}` : ''}</div>`;
  } else h += soon('کارنامه‌ی سیگنال‌ها');
  // monthly review
  const mJ = S.journal.filter(j => j.date && j.date.slice(0, 7).replace('-', '') === monthKey());
  h += sec('مرور ماهانه', JDF({ month: 'long', year: 'numeric' }).format(new Date()));
  h += `<div class="card"><div class="grid3"><div class="kv"><div class="k">معامله</div><div class="v">${fa(mJ.length)}</div></div><div class="kv"><div class="k">با حد ضرر</div><div class="v">${mJ.length ? fa(Math.round(mJ.filter(j => isNum(j.stop)).length / mJ.length * 100)) + '٪' : '—'}</div></div><div class="kv"><div class="k">کاغذی</div><div class="v">${pct((P.equity / 10000 - 1) * 100, 1)}</div></div></div>
    ${S.data.self_review && S.data.self_review.rows ? `<div class="lbl" style="margin-top:10px">عملکرد مدل‌ها${S.data.self_review.compared_with ? ' نسبت به ماه قبل' : ' (ماه اول؛ مقایسه از ماه بعد)'}</div><div class="list">${S.data.self_review.rows.map(r => `<div class="it"><div class="main"><div>${esc(r.label)}</div><div class="micro">${esc(r.delta || '')}</div></div><div class="end">${esc(r.grade)} · ${isNum(r.hit20) ? fa(Math.round(r.hit20 * 100)) + '٪' : 'ناموجود'}</div></div>`).join('')}</div>` : ''}
    <div class="field"><label>این ماه چه یاد گرفتم؟ چه چیزی را تکرار نمی‌کنم؟</label><textarea id="reviewTxt" placeholder="مثلاً: بدون حد ضرر وارد نشوم.">${esc(S.review)}</textarea></div></div>`;
  h += `<button class="btn wide" data-act="backup" style="width:100%;margin-top:18px">خروجی بکاپ</button>`;
  return h + disclaimer();
}
function paperCalc() {
  const A = S.data.assets, pos = {};
  let cash = 10000;
  (S.paper.trades || []).forEach(t => { const q = t.side === 'buy' ? t.qty : -t.qty; pos[t.sym] = (pos[t.sym] || 0) + q; cash -= q * t.price; });
  const list = Object.entries(pos).filter(([, q]) => Math.abs(q) > 1e-9).map(([sym, qty]) => { const p = A[sym] && A[sym].price; return { sym, qty, val: isNum(p) ? p * qty : 0 }; });
  return { cash, pos: list, equity: cash + list.reduce((s, p) => s + p.val, 0) };
}

/* ---------------- calendar ---------------- */
const KIND = [['all', 'همه'], ['macro', 'کلان'], ['earnings', 'سود شرکت‌ها'], ['oil', 'نفت'], ['unlock', 'توکن'], ['cot', 'COT']];
function viewCal() {
  const cal = (S.data.calendar || []).filter(e => S.calFilter === 'all' || e.kind === S.calFilter).slice().sort((a, b) => a.date < b.date ? -1 : 1);
  let h = `<div class="between" style="margin:6px 2px 10px"><span class="h1">تقویم</span><span class="micro">به وقت محلی رویداد</span></div>`;
  const mc = S.data.macro || [];
  h += sec('داشبورد کلان آمریکا', 'FRED');
  h += mc.length ? `<div class="card list">${mc.map(m => { const big = Math.abs(m.value) >= 1000; const f = x => faS(big ? Math.round(x).toLocaleString('en-US') : (+x).toFixed(2)); const c = m.chg_period; return `<div class="it"><div class="main"><div>${esc(m.name)}</div><div class="micro">${esc(m.note)} · ${esc(m.date)}</div></div><div style="width:64px">${m.spark && m.spark.length > 3 ? sparkSVG(m.spark, 64, 24) : ''}</div><div class="end"><span class="num" dir="ltr" style="font-weight:700">${f(m.value)}${big || m.nopct ? '' : '٪'}</span>${c == null ? '' : `<div class="micro num ${c >= 0 ? 'up' : 'down'}" dir="ltr">${c >= 0 ? '▲' : '▼'} ${f(Math.abs(c))} (ماه)</div>`}</div></div>`; }).join('')}</div>` : `<div class="card empty">داده‌ی کلان ناموجود</div>`;
  const bs = S.data.screener || [];
  if (bs.length >= 50) {
    const pc = f => Math.round(100 * bs.filter(f).length / bs.length);
    const rows = [['RSI بالای ۵۰ (مومنتوم مثبت)', pc(x => x.rsi != null && x.rsi > 50)], ['نزدیک سقف ۵۲ هفته (بالای ۸۰٪ بازه)', pc(x => x.pos52 != null && x.pos52 >= 80)], ['نزدیک کف ۵۲ هفته (زیر ۲۰٪ بازه)', pc(x => x.pos52 != null && x.pos52 <= 20)], ['بالای میانگین ۲۰۰ روزه (روند بلندمدت صعودی)', (() => { const k = bs.filter(x => x.a200 != null); return k.length ? Math.round(100 * k.filter(x => x.a200).length / k.length) : null; })()], ['بالای میانگین ۵۰ روزه', (() => { const k = bs.filter(x => x.a50 != null); return k.length ? Math.round(100 * k.filter(x => x.a50).length / k.length) : null; })()], ['بازده ماهانه مثبت', pc(x => x.m1 != null && x.m1 > 0)], ['بازده سالانه مثبت', pc(x => x.y1 != null && x.y1 > 0)]];
    h += sec('پهنای بازار (' + fa(bs.length) + ' سهم)', 'screener');
    h += `<div class="card list">${rows.map(r => `<div class="it"><div class="main">${r[0]}</div><b class="num">${r[1] == null ? 'ناموجود' : fa(r[1]) + '٪'}</b></div>`).join('')}</div>`;
  }
  const sc = S.data.sectors;
  h += sec('نقشه‌ی بخش‌های بازار آمریکا', 'SPDR');
  h += sc && sc.items ? `<div class="card"><div class="micro" style="margin-bottom:8px">پهنای بازار: <b class="num">${fa(sc.breadth)}٪</b> بخش‌ها بالای میانگین ۵۰ روزه</div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">${sc.items.slice().sort((x, y) => y.d5 - x.d5).map(x => `<div style="padding:8px;border-radius:10px;background:rgba(${x.d5 >= 0 ? '20,241,149' : '255,77,109'},${Math.min(.45, .08 + Math.abs(x.d5) / 12)});text-align:center"><div style="font-size:12px">${esc(x.name)}</div><div class="num" dir="ltr" style="font-weight:700">${x.d5 >= 0 ? '+' : ''}${faS(x.d5.toFixed(1))}٪</div><div class="micro">${esc(x.symbol)} · ماه ${x.m1 >= 0 ? '+' : ''}${faS(x.m1.toFixed(0))}٪</div></div>`).join('')}</div><div class="micro" style="margin-top:6px">رنگ = بازده ۵ روزه</div></div>` : `<div class="card empty">ناموجود</div>`;
  const cm = S.data.cryptomap;
  h += sec('نقشه‌ی ۳۰ کریپتوی برتر', 'CoinGecko');
  h += cm && cm.items ? `<div class="card"><div class="micro" style="margin-bottom:8px">${fa(cm.up_pct)}٪ از ارزها در ۲۴ ساعت گذشته مثبت‌اند</div><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:5px">${cm.items.map(x => { const d = x.d1 == null ? 0 : x.d1; return `<div style="padding:6px 2px;border-radius:9px;background:rgba(${d >= 0 ? '20,241,149' : '255,77,109'},${Math.min(.45, .08 + Math.abs(d) / 14)});text-align:center"><div style="font-size:12px;font-weight:700" dir="ltr">${esc(x.symbol)}</div><div class="num" dir="ltr" style="font-size:12px">${x.d1 == null ? 'ناموجود' : (d >= 0 ? '+' : '') + faS(d.toFixed(1)) + '٪'}</div></div>`; }).join('')}</div><div class="micro" style="margin-top:6px">رنگ = بازده ۲۴ ساعته</div></div>` : `<div class="card empty">ناموجود</div>`;
  const er = S.data.earnings || [];
  h += sec('گزارش سود غول‌ها (۱۰ روز آینده)', 'Nasdaq');
  h += er.length ? `<div class="card list">${er.map(e => `<div class="it"><div class="main"><div>${esc(e.symbol)} · ${esc(e.name)}</div><div class="micro">${jdate(e.date, { day: 'numeric', month: 'long' })}${e.time ? ' · ' + e.time : ''} · ارزش ${fa(e.cap_b)} میلیارد$</div></div><div class="end num" dir="ltr">${e.eps ? 'EPS ' + esc(e.eps) : 'ناموجود'}</div></div>`).join('')}</div>` : `<div class="card empty">ناموجود</div>`;
  const si = S.data.short_interest || [];
  h += sec('شورت‌اینترست (فروش استقراضی)', 'Nasdaq');
  h += si.length ? `<div class="card list">${si.map(x => `<div class="it"><div class="main"><div>${esc(x.symbol)}</div><div class="micro">تا ${esc(x.date)} · ${faS(x.shares_m)} میلیون سهم</div></div><div class="end"><span class="num" dir="ltr" style="font-weight:700">${faS(x.dtc)} روز تا پوشش</span><div class="micro num ${x.chg > 0 ? 'down' : 'up'}" dir="ltr">${x.chg == null ? 'ناموجود' : (x.chg > 0 ? '▲ ' : '▼ ') + faS(Math.abs(x.chg)) + '٪'}</div></div></div>`).join('')}</div><div class="micro" style="margin:4px 2px">روز تا پوشش بالا = شورت‌های انبوه؛ احتمال فشار صعودی (short squeeze) و ریسک نوسان.</div>` : `<div class="card empty">ناموجود</div>`;
  const dvd = S.data.dividends || [];
  h += sec('سود نقدی سهم‌ها (بازده و رشد)', 'Yahoo');
  h += dvd.length ? `<div class="card list">${dvd.map(x => `<div class="it"><div class="main"><div>${esc(x.symbol)}</div><div class="micro">آخرین پرداخت ${faS(x.last_amount)}$ در ${esc(x.last_date)} · سالانه ${faS(x.annual)}$ · رشد ۵ ساله ${x.g5 == null ? 'ناموجود' : faS(x.g5) + '٪'} · ${fa(x.streak)} سال افزایش متوالی</div></div><div class="end"><span class="num" dir="ltr" style="font-weight:700">${faS(x.yield)}٪</span></div></div>`).join('')}</div><div class="micro" style="margin:4px 2px">بازده خیلی بالا گاهی هشدار کاهش سود است؛ رشد پایدار و سابقه‌ی افزایش متوالی مهم‌تر از عدد بازده است.</div>` : `<div class="card empty">ناموجود</div>`;
  const dv = S.data.derivs || [];
  h += sec('مشتقات کریپتو (فاندینگ و اوپن‌اینترست)', 'OKX');
  h += dv.length ? `<div class="card list">${dv.map(x => `<div class="it"><div class="main"><div>${esc(x.name)} · ${esc(x.symbol)}</div><div class="micro">اوپن‌اینترست ${faS(x.oi_usd_m)} میلیون$ · لانگ/شورت ${x.ls == null ? 'ناموجود' : faS(x.ls)}</div><div class="micro">لیکوئید اخیر: لانگ ${x.liq_long_m == null ? 'ناموجود' : faS(x.liq_long_m) + ' م$'} · شورت ${x.liq_short_m == null ? 'ناموجود' : faS(x.liq_short_m) + ' م$'}</div></div><div class="end"><span class="num ${x.funding_apr > 30 ? 'down' : x.funding_apr < 0 ? 'up' : ''}" dir="ltr" style="font-weight:700">${faS(x.funding_apr)}٪ سالانه</span><div class="micro num" dir="ltr">فاندینگ ${faS(x.funding_pct)}٪</div></div></div>`).join('')}</div><div class="micro" style="margin:4px 2px">فاندینگ بسیار مثبت = ازدحام لانگ‌ها و ریسک ریزش ناگهانی؛ منفی = شورت‌های شلوغ و احتمال فشار صعودی.</div>` : `<div class="card empty">ناموجود</div>`;
  const ct = S.data.cot || [];
  h += sec('موقعیت پول هوشمند در کالاها (COT)', 'CFTC');
  h += ct.length ? `<div class="card list">${ct.map(x => `<div class="it"><div class="main"><div>${esc(x.name)}${x.signal && x.signal !== 'خنثی' ? ` <span class="micro" style="color:${x.pctile >= 90 ? 'var(--down,#ff5c7a)' : 'var(--up,#14f195)'}">· ${esc(x.signal)}</span>` : ''}</div><div class="micro">تا ${esc(x.date)} · خالص ${faS(Math.round(x.net).toLocaleString('en-US'))} قرارداد · ${faS(x.net_pct_oi)}٪ اوپن‌اینترست · هفته ${x.chg_w >= 0 ? '+' : ''}${faS(Math.round(x.chg_w).toLocaleString('en-US'))}</div></div><div style="width:64px">${sparkSVG(x.spark, 64, 24)}</div><div class="end"><span class="num ${x.pctile >= 90 ? 'down' : x.pctile <= 10 ? 'up' : ''}" dir="ltr" style="font-weight:700">صدک ${faS(x.pctile)}</span></div></div>`).join('')}</div><div class="micro" style="margin:4px 2px">خالص لانگ مدیران پول (صندوق‌های سفته‌باز). صدک بالای ۹۰ = ازدحام لانگ و ریسک اصلاح؛ زیر ۱۰ = ازدحام شورت و احتمال برگشت. به‌روزرسانی هفتگی (جمعه).</div>` : `<div class="card empty">ناموجود</div>`;
  const ei = S.data.eia || [];
  h += sec('موجودی هفتگی نفت و بنزین آمریکا', 'EIA');
  h += ei.length ? `<div class="card list">${ei.map(x => `<div class="it"><div class="main"><div>${esc(x.name)}</div><div class="micro">تا ${esc(x.date)} · ${faS(x.level)} میلیون بشکه · هفته ${x.chg_w >= 0 ? '+' : ''}${faS(x.chg_w)}</div></div><div style="width:64px">${sparkSVG(x.spark, 64, 24)}</div><div class="end"><span class="num ${x.pctile >= 90 ? 'down' : x.pctile <= 10 ? 'up' : ''}" dir="ltr" style="font-weight:700">صدک ${faS(x.pctile)}</span></div></div>`).join('')}</div><div class="micro" style="margin:4px 2px">صدک نسبت به ۵ سال اخیر. موجودی بالا (صدک بالا) = فشار نزولی روی نفت؛ موجودی پایین = حمایت قیمتی. گزارش چهارشنبه‌ها.</div>` : `<div class="card empty">ناموجود</div>`;
  const oc = S.data.onchain || [];
  h += sec('آنچین: MVRV (ارزش بازار به قیمت تحقق‌یافته)', 'CoinMetrics');
  h += oc.length ? `<div class="card list">${oc.map(x => `<div class="it"><div class="main"><div>${esc(x.name)} · ${esc(x.symbol)}</div><div class="micro">${esc(x.zone)} · ۳۰ روز ${x.chg_30d == null ? 'ناموجود' : (x.chg_30d >= 0 ? '+' : '') + faS(x.chg_30d) + '٪'}</div><div class="micro">جریان خالص صرافی‌ها ۷ روز: ${x.netflow_7d == null ? 'ناموجود' : '<span class="num ' + (x.netflow_7d > 0 ? 'down' : 'up') + '" dir="ltr">' + (x.netflow_7d >= 0 ? '+' : '') + faS(x.netflow_7d) + ' ' + esc(x.symbol) + '</span> (' + (x.netflow_7d > 0 ? 'ورود=فشار فروش' : 'خروج=انباشت') + ')'}</div></div><div style="width:64px">${sparkSVG(x.spark, 64, 24)}</div><div class="end"><span class="num ${x.mvrv > 3 ? 'down' : x.mvrv < 1 ? 'up' : ''}" dir="ltr" style="font-weight:700">${faS(x.mvrv)}</span><div class="micro num">صدک ${faS(x.pctile)}</div></div></div>`).join('')}</div><div class="micro" style="margin:4px 2px">MVRV زیر ۱ = میانگین دارندگان در ضرر (کف‌های تاریخی)؛ بالای ۳ تا ۳٫۵ = سود سنگین و سقف‌های تاریخی. صدک نسبت به ۴ سال اخیر.</div>` : `<div class="card empty">ناموجود</div>`;
  const dvl = S.data.dvol || [];
  h += sec('نوسان ضمنی کریپتو (DVOL)', 'Deribit');
  h += dvl.length ? `<div class="card list">${dvl.map(x => `<div class="it"><div class="main"><div>${esc(x.name)} · ${esc(x.symbol)}</div><div class="micro">هفته ${x.chg_7d == null ? 'ناموجود' : (x.chg_7d >= 0 ? '+' : '') + faS(x.chg_7d)} واحد · صدک ۹۰ روزه ${faS(x.pctile)}</div></div><div style="width:64px">${sparkSVG(x.spark, 64, 24)}</div><div class="end"><span class="num ${x.pctile >= 85 ? 'down' : x.pctile <= 15 ? 'up' : ''}" dir="ltr" style="font-weight:700">${faS(x.dvol)}</span></div></div>`).join('')}</div><div class="micro" style="margin:4px 2px">DVOL = نوسان‌پیش‌بینی‌شده‌ی ۳۰ روزه از قیمت اپشن‌ها (مثل VIX کریپتو). صدک بالا = ترس/نوسان زیاد (اغلب نزدیک کف‌ها)؛ صدک خیلی پایین = آرامش پیش از طوفان.</div>` : `<div class="card empty">ناموجود</div>`;
  const gl = S.data.gld;
  h += sec('ذخیره‌ی طلای صندوق GLD', 'SPDR');
  h += gl ? `<div class="card list"><div class="it"><div class="main"><div>${faS(gl.tonnes)} تن طلا</div><div class="micro">تا ${esc(gl.date)} · هفته ${gl.chg_1w >= 0 ? '+' : ''}${faS(gl.chg_1w)} · ۴ هفته ${gl.chg_4w >= 0 ? '+' : ''}${faS(gl.chg_4w)} تن</div></div><div style="width:64px">${sparkSVG(gl.spark, 64, 24)}</div><div class="end"><span class="num ${gl.chg_4w >= 0 ? 'up' : 'down'}" dir="ltr" style="font-weight:700">صدک ${faS(gl.pctile)}</span></div></div></div><div class="micro" style="margin:4px 2px">ورود پول به GLD (افزایش تن) یعنی تقاضای سرمایه‌گذاران غربی برای طلا؛ خروج پول معمولاً با فشار نزولی همراه است. صدک نسبت به ۵ سال اخیر.</div>` : `<div class="card empty">ناموجود</div>`;
  const so = S.data.social || [];
  h += sec('احساسات معامله‌گران خرد', 'StockTwits');
  h += so.length ? `<div class="card list">${so.map(x => `<div class="it"><div class="main"><div>${esc(x.symbol)}</div><div class="micro">${esc(x.title)} · ${faS(x.n)} پیام دارای موضع</div></div><div class="end"><span class="num ${x.bull_pct >= 70 ? 'down' : x.bull_pct <= 30 ? 'up' : ''}" dir="ltr" style="font-weight:700">${faS(x.bull_pct)}٪ صعودی</span></div></div>`).join('')}</div><div class="micro" style="margin:4px 2px">شاخص contrarian: ازدحام بیش از ۷۰٪ صعودی = احتیاط؛ زیر ۳۰٪ = ترس عمومی و فرصت احتمالی.</div>` : `<div class="card empty">ناموجود</div>`;
  const tg = S.data.tgsent;
  h += sec('نبض کانال‌های فارسی تلگرام', 'کانال‌های عمومی');
  h += tg && tg.channels ? `<div class="card list">${tg.channels.map(c => `<div class="it"><div class="main"><div>${esc(c.name)}</div><div class="micro">${faS(c.n)} پست اخیر · صعودی ${faS(c.bull)} · نزولی ${faS(c.bear)}</div></div></div>`).join('')}${(tg.coins || []).map(c => `<div class="it"><div class="main"><div>${esc(c.coin)}</div><div class="micro">${faS(c.n)} ذکر · صعودی ${faS(c.bull)} · نزولی ${faS(c.bear)}</div></div><div class="end"><span class="num ${c.bull > c.bear ? 'up' : c.bear > c.bull ? 'down' : ''}" dir="ltr" style="font-weight:700">${c.bull > c.bear ? 'خوش‌بین' : c.bear > c.bull ? 'بدبین' : 'خنثی'}</span></div></div>`).join('')}${(tg.pump || []).map(p => `<div class="it"><div class="main"><div class="down">هشدار تبلیغ/پامپ احتمالی</div><div class="micro">${esc(p.channel)}: ${esc(p.text)}</div></div></div>`).join('')}</div><div class="micro" style="margin:4px 2px">شمارش ساده‌ی کلمات؛ فقط حس عمومی بازار را نشان می‌دهد. پست‌های پرتبلیغ و پامپ را جدی نگیر.</div>` : `<div class="card empty">ناموجود</div>`;
  const un = S.data.universe || [];
  h += sec('اسکنر سهام بزرگ (RSI و دامنه ۵۲ هفته)', 'Yahoo');
  if (un.length) { const a200 = Math.round(100 * un.filter(x => x.above_ma200).length / un.length), os = un.filter(x => x.rsi < 30).length, ob = un.filter(x => x.rsi > 70).length; h += `<div class="card"><div class="micro">پهنای بازار (۴۰ سهم بزرگ): <b class="num">${fa(a200)}٪</b> بالای MA200 · اشباع فروش ${fa(os)} · اشباع خرید ${fa(ob)}</div></div>`; }
  h += un.length ? `<div class="card list">${un.slice().sort((a, b) => a.rsi - b.rsi).map(x => `<div class="it"><div class="main"><div>${esc(x.symbol)} <span class="micro">${x.above_ma200 ? 'بالای MA200' : 'زیر MA200'}</span></div><div class="micro">RSI ${faS(x.rsi)} · موقعیت ۵۲هفته ${x.pos52 == null ? 'ناموجود' : faS(x.pos52) + '٪'} · ۳ماه ${x.m3 >= 0 ? '+' : ''}${faS(x.m3)}٪</div></div><div class="end"><span class="num" dir="ltr" style="font-weight:700">$${faS(x.price)}</span><div class="micro num ${x.d1 >= 0 ? 'up' : 'down'}" dir="ltr">${x.d1 >= 0 ? '▲' : '▼'} ${faS(Math.abs(x.d1))}٪</div></div></div>`).join('')}</div><div class="micro" style="margin:4px 2px">مرتب از کمترین RSI: RSI زیر ۳۰ = اشباع فروش، بالای ۷۰ = اشباع خرید.</div>` : `<div class="card empty">ناموجود</div>`;
  const fu = S.data.fundamentals || [];
  h += sec('بنیادی سهام بزرگ (گزارش سالانه)', 'SEC');
  h += fu.length ? `<div class="card list">${fu.slice().sort((a, b) => (b.rev_g ?? -999) - (a.rev_g ?? -999)).map(x => `<div class="it"><div class="main"><div>${esc(x.symbol)} <span class="micro">سال ${esc(x.fy)}</span></div><div class="micro">درآمد ${faS(x.rev_b)} میلیارد$ · حاشیه‌ی سود ${x.margin == null ? 'ناموجود' : faS(x.margin) + '٪'} · FCF ${x.fcf_b == null ? 'ناموجود' : faS(x.fcf_b) + ' میلیارد$'}</div>${(() => { const h = x.rev_hist || []; if (h.length < 4 || !(h[0] > 0) || !(h[h.length - 1] > 0)) return ''; const n = h.length - 1, c = (Math.pow(h[n] / h[0], 1 / n) - 1) * 100; return `<div class="micro">درآمد ${faS(n)} سال اخیر: ${faS(h[0])} ← ${faS(h[n])} میلیارد$ · رشد مرکب سالانه <span class="num ${c >= 0 ? 'up' : 'down'}" dir="ltr">${c >= 0 ? '+' : ''}${faS(Math.round(c * 10) / 10)}٪</span></div>`; })()}${(() => { const px = (S.data.universe || []).find(u => u.symbol === x.symbol); const mc = px && x.shares_b ? px.price * x.shares_b : null; if (!mc) return ''; const pe = x.ni_b > 0 ? mc / x.ni_b : null; const ps = x.rev_b > 0 ? mc / x.rev_b : null; const fy = x.fcf_b != null ? x.fcf_b / mc * 100 : null; return `<div class="micro">ارزش بازار ${faS(Math.round(mc))} میلیارد$ · P/E ${pe == null ? 'ناموجود' : faS(Math.round(pe * 10) / 10)} · P/S ${ps == null ? 'ناموجود' : faS(Math.round(ps * 10) / 10)} · بازده FCF ${fy == null ? 'ناموجود' : faS(Math.round(fy * 10) / 10) + '٪'}${(() => { const ev = x.ebitda_b > 0 && x.net_debt_b != null ? (mc + x.net_debt_b) / x.ebitda_b : null; return ' · EV/EBITDA ' + (ev == null || ev <= 0 ? 'ناموجود' : faS(Math.round(ev * 10) / 10)); })()}${(() => { const sc = S.data.screener || []; const me = sc.find(u => u.symbol === x.symbol); if (!me || !me.sector) return ''; const pes = sc.filter(u => u.sector === me.sector && u.pe > 0 && u.pe < 200).map(u => u.pe).sort((a, b) => a - b); if (pes.length < 5) return ''; const md = pes[Math.floor(pes.length / 2)]; const pe0 = me.pe > 0 ? me.pe : null; return '<br>بخش «' + esc(me.sector) + '»: میانه P/E ' + faS(Math.round(md * 10) / 10) + (pe0 ? ' · ' + (pe0 < md ? 'ارزان‌تر از میانه' : 'گران‌تر از میانه') : ''); })()}</div>`; })()}</div><div class="end"><span class="num ${x.rev_g >= 0 ? 'up' : 'down'}" dir="ltr" style="font-weight:700">${x.rev_g == null ? 'ناموجود' : (x.rev_g >= 0 ? '▲ ' : '▼ ') + faS(Math.abs(x.rev_g)) + '٪'}</span><div class="micro">رشد درآمد</div></div></div>`).join('')}</div>` : `<div class="card empty">ناموجود</div>`;
  const an2 = S.data.analysts || [];
  h += sec('اجماع تحلیلگران وال‌استریت', 'Nasdaq');
  h += an2.length ? `<div class="card list">${an2.map(x => { const px = (S.data.universe || []).find(u => u.symbol === x.symbol); const up = px && x.target ? (x.target / px.price - 1) * 100 : null; const n = (x.buy || 0) + (x.hold || 0) + (x.sell || 0); return `<div class="it"><div class="main"><div>${esc(x.symbol)} <span class="micro">هدف ${faS(Math.round(x.target))}$ (بازه ${x.low == null ? 'ناموجود' : faS(Math.round(x.low))}–${x.high == null ? 'ناموجود' : faS(Math.round(x.high))})</span></div><div class="micro">${n ? `خرید ${faS(x.buy || 0)} · نگه‌دار ${faS(x.hold || 0)} · فروش ${faS(x.sell || 0)}` : 'ناموجود'} · بازبینی EPS ماه اخیر: ${x.eps_up == null ? 'ناموجود' : '▲' + faS(x.eps_up) + ' ▼' + faS(x.eps_down || 0)}</div></div><div class="end"><span class="num ${up == null ? '' : up >= 0 ? 'up' : 'down'}" dir="ltr" style="font-weight:700">${up == null ? 'ناموجود' : (up >= 0 ? '+' : '') + faS(Math.round(up)) + '٪'}</span><div class="micro">تا هدف</div></div></div>`; }).join('')}</div><div class="micro" style="margin:4px 2px">هدف قیمتی اجماع ۱۲ ماهه است؛ تحلیلگران معمولاً خوش‌بین‌اند، پس بیشتر به روند بازبینی‌ها نگاه کن.</div>` : `<div class="card empty">ناموجود</div>`;
  const qu = S.data.quant || [];
  const QF = { value: 'ارزش', growth: 'رشد', profit: 'سودآوری', momentum: 'مومنتوم', revisions: 'بازبینی' };
  h += sec('نمره‌ی کمّی سهام بزرگ (رتبه نسبت به بقیه)', 'محاسبه‌ی رادار');
  h += qu.length ? `<div class="card list">${qu.map(x => `<div class="it"><div class="main"><div>${esc(x.symbol)}${x.sector ? ` <span class="micro">${esc(x.sector)}${x.sector_value_pct == null ? '' : ' · ارزش در صنعت ' + faS(x.sector_value_pct) + '٪'}</span>` : ''}</div><div class="micro">${Object.entries(QF).map(([k, l]) => `${l} ${x.factors && x.factors[k] && x.factors[k].grade ? esc(x.factors[k].grade) : 'ناموجود'}`).join(' · ')}</div></div><div class="end"><span class="num ${x.total >= 65 ? 'up' : x.total <= 35 ? 'down' : ''}" dir="ltr" style="font-weight:700">${x.grade || 'ناموجود'}</span><div class="micro num">${x.total == null ? 'ناموجود' : faS(x.total) + '/۱۰۰'}</div></div></div>`).join('')}</div><div class="micro" style="margin:4px 2px">هر عامل بر اساس رتبه‌ی صدکی بین همین ۴۰ سهم است، نه معیار مطلق؛ سیگنال است نه توصیه.</div>` : `<div class="card empty">ناموجود</div>`;
  const scr0 = S.data.screener || [];
  const SCR = { oversold: ['فروش‌ِ بیش‌ازحد (RSI زیر ۳۵)', x => x.rsi != null && x.rsi < 35, (p, q) => p.rsi - q.rsi], cheap: ['ارزان (P/E ۰ تا ۱۵)', x => x.pe != null && x.pe > 0 && x.pe < 15, (p, q) => p.pe - q.pe], mom: ['مومنتوم ماهانه', x => x.m1 != null && x.m1 > 8, (p, q) => q.m1 - p.m1], high: ['نزدیک سقف ۵۲ هفته', x => x.pos52 != null && x.pos52 >= 95, (p, q) => q.mcap_b - p.mcap_b], low: ['نزدیک کف ۵۲ هفته', x => x.pos52 != null && x.pos52 <= 10, (p, q) => p.pos52 - q.pos52], div: ['سود نقدی بالا (۳٪+)', x => x.div != null && x.div >= 3, (p, q) => q.div - p.div], day: ['بیشترین رشد امروز', x => x.d1 != null, (p, q) => q.d1 - p.d1] };
  h += wlSection();
  h += sec('جستجوی سهم', 'بین ۵۰۰ سهم آمریکا');
  h += `<div class="card"><input id="symQ" dir="ltr" placeholder="مثلاً NVDA" autocomplete="off" style="width:100%;background:var(--s3);color:var(--t1);border:0;border-radius:10px;padding:9px 12px;font-size:14px;text-align:left"><div id="symRes" class="micro" style="margin-top:8px">نماد را بنویس.</div></div>`;
  h += sec('اسکرینر سهام آمریکا (۳۰۰ شرکت بزرگ)', 'TradingView Scanner');
  if (scr0.length) {
    const cur = SCR[S.scr] ? S.scr : 'oversold';
    const rows = scr0.filter(SCR[cur][1]).sort(SCR[cur][2]).slice(0, 15);
    h += `<div class="seg" id="scrSeg" style="margin-bottom:10px;flex-wrap:wrap">${Object.entries(SCR).map(([k, v]) => `<button data-k="${k}" class="${cur === k ? 'on' : ''}">${v[0]}</button>`).join('')}</div>`;
    h += rows.length ? `<div class="card list">${rows.map(x => `<div class="it"><div class="main"><div>${esc(x.symbol)} <span class="micro">${esc(x.sector || 'ناموجود')}</span></div><div class="micro">ارزش بازار ${x.mcap_b == null ? 'ناموجود' : faS(x.mcap_b) + ' میلیارد$'} · P/E ${x.pe == null ? 'ناموجود' : faS(x.pe)} · RSI ${x.rsi == null ? 'ناموجود' : faS(x.rsi)} · ماه ${x.m1 == null ? 'ناموجود' : faS(x.m1) + '٪'} · سال ${x.y1 == null ? 'ناموجود' : faS(x.y1) + '٪'}</div></div><div class="end"><span class="num" dir="ltr" style="font-weight:700">$${faS(x.price)}</span><div class="micro ${x.d1 >= 0 ? 'up' : 'down'}" dir="ltr">${x.d1 == null ? 'ناموجود' : (x.d1 >= 0 ? '+' : '') + faS(x.d1) + '٪'}</div></div></div>`).join('')}</div>` : `<div class="card empty">سهمی با این شرط نیست.</div>`;
  } else h += `<div class="card empty">ناموجود</div>`;
  const fe = S.data.fed || [];
  h += sec('فدرال رزرو: آخرین بیانیه‌ها', 'Fed');
  h += fe.length ? `<div class="card list">${fe.map(x => `<div class="it"><div class="main"><div dir="ltr" style="text-align:left">${esc(x.title)}</div><div class="micro">${jdate(x.date, { day: 'numeric', month: 'long' })}${x.monetary ? ' · سیاست پولی' : ''}</div></div></div>`).join('')}</div>` : `<div class="card empty">ناموجود</div>`;
  h += `<div class="seg" id="calSeg" style="margin-bottom:14px">${KIND.map(([k, l]) => `<button data-k="${k}" class="${S.calFilter === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  if (!cal.length) return h + `<div class="card empty">رویدادی در این دسته نیست.</div>` + disclaimer();
  const by = {}; cal.forEach(e => (by[e.date] = by[e.date] || []).push(e));
  const today = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Tehran' }));
  today.setHours(0, 0, 0, 0);
  for (const [dt, evs] of Object.entries(by)) {
    const d = new Date(dt + 'T00:00:00');
    const diff = Math.round((d - today) / 864e5);
    const when = diff < 0 ? 'گذشته' : diff === 0 ? 'امروز' : diff === 1 ? 'فردا' : fa(diff) + ' روز دیگر';
    h += `<div class="day"><div class="dt"><b class="num">${jdate(dt, { day: 'numeric' })}</b><span>${jdate(dt, { month: 'long' })}</span></div><div class="evs">
      ${evs.map(e => `<div class="ev"><div>${esc(e.title)}</div><div class="m"><span class="chip ${diff <= 2 && diff >= 0 ? 'warn' : 'ghost'}">${when}</span><span class="chip neu">${jdate(dt, { weekday: 'long' })}</span>${e.market ? `<span class="chip brand">${MKT[e.market] || esc(e.market)}</span>` : ''}</div></div>`).join('')}</div></div>`;
  }
  h += `<div class="micro" style="text-align:center">نزدیک رویدادهای مهم (FOMC، گزارش سود، اوپک) سیگنال خرید تازه با احتیاط خوانده شود.</div>`;
  return h + disclaimer();
}

/* ---------------- ask + learn ---------------- */
const SITES = [
  { g: 'نمودار و داده‌ی بازار', s: [['TradingView', 'https://www.tradingview.com'], ['Koyfin', 'https://www.koyfin.com'], ['Finviz', 'https://finviz.com'], ['StockAnalysis', 'https://stockanalysis.com'], ['Macrotrends', 'https://www.macrotrends.net'], ['Morningstar', 'https://www.morningstar.com'], ['Yahoo Finance', 'https://finance.yahoo.com'], ['Investing.com', 'https://www.investing.com']] },
  { g: 'پول هوشمند', s: [['OpenInsider', 'http://openinsider.com'], ['SEC EDGAR', 'https://www.sec.gov/edgar/search/'], ['Dataroma', 'https://www.dataroma.com'], ['WhaleWisdom', 'https://whalewisdom.com'], ['Capitol Trades', 'https://www.capitoltrades.com'], ['Quiver Quant', 'https://www.quiverquant.com'], ['Unusual Whales', 'https://unusualwhales.com'], ['Fintel', 'https://fintel.io']] },
  { g: 'کریپتو و آن‌چین', s: [['CoinGecko', 'https://www.coingecko.com'], ['DefiLlama', 'https://defillama.com'], ['Farside', 'https://farside.co.uk'], ['CoinGlass', 'https://www.coinglass.com'], ['Glassnode', 'https://studio.glassnode.com'], ['Token Unlocks', 'https://tokenomist.ai'], ['Whale Alert', 'https://whale-alert.io'], ['Fear & Greed', 'https://alternative.me/crypto/fear-and-greed-index/']] },
  { g: 'کلان، نفت و طلا', s: [['FRED', 'https://fred.stlouisfed.org'], ['EIA', 'https://www.eia.gov/petroleum/'], ['CFTC COT', 'https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm'], ['Baker Hughes', 'https://rigcount.bakerhughes.com'], ['OPEC', 'https://www.opec.org'], ['Gold Council', 'https://www.gold.org/goldhub'], ['FedWatch', 'https://www.cmegroup.com/markets/interest-rates/cme-fedwatch-tool.html'], ['TradingEconomics', 'https://tradingeconomics.com/calendar']] },
  { g: 'بازار ایران', s: [['TGJU', 'https://www.tgju.org'], ['TSETMC', 'https://tsetmc.com'], ['Codal', 'https://codal.ir'], ['Rahavard 365', 'https://rahavard365.com'], ['Nobitex', 'https://nobitex.ir'], ['Arzdigital', 'https://arzdigital.com'], ['Bonbast', 'https://www.bonbast.com'], ['IME', 'https://www.ime.co.ir']] },
  { g: 'نامه‌ها و یادگیری', s: [['Buffett Letters', 'https://www.berkshirehathaway.com/letters/letters.html'], ['Oaktree Memos', 'https://www.oaktreecapital.com/insights/memos'], ['Damodaran', 'https://aswathdamodaran.blogspot.com'], ['Collab Fund', 'https://collabfund.com/blog/'], ['Principles', 'https://www.principles.com'], ['GuruFocus', 'https://www.gurufocus.com'], ['Seeking Alpha', 'https://seekingalpha.com'], ['Investopedia', 'https://www.investopedia.com']] },
];
/* A7: remaining pro sites from the 50-site list, merged into existing groups */
const SITES_EXTRA = {
  'نمودار و داده‌ی بازار': [['CompaniesMarketCap', 'https://companiesmarketcap.com'], ['Portfolio Visualizer', 'https://www.portfoliovisualizer.com'], ['ETF Database', 'https://etfdb.com'], ['Curvo', 'https://curvo.eu'], ['Annual Reports', 'https://www.annualreports.com']],
  'پول هوشمند': [['13F.info', 'https://13f.info'], ['Value Investors Club', 'https://valueinvestorsclub.com']],
  'کلان، نفت و طلا': [['Federal Reserve', 'https://www.federalreserve.gov'], ['ECB', 'https://www.ecb.europa.eu'], ['BIS', 'https://www.bis.org'], ['JPM Guide to the Markets', 'https://am.jpmorgan.com/us/en/asset-management/adv/insights/market-insights/guide-to-the-markets/']],
  'نامه‌ها و یادگیری': [['Buffett (CNBC)', 'https://buffett.cnbc.com'], ['Bridgewater', 'https://www.bridgewater.com/research-and-insights'], ['GMO', 'https://www.gmo.com/americas/research-library/'], ['AQR', 'https://www.aqr.com/Insights'], ['Damodaran Data', 'https://pages.stern.nyu.edu/~adamodar/'], ['Farnam Street', 'https://fs.blog'], ['Bogleheads Wiki', 'https://www.bogleheads.org/wiki/Main_Page'], ['CFI', 'https://corporatefinanceinstitute.com'], ['CFA Institute', 'https://www.cfainstitute.org'], ['Investor.gov', 'https://www.investor.gov'], ['CSInvesting', 'https://csinvesting.org'], ['Columbia Value Investing', 'https://www8.gsb.columbia.edu/valueinvesting/'], ['a16z', 'https://a16z.com'], ['ARK Research', 'https://www.ark-invest.com/research'], ['Of Dollars and Data', 'https://ofdollarsanddata.com'], ['A Wealth of Common Sense', 'https://awealthofcommonsense.com'], ['The Irrelevant Investor', 'https://theirrelevantinvestor.com'], ['Visual Capitalist', 'https://www.visualcapitalist.com']]
};
SITES.forEach(x => { (SITES_EXTRA[x.g] || []).forEach(e => x.s.push(e)); });
/* A7 forum-sourced additions (Reddit/Bogleheads/HN/fintwit) */
const SITES_FORUM = {
  'نمودار و داده‌ی بازار': [['StockCharts', 'https://stockcharts.com'], ['Barchart', 'https://www.barchart.com'], ['Simply Wall St', 'https://simplywall.st'], ['OptionStrat', 'https://optionstrat.com'], ['Finbox', 'https://finbox.com'], ['CBOE', 'https://www.cboe.com/tradable_products/vix/']],
  'کریپتو و آن‌چین': [['Mempool.space', 'https://mempool.space'], ['Bitbo Charts', 'https://charts.bitbo.io'], ['Coinalyze', 'https://coinalyze.net'], ['L2Beat', 'https://l2beat.com']],
  'کلان، نفت و طلا': [['Kitco', 'https://www.kitco.com'], ['OilPrice', 'https://oilprice.com'], ['TreasuryDirect', 'https://www.treasurydirect.gov'], ['Treasury Yields', 'https://home.treasury.gov/policy-issues/financing-the-government/interest-rate-statistics']],
  'بازار ایران': [['Sahamyab', 'https://sahamyab.com']]
};
Object.assign(SITES_FORUM, {
  'نمودار و داده‌ی بازار': SITES_FORUM['نمودار و داده‌ی بازار'].concat([['Stock Rover', 'https://www.stockrover.com'], ['Gurufocus Screener', 'https://www.gurufocus.com/screener'], ['Earnings Whispers', 'https://www.earningswhispers.com'], ['MarketBeat', 'https://www.marketbeat.com'], ['Visual Capitalist', 'https://www.visualcapitalist.com'], ['SEC Full-Text Search', 'https://efts.sec.gov/LATEST/search-index?q=']]),
  'کریپتو و آن‌چین': SITES_FORUM['کریپتو و آن‌چین'].concat([['Dune', 'https://dune.com'], ['Blockchain.com Explorer', 'https://www.blockchain.com/explorer'], ['CryptoQuant', 'https://cryptoquant.com'], ['Santiment', 'https://app.santiment.net']]),
  'کلان، نفت و طلا': SITES_FORUM['کلان، نفت و طلا'].concat([['Trading Economics', 'https://tradingeconomics.com'], ['BLS', 'https://www.bls.gov'], ['BEA', 'https://www.bea.gov'], ['World Gold Council', 'https://www.gold.org'], ['GoldPrice.org', 'https://goldprice.org']])
});
/* A7 forum batch 3 (2026-12-16) */
Object.assign(SITES_FORUM, {
  'نمودار و داده‌ی بازار': SITES_FORUM['نمودار و داده‌ی بازار'].concat([['Stooq', 'https://stooq.com'], ['Finchat', 'https://finchat.io'], ['Unusual Whales', 'https://unusualwhales.com'], ['Ycharts', 'https://ycharts.com']]),
  'کریپتو و آن‌چین': SITES_FORUM['کریپتو و آن‌چین'].concat([['Glassnode Studio', 'https://studio.glassnode.com'], ['Token Terminal', 'https://tokenterminal.com'], ['Velo Data', 'https://velo.xyz'], ['Etherscan', 'https://etherscan.io']]),
  'کلان، نفت و طلا': SITES_FORUM['کلان، نفت و طلا'].concat([['World Gold Council', 'https://www.gold.org/goldhub'], ['Atlanta Fed GDPNow', 'https://www.atlantafed.org/cqer/research/gdpnow'], ['CME FedWatch', 'https://www.cmegroup.com/markets/interest-rates/cme-fedwatch-tool.html'], ['Shiller CAPE (multpl)', 'https://www.multpl.com/shiller-pe']])
});
/* A7 forum batch 4 (2026-12-17) */
Object.assign(SITES_FORUM, {
  'نمودار و داده‌ی بازار': SITES_FORUM['نمودار و داده‌ی بازار'].concat([['TipRanks', 'https://www.tipranks.com'], ['Quiver Quantitative', 'https://www.quiverquant.com'], ['Fintel', 'https://fintel.io'], ['Macro Micro', 'https://www.macromicro.me']]),
  'کریپتو و آن‌چین': SITES_FORUM['کریپتو و آن‌چین'].concat([['DefiLlama', 'https://defillama.com'], ['CoinGlass', 'https://www.coinglass.com'], ['Messari', 'https://messari.io'], ['Bitcoin Magazine Pro', 'https://www.bitcoinmagazinepro.com']]),
  'کلان، نفت و طلا': SITES_FORUM['کلان، نفت و طلا'].concat([['OFR Financial Stress', 'https://www.financialresearch.gov/financial-stress-index/'], ['NY Fed Recession Prob', 'https://www.newyorkfed.org/research/capital_markets/ycfaq'], ['Cleveland Fed Inflation Nowcast', 'https://www.clevelandfed.org/indicators-and-data/inflation-nowcasting']])
});
/* A7 forum batch 5 (2026-12-21) */
Object.assign(SITES_FORUM, {
  'نمودار و داده‌ی بازار': SITES_FORUM['نمودار و داده‌ی بازار'].concat([['TIKR', 'https://www.tikr.com'], ['Fiscal.ai', 'https://fiscal.ai']]),
  'کریپتو و آن‌چین': SITES_FORUM['کریپتو و آن‌چین'].concat([['Coin Metrics Charts', 'https://charts.coinmetrics.io'], ['Artemis', 'https://www.artemis.xyz']]),
  'کلان، نفت و طلا': SITES_FORUM['کلان، نفت و طلا'].concat([['Treasury Fiscal Data', 'https://fiscaldata.treasury.gov'], ['BIS Data Portal', 'https://data.bis.org'], ['IMF Data', 'https://data.imf.org']])
});
/* A7 forum batch 6 (2026-12-28) */
Object.assign(SITES_FORUM, {
  'نمودار و داده‌ی بازار': SITES_FORUM['نمودار و داده‌ی بازار'].concat([['Digrin (dividends)', 'https://www.digrin.com'], ['Dividend.com', 'https://www.dividend.com'], ['Seeking Alpha', 'https://seekingalpha.com'], ['Yahoo Finance', 'https://finance.yahoo.com']]),
  'کریپتو و آن‌چین': SITES_FORUM['کریپتو و آن‌چین'].concat([['Bitcoin Treasuries', 'https://bitcointreasuries.net'], ['Rootdata', 'https://www.rootdata.com']]),
  'کلان، نفت و طلا': SITES_FORUM['کلان، نفت و طلا'].concat([['OECD Data', 'https://data.oecd.org'], ['World Bank Data', 'https://data.worldbank.org'], ['Baker Hughes Rig Count', 'https://rigcount.bakerhughes.com']])
});
/* A7 forum batch 7 (2026-12-30) */
Object.assign(SITES_FORUM, {
  'نمودار و داده‌ی بازار': SITES_FORUM['نمودار و داده‌ی بازار'].concat([['Stockanalysis Screener', 'https://stockanalysis.com/stocks/screener/'], ['Portfolio Visualizer', 'https://www.portfoliovisualizer.com'], ['Fed Beige Book', 'https://www.federalreserve.gov/monetarypolicy/beigebook/'], ['Shorts Squeeze', 'https://shortsqueeze.com']]),
  'کریپتو و آن‌چین': SITES_FORUM['کریپتو و آن‌چین'].concat([['Mempool Research', 'https://mempool.space/graphs'], ['Growthepie (L2 data)', 'https://www.growthepie.xyz'], ['Rated (ETH staking)', 'https://www.rated.network']]),
  'کلان، نفت و طلا': SITES_FORUM['کلان، نفت و طلا'].concat([['LME', 'https://www.lme.com/en/metals'], ['USGS Mineral Summaries', 'https://www.usgs.gov/centers/national-minerals-information-center'], ['JODI Oil', 'https://www.jodidata.org']])
});
/* A7 forum batch 8 (2027-01-02) */
Object.assign(SITES_FORUM, {
  'نمودار و داده‌ی بازار': SITES_FORUM['نمودار و داده‌ی بازار'].concat([['Macrotrends', 'https://www.macrotrends.net'], ['OpenInsider Screener', 'http://openinsider.com/screener'], ['Nasdaq Data Link (free sets)', 'https://data.nasdaq.com'], ['Damodaran Online', 'https://pages.stern.nyu.edu/~adamodar/']]),
  'کریپتو و آن‌چین': SITES_FORUM['کریپتو و آن‌چین'].concat([['Blockchair', 'https://blockchair.com'], ['Bitcoin Magazine Pro (free charts)', 'https://www.bitcoinmagazinepro.com'], ['Tokenterminal Fees', 'https://tokenterminal.com']]),
  'کلان، نفت و طلا': SITES_FORUM['کلان، نفت و طلا'].concat([['EIA Open Data', 'https://www.eia.gov/opendata/'], ['CFTC COT Reports', 'https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm'], ['FRED', 'https://fred.stlouisfed.org']])
});
/* A7 forum batch 9 (2027-01-02) */
Object.assign(SITES_FORUM, {
  'نمودار و داده‌ی بازار': SITES_FORUM['نمودار و داده‌ی بازار'].concat([['AAII Sentiment Survey', 'https://www.aaii.com/sentimentsurvey'], ['NAAIM Exposure Index', 'https://naaim.org/programs/naaim-exposure-index/'], ['Market Chameleon', 'https://marketchameleon.com'], ['ETF.com', 'https://www.etf.com'], ['Yardeni Research', 'https://yardeniquotes.com']]),
  'کریپتو و آن‌چین': SITES_FORUM['کریپتو و آن‌چین'].concat([['Polymarket', 'https://polymarket.com'], ['Kaiko Research', 'https://research.kaiko.com']]),
  'کلان، نفت و طلا': SITES_FORUM['کلان، نفت و طلا'].concat([['St. Louis Fed Data', 'https://fred.stlouisfed.org/categories'], ['US Census Economic Indicators', 'https://www.census.gov/economic-indicators/'], ['ECB Data Portal', 'https://data.ecb.europa.eu']])
});
/* A7 forum batch 10 (2027-01-02) */
Object.assign(SITES_FORUM, {
  'نمودار و داده‌ی بازار': SITES_FORUM['نمودار و داده‌ی بازار'].concat([['Finviz Futures', 'https://finviz.com/futures.ashx'], ['SEC Insider Transactions (Form 4)', 'https://www.sec.gov/data-research/sec-markets-data/insider-transactions-data-sets'], ['Nasdaq Short Interest', 'https://www.nasdaq.com/market-activity/quotes/short-interest'], ['FINRA Short Volume', 'https://www.finra.org/finra-data/browse-catalog/short-sale-volume-data']]),
  'کریپتو و آن‌چین': SITES_FORUM['کریپتو و آن‌چین'].concat([['Crypto Fear & Greed', 'https://alternative.me/crypto/fear-and-greed-index/'], ['Bitcoin Halving Countdown', 'https://www.bitcoinblockhalf.com']]),
  'کلان، نفت و طلا': SITES_FORUM['کلان، نفت و طلا'].concat([['Fed H.4.1 Balance Sheet', 'https://www.federalreserve.gov/releases/h41/'], ['NY Fed Markets Data', 'https://www.newyorkfed.org/markets'], ['BLS Data', 'https://www.bls.gov/data/']])
});
/* A7 forum batch 11 (2027-01-02) */
Object.assign(SITES_FORUM, {
  'نمودار و داده‌ی بازار': SITES_FORUM['نمودار و داده‌ی بازار'].concat([['Stock Events (IPO Calendar)', 'https://stockanalysis.com/ipos/calendar/'],['Nasdaq Dividend History', 'https://www.nasdaq.com/market-activity/dividends'],['SEC 13F Filings Search', 'https://www.sec.gov/edgar/search/'],['TradingEconomics Calendar', 'https://tradingeconomics.com/calendar'],['Finviz Maps', 'https://finviz.com/map.ashx']]),
  'کریپتو و آن‌چین': SITES_FORUM['کریپتو و آن‌چین'].concat([['Dune Analytics Dashboards', 'https://dune.com/browse/dashboards'],['Lookintobitcoin Charts', 'https://www.lookintobitcoin.com/charts/']]),
  'کلان، نفت و طلا': SITES_FORUM['کلان، نفت و طلا'].concat([['Fed Discount Window Rates', 'https://www.frbdiscountwindow.org'],['Gold Price History (LBMA)', 'https://www.lbma.org.uk/prices-and-data/precious-metal-prices'],['OPEC Monthly Report', 'https://www.opec.org/monthly-oil-market-report.html']])
});
SITES.forEach(x => { (SITES_FORUM[x.g] || []).forEach(e => { if (!x.s.some(y => y[0] === e[0])) x.s.push(e); }); });
const PRO_USE = [
  ['TradingView', 'نمودار و اندیکاتور؛ تحلیل تکنیکال و هشدار قیمت'], ['Koyfin', 'داشبورد حرفه‌ای مالی؛ مقایسه شرکت‌ها و ماکرو'], ['Finviz', 'اسکرینر سریع و نقشه‌ی حرارتی بازار'],
  ['StockAnalysis', 'صورت‌های مالی و نسبت‌ها بدون ثبت‌نام'], ['Macrotrends', 'تاریخچه‌ی ۲۰ ساله‌ی مالی و ارزش‌گذاری'], ['OpenInsider', 'خرید و فروش مدیران داخلی شرکت‌ها'],
  ['Dataroma', 'پرتفوی سرمایه‌گذاران بزرگ (۱۳F)'], ['Capitol Trades', 'معاملات نمایندگان کنگره'], ['SEC EDGAR', 'منبع اصلی گزارش‌های رسمی شرکت‌ها'],
  ['CoinGlass', 'فاندینگ، اوپن‌اینترست و لیکوئید شدن'], ['DefiLlama', 'TVL، استیبل‌کوین و آنلاک توکن'], ['Farside', 'جریان ورود و خروج ETFهای بیت‌کوین/اتریوم'],
  ['FRED', 'هزاران سری داده‌ی اقتصادی فدرال رزرو'], ['EIA', 'موجودی هفتگی نفت و بنزین آمریکا'], ['CFTC COT', 'موقعیت‌گیری بزرگ‌ها در طلا، نفت و ارز'],
  ['FedWatch', 'احتمال تغییر نرخ بهره‌ی فدرال رزرو'], ['TGJU', 'قیمت لحظه‌ای دلار، سکه و طلا در ایران'], ['Damodaran', 'ارزش‌گذاری و داده‌ی صنایع'],
  ['Portfolio Visualizer', 'بک‌تست سبد و همبستگی دارایی‌ها'], ['Kitco', 'قیمت و تحلیل فلزات گران‌بها'], ['StockCharts', 'نمودارهای کلاسیک و breadth بازار'], ['CryptoQuant', 'آن‌چین و جریان صرافی‌ها']
];
const SUGS = ['الان بیت‌کوین بخرم یا صبر کنم؟', 'حباب سکه امروز چقدره؟', 'چرا نفت امروز ریخت؟', 'سبد من بیش از حد طلاست؟', 'هفته‌ی بعد چه رویدادهایی مهمه؟'];
function viewAsk() {
  const groups = (S.data && S.data.sites) || SITES.map(x => ({ group: x.g, items: x.s.map(([name, url]) => ({ name, url })) }));
  const total = groups.reduce((s, g) => s + g.items.length, 0);
  let h = `<div style="margin:6px 2px 10px"><span class="h1">بپرس</span><div class="note" style="margin-top:0">سؤالت را فارسی بنویس؛ در چت ربات باز می‌شود و جواب را همان‌جا می‌گیری.</div></div>`;
  h += `<div class="card askbox"><textarea id="askTxt" maxlength="600" placeholder="مثلاً: با ۵۰۰ دلار الان طلا بخرم یا نقره؟"></textarea>
    <div class="sugs">${SUGS.map(s => `<button data-sug="${esc(s)}">${esc(s)}</button>`).join('')}</div>
    <button class="btn primary" data-act="ask" style="width:100%;margin-top:12px">پرسیدن در ربات</button></div>`;
  const SCD = S.data && S.data.model_card;
  h += sec('کارنامه مدل‌ها', 'بک‌تست walk-forward');
  if (SCD && SCD.models && SCD.models.length) {
    h += SCD.models.map(m => `<div class="card"><div class="between"><b>${esc(m.label)}</b><span class="mut">${esc(m.grade)}</span></div>
      <div class="note">${SCD.horizons.map(z => `${fa(z)} روزه: درستی ${fa(Math.round((m['hit' + z] || 0) * 100))}٪ · میانگین ${fa(((m['avg' + z] || 0) * 100).toFixed(2))}٪ (${fa(m['n' + z])} سیگنال)`).join('<br>')}</div></div>`).join('') + `<div class="note">${esc(SCD.note)}</div>`;
  } else h += `<div class="card"><span class="mut">ناموجود</span></div>`;
  h += sec('ابزار حرفه‌ای‌ها', 'هر سایت برای چه کاری'); h += `<div class="card">${PRO_USE.map(([n, d]) => { const it = groups.flatMap(g => g.items).find(i => i.name === n); return `<div class="feed pressable" data-link="${esc(it ? it.url : '')}"><div style="flex:1;min-width:0"><div class="who">${esc(n)}</div><div class="s">${esc(d)}</div></div></div>`; }).join('')}</div>`;
  h += sec('یادگیری', `${fa(total)} سایت در ${fa(groups.length)} دسته`);
  h += groups.map(g => `<div class="card"><div class="lbl" style="color:var(--t1);font-weight:700">${esc(g.group)}</div><div class="sites">${g.items.map(i => `<button data-link="${esc(i.url)}">${esc(i.name)}</button>`).join('')}</div></div>`).join('');
  return h + disclaimer();
}

/* ---------------- render ---------------- */
function render() {
  const v = $(`#view-${S.tab}`);
  if (!S.data) { v.innerHTML = skeleton(); return; }
  const prev = S.prevPx;
  const map = { today: viewToday, radar: viewRadar, whales: viewWhales, folio: viewFolio, cal: viewCal, ask: viewAsk };
  v.innerHTML = map[S.tab]();
  // digit roll + flash for changed prices
  $$('.trow[data-sym]', v).forEach(r => {
    const sym = r.dataset.sym, a = S.data.assets[sym], old = prev[sym];
    if (isNum(old) && isNum(a.price) && old !== a.price) {
      const el = $('.px-roll', r), ns = price(a.price), os = price(old);
      if (el && os) { roll(el, os); requestAnimationFrame(() => requestAnimationFrame(() => roll(el, ns))); }
      r.classList.add(a.price > old ? 'flash-up' : 'flash-down');
      setTimeout(() => r.classList.remove('flash-up', 'flash-down'), 600);
    }
  });
  if (S.tab === 'folio') { const t = $('#reviewTxt'); if (t) t.addEventListener('change', () => { S.review = t.value; Store.set('review_' + monthKey(), t.value); toast('ذخیره شد'); }); }
}
function markSeen() { const A = S.data && S.data.assets; if (A) for (const k in A) if (isNum(A[k].price)) S.prevPx[k] = A[k].price; }

/* ---------------- hub ---------------- */
function hubHTML(sym) {
  const a = S.data.assets[sym], sc = a.score || {}, L = sc.lenses || {};
  const { sg } = lensInfo(sc);
  const ps = price(a.price);
  let h = `<div class="hub-top"><button class="back" data-act="close-hub" ${inTG ? 'hidden' : ''}><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>بازگشت</button>${provPill()}</div>`;
  h += `<div class="row" style="gap:8px"><span class="h1">${esc(a.name)}</span>${tk(sym)}<span class="chip ghost">${MKT[a.market] || ''}</span></div>`;
  h += `<div class="bigpx">${ps ? rollSpan(ps.replace(/[۰-۹]/g, '۰'), 'slow hub-roll') : NA}</div>`;
  h += `<div class="row">${pct(a.chg)}<span class="micro">۲۴ ساعت</span>${age(a.asof)}</div>`;
  // chart
  h += `<div class="card ${earned(a) ? 'earned' : ''}" style="margin-top:14px"><div class="between"><div class="seg" id="rangeSeg" style="width:132px"><button data-r="7" class="${S.range === 7 ? 'on' : ''}">۷ر</button><button data-r="30" class="${S.range === 30 ? 'on' : ''}">۳۰ر</button></div>${provPill()}</div>
    <div class="chart" id="hubChart">${chartHTML(a)}</div></div>`;
  // why moved
  h += sec('چرا تکون خورد؟');
  h += a.explain ? `<div class="explain">${esc(a.explain)}</div>` : soon('توضیح حرکت امروز');
  // gauge
  h += sec('امتیاز هاب', sc.confidence ? 'اطمینان ' + esc(sc.confidence) + (sc.conf_score != null ? ' · ' + sc.conf_score + '٪' : '') : '');
  h += `<div class="card ${earned(a) ? 'earned' : ''}"><div class="gauge-wrap">${gaugeSVG(sc.value)}
      <div class="gl" style="margin-top:4px">${esc(sc.label || 'داده ناکافی')}</div>
      <div class="row" style="margin-top:6px">${stateChip(sc)}<span class="mut" style="font-size:13px">${sc.aligned ? esc(sc.aligned) + ' لنز همسو' : ''}</span></div>
      ${earned(a) ? '<div class="micro" style="margin-top:6px;color:var(--brand-t)">همه‌ی لنزها هم‌جهت‌اند؛ این کم پیش می‌آید.</div>' : ''}</div>
    <div class="lenses">${Object.keys(LENS).map(k => {
      const x = L[k] || {}, v = x.v, dis = isNum(v) && sg && v * sg < 0 && Math.abs(v) >= 0.1;
      const hgt = isNum(v) ? Math.abs(v) * 50 : 0;
      return `<div class="lens ${dis ? 'dissent' : ''}"><div class="bar ${isNum(v) ? '' : 'na'}">${isNum(v) ? `<i style="${v >= 0 ? `bottom:50%;height:${hgt}%;background:#14F195` : `top:50%;height:${hgt}%;background:#FF5C7A`}"></i>` : ''}</div>
        <div class="n">${LENS[k]}</div><div class="v num ${!isNum(v) ? 'dim' : v > 0 ? 'up' : v < 0 ? 'down' : 'mut'}">${isNum(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + fa(Math.abs(v).toFixed(1)).replace('.', '٫') : '—'}</div></div>`;
    }).join('')}</div>
    <div class="lnotes" style="margin-top:10px">${Object.keys(LENS).map(k => { const x = L[k] || {}; const dis = isNum(x.v) && sg && x.v * sg < 0 && Math.abs(x.v) >= 0.1; return `<div class="ln"><span class="${dis ? 'warn' : 'mut'}">${LENS[k]}${dis ? ' · مخالف' : ''}</span><span style="text-align:left">${isNum(x.v) ? esc(x.note || '') : '<span class="dim">ناموجود</span>'}</span></div>`; }).join('')}</div>
    <div class="micro" style="margin-top:6px">لنزها ${age(a.asof)}</div></div>`;
  // bull vs bear
  h += sec('موافق و مخالف');
  h += (a.bull && a.bull.length) || (a.bear && a.bear.length) ? `<div class="bb"><div class="pro"><h4 class="up">موافق</h4><ul>${(a.bull || []).map(b => `<li>${esc(b.text)}<small>${esc(b.source || '')}</small></li>`).join('') || '<li class="dim">—</li>'}</ul></div><div class="con"><h4 class="down">مخالف</h4><ul>${(a.bear || []).map(b => `<li>${esc(b.text)}<small>${esc(b.source || '')}</small></li>`).join('') || '<li class="dim">—</li>'}</ul></div></div>` : soon('استدلال موافق و مخالف با منبع');
  // plan
  const pl = sc.plan;
  h += sec('برنامه‌ی معامله', 'پیشنهاد ریسک');
  if (pl) {
    const rr = isNum(pl.stop) && isNum(pl.target) && isNum(a.price) && a.price !== pl.stop ? Math.abs((pl.target - a.price) / (a.price - pl.stop)) : null;
    h += `<div class="grid2"><div class="kv"><div class="k">حد ضرر</div><div class="v down num">${priceH(pl.stop)}</div></div><div class="kv"><div class="k">هدف</div><div class="v up num">${priceH(pl.target)}</div></div><div class="kv"><div class="k">اندازه‌ی پیشنهادی</div><div class="v num">${isNum(pl.size_pct) ? fa(pl.size_pct) + '٪ سبد' : NA}</div></div><div class="kv"><div class="k">نسبت سود به ضرر</div><div class="v num">${rr ? fa(rr.toFixed(1)).replace('.', '٫') + ' R' : NA}</div></div></div>`;
  } else h += `<div class="card empty" style="padding:12px">امتیاز برای برنامه‌ی معامله کافی نیست؛ صبر هم یک تصمیم است.</div>`;
  // decision engine
  const dc = sc.decision;
  if (dc) {
    h += sec('موتور تصمیم', 'سناریو ' + fa(dc.horizon_days) + ' روزه');
    h += `<div class="card"><div class="micro">${esc(dc.summary)}</div>${sc.explain ? `<div class="micro" style="margin-top:6px">${esc(sc.explain)}</div>` : ''}${dc.warn ? `<div class="chip warn" style="margin-top:6px">${esc(dc.warn)}</div>` : ''}
      <div class="lnotes" style="margin-top:8px">${dc.scenarios.map(x => `<div class="ln"><span class="mut">${esc(x.name)} · ${fa(x.prob)}٪</span><span class="num" style="text-align:left">${priceH(x.price)}</span></div>`).join('')}</div>
      ${dc.entries ? `<h4 style="margin:10px 0 4px">ورود پله‌ای</h4><div class="lnotes">${dc.entries.map(x => `<div class="ln"><span class="mut">${esc(x.label)} · ${fa(x.pct)}٪</span><span class="num" style="text-align:left">${priceH(x.price)}</span></div>`).join('')}</div>` : ''}
      <h4 style="margin:10px 0 4px">چی نظرم رو عوض می‌کنه؟</h4><ul class="micro">${dc.change_mind.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`;
  }
  // position sizing (risk-based, client side)
  if (pl && isNum(pl.stop) && isNum(a.price) && a.price !== pl.stop) {
    const sd = Math.abs(a.price - pl.stop) / a.price;
    h += sec('اندازه‌ی پوزیشن', 'بر اساس ریسک');
    h += `<div class="card"><div class="micro">سرمایه و درصد ریسک را بده؛ اندازه = ریسک ÷ فاصله‌ی حد ضرر (${fa((sd * 100).toFixed(1)).replace('.', '٫')}٪)</div>
      <div class="grid2" style="margin-top:8px"><input id="psCap" class="ltr num" inputmode="decimal" placeholder="سرمایه (دلار)" value="${esc(localStorage.getItem('cs_ps_cap') || '')}"><input id="psRisk" class="ltr num" inputmode="decimal" placeholder="ریسک ٪" value="${esc(localStorage.getItem('cs_ps_risk') || '1')}"></div>
      <div id="psOut" class="lnotes" style="margin-top:8px" data-sd="${sd}" data-px="${a.price}"><div class="ln"><span class="mut">سرمایه را وارد کن</span><span></span></div></div></div>`;
  }
  // backtest
  const bt = a.backtest;
  h += sec('بک‌تست', bt ? fa(bt.years) + ' سال گذشته' : '');
  if (bt) {
    h += `<div class="card"><div class="between"><span class="lbl">نتیجه</span><span class="chip ${bt.passed ? 'up' : 'warn'}">${bt.passed ? 'قبول شد' : 'قبول نشد'}</span></div>
      <div class="grid2" style="margin-top:8px"><div class="kv"><div class="k">نرخ موفقیت</div><div class="v num">${isNum(bt.hit_rate) ? fa(Math.round(bt.hit_rate * 100)) + '٪' : NA}</div></div>
      <div class="kv"><div class="k">بیشترین افت</div><div class="v">${isNum(bt.max_dd) ? pct(bt.max_dd * 100, 0) : NA}</div></div>
      <div class="kv"><div class="k">بازده استراتژی</div><div class="v">${isNum(bt.strategy_ret) ? pct(bt.strategy_ret * 100, 0) : NA}</div></div>
      <div class="kv"><div class="k">خرید و نگه‌داری</div><div class="v">${isNum(bt.bh_ret) ? pct(bt.bh_ret * 100, 0) : NA}</div></div></div></div>`;
  } else h += soon('بک‌تست این دارایی');
  // links + actions
  const L2 = a.links || {};
  const fund = L2.fundamentals || (['stock', 'index'].includes(a.market) ? 'https://stockanalysis.com' : 'https://www.macrotrends.net');
  h += sec('منابع بیشتر');
  h += `<div class="links">${a.chart ? `<button data-link="https://www.tradingview.com/chart/?symbol=${encodeURIComponent(a.chart)}">TradingView</button>` : ''}<button data-link="${esc(fund)}">بنیادی (${/stockanalysis/.test(fund) ? 'StockAnalysis' : 'Macrotrends'})</button><button data-link="https://www.morningstar.com/search?query=${encodeURIComponent(sym)}">Morningstar</button><button data-link="https://app.koyfin.com/">Koyfin</button></div>`;
  if (['stock', 'index'].includes(a.market)) {
    const q = encodeURIComponent(sym);
    const dl = [['Finviz', 'https://finviz.com/quote.ashx?t=' + q], ['OpenInsider', 'https://openinsider.com/search?q=' + q], ['Dataroma', 'https://www.dataroma.com/m/stock.php?sym=' + q], ['Capitol Trades', 'https://www.capitoltrades.com/trades?q=' + q], ['SEC EDGAR', 'https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=' + q], ['Macrotrends', 'https://www.macrotrends.net/stocks/charts/' + q + '/x/stock-price-history'], ['Stern/Damodaran', 'https://pages.stern.nyu.edu/~adamodar/'], ['ValueInvestorsClub', 'https://valueinvestorsclub.com/'], ['StockCharts', 'https://stockcharts.com/h-sc/ui?s=' + q], ['Barchart', 'https://www.barchart.com/stocks/quotes/' + q], ['MarketBeat', 'https://www.marketbeat.com/stocks/' + q + '/'], ['Simply Wall St', 'https://simplywall.st/search?q=' + q], ['Earnings Whispers', 'https://www.earningswhispers.com/stocks/' + q], ['Unusual Whales', 'https://unusualwhales.com/stock/' + q], ['YCharts', 'https://ycharts.com/companies/' + q], ['TipRanks', 'https://www.tipranks.com/stocks/' + q.toLowerCase() + '/forecast'], ['Fintel', 'https://fintel.io/s/us/' + q.toLowerCase()], ['Quiver', 'https://www.quiverquant.com/stock/' + q], ['Seeking Alpha', 'https://seekingalpha.com/symbol/' + q], ['Digrin', 'https://www.digrin.com/stocks/detail/' + q], ['Dividend.com', 'https://www.dividend.com/stocks/' + q.toLowerCase()]];
    h += `<div class="links">${dl.map(([n, u]) => `<button data-link="${esc(u)}">${n}</button>`).join('')}</div>`;
  }
  h += `<div class="btns" style="margin-top:18px">${a.chart ? `<button class="btn wide primary" data-link="https://www.tradingview.com/chart/?symbol=${encodeURIComponent(a.chart)}">باز کردن نمودار در TradingView</button>` : ''}
    <button class="btn wide" data-idea="${sym}" data-nm="${esc(a.name)}" data-dir="${a.market === 'stock' && !/\.json/.test(sym) ? 'ohlc/' : 'ohlc/'}">تحلیل خودکار و ایده‌ی من</button><button class="btn" data-act="holding" data-sym="${sym}">افزودن به سبد</button><button class="btn" data-act="checklist" data-sym="${sym}">ژورنال این معامله</button>
    <button class="btn wide" data-act="paper" data-sym="${sym}">معامله‌ی کاغذی</button></div>`;
  return h + disclaimer();
}
function psCalc() {
  const o = $('#psOut'); if (!o) return;
  const cap = numIn($('#psCap').value), rk = numIn($('#psRisk').value), sd = +o.dataset.sd, px = +o.dataset.px;
  if (isNum(cap)) Store.set('ps_cap', String(cap)); if (isNum(rk)) Store.set('ps_risk', String(rk));
  if (!isNum(cap) || !isNum(rk) || cap <= 0 || rk <= 0) { o.innerHTML = `<div class="ln"><span class="mut">سرمایه را وارد کن</span><span></span></div>`; return; }
  const risk = cap * rk / 100, val = Math.min(risk / sd, cap), qty = val / px;
  const row = (k, v) => `<div class="ln"><span class="mut">${k}</span><span class="num" style="text-align:left">${v}</span></div>`;
  o.innerHTML = row('ریسک پولی', '$' + fa(Math.round(risk))) + row('ارزش پوزیشن', '$' + fa(Math.round(val)) + ' (' + fa(Math.round(val / cap * 100)) + '٪ سرمایه)') + row('تعداد واحد', fa(+qty.toPrecision(3))) + (risk / sd > cap ? `<div class="micro warn">سقف: کل سرمایه؛ بدون اهرم</div>` : '');
}
document.addEventListener('input', e => { if (e.target && (e.target.id === 'psCap' || e.target.id === 'psRisk')) psCalc(); });
function chartHTML(a) {
  const s = (a.spark || []).slice(-S.range);
  if (s.length < 2) return `<div class="empty">نمودار ناموجود</div>`;
  const mx = Math.max(...s), mn = Math.min(...s);
  return sparkSVG(s, 300, 150, { sw: 2, dot: true, pad: 10 }) + `<span class="ax num" style="top:0">${price(mx)}</span><span class="ax num" style="bottom:0">${price(mn)}</span>`;
}
function openHub(sym) {
  if (!S.data || !S.data.assets[sym]) return;
  S.hub = sym; H.imp('light');
  const el = $('#hub'); el.innerHTML = hubHTML(sym); el.hidden = false; el.scrollTop = 0; psCalc();
  try {
    const hc = $('#hubChart', el);
    if (hc && window.ProChart) { const ph = hc.innerHTML; ProChart.mount(hc, sym, { store: Store }).then(ok => { if (ok) { hc.style.height = 'auto'; const rs = $('#rangeSeg', el); if (rs) rs.hidden = true; } else if (ok === false) hc.innerHTML = ph; }).catch(() => { hc.innerHTML = ph; }); }
  } catch (e) {}
  requestAnimationFrame(() => requestAnimationFrame(() => {
    el.classList.add('open');
    const a = S.data.assets[sym];
    const r = $('.hub-roll', el); if (r && isNum(a.price)) setTimeout(() => roll(r, price(a.price)), 120);
    const n = $('#needle', el); if (n && isNum(a.score && a.score.value)) setTimeout(() => n.style.transform = `rotate(${needleAngle(a.score.value)}deg)`, 260);
    if (earned(a) && !S.earnedSeen[sym]) { S.earnedSeen[sym] = 1; setTimeout(() => H.note('success'), 500); }
  }));
  if (inTG) { TG.BackButton.show(); }
}
function closeHub() {
  const el = $('#hub'); el.classList.remove('open'); S.hub = null;
  setTimeout(() => { if (!S.hub) el.hidden = true; }, 500);
  if (inTG && $('#sheet').hidden) TG.BackButton.hide();
}

/* ---------------- sheets ---------------- */
let sheetDirty = false;
function openSheet(html, form) {
  const sh = $('#sheet'), sc = $('#scrim');
  sh.innerHTML = '<div class="grab"></div>' + html; sh.hidden = false; sc.hidden = false; sh.scrollTop = 0;
  requestAnimationFrame(() => requestAnimationFrame(() => { sh.classList.add('open'); sc.classList.add('show'); }));
  sheetDirty = false;
  if (form) sh.addEventListener('input', () => { if (!sheetDirty && ver('6.2')) TG.enableClosingConfirmation(); sheetDirty = true; }, { once: true });
  if (inTG) TG.BackButton.show();
}
function closeSheet() {
  const sh = $('#sheet'), sc = $('#scrim');
  sh.classList.remove('open'); sc.classList.remove('show');
  setTimeout(() => { sh.hidden = true; sc.hidden = true; }, 320);
  if (ver('6.2')) TG.disableClosingConfirmation();
  if (inTG && !S.hub) TG.BackButton.hide();
}
const assetOpts = (sel, filter = a => a.market !== 'iran') => Object.entries(S.data.assets).filter(([, a]) => filter(a)).map(([k, a]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(a.name)} (${k})</option>`).join('');
function sheetHolding(id, sym) {
  const x = S.holdings.find(h => h.id === id) || { sym: sym || 'BTC' };
  const a = S.data.assets[x.sym];
  openSheet(`<div class="h2">${id ? 'ویرایش دارایی' : 'افزودن دارایی'}</div>
    <div class="field"><label>دارایی</label><select id="hSym">${assetOpts(x.sym)}</select></div>
    <div class="f2"><div class="field"><label>مقدار (واحد)</label><input id="hQty" class="ltr num" inputmode="decimal" value="${x.qty != null ? x.qty : ''}" placeholder="0.05"></div>
    <div class="field"><label>میانگین خرید (دلار)</label><input id="hCost" class="ltr num" inputmode="decimal" value="${x.cost != null ? x.cost : (a && isNum(a.price) ? a.price : '')}"></div></div>
    <div class="field"><label>یادداشت</label><input id="hNote" value="${esc(x.note || '')}" placeholder="مثلاً: بلندمدت"></div>
    <div class="btns" style="margin-top:16px">${id ? '<button class="btn" data-act="h-del">حذف</button>' : '<button class="btn" data-act="sheet-close">انصراف</button>'}<button class="btn primary" data-act="h-save" data-id="${id || ''}">ذخیره</button></div>`, true);
}
function sheetRate() {
  const m = S.data.iran && S.data.iran.usd;
  openSheet(`<div class="h2">نرخ دلار به تومان</div><div class="note">این نرخ فقط برای نمایش ارزش تومانی سبد است و در حساب ابری تلگرام خودت ذخیره می‌شود.</div>
    <div class="field"><label>هر دلار = چند تومان؟</label><input id="rateIn" class="ltr num" inputmode="numeric" value="${isNum(S.rate) ? S.rate : ''}" placeholder="${isNum(m) ? m : '300000'}"></div>
    ${isNum(m) ? `<button class="btn small" data-act="rate-mkt" data-v="${m}" style="width:100%;margin-top:10px">استفاده از نرخ بازار آزاد: ${nfmt(m)} تومان</button>` : ''}
    <div class="btns" style="margin-top:12px"><button class="btn" data-act="sheet-close">انصراف</button><button class="btn primary" data-act="rate-save">ذخیره</button></div>`, true);
}
const CHECKS = ['دلیل ورود را در یک جمله می‌توانم بنویسم.', 'حد ضرر را قبل از ورود مشخص کرده‌ام.', 'اندازه‌ی معامله طوری است که ضرر بیش از ۱٪ سبد نشود.', 'رویداد مهمی (FOMC، گزارش سود، EIA) در ۴۸ ساعت آینده نیست.', 'از روی ترس یا عجله (FOMO) وارد نمی‌شوم.', 'دست‌کم ۳ لنز با جهت این معامله همسو هستند.'];
function sheetChecklist(sym) {
  openSheet(`<div class="between"><span class="h2">چک‌لیست پیش از معامله</span><span class="chip neu" id="ckCount">۰ از ${fa(CHECKS.length)}</span></div>
    <div style="margin-top:8px" id="ckList">${CHECKS.map((c, i) => `<label class="check"><input type="checkbox" data-i="${i}"><span>${c}</span></label>`).join('')}</div>
    <div class="warnbox" id="ckWarn" style="margin-top:10px">هر موردی که تیک نخورد، یک دلیل برای صبر کردن است.</div>
    <button class="btn primary" data-act="ck-go" data-sym="${sym || ''}" style="width:100%;margin-top:12px">ادامه به ثبت معامله</button>`);
  $('#ckList').addEventListener('change', () => {
    const n = $$('#ckList input:checked').length; S.checks = n; H.sel();
    $('#ckCount').textContent = fa(n) + ' از ' + fa(CHECKS.length);
    $('#ckCount').className = 'chip ' + (n === CHECKS.length ? 'up' : 'neu');
    $('#ckWarn').hidden = n === CHECKS.length;
  });
  S.checks = 0;
}

function symSearch(q) {
  q = (q || '').trim().toUpperCase(); const box = document.getElementById('symRes'); if (!box) return;
  if (!q) { box.innerHTML = 'نماد را بنویس.'; return; }
  const sc = S.data.screener || [];
  const r = sc.filter(x => x.symbol.startsWith(q)).sort((a, b) => (a.symbol === q ? -1 : 0) - (b.symbol === q ? -1 : 0) || (b.mcap_b || 0) - (a.mcap_b || 0)).slice(0, 5);
  const nv = v => v == null ? 'ناموجود' : faS(v);
  const links = s => `<a href="https://www.tradingview.com/symbols/${esc(s)}/" target="_blank" rel="noopener">TradingView</a> · <a href="https://finviz.com/quote.ashx?t=${esc(s)}" target="_blank" rel="noopener">Finviz</a> · <a href="https://finance.yahoo.com/quote/${esc(s)}" target="_blank" rel="noopener">Yahoo</a>`;
  box.innerHTML = (r.length ? r.map(x => `<div class="it" style="display:block;padding:8px 0"><b>${esc(x.symbol)}</b> <span class="micro">${esc(x.sector || 'ناموجود')}</span> · <span class="num" dir="ltr">$${nv(x.price)}</span> <span class="num ${x.d1 >= 0 ? 'up' : 'down'}" dir="ltr">${x.d1 == null ? '' : (x.d1 >= 0 ? '+' : '') + faS(x.d1) + '٪'}</span><div class="micro">P/E ${nv(x.pe)} · RSI ${nv(x.rsi)} · ماه ${nv(x.m1)}٪ · سال ${nv(x.y1)}٪ · جایگاه ۵۲هفته ${nv(x.pos52)}٪</div><div class="micro">${links(x.symbol)} · <a data-act="watch-sym" data-s="${esc(x.symbol)}">+ پایش در ربات</a></div></div>`).join('') : `<div>در ۵۰۰ سهم نیست.</div>`)
    + (/^[A-Z.\-]{1,6}$/.test(q) && !r.some(x => x.symbol === q) ? `<div style="padding-top:6px">${links(q)} · <a data-act="watch-sym" data-s="${esc(q)}">+ پایش ${esc(q)} در ربات</a></div>` : '');
}
document.addEventListener('input', e => { if (e.target && e.target.id === 'symQ') symSearch(e.target.value); });
function tgSend(text) { const u = `https://t.me/${BOT}?text=${encodeURIComponent(text)}`; H.imp('medium'); if (inTG && ver('6.1')) TG.openTelegramLink(u); else window.open(u, '_blank', 'noopener'); }
function alDesc(a) {
  const k = a.kind || 'price', d = a.dir === 'above' ? 'بالای' : a.dir === 'below' ? 'زیر' : '';
  if (k === 'price') return `${d} <span class="num">${priceH(a.level)}</span>`;
  if (k === 'pct') return `حرکت ۲۴ساعته ≥ <span class="num">${fa(a.level)}٪</span>`;
  if (k === 'rsi') return `RSI ${d} <span class="num">${fa(a.level)}</span>`;
  return `قیمت ${d} میانگین <span class="num">${fa(a.level)}</span> روزه`;
}
function sheetAlert(sym) {
  sym = sym || 'BTC'; const a = S.data.assets[sym];
  openSheet(`<div class="between"><span class="h2">آلارم جدید</span></div>
    <div class="field"><label>نوع آلارم</label><select id="alKind"><option value="price">قیمت</option><option value="pct">حرکت ۲۴ساعته (٪)</option><option value="rsi">RSI</option><option value="ma">عبور از میانگین متحرک</option></select></div>
    <div class="field" id="alDirW"><div class="toggle" id="alDir"><button class="on b" data-s="above">بالای</button><button data-s="below" class="s">زیر</button></div></div>
    <div class="f2"><div class="field"><label>نماد (هر سهام/ETF آمریکا)</label><input id="alSym" class="ltr" value="${esc(sym)}" maxlength="15" autocapitalize="characters"></div><div class="field"><label id="alLbl">قیمت (دلار)</label><input id="alPx" class="ltr num" inputmode="decimal" value="${a && isNum(a.price) ? a.price : ''}"></div></div>
    <div class="micro" id="alHint">دستور آماده در چت ربات باز می‌شود؛ فقط ارسال را بزن. بررسی هر ۱۰ دقیقه است. ارز دیجیتال خارج از فهرست: مثل PEPE-USD.</div>
    <div class="btns" style="margin-top:14px"><button class="btn" data-act="sheet-close">انصراف</button><button class="btn primary" data-act="al-save">ارسال به ربات</button></div>`, true);
  $('#alDir').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; $$('#alDir button').forEach(x => x.classList.toggle('on', x === b)); H.sel(); });
  const kindUpd = () => { const k = $('#alKind').value; $('#alDirW').style.display = k === 'pct' ? 'none' : ''; $('#alLbl').textContent = k === 'price' ? 'قیمت (دلار)' : k === 'pct' ? 'درصد' : k === 'rsi' ? 'سطح RSI' : 'دوره (۲۰/۵۰/۲۰۰)'; $('#alPx').value = k === 'price' ? ((S.data.assets[$('#alSym').value.toUpperCase()] || {}).price ?? '') : k === 'pct' ? 8 : k === 'rsi' ? 70 : 50; };
  $('#alKind').addEventListener('change', kindUpd);
  $('#alSym').addEventListener('change', () => { if ($('#alKind').value === 'price') kindUpd(); });
}
function sheetJournal(sym) {
  sym = sym || 'BTC'; const a = S.data.assets[sym];
  openSheet(`<div class="between"><span class="h2">ثبت معامله</span><span class="chip ${S.checks === CHECKS.length ? 'up' : 'warn'}">چک‌لیست ${fa(S.checks)} از ${fa(CHECKS.length)}</span></div>
    <div class="field"><div class="toggle" id="jSide"><button class="on b" data-s="buy">خرید</button><button data-s="sell" class="s">فروش</button></div></div>
    <div class="f2"><div class="field"><label>دارایی</label><select id="jSym">${assetOpts(sym, () => true)}</select></div><div class="field"><label>قیمت ورود</label><input id="jPx" class="ltr num" inputmode="decimal" value="${a && isNum(a.price) ? a.price : ''}"></div></div>
    <div class="f3"><div class="field"><label>حد ضرر</label><input id="jStop" class="ltr num" inputmode="decimal" value="${a && a.score && a.score.plan && isNum(a.score.plan.stop) ? a.score.plan.stop : ''}"></div><div class="field"><label>هدف</label><input id="jTgt" class="ltr num" inputmode="decimal" value="${a && a.score && a.score.plan && isNum(a.score.plan.target) ? a.score.plan.target : ''}"></div><div class="field"><label>اندازه ٪</label><input id="jSize" class="ltr num" inputmode="decimal" value="${a && a.score && a.score.plan && isNum(a.score.plan.size_pct) ? a.score.plan.size_pct : ''}"></div></div>
    <div class="field"><label>دلیل ورود (یک جمله)</label><textarea id="jWhy" placeholder="مثلاً: شکست سقف با حجم بالا و همسویی ۵ لنز"></textarea></div>
    <div class="micro" id="jRR" style="margin-top:6px"></div>
    <div class="btns" style="margin-top:14px"><button class="btn" data-act="sheet-close">انصراف</button><button class="btn primary" data-act="j-save">ذخیره در ژورنال</button></div>`, true);
  const upd = () => { if (!$('#jPx')) return; const p = numIn($('#jPx').value), s = numIn($('#jStop').value), t = numIn($('#jTgt').value); $('#jRR').innerHTML = isNum(p) && isNum(s) && isNum(t) && p !== s ? `نسبت سود به ضرر: <b>${fa(Math.abs((t - p) / (p - s)).toFixed(1)).replace('.', '٫')} R</b>` : 'حد ضرر و هدف را بنویس تا نسبت سود به ضرر حساب شود.'; };
  $('#sheet').addEventListener('input', upd); upd();
  $('#jSide').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; $$('#jSide button').forEach(x => x.classList.toggle('on', x === b)); H.sel(); });
  $('#jSym').addEventListener('change', () => { const x = S.data.assets[$('#jSym').value]; if (x && isNum(x.price)) $('#jPx').value = x.price; upd(); });
}
function sheetPaper(sym) {
  sym = sym || 'BTC'; const P = paperCalc();
  openSheet(`<div class="h2">معامله‌ی کاغذی</div><div class="note">با قیمت فعلی اجرا می‌شود. موجودی نقد: ${usd(P.cash)}</div>
    <div class="field"><div class="toggle" id="pSide"><button class="on b" data-s="buy">خرید</button><button data-s="sell" class="s">فروش</button></div></div>
    <div class="f2"><div class="field"><label>دارایی</label><select id="pSym">${assetOpts(sym, a => a.market !== 'iran' && isNum(a.price))}</select></div><div class="field"><label>مبلغ (دلار)</label><input id="pAmt" class="ltr num" inputmode="decimal" placeholder="500"></div></div>
    <div class="btns" style="margin-top:14px"><button class="btn" data-act="sheet-close">انصراف</button><button class="btn primary" data-act="p-save">اجرا</button></div>
    ${S.paper.trades.length ? '<button class="btn small" data-act="p-reset" style="width:100%;margin-top:10px">شروع دوباره با ۱۰٬۰۰۰ دلار</button>' : ''}`, true);
  $('#pSide').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; $$('#pSide button').forEach(x => x.classList.toggle('on', x === b)); H.sel(); });
}
function sheetBackup() {
  const out = { app: 'radar-sarmaye', exported_at: new Date().toISOString(), holdings: S.holdings, journal: S.journal, paper: S.paper, toman_rate: S.rate, review: { [monthKey()]: S.review } };
  openSheet(`<div class="h2">خروجی بکاپ</div><div class="note">این متن را کپی کن و جایی امن نگه دار (مثلاً Saved Messages). شامل دارایی‌ها، ژورنال و معاملات کاغذی است.</div>
    <textarea class="mono-box" id="bkTxt" readonly>${esc(JSON.stringify(out, null, 2))}</textarea>
    <div class="btns" style="margin-top:10px"><button class="btn" data-act="sheet-close">بستن</button><button class="btn primary" data-act="bk-copy">کپی</button></div>`);
}

/* ---------------- actions ---------------- */
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
/* C2: universe سهام و ETF آمریکا (docs/universe/*.json، بارگذاری بر حسب نیاز) */
async function uniLoad() {
  if (S.uni) return S.uni;
  const idx = await (await fetch('universe/index.json')).json(), rows = [];
  const pages = await Promise.all(Array.from({ length: idx.pages }, (_, i) => fetch('universe/p' + i + '.json').then(r => r.json())));
  pages.forEach(p => p.forEach(r => rows.push(r)));
  S.uni = { idx, rows }; return S.uni;
}
async function uniSearch(q) {
  try {
    const { rows } = await uniLoad(), Q = q.toUpperCase(), ql = q.toLowerCase();
    const ex = rows.filter(r => r[0] === Q), pre = rows.filter(r => r[0] !== Q && r[0].startsWith(Q)), nm = rows.filter(r => !r[0].startsWith(Q) && (r[1] || '').toLowerCase().includes(ql));
    S.unires = { q, list: ex.concat(pre, nm).slice(0, 12), coins: [] };
    try {
      if (!S.cuni) S.cuni = await (await fetch('universe/crypto.json')).json();
      const cr = S.cuni.rows, cex = cr.filter(r => r[0] === Q), cpre = cr.filter(r => r[0] !== Q && r[0].startsWith(Q)), cnm = cr.filter(r => !r[0].startsWith(Q) && (r[1] || '').toLowerCase().includes(ql));
      S.unires.coins = cex.concat(cpre, cnm).slice(0, 8);
    } catch (e) {}
  } catch (e) { S.unires = { q, err: true, list: [] }; }
  render();
}

/* C7: چند فهرست پایش (CloudStorage) */
function wlEnsure() { if (!S.wl || !S.wl.lists || !S.wl.lists.length) S.wl = { cur: 'w0', lists: [{ id: 'w0', name: 'فهرست من', syms: [] }] }; if (!S.wl.lists.some(l => l.id === S.wl.cur)) S.wl.cur = S.wl.lists[0].id; return S.wl; }
function wlSave() { Store.setJSON('watchlists', S.wl); }
function wlInfo(sym) {
  const a = S.data && S.data.assets && S.data.assets[sym];
  if (a && isNum(a.price)) return { name: a.name, price: a.price, chg: a.chg };
  if (S.uni) { if (!S.uniMap) { S.uniMap = {}; S.uni.rows.forEach(r => { if (!S.uniMap[r[0]]) S.uniMap[r[0]] = r; }); } const r = S.uniMap[sym]; if (r) return { name: r[1], price: r[2], chg: r[3], stock: true }; }
  if (S.cuni) { const r = S.cuni.rows.find(x => x[0] === sym); if (r) return { name: r[1], price: r[2], chg: r[3], coin: r[8] }; }
  return null;
}
function wlSection() {
  const W = wlEnsure(), L = W.lists.find(l => l.id === W.cur);
  if (!S.wlLoading && L.syms.some(x => !(S.data.assets && S.data.assets[x]))) {
    S.wlLoading = true;
    Promise.all([uniLoad().catch(() => 0), (S.cuni ? 0 : fetch('universe/crypto.json').then(r => r.json()).then(j => { S.cuni = j; }).catch(() => 0))]).then(() => { S.uniMap = null; render(); });
  }
  let h = sec('فهرست‌های پایش', 'در حساب تلگرام خودت ذخیره می‌شود');
  h += `<div class="seg" id="wlSeg" style="margin-bottom:10px;flex-wrap:wrap">${W.lists.map(l => `<button data-id="${l.id}" class="${l.id === W.cur ? 'on' : ''}">${esc(l.name)} (${fa(l.syms.length)})</button>`).join('')}<button data-id="+">+ فهرست</button></div>`;
  h += `<div class="card"><div style="display:flex;gap:8px"><input id="wlAdd" dir="ltr" placeholder="نماد، مثلاً NVDA یا SOL" autocomplete="off" style="flex:1;background:var(--s3);color:var(--t1);border:0;border-radius:10px;padding:9px 12px;font-size:14px;text-align:left"><button class="btn small primary" data-act="wl-add">افزودن</button></div>`;
  if (!L.syms.length) h += `<div class="micro" style="margin-top:8px">فهرست خالی است. نماد سهام آمریکا، ETF، ارز دیجیتال یا هر دارایی رادار را اضافه کن.</div>`;
  else h += L.syms.map(sym => { const i = wlInfo(sym); return `<div class="row" style="padding:8px 0;border-top:1px solid var(--s3)"><div><b dir="ltr">${esc(sym)}</b> <span class="micro">${esc(i ? i.name : '')}</span><div class="micro"><span class="num" dir="ltr">${i && isNum(i.price) ? '$' + faS(i.price) : NA}</span> ${i && isNum(i.chg) ? `<span class="num ${i.chg >= 0 ? 'up' : 'down'}" dir="ltr">${i.chg >= 0 ? '+' : ''}${faS(Math.round(i.chg * 100) / 100)}٪</span>` : ''}</div></div><div class="micro"><a data-act="watch-sym" data-s="${esc(sym)}">ربات</a> · <a data-act="wl-rm" data-s="${esc(sym)}">حذف</a></div></div>`; }).join('');
  h += `</div>`;
  { const ws = L.syms.filter(x => /^[A-Z]{1,5}([.-][A-Z])?$/.test(x) && !(S.data.assets && S.data.assets[x])).slice(0, 20); if (ws.length) h += `<div class="btns" style="margin-top:8px"><button class="btn small" data-act="wl-sync" data-s="${esc(ws.join(' '))}">همگام‌سازی سهام این فهرست با ربات (${fa(ws.length)})</button></div>`; }
  if (W.lists.length > 1 || L.syms.length) h += `<div class="micro" style="margin:6px 0 12px"><a data-act="wl-ren">تغییر نام فهرست</a>${W.lists.length > 1 ? ' · <a data-act="wl-del">حذف این فهرست</a>' : ''}</div>`;
  return h;
}
function uniResCard() {
  const r = S.unires; if (!r || r.q !== S.tkq) return '';
  if (r.err) return '<div class="card" style="margin-bottom:10px"><div class="micro">لیست سهام بارگذاری نشد.</div></div>';
  const cc = (r.coins || []).map(x => `<div class="row" style="padding:7px 0;border-top:1px solid var(--s3)"><div><b dir="ltr">${esc(x[0])}</b> <span class="micro">${esc(x[1])}</span><div class="micro">رتبه ${isNum(x[7]) ? nfmt(x[7], 0) : NA} · ارزش بازار ${isNum(x[5]) ? '$' + nfmt(x[5] / 1e9, 2) + 'B' : NA} · ۷ روز ${pct(x[4])}</div></div><div style="text-align:left"><span dir="ltr" class="num">${isNum(x[2]) ? '$' + priceH(x[2]) : NA}</span><div class="micro">${pct(x[3])}</div><button class="chip brand" data-cgchart="${esc(x[8])}" data-sym="${esc(x[0])}" data-nm="${esc(x[1])}">چارت پیشرفته</button> <button class="chip" data-idea="${esc(x[0])}" data-nm="${esc(x[1])}" data-cg="${esc(x[8])}">تحلیل</button></div></div>`).join('');
  const ccard = cc ? `<div class="card" style="margin-bottom:10px"><div class="micro" style="margin-bottom:4px">ارزهای دیجیتال (برترین‌ها بر حسب ارزش بازار)</div>${cc}</div>` : '';
  if (!r.list.length) return ccard;
  const rows = r.list.map(x => `<div class="row" style="padding:7px 0;border-top:1px solid var(--s3)"><div><b dir="ltr">${esc(x[0])}</b> <span class="micro">${esc(x[1])}</span><div class="micro">${esc(x[6] || x[8] || '')} · ${esc(x[7] || '')} · ارزش بازار ${isNum(x[5]) ? '$' + nfmt(x[5] / 1e9, 2) + 'B' : NA}</div></div><div style="text-align:left"><span dir="ltr" class="num">${isNum(x[2]) ? '$' + priceH(x[2]) : NA}</span><div class="micro">${pct(x[3])}</div><button class="chip brand" data-uchart="${esc(x[0])}" data-nm="${esc(x[1])}">چارت پیشرفته</button> <button class="chip" data-idea="${esc(x[0])}" data-nm="${esc(x[1])}" data-dir="ohlc/u/">تحلیل</button> <button class="chip" data-tvopen="${esc(x[7] + ':' + x[0])}">TradingView</button></div></div>`).join('');
  return `<div class="card" style="margin-bottom:10px"><div class="micro" style="margin-bottom:4px">سهام و ETF آمریکا (${S.uni ? nfmt(S.uni.idx.count, 0) : ''} نماد)</div>${rows}</div>` + ccard;
}
async function cgLookup(q) {
  try {
    const sr = await (await fetch('https://api.coingecko.com/api/v3/search?query=' + encodeURIComponent(q))).json();
    const c = (sr.coins || []).find(x => x.symbol.toUpperCase() === q) || (sr.coins || [])[0];
    if (!c) { S.tkres = { none: true, q }; render(); return; }
    const m = (await (await fetch('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&price_change_percentage=24h,7d,30d&ids=' + c.id)).json())[0];
    S.tkres = m ? { q, m } : { none: true, q };
  } catch (e) { S.tkres = { none: true, q }; }
  render();
}
function tkResCard() {
  const r = S.tkres; if (!r) return '';
  if (r.loading) return '<div class="card" style="margin-bottom:10px"><div class="micro">در حال جستجو…</div></div>';
  const tv = `<button class="chip" data-tvopen="${esc(S.tkq)}">TradingView</button>`;
  if (r.none) return `<div class="card" style="margin-bottom:10px"><div class="micro">در ارزهای دیجیتال پیدا نشد (سهام: از TradingView ببین).</div><div style="margin-top:8px">${tv}</div></div>`;
  const m = r.m, ath = isNum(m.ath) && isNum(m.current_price) ? (m.current_price / m.ath - 1) * 100 : null;
  return `<div class="card" style="margin-bottom:10px"><div class="row"><b>${esc(m.name)} <span dir="ltr" class="mut">${esc((m.symbol || '').toUpperCase())}</span></b><span dir="ltr" class="num">$${priceH(m.current_price)}</span></div><div class="micro" style="margin-top:6px">۲۴س ${pct(m.price_change_percentage_24h_in_currency)} · ۷روز ${pct(m.price_change_percentage_7d_in_currency)} · ۳۰روز ${pct(m.price_change_percentage_30d_in_currency)}</div><div class="micro" style="margin-top:4px">رتبه ${isNum(m.market_cap_rank) ? nfmt(m.market_cap_rank, 0) : NA} · فاصله تا سقف تاریخی ${pct(ath, 1)}</div><div style="margin-top:8px">${tv}</div></div>`;
}
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(el._t); el._t = setTimeout(() => el.hidden = true, 1800); }
function openLink(u) { if (!u) return; H.imp('light'); if (inTG) try { TG.openLink(u); return; } catch (e) {} window.open(u, '_blank', 'noopener'); }
function saveFolio() { Store.setJSON('holdings', S.holdings); Store.setJSON('journal', S.journal); Store.setJSON('paper', S.paper); }
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {
    const t = $('#bkTxt'); if (t) { t.removeAttribute('readonly'); t.select(); const ok = document.execCommand('copy'); t.setAttribute('readonly', ''); return ok; }
  }
  return false;
}
async function act(name, el) {
  const sym = el.dataset.sym || null;
  switch (name) {
    case 'close-hub': closeHub(); break;
    case 'idea-save': { const t = ($('#ideaTxt').value || '').trim(); const I = S.ideas || {}; if (t) I[sym] = { text: t.slice(0, 600), ts: new Date().toISOString() }; else delete I[sym]; S.ideas = I; Store.setJSON('ideas', I); H.note('success'); toast('ایده ذخیره شد'); closeSheet(); break; }
    case 'sheet-close': closeSheet(); break;
    case 'holding': H.imp('light'); sheetHolding(el.dataset.id, sym); break;
    case 'h-save': {
      const id = el.dataset.id || uid(), qty = numIn($('#hQty').value), cost = numIn($('#hCost').value);
      if (!isNum(qty) || qty <= 0) { H.note('error'); toast('مقدار را درست وارد کن'); return; }
      const rec = { id, sym: $('#hSym').value, qty, cost, note: $('#hNote').value.trim() };
      const i = S.holdings.findIndex(h => h.id === id); if (i >= 0) S.holdings[i] = rec; else S.holdings.push(rec);
      saveFolio(); closeSheet(); H.note('success'); toast('ذخیره شد'); if (S.hub) closeHub(); setTab('folio', true); break;
    }
    case 'h-del': { const id = $('[data-act="h-save"]').dataset.id; S.holdings = S.holdings.filter(h => h.id !== id); saveFolio(); closeSheet(); H.note('warning'); render(); break; }
    case 'rate': sheetRate(); break;
    case 'rate0': { const m = S.data.iran && S.data.iran.usd; const v = isNum(m) ? m : S.rate; if (isNum(v)) { S.rate0 = v; Store.set('toman_rate0', String(v)); H.note('success'); render(); } break; }
    case 'gate': { const id = el.dataset.id; S.gate = S.gate || {}; S.gate[id] = !S.gate[id]; render(); break; }
    case 'rate-mkt': $('#rateIn').value = el.dataset.v; break;
    case 'rate-save': { const v = numIn($('#rateIn').value); if (!isNum(v) || v <= 0) { toast('نرخ معتبر نیست'); return; } S.rate = v; Store.set('toman_rate', String(v)); if (!isNum(S.rate0)) { S.rate0 = v; Store.set('toman_rate0', String(v)); } closeSheet(); H.note('success'); render(); break; }
    case 'checklist': H.imp('light'); sheetChecklist(sym); break;
    case 'ck-go': { const s = el.dataset.sym; closeSheet(); setTimeout(() => sheetJournal(s), 340); break; }
    case 'alert-new': sheetAlert(sym); break;
    case 'al-save': { const px = numIn($('#alPx').value), k = $('#alKind').value, sy = ($('#alSym').value || '').trim().toUpperCase(); if (!/^[A-Z0-9.\-^=]{1,15}$/.test(sy)) { toast('نماد معتبر نیست'); return; } if (!isNum(px) || px <= 0) { toast('عدد را درست وارد کن'); return; } const d = $('#alDir .on').dataset.s;
      if (k === 'price' && S.data.assets[sy]) tgSend(`/add ${sy} ${d} ${px}`); else tgSend(k === 'pct' ? `/alert ${sy} pct ${px}` : `/alert ${sy} ${k} ${d} ${px}`); closeSheet(); break; }
    case 'wl-add': { const v = ($('#wlAdd').value || '').trim().toUpperCase(); if (!/^[A-Z0-9.\-]{1,12}$/.test(v)) { H.note('error'); toast('نماد معتبر نیست'); return; } const L = wlEnsure().lists.find(l => l.id === S.wl.cur); if (L.syms.includes(v)) { toast('قبلاً در فهرست است'); return; } if (L.syms.length >= 60) { toast('حداکثر ۶۰ نماد'); return; } L.syms.push(v); wlSave(); H.note('success'); render(); break; }
    case 'wl-sync': tgSend('/watch ' + el.dataset.s); break;
    case 'wl-rm': { const L = wlEnsure().lists.find(l => l.id === S.wl.cur); L.syms = L.syms.filter(x => x !== el.dataset.s); wlSave(); H.imp('light'); render(); break; }
    case 'wl-new': case 'wl-ren': { const ren = name === 'wl-ren', L = wlEnsure().lists.find(l => l.id === S.wl.cur); openSheet(`<div class="h2">${ren ? 'نام فهرست' : 'فهرست جدید'}</div><div class="field"><input id="wlName" value="${ren ? esc(L.name) : ''}" maxlength="24" placeholder="مثلاً: سهام رشدی"></div><div class="btns" style="margin-top:14px"><button class="btn" data-act="sheet-close">انصراف</button><button class="btn primary" data-act="wl-name" data-ren="${ren ? 1 : 0}">ذخیره</button></div>`, true); break; }
    case 'wl-name': { const nm = ($('#wlName').value || '').trim().slice(0, 24); if (!nm) { toast('نام را بنویس'); return; } const W = wlEnsure(); if (el.dataset.ren === '1') W.lists.find(l => l.id === W.cur).name = nm; else { if (W.lists.length >= 8) { toast('حداکثر ۸ فهرست'); return; } const id = 'w' + uid(); W.lists.push({ id, name: nm, syms: [] }); W.cur = id; } wlSave(); closeSheet(); H.note('success'); render(); break; }
    case 'wl-del': { const W = wlEnsure(); if (W.lists.length < 2) return; W.lists = W.lists.filter(l => l.id !== W.cur); W.cur = W.lists[0].id; wlSave(); H.note('warning'); render(); break; }
    case 'watch-sym': tgSend(`/watch ${el.dataset.s}`); break;
    case 'al-del': tgSend(`/del ${el.dataset.i}`); break;
    case 'journal': S.checks = S.checks || 0; sheetJournal(sym); break;
    case 'j-save': {
      const s = $('#jSym').value, a = S.data.assets[s];
      const rec = { id: uid(), date: new Date().toISOString(), sym: s, side: $('#jSide .on').dataset.s, price: numIn($('#jPx').value), stop: numIn($('#jStop').value), target: numIn($('#jTgt').value), size: numIn($('#jSize').value), reason: $('#jWhy').value.trim(), checks: S.checks, chg_at: a ? a.chg : null };
      if (!isNum(rec.price)) { H.note('error'); toast('قیمت ورود لازم است'); return; }
      S.journal.push(rec); saveFolio(); S.checks = 0; closeSheet(); H.note(isNum(rec.stop) ? 'success' : 'warning'); toast(isNum(rec.stop) ? 'در ژورنال ثبت شد' : 'ثبت شد · حد ضرر نداری!');
      if (S.hub) closeHub(); setTab('folio', true); break;
    }
    case 'paper': H.imp('light'); sheetPaper(sym); break;
    case 'p-save': {
      const s = $('#pSym').value, amt = numIn($('#pAmt').value), p = S.data.assets[s].price, side = $('#pSide .on').dataset.s, P = paperCalc();
      if (!isNum(amt) || amt <= 0) { toast('مبلغ را وارد کن'); return; }
      if (side === 'buy' && amt > P.cash + 1e-6) { H.note('error'); toast('نقدینگی کافی نیست'); return; }
      const have = (P.pos.find(x => x.sym === s) || {}).qty || 0;
      if (side === 'sell' && amt / p > have + 1e-9) { H.note('error'); toast('این مقدار را نداری'); return; }
      S.paper.trades.push({ sym: s, side, qty: amt / p, price: p, date: new Date().toISOString() }); saveFolio(); closeSheet(); H.note('success'); toast('اجرا شد'); if (S.hub) closeHub(); setTab('folio', true); break;
    }
    case 'p-reset': S.paper = { cash: 10000, trades: [] }; saveFolio(); closeSheet(); render(); break;
    case 'backup': sheetBackup(); break;
    case 'bk-copy': { const ok = await copy($('#bkTxt').value); H.note(ok ? 'success' : 'error'); toast(ok ? 'کپی شد' : 'متن را دستی انتخاب و کپی کن'); break; }
    case 'ask': {
      const q = ($('#askTxt').value || '').trim(); if (!q) { toast('سؤالت را بنویس'); return; }
      const u = `https://t.me/${BOT}?text=${encodeURIComponent(q)}`; H.imp('medium');
      if (inTG && ver('6.1')) { TG.openTelegramLink(u); } else window.open(u, '_blank', 'noopener');
      break;
    }
  }
}

/* C6: اسکرینر جهانی روی universe سهام/ETF و ارز دیجیتال (سمت کلاینت) + پریست‌های ذخیره‌شده */
S.scrn = S.scrn || { open: false, type: 'stock', minP: '', maxP: '', minC: '', maxC: '', minM: '', minV: '', sector: '', rsi: '', ma: '', hi: '', dy: '', pe: '', rs: '', sort: 'mcap', n: 25, presets: null };
const SCR_PRESETS = [
  ['gainers', 'بیشترین رشد امروز', { minM: 1, minC: 3, sort: 'chg' }],
  ['losers', 'بیشترین افت امروز', { minM: 1, maxC: -3, sort: 'chgUp' }],
  ['liquid', 'پرمعامله‌ها', { minM: 10, sort: 'vol' }],
  ['cheap', 'سهام زیر ۵ دلار (ارزش >۳۰۰M)', { maxP: 5, minM: 0.3, sort: 'mcap' }],
  ['oversold', 'اشباع فروش (RSI زیر ۳۰، ارزش >۱B)', { minM: 1, rsi: 'lt30', sort: 'mcap' }],
  ['overbought', 'اشباع خرید (RSI بالای ۷۰، ارزش >۱B)', { minM: 1, rsi: 'gt70', sort: 'mcap' }],
  ['golden', 'کراس طلایی (SMA50 بالای SMA200، ارزش >۱B)', { minM: 1, ma: 'golden', sort: 'mcap' }],
  ['dividend', 'سود نقدی بالا (بازده ۳٪+، ارزش >۱B)', { minM: 1, dy: 'gt3', sort: 'mcap' }],
  ['value', 'ارزان‌نما (P/E زیر ۱۵، ارزش >۱B)', { minM: 1, pe: 'lt15', sort: 'mcap' }],
  ['rs80', 'قدرت نسبی بالا (RS بالای ۸۰، نزدیک سقف، بالای SMA200)', { minM: 1, rs: 'gt80', hi: 'nearhi', ma: 'a200', sort: 'rs' }],
  ['rs90', 'رهبران بازار (RS بالای ۹۰، ارزش >۱B)', { minM: 1, rs: 'gt90', sort: 'rs' }],
  ['canslim', 'الگوی CANSLIM-مانند (RS بالای ۸۰، نزدیک سقف، روند مرحله‌ی ۲)', { minM: 2, rs: 'gt80', hi: 'nearhi', ma: 'stage2', sort: 'rs' }],
  ['vcp', 'الگوی VCP-مانند (RS بالای ۷۰، روند مرحله‌ی ۲، نزدیک سقف)', { minM: 1, rs: 'gt70', hi: 'nearhi', ma: 'stage2', sort: 'mcap' }],
  ['burst', 'انفجار مومنتوم (رشد بالای ۴٪ با حجم ≥۵M، بالای SMA50)', { minM: 0.5, minC: 4, minV: 5, ma: 'a50', sort: 'chg' }],
  ['high52', 'نزدیک سقف ۵۲هفته‌ای (ارزش >۱B)', { minM: 1, hi: 'nearhi', sort: 'mcap' }]
];
const SCR_RSI = [['', 'RSI: همه'], ['lt30', 'RSI زیر ۳۰ (اشباع فروش)'], ['lt40', 'RSI زیر ۴۰'], ['gt60', 'RSI بالای ۶۰'], ['gt70', 'RSI بالای ۷۰ (اشباع خرید)']];
const SCR_MA = [['', 'میانگین متحرک: همه'], ['a200', 'بالای SMA200'], ['b200', 'زیر SMA200'], ['a50', 'بالای SMA50'], ['b50', 'زیر SMA50'], ['stage2', 'روند مرحله‌ی ۲ (قیمت > SMA50 > SMA200)'], ['golden', 'SMA50 بالای SMA200'], ['death', 'SMA50 زیر SMA200']];
const SCR_HI = [['', '۵۲هفته: همه'], ['nearhi', 'نزدیک سقف (تا ۵٪)'], ['nearlo', 'نزدیک کف (تا ۵٪ بالای کف)'], ['mid', 'میانه‌ی دامنه‌ی ۳۰ تا ۷۰٪']];
const SCR_DY = [['', 'سود نقدی: همه'], ['gt1', 'بازده بالای ۱٪'], ['gt3', 'بازده بالای ۳٪'], ['gt5', 'بازده بالای ۵٪']];
const SCR_RS = [['', 'قدرت نسبی (RS): همه'], ['gt70', 'RS بالای ۷۰'], ['gt80', 'RS بالای ۸۰'], ['gt90', 'RS بالای ۹۰'], ['lt20', 'RS زیر ۲۰ (ضعیف‌ترین‌ها)']];
const SCR_PE = [['', 'P/E: همه'], ['lt15', 'P/E بین ۰ و ۱۵'], ['lt25', 'P/E بین ۰ و ۲۵'], ['gt40', 'P/E بالای ۴۰']];
function scrTech(r, f) {
  if (f.dy) { const d = r[14]; const t = { gt1: 1, gt3: 3, gt5: 5 }[f.dy]; if (!isNum(d) || !(d > t)) return false; }
  if (f.rs) { const q = r[16]; if (!isNum(q)) return false; if (f.rs === 'lt20' ? !(q < 20) : !(q > +f.rs.slice(2))) return false; }
  if (f.pe) { const e = r[15]; if (!isNum(e)) return false; if (f.pe === 'lt15' && !(e > 0 && e < 15)) return false; if (f.pe === 'lt25' && !(e > 0 && e < 25)) return false; if (f.pe === 'gt40' && !(e > 40)) return false; }
  if (!f.rsi && !f.ma && !f.hi) return true;
  const rsi = r[9], s50 = r[10], s200 = r[11], hi = r[12], lo = r[13], p = r[2];
  if (f.rsi) { if (!isNum(rsi)) return false; if (f.rsi === 'lt30' && !(rsi < 30)) return false; if (f.rsi === 'lt40' && !(rsi < 40)) return false; if (f.rsi === 'gt60' && !(rsi > 60)) return false; if (f.rsi === 'gt70' && !(rsi > 70)) return false; }
  if (f.ma) {
    if (f.ma === 'a200' && !(isNum(s200) && p > s200)) return false; if (f.ma === 'b200' && !(isNum(s200) && p < s200)) return false;
    if (f.ma === 'a50' && !(isNum(s50) && p > s50)) return false; if (f.ma === 'b50' && !(isNum(s50) && p < s50)) return false;
    if (f.ma === 'stage2' && !(isNum(s50) && isNum(s200) && p > s50 && s50 > s200)) return false;
    if (f.ma === 'golden' && !(isNum(s50) && isNum(s200) && s50 > s200)) return false; if (f.ma === 'death' && !(isNum(s50) && isNum(s200) && s50 < s200)) return false;
  }
  if (f.hi) {
    if (!isNum(hi) || !isNum(lo) || hi <= lo) return false;
    const pos = (p - lo) / (hi - lo);
    if (f.hi === 'nearhi' && !(p >= hi * 0.95)) return false; if (f.hi === 'nearlo' && !(p <= lo * 1.05)) return false; if (f.hi === 'mid' && !(pos >= 0.3 && pos <= 0.7)) return false;
  }
  return true;
}
function scrRun() {
  const f = S.scrn, num = v => (v === '' || v == null || isNaN(+v)) ? null : +v;
  const isC = f.type === 'crypto';
  const rows = isC ? (S.cuni ? S.cuni.rows : []) : (S.uni ? S.uni.rows : []);
  const g = isC ? { p: 2, c: 3, m: 5, v: 6, s: -1 } : { p: 2, c: 3, m: 5, v: 4, s: 6 };
  const a = { minP: num(f.minP), maxP: num(f.maxP), minC: num(f.minC), maxC: num(f.maxC), minM: num(f.minM), minV: num(f.minV) };
  let out = rows.filter(r => {
    const p = r[g.p], c = r[g.c], m = r[g.m], v = r[g.v];
    if (!isC && f.type !== 'all' && r[8] !== f.type) return false;
    if (a.minP != null && !(p >= a.minP)) return false;
    if (a.maxP != null && !(p <= a.maxP)) return false;
    if (a.minC != null && !(c >= a.minC)) return false;
    if (a.maxC != null && !(c <= a.maxC)) return false;
    if (a.minM != null && !(m >= a.minM * 1e9)) return false;
    if (a.minV != null && !(v >= a.minV * 1e6)) return false;
    if (!isC && f.sector && r[6] !== f.sector) return false;
    if (!isC && !scrTech(r, f)) return false;
    return true;
  });
  const key = { mcap: r => -(r[g.m] || 0), chg: r => -(r[g.c] ?? -999), chgUp: r => (r[g.c] ?? 999), vol: r => -(r[g.v] || 0), rs: r => -(r[16] ?? -1) }[f.sort] || (r => 0);
  out.sort((x, y) => key(x) - key(y));
  return { total: out.length, rows: out.slice(0, f.n), isC };
}
function scrMoney(x) { return !isNum(x) ? NA : x >= 1e12 ? faS(Math.round(x / 1e10) / 100) + ' تریلیون$' : x >= 1e9 ? faS(Math.round(x / 1e8) / 10) + ' میلیارد$' : x >= 1e6 ? faS(Math.round(x / 1e5) / 10) + ' میلیون$' : faS(Math.round(x)) + '$'; }
S.mmap = S.mmap || { open: false };
function mmapCard() {
  const m = S.mmap;
  const head = `<div class="card" style="margin-bottom:10px">`;
  if (!m.open) return head + `<div class="row"><div><b>نقشه‌ی بازار آمریکا</b><div class="micro">بخش‌ها بر اساس ارزش بازار، عرض بازار و سقف/کف ۵۲هفته‌ای</div></div><button class="chip brand" data-mm="open">باز کن</button></div></div>`;
  if (!S.uni) return head + `<div class="between"><b>نقشه‌ی بازار آمریکا</b><button class="chip" data-mm="close">بستن</button></div><div class="micro" style="margin-top:6px">در حال بارگذاری فهرست…</div></div>`;
  const sec = {}; let up = 0, dn = 0, nh = 0, nl = 0, tot = 0;
  S.uni.rows.forEach(r => {
    if (r[8] !== 'stock' || !isNum(r[3]) || !isNum(r[5]) || r[5] < 3e8) return;
    tot++; if (r[3] > 0) up++; else if (r[3] < 0) dn++;
    if (isNum(r[12]) && r[2] >= r[12] * 0.98) nh++; if (isNum(r[13]) && r[13] > 0 && r[2] <= r[13] * 1.02) nl++;
    const k = r[6] || 'نامشخص', o = sec[k] || (sec[k] = { k, w: 0, wc: 0, n: 0, up: 0, best: null, worst: null });
    o.w += r[5]; o.wc += r[5] * r[3]; o.n++; if (r[3] > 0) o.up++;
    if (!o.best || r[3] > o.best[3]) o.best = r; if (!o.worst || r[3] < o.worst[3]) o.worst = r;
  });
  const arr = Object.values(sec).filter(o => o.w > 0).map(o => Object.assign(o, { c: o.wc / o.w })).sort((a, b) => b.w - a.w);
  const col = c => { const a = Math.min(Math.abs(c) / 3, 1) * 0.55 + 0.12; return c >= 0 ? `rgba(20,241,149,${a})` : `rgba(255,77,106,${a})`; };
  let h = head + `<div class="between"><b>نقشه‌ی بازار آمریکا</b><button class="chip" data-mm="close">بستن</button></div>`;
  h += `<div class="micro" style="margin:6px 0">سهام با ارزش بیش از ۳۰۰ میلیون$: ${faS(tot)} · صعودی ${faS(up)} · نزولی ${faS(dn)} · نزدیک سقف ۵۲هفته ${faS(nh)} · نزدیک کف ۵۲هفته ${faS(nl)}</div>`;
  h += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">${arr.map(o => `<div style="background:${col(o.c)};border-radius:12px;padding:8px 10px"><div style="font-size:13px;font-weight:700">${esc(o.k)}</div><div class="num" dir="ltr" style="font-size:15px;font-weight:700">${o.c >= 0 ? '+' : ''}${faS(Math.round(o.c * 100) / 100)}٪</div><div class="micro">${faS(o.up)} از ${faS(o.n)} صعودی</div><div class="micro" dir="ltr">▲ ${esc(o.best[0])} ${faS(o.best[3])}٪ · ▼ ${esc(o.worst[0])} ${faS(o.worst[3])}٪</div></div>`).join('')}</div>`;
  h += `<div class="micro" style="margin-top:6px">تغییر هر بخش با وزن ارزش بازار؛ سیگنال است نه توصیه.</div></div>`;
  return h;
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-mm]'); if (!b) return;
  if (b.dataset.mm === 'close') { S.mmap.open = false; render(); return; }
  S.mmap.open = true; render();
  try { await uniLoad(); } catch (x) { toast('بارگذاری فهرست ناموفق بود'); }
  render();
});
S.topg = S.topg || { open: false };
function topgCompute(k) {
  const c = k.map(x => x[4]), v = k.map(x => x[5]), n = c.length; if (n < 60) return null;
  let dd = 0; const days = [];
  for (let i = n - 25; i < n; i++) { if (i < 1) continue; const ch = (c[i] / c[i - 1] - 1) * 100; if (ch <= -0.2 && v[i] > v[i - 1]) { dd++; days.push(ch); } }
  const sma = L => c.slice(-L).reduce((a, b) => a + b, 0) / Math.min(L, c.length);
  const hi = Math.max.apply(null, c.slice(-252)), last = c[n - 1];
  const s50 = sma(50), s200 = n >= 200 ? sma(200) : null;
  let risk = 0; risk += dd >= 6 ? 2 : dd >= 4 ? 1 : 0; if (last < s50) risk += 1; if (s200 && last < s200) risk += 2; if ((hi - last) / hi * 100 > 8) risk += 1;
  return { dd, last, hi, s50, s200, off: (hi - last) / hi * 100, risk };
}
function topgCard() {
  const m = S.topg, head = `<div class="card" style="margin-bottom:10px">`;
  if (!m.open) return head + `<div class="row"><div><b>سنجه‌ی ریسک سقف بازار</b><div class="micro">روزهای توزیع شاخص‌ها (روش IBD) و فاصله از میانگین‌ها</div></div><button class="chip brand" data-tg="open">باز کن</button></div></div>`;
  let h = head + `<div class="between"><b>سنجه‌ی ریسک سقف بازار</b><button class="chip" data-tg="close">بستن</button></div>`;
  if (!m.data) return h + `<div class="micro" style="margin-top:6px">در حال بارگذاری…</div></div>`;
  const NM = { SPX: 'S&P 500', NDX: 'نزدک ۱۰۰' }, LV = ['کم', 'کم', 'متوسط', 'متوسط', 'بالا', 'بالا', 'بسیار بالا', 'بسیار بالا'];
  Object.keys(m.data).forEach(k => {
    const r = m.data[k];
    if (!r) { h += `<div class="row" style="margin-top:8px"><b>${NM[k]}</b><span class="micro">${NA}</span></div>`; return; }
    h += `<div style="margin-top:10px;border-top:1px solid var(--s3);padding-top:8px"><div class="between"><b>${NM[k]}</b><span class="chip">ریسک سقف: ${LV[Math.min(r.risk, 7)]}</span></div>
    <div class="micro" style="margin-top:4px">روز توزیع در ۲۵ جلسه: <b class="num">${faS(r.dd)}</b> (۶ یا بیشتر هشدار است) · فاصله از سقف ۱ساله: ${faS(Math.round(r.off * 10) / 10)}٪</div>
    <div class="micro">قیمت ${r.last >= r.s50 ? 'بالای' : 'زیر'} میانگین ۵۰روزه · ${r.s200 == null ? 'میانگین ۲۰۰روزه ' + NA : 'قیمت ' + (r.last >= r.s200 ? 'بالای' : 'زیر') + ' میانگین ۲۰۰روزه'}</div></div>`;
  });
  return h + `<div class="micro" style="margin-top:8px">روز توزیع: افت حداقل ۰٫۲٪ با حجم بیشتر از روز قبل. سیگنال است نه توصیه.</div></div>`;
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-tg]'); if (!b) return;
  if (b.dataset.tg === 'close') { S.topg.open = false; render(); return; }
  S.topg.open = true; render();
  if (!S.topg.data) {
    const d = {};
    for (const k of ['SPX', 'NDX']) { try { d[k] = topgCompute(await (await fetch('ohlc/' + k + '.json?_=' + Math.floor(Date.now() / 3.6e6))).json()); } catch (x) { d[k] = null; } }
    S.topg.data = d;
  }
  render();
});
S.cmap = S.cmap || { open: false };
function cmapCard() {
  const m = S.cmap, head = `<div class="card" style="margin-bottom:10px">`;
  if (!m.open) return head + `<div class="row"><div><b>بازار کریپتو</b><div class="micro">سهم هر ارز از کل، بیشترین رشد و افت، ارزهای خاص</div></div><button class="chip brand" data-cm="open">باز کن</button></div></div>`;
  if (!S.cuni) return head + `<div class="between"><b>بازار کریپتو</b><button class="chip" data-cm="close">بستن</button></div><div class="micro" style="margin-top:6px">در حال بارگذاری فهرست…</div></div>`;
  const rows = S.cuni.rows.filter(r => isNum(r[5]) && r[5] > 0);
  const tot = rows.reduce((a, r) => a + r[5], 0);
  const stable = new Set(['USDT', 'USDC', 'DAI', 'USDE', 'FDUSD', 'TUSD', 'USDS', 'PYUSD', 'USDD', 'BUSD', 'USD1']);
  const sp = rows.filter(r => stable.has(String(r[0]).toUpperCase())).reduce((a, r) => a + r[5], 0);
  const top = rows.slice().sort((a, b) => b[5] - a[5]).slice(0, 6);
  const liq = rows.filter(r => isNum(r[3]) && r[5] >= 1e8 && isNum(r[6]) && r[6] >= 5e6 && !stable.has(String(r[0]).toUpperCase()));
  const up = liq.slice().sort((a, b) => b[3] - a[3]).slice(0, 5), dn = liq.slice().sort((a, b) => a[3] - b[3]).slice(0, 5);
  const adv = liq.filter(r => r[3] > 0).length;
  const item = x => `<div class="row" style="padding:5px 0;border-top:1px solid var(--s3)" data-cgchart="${esc(x[8])}" data-sym="${esc(x[0])}" data-nm="${esc(x[1])}"><div><b dir="ltr">${esc(x[0])}</b> <span class="micro">${esc((x[1] || '').slice(0, 22))}</span></div><div dir="ltr" class="num ${x[3] >= 0 ? 'up' : 'down'}">${x[3] >= 0 ? '+' : ''}${faS(x[3])}٪</div></div>`;
  let h = head + `<div class="between"><b>بازار کریپتو</b><button class="chip" data-cm="close">بستن</button></div>`;
  h += `<div class="micro" style="margin:6px 0">ارزش کل ${scrMoney(tot)} · استیبل‌کوین‌ها ${faS(Math.round(sp / tot * 1000) / 10)}٪ · ارزهای پرمعامله: ${faS(adv)} از ${faS(liq.length)} صعودی</div>`;
  h += `<div class="micro">سهم از کل (دامیننس)</div>` + top.map(r => { const w = r[5] / tot * 100; return `<div style="margin:4px 0"><div class="between micro"><span dir="ltr">${esc(r[0])}</span><span>${faS(Math.round(w * 10) / 10)}٪</span></div><div style="height:6px;background:var(--s3);border-radius:4px"><div style="height:6px;width:${Math.min(w, 100)}%;background:var(--brand,#14f195);border-radius:4px"></div></div></div>`; }).join('');
  h += `<div class="micro" style="margin-top:8px">بیشترین رشد ۲۴ساعته</div>${up.map(item).join('')}<div class="micro" style="margin-top:8px">بیشترین افت ۲۴ساعته</div>${dn.map(item).join('')}`;
  h += `<div class="micro" style="margin-top:6px">فقط ارزهای با ارزش بازار بالای ۱۰۰ میلیون$ و حجم بالای ۵ میلیون$؛ سیگنال است نه توصیه.</div></div>`;
  return h;
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-cm]'); if (!b) return;
  if (b.dataset.cm === 'close') { S.cmap.open = false; render(); return; }
  S.cmap.open = true; render();
  try { if (!S.cuni) S.cuni = await (await fetch('universe/crypto.json')).json(); } catch (x) { toast('بارگذاری فهرست ناموفق بود'); }
  render();
});
function scrCard() {
  const f = S.scrn;
  if (!f.open) return `<div class="card" style="margin-bottom:10px"><div class="row"><div><b>اسکرینر</b><div class="micro">فیلتر کل بازار سهام/ETF آمریکا و ارزهای دیجیتال</div></div><button class="chip brand" data-scr="open">باز کن</button></div></div>`;
  const inp = (id, ph, v) => `<input id="scr_${id}" dir="ltr" inputmode="decimal" placeholder="${ph}" value="${esc(v)}" style="width:100%;background:var(--s3);color:var(--t1);border:0;border-radius:10px;padding:8px 10px;font-size:13px">`;
  const idx = S.uni ? S.uni.idx : null;
  const secs = idx ? Object.keys(idx.sectors || {}).sort() : [];
  const types = [['stock', 'سهام'], ['etf', 'ETF'], ['all', 'سهام+ETF'], ['crypto', 'کریپتو']];
  const presets = (f.presets || []);
  let h = `<div class="card" style="margin-bottom:10px"><div class="between"><b>اسکرینر</b><button class="chip" data-scr="close">بستن</button></div>`;
  h += `<div class="seg" id="scrType" style="margin:8px 0;overflow-x:auto">${types.map(([k, l]) => `<button data-st="${k}" class="${f.type === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  h += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">${inp('minP', 'حداقل قیمت $', f.minP)}${inp('maxP', 'حداکثر قیمت $', f.maxP)}${inp('minC', 'حداقل تغییر ٪', f.minC)}${inp('maxC', 'حداکثر تغییر ٪', f.maxC)}${inp('minM', 'حداقل ارزش بازار (میلیارد$)', f.minM)}${inp('minV', 'حداقل حجم (میلیون$/سهم)', f.minV)}</div>`;
  if (f.type !== 'crypto') h += `<select id="scr_sector" style="margin-top:6px;width:100%;background:var(--s3);color:var(--t1);border:0;border-radius:10px;padding:8px 10px;font-size:13px"><option value="">همه‌ی بخش‌ها</option>${secs.map(x => `<option value="${esc(x)}" ${f.sector === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
  if (f.type !== 'crypto') { const sel = (id, arr, v) => `<select id="scr_${id}" style="width:100%;background:var(--s3);color:var(--t1);border:0;border-radius:10px;padding:8px 10px;font-size:13px">${arr.map(([k, l]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`; h += `<div style="display:grid;gap:6px;margin-top:6px">${sel('rsi', SCR_RSI, f.rsi)}${sel('ma', SCR_MA, f.ma)}${sel('hi', SCR_HI, f.hi)}${sel('dy', SCR_DY, f.dy)}${sel('pe', SCR_PE, f.pe)}${sel('rs', SCR_RS, f.rs)}</div>`; }
  h += `<div class="seg" id="scrSort" style="margin:8px 0">${[['mcap', 'ارزش بازار'], ['chg', 'بیشترین رشد'], ['chgUp', 'بیشترین افت'], ['vol', 'حجم']].map(([k, l]) => `<button data-ss="${k}" class="${f.sort === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  h += `<div class="micro" style="margin-bottom:4px">پریست‌های آماده</div><div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">${SCR_PRESETS.map(([k, l]) => `<button class="chip" data-scrp="b:${k}">${l}</button>`).join('')}${presets.map((p, i) => `<button class="chip" data-scrp="u:${i}">★ ${esc(p.name)}</button>`).join('')}</div>`;
  h += `<div class="row"><button class="chip brand" data-scr="run">اعمال فیلتر</button><button class="chip" data-scr="save">ذخیره‌ی پریست</button>${presets.length ? '<button class="chip" data-scr="delp">حذف آخرین پریست</button>' : ''}</div></div>`;
  if (f.ran) {
    const need = f.type === 'crypto' ? S.cuni : S.uni;
    if (!need) h += '<div class="card"><div class="micro">در حال بارگذاری فهرست…</div></div>';
    else {
      const r = scrRun();
      h += `<div class="between micro" style="margin:0 4px 6px"><span>${faS(r.total)} نتیجه${r.total > r.rows.length ? ' (' + faS(r.rows.length) + ' مورد اول)' : ''}</span><span>قیمت · تغییر</span></div>`;
      h += r.rows.length ? `<div class="card list">${r.rows.map(x => { const c = x[3]; return `<div class="it" ${r.isC ? `data-cgchart="${esc(x[8])}" data-sym="${esc(x[0])}"` : `data-uchart="${esc(x[0])}"`} data-nm="${esc(x[1])}"><div class="main"><div><b dir="ltr">${esc(x[0])}</b> <span class="micro">${esc((x[1] || '').slice(0, 28))}</span></div><div class="micro">ارزش ${scrMoney(x[5])} · حجم ${scrMoney(r.isC ? x[6] : x[4] * x[2])}${r.isC ? '' : ' · ' + esc(x[6] || '')}${!r.isC && isNum(x[14]) ? ' · سود نقدی ' + faS(x[14]) + '٪' : ''}${!r.isC && isNum(x[15]) ? ' · P/E ' + faS(x[15]) : ''}</div></div><div class="end"><span dir="ltr" class="num">$${priceH(x[2])}</span><div class="num ${isNum(c) ? (c >= 0 ? 'up' : 'down') : ''}" dir="ltr">${isNum(c) ? (c >= 0 ? '+' : '') + faS(c) + '٪' : NA}</div></div></div>`; }).join('')}</div><div class="micro" style="margin:4px 2px">حجم سهام = تعداد × قیمت. RSI و میانگین‌ها روزانه‌اند و فقط برای سهام/ETF (نه کریپتو) اعمال می‌شوند.</div>` : '<div class="card empty">چیزی با این فیلترها پیدا نشد.</div>';
    }
  }
  return h;
}
function scrRead() {
  const f = S.scrn; ['minP', 'maxP', 'minC', 'maxC', 'minM', 'minV'].forEach(k => { const el = document.getElementById('scr_' + k); if (el) f[k] = el.value.trim().replace(/[٠-٩۰-۹]/g, d => '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(d) % 10); });
  const se = document.getElementById('scr_sector'); if (se) f.sector = se.value;
  ['rsi', 'ma', 'hi', 'dy', 'pe', 'rs'].forEach(k => { const el = document.getElementById('scr_' + k); if (el) f[k] = el.value; });
}
async function scrEnsure() {
  try { if (S.scrn.type === 'crypto') { if (!S.cuni) S.cuni = await (await fetch('universe/crypto.json')).json(); } else await uniLoad(); } catch (e) { toast('بارگذاری فهرست ناموفق بود'); }
  render();
}
document.addEventListener('click', async e => {
  const t = e.target, f = S.scrn;
  const b = t.closest('[data-scr]'), st = t.closest('#scrType button'), ss = t.closest('#scrSort button'), sp = t.closest('[data-scrp]');
  if (!b && !st && !ss && !sp) return;
  if (f.presets == null) f.presets = await Store.getJSON('scr_presets', []);
  if (b) {
    const k = b.dataset.scr; scrRead();
    if (k === 'open') { f.open = true; f.presets = await Store.getJSON('scr_presets', []); render(); }
    else if (k === 'close') { f.open = false; render(); }
    else if (k === 'run') { f.ran = true; H.sel(); render(); scrEnsure(); }
    else if (k === 'save') { const nm = (f.type === 'crypto' ? 'کریپتو' : 'سهام') + ' ' + faS((f.presets.length || 0) + 1); f.presets.push({ name: nm, f: Object.assign({}, f, { presets: null, open: false, ran: false }) }); Store.setJSON('scr_presets', f.presets.slice(-8)); f.presets = f.presets.slice(-8); toast('پریست ذخیره شد'); render(); }
    else if (k === 'delp') { f.presets.pop(); Store.setJSON('scr_presets', f.presets); render(); }
  } else if (st) { scrRead(); f.type = st.dataset.st; f.sector = f.type === 'crypto' ? '' : f.sector; H.sel(); f.ran && scrEnsure(); render(); }
  else if (ss) { scrRead(); f.sort = ss.dataset.ss; H.sel(); render(); }
  else if (sp) {
    const [k, v] = sp.dataset.scrp.split(':');
    const base = { minP: '', maxP: '', minC: '', maxC: '', minM: '', minV: '', sector: '', rsi: '', ma: '', hi: '', dy: '', pe: '', rs: '' };
    if (k === 'b') { const pr = SCR_PRESETS.find(x => x[0] === v)[2]; Object.assign(f, base, { type: 'stock' }, pr); }
    else { const u = f.presets[+v]; if (u) Object.assign(f, base, u.f); }
    f.ran = true; f.open = true; H.sel(); render(); scrEnsure();
  }
});

/* ---------------- events ---------------- */
document.addEventListener('click', e => {
  const t = e.target;
  const tab = t.closest('.tab'); if (tab) return setTab(tab.dataset.tab);
  const go = t.closest('[data-tabgo]'); if (go) return setTab(go.dataset.tabgo);
  const a = t.closest('[data-act]'); if (a) { e.preventDefault(); return act(a.dataset.act, a); }
  const l = t.closest('[data-link]'); if (l && l.dataset.link) return openLink(l.dataset.link);
  const hb = t.closest('[data-hub]'); if (hb) return openHub(hb.dataset.hub);
  const pb = t.closest('#presetSeg button'); if (pb) { S.preset = pb.dataset.p; H.sel(); render(); return; }
  const sb = t.closest('#sortSeg button'); if (sb) { S.sortBy = sb.dataset.s; H.sel(); render(); return; }
  if (t.closest('#tkgo')) { const q = ((document.getElementById('tkq') || {}).value || '').trim().toUpperCase().replace(/[^A-Z0-9.:\-]/g, ''); S.tkq = q; if (!q) return; S.tkres = { loading: true }; render(); uniSearch(q); cgLookup(q); return; }
  const uc = t.closest('[data-uchart],[data-cgchart]');
  if (uc) {
    const isC = !!uc.dataset.cgchart, sy = isC ? uc.dataset.sym : uc.dataset.uchart;
    openSheet(`<div class="sh-t"><b dir="ltr">${esc(sy)}</b> <span class="micro">${esc(uc.dataset.nm || '')}</span></div><div id="uchart"></div><div class="micro" style="margin-top:8px">${isC ? 'کندل‌های ۲روزه/۴روزه‌ی CoinGecko (حجم ندارد)' : 'کندل روزانه‌ی یک‌ساله؛ برای ۸۰ نماد بزرگ بازار. بقیه: TradingView'}</div><div style="margin-top:8px"><button class="chip" data-tvopen="${esc(isC ? sy + 'USD' : sy)}">TradingView</button></div>`);
    ProChart.mount($('#uchart'), sy, isC ? { cg: uc.dataset.cgchart, store: Store } : { dir: 'ohlc/u/', store: Store }).then(ok => { if (ok === false) $('#uchart').innerHTML = '<div class="empty">برای این نماد چارت داخلی نیست؛ از دکمه‌ی TradingView ببین.</div>'; });
    return;
  }
  if (t.closest('[data-tvopen]')) { openLink('https://www.tradingview.com/symbols/' + encodeURIComponent(t.closest('[data-tvopen]').dataset.tvopen.replace(':', '-')) + '/'); return; }
  const f = t.closest('#radarSeg button'); if (f) { if (S.filter !== f.dataset.f) { S.filter = f.dataset.f; H.sel(); render(); } return; }
  const wk = t.closest('#wlSeg button'); if (wk) { H.sel(); if (wk.dataset.id === '+') act('wl-new', wk); else { wlEnsure().cur = wk.dataset.id; wlSave(); render(); } return; }
  const sk = t.closest('#scrSeg button'); if (sk) { S.scr = sk.dataset.k; H.sel(); render(); return; }
  const k = t.closest('#calSeg button'); if (k) { if (S.calFilter !== k.dataset.k) { S.calFilter = k.dataset.k; H.sel(); render(); } return; }
  const r = t.closest('#rangeSeg button'); if (r) { const v = +r.dataset.r; if (S.range !== v) { S.range = v; H.sel(); $$('#rangeSeg button').forEach(b => b.classList.toggle('on', b === r)); $('#hubChart').innerHTML = chartHTML(S.data.assets[S.hub]); } return; }
  const sg = t.closest('[data-sug]'); if (sg) { $('#askTxt').value = sg.dataset.sug; H.sel(); return; }
  if (t.id === 'scrim') closeSheet();
});
$('#brandBtn').addEventListener('click', () => refresh(true));
$('#scroller').addEventListener('scroll', e => $('#hdr').classList.toggle('scrolled', e.target.scrollTop > 4), { passive: true });

/* pull-to-refresh with radar sweep */
(() => {
  const sc = $('#scroller'), ptr = $('#ptr'), lbl = $('#ptrLabel'); let y0 = null, dy = 0;
  sc.addEventListener('touchstart', e => { y0 = sc.scrollTop <= 0 ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  sc.addEventListener('touchmove', e => {
    if (y0 == null) return; dy = e.touches[0].clientY - y0;
    if (dy > 20) { ptr.classList.add('show'); lbl.textContent = dy > 80 ? 'رها کنید' : 'برای به‌روزرسانی بکشید'; }
  }, { passive: true });
  sc.addEventListener('touchend', () => { ptr.classList.remove('show'); if (y0 != null && dy > 80) refresh(true); y0 = null; });
})();
let refreshing = false;
async function refresh(manual) {
  if (refreshing) return; refreshing = true;
  if (manual) { const sw = $('#sweep'); sw.classList.remove('go'); void sw.offsetWidth; sw.classList.add('go'); H.imp('soft'); }
  const d = await loadData();
  if (d) { markSeen(); S.data = d; Cache.write(d); render(); if (manual) toast('به‌روز شد'); }
  else if (manual) { H.note('error'); toast('اتصال برقرار نشد؛ آخرین داده نمایش داده می‌شود'); }
  refreshing = false;
}

/* ages tick */
setInterval(() => {
  $$('[data-ts]').forEach(el => { const r = rel(el.dataset.ts); if (r) el.textContent = r; el.classList.toggle('stale', ageMin(el.dataset.ts) > +el.dataset.st); });
  renderClock();
}, 30000);

/* ---------------- boot ---------------- */
async function boot() {
  if (TG) {
    try { TG.ready(); TG.expand(); } catch (e) {}
    if (inTG) {
      const paint = () => { try { TG.setHeaderColor('#0B0A10'); TG.setBackgroundColor('#0B0A10'); if (ver('7.10')) TG.setBottomBarColor('#0B0A10'); } catch (e) {} };
      paint(); TG.onEvent('themeChanged', paint);
      TG.BackButton.onClick(() => { if (!$('#sheet').hidden) closeSheet(); else if (S.hub) closeHub(); });
      TG.onEvent('viewportChanged', placePill);
      if (/Telegram-Android.*LOW\)/.test(navigator.userAgent)) document.body.classList.add('low');
    }
  }
  const user = inTG && TG.initDataUnsafe && TG.initDataUnsafe.user;
  if ((inTG && (!user || user.id !== OWNER)) || hash.lock === '1') { $('#app').hidden = true; $('#lock').hidden = false; return; }
  if (!inTG) $('#preview').hidden = false;

  renderClock();
  setTab(hash.tab || 'today', true);
  // instant open from cache
  const cached = await Cache.read();
  if (cached && !S.data) { S.data = cached; render(); }
  // user data (CloudStorage)
  if (!inTG && hash.demo === '1') seedDemo();
  const [ho, jo, pa, ra, rv] = await Promise.all([Store.getJSON('holdings', []), Store.getJSON('journal', []), Store.getJSON('paper', null), Store.get('toman_rate'), Store.get('review_' + monthKey())]);
  S.holdings = ho || []; S.journal = jo || []; S.paper = pa || { cash: 10000, trades: [] }; S.rate = numIn(ra); S.peak = numIn(await Store.get('peak')); S.rate0 = numIn(await Store.get('toman_rate0')); S.review = rv || ''; S.wl = await Store.getJSON('watchlists', null);
  await refresh(false);
  if (!S.data) $(`#view-${S.tab}`).innerHTML = `<div class="card empty" style="margin-top:30px">داده‌ای دریافت نشد. اتصال اینترنت را بررسی کن و صفحه را پایین بکش.</div>`;
  render(); markSeen();
  placePill(); window.addEventListener('resize', placePill);
  if (hash.hub) openHub(hash.hub);
  if (hash.sheet) setTimeout(() => { if (hash.sheet === 'checklist') sheetChecklist('GOLD'); if (hash.sheet === 'backup') sheetBackup(); if (hash.sheet === 'journal') sheetJournal('GOLD'); if (hash.sheet === 'holding') sheetHolding(null, 'SILVER'); if (hash.sheet === 'paper') sheetPaper('BTC'); }, 300);
}
function seedDemo() {
  const t = new Date(), d = n => new Date(t - n * 864e5).toISOString();
  Store.setJSON('holdings', [{ id: 'a', sym: 'GOLD', qty: 2, cost: 3310 }, { id: 'b', sym: 'BTC', qty: 0.05, cost: 64200 }, { id: 'c', sym: 'ETH', qty: 1.2, cost: 1890 }, { id: 'd', sym: 'SILVER', qty: 30, cost: 37.5 }]);
  Store.setJSON('journal', [{ id: 'j1', date: d(3), sym: 'GOLD', side: 'buy', price: 3520, stop: 3380, target: 3900, size: 5, reason: 'همسویی کامل لنزها، ورود به ETFها', checks: 6, chg_at: 1.1 }, { id: 'j2', date: d(1), sym: 'SOL', side: 'buy', price: 74.2, stop: null, target: 90, size: 3, reason: 'کف کانال', checks: 4, chg_at: 6.2 }]);
  Store.setJSON('paper', { cash: 10000, trades: [{ sym: 'SILVER', side: 'buy', qty: 40, price: 40.1, date: d(5) }, { sym: 'BTC', side: 'buy', qty: 0.03, price: 61000, date: d(4) }] });
  Store.set('toman_rate', '298000');
}
boot();
})();

/* C9: تحلیل خودکار فارسی برای هر نماد + یادداشت/ایده‌ی شخصی (CloudStorage) */
const IdeaX = {
  sma(c, n) { return c.length >= n ? c.slice(-n).reduce((a, b) => a + b, 0) / n : null; },
  rsi(c, n = 14) { if (c.length < n + 1) return null; let g = 0, l = 0; for (let i = c.length - n; i < c.length; i++) { const d = c[i] - c[i - 1]; d > 0 ? g += d : l -= d; } return l === 0 ? 100 : 100 - 100 / (1 + g / l); },
  atr(k, n = 14) { if (k.length < n + 1) return null; let s = 0; for (let i = k.length - n; i < k.length; i++) s += Math.max(k[i][2] - k[i][3], Math.abs(k[i][2] - k[i - 1][4]), Math.abs(k[i][3] - k[i - 1][4])); return s / n; },
  levels(k, px) {
    const w = k.slice(-120), piv = [];
    for (let i = 3; i < w.length - 3; i++) {
      const hi = w[i][2], lo = w[i][3];
      if (w.slice(i - 3, i + 4).every(x => x[2] <= hi)) piv.push(hi);
      if (w.slice(i - 3, i + 4).every(x => x[3] >= lo)) piv.push(lo);
    }
    const sup = piv.filter(p => p < px).sort((a, b) => b - a)[0], res = piv.filter(p => p > px).sort((a, b) => a - b)[0];
    return { sup: isNum(sup) ? sup : null, res: isNum(res) ? res : null };
  },
  analyze(k) {
    const c = k.map(x => x[4]), px = c[c.length - 1], n = c.length;
    const s20 = this.sma(c, 20), s50 = this.sma(c, 50), s200 = this.sma(c, 200), r = this.rsi(c), at = this.atr(k);
    const w = c.slice(-252), hi = Math.max(...w), lo = Math.min(...w), pos = hi > lo ? (px - lo) / (hi - lo) : null;
    const ret = d => n > d ? (px / c[n - 1 - d] - 1) * 100 : null;
    let tr = 0; if (isNum(s20)) tr += px > s20 ? 1 : -1; if (isNum(s50)) tr += px > s50 ? 1 : -1; if (isNum(s200)) tr += px > s200 ? 1 : -1; if (isNum(s20) && isNum(s50)) tr += s20 > s50 ? 1 : -1;
    const lv = this.levels(k, px);
    return { px, s20, s50, s200, r, at, hi, lo, pos, r1m: ret(21), r3m: ret(63), r1y: ret(252), tr, lv, n };
  },
  text(sym, A) {
    const L = [], f = v => faS(+v.toPrecision(v >= 100 ? 5 : 4));
    const tr = A.tr >= 3 ? 'روند صعودی قوی' : A.tr >= 1 ? 'روند صعودیِ ملایم' : A.tr <= -3 ? 'روند نزولی قوی' : A.tr <= -1 ? 'روند نزولیِ ملایم' : 'روند خنثی/رنج';
    L.push(`${tr}: قیمت ${isNum(A.s200) ? (A.px > A.s200 ? 'بالای' : 'زیر') + ' میانگین ۲۰۰روزه' : 'با داده‌ی محدود'}${isNum(A.s50) ? ' و ' + (A.px > A.s50 ? 'بالای' : 'زیر') + ' میانگین ۵۰روزه' : ''} است.`);
    if (isNum(A.r)) L.push(A.r >= 70 ? `RSI برابر ${f(A.r)}؛ منطقه‌ی اشباع خرید — ورود تازه پرریسک‌تر است.` : A.r <= 30 ? `RSI برابر ${f(A.r)}؛ منطقه‌ی اشباع فروش — احتمال برگشت کوتاه‌مدت بیشتر است.` : `RSI برابر ${f(A.r)}؛ در محدوده‌ی عادی.`);
    if (isNum(A.pos)) L.push(`در ${faS(Math.round(A.pos * 100))}٪ دامنه‌ی یک‌ساله (کف ${f(A.lo)} · سقف ${f(A.hi)}) قرار دارد.`);
    return L;
  },
  async load(sym, o) {
    let k;
    if (o.cg) { const a = await (await fetch('https://api.coingecko.com/api/v3/coins/' + encodeURIComponent(o.cg) + '/ohlc?vs_currency=usd&days=365')).json(); k = a.map(x => [x[0] / 1000, x[1], x[2], x[3], x[4], 0]); }
    else k = await (await fetch((o.dir || 'ohlc/') + encodeURIComponent(sym) + '.json?_=' + Math.floor(Date.now() / 3.6e6))).json();
    return Array.isArray(k) && k.length > 30 ? k : null;
  },
};
async function ideaOpen(sym, nm, o = {}) {
  H.imp('light');
  openSheet(`<div class="sh-t"><b dir="ltr">${esc(sym)}</b> <span class="micro">${esc(nm || '')}</span></div><div id="ideaBody"><div class="micro">در حال تحلیل…</div></div>`, true);
  let k = null; try { k = await IdeaX.load(sym, o); } catch (e) {}
  const body = $('#ideaBody'); if (!body) return;
  const ideas = (await Store.getJSON('ideas', {})) || {}; S.ideas = ideas;
  const mine = ideas[sym] || { text: '', ts: null };
  let h = '';
  if (!k) h += '<div class="card empty">داده‌ی قیمت برای تحلیل این نماد نیست؛ یادداشت شخصی را می‌توانی بنویسی.</div>';
  else {
    const A = IdeaX.analyze(k), P = v => isNum(v) ? '$' + priceH(v) : NA, R = v => isNum(v) ? pct(v, 1) : NA;
    h += `<div class="card"><div class="micro" style="margin-bottom:6px">تحلیل خودکار (قاعده‌محور، از ${faS(A.n)} کندل)</div><ul class="micro">${IdeaX.text(sym, A).map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`;
    h += `<div class="grid2" style="margin-top:8px"><div class="kv"><div class="k">قیمت</div><div class="v num">${P(A.px)}</div></div><div class="kv"><div class="k">بازده ۱ / ۳ / ۱۲ ماه</div><div class="v num" dir="ltr">${R(A.r1m)} · ${R(A.r3m)} · ${R(A.r1y)}</div></div><div class="kv"><div class="k">حمایت نزدیک</div><div class="v down num">${P(A.lv.sup)}</div></div><div class="kv"><div class="k">مقاومت نزدیک</div><div class="v up num">${P(A.lv.res)}</div></div></div>`;
    const at = A.at, px = A.px;
    if (isNum(at)) {
      const up = A.lv.res || px + 2 * at, dn = A.lv.sup || px - 2 * at, stop = px - 1.5 * at;
      h += `<div class="card" style="margin-top:8px"><div class="micro" style="margin-bottom:4px">سناریوها (بر پایه‌ی ATR؛ نوسان روزانه ≈ ${faS(+(at / px * 100).toFixed(1))}٪)</div><div class="lnotes">
        <div class="ln"><span class="up">صعودی: عبور از مقاومت</span><span class="num" style="text-align:left">${P(up)}</span></div>
        <div class="ln"><span class="mut">پایه: ادامه‌ی رنج بین حمایت و مقاومت</span><span class="num" style="text-align:left">${P(dn)} تا ${P(up)}</span></div>
        <div class="ln"><span class="down">نزولی: شکست حمایت</span><span class="num" style="text-align:left">${P(dn - at)}</span></div>
        <div class="ln"><span class="mut">حد ضرر نمونه (۱٫۵ ATR)</span><span class="num" style="text-align:left">${P(stop)}</span></div></div></div>`;
    }
  }
  try {
    if (!o.cg) {
      const U = await uniLoad(), me = U.rows.find(r => r[0] === sym && r[8] === 'stock');
      if (me && me[6] && isNum(me[5])) {
        const peers = U.rows.filter(r => r[8] === 'stock' && r[6] === me[6] && r[0] !== sym && isNum(r[5]) && !/Class [B-C]|Depositary|Preferred|Warrant/i.test(r[1] || '')).sort((a, b) => Math.abs(Math.log(a[5] / me[5])) - Math.abs(Math.log(b[5] / me[5]))).slice(0, 6);
        if (peers.length) {
          const row = (r, self) => `<tr${self ? ' style="color:var(--sol-g,#14f195)"' : ''}><td dir="ltr">${esc(r[0])}</td><td class="num">${isNum(r[5]) ? '$' + faS(+(r[5] / 1e9).toFixed(r[5] > 1e10 ? 0 : 1)) + 'B' : NA}</td><td class="num" dir="ltr">${isNum(r[3]) ? pct(r[3], 1) : NA}</td><td class="num">${isNum(r[15]) ? faS(+r[15].toFixed(1)) : NA}</td><td class="num">${isNum(r[14]) ? faS(+r[14].toFixed(1)) + '٪' : NA}</td><td class="num">${isNum(r[9]) ? faS(Math.round(r[9])) : NA}</td></tr>`;
          h += `<div class="card" style="margin-top:8px"><div class="micro" style="margin-bottom:4px">هم‌صنعت‌ها (${esc(me[6])}؛ نزدیک‌ترین ارزش بازار)</div><div style="overflow-x:auto"><table class="micro" style="width:100%;text-align:center"><tr><th>نماد</th><th>ارزش</th><th>۲۴س</th><th>P/E</th><th>سود</th><th>RSI</th></tr>${row(me, true)}${peers.map(r => row(r)).join('')}</table></div></div>`;
        }
      }
    }
    if (!o.cg) {
      const U = await uniLoad(), me = U.rows.find(r => r[0] === sym && r[8] === 'stock');
      if (me && me[6]) {
        const pool = U.rows.filter(r => r[8] === 'stock' && r[6] === me[6] && isNum(r[5]) && r[5] > 3e8);
        const pr = (f, hi) => { const v = f(me); if (!isNum(v)) return null; const a = pool.map(f).filter(isNum); if (a.length < 8) return null; const lo = a.filter(x => x < v).length / a.length; return Math.round((hi ? lo : 1 - lo) * 100); };
        const G = p => p == null ? 'ناموجود' : p >= 80 ? 'A' : p >= 60 ? 'B' : p >= 40 ? 'C' : p >= 20 ? 'D' : 'F';
        const fs = [['ارزش (P/E پایین‌تر)', pr(r => isNum(r[15]) && r[15] > 0 ? r[15] : null, false)], ['مومنتوم (RS)', pr(r => r[16], true)], ['روند (قیمت/SMA200)', pr(r => isNum(r[2]) && isNum(r[11]) && r[11] > 0 ? r[2] / r[11] : null, true)], ['نزدیکی به سقف ۵۲هفته', pr(r => isNum(r[2]) && isNum(r[12]) && r[12] > 0 ? r[2] / r[12] : null, true)], ['سود نقدی', pr(r => isNum(r[14]) ? r[14] : 0, true)]];
        h += `<div class="card" style="margin-top:8px"><div class="micro" style="margin-bottom:4px">نمره‌ی A–F نسبت به همین صنعت (${faS(pool.length)} سهم با ارزش بالای ۳۰۰M)</div><div class="lnotes">${fs.map(([l, p]) => `<div class="ln"><span>${l}</span><span class="num" style="text-align:left"><b>${G(p)}</b> <span class="micro">${p == null ? '' : faS(p) + '٪'}</span></span></div>`).join('')}</div><div class="micro" style="margin-top:4px">رتبه‌ی صدکی نسبی است، نه معیار مطلق؛ رشد/کیفیت سود فعلاً در دسترس نیست.</div></div>`;
      }
    }
    try {
      const fx = (S.data.fundamentals || []).find(x => x.symbol === sym);
      if (fx && (fx.rev_hist || []).length >= 3) {
        const bars = (arr, col) => { const mx = Math.max(...arr.map(Math.abs), 1e-9), w = 100 / arr.length; return `<svg viewBox="0 0 100 40" preserveAspectRatio="none" style="width:100%;height:56px;display:block;direction:ltr">${arr.map((v, i) => { const hh = Math.abs(v) / mx * 18; return `<rect x="${(i * w + w * .15).toFixed(1)}" y="${v >= 0 ? (20 - hh).toFixed(1) : 20}" width="${(w * .7).toFixed(1)}" height="${Math.max(hh, .5).toFixed(1)}" fill="${v >= 0 ? col : '#ff5c7a'}" rx="1"/>`; }).join('')}<line x1="0" x2="100" y1="20" y2="20" stroke="#ffffff22" stroke-width=".3"/></svg>`; };
        const yrs = fx.rev_hist.length, y0 = (+fx.fy || 0) - yrs + 1;
        h += `<div class="card" style="margin-top:8px"><div class="micro" style="margin-bottom:4px">بنیادی ${faS(yrs)} سال اخیر (گزارش سالانه SEC، ${faS(y0)} تا ${faS(fx.fy)})</div><div class="micro">درآمد (میلیارد$): ${faS(fx.rev_hist[0])} ← ${faS(fx.rev_hist[yrs - 1])}</div>${bars(fx.rev_hist, '#14f195')}${fx.ni_hist && fx.ni_hist.length >= 3 ? `<div class="micro">سود خالص (میلیارد$): ${faS(fx.ni_hist[0])} ← ${faS(fx.ni_hist[fx.ni_hist.length - 1])}</div>${bars(fx.ni_hist, '#9945ff')}` : ''}</div>`;
      }
    } catch (e) {}
  } catch (e) {}
  h += `<div class="field" style="margin-top:10px"><label>یادداشت / ایده‌ی من${mine.ts ? ' · ذخیره: ' + esc(jdate(mine.ts.slice(0, 10), { month: 'short', day: 'numeric' })) : ''}</label><textarea id="ideaTxt" maxlength="600" placeholder="چرا این نماد؟ چه چیزی نظرم را عوض می‌کند؟">${esc(mine.text)}</textarea></div>
    <div class="btns" style="margin-top:10px"><button class="btn" data-act="sheet-close">بستن</button><button class="btn primary" data-act="idea-save" data-sym="${esc(sym)}">ذخیره‌ی ایده</button></div>
    <div class="micro" style="margin-top:8px">سیگنال‌اند، نه توصیه خرید و فروش.</div>`;
  body.innerHTML = h;
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-idea]'); if (!t) return;
  e.preventDefault(); e.stopPropagation();
  const d = t.dataset; ideaOpen(d.idea, d.nm, d.cg ? { cg: d.cg } : d.dir ? { dir: d.dir } : {});
}, true);
