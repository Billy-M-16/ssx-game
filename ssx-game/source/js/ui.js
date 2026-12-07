// Shared UI helpers for teacher and student screens
import { INDUSTRIES, IND, IND_IDS, CONCEPTS } from './content.js';

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const money = (n, dp = 2) => (n < 0 ? '−$' : '$') + Math.abs(Number(n) || 0).toLocaleString('en-NZ', { minimumFractionDigits: dp, maximumFractionDigits: dp });
export const money0 = n => money(n, 0);
export const pct = (n, dp = 1) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(Number(n) || 0).toFixed(dp) + '%';
export const cls = n => (n > 0.04 ? 'up' : n < -0.04 ? 'down' : 'flat');
export const arrow = n => (n > 0.04 ? '▲' : n < -0.04 ? '▼' : '•');
export const byRound = obj => Object.entries(obj || {}).map(([k, v]) => [Number(String(k).replace(/\D/g, '')), v]).sort((a, b) => a[0] - b[0]);

const P = {
  tech: '<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
  agri: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>',
  tour: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  build: '<path d="M2 18a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v2z"/><path d="M10 10V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5"/><path d="M4 15v-3a6 6 0 0 1 6-6"/><path d="M14 6a6 6 0 0 1 6 6v3"/>',
  energy: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  trans: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  news: '<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8M15 18h-5M10 6h8v4h-8z"/>',
  chart: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>',
  wallet: '<path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/>',
  bulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6M10 22h4"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  swap: '<path d="m16 3 4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
};
export const icon = (k, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${P[k] || ''}</svg>`;
export const indIcon = id => `<span class="ico" style="--c:${IND[id].color}">${icon(id)}</span>`;

export function sparkline(values, color, w = 90, h = 30) {
  if (!values || values.length < 2) return '';
  const mn = Math.min(...values), mx = Math.max(...values), rng = mx - mn || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * (w - 4) + 2},${h - 2 - ((v - mn) / rng) * (h - 4)}`).join(' ');
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

// series: [{name, color, values, width?, dash?}]  labels: x labels
export function lineChart(series, labels, { height = 300, fmt = v => '$' + Math.round(v), title = '' } = {}) {
  const W = 860, H = height, L = 52, R = 16, T = 14, B = 30;
  const all = series.flatMap(s => s.values).filter(v => v != null);
  if (!all.length || labels.length < 2) return `<div class="empty small">The chart appears after the first round.</div>`;
  let mn = Math.min(...all), mx = Math.max(...all);
  const pad = (mx - mn) * 0.08 || 1; mn -= pad; mx += pad;
  const x = i => L + (i / (labels.length - 1)) * (W - L - R);
  const y = v => T + (1 - (v - mn) / (mx - mn)) * (H - T - B);
  const ticks = 4;
  let g = '';
  for (let i = 0; i <= ticks; i++) {
    const v = mn + (i / ticks) * (mx - mn), yy = y(v);
    g += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" stroke="#e8ecf3"/><text x="${L - 8}" y="${yy + 4}" text-anchor="end" font-size="11" fill="#5b6b84">${fmt(v)}</text>`;
  }
  const step = Math.max(1, Math.ceil(labels.length / 12));
  labels.forEach((l, i) => { if (i % step === 0 || i === labels.length - 1) g += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#5b6b84">${esc(l)}</text>`; });
  const lines = series.map(s => {
    const pts = s.values.map((v, i) => (v == null ? null : `${x(i)},${y(v)}`)).filter(Boolean).join(' ');
    const dots = s.values.map((v, i) => v == null ? '' : `<circle cx="${x(i)}" cy="${y(v)}" r="${s.width > 2 ? 3.5 : 2.5}" fill="${s.color}"><title>${esc(s.name)} · ${esc(labels[i])}: ${fmt(v)}</title></circle>`).join('');
    return `<polyline points="${pts}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2}" ${s.dash ? 'stroke-dasharray="6 5"' : ''} stroke-linejoin="round" stroke-linecap="round"/>${dots}`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">${g}${lines}</svg>`;
}
export const legend = series => `<div class="legend">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>`;

export function priceChart(pub, { withIndex = true } = {}) {
  const hist = byRound(pub.history);
  const labels = hist.map(([r]) => (r === 0 ? 'Start' : 'R' + r));
  const series = INDUSTRIES.map(i => ({ name: i.name, color: i.color, values: hist.map(([, h]) => h.prices[i.id]) }));
  if (withIndex) series.push({ name: 'Market average', color: '#0a1f44', width: 3.5, dash: true, values: hist.map(([, h]) => IND_IDS.reduce((s, id) => s + h.prices[id], 0) / IND_IDS.length) });
  return `<div class="chart">${lineChart(series, labels, { title: 'Share prices by round' })}</div>${legend(series)}`;
}

export function industryCard(id, price, change, sparkVals, extra = '') {
  const i = IND[id];
  return `<div class="ind" style="--c:${i.color}" data-ind="${id}">
    <div class="ind-h">${indIcon(id)}<div><div class="ind-name">${i.name}</div><div class="ind-code">${i.code}</div></div></div>
    <div class="ind-price num">${money(price)}</div>
    <div class="chg ${cls(change)}">${change == null ? '<span class="muted">No change yet</span>' : `${arrow(change)} ${pct(change)}`}</div>
    ${extra}
    ${sparkline(sparkVals, i.color)}
  </div>`;
}

export function newsList(headlines, withVerdicts = false) {
  if (!headlines?.length) return '<div class="empty">No news yet.</div>';
  return `<div class="news">${headlines.map(h => `
    <div class="news-item ${withVerdicts ? h.tone : ''}">
      <div style="flex:1">
        <div class="src">${esc(h.src)}${h.ago ? ` · ${esc(h.ago)}` : ''}${h.tag ? ` <span class="chip blue">${esc(h.tag)}</span>` : ''}</div>
        <div class="hl">${esc(h.text)}</div>
        ${withVerdicts && h.note ? `<div class="note">${esc(h.note)}</div>` : ''}
      </div>
      ${withVerdicts ? `<div class="verdict"><span class="chip ${{ good: 'up', warn: 'warn', muted: '', info: 'blue' }[h.tone] || ''}">${esc(h.verdict)}</span></div>` : ''}
    </div>`).join('')}</div>`;
}

export function statsGrid(stats) {
  return `<div class="stats">${(stats || []).map(s => `<div class="stat ${s.flag ? 'flag' : ''}"><div class="k">${esc(s.label)}</div><div class="v num">${esc(s.value)}</div><div class="s">${esc(s.sub || '')}</div></div>`).join('')}</div>`;
}

export function insightsView(ins) {
  if (!ins) return '<div class="empty">Market Insights appear when the next round opens.</div>';
  return `
    ${ins.calendar?.length ? `<div class="section-title">This round</div><div class="cal">${ins.calendar.map(c => `<span class="chip gold">${icon('clock', 13)} ${esc(c)}</span>`).join('')}</div><div style="height:14px"></div>` : ''}
    <div class="section-title">Headlines</div>
    ${newsList(ins.headlines)}
    <div style="height:16px"></div>
    <div class="section-title">Key stats and figures</div>
    ${statsGrid(ins.stats)}
    <p class="tiny muted" style="margin-top:12px">Some headlines are helpful, some are misleading and some are just noise. You'll find out which after the round.</p>`;
}

export function reasonsCard(id, ch) {
  const i = IND[id];
  return `<div class="why-card">
    <div class="row between"><div class="row">${indIcon(id)}<b>${i.name}</b></div><span class="chip ${cls(ch.pct)}">${arrow(ch.pct)} ${pct(ch.pct)}</span></div>
    <div class="tiny muted" style="margin:6px 0 4px">${money(ch.from)} → <b>${money(ch.to)}</b></div>
    ${ch.reasons.map(r => `<div class="reason"><span class="k ${r.kind}">${{ news: 'News', news2: 'News', macro: 'Economy', mood: 'Investors', noise: 'Trading' }[r.kind] || ''}</span><span style="flex:1">${esc(r.label)}</span><span class="p ${cls(r.pct)}">${pct(r.pct)}</span></div>`).join('')}
  </div>`;
}

export function whyView(res) {
  const ids = IND_IDS.slice().sort((a, b) => Math.abs(res.changes[b].pct) - Math.abs(res.changes[a].pct));
  return `<div class="why">${ids.map(id => reasonsCard(id, res.changes[id])).join('')}</div>`;
}

export function econSummary(res) {
  const out = [];
  if (res.rbnz) {
    const r = res.rbnz;
    const word = r.delta > 0 ? `raised the OCR to ${r.after.toFixed(2)}%` : r.delta < 0 ? `cut the OCR to ${r.after.toFixed(2)}%` : `held the OCR at ${r.after.toFixed(2)}%`;
    out.push(`<b>Reserve Bank</b> ${word}. Economists expected: ${r.expected}. ${r.surprise ? '<span class="chip warn">Surprise!</span>' : '<span class="chip">As expected</span>'}`);
  }
  if (res.inflRelease) out.push(`<b>Inflation</b> came in at ${res.macroAfter.infl.toFixed(1)}% (forecast ${res.inflForecast.toFixed(1)}%).`);
  const m0 = res.macroBefore, m1 = res.macroAfter;
  out.push(`<b>NZ dollar</b> US ${(m0.nzd * 100).toFixed(1)}c → ${(m1.nzd * 100).toFixed(1)}c · <b>Oil</b> US$${m0.oil} → US$${m1.oil} · <b>Confidence</b> ${m0.conf} → ${m1.conf}`);
  return out.map(s => `<div class="small" style="padding:4px 0">${s}</div>`).join('');
}

export function conceptCard(id) {
  const c = CONCEPTS[id]; if (!c) return '';
  return `<div class="concept"><div class="eyebrow">${icon('bulb', 14)} Concept card</div><h3>${esc(c.title)}</h3><div>${esc(c.text)}</div><div class="ask">${icon('chat', 14)} ${esc(c.ask)}</div></div>`;
}

export function modal(html, { onClose, closeLabel = 'Got it' } = {}) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><div class="modal-body">${html}<div class="row" style="justify-content:flex-end"><button class="btn gold" data-close>${closeLabel}</button></div></div></div>`;
  const close = () => { bg.remove(); onClose && onClose(); };
  bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
  document.body.appendChild(bg);
  return close;
}

export function toast(msg, kind = '') {
  let box = $('.toasts'); if (!box) { box = document.createElement('div'); box.className = 'toasts'; document.body.appendChild(box); }
  const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg; box.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

export function tickerHTML(prices, lastChange) {
  const items = IND_IDS.map(id => `<span><b>${IND[id].code}</b>${money(prices[id])} <span class="${cls(lastChange?.[id] || 0)}">${arrow(lastChange?.[id] || 0)} ${pct(lastChange?.[id] || 0)}</span></span>`).join('');
  return `<div class="ticker-track">${items}${items}${items}${items}</div>`;
}

export function phaseLabel(phase) {
  return { lobby: 'Waiting to start', trading: 'Trading open', locked: 'Trading closed', reveal: 'Results', ended: 'Game over' }[phase] || phase;
}
