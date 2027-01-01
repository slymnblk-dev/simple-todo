/* Grow · pure logic (no React, no storage): streaks, freezes, badges, week scores and the
   weekly recap. Dates are 'YYYY-MM-DD' keys. */

import { freshProjects, readProjects, type Projects } from './projectLogic.ts';
import { readBlocks, type Block } from './blockLogic.ts';

export type Item = { t: string; d: boolean; from?: string }; // from: the backlog or project task it was borrowed from
export type Day = { items: Item[]; bonus?: Item[]; done?: Record<string, Done> }; // done: a project's finished tasks, by task id
export type Done = [text: string, project: string, id: string]; // the project's name back then, and its id
export type Freq = { type: 'daily' | 'weekly' | 'days'; n: number; days: number[] };
export type Habit = { id: string; name: string; freq: Freq; target: number; createdAt: string; log: Record<string, number> };
export type BlockView = 'timeline' | 'cards' | 'week';
export type Settings = { morning: boolean; time: string; evening: boolean; backlog: boolean; habits: boolean; garden: boolean; projects: boolean; week: boolean; goals: boolean; blocks: boolean; blockAlert: boolean; hideMenu: boolean; menuHow: 'line' | 'scroll'; blockView: BlockView }; // the menu, and how the desktop shows Time blocks: each device has its own choice
// Backlog: up to 5 tasks kept for later. They show on Today only once the day's three are done.
export type BacklogItem = { id: string; t: string; doneOn?: string };
export type State = {
  days: Record<string, Day>;
  name: string;
  photo?: string; // small square JPEG in base64. '' = taken away, missing = saved by a version that didn't know photos
  settings: Settings;
  habits: { items: Habit[] };
  backlog: BacklogItem[];
  projects: Projects;
  blocks: Block[];
  ui: { recapSeen?: string; swiped?: boolean; held?: boolean };
};

export const DEFAULT_SETTINGS: Settings = { morning: false, time: '08:00', evening: false, backlog: false, habits: false, garden: false, projects: false, week: false, goals: true, blocks: false, blockAlert: false, hideMenu: false, menuHow: 'line', blockView: 'timeline' };
export const PHOTO_MAX = 90000; // letters
export const isPhoto = (v: unknown): v is string => typeof v === 'string' && v.length <= PHOTO_MAX && /^[A-Za-z0-9+/]*={0,2}$/.test(v);
export const freshState = (): State => ({ days: {}, name: '', settings: { ...DEFAULT_SETTINGS }, habits: { items: [] }, backlog: [], projects: freshProjects(), blocks: [], ui: {} });

/* ───────── Loading a save ───────── */
// Keeps what the app uses and skips broken pieces, so one bad entry never stops the app. null = not a save at all.
const KEY = /^\d{4}-\d{2}-\d{2}$/, arr = (v: any): any[] => (Array.isArray(v) ? v : []), obj = (v: any): Record<string, any> => (v && typeof v === 'object' ? v : {});
export function readState(v: any, todayKey: string): State | null {
  if (!v || typeof v !== 'object' || !v.days || typeof v.days !== 'object') return null;
  const item = (x: any): Item => ({ t: typeof x?.t === 'string' ? x.t : '', d: !!x?.d, ...(typeof x?.from === 'string' && x.from ? { from: x.from } : {}) });
  const days: State['days'] = {};
  for (const k of Object.keys(v.days)) {
    const x = v.days[k]; if (!KEY.test(k) || !Array.isArray(x?.items)) continue;
    const bonus = arr(x.bonus).map((b) => ({ t: item(b).t, d: !!b?.d })).filter((b) => b.t);
    const done = Object.entries(obj(x.done)).filter(([, v]) => Array.isArray(v) && typeof v[0] === 'string' && v[0]).map(([id, v]): [string, Done] => [id, [v[0], String(v[1] ?? ''), String(v[2] ?? '')]]);
    days[k] = { items: [0, 1, 2].map((i) => item(x.items[i])), ...(bonus.length ? { bonus } : {}), ...(done.length ? { done: Object.fromEntries(done) } : {}) };
  }
  const settings = { ...DEFAULT_SETTINGS }, was = obj(v.settings);
  for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) if (typeof was[k] === typeof DEFAULT_SETTINGS[k]) (settings as any)[k] = was[k];
  if (!/^\d{2}:\d{2}$/.test(settings.time)) settings.time = DEFAULT_SETTINGS.time;
  if (settings.menuHow !== 'scroll') settings.menuHow = 'line';
  if (settings.blockView !== 'cards' && settings.blockView !== 'week') settings.blockView = 'timeline';
  if (!('backlog' in was) && was.bonus) settings.backlog = true; // Bonus tasks became Backlog
  const habits = arr(v.habits?.items).filter((h) => h?.id && typeof h.name === 'string').map((h): Habit => {
    const log: Habit['log'] = {}, l = obj(h.log);
    for (const k of Object.keys(l)) if (KEY.test(k) && l[k] > 0) log[k] = +l[k];
    const f = obj(h.freq), type = ['daily', 'weekly', 'days'].includes(f.type) ? f.type : 'daily';
    return { id: String(h.id), name: h.name, target: h.target > 0 ? +h.target : 1, log, createdAt: KEY.test(h.createdAt) ? h.createdAt : Object.keys(log).sort()[0] || todayKey, freq: { type, n: f.n > 0 ? +f.n : 3, days: arr(f.days).filter((d) => d >= 0 && d <= 6) } };
  });
  const backlog = arr(v.backlog).filter((x) => x?.id && typeof x.t === 'string').map((x): BacklogItem => ({ id: String(x.id), t: x.t, ...(KEY.test(x.doneOn) ? { doneOn: x.doneOn } : {}) }));
  const ui = obj(v.ui);
  return { days, name: typeof v.name === 'string' ? v.name : '', ...(isPhoto(v.photo) ? { photo: v.photo } : {}), settings, habits: { items: habits }, backlog, projects: readProjects(v.projects), blocks: readBlocks(v.blocks), ui: { ...(KEY.test(ui.recapSeen) ? { recapSeen: ui.recapSeen } : {}), ...(ui.swiped ? { swiped: true } : {}), ...(ui.held ? { held: true } : {}) } };
}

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
// Fixed English date formats
export const fmtWeekday = (k: string) => WEEKDAYS[fromKey(k).getDay()];
export const fmtShort = (k: string) => { const d = fromKey(k); return `${MON3[d.getMonth()]} ${d.getDate()}`; }; // Dec 14
export const fmtLong = (k: string) => `${fmtWeekday(k)}, ${fmtShort(k)}`; // Monday, Dec 14
export const fmtDayShort = (k: string) => `${fmtWeekday(k).slice(0, 3)}, ${fmtShort(k)}`; // Mon, Dec 14
export const fmtMonthYear = (k: string) => { const d = fromKey(k); return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
export const plural = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

/* ───────── Today ───────── */
export const BMAX = 5;
export const PH = ['The one that moves the needle', 'The one you keep putting off', 'The one just for you'];
export const STATUS = ['Three to reach the sun.', 'First leaf. Keep going.', 'One more to reach the sun.', 'Sunlit. Day won.'];
export const blankDay = (): Day => ({ items: [0, 1, 2].map(() => ({ t: '', d: false })) });
export const doneCount = (day?: Day) => (day ? day.items.filter((x) => x.d && x.t.trim()).length : 0);
export const isWon = (day?: Day) => doneCount(day) === 3;
export const bonusDone = (day?: Day) => (day && day.bonus ? day.bonus.filter((x) => x.d && x.t.trim()).length : 0);
// Backlog: what's on the list today (still to do, or done today); finished ones leave the next day
// One borrowed as a priority counts there: it grows a leaf, not a golden fruit
const borrowed = (s: State, todayKey: string, id: string) => !!s.days[todayKey]?.items.some((i) => i.from === id);
export const backlogToday = (s: State, todayKey: string) => s.backlog.filter((x) => (!x.doneOn || x.doneOn === todayKey) && !borrowed(s, todayKey, x.id));
export const backlogWaiting = (s: State) => s.backlog.filter((x) => !x.doneOn).length;
export function pruneBacklog(s: State, todayKey: string) { s.backlog = s.backlog.filter((x) => x.t.trim() && (!x.doneOn || x.doneOn >= todayKey)); }
// The day keeps a copy of the backlog tasks finished that day (golden fruits in the calendar, and the counts)
export function syncDayBacklog(s: State, todayKey: string) {
  const done = s.backlog.filter((x) => x.doneOn === todayKey && !borrowed(s, todayKey, x.id)).map((x) => ({ t: x.t, d: true }));
  const d = (s.days[todayKey] ||= blankDay());
  if (done.length) d.bonus = done; else delete d.bonus;
}
export const firstUsedKey = (s: State) => Object.keys(s.days).filter((k) => s.days[k].items.some((x) => x.t.trim())).sort()[0];

// total: backlog tasks on today's list (0 when the backlog is off)
export function statusText(day: Day, total: number) {
  const n = doneCount(day), filled = day.items.filter((x) => x.t.trim()).length;
  const b = total && n === 3 ? bonusDone(day) : 0;
  if (filled === 0) return 'Name your three to plant today’s seed.';
  if (b && b >= total) return 'Sunlit, with a full harvest.';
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
    next: nx ? { left: `Next: ${nx[0].toLowerCase()}`, right: `${plural(nx[1] - st.cur)} to go` } : null, // null at the top
    bar: Math.max(2, Math.round((nx ? (st.cur - lo) / (nx[1] - lo) : 1) * 100)),
  };
}

export function dayTitle(key: string, todayKey: string) {
  if (key === todayKey) return 'Today';
  if (key === shiftK(todayKey, -1)) return 'Yesterday';
  return fmtDayShort(key);
}
// Calendar: what tapping a day says
export function daySummary(s: State, key: string, todayKey: string) {
  const day = s.days[key], n = doneCount(day), b = n === 3 ? bonusDone(day) : 0;
  if (!(day && day.items.some((x) => x.t.trim()))) return key === todayKey ? 'Name today’s three first' : `${dayTitle(key, todayKey)} · nothing planted`;
  return `${dayTitle(key, todayKey)} · ${n === 3 ? 'day won' + (b ? ` · +${b} backlog` : '') : `${n} of 3${key === todayKey ? ' so far' : ''}`}`;
}

export type MonthCell = { key: string; date: number; kind: 'future' | 'past'; n: number; today: boolean; before: boolean; bonus: number } | null;
export function monthGrid(s: State, first: string, todayKey: string) {
  const f = fromKey(first), y = f.getFullYear(), m = f.getMonth();
  const daysIn = new Date(y, m + 1, 0).getDate(), lead = dow(first);
  const firstKey = Object.keys(s.days).filter((k) => doneCount(s.days[k]) || s.days[k].items.some((x) => x.t.trim())).sort()[0] || todayKey;
  const cells: MonthCell[] = Array(lead).fill(null);
  for (let d = 1; d <= daysIn; d++) {
    const key = keyOf(new Date(y, m, d)), n = doneCount(s.days[key]);
    if (key > todayKey) { cells.push({ key, date: d, kind: 'future', n: 0, today: false, before: false, bonus: 0 }); continue; }
    cells.push({ key, date: d, kind: 'past', n, today: key === todayKey, before: key < firstKey, bonus: n === 3 ? bonusDone(s.days[key]) : 0 });
  }
  return {
    cells,
    prevOff: first <= firstOfMonth(firstKey), nextOff: first >= firstOfMonth(todayKey),
  };
}

// Profile: the one milestone to reach next, or null once all are reached
export function nextMilestone(st: ReturnType<typeof stats>) {
  const at = (left: string, n: number, of: number, unit = '') => ({ left: `Next: ${left}`, right: `${of - n}${unit} to go`, pct: Math.round((n / of) * 100) });
  if (!st.anyDone) return at('first leaf', 0, 1, ' task');
  if (!st.total) return at('first day won', 0, 1, ' day');
  if (st.best < 7) return at('7-day streak', st.cur, 7);
  for (const n of [30, 100]) if (st.total < n) return at(`${n} days won`, st.total, n);
  return null;
}

/* ───────── Habits ───────── */
export const BADGES = [3, 7, 10, 21, 30, 66, 100, 365], WBADGES = [3, 8, 12, 26, 52];
export const WD = ['M', 'T', 'W', 'T', 'F', 'S', 'S'], WDN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const hTarget = (h: Habit) => Math.max(1, h.target || 1);
export const hLvl = (h: Habit, k: string) => Math.min(1, (h.log[k] || 0) / hTarget(h));
export const hDone = (h: Habit, k: string) => hLvl(h, k) >= 1;
export const isWeekly = (h: Habit) => h.freq.type === 'weekly';
export const hDue = (h: Habit, k: string) => k >= h.createdAt && (h.freq.type !== 'days' || h.freq.days.includes(dow(k)));
export const weekDone = (h: Habit, mon: string) => { let n = 0; for (let i = 0; i < 7; i++) if (hDone(h, shiftK(mon, i))) n++; return n; };
export const freqText = (h: Habit) => (h.freq.type === 'daily' ? 'Every day' : h.freq.type === 'weekly' ? (h.freq.n === 1 ? 'Once a week' : `${h.freq.n} times a week`) : h.freq.days.slice().sort((a, b) => a - b).map((d) => WDN[d]).join(', '));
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
  const title = prev3.length >= 3 && sc.pct > Math.max(...prev3.map((x) => x.pct)) ? 'Best week\nin a month' : prev.due && sc.pct > prev.pct ? 'Better than\nlast week' : 'Another week\nof showing up';
  return {
    isNow, sc,
    kicker: `${isNow ? 'This week so far' : 'Your week'} · ${fmtShort(mon)} – ${fmtShort(end)}`,
    title: isNow ? `${sc.pct}% of the week` : title,
    sum: `${sc.checks} check-in${sc.checks === 1 ? '' : 's'}` + (isNow ? '' : ` · ${sc.pct}% done`),
  };
}
