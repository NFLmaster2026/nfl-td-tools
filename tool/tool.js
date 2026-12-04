(() => {
  const OLD = document.getElementById('nfltd-root');
  if (OLD) { OLD.remove(); document.getElementById('nfltd-style')?.remove(); return; }
  const MOBILE = __MOBILE__;
  const DATA_URL = 'https://raw.githubusercontent.com/NFLmaster2026/nfl-td-tools/main/data/nfl/week.json';
  const ODDS_KEY = '__ODDS_KEY__', OBASE = 'https://api.odds-api.io/v3/';
  const LS = 'nfltd_v1';
  const load = () => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; } };
  const ST = Object.assign({mk: 'Receiving Yards', stars: {}, done: {}, minEdge: 0, pos: 'ALL', game: 'ALL', minOdds: 1, hideDone: false, tab: 'value', q: '', incMissed: false}, load());
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(ST)); } catch (e) {} };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const nn = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[.'\-]/g, ' ').replace(/\b(jr|sr|ii|iii|iv|v)\b/g, '').replace(/\s+/g, '');
  const loose = s => { const w = String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[.'\-]/g, ' ').replace(/\b(jr|sr|ii|iii|iv|v)\b/g, '').trim().split(/\s+/); return w.length > 1 ? w[0][0] + w[w.length - 1] : w.join(''); };
  const FR = [[1,5],[2,9],[1,4],[2,7],[3,10],[1,3],[4,11],[2,5],[4,9],[1,2],[8,15],[4,7],[8,13],[4,6],[8,11],[4,5],[5,6],[10,11],[1,1],[11,10],[6,5],[5,4],[11,8],[6,4],[13,8],[7,4],[15,8],[2,1],[9,4],[5,2],[11,4],[3,1],[10,3],[7,2],[4,1],[9,2],[5,1],[11,2],[6,1],[13,2],[7,1],[15,2],[8,1],[17,2],[9,1],[10,1],[11,1],[12,1],[14,1],[16,1],[18,1],[20,1],[22,1],[25,1],[28,1],[33,1],[40,1],[50,1],[66,1],[80,1],[100,1],[125,1],[150,1],[200,1]];
  const frac = d => { if (!d || d <= 1) return ''; const x = d - 1; let b = FR[0]; for (const f of FR) if (Math.abs(f[0] / f[1] - x) < Math.abs(b[0] / b[1] - x)) b = f; return b[1] === 1 ? b[0] + '/1' : b[0] + '/' + b[1]; };
  const dec = d => d ? (d >= 10 ? d.toFixed(1) : d.toFixed(2)) : '';
  const pr = d => d ? `<b>${dec(d)}</b><i>${frac(d)}</i>` : '<span class=nd>-</span>';
  const ko = s => new Date(s).toLocaleString('en-GB', {weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
  const ago = s => { if (!s) return ''; const m = Math.round((Date.now() - new Date(s)) / 60000); return m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };

  // ---------- styles ----------
  const css = `
#nfltd-root{position:fixed;inset:0;z-index:2147483646;background:#0b0d10;color:#e8eaed;font:13px/1.35 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;overflow:auto;-webkit-text-size-adjust:100%}
#nfltd-root *{box-sizing:border-box}
#nfltd-root .top{position:${MOBILE ? 'static' : 'sticky'};top:0;z-index:3;background:#12161b;border-bottom:1px solid #263039;padding:10px 14px}
#nfltd-root h1{font-size:17px;margin:0 8px 0 0;display:inline-block;color:#fff}
#nfltd-root .meta{color:#8b97a3;font-size:12px;display:inline-block}
#nfltd-root .btn{background:#1d252d;color:#e8eaed;border:1px solid #33404c;border-radius:7px;padding:6px 10px;font-size:13px;cursor:pointer}
#nfltd-root .btn:hover{background:#26313b}
#nfltd-root .btn.x{float:right;background:#3a1f22;border-color:#5b2c31}
#nfltd-root .tabs{display:${MOBILE ? 'grid' : 'flex'};grid-template-columns:repeat(4,1fr);gap:6px;margin-top:10px}
#nfltd-root .tab{background:#161c22;border:1px solid #2a343e;border-radius:7px;padding:7px 12px;cursor:pointer;color:#c5ccd3;text-align:center}
#nfltd-root .tab.on{background:#1f6feb;border-color:#1f6feb;color:#fff;font-weight:600}
#nfltd-root .flt{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px}
#nfltd-root .flt select,#nfltd-root .flt input{background:#0f1317;color:#e8eaed;border:1px solid #33404c;border-radius:6px;padding:6px 8px;font-size:13px}
#nfltd-root .flt label{color:#9aa6b2;font-size:12px}
#nfltd-root .wrap{padding:12px 14px 60px}
#nfltd-root table{border-collapse:collapse;width:100%}
#nfltd-root th{position:sticky;top:${MOBILE ? '0' : '0'};background:#12161b;color:#8b97a3;font-weight:600;font-size:11px;text-transform:uppercase;letter-spacing:.03em;text-align:left;padding:7px 6px;border-bottom:1px solid #263039}
#nfltd-root td{padding:7px 6px;border-bottom:1px solid #1a2128;vertical-align:middle}
#nfltd-root tr.row{cursor:pointer}
#nfltd-root tr.row:hover td{background:#121a22}
#nfltd-root tr.done td{opacity:.45}
#nfltd-root tr.hot td{background:#2a2410}
#nfltd-root .pn{font-weight:600;color:#fff}
#nfltd-root .sub{color:#8b97a3;font-size:11.5px}
#nfltd-root b{font-weight:700}
#nfltd-root td i,#nfltd-root .card i{font-style:normal;color:#8b97a3;font-size:11px;margin-left:4px}
#nfltd-root .nd{color:#55606b}
#nfltd-root .vb{display:inline-block;border-radius:5px;padding:2px 7px;font-weight:700;font-size:12px;white-space:nowrap}
#nfltd-root .v3{background:#0f5132;color:#7ee2a8;border:1px solid #198754}
#nfltd-root .v2{background:#14361f;color:#9fd8b0;border:1px solid #2a6b3f}
#nfltd-root .v1{background:#1b2229;color:#c5ccd3;border:1px solid #2f3a44}
#nfltd-root .v0{background:transparent;color:#d9777f;border:1px solid #4a2a2e}
#nfltd-root .tag{display:inline-block;font-size:10.5px;font-weight:700;border-radius:4px;padding:1px 5px;margin-left:5px;vertical-align:1px}
#nfltd-root .su{background:#5c3d00;color:#ffd27a;border:1px solid #9a6a00}
#nfltd-root .ru{background:#1d2a3a;color:#9cc3ff;border:1px solid #2d4b70}
#nfltd-root .ij{background:#3a1f22;color:#ff9aa2;border:1px solid #5b2c31}
#nfltd-root .lg{background:#3d2e00;color:#ffd27a;border:1px solid #806000}
#nfltd-root .so{background:#ffcc33;color:#1a1300;border:1px solid #ffcc33;font-size:11.5px}
#nfltd-root .wt{background:#10304a;color:#8fd0ff;border:1px solid #2b6da0}
#nfltd-root .ok{background:#0f3a22;color:#7ee2a8;border:1px solid #198754}
#nfltd-root tr.sorow td{background:#2e2608}
#nfltd-root .card.socard{border-color:#ffcc33;background:#221c06}
#nfltd-root .star,#nfltd-root .tick{font-size:18px;cursor:pointer;user-select:none;color:#55606b;background:none;border:0;padding:0 2px}
#nfltd-root .star.on{color:#ffcc33}
#nfltd-root .tick.on{color:#3fb950}
#nfltd-root .mv{font-size:11.5px}
#nfltd-root .up{color:#7ee2a8}
#nfltd-root .dn{color:#ff9aa2}
#nfltd-root .gl{font-family:ui-monospace,Menlo,monospace;font-size:11px;color:#b8c2cc;white-space:nowrap}
#nfltd-root .det td{background:#0f1419;padding:10px 12px}
#nfltd-root .box{background:#141b22;border:1px solid #263039;border-radius:8px;padding:10px 12px;margin:6px 0;overflow-x:auto}
#nfltd-root .box h3{margin:0 0 6px;font-size:13px;color:#ffd27a}
#nfltd-root .mini th,#nfltd-root .mini td{position:static;padding:3px 7px;font-size:12px;border-bottom:1px solid #1d252d;text-align:right}
#nfltd-root .mini td:not(:first-child){white-space:nowrap}
#nfltd-root .mini th:first-child,#nfltd-root .mini td:first-child{text-align:left}
#nfltd-root .note{color:#9aa6b2;font-size:12px;margin:8px 0}
#nfltd-root .sum{display:flex;gap:10px;flex-wrap:wrap;margin:8px 0 12px}
#nfltd-root .sum div{background:#141b22;border:1px solid #263039;border-radius:8px;padding:8px 12px;min-width:90px}
#nfltd-root .sum b{display:block;font-size:17px}
#nfltd-root .won{color:#3fb950;font-weight:700}
#nfltd-root .lost{color:#ff7b85;font-weight:700}
#nfltd-root .void{color:#8b97a3;font-weight:700}
#nfltd-root .card{background:#11171d;border:1px solid #222c35;border-radius:10px;padding:10px 12px;margin:0 0 9px}
#nfltd-root .card.hot{border-color:#9a6a00;background:#1d1a0d}
#nfltd-root .card.done{opacity:.5}
#nfltd-root .crow{display:flex;justify-content:space-between;align-items:center;gap:8px}
#nfltd-root .pbx{display:flex;gap:8px;margin:8px 0 4px}
#nfltd-root .pbx div{flex:1;background:#0c1116;border:1px solid #222c35;border-radius:7px;padding:6px 8px;text-align:center}
#nfltd-root .pbx span{display:block;font-size:10.5px;color:#8b97a3;text-transform:uppercase}
#nfltd-root .gh{margin:14px 0 6px;font-weight:700;color:#cfd6dd;font-size:13px}
#nfltd-root .help li{margin:6px 0}
#nfltd-root .gpick{margin-top:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
#nfltd-root .gpick select{background:#0f1317;color:#fff;border:1px solid #4b78a8;border-radius:7px;padding:8px 10px;font-size:14px;font-weight:600;max-width:100%}
#nfltd-root .warnbox{background:#2a1d0a;border:1px solid #8a5a00;border-radius:8px;padding:10px 12px;margin:10px 0;color:#ffd9a0;font-size:12.5px}
#nfltd-root .warnbox b{color:#ffcc66}
#nfltd-root .chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
#nfltd-root .chip{background:#161c22;border:1px solid #2a343e;border-radius:16px;padding:5px 11px;cursor:pointer;color:#c5ccd3;font-size:12.5px}
#nfltd-root .chip.on{background:#2b3a4a;border-color:#4b78a8;color:#fff;font-weight:600}
#nfltd-root .chip span{color:#8b97a3;margin-left:4px}
#nfltd-root .hit{font-family:ui-monospace,Menlo,monospace;font-size:11.5px;margin-right:6px;white-space:nowrap}
#nfltd-root .hit.y{color:#3fb950}
#nfltd-root .hit.n{color:#d9777f}
#nfltd-root .side{font-size:10.5px;font-weight:700;color:#8b97a3;text-transform:uppercase;margin-right:4px}
#nfltd-root .pstar{font-size:12px;cursor:pointer;border:1px solid #33404c;background:#161c22;color:#c5ccd3;border-radius:6px;padding:3px 7px;margin:2px 2px 0 0}
#nfltd-root .pstar.on{background:#4d3b00;border-color:#ffcc33;color:#ffcc33}
`;
  const st = document.createElement('style'); st.id = 'nfltd-style'; st.textContent = css; document.head.appendChild(st);
  const root = document.createElement('div'); root.id = 'nfltd-root'; document.body.appendChild(root);
  root.innerHTML = '<div class=wrap>Loading NFL data...</div>';

  let D = null, LINK = {}, CLOSE = null, ODDS = {}, OAT = null, OERR = null, OPEN = null;
  const P = {}, PP = {};  // per player-game, and per player-game-market

  // ---------- data ----------
  async function loadData() {
    const r = await fetch(DATA_URL + '?t=' + Math.floor(Date.now() / 300000), {cache: 'no-store'});
    if (!r.ok) throw new Error('NFL data ' + r.status);
    D = await r.json();
  }
  async function loadClose() {
    if (CLOSE) return;
    try { const r = await fetch(DATA_URL.replace('week.json', 'closing.json') + '?t=' + Math.floor(Date.now() / 300000), {cache: 'no-store'}); CLOSE = r.ok ? await r.json() : {ev: {}}; } catch (e) { CLOSE = {ev: {}}; }
    render();
  }
  const closeOf = b => { if (!CLOSE || !b.ev || !b.cl) return null; const c = (CLOSE.ev[b.ev] || {})[b.cl]; if (!c) return null; return b.side === 'under' ? c[1] : c[0]; };
  const oget = async path => { const r = await fetch(OBASE + path + (path.includes('?') ? '&' : '?') + 'apiKey=' + ODDS_KEY, {cache: 'no-store'}); if (!r.ok) throw new Error('odds ' + r.status); return r.json(); };
  async function loadOdds() {
    try {
      // fill in any game the data file couldn't link to a bet365 event
      const miss = D.games.filter(g => !g.ev);
      if (miss.length) {
        const evs = await oget('events?sport=american-football&league=usa-nfl&status=pending');
        for (const g of miss) { const e = evs.find(e => e.home === g.homeName && e.away === g.awayName && Math.abs(new Date(e.date) - new Date(g.ko)) < 3 * 864e5); if (e) g.ev = e.id; }
      }
      const ids = D.games.map(g => g.ev).filter(Boolean);
      const out = {};
      for (let i = 0; i < ids.length; i += 10) {
        const res = await oget('odds/multi?eventIds=' + ids.slice(i, i + 10).join(',') + '&bookmakers=Bet365');
        for (const ev of (Array.isArray(res) ? res : [res])) {
          const m = {};
          for (const mk of ((ev.bookmakers || {}).Bet365 || [])) {
            if (mk.name !== 'Player Props') continue;
            for (const o of mk.odds || []) {
              const mm = String(o.label || '').match(/^(.*) \(([^()]*)\)$/); if (!mm) continue;
              const r = (m[mm[1]] = m[mm[1]] || {});
              if (mm[2] === 'Anytime TD') r.a = +o.over; else if (mm[2] === 'First TD Scorer') r.f = +o.over;
              else r[mm[2]] = {line: +o.hdp, over: +o.over || null, under: +o.under || null};
            }
          }
          out[ev.id] = m; if (ev.urls && ev.urls.Bet365) LINK[ev.id] = ev.urls.Bet365;
        }
      }
      ODDS = out; OAT = new Date(); OERR = null;
    } catch (e) { OERR = e.message; }
    compute(); computeKickers(); render();
  }

  function compute() {
    for (const p of D.players) {
      const g = D.games.find(x => x.id === p.g); const m = (g && ODDS[g.ev]) || {};
      let nm = p.bk && m[p.bk] ? p.bk : null;
      if (!nm) nm = Object.keys(m).find(k => nn(k) === nn(p.n)) || null;
      if (!nm) { const c = Object.keys(m).filter(k => loose(k) === loose(p.n)); if (c.length === 1) nm = c[0]; }
      const o = nm ? m[nm] : {};
      const a = o.a || null, f = o.f || null;
      const key = p.g + '|' + p.id;
      const pp = p.pb ? p.pb.p : p.p;
      const edge = a ? pp * a - 1 : null;
      const step = p.step && p.step.kind === 'injury' ? 'injury' : p.step ? 'role' : null;
      const fresh = step === 'injury' && p.step.games_after <= 1;
      const proj = !!p.pb;
      const wedge = a && p.pw ? p.pw.p * a - 1 : null;
      const mates = (p.step && p.step.mates) || [];
      const stillOut = step === 'injury' && mates.length && mates.every(m => /Out|Injured reserve|Doubtful/.test(m.this_week));
      const mayReturn = step === 'injury' && mates.some(m => /Questionable|Playing|practice/i.test(m.this_week));
      const hot = edge != null && edge > 0 && (proj || step === 'injury') && !p.ml && p.inj !== 'Out' && !p.sb;
      const drift = a && p.oa ? a / p.oa[0] : null;
      P[key] = {nm, drift, p, pp, proj, wedge, stillOut, mayReturn, standout: proj && edge != null && edge >= .1 && !p.sb && !p.rd && !p.ml && !(a && p.oa && a / p.oa[0] >= 1.4), g, a, f, edge, key, step, hot, fresh, open: p.oa ? p.oa[0] : null, openAt: p.oa ? p.oa[1] : null};
      for (const mk of Object.keys(D.markets)) {
        const b = o[mk]; if (!b || !b.line && b.line !== 0) continue;
        const mean = p.m ? p.m[mk] : null;
        const po = mean ? pOver(mk, mean, b.line) : null;
        const eo = po != null && b.over ? po * b.over - 1 : null, eu = po != null && b.under ? (1 - po) * b.under - 1 : null;
        const side = eo == null ? null : (eu == null || eo >= eu) ? 'over' : 'under';
        const op = p.op && p.op[mk];
        PP[key + '|' + mk] = {p, g, mk, key: key + '|' + mk, line: b.line, over: b.over, under: b.under, mean, po, eo, eu, side, best: side === 'over' ? eo : side === 'under' ? eu : null, step, fresh, op, mv: op ? b.line - op[0] : 0, vals: (p.log || []).map(l => propVal(mk, l))};
        { const v = PP[key + '|' + mk].vals.filter(Boolean).slice(-6).map(a => a[1]), v3 = v.slice(-3);
          const a6 = v.length >= 4 ? v.reduce((s, z) => s + z, 0) / v.length : null;
          PP[key + '|' + mk].ulean = a6 != null && a6 > 0 && b.line >= 1.1 * a6 && !QBM.has(mk) && !!b.under; PP[key + '|' + mk].nm = nm; PP[key + '|' + mk].a6 = v.length ? v.reduce((s, z) => s + z, 0) / v.length : null; PP[key + '|' + mk].a3 = v3.length ? v3.reduce((s, z) => s + z, 0) / v3.length : null; }
      }
    }
  }
  function computeKickers() {
    for (const k of D.kickers || []) {
      const g = D.games.find(x => x.id === k.g); const m = (g && ODDS[g.ev]) || {};
      let nm = Object.keys(m).find(n => nn(n) === nn(k.n) && m[n]['Kicking Points']) || null;
      if (!nm) { const c = Object.keys(m).filter(n => loose(n) === loose(k.n) && m[n]['Kicking Points']); if (c.length === 1) nm = c[0]; }
      if (!nm) continue;
      const b = m[nm]['Kicking Points'], key = k.g + '|' + k.id + '|Kicking Points';
      const v = k.vals.slice(-6).map(a => a[1]), v3 = v.slice(-3);
      const p = {id: k.id, n: k.n, t: k.t, o: k.o, g: k.g, pos: 'K', log: []};
      const op = null;
      PP[key] = {p, g, mk: 'Kicking Points', key, line: b.line, over: b.over, under: b.under, mean: null, step: null, fresh: false, op, mv: 0, vals: k.vals, nm, ulean: false,
        a6: v.length ? v.reduce((s, z) => s + z, 0) / v.length : null, a3: v3.length ? v3.reduce((s, z) => s + z, 0) / v3.length : null};
    }
  }
  const QBM = new Set(['Passing Yards', 'Completions', 'Passing Attempts', 'TD Passes', 'Interceptions', 'Passing + Rushing Yards', 'Longest Pass Completion', 'Kicking Points']);
  const LI = {'Receptions': [11], 'Receiving Yards': [12], 'Rushing Yards': [13], 'Rush Attempts': [3], 'Rushing + Receiving Yards': [13, 12], 'Passing Yards': [14], 'Completions': [15], 'Passing Attempts': [16], 'TD Passes': [17], 'Interceptions': [18], 'Longest Reception': [19], 'Longest Rush': [20], 'Passing + Rushing Yards': [14, 13], 'Longest Pass Completion': [23]};
  const RI = {'Receptions': [1], 'Receiving Yards': [2], 'Rushing Yards': [3], 'Rush Attempts': [4], 'Rushing + Receiving Yards': [3, 2], 'Passing Yards': [5], 'Completions': [6], 'Passing Attempts': [7], 'TD Passes': [8], 'Interceptions': [9], 'Longest Reception': [10], 'Longest Rush': [11], 'Passing + Rushing Yards': [5, 3], 'Longest Pass Completion': [12]};
  const propVal = (mk, l) => LI[mk] && l.length > Math.max(...LI[mk]) ? [l[0], LI[mk].reduce((s, i) => s + l[i], 0)] : null;
  function pOver(mk, mean, line) {
    const q = D.pq[mk]; if (!q) return null;
    if (q.type === 'pois') { const lam = mean * q.scale; let c = 0, t = Math.exp(-lam); for (let k = 0; k <= Math.floor(line); k++) { c += t; t *= lam / (k + 1); } return Math.min(.99, Math.max(.01, 1 - c)); }
    const b = q.edges.filter(e => mean >= e).length, x = line / mean, arr = q.q[b];
    let n = 0; for (const v of arr) if (v > x) n++;
    return Math.min(.99, Math.max(.01, (n + .5) / 100));
  }

  // ---------- helpers ----------
  const badge = e => e == null ? '<span class=nd>no price</span>' : `<span class="vb ${e >= .3 ? 'v3' : e >= .1 ? 'v2' : e >= 0 ? 'v1' : 'v0'}">${e >= 0 ? '+' : ''}${Math.round(e * 100)}%</span>`;
  const tags = x => {
    const p = x.p; let s = dcTag(p);
    if (p.sb) s += `<span class="tag ij">STARTER BACK: ${esc(p.sb.n)} is fit. Snaps ${p.sb.with}% with him, ${p.sb.without}% without. Fair price too short</span>`;
    if (p.rt) s += `<span class="tag ok">BACK FROM INJURY: missed ${p.rt} game${p.rt > 1 ? 's' : ''}, fair price too long</span>`;
    if (x.standout) s += `<span class="tag so">&#9733; STAND-OUT</span>`;
    if (x.proj) s += `<span class="tag lg">PROJECTED STEP-UP</span>`;
    if (p.pw) s += `<span class="tag wt">WATCH: if ${esc(p.pw.out.join(' & '))} ${p.pw.out.length > 1 ? 'sit' : 'sits'}, fair ${dec(1 / p.pw.p)}${x.wedge != null ? ' (' + (x.wedge >= 0 ? '+' : '') + Math.round(x.wedge * 100) + '%)' : ''}</span>`;
    if (x.drift != null && x.drift >= 1.4) s += '<span class="tag ij">DRIFTED: check team news</span>';
    else if (x.drift != null && x.drift <= 0.75) s += '<span class="tag ok">STEAMED</span>';
    if (x.stillOut) s += '<span class="tag ok">STARTER STILL OUT</span>';
    if (x.mayReturn) s += '<span class="tag ij">STARTER MAY RETURN</span>';
    if (x.step === 'injury') s += x.fresh ? '<span class="tag su">NEW STEP-UP</span>' : '<span class="tag su">STEP-UP</span>';
    else if (x.step === 'role') s += '<span class="tag ru">ROLE UP</span>';
    if (x.hot) s += '<span class="tag lg">LONG PRICE</span>';
    if (p.season && p.season.g < 6) s += '<span class="tag ru">SMALL SAMPLE</span>';
    if (p.rd) s += '<span class="tag ij">ROLE DOWN</span>';
    if (p.tc) s += `<span class="tag ru">NEW TEAM (was ${esc(p.tc)})</span>`;
    if (p.inj) s += `<span class="tag ij">${esc(p.inj)}${p.injw ? ' (' + esc(p.injw) + ')' : ''}</span>`;
    else if (p.ml && !p.rt) s += '<span class="tag ij">Missed last game</span>';
    return s;
  };
  const move = x => { if (!x.open || !x.a) return '<span class=nd>-</span>'; const d = x.a - x.open; const c = Math.abs(d) < .01 ? '' : d < 0 ? 'dn' : 'up'; return `<span class="mv ${c}">${dec(x.open)} &rarr; ${dec(x.a)}</span><div class=sub>${ago(x.openAt)}</div>`; };
  const glast = p => (p.log || []).slice(-4).reverse().map(l => `<div class=gl>wk${String(l[0]).padStart(2)} ${String(l[2]).padStart(3)}% ${String(l[3]).padStart(2)}c ${String(l[4]).padStart(2)}t ${String(l[5]).padStart(2)}rz ${l[7] ? '<b style=color:#3fb950>' + l[7] + 'TD</b>' : ''}</div>`).join('');
  const shareAvg = (p, i) => { const L = (p.log || []).filter(l => l.length > i).slice(-4); return L.length ? Math.round(L.reduce((s, l) => s + l[i], 0) / L.length) : null; };
  const shares = p => { const rz = shareAvg(p, 21), gl = shareAvg(p, 22); return rz == null ? '<span class=nd>no data</span>' : `<div class=sub>Red zone <b style=color:#e8eaed>${rz}%</b></div><div class=sub>Goal line <b style=color:#e8eaed>${gl}%</b></div>`; };
  const teamPts = x => { const g = x.g; if (!g || g.total == null) return ''; const home = x.p.t === g.home; const v = g.total / 2 + (home ? 1 : -1) * g.spread / 2; return ` &middot; team expected ${v.toFixed(1)} pts`; };
  const TOPR = {QB: 1, RB: 2, WR: 3, TE: 1};
  const dcTag = p => {
    const d = p.dc; if (!d) return '';
    const [pos, r, pr] = d, top = TOPR[pos] || 1;
    let t = `<span class="tag" style="background:#1b2229;color:#c5ccd3;border:1px solid #33404c">${pos}${r}</span>`;
    if (pr && r < pr && r <= top) t += `<span class="tag ok">MOVED UP (was ${pos}${pr})</span>`;
    else if (pr && r > pr && pr <= top) t += `<span class="tag ij">MOVED DOWN (was ${pos}${pr})</span>`;
    return t;
  };
  const gameName = g => g ? `${g.away} @ ${g.home}` : '';
  const filt = (arr) => arr.filter(x => {
    if (ST.game !== 'ALL' && x.p.g !== ST.game) return false;
    if (ST.pos !== 'ALL' && x.p.pos !== ST.pos) return false;
    if (ST.hideDone && ST.done[x.key]) return false;
    if (ST.q && !nn(x.p.n).includes(nn(ST.q))) return false;
    if (ST.minOdds > 1 && (!x.a || x.a < ST.minOdds)) return false;
    return true;
  });

  function detail(x) {
    const p = x.p, s = p.step;
    let h = '';
    if (x.proj) h += `<div class=box><h3>Projected step-up</h3><div class=note><b>${p.pb.out.map(esc).join(', ')}</b> ${p.pb.out.length > 1 ? 'are' : 'is'} ruled out (or doubtful) this week after playing last week. Half of ${p.pb.out.length > 1 ? 'their' : 'his'} chances are shared among the other ${esc(p.pos)}s on the team by their snaps, which lifts this player's fair price from ${dec(1 / p.p)} to <b>${dec(1 / x.pp)}</b>. Tested on this season's absences, this was clearly more accurate than ignoring the injury. Check the final team news before kick-off.</div></div>`;
    if (p.rd) h += `<div class=box><h3 style=color:#ff9aa2>Role going down</h3><table class=mini><tr><th></th><th>Previous 4 games</th><th>Last 2 games</th></tr><tr><td>Snaps %</td><td>${p.rd.snp[0]}</td><td><b>${p.rd.snp[1]}</b></td></tr><tr><td>Carries + targets</td><td>${p.rd.touch[0]}</td><td><b>${p.rd.touch[1]}</b></td></tr><tr><td>Red zone touches</td><td>${p.rd.rz[0]}</td><td><b>${p.rd.rz[1]}</b></td></tr></table><div class=note>His chances are falling, so his past touchdowns may overstate him.</div></div>`;
    if (s) {
      const lab = ['Snaps %', 'Carries', 'Targets', 'Red zone touches'];
      const inj = s.kind === 'injury' && s.since;
      h += `<div class=box><h3>${inj ? 'Injury step-up since week ' + s.since + ' (' + s.games_after + (s.games_after === 1 ? ' game' : ' games') + ')' : 'Bigger role in week ' + s.last_week}</h3>`;
      if (s.mates && s.mates.length) h += '<div class=note>' + s.mates.map(m => `<b>${esc(m.name)}</b>: ${m.missed_last ? 'missed last game' : 'played last game'}. Status: ${esc(m.this_week)}`).join('<br>') + '</div>';
      h += `<table class=mini><tr><th></th><th>Before (avg of ${s.games_before})</th><th>${inj ? 'Since week ' + s.since + ' (avg)' : 'Last game'}</th></tr>` + lab.map((l, i) => `<tr><td>${l}</td><td>${s.before[i]}</td><td><b>${s.after[i]}</b></td></tr>`).join('') + `<tr><td>Share of team carries and targets %</td><td>${s.opp_before}</td><td><b>${s.opp_after}</b></td></tr></table>`;
      if (s.mates && s.mates.some(m => /Questionable|Playing|Inactive last game/.test(m.this_week))) h += '<div class=note>Careful: the injured player may be back this week, which would shrink this role again. Check the injury report before betting.</div>';
      h += '</div>';
    }
    const da = D.da && D.da[p.o];
    if (da && D.dl) h += `<div class=box><h3 style=color:#cfd6dd>${esc(p.o)}'s defence, last ${da.g} games</h3><div class=note>Touchdowns allowed: RBs <b>${da.RB}</b>, WRs <b>${da.WR}</b>, TEs <b>${da.TE}</b>, QBs (running) <b>${da.QB}</b>. League average over 5 games: RBs ${D.dl.RB}, WRs ${D.dl.WR}, TEs ${D.dl.TE}, QBs ${D.dl.QB}. <i style="color:#9aa6b2;font-size:12px;margin:0">Context only: tested, this doesn't improve the fair price once the game's expected points are in, and 5 games is a small sample.</i></div>${p.dc ? `<div class=note>Depth chart (ESPN, ${esc(p.dc[3])}): <b>${esc(p.dc[0])}${p.dc[1]}</b>${p.dc[2] ? ', a week earlier ' + esc(p.dc[0]) + p.dc[2] : ''}. ESPN can be slow to update depth charts for injuries, so trust the injury report and snaps first.</div>` : ''}</div>`;
    h += '<div class=box><h3 style=color:#cfd6dd>Last games</h3><table class=mini><tr><th>Week</th><th>v</th><th>Snaps %</th><th>Carries</th><th>Targets</th><th>Red zone</th><th>Inside 5/10</th><th>Red zone share</th><th>Goal line share</th><th>TDs</th></tr>' +
      (p.log || []).slice().reverse().map(l => `<tr><td>${l[0]}</td><td>${esc(l[1])}</td><td>${l[2]}</td><td>${l[3]}</td><td>${l[4]}</td><td>${l[5]}</td><td>${l[6]}</td><td>${l[21] ?? '-'}%</td><td>${l[22] ?? '-'}%</td><td>${l[7] ? '<b style=color:#3fb950>' + l[7] + '</b>' : 0}</td></tr>`).join('') + '</table>' +
      `<div class=note>Season: ${p.season.td} TDs in ${p.season.g} games. Fair price uses ${esc(D.model.note)}</div></div>`;
    return h;
  }

  // ---------- rows ----------
  function rowHTML(x, open) {
    const p = x.p, star = !!ST.stars[x.key], done = !!ST.done[x.key];
    if (MOBILE) {
      return `<div class="card ${x.standout ? 'socard' : x.hot ? 'hot' : ''} ${done ? 'done' : ''}" data-k="${esc(x.key)}">
<div class=crow><div class=sub>${esc(gameName(x.g))} &middot; ${x.g ? ko(x.g.ko) : ''}</div><div><button class="star ${star ? 'on' : ''}" data-star="${esc(x.key)}">&#9733;</button><button class="tick ${done ? 'on' : ''}" data-done="${esc(x.key)}">&#10003;</button></div></div>
<div class=pn data-open="${esc(x.key)}">${esc(p.n)} <span class=sub>${p.pos} ${p.t}</span>${tags(x)}</div>
<div class=pbx><div><span>Fair</span>${pr(1 / x.pp)}</div><div><span>bet365</span>${pr(x.a)}</div><div><span>Value</span>${badge(x.edge)}</div></div>
<div class=crow><div class=sub>Opened: ${move(x)}</div><div class=sub>1st TD ${x.f ? dec(x.f) : '-'}</div></div>
<div class=sub style=margin-top:4px>Share of team chances, last 4: red zone ${shareAvg(p, 21) ?? '-'}%, goal line ${shareAvg(p, 22) ?? '-'}%${teamPts(x)}</div>
${open ? '<div style=margin-top:8px>' + detail(x) + '</div>' : `<div style=margin-top:6px data-open="${esc(x.key)}">${glast(p)}</div>`}
</div>`;
    }
    return `<tr class="row ${x.standout ? 'sorow' : x.hot ? 'hot' : ''} ${done ? 'done' : ''}" data-open="${esc(x.key)}">
<td><button class="star ${star ? 'on' : ''}" data-star="${esc(x.key)}">&#9733;</button></td>
<td><button class="tick ${done ? 'on' : ''}" data-done="${esc(x.key)}">&#10003;</button></td>
<td><span class=pn>${esc(p.n)}</span> <span class=sub>${p.pos}</span>${tags(x)}<div class=sub>${esc(p.t)} v ${esc(p.o)} &middot; ${x.g ? ko(x.g.ko) : ''}${teamPts(x)}</div></td>
<td>${pr(1 / x.pp)}<div class=sub>${Math.round(x.pp * 100)}%${x.proj ? ' (was ' + dec(1 / p.p) + ')' : ''}</div></td><td>${pr(x.a)}</td><td>${badge(x.edge)}</td><td>${move(x)}</td><td>${shares(p)}</td><td>${x.f ? pr(x.f) : '<span class=nd>-</span>'}</td>
<td>${glast(p)}</td><td>${p.season.td}<span class=sub> in ${p.season.g}</span></td></tr>` + (open ? `<tr class=det><td colspan=11>${detail(x)}</td></tr>` : '');
  }
  const HEAD = '<tr><th></th><th></th><th>Player</th><th>Fair</th><th>bet365</th><th>Value</th><th>Opened &rarr; now</th><th>Share of team chances (last 4)</th><th>1st TD (bet365)</th><th>Last 4 games, newest first (snaps, carries, targets, red zone)</th><th>Season TDs</th></tr>';
  const listHTML = arr => MOBILE ? arr.map(x => rowHTML(x, OPEN === x.key)).join('') : `<table>${HEAD}${arr.map(x => rowHTML(x, OPEN === x.key)).join('')}</table>`;

  // ---------- views ----------
  function filters(extra, props) {
    const gopt = D.games.map(g => `<option value="${esc(g.id)}" ${ST.game === g.id ? 'selected' : ''}>${esc(gameName(g))} ${ko(g.ko)}</option>`).join('');
    return `<div class=flt ${MOBILE && !ST.fopen ? 'style=display:none' : ''}>
<select data-f=pos>${['ALL', 'RB', 'WR', 'TE', 'QB'].map(v => `<option ${ST.pos === v ? 'selected' : ''} value=${v}>${v === 'ALL' ? 'All positions' : v}</option>`).join('')}</select>
${extra ? `<label>Min value</label><select data-f=minEdge>${[[-9, 'Any'], [0, '0%'], [.1, '10%'], [.2, '20%'], [.3, '30%'], [.5, '50%']].map(([v, l]) => `<option value=${v} ${+ST.minEdge === v ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}
${props ? '' : '<label>Min odds</label>'}<select data-f=minOdds ${props ? 'style=display:none' : ''}>${[[1, 'Any'], [3, '2/1+'], [5, '4/1+'], [8, '7/1+'], [11, '10/1+']].map(([v, l]) => `<option value=${v} ${+ST.minOdds === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
<input data-f=q placeholder="Search player" value="${esc(ST.q)}" size=14>
<label><input type=checkbox data-f=hideDone ${ST.hideDone ? 'checked' : ''}> Hide done</label>
${extra && !props ? `<label><input type=checkbox data-f=incMissed ${ST.incMissed ? 'checked' : ''}> Include players who missed last game</label>` : ''}</div>`;
  }

  function viewValue() {
    let arr = filt(Object.values(P)).filter(x => x.edge != null && x.edge >= +ST.minEdge && (ST.incMissed || !x.p.ml || x.p.rt));
    arr.sort((a, b) => b.edge - a.edge);
    const priced = Object.values(P).filter(x => x.a).length;
    const so = Object.values(P).filter(x => x.standout).sort((a, b) => b.edge - a.edge);
    const ready = Object.values(P).filter(x => !x.proj && x.wedge != null && x.wedge >= .1).sort((a, b) => b.wedge - a.wedge);
    const top = `<div class=gh>&#9733; Stand-out bets (${so.length})</div>` + (so.length ? listHTML(so) : '<div class=note>None right now. A stand-out appears when a starter who played last week is ruled out or doubtful, and his backup\'s adjusted fair price beats bet365 by 10% or more. Injury reports come out Wednesday to Friday.</div>') +
      (ready.length ? `<div class=gh>Ready if the starter is ruled out (${ready.length})</div><div class=note>The starter is questionable or missing practice. If he's ruled out, these become stand-outs at today's bet365 price.</div>` + listHTML(ready) : '') + '<div class=gh>All players</div>';
    return top + filters(true) + `<div class=note>Every player bet365 prices, best value first. Value = how much bigger bet365's price is than the fair price. ${priced} players priced. Click a player for his numbers.</div>` + listHTML(arr) +
      (arr.length ? '' : '<div class=note>Nothing matches these filters.</div>');
  }
  const hits = x => { const v = x.vals.filter(Boolean).slice(-6).reverse(); if (!v.length) return '<span class=nd>no games</span>'; const n = v.filter(a => a[1] > x.line).length, n2 = v.slice(0, 2).filter(a => a[1] > x.line).length; return v.map(a => `<span class="hit ${a[1] > x.line ? 'y' : 'n'}"><span class=sub>wk${a[0]}</span> ${a[1]}</span>`).join('') + `<div class=sub>Newest first. Last 2: ${n2} of ${Math.min(2, v.length)} over. Last ${v.length}: ${n} over ${x.line}</div>`; };
  const fairp = p => p ? pr(1 / p) : '<span class=nd>-</span>';
  const pmove = x => { if (!x.op) return '<span class=nd>-</span>'; const [l, o, u, at] = x.op; const lc = x.line > l ? 'up' : x.line < l ? 'dn' : ''; return `<span class="mv ${lc}">${l} &rarr; ${x.line}</span><div class=sub>${o ? dec(o) : '-'}/${u ? dec(u) : '-'} then &middot; ${ago(at)}</div>`; };
  function propRow(x) {
    const p = x.p, ko_ = x.key + '|over', ku = x.key + '|under', done = !!ST.done[x.key];
    const sbtn = (k, side, price) => price ? `<button class="pstar ${ST.stars[k] ? 'on' : ''}" data-pstar="${esc(x.key)}" data-side=${side}>&#9733; ${side === 'over' ? 'Over' : 'Under'}</button>` : '';

    if (MOBILE) return `<div class="card ${done ? 'done' : ''}"><div class=crow><div class=sub>${esc(gameName(x.g))} &middot; ${x.g ? ko(x.g.ko) : ''}</div><button class="tick ${done ? 'on' : ''}" data-done="${esc(x.key)}">&#10003;</button></div>
<div class=pn>${esc(p.n)} <span class=sub>${p.pos} ${p.t}</span>${dcTag(p)}${x.ulean ? '<span class="tag ok">UNDER LEAN</span>' : ''}${x.step === 'injury' ? '<span class="tag su">' + (x.fresh ? 'NEW STEP-UP' : 'STEP-UP') + '</span>' : ''}</div>
<div class=pbx><div><span>Line</span><b>${x.line}</b><div class=sub>last 3 avg ${x.a3 != null ? x.a3.toFixed(1) : '-'}</div></div><div><span>Over</span>${pr(x.over)}</div><div><span>Under</span>${pr(x.under)}</div></div>
<div class=crow><div></div><div>${sbtn(ko_, 'over', x.over)}${sbtn(ku, 'under', x.under)}</div></div>
<div style=margin-top:6px>${hits(x)}</div><div class=sub style=margin-top:4px>Opened: ${pmove(x)}</div></div>`;
    return `<tr class="${done ? 'done' : ''}"><td><button class="tick ${done ? 'on' : ''}" data-done="${esc(x.key)}">&#10003;</button></td>
<td><span class=pn>${esc(p.n)}</span> <span class=sub>${p.pos}</span>${dcTag(p)}${x.ulean ? '<span class="tag ok">UNDER LEAN</span>' : ''}${x.step === 'injury' ? '<span class="tag su">' + (x.fresh ? 'NEW STEP-UP' : 'STEP-UP') + '</span>' : ''}${p.inj ? '<span class="tag ij">' + esc(p.inj) + '</span>' : ''}<div class=sub>${esc(p.t)} v ${esc(p.o)} &middot; ${x.g ? ko(x.g.ko) : ''}</div></td>
<td><b>${x.line}</b><div class=sub>last 3 avg ${x.a3 != null ? x.a3.toFixed(1) : '-'}</div><div class=sub>last 6 avg ${x.a6 != null ? x.a6.toFixed(1) : '-'}</div></td>
<td>${pr(x.over)}</td><td>${pr(x.under)}</td><td>${pmove(x)}</td><td>${hits(x)}</td><td style=white-space:nowrap>${sbtn(ko_, 'over', x.over)}${sbtn(ku, 'under', x.under)}</td></tr>`;
  }
  function viewProps() {
    const all = Object.values(PP);
    const counts = {}; for (const x of all) counts[x.mk] = (counts[x.mk] || 0) + 1;
    const ALLM = [...Object.keys(D.markets), 'Kicking Points'];
    const mks = ALLM.filter(m => counts[m]);
    if (!counts[ST.mk] && mks.length) ST.mk = mks.includes('Receiving Yards') ? 'Receiving Yards' : mks[0];
    let h = `<div class=chips>${ALLM.map(m => `<div class="chip ${ST.mk === m ? 'on' : ''}" data-mk="${esc(m)}">${esc(m)}<span>${counts[m] || 0}</span></div>`).join('')}</div>` + filters(false, true) + `<div class=flt><label><input type=checkbox data-f=uleanOnly ${ST.uleanOnly ? 'checked' : ''}> Under leans only</label><label><input type=checkbox data-f=stepOnly ${ST.stepOnly ? 'checked' : ''}> Step-ups only</label></div>`;
    let arr = all.filter(x => x.mk === ST.mk).filter(x => {
      if (ST.game !== 'ALL' && x.p.g !== ST.game) return false;
      if (ST.pos !== 'ALL' && x.p.pos !== ST.pos) return false;
      if (ST.hideDone && ST.done[x.key]) return false;
      if (ST.q && !nn(x.p.n).includes(nn(ST.q))) return false;
      if (ST.stepOnly && x.step !== 'injury') return false;
      if (ST.uleanOnly && !x.ulean) return false;
      return true;
    }).sort((a, b) => (b.ulean - a.ulean) || Math.abs(b.mv) - Math.abs(a.mv) || new Date(a.g.ko) - new Date(b.g.ko) || (b.mean ?? 0) - (a.mean ?? 0));
    h += `<div class=warnbox style="border-color:#198754;background:#0c2418;color:#bfe9cf"><b style=color:#7ee2a8>UNDER LEAN</b>: bet365's line is at least 10% above the player's average over his last 6 games (needs 4+ games; quarterback passing markets left out). Tested on this season's bet365 lines: <b>unders like this won 59% and made +6.7% over 2,191 bets</b>, and it held up in both halves of the season (+7.0% and +6.5%). Strongest in rush attempts, longest rush and receiving yards. These are listed first.</div>`;
    h += `<div class=warnbox><b>Overs are where bet365 hides its margin.</b> Across 12,921 of this season's bet365 player prop lines, backing every <b>over lost 12%</b> while backing every <b>under lost only 1%</b>. Overs landed just 47% of the time. Longest reception overs lost 11%. Players who'd beaten the line in all of their last 6 games did no better than anyone else, so streaks are already in the price. Lean to unders, and only back an over when there's a clear reason bet365 may be behind, like a step-up or a line that hasn't moved after news.</div>`;
    h += `<div class=note>bet365's ${esc(ST.mk)} lines, biggest line moves first. Under each line is his average over his last 3 and last 6 games, and the coloured numbers are his last games, newest first: green beat the line, red didn't. There are no fair prices here on purpose: tested against 12,630 of this season's bet365 prop lines, a stats model was clearly less accurate than bet365 and its "value" picks lost money. Use this tab for line moves, form and step-ups, and your own judgement. bet365 adds most of these markets a day or two before each game.</div>`;
    if (!mks.length) return h + '<div class=note>bet365 hasn\'t priced any player markets apart from touchdowns for these games yet. Check back nearer the games.</div>';
    if (!arr.length) return h + '<div class=note>Nothing matches these filters.</div>';
    return h + (MOBILE ? arr.map(propRow).join('') : `<table><tr><th></th><th>Player</th><th>Line</th><th>Over</th><th>Under</th><th>Opened &rarr; now</th><th>Last 6 games, newest first</th><th>Save</th></tr>${arr.map(propRow).join('')}</table>`);
  }
  function viewNews() {
    const N = D.news || [];
    let h = `<div class=note>Every starter on this week's injury report who played last week, with the players at his position who'd benefit. <b>Ruled out</b>: the backups' fair prices already include his share. <b>Questionable or not practising</b>: the WATCH price shows what they'd be worth if he sits. Below that are starters who were already out last week, and the backups who stepped in.</div>`;
    let any = false;
    for (const g of D.games) {
      const items = N.filter(n => n.g === g.id);
      const still = Object.values(P).filter(x => x.p.g === g.id && x.step === 'injury');
      if (!items.length && !still.length) continue;
      any = true;
      h += `<div class=gh>${esc(gameName(g))} &middot; ${ko(g.ko)}</div>`;
      for (const n of items) {
        const ben = Object.values(P).filter(x => x.p.g === g.id && x.p.t === n.t && x.p.pos === n.pos && x.p.id !== n.id && (n.kind === 'firm' ? x.proj : x.p.pw)).sort((a, b) => ((n.kind === 'firm' ? b.edge : b.wedge) ?? -9) - ((n.kind === 'firm' ? a.edge : a.wedge) ?? -9));
        h += `<div class=box><h3 style="color:${n.kind === 'firm' ? '#ff9aa2' : '#8fd0ff'}">${esc(n.n)} (${esc(n.t)} ${esc(n.pos)}): ${esc(n.st || 'no status yet')}${n.prac ? ', ' + esc(n.prac) : ''}${n.injw ? ', ' + esc(n.injw) : ''}</h3><div class=note>${n.kind === 'firm' ? 'Ruled out or doubtful. His chances are shared below.' : 'Might sit. Prices below are what they\'d be worth if he does.'}</div>${ben.length ? listHTML(ben) : '<div class=note>No teammates priced at his position yet.</div>'}</div>`;
      }
      if (still.length) h += `<div class=box><h3 style=color:#ffd27a>Already stepped in for an injured starter</h3>${listHTML(still)}</div>`;
    }
    if (!any) h += '<div class=note>No injury news yet for these games. Reports come out Wednesday to Friday, and the tool picks them up within 4 hours.</div>';
    return h;
  }
  function viewSteps() {
    let arr = filt(Object.values(P)).filter(x => x.step);
    arr.sort((a, b) => (b.step === 'injury') - (a.step === 'injury') || (b.fresh - a.fresh) || (b.hot - a.hot) || ((b.edge ?? -9) - (a.edge ?? -9)));
    const proj = filt(Object.values(P)).filter(x => x.proj).sort((a, b) => (b.edge ?? -9) - (a.edge ?? -9));
    const inj = arr.filter(x => x.step === 'injury'), role = arr.filter(x => x.step === 'role');
    return filters(false) + `<div class=note><b>PROJECTED STEP-UP</b>: a starter at his position played last week but is ruled out or doubtful this week. The fair price already includes his share of the missing player's chances, so a value badge here means bet365 may not have caught up yet. This is the main angle to watch. <b>NEW STEP-UP</b>: a starter at his position went out last week and this player's snaps or share of carries and targets jumped straight away. This is the angle to watch. <b>STEP-UP</b>: the same, but it started earlier, so bet365 has had time to adjust. <b>LONG PRICE</b>: bet365's price is bigger than his fair price. <b>ROLE UP</b>: his role grew without an injury. In this season's test, step-ups were <b>not</b> value at kick-off prices, so watch the Opened &rarr; now column to see if early prices shorten.</div>` +
      `<div class=gh>Starter ruled out this week: projected step-ups (${proj.length})</div>` + (proj.length ? listHTML(proj) : '<div class=note>No starters ruled out yet. Injury reports come out Wednesday to Friday, and the tool picks them up within 4 hours.</div>') +
      `<div class=gh>Injury step-ups from last week (${inj.length})</div>` + listHTML(inj) + `<div class=gh>Bigger role, no injury (${role.length})</div>` + listHTML(role);
  }
  function viewGames() {
    if (ST.game !== 'ALL') return viewOneGame(D.games.find(g => g.id === ST.game));
    let h = filters(false);
    for (const g of D.games) {
      if (ST.game !== 'ALL' && ST.game !== g.id) continue;
      const arr = filt(Object.values(P)).filter(x => x.p.g === g.id).sort((a, b) => b.pp - a.pp);
      const tot = g.total, hp = tot != null ? (tot / 2 + g.spread / 2).toFixed(1) : '?', ap = tot != null ? (tot / 2 - g.spread / 2).toFixed(1) : '?';
      h += `<div class=gh>${esc(gameName(g))} &middot; ${ko(g.ko)} ${LINK[g.ev] ? `<a class=btn style="text-decoration:none;padding:3px 8px;font-size:12px" href="${esc(LINK[g.ev])}" target=_blank rel=noopener>bet365</a>` : ''} <span class=sub>expected points: ${g.away} ${ap}, ${g.home} ${hp}${g.ev ? '' : ' &middot; no bet365 prices yet'}</span></div>` + listHTML(arr);
    }
    return h;
  }
  function viewOneGame(g) {
    if (!g) { ST.game = 'ALL'; return viewGames(); }
    const tot = g.total, hp = tot != null ? (tot / 2 + g.spread / 2).toFixed(1) : '?', ap = tot != null ? (tot / 2 - g.spread / 2).toFixed(1) : '?';
    let h = `<div class=gh style=font-size:16px>${esc(gameName(g))} &middot; ${ko(g.ko)} ${LINK[g.ev] ? `<a class=btn style="text-decoration:none;margin-left:8px" href="${esc(LINK[g.ev])}" target=_blank rel=noopener>Open on bet365</a>` : ''}</div><div class=note>Expected points: ${g.away} ${ap}, ${g.home} ${hp}.${g.ev ? '' : ' bet365 hasn\'t priced this game yet.'} Everything for this game is below: touchdown scorers first, then every player prop market bet365 has up.</div>`;
    const news = (D.news || []).filter(n => n.g === g.id);
    if (news.length) h += `<div class=box><h3 style=color:#ff9aa2>Injury news</h3><div class=note>${news.map(n => `<b>${esc(n.n)}</b> (${esc(n.t)} ${esc(n.pos)}): ${esc(n.st || 'no status yet')}${n.prac ? ', ' + esc(n.prac) : ''}`).join('<br>')}</div></div>`;
    const td = Object.values(P).filter(x => x.p.g === g.id && (ST.pos === 'ALL' || x.p.pos === ST.pos)).sort((a, b) => (b.standout - a.standout) || ((b.a ? 1 : 0) - (a.a ? 1 : 0)) || ((b.edge ?? -9) - (a.edge ?? -9)));
    h += `<div class=flt><select data-f=pos>${['ALL', 'RB', 'WR', 'TE', 'QB'].map(v => `<option ${ST.pos === v ? 'selected' : ''} value=${v}>${v === 'ALL' ? 'All positions' : v}</option>`).join('')}</select></div>`;
    h += `<div class=gh>Anytime touchdown (${td.length})</div>` + listHTML(td);
    const props = Object.values(PP).filter(x => x.p.g === g.id && (ST.pos === 'ALL' || x.p.pos === ST.pos));
    const PH = '<tr><th></th><th>Player</th><th>Line</th><th>Over</th><th>Under</th><th>Opened &rarr; now</th><th>Last 6 games, newest first</th><th>Save</th></tr>';
    if (props.length) h += `<div class=warnbox>Reminder: across this season's bet365 prop lines, overs lost 12% and unders lost 1%.</div>`;
    for (const mk of [...Object.keys(D.markets), 'Kicking Points']) {
      const arr = props.filter(x => x.mk === mk).sort((a, b) => Math.abs(b.mv) - Math.abs(a.mv) || (b.a6 ?? 0) - (a.a6 ?? 0));
      if (!arr.length) continue;
      h += `<div class=gh>${esc(mk)} (${arr.length})</div>` + (MOBILE ? arr.map(propRow).join('') : `<table>${PH}${arr.map(propRow).join('')}</table>`);
    }
    if (!props.length) h += '<div class=note>No player prop markets for this game yet. bet365 usually adds them a day or two before kick-off.</div>';
    return h;
  }
  function settle(b) {
    if (b.res && b.res !== 'pending') return b.res;  // settled earlier and kept
    if (b.mk === 'Kicking Points') {
      const kv = (D.kres || {})[b.id]; const v = kv ? kv[b.wk] : undefined;
      if (v === undefined) return D.done_weeks && D.done_weeks.includes(b.wk) && new Date() - new Date(b.ko) > 2 * 864e5 ? 'void' : 'pending';
      b.actual = v; b.res = v === b.line ? 'void' : (v > b.line) === (b.side === 'over') ? 'won' : 'lost'; save(); return b.res;
    }
    const r = D.results[b.id]; const w = r ? r[b.wk] : undefined;
    let out;
    if (w === undefined) out = D.done_weeks && D.done_weeks.includes(b.wk) && r ? 'void' : 'pending';
    else if (w === -1) out = 'void';
    else {
      const arr = Array.isArray(w) ? w : [w];
      if (b.kind === 'prop') { const v = (RI[b.mk] || []).reduce((s, i) => s + (arr[i] ?? 0), 0); out = v === b.line ? 'void' : (v > b.line) === (b.side === 'over') ? 'won' : 'lost'; b.actual = v; }
      else out = arr[0] > 0 ? 'won' : 'lost';
    }
    if (out !== 'pending') { b.res = out; save(); }
    return out;
  }
  const betLabel = b => b.kind === 'prop' ? `${esc(b.mk)} ${b.side === 'over' ? 'Over' : 'Under'} ${b.line}${b.actual != null ? ' <span class=sub>(got ' + b.actual + ')</span>' : ''}` : 'Anytime TD';
  function viewBets(resultsOnly) {
    if (!CLOSE) loadClose();
    const bets = Object.entries(ST.stars).map(([k, b]) => { const res = settle(b); const close = closeOf(b); return {k, ...b, res, close, beat: close ? b.price / close - 1 : null}; }).sort((a, b) => new Date(b.ko) - new Date(a.ko));
    const shown = resultsOnly ? bets.filter(b => b.res !== 'pending') : bets.filter(b => b.res === 'pending');
    const st = bets.filter(b => b.res === 'won' || b.res === 'lost');
    const pl = st.reduce((s, b) => s + (b.res === 'won' ? b.price - 1 : -1), 0);
    const su = st.filter(b => b.step === 'injury'), spl = su.reduce((s, b) => s + (b.res === 'won' ? b.price - 1 : -1), 0);
    let h = '';
    const wc = bets.filter(b => b.beat != null);
    const clv = wc.length ? `<div>Beat kick-off price<b class=${wc.filter(b => b.beat > 0).length * 2 >= wc.length ? 'won' : 'lost'}>${wc.filter(b => b.beat > 0).length} of ${wc.length}</b></div><div>Average vs kick-off<b class=${wc.reduce((s, b) => s + b.beat, 0) >= 0 ? 'won' : 'lost'}>${(() => { const v = wc.reduce((s, b) => s + b.beat, 0) / wc.length; return (v >= 0 ? '+' : '') + Math.round(v * 100) + '%'; })()}</b></div>` : '';
    if (resultsOnly) h += `<div class=sum>${clv}<div>Settled bets<b>${st.length}</b></div><div>Winners<b>${st.filter(b => b.res === 'won').length}</b></div><div>Profit (1pt)<b class=${pl >= 0 ? 'won' : 'lost'}>${pl >= 0 ? '+' : ''}${pl.toFixed(2)}</b></div><div>ROI<b>${st.length ? Math.round(100 * pl / st.length) + '%' : '-'}</b></div><div>Touchdowns<b>${(() => { const a = st.filter(b => b.kind !== 'prop'); const v = a.reduce((s, b) => s + (b.res === 'won' ? b.price - 1 : -1), 0); return a.length ? (v >= 0 ? '+' : '') + v.toFixed(2) + ' (' + a.length + ')' : '-'; })()}</b></div><div>Player props<b>${(() => { const a = st.filter(b => b.kind === 'prop'); const v = a.reduce((s, b) => s + (b.res === 'won' ? b.price - 1 : -1), 0); return a.length ? (v >= 0 ? '+' : '') + v.toFixed(2) + ' (' + a.length + ')' : '-'; })()}</b></div><div>Step-ups only<b class=${spl >= 0 ? 'won' : 'lost'}>${su.length ? (spl >= 0 ? '+' : '') + spl.toFixed(2) + ' (' + su.length + ')' : '-'}</b></div></div>`;
    else h += '<div class=note>Stars you\'ve saved for games not yet settled. The price saved is bet365\'s price when you starred it. After kick-off it\'s compared with bet365\'s last price before the game: beating that price regularly is the quickest sign you\'re finding value, long before enough winners land to prove it. Results settle the morning after each game.</div>';
    if (!shown.length) return h + `<div class=note>${resultsOnly ? 'No settled bets yet.' : 'No saved bets. Tap the star next to a player to save him here.'}</div>`;
    if (MOBILE) return h + shown.map(b => `<div class="card ${ST.done[b.k] ? 'done' : ''}"><div class=crow><div class=sub>${esc(b.game)} &middot; ${ko(b.ko)}</div><div><button class="star on" data-star="${esc(b.k)}">&#9733;</button><button class="tick ${ST.done[b.k] ? 'on' : ''}" data-done="${esc(b.k)}">&#10003;</button></div></div><div class=pn>${esc(b.name)} <span class=sub>${b.pos}</span>${b.step === 'injury' ? '<span class="tag su">STEP-UP</span>' : ''}</div><div class=sub>${betLabel(b)}</div><div class=pbx><div><span>Taken</span>${pr(b.price)}</div><div><span>Kick-off</span>${b.close ? pr(b.close) : '-'}${b.beat != null ? `<div class=sub style="color:${b.beat > 0 ? '#3fb950' : '#ff7b85'}">${b.beat >= 0 ? '+' : ''}${Math.round(b.beat * 100)}%</div>` : ''}</div><div><span>Result</span><b class=${b.res}>${b.res.toUpperCase()}</b></div></div></div>`).join('');
    return h + `<table><tr><th></th><th></th><th>Player</th><th>Bet</th><th>Game</th><th>Price</th><th>Kick-off price</th><th>Fair then</th><th>Value then</th><th>Result</th><th>Profit</th></tr>` + shown.map(b => `<tr class="${ST.done[b.k] ? 'done' : ''}"><td><button class="star on" data-star="${esc(b.k)}">&#9733;</button></td><td><button class="tick ${ST.done[b.k] ? 'on' : ''}" data-done="${esc(b.k)}">&#10003;</button></td><td><span class=pn>${esc(b.name)}</span> <span class=sub>${b.pos} ${b.team}</span>${b.step === 'injury' ? '<span class="tag su">STEP-UP</span>' : ''}</td><td>${betLabel(b)}</td><td>${esc(b.game)}<div class=sub>${ko(b.ko)}</div></td><td>${pr(b.price)}</td><td>${b.close ? pr(b.close) + `<div class=sub style="color:${b.beat > 0 ? '#3fb950' : b.beat < 0 ? '#ff7b85' : '#8b97a3'}">${b.beat > 0 ? 'beat it by ' : b.beat < 0 ? 'worse by ' : 'same'}${b.beat ? Math.abs(Math.round(b.beat * 100)) + '%' : ''}</div>` : `<span class=nd>${new Date(b.ko) > new Date() ? 'after kick-off' : 'no data'}</span>`}</td><td>${b.fair ? pr(b.fair) : '<span class=nd>-</span>'}</td><td>${b.fair ? badge(b.price / b.fair - 1) : ''}</td><td><b class=${b.res}>${b.res.toUpperCase()}</b></td><td>${b.res === 'won' ? '<b class=won>+' + (b.price - 1).toFixed(2) + '</b>' : b.res === 'lost' ? '<b class=lost>-1.00</b>' : ''}</td></tr>`).join('') + '</table>' +
      (resultsOnly ? '<div class=note><button class=btn data-act=backup>Back up my bets</button> <button class=btn data-act=restore>Restore a backup</button></div>' : '');
  }
  function viewHelp() {
    return `<ul class=help>
<li><b>Fair</b> is the price the model thinks is right for him to score a touchdown at any time. It comes from his share of his team's carries, targets, red zone and goal line chances, his snaps and recent touchdowns, scaled by how many points bet365's game lines expect his team to score.</li>
<li><b>Value</b> compares bet365's price with fair. +30% means bet365 pays 30% more than the fair price. Green from +10%, bright green from +30%.</li>
<li><b>Opened &rarr; now</b> is bet365's first price, from the hourly recorder, against its price now. If step-up players keep shortening from their opening price, the early price was value.</li>
<li><b>1st TD</b> shows bet365's first touchdown scorer price only. Tested on this season's games, bet365's first TD prices carry a huge margin (backing every player lost 32%), and even a well-calibrated model's "value" picks lost 40% or more, so there are no fair prices or value badges for it.</li>
<li><b>RB1, WR3 and so on</b>: his place on the team's depth chart (from ESPN, updated daily). <b>MOVED UP</b> or <b>MOVED DOWN</b> shows when he's moved into or out of a key spot (QB1, RB1 or RB2, WR1 to WR3, TE1) since a week ago. ESPN can be slow to reflect injuries, so trust the injury report and snaps first.</li>
<li><b>DRIFTED: check team news</b>: bet365's price has lengthened by 40% or more since it opened. That usually means news, such as an injured starter returning, so a big value badge on a drifter is often a trap. Drifters are never stand-outs. <b>STEAMED</b>: the price has shortened by a quarter or more, so the market agrees with something.</li>
<li><b>Share of team chances</b>: his share of his team's red zone touches (carries and targets in the last 20 yards) and goal line touches (carries inside the 5, targets inside the 10), averaged over his last 4 games. These are the real scoring chances.</li>
<li><b>UNDER LEAN</b> on player props: the line is 10%+ above his last 6 games' average. Unders like this made +6.7% over 2,191 of this season's bet365 lines.</li>
<li><b>Kick-off price</b> on My bets and Results: bet365's last price before the game, from the recorder. If you're regularly beating it, you're finding value.</li>
<li><b>Player props</b>: pick a market with the buttons. Each line shows bet365's over and under prices, how the line has moved since it opened, the player's recent average and his last games against the line. Save a bet with the Over or Under star button. There are no fair prices on props, because a stats model tested on this season's bet365 prop lines was clearly worse than bet365.</li>
<li><b>&#9733; STAND-OUT</b>: a starter who played last week is ruled out or doubtful, and his backup's adjusted fair price beats bet365 by 10% or more (and he played last week, with his role not shrinking). Tested on this season's games at bet365's kick-off prices, bets like this made <b>+14% over 155 bets</b>, with 23 winners. That's promising rather than proven, and nearly all the profit came from prices of 7/1 or bigger. Early prices, before bet365 reacts to the injury report, should be at least as good.</li>
<li><b>WATCH</b>: the starter is questionable or missing practice. The tag shows the backup's fair price if he sits, so you can move as soon as he's ruled out. <b>STARTER STILL OUT</b> and <b>STARTER MAY RETURN</b> show this week's status of the starter a step-up player replaced.</li>
<li><b>STARTER BACK</b>: the starter at his position missed recent games and is now fit. This player's recent numbers came while covering, so his fair price is too short and he will likely go back to a smaller role. <b>BACK FROM INJURY</b> marks the returning starter: his fair price counts the missed games as zero, so it is too long.</li>
<li><b>STEP-UP</b>, <b>PROJECTED STEP-UP</b> and <b>LONG PRICE</b>: see the Step-ups tab.</li>
<li><b>ROLE DOWN</b>: his snaps or touches have dropped over the last two games, so past touchdowns may flatter him. <b>NEW TEAM</b>: he's changed team this season, so his early numbers were for another side. <b>SMALL SAMPLE</b>: fewer than 6 games this season.</li>
<li><b>Star</b> saves a bet to My bets with the price at that moment. <b>Tick</b> marks a player as checked. Both stay after refreshes.</li>
<li><b>Honest note:</b> tested on this season's games against bet365's kick-off prices, bet365 was slightly sharper than the model. Players at +30% value or more made +7% over 284 bets, but all of that came from weeks 3 to 7, and weeks 8 to 12 broke even. Injury step-ups lost money at kick-off prices. So there's no proven edge yet. The open question is whether bet365's <b>early</b> prices are slower, which the Opened &rarr; now column and your Results will show over the next few weeks.</li>
<li>Players who missed their team's last game are hidden from the Value list by default, because their role is unknown. Tick <b>Include players who missed last game</b> to see them.</li>
<li>Stats run to week ${D.data_to_week} and update every 4 hours. Prices refresh every 15 minutes while the tool is open. Players void if they don't play.</li></ul>`;
  }

  function render() {
    if (!D) return;
    const y = root.scrollTop;
    const tabs = [['value', 'Touchdowns'], ['news', 'Team news'], ['props', 'Player props'], ['steps', 'Step-ups'], ['games', 'Games'], ['bets', 'My bets'], ['results', 'Results'], ['help', 'Help']];
    let body = ST.tab === 'value' ? viewValue() : ST.tab === 'news' ? viewNews() : ST.tab === 'props' ? viewProps() : ST.tab === 'steps' ? viewSteps() : ST.tab === 'games' ? viewGames() : ST.tab === 'bets' ? viewBets(false) : ST.tab === 'results' ? viewBets(true) : viewHelp();
    root.innerHTML = `<div class=top><button class="btn x" data-act=close>Close</button><h1>NFL TD</h1><div class=meta>Week ${D.weeks.join('-')} &middot; stats to wk ${D.data_to_week} &middot; data ${ago(D.built_utc)} &middot; ${OERR ? '<span class=dn>odds error: ' + esc(OERR) + '</span>' : OAT ? 'bet365 ' + ago(OAT) : 'loading bet365...'}</div>
<div class=tabs>${tabs.map(([k, l]) => `<div class="tab ${ST.tab === k ? 'on' : ''}" data-tab=${k}>${l}</div>`).join('')}</div>
<div class=gpick><select data-f=game><option value=ALL>All games</option>${D.games.map(g => `<option value="${esc(g.id)}" ${ST.game === g.id ? 'selected' : ''}>${esc(gameName(g))} &middot; ${ko(g.ko)}</option>`).join('')}</select>${ST.game !== 'ALL' ? ' <button class=btn data-act=allgames>Show all games</button>' : ''}</div>
<div style=margin-top:8px><button class=btn data-act=odds>Refresh prices</button>${MOBILE && ['value', 'props', 'steps', 'games'].includes(ST.tab) ? ` <button class=btn data-act=fopen>${ST.fopen ? 'Filters &#9652;' : 'Filters &#9662;'}</button>` : ''}</div></div><div class=wrap>${body}</div>`;
    root.scrollTop = y;
  }

  // ---------- events ----------
  root.addEventListener('click', e => {
    const t = e.target.closest('[data-tab],[data-star],[data-pstar],[data-mk],[data-done],[data-act],[data-open]');
    if (!t) return;
    if (t.dataset.tab) { ST.tab = t.dataset.tab; OPEN = null; save(); render(); root.scrollTop = 0; return; }
    if (t.dataset.star) {
      e.stopPropagation(); const k = t.dataset.star;
      if (ST.stars[k]) delete ST.stars[k];
      else { const x = P[k]; if (!x || !x.a) { alert('No bet365 price for this player yet, so there is nothing to save.'); return; } ST.stars[k] = {ev: x.g.ev, cl: x.nm ? x.nm + ' (Anytime TD)|0.5' : null, id: x.p.id, name: x.p.n, pos: x.p.pos, team: x.p.t, game: gameName(x.g), ko: x.g.ko, wk: x.g.wk || D.week, price: x.a, fair: 1 / x.pp, step: x.proj ? 'projected' : x.step, at: new Date().toISOString()}; }
      save(); render(); return;
    }
    if (t.dataset.mk) { ST.mk = t.dataset.mk; save(); render(); return; }
    if (t.dataset.pstar) {
      e.stopPropagation(); const x = PP[t.dataset.pstar], side = t.dataset.side, k = t.dataset.pstar + '|' + side;
      if (ST.stars[k]) delete ST.stars[k];
      else if (x) { const price = side === 'over' ? x.over : x.under; const pf = x.po == null ? null : side === 'over' ? x.po : 1 - x.po;
        ST.stars[k] = {ev: x.g.ev, cl: x.nm ? x.nm + ' (' + x.mk + ')|' + x.line : null, kind: 'prop', mk: x.mk, line: x.line, side, id: x.p.id, name: x.p.n, pos: x.p.pos, team: x.p.t, game: gameName(x.g), ko: x.g.ko, wk: x.g.wk || D.week, price, fair: pf ? 1 / pf : null, step: x.step, at: new Date().toISOString()}; }
      save(); render(); return;
    }
    if (t.dataset.done) { e.stopPropagation(); const k = t.dataset.done; if (ST.done[k]) delete ST.done[k]; else ST.done[k] = 1; save(); render(); return; }
    if (t.dataset.act === 'close') { root.remove(); st.remove(); clearInterval(timer); return; }
    if (t.dataset.act === 'odds') { t.textContent = 'Loading...'; loadOdds(); return; }
    if (t.dataset.act === 'allgames') { ST.game = 'ALL'; save(); render(); return; }
    if (t.dataset.act === 'fopen') { ST.fopen = !ST.fopen; save(); render(); return; }
    if (t.dataset.act === 'backup') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({stars: ST.stars, done: ST.done})], {type: 'application/json'})); a.download = 'nfl-td-bets-backup.json'; a.click(); return; }
    if (t.dataset.act === 'restore') { const i = document.createElement('input'); i.type = 'file'; i.onchange = async () => { try { const j = JSON.parse(await i.files[0].text()); Object.assign(ST.stars, j.stars || {}); Object.assign(ST.done, j.done || {}); save(); render(); } catch (err) { alert('That file could not be read.'); } }; i.click(); return; }
    if (t.dataset.open) { OPEN = OPEN === t.dataset.open ? null : t.dataset.open; render(); return; }
  });
  root.addEventListener('change', e => {
    const f = e.target.dataset.f; if (!f) return;
    ST[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; save(); render();
  });
  root.addEventListener('input', e => {
    if (e.target.dataset.f !== 'q') return;
    ST.q = e.target.value; save(); clearTimeout(root._q);
    root._q = setTimeout(() => { render(); const i = root.querySelector('[data-f=q]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 350);
  });
  const timer = setInterval(() => { if (document.getElementById('nfltd-root')) loadOdds(); }, 15 * 60000);

  loadData().then(() => { compute(); computeKickers(); render(); loadOdds(); }).catch(e => { root.innerHTML = `<div class=wrap><button class="btn x" data-act=close>Close</button><p>Couldn't load the NFL data: ${esc(e.message)}.</p><p>Check your internet connection and try again.</p></div>`; });
})();
