import { createBackend, isDemo } from './backend.js';
import { INDUSTRIES, IND, IND_IDS, CONCEPTS, REFLECTION_QUESTIONS } from './content.js';
import * as E from './engine.js';
import {
  $, $$, esc, money, money0, pct, cls, arrow, icon, indIcon, insightsView, newsList, whyView, econSummary,
  conceptCard, lineChart, legend, priceChart, modal, toast, tickerHTML, phaseLabel, byRound, sparkline,
} from './ui.js';

const app = $('#app');
let be, uid, code, pub = null, me = null, joined = false;
let tab = 'trade', viewRound = null, myPred = null, predRound = null;
let unsub = [], lastOid = null, renderedPhaseKey = '', timeUp = false, jDraft = null, jRound = null;
const qty = Object.fromEntries(IND_IDS.map(id => [id, 1]));
const G = p => `games/${code}/${p}`;
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(`ssx-${code}-${k}`)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(`ssx-${code}-${k}`, JSON.stringify(v)); } catch (e) {} },
};

(async function start() {
  app.innerHTML = '<div class="wrap"><div class="empty">Connecting…</div></div>';
  try { be = await createBackend('student'); uid = be.uid; }
  catch (e) { app.innerHTML = `<div class="wrap"><div class="card"><h2>Could not connect</h2><p class="muted">${esc(e.message)}</p><p>Ask your teacher to check the game link.</p></div></div>`; return; }
  const c = new URLSearchParams(location.search).get('code');
  if (c) openGame(c.toUpperCase()); else renderCodeEntry();
  setInterval(tick, 250);
})();

// ============================================================
//  JOIN
// ============================================================
function shell(inner) {
  return `<header class="topbar"><div class="topbar-inner"><div class="brand"><div class="logo">SSX</div>Share Market Game</div><div class="spacer"></div>${be.mode === 'demo' ? '<span class="pill gold">Demo</span>' : ''}</div></header>
  <div class="wrap" style="max-width:520px;padding-top:40px">${inner}</div>`;
}

function renderCodeEntry(err = '') {
  app.innerHTML = shell(`<div class="card accent">
    <h2 style="margin-bottom:6px">Join a game</h2><p class="muted" style="margin-top:0">Enter the code on your teacher's screen.</p>
    <input class="input code" id="code" maxlength="5" placeholder="ABCDE" autocomplete="off">
    ${err ? `<p class="small down">${esc(err)}</p>` : ''}
    <button class="btn gold lg block" id="go" style="margin-top:14px">Next</button></div>`);
  const go = () => openGame($('#code').value.trim().toUpperCase());
  $('#go').onclick = go; $('#code').onkeydown = e => { if (e.key === 'Enter') go(); }; $('#code').focus();
}

async function openGame(c) {
  if (!/^[A-Z0-9]{5}$/.test(c)) return renderCodeEntry('Codes are 5 letters/numbers.');
  code = c;
  const meta = await be.get(G('meta')).catch(() => null);
  if (!meta) return renderCodeEntry(`No game found with code ${c}.`);
  const u = new URL(location.href); u.searchParams.set('code', c); history.replaceState(null, '', u);
  unsub.forEach(f => f()); unsub = [];
  unsub.push(be.on(G('public'), v => { pub = v; onUpdate(); }));
  unsub.push(be.on(G('players/' + uid), v => {
    const had = !!me; me = v;
    if (me) { joined = true; if (me.lastResult && me.lastResult.oid === lastOid) { toast(me.lastResult.msg, me.lastResult.ok ? 'ok' : 'err'); lastOid = null; maybeTeach(); } }
    if (had && !me) joined = false;
    onUpdate();
  }));
}

function renderJoin(err = '', rejoin = false) {
  app.innerHTML = shell(`<div class="card accent">
    <div class="row between"><h2>${rejoin ? 'Rejoin' : 'Join'} ${esc(pub?.marketName || '')}</h2><span class="pill gold code">${code}</span></div>
    <p class="muted" style="margin-top:6px">${rejoin ? 'Use the same name and PIN you joined with.' : 'Use your real first name so your teacher knows who you are.'}</p>
    <div class="grid" style="grid-template-columns:1fr 90px;gap:10px">
      <div class="field"><label>First name</label><input class="input" id="first" maxlength="20" autocomplete="given-name"></div>
      <div class="field"><label>Last initial</label><input class="input" id="ini" maxlength="1" style="text-transform:uppercase;text-align:center"></div>
    </div>
    <div class="field" style="margin-top:10px"><label>${rejoin ? 'Your 4-digit PIN' : 'Make up a 4-digit PIN'}</label><input class="input" id="pin" maxlength="4" inputmode="numeric" placeholder="e.g. 4821">
      ${rejoin ? '' : '<span class="tiny muted">You only need this if you switch devices. Don\'t forget it!</span>'}</div>
    ${err ? `<p class="small down">${esc(err)}</p>` : ''}
    <button class="btn gold lg block" id="join" style="margin-top:14px">${rejoin ? 'Rejoin game' : 'Join game'}</button>
    <p class="small" style="text-align:center;margin-bottom:0"><a href="#" id="switch">${rejoin ? 'New player? Join instead' : 'Already playing on another device? Rejoin'}</a></p>
  </div>`);
  $('#switch').onclick = e => { e.preventDefault(); renderJoin('', !rejoin); };
  $('#join').onclick = async () => {
    const first = $('#first').value.trim(), initial = $('#ini').value.trim().toUpperCase(), pin = $('#pin').value.trim();
    if (!/^[\p{L}' -]{1,20}$/u.test(first)) return renderJoin('Please enter your first name (letters only).', rejoin);
    if (!/^\p{L}$/u.test(initial)) return renderJoin('Please enter the first letter of your last name.', rejoin);
    if (!/^\d{4}$/.test(pin)) return renderJoin('Your PIN must be 4 digits.', rejoin);
    $('#join').disabled = true;
    try {
      if (rejoin) {
        const r = await be.push(G('rejoin/' + uid), { first, initial, pin });
        const stop = be.on(G(`rejoin/${uid}/${r}/status`), st => {
          if (st === 'nomatch') { stop(); renderJoin('No match. Check your name and PIN, or ask your teacher.', true); }
          if (st === 'ok') stop();
        });
      } else await be.set(G('joins/' + uid), { first, initial, pin, at: be.now() });
      app.innerHTML = shell(`<div class="card" style="text-align:center"><h2>Hang tight…</h2><p class="muted">Waiting for your teacher's screen to let you in.</p></div>`);
    } catch (e) { renderJoin('Could not join: ' + e.message, rejoin); }
  };
}

// ============================================================
//  MAIN
// ============================================================
function onUpdate() {
  if (!pub) return;
  if (pub.kicked && pub.kicked[uid]) { app.innerHTML = shell('<div class="card"><h2>You have been removed from this game</h2><p class="muted">Talk to your teacher if this is a mistake.</p></div>'); return; }
  if (!me) { if (!joined && !$('#join') && !app.textContent.includes('Hang tight')) renderJoin(); else if (joined) app.innerHTML = shell('<div class="card"><h2>Playing somewhere else</h2><p class="muted">Your game has moved to another device.</p></div>'); return; }
  // new round → load my prediction
  if (pub.roundId !== predRound) { predRound = pub.roundId; myPred = null; timeUp = false; if (pub.phase === 'trading') be.get(G(`predictions/${pub.roundId}/${uid}`)).then(v => { myPred = v; render(); }).catch(() => {}); }
  // round result pop-up
  if (pub.phase === 'reveal' && (store.get('seen') || 0) < pub.round && me.roundLog?.['r' + pub.round]) { store.set('seen', pub.round); showRoundPopup(); }
  if (pub.phase === 'trading' && renderedPhaseKey !== 'trading' + pub.round) tab = tab === 'results' ? 'insights' : tab;
  if (pub.phase === 'reveal' && renderedPhaseKey !== 'reveal' + pub.round) { tab = 'results'; viewRound = null; }
  renderedPhaseKey = pub.phase + pub.round;
  render();
}

const value = () => E.portfolioValue(me, pub.prices);
const canTrade = () => pub.phase === 'trading' && !timeUp;
function render() {
  if (!pub || !me) return;
  const focus = document.activeElement?.id;
  const s = pub.settings;
  const v = value(), ret = (v - s.startCash) / s.startCash * 100;
  const rank = me.rank;
  app.innerHTML = `
  <header class="topbar"><div class="topbar-inner">
    <div class="brand"><div class="logo">SSX</div><span>${esc(pub.marketName)}</span></div>
    <span class="pill">${esc(me.name)}</span>
    <div class="spacer"></div>
    <span class="pill">Round ${pub.round} / ${s.rounds}</span>
    ${rank ? `<span class="pill gold">#${rank.rank} of ${rank.of}</span>` : ''}
    <div class="stat-top"><span class="lbl">Cash</span><span class="val num">${money(me.cash)}</span></div>
    <div class="stat-top"><span class="lbl">Total value</span><span class="val num">${money(v)} <span class="small ${cls(ret)}">${pct(ret)}</span></span></div>
  </div>${pub.phase !== 'lobby' ? `<div class="ticker">${tickerHTML(pub.prices, pub.lastChange)}</div>` : ''}</header>
  <div class="wrap">
    ${phaseBanner()}
    ${pub.phase === 'ended' ? debrief() : `
    <div class="tabs" style="margin-top:16px">
      ${[['trade', 'Trade', 'swap'], ['insights', 'Market Insights', 'news'], ['portfolio', 'My Portfolio', 'wallet'], ['results', 'Results', 'chart']].map(([k, l, ic]) =>
        `<button class="tab ${tab === k ? 'on' : ''}" data-tab="${k}">${icon(ic, 16)} ${l}${k === 'insights' && pub.phase === 'trading' && tab !== 'insights' ? '<span class="dot"></span>' : ''}</button>`).join('')}
    </div>
    ${tab === 'trade' ? tradeTab() : tab === 'insights' ? insightsTab() : tab === 'portfolio' ? portfolioTab() : resultsTab()}`}
  </div>`;
  bind();
  tick();
  if (focus && $('#' + focus)) $('#' + focus).focus();
}

function phaseBanner() {
  const p = pub.phase;
  if (p === 'lobby') return `<div class="phase lobby"><span class="big">You're in!</span><span>Waiting for your teacher to open round 1. Have a look around.</span></div>`;
  if (p === 'trading') return `<div class="phase ${timeUp ? 'locked' : 'trading'}"><span class="big">${timeUp ? 'Time\'s up' : `Round ${pub.round}: trading open`}</span><span class="timer" id="timer"></span><div class="bar"><i id="tbar"></i></div><span class="small">Read the news, then buy or sell before time runs out.</span></div>`;
  if (p === 'locked') return `<div class="phase locked"><span class="big">Trading closed</span><span>Watch the board: round ${pub.round} is about to be revealed…</span></div>`;
  if (p === 'reveal') return `<div class="phase reveal"><span class="big">Round ${pub.round} results</span><span>${esc(pub.results?.['r' + pub.round]?.title || '')}</span></div>`;
  return `<div class="phase ended"><span class="big">Game over!</span><span>Here's how you did.</span></div>`;
}

// ---------------- TRADE ----------------
function tradeTab() {
  const s = pub.settings, open = canTrade();
  const fee = E.FEE_LEVELS[s.fee];
  const hist = byRound(pub.history);
  const rows = IND_IDS.map(id => {
    const i = IND[id], price = pub.prices[id], own = me.holdings?.[id] || 0, q = qty[id] || 0;
    const cost = q * price, f = E.feeFor(cost, s);
    const maxBuy = Math.max(0, Math.floor(me.cash / (price * (1 + fee.pct / 100)) - (fee.min && fee.pct ? 0 : 0)));
    const lc = pub.lastChange?.[id];
    return `<div class="trade-row">
      <div class="row" style="flex-wrap:nowrap">${indIcon(id)}<div><b>${i.name}</b><div class="tiny muted">${lc == null ? i.blurb : `Last round <span class="${cls(lc)}">${arrow(lc)} ${pct(lc)}</span>`}${i.divYield ? ` · pays ${i.divYield}% dividend` : ''}</div></div></div>
      <div><div class="num" style="font-weight:800;font-size:18px">${money(price)}</div>${sparkline(hist.map(([, h]) => h.prices[id]), i.color, 80, 22).replace('class="spark"', '')}</div>
      <div><div class="tiny muted">You own</div><b class="num">${own}</b><div class="tiny muted num">${money(own * price)}</div></div>
      <div>
        <div class="qty">
          <button class="stepper" data-step="${id}" data-d="-1" ${open ? '' : 'disabled'}>−</button>
          <input class="input num" id="q-${id}" data-qty="${id}" type="number" min="1" value="${q}" ${open ? '' : 'disabled'}>
          <button class="stepper" data-step="${id}" data-d="1" ${open ? '' : 'disabled'}>+</button>
          <button class="btn buy sm" data-buy="${id}" ${open && q > 0 && cost + f <= me.cash + 1e-9 ? '' : 'disabled'}>Buy</button>
          <button class="btn sell sm" data-sell="${id}" ${open && q > 0 && q <= own ? '' : 'disabled'}>Sell</button>
        </div>
        <div class="tiny muted" style="margin-top:4px">${q > 0 ? `${q} × ${money(price)} = ${money(cost)}${f ? ` + ${money(f)} fee` : ''}` : ''} · <a href="#" data-max="${id}">max ${maxBuy}</a>${own ? ` · <a href="#" data-all="${id}">all ${own}</a>` : ''}</div>
      </div>
    </div>`;
  }).join('');
  const pred = s.predictions && pub.phase === 'trading' ? `
    <div class="card" style="margin-bottom:16px;border-left:4px solid var(--gold)">
      <div class="row between"><b>${icon('target', 16)} Prediction: which industry will rise the MOST this round?</b><span class="chip gold">${money0(s.predictionBonus)} bonus if right</span></div>
      <div class="pred" style="margin-top:10px">${IND_IDS.map(id => `<button data-pred="${id}" class="${myPred === id ? 'on' : ''}" ${open ? '' : 'disabled'}>${indIcon(id).replace('class="ico"', 'class="ico" style="width:22px;height:22px;--c:' + IND[id].color + '"')}${IND[id].name}</button>`).join('')}</div>
      <div class="tiny muted" style="margin-top:6px">${myPred ? `Your pick: <b>${IND[myPred].name}</b>. You can change it until trading closes.` : 'Use the Market Insights tab for clues. Smaller bonus if your pick rises but isn\'t the top riser.'}</div>
    </div>` : '';
  const journal = s.teaching === 'deep' && pub.round > 0 && pub.phase !== 'lobby' ? `
    <div class="card" style="margin-top:16px"><b>${icon('chat', 16)} Trade journal: round ${pub.round}</b>
      <p class="small muted" style="margin:4px 0 8px">In one sentence: why did you make (or not make) your trades this round? You'll compare this with what actually happened.</p>
      <div class="row" style="flex-wrap:nowrap"><input class="input" id="journal" maxlength="280" value="${esc(jRound === pub.round && jDraft != null ? jDraft : (store.get('j' + pub.round) || ''))}" placeholder="I bought Energy because…"><button class="btn" id="saveJ">Save</button></div></div>` : '';
  return `${pred}
    <div class="card"><div class="card-h"><h2>${icon('swap')} Buy and sell</h2><span class="small muted">Cash ${money(me.cash)} · Fees: ${fee.label}</span></div>
      ${pub.phase === 'lobby' ? '<div class="banner" style="margin-bottom:10px">Trading opens when your teacher starts round 1.</div>' : ''}
      ${rows}
    </div>${journal}`;
}

// ---------------- INSIGHTS ----------------
function insightsTab() {
  const past = byRound(pub.results).reverse();
  return `<div class="grid cols-main">
    <div class="card"><div class="card-h"><h2>${icon('news')} Market Insights${pub.insights ? ` · Round ${pub.insights.round}` : ''}</h2></div>
      ${pub.phase === 'trading' || pub.phase === 'locked' ? insightsView(pub.insights) : '<div class="empty">New headlines arrive when the next round opens.<br>Meanwhile, check how last round\'s news turned out →</div>'}</div>
    <div class="stack"><div class="card"><h3 style="margin-bottom:8px">${icon('history')} News check: past rounds</h3>
      <p class="small muted" style="margin-top:0">Which headlines were real clues?</p>
      ${past.length ? past.map(([r, res]) => `<details ${r === past[0][0] ? 'open' : ''}><summary style="cursor:pointer;font-weight:650;padding:6px 0">Round ${r}: ${esc(res.title)}</summary>${newsList(res.headlineCheck, true)}</details>`).join('') : '<div class="muted small">Nothing yet.</div>'}
    </div></div></div>`;
}

// ---------------- PORTFOLIO ----------------
function portfolioTab() {
  const s = pub.settings, prices = pub.prices, v = value();
  const parts = [{ name: 'Cash', color: '#cbd5e1', val: me.cash }, ...INDUSTRIES.map(i => ({ name: i.name, color: i.color, val: (me.holdings?.[i.id] || 0) * prices[i.id] }))].filter(p => p.val > 0.005);
  const div = E.diversification(me, prices), risk = E.riskLevel(me, prices), pl = E.industryPL(me, prices);
  const hist = byRound(pub.history);
  const vals = hist.map(([r]) => me.values?.[r] ?? null);
  const bench = hist.map(([, h]) => E.benchmarkValue(s.startCash, pub.startPrices, h.prices));
  const series = [{ name: 'You', color: '#d49d00', width: 3.5, values: vals }, { name: 'Buy-and-hold the whole market', color: '#0a1f44', dash: true, values: bench }];
  return `<div class="grid cols-main"><div class="stack">
    <div class="card"><div class="card-h"><h2>${icon('wallet')} My portfolio</h2><span class="chip ${cls(v - s.startCash)}">${pct((v - s.startCash) / s.startCash * 100)} since start</span></div>
      <div style="font-size:34px;font-weight:850" class="num">${money(v)}</div>
      <div class="alloc" style="margin:12px 0 8px">${parts.map(p => `<i style="width:${(p.val / v) * 100}%;background:${p.color}" title="${esc(p.name)} ${money(p.val)}"></i>`).join('')}</div>
      <div class="legend">${parts.map(p => `<span><i style="background:${p.color}"></i>${esc(p.name)} ${Math.round(p.val / v * 100)}%</span>`).join('')}</div>
      <div style="overflow-x:auto;margin-top:14px"><table class="t"><thead><tr><th>Industry</th><th class="r">Shares</th><th class="r">Price</th><th class="r">Value</th><th class="r">Profit / loss</th></tr></thead><tbody>
        ${IND_IDS.map(id => `<tr><td><div class="row" style="flex-wrap:nowrap">${indIcon(id)}${IND[id].name}</div></td><td class="r num">${me.holdings?.[id] || 0}</td><td class="r num">${money(prices[id])}</td><td class="r num">${money((me.holdings?.[id] || 0) * prices[id])}</td><td class="r num ${cls(pl[id])}">${me.spent?.[id] ? money(pl[id]) : '-'}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="tiny muted">Profit/loss includes fees, sales and dividends for each industry.</p>
    </div>
    <div class="card"><h3 style="margin-bottom:8px">${icon('chart')} You vs the market</h3>${lineChart(series, hist.map(([r]) => r === 0 ? 'Start' : 'R' + r), { height: 240 })}${legend(series)}
      <p class="tiny muted">The dashed line is someone who split their cash equally across all six industries at the start and never traded.</p></div>
  </div><div class="stack">
    <div class="card"><h3>Diversification</h3><div class="row between" style="margin:8px 0 6px"><span class="muted small">How spread out your shares are</span><b>${div}/100</b></div>
      <div class="meter"><i style="width:${div}%;background:linear-gradient(90deg,#f59e0b,#15803d)"></i></div>
      <p class="small muted" style="margin-bottom:0">${div === 0 ? 'You don\'t own any shares yet.' : div < 35 ? 'Most of your eggs are in one basket. One bad event could hurt a lot.' : div < 70 ? 'Some spread, but a couple of industries dominate.' : 'Nicely spread: no single event can sink you.'}</p></div>
    <div class="card"><h3>Risk level</h3><div class="row between" style="margin:8px 0 6px"><span class="muted small">Based on how volatile your industries are and how concentrated you are</span><span class="chip ${risk.label === 'High' ? 'down' : risk.label === 'Medium' ? 'warn' : 'up'}">${risk.label}</span></div>
      <div class="meter"><i style="width:${risk.score}%;background:linear-gradient(90deg,#15803d,#f59e0b,#c81e1e)"></i></div></div>
    <div class="card"><h3 style="margin-bottom:10px">Scorecard</h3><div class="kv">
      <span>Trades made</span><b>${me.trades || 0}</b>
      <span>Fees paid</span><b class="down">${money(me.fees || 0)}</b>
      <span>Dividends received</span><b class="up">${money(me.dividends || 0)}</b>
      <span>Prediction bonuses</span><b class="up">${money(me.bonus || 0)}</b>
      <span>Predictions right</span><b>${me.predHits || 0} / ${me.predTries || 0}</b>
    </div></div>
  </div></div>`;
}

// ---------------- RESULTS ----------------
function resultsTab() {
  const rs = byRound(pub.results);
  if (!rs.length) return `<div class="card"><div class="empty">Results appear here after each round is revealed.</div></div>`;
  const r = viewRound ?? rs[rs.length - 1][0];
  const res = pub.results['r' + r];
  const log = me.roundLog?.['r' + r];
  return `
  <div class="row" style="margin-bottom:12px">${rs.map(([n]) => `<button class="btn sm ${n === r ? 'gold' : 'ghost'}" data-round="${n}">R${n}</button>`).join('')}</div>
  <div class="event" style="margin-bottom:16px"><div class="eyebrow">Round ${r}</div><h2>${esc(res.title)}</h2>
    ${res.minor ? `<div class="sub">Also: ${esc(res.minor)}</div>` : ''}${res.arc ? `<div class="sub">The rumour was: “${esc(res.arc)}”</div>` : ''}</div>
  <div class="grid cols-main"><div class="stack">
    <div class="card"><div class="card-h"><h2>Why prices moved</h2></div>${whyView(res)}</div>
    <div class="card"><h3 style="margin-bottom:6px">The economy</h3>${econSummary(res)}</div>
    <div class="card"><h3 style="margin-bottom:8px">Price history</h3>${priceChart(pub)}</div>
  </div><div class="stack">
    ${log ? myRoundCard(r, res, log) : ''}
    ${(res.concepts || []).map(conceptCard).join('')}
    <div class="card"><h3 style="margin-bottom:8px">${icon('trophy')} Top 5</h3>${(pub.leaderboard || []).map((x, i) => `<div class="lb-row ${x.name === me.name ? 'me' : ''}" style="margin-bottom:6px"><span class="rk">${i + 1}</span><span class="nm">${esc(x.name)}</span><span class="num">${money0(x.value)}</span></div>`).join('')}</div>
  </div></div>`;
}

function myRoundCard(r, res, log) {
  const d = log.after - log.before;
  return `<div class="card accent"><h3 style="margin-bottom:8px">Your round ${r}</h3>
    <div style="font-size:26px;font-weight:850" class="num ${cls(d)}">${d >= 0 ? '+' : '−'}${money(Math.abs(d)).replace(/^[−$]+/, '$')}</div>
    <div class="small muted">${money(log.before)} → ${money(log.after)}</div>
    ${log.pred ? `<div class="small" style="margin-top:8px">${icon('target', 14)} You predicted <b>${IND[log.pred].name}</b>: ${log.hit ? `<span class="chip up">Correct! +${money0(log.bonus)}</span>` : log.bonus ? `<span class="chip blue">It rose: +${money0(log.bonus)}</span>` : '<span class="chip">Not this time</span>'}</div>` : ''}
    ${log.div ? `<div class="small" style="margin-top:6px">Dividends paid to you: <b class="up">${money(log.div)}</b></div>` : ''}
  </div>`;
}

function showRoundPopup() {
  const r = pub.round, res = pub.results['r' + r], log = me.roundLog['r' + r];
  const d = log.after - log.before;
  const movers = IND_IDS.slice().sort((a, b) => res.changes[b].pct - res.changes[a].pct);
  modal(`<div class="event"><div class="eyebrow">Round ${r}</div><h2>${esc(res.title)}</h2>${res.minor ? `<div class="sub">Also: ${esc(res.minor)}</div>` : ''}</div>
    <div class="row between"><div><div class="muted small">Your portfolio this round</div><div style="font-size:28px;font-weight:850" class="num ${cls(d)}">${d >= 0 ? '+' : '−'}$${Math.abs(d).toFixed(2)}</div></div>
      <div style="text-align:right">${movers.slice(0, 2).map(id => `<div><span class="chip up">${IND[id].name} ${pct(res.changes[id].pct)}</span></div>`).join('')}${movers.slice(-1).map(id => `<div style="margin-top:4px"><span class="chip down">${IND[id].name} ${pct(res.changes[id].pct)}</span></div>`).join('')}</div></div>
    ${log.pred ? `<div>${log.hit ? `🎯 Your prediction was spot on! <b>+${money0(log.bonus)}</b>` : log.bonus ? `Your pick rose (but wasn't the top riser): <b>+${money0(log.bonus)}</b>` : `Your prediction (${IND[log.pred].name}) didn't pay off this time.`}</div>` : ''}
    ${log.div ? `<div>💰 Dividends paid to you: <b>${money(log.div)}</b></div>` : ''}
    ${(res.concepts || []).slice(0, 1).map(conceptCard).join('')}`, { closeLabel: 'See why prices moved' });
}

// student-side teaching moments
function maybeTeach() {
  const s = pub.settings;
  if (s.fee !== 'none' && me.fees > 0 && !store.get('c-fees')) { store.set('c-fees', 1); setTimeout(() => modal(conceptCard('fees')), 250); return; }
  if (pub.round >= 2 && !store.get('c-div')) {
    const d = E.diversification(me, pub.prices), inv = IND_IDS.reduce((a, id) => a + me.holdings[id] * pub.prices[id], 0);
    if (inv > value() * 0.5 && d < 30) { store.set('c-div', 1); setTimeout(() => modal(conceptCard('diversification')), 250); }
  }
}

// ---------------- DEBRIEF ----------------
function debrief() {
  const s = pub.settings, v = value(), ret = (v - s.startCash) / s.startCash * 100;
  const f = me.final || {}, bench = f.bench ?? E.benchmarkValue(s.startCash, pub.startPrices, pub.prices);
  const pl = E.industryPL(me, pub.prices);
  const traded = IND_IDS.filter(id => me.spent?.[id]);
  const best = traded.slice().sort((a, b) => pl[b] - pl[a])[0], worst = traded.slice().sort((a, b) => pl[a] - pl[b])[0];
  const ds = Object.values(me.divScores || {}).filter(x => x != null), avgDiv = ds.length ? Math.round(ds.reduce((a, b) => a + b, 0) / ds.length) : 0;
  const hist = byRound(pub.history);
  const series = [{ name: 'You', color: '#d49d00', width: 3.5, values: hist.map(([r]) => me.values?.[r] ?? null) }, { name: 'Buy-and-hold', color: '#0a1f44', dash: true, values: hist.map(([, h]) => E.benchmarkValue(s.startCash, pub.startPrices, h.prices)) }];
  const journal = byRound(pub.results).map(([r, res]) => [r, res, store.get('j' + r)]).filter(x => x[2]);
  return `<div class="grid cols-main" style="margin-top:16px"><div class="stack">
    <div class="card navy"><div class="muted small">Final portfolio value</div><div style="font-size:44px;font-weight:850" class="num">${money(v)}</div>
      <div class="row" style="margin-top:6px"><span class="chip ${cls(ret)}">${pct(ret)} return</span>${f.rank ? `<span class="chip gold">#${f.rank} of ${f.of}</span>` : ''}
      <span class="chip ${v > bench ? 'up' : 'down'}">${v > bench ? 'You beat' : 'You didn\'t beat'} buy-and-hold (${money0(bench)})</span></div></div>
    <div class="card"><h3 style="margin-bottom:8px">Your game vs doing nothing</h3>${lineChart(series, hist.map(([r]) => r === 0 ? 'Start' : 'R' + r), { height: 240 })}${legend(series)}</div>
    ${journal.length ? `<div class="card"><h3 style="margin-bottom:8px">${icon('chat')} Your journal vs what happened</h3>${journal.map(([r, res, j]) => `<div style="padding:8px 0;border-top:1px solid #eef1f6"><div class="tiny muted">Round ${r}: ${esc(res.title)}</div><div>“${esc(j)}”</div><div class="tiny">Top riser: <b>${IND[res.topRiser].name}</b> · Biggest fall: <b>${IND[res.topFaller].name}</b></div></div>`).join('')}</div>` : ''}
    <div class="card"><h3 style="margin-bottom:8px">Reflect</h3><ol style="padding-left:20px;margin:0;display:flex;flex-direction:column;gap:6px">${REFLECTION_QUESTIONS.map(q => `<li>${esc(q)}</li>`).join('')}</ol></div>
  </div><div class="stack">
    <div class="card"><h3 style="margin-bottom:10px">Your scorecard</h3><div class="kv">
      <span>Best industry for you</span><b class="up">${best ? `${IND[best].name} ${money(pl[best])}` : '-'}</b>
      <span>Worst industry for you</span><b class="${worst && pl[worst] < 0 ? 'down' : ''}">${worst && worst !== best ? `${IND[worst].name} ${money(pl[worst])}` : '-'}</b>
      <span>Trades made</span><b>${me.trades || 0}</b>
      <span>Fees paid</span><b class="down">${money(me.fees || 0)}</b>
      <span>Dividends received</span><b class="up">${money(me.dividends || 0)}</b>
      <span>Predictions right</span><b>${me.predHits || 0} / ${me.predTries || 0} (+${money0(me.bonus || 0)})</b>
      <span>Average diversification</span><b>${avgDiv}/100</b>
    </div>
    <p class="small muted" style="margin-bottom:0">${me.fees > (me.dividends || 0) + 20 ? 'Your fees were bigger than your dividends. Would trading less have helped?' : avgDiv < 35 ? 'You kept most of your money in one or two industries: high risk, high reward.' : 'You spread your risk across industries. That\'s how most real investors play it.'}</p></div>
    <div class="card"><h3 style="margin-bottom:8px">${icon('trophy')} Top 5</h3>${(pub.final || []).slice(0, 5).map(x => `<div class="lb-row ${x.name === me.name ? 'me' : ''}" style="margin-bottom:6px"><span class="rk">${x.rank}</span><span class="nm">${esc(x.name)}</span><span class="num">${money0(x.value)}</span></div>`).join('')}</div>
  </div></div>`;
}

// ============================================================
function bind() {
  $$('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; render(); });
  $$('[data-round]').forEach(b => b.onclick = () => { viewRound = Number(b.dataset.round); render(); });
  $$('[data-qty]').forEach(i => { i.oninput = () => { qty[i.dataset.qty] = Math.max(0, parseInt(i.value, 10) || 0); }; i.onchange = () => render(); });
  $$('[data-step]').forEach(b => b.onclick = () => { const id = b.dataset.step; qty[id] = Math.max(1, (qty[id] || 0) + Number(b.dataset.d)); render(); });
  $$('[data-max]').forEach(a => a.onclick = e => { e.preventDefault(); const id = a.dataset.max; qty[id] = maxAffordable(id); render(); });
  $$('[data-all]').forEach(a => a.onclick = e => { e.preventDefault(); const id = a.dataset.all; qty[id] = me.holdings[id]; render(); });
  $$('[data-buy]').forEach(b => b.onclick = () => order(b.dataset.buy, qty[b.dataset.buy]));
  $$('[data-sell]').forEach(b => b.onclick = () => order(b.dataset.sell, -qty[b.dataset.sell]));
  $$('[data-pred]').forEach(b => b.onclick = async () => {
    myPred = b.dataset.pred; render();
    try { await be.set(G(`predictions/${pub.roundId}/${uid}`), myPred); toast(`Prediction saved: ${IND[myPred].name}`, 'ok'); } catch (e) { toast('Too late: trading has closed.', 'err'); }
  });
  const ji = $('#journal'); if (ji) ji.oninput = () => { jDraft = ji.value; jRound = pub.round; };
  const sj = $('#saveJ'); if (sj) sj.onclick = async () => {
    const t = $('#journal').value.trim().slice(0, 280); store.set('j' + pub.round, t);
    try { await be.set(G(`journal/r${pub.round}/${uid}`), t); toast('Journal saved', 'ok'); } catch (e) { toast('Saved on this device only', 'err'); }
  };
}

function maxAffordable(id) {
  const p = pub.prices[id]; let n = Math.floor(me.cash / p);
  while (n > 0 && n * p + E.feeFor(n * p, pub.settings) > me.cash + 1e-9) n--;
  return Math.max(0, n);
}

async function order(ind, q) {
  if (!canTrade() || !q) return;
  try {
    lastOid = 'pending';
    const oid = await be.push(G(`orders/${pub.roundId}/${uid}`), { ind, qty: q, at: be.now() });
    lastOid = oid;
    if (me.lastResult?.oid === oid) { toast(me.lastResult.msg, me.lastResult.ok ? 'ok' : 'err'); lastOid = null; }
  } catch (e) { lastOid = null; toast('Order rejected: trading is closed.', 'err'); }
}

function tick() {
  if (!pub || pub.phase !== 'trading') return;
  const left = Math.max(0, pub.tradeEndsAt - be.now());
  const t = $('#timer'), bar = $('#tbar');
  if (t) { const s = Math.ceil(left / 1000); t.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; t.classList.toggle('low', left < 10000); }
  if (bar) bar.style.width = Math.min(100, 100 * left / (pub.tradeDuration || pub.settings.timer * 1000)) + '%';
  if (left <= 0 && !timeUp) { timeUp = true; render(); }
  if (left > 0 && timeUp) { timeUp = false; render(); }
}
