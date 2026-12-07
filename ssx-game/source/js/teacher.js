import { createBackend, isDemo, resetDemoData } from './backend.js';
import { INDUSTRIES, IND, IND_IDS, REFLECTION_QUESTIONS } from './content.js';
import * as E from './engine.js';
import {
  $, $$, esc, money, money0, pct, cls, arrow, icon, indIcon, industryCard, insightsView, newsList, whyView, econSummary,
  conceptCard, priceChart, modal, toast, tickerHTML, phaseLabel, byRound,
} from './ui.js';

const app = $('#app');
let be, uid, code, pub = null, priv = null, players = {}, joins = {};
let unsub = [], orderUnsub = null, orderRound = null;
let busy = false, tab = 'why', locking = false, lbTimer = null;
let queue = Promise.resolve();
const seen = new Set();

const G = p => `games/${code}/${p}`;
const myGames = () => { try { return JSON.parse(localStorage.getItem('ssx-teacher-games') || '[]'); } catch (e) { return []; } };
const saveMyGames = g => { try { localStorage.setItem('ssx-teacher-games', JSON.stringify(g.slice(0, 20))); } catch (e) {} };
const rid = r => 'r' + r;
const randCode = (n, abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789') => Array.from({ length: n }, () => abc[Math.floor(Math.random() * abc.length)]).join('');
const studentURL = c => { const u = new URL('student.html', location.href); u.search = ''; if (isDemo()) u.searchParams.set('demo', '1'); u.searchParams.set('code', c); return u.toString(); };

// ============================================================
//  START
// ============================================================
(async function start() {
  app.innerHTML = '<div class="wrap"><div class="empty">Connecting…</div></div>';
  try { be = await createBackend('teacher'); uid = be.uid; }
  catch (e) { app.innerHTML = `<div class="wrap"><div class="card"><h2>Could not connect</h2><p class="muted">${esc(e.message)}</p><p>Check the Firebase settings in <code>js/config.js</code> (see SETUP.md), or add <code>?demo=1</code> to the address to try Demo mode.</p></div></div>`; return; }
  const q = new URLSearchParams(location.search);
  if (q.get('code')) return resume(q.get('code').toUpperCase());
  renderHome();
})();

// ============================================================
//  HOME: create or resume a game
// ============================================================
function renderHome() {
  const s = E.defaultSettings('lesson');
  const games = myGames().filter(g => g.mode === be.mode);
  app.innerHTML = `
  <header class="topbar"><div class="topbar-inner"><div class="brand"><div class="logo">SSX</div>Teacher control room</div><div class="spacer"></div>${be.mode === 'demo' ? '<span class="pill gold">Demo mode</span>' : '<span class="pill">Live</span>'}</div></header>
  <div class="wrap">
    ${be.mode === 'demo' ? `<div class="banner" style="margin-bottom:16px"><b>Demo mode:</b> students must be on this same computer (open student tabs to test). To play with a real class on their own devices, connect Firebase: see <a href="SETUP.md" target="_blank">SETUP.md</a>.</div>` : ''}
    <div class="grid cols-main">
      <div class="card accent">
        <div class="card-h"><h2>Start a new game</h2></div>
        <div class="section-title">Game length</div>
        <div class="grid cols-3" id="presets">
          ${Object.entries(E.PRESETS).map(([k, p]) => `<button class="preset ${k === 'lesson' ? 'on' : ''}" data-preset="${k}"><b>${p.label}</b><span class="small muted">${p.desc}</span><div class="tiny" style="margin-top:6px">${p.rounds} rounds · ${p.timer}s trading (adjustable)</div></button>`).join('')}
        </div>
        <div style="height:16px"></div>
        <div class="grid cols-2">
          <div class="field"><label>Market name</label><input class="input" id="sName" value="${esc(s.marketName)}" maxlength="40"></div>
          <div class="field"><label>Trading time per round: <b id="sTimerLbl" style="color:var(--text)">${fmtSecs(s.timer)}</b></label>
            <input type="range" id="sTimer" min="15" max="300" step="15" value="${s.timer}" style="width:100%;accent-color:var(--gold-600)">
            <span class="tiny muted">15 seconds to 5 minutes. You can change it between rounds too.</span></div>
          <div class="field"><label>How cryptic is the news?</label>
            <div class="seg" id="sDiff">${['easy', 'medium', 'hard'].map(d => `<button data-v="${d}" class="${d === 'medium' ? 'on' : ''}">${d[0].toUpperCase() + d.slice(1)}</button>`).join('')}</div>
            <span class="tiny muted" id="diffHelp"></span></div>
        </div>
        <details class="more" style="margin-top:14px"><summary>More settings</summary>
          <div class="grid cols-3" style="margin-top:10px">
            <div class="field"><label>Rounds</label><input class="input" id="sRounds" type="number" min="2" max="40" value="${s.rounds}"></div>
            <div class="field"><label>Teaching moments</label><select class="input" id="sTeach"><option value="light">Light: a few concept cards</option><option value="standard" selected>Standard</option><option value="deep">Deep: every round + trade journal</option></select></div>
            <div class="field"><label>Starting cash ($)</label><input class="input" id="sCash" type="number" min="100" step="100" value="${s.startCash}"></div>
            <div class="field"><label>Starting share price ($)</label><input class="input" id="sPrice" type="number" min="1" step="1" value="${s.startPrice}"></div>
            <div class="field"><label>Brokerage fees</label><select class="input" id="sFee">${Object.entries(E.FEE_LEVELS).map(([k, f]) => `<option value="${k}" ${k === s.fee ? 'selected' : ''}>${f.label}</option>`).join('')}</select></div>
            <div class="field"><label>Market swings</label><select class="input" id="sVol"><option value="calm">Calm</option><option value="normal" selected>Normal</option><option value="wild">Wild</option></select></div>
            <div class="field"><label><input type="checkbox" id="sDiv" checked> Dividends</label><label><input type="checkbox" id="sPred" checked> Predict-the-riser bonus</label></div>
          </div>
        </details>
        <div style="height:18px"></div>
        <button class="btn gold lg" id="createBtn">${icon('target')} Create game</button>
      </div>
      <div class="stack">
        <div class="card">
          <div class="card-h"><h3>${icon('history')} Continue a game</h3></div>
          ${games.length ? games.map(g => `<div class="row between" style="padding:8px 0;border-top:1px solid #eef1f6"><div><b class="num">${g.code}</b> <span class="muted small">${esc(g.name)} · ${new Date(g.created).toLocaleDateString('en-NZ')}</span></div><button class="btn sm ghost" data-resume="${g.code}">Open</button></div>`).join('') : '<div class="muted small">Games you create on this computer show up here.</div>'}
          <details class="more" style="margin-top:10px"><summary>On a different computer?</summary>
            <div class="field" style="margin-top:8px"><label>Game code</label><input class="input" id="rCode" maxlength="5" placeholder="ABCDE"></div>
            <div class="field" style="margin-top:8px"><label>Teacher resume key</label><input class="input" id="rKey" maxlength="12" placeholder="XXXX-XXXX"></div>
            <button class="btn sm" id="rBtn" style="margin-top:10px">Continue game</button>
          </details>
        </div>
        <div class="card"><h3 style="margin-bottom:8px">How a round works</h3>
          <ol class="small" style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px">
            <li><b>News drops.</b> Students read Market Insights: headlines and key stats. Some are clues, some are misleading.</li>
            <li><b>Trading window.</b> Students buy and sell before the timer runs out, and predict the top riser.</li>
            <li><b>Reveal.</b> The event hits, prices move, and every move is explained. Then discuss.</li>
          </ol>
          <p class="small muted" style="margin-bottom:0">Prices and cash only change from this screen, so there are no codes to enter and no way to trade after seeing the result.</p>
        </div>
        ${be.mode === 'demo' ? '<button class="btn ghost sm" id="wipeDemo">Clear all demo data</button>' : ''}
      </div>
    </div>
  </div>`;

  const helps = { easy: 'Clear hints, rarely misleading.', medium: 'Some misleading headlines and false leads.', hard: 'Cryptic clues, more red herrings, wilder data.' };
  const setHelp = () => ($('#diffHelp').textContent = helps[$('#sDiff .on').dataset.v]);
  setHelp();
  $$('#sDiff button').forEach(b => b.onclick = () => { $$('#sDiff button').forEach(x => x.classList.remove('on')); b.classList.add('on'); setHelp(); });
  $$('#presets .preset').forEach(b => b.onclick = () => {
    $$('#presets .preset').forEach(x => x.classList.remove('on')); b.classList.add('on');
    const p = E.PRESETS[b.dataset.preset];
    $('#sRounds').value = p.rounds; $('#sTimer').value = p.timer; tl(); $('#sTeach').value = p.teaching;
  });
  const tl = () => ($('#sTimerLbl').textContent = fmtSecs($('#sTimer').value));
  $('#sTimer').oninput = tl;
  $$('[data-resume]').forEach(b => b.onclick = () => resume(b.dataset.resume));
  $('#rBtn').onclick = () => resume($('#rCode').value.trim().toUpperCase(), $('#rKey').value.trim().toUpperCase());
  $('#createBtn').onclick = () => {
    const preset = $('#presets .on').dataset.preset;
    const st = {
      ...E.defaultSettings(preset),
      marketName: $('#sName').value.trim() || 'Shirley Stock Exchange',
      difficulty: $('#sDiff .on').dataset.v,
      rounds: clampInt($('#sRounds').value, 2, 40, 10), timer: clampInt($('#sTimer').value, 15, 300, 75),
      teaching: $('#sTeach').value, startCash: clampInt($('#sCash').value, 100, 1e7, 1000), startPrice: clampInt($('#sPrice').value, 1, 10000, 50),
      fee: $('#sFee').value, volatility: $('#sVol').value, dividends: $('#sDiv').checked, predictions: $('#sPred').checked,
    };
    st.predictionBonus = Math.max(5, Math.round(st.startCash * 0.02));
    createGame(st);
  };
  const w = $('#wipeDemo'); if (w) w.onclick = () => { if (confirm('Delete all demo games on this computer?')) { resetDemoData(); saveMyGames(myGames().filter(g => g.mode !== 'demo')); renderHome(); } };
}
const fmtSecs = v => { v = Number(v); const m = Math.floor(v / 60), x = v % 60; return m ? `${m} min${x ? ` ${x}s` : ''}` : `${x} seconds`; };
const clampInt = (v, a, b, d) => { const n = parseInt(v, 10); return isNaN(n) ? d : Math.max(a, Math.min(b, n)); };

async function createGame(settings) {
  if (busy) return; busy = true;
  try {
    let c;
    for (let i = 0; i < 8; i++) { c = randCode(5); if (!(await be.get(`games/${c}/meta`))) break; }
    code = c;
    const key = randCode(4) + '-' + randCode(4);
    const market = E.initialMarketState(settings);
    await be.set(G('meta/teacher'), uid);
    await be.set(G('meta/created'), be.now());
    await be.set(`keys/${code}/${key}`, true);
    await be.set(G('private'), { settings, market, plan: null });
    await be.set(G('public'), {
      marketName: settings.marketName, phase: 'lobby', round: 0, roundId: 'r0', tradeEndsAt: 0,
      settings: { rounds: settings.rounds, timer: settings.timer, teaching: settings.teaching, difficulty: settings.difficulty, fee: settings.fee, dividends: settings.dividends, predictions: settings.predictions, predictionBonus: settings.predictionBonus, startCash: settings.startCash, divEvery: settings.divEvery },
      prices: market.prices, startPrices: market.startPrices, lastChange: null,
      history: { r0: { prices: market.prices, index: 1000 } }, playerCount: 0,
    });
    saveMyGames([{ code, key, name: settings.marketName, created: Date.now(), mode: be.mode }, ...myGames()]);
    busy = false;
    await enterGame();
    modal(`<h2>Game created</h2><p>Your teacher resume key is <b class="num" style="font-size:20px">${key}</b></p><p class="small muted">This computer will remember the game. If you want to continue on a <b>different</b> computer (for example, next lesson in another room), you'll need the game code <b>${code}</b> and this key. Write them down.</p>`);
  } catch (e) { busy = false; toast('Could not create game: ' + e.message, 'err'); console.error(e); }
}

async function resume(c, key) {
  if (!c) return;
  code = c;
  const meta = await be.get(G('meta'));
  if (!meta) { toast('No game found with code ' + c, 'err'); return renderHome(); }
  if (meta.teacher !== uid) {
    key = key || (myGames().find(g => g.code === c) || {}).key;
    if (!key) { renderHome(); toast('Enter the teacher resume key for that game.', 'err'); return; }
    try { await be.set(`claims/${code}/${uid}`, key); await be.set(G('meta/teacher'), uid); }
    catch (e) { toast('That resume key did not work.', 'err'); return renderHome(); }
    if (!myGames().some(g => g.code === c)) saveMyGames([{ code: c, key, name: 'Game ' + c, created: Date.now(), mode: be.mode }, ...myGames()]);
  }
  await enterGame();
}

// ============================================================
//  GAME
// ============================================================
function normMarket(m, s) {
  m.changes = m.changes || {}; IND_IDS.forEach(id => (m.changes[id] = m.changes[id] || []));
  ['used', 'usedArcs', 'usedNoise', 'conceptsShown', 'promptsUsed'].forEach(k => (m[k] = m[k] || []));
  m.pendingArc = m.pendingArc || null; m.conceptCount = m.conceptCount || 0;
  return m;
}
function normPlayer(p) {
  ['holdings', 'spent', 'received'].forEach(k => { p[k] = p[k] || {}; IND_IDS.forEach(id => (p[k][id] = p[k][id] || 0)); });
  p.values = p.values || {}; p.divScores = p.divScores || {}; p.roundLog = p.roundLog || {}; p.tradeLog = p.tradeLog || {};
  ['fees', 'dividends', 'bonus', 'predHits', 'predTries', 'trades'].forEach(k => (p[k] = p[k] || 0));
  return p;
}

async function enterGame() {
  priv = await be.get(G('private'));
  if (!priv) { toast('Could not load this game (are you the teacher?).', 'err'); return renderHome(); }
  priv.market = normMarket(priv.market, priv.settings);
  players = await be.get(G('players')) || {};
  Object.values(players).forEach(normPlayer);
  history.replaceState(null, '', location.pathname + (isDemo() ? '?demo=1&' : '?') + 'code=' + code);
  unsub.forEach(f => f && f()); unsub = [];
  unsub.push(be.on(G('public'), v => { const first = !pub; pub = v; if (pub) { watchOrders(); render(first); } }));
  unsub.push(be.on(G('joins'), v => { joins = v || {}; handleJoins(); }));
  unsub.push(be.on(G('rejoin'), v => handleRejoin(v || {})));
  setInterval(tick, 250);
}

function watchOrders() {
  if (orderRound === pub.roundId) return;
  orderUnsub && orderUnsub();
  orderRound = pub.roundId;
  orderUnsub = be.on(G('orders/' + orderRound), v => {
    if (!v) return;
    for (const [u, os] of Object.entries(v)) for (const [oid, o] of Object.entries(os || {})) {
      const k = orderRound + u + oid; if (seen.has(k)) continue; seen.add(k);
      const round = orderRound;
      queue = queue.then(() => processOrder(round, u, oid, o)).catch(e => console.error(e));
    }
  });
}

async function processOrder(round, u, oid, o) {
  const p = players[u];
  let res;
  const late = pub.phase !== 'trading' || pub.roundId !== round || be.now() > pub.tradeEndsAt + 2000;
  if (!p) res = { ok: false, msg: 'You are not in this game.' };
  else if (late) res = { ok: false, msg: 'Trading is closed for this round.' };
  else res = E.executeOrder(p, o, pub.prices, priv.settings);
  const upd = { [`orders/${round}/${u}/${oid}`]: null };
  if (p) {
    if (res.ok) { const r = pub.round; (p.tradeLog[rid(r)] = p.tradeLog[rid(r)] || []).push({ ind: o.ind, qty: Math.trunc(o.qty), price: pub.prices[o.ind] }); }
    p.lastResult = { oid, ok: res.ok, msg: res.msg, at: be.now() };
    upd[`players/${u}`] = p;
  }
  await be.update(`games/${code}`, upd);
  scheduleLeaderboard();
}

function scheduleLeaderboard() { if (lbTimer) return; lbTimer = setTimeout(() => { lbTimer = null; publishLeaderboard(); }, 1200); }
function ranking(prices = pub.prices) {
  return Object.entries(players).map(([u, p]) => ({ u, name: p.name, value: E.portfolioValue(p, prices) })).sort((a, b) => b.value - a.value);
}
async function publishLeaderboard(extra = {}) {
  const rk = ranking();
  const upd = { 'public/leaderboard': rk.slice(0, 5).map(r => ({ name: r.name, value: r.value })), 'public/playerCount': rk.length, ...extra };
  rk.forEach((r, i) => (upd[`players/${r.u}/rank`] = { rank: i + 1, of: rk.length }));
  await be.update(`games/${code}`, upd);
}

async function handleJoins() {
  const upd = {};
  const names = new Set(Object.values(players).map(p => p.name));
  for (const [u, j] of Object.entries(joins)) {
    if (j.kicked || players[u]) continue;
    const first = String(j.first || '').trim().replace(/[^\p{L}' -]/gu, '').slice(0, 20);
    const ini = String(j.initial || '').trim().replace(/[^\p{L}]/gu, '').slice(0, 1).toUpperCase();
    if (!first) continue;
    let name = `${first[0].toUpperCase()}${first.slice(1)} ${ini}${ini ? '.' : ''}`.trim(), n = 2;
    while (names.has(name)) name = `${first} ${ini}. (${n++})`;
    names.add(name);
    players[u] = normPlayer(E.newPlayer(name, priv.settings, pub?.round || 0));
    upd[`players/${u}`] = players[u];
  }
  if (Object.keys(upd).length) { await be.update(`games/${code}`, upd); scheduleLeaderboard(); if (pub && pub.phase === 'lobby') render(); }
}

async function handleRejoin(all) {
  for (const [u, reqs] of Object.entries(all)) for (const [r, q] of Object.entries(reqs || {})) {
    if (q.status) continue;
    const match = Object.entries(joins).find(([ou, j]) => !j.kicked && j.pin === q.pin &&
      String(j.first).trim().toLowerCase() === String(q.first).trim().toLowerCase() &&
      String(j.initial).trim().toLowerCase() === String(q.initial).trim().toLowerCase());
    const upd = {};
    if (match && players[match[0]] && match[0] !== u) {
      const [old] = match;
      players[u] = players[old]; delete players[old];
      upd[`players/${old}`] = null; upd[`players/${u}`] = players[u];
      upd[`joins/${u}`] = { ...joins[old] }; upd[`joins/${old}`] = null;
      upd[`rejoin/${u}/${r}/status`] = 'ok';
    } else if (match && match[0] === u) upd[`rejoin/${u}/${r}/status`] = 'ok';
    else upd[`rejoin/${u}/${r}/status`] = 'nomatch';
    await be.update(`games/${code}`, upd);
  }
}

async function kick(u) {
  const p = players[u]; if (!p || !confirm(`Remove ${p.name} from the game?`)) return;
  delete players[u];
  await be.update(`games/${code}`, { [`players/${u}`]: null, [`joins/${u}/kicked`]: true, [`public/kicked/${u}`]: true });
  publishLeaderboard(); render();
}

// ---------------- phase actions ----------------
async function action(fn) {
  if (busy) return; busy = true;
  $$('[data-act]').forEach(b => (b.disabled = true));
  try { await fn(); } catch (e) { console.error(e); toast('Something went wrong: ' + e.message, 'err'); }
  busy = false;
  $$('[data-act]').forEach(b => (b.disabled = false));
}

async function startRound() {
  const plan = E.generatePlan(priv.market, priv.settings);
  priv.plan = plan;
  await be.set(G('private/plan'), plan);
  await be.update(G('public'), {
    phase: 'trading', round: plan.round, roundId: rid(plan.round),
    tradeEndsAt: be.now() + priv.settings.timer * 1000, tradeDuration: priv.settings.timer * 1000,
    insights: E.publicInsights(plan),
  });
}

async function lockTrading() { await be.update(G('public'), { phase: 'locked', tradeEndsAt: Math.min(pub.tradeEndsAt, be.now()) }); }
async function addTime(s) {
  const end = Math.max(pub.tradeEndsAt, be.now()) + s * 1000;
  await be.update(G('public'), { tradeEndsAt: end, tradeDuration: Math.max(pub.tradeDuration || 0, end - (pub.tradeEndsAt - (pub.tradeDuration || priv.settings.timer * 1000))) });
}
async function setTimer(secs) {
  priv.settings.timer = Math.max(15, Math.min(300, secs));
  await be.update(`games/${code}`, { 'private/settings/timer': priv.settings.timer, 'public/settings/timer': priv.settings.timer });
  render();
}
const timerControl = label => `<div class="card"><div class="row between"><b>${icon('clock', 16)} ${label}</b>
  <div class="row" style="gap:6px"><button class="btn sm ghost" data-timer="-15">−15s</button><b class="num" style="min-width:86px;text-align:center">${fmtSecs(priv.settings.timer)}</b><button class="btn sm ghost" data-timer="15">+15s</button></div></div></div>`;

async function reveal() {
  if (pub.phase === 'trading') await lockTrading();
  await new Promise(r => setTimeout(r, 400));
  await queue;
  const plan = priv.plan || await be.get(G('private/plan'));
  const s = priv.settings;
  const { newState, result } = E.applyPlan(priv.market, plan, s);
  const r = plan.round, prices = newState.prices;
  const preds = s.predictions ? (await be.get(G('predictions/' + rid(r))) || {}) : {};
  let predHits = 0, predCount = 0;
  const divPerShare = {};
  if (result.dividendRound) INDUSTRIES.forEach(i => { if (i.divYield) divPerShare[i.id] = Math.round(prices[i.id] * i.divYield) / 100; });
  for (const [u, p] of Object.entries(players)) {
    const before = E.portfolioValue(p, pub.prices);
    const log = { before };
    const pr = preds[u];
    if (pr && IND[pr]) {
      predCount++; p.predTries++;
      const hit = pr === result.topRiser;
      const b = hit ? s.predictionBonus : result.changes[pr].pct > 0 ? Math.round(s.predictionBonus / 4) : 0;
      if (hit) { p.predHits++; predHits++; }
      p.bonus += b; p.cash = E.r2(p.cash + b);
      Object.assign(log, { pred: pr, hit, bonus: b });
    }
    if (result.dividendRound) {
      let d = 0;
      IND_IDS.forEach(id => { const x = E.r2((p.holdings[id] || 0) * (divPerShare[id] || 0)); if (x) { d += x; p.received[id] = E.r2(p.received[id] + x); } });
      d = E.r2(d); if (d) { p.cash = E.r2(p.cash + d); p.dividends = E.r2(p.dividends + d); log.div = d; }
    }
    p.values[r] = E.portfolioValue(p, prices);
    p.divScores[r] = E.diversification(p, prices);
    log.after = p.values[r];
    p.roundLog[rid(r)] = log;
  }
  result.dividends = result.dividendRound ? divPerShare : null;
  result.predictions = { count: predCount, hits: predHits };
  priv.market = newState; priv.plan = null;
  const lastChange = Object.fromEntries(IND_IDS.map(id => [id, result.changes[id].pct]));
  const upd = {
    'private/market': newState, 'private/plan': null,
    'public/prices': prices, 'public/lastChange': lastChange,
    [`public/history/${rid(r)}`]: { prices, index: result.index },
    [`public/results/${rid(r)}`]: result,
    'public/phase': 'reveal',
  };
  Object.entries(players).forEach(([u, p]) => (upd[`players/${u}`] = p));
  await be.update(`games/${code}`, upd);
  tab = 'why';
  await publishLeaderboard();
}

async function finish() {
  const s = priv.settings, prices = pub.prices;
  const bench = E.benchmarkValue(s.startCash, pub.startPrices, prices);
  const rk = ranking();
  const final = rk.map((r, i) => {
    const p = players[r.u];
    const ds = Object.values(p.divScores || {}).filter(x => x != null);
    return { rank: i + 1, name: p.name, value: r.value, ret: E.r1((r.value - s.startCash) / s.startCash * 100), beat: r.value > bench,
      fees: p.fees, divs: p.dividends, bonus: p.bonus, preds: `${p.predHits}/${p.predTries}`, trades: p.trades,
      diversity: ds.length ? Math.round(ds.reduce((a, b) => a + b, 0) / ds.length) : 0 };
  });
  const held = Object.fromEntries(IND_IDS.map(id => [id, 0]));
  Object.values(players).forEach(p => IND_IDS.forEach(id => (held[id] += p.holdings[id] * prices[id])));
  const best = IND_IDS.slice().sort((a, b) => prices[b] / pub.startPrices[b] - prices[a] / pub.startPrices[a]);
  const classStats = {
    bench, avgRet: final.length ? E.r1(final.reduce((s2, f) => s2 + f.ret, 0) / final.length) : 0,
    beat: final.filter(f => f.beat).length, n: final.length,
    fees: E.r2(final.reduce((s2, f) => s2 + f.fees, 0)), divs: E.r2(final.reduce((s2, f) => s2 + f.divs, 0)),
    bestInd: best[0], worstInd: best[best.length - 1],
    popular: IND_IDS.slice().sort((a, b) => held[b] - held[a])[0],
  };
  const upd = { 'public/final': final, 'public/classStats': classStats, 'public/phase': 'ended' };
  rk.forEach((r, i) => (upd[`players/${r.u}/final`] = { rank: i + 1, of: rk.length, bench }));
  await be.update(`games/${code}`, upd);
}

function tick() {
  if (!pub) return;
  if (pub.phase === 'trading') {
    const left = Math.max(0, pub.tradeEndsAt - be.now());
    const t = $('#timer'), bar = $('#tbar');
    if (t) { t.textContent = fmtTime(left); t.classList.toggle('low', left < 10000); }
    if (bar) bar.style.width = Math.min(100, 100 * left / (pub.tradeDuration || priv.settings.timer * 1000)) + '%';
    if (left <= 0 && !locking) { locking = true; lockTrading().finally(() => (locking = false)); }
  }
}
const fmtTime = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// ============================================================
//  RENDER
// ============================================================
function render(first) {
  const s = priv.settings;
  const top = `
  <header class="topbar"><div class="topbar-inner">
    <div class="brand"><div class="logo">SSX</div>${esc(pub.marketName)}</div>
    <span class="pill">${icon('users', 14)} ${Object.keys(players).length} ${Object.keys(players).length === 1 ? "student" : "students"}</span>
    <div class="spacer"></div>
    ${be.mode === 'demo' ? '<span class="pill gold">Demo</span>' : ''}
    <span class="pill">Round ${pub.round} / ${s.rounds}</span>
    <span class="pill">${phaseLabel(pub.phase)}</span>
    <span class="pill gold code" title="Game code">${code}</span>
  </div>
  ${pub.phase !== 'lobby' ? `<div class="ticker">${tickerHTML(pub.prices, pub.lastChange)}</div>` : ''}
  </header>`;
  let body = '';
  if (pub.phase === 'lobby') body = lobbyView();
  else if (pub.phase === 'trading' || pub.phase === 'locked') body = tradingView();
  else if (pub.phase === 'reveal') body = revealView();
  else if (pub.phase === 'ended') body = endView();
  app.innerHTML = top + `<div class="wrap">${body}</div>`;
  bind();
  tick();
  if (pub.phase === 'lobby') drawQR();
}

function board(showChange = true) {
  const hist = byRound(pub.history);
  return `<div class="board">${IND_IDS.map(id => industryCard(id, pub.prices[id], showChange && pub.lastChange ? pub.lastChange[id] : null, hist.map(([, h]) => h.prices[id]))).join('')}</div>`;
}

function top5(dark = true) {
  const lb = pub.leaderboard || [];
  return `<div class="card ${dark ? 'navy' : ''}"><div class="card-h"><h3>${icon('trophy')} Top 5</h3><span class="muted small">of ${pub.playerCount || 0}</span></div>
    ${lb.length ? `<div class="lb">${lb.map((r, i) => `<div class="lb-row"><span class="rk">${i + 1}</span><span class="nm">${esc(r.name)}</span><span class="num">${money0(r.value)}</span></div>`).join('')}</div>` : '<div class="muted small">No students yet.</div>'}
  </div>`;
}

function lobbyView() {
  const url = studentURL(code);
  const names = Object.entries(players);
  return `
  <div class="grid cols-main">
    <div class="card accent">
      <div class="row between"><div>
        <div class="section-title">Students go to</div>
        <div style="font-weight:700;font-size:18px;word-break:break-all"><a href="${esc(url)}" target="_blank">${esc(url.replace(/\?.*/, ''))}</a></div>
        <div class="section-title" style="margin-top:16px">and enter code</div>
        <div class="bigcode">${code}</div>
      </div><div id="qr" style="padding:8px;background:#fff;border-radius:12px"></div></div>
      <div style="height:18px"></div>
      <div class="section-title">Joined (${names.length})</div>
      <div class="names">${names.length ? names.map(([u, p]) => `<span class="name-chip">${esc(p.name)}<button title="Remove" data-kick="${u}">×</button></span>`).join('') : '<span class="muted">Waiting for students…</span>'}</div>
    </div>
    <div class="stack">
      <div class="card">
        <h3 style="margin-bottom:10px">Game settings</h3>
        <div class="kv">
          <span>Length</span><b>${priv.settings.rounds} rounds</b>
          <span>News</span><b>${cap(priv.settings.difficulty)}</b>
          <span>Teaching moments</span><b>${cap(priv.settings.teaching)}</b>
          <span>Starting cash</span><b>${money0(priv.settings.startCash)}</b>
          <span>Fees</span><b>${E.FEE_LEVELS[priv.settings.fee].label}</b>
          <span>Dividends</span><b>${priv.settings.dividends ? 'Yes' : 'No'}</b>
          <span>Prediction bonus</span><b>${priv.settings.predictions ? money0(priv.settings.predictionBonus) : 'Off'}</b>
        </div>
      </div>
      ${timerControl('Trading time')}
      <button class="btn gold lg block" data-act="start">${icon('chart')} Open round 1</button>
      <p class="small muted" style="margin:0">Students can still join after the game starts. They begin with the starting cash.</p>
      ${be.mode === 'demo' ? `<a class="btn ghost block" id="openStudent" href="${esc(url)}" target="_blank" rel="noopener">Open a student tab (demo)</a>
      <p class="tiny muted" style="margin:0">Nothing opened? Open <b>student.html</b> from the same folder as this page and type the code <b>${code}</b>.</p>` : ''}
      <button class="btn ghost sm" id="homeBtn">← All games</button>
    </div>
  </div>`;
}

function tradingView() {
  const trading = pub.phase === 'trading';
  return `
  <div class="phase ${pub.phase}" style="margin-bottom:16px">
    ${trading ? `<span class="big">Trading open</span><span class="timer" id="timer">0:00</span><div class="bar"><i id="tbar" style="width:100%"></i></div>
      <button class="btn sm ghost" data-act="add30">+30s</button><button class="btn sm ghost" data-act="add60">+1 min</button><button class="btn sm" data-act="lock">Close trading now</button>`
    : `<span class="big">Trading closed</span><span>Ready to reveal what happened in round ${pub.round}.</span><div class="spacer" style="flex:1"></div><button class="btn gold lg" data-act="reveal">Reveal round ${pub.round} →</button>`}
  </div>
  <div class="grid cols-main">
    <div class="stack">
      ${board()}
      <div class="card"><div class="card-h"><h2>${icon('news')} Market Insights · Round ${pub.round}</h2><button class="btn sm ghost" id="peek" title="Only you should see this">Peek (teacher only)</button></div>${insightsView(pub.insights)}</div>
    </div>
    <div class="stack">
      ${top5()}
      <div class="card"><h3 style="margin-bottom:8px">While students trade</h3>
        <ul class="small" style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px">
          <li>Read a headline aloud: is it good or bad news, and for <i>which</i> industry?</li>
          <li>Ask what a stat like the OCR or oil futures might mean.</li>
          ${priv.settings.predictions ? `<li>Remind students to <b>predict the top riser</b> (${money0(priv.settings.predictionBonus)} bonus).</li>` : ''}
        </ul></div>
      ${timerControl('Trading time (next rounds)')}
      ${pub.round > 0 ? '<button class="btn ghost sm" data-act="finish">End game early</button>' : ''}
    </div>
  </div>`;
}

function revealView() {
  const res = pub.results?.[rid(pub.round)];
  if (!res) return '<div class="empty">Loading…</div>';
  const s = priv.settings, last = pub.round >= s.rounds;
  const top = IND[res.topRiser], bot = IND[res.topFaller];
  return `
  <div class="event" style="margin-bottom:16px">
    <div class="eyebrow">Round ${res.round} · What happened</div>
    <h2>${esc(res.title)}</h2>
    ${res.minor ? `<div class="sub">Also: ${esc(res.minor)}</div>` : ''}
    ${res.arc ? `<div class="sub">Remember the rumour: “${esc(res.arc)}”</div>` : ''}
    <div class="row" style="margin-top:12px">
      <span class="chip up">Top riser: ${top.name} ${pct(res.changes[res.topRiser].pct)}</span>
      <span class="chip down">Biggest fall: ${bot.name} ${pct(res.changes[res.topFaller].pct)}</span>
      <span class="chip gold">Market index ${res.index}</span>
      ${res.dividends ? `<span class="chip blue">Dividends paid</span>` : ''}
    </div>
  </div>
  <div class="grid cols-main">
    <div class="stack">
      ${board()}
      <div class="card">
        <div class="tabs">
          ${[['why', 'Why prices moved'], ['news', 'News check'], ['econ', 'Economy'], ['chart', 'Chart']].map(([k, l]) => `<button class="tab ${tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}
        </div>
        ${tab === 'why' ? whyView(res) : ''}
        ${tab === 'news' ? `<p class="small muted" style="margin-top:0">Which headlines were real clues and which were traps?</p>${newsList(res.headlineCheck, true)}` : ''}
        ${tab === 'econ' ? econSummary(res) + (res.dividends ? `<div class="small" style="padding:4px 0"><b>Dividends paid per share:</b> ${Object.entries(res.dividends).map(([id, d]) => `${IND[id].name} ${money(d)}`).join(' · ')}</div>` : '') : ''}
        ${tab === 'chart' ? priceChart(pub) : ''}
      </div>
    </div>
    <div class="stack">
      ${last ? `<button class="btn gold lg block" data-act="finish">${icon('trophy')} Finish and show results</button>` : `<button class="btn gold lg block" data-act="start">Open round ${pub.round + 1} →</button>${timerControl('Next round\'s trading time')}`}
      ${res.prompt ? `<div class="prompt"><div class="eyebrow">${icon('chat', 13)} Pause and discuss</div><p>${esc(res.prompt)}</p></div>` : ''}
      ${(res.concepts || []).map(conceptCard).join('')}
      ${s.predictions ? `<div class="card"><div class="row between"><b>${icon('target', 16)} Predictions</b><span class="chip up">${res.predictions?.hits || 0} correct</span></div><div class="small muted" style="margin-top:6px">${res.predictions?.count || 0} students predicted. The top riser was <b>${top.name}</b>.</div></div>` : ''}
      ${top5()}
    </div>
  </div>`;
}

function endView() {
  const f = pub.final || [], cs = pub.classStats || {};
  const s = priv.settings;
  return `
  <div class="event" style="margin-bottom:16px"><div class="eyebrow">Game over</div><h2>Final results</h2>
    <div class="row" style="margin-top:12px"><span class="chip gold">Market index ${byRound(pub.history).slice(-1)[0]?.[1].index}</span><span class="chip">Buy-and-hold benchmark: ${money0(cs.bench || 0)}</span></div></div>
  <div class="grid cols-main">
    <div class="stack">
      <div class="card"><div class="card-h"><h2>${icon('trophy')} Whole class</h2><button class="btn sm ghost" id="csv">Download results (CSV)</button></div>
        <div style="overflow-x:auto"><table class="t"><thead><tr><th>#</th><th>Name</th><th class="r">Final value</th><th class="r">Return</th><th>Beat market?</th><th class="r">Fees</th><th class="r">Dividends</th><th class="r">Predictions</th><th class="r">Spread</th></tr></thead>
        <tbody>${f.map(r => `<tr><td><b>${r.rank}</b></td><td>${esc(r.name)}</td><td class="r num"><b>${money(r.value)}</b></td><td class="r num ${cls(r.ret)}">${pct(r.ret)}</td><td>${r.beat ? '<span class="chip up">Yes</span>' : '<span class="chip">No</span>'}</td><td class="r num">${money(r.fees)}</td><td class="r num">${money(r.divs)}</td><td class="r num">${r.preds}</td><td class="r num">${r.diversity}</td></tr>`).join('') || '<tr><td colspan="9" class="muted">No players</td></tr>'}</tbody></table></div>
      </div>
      <div class="card"><h3 style="margin-bottom:10px">${icon('chart')} The whole game</h3>${priceChart(pub)}</div>
    </div>
    <div class="stack">
      <div class="card navy"><h3 style="margin-bottom:10px">Class snapshot</h3><div class="kv" style="color:#fff">
        <span class="muted">Average return</span><b>${pct(cs.avgRet || 0)}</b>
        <span class="muted">Beat buy-and-hold</span><b>${cs.beat || 0} of ${cs.n || 0}</b>
        <span class="muted">Best industry</span><b>${cs.bestInd ? IND[cs.bestInd].name : '-'}</b>
        <span class="muted">Worst industry</span><b>${cs.worstInd ? IND[cs.worstInd].name : '-'}</b>
        <span class="muted">Most owned at the end</span><b>${cs.popular ? IND[cs.popular].name : '-'}</b>
        <span class="muted">Total fees paid</span><b>${money(cs.fees || 0)}</b>
        <span class="muted">Total dividends</span><b>${money(cs.divs || 0)}</b>
      </div></div>
      <div class="prompt"><div class="eyebrow">Debrief questions</div>
        <ol style="margin:10px 0 0;padding-left:20px;display:flex;flex-direction:column;gap:8px;font-size:16px">
          <li>The buy-and-hold investor did nothing all game and finished with ${money0(cs.bench || 0)}. How many of us beat them? Why is that hard?</li>
          <li>Which headline fooled the most people?</li>
          <li>Did the top 5 take bigger risks than everyone else?</li>
          <li>Real investors pay fees. How much did trading cost the class?</li>
        </ol></div>
      <div class="card"><h3 style="margin-bottom:8px">Student reflection</h3><p class="small muted" style="margin-top:0">Students see these on their own screens with their personal results.</p><ul class="small" style="padding-left:18px;margin:0">${REFLECTION_QUESTIONS.slice(0, 5).map(q => `<li>${esc(q)}</li>`).join('')}</ul></div>
      <button class="btn ghost" id="homeBtn">← Start another game</button>
    </div>
  </div>`;
}

const cap = s => s[0].toUpperCase() + s.slice(1);

function bind() {
  $$('[data-act]').forEach(b => b.onclick = () => {
    const a = b.dataset.act;
    if (a === 'start') action(startRound);
    if (a === 'lock') action(lockTrading);
    if (a === 'add30') action(() => addTime(30));
    if (a === 'add60') action(() => addTime(60));
    if (a === 'reveal') action(reveal);
    if (a === 'finish') { if (pub.round < priv.settings.rounds && !confirm('End the game now and show final results?')) return; action(async () => { if (pub.phase === 'trading' || pub.phase === 'locked') await reveal(); await finish(); }); }
  });
  $$('[data-timer]').forEach(b => b.onclick = () => setTimer(priv.settings.timer + Number(b.dataset.timer)));
  $$('[data-kick]').forEach(b => b.onclick = () => kick(b.dataset.kick));
  $$('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; render(); });
  const h = $('#homeBtn'); if (h) h.onclick = () => { location.href = location.pathname + (isDemo() ? '?demo=1' : ''); };
    const pk = $('#peek'); if (pk) pk.onclick = peek;
  const c = $('#csv'); if (c) c.onclick = exportCSV;
}

function peek() {
  const p = priv.plan; if (!p) return;
  const lines = p.headlines.map(h => `<li><b>${esc({ direct: 'Hint', cryptic: 'Hidden hint', misleading: 'MISLEADING', noise: 'Noise', decoy: 'False lead', developing: 'Rumour for next round', analyst: 'Fair analyst hint', opinion: 'Just opinion' }[h.kind])}:</b> ${esc(h.text)}</li>`).join('');
  modal(`<div class="banner">Teacher only: don't project this!</div><h3>Coming up: ${esc(p.main.title)}</h3>${p.minor ? `<div class="small">Also: ${esc(p.minor.title)}</div>` : ''}
    <div class="small">${IND_IDS.map(id => `${IND[id].name} <b class="${cls(p.pct[id])}">${pct(p.pct[id])}</b>`).join(' · ')}</div>
    <ul class="small" style="padding-left:18px">${lines}</ul>`, { closeLabel: 'Hide' });
}

async function exportCSV() {
  const journal = await be.get(G('journal')) || {};
  const rows = [['Rank', 'Name', 'Final value', 'Return %', 'Beat market', 'Fees', 'Dividends', 'Prediction bonus', 'Predictions', 'Trades', 'Avg diversification', 'Journal']];
  (pub.final || []).forEach(f => {
    const u = Object.keys(players).find(k => players[k].name === f.name);
    const j = byRound(journal).map(([r, v]) => v[u] ? `R${r}: ${v[u]}` : '').filter(Boolean).join(' | ');
    rows.push([f.rank, f.name, f.value, f.ret, f.beat ? 'Yes' : 'No', f.fees, f.divs, f.bonus, f.preds, f.trades, f.diversity, j]);
  });
  const csv = rows.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `SSX-results-${code}.csv`; a.click();
}

function drawQR() {
  const el = $('#qr'); if (!el) return;
  const go = () => { try { el.innerHTML = ''; new window.QRCode(el, { text: studentURL(code), width: 150, height: 150, colorDark: '#0a1f44' }); } catch (e) { el.remove(); } };
  if (window.QRCode) return go();
  const sc = document.createElement('script');
  sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
  sc.onload = go; sc.onerror = () => el.remove();
  document.head.appendChild(sc);
}
