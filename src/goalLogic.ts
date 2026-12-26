/* Weekly goal · pure logic (no React, no storage). A project can count real outreach: one dot each.
   A task that ends in "+10" adds ten when it is ticked. The "+10" stays in the saved words; screens show it apart.
   Every addition is kept under its own id with its day, so nothing counts twice, also with two devices. */
import { monOf, shiftK, type State } from './logic.ts';
import type { Project } from './projectLogic.ts';

export const GOALS = [25, 50, 75, 100];
export type Goal = { on: boolean; n: number };
export type Log = Record<string, [day: string, n: number]>; // by task id, or an id for what was added on the grid

// "+10" counts only at the very end, after a space, from 1 to 100
export function parseTask(t: string): { text: string; pts: number } {
  const m = t.trim().match(/^(.*\S)\s+\+([1-9]\d{0,2})$/);
  return m && +m[2] <= 100 ? { text: m[1], pts: +m[2] } : { text: t, pts: 0 };
}
export const goalOn = (s: State, p?: Project | null) => !!p && s.settings.goals && !!p.goal?.on;
const homeOf = (s: State, id?: string | null) => (id ? s.projects.items.find((p) => p.tasks.some((t) => t.id === id)) : undefined);
// What a screen shows for a task's words. Without a goal "+10" is just text
export const tagged = (s: State, id: string | null | undefined, t: string) => (goalOn(s, homeOf(s, id)) ? parseTask(t) : { text: t, pts: 0 });

/* ───────── Counting ───────── */
type Task = { id: string; t: string; doneOn?: string };
export function forget(p: Project, id: string) { if (!p.log?.[id]) return; delete p.log[id]; if (!Object.keys(p.log).length) delete p.log; }
const write = (p: Project, id: string, day: string, n: number) => { if (n > 0) (p.log ||= {})[id] = [day, n]; else forget(p, id); };
// Every tick of a project's task goes through here. Unticking takes away what it added, from the day it did
export function tickTask(s: State, x: Task, doneOn: string | undefined) {
  x.doneOn = doneOn;
  const p = homeOf(s, x.id), n = doneOn && goalOn(s, p) ? parseTask(x.t).pts : 0;
  if (!doneOn || n) s.projects.items.forEach((q) => forget(q, x.id));
  if (n) write(p!, x.id, doneOn!, n);
}
// Other words for a task. If it is already ticked and its number changed, so do the dots
export function retext(s: State, x: Task, t: string) {
  const was = parseTask(x.t).pts, p = homeOf(s, x.id); x.t = t;
  const n = parseTask(t).pts;
  if (x.doneOn && n !== was && goalOn(s, p)) write(p!, x.id, p!.log?.[x.id]?.[0] || x.doneOn, n);
}
// A ticked task that moved to a project with a goal takes its dots along
export function carry(s: State, x: Task) {
  const p = homeOf(s, x.id), n = x.doneOn && goalOn(s, p) ? parseTask(x.t).pts : 0; if (!n) return;
  const day = s.projects.items.find((q) => q.log?.[x.id])?.log![x.id][0] || x.doneOn!;
  s.projects.items.forEach((q) => forget(q, x.id));
  write(p!, x.id, day, n);
}
// Added on the grid. `id` belongs to this device, so two devices never write over each other. Below zero: taken back
export const addOutreach = (p: Project, id: string, day: string, n: number) => write(p, id, day, (p.log?.[id]?.[1] || 0) + n);

/* ───────── The grid ───────── */
export const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);
// This week's outreach per day, Monday to Sunday
export function weekCounts(p: Project, today: string): number[] {
  const mon = monOf(today), at: Record<string, number> = {}, out = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 7; i++) at[shiftK(mon, i)] = i;
  for (const id in p.log) { const [day, n] = p.log[id]; if (day in at) out[at[day]] += n; }
  return out;
}
// Dots in each of the five rows: a day fills its own row, then the earliest gaps in earlier rows, then later rows
export function layout(counts: number[], goal: number): number[] {
  const per = goal / 5, rows = [0, 0, 0, 0, 0];
  counts.forEach((c, d) => { for (const i of [...(d < 5 ? [d] : []), ...[0, 1, 2, 3, 4].filter((x) => x !== d)]) { const n = Math.min(c, per - rows[i]); rows[i] += n; c -= n; } });
  return rows;
}
export type Dot = 'past' | 'today' | 'new' | 'next' | 'empty';
// day: 0 is Monday. before: the week as it was before what was added since the page opened
export function dots(counts: number[], goal: number, day: number, before?: number[] | null): Dot[][] {
  const per = goal / 5, rows = layout(counts, goal), was = before ? layout(before, goal) : null, full = sum(rows) >= goal;
  const next = [day, 0, 1, 2, 3, 4].find((r) => rows[r] < per);
  return rows.map((n, r) => Array.from({ length: per }, (_, k): Dot => (k < n ? (was && k >= was[r] ? 'new' : r === day || full ? 'today' : 'past') : r === next && k === n ? 'next' : 'empty')));
}

/* ───────── Loading a save ───────── */
export const readGoal = (v: any): Goal | undefined => (v && typeof v === 'object' ? { on: v.on === true, n: GOALS.includes(v.n) ? v.n : 100 } : undefined);
export function readLog(v: any): Log | undefined {
  const out: Log = {}; let any = false;
  if (v && typeof v === 'object') for (const id of Object.keys(v)) { const e = v[id]; if (Array.isArray(e) && /^\d{4}-\d{2}-\d{2}$/.test(e[0]) && Number.isInteger(e[1]) && e[1] > 0) { out[id] = [e[0], e[1]]; any = true; } }
  return any ? out : undefined;
}
