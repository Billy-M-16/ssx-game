// ============================================================
//  SSX market engine
//  Builds each round's hidden "plan" (what will happen), the
//  public Market Insights that hint at it, and the explanation
//  of why every price moved once the round is revealed.
// ============================================================
import {
  INDUSTRIES, IND_IDS, IND, SOURCES, SENSITIVITY, MACRO_REASONS,
  EVENTS, MINOR_EVENTS, ARCS, NOISE, GENERIC_PROMPTS, RBNZ_PROMPT, ROTATION_PROMPT,
} from './content.js';

// ---------- small helpers ----------
const rand = Math.random;
const U = (a, b) => a + rand() * (b - a);
const pick = arr => arr[Math.floor(rand() * arr.length)];
const gauss = () => { let u = 0, v = 0; while (!u) u = rand(); while (!v) v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const r1 = x => Math.round(x * 10) / 10;
const r2 = x => Math.round(x * 100) / 100;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const uid = () => Math.random().toString(36).slice(2, 9);

export const EVENT_BY_ID = Object.fromEntries(EVENTS.map(e => [e.id, e]));
const resolveEvent = e => (typeof e === 'string' ? EVENT_BY_ID[e] : e);

// ---------- presets ----------
export const PRESETS = {
  quick:    { label: 'Quick game',        rounds: 6,  timer: 45,  teaching: 'light',    rbnzEvery: 3, divEvery: 3, desc: '10–15 minutes. Few interruptions.' },
  lesson:   { label: 'Full lesson',       rounds: 10, timer: 75,  teaching: 'standard', rbnzEvery: 3, divEvery: 3, desc: '40–50 minutes. Regular teaching moments.' },
  extended: { label: 'Multi-lesson',      rounds: 20, timer: 120, teaching: 'deep',     rbnzEvery: 3, divEvery: 4, desc: 'Runs across several periods. Saves between lessons. Lots of discussion.' },
};

export const FEE_LEVELS = {
  none: { label: 'No fees', pct: 0, min: 0 },
  low: { label: 'Low (0.5%, min $1)', pct: 0.5, min: 1 },
  standard: { label: 'Standard (1%, min $3)', pct: 1, min: 3 },
};

export const DIFF = {
  easy:   { noise: 0.6, minorP: 0.25, decoyP: 0,   analystP: 0.8, analystWrongP: 0,    forecastErr: 0.1, nzdViewAcc: 0.85, noiseHeadlines: 1 },
  medium: { noise: 0.9, minorP: 0.45, decoyP: 0.2, analystP: 0.6, analystWrongP: 0.15, forecastErr: 0.2, nzdViewAcc: 0.7,  noiseHeadlines: 2 },
  hard:   { noise: 1.1, minorP: 0.6,  decoyP: 0.5, analystP: 0.45, analystWrongP: 0.35, forecastErr: 0.3, nzdViewAcc: 0.6, noiseHeadlines: 2 },
};

export function defaultSettings(presetKey = 'lesson') {
  const p = PRESETS[presetKey];
  return {
    preset: presetKey, marketName: 'Shirley Stock Exchange', rounds: p.rounds, timer: p.timer,
    teaching: p.teaching, difficulty: 'medium', startCash: 1000, startPrice: 50,
    fee: 'low', volatility: 'normal', dividends: true, predictions: true, predictionBonus: 20,
    rbnzEvery: p.rbnzEvery, divEvery: p.divEvery,
  };
}

// ---------- state ----------
export function initialMarketState(settings) {
  const prices = {};
  IND_IDS.forEach(id => (prices[id] = settings.startPrice));
  return {
    round: 0,
    prices, startPrices: { ...prices },
    changes: Object.fromEntries(IND_IDS.map(id => [id, []])),
    macro: { ocr: 3.5, infl: 2.8, nzd: 0.6, oil: 78, conf: 100 },
    used: [], usedArcs: [], usedNoise: [], pendingArc: null, lastLead: null,
    conceptsShown: [], promptsUsed: [], conceptCount: 0,
  };
}

export const marketIndex = (prices, startPrices) =>
  Math.round(1000 * IND_IDS.reduce((s, id) => s + prices[id] / startPrices[id], 0) / IND_IDS.length);

// ============================================================
//  PLAN: decide (secretly) what will happen in the next round
// ============================================================
export function generatePlan(state, settings) {
  const D = DIFF[settings.difficulty] || DIFF.medium;
  const round = state.round + 1;
  const isLast = round >= settings.rounds;
  const comps = Object.fromEntries(IND_IDS.map(id => [id, []]));
  const add = (ind, pct, label, kind) => { if (Math.abs(pct) >= 0.05) comps[ind].push({ pct, label, kind }); };
  const used = new Set(state.used);
  const headlines = [];
  const H = (text, src, kind, note, extra = {}) => headlines.push({ id: uid(), text, src, kind, note, ...extra });
  const concepts = [];
  let newPending = null;
  let arcInfo = null;

  // ---- 1. main event (story-arc resolution if one is waiting) ----
  let main;
  if (state.pendingArc && state.pendingArc.round === round) {
    const arc = ARCS.find(a => a.id === state.pendingArc.arcId);
    let x = rand(), out = arc.outcomes[arc.outcomes.length - 1];
    for (const o of arc.outcomes) { if (x < o.p) { out = o; break; } x -= o.p; }
    main = resolveEvent(out.event);
    arcInfo = { arcId: arc.id, rumour: arc.rumour };
  } else {
    let pool = EVENTS.filter(e => !used.has(e.id) && e.lead !== state.lastLead);
    if (!pool.length) { used.clear(); pool = EVENTS.filter(e => e.lead !== state.lastLead); }
    main = pick(pool);
  }
  used.add(main.id);
  for (const [ind, [lo, hi]] of Object.entries(main.fx)) add(ind, U(lo, hi), main.why[ind], 'news');
  if (main.concept) concepts.push(main.concept);
  if (arcInfo) concepts.push('rumour');

  // ---- 2. smaller second story ----
  let minor = null;
  if (rand() < D.minorP) {
    const pool = MINOR_EVENTS.filter(m => !used.has(m.id) && !Object.keys(m.fx).includes(main.lead));
    if (pool.length) {
      minor = pick(pool); used.add(minor.id);
      for (const [ind, [lo, hi]] of Object.entries(minor.fx)) add(ind, U(lo, hi), minor.why[ind], 'news2');
    }
  }

  // ---- 3. maybe start a rumour that resolves NEXT round ----
  const arcChance = settings.teaching === 'deep' ? 0.35 : 0.28;
  if (!state.pendingArc || state.pendingArc.round <= round) {
    if (!isLast && rand() < arcChance) {
      const pool = ARCS.filter(a => !state.usedArcs.includes(a.id) &&
        a.outcomes.every(o => typeof o.event !== 'string' || !used.has(o.event)));
      if (pool.length) {
        const arc = pick(pool);
        newPending = { arcId: arc.id, round: round + 1 };
        arc.outcomes.forEach(o => { if (typeof o.event === 'string') used.add(o.event); });
        H(arc.rumour, SOURCES[arc.src] || SOURCES.biz, 'developing',
          'This rumour was about NEXT round. Did you position yourself early? Check what happens next round.', { tag: 'Developing story' });
      }
    }
  }

  // ---- 4. background economy ----
  const m0 = state.macro, ev = main.m || {}, ev2 = (minor && minor.m) || {};
  const macro = { ...m0 };
  const macroNotes = [];
  // Reserve Bank decision
  let rbnz = null;
  if (round % settings.rbnzEvery === 0) {
    const expected = m0.infl > 3.3 ? 'hike' : m0.infl < 1.8 ? 'cut' : 'hold';
    let decision = expected, size = 0.25;
    if (rand() > 0.65) {
      if (expected === 'hold') decision = m0.infl > 2.5 ? 'hike' : 'cut';
      else if (rand() < 0.75) decision = 'hold';
      else size = 0.5;
    }
    const delta = decision === 'hike' ? size : decision === 'cut' ? -size : 0;
    const surprise = decision !== expected || size === 0.5;
    macro.ocr = r2(m0.ocr + delta);
    rbnz = { expected, decision, delta, surprise, before: m0.ocr, after: macro.ocr };
    if (delta !== 0) {
      const mult = surprise ? 1.1 : 0.35;
      const key = delta > 0 ? 'rateUp' : 'rateDown';
      IND_IDS.forEach(id => {
        const pct = SENSITIVITY[id].rate * (delta / 0.25) * mult;
        const base = MACRO_REASONS[key][id] || MACRO_REASONS[key].default;
        add(id, pct, `${base}${surprise ? ' (a surprise move by the Reserve Bank)' : ' (expected, so mostly "priced in")'}`, 'macro');
      });
      concepts.push(surprise ? 'interest' : 'pricedIn');
    } else if (expected !== 'hold') {
      // markets expected a move that didn't come
      const key = expected === 'hike' ? 'rateDown' : 'rateUp';
      IND_IDS.forEach(id => {
        const pct = SENSITIVITY[id].rate * (expected === 'hike' ? -1 : 1) * 0.6;
        add(id, pct, `Relief/disappointment: the Reserve Bank held rates when investors expected a ${expected}`, 'macro');
      });
      concepts.push('pricedIn');
    }
    macroNotes.push(rbnz);
  }
  // inflation (released on odd rounds)
  const inflRelease = round % 2 === 1;
  const inflDrift = (2.5 - m0.infl) * 0.1 + gauss() * 0.2 + (ev.infl || 0) + (ev2.infl || 0);
  macro.infl = r1(clamp(m0.infl + inflDrift, 0.5, 7));
  const inflForecast = r1(m0.infl + inflDrift - (ev.infl || 0) * 0.5 + gauss() * D.forecastErr);
  let inflSurprise = 0;
  if (inflRelease) {
    inflSurprise = r1(macro.infl - inflForecast);
    if (Math.abs(inflSurprise) >= 0.25) {
      IND_IDS.forEach(id => add(id, SENSITIVITY[id].rate * Math.sign(inflSurprise) * 0.45,
        inflSurprise > 0 ? 'Inflation came in higher than forecast, so investors fear interest rates will rise'
                         : 'Inflation came in lower than forecast, so investors hope interest rates will fall', 'macro'));
      concepts.push('inflation');
    }
  }
  // NZ dollar
  const nzdBg = gauss() * 0.006 + (rbnz && rbnz.surprise ? Math.sign(rbnz.delta) * 0.008 : 0);
  macro.nzd = Math.round(clamp(m0.nzd + nzdBg + (ev.nzd || 0) + (ev2.nzd || 0), 0.45, 0.8) * 1000) / 1000;
  if (Math.abs(nzdBg) >= 0.004) {
    const key = nzdBg < 0 ? 'nzdDown' : 'nzdUp';
    IND_IDS.forEach(id => add(id, SENSITIVITY[id].nzd * (-nzdBg / 0.01), MACRO_REASONS[key][id] || MACRO_REASONS[key].default, 'macro'));
    if (Math.abs(nzdBg) >= 0.007) concepts.push('exchange');
  }
  // oil
  const oilBg = gauss() * 4;
  const oilPct = oilBg + (ev.oil || 0) + (ev2.oil || 0);
  macro.oil = Math.round(clamp(m0.oil * (1 + oilPct / 100), 35, 160));
  if (Math.abs(oilBg) >= 2.5) {
    const key = oilBg > 0 ? 'oilUp' : 'oilDown';
    IND_IDS.forEach(id => SENSITIVITY[id].oil && add(id, SENSITIVITY[id].oil * oilBg / 10, MACRO_REASONS[key][id] || MACRO_REASONS[key].default, 'macro'));
  }
  // consumer confidence
  const confBg = gauss() * 1.5 + (100 - m0.conf) * 0.1;
  macro.conf = Math.round(clamp(m0.conf + confBg + (ev.conf || 0) + (ev2.conf || 0), 80, 120));
  if (Math.abs(confBg) >= 1.5) {
    const key = confBg > 0 ? 'confUp' : 'confDown';
    IND_IDS.forEach(id => SENSITIVITY[id].conf && add(id, SENSITIVITY[id].conf * confBg / 5, MACRO_REASONS[key].default, 'macro'));
  }

  // ---- 5. investor mood: bargain hunting, rotation, profit-taking ----
  const analyst = [];
  const outflows = [];
  IND_IDS.forEach(id => {
    const h = state.changes[id], n = IND[id].name;
    const last = h[h.length - 1], prev = h[h.length - 2];
    if (h.length >= 2 && last < 0 && prev < 0 && last + prev < -6) {
      const x = rand();
      if (x < 0.45) {
        add(id, U(2, 5), `Bargain hunters: after two rounds of falls, some investors decided ${n} shares looked cheap`, 'mood');
        analyst.push([id, `Broker note: ${n} shares "look cheap" after recent falls`, true]);
        concepts.push('sentiment');
      } else if (x < 0.85) {
        add(id, -U(2, 4), `After repeated weak rounds, investors lost patience and moved their money out of ${n}`, 'mood');
        analyst.push([id, `Fund managers "losing patience" with ${n}`, true]);
        outflows.push(id);
        concepts.push('rotation');
      }
    } else if (last > 9) {
      const x = rand();
      if (x < 0.45) {
        add(id, -U(1, 4), 'Profit-taking: investors who made money last round sold to lock in their gains', 'mood');
        analyst.push([id, `Analysts warn the ${n} rally "may have run too far"`, true]);
        concepts.push('profitTaking');
      } else if (x < 0.7) {
        add(id, U(1, 3), 'Momentum: more investors piled in after last round\'s big jump', 'mood');
        analyst.push([id, `Everyone on investing forums is talking about ${n} shares`, true]);
        concepts.push('profitTaking');
      }
    }
  });
  outflows.forEach(from => {
    const best = IND_IDS.filter(id => id !== from && !outflows.includes(id))
      .map(id => [id, state.changes[id].slice(-3).reduce((s, v) => s + v, 0)]).sort((a, b) => b[1] - a[1])[0];
    if (best && best[1] > 0) add(best[0], U(1, 3), `Money moving out of ${IND[from].name} flowed into ${IND[best[0]].name}, one of the strongest performers lately`, 'mood');
  });

  // ---- 6. everyday trading noise ----
  IND_IDS.forEach(id => add(id, gauss() * IND[id].vol * D.noise, 'Everyday buying and selling', 'noise'));

  // ---- 7. totals (teacher can make the market calmer or wilder) ----
  const vmult = { calm: 0.7, normal: 1, wild: 1.6 }[settings.volatility] || 1;
  if (vmult !== 1) IND_IDS.forEach(id => comps[id].forEach(c => (c.pct *= vmult)));
  const pct = {};
  IND_IDS.forEach(id => { pct[id] = clamp(comps[id].reduce((s, c) => s + c.pct, 0), -35, 40); });

  // ---- 8. headlines for Market Insights ----
  const clues = { direct: [], cryptic: [], misleading: [] };
  (main.c || []).forEach(([k, t, n]) => clues[k].push([t, n]));
  const mainSrc = SOURCES[main.lead] || SOURCES.biz;
  const take = k => { const c = clues[k].shift(); if (c) H(c[0], mainSrc, k, c[1]); return !!c; };
  if (settings.difficulty === 'easy') { take('direct') || take('cryptic'); if (rand() < 0.5) take('cryptic'); if (rand() < 0.2) take('misleading'); }
  else if (settings.difficulty === 'hard') { take('cryptic') || take('direct'); if (rand() < 0.85) take('misleading'); if (rand() < 0.25) take('direct'); }
  else { (rand() < 0.5 ? take('direct') : take('cryptic')) || take('direct') || take('cryptic'); if (rand() < 0.6) take('misleading'); else take('cryptic'); }
  if (minor && rand() < (settings.difficulty === 'easy' ? 1 : 0.7)) {
    const [k, t, n] = minor.c; H(t, SOURCES[Object.keys(minor.fx)[0]], k, n);
  }
  analyst.forEach(([id, t]) => { if (rand() < D.analystP) H(t, SOURCES.biz, 'analyst', 'This analyst note turned out to be a fair hint about investor mood.', { tag: 'Analyst note' }); });
  if (rand() < D.analystWrongP) {
    const id = pick(IND_IDS), up = rand() < 0.5;
    H(up ? `Analyst tips ${IND[id].name} as "the one to watch"` : `Analyst warns ${IND[id].name} is "heading for trouble"`, SOURCES.biz, 'opinion',
      'Just one analyst\'s opinion. Analysts are often wrong!', { tag: 'Analyst note' });
  }
  if (rand() < D.decoyP) {
    const decoy = pick(EVENTS.filter(e => e.id !== main.id && !used.has(e.id)));
    if (decoy) {
      const c = (decoy.c || []).find(x => x[0] !== 'misleading');
      if (c) H(c[1], SOURCES[decoy.lead], 'decoy', 'False lead: this story went nowhere. Not every headline leads to a price move.');
    }
  }
  const noisePool = NOISE.filter((_, i) => !state.usedNoise.includes(i));
  const usedNoise = [...state.usedNoise];
  for (let i = 0; i < D.noiseHeadlines && noisePool.length; i++) {
    const idx = Math.floor(rand() * noisePool.length);
    const [src, t] = noisePool.splice(idx, 1)[0];
    usedNoise.push(NOISE.findIndex(n => n[1] === t));
    H(t, SOURCES[src], 'noise', 'Just noise: this had no effect on share prices.');
  }
  const ordered = shuffle(headlines).map((h, i) => ({ ...h, ago: `${[1, 2, 3, 4, 5, 6, 8, 10, 12][Math.min(8, i + Math.floor(rand() * 2))]}h ago` }));

  // ---- 9. key stats ----
  const prevRound = state.round;
  const stats = [];
  const nextR = every => { const n = Math.ceil((round + 1) / every) * every; return n <= settings.rounds ? `round ${n}` : 'after this game'; };
  stats.push({ key: 'ocr', label: 'Official Cash Rate (OCR)', value: `${m0.ocr.toFixed(2)}%`,
    sub: rbnz ? `Reserve Bank decision THIS ROUND. Economists expect: ${rbnz.expected.toUpperCase()}` : `Next Reserve Bank decision: ${nextR(settings.rbnzEvery)}`,
    flag: !!rbnz });
  stats.push({ key: 'infl', label: 'Inflation (yearly)', value: `${m0.infl.toFixed(1)}%`,
    sub: inflRelease ? `New figures out THIS ROUND. Forecast: ${inflForecast.toFixed(1)}% (target 1–3%)` : 'Reserve Bank target: 1–3%', flag: inflRelease });
  const nzdUpTrue = macro.nzd >= m0.nzd;
  const nzdView = rand() < D.nzdViewAcc ? nzdUpTrue : !nzdUpTrue;
  stats.push({ key: 'nzd', label: 'NZ dollar', value: `US ${(m0.nzd * 100).toFixed(1)}c`,
    sub: rand() < 0.6 ? `Currency traders expect the Kiwi to ${nzdView ? 'strengthen' : 'weaken'}` : 'Weaker Kiwi helps exporters & tourism' });
  const futures = Math.round(m0.oil * (1 + (oilPct * 0.8 + gauss() * (settings.difficulty === 'hard' ? 4 : 2)) / 100));
  stats.push({ key: 'oil', label: 'Oil price (barrel)', value: `US$${m0.oil}`, sub: `Futures for next month: US$${futures}` });
  stats.push({ key: 'conf', label: 'Consumer confidence', value: `${m0.conf}`, sub: m0.conf >= 100 ? 'Above 100 = shoppers feeling positive' : 'Below 100 = shoppers feeling gloomy' });
  const statChance = { easy: 1, medium: 0.75, hard: 0.55 }[settings.difficulty] ?? 0.75;
  if (main.stat && rand() < statChance) stats.push({ key: 'ev', label: main.stat[0], value: main.stat[1], sub: 'Latest figures', flag: true });

  // ---- 10. calendar ----
  const dividendRound = settings.dividends && round % settings.divEvery === 0;
  const calendar = [];
  if (rbnz) calendar.push('Reserve Bank interest rate decision');
  if (inflRelease) calendar.push('Inflation figures released');
  if (dividendRound) calendar.push(`Dividend payday: ${INDUSTRIES.filter(i => i.divYield > 0).map(i => `${i.name} ${i.divYield}%`).join(', ')}`);
  if (isLast) calendar.push('FINAL ROUND');

  // ---- 11. teaching: concept & prompt ----
  const misleadingShown = ordered.some(h => h.kind === 'misleading');
  if (misleadingShown) concepts.push('headlines');
  if (dividendRound) concepts.unshift('dividends');
  let prompt = null;
  const promptRounds = settings.teaching === 'deep' ? 1 : settings.teaching === 'standard' ? 3 : 0;
  const lightRounds = [Math.ceil(settings.rounds / 2)];
  if ((promptRounds && round % promptRounds === 0) || (settings.teaching === 'light' && lightRounds.includes(round)) ||
      (settings.teaching !== 'light' && (rbnz?.delta || concepts.includes('rotation')))) {
    if (rbnz && rbnz.delta && !state.promptsUsed.includes('rbnz')) prompt = { id: 'rbnz', text: RBNZ_PROMPT };
    else if (concepts.includes('rotation') && !state.promptsUsed.includes('rot')) prompt = { id: 'rot', text: ROTATION_PROMPT };
    else if (main.prompt && rand() < 0.7) prompt = { id: main.id, text: main.prompt };
    else {
      const g = GENERIC_PROMPTS.map((t, i) => ['g' + i, t]).filter(([id]) => !state.promptsUsed.includes(id));
      if (g.length) { const [id, text] = pick(g); prompt = { id, text }; }
      else if (main.prompt) prompt = { id: main.id, text: main.prompt };
    }
  }

  return {
    round, main: { id: main.id, title: main.title, lead: main.lead }, minor: minor ? { id: minor.id, title: minor.title } : null,
    arc: arcInfo, newPending, rbnz, inflRelease, inflForecast, inflSurprise,
    macroBefore: m0, macroAfter: macro, comps, pct, dividendRound, isLast,
    headlines: ordered, stats, calendar,
    concepts: [...new Set(concepts)], prompt,
    used: [...used], usedNoise,
  };
}

// What students are allowed to see before the reveal
export function publicInsights(plan) {
  return {
    round: plan.round,
    headlines: plan.headlines.map(({ id, text, src, ago, tag }) => ({ id, text, src, ago, tag: tag || null })),
    stats: plan.stats, calendar: plan.calendar,
  };
}

const VERDICT = {
  direct: ['Helpful hint', 'good'], cryptic: ['Hidden hint', 'good'], misleading: ['Misleading!', 'warn'],
  noise: ['Just noise', 'muted'], decoy: ['False lead', 'muted'], developing: ['Developing story', 'info'],
  analyst: ['Fair hint', 'good'], opinion: ['Just an opinion', 'muted'],
};

// ============================================================
//  APPLY: turn a plan into new prices + explanations
// ============================================================
export function applyPlan(state, plan, settings) {
  const prices = {}, changes = {};
  IND_IDS.forEach(id => {
    const from = state.prices[id];
    const to = Math.max(1, r2(from * (1 + plan.pct[id] / 100)));
    prices[id] = to;
    const actual = r1(((to - from) / from) * 100);
    // explanation: biggest reasons first; noise absorbs rounding
    const named = plan.comps[id].filter(c => c.kind !== 'noise');
    // merge reasons with identical labels
    const merged = [];
    named.forEach(c => { const m = merged.find(x => x.label === c.label); if (m) m.pct += c.pct; else merged.push({ ...c }); });
    let shown = merged.filter(c => Math.abs(c.pct) >= 0.3).map(c => ({ ...c, pct: r1(c.pct) }));
    const rest = r1(actual - shown.reduce((s, c) => s + c.pct, 0));
    if (Math.abs(rest) >= 0.3) shown.push({ label: 'Everyday buying and selling', pct: rest, kind: 'noise' });
    shown.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
    if (!shown.length) shown = [{ label: 'A quiet round: no big news for this industry', pct: actual, kind: 'noise' }];
    changes[id] = { from, to, pct: actual, reasons: shown };
  });

  const ranked = IND_IDS.slice().sort((a, b) => changes[b].pct - changes[a].pct);
  const newState = {
    ...state,
    round: plan.round, prices,
    changes: Object.fromEntries(IND_IDS.map(id => [id, [...state.changes[id], changes[id].pct]])),
    macro: plan.macroAfter,
    used: plan.used, usedNoise: plan.usedNoise,
    usedArcs: plan.newPending ? [...state.usedArcs, plan.newPending.arcId] : state.usedArcs,
    pendingArc: plan.newPending || (state.pendingArc && state.pendingArc.round > plan.round ? state.pendingArc : null),
    lastLead: plan.main.lead,
  };

  // teaching: choose which concept cards to show
  const cap = settings.teaching === 'light' ? 3 : 99;
  const perRound = settings.teaching === 'deep' ? 2 : 1;
  const fresh = plan.concepts.filter(c => !state.conceptsShown.includes(c));
  const conceptsNow = (state.conceptCount >= cap) ? [] : fresh.slice(0, Math.min(perRound, cap - state.conceptCount));
  newState.conceptsShown = [...state.conceptsShown, ...conceptsNow];
  newState.conceptCount = state.conceptCount + conceptsNow.length;
  newState.promptsUsed = plan.prompt ? [...state.promptsUsed, plan.prompt.id] : state.promptsUsed;

  const result = {
    round: plan.round,
    title: plan.main.title, lead: plan.main.lead,
    minor: plan.minor ? plan.minor.title : null,
    arc: plan.arc ? plan.arc.rumour : null,
    changes, topRiser: ranked[0], topFaller: ranked[ranked.length - 1],
    rbnz: plan.rbnz, inflRelease: plan.inflRelease, inflForecast: plan.inflForecast,
    macroBefore: plan.macroBefore, macroAfter: plan.macroAfter,
    headlineCheck: plan.headlines.map(h => ({ text: h.text, src: h.src, verdict: VERDICT[h.kind][0], tone: VERDICT[h.kind][1], note: h.note })),
    concepts: conceptsNow, prompt: plan.prompt ? plan.prompt.text : null,
    dividendRound: plan.dividendRound,
    index: marketIndex(prices, state.startPrices),
  };
  return { newState, result };
}

// ============================================================
//  PORTFOLIO helpers (used by teacher and student)
// ============================================================
export function newPlayer(name, settings, round) {
  return {
    name, cash: settings.startCash, joinedRound: round,
    holdings: Object.fromEntries(IND_IDS.map(id => [id, 0])),
    spent: Object.fromEntries(IND_IDS.map(id => [id, 0])),     // money paid (incl. fees) per industry
    received: Object.fromEntries(IND_IDS.map(id => [id, 0])),  // money from sales + dividends per industry
    fees: 0, dividends: 0, bonus: 0, predHits: 0, predTries: 0, trades: 0,
    values: { [round]: settings.startCash },
    divScores: {},
  };
}

export const feeFor = (amount, settings) => {
  const f = FEE_LEVELS[settings.fee] || FEE_LEVELS.none;
  return f.pct ? r2(Math.max(f.min, amount * f.pct / 100)) : 0;
};

export const portfolioValue = (p, prices) => r2(p.cash + IND_IDS.reduce((s, id) => s + (p.holdings?.[id] || 0) * prices[id], 0));

export function executeOrder(p, order, prices, settings) {
  const id = order.ind, qty = Math.trunc(Number(order.qty));
  if (!IND[id] || !qty || Math.abs(qty) > 100000) return { ok: false, msg: 'Invalid order.' };
  const price = prices[id];
  if (qty > 0) {
    const cost = r2(qty * price), fee = feeFor(cost, settings);
    if (cost + fee > p.cash + 1e-9) return { ok: false, msg: `Not enough cash: ${qty} ${IND[id].name} shares cost $${(cost + fee).toFixed(2)} incl. fee.` };
    p.cash = r2(p.cash - cost - fee); p.holdings[id] += qty; p.spent[id] = r2(p.spent[id] + cost + fee); p.fees = r2(p.fees + fee); p.trades++;
    return { ok: true, msg: `Bought ${qty} ${IND[id].name} @ $${price.toFixed(2)}${fee ? ` (fee $${fee.toFixed(2)})` : ''}` };
  }
  const n = -qty;
  if (n > p.holdings[id]) return { ok: false, msg: `You only have ${p.holdings[id]} ${IND[id].name} shares.` };
  const rev = r2(n * price), fee = feeFor(rev, settings);
  p.cash = r2(p.cash + rev - fee); p.holdings[id] -= n; p.received[id] = r2(p.received[id] + rev); p.spent[id] = r2(p.spent[id] + fee); p.fees = r2(p.fees + fee); p.trades++;
  return { ok: true, msg: `Sold ${n} ${IND[id].name} @ $${price.toFixed(2)}${fee ? ` (fee $${fee.toFixed(2)})` : ''}` };
}

// 0 = everything in one industry (or all cash), 100 = perfectly spread over all six
export function diversification(p, prices) {
  const vals = IND_IDS.map(id => (p.holdings?.[id] || 0) * prices[id]);
  const tot = vals.reduce((a, b) => a + b, 0);
  if (tot <= 0) return 0;
  const hhi = vals.reduce((s, v) => s + (v / tot) ** 2, 0);
  return Math.round(((1 - hhi) / (1 - 1 / IND_IDS.length)) * 100);
}

export function riskLevel(p, prices) {
  const value = portfolioValue(p, prices);
  if (value <= 0) return { score: 0, label: 'None' };
  const invested = IND_IDS.reduce((s, id) => s + (p.holdings?.[id] || 0) * prices[id], 0);
  const wVol = IND_IDS.reduce((s, id) => s + ((p.holdings?.[id] || 0) * prices[id] / value) * IND[id].vol, 0);
  const conc = 1 - diversification(p, prices) / 100;
  const score = Math.round(clamp((wVol / 2.6) * 60 + conc * (invested / value) * 40, 0, 100));
  return { score, label: score < 30 ? 'Low' : score < 60 ? 'Medium' : 'High' };
}

export function industryPL(p, prices) {
  return Object.fromEntries(IND_IDS.map(id => [id, r2((p.received?.[id] || 0) + (p.holdings?.[id] || 0) * prices[id] - (p.spent?.[id] || 0))]));
}

// "buy and hold the whole market" benchmark: equal split at round-1 trading prices, no fees
export function benchmarkValue(startCash, buyPrices, prices) {
  const each = startCash / IND_IDS.length;
  return r2(IND_IDS.reduce((s, id) => s + (each / buyPrices[id]) * prices[id], 0));
}

export { r1, r2 };
