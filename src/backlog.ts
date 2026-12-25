// Backlog actions, shared by Today and Profile › Backlog
import { backlogWaiting, BMAX, bonusDone, syncDayBacklog } from './logic';
import { getState, getToday, update } from './store';
import { play, tap, type Sound } from './feedback';
import { hideToast, toast } from './ui';

export const BACKLOG_MAX = BMAX; // 5
export const canAddBacklog = () => backlogWaiting(getState()) < BACKLOG_MAX;

// returns the new item's id, or null when the list is full or the text is empty
export function addBacklog(text: string): string | null {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t || !canAddBacklog()) return null;
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  update((s) => { s.backlog.push({ id, t }); });
  return id;
}
export function setBacklogText(id: string, t: string) {
  update((s) => { const x = s.backlog.find((b) => b.id === id); if (x) x.t = t; });
}
// on blur: tidy spaces; an emptied task leaves the list
export function tidyBacklog(id: string) {
  update((s) => {
    const x = s.backlog.find((b) => b.id === id); if (!x) return;
    x.t = x.t.replace(/\s+/g, ' ').trim();
    if (!x.t) s.backlog = s.backlog.filter((b) => b.id !== id);
    syncDayBacklog(s, getToday());
  });
}
// leaving the page mid-edit: tidy them all
export function tidyAllBacklog() { getState().backlog.slice().forEach((b) => { if (b.t !== b.t.replace(/\s+/g, ' ').trim() || !b.t) tidyBacklog(b.id); }); }
export function removeBacklog(id: string) {
  update((s) => { s.backlog = s.backlog.filter((b) => b.id !== id); syncDayBacklog(s, getToday()); });
}
// tick on Today (only after the three are done): each one grows a golden fruit
export function toggleBacklog(id: string) {
  const today = getToday(), x = getState().backlog.find((b) => b.id === id);
  if (!x || !x.t.trim()) return;
  const was = x.doneOn;
  update((s) => { const it = s.backlog.find((b) => b.id === id)!; it.doneOn = it.doneOn ? undefined : today; syncDayBacklog(s, today); });
  if (was) { tap('tick'); hideToast(); return; }
  const s = getState(), got = bonusDone(s.days[today]), total = s.backlog.filter((b) => !b.doneOn || b.doneOn === today).length;
  const full = got >= total;
  play(`bonus${Math.min(got, 3)}` as Sound); tap(full ? 'win' : 'light');
  toast(full ? `Full harvest · ${got} golden ${got === 1 ? 'fruit' : 'fruits'}` : 'Golden fruit grown',
    () => update((st) => { const it = st.backlog.find((b) => b.id === id); if (it) it.doneOn = undefined; syncDayBacklog(st, today); }));
}
