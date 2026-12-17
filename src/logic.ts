/* Grow · pure logic (no React, no storage). Ported from the web app's app.js so streaks,
   freezes, badges and week scores behave exactly the same. Dates are 'YYYY-MM-DD' keys. */

export type Item = { t: string; d: boolean };
export type Day = { items: Item[]; bonus?: Item[] };
export type Freq = { type: 'daily' | 'weekly' | 'days'; n: number; days: number[] };
export type Habit = { id: string; name: string; color: HabitColor; freq: Freq; target: number; createdAt: string; log: Record<string, number> };
export type HabitColor = 'forest' | 'amber' | 'clay' | 'sky' | 'plum';
export type Settings = { morning: boolean; time: string; evening: boolean; bonus: boolean; bonusN: 3 | 5; habits: boolean };
export type State = {
  days: Record<string, Day>;
  name: string;
  settings: Settings;
  habits: { items: Habit[] };
  ui: { recapSeen?: string };
};

export const DEFAULT_SETTINGS: Settings = { morning: false, time: '08:00', evening: false, bonus: false, bonusN: 3, habits: false };
export const freshState = (): State => ({ days: {}, name: '', settings: { ...DEFAULT_SETTINGS }, habits: { items: [] }, ui: {} });

/* ───────── Dates ───────── */
export const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromKey = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const shiftK = (k: string, n: number) => keyOf(addDays(fromKey(k), n));
export const dow = (k: string) => (fromKey(k).getDay() + 6) % 7; // Monday = 0
export const monOf = (k: string) => shiftK(k, -dow(k));
export const firstOfMonth = (k: string) => k.slice(0, 8) + '01';
export const lastOfMonth = (k: string) => { const d = fromKey(k); return keyOf(new Date(d.getFullYear(), d.getMonth() + 1, 0)); };
export const stepMonth = (first: string, n: number) => { const f = fromKey(first); return keyOf(new Date(f.getFullYear(), f.getMonth() + n, 1)); };
export const daysBetween = (a: string, b: string) => Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 864e5);

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MON3 = MONTHS.map((m) => m.slice(0, 3));
// Fixed English formats (the web app used the phone's locale; these match en-US output)
export const fmtWeekday = (k: string) => WEEKDAYS[fromKey(k).getDay()];
export const fmtShort = (k: string) => { const d = fromKey(k); return `${MON3[d.getMonth()]} ${d.getDate()}`; }; // Dec 14
export const fmtLong = (k: string) => `${fmtWeekday(k)}, ${fmtShort(k)}`; // Monday, Dec 14
export const fmtDayShort = (k: string) => `${fmtWeekday(k).slice(0, 3)}, ${fmtShort(k)}`; // Mon, Dec 14
export const fmtMonthYear = (k: string) => { const d = fromKey(k); return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
export const fmtMonYear = (k: string) => { const d = fromKey(k); return `${MON3[d.getMonth()]} ${d.getFullYear()}`; };
export const pl = (n: number, w: string) => `${n} ${n === 1 ? w : w + (w === w.toUpperCase() ? 'S' : 's')}`;
export const plural = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

/* ───────── Today ───────── */
export const BMAX = 5;
export const PH = ['The one that moves the needle', 'The one you keep putting off', 'The one just for you'];
export const BPH = ['A bonus, if you feel like it', 'Another one, why not', 'One more for the road', 'Still going? Nice', 'The last golden one'];
export const STATUS = ['Three to reach the sun.', 'First leaf. Keep going.', 'One more to reach the sun.', 'Sunlit. Day won.'];
export const blankDay = (): Day => ({ items: [0, 1, 2].map(() => ({ t: '', d: false })) });
export const doneCount = (day?: Day) => (day ? day.items.filter((x) => x.d && x.t.trim()).length : 0);
export const isWon = (day?: Day) => doneCount(day) === 3;
export const bonusDone = (day?: Day) => (day && day.bonus ? day.bonus.filter((x) => x.d && x.t.trim()).length : 0);
export const padBonus = (b?: Item[]) => { const out = (b || []).slice(); while (out.length < BMAX) out.push({ t: '', d: false }); return out; };
// rows shown: the chosen number, or more if later slots already hold something
export const bonusRows = (bonus: Item[], n: number) => Math.max(n, ...bonus.map((x, i) => (x.t.trim() ? i + 1 : 0)));
export const firstUsedKey = (s: State) => Object.keys(s.days).filter((k) => s.days[k].items.some((x) => x.t.trim())).sort()[0];

export function statusText(day: Day, bonusOn: boolean, bonusN: number) {
  const n = doneCount(day), filled = day.items.filter((x) => x.t.trim()).length;
  const b = bonusOn && n === 3 ? bonusDone(day) : 0;
  if (filled === 0) return 'Name your three to plant today’s seed.';
  if (b >= bonusN) return 'Sunlit, with a full harvest.';
  if (b > 0) return `Sunlit. ${b} golden ${b === 1 ? 'fruit' : 'fruits'}.`;
  return STATUS[n];
}

/* ───────── Streaks & stats ───────── */
export function stats(s: State, todayKey: string) {
  let cur = 0, d = fromKey(todayKey);
  if (!isWon(s.days[todayKey])) d = addDays(d, -1);
  while (isWon(s.days[keyOf(d)])) { cur++; d = addDays(d, -1); }
  const won = Object.keys(s.days).filter((k) => isWon(s.days[k])).sort();
  let best = 0, run = 0, prev: string | null = null;
  won.forEach((k) => { run = prev && keyOf(addDays(fromKey(prev), 1)) === k ? run + 1 : 1; best = Math.max(best, run); prev = k; });
  const monday = monOf(todayKey);
  let week = 0;
  for (let k = 0; k < 7; k++) if (isWon(s.days[shiftK(monday, k)])) week++;
  const anyDone = Object.values(s.days).some((x) => doneCount(x) > 0);
  return { cur, best, total: won.length, week, anyDone };
}

export const STAGES: [string, number, string][] = [['Sprout', 1, 'sprout'], ['Sapling', 7, 'sapling'], ['Tree', 30, 'tree'], ['Grove', 100, 'grove'], ['Forest', 200, 'forest'], ['Old growth', 365, 'old']];
export function gardenInfo(s: State, todayKey: string) {
  const st = stats(s, todayKey);
  let cur = -1;
  STAGES.forEach(([, th], i) => { if (st.cur >= th) cur = i; });
  const nx = STAGES[cur + 1], lo = cur < 0 ? 0 : STAGES[cur][1];
  return {
    ...st,
    sub: `${plural(st.total)} won · ${cur < 0 ? 'no sprout yet' : STAGES[cur][0]}`,
    streakSub: `Best ${st.best} · ${nx ? `${nx[0]} in ${plural(nx[1] - st.cur)}` : 'the top. Keep going.'}`,
    bar: Math.max(2, Math.round((nx ? (st.cur - lo) / (nx[1] - lo) : 1) * 100)),
  };
}

export function dayTitle(key: string, todayKey: string) {
  if (key === todayKey) return 'Today';
  if (key === shiftK(todayKey, -1)) return 'Yesterday';
  return fmtDayShort(key);
}
// Garden: what tapping a day says
export function daySummary(s: State, key: string, todayKey: string) {
  const day = s.days[key], n = doneCount(day), b = n === 3 ? bonusDone(day) : 0;
  if (!(day && day.items.some((x) => x.t.trim()))) return key === todayKey ? 'Name today’s three first' : `${dayTitle(key, todayKey)} · nothing planted`;
  return `${dayTitle(key, todayKey)} · ${n === 3 ? 'day won' + (b ? ` · +${b} bonus` : '') : `${n} of 3${key === todayKey ? ' so far' : ''}`}`;
}

export type MonthCell = { key: string; date: number; kind: 'future' | 'past'; n: number; today: boolean; before: boolean; bonus: number } | null;
export function monthGrid(s: State, first: string, todayKey: string) {
  const f = fromKey(first), y = f.getFullYear(), m = f.getMonth();
  const daysIn = new Date(y, m + 1, 0).getDate(), lead = dow(first);
  const firstKey = Object.keys(s.days).filter((k) => doneCount(s.days[k]) || s.days[k].items.some((x) => x.t.trim())).sort()[0] || todayKey;
  const cells: MonthCell[] = Array(lead).fill(null);
  let won = 0, past = 0;
  for (let d = 1; d <= daysIn; d++) {
    const key = keyOf(new Date(y, m, d)), n = doneCount(s.days[key]);
    if (key > todayKey) { cells.push({ key, date: d, kind: 'future', n: 0, today: false, before: false, bonus: 0 }); continue; }
    if ((key < todayKey || n === 3) && key >= firstKey) { past++; if (n === 3) won++; }
    cells.push({ key, date: d, kind: 'past', n, today: key === todayKey, before: key < firstKey, bonus: n === 3 ? bonusDone(s.days[key]) : 0 });
  }
  return {
    cells, stat: past ? `${won} of ${past} won` : 'Nothing yet',
    prevOff: first <= firstOfMonth(firstKey), nextOff: first >= firstOfMonth(todayKey),
  };
}

export const BADGE_LIST = (st: ReturnType<typeof stats>) => [
  { name: 'First leaf', got: st.anyDone, icon: 'leaf', prog: '' },
  { name: 'First day won', got: st.total >= 1, icon: 'sun', prog: '' },
  { name: '7-day streak', got: st.best >= 7, icon: 'flame', prog: `${st.best}/7` },
  { name: 'Full week', got: st.week >= 5, icon: 'sun', prog: `${st.week}/5` },
  { name: '30 days won', got: st.total >= 30, icon: 'sun', prog: `${st.total}/30` },
  { name: '100 days won', got: st.total >= 100, icon: 'sun', prog: `${st.total}/100` },
];

/* ───────── Habits ───────── */
export const HCOL: Record<HabitColor, string> = { forest: '#2F6B45', amber: '#E9A23B', clay: '#A8653F', sky: '#4F8FB0', plum: '#8A6FA8' };
export const HC = (h: Habit) => HCOL[h.color] || HCOL.forest;
export const BADGES = [3, 7, 10, 21, 30, 66, 100, 365], WBADGES = [3, 8, 12, 26, 52];
export const WD = ['M', 'T', 'W', 'T', 'F', 'S', 'S'], WDN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const hTarget = (h: Habit) => Math.max(1, h.target || 1);
export const hLvl = (h: Habit, k: string) => Math.min(1, (h.log[k] || 0) / hTarget(h));
export const hDone = (h: Habit, k: string) => hLvl(h, k) >= 1;
export const isWeekly = (h: Habit) => h.freq.type === 'weekly';
export const hDue = (h: Habit, k: string) => k >= h.createdAt && (h.freq.type !== 'days' || h.freq.days.includes(dow(k)));
export const weekDone = (h: Habit, mon: string) => { let n = 0; for (let i = 0; i < 7; i++) if (hDone(h, shiftK(mon, i))) n++; return n; };
export const freqText = (h: Habit) => (h.freq.type === 'daily' ? 'DAILY' : h.freq.type === 'weekly' ? `${h.freq.n}× A WEEK` : h.freq.days.slice().sort((a, b) => a - b).map((d) => WD[d]).join(' '));
export const weekLabel = (mon: string, todayKey: string) => (mon === monOf(todayKey) ? 'This week' : `${fmtShort(mon)} – ${fmtShort(shiftK(mon, 6))}`);

export type HStats = { cur: number; best: number; freezes: number; frozen: Set<string>; total: number; weekly: boolean };
export function hStats(h: Habit, todayKey: string): HStats {
  const s: HStats = { cur: 0, best: 0, freezes: 0, frozen: new Set(), total: 0, weekly: isWeekly(h) };
  for (const k in h.log) if (k <= todayKey && hDone(h, k)) s.total++;
  if (s.weekly) {
    const now = monOf(todayKey);
    for (let m = monOf(h.createdAt); m <= now; m = shiftK(m, 7)) {
      if (weekDone(h, m) >= h.freq.n) { s.cur++; s.best = Math.max(s.best, s.cur); } else if (m !== now) s.cur = 0;
    }
    return s;
  }
  let age = 0;
  for (let k = h.createdAt; k < todayKey; k = shiftK(k, 1)) {
    if (++age % 14 === 0) s.freezes = Math.min(2, s.freezes + 1); // earn a freeze every 2 weeks, hold 2
    if (!hDue(h, k)) continue;
    if (hDone(h, k)) { s.cur++; s.best = Math.max(s.best, s.cur); } else if (s.cur > 0 && s.freezes > 0) { s.freezes--; s.frozen.add(k); } else s.cur = 0;
  }
  if (hDue(h, todayKey) && hDone(h, todayKey)) { s.cur++; s.best = Math.max(s.best, s.cur); }
  return s;
}
// share of due days done between two keys (today only counts once logged)
export function rangePct(h: Habit, a: string, b: string, todayKey: string) {
  let got = 0, due = 0;
  for (let k = a < h.createdAt ? h.createdAt : a; k <= b && k <= todayKey; k = shiftK(k, 1)) {
    if (!hDue(h, k) || (k === todayKey && !h.log[k])) continue;
    due++; got += hLvl(h, k);
  }
  return due ? got / due : null;
}
// full: score against the whole week (every due day, whole weekly target); otherwise pace up to `upto`
export function weekScore(items: Habit[], mon: string, upto: string, todayKey: string, full = false) {
  let got = 0, due = 0, checks = 0;
  for (const h of items) {
    if (shiftK(mon, 6) < h.createdAt) continue;
    if (isWeekly(h)) {
      const d = weekDone(h, mon), part = full ? h.freq.n : Math.min(h.freq.n, Math.max(d, Math.round((h.freq.n * (Math.min(6, daysBetween(mon, upto)) + 1)) / 7)));
      got += Math.min(d, h.freq.n); due += part; checks += d; continue;
    }
    for (let i = 0; i < 7; i++) {
      const k = shiftK(mon, i); if ((!full && k > upto) || !hDue(h, k)) continue;
      const l = hLvl(h, k); if (!full && k === todayKey && !l) continue;
      got += l; due++; if (l >= 1) checks++;
    }
  }
  return { pct: due ? Math.round((100 * got) / due) : 0, checks, due };
}

// Habits head line: "Thursday, Dec 17 · 1 of 3 today"
export function habitsToday(items: Habit[], todayKey: string) {
  const due = items.filter((h) => hDue(h, todayKey) && (!isWeekly(h) || hDone(h, todayKey) || weekDone(h, monOf(todayKey)) < h.freq.n));
  return { done: due.filter((h) => hDone(h, todayKey)).length, due: due.length };
}

// The grey line under each habit name (roomy rows, 1–4 habits)
export function habitMeta(h: Habit, s: HStats, week: string, todayKey: string) {
  const isNow = week === monOf(todayKey), wEnd = shiftK(week, 6), t = hTarget(h);
  const streak = isNow && s.cur > 1 ? `${s.cur}-${s.weekly ? 'week' : 'day'} streak` : '';
  if (wEnd < h.createdAt) return 'Not started yet';
  if (isWeekly(h)) { const d = weekDone(h, week); return [d >= h.freq.n ? (isNow ? 'Done this week' : 'Done that week') : `${d} of ${h.freq.n} this week`, streak].filter(Boolean).join(' · '); }
  if (isNow && t > 1 && hDue(h, todayKey) && !hDone(h, todayKey)) return [`${h.log[todayKey] || 0} of ${t} today`, streak].filter(Boolean).join(' · ');
  return streak || (s.total ? `${weekDone(h, week)} this week` : 'New');
}
// Same for the compact list (5+ habits)
export function habitMetaCompact(h: Habit, s: HStats, week: string, todayKey: string) {
  const isNow = week === monOf(todayKey), wEnd = shiftK(week, 6), t = hTarget(h);
  let done = 0, due = 0;
  for (let d = 0; d < 7; d++) { const k = shiftK(week, d); if (k <= todayKey && hDue(h, k)) { due++; if (hDone(h, k)) done++; } }
  if (wEnd < h.createdAt) return 'Not started yet';
  if (isWeekly(h)) return `${weekDone(h, week)} of ${h.freq.n} this week`;
  if (isNow && t > 1 && hDue(h, todayKey) && !hDone(h, todayKey)) return `${h.log[todayKey] || 0} of ${t} today`;
  if (!s.total) return 'New';
  return isNow && s.cur > 1 ? `${s.cur}-day streak` : `${done} of ${due} this week`;
}

export type CellKind = 'nd' | 'fut' | 'done' | 'part' | 'today' | 'miss';
// One circle in the week strip. roomy: a weekly habit that met its target shows the rest of the week as not due
export function weekCell(h: Habit, k: string, todayKey: string, roomy: boolean): { kind: CellKind; lvl: number; tap: boolean } {
  const l = hLvl(h, k), metWeek = roomy && isWeekly(h) && weekDone(h, monOf(k)) >= h.freq.n;
  const due = hDue(h, k) && !(metWeek && l < 1);
  if (!due) return { kind: 'nd', lvl: 0, tap: false };
  if (k > todayKey) return { kind: 'fut', lvl: 0, tap: false };
  return { kind: l >= 1 ? 'done' : l > 0 ? 'part' : k === todayKey ? 'today' : 'miss', lvl: l, tap: true };
}

// Tap logic: count habits step +1 on today; otherwise toggle full/empty
export function nextLog(h: Habit, k: string, todayKey: string) {
  const t = hTarget(h), c = h.log[k] || 0;
  return k === todayKey && t > 1 ? (c >= t ? 0 : c + 1) : c >= t ? 0 : t;
}

// Keep done days done and partial days partial when the daily count changes
export function retarget(log: Record<string, number>, old: number, target: number) {
  const out: Record<string, number> = {};
  for (const k in log) {
    const v = log[k];
    if (old === target) out[k] = v;
    else if (v >= old) out[k] = target;
    else if (target === 1) continue;
    else out[k] = Math.max(1, Math.min(target - 1, Math.round((v * target) / old)));
  }
  return out;
}

// Habit detail: a whole month, Mon–Sun rows (null = spacer for other months)
export function monthKeys(first: string) {
  const last = lastOfMonth(first), end = shiftK(monOf(last), 6), out: (string | null)[] = [];
  for (let k = monOf(first); k <= end; k = shiftK(k, 1)) out.push(k < first || k > last ? null : k);
  return out;
}

/* ───────── Weekly recap ───────── */
export function recapWeek(todayKey: string, hour: number) { const mon = monOf(todayKey); return dow(todayKey) === 6 && hour >= 18 ? mon : shiftK(mon, -7); }
export function shouldRecap(s: State, todayKey: string, hour: number) {
  const mon = recapWeek(todayKey, hour);
  if (!s.habits.items.some((h) => h.createdAt <= shiftK(mon, 5))) return null;
  if (s.ui.recapSeen && s.ui.recapSeen >= mon) return null;
  return mon;
}
export function recap(s: State, mon: string, todayKey: string, hour: number) {
  const items = s.habits.items, end = shiftK(mon, 6), upto = end < todayKey ? end : todayKey;
  const isNow = mon === monOf(todayKey) && !(dow(todayKey) === 6 && hour >= 18);
  const sc = weekScore(items, mon, upto, todayKey, isNow), prev = weekScore(items, shiftK(mon, -7), shiftK(mon, -1), todayKey);
  const prev3 = [1, 2, 3].map((w) => weekScore(items, shiftK(mon, -7 * w), shiftK(mon, -7 * w + 6), todayKey)).filter((x) => x.due);
  const title = prev3.length >= 3 && sc.pct > Math.max(...prev3.map((x) => x.pct)) ? 'Best week\nin a month 🌿' : prev.due && sc.pct > prev.pct ? 'Better than\nlast week 🌱' : 'Another week\nof showing up 🌿';
  let top: { h: Habit; s: HStats } | null = null;
  items.forEach((h) => { const st = hStats(h, todayKey); if (!top || st.cur > top.s.cur) top = { h, s: st }; });
  let weak: { p: number; txt: string } | null = null;
  items.forEach((h) => {
    if (isWeekly(h)) { const d = weekDone(h, mon); if (d < h.freq.n && (!weak || d / h.freq.n < weak.p)) weak = { p: d / h.freq.n, txt: `${h.name} reached ${d} of ${h.freq.n} this week.` }; return; }
    const p = rangePct(h, mon, upto, todayKey); if (p == null || p >= 0.8) return;
    const missed: string[] = [];
    for (let i = 0; i < 7; i++) { const k = shiftK(mon, i); if (k <= upto && hDue(h, k) && !hDone(h, k) && k !== todayKey) missed.push(WDN[i]); }
    if (missed.length && (!weak || p < weak.p)) weak = { p, txt: `${h.name} slipped on ${missed.join(', ')}.` };
  });
  const w = weak as { p: number; txt: string } | null, tp = top as { h: Habit; s: HStats } | null;
  return {
    isNow, sc, prev, diff: sc.pct - prev.pct,
    kicker: `${isNow ? 'This week so far' : 'Your week'} · ${fmtShort(mon)} – ${fmtShort(end)}`,
    title: isNow ? `${sc.pct}% of the week 🌱` : title,
    top: tp ? { cur: tp.s.cur, label: tp.h.name + (tp.s.weekly ? ' · weeks' : '') } : { cur: 0, label: '' },
    tip: w ? `Tip: ${w.txt} Try a different time of day?` : 'Every habit at 80% or more. Keep the rhythm.',
  };
}
