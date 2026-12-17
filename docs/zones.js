/* Supply Demand PRO | Valid Pattern + Retest + HTF Zone  -  Pine indicator ka JS port.
   Website aur GitHub alert (node) dono yahi file use karte hain. */
(function (root) {
  const DEF = {
    bases: [1, 2, 3, 4, 5], baseMax: 50, openEdge: true, zoneEdge: true,
    legBodyOn: true, legIn: 40, legOut: 40, legLarger: true, legBasis: "Full Candle Range",
    legInMultOn: false, legInMult: 2, legOutMultOn: false, legOutMult: 2,
    noWick: true, volOn: true, volPct: 60,
    pats: { RBR: true, DBR: true, DBD: true, RBD: true },
    matureBars: 20, curPrice: true, seq: false,
    retestOn: true, retestDir: false, touchTol: 0, slWick: true,
    slBufOn: true, slBuf: 0.5, rr: 2, oneTrade: true,
    maxZ: 50, disp: "Both", emaOn: true, emaLen: 20, emaRemove: true,
    htfOn: false, htfTf: "1h", htfEmaLen: 50,
    hzOn: true, hzTf: "Auto", maxHz: 20,
    look: 100, near: 1, sigBars: 3, pop: null
  };

  /* ---- timeframe helpers: HTF zone timeframe chart se bada hona chahiye ---- */
  const TFSEC = { "1m": 60, "3m": 180, "5m": 300, "10m": 600, "15m": 900, "30m": 1800, "1h": 3600, "2h": 7200, "4h": 14400, "Daily": 86400, "Weekly": 604800, "Monthly": 2592000, "Quarterly": 7776000, "Half Yearly": 15552000, "Yearly": 31536000 };
  const AUTO = { "1m": "15m", "3m": "30m", "5m": "1h", "10m": "1h", "15m": "4h", "30m": "4h", "1h": "Daily", "2h": "Daily", "4h": "Daily", "Daily": "Weekly", "Weekly": "Monthly", "Monthly": "Quarterly", "Quarterly": "Yearly", "Half Yearly": "Yearly" };
  const hzFor = (S, tf) => !S.hzOn ? null : ((S.hzTf == "Auto" ? AUTO[tf] : S.hzTf) || null);
  const hzBlocked = (S, tf) => { if (!S.hzOn) return false; const r = hzFor(S, tf); return !r || !(TFSEC[r] > TFSEC[tf]); };

  function levels(z, entry, S) {
    const buf = S.slBufOn ? entry * S.slBuf / 100 : 0, base = z.dem ? z.bot : z.top;
    const sl = z.dem ? base - buf : base + buf, risk = Math.abs(entry - sl);
    return { sl, tp: z.dem ? entry + risk * S.rr : entry - risk * S.rr };
  }

  /* EMA (SMA se seed, jaise TradingView) */
  function emaArr(a, n) {
    const N = a.length, E = new Array(N).fill(NaN), len = Math.max(1, Math.round(n)), k = 2 / (len + 1); let e = NaN, sum = 0;
    for (let i = 0; i < N; i++) { if (i < len - 1) sum += a[i]; else if (i == len - 1) { sum += a[i]; e = sum / len; E[i] = e; } else { e = a[i] * k + e * (1 - k); E[i] = e; } }
    return E;
  }

  /* Pattern + zone (f_checkSetup): candle t = leg-out, pichhli n candles = base, uske pehle = leg-in */
  function mkSetup(O, H, L, C, V, S) {
    const body = i => Math.abs(C[i] - O[i]), rng = i => H[i] - L[i], pct = i => H[i] > L[i] ? body(i) / rng(i) * 100 : 0;
    const sz = S.legBasis == "Body" ? body : rng;
    return function setup(t, n) {
      let bh = -1e18, bl = 1e18, bmc = -1e18, bnc = 1e18, btb = -1e18, bbb = 1e18, mb = 0;
      for (let i = t - n; i < t; i++) {
        if (pct(i) > S.baseMax) return null;
        bh = Math.max(bh, H[i]); bl = Math.min(bl, L[i]); bmc = Math.max(bmc, C[i]); bnc = Math.min(bnc, C[i]);
        btb = Math.max(btb, O[i], C[i]); bbb = Math.min(bbb, O[i], C[i]); mb = Math.max(mb, sz(i));
      }
      const li = t - n - 1, inS = sz(li), outS = sz(t);
      if (S.legLarger && !(inS > mb && outS > mb)) return null;
      if (S.legInMultOn && !(inS >= mb * S.legInMult)) return null;
      if (S.legOutMultOn && !(outS >= mb * S.legOutMult)) return null;
      if (S.legBodyOn && (pct(li) < S.legIn || pct(t) < S.legOut)) return null;
      const iu = C[li] > O[li], idn = C[li] < O[li], ou = C[t] > O[t], od = C[t] < O[t], bu = C[t] > bh, bd = C[t] < bl, P = S.pats;
      const rbr = iu && ou && bu && P.RBR, dbr = idn && ou && bu && P.DBR, dbd = idn && od && bd && P.DBD, rbd = iu && od && bd && P.RBD;
      if (!(rbr || dbr || dbd || rbd)) return null;
      const demand = rbr || dbr;
      if (S.noWick && !(demand ? L[t] >= btb : H[t] <= bbb)) return null;
      if (S.volOn && V && V[li] != null && V[t] != null && V[li] > 0 && !(V[t] >= V[li] * S.volPct / 100)) return null;
      const ph = Math.max(H[li], bh, H[t]), pl = Math.min(L[li], bl, L[t]); let top, bot;
      if (rbr) { top = S.openEdge ? btb : bmc; bot = Math.min(bl, L[t]); }
      else if (dbr) { top = bmc; bot = pl; }
      else if (dbd) { top = Math.max(bh, H[t]); bot = S.openEdge ? bbb : bnc; }
      else { top = ph; bot = bnc; }
      if (S.zoneEdge) { if (demand) top = bh; else bot = bl; }
      return { dem: demand, top, bot, bar: t };
    };
  }

  /* cd = stock ki candles, htf = HTF-EMA wali candles, hz = HTF-Zone wali candles (dono optional) */
  function zoneScan(cd, S, htf, hz) {
    const O = cd.o, H = cd.h, L = cd.l, C = cd.c, V = cd.v || null, N = C.length; if (N < 9) return null;
    const pct = i => H[i] > L[i] ? Math.abs(C[i] - O[i]) / (H[i] - L[i]) * 100 : 0;
    const bases = [...S.bases].sort((a, b) => a - b), tol = +S.touchTol || 0, setup = mkSetup(O, H, L, C, V, S);
    const pick1 = (st, t, nmax) => { let sel = null; for (const n of bases) { if (t - n - 1 >= 0) { const r = st(t, n); if (r) sel = r; } } return sel; };
    const E = emaArr(C, S.emaLen);

    // Higher-timeframe EMA trend: har bar ke liye "pichhli poori ho chuki HTF candle" (non-repainting)
    let HBull = null, HBear = null;
    if (S.htfOn && htf && htf.c && htf.t && htf.c.length > 2 && cd.t) {
      const HE = emaArr(htf.c, S.htfEmaLen), hn = htf.c.length; HBull = new Array(N).fill(false); HBear = new Array(N).fill(false); let jx = -1;
      for (let t = 0; t < N; t++) {
        while (jx + 1 < hn && htf.t[jx + 1] <= cd.t[t]) jx++;
        if (jx >= 1 && !isNaN(HE[jx - 1])) { HBull[t] = htf.c[jx - 1] > HE[jx - 1]; HBear[t] = htf.c[jx - 1] < HE[jx - 1]; }
      }
    }

    // HTF Zone Confluence (STRICT): LTF zone poora same-direction ACTIVE HTF zone ke andar ho
    const strict = !!S.hzOn && !S.hzBlocked && !!(hz && hz.c && hz.c.length > 2 && hz.t && cd.t);
    const hzs = []; let hDone = 0;
    const hSetup = strict ? mkSetup(hz.o, hz.h, hz.l, hz.c, hz.v || null, S) : null, hn2 = strict ? hz.c.length : 0;
    function hStep(t) {
      if (!strict) return;
      const T = cd.t[t]; let j = hDone; while (j + 1 < hn2 && hz.t[j + 1] <= T) j++;
      while (hDone < j) {                       // naya HTF bar shuru hua: pichhli HTF candle (jj-1) poori ho chuki
        const jj = ++hDone, sel = pick1(hSetup, jj - 1);
        if (sel && sel.top > sel.bot) { hzs.push({ top: sel.top, bot: sel.bot, dem: sel.dem, active: true }); if (hzs.length > S.maxHz) hzs.shift(); }
        const hc = hz.c[jj - 1];                // HTF candle close zone ke paar = zone broken
        for (const q of hzs) if (q.active && (q.dem ? hc < q.bot : hc > q.top)) q.active = false;
      }
    }
    const hzMatch = (dem, top, bot) => {
      if (!S.hzOn) return true;
      if (!strict) return false;                // HTF data nahi / HTF tf chhota = koi zone pass nahi (Pine jaisa)
      for (let i = hzs.length - 1; i >= 0; i--) { const q = hzs[i]; if (q.active && q.dem === dem && top <= q.top && bot >= q.bot) return true; }
      return false;
    };

    let pend = [], zs = [], lDB = null, lST = null;
    // dx = funnel: kitne setup kis rule par gire (diagnostics)
    const dx = { setups: 0, mature: 0, immature: 0, failP: 0, failHZ: 0, created: 0, emaRem: 0, hzRem: 0, busyRem: 0, brokenRem: 0, signals: 0, noData: (S.hzOn && !S.hzBlocked && !strict) ? 1 : 0 };
    for (let t = Math.max(6, N - 1 - S.look); t < N; t++) {
      hStep(t);
      // 1) pending setups: Zone Maturity (No-Touch Window)
      //    N candles tak price zone ko touch/break na kare -> MATURE (valid zone), warna unmature -> hata do
      for (let pi = pend.length - 1; pi >= 0; pi--) {
        const p = pend[pi], age = t - p.bar;
        const touched = L[t] <= p.top && H[t] >= p.bot, broke = p.dem ? C[t] < p.bot : C[t] > p.top;
        const imm = age >= 1 && age <= S.matureBars && (touched || broke), mat = age >= S.matureBars && !imm;
        if (imm) dx.immature++;
        if (mat) {
          dx.mature++;
          const okP = !S.curPrice || (p.dem ? p.top < C[t] : p.bot > C[t]);
          const okS = !S.seq || (p.dem ? (lDB === null || p.top < lDB) : (lST === null || p.bot > lST));
          const okH = hzMatch(p.dem, p.top, p.bot);
          if (!(okP && okS)) dx.failP++; else if (!okH) dx.failHZ++;
          if (okP && okS && okH && p.top > p.bot) {
            dx.created++;
            zs.push({ top: p.top, bot: p.bot, dem: p.dem, c: t, tested: false, closed: false, res: 0, entry: NaN, sl: NaN, tp: NaN, sig: -1 });
            if (p.dem) lDB = p.bot; else lST = p.top;
            if (zs.length > S.maxZ) zs.shift();
          }
        }
        if (mat || imm) pend.splice(pi, 1);
      }
      // 2) naya setup (leg-out candle = current)
      const sel = pick1(setup, t); if (sel) { pend.push(sel); dx.setups++; }
      // 3) zone management: retest, EMA, HTF, one-trade, SL / TP
      let open = 0; for (const z of zs) if (z.tested && !z.closed && !isNaN(z.sl)) open++;
      for (let zi = zs.length - 1; zi >= 0; zi--) {
        const z = zs[zi], after = t > z.c, sl = z.sl, tp = z.tp;
        const slB = z.dem ? (S.slWick ? L[t] <= sl : C[t] <= sl) : (S.slWick ? H[t] >= sl : C[t] >= sl);
        const tpB = z.dem ? (S.slWick ? H[t] >= tp : C[t] >= tp) : (S.slWick ? L[t] <= tp : C[t] <= tp);
        const closeBreak = z.dem ? C[t] < z.bot : C[t] > z.top;
        const fb = z.dem ? (S.slWick ? L[t] < z.bot : C[t] < z.bot) : (S.slWick ? H[t] > z.top : C[t] > z.top);
        const live = after && z.tested && !z.closed;
        const slHit = live && (isNaN(sl) ? fb : slB), tpHit = live && !isNaN(tp) && tpB && !slB;
        const touch = L[t] <= z.top + tol && H[t] >= z.bot - tol, dirOK = !S.retestDir || (z.dem ? C[t] > O[t] : C[t] < O[t]);
        const pe = z.dem ? Math.min(z.top, H[t]) : Math.max(z.bot, L[t]);
        const emaOK = (!S.emaOn || (z.dem ? pe > E[t] : pe < E[t])) && (!S.htfOn || !HBull || (z.dem ? HBull[t] : HBear[t]));
        const zoneConf = hzMatch(z.dem, z.top, z.bot);
        if (slHit || tpHit) { z.closed = true; z.res = slHit ? 2 : 3; }
        else if (after && !z.tested && ((S.emaRemove && touch && dirOK && !emaOK) || (S.hzOn && touch && !zoneConf))) { if (S.hzOn && touch && !zoneConf) dx.hzRem++; else dx.emaRem++; zs.splice(zi, 1); }
        else if (after && !z.tested && closeBreak) { dx.brokenRem++; zs.splice(zi, 1); }
        else if (after && !z.tested) {
          if (touch && dirOK && emaOK && zoneConf) {
            if (S.oneTrade && S.retestOn && open > 0) { dx.busyRem++; zs.splice(zi, 1); }
            else {
              z.tested = true;
              if (S.retestOn) {
                z.sig = t; dx.signals++;
                const lv = levels(z, pe, S); z.entry = pe; z.sl = lv.sl; z.tp = lv.tp;
                const same = z.dem ? (S.slWick ? L[t] <= lv.sl : C[t] <= lv.sl) : (S.slWick ? H[t] >= lv.sl : C[t] >= lv.sl);
                if (same) { z.closed = true; z.res = 2; } else open++;
              }
            }
          }
        }
      }
    }
    // state: 0 fresh, 1 retested (trade live), 2 SL hit, 3 target hit
    const state = z => z.closed ? z.res : z.tested ? 1 : 0;
    const sigAge = z => z.sig >= 0 ? N - 1 - z.sig : -1;
    const keep = z => (S.disp == "Fresh Only" ? state(z) == 0 : S.disp == "Tested Only" ? state(z) >= 1 : state(z) <= 1) || (z.sig >= 0 && sigAge(z) <= S.sigBars);
    const out = z => { const st = state(z); let en = z.entry, s2 = z.sl, t2 = z.tp;
      if (isNaN(en)) { en = z.dem ? z.top : z.bot; const lv = levels(z, en, S); s2 = lv.sl; t2 = lv.tp; }
      return [z.top, z.bot, st, en, s2, t2, sigAge(z)]; };
    return { z: { demand: zs.filter(z => z.dem && keep(z)).map(out), supply: zs.filter(z => !z.dem && keep(z)).map(out) }, px: [C[N - 1], H[N - 1], L[N - 1]], dx };
  }

  /* criteria ke hisaab se stock ka sabse paas wala zone. crit: zone (in zone) | approach | signal (retest signal pichhle sigBars mein) */
  function pick(v, zt, crit, S) {
    let best = null; const [c, h, l] = v.px, tol = +S.touchTol || 0;
    for (const [top, bot, state, entry, sl, tp, sigAge] of v.z[zt] || []) {
      const touch = h >= bot - tol && l <= top + tol, dist = c > top ? (c - top) / c * 100 : c < bot ? (bot - c) / c * 100 : 0;
      const side = zt == "demand" ? c > top : c < bot;
      const ok = crit == "signal" ? (sigAge >= 0 && sigAge <= S.sigBars) : crit == "zone" ? touch : (!touch && side && dist <= S.near);
      if (!ok) continue;
      const better = !best || (crit == "signal" ? (sigAge < best.sigAge || (sigAge == best.sigAge && dist < best.dist)) : dist < best.dist);
      if (better) best = { top, bot, state, entry, sl, tp, sigAge, touch, dist, c };
    }
    return best;
  }
  const api = { DEF, TFSEC, hzFor, hzBlocked, zoneScan, pick };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.ZN = api;
})(this);
