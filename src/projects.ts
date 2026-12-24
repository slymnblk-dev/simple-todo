// Projects actions, shared by the Projects tab, its sheets and Focus
import { current, focusTask, nameTaken, nextOpen, progress, elapsed, endsAt, tidyText, type PList, type Project, type PTask } from './projectLogic';
import { getState, getToday, update } from './store';
import { setNav } from './nav';
import { play, tap } from './feedback';
import { setFocusAlert } from './reminders';
import { hideToast, toast } from './ui';

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const P = () => getState().projects;

/* ───────── Projects ───────── */
export const openProject = (id: string) => { update((s) => { s.projects.cur = id; }); setNav({ picker: false, plist: 'today' }); };
// Returns an error to show, or null when saved
export function saveProject(id: string | null, raw: string): string | null {
  const name = tidyText(raw);
  if (!name) return 'Give your project a name.';
  if (nameTaken(P(), name, id || undefined)) return 'You already have a project with this name.';
  if (id) update((s) => { const p = s.projects.items.find((x) => x.id === id); if (p) p.name = name; });
  else { const n = newId(); update((s) => { s.projects.items.push({ id: n, name, tasks: [] }); }); openProject(n); }
  return null;
}
export function deleteProject(id: string) {
  const i = P().items.findIndex((p) => p.id === id); if (i < 0) return;
  const gone = P().items[i], cur = P().cur;
  update((s) => { s.projects.items = s.projects.items.filter((p) => p.id !== id); if (cur === id) s.projects.cur = s.projects.items[0]?.id || null; });
  if (!P().items.length) setNav({ picker: false });
  toast('Project deleted', () => update((s) => { s.projects.items.splice(i, 0, gone); s.projects.cur = cur; }));
}

/* ───────── Tasks ───────── */
export type TaskDraft = { t: string; list: PList; min: number };
export function saveTask(tid: string | null, draft: TaskDraft): string | null {
  const t = tidyText(draft.t), p = current(P());
  if (!t) return 'Write what you want to do.';
  if (!p) return null;
  update(() => {
    const x = tid ? p.tasks.find((k) => k.id === tid) : undefined;
    if (x) Object.assign(x, { ...draft, t });
    else p.tasks.push({ id: newId(), ...draft, t });
  });
  return null;
}
export function deleteTask(tid: string) {
  const p = current(P()); if (!p) return;
  const i = p.tasks.findIndex((t) => t.id === tid); if (i < 0) return;
  const gone = p.tasks[i];
  update(() => { p.tasks = p.tasks.filter((t) => t.id !== tid); });
  toast('Task deleted', () => update(() => { p.tasks.splice(i, 0, gone); }));
}
function cheer(p: Project, t: PTask) {
  const { done, total } = progress(p), all = t.list === 'today' && done === total;
  play(all ? 'badge' : 'habit'); tap(all ? 'win' : 'light');
}
export function toggleTask(tid: string) {
  const p = current(P()), t = p?.tasks.find((x) => x.id === tid); if (!p || !t) return;
  hideToast();
  update(() => { t.doneOn = t.doneOn ? undefined : getToday(); });
  if (t.doneOn) cheer(p, t); else tap('tick');
}

/* ───────── Focus ───────── */
function syncAlert() {
  const f = P().focus, x = focusTask(P()), at = f && x ? endsAt(f, x.t.min, Date.now()) : null;
  setFocusAlert(at && x ? { at, title: x.t.t } : null);
}
export function startFocus(pid: string, tid: string) {
  hideToast();
  update((s) => { s.projects.focus = { pid, tid, start: Date.now(), ms: 0 }; s.ui.swiped = true; });
  syncAlert();
}
export function pauseFocus() {
  update((s) => { const f = s.projects.focus, now = Date.now(); if (f) s.projects.focus = f.start === null ? { ...f, start: now } : { ...f, start: null, ms: elapsed(f, now) }; });
  syncAlert();
}
export function stopFocus() { update((s) => { s.projects.focus = null; }); syncAlert(); }
export function finishFocusTask() {
  const f = P().focus, x = focusTask(P()); if (!f || !x) return;
  update(() => { x.t.doneOn = getToday(); f.ms = elapsed(f, Date.now()); f.start = null; });
  syncAlert(); cheer(x.p, x.t);
}
// After "Done" or "Skip": the next open task in the same list, or leave Focus when there is none
export function nextFocus() {
  const x = focusTask(P()), n = x && nextOpen(x.p, x.t.id, getState().settings.week);
  if (x && n) startFocus(x.p.id, n.id); else stopFocus();
}
