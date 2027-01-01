// Projects actions, shared by the Projects tab, its sheets and Focus
import { current, nameTaken, nextOpen, progress, elapsed, endsAt, tidyText, type PList, type Project, type PTask } from './projectLogic';
import { getState, getToday, update } from './store';
import { setNav } from './nav';
import { play, tap } from './feedback';
import { setFocusAlert } from './reminders';
import { hideToast, toast } from './ui';
import { keepLinks, tickBlock } from './moves';
import { tickTask, type Goal } from './goalLogic';
import { withFresh } from './goals';
import { BLOCK, focusOf } from './blockLogic';
import { cheerBlock } from './blocks';
import { cheerDay, newId, wonToday } from './tasks';

const P = () => getState().projects;

/* ───────── Projects ───────── */
export const openProject = (id: string) => { update((s) => { s.projects.cur = id; }); setNav({ picker: false, plist: 'today' }); };
// Returns an error to show, or null when saved
export function saveProject(id: string | null, raw: string, goal?: Goal): string | null {
  const name = tidyText(raw);
  if (!name) return 'Give your project a name.';
  if (nameTaken(P(), name, id || undefined)) return 'You already have a project with this name.';
  if (id) update((s) => { const p = s.projects.items.find((x) => x.id === id); if (p) { p.name = name; if (goal && (goal.on || p.goal)) p.goal = goal; } });
  else { const n = newId(); update((s) => { s.projects.items.push({ id: n, name, tasks: [] }); }); openProject(n); }
  return null;
}
export function deleteProject(id: string) {
  const i = P().items.findIndex((p) => p.id === id); if (i < 0) return;
  const gone = P().items[i], cur = P().cur, back = keepLinks(getState(), getToday());
  update((s) => { s.projects.items = s.projects.items.filter((p) => p.id !== id); if (cur === id) s.projects.cur = s.projects.items[0]?.id || null; });
  if (!P().items.length) setNav({ picker: false });
  toast('Project deleted', () => update((s) => { if (!s.projects.items.some((p) => p.id === id)) s.projects.items.splice(i, 0, gone); s.projects.cur = cur; back(s); }));
}

/* ───────── Tasks ───────── */
export type TaskDraft = { t: string; list: PList; min: number };
export function addTask(draft: TaskDraft): string | null {
  const t = tidyText(draft.t), p = current(P());
  if (!t) return 'Write what you want to do.';
  if (!p) return null;
  update(() => { p.tasks.push({ id: newId(), ...draft, t }); });
  return null;
}
function cheer(p: Project, t: PTask) {
  const { done, total } = progress(p), all = t.list === 'today' && done === total;
  play(all ? 'badge' : 'habit'); tap(all ? 'win' : 'light');
}
export function toggleTask(tid: string) {
  const p = current(P()), t = p?.tasks.find((x) => x.id === tid); if (!p || !t) return;
  const won = wonToday();
  hideToast();
  withFresh(p, tid, () => update((s) => tickTask(s, t, t.doneOn ? undefined : getToday())));
  if (t.doneOn) cheer(p, t); else tap('tick');
  cheerDay(won);
}

/* ───────── Focus ───────── */
function syncAlert() {
  const x = focusOf(getState()), at = x && endsAt(x.f, x.min, Date.now());
  setFocusAlert(at && x ? { at, title: x.t } : null);
}
export function startFocus(pid: string, tid: string) {
  hideToast();
  update((s) => { s.projects.focus = { pid, tid, start: Date.now(), ms: 0 }; s.ui.swiped = true; });
  syncAlert();
}
// A time block: for the minutes it has left
export function focusBlock(id: string, min: number) {
  hideToast();
  update((s) => { s.projects.focus = { pid: BLOCK, tid: id, start: Date.now(), ms: 0, min }; s.ui.swiped = true; });
  syncAlert();
}
export function pauseFocus() {
  update((s) => { const f = s.projects.focus, now = Date.now(); if (f) s.projects.focus = f.start === null ? { ...f, start: now } : { ...f, start: null, ms: elapsed(f, now) }; });
  syncAlert();
}
let wonInFocus = false; // "Day won." waits until Focus is over
export function stopFocus() { update((s) => { s.projects.focus = null; }); syncAlert(); if (wonInFocus) { wonInFocus = false; cheerDay(); } }
export function finishFocusTask() {
  const x = focusOf(getState()); if (!x) return;
  const won = wonToday();
  const go = () => update((s) => {
    x.f.ms = elapsed(x.f, Date.now()); x.f.start = null;
    if (x.task) tickTask(s, x.task, getToday()); else tickBlock(s, getToday(), x.id, true);
  });
  if (x.p) withFresh(x.p, x.id, go); else go();
  if (!won && wonToday()) wonInFocus = true;
  syncAlert(); if (x.p && x.task) cheer(x.p, x.task); else cheerBlock();
}
// After "Done" or "Skip": the next open task in the same list, or leave Focus when there is none (or it was a time block)
export function nextFocus() {
  const x = focusOf(getState()), n = x?.p && nextOpen(x.p, x.id, getState().settings.week);
  if (x?.p && n) startFocus(x.p.id, n.id); else stopFocus();
}
