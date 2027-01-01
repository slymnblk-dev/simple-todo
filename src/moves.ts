/* One home per task (the Backlog or a project); Today's three only borrow it. Pure logic.
   A borrowed priority keeps the task's id in `from`: ticking either one ticks both. */
import { backlogWaiting, BMAX, blankDay, pruneBacklog, syncDayBacklog, type BacklogItem, type Item, type State } from './logic.ts';
import { pruneProjects, type PList, type Project, type PTask } from './projectLogic.ts';
import { BLOCK, pruneBlocks, type Block } from './blockLogic.ts';
import { carry, retext, tickTask } from './goalLogic.ts';

export const NONE = '-', BACKLOG = 'backlog'; // a home: one of these two, or a project's id
export type Draft = { t: string; home: string; list: PList; min: number; on: boolean };

export function findTask(s: State, id?: string | null): { home: string; name: string; p?: Project; x: BacklogItem | PTask } | null {
  if (!id) return null;
  const b = s.backlog.find((x) => x.id === id); if (b) return { home: BACKLOG, name: 'Backlog', x: b };
  for (const p of s.projects.items) { const x = p.tasks.find((k) => k.id === id); if (x) return { home: p.id, name: p.name, p, x }; }
  return null;
}
// Which of today's three it is (0–2), or -1
export const slotOf = (s: State, today: string, id?: string | null) => (id ? (s.days[today]?.items.findIndex((x) => x.from === id) ?? -1) : -1);
export const freeSlot = (s: State, today: string) => (s.days[today] || blankDay()).items.findIndex((x) => !x.t.trim());
export const backlogFull = (s: State) => backlogWaiting(s) >= BMAX;

// After every change: borrowed priorities follow their task. A task that is gone leaves Today too, unless it was already done.
export function settle(s: State, today: string) {
  s.days[today]?.items.forEach((x, i, l) => {
    if (!x.from) return;
    const h = findTask(s, x.from);
    if (h) x.d = !!h.x.doneOn;
    else l[i] = x.d ? { t: x.t, d: true } : { t: '', d: false };
  });
  settleBlocks(s, today);
  keepDone(s, today);
}
// A day keeps its finished project tasks (not the ones it borrowed: those are in its three), because the tasks themselves leave the next day.
// Today follows every change; a past day is history and only gains. An entry whose task is gone stays: the task left with its day
// (and then the date went back, flying west), or its project was deleted. Deleting the task itself takes it out (drop).
function keepDone(s: State, today: string) {
  for (const k in s.days) {
    const d = s.days[k]; if (k < today || !d.done) continue;
    for (const id in d.done) if (findTask(s, id)) delete d.done[id];
    if (!Object.keys(d.done).length) delete d.done;
  }
  for (const p of s.projects.items) for (const x of p.tasks) {
    const k = x.doneOn; if (!k || !x.t.trim() || (k < today && s.days[k]?.done?.[x.id]) || s.days[k]?.items.some((i) => i.from === x.id)) continue;
    ((s.days[k] ||= blankDay()).done ||= {})[x.id] = [x.t, p.name, p.id];
  }
}
// A new day (or a save from an earlier one): what was finished goes into the history, the rest moves along
export function newDay(s: State, today: string) {
  keepDone(s, today);
  pruneBacklog(s, today); pruneProjects(s.projects, today); unlinkPast(s, today); pruneBlocks(s, today); settle(s, today);
}
// Time blocks follow their task the same way
const slotNo = (from?: string) => (from?.[0] === '#' ? +from.slice(1) : -1);
function settleBlocks(s: State, today: string) {
  s.blocks = s.blocks.filter((b) => {
    if (!b.from) return true;
    const i = slotNo(b.from), x = i >= 0 && b.day === today ? s.days[today]?.items[i] : undefined;
    if (x?.from) b.from = x.from; // that priority got a home meanwhile
    else if (i >= 0) { if (x?.t.trim()) { b.t = x.t; b.d = x.d; } return true; } // empty: maybe just being typed (see leaveSlot)
    const h = findTask(s, b.from);
    if (h) { if (h.x.t.trim()) b.t = h.x.t; b.d = !!h.x.doneOn; return true; }
    delete b.from; return b.d || b.day < today;
  });
  if (s.projects.focus?.pid === BLOCK && !s.blocks.some((b) => b.id === s.projects.focus!.tid)) s.projects.focus = null;
}
// One of today's three was emptied: an open block for it goes too, and a finished Backlog task counts there again
export function leaveSlot(s: State, today: string, i: number) {
  s.blocks = s.blocks.filter((b) => { if (b.from !== '#' + i) return true; delete b.from; return b.d; });
  syncDayBacklog(s, today);
}
export function tickBlock(s: State, today: string, id: string, on: boolean) {
  const b = s.blocks.find((x) => x.id === id); if (!b) return;
  b.d = on;
  const i = slotNo(b.from), h = findTask(s, b.from);
  if (i >= 0 && s.days[today]?.items[i]?.t.trim()) tickSlot(s, today, i, on);
  else if (h) { tickTask(s, h.x, on ? today : undefined); if (h.home === BACKLOG) syncDayBacklog(s, today); }
  settle(s, today);
}
// Past days are history: they keep the words and the tick, not the link
export function unlinkPast(s: State, today: string) {
  for (const k in s.days) if (k < today) s.days[k].items.forEach((x) => { delete x.from; });
  s.days[today]?.items.forEach((x, i, l) => { if (x.from && !x.t.trim()) l[i] = { t: '', d: false }; });
}
export function tickSlot(s: State, today: string, i: number, on: boolean) {
  const x = s.days[today]?.items[i]; if (!x) return;
  x.d = on;
  const h = findTask(s, x.from); if (h) tickTask(s, h.x, on ? today : undefined);
  if (h?.home === BACKLOG) syncDayBacklog(s, today);
}

const drop = (s: State, today: string, id: string) => {
  for (const k in s.days) if (k >= today) delete s.days[k].done?.[id];
  s.backlog = s.backlog.filter((x) => x.id !== id);
  s.projects.items.forEach((p) => { p.tasks = p.tasks.filter((x) => x.id !== id); });
};
// Saves the task window. id: the task (a new id when it had no home). slot: the priority it was opened from, or -1. False = no room.
export function place(s: State, today: string, id: string, slot: number, v: Draft): boolean {
  const was = findTask(s, id), day = (s.days[today] ||= blankDay());
  const at = slotOf(s, today, id) >= 0 ? slotOf(s, today, id) : slot, doneOn = was ? was.x.doneOn : day.items[at]?.d ? today : undefined;
  const to = !v.on ? -1 : at >= 0 ? at : freeSlot(s, today), target = s.projects.items.find((p) => p.id === v.home);
  if ((v.on && to < 0) || (v.home === NONE && !v.on) || (v.home === BACKLOG && was?.home !== BACKLOG && !doneOn && backlogFull(s)) || (v.home !== NONE && v.home !== BACKLOG && !target)) return false;
  const done = doneOn ? { doneOn } : {};
  if (was && was.home === v.home) { retext(s, was.x, v.t); if (was.p) Object.assign(was.x, { list: v.list, min: v.min }); }
  else {
    drop(s, today, id);
    if (s.projects.focus?.tid === id) s.projects.focus = null;
    if (v.home === BACKLOG) s.backlog.push({ id, t: v.t, ...done });
    else if (target) { const x: PTask = { id, t: v.t, list: v.list, min: v.min, ...done }; target.tasks.push(x); carry(s, x); }
  }
  s.blocks.forEach((b) => {
    if (was ? b.from !== id : at < 0 || b.from !== '#' + at) return;
    b.from = v.home === NONE ? '#' + to : id; b.t = v.t;
  });
  if (at >= 0 && at !== to) day.items[at] = { t: '', d: false };
  if (to >= 0) day.items[to] = { t: v.t, d: !!doneOn, ...(v.home === NONE ? {} : { from: id }) };
  syncDayBacklog(s, today);
  return true;
}
// Deletes a task and hands back how to undo it. slot: opened from Today, so it goes from there too, done or not.
export function remove(s: State, today: string, id: string | null, slot: number): (st: State) => void {
  const h = findTask(s, id), list = h ? (h.p ? h.p.tasks : s.backlog) : [], i = h ? (list as { id: string }[]).indexOf(h.x) : -1, back = keepLinks(s, today, slot);
  if (id) drop(s, today, id);
  if (slot >= 0 && s.days[today]) { s.days[today].items[slot] = { t: '', d: false }; leaveSlot(s, today, slot); }
  settle(s, today); syncDayBacklog(s, today);
  return (st) => {
    if (h && findTask(st, h.x.id)) {} // another device already brought it back
    else if (h?.p) st.projects.items.find((p) => p.id === h.home)?.tasks.splice(i, 0, h.x as PTask);
    else if (h) st.backlog.splice(i, 0, h.x);
    back(st); syncDayBacklog(st, today);
  };
}
// Remembers today's borrowed tasks (and one more place) and the time blocks, to put them back with Undo where nothing else was written since
export function keepLinks(s: State, today: string, slot = -1) {
  const was = (s.days[today]?.items || []).map((x, i): Item | null => (x.from || i === slot ? { ...x } : null));
  const blocks = s.blocks.filter((b) => b.from).map((b): Block => ({ ...b }));
  return (st: State) => { was.forEach((x, i) => {
    const now = st.days[today]?.items[i];
    if (x && now && !now.from && (!now.t.trim() || now.t === x.t) && (!x.from || findTask(st, x.from))) st.days[today].items[i] = { ...x };
  });
  for (const b of blocks) {
    const i = slotNo(b.from), now = st.blocks.find((x) => x.id === b.id);
    if (now?.from || (i >= 0 ? st.days[today]?.items[i]?.t !== b.t || !!st.days[today].items[i].from : !findTask(st, b.from))) continue;
    if (now) now.from = b.from; else st.blocks.push({ ...b });
  } };
}
