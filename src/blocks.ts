// Time block actions, shared by the Time blocks tab and its window
import { blocksOf, type Block, type Part } from './blockLogic';
import { findTask, tickBlock } from './moves';
import { tidyText } from './projectLogic';
import { getState, getToday, update } from './store';
import { play, tap } from './feedback';
import { hideToast, toast } from './ui';
import { cheerDay, newId } from './tasks';

export type BlockDraft = { t: string; at: number | null; min: number; part: Part; from?: string };
// Both return an error to show, or null when saved
export function addBlock(v: BlockDraft): string | null {
  const t = tidyText(v.t); if (!t) return 'Write what it is.';
  update((s) => { s.blocks.push({ id: newId(), day: getToday(), d: false, ...v, t }); });
  return null;
}
export function saveBlock(id: string, v: Omit<BlockDraft, 'from'>): string | null {
  const t = tidyText(v.t); if (!t) return 'Write what it is.';
  update((s) => {
    const b = s.blocks.find((x) => x.id === id); if (!b) return;
    Object.assign(b, { ...v, t });
    // reworded here: reworded where the task lives
    const slot = b.from?.[0] === '#' ? s.days[b.day]?.items[+b.from.slice(1)] : undefined, h = findTask(s, b.from);
    if (slot?.t.trim()) slot.t = t; if (!h) return;
    h.x.t = t; s.days[b.day]?.items.forEach((x) => { if (x.from === b.from) x.t = t; });
  });
  return null;
}
export function removeBlock(id: string) {
  const i = getState().blocks.findIndex((b) => b.id === id), b = getState().blocks[i]; if (!b) return;
  update((s) => { s.blocks.splice(i, 1); });
  toast(b.from ? 'Block removed · the task is kept' : 'Block deleted', () => update((s) => {
    if (s.blocks.some((x) => x.id === id)) return;
    if (!s.blocks.some((x) => x.id === id)) s.blocks.splice(i, 0, b);
  }));
}
export function toggleBlock(id: string) {
  const today = getToday(), b = getState().blocks.find((x) => x.id === id); if (!b) return;
  const on = !b.d;
  hideToast();
  update((s) => tickBlock(s, today, id, on));
  if (on) cheerBlock(); else tap('tick');
  cheerDay();
}
export function cheerBlock() {
  const all = blocksOf(getState(), getToday()).every((x) => x.d);
  play(all ? 'badge' : 'habit'); tap(all ? 'win' : 'light');
}
export type { Block };
