/* Time blocks · pure logic (no React, no storage). A block is one thing you do on a day, at a time.
   `from` links it to a task: a task's id, or "#0" to "#2" for one of today's three that lives nowhere else. */
import { shiftK, type State } from './logic.ts';
import { tagged } from './goalLogic.ts';
import { focusTask, type Focus, type Project, type PTask } from './projectLogic.ts';

export type Block = { id: string; day: string; t: string; d: boolean; at: number; min: number; from?: string }; // at: minutes after midnight

export const LENGTHS = [15, 30, 45, 60, 90, 120];
const DAY = 1440;
export const endOf = (b: Block) => Math.min(DAY, b.at + b.min);
export const minutesNow = (ms: number) => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; };

export const fmtTime = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const fmtMin = (n: number) => { const h = Math.floor(n / 60), m = n % 60; return !h ? `${m} min` : `${h} h${m ? ` ${m} min` : ''}`; };

/* ───────── What the screens show ───────── */
export const blocksOf = (s: State, day: string) => s.blocks.filter((b) => b.day === day);
// as they show on screen: without a weekly goal's "+10"
export const clean = (s: State, l: Block[]) => l.map((b) => { const t = tagged(s, b.from, b.t).text; return t === b.t ? b : { ...b, t }; });
export type NowView = { kind: 'empty' | 'done' | 'timed' | 'free'; cur?: Block; until?: number; next?: Block; later: Block[]; missed: Block[] };
export function nowView(l: Block[], now: number): NowView {
  const open = l.filter((b) => !b.d).sort((a, b) => a.at - b.at);
  if (!open.length) return { kind: l.length ? 'done' : 'empty', later: [], missed: [] };
  const cur = open.filter((b) => b.at <= now && now < endOf(b)).pop(); // when two overlap, the later one takes over
  const later = open.filter((b) => b.at > now), next = later[0];
  // the next one may start before this one is over. missed: its time came and went, or something else is on now
  return { kind: cur ? 'timed' : 'free', cur, next, later, missed: open.filter((b) => b.at <= now && b !== cur), ...(cur ? { until: Math.min(endOf(cur), next?.at ?? DAY) } : {}) };
}
export const minLeft = (until: number, now: number) => Math.max(1, Math.ceil(until - now));
export const blockShare = (b: Block, until: number, now: number) => Math.max(0, Math.min(1, (now - b.at) / Math.max(1, until - b.at)));
export function doneLine(l: Block[]) {
  const min = l.reduce((n, b) => n + endOf(b) - b.at, 0), h = Math.floor(min / 60), m = min % 60;
  return `${l.length} ${l.length === 1 ? 'task' : 'tasks'}` + (!h ? `, ${m} minutes` : `, ${h} ${h === 1 ? 'hour' : 'hours'}${m ? ` ${m} min` : ''}`);
}

/* ───────── Adding ───────── */
export const overlap = (l: Block[], at: number, min: number, except?: string) => l.find((b) => b.id !== except && !b.d && at < endOf(b) && b.at < Math.min(DAY, at + min));
// The first free quarter of an hour from now
export function freeAt(l: Block[], now: number, min = 30) {
  let at = Math.min(DAY - 15, Math.round(now / 15) * 15);
  for (let x = overlap(l, at, min); x; x = overlap(l, at, min)) { const to = Math.ceil(endOf(x) / 15) * 15; if (to >= DAY) return DAY - 15; at = to; }
  return at;
}
export type Choice = { from: string; t: string; note: string };
// Open tasks you already have and that aren't in a block that day yet: today's three, the projects' Today lists, the Backlog.
// For a coming day also what the projects have for later; today's three stay with today.
export function choices(s: State, day: string, today = day): Choice[] {
  const out: Choice[] = [], has = new Set(blocksOf(s, day).map((b) => b.from));
  const add = (from: string, t: string, note: string) => { if (t.trim() && !has.has(from)) { has.add(from); out.push({ from, t: tagged(s, from, t).text, note }); } };
  if (day === today) s.days[day]?.items.forEach((x, i) => { if (!x.d) add(x.from || '#' + i, x.t, ['First', 'Second', 'Third'][i]); });
  for (const list of day === today ? ['today'] : ['today', 'week', 'later']) if (s.settings.projects) s.projects.items.forEach((p) => p.tasks.forEach((t) => { if (t.list === list && !t.doneOn) add(t.id, t.t, p.name); }));
  if (s.settings.backlog) s.backlog.forEach((x) => { if (!x.doneOn) add(x.id, x.t, 'Backlog'); });
  return out;
}

/* ───────── The week (desktop) ───────── */
// The hours it shows: 8 to 20, and more when something is earlier or later
export const weekHours = (l: Block[]): [number, number] => [Math.min(8, ...l.map((b) => Math.floor(b.at / 60))), Math.max(20, ...l.map((b) => Math.ceil(endOf(b) / 60)))];
// Blocks of one day that share a time stand next to each other. least: the shortest time a block takes up on the screen
export function lanes(l: Block[], least = 15): { b: Block; col: number; cols: number }[] {
  const out: { b: Block; col: number; cols: number }[] = [];
  let group: typeof out = [], ends: number[] = [];
  const close = () => { group.forEach((x) => { x.cols = ends.length; }); group = []; ends = []; };
  for (const b of [...l].sort((a, c) => a.at - c.at || c.min - a.min)) {
    if (ends.length && ends.every((e) => e <= b.at)) close();
    let col = ends.findIndex((e) => e <= b.at); if (col < 0) col = ends.length;
    ends[col] = Math.max(endOf(b), b.at + least);
    const x = { b, col, cols: 1 }; group.push(x); out.push(x);
  }
  close();
  return out;
}

/* ───────── Focus: a project's task, or a block (pid "#") ───────── */
export const BLOCK = '#';
export type InFocus = { f: Focus; label: string; id: string; t: string; min: number; done: boolean; p?: Project; task?: PTask; b?: Block };
export function focusOf(s: State): InFocus | null {
  const f = s.projects.focus; if (!f) return null;
  if (f.pid === BLOCK) { const b = s.settings.blocks && s.blocks.find((x) => x.id === f.tid); return b ? { f, label: 'Time blocks', id: b.id, t: clean(s, [b])[0].t, min: f.min || 25, done: b.d, b } : null; }
  const x = s.settings.projects ? focusTask(s.projects) : null;
  return x && { f, label: x.p.name, id: x.t.id, t: tagged(s, x.t.id, x.t.t).text, min: x.t.min, done: !!x.t.doneOn, p: x.p, task: x.t };
}

/* ───────── Loading a save, and a new day ───────── */
const KEY = /^\d{4}-\d{2}-\d{2}$/;
export function readBlocks(v: any): Block[] {
  return (Array.isArray(v) ? v : []).filter((b: any) => b?.id && typeof b.t === 'string' && b.t.trim() && KEY.test(b.day)).map((b: any): Block => {
    // before 2.9 a block could have just a part of the day: that becomes a time
    const at = Number.isInteger(b.at) && b.at >= 0 && b.at < DAY ? b.at : b.part === 'evening' ? 1080 : b.part === 'afternoon' ? 780 : 540;
    return { id: String(b.id), day: b.day, t: b.t, d: !!b.d, at, min: b.min >= 5 && b.min <= DAY ? Math.round(b.min) : 30, ...(typeof b.from === 'string' && b.from ? { from: b.from } : {}) };
  });
}
// Five weeks of past blocks stay, for the week view. They are history: they keep the words and the tick, not the link to the task
// (only the one in Focus keeps its task, and even that no longer belongs to one of the three: those are new)
export const keepFrom = (today: string) => shiftK(today, -35);
export function pruneBlocks(s: State, today: string) {
  const f = s.projects.focus, on = f?.pid === BLOCK ? f.tid : null, from = keepFrom(today);
  s.blocks = s.blocks.filter((b) => b.day >= from || b.id === on);
  for (const b of s.blocks) if (b.day < today && (b.id !== on || b.from?.[0] === '#')) delete b.from;
  if (on && !s.blocks.some((b) => b.id === on)) s.projects.focus = null;
}
