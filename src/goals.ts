// Weekly goal actions: adding outreach on the grid, and the "+10 · Undo" under the name
import { addOutreach, forget, tickTask, weekCounts } from './goalLogic';
import { monOf } from './logic';
import { current, type Project } from './projectLogic';
import { getState, getToday, update } from './store';
import { getNav, setNav } from './nav';
import { hideToast } from './ui';
import { tap } from './feedback';
import { newId } from './tasks';

// What was added since the page opened: those dots are gold. last: what Undo takes back
export type Fresh = { pid: string; mon: string; before: number[]; last: { id: string; n: number; sum: number } | null };
const HERE = newId(); // one entry a day for each time the app runs, however often you tap

// Runs a change and remembers what it added to this project, while its page is open
export function withFresh(p: Project, id: string, change: () => void) {
  const nav = getNav(), open = nav.tab === 'projects' && !nav.picker && current(getState().projects)?.id === p.id;
  const before = weekCounts(p, getToday()), was = p.log?.[id]?.[1] || 0;
  change();
  if (!open) return;
  const now = p.log?.[id]?.[1] || 0, f = nav.fresh, mon = monOf(getToday()), kept = f && f.pid === p.id && f.mon === mon ? f : null;
  if (now > was) setNav({ fresh: { pid: p.id, mon, before: kept ? kept.before : before, last: { id, n: now - was, sum: now } } });
  else if (kept) setNav({ fresh: { ...kept, last: null } });
}
export function addDots(n: number) {
  const p = current(getState().projects), today = getToday(), id = `${HERE}-${today}`; if (!p) return;
  hideToast(); tap('light');
  withFresh(p, id, () => update(() => addOutreach(p, id, today, n)));
}
export function undoDots() {
  const f = getNav().fresh, l = f?.last; if (!f || !l) return;
  tap('tick');
  update((s) => {
    const p = s.projects.items.find((x) => x.id === f.pid), e = p?.log?.[l.id]; if (!p || !e) return;
    const t = p.tasks.find((x) => x.id === l.id);
    if (t?.doneOn) tickTask(s, t, undefined); else if (e[1] > l.n) addOutreach(p, l.id, e[0], -l.n); else forget(p, l.id);
  });
  setNav({ fresh: { ...f, last: null } });
}
