// BulkUp — lean bulk tracker (vanilla JS PWA). All data stays in this browser (localStorage).
import { FOODS, PROGRAM, HOME_PROGRAM, WEEK, ACTIVITY } from './data.js';
import { HOME_EX } from './home-exercises.js';

/* ---------------- State ---------------- */
const KEY = 'bulkup.v1';
const DEFAULT = {
  profile: { set: false, name: '', weight: 65, height: 170, age: 21, sex: 'm', activity: 1.55, surplus: 10, ppk: 1.8, fpk: 0.9 },
  calAdjust: 0,          // kcal added/removed by weekly check-ins
  lastAdjust: null,      // date of last applied adjustment
  food: {},              // 'YYYY-MM-DD' -> [{uid, name, portion, qty, kcal, p, c, f}]
  customFoods: [],       // same shape as FOODS
  weights: {},           // 'YYYY-MM-DD' -> kg
  workouts: [],          // [{id, date, dayId, dayName, exercises: [{name, sets: [{w, r}]}]}]
  active: null,          // in-progress workout
  trainMode: 'gym',      // 'gym' | 'home'
  homeChoice: {},        // home slot key -> chosen variation id
  hideInstall: false,    // dismissed the iPhone install tip
  dayPrefs: {},          // per-workout choices from the options screen
  water: {},             // date -> glasses
  sleep: {},             // date -> hours slept the night before
};
const clone = (o) => JSON.parse(JSON.stringify(o));

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (!raw) return clone(DEFAULT);
    return { ...clone(DEFAULT), ...raw, profile: { ...DEFAULT.profile, ...(raw.profile || {}) } };
  } catch { return clone(DEFAULT); }
}
let S = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch { toast('Could not save — storage may be full'); }
}

/* ---------------- Helpers ---------------- */
const $ = (sel, root = document) => root.querySelector(sel);
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseD = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return ymd(d); };
const today = () => ymd(new Date());
const fmtDate = (s, opts = { weekday: 'short', day: 'numeric', month: 'short' }) => parseD(s).toLocaleDateString(undefined, opts);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r1 = (n) => Math.round(n * 10) / 10;
const fmtN = (n) => Math.round(n).toLocaleString();
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, 2200);
}

/* ---------------- Targets ---------------- */
function targets() {
  const p = S.profile;
  // Mifflin-St Jeor BMR × activity factor = estimated maintenance
  const bmr = 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.sex === 'm' ? 5 : -161);
  const maint = bmr * p.activity;
  const kcal = Math.round((maint * (1 + p.surplus / 100) + S.calAdjust) / 10) * 10;
  const protein = Math.round(p.weight * p.ppk);
  const fat = Math.round(p.weight * p.fpk);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { maint: Math.round(maint / 10) * 10, kcal, protein, fat, carbs };
}

/* ---------------- Sheet (bottom modal) ---------------- */
function openSheet(html, onMount) {
  const sheet = $('#sheet'); const body = $('.sheet-content', sheet);
  body.innerHTML = html; sheet.hidden = false;
  onMount?.(body);
}
function closeSheet() { $('#sheet').hidden = true; $('.sheet-content').innerHTML = ''; }
$('#sheet').addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeSheet(); });

function confirmSheet(message, okLabel, onOk, danger = true) {
  openSheet(`
    <h3>${esc(message)}</h3>
    <div class="grid2">
      <button class="btn" data-close type="button">Cancel</button>
      <button class="btn ${danger ? 'danger' : 'primary'}" id="confirm-ok" type="button">${esc(okLabel)}</button>
    </div>`, (b) => { $('#confirm-ok', b).onclick = () => { closeSheet(); onOk(); }; });
}

/* ---------------- Router ---------------- */
let tab = 'home';
const view = $('#view');
function setHeader(title, extra = '', eyebrow = '') {
  $('#large-title').textContent = title; $('#small-title').textContent = title;
  $('#topbar-extra').innerHTML = extra;
  const eb = $('#eyebrow'); eb.textContent = eyebrow; eb.hidden = !eyebrow;
}
function syncTabbar() {
  document.querySelectorAll('.tabbar button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  document.body.classList.toggle('on-home', tab === 'home');
}
function render(animate = true) {
  syncTabbar();
  if (tab !== 'train') closeGuided();
  ({ home: viewHome, today: viewFood, train: viewTrain, weight: viewWeight, plan: viewPlan })[tab]();
  if (animate) { view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter'); }
}
function go(t) { if (t !== 'train') plan = null; tab = t; window.scrollTo(0, 0); render(); }
document.querySelector('.tabbar').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tab]'); if (!b) return;
  if (b.dataset.tab === tab) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  go(b.dataset.tab);
});
// iOS-style: small title + frosted bar appear once the large title scrolls away
const topbar = $('#topbar');
addEventListener('scroll', () => topbar.classList.toggle('scrolled', scrollY > 36), { passive: true });

/* ======================================================================
   HOME (dashboard)
   ====================================================================== */
const QI = {
  food: '<path d="M3 11h18a9 9 0 0 1-18 0Z"/><path d="M7 7c0-1.5 1-1.5 1-3M12 7c0-1.5 1-1.5 1-3M17 7c0-1.5 1-1.5 1-3"/>',
  weight: '<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M8.5 10a4 4 0 0 1 7 0M12 10l1.5-2"/>',
  dumbbell: '<path d="M6 7v10M18 7v10M3 9.5v5M21 9.5v5M6 12h12"/>',
};
const ICON = (paths, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const I = {
  medal: '<circle cx="12" cy="15" r="6"/><path d="M8.5 9.5 6 3h4l2 4 2-4h4l-2.5 6.5"/><path d="M12 12.5v5"/>',
  dumbbell: '<path d="M6 7v10M18 7v10M3 9.5v5M21 9.5v5M6 12h12"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>',
  flame: '<path d="M12 2c1 4-3 5.5-3 9.5a3 3 0 0 0 6 0c0-1.2-.5-2.2-1-3 2.5 1.3 4 4 4 6.5A6 6 0 0 1 6 15c0-6 5.5-8 6-13z"/>',
  bowl: '<path d="M3 11h18a9 9 0 0 1-18 0Z"/><path d="M8 7c0-1.5 1-1.5 1-3M15 7c0-1.5 1-1.5 1-3"/>',
  scale: '<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M8.5 10a4 4 0 0 1 7 0M12 10l1.5-2"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  num: (t) => `<text x="12" y="16" text-anchor="middle" font-size="10" font-weight="800" fill="currentColor" stroke="none" font-family="-apple-system,system-ui,sans-serif">${t}</text><rect x="2.5" y="5" width="19" height="14" rx="4"/>`,
};
const SHARE_ICON = '<svg class="share" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8"/></svg>';

const QUOTES = [
  'Small sets, big results.', 'Eat. Train. Sleep. Repeat.', 'One more rep than last time.',
  'Consistency beats intensity.', 'Strong is built, not born.', 'Dal bhat power, 24 hour.',
  'Progress, not perfection.', 'Show up. That\'s half the work.', 'Your future self is watching.',
  'Slow gains are still gains.', 'Fuel the work, then do the work.', 'The plank doesn\'t hold itself.',
  'Discipline is choosing what you want most.', 'Every rep is a vote for who you want to be.',
];

const LEVELS = ['Rookie', 'Starter', 'Regular', 'Grinder', 'Machine', 'Beast', 'Iron', 'Titan', 'Legend', 'Himalayan'];
const xpForLevel = (n) => 50 * (n - 1) * (n + 2); // L2=200, L3=500, L4=900, L5=1400 …

function bulkStart() {
  if (S.startDate) return S.startDate;
  const dates = [...S.workouts.map((w) => w.date), ...Object.keys(S.weights), ...Object.keys(S.food)].sort();
  return dates[0] || today();
}
const daysBetween = (a, b) => Math.round((parseD(b) - parseD(a)) / 864e5);

function missionsFor(date, t = targets()) {
  const trained = S.workouts.some((w) => w.date === date);
  const protein = dayTotals(date).p;
  return { train: trained, protein: protein >= t.protein, weight: S.weights[date] != null, proteinG: protein };
}
const missionCount = (m) => (m.train ? 1 : 0) + (m.protein ? 1 : 0) + (m.weight ? 1 : 0);

// A "good day" = at least 2 of the 3 missions. Today doesn't break the streak until it's over.
function streakInfo() {
  const t = targets(); const td = today();
  let d = missionCount(missionsFor(td, t)) >= 2 ? td : addDays(td, -1);
  let current = 0;
  while (missionCount(missionsFor(d, t)) >= 2) { current++; d = addDays(d, -1); }
  let best = 0, run = 0;
  for (let x = bulkStart(); x <= td; x = addDays(x, 1)) {
    if (missionCount(missionsFor(x, t)) >= 2) { run++; best = Math.max(best, run); } else run = 0;
  }
  return { current, best: Math.max(best, current) };
}

function progressStats() {
  const t = targets(); const td = today();
  let xp = 0;
  const sets = S.workouts.flatMap((w) => w.exercises.flatMap((e) => e.sets.map((s) => ({ ...s, name: e.name, unit: e.unit || 'kg' }))));
  xp += S.workouts.length * 100 + sets.length * 2;
  xp += Object.keys(S.weights).length * 10;
  let proteinDays = 0, perfectDays = 0;
  for (let d = bulkStart(); d <= td; d = addDays(d, 1)) {
    const m = missionsFor(d, t);
    if (S.food[d]?.length) xp += 20;
    if (m.protein) { xp += 30; proteinDays++; }
    if (missionCount(m) === 3) { xp += 50; perfectDays++; }
  }
  const chDays = CHALLENGES.reduce((n, c) => n + (S.challenges?.[c.id] ? chDoneDays(c, S.challenges[c.id]) : 0), 0);
  const chBest = Math.max(0, ...CHALLENGES.map((c) => (S.challenges?.[c.id] ? chDoneDays(c, S.challenges[c.id]) : 0)));
  xp += chDays * 40;
  let level = 1; while (xp >= xpForLevel(level + 1)) level++;
  const pushReps = sets.filter((s) => /push-up/i.test(s.name)).reduce((n, s) => n + (s.r || 0), 0);
  const bestPlank = Math.max(0, ...sets.filter((s) => /plank/i.test(s.name) && s.unit === 'sec').map((s) => s.r || 0));
  const st = streakInfo();
  const wDates = Object.keys(S.weights).sort();
  const firstAvg = wDates.length ? windowAvg(addDays(wDates[0], 6), 7, 1) : null;
  const nowAvg = windowAvg(td, 7, 1);
  const gained = firstAvg != null && nowAvg != null ? nowAvg - firstAvg : 0;
  const badges = [
    { id: 'first', icon: I.medal, name: 'First workout', have: S.workouts.length, need: 1 },
    { id: 'w10', icon: I.dumbbell, name: '10 workouts', have: S.workouts.length, need: 10 },
    { id: 'push100', icon: I.num('100'), name: '100 push-ups', have: pushReps, need: 100 },
    { id: 'plank60', icon: I.timer, name: 'Plank Pro (60 s)', have: bestPlank, need: 60 },
    { id: 'streak7', icon: I.flame, name: '7-day streak', have: st.best, need: 7 },
    { id: 'protein7', icon: I.bowl, name: 'Protein week', have: proteinDays, need: 7 },
    { id: 'scale14', icon: I.scale, name: '14 weigh-ins', have: wDates.length, need: 14 },
    { id: 'gain1', icon: I.trend, name: '+1 kg gained', have: Math.max(0, r1(gained)), need: 1 },
    { id: 'perfect', icon: I.star, name: 'Perfect day', have: perfectDays, need: 1 },
    { id: 'push500', icon: I.num('500'), name: '500 push-ups', have: pushReps, need: 500 },
    { id: 'chal', icon: I.num('30'), name: '30-day finisher', have: chBest, need: 24 },
  ].map((b) => ({ ...b, earned: b.have >= b.need }));
  return { xp, level, badges, streak: st };
}

function confetti() {
  const colors = ['#e76624', '#338ced', '#0aac23', '#f2a600', '#ee7fac', '#9887ef'];
  const box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 70; i++) {
    const p = document.createElement('i');
    p.style.left = `${Math.random() * 100}%`;
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = `${Math.random() * 0.4}s`;
    p.style.animationDuration = `${1.6 + Math.random() * 1.2}s`;
    p.style.setProperty('--x', `${(Math.random() - 0.5) * 160}px`);
    p.style.setProperty('--r', `${Math.random() * 720 - 360}deg`);
    box.appendChild(p);
  }
  document.body.appendChild(box); setTimeout(() => box.remove(), 3200);
}

function ringsSVG(rings, label) {
  const size = 150, sw = 15, gap = 3; let out = '';
  rings.forEach((r, k) => {
    const rad = size / 2 - sw / 2 - k * (sw + gap); const c = 2 * Math.PI * rad;
    const pct = Math.max(0, Math.min(1, r.pct));
    out += `<circle class="track" cx="75" cy="75" r="${rad}" stroke="${r.color}" stroke-width="${sw}"/>`;
    if (pct > 0) out += `<circle class="prog" cx="75" cy="75" r="${rad}" stroke="${r.color}" stroke-width="${sw}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${c.toFixed(1)}" data-off="${(c * (1 - pct)).toFixed(1)}"/>`;
  });
  return `<div class="rings"><svg viewBox="0 0 150 150" role="img" aria-label="${esc(label)}">${out}</svg></div>`;
}

function weekDays() {
  const t = today(); const start = addDays(t, -parseD(t).getDay()); // week starts Sunday
  const done = new Set(S.workouts.map((w) => w.date));
  return Array.from({ length: 7 }, (_, i) => { const d = addDays(start, i); return { d, on: done.has(d), isToday: d === t }; });
}

function sparkSVG() {
  const t = today(); const pts = [];
  for (let i = 29; i >= 0; i--) { const d = addDays(t, -i); const v = windowAvg(d, 7, 1); if (v != null) pts.push({ i: 29 - i, v }); }
  if (pts.length < 2) return '';
  const min = Math.min(...pts.map((p) => p.v)) - 0.2, max = Math.max(...pts.map((p) => p.v)) + 0.2;
  const x = (i) => 2 + (i / 29) * 116, y = (v) => 38 - ((v - min) / (max - min)) * 36;
  const d = pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  return `<svg class="spark" viewBox="0 0 120 40" aria-hidden="true"><path d="${d}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${x(last.i)}" cy="${y(last.v)}" r="4" fill="var(--accent)" stroke="var(--surface-1)" stroke-width="2"/></svg>`;
}

function animateHome() {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    view.querySelectorAll('.rings .prog[data-off], .score-ring .prg[data-off]').forEach((c) => { c.style.strokeDashoffset = c.dataset.off; });
    view.querySelectorAll('.xp-fill[data-w]').forEach((e) => { e.style.width = e.dataset.w; });
    view.querySelectorAll('.m-bar i[data-w]').forEach((e) => { e.style.width = e.dataset.w; });
  }));
  view.querySelectorAll('[data-count]').forEach((el) => {
    const to = Number(el.dataset.count); const t0 = performance.now(); const dur = 900;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur); const e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmtN(to * e);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

function viewHome() {
  const now = new Date(); const h = now.getHours();
  const greet = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const name = S.profile.name ? `, ${S.profile.name}` : '';
  setHeader(`${greet}${name}`, '', now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }));

  const td = today(); const t = targets(); const tot = dayTotals(td);
  const week = weekDays(); const sessions = week.filter((d) => d.on).length; const weekGoal = 4;
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const dayNo = daysBetween(bulkStart(), td) + 1;
  const quote = QUOTES[(daysBetween('2026-01-01', td) % QUOTES.length + QUOTES.length) % QUOTES.length];

  // hero workout
  const home = S.trainMode === 'home'; const days = home ? WEEK : PROGRAM;
  const nd = days[nextDayIndex(days)];
  const firstVar = home ? HOME_EX[S.homeChoice[nd.exercises[0].key] || nd.exercises[0].def] : null;
  const estMin = Math.round(nd.exercises.reduce((n, e) => n + e.sets * (45 + e.rest), 0) / 60);
  const m = missionsFor(td, t); const done = missionCount(m);
  const ps = progressStats();
  const lvlFrom = xpForLevel(ps.level), lvlTo = xpForLevel(ps.level + 1);
  const lvlPct = Math.round(((ps.xp - lvlFrom) / (lvlTo - lvlFrom)) * 100);
  const nextBadge = ps.badges.filter((b) => !b.earned).sort((a, b) => b.have / b.need - a.have / a.need)[0];

  // weight
  const w0 = windowAvg(td, 7, 1), w1 = windowAvg(addDays(td, -7), 7, 1);
  const wd = w0 != null && w1 != null ? w0 - w1 : null;

  const heroBg = firstVar ? `style="--hero:url('${firstVar.images[1]}')"` : '';
  const heroBtn = S.active
    ? `<button class="btn go block hero-btn" data-action="goto" data-tab="train" type="button">Resume ${esc(S.active.dayName)}</button>`
    : m.train
      ? `<button class="btn block hero-btn ghost-light" data-action="plan" data-day="${nd.id}" type="button">✓ Trained today · go again</button>`
      : `<button class="btn go block hero-btn" data-action="plan" data-day="${nd.id}" type="button">Start workout</button>`;

  const mRow = (ok, label, right, tabName, extra = '') => `
    <button class="m-row ${ok ? 'ok' : ''}" data-action="goto" data-tab="${tabName}" type="button">
      <span class="m-check">${ok ? '✓' : ''}</span>
      <span class="m-label">${label}${extra}</span>
      <span class="m-right">${right}</span>
    </button>`;

  view.innerHTML = `
    <div class="quote">“${esc(quote)}”</div>

    ${!standalone && !S.hideInstall ? `<div class="card install stack">
      <div class="row between"><h3>Install BulkUp on your iPhone</h3><button class="icon-btn" style="color:var(--text-secondary);font-size:18px" data-action="hide-install" aria-label="Dismiss" type="button">✕</button></div>
      <div class="muted">${isIOS ? `In Safari, tap ${SHARE_ICON} <b style="color:#fff">Share</b>, then <b style="color:#fff">Add to Home Screen</b>.` : 'Open this page in Safari on your iPhone, tap Share, then Add to Home Screen.'}</div>
    </div>` : ''}

    ${!S.profile.set ? `<div class="card stack"><h3>Set up your targets</h3><div class="muted">Enter your weight, height and age to get your calorie and protein goals.</div><button class="btn primary block" data-action="goto" data-tab="plan" type="button">Set up</button></div>` : ''}

    <div class="hero ${firstVar ? '' : 'gym'}" ${heroBg}>
      <div class="hero-shade"></div>
      ${firstVar ? '' : `<svg class="hero-ico" viewBox="0 0 24 24">${QI.dumbbell}</svg>`}
      <div class="hero-content">
        <div class="hero-day">DAY ${dayNo} OF YOUR BULK</div>
        <div class="hero-title">${esc(S.active ? S.active.dayName : nd.name)}</div>
        <div class="hero-meta">${nd.exercises.length} exercises · ~${estMin} min${firstVar ? ` · starts with ${esc(firstVar.name)}` : ''}</div>
        ${heroBtn}
      </div>
    </div>

    ${scoreCardHTML()}

    <div class="card missions">
      <div class="row between" style="margin-bottom:6px">
        <div class="streak ${ps.streak.current ? 'lit' : ''}"><span class="flame">${ICON(I.flame)}</span><b class="num">${ps.streak.current}</b><span>day streak</span></div>
        <span class="muted small">${done}/3 today</span>
      </div>
      ${mRow(m.train, 'Train', m.train ? 'Done' : `${esc(nd.name)} ›`, 'train')}
      ${mRow(m.protein, `Hit ${t.protein} g protein`, `${fmtN(m.proteinG)} g`, 'today', `<span class="m-bar"><i data-w="${Math.min(100, Math.round((m.proteinG / t.protein) * 100))}%"></i></span>`)}
      ${mRow(m.weight, 'Log your weight', m.weight ? `${S.weights[td]} kg` : 'Not yet ›', 'weight')}
      <div class="week" style="margin-top:14px">${week.map((d) => `<div class="d ${d.isToday ? 'today' : ''}">${'SMTWTFS'[parseD(d.d).getDay()]}<span class="dot ${d.on ? 'on' : ''}">${d.on ? '✓' : ''}</span></div>`).join('')}</div>
      <div class="muted small" style="margin-top:10px">2 of 3 missions keeps your streak alive · best ${ps.streak.best} days</div>
    </div>

    ${wsCardHTML()}

    ${challengeTodayHTML()}

    <div class="card rings-card tap" data-action="goto" data-tab="today" role="button" aria-label="Open food log">
      ${ringsSVG([
        { pct: tot.kcal / t.kcal, color: 'var(--accent-2)' },
        { pct: tot.p / t.protein, color: 'var(--accent)' },
        { pct: sessions / weekGoal, color: 'var(--good)' },
      ], `Calories ${Math.round(tot.kcal)} of ${t.kcal}, protein ${Math.round(tot.p)} of ${t.protein} grams, ${sessions} of ${weekGoal} workouts this week`)}
      <div class="ring-legend">
        <div><div class="k c-kcal">Calories</div><div class="v"><span data-count="${Math.round(tot.kcal)}">0</span><small> / ${fmtN(t.kcal)}</small></div></div>
        <div><div class="k c-prot">Protein</div><div class="v"><span data-count="${Math.round(tot.p)}">0</span><small> / ${t.protein} g</small></div></div>
        <div><div class="k c-work">Workouts</div><div class="v">${sessions}<small> / ${weekGoal} this week</small></div></div>
      </div>
    </div>

    <div class="card level">
      <div class="row between">
        <div><div class="eyebrow">Level ${ps.level}</div><div class="lvl-name">${LEVELS[Math.min(ps.level, LEVELS.length) - 1]}</div></div>
        <div class="lvl-badge num">${ps.level}</div>
      </div>
      <div class="xp"><div class="xp-fill" data-w="${lvlPct}%"></div></div>
      <div class="row between muted small"><span><span data-count="${ps.xp}">0</span> XP</span><span>${fmtN(lvlTo - ps.xp)} XP to Level ${ps.level + 1}</span></div>
      <div class="badges">${ps.badges.map((b) => `
        <button class="badge-tile ${b.earned ? 'earned' : ''}" data-badge="${b.id}" type="button" aria-label="${esc(b.name)}${b.earned ? ' earned' : ' locked'}">
          <span class="b-ico">${ICON(b.icon)}</span><span class="b-name">${esc(b.name)}</span>
        </button>`).join('')}</div>
      ${nextBadge ? `<div class="next-badge"><span>Next: ${esc(nextBadge.name)}</span><span class="num">${fmtN(Math.min(nextBadge.have, nextBadge.need))}/${fmtN(nextBadge.need)}</span></div>` : '<div class="next-badge">All badges earned. Legend status.</div>'}
    </div>

    <div class="quick">
      <button data-action="goto" data-tab="today" type="button"><span class="qi" style="background:var(--accent-2)"><svg viewBox="0 0 24 24">${QI.food}</svg></span><b>Log food</b><span class="muted small">${fmtN(Math.max(0, t.kcal - tot.kcal))} kcal left</span></button>
      <button data-action="goto" data-tab="weight" type="button"><span class="qi" style="background:var(--accent)"><svg viewBox="0 0 24 24">${QI.weight}</svg></span><b>Log weight</b><span class="muted small">${S.weights[td] != null ? `Today: ${S.weights[td]} kg` : 'Not logged today'}</span></button>
    </div>

    <div class="section-label">Weight</div>
    <div class="card tap row between" data-action="goto" data-tab="weight" role="button" aria-label="Open weight">
      <div>
        <div class="big-kcal" style="font-size:30px">${w0 != null ? `${r1(w0)}<span class="muted" style="font-size:17px;font-weight:500"> kg</span>` : '—'}</div>
        <div class="muted small">${wd != null ? `${wd >= 0 ? '+' : '−'}${Math.abs(wd).toFixed(2)} kg vs last week · 7-day avg` : w0 != null ? '7-day average' : 'Log a weigh-in to start'}</div>
      </div>
      <div class="row">${sparkSVG()}<span class="chev">›</span></div>
    </div>`;

  animateHome();
  view.querySelectorAll('[data-badge]').forEach((btn) => btn.addEventListener('click', () => {
    const b = ps.badges.find((x) => x.id === btn.dataset.badge);
    toast(b.earned ? `${b.name}: earned!` : `${b.name}: ${fmtN(Math.min(b.have, b.need))}/${fmtN(b.need)}`);
  }));
  if (done === 3 && S.confettiDay !== td) { S.confettiDay = td; save(); setTimeout(() => { confetti(); toast('All 3 missions done!'); }, 500); }
}

/* ======================================================================
   FOOD
   ====================================================================== */
let foodDate = today();
let foodQuery = '';
let foodGroup = 'All';

const allFoods = () => [...S.customFoods.map((f) => ({ ...f, group: 'My foods', custom: true })), ...FOODS];

function dayTotals(date) {
  return (S.food[date] || []).reduce((t, it) => ({
    kcal: t.kcal + it.kcal * it.qty, p: t.p + it.p * it.qty, c: t.c + it.c * it.qty, f: t.f + it.f * it.qty,
  }), { kcal: 0, p: 0, c: 0, f: 0 });
}

function macroBar(label, val, target, unit = 'g', cls = '') {
  const pct = target > 0 ? Math.min(100, (val / target) * 100) : 0;
  const over = target > 0 && val > target * 1.1;
  return `<div class="macro ${cls}">
    <div class="lbl"><span>${label}</span><b>${fmtN(val)} / ${fmtN(target)} ${unit}</b></div>
    <div class="bar" role="progressbar" aria-label="${label}" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><div class="fill ${over ? 'over' : ''}" style="width:${pct}%"></div></div>
  </div>`;
}

function foodListHTML() {
  const q = foodQuery.trim().toLowerCase();
  const list = allFoods().filter((f) => (foodGroup === 'All' || f.group === foodGroup) && (!q || f.name.toLowerCase().includes(q)));
  if (!list.length) return `<div class="empty">No foods match. Add it as a custom food.</div>`;
  return list.map((f) => `
    <div class="item">
      <button class="grow btn ghost" style="text-align:left;border:none;padding:0;min-height:0" data-action="pick-food" data-id="${esc(f.id)}" type="button">
        <div class="name">${esc(f.name)}</div>
        <div class="muted small">${esc(f.portion)} · ${fmtN(f.kcal)} kcal · ${r1(f.p)} g protein</div>
      </button>
      ${f.custom ? `<button class="icon-btn" title="Delete custom food" aria-label="Delete ${esc(f.name)}" data-action="del-custom" data-id="${esc(f.id)}" type="button">✕</button>` : ''}
      <button class="icon-btn" aria-label="Add ${esc(f.name)}" data-action="pick-food" data-id="${esc(f.id)}" type="button">＋</button>
    </div>`).join('');
}

function viewFood() {
  setHeader('Food');
  const t = targets();
  const tot = dayTotals(foodDate);
  const items = S.food[foodDate] || [];
  const isToday = foodDate === today();
  const groups = ['All', ...(S.customFoods.length ? ['My foods'] : []), 'Protein', 'Meals', 'Snacks'];
  const remaining = t.kcal - tot.kcal;

  view.innerHTML = `
    ${!S.profile.set ? `<div class="card"><h2>Set your targets first</h2><p class="muted">Enter your weight, height and activity to get your calorie and protein targets. Until then, the numbers below use a 65 kg example.</p><button class="btn primary block" data-action="goto" data-tab="plan" type="button">Set my targets</button></div>` : ''}
    <div class="card datenav">
      <button class="icon-btn" data-action="day" data-n="-1" aria-label="Previous day" type="button">‹</button>
      <strong>${isToday ? 'Today' : esc(fmtDate(foodDate))}</strong>
      <button class="icon-btn" data-action="day" data-n="1" aria-label="Next day" type="button" ${isToday ? 'disabled' : ''}>›</button>
    </div>

    <div class="card stack">
      <div class="row between">
        <div><div class="big-kcal">${fmtN(tot.kcal)}</div><div class="muted">of ${fmtN(t.kcal)} kcal</div></div>
        <div style="text-align:right"><div class="num" style="font-size:1.2rem;font-weight:600;color:${remaining >= 0 ? 'var(--text-primary)' : 'var(--warn)'}">${remaining >= 0 ? fmtN(remaining) + ' left' : fmtN(-remaining) + ' over'}</div><div class="muted small">kcal</div></div>
      </div>
      ${macroBar('Calories', tot.kcal, t.kcal, 'kcal', 'kcal')}
      ${macroBar('Protein', tot.p, t.protein)}
      ${macroBar('Carbs', tot.c, t.carbs)}
      ${macroBar('Fat', tot.f, t.fat)}
    </div>

    <div class="card">
      <h2>Logged ${isToday ? 'today' : ''} <span class="muted">(${items.length})</span></h2>
      ${items.length ? `<div class="list">${items.map((it) => `
        <div class="item">
          <div class="grow"><div class="name">${esc(it.name)} ${it.qty !== 1 ? `<span class="muted">× ${it.qty}</span>` : ''}</div>
          <div class="muted small">${fmtN(it.kcal * it.qty)} kcal · P ${r1(it.p * it.qty)} · C ${r1(it.c * it.qty)} · F ${r1(it.f * it.qty)}</div></div>
          <button class="icon-btn" aria-label="Remove ${esc(it.name)}" data-action="del-log" data-uid="${it.uid}" type="button">${ICON(I.trash)}</button>
        </div>`).join('')}</div>` : `<div class="empty">Nothing logged yet. Add foods below.</div>`}
    </div>

    <div class="card stack">
      <div class="row between"><h2 style="margin:0">Add food</h2><button class="btn sm" data-action="custom-food" type="button">+ Custom</button></div>
      <input id="food-search" type="search" placeholder="Search: dal, egg, momo…" value="${esc(foodQuery)}" aria-label="Search foods">
      <div class="chips">${groups.map((g) => `<button class="chip ${g === foodGroup ? 'on' : ''}" data-action="group" data-g="${g}" type="button">${g}</button>`).join('')}</div>
      <div class="list" id="food-list">${foodListHTML()}</div>
      <details class="hand-guide">
        <summary class="row between"><b>No food scale? Use your hand</b><span class="chev">›</span></summary>
        <div class="hand-list">
          <div><span class="hg-k">Palm</span><span>1 serving of meat, fish, paneer or eggs (2–3). About 25 g protein.</span></div>
          <div><span class="hg-k">Fist</span><span>1 cup of rice, chiura, dal or tarkari. A normal plate of bhat is about 2 fists.</span></div>
          <div><span class="hg-k">Cupped hand</span><span>1 handful of bhatmas, peanuts or chana.</span></div>
          <div><span class="hg-k">Thumb</span><span>1 spoon of ghee, oil or peanut butter.</span></div>
        </div>
        <p class="muted small" style="margin:8px 0 0">Bigger serving than shown? Use the + button for 1.5× or 2×. Close is good enough. The weekly weigh-in corrects any guesswork.</p>
      </details>
      <p class="muted small" style="margin:0">Food values are approximate. No weighing needed: pick the portion that looks closest.</p>
    </div>`;

  $('#food-search').addEventListener('input', (e) => { foodQuery = e.target.value; $('#food-list').innerHTML = foodListHTML(); });
}

function pickFood(id) {
  const f = allFoods().find((x) => x.id === id); if (!f) return;
  openSheet(`
    <h3>${esc(f.name)}</h3>
    <div class="muted">1 portion = ${esc(f.portion)}</div>
    <div class="stepper">
      <button type="button" data-step="-0.5" aria-label="Less">−</button>
      <input id="qty" type="number" inputmode="decimal" min="0.25" step="0.25" value="1" aria-label="Portions">
      <button type="button" data-step="0.5" aria-label="More">＋</button>
    </div>
    <div id="qty-preview" class="muted"></div>
    <div class="grid2"><button class="btn" data-close type="button">Cancel</button><button class="btn primary" id="add-food" type="button">Add</button></div>
  `, (b) => {
    const q = $('#qty', b);
    const upd = () => { const n = num(q.value) || 0; $('#qty-preview', b).textContent = `${fmtN(f.kcal * n)} kcal · P ${r1(f.p * n)} g · C ${r1(f.c * n)} g · F ${r1(f.f * n)} g`; };
    b.querySelectorAll('[data-step]').forEach((s) => s.onclick = () => { q.value = Math.max(0.25, (num(q.value) || 0) + Number(s.dataset.step)); upd(); });
    q.oninput = upd; upd();
    $('#add-food', b).onclick = () => {
      const n = num(q.value); if (!n || n <= 0) return toast('Enter an amount');
      (S.food[foodDate] ||= []).push({ uid: uid(), name: f.name, portion: f.portion, qty: n, kcal: f.kcal, p: f.p, c: f.c, f: f.f });
      save(); closeSheet(); toast(`Added ${f.name}`); viewFood();
    };
  });
}

function customFoodSheet() {
  openSheet(`
    <h3>Custom food</h3>
    <label>Name<input id="cf-name" placeholder="e.g. Hostel canteen khana set"></label>
    <label>Portion<input id="cf-portion" placeholder="e.g. 1 plate"></label>
    <div class="grid2">
      <label>Calories (kcal)<input id="cf-kcal" type="number" inputmode="decimal"></label>
      <label>Protein (g)<input id="cf-p" type="number" inputmode="decimal"></label>
      <label>Carbs (g)<input id="cf-c" type="number" inputmode="decimal"></label>
      <label>Fat (g)<input id="cf-f" type="number" inputmode="decimal"></label>
    </div>
    <div class="grid2"><button class="btn" data-close type="button">Cancel</button><button class="btn primary" id="cf-save" type="button">Save food</button></div>
  `, (b) => {
    $('#cf-save', b).onclick = () => {
      const name = $('#cf-name', b).value.trim();
      const kcal = num($('#cf-kcal', b).value);
      if (!name || kcal == null) return toast('Name and calories are required');
      S.customFoods.unshift({ id: 'c-' + uid(), name, portion: $('#cf-portion', b).value.trim() || '1 portion', kcal,
        p: num($('#cf-p', b).value) || 0, c: num($('#cf-c', b).value) || 0, f: num($('#cf-f', b).value) || 0 });
      save(); closeSheet(); foodGroup = 'My foods'; toast('Saved — tap it to log'); viewFood();
    };
  });
}

/* ======================================================================
   TRAIN
   ====================================================================== */
const getDay = (id) => [...PROGRAM, ...WEEK, ...HOME_PROGRAM].find((d) => d.id === id);
const isSec = (def) => def.unit === 'sec';
const todayWeek = () => WEEK.find((d) => d.day === new Date().getDay());

// Resolve a home slot + chosen variation into an exercise definition.
function homeDef(slot, varId) {
  const v = (HOME_EX[varId] && slot.options.includes(varId) ? HOME_EX[varId] : HOME_EX[slot.def]) || HOME_EX[slot.options.find((o) => HOME_EX[o])] || HOME_EX.Pushups;
  return { ...slot, name: v.name, varId: v.id, unit: v.unit, load: v.load, inc: v.load ? 1 : 0, equip: v.equip, home: true };
}
// Each exercise in a workout carries its own definition, so custom plans (added/removed exercises) work.
function activeDef(i) {
  const ae = S.active.exercises[i];
  const base = ae.def || getDay(S.active.dayId)?.exercises[i];
  return base.home || (!ae.def && getDay(S.active.dayId)?.home) ? homeDef({ ...base, home: true }, ae.varId) : base;
}
const fmtSet = (s, unit) => (unit === 'sec' ? `${s.r}s` : unit === 'reps' ? (s.w > 0 ? `${s.w}kg×${s.r}` : `${s.r}`) : `${s.w || 0}×${s.r}`);

function lastFor(name) {
  for (let i = S.workouts.length - 1; i >= 0; i--) {
    const ex = S.workouts[i].exercises.find((e) => e.name === name);
    if (ex && ex.sets.length) return { ex, date: S.workouts[i].date };
  }
  return null;
}

// Double progression. Gym/backpack: add weight. Bodyweight: move to the next harder variation.
function suggestion(exDef) {
  const last = lastFor(exDef.name);
  const sec = isSec(exDef);
  if (!last) {
    if (exDef.home && exDef.load) return { w: '', tip: `First time: fill a backpack (books/water bottles) so ${exDef.lo}–${exDef.hi} reps feel hard by the end. Weigh it on your scale and enter the kg.`, up: false };
    return exDef.home
      ? { w: '', tip: `First time: do as many clean ${sec ? 'seconds' : 'reps'} as you can, stopping 1–2 short of failure. Target ${exDef.lo}–${exDef.hi}${sec ? ' s' : ' reps'}.`, up: false }
      : { w: '', tip: `First time: pick a weight you can lift for ${exDef.lo}–${exDef.hi} reps with 2–3 reps to spare.`, up: false };
  }
  const sets = last.ex.sets;
  const unit = exDef.home ? exDef.unit : 'kg';
  const lastTxt = sets.map((s) => fmtSet(s, unit)).join(', ');
  const when = fmtDate(last.date, { day: 'numeric', month: 'short' });
  const hitTop = sets.length >= exDef.sets && sets.every((s) => s.r >= exDef.hi);
  const topW = Math.max(0, ...sets.map((s) => s.w || 0));

  if (exDef.home && exDef.load) {
    if (hitTop) return { w: r1(topW + 1), tip: `Last (${when}): ${lastTxt}. You hit ${exDef.hi} on every set, so add about 1 kg to the bag (a book or a bottle).`, up: true };
    return { w: topW || '', tip: `Last (${when}): ${lastTxt}. Same bag, and beat it by at least 1 rep.`, up: false };
  }
  if (exDef.home) {
    if (hitTop) {
      const nxt = exDef.options[exDef.options.indexOf(exDef.varId) + 1];
      if (nxt) return { w: '', tip: `Last (${when}): ${lastTxt}. You hit ${exDef.hi}${sec ? ' s' : ''} on every set, so level up to ${HOME_EX[nxt].name}.`, up: true, next: nxt };
      return { w: '', tip: `Last (${when}): ${lastTxt}. Top of range, so go slower (3 s down, 1 s pause) or add a set.`, up: true };
    }
    return { w: '', tip: `Last (${when}): ${lastTxt}. ${sec ? 'Add 5 seconds to at least one set.' : 'Beat it by at least 1 rep on one set.'}`, up: false };
  }
  if (hitTop && exDef.inc > 0) return { w: r1(topW + exDef.inc), tip: `Last (${when}): ${lastTxt}. You hit ${exDef.hi} reps on every set, so add ${exDef.inc} kg.`, up: true };
  if (hitTop) return { w: topW || '', tip: `Last: ${lastTxt}. Top of range hit, so make it harder (slower reps, a pause, or a harder variation).`, up: true };
  return { w: topW || '', tip: `Last: ${lastTxt}. Same weight, and aim to beat it by at least 1 rep.`, up: false };
}

function nextDayIndex(days) {
  if (days === WEEK) return WEEK.findIndex((d) => d.day === new Date().getDay());
  const ids = days.map((d) => d.id);
  for (let i = S.workouts.length - 1; i >= 0; i--) {
    const k = ids.indexOf(S.workouts[i].dayId);
    if (k >= 0) return (k + 1) % days.length;
  }
  return 0;
}

const estMinutes = (items) => Math.max(1, Math.round(items.reduce((n, it) => n + it.sets * (45 + (it.def.rest || 60)), 0) / 60));

/* ---------- Workout options (shown before every workout) ---------- */
let plan = null; // { dayId, items: [{ def, varId, sets, on }] }

function defaultItems(day) {
  return day.exercises.map((ex) => ({
    def: { ...ex, home: !!day.home },
    varId: day.home ? (S.homeChoice[ex.key] && ex.options.includes(S.homeChoice[ex.key]) ? S.homeChoice[ex.key] : ex.def) : undefined,
    sets: ex.sets, on: true,
  }));
}

function openPlan(dayId) {
  const day = getDay(dayId); if (!day) return;
  let items = defaultItems(day);
  const pref = S.dayPrefs?.[dayId];
  if (pref?.length) {
    // Re-apply saved choices onto the current program, keep any extra exercises you added
    items = items.map((it) => { const p = pref.find((x) => x.key === it.def.key); return p ? { ...it, sets: p.sets, on: p.on, varId: it.def.home && it.def.options.includes(p.varId) ? p.varId : it.varId } : it; });
    pref.filter((p) => p.extra && (!p.def.home || HOME_EX[p.varId])).forEach((p) => items.push({ def: p.def, varId: p.varId, sets: p.sets, on: p.on, extra: true }));
  }
  plan = { dayId, items };
  tab = 'train'; syncTabbar(); window.scrollTo(0, 0); viewTrain();
}

function itemDef(it) { return it.def.home ? homeDef(it.def, it.varId) : it.def; }

function viewPlanScreen() {
  const day = getDay(plan.dayId);
  const onItems = plan.items.filter((it) => it.on);
  const totalSets = onItems.reduce((n, it) => n + it.sets, 0);
  setHeader(day.name, '', day.home && day.day != null ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][day.day] : 'Workout options');
  const needsBag = onItems.some((it) => itemDef(it).load);
  view.innerHTML = `
    <button class="back-link" data-p="back" type="button">‹ All workouts</button>
    <div class="card p-summary">
      <div><b class="num">${onItems.length}</b><span>exercises</span></div>
      <div><b class="num">${totalSets}</b><span>sets</span></div>
      <div><b class="num">~${estMinutes(onItems)}</b><span>minutes</span></div>
    </div>
    <div class="p-list">
      ${plan.items.map((it, i) => {
        const d = itemDef(it); const v = d.home ? HOME_EX[d.varId] : null;
        const range = d.lo === d.hi ? `${d.lo}` : `${d.lo}–${d.hi}`;
        return `<div class="p-item ${it.on ? '' : 'off'}">
          ${v ? `<button class="p-thumb" data-action="guide" data-id="${v.id}" type="button" aria-label="How to do ${esc(v.name)}"><img src="${v.images[1]}" alt="" loading="lazy"></button>`
              : `<div class="p-thumb gym"><svg viewBox="0 0 24 24"><path d="M6 7v10M18 7v10M3 9.5v5M21 9.5v5M6 12h12"/></svg></div>`}
          <div class="p-main">
            <div class="p-name">${esc(d.name)}</div>
            <div class="muted small">${range}${isSec(d) ? ' s' : ' reps'}${d.note ? ` · ${esc(d.note)}` : ''}${v?.equip ? ` · ${esc(v.equip)}` : ''}</div>
            ${d.home && d.options.length > 1 ? `<label class="p-var"><span>${esc(v.name)} ▾</span><select data-pvar="${i}" aria-label="Variation for ${esc(d.slot)}">${d.options.map((id, k) => `<option value="${id}" ${id === d.varId ? 'selected' : ''}>${k + 1}. ${esc(HOME_EX[id].name)}</option>`).join('')}</select></label>` : ''}
            <div class="p-sets">
              <button data-p="sets" data-i="${i}" data-d="-1" type="button" aria-label="Fewer sets" ${it.sets <= 1 ? 'disabled' : ''}>−</button>
              <b class="num">${it.sets}</b><span>sets</span>
              <button data-p="sets" data-i="${i}" data-d="1" type="button" aria-label="More sets" ${it.sets >= 8 ? 'disabled' : ''}>+</button>
            </div>
          </div>
          <button class="p-toggle ${it.on ? 'on' : ''}" data-p="toggle" data-i="${i}" type="button" aria-label="${it.on ? 'Remove' : 'Include'} ${esc(d.name)}">${it.on ? '✓' : '+'}</button>
        </div>`;
      }).join('')}
    </div>
    <button class="btn block" data-p="add" type="button">+ Add exercise</button>
    ${S.dayPrefs?.[plan.dayId] ? '<button class="g-skip" data-p="reset" type="button">Reset this day to default</button>' : ''}
    <div class="p-start-space"></div>
    <div class="p-start"><button class="btn go block" data-p="start" type="button" ${onItems.length ? '' : 'disabled'}>Start · ${onItems.length} exercises · ~${estMinutes(onItems)} min</button></div>`;
}

function libraryIds(dayIsHome) {
  if (!dayIsHome) {
    const seen = new Map();
    PROGRAM.forEach((d) => d.exercises.forEach((e) => { if (!seen.has(e.name)) seen.set(e.name, e); }));
    return [...seen.values()];
  }
  return Object.values(HOME_EX);
}

const MUSCLE_GROUP = (m) => (/chest/.test(m) ? 'Chest' : /biceps|triceps|forearms/.test(m) ? 'Arms' : /abdominals|obliques/.test(m) ? 'Abs' : /shoulders/.test(m) ? 'Shoulders' : /quadriceps|hamstrings|calves|adductors|abductors/.test(m) ? 'Legs' : /glutes|lower back/.test(m) ? 'Glutes & back' : 'Back');

function addExerciseSheet() {
  const day = getDay(plan.dayId);
  if (!day.home) {
    const list = libraryIds(false);
    openSheet(`<h3>Add exercise</h3><div class="list">${list.map((e, k) => `<button class="item btn ghost" style="text-align:left;border-radius:0" data-add="${k}" type="button"><span class="grow"><span class="name">${esc(e.name)}</span><br><span class="muted small">${e.sets} × ${e.lo}–${e.hi}</span></span><span class="chev">＋</span></button>`).join('')}</div>`, (b) => {
      b.querySelectorAll('[data-add]').forEach((btn) => btn.onclick = () => {
        const e = list[+btn.dataset.add];
        plan.items.push({ def: { ...e, key: 'x-' + uid(), home: false }, sets: e.sets, on: true, extra: true });
        closeSheet(); viewPlanScreen(); toast(`Added ${e.name}`);
      });
    });
    return;
  }
  const groups = {};
  Object.values(HOME_EX).forEach((v) => { const g = MUSCLE_GROUP(v.muscles[0] || ''); (groups[g] ||= []).push(v); });
  const order = ['Chest', 'Arms', 'Abs', 'Shoulders', 'Legs', 'Glutes & back', 'Back'].filter((g) => groups[g]);
  openSheet(`<h3>Add exercise</h3>
    <div class="chips" id="lib-chips">${order.map((g, k) => `<button class="chip ${k === 0 ? 'on' : ''}" data-g="${g}" type="button">${g}</button>`).join('')}</div>
    <div class="guide-grid" id="lib-grid"></div>`, (b) => {
    const show = (g) => {
      b.querySelectorAll('#lib-chips .chip').forEach((c) => c.classList.toggle('on', c.dataset.g === g));
      $('#lib-grid', b).innerHTML = groups[g].map((v) => `<button class="guide-tile" data-add="${v.id}" type="button"><img src="${v.images[1]}" alt="" loading="lazy"><span>${esc(v.name)}</span></button>`).join('');
      b.querySelectorAll('[data-add]').forEach((btn) => btn.onclick = () => {
        const v = HOME_EX[btn.dataset.add];
        const sec = v.unit === 'sec';
        plan.items.push({ def: { key: 'x-' + uid(), slot: v.name, options: [v.id], def: v.id, sets: 3, lo: sec ? 20 : 10, hi: sec ? 45 : 15, unit: v.unit, rest: 60, note: '', home: true }, varId: v.id, sets: 3, on: true, extra: true });
        closeSheet(); viewPlanScreen(); toast(`Added ${v.name}`);
      });
    };
    b.querySelectorAll('#lib-chips .chip').forEach((c) => c.onclick = () => show(c.dataset.g));
    show(order[0]);
  });
}

function startFromPlan() {
  const day = getDay(plan.dayId);
  const items = plan.items.filter((it) => it.on);
  if (!items.length) return toast('Pick at least one exercise');
  // remember choices for next time
  (S.dayPrefs ||= {})[plan.dayId] = plan.items.map((it) => ({ key: it.def.key, varId: it.varId, sets: it.sets, on: it.on, ...(it.extra ? { extra: true, def: it.def } : {}) }));
  items.forEach((it) => { if (it.def.home && !it.extra) S.homeChoice[it.def.key] = it.varId; });
  S.active = {
    dayId: day.id, dayName: day.home && day.short ? `${day.name}` : day.name, date: today(), started: Date.now(), pos: { ex: 0, set: 0 }, phase: 'work',
    exercises: items.map((it) => {
      const d = itemDef(it); const sg = suggestion({ ...d, sets: it.sets });
      return { name: d.name, varId: d.varId, unit: d.home ? d.unit : 'kg', def: { ...it.def }, sets: Array.from({ length: it.sets }, () => ({ w: sg.w, r: '', done: false })) };
    }),
  };
  plan = null; unlockAudio(); save(); viewTrain();
}

view.addEventListener('click', (e) => {
  const b = e.target.closest('[data-p]'); if (!b || !plan) return;
  const i = +b.dataset.i;
  switch (b.dataset.p) {
    case 'back': plan = null; window.scrollTo(0, 0); viewTrain(); break;
    case 'sets': plan.items[i].sets = Math.max(1, Math.min(8, plan.items[i].sets + Number(b.dataset.d))); viewPlanScreen(); break;
    case 'toggle': plan.items[i].on = !plan.items[i].on; viewPlanScreen(); break;
    case 'add': addExerciseSheet(); break;
    case 'reset': delete S.dayPrefs[plan.dayId]; save(); openPlan(plan.dayId); toast('Back to default'); break;
    case 'start': startFromPlan(); break;
  }
});
view.addEventListener('change', (e) => {
  const sel = e.target.closest('select[data-pvar]'); if (!sel || !plan) return;
  plan.items[+sel.dataset.pvar].varId = sel.value; viewPlanScreen();
});

// Kept for older buttons: starting a day now always goes through the options screen.
function startWorkout(dayId) { openPlan(dayId); }

function guideSheet(varId) {
  const v = HOME_EX[varId]; if (!v) return;
  openSheet(`
    <div class="row between"><h3>${esc(v.name)}</h3><button class="icon-btn" data-close aria-label="Close" type="button">✕</button></div>
    <div class="ex-imgs big">${v.images.map((src, k) => `<figure><img src="${src}" alt="${esc(v.name)}: ${k ? 'end' : 'start'} position"><figcaption>${k ? 'End' : 'Start'}</figcaption></figure>`).join('')}</div>
    <div class="muted small">Level: ${esc(v.level)} · Works: ${esc(v.muscles.join(', '))}${v.equip ? ` · Needs: ${esc(v.equip)}` : ''}</div>
    <ol class="steps">${v.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
    <div class="muted small">Images and instructions: free-exercise-db (public domain).</div>`);
}

function viewTrain() {
  if (S.active) return renderGuided();
  closeGuided();
  if (plan) return viewPlanScreen();
  setHeader('Train');
  const home = S.trainMode === 'home';
  const recent = S.workouts.slice(-12).reverse();
  const td = today(); const wkStart = addDays(td, -parseD(td).getDay());
  const doneThisWeek = new Set(S.workouts.filter((w) => w.date >= wkStart).map((w) => w.dayId));
  const todayDow = new Date().getDay();
  const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

  view.innerHTML = `
    <div class="seg" role="group" aria-label="Where are you training?">
      <button type="button" class="${!home ? 'on' : ''}" data-action="mode" data-v="gym">Gym</button>
      <button type="button" class="${home ? 'on' : ''}" data-action="mode" data-v="home">Home (no equipment)</button>
    </div>
    <div class="section-label">30-day challenges</div>
    ${challengeCardsHTML()}
    <div class="section-label">${home ? 'Weekly plan' : 'Gym program'}</div>
    ${home ? `
      <div class="wk-list">
        ${[...WEEK.slice(todayDow), ...WEEK.slice(0, todayDow)].map((d) => {
          const isToday = d.day === todayDow; const done = doneThisWeek.has(d.id);
          const mins = estMinutes(defaultItems(d));
          return `<button class="wk-row ${isToday ? 'today' : ''} ${done ? 'done' : ''}" data-action="plan" data-day="${d.id}" type="button">
            <span class="wk-dow">${DOW[d.day]}</span>
            <span class="wk-main"><b>${esc(d.name)}</b><small>${d.exercises.length} exercises · ~${mins} min</small></span>
            <span class="wk-state">${done ? '<span class="badge">✓ Done</span>' : isToday ? '<span class="badge today">Today</span>' : ''}</span>
            <span class="chev">›</span>
          </button>`;
        }).join('')}
      </div>
      <p class="muted small" style="margin:0 4px">Tap a day to see its exercises, swap variations, change sets, or add and remove exercises before you start. Your choices are remembered for next week.</p>`
    : `<div class="card">
      <h2>Start a workout</h2>
      <div class="day-grid">
        ${PROGRAM.map((d, i) => `
          <button class="day-btn ${i === nextDayIndex(PROGRAM) ? 'next' : ''}" data-action="plan" data-day="${d.id}" type="button">
            <b>${d.name}</b>
            <span class="muted small">${d.exercises.length} exercises${i === nextDayIndex(PROGRAM) ? ' · up next' : ''}</span>
          </button>`).join('')}
      </div>
      <p class="muted small" style="margin:12px 0 0">Suggested week: Upper A (Sun), Lower A (Mon), rest (Tue), Upper B (Wed), Lower B (Thu). Deload every 6th week by doing half the sets.</p>
    </div>`}
    ${home ? `<details class="card lib">
      <summary class="row between"><h2 style="margin:0">Exercise library</h2><span class="muted small">${Object.keys(HOME_EX).length} exercises ›</span></summary>
      <div class="guide-grid" style="margin-top:12px">${Object.values(HOME_EX).map((v) => `
        <button class="guide-tile" data-action="guide" data-id="${v.id}" type="button">
          <img src="${v.images[1]}" alt="" loading="lazy"><span>${esc(v.name)}</span>
        </button>`).join('')}</div>
    </details>` : ''}
    <div class="card">
      <h2>History</h2>
      ${recent.length ? `<div class="list">${recent.map((w) => {
        const sets = w.exercises.reduce((n, e) => n + e.sets.length, 0);
        const vol = w.exercises.reduce((n, e) => n + (e.unit === 'sec' ? 0 : e.sets.reduce((m, s) => m + (s.w || 0) * s.r, 0)), 0);
        return `<details class="item" style="display:block">
          <summary class="row between"><span><b>${esc(w.dayName)}</b> <span class="muted">· ${esc(fmtDate(w.date))}</span></span><span class="muted small">${sets} sets${vol ? ` · ${fmtN(vol)} kg` : ''}</span></summary>
          <div class="stack" style="margin-top:8px">
            ${w.exercises.map((e) => `<div class="small"><b>${esc(e.name)}</b>: <span class="muted">${e.sets.map((s) => fmtSet(s, e.unit || 'kg')).join(', ')}</span></div>`).join('')}
            <button class="btn sm danger" data-action="del-workout" data-id="${w.id}" type="button">Delete workout</button>
          </div>
        </details>`;
      }).join('')}</div>` : `<div class="empty">No workouts yet. Start with today's day.</div>`}
    </div>`;
}

const viewSession = () => renderGuided();

function finishWorkout() {
  const a = S.active;
  const exercises = a.exercises
    .map((e) => ({ name: e.name, unit: e.unit || 'kg', ...(e.varId ? { varId: e.varId } : {}), sets: e.sets.filter((s) => s.done || num(s.r) > 0).filter((s) => num(s.r) > 0).map((s) => ({ w: num(s.w) || 0, r: num(s.r) })) }))
    .filter((e) => e.sets.length);
  if (!exercises.length) {
    return confirmSheet('No sets logged. Discard this workout?', 'Discard', () => { S.active = null; save(); viewTrain(); });
  }
  S.workouts.push({ id: uid(), date: a.date, dayId: a.dayId, dayName: a.dayName, exercises });
  S.active = null; save(); stopRest(); toast('Workout saved'); viewTrain();
}

/* ======================================================================
   GUIDED WORKOUT (full-screen follow-along)
   ====================================================================== */
const C88 = 2 * Math.PI * 88;
let gTick = null, audioCtx = null, wakeLock = null;
const fmtDur = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${pad(s % 60)}` : `${s}s`);

function unlockAudio() {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch { /* no audio */ }
}
function beep(freq = 880, dur = 0.12) {
  try {
    unlockAudio();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = freq; o.connect(g); g.connect(audioCtx.destination);
    g.gain.setValueAtTime(0.25, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch { /* no audio */ }
}
async function keepAwake() {
  try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch { /* not supported */ }
}
function releaseAwake() { try { wakeLock?.release(); } catch { /* ignore */ } wakeLock = null; }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && S.active && tab === 'train') { keepAwake(); if (!$('#guided').hidden) renderGuided(); }
});

function nextPos(a) {
  const { ex, set } = a.pos;
  if (set + 1 < a.exercises[ex].sets.length) return { ex, set: set + 1 };
  for (let k = ex + 1; k < a.exercises.length; k++) if (a.exercises[k].sets.length) return { ex: k, set: 0 };
  return null;
}

function initDraft() {
  const a = S.active; const { ex, set } = a.pos; const def = activeDef(ex);
  const sets = a.exercises[ex].sets; const prev = set > 0 ? sets[set - 1] : null;
  const last = lastFor(def.name); const lastSet = last?.ex.sets[Math.min(set, last.ex.sets.length - 1)];
  const w = prev && prev.w !== '' && prev.w != null ? prev.w : sets[set].w;
  let r;
  if (isSec(def)) r = 0;
  else if (prev && num(prev.r) > 0) r = num(prev.r);
  else if (lastSet) r = lastSet.r;
  else r = def.lo;
  a.draft = { w: w === '' || w == null ? '' : w, r };
  a.holdStart = null;
}

function closeGuided() {
  document.body.classList.remove('guided-on');
  const el = $('#guided'); if (el) { el.hidden = true; el.innerHTML = ''; }
  clearInterval(gTick); gTick = null; releaseAwake();
}

function renderGuided() {
  const a = S.active; if (!a) return closeGuided();
  if (!a.pos) { a.pos = { ex: 0, set: 0 }; a.phase = 'work'; }
  if (a.phase === 'work' && !a.draft) initDraft();
  document.body.classList.add('guided-on');
  const el = $('#guided'); el.hidden = false;
  clearInterval(gTick); gTick = null; keepAwake();
  if (a.phase === 'rest') return renderRest(el);
  if (a.phase === 'done') return renderSummary(el);
  renderWork(el);
}

function gHeader(a) {
  const n = a.exercises.length;
  const dots = a.exercises.map((e, i) => `<i class="${e.sets.length && e.sets.every((s) => s.done) ? 'on' : i === a.pos.ex && a.phase !== 'done' ? 'cur' : ''}"></i>`).join('');
  return `<div class="g-top">
    <button class="g-x" data-g="menu" aria-label="Workout menu" type="button">✕</button>
    <div class="g-title">${esc(a.dayName)}</div>
    <button class="g-prog" data-g="list" type="button" aria-label="All exercises"><span class="g-dots">${dots}</span>${Math.min(a.pos.ex + 1, n)}/${n}</button>
  </div>`;
}

function holdHTML(a, def) {
  const t = a.holdStart ? Math.floor((Date.now() - a.holdStart) / 1000) : (num(a.draft.r) || 0);
  const pct = Math.min(1, t / def.lo);
  return `<div class="g-hold">
      <svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="88" class="trk"/><circle id="g-hold-ring" cx="100" cy="100" r="88" class="prg" stroke-dasharray="${C88.toFixed(1)}" style="stroke-dashoffset:${(C88 * (1 - pct)).toFixed(1)}"/></svg>
      <div class="g-hold-t"><div class="g-big num" id="g-hold-t">${t}</div><div class="muted">seconds · goal ${def.lo}–${def.hi}</div></div>
    </div>
    <button class="btn block ${a.holdStart ? 'danger' : 'primary'} g-holdbtn" data-g="hold" type="button">${a.holdStart ? 'Stop' : t ? 'Restart hold' : 'Start hold'}</button>`;
}

function renderWork(el) {
  const a = S.active; const i = a.pos.ex, j = a.pos.set;
  const def = activeDef(i); const bw = !!def.home; const sec = isSec(def);
  const sets = a.exercises[i].sets; const sg = suggestion(def);
  const imgs = bw ? HOME_EX[def.varId].images : null;
  const nx = nextPos(a);
  const nextTxt = nx ? (nx.ex === i ? `set ${nx.set + 1} of this` : activeDef(nx.ex).name) : 'finish';
  const range = def.lo === def.hi ? `${def.lo}` : `${def.lo}–${def.hi}`;
  const step = def.inc > 0 ? def.inc : 2.5;
  el.innerHTML = `${gHeader(a)}
    <div class="g-body">
      ${imgs
        ? `<button class="g-photo" data-action="guide" data-id="${def.varId}" type="button" aria-label="How to do ${esc(def.name)}"><img src="${imgs[0]}" alt="${esc(def.name)} start"><img class="b" src="${imgs[1]}" alt=""><span class="how">How to ›</span></button>`
        : `<div class="g-photo gym"><svg viewBox="0 0 24 24"><path d="M6 7v10M18 7v10M3 9.5v5M21 9.5v5M6 12h12"/></svg></div>`}
      <div class="g-name-row">
        <div><div class="g-name">${esc(def.name)}</div><div class="muted">Set ${j + 1} of ${sets.length} · target ${range}${sec ? ' s' : ' reps'}</div></div>
        ${bw && def.options.length > 1 ? `<label class="g-var"><span>Change${sg.next ? ' ↑' : ''}</span><select data-gvar="${i}" aria-label="Change variation">${def.options.map((id) => `<option value="${id}" ${id === def.varId ? 'selected' : ''}>${esc(HOME_EX[id].name)}${id === sg.next ? ' (level up)' : ''}</option>`).join('')}</select></label>` : ''}
      </div>
      ${sec ? holdHTML(a, def) : `
        ${!bw || def.load ? `<div class="g-weight"><button data-g="w" data-d="-${step}" type="button" aria-label="Less weight">−</button><div><b class="num" id="g-w">${a.draft.w === '' ? '—' : a.draft.w}</b> kg</div><button data-g="w" data-d="${step}" type="button" aria-label="More weight">+</button></div>` : ''}
        <div class="g-counter">
          <button data-g="r" data-d="-1" type="button" aria-label="One less rep">−</button>
          <div class="g-big num" id="g-r">${a.draft.r}</div>
          <button data-g="r" data-d="1" type="button" aria-label="One more rep">+</button>
        </div>
        <div class="g-unit muted">reps</div>`}
      <div class="tip ${sg.up ? 'up' : ''}">${esc(sg.tip)}</div>
      <button class="btn go block g-done" data-g="done" type="button">✓ Done set</button>
      <div class="g-next"><span>Then rest ${fmtDur(def.rest)}</span><span>Next: ${esc(nextTxt)}</span></div>
      <button class="g-skip" data-g="skip" type="button">Skip exercise ›</button>
    </div>`;
  if (sec && a.holdStart) startHoldTick(def);
}

function startHoldTick(def) {
  let beepedLo = false, beepedHi = false;
  const tick = () => {
    const a = S.active; if (!a || !a.holdStart) return clearInterval(gTick);
    const t = Math.floor((Date.now() - a.holdStart) / 1000);
    const tt = $('#g-hold-t'), ring = $('#g-hold-ring'); if (!tt) return clearInterval(gTick);
    tt.textContent = t; ring.style.strokeDashoffset = (C88 * (1 - Math.min(1, t / def.lo))).toFixed(1);
    if (t >= def.lo && !beepedLo) { beepedLo = true; beep(988, 0.25); }
    if (t >= def.hi && !beepedHi) { beepedHi = true; beep(1175, 0.4); try { navigator.vibrate?.(200); } catch { /* */ } }
  };
  clearInterval(gTick); tick(); gTick = setInterval(tick, 250);
}

function renderRest(el) {
  const a = S.active; const nd = activeDef(a.pos.ex);
  const img = nd.home ? HOME_EX[nd.varId].images[0] : null;
  el.innerHTML = `${gHeader(a)}
    <div class="g-body g-rest">
      <div class="eyebrow">Rest</div>
      <div class="g-hold">
        <svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="88" class="trk"/><circle id="g-rest-ring" cx="100" cy="100" r="88" class="prg rest" stroke-dasharray="${C88.toFixed(1)}"/></svg>
        <div class="g-hold-t"><div class="g-big num" id="g-rest-t">0:00</div><div class="muted">breathe · sip water</div></div>
      </div>
      <div class="row" style="justify-content:center;gap:12px">
        <button class="btn sm" data-g="rest-add" type="button">+30s</button>
        <button class="btn sm primary" data-g="rest-skip" type="button">Skip rest</button>
      </div>
      <div class="g-upnext card">
        ${img ? `<img src="${img}" alt="">` : ''}
        <div><div class="eyebrow">Next up</div><b>${esc(nd.name)}</b>
        <div class="muted small">Set ${a.pos.set + 1} of ${a.exercises[a.pos.ex].sets.length} · ${nd.lo === nd.hi ? nd.lo : nd.lo + '–' + nd.hi}${isSec(nd) ? ' s' : ' reps'}</div></div>
      </div>
    </div>`;
  let lastLeft = null;
  const tick = () => {
    const t = $('#g-rest-t'); if (!t || !S.active) return clearInterval(gTick);
    const left = Math.max(0, Math.ceil((a.restEnd - Date.now()) / 1000));
    t.textContent = `${Math.floor(left / 60)}:${pad(left % 60)}`;
    $('#g-rest-ring').style.strokeDashoffset = (C88 * (1 - left / Math.max(1, a.restTotal))).toFixed(1);
    if (left !== lastLeft && left > 0 && left <= 3) beep(660, 0.1);
    lastLeft = left;
    if (left === 0) {
      clearInterval(gTick); gTick = null;
      beep(988, 0.35); try { navigator.vibrate?.([200, 80, 200]); } catch { /* */ }
      a.phase = 'work'; a.draft = null; save(); renderGuided();
    }
  };
  tick(); gTick = setInterval(tick, 250);
}

function renderSummary(el) {
  const a = S.active;
  const done = a.exercises.flatMap((e) => e.sets.filter((s) => s.done).map((s) => ({ ...s, unit: e.unit })));
  const reps = done.filter((s) => s.unit !== 'sec').reduce((n, s) => n + (num(s.r) || 0), 0);
  const held = done.filter((s) => s.unit === 'sec').reduce((n, s) => n + (num(s.r) || 0), 0);
  const mins = Math.max(1, Math.round(((a.ended || Date.now()) - a.started) / 60000));
  el.innerHTML = `<div class="g-body g-sum">
    <div class="g-check"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-15"/></svg></div>
    <h1 class="large-title">Workout complete</h1>
    <div class="muted">${esc(a.dayName)}${S.profile.name ? ` · nice work, ${esc(S.profile.name)}` : ' · nice work'}</div>
    <div class="g-stats">
      <div><b class="num">${mins}</b><span>minutes</span></div>
      <div><b class="num">${done.length}</b><span>sets</span></div>
      <div><b class="num">${reps}</b><span>reps</span></div>
    </div>
    ${held ? `<div class="muted">Plus ${held} seconds of holds</div>` : ''}
    ${(() => {
      const prev = personalRecords();
      const fresh = a.exercises.map((e) => {
        const done = { ...e, sets: e.sets.filter((s) => s.done).map((s) => ({ w: num(s.w) || 0, r: num(s.r) || 0 })) };
        const v = bestOf(done); const p = prev[e.name];
        return v && p && v > p.v ? { name: e.name, v, was: p.v, unit: unitOf(e) } : null;
      }).filter(Boolean);
      return fresh.length ? `<div class="card pr-new"><div class="eyebrow">New personal record${fresh.length > 1 ? 's' : ''}</div>${fresh.map((f) => `<div class="row between"><span>${esc(f.name)}</span><b>${fmtBest(f.v, f.unit)} <span class="muted small">was ${f.was}</span></b></div>`).join('')}</div>` : '';
    })()}
    <button class="btn go block g-done" data-g="save" type="button">Save workout</button>
  </div>`;
}

function gMenu() {
  openSheet(`
    <h3>${esc(S.active.dayName)}</h3>
    <button class="btn block" id="gm-pause" type="button">Pause &amp; leave (resume later)</button>
    <button class="btn block" id="gm-finish" type="button">Finish &amp; save now</button>
    <button class="btn block danger" id="gm-discard" type="button">Discard workout</button>
    <button class="btn block primary" data-close type="button">Keep going</button>`, (b) => {
    $('#gm-pause', b).onclick = () => { closeSheet(); closeGuided(); go('home'); };
    $('#gm-finish', b).onclick = () => { closeSheet(); finishWorkout(); };
    $('#gm-discard', b).onclick = () => { closeSheet(); confirmSheet('Discard this workout?', 'Discard', () => { S.active = null; save(); closeGuided(); viewTrain(); }); };
  });
}

function gList() {
  const a = S.active;
  openSheet(`
    <h3>Exercises</h3>
    <div class="list">${a.exercises.map((e, i) => {
      const done = e.sets.filter((s) => s.done).length;
      return `<button class="item btn ghost" style="text-align:left;border-radius:0" data-jump="${i}" type="button">
        <span class="grow"><span class="name">${esc(e.name)}</span><br><span class="muted small">${done}/${e.sets.length} sets${i === a.pos.ex ? ' · current' : ''}</span></span>
        <span class="chev">${done === e.sets.length ? '✓' : '›'}</span></button>`;
    }).join('')}</div>`, (b) => {
    b.querySelectorAll('[data-jump]').forEach((btn) => btn.onclick = () => {
      const i = +btn.dataset.jump; const sets = a.exercises[i].sets;
      const k = sets.findIndex((s) => !s.done);
      a.pos = { ex: i, set: k < 0 ? Math.max(0, sets.length - 1) : k }; a.phase = 'work'; a.draft = null;
      save(); closeSheet(); renderGuided();
    });
  });
}

function stopHold() {
  const a = S.active; if (!a.holdStart) return;
  a.draft.r = Math.floor((Date.now() - a.holdStart) / 1000); a.holdStart = null; save();
}

function gDone() {
  const a = S.active; const i = a.pos.ex, j = a.pos.set; const def = activeDef(i);
  if (isSec(def) && a.holdStart) stopHold();
  const r = num(a.draft.r);
  if (!(r > 0)) return toast(isSec(def) ? 'Start the hold first' : 'Add your reps');
  const s = a.exercises[i].sets[j];
  s.r = r; s.w = a.draft.w; s.done = true;
  const nx = nextPos(a);
  if (!nx) { a.phase = 'done'; a.ended = Date.now(); save(); beep(1046, 0.3); return renderGuided(); }
  a.pos = nx; a.draft = null; a.phase = 'rest'; a.restTotal = def.rest; a.restEnd = Date.now() + def.rest * 1000;
  save(); renderGuided();
}

function gSkip() {
  const a = S.active; const ex = a.pos.ex;
  for (let k = ex + 1; k < a.exercises.length; k++) if (a.exercises[k].sets.length) { a.pos = { ex: k, set: 0 }; a.phase = 'work'; a.draft = null; save(); return renderGuided(); }
  if (a.exercises.some((e) => e.sets.some((s) => s.done))) { a.phase = 'done'; a.ended = Date.now(); save(); return renderGuided(); }
  gMenu();
}

$('#guided').addEventListener('click', (e) => {
  const b = e.target.closest('[data-g]'); if (!b || !S.active) return;
  const a = S.active; unlockAudio();
  switch (b.dataset.g) {
    case 'r': a.draft.r = Math.max(0, (num(a.draft.r) || 0) + Number(b.dataset.d)); $('#g-r').textContent = a.draft.r; save(); break;
    case 'w': a.draft.w = Math.max(0, r1((num(a.draft.w) || 0) + Number(b.dataset.d))); $('#g-w').textContent = a.draft.w; save(); break;
    case 'hold':
      if (a.holdStart) { stopHold(); beep(740, 0.15); renderGuided(); }
      else { a.holdStart = Date.now(); a.draft.r = 0; save(); beep(880, 0.15); renderGuided(); }
      break;
    case 'done': gDone(); break;
    case 'skip': gSkip(); break;
    case 'rest-add': a.restEnd += 30000; a.restTotal += 30; save(); break;
    case 'rest-skip': a.restEnd = Date.now(); break;
    case 'menu': gMenu(); break;
    case 'list': gList(); break;
    case 'save': finishWorkout(); break;
  }
});
$('#guided').addEventListener('change', (e) => {
  const sel = e.target.closest('select[data-gvar]'); if (!sel || !S.active) return;
  const i = +sel.dataset.gvar; const def = activeDef(i); const ae = S.active.exercises[i];
  ae.varId = sel.value; ae.name = HOME_EX[sel.value].name; ae.unit = HOME_EX[sel.value].unit; S.homeChoice[def.key] = sel.value;
  S.active.draft = null; save(); renderGuided();
});

/* Rest timer */
let restEnd = 0; let restTick = null;
function startRest(sec, label = 'Rest') {
  restEnd = Date.now() + sec * 1000;
  $('#rest-label').textContent = label;
  $('#rest-timer').hidden = false; $('#rest-timer').classList.remove('done');
  clearInterval(restTick); restTick = setInterval(updateRest, 250); updateRest();
}
function updateRest() {
  const left = Math.max(0, Math.round((restEnd - Date.now()) / 1000));
  $('#rest-time').textContent = `${Math.floor(left / 60)}:${pad(left % 60)}`;
  if (left === 0) {
    clearInterval(restTick); restTick = null;
    $('#rest-timer').classList.add('done'); $('#rest-time').textContent = 'Go!';
    try { navigator.vibrate?.([200, 100, 200]); } catch { /* not supported */ }
    setTimeout(() => { if (!restTick) $('#rest-timer').hidden = true; }, 4000);
  }
}
function stopRest() { clearInterval(restTick); restTick = null; $('#rest-timer').hidden = true; }
$('#rest-stop').onclick = stopRest;
$('#rest-add').onclick = () => { if (restTick) restEnd += 30000; else startRest(30); };

/* ======================================================================
   30-DAY CHALLENGES + DAILY BULK SCORE
   ====================================================================== */
const CHALLENGES = [
  { id: 'pushup', name: '30-day push-up challenge', short: 'Push-ups', unit: 'reps', from: 20, to: 100, ex: 'Pushups', tip: 'Total for the day, split into as many sets as you need. Too hard? Do some on your knees or with hands on the bed.' },
  { id: 'plank', name: '30-day plank challenge', short: 'Plank', unit: 'sec', from: 20, to: 150, ex: 'Plank', tip: 'One hold if you can, or two shorter holds that add up. Squeeze your glutes and keep your hips level.' },
  { id: 'squat', name: '30-day squat challenge', short: 'Squats', unit: 'reps', from: 30, to: 150, ex: 'Bodyweight_Squat', tip: 'Total for the day in any number of sets. Hips back, chest up, knees over toes.' },
  { id: 'situp', name: '30-day sit-up challenge', short: 'Sit-ups', unit: 'reps', from: 20, to: 100, ex: 'Sit-Up', tip: 'Total for the day. Hook your feet under the sofa if you need to.' },
];
const REST_DAYS = [7, 14, 21, 28];
const chDef = (id) => CHALLENGES.find((c) => c.id === id);
function chTarget(c, day) {
  if (REST_DAYS.includes(day)) return 0;
  const step = c.unit === 'sec' ? 5 : 1;
  return Math.round((c.from + ((c.to - c.from) * (day - 1)) / 29) / step) * step;
}
const chDayNo = (st) => daysBetween(st.start, today()) + 1;
const chDoneDays = (c, st) => Object.entries(st.log || {}).filter(([d, v]) => v >= chTarget(c, +d) && chTarget(c, +d) > 0).length;
const chActive = () => CHALLENGES.filter((c) => S.challenges?.[c.id] && !S.challenges[c.id].ended);
const fmtU = (v, unit) => (unit === 'sec' ? (v >= 60 ? `${Math.floor(v / 60)}:${pad(v % 60)} min` : `${v} s`) : `${v} reps`);

function chCalendar(c, st) {
  const now = chDayNo(st);
  return `<div class="ch-cal">${Array.from({ length: 30 }, (_, i) => {
    const d = i + 1; const t = chTarget(c, d); const v = st.log?.[d] || 0;
    const cls = t === 0 ? 'rest' : v >= t ? 'done' : d < now ? (v ? 'part' : 'miss') : d === now ? 'today' : 'future';
    return `<span class="${cls}" title="Day ${d}: ${t ? fmtU(t, c.unit) : 'rest'}">${t === 0 ? 'R' : d}</span>`;
  }).join('')}</div>`;
}

function challengeCardsHTML() {
  return `<div class="ch-grid">${CHALLENGES.map((c) => {
    const st = S.challenges?.[c.id]; const v = HOME_EX[c.ex];
    if (!st || st.ended) return `<button class="ch-card" data-ch="${c.id}" type="button">
      <img src="${v.images[1]}" alt="" loading="lazy"><span class="ch-shade"></span>
      <span class="ch-txt"><b>${c.short}</b><small>${fmtU(c.from, c.unit)} → ${fmtU(c.to, c.unit)}</small><em>Start</em></span></button>`;
    const day = Math.min(chDayNo(st), 30); const t = chTarget(c, day); const v2 = st.log?.[day] || 0;
    const pct = Math.round((chDoneDays(c, st) / 26) * 100);
    return `<button class="ch-card on" data-ch="${c.id}" type="button">
      <img src="${v.images[1]}" alt="" loading="lazy"><span class="ch-shade"></span>
      <span class="ch-txt"><b>${c.short}</b><small>Day ${day}/30 · ${t ? fmtU(t, c.unit) : 'rest day'}</small>
      <span class="ch-bar"><i style="width:${pct}%"></i></span><em class="${t && v2 >= t ? 'ok' : ''}">${t === 0 ? 'Rest' : v2 >= t ? '✓ Done today' : 'Log today'}</em></span></button>`;
  }).join('')}</div>`;
}

let chTimer = null;
function challengeSheet(id) {
  const c = chDef(id); const v = HOME_EX[c.ex]; const st = S.challenges?.[id];
  clearInterval(chTimer); chTimer = null;
  if (!st || st.ended) {
    const finished = st?.ended ? `<div class="tip up">Last time: ${chDoneDays(c, st)} of 26 training days done.</div>` : '';
    openSheet(`
      <div class="row between"><h3>${esc(c.name)}</h3><button class="icon-btn" data-close aria-label="Close" type="button">✕</button></div>
      <div class="ex-imgs big">${v.images.map((src) => `<figure><img src="${src}" alt="${esc(v.name)}"></figure>`).join('')}</div>
      <div class="ch-plan"><div><b>${fmtU(c.from, c.unit)}</b><span>day 1</span></div><div class="arrow">→</div><div><b>${fmtU(chTarget(c, 15), c.unit)}</b><span>day 15</span></div><div class="arrow">→</div><div><b>${fmtU(c.to, c.unit)}</b><span>day 30</span></div></div>
      <p class="muted" style="margin:0">${esc(c.tip)} Rest on days 7, 14, 21 and 28. Missed a day? Just carry on, the challenge follows the calendar.</p>
      ${finished}
      <button class="btn go block" id="ch-start" type="button">Start today</button>`, (b) => {
      $('#ch-start', b).onclick = () => { (S.challenges ||= {})[id] = { start: today(), log: {} }; save(); toast(`${c.short} challenge started`); challengeSheet(id); refreshAfterChallenge(); };
    });
    return;
  }
  const dayNo = chDayNo(st);
  if (dayNo > 30) {
    st.ended = today(); save();
    openSheet(`<h3>${esc(c.name)} finished</h3><p class="muted">${chDoneDays(c, st)} of 26 training days completed.</p>${chCalendar(c, st)}<button class="btn primary block" data-close type="button">Close</button>`);
    refreshAfterChallenge(); return;
  }
  const t = chTarget(c, dayNo); const logged = st.log?.[dayNo] || 0;
  let val = logged || t;
  openSheet(`
    <div class="row between"><h3>${esc(c.short)} · Day ${dayNo} of 30</h3><button class="icon-btn" data-close aria-label="Close" type="button">✕</button></div>
    ${t === 0 ? `<div class="ch-today rest"><b>Rest day</b><span>Muscles grow while you recover. Back tomorrow with ${fmtU(chTarget(c, dayNo + 1), c.unit)}.</span></div>` : `
      <div class="ch-today ${logged >= t ? 'done' : ''}"><span class="eyebrow">Today's target</span><b class="num">${fmtU(t, c.unit)}</b>${logged ? `<span>Logged: ${fmtU(logged, c.unit)}${logged >= t ? ' · done' : ''}</span>` : ''}</div>
      ${c.unit === 'sec' ? `
        <div class="ch-timer"><b class="num" id="ch-t">0</b><span>seconds</span></div>
        <button class="btn primary block" id="ch-hold" type="button">Start hold</button>` : ''}
      <div class="ch-step">
        <button data-chd="-5" type="button">−5</button><button data-chd="-1" type="button">−1</button>
        <b class="num" id="ch-val">${val}</b>
        <button data-chd="1" type="button">+1</button><button data-chd="5" type="button">+5</button>
      </div>
      <button class="btn go block" id="ch-save" type="button">Save ${c.unit === 'sec' ? 'seconds' : 'reps'}</button>`}
    ${chCalendar(c, st)}
    <div class="ch-legend"><span><i class="done"></i>Done</span><span><i class="part"></i>Partly</span><span><i class="miss"></i>Missed</span><span><i class="rest"></i>Rest</span></div>
    <p class="muted small" style="margin:0">${esc(c.tip)}</p>
    <button class="g-skip" id="ch-quit" type="button">Stop this challenge</button>`, (b) => {
    const show = () => { const e = $('#ch-val', b); if (e) e.textContent = val; };
    b.querySelectorAll('[data-chd]').forEach((x) => x.onclick = () => { val = Math.max(0, val + Number(x.dataset.chd)); show(); });
    const hold = $('#ch-hold', b);
    if (hold) {
      let t0 = null;
      hold.onclick = () => {
        unlockAudio();
        if (!t0) { t0 = Date.now(); hold.textContent = 'Stop'; hold.classList.replace('primary', 'danger'); beep(880, 0.15);
          let beeped = false;
          chTimer = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); const el = $('#ch-t', b); if (!el) return clearInterval(chTimer); el.textContent = s; if (s >= t && !beeped) { beeped = true; beep(988, 0.3); } }, 250);
        } else { clearInterval(chTimer); val = Math.floor((Date.now() - t0) / 1000); t0 = null; show(); hold.textContent = 'Start hold'; hold.classList.replace('danger', 'primary'); beep(740, 0.15); }
      };
    }
    const sv = $('#ch-save', b);
    if (sv) sv.onclick = () => {
      st.log ||= {}; st.log[dayNo] = val; save(); clearInterval(chTimer);
      if (val >= t) { toast(dayNo === 30 ? `${c.short} challenge complete!` : `Day ${dayNo} done`); if (dayNo === 30) { st.ended = today(); save(); confetti(); } }
      else toast(`Saved ${fmtU(val, c.unit)}. ${fmtU(t - val, c.unit)} to go`);
      closeSheet(); refreshAfterChallenge();
    };
    $('#ch-quit', b).onclick = () => { closeSheet(); confirmSheet(`Stop the ${c.short.toLowerCase()} challenge?`, 'Stop', () => { st.ended = today(); save(); refreshAfterChallenge(); }); };
  });
}
function refreshAfterChallenge() { if (tab === 'home') viewHome(); else if (tab === 'train' && !S.active && !plan) viewTrain(); }
document.addEventListener('click', (e) => { const b = e.target.closest('[data-ch]'); if (b) challengeSheet(b.dataset.ch); });

function challengeTodayHTML() {
  const act = chActive(); if (!act.length) return '';
  return `<div class="section-label">Challenges</div><div class="card ch-home">${act.map((c) => {
    const st = S.challenges[c.id]; const day = Math.min(chDayNo(st), 30); const t = chTarget(c, day); const v = st.log?.[day] || 0;
    return `<button class="m-row ${t === 0 || v >= t ? 'ok' : ''}" data-ch="${c.id}" type="button">
      <span class="m-check">${t === 0 || v >= t ? '✓' : ''}</span>
      <span class="m-label">${c.short} · day ${day}</span>
      <span class="m-right">${t === 0 ? 'Rest day' : v >= t ? fmtU(v, c.unit) : `${fmtU(t, c.unit)} ›`}</span></button>`;
  }).join('')}</div>`;
}

/* ---------- Daily bulk score ---------- */
function challengeDoneOn(date) {
  return CHALLENGES.some((c) => { const st = S.challenges?.[c.id]; if (!st) return false; const d = daysBetween(st.start, date) + 1; return d >= 1 && d <= 30 && chTarget(c, d) > 0 && (st.log?.[d] || 0) >= chTarget(c, d); });
}
function dayScore(date) {
  const t = targets(); const tot = dayTotals(date);
  const ratio = t.kcal ? tot.kcal / t.kcal : 0;
  const cal = ratio >= 0.9 && ratio <= 1.15 ? 25 : ratio < 0.9 ? 25 * Math.max(0, (ratio - 0.5) / 0.4) : 25 * Math.max(0, 1 - (ratio - 1.15) / 0.35);
  const pro = 25 * Math.min(1, tot.p / t.protein);
  const trained = S.workouts.some((w) => w.date === date) || challengeDoneOn(date);
  const tr = trained ? 20 : 0;
  const h = S.sleep?.[date];
  const sl = h == null ? 0 : h >= 7 && h <= 9.5 ? 15 : h < 7 ? 15 * Math.max(0, (h - 5) / 2) : 12;
  const ml = S.water?.[date] || 0; const wa = 15 * Math.min(1, ml / waterGoal());
  const parts = [
    { k: 'cal', label: 'Calories', pts: cal, max: 25, tip: ratio < 0.9 ? `Eat about ${fmtN(t.kcal * 0.9 - tot.kcal)} more kcal` : ratio > 1.15 ? 'A bit over today, fine once in a while' : 'On target' },
    { k: 'pro', label: 'Protein', pts: pro, max: 25, tip: tot.p < t.protein ? `${fmtN(t.protein - tot.p)} g to go (3 eggs ≈ 19 g)` : 'Target hit' },
    { k: 'train', label: 'Training', pts: tr, max: 20, tip: trained ? 'Trained today' : "Do today's workout or a challenge" },
    { k: 'sleep', label: 'Sleep', pts: sl, max: 15, tip: h == null ? "Log last night's sleep" : h < 7 ? 'Under 7 hours, aim for an early night' : 'Good sleep' },
    { k: 'water', label: 'Water', pts: wa, max: 15, tip: ml < waterGoal() ? `${r1((waterGoal() - ml) / 800)} more bottle${waterGoal() - ml > 800 ? 's' : ''}` : 'Goal reached' },
  ];
  return { total: Math.round(parts.reduce((n, p) => n + p.pts, 0)), parts };
}
const scoreLabel = (s) => (s >= 90 ? 'Perfect bulk day' : s >= 75 ? 'Great day' : s >= 50 ? 'Solid, keep going' : s >= 25 ? 'Warming up' : 'Just getting started');
const scoreColor = (s) => (s >= 75 ? 'var(--good)' : s >= 50 ? 'var(--accent)' : 'var(--warn)');

function scoreCardHTML() {
  const td = today(); const sc = dayScore(td);
  const gain = sc.parts.map((p) => ({ ...p, left: p.max - p.pts })).sort((a, b) => b.left - a.left)[0];
  const c = 2 * Math.PI * 34; const off = c * (1 - sc.total / 100);
  const week = Array.from({ length: 7 }, (_, i) => { const d = addDays(td, i - 6); return { d, s: d < bulkStart() ? null : dayScore(d).total }; });
  return `<div class="card score tap" data-action="score" role="button" aria-label="Bulk score ${sc.total} of 100">
    <div class="score-ring">
      <svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="34" class="trk"/><circle cx="40" cy="40" r="34" class="prg" stroke="${scoreColor(sc.total)}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${c.toFixed(1)}" data-off="${off.toFixed(1)}"/></svg>
      <b class="num" data-count="${sc.total}">0</b>
    </div>
    <div class="score-main">
      <div class="eyebrow">Bulk score today</div>
      <div class="score-label">${scoreLabel(sc.total)}</div>
      <div class="muted small">${gain.left >= 1 ? `Next: ${esc(gain.label.toLowerCase())} (+${Math.round(gain.left)})` : 'Maxed out today'}</div>
    </div>
    <div class="score-week" aria-label="Last 7 days">${week.map((w) => `<span><i style="height:${w.s == null ? 0 : Math.max(4, w.s)}%;background:${w.s == null ? 'transparent' : scoreColor(w.s)}"></i><em>${'SMTWTFS'[parseD(w.d).getDay()]}</em></span>`).join('')}</div>
  </div>`;
}
function scoreSheet() {
  const sc = dayScore(today());
  openSheet(`
    <div class="row between"><h3>Bulk score: ${sc.total}/100</h3><button class="icon-btn" data-close aria-label="Close" type="button">✕</button></div>
    <div class="muted" style="margin-top:-6px">${scoreLabel(sc.total)}. It updates as you log food, water, sleep and training.</div>
    <div class="sc-parts">${sc.parts.map((p) => `
      <div class="sc-row"><div class="row between"><b>${p.label}</b><span class="num">${Math.round(p.pts)} / ${p.max}</span></div>
      <div class="sc-bar"><i style="width:${(p.pts / p.max) * 100}%;background:${p.pts >= p.max * 0.95 ? 'var(--good)' : 'var(--accent)'}"></i></div>
      <div class="muted small">${esc(p.tip)}</div></div>`).join('')}</div>`);
}

/* ======================================================================
   PROGRESS: photos + stats (Weight lives in viewWeight below)
   ====================================================================== */
let progSeg = 'weight';
const segBar = () => `<div class="seg" role="group" aria-label="Progress section">
  ${[['weight', 'Weight'], ['photos', 'Photos'], ['stats', 'Stats']].map(([k, l]) => `<button type="button" class="${progSeg === k ? 'on' : ''}" data-action="prog" data-v="${k}">${l}</button>`).join('')}
</div>`;

/* ---------- Water + sleep (Home card) ---------- */
const BOTTLE_ML = 800;
const waterGoal = () => S.waterGoal || 2400; // ml, default 3 bottles
const fmtL = (ml) => `${r1(ml / 1000)} L`;
// one-time: older versions stored glasses (~250 ml each)
if (S.water && S.waterUnit !== 'ml') { Object.keys(S.water).forEach((d) => { S.water[d] = S.water[d] * 250; }); S.waterUnit = 'ml'; save(); }

function bottleSVG(fill, i) {
  const f = Math.max(0, Math.min(1, fill)); const top = 8 + 22 * (1 - f);
  return `<svg class="bottle" viewBox="0 0 24 32" aria-hidden="true">
    <defs><clipPath id="bc${i}"><rect x="5.5" y="8" width="13" height="22.5" rx="3.5"/></clipPath></defs>
    <rect x="5.5" y="${top.toFixed(1)}" width="13" height="${(30.5 - top).toFixed(1)}" clip-path="url(#bc${i})" class="b-water"/>
    <rect x="5.5" y="8" width="13" height="22.5" rx="3.5" class="b-body"/>
    <path d="M9.5 8V5.5h5V8" class="b-body"/><rect x="9" y="2" width="6" height="3.5" rx="1" class="b-cap"/>
  </svg>`;
}
function sleepAvg() {
  const vals = []; for (let i = 0; i < 7; i++) { const v = S.sleep?.[addDays(today(), -i)]; if (v != null) vals.push(v); }
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}
function wsCardHTML() {
  const td = today(); const ml = S.water?.[td] || 0; const sl = S.sleep?.[td];
  const avg = sleepAvg(); const goal = waterGoal(); const n = Math.round(goal / BOTTLE_ML);
  const bottles = Array.from({ length: n }, (_, i) => bottleSVG((ml - i * BOTTLE_ML) / BOTTLE_ML, i)).join('');
  return `<div class="card ws" id="ws-card">
    <div class="ws-col">
      <div class="eyebrow">Water</div>
      <div class="ws-v"><b class="num">${fmtL(ml)}</b><span> / ${fmtL(goal)}</span></div>
      <div class="bottles" aria-label="${r1(ml / BOTTLE_ML)} of ${n} bottles">${bottles}</div>
      <div class="ws-btns w3"><button class="btn sm" data-ws="water" data-d="-200" type="button" aria-label="Remove a quarter bottle" ${ml ? '' : 'disabled'}>−</button><button class="btn sm" data-ws="water" data-d="200" type="button">+ ¼</button><button class="btn sm primary" data-ws="water" data-d="800" type="button">+ Bottle</button></div>
    </div>
    <div class="ws-col">
      <div class="eyebrow">Sleep last night</div>
      <div class="ws-v"><b class="num">${sl != null ? sl : '—'}</b><span> hours</span></div>
      <div class="muted small ws-note">${avg != null ? `7-day avg ${r1(avg)} h${avg < 7 ? ' · aim for 7–9' : ''}` : 'Aim for 7–9 hours'}</div>
      <div class="ws-btns"><button class="btn sm" data-ws="sleep" data-d="-0.5" type="button" aria-label="Half an hour less">−</button><button class="btn sm" data-ws="sleep" data-d="0.5" type="button" aria-label="Half an hour more">+</button></div>
    </div>
  </div>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-ws]'); if (!b) return;
  const td = today(); const d = Number(b.dataset.d);
  if (b.dataset.ws === 'water') {
    const before = S.water?.[td] || 0;
    (S.water ||= {})[td] = Math.max(0, Math.min(8000, before + d)); S.waterUnit = 'ml';
    if (before < waterGoal() && S.water[td] >= waterGoal()) toast('Water goal reached');
  } else { (S.sleep ||= {})[td] = Math.max(0, Math.min(14, (S.sleep[td] ?? 7 - d) + d)); }
  save(); const c = $('#ws-card'); if (c) c.outerHTML = wsCardHTML();
});

/* ---------- Photos (IndexedDB, on this phone only) ---------- */
const PDB = {
  db: null,
  open() {
    return (this.db ||= new Promise((res, rej) => {
      const r = indexedDB.open('bulkup-photos', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' });
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
  },
  async tx(mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => { const t = db.transaction('photos', mode); const q = fn(t.objectStore('photos')); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); });
  },
  all() { return this.tx('readonly', (s) => s.getAll()); },
  put(o) { return this.tx('readwrite', (s) => s.put(o)); },
  del(id) { return this.tx('readwrite', (s) => s.delete(id)); },
};
let photoPose = 'front';
let photoURLs = [];
const POSES = [['front', 'Front'], ['side', 'Side'], ['back', 'Back']];

function compressImage(file, max = 1080) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file); const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('compress'))), 'image/jpeg', 0.82);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('read')); };
    img.src = url;
  });
}
const objURL = (blob) => { const u = URL.createObjectURL(blob); photoURLs.push(u); return u; };

async function viewPhotos() {
  photoURLs.forEach((u) => URL.revokeObjectURL(u)); photoURLs = [];
  let photos = [];
  try { photos = (await PDB.all()).sort((a, b) => (a.date === b.date ? b.created - a.created : a.date < b.date ? 1 : -1)); } catch { /* private mode etc. */ }
  if (tab !== 'weight' || progSeg !== 'photos') return; // user moved on while loading
  const ofPose = photos.filter((p) => p.pose === photoPose).sort((a, b) => (a.date < b.date ? -1 : 1));
  const byDate = {}; photos.forEach((p) => (byDate[p.date] ||= []).push(p));
  const first = ofPose[0], last = ofPose[ofPose.length - 1];
  view.innerHTML = `${segBar()}
    <div class="card stack">
      <div class="row between"><h2 style="margin:0">Progress photos</h2><span class="muted small">${photos.length} saved</span></div>
      <div class="seg">${POSES.map(([k, l]) => `<button type="button" class="${photoPose === k ? 'on' : ''}" data-action="pose" data-v="${k}">${l}</button>`).join('')}</div>
      <label class="btn primary block photo-add">Take or add ${photoPose} photo<input id="photo-input" type="file" accept="image/*" hidden></label>
      <p class="muted small" style="margin:0">Same spot, same light, every Sunday morning before eating. Photos stay on this phone only. They aren't part of the export backup.</p>
    </div>
    ${ofPose.length >= 2 ? `<div class="card stack">
      <div class="row between"><h2 style="margin:0">Before / after</h2><span class="muted small">${daysBetween(first.date, last.date)} days apart</span></div>
      <div class="grid2">
        <label>Before<select id="cmp-a">${ofPose.map((p, i) => `<option value="${p.id}" ${i === 0 ? 'selected' : ''}>${esc(fmtDate(p.date))}</option>`).join('')}</select></label>
        <label>After<select id="cmp-b">${ofPose.map((p, i) => `<option value="${p.id}" ${i === ofPose.length - 1 ? 'selected' : ''}>${esc(fmtDate(p.date))}</option>`).join('')}</select></label>
      </div>
      <div class="compare" id="compare">
        <img id="cmp-img-b" src="${objURL(last.blob)}" alt="After">
        <img id="cmp-img-a" class="top" src="${objURL(first.blob)}" alt="Before">
        <div class="cmp-line" id="cmp-line"></div>
        <span class="cmp-tag l">Before</span><span class="cmp-tag r">After</span>
        <input id="cmp-range" type="range" min="0" max="100" value="50" aria-label="Drag to compare">
      </div>
    </div>` : ofPose.length === 1 ? '<div class="card muted small">Add another ' + photoPose + ' photo next week to unlock the before/after slider.</div>' : ''}
    ${Object.keys(byDate).length ? Object.keys(byDate).sort().reverse().map((d) => `
      <div class="section-label">${esc(fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }))}</div>
      <div class="photo-grid">${byDate[d].map((p) => `<button class="photo-tile" data-photo="${p.id}" type="button"><img src="${objURL(p.blob)}" alt="${p.pose} photo"><span>${esc(p.pose)}</span></button>`).join('')}</div>`).join('')
      : '<div class="card empty">No photos yet. Your first one is the most valuable later.</div>'}`;

  $('#photo-input').addEventListener('change', async (e) => {
    const files = [...e.target.files]; if (!files.length) return;
    toast('Saving photo…');
    try {
      for (const f of files) { const blob = await compressImage(f); await PDB.put({ id: uid(), date: today(), pose: photoPose, created: Date.now(), blob }); }
      toast('Photo saved'); viewPhotos();
    } catch { toast('Could not save that photo'); }
  });
  const range = $('#cmp-range');
  if (range) {
    const set = () => { $('#cmp-img-a').style.clipPath = `inset(0 ${100 - range.value}% 0 0)`; $('#cmp-line').style.left = `${range.value}%`; };
    range.addEventListener('input', set); set();
    const pick = (sel, img) => sel.addEventListener('change', () => { const p = ofPose.find((x) => x.id === sel.value); if (p) img.src = objURL(p.blob); });
    pick($('#cmp-a'), $('#cmp-img-a')); pick($('#cmp-b'), $('#cmp-img-b'));
  }
  view.querySelectorAll('[data-photo]').forEach((btn) => btn.addEventListener('click', () => {
    const p = photos.find((x) => x.id === btn.dataset.photo); if (!p) return;
    const u = objURL(p.blob);
    openSheet(`
      <div class="row between"><h3>${esc(p.pose[0].toUpperCase() + p.pose.slice(1))} · ${esc(fmtDate(p.date))}</h3><button class="icon-btn" data-close aria-label="Close" type="button">✕</button></div>
      <img class="photo-full" src="${u}" alt="${p.pose} photo">
      <div class="grid2"><a class="btn" href="${u}" download="bulkup-${p.date}-${p.pose}.jpg" style="text-align:center;text-decoration:none">Save to phone</a><button class="btn danger" id="ph-del" type="button">Delete</button></div>`, (b) => {
      $('#ph-del', b).onclick = () => { closeSheet(); confirmSheet('Delete this photo?', 'Delete', async () => { await PDB.del(p.id); viewPhotos(); }); };
    });
  }));
}

/* ---------- Stats & records ---------- */
const GYM_GROUP = (n) => (/bench|incline dumbbell press|push-up/i.test(n) ? 'Chest' : /row|pulldown|pull-up/i.test(n) ? 'Back' : /overhead|shoulder|lateral|rear-delt/i.test(n) ? 'Shoulders' : /curl|triceps|pushdown|extension/i.test(n) && !/leg/i.test(n) ? 'Arms' : /hip thrust|bridge|glute/i.test(n) ? 'Glutes' : /plank|crunch|knee raise/i.test(n) ? 'Abs' : 'Legs');
const NAME_TO_EX = () => { const m = {}; Object.values(HOME_EX).forEach((v) => { m[v.name] = v; }); return m; };
function groupOf(e, byName) {
  const v = (e.varId && HOME_EX[e.varId]) || byName[e.name];
  if (v) { const g = MUSCLE_GROUP(v.muscles[0] || ''); return g === 'Glutes & back' ? (/glutes/.test(v.muscles[0]) ? 'Glutes' : 'Back') : g; }
  return GYM_GROUP(e.name);
}
const unitOf = (e) => e.unit || 'kg';
const bestOf = (e) => Math.max(0, ...e.sets.map((s) => (unitOf(e) === 'kg' ? (s.w || 0) : (s.r || 0))));
const fmtBest = (v, unit) => (unit === 'sec' ? `${v} s` : unit === 'kg' ? `${v} kg` : `${v} reps`);

function personalRecords(workouts = S.workouts) {
  const pr = {};
  workouts.forEach((w) => w.exercises.forEach((e) => {
    const v = bestOf(e); if (!v) return;
    const cur = pr[e.name];
    if (!cur || v > cur.v) pr[e.name] = { name: e.name, v, unit: unitOf(e), date: w.date, varId: e.varId };
  }));
  return pr;
}

let statEx = null;
function lineChartSVG(pts, unit) {
  const W = 340, H = 180, L = 36, R = 12, T = 12, B = 24;
  const vals = pts.map((p) => p.v); let min = Math.min(...vals), max = Math.max(...vals);
  if (min === max) { min -= 1; max += 1; } const pad = (max - min) * 0.12; min = Math.max(0, min - pad); max += pad;
  const n = pts.length; const x = (k) => L + (n === 1 ? (W - L - R) / 2 : (k / (n - 1)) * (W - L - R)); const y = (v) => T + (1 - (v - min) / (max - min)) * (H - T - B);
  const grid = [0, 1, 2, 3].map((k) => { const v = min + (k / 3) * (max - min); return `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="10" fill="var(--text-secondary)">${Math.round(v)}</text>`; }).join('');
  const path = pts.map((p, k) => `${k ? 'L' : 'M'}${x(k).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const best = Math.max(...vals);
  lineChartSVG.meta = { pts, x, y, W, H, unit };
  return `<div class="chart-wrap" id="stat-chart">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Best set per workout">
      ${grid}
      <text x="${L}" y="${H - 6}" font-size="10" fill="var(--text-secondary)">${esc(fmtDate(pts[0].d, { day: 'numeric', month: 'short' }))}</text>
      <text x="${W - R}" y="${H - 6}" font-size="10" text-anchor="end" fill="var(--text-secondary)">${esc(fmtDate(pts[n - 1].d, { day: 'numeric', month: 'short' }))}</text>
      ${n > 1 ? `<path d="${path}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
      ${pts.map((p, k) => `<circle cx="${x(k)}" cy="${y(p.v)}" r="${p.v === best ? 5 : 4}" fill="${p.v === best ? 'var(--accent-2)' : 'var(--accent)'}" stroke="var(--surface-1)" stroke-width="2"/>`).join('')}
      <line id="st-x" y1="${T}" y2="${H - B}" stroke="var(--text-secondary)" stroke-dasharray="3 3" visibility="hidden"/>
    </svg>
    <div class="tooltip" id="st-tip" hidden></div>
  </div>`;
}
function bindStatChart() {
  const wrap = $('#stat-chart'); if (!wrap) return;
  const svg = $('svg', wrap), tip = $('#st-tip'), xh = $('#st-x'); const { pts, x, y, W, H, unit } = lineChartSVG.meta;
  const move = (e) => {
    const r = svg.getBoundingClientRect(); const sx = ((e.clientX - r.left) / r.width) * W;
    let k = 0, bd = Infinity; pts.forEach((p, i) => { const d = Math.abs(x(i) - sx); if (d < bd) { bd = d; k = i; } });
    xh.setAttribute('x1', x(k)); xh.setAttribute('x2', x(k)); xh.setAttribute('visibility', 'visible');
    tip.hidden = false; tip.innerHTML = `<b>${esc(fmtDate(pts[k].d))}</b><br>Best set: ${fmtBest(pts[k].v, unit)}`;
    tip.style.left = `${(x(k) / W) * r.width}px`; tip.style.top = `${(y(pts[k].v) / H) * r.height}px`;
  };
  svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move);
  svg.addEventListener('pointerleave', () => { tip.hidden = true; xh.setAttribute('visibility', 'hidden'); });
}

function viewStats() {
  const ws = S.workouts; const byName = NAME_TO_EX();
  if (!ws.length) { view.innerHTML = `${segBar()}<div class="card empty">Finish your first workout to see stats and records here.</div>`; return; }
  const allSets = ws.flatMap((w) => w.exercises.flatMap((e) => e.sets.map((s) => ({ ...s, unit: unitOf(e) }))));
  const reps = allSets.filter((s) => s.unit !== 'sec').reduce((n, s) => n + (s.r || 0), 0);
  const held = allSets.filter((s) => s.unit === 'sec').reduce((n, s) => n + (s.r || 0), 0);
  const td = today(); const wkStart = addDays(td, -6);
  const thisWeek = ws.filter((w) => w.date >= wkStart).length, lastWeek = ws.filter((w) => w.date >= addDays(td, -13) && w.date < wkStart).length;

  // sets per muscle group, last 7 days
  const GROUPS = ['Chest', 'Back', 'Shoulders', 'Arms', 'Abs', 'Legs', 'Glutes'];
  const vol = Object.fromEntries(GROUPS.map((g) => [g, 0]));
  ws.filter((w) => w.date >= wkStart).forEach((w) => w.exercises.forEach((e) => { const g = groupOf(e, byName); vol[g] = (vol[g] || 0) + e.sets.length; }));
  const vmax = Math.max(20, ...Object.values(vol));

  // records
  const pr = Object.values(personalRecords()).sort((a, b) => (a.date < b.date ? 1 : -1));

  // exercise progress chart
  const counts = {}; ws.forEach((w) => w.exercises.forEach((e) => { counts[e.name] = (counts[e.name] || 0) + 1; }));
  const names = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
  if (!statEx || !counts[statEx]) statEx = names[0];
  const pts = []; let unit = 'reps';
  ws.slice().sort((a, b) => (a.date < b.date ? -1 : 1)).forEach((w) => w.exercises.filter((e) => e.name === statEx).forEach((e) => { unit = unitOf(e); pts.push({ d: w.date, v: bestOf(e) }); }));
  const shown = pts.slice(-30);

  // 12-week calendar (columns = weeks, rows = Sun..Sat)
  const trained = new Set(ws.map((w) => w.date));
  const calStart = addDays(td, -parseD(td).getDay() - 7 * 11);
  const cal = Array.from({ length: 12 }, (_, c) => Array.from({ length: 7 }, (_, r) => { const d = addDays(calStart, c * 7 + r); return { d, on: trained.has(d), future: d > td, today: d === td }; }));

  view.innerHTML = `${segBar()}
    <div class="stat-tiles">
      <div class="card"><b class="num">${ws.length}</b><span>workouts</span></div>
      <div class="card"><b class="num">${fmtN(reps)}</b><span>total reps</span></div>
      <div class="card"><b class="num">${held >= 60 ? `${Math.round(held / 60)}m` : `${held}s`}</b><span>planks held</span></div>
      <div class="card"><b class="num">${thisWeek}</b><span>this week${lastWeek ? ` · ${lastWeek} last` : ''}</span></div>
    </div>

    <div class="card">
      <h2>Exercise progress</h2>
      <label style="margin-bottom:10px">Exercise<select id="stat-ex">${names.map((n) => `<option ${n === statEx ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
      ${shown.length ? lineChartSVG(shown, unit) : ''}
      <div class="muted small" style="margin-top:6px">Best set per workout${unit === 'kg' ? ' (kg)' : unit === 'sec' ? ' (seconds)' : ' (reps)'}. Orange dot = your record.</div>
    </div>

    <div class="card">
      <div class="row between" style="margin-bottom:12px"><h2 style="margin:0">Sets per muscle</h2><span class="muted small">last 7 days</span></div>
      <div class="vol">${GROUPS.map((g) => `
        <div class="vol-row"><span class="vol-k">${g}</span>
          <span class="vol-bar"><i class="vol-band" style="left:${(10 / vmax) * 100}%;width:${(10 / vmax) * 100}%"></i><i class="vol-fill ${vol[g] >= 10 ? 'ok' : ''}" style="width:${(vol[g] / vmax) * 100}%"></i></span>
          <span class="vol-v num">${vol[g]}</span></div>`).join('')}</div>
      <div class="muted small" style="margin-top:10px">Shaded zone = 10–20 sets a week, the range research links to the most growth.</div>
    </div>

    <div class="card">
      <h2>Personal records</h2>
      <div class="list">${pr.slice(0, 12).map((p) => `
        <div class="item"><div class="grow"><div class="name">${esc(p.name)}</div><div class="muted small">${esc(fmtDate(p.date))}</div></div><b class="num pr-v">${fmtBest(p.v, p.unit)}</b></div>`).join('')}</div>
    </div>

    <div class="card">
      <div class="row between" style="margin-bottom:12px"><h2 style="margin:0">Training calendar</h2><span class="muted small">12 weeks</span></div>
      <div class="cal">${cal.map((col) => `<div class="cal-col">${col.map((c) => `<i class="${c.on ? 'on' : ''} ${c.future ? 'future' : ''} ${c.today ? 'today' : ''}" title="${esc(c.d)}"></i>`).join('')}</div>`).join('')}</div>
      <div class="muted small" style="margin-top:8px">Each square is a day (Sun at top). Green = trained.</div>
    </div>`;
  $('#stat-ex').addEventListener('change', (e) => { statEx = e.target.value; viewStats(); });
  bindStatChart();
}

/* ======================================================================
   WEIGHT
   ====================================================================== */
function windowAvg(endDate, days = 7, min = 3) {
  const vals = [];
  for (let i = 0; i < days; i++) { const v = S.weights[addDays(endDate, -i)]; if (v != null) vals.push(v); }
  return vals.length >= min ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}
function countIn(endDate) { let n = 0; for (let i = 0; i < 7; i++) if (S.weights[addDays(endDate, -i)] != null) n++; return n; }

function weeklyCheck() {
  const t = today();
  const w0 = windowAvg(t), w1 = windowAvg(addDays(t, -7)), w2 = windowAvg(addDays(t, -14));
  if (w0 == null || w1 == null) {
    return { html: `<div class="status"><span class="dot">•</span><div>Weigh in at least 3 times in each of the last two weeks to get a check-in. This week: <b>${countIn(t)}</b>/7 · Last week: <b>${countIn(addDays(t, -7))}</b>/7.</div></div>` };
  }
  const lo = w0 * 0.0025, hi = w0 * 0.005;
  const cls = (ch) => (ch < lo ? 'low' : ch > hi ? 'high' : 'ok');
  const ch1 = w0 - w1, c1 = cls(ch1);
  const c2 = w2 != null ? cls(w1 - w2) : null;
  const sign = (n) => (n >= 0 ? '+' : '−') + Math.abs(r1(n)).toFixed(2).replace(/0$/, '');
  const head = `This week's average is <b>${r1(w0)} kg</b> (${sign(ch1)} kg vs last week). Target: +${lo.toFixed(2)} to +${hi.toFixed(2)} kg/week.`;
  const recentlyAdjusted = S.lastAdjust && (parseD(t) - parseD(S.lastAdjust)) / 864e5 < 7;

  if (c1 === 'ok') return { html: `<div class="status good"><span class="dot">✓</span><div>${head}<br>On track. Keep calories the same.</div></div>` };
  if (recentlyAdjusted) return { html: `<div class="status warn"><span class="dot">!</span><div>${head}<br>You changed calories on ${esc(fmtDate(S.lastAdjust))}. Give it a full week before changing again.</div></div>` };
  if (c1 === 'low' && c2 === 'low') return { html: `<div class="status bad"><span class="dot">↑</span><div>${head}<br>Under target for 2 weeks in a row. Add 150 kcal/day (e.g. a glass of milk + a banana).</div></div><button class="btn primary block" data-action="adjust" data-amt="150" type="button">Apply +150 kcal to my target</button>` };
  if (c1 === 'high' && c2 === 'high') return { html: `<div class="status bad"><span class="dot">↓</span><div>${head}<br>Gaining faster than target for 2 weeks. That's likely extra fat, so cut 100 kcal/day.</div></div><button class="btn primary block" data-action="adjust" data-amt="-100" type="button">Apply −100 kcal to my target</button>` };
  return { html: `<div class="status warn"><span class="dot">!</span><div>${head}<br>${c1 === 'low' ? 'A bit slow' : 'A bit fast'} this week, but one week can be noise. Check again next week before changing anything.</div></div>` };
}

function chartSVG() {
  const t = today(); const start = addDays(t, -59);
  const days = []; for (let d = start; d <= t; d = addDays(d, 1)) days.push(d);
  const pts = days.map((d, i) => ({ i, d, w: S.weights[d] ?? null, avg: windowAvg(d) }));
  const withW = pts.filter((p) => p.w != null);
  if (withW.length < 2) return `<div class="empty">Log at least 2 weigh-ins to see your trend.</div>`;
  const firstI = withW[0].i; const shown = pts.slice(firstI);
  const vals = shown.flatMap((p) => [p.w, p.avg]).filter((v) => v != null);
  let min = Math.min(...vals), max = Math.max(...vals);
  const padY = Math.max(0.3, (max - min) * 0.15); min -= padY; max += padY;
  const W = 340, H = 190, L = 38, R = 10, T = 10, B = 24;
  const n = shown.length;
  const x = (k) => L + (n === 1 ? 0 : (k / (n - 1)) * (W - L - R));
  const y = (v) => T + (1 - (v - min) / (max - min)) * (H - T - B);
  const ticks = 4; const grid = [];
  for (let k = 0; k <= ticks; k++) { const v = min + (k / ticks) * (max - min); grid.push(`<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-width="1"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="10" fill="var(--text-secondary)">${v.toFixed(1)}</text>`); }
  let path = ''; let pen = false;
  shown.forEach((p, k) => { if (p.avg == null) { pen = false; return; } path += `${pen ? 'L' : 'M'}${x(k).toFixed(1)},${y(p.avg).toFixed(1)} `; pen = true; });
  const dots = shown.map((p, k) => (p.w == null ? '' : `<circle cx="${x(k)}" cy="${y(p.w)}" r="4" fill="var(--accent-2)" stroke="var(--surface-1)" stroke-width="2"/>`)).join('');
  const fmtS = (d) => fmtDate(d, { day: 'numeric', month: 'short' });
  chartSVG.meta = { shown, x, y, W, H, L, R, T, B };
  return `
    <div class="legend"><span><i style="background:var(--accent-2)"></i>Daily weigh-in</span><span><i class="line" style="background:var(--accent)"></i>7-day average</span></div>
    <div class="chart-wrap" id="chart-wrap">
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Bodyweight over the last ${n} days with 7-day average">
        ${grid.join('')}
        <text x="${L}" y="${H - 6}" font-size="10" fill="var(--text-secondary)">${esc(fmtS(shown[0].d))}</text>
        <text x="${W - R}" y="${H - 6}" font-size="10" text-anchor="end" fill="var(--text-secondary)">${esc(fmtS(shown[n - 1].d))}</text>
        <path d="${path}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
        ${dots}
        <line id="xhair" y1="${T}" y2="${H - B}" stroke="var(--text-secondary)" stroke-width="1" stroke-dasharray="3 3" visibility="hidden"/>
        <rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent" id="chart-hit"/>
      </svg>
      <div class="tooltip" id="chart-tip" hidden></div>
    </div>`;
}

function bindChart() {
  const wrap = $('#chart-wrap'); if (!wrap) return;
  const svg = $('svg', wrap); const tip = $('#chart-tip'); const xh = $('#xhair', svg);
  const { shown, x, y, W } = chartSVG.meta;
  const move = (e) => {
    const rect = svg.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * W;
    let best = null, bd = Infinity;
    shown.forEach((p, k) => { if (p.w == null && p.avg == null) return; const d = Math.abs(x(k) - sx); if (d < bd) { bd = d; best = { p, k }; } });
    if (!best) return;
    const { p, k } = best;
    xh.setAttribute('x1', x(k)); xh.setAttribute('x2', x(k)); xh.setAttribute('visibility', 'visible');
    tip.hidden = false;
    tip.innerHTML = `<b>${esc(fmtDate(p.d))}</b><br>${p.w != null ? `Weigh-in: ${p.w} kg<br>` : ''}${p.avg != null ? `7-day avg: ${r1(p.avg)} kg` : ''}`;
    const v = p.w ?? p.avg;
    tip.style.left = `${(x(k) / W) * rect.width}px`; tip.style.top = `${(y(v) / chartSVG.meta.H) * rect.height}px`;
  };
  const leave = () => { tip.hidden = true; xh.setAttribute('visibility', 'hidden'); };
  svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move); svg.addEventListener('pointerleave', leave);
}

function viewWeight() {
  setHeader('Progress');
  if (progSeg === 'photos') { view.innerHTML = `${segBar()}<div class="empty">Loading photos…</div>`; return viewPhotos(); }
  if (progSeg === 'stats') return viewStats();
  const dates = Object.keys(S.weights).sort().reverse();
  const lastW = dates.length ? S.weights[dates[0]] : S.profile.weight;
  const wc = weeklyCheck();
  view.innerHTML = `${segBar()}
    <div class="card stack">
      <h2 style="margin:0">Log weight</h2>
      <p class="muted small" style="margin:0">Weigh every morning after the toilet and before eating. The weekly average matters, not any single day.</p>
      <div class="grid2">
        <label>Date<input id="w-date" type="date" value="${today()}" max="${today()}"></label>
        <label>Weight (kg)<input id="w-val" type="number" inputmode="decimal" step="0.1" value="${esc(S.weights[today()] ?? lastW)}"></label>
      </div>
      <button class="btn primary block" data-action="save-weight" type="button">Save weigh-in</button>
    </div>
    <div class="card stack"><h2 style="margin:0">Weekly check-in</h2>${wc.html}</div>
    <div class="card"><h2>Trend (last 60 days)</h2>${chartSVG()}</div>
    <div class="card">
      <h2>Entries</h2>
      ${dates.length ? `<div class="list">${dates.slice(0, 21).map((d) => `
        <div class="item"><div class="grow">${esc(fmtDate(d))}</div><b class="num">${S.weights[d]} kg</b>
        <button class="icon-btn" aria-label="Delete ${esc(d)}" data-action="del-weight" data-d="${d}" type="button">${ICON(I.trash)}</button></div>`).join('')}</div>` : `<div class="empty">No weigh-ins yet.</div>`}
    </div>`;
  bindChart();
}

/* ======================================================================
   TARGETS / PLAN
   ====================================================================== */
function viewPlan() {
  setHeader('Profile');
  const p = S.profile; const t = targets();
  const latest = Object.keys(S.weights).sort().pop();
  const avgNow = windowAvg(today(), 7, 1);
  const seg = (field, opts, fmt) => `<div class="seg" role="group">${opts.map((o) => `<button type="button" class="${p[field] === o ? 'on' : ''}" data-action="set" data-field="${field}" data-v="${o}">${fmt(o)}</button>`).join('')}</div>`;
  view.innerHTML = `
    <div class="card stack">
      <h2 style="margin:0">Your daily targets</h2>
      <div class="big-kcal">${fmtN(t.kcal)} <span class="muted" style="font-size:1rem;font-weight:400">kcal/day</span></div>
      <div class="grid2" style="grid-template-columns:repeat(3,1fr)">
        <div><div class="muted small">Protein</div><b class="num">${t.protein} g</b></div>
        <div><div class="muted small">Carbs</div><b class="num">${t.carbs} g</b></div>
        <div><div class="muted small">Fat</div><b class="num">${t.fat} g</b></div>
      </div>
      <div class="muted small">Estimated maintenance ${fmtN(t.maint)} kcal + ${p.surplus}% surplus${S.calAdjust ? ` ${S.calAdjust > 0 ? '+' : '−'} ${Math.abs(S.calAdjust)} kcal from check-ins` : ''}. Target gain: ${(p.weight * 0.0025).toFixed(2)}–${(p.weight * 0.005).toFixed(2)} kg/week.</div>
      ${S.calAdjust ? `<button class="btn sm" data-action="reset-adjust" type="button">Reset check-in adjustments (${S.calAdjust > 0 ? '+' : ''}${S.calAdjust} kcal)</button>` : ''}
      ${avgNow != null && Math.abs(avgNow - p.weight) >= 1 ? `<button class="btn sm" data-action="use-weight" data-v="${r1(avgNow)}" type="button">Update profile weight to your current average (${r1(avgNow)} kg)</button>` : ''}
    </div>

    <div class="card stack">
      <h2 style="margin:0">About you</h2>
      <label>Your name<input id="p-name" type="text" autocomplete="given-name" placeholder="For the greeting on Home" value="${esc(p.name)}"></label>
      <div class="grid2">
        <label>Weight (kg)<input type="number" inputmode="decimal" step="0.1" data-field="weight" value="${p.weight}"></label>
        <label>Height (cm)<input type="number" inputmode="decimal" data-field="height" value="${p.height}"></label>
        <label>Age<input type="number" inputmode="numeric" data-field="age" value="${p.age}"></label>
        <label>Sex${seg('sex', ['m', 'f'], (o) => (o === 'm' ? 'Male' : 'Female'))}</label>
      </div>
      <label>Activity<select data-field="activity">${ACTIVITY.map((a) => `<option value="${a.v}" ${p.activity === a.v ? 'selected' : ''}>${esc(a.label)}</option>`).join('')}</select></label>
      <label>Surplus${seg('surplus', [5, 10, 15], (o) => `${o}%${o === 10 ? ' (rec.)' : ''}`)}</label>
      <label>Protein per kg${seg('ppk', [1.6, 1.8, 2.0, 2.2], (o) => `${o.toFixed(1)} g`)}</label>
      <label>Fat per kg${seg('fpk', [0.7, 0.9, 1.1], (o) => `${o.toFixed(1)} g`)}</label>
      <label>Daily water (800 ml bottles)<div class="seg" role="group">${[1600, 2400, 3200].map((v) => `<button type="button" class="${waterGoal() === v ? 'on' : ''}" data-action="wgoal" data-v="${v}">${v / 800} bottles · ${v / 1000} L</button>`).join('')}</div></label>
      ${!p.set ? `<button class="btn primary block" data-action="confirm-profile" type="button">Save my targets</button>` : `<div class="muted small">Changes save automatically.</div>`}
    </div>

    <div class="card stack">
      <h2 style="margin:0">Your data</h2>
      <p class="muted small" style="margin:0">Everything is stored on this device only. Export a backup now and then, especially before clearing browser data.</p>
      <div class="grid2">
        <button class="btn" data-action="export" type="button">Export backup</button>
        <label class="btn" style="display:flex;align-items:center;justify-content:center;color:var(--text-primary);font-size:1rem">Import backup<input id="import-file" type="file" accept="application/json,.json" hidden></label>
      </div>
      <button class="btn danger" data-action="reset-all" type="button">Delete all data</button>
      ${latest ? `<div class="muted small">Last weigh-in: ${esc(fmtDate(latest))}</div>` : ''}
    </div>

    <div class="card muted small">
      Maintenance is estimated with the Mifflin–St Jeor formula × activity. It's a starting point, and the weekly check-in corrects it using your real weight trend. Protein 1.6–2.2 g/kg, a 10–20% surplus and gaining 0.25–0.5% of bodyweight per week follow the Lean Bulk Guide's sources. Not medical advice.
    </div>`;

  view.querySelectorAll('input[data-field], select[data-field]').forEach((el) => {
    el.addEventListener('change', () => {
      const v = num(el.value); if (v == null || v <= 0) { toast('Enter a valid number'); return; }
      S.profile[el.dataset.field] = v; save(); viewPlan();
    });
  });
  $('#import-file').addEventListener('change', importData);
  $('#p-name').addEventListener('change', (e) => { S.profile.name = e.target.value.trim().slice(0, 30); save(); toast('Saved'); });
}

function exportData() {
  const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `bulkup-backup-${today()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function importData(e) {
  const file = e.target.files?.[0]; if (!file) return;
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const data = JSON.parse(rd.result);
      if (!data || typeof data !== 'object' || !data.profile) throw new Error('bad');
      confirmSheet('Replace all current data with this backup?', 'Replace', () => {
        S = { ...clone(DEFAULT), ...data, profile: { ...DEFAULT.profile, ...data.profile } }; save(); toast('Backup restored'); render();
      });
    } catch { toast('That file is not a BulkUp backup'); }
  };
  rd.readAsText(file);
}

/* ======================================================================
   Global click handling
   ====================================================================== */
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]'); if (!el) return;
  const a = el.dataset.action;
  switch (a) {
    case 'goto': go(el.dataset.tab); break;
    case 'hide-install': S.hideInstall = true; save(); viewHome(); break;
    // food
    case 'day': { const n = Number(el.dataset.n); const nd = addDays(foodDate, n); if (nd <= today()) { foodDate = nd; viewFood(); } break; }
    case 'group': foodGroup = el.dataset.g; viewFood(); break;
    case 'pick-food': pickFood(el.dataset.id); break;
    case 'custom-food': customFoodSheet(); break;
    case 'del-custom': confirmSheet('Delete this custom food?', 'Delete', () => { S.customFoods = S.customFoods.filter((f) => f.id !== el.dataset.id); save(); viewFood(); }); break;
    case 'del-log': S.food[foodDate] = (S.food[foodDate] || []).filter((it) => it.uid !== el.dataset.uid); if (!S.food[foodDate].length) delete S.food[foodDate]; save(); viewFood(); break;
    // train
    case 'start': tab = 'train'; syncTabbar(); startWorkout(el.dataset.day); window.scrollTo(0, 0); break;
    case 'set-done': {
      const i = +el.dataset.ex, j = +el.dataset.set; const s = S.active.exercises[i].sets[j];
      s.done = !s.done;
      if (s.done && !(num(s.r) > 0)) s.r = activeDef(i).hi;
      save(); el.classList.toggle('done', s.done);
      const rInput = view.querySelector(`input[data-ex="${i}"][data-set="${j}"][data-field="r"]`); if (rInput) rInput.value = s.r;
      if (s.done) startRest(activeDef(i).rest);
      break;
    }
    case 'add-set': { const sets = S.active.exercises[+el.dataset.ex].sets; const last = sets[sets.length - 1]; sets.push({ w: last?.w ?? '', r: '', done: false }); save(); viewSession(); break; }
    case 'rm-set': { const sets = S.active.exercises[+el.dataset.ex].sets; if (sets.length > 1) sets.pop(); save(); viewSession(); break; }
    case 'finish': finishWorkout(); break;
    case 'wgoal': S.waterGoal = Number(el.dataset.v); save(); viewPlan(); break;
    case 'score': scoreSheet(); break;
    case 'prog': progSeg = el.dataset.v; window.scrollTo(0, 0); viewWeight(); break;
    case 'pose': photoPose = el.dataset.v; viewPhotos(); break;
    case 'mode': S.trainMode = el.dataset.v; plan = null; save(); viewTrain(); break;
    case 'plan': openPlan(el.dataset.day); break;
    case 'guide': guideSheet(el.dataset.id); break;
    case 'hold-timer': startRest(Number(el.dataset.secs), 'Hold'); break;
    case 'cancel-workout': confirmSheet('Discard this workout?', 'Discard', () => { S.active = null; save(); stopRest(); viewTrain(); }); break;
    case 'del-workout': confirmSheet('Delete this workout from history?', 'Delete', () => { S.workouts = S.workouts.filter((w) => w.id !== el.dataset.id); save(); viewTrain(); }); break;
    // weight
    case 'save-weight': {
      const d = $('#w-date').value; const v = num($('#w-val').value);
      if (!d || d > today()) return toast('Pick a valid date');
      if (v == null || v < 25 || v > 300) return toast('Enter a weight in kg');
      S.weights[d] = r1(v); save(); toast('Weigh-in saved'); viewWeight(); break;
    }
    case 'del-weight': delete S.weights[el.dataset.d]; save(); viewWeight(); break;
    case 'adjust': S.calAdjust += Number(el.dataset.amt); S.lastAdjust = today(); save(); toast(`Target now ${fmtN(targets().kcal)} kcal`); viewWeight(); break;
    // plan
    case 'set': { const f = el.dataset.field; S.profile[f] = f === 'sex' ? el.dataset.v : Number(el.dataset.v); save(); viewPlan(); break; }
    case 'confirm-profile': S.profile.set = true; S.startDate ||= today(); save(); toast('Targets saved'); viewPlan(); break;
    case 'reset-adjust': S.calAdjust = 0; S.lastAdjust = null; save(); viewPlan(); break;
    case 'use-weight': S.profile.weight = Number(el.dataset.v); save(); viewPlan(); break;
    case 'export': exportData(); break;
    case 'reset-all': confirmSheet('Delete ALL data on this device? This cannot be undone.', 'Delete everything', () => { S = clone(DEFAULT); save(); render(); }); break;
  }
});

// Changing a home exercise variation
view.addEventListener('change', (e) => {
  const sel = e.target.closest('select[data-var]'); if (!sel || !S.active) return;
  const i = +sel.dataset.var; const def = activeDef(i);
  const ae = S.active.exercises[i];
  ae.varId = sel.value; ae.name = HOME_EX[sel.value].name;
  S.homeChoice[def.key] = sel.value; save(); viewSession();
});

// Workout inputs save as you type (no re-render, so focus stays put)
view.addEventListener('input', (e) => {
  const el = e.target; if (!S.active || el.dataset.field == null || el.dataset.set == null) return;
  const s = S.active.exercises[+el.dataset.ex].sets[+el.dataset.set];
  s[el.dataset.field] = el.value === '' ? '' : num(el.value);
  save();
});

/* ---------------- Boot ---------------- */
if (!S.profile.set) tab = 'plan';
render(false);
playWelcome();

function playWelcome() {
  const w = $('#welcome'); if (!w) return;
  const h = new Date().getHours();
  const name = S.profile.name.trim();
  let sub;
  if (!S.profile.set) sub = "Let's set up your targets";
  else if (S.active) sub = `Your ${S.active.dayName} workout is waiting`;
  else {
    const days = S.trainMode === 'home' ? WEEK : PROGRAM;
    const trained = S.workouts.some((x) => x.date === today());
    sub = trained ? 'Great work today. Now eat up.' : `Up next: ${days[nextDayIndex(days)].name}`;
  }
  $('#wl-greet').textContent = name ? (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening') : 'Welcome to';
  $('#wl-name').textContent = name || 'BulkUp';
  $('#wl-sub').textContent = sub;
  let gone = false;
  const done = () => {
    if (gone) return; gone = true;
    w.classList.add('out'); setTimeout(() => w.remove(), 500);
  };
  w.addEventListener('click', done);
  setTimeout(done, matchMedia('(prefers-reduced-motion: reduce)').matches ? 900 : 2500);
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
