/* Projects · pure logic (no React, no storage): lists, progress, the letters that fill in, and the focus timer. */

import { readGoal, readLog, type Goal, type Log } from './goalLogic.ts';

export type PList = 'today' | 'week' | 'later';
export type PTask = { id: string; t: string; list: PList; min: number; doneOn?: string };
export type Project = { id: string; name: string; tasks: PTask[]; goal?: Goal; log?: Log }; // goal and log: see goalLogic.ts
// start = when the clock last started (null while paused); ms = time already worked before that
// A time block in Focus has pid "#" and brings its own minutes
export type Focus = { pid: string; tid: string; start: number | null; ms: number; min?: number };
export type Projects = { items: Project[]; cur: string | null; focus: Focus | null };

export const TASK_MAX = 80; // letters in a task, wherever it lives
export const MINUTES = [15, 25, 45, 60];
export const freshProjects = (): Projects => ({ items: [], cur: null, focus: null });
export const tidyText = (v: string) => v.replace(/\s+/g, ' ').trim();

/* ───────── Lists ───────── */
// With "This week" switched off, its tasks show under Later (and come back when it's switched on)
export const shownList = (t: PTask, week: boolean): PList => (t.list === 'week' && !week ? 'later' : t.list);
export const tasksIn = (p: Project, list: PList, week: boolean) => p.tasks.filter((t) => shownList(t, week) === list);
export function progress(p: Project) { const l = p.tasks.filter((t) => t.list === 'today'); return { done: l.filter((t) => t.doneOn).length, total: l.length }; }
export const current = (s: Projects) => s.items.find((p) => p.id === s.cur) || s.items[0];
export const nameTaken = (s: Projects, name: string, exceptId?: string) => s.items.some((p) => p.id !== exceptId && p.name.toLowerCase() === tidyText(name).toLowerCase());
export function headLine(p: Project, list: PList, week: boolean) {
  if (list === 'today') { const { done, total } = progress(p); return !total ? 'Nothing for today' : done === total ? `${done} of ${total} · done for today` : `${done} of ${total} today`; }
  const open = tasksIn(p, list, week).filter((t) => !t.doneOn).length;
  return list === 'week' ? `${open} this week` : `${open} for later`;
}
// A new day: finished tasks leave, the rest stay where they are
export function pruneProjects(s: Projects, todayKey: string) {
  s.items.forEach((p) => { p.tasks = p.tasks.filter((t) => !t.doneOn || t.doneOn >= todayKey); });
  if (s.focus && s.focus.pid !== '#' && !focusTask(s)) s.focus = null;
}

/* ───────── Letters ───────── */
// What people see as one letter: accents, joined emoji and flags stay in one piece
export function letters(text: string): string[] {
  const out: string[] = [];
  let flag = false;
  for (const ch of Array.from(text)) {
    const c = ch.codePointAt(0)!, prev = out.length - 1;
    const mark = (c >= 0x300 && c <= 0x36f) || c === 0x200d || (c >= 0xfe00 && c <= 0xfe0f) || (c >= 0x1f3fb && c <= 0x1f3ff);
    const ri = c >= 0x1f1e6 && c <= 0x1f1ff;
    if (prev >= 0 && (mark || out[prev].endsWith('\u200d') || (ri && flag))) { out[prev] += ch; flag = false; }
    else { out.push(ch); flag = ri; }
  }
  return out;
}
export const countLetters = (text: string) => letters(text).filter((x) => x.trim()).length;
// Whole letters only: at least one once something is done, never all before everything is
export function filledLetters(share: number, total: number) {
  if (total <= 0 || share <= 0) return 0;
  if (share >= 1) return total;
  return Math.max(0, Math.min(total - 1, Math.max(1, Math.round(share * total))));
}
export function cutAfter(text: string, n: number): [string, string] {
  let left = n, head = '';
  for (const x of letters(text)) { if (left <= 0) break; head += x; if (x.trim()) left--; }
  return [head, text.slice(head.length)];
}

/* ───────── Focus timer (always worked out from saved times, so it survives a locked phone or a restart) ───────── */
export const elapsed = (f: Focus, now: number) => f.ms + (f.start === null ? 0 : Math.max(0, now - f.start));
export const focusShare = (f: Focus, min: number, now: number) => Math.min(1, elapsed(f, now) / (min * 60e3));
export const minutesLeft = (f: Focus, min: number, now: number) => Math.max(0, Math.ceil((min * 60e3 - elapsed(f, now)) / 60e3));
export const endsAt = (f: Focus, min: number, now: number) => { if (f.start === null) return null; const end = f.start + min * 60e3 - f.ms; return end > now ? end : null; };
export function focusTask(s: Projects) {
  const f = s.focus, p = f && s.items.find((x) => x.id === f.pid), t = p && p.tasks.find((x) => x.id === f.tid);
  return p && t ? { p, t } : null;
}
// The next open task in the same list, going back to the top at the end
export function nextOpen(p: Project, tid: string, week: boolean): PTask | null {
  const cur = p.tasks.find((t) => t.id === tid); if (!cur) return null;
  const l = tasksIn(p, shownList(cur, week), week), i = l.indexOf(cur);
  return [...l.slice(i + 1), ...l.slice(0, i)].find((t) => !t.doneOn) || null;
}

/* ───────── Loading a save ───────── */
const some = <T,>(k: string, v: T | undefined) => (v === undefined ? {} : { [k]: v });
export function readProjects(v: any): Projects {
  const items: Project[] = (Array.isArray(v?.items) ? v.items : []).filter((p: any) => p && p.id && typeof p.name === 'string').map((p: any) => ({
    id: String(p.id), name: p.name,
    tasks: (Array.isArray(p.tasks) ? p.tasks : []).filter((t: any) => t && t.id && typeof t.t === 'string').map((t: any): PTask => ({
      id: String(t.id), t: t.t, list: ['today', 'week', 'later'].includes(t.list) ? t.list : 'today', min: MINUTES.includes(t.min) ? t.min : 25, ...(t.doneOn ? { doneOn: t.doneOn } : {}),
    })),
    ...some('goal', readGoal(p.goal)), ...some('log', readLog(p.log)),
  }));
  const f = v?.focus;
  return { items, cur: v?.cur || null, focus: f && f.pid && f.tid && typeof f.ms === 'number' && (f.start === null || typeof f.start === 'number') ? { pid: f.pid, tid: f.tid, start: f.start, ms: f.ms, ...(f.min > 0 ? { min: +f.min } : {}) } : null };
}

/* ───────── A long name on two lines ───────── */
// Width of the wider line when the name is broken at its best place. ws: each word's width, w: the whole name's
export function twoLines(ws: number[], w: number): number {
  const all = ws.reduce((a, b) => a + b, 0), gap = ws.length > 1 ? Math.max(0, (w - all) / (ws.length - 1)) : 0;
  let best = w, first = 0;
  for (let i = 1; i < ws.length; i++) { first += ws[i - 1] + (i > 1 ? gap : 0); best = Math.min(best, Math.max(first, w - first - gap)); }
  return best;
}
