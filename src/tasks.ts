// Task actions shared by Today, Backlog and Projects: the task window, deleting, and the "Day won." screen
import { isWon } from './logic';
import { focusOf } from './blockLogic';
import { BACKLOG, findTask, NONE, place, remove, slotOf, type Draft } from './moves';
import { tidyText } from './projectLogic';
import { getState, getToday, update } from './store';
import { setNav } from './nav';
import { toast } from './ui';

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// Returns an error to show, or null when saved
export function saveMove(id: string | null, slot: number, v: Draft): string | null {
  const t = tidyText(v.t), today = getToday(), before = findTask(getState(), id)?.home || NONE, had = slot >= 0 || slotOf(getState(), today, id) >= 0;
  if (!t) return 'Write what you want to do.';
  let saved = false;
  update((s) => { saved = place(s, today, id || newId(), slot, { ...v, t }); });
  if (!saved) return 'There’s no room there anymore.';
  if (v.home !== before) toast(v.home === NONE ? 'Just for today' : `Moved to ${v.home === BACKLOG ? 'Backlog' : getState().projects.items.find((p) => p.id === v.home)?.name}`);
  else if (v.on !== had) toast(v.on ? 'One of today’s three' : 'Taken off today’s three');
  return null;
}
export function removeTask(id: string | null, slot = -1) {
  let undo = (_: ReturnType<typeof getState>) => {};
  update((s) => { undo = remove(s, getToday(), id, slot); });
  toast('Task deleted', () => update((s) => undo(s)));
}

// "Day won." a second after the third tick, wherever it was made. was: already won before this tick, then it stays quiet
let winT: ReturnType<typeof setTimeout> | undefined;
export const wonToday = () => isWon(getState().days[getToday()]);
export function cheerDay(was = false) {
  if (was) return;
  clearTimeout(winT);
  if (wonToday()) winT = setTimeout(() => { if (wonToday() && !focusOf(getState())) setNav({ win: true }); }, 1000);
}
