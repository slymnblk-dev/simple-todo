// Time block actions, shared by the Time blocks tab and its window
import { blocksOf } from './blockLogic';
import { findTask, tickBlock } from './moves';
import { tidyText } from './projectLogic';
import { retext } from './goalLogic';
import { getState, getToday, update } from './store';
import { play, tap } from './feedback';
import { hideToast, toast } from './ui';
import { cheerDay, newId, wonToday } from './tasks';

export type BlockDraft = { t: string; day: string; at: number; min: number; from?: string };
// Both return an error to show, or null when saved
export function addBlock(v: BlockDraft): string | null {
  const t = tidyText(v.t); if (!t) return 'Write what it is.';
  update((s) => { s.blocks.push({ id: newId(), d: false, ...v, t }); });
  return null;
}
export function saveBlock(id: string, v: Omit<BlockDraft, 'from'>): string | null {
  const t = tidyText(v.t); if (!t) return 'Write what it is.';
  if (!getState().blocks.some((x) => x.id === id)) return 'This block was deleted meanwhile.';
  update((s) => {
    const b = s.blocks.find((x) => x.id === id)!, from = b.from;
    // reworded here: reworded where the task lives
    const slot = b.from?.[0] === '#' ? s.days[b.day]?.items[+b.from.slice(1)] : undefined, h = findTask(s, b.from);
    if (v.day !== b.day && (slot || v.day < getToday())) delete b.from; // today's three stay with today, and the past has no links
    Object.assign(b, { ...v, t });
    if (slot?.t.trim()) slot.t = t; if (!h) return;
    retext(s, h.x, t); s.days[getToday()]?.items.forEach((x) => { if (x.from === from) x.t = t; });
  });
  return null;
}
export function removeBlock(id: string) {
  const i = getState().blocks.findIndex((b) => b.id === id), b = getState().blocks[i]; if (!b) return;
  update((s) => { s.blocks.splice(i, 1); });
  toast(b.from ? 'Block removed · the task is kept' : 'Block deleted', () => update((s) => {
    if (!s.blocks.some((x) => x.id === id)) s.blocks.splice(i, 0, b);
  }));
}
export function toggleBlock(id: string) {
  const today = getToday(), b = getState().blocks.find((x) => x.id === id); if (!b) return;
  const on = !b.d, won = wonToday();
  hideToast();
  update((s) => tickBlock(s, today, id, on));
  if (on && b.day === today) cheerBlock(); else if (on) { play('habit'); tap('light'); } else tap('tick');
  cheerDay(won);
}
export function cheerBlock() {
  const all = blocksOf(getState(), getToday()).every((x) => x.d);
  play(all ? 'badge' : 'habit'); tap(all ? 'win' : 'light');
}
