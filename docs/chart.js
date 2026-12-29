/* نمودار حرفه‌ای — TradingView Lightweight Charts (Apache-2.0) + اندیکاتور و ابزار رسم */
(function () {
  const LWC = 'https://cdn.jsdelivr.net/npm/lightweight-charts@4.2.0/dist/lightweight-charts.standalone.production.js';
  let loading = null;
  function loadLib() {
    if (window.LightweightCharts) return Promise.resolve();
    if (loading) return loading;
    return loading = new Promise((res, rej) => { const s = document.createElement('script'); s.src = LWC; s.onload = res; s.onerror = () => rej(new Error('lib')); document.head.appendChild(s); });
  }
  const sma = (c, n) => c.map((_, i) => i < n - 1 ? null : c.slice(i - n + 1, i + 1).reduce((a, b) => a + b, 0) / n);
  const ema = (c, n) => { const k = 2 / (n + 1); let e = null; return c.map((v, i) => { if (i < n - 1) return null; e = e == null ? c.slice(0, n).reduce((a, b) => a + b, 0) / n : v * k + e * (1 - k); return e; }); };
  function rsi(c, n = 14) {
    const o = c.map(() => null); let g = 0, l = 0;
    for (let i = 1; i < c.length; i++) {
      const d = c[i] - c[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
      if (i <= n) { g += up / n; l += dn / n; if (i === n) o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); }
      else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); }
    }
    return o;
  }
  function bands(c, n = 20, m = 2) {
    const mid = sma(c, n);
    return mid.map((x, i) => { if (x == null) return null; const s = c.slice(i - n + 1, i + 1), sd = Math.sqrt(s.reduce((a, b) => a + (b - x) ** 2, 0) / n); return [x - m * sd, x, x + m * sd]; });
  }
  function resample(rows, tf) {
    if (tf === 'D') return rows;
    const key = t => { const d = new Date(t * 1000); if (tf === 'M') return d.getUTCFullYear() * 100 + d.getUTCMonth(); const w = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); w.setUTCDate(w.getUTCDate() - ((w.getUTCDay() + 6) % 7)); return w.getTime(); };
    const out = []; let k = null;
    for (const r of rows) {
      const kk = key(r[0]);
      if (kk !== k) { out.push(r.slice()); k = kk; }
      else { const o = out[out.length - 1]; o[2] = Math.max(o[2], r[2]); o[3] = Math.min(o[3], r[3]); o[4] = r[4]; o[5] += r[5]; }
    }
    return out;
  }
  const FIB = [0, .236, .382, .5, .618, .786, 1];
  const C = { bg: 'transparent', tx: '#8B8AA0', gr: 'rgba(255,255,255,.05)', up: '#14F195', dn: '#FF5C7A', ac: '#9945FF' };
  const mk = (LW, el, h) => LW.createChart(el, { height: h, layout: { background: { color: C.bg }, textColor: C.tx, fontFamily: 'JetBrains Mono, monospace', fontSize: 10 }, grid: { vertLines: { color: C.gr }, horzLines: { color: C.gr } }, rightPriceScale: { borderColor: C.gr }, timeScale: { borderColor: C.gr, timeVisible: false }, crosshair: { mode: 0 }, handleScale: { axisPressedMouseMove: true }, localization: { locale: 'en' } });

  async function mount(host, sym, opts) {
    opts = opts || {};
    host.innerHTML = '<div class="empty">در حال بارگذاری نمودار…</div>';
    let rows;
    try {
      const src = opts.cg ? fetch('https://api.coingecko.com/api/v3/coins/' + encodeURIComponent(opts.cg) + '/ohlc?vs_currency=usd&days=365').then(x => { if (!x.ok) throw 0; return x.json(); }).then(a => a.map(k => [Math.floor(k[0] / 1000), k[1], k[2], k[3], k[4], 0]))
        : fetch((opts.dir || 'ohlc/') + encodeURIComponent(sym) + '.json?_=' + Math.floor(Date.now() / 3.6e6)).then(x => { if (!x.ok) throw 0; return x.json(); });
      const [r] = await Promise.all([src, loadLib()]);
      rows = r;
    } catch (e) { host.innerHTML = '<div class="empty">نمودار حرفه‌ای ناموجود</div>'; return false; }
    const LW = window.LightweightCharts;
    const st = { tf: 'D', rng: 180, ind: new Set(['MA20']), tool: null, pend: null, draws: [], cmp: null, cmpRows: null, bt: null };
    try { const sv = JSON.parse(localStorage.getItem('pc_set') || 'null'); if (sv) { st.tf = sv.tf || 'D'; st.ind = new Set(sv.ind || []); } } catch (e) {}
    const saveSet = () => { try { localStorage.setItem('pc_set', JSON.stringify({ tf: st.tf, ind: [...st.ind] })); } catch (e) {} };
    const dkey = 'draw_' + sym;
    try { st.draws = JSON.parse(localStorage.getItem('cs_' + dkey) || '[]'); } catch (e) {}
    if (opts.store) opts.store.get(dkey).then(v => { if (v) { try { st.draws = JSON.parse(v); draw(); } catch (e) {} } });
    const persist = () => { const s = JSON.stringify(st.draws); opts.store ? opts.store.set(dkey, s) : localStorage.setItem('cs_' + dkey, s); };

    host.innerHTML = `<div class="pc-bar" id="pcTf"></div><div class="pc-bar" id="pcInd"></div><div class="pc-bar" id="pcTool"></div><div class="pc-bar" id="pcCmp"></div><div class="pc-bar" id="pcBt"></div><div class="micro" id="pcBtRes"></div>
      <div class="pc-main" id="pcMain"></div><div class="pc-sub" id="pcRsi" hidden></div><div class="pc-sub" id="pcMacd" hidden></div><div class="micro mut" id="pcHint"></div>`;
    const q = s => host.querySelector(s);
    const chart = mk(LW, q('#pcMain'), 300);
    const cs = chart.addCandlestickSeries({ upColor: C.up, downColor: C.dn, borderVisible: false, wickUpColor: C.up, wickDownColor: C.dn });
    const vol = chart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'v', color: 'rgba(153,69,255,.35)' });
    chart.priceScale('v').applyOptions({ scaleMargins: { top: .82, bottom: 0 } });
    let overlays = [], rsiC = null, macdC = null, drawObjs = [], data = [];

    function bar(id, items, cur, fn) {
      q(id).innerHTML = items.map(([k, l]) => `<button class="pc-b ${fn(k) ? 'on' : ''}" data-k="${k}">${l}</button>`).join('');
    }
    function ui() {
      bar('#pcTf', [['D', 'روزانه'], ['W', 'هفتگی'], ['M', 'ماهانه'], ['r90', '۳م'], ['r180', '۶م'], ['r365', '۱س'], ['r9999', 'همه']], 0, k => k === st.tf || k === 'r' + st.rng);
      bar('#pcInd', [['MA20', 'MA20'], ['EMA50', 'EMA50'], ['MA200', 'MA200'], ['BB', 'بولینگر'], ['VWAP', 'VWAP'], ['RSI', 'RSI'], ['MACD', 'MACD']], 0, k => st.ind.has(k));
      bar('#pcTool', [['h', 'خط افقی'], ['t', 'خط روند'], ['f', 'فیبوناچی'], ['x', 'پاک‌کردن']], 0, k => k === st.tool);
      bar('#pcCmp', [['-', 'مقایسه:'], ['SPX', 'S&P'], ['NDX', 'نزدک'], ['GOLD', 'طلا'], ['BTC', 'بیت‌کوین'], ['DXY', 'دلار'], ['no', '✕']], 0, k => k === st.cmp);
      bar('#pcBt', [['-', 'بک‌تست:'], ['sma', 'SMA50/200'], ['ema', 'EMA20/50'], ['rsi', 'RSI 30/70'], ['macd', 'MACD'], ['bb', 'بولینگر'], ['brk', 'شکست۵۵'], ['no', '✕']], 0, k => k === st.bt);
      q('#pcHint').textContent = st.tool === 'h' ? 'روی نمودار بزن تا خط افقی بیفتد' : st.tool === 't' || st.tool === 'f' ? (st.pend ? 'نقطه‌ی دوم را بزن' : 'نقطه‌ی اول را بزن') : '';
    }
    function lineS(arr, color, w) { const s = chart.addLineSeries({ color, lineWidth: w || 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }); s.setData(arr); overlays.push(s); return s; }
    function series(vals) { return vals.map((v, i) => v == null ? null : { time: data[i][0], value: v }).filter(Boolean); }
    function sub(id, h) { const el = q(id); el.hidden = false; el.innerHTML = ''; return mk(LW, el, h); }
    function render() {
      data = resample(rows, st.tf);
      cs.setData(data.map(r => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4] })));
      vol.setData(data.map(r => ({ time: r[0], value: r[5], color: r[4] >= r[1] ? 'rgba(20,241,149,.25)' : 'rgba(255,92,122,.25)' })));
      overlays.forEach(s => chart.removeSeries(s)); overlays = [];
      const c = data.map(r => r[4]);
      if (st.ind.has('MA20')) lineS(series(sma(c, 20)), '#14F195');
      if (st.ind.has('EMA50')) lineS(series(ema(c, 50)), '#F5C24B');
      if (st.ind.has('MA200')) lineS(series(sma(c, 200)), '#FF8A4B', 2);
      if (st.ind.has('BB')) { const b = bands(c); [0, 1, 2].forEach(j => lineS(b.map((v, i) => v ? { time: data[i][0], value: v[j] } : null).filter(Boolean), j === 1 ? 'rgba(153,69,255,.6)' : 'rgba(153,69,255,.9)', 1)); }
      if (st.ind.has('VWAP')) { let pv = 0, vv = 0; const w = data.map(r => { pv += (r[2] + r[3] + r[4]) / 3 * r[5]; vv += r[5]; return vv ? pv / vv : null; }); lineS(series(w), '#4BC0FF'); }
      if (st.cmp && st.cmpRows) {
        const cd = resample(st.cmpRows, st.tf), mp = new Map(cd.map(r => [Math.floor(r[0] / 86400), r[4]]));
        const n0 = Math.min(st.tf === 'D' ? st.rng : st.tf === 'W' ? Math.ceil(st.rng / 5) : Math.ceil(st.rng / 21), data.length);
        const pts = data.slice(data.length - n0).map(r => [r[0], r[4], mp.get(Math.floor(r[0] / 86400))]).filter(x => x[2] != null);
        if (pts.length > 2) { const b = pts[0][2], a = pts[0][1]; const s2 = chart.addLineSeries({ color: '#F5C24B', lineWidth: 2, priceScaleId: 'left', priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false, priceFormat: { type: 'custom', formatter: v => v.toFixed(1) + '%' } });
          s2.setData(pts.map(x => ({ time: x[0], value: (x[2] / b - 1) * 100 }))); overlays.push(s2); chart.applyOptions({ leftPriceScale: { visible: true, borderColor: C.gr } }); }
      } else chart.applyOptions({ leftPriceScale: { visible: false } });
      if (rsiC) { rsiC.remove(); rsiC = null; } if (macdC) { macdC.remove(); macdC = null; }
      q('#pcRsi').hidden = !st.ind.has('RSI'); q('#pcMacd').hidden = !st.ind.has('MACD');
      if (st.ind.has('RSI')) {
        rsiC = sub('#pcRsi', 90); const s = rsiC.addLineSeries({ color: '#9945FF', lineWidth: 1, priceLineVisible: false }); s.setData(series(rsi(c)));
        [30, 70].forEach(v => s.createPriceLine({ price: v, color: 'rgba(255,255,255,.25)', lineWidth: 1, lineStyle: 2, axisLabelVisible: false }));
      }
      if (st.ind.has('MACD')) {
        macdC = sub('#pcMacd', 100); const e12 = ema(c, 12), e26 = ema(c, 26), m = c.map((_, i) => e12[i] != null && e26[i] != null ? e12[i] - e26[i] : null);
        const mv = m.filter(v => v != null), sg0 = ema(mv, 9); let k = 0; const sg = m.map(v => v == null ? null : sg0[k++]);
        const h = macdC.addHistogramSeries({ priceLineVisible: false }), l1 = macdC.addLineSeries({ color: '#14F195', lineWidth: 1, priceLineVisible: false }), l2 = macdC.addLineSeries({ color: '#FF5C7A', lineWidth: 1, priceLineVisible: false });
        h.setData(m.map((v, i) => v != null && sg[i] != null ? { time: data[i][0], value: v - sg[i], color: v - sg[i] >= 0 ? 'rgba(20,241,149,.5)' : 'rgba(255,92,122,.5)' } : null).filter(Boolean));
        l1.setData(series(m)); l2.setData(series(sg));
      }
      const n = Math.min(st.tf === 'D' ? st.rng : st.tf === 'W' ? Math.ceil(st.rng / 5) : Math.ceil(st.rng / 21), data.length);
      chart.timeScale().setVisibleLogicalRange({ from: data.length - n - 1, to: data.length + 3 });
      draw(); showBt();
    }

    function runBt(kind) {
      const D = rows, c = D.map(r => r[4]), n = c.length, hi = D.map(r => r[2]), lo = D.map(r => r[3]);
      const pos = new Array(n).fill(0); let cur = 0;
      const a = kind === 'sma' ? [sma(c, 50), sma(c, 200)] : kind === 'ema' ? [ema(c, 20), ema(c, 50)] : null;
      let m = null, sg = null, R = null, B = null;
      if (kind === 'macd') { const e12 = ema(c, 12), e26 = ema(c, 26); m = c.map((_, i) => e12[i] != null && e26[i] != null ? e12[i] - e26[i] : null); const mv = m.filter(v => v != null), s0 = ema(mv, 9); let k = 0; sg = m.map(v => v == null ? null : s0[k++]); }
      if (kind === 'rsi') R = rsi(c); if (kind === 'bb') B = bands(c);
      for (let i = 1; i < n; i++) {
        if (a) { if (a[0][i] != null && a[1][i] != null) cur = a[0][i] > a[1][i] ? 1 : 0; }
        else if (kind === 'macd') { if (m[i] != null && sg[i] != null) cur = m[i] > sg[i] ? 1 : 0; }
        else if (kind === 'rsi') { if (R[i] != null) { if (R[i] < 30) cur = 1; else if (R[i] > 70) cur = 0; } }
        else if (kind === 'bb') { if (B[i]) { if (c[i] < B[i][0]) cur = 1; else if (c[i] > B[i][1]) cur = 0; } }
        else if (kind === 'brk') { if (i >= 55) { if (c[i] > Math.max(...hi.slice(i - 55, i))) cur = 1; else if (c[i] < Math.min(...lo.slice(i - 20, i))) cur = 0; } }
        pos[i] = cur;
      }
      const fee = 0.001; let eq = 1, peak = 1, mdd = 0, trades = [], ent = null; const curve = [1];
      for (let i = 1; i < n; i++) {
        const held = pos[i - 1], r = c[i] / c[i - 1] - 1;
        if (held) eq *= 1 + r;
        if (pos[i] !== pos[i - 1]) { eq *= 1 - fee; if (pos[i]) ent = { i, p: c[i] }; else if (ent) { trades.push({ a: ent.i, b: i, r: c[i] / ent.p - 1 - 2 * fee }); ent = null; } }
        peak = Math.max(peak, eq); mdd = Math.min(mdd, eq / peak - 1); curve.push(eq);
      }
      if (ent) trades.push({ a: ent.i, b: n - 1, r: c[n - 1] / ent.p - 1 - 2 * fee, open: true });
      const wins = trades.filter(t => t.r > 0).length;
      return { pos, trades, ret: eq - 1, bh: c[n - 1] / c[0] - 1, mdd, win: trades.length ? wins / trades.length : null, days: n };
    }
    let btMarks = null;
    function showBt() {
      const el = q('#pcBtRes');
      if (!st.bt) { el.innerHTML = ''; cs.setMarkers([]); return; }
      const r = runBt(st.bt), f = v => v == null ? 'ناموجود' : (v * 100).toFixed(1) + '٪';
      el.innerHTML = `<div class="mut">بازده استراتژی <b>${f(r.ret)}</b> · نگه‌داری <b>${f(r.bh)}</b> · افت‌ماکزیمم <b>${f(r.mdd)}</b> · معاملات <b>${r.trades.length}</b> · برد <b>${f(r.win)}</b> (روزانه، فقط خرید، کارمزد ۰٫۱٪، بدون تضمین آینده)</div>`;
      const mk2 = []; r.trades.forEach(t => { mk2.push({ time: rows[t.a][0], position: 'belowBar', color: '#14F195', shape: 'arrowUp', text: 'B' }); if (!t.open) mk2.push({ time: rows[t.b][0], position: 'aboveBar', color: '#FF5C7A', shape: 'arrowDown', text: 'S' }); });
      const tset = new Set(data.map(d => d[0])); cs.setMarkers(mk2.filter(m => tset.has(m.time)).sort((x, y) => x.time - y.time));
    }
    function draw() {
      drawObjs.forEach(o => { try { o.s ? chart.removeSeries(o.s) : cs.removePriceLine(o.l); } catch (e) {} }); drawObjs = [];
      const pl = (price, color, title, ls) => drawObjs.push({ l: cs.createPriceLine({ price, color, lineWidth: 1, lineStyle: ls == null ? 2 : ls, axisLabelVisible: true, title: title || '' }) });
      st.draws.forEach(d => {
        if (d.k === 'h') pl(d.p[0][1], '#F5C24B', '');
        else if (d.k === 't') { const s = chart.addLineSeries({ color: '#4BC0FF', lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }); const [a, b] = d.p.slice().sort((x, y) => x[0] - y[0]); if (a[0] !== b[0]) s.setData([{ time: a[0], value: a[1] }, { time: b[0], value: b[1] }]); drawObjs.push({ s }); }
        else if (d.k === 'f') { const [a, b] = d.p; FIB.forEach(f => pl(b[1] + (a[1] - b[1]) * f, 'rgba(153,69,255,.8)', (f * 100).toFixed(1) + '%', 1)); }
      });
    }
    chart.timeScale().subscribeVisibleLogicalRangeChange(r => { if (!r) return; [rsiC, macdC].forEach(sc => { if (sc) { try { sc.timeScale().setVisibleLogicalRange(r); } catch (e) {} } }); });
    chart.subscribeClick(p => {
      if (!st.tool || !p.point || !p.time) return;
      const pr = cs.coordinateToPrice(p.point.y); if (pr == null) return;
      const pt = [p.time, +pr.toPrecision(7)];
      if (st.tool === 'h') { st.draws.push({ k: 'h', p: [pt] }); st.tool = null; persist(); draw(); }
      else if (!st.pend) st.pend = pt;
      else { st.draws.push({ k: st.tool, p: [st.pend, pt] }); st.pend = null; st.tool = null; persist(); draw(); }
      ui();
    });
    host.addEventListener('click', e => {
      const b = e.target.closest('.pc-b'); if (!b) return; const k = b.dataset.k, par = b.parentElement.id;
      if (par === 'pcTf') { if (k[0] === 'r') st.rng = +k.slice(1); else st.tf = k; saveSet(); render(); }
      else if (par === 'pcInd') { st.ind.has(k) ? st.ind.delete(k) : st.ind.add(k); saveSet(); render(); }
      else if (par === 'pcCmp') {
        if (k === '-') return;
        if (k === 'no' || k === st.cmp) { st.cmp = null; st.cmpRows = null; render(); }
        else { fetch('ohlc/' + k + '.json').then(x => x.json()).then(r => { st.cmp = k; st.cmpRows = r; render(); ui(); }).catch(() => { q('#pcHint').textContent = 'داده‌ی مقایسه ناموجود'; }); }
      }
      else if (par === 'pcBt') { if (k === '-') return; st.bt = (k === 'no' || k === st.bt) ? null : k; showBt(); }
      else if (par === 'pcTool') { if (k === 'x') { st.draws = []; st.tool = null; st.pend = null; persist(); draw(); } else { st.tool = st.tool === k ? null : k; st.pend = null; } }
      ui();
    });
    new ResizeObserver(() => { const w = q('#pcMain').clientWidth; if (w) { chart.applyOptions({ width: w }); if (rsiC) rsiC.applyOptions({ width: w }); if (macdC) macdC.applyOptions({ width: w }); } }).observe(q('#pcMain'));
    ui(); render();
    return { destroy() { chart.remove(); if (rsiC) rsiC.remove(); if (macdC) macdC.remove(); } };
  }
  window.ProChart = { mount };
})();
