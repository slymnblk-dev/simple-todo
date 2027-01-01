/* Sync · pure logic (no React, no storage, no internet).
   The saved data is cut into small records (one per day, task, project, habit, time block, and one for you), and every
   field of a record remembers when it changed. Two devices are combined field by field: the newest change wins. */
import { blankDay, DEFAULT_SETTINGS, doneCount, freshState, isPhoto, readState, syncDayBacklog, type Day, type Done, type Habit, type Item, type State } from './logic.ts';
import { tidyText, type PTask } from './projectLogic.ts';
import { readGoal, readLog } from './goalLogic.ts';
import { BACKLOG, findTask, newDay, settle } from './moves.ts';
import { BLOCK, keepFrom, readBlocks, type Block } from './blockLogic.ts';

export type Field = [t: number, json: string, unsent?: 1]; // when it changed, its value, still to be sent
export type Rec = Record<string, Field>;
export type Recs = Record<string, Rec>;
type Flat = Record<string, Record<string, any>>;

// Reminders, the open project and a running Focus belong to the device, so they are not in here
const TABS = ['backlog', 'habits', 'garden', 'projects', 'week', 'goals', 'blocks'] as const;
const val = (r: Rec | undefined, f: string): any => { try { return r?.[f] ? JSON.parse(r[f][1]) : undefined; } catch (e) { return undefined; } };
// Deleted. But a task that someone gave another place after that is still wanted
const gone = (r?: Rec) => val(r, 'x') === 1 && !(r!.home && r!.home[0] > r!.x[0]);
const idOf = (doc: string) => { try { return decodeURIComponent(doc.slice(2)); } catch (e) { return doc.slice(2); } };
const docOf = (kind: 'd' | 't' | 'p' | 'h' | 'b', id: string) => `${kind}_${encodeURIComponent(id)}`;
const EMPTY = JSON.stringify({ t: '', d: false }); // one of the three, not written yet
const LOG = 'g:'; // a project's outreach: one field for each addition
const DONE = 'f:'; // a day's finished project tasks: one field each, so two devices add up
const each = (r: Rec | undefined, pre: string) => { const out: Record<string, any> = {}; for (const k in r) if (k.startsWith(pre)) { const e = val(r, k); if (e) out[k.slice(pre.length)] = e; } return out; };
const isBlank = (d: Day) => !d.bonus?.length && !Object.keys(d.done || {}).length && d.items.every((x) => !x.t && !x.d);

/* ───────── The saved data as records ───────── */
export function flatten(s: State, recs: Recs, today: string, now: number): Flat {
  const out: Flat = {};
  // keeps the order of a list; only what really moved gets a new place
  const order = (kind: 't' | 'p' | 'h' | 'b', ids: string[]) => {
    let prev = -Infinity;
    return ids.map((id, i) => {
      const o = val(recs[docOf(kind, id)], 'ord');
      return (prev = typeof o === 'number' && o > prev ? o : Math.max(prev + 1, now + i));
    });
  };
  const days = new Set([...Object.keys(s.days), ...Object.keys(recs).filter((k) => k.startsWith('d_')).map(idOf)]);
  for (const k of days) {
    const day = s.days[k] || blankDay(), doc = docOf('d', k);
    if (isBlank(day) && !recs[doc]) continue;
    const f: Record<string, any> = (out[doc] = { b: day.bonus?.length ? day.bonus.map((x) => ({ t: x.t, d: x.d })) : null });
    day.items.forEach((x, i) => {
      // past days drop their links by themselves, every device on its own: that's no change to send, it would undo ticks made elsewhere
      const was: Item | undefined = k < today && !x.from ? val(recs[doc], String(i)) : undefined, from = x.from || (was?.t === x.t ? was.from : undefined);
      f[i] = { t: x.t, d: x.d, ...(from ? { from } : {}) };
    });
    for (const id in day.done) f[DONE + id] = day.done[id];
    if (k >= today) for (const g in recs[doc]) if (g.startsWith(DONE) && !(g in f)) f[g] = null; // unticked. A past day never loses any
  }
  const tasks = (home: string, l: { id: string; t: string; doneOn?: string; list?: string; min?: number }[]) => {
    const o = order('t', l.map((x) => x.id));
    l.forEach((x, i) => { out[docOf('t', x.id)] = { home, t: x.t, list: x.list ?? null, min: x.min ?? null, doneOn: x.doneOn ?? null, ord: o[i], x: 0 }; });
  };
  tasks(BACKLOG, s.backlog);
  s.projects.items.forEach((p) => tasks(p.id, p.tasks));
  const po = order('p', s.projects.items.map((p) => p.id)), ho = order('h', s.habits.items.map((h) => h.id)), bo = order('b', s.blocks.map((b) => b.id));
  s.blocks.forEach((b, i) => { const r = recs[docOf('b', b.id)]; out[docOf('b', b.id)] = { day: b.day, t: b.t, d: b.d, at: b.at, min: b.min, from: b.from ?? (b.day < today && val(r, 'day') === b.day ? val(r, 'from') : null) ?? null, /* past ones drop their link by themselves too */ ord: bo[i], x: 0 }; });
  s.projects.items.forEach((p, i) => {
    const f: Record<string, any> = (out[docOf('p', p.id)] = { name: p.name, ord: po[i], goal: p.goal ?? null, x: 0 });
    for (const k in p.log) f[LOG + k] = p.log[k];
    for (const k in recs[docOf('p', p.id)]) if (k.startsWith(LOG) && !(k in f)) f[k] = null; // taken back
  });
  s.habits.items.forEach((h, i) => {
    const f: Record<string, any> = (out[docOf('h', h.id)] = { name: h.name, freq: { type: h.freq.type, n: h.freq.n, days: h.freq.days }, target: h.target, createdAt: h.createdAt, ord: ho[i], x: 0 });
    for (const k in h.log) f['l' + k] = h.log[k];
    for (const k in recs[docOf('h', h.id)]) if (/^l\d/.test(k) && !(k in f)) f[k] = null; // a day that was unticked
  });
  const me: Record<string, any> = (out.me = { name: s.name, recapSeen: s.ui.recapSeen ?? null, swiped: s.ui.swiped || null, held: s.ui.held || null });
  if (s.photo !== undefined) me.photo = s.photo;
  for (const k of TABS) me[k] = s.settings[k];
  return out;
}

// Finds what changed on this device since the records were last up to date. Returns how many fields.
export function track(s: State, recs: Recs, today: string, now: number): number {
  const flat = flatten(s, recs, today, now);
  let n = 0;
  const put = (doc: string, f: string, v: any) => {
    const was = recs[doc]?.[f], json = JSON.stringify(v ?? null);
    // a place that was always empty isn't sent: another device may have just written there
    if (was ? was[1] === json : v === null || v === undefined || (f === 'x' && v === 0) || (doc[0] === 'd' && json === EMPTY)) return;
    const after = f === 'x' && v === 1 ? Math.max(0, ...Object.values(recs[doc] || {}).map((x) => x[0] + 1)) : was ? was[0] + 1 : 0;
    (recs[doc] ||= {})[f] = [Math.max(now, after), json, 1]; n++; // never older than what it replaces, even with a wrong clock
  };
  for (const doc in flat) for (const f in flat[doc]) put(doc, f, flat[doc][f]);
  for (const doc in recs) {
    if (doc in flat || !/^[tphb]_/.test(doc) || gone(recs[doc])) continue;
    if (doc[0] === 'b' && !(val(recs[doc], 'day') >= keepFrom(today))) continue; // old blocks leave every device by themselves
    if (doc[0] === 't') {
      // finished tasks leave every device by themselves the next day; a deleted project takes its tasks with it
      const done = val(recs[doc], 'doneOn'), home = val(recs[doc], 'home');
      if ((done && done < today) || (home !== BACKLOG && !s.projects.items.some((p) => p.id === home))) continue;
    }
    put(doc, 'x', 1);
  }
  return n;
}

// Takes in what another device sent. Returns true when something here has to change.
export function merge(recs: Recs, doc: string, from: Record<string, unknown>): boolean {
  let changed = false;
  for (const f in from) {
    const raw = from[f], cut = typeof raw === 'string' ? raw.indexOf('|') : -1; if (cut < 1) continue;
    const t = +(raw as string).slice(0, cut), json = (raw as string).slice(cut + 1), was = recs[doc]?.[f];
    if (!isFinite(t)) continue;
    if (was && was[1] === json) { if (t >= was[0]) recs[doc][f] = [t, json]; continue; }
    if (!was || t > was[0] || (t === was[0] && json > was[1])) { (recs[doc] ||= {})[f] = [t, json]; changed = true; }
    else was[2] = 1; // ours is newer: send it again
  }
  return changed;
}

// The records as saved data again. `mine` gives what belongs to this device only.
export function build(recs: Recs, mine: State, today: string): State {
  const v = { days: {} as any, name: '', photo: undefined as unknown, settings: {} as any, habits: { items: [] as any[] }, backlog: [] as any[], projects: { items: [] as any[] }, blocks: [] as any[], ui: {} as any };
  const of = (kind: string) => Object.keys(recs).filter((k) => k.startsWith(kind + '_') && !gone(recs[k])).map((k) => ({ id: idOf(k), r: recs[k], ord: +val(recs[k], 'ord') || 0 })).sort((a, b) => a.ord - b.ord || (a.id < b.id ? -1 : 1));
  for (const { id, r } of of('d')) {
    const day: Day = { items: [0, 1, 2].map((i): Item => val(r, String(i)) || { t: '', d: false }), bonus: val(r, 'b') || undefined, done: each(r, DONE) };
    if (!isBlank(day)) v.days[id] = day;
  }
  for (const { id, r } of of('p')) v.projects.items.push({ id, name: val(r, 'name'), tasks: [], goal: val(r, 'goal') ?? undefined, log: each(r, LOG) });
  for (const { id, r } of of('t')) {
    const home = val(r, 'home'), x = { id, t: val(r, 't'), list: val(r, 'list') ?? undefined, min: val(r, 'min') ?? undefined, doneOn: val(r, 'doneOn') ?? undefined };
    if (home === BACKLOG) v.backlog.push(x); else v.projects.items.find((p) => p.id === home)?.tasks.push(x);
  }
  // a past day's golden fruits: two devices that finished different Backlog tasks add up
  for (const { id, r } of of('t')) {
    const k = val(r, 'doneOn'), t = val(r, 't'); if (!k || k >= today || val(r, 'home') !== BACKLOG || !t) continue;
    const day: Day = (v.days[k] ||= blankDay());
    if (day.items.some((x) => x.from === id || x.t === t) || day.bonus?.some((x) => x.t === t)) continue;
    (day.bonus ||= []).push({ t, d: true });
  }
  for (const { id, r } of of('h')) {
    const log: Habit['log'] = {};
    for (const k in r) if (/^l\d/.test(k)) { const n = val(r, k); if (n > 0) log[k.slice(1)] = n; }
    v.habits.items.push({ id, name: val(r, 'name'), freq: val(r, 'freq'), target: val(r, 'target'), createdAt: val(r, 'createdAt'), log });
  }
  for (const { id, r } of of('b')) v.blocks.push({ id, day: val(r, 'day'), t: val(r, 't'), d: val(r, 'd'), at: val(r, 'at'), min: val(r, 'min'), part: val(r, 'part'), /* before 2.9 */ from: val(r, 'from') });
  const me = recs.me;
  v.name = val(me, 'name') ?? mine.name; v.photo = val(me, 'photo') ?? mine.photo;
  v.settings = { ...DEFAULT_SETTINGS, ...mine.settings };
  for (const k of TABS) v.settings[k] = val(me, k) ?? mine.settings[k];
  v.ui = { recapSeen: val(me, 'recapSeen') ?? undefined, swiped: val(me, 'swiped'), held: val(me, 'held') };
  const s = readState(v, today)!;
  s.projects.cur = mine.projects.cur; s.projects.focus = mine.projects.focus;
  newDay(s, today);
  if (s.days[today]) { syncDayBacklog(s, today); if (isBlank(s.days[today])) delete s.days[today]; }
  return s;
}

/* ───────── The first sign-in on a device that already has tasks ───────── */
// Nothing is lost: both are put together. When today differs, the phone's three stay and the others go to the Backlog.
export function combine(mine: State, recs: Recs, today: string, phone: boolean, mk: () => string): { s: State; moved: number } {
  const s = build(recs, { ...freshState(), settings: { ...mine.settings, backlog: false, habits: false, garden: false, projects: false, week: false, blocks: false } }, today);
  const same = (a: string, b: string) => tidyText(a).toLowerCase() === tidyText(b).toLowerCase(), dead = (kind: 't' | 'p' | 'h' | 'b', id: string) => gone(recs[docOf(kind, id)]);
  const now: Record<string, string> = {}; // a task that was on both: its id here → its id there
  const tasks = (l: { id: string; t: string; doneOn?: string }[], from: { id: string; t: string; doneOn?: string }[]) => from.forEach((x) => {
    if (dead('t', x.id) || findTask(s, x.id)) return;
    const twin = l.find((y) => same(y.t, x.t));
    if (twin) { now[x.id] = twin.id; twin.doneOn ||= x.doneOn; } else l.push({ ...x });
  });
  tasks(s.backlog, mine.backlog);
  for (const p of mine.projects.items) {
    if (dead('p', p.id)) continue;
    let to = s.projects.items.find((q) => q.id === p.id || same(q.name, p.name));
    if (!to) s.projects.items.push((to = { id: p.id, name: p.name, tasks: [] }));
    tasks(to.tasks, p.tasks as PTask[]);
    to.goal ??= p.goal;
    for (const k in p.log) { const id = now[k] || k; if (!to.log?.[id]) (to.log ||= {})[id] = p.log[k]; }
    if (mine.projects.cur === p.id) s.projects.cur = to.id;
  }
  if (mine.projects.focus && s.projects.items.some((p) => p.id === mine.projects.focus!.pid && p.tasks.some((t) => t.id === mine.projects.focus!.tid))) s.projects.focus = mine.projects.focus;
  for (const h of mine.habits.items) {
    if (dead('h', h.id)) continue;
    const twin = s.habits.items.find((x) => x.id === h.id || same(x.name, h.name));
    if (!twin) { s.habits.items.push({ ...h, log: { ...h.log } }); continue; }
    for (const k in h.log) twin.log[k] = Math.max(twin.log[k] || 0, h.log[k]);
    if (h.createdAt < twin.createdAt) twin.createdAt = h.createdAt;
  }
  const words = (d?: Day) => (d ? d.items.filter((x) => x.t.trim()).length : 0);
  for (const k in mine.days) if (k !== today) {
    const a = mine.days[k], b = s.days[k];
    const done: Record<string, Done> = { ...b?.done }; // what both finished that day, the same one once
    for (const id in a.done) if (!Object.values(done).some((x) => same(x[0], a.done![id][0]) && same(x[1], a.done![id][1]))) done[id] = a.done[id];
    if (!b || doneCount(a) > doneCount(b) || (doneCount(a) === doneCount(b) && words(a) > words(b))) s.days[k] = { ...a, items: a.items.map((x) => ({ ...x })) };
    if (Object.keys(done).length) s.days[k].done = done;
  }
  // today
  const link = (x: Item): Item => { const id = x.from && (now[x.from] || x.from); return { t: x.t, d: x.d, ...(id && findTask(s, id) ? { from: id } : {}) }; };
  const own = (mine.days[today] || blankDay()).items.map(link), theirs = (s.days[today] || blankDay()).items.map(link);
  const keep = phone ? own : theirs, other = phone ? theirs : own;
  let moved = 0;
  for (const x of other) {
    if (!x.t.trim()) continue;
    const twin = keep.find((y) => (x.from && y.from === x.from) || same(x.t, y.t));
    if (twin) { twin.d ||= x.d; if (x.from && !twin.from) twin.from = x.from; if (twin.d && twin.from) findTask(s, twin.from)!.x.doneOn = today; continue; }
    const free = keep.findIndex((y) => !y.t.trim());
    if (free >= 0) keep[free] = x;
    else if (!x.from) { s.backlog.push({ id: mk(), t: x.t, ...(x.d ? { doneOn: today } : {}) }); moved++; }
  }
  // time blocks: today's three may have changed places, so their blocks look for them again
  const find = (b: Block): Block => {
    if (b.from?.[0] !== '#') return { ...b, ...(b.from ? { from: now[b.from] || b.from } : {}) };
    const i = keep.findIndex((x) => same(x.t, b.t)), id = i >= 0 ? keep[i].from || '#' + i : s.backlog.find((x) => same(x.t, b.t))?.id, { from, ...rest } = b;
    return id ? { ...rest, from: id } : rest;
  };
  s.blocks = s.blocks.map(find);
  for (const b of mine.blocks.map(find)) if (!dead('b', b.id) && !s.blocks.some((x) => x.id === b.id || (x.day === b.day && x.at === b.at && same(x.t, b.t)))) s.blocks.push(b);
  if (mine.projects.focus?.pid === BLOCK) s.projects.focus = mine.projects.focus;
  s.days[today] = { items: keep };
  for (const k of TABS) (s.settings as any)[k] = k === 'goals' ? s.settings[k] && mine.settings[k] : s.settings[k] || mine.settings[k]; // goals are on until someone hides them
  if (moved) s.settings.backlog = true; // so they can be found
  s.name ||= mine.name; if (!s.photo && mine.photo) s.photo = mine.photo;
  s.ui = { ...mine.ui, ...s.ui };
  settle(s, today); syncDayBacklog(s, today);
  if (isBlank(s.days[today])) delete s.days[today];
  return { s, moved };
}

// A photo that came in while this device had a version that didn't know photos yet
export const latePhoto = (s: State, recs: Recs): string | undefined => { const p = s.photo === undefined ? val(recs.me, 'photo') : undefined; return isPhoto(p) ? p : undefined; };

// The same for weekly goals: takes in what came while this device didn't know them. True when something changed
export function lateGoals(s: State, recs: Recs): boolean {
  let any = false;
  for (const p of s.projects.items) {
    const r = recs[docOf('p', p.id)]; if (!r || p.goal || p.log) continue;
    const goal = readGoal(val(r, 'goal')), log = readLog(each(r, LOG));
    if (goal) p.goal = goal; if (log) p.log = log; any ||= !!(goal || log);
  }
  return any;
}

// The same for past time blocks, which versions before 2.13 took off the device every night. Without this they would count as deleted
export function lateBlocks(s: State, recs: Recs, today: string): boolean {
  const late = Object.keys(recs).filter((k) => k.startsWith('b_') && !gone(recs[k])).map((k) => ({ id: idOf(k), day: val(recs[k], 'day'), t: val(recs[k], 't'), d: val(recs[k], 'd'), at: val(recs[k], 'at'), min: val(recs[k], 'min'), part: val(recs[k], 'part') }))
    .filter((b) => b.day >= keepFrom(today) && b.day < today && !s.blocks.some((x) => x.id === b.id));
  s.blocks.unshift(...readBlocks(late));
  return late.length > 0;
}

// The same for finished project tasks, which versions before 2.14 didn't keep: brings back every one the records still know
export function lateDone(s: State, recs: Recs, today: string): boolean {
  let any = false;
  const all = build(recs, s, today).days;
  for (const k in all) if (k < today) for (const id in all[k].done) {
    if (s.days[k]?.done?.[id]) continue;
    ((s.days[k] ||= blankDay()).done ||= {})[id] = all[k].done![id]; any = true;
  }
  return any;
}

// Undo of "Delete project" puts back what it was then. What other devices added to it meanwhile comes along, or it would count as deleted
export function lateTasks(s: State, recs: Recs, today: string): boolean {
  let any = false;
  for (const p of s.projects.items) {
    const r = recs[docOf('p', p.id)]; if (!gone(r)) continue;
    const log = each(r, LOG);
    for (const k in log) if (!p.log?.[k]) { (p.log ||= {})[k] = log[k]; any = true; }
    for (const doc in recs) {
      const t = recs[doc], id = idOf(doc), doneOn = val(t, 'doneOn') ?? undefined;
      if (doc[0] !== 't' || gone(t) || val(t, 'home') !== p.id || (doneOn && doneOn < today) || findTask(s, id)) continue;
      p.tasks.push({ id, t: val(t, 't'), list: val(t, 'list') ?? 'today', min: val(t, 'min') ?? 25, ...(doneOn ? { doneOn } : {}) }); any = true;
    }
  }
  return any;
}

/* ───────── What to send ───────── */
export const unsent = (recs: Recs) => { for (const d in recs) for (const f in recs[d]) if (recs[d][f][2]) return true; return false; };
export type Send = { doc: string; f: Record<string, string> };
// Days and blocks go last: they point to tasks, which then are already there
export function outbox(recs: Recs): Send[] {
  const out: Send[] = [];
  for (const doc in recs) {
    const f: Send['f'] = {};
    for (const k in recs[doc]) if (recs[doc][k][2]) f[k] = `${recs[doc][k][0]}|${recs[doc][k][1]}`;
    if (Object.keys(f).length) out.push({ doc, f });
  }
  return out.sort((a, b) => +/^[db]_/.test(a.doc) - +/^[db]_/.test(b.doc));
}
// Everything has to go out again (what's online may be gone)
export function resend(recs: Recs) { for (const d in recs) for (const f in recs[d]) recs[d][f] = [recs[d][f][0], recs[d][f][1], 1]; }
// They arrived: no longer waiting, unless changed again meanwhile
export function sent(recs: Recs, l: Send[]) {
  for (const { doc, f } of l) for (const k in f) { const x = recs[doc]?.[k]; if (x && f[k].startsWith(x[0] + '|')) recs[doc][k] = [x[0], x[1]]; }
}
