/* Time blocks · pure logic (no React, no storage). A block is one thing you do today, at a time or just in a part of
   the day. `from` links it to a task: a task's id, or "#0" to "#2" for one of today's three that lives nowhere else. */
import type { State } from './logic.ts';
import { focusTask, type Focus, type Project, type PTask } from './projectLogic.ts';

export type Part = 'morning' | 'afternoon' | 'evening';
export type Block = { id: string; day: string; t: string; d: boolean; at: number | null; min: number; part: Part; from?: string }; // at: minutes after midnight
export type BlockView = 'now' | 'parts';

export const PARTS: [Part, string][] = [['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening']];
export const LENGTHS = [15, 30, 45, 60, 90, 120];
const ENDS: Record<Part, number> = { morning: 720, afternoon: 1020, evening: 1440 }, DAY = 1440;
export const partName = (p: Part) => PARTS.find(([k]) => k === p)![1];
export const partAt = (m: number): Part => (m < ENDS.morning ? 'morning' : m < ENDS.afternoon ? 'afternoon' : 'evening');
export const partOf = (b: Block): Part => (b.at === null ? b.part : partAt(b.at));
export const endOf = (b: Block) => Math.min(DAY, (b.at ?? 0) + b.min);
export const minutesNow = (ms: number) => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; };

export const fmtTime = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const fmtMin = (n: number) => { const h = Math.floor(n / 60), m = n % 60; return !h ? `${m} min` : `${h} h${m ? ` ${m} min` : ''}`; };

/* ───────── What the screens show ───────── */
export const blocksOf = (s: State, day: string) => s.blocks.filter((b) => b.day === day);
export function inPart(l: Block[], p: Part) {
  const has = l.filter((b) => partOf(b) === p);
  return [...has.filter((b) => b.at !== null).sort((a, b) => a.at! - b.at!), ...has.filter((b) => b.at === null)];
}
// The next one to do in Parts of the day: from this part on, else what is still open from before
export function upNext(l: Block[], now: number): Block | undefined {
  const i = PARTS.findIndex(([p]) => p === partAt(now)), order = [...PARTS.slice(i), ...PARTS.slice(0, i)];
  return order.flatMap(([p]) => inPart(l, p)).find((b) => !b.d);
}
export type Rest = { b: Block; label: string | null; was?: string }; // was: its time came and went, or something else is on now.
// label null: can be done any time from now, so it shows a circle
export type NowView = { kind: 'empty' | 'done' | 'timed' | 'part' | 'free'; cur?: Block; until?: number; next?: Block; rest: Rest[] };
export function nowView(l: Block[], now: number): NowView {
  if (!l.length) return { kind: 'empty', rest: [] };
  const open = l.filter((b) => !b.d); if (!open.length) return { kind: 'done', rest: [] };
  const timed = open.filter((b) => b.at !== null).sort((a, b) => a.at! - b.at!);
  const cur = timed.filter((b) => b.at! <= now && now < endOf(b)).pop(); // when two overlap, the later one takes over
  const here = open.filter((b) => b.at === null && b.part === partAt(now)), show = cur || here[0];
  const key = (b: Block) => b.at ?? ENDS[b.part] - 0.5;
  const later = open.filter((b) => (b.at !== null ? b.at > now : ENDS[b.part] > ENDS[partAt(now)])).sort((a, b) => key(a) - key(b));
  const any = open.filter((b) => b !== show && !later.includes(b)).sort((a, b) => (a.at ?? DAY) - (b.at ?? DAY));
  const next = timed.find((b) => b.at! > now);
  return {
    kind: cur ? 'timed' : show ? 'part' : 'free', cur: show, next,
    ...(cur ? { until: Math.min(endOf(cur), next?.at ?? DAY) } : {}), // the next one may start before this one is over
    rest: [...later.map((b) => ({ b, label: b.at === null ? partName(b.part) : fmtTime(b.at) })), ...any.map((b) => ({ b, label: null, ...(b.at === null ? {} : { was: fmtTime(b.at) }) }))],
  };
}
export const minLeft = (until: number, now: number) => Math.max(1, Math.ceil(until - now));
export const blockShare = (b: Block, until: number, now: number) => Math.max(0, Math.min(1, (now - b.at!) / Math.max(1, until - b.at!)));
export function doneLine(l: Block[]) {
  const min = l.reduce((n, b) => n + (b.at === null ? 0 : endOf(b) - b.at), 0), h = Math.floor(min / 60), m = min % 60;
  return `${l.length} ${l.length === 1 ? 'task' : 'tasks'}` + (!min ? '' : !h ? `, ${m} minutes` : `, ${h} ${h === 1 ? 'hour' : 'hours'}${m ? ` ${m} min` : ''}`);
}

/* ───────── Adding ───────── */
export const overlap = (l: Block[], at: number, min: number, except?: string) => l.find((b) => b.id !== except && !b.d && b.at !== null && at < endOf(b) && b.at < Math.min(DAY, at + min));
// The first free quarter of an hour from now
export function freeAt(l: Block[], now: number, min = 30) {
  let at = Math.min(DAY - 15, Math.round(now / 15) * 15);
  for (let x = overlap(l, at, min); x; x = overlap(l, at, min)) { const to = Math.ceil(endOf(x) / 15) * 15; if (to >= DAY) return DAY - 15; at = to; }
  return at;
}
export type Choice = { from: string; t: string; note: string };
// Open tasks you already have and that aren't in a block yet: today's three, the projects' Today lists, the Backlog
export function choices(s: State, day: string): Choice[] {
  const out: Choice[] = [], has = new Set(blocksOf(s, day).map((b) => b.from));
  const add = (from: string, t: string, note: string) => { if (t.trim() && !has.has(from)) { has.add(from); out.push({ from, t, note }); } };
  s.days[day]?.items.forEach((x, i) => { if (!x.d) add(x.from || '#' + i, x.t, ['First', 'Second', 'Third'][i]); });
  if (s.settings.projects) s.projects.items.forEach((p) => p.tasks.forEach((t) => { if (t.list === 'today' && !t.doneOn) add(t.id, t.t, p.name); }));
  if (s.settings.backlog) s.backlog.forEach((x) => { if (!x.doneOn) add(x.id, x.t, 'Backlog'); });
  return out;
}

/* ───────── Focus: a project's task, or a block (pid "#") ───────── */
export const BLOCK = '#';
export type InFocus = { f: Focus; label: string; id: string; t: string; min: number; done: boolean; p?: Project; task?: PTask; b?: Block };
export function focusOf(s: State): InFocus | null {
  const f = s.projects.focus; if (!f) return null;
  if (f.pid === BLOCK) { const b = s.settings.blocks && s.blocks.find((x) => x.id === f.tid); return b ? { f, label: 'Time blocks', id: b.id, t: b.t, min: f.min || 25, done: b.d, b } : null; }
  const x = s.settings.projects ? focusTask(s.projects) : null;
  return x && { f, label: x.p.name, id: x.t.id, t: x.t.t, min: x.t.min, done: !!x.t.doneOn, p: x.p, task: x.t };
}

/* ───────── Loading a save, and a new day ───────── */
const KEY = /^\d{4}-\d{2}-\d{2}$/;
export function readBlocks(v: any): Block[] {
  return (Array.isArray(v) ? v : []).filter((b: any) => b?.id && typeof b.t === 'string' && b.t.trim() && KEY.test(b.day)).map((b: any): Block => {
    const at = Number.isInteger(b.at) && b.at >= 0 && b.at < DAY ? b.at : null;
    return { id: String(b.id), day: b.day, t: b.t, d: !!b.d, at, min: b.min >= 5 && b.min <= DAY ? Math.round(b.min) : 30, part: ENDS[b.part as Part] ? b.part : partAt(at ?? 0), ...(typeof b.from === 'string' && b.from ? { from: b.from } : {}) };
  });
}
// Every day starts empty; the tasks themselves stay where they live
// (the one in Focus stays until Focus is over, but no longer belongs to one of the three: those are new)
export function pruneBlocks(s: State, today: string) {
  const f = s.projects.focus, on = f?.pid === BLOCK ? f.tid : null;
  s.blocks = s.blocks.filter((b) => b.day >= today || b.id === on);
  for (const b of s.blocks) if (b.day < today && b.from?.[0] === '#') delete b.from;
  if (on && !s.blocks.some((b) => b.id === on)) s.projects.focus = null;
}
