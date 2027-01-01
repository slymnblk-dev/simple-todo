/* Progress · pure logic (no React, no storage): the numbers behind the charts, and the list of everything finished. */
import { dow, firstUsedKey, hDue, hLvl, isWeekly, isWon, monOf, daysBetween, shiftK, weekDone, type Habit, type State } from './logic.ts';
import { parseTask } from './goalLogic.ts';

export const SPAN = 12; // weeks the charts look back, this one included
const start = (today: string) => shiftK(monOf(today), -7 * (SPAN - 1));

// Days won in each week, this week last
export const weeksWon = (s: State, today: string) => Array.from({ length: SPAN }, (_, w) => {
  const mon = shiftK(start(today), 7 * w);
  return { mon, n: [0, 1, 2, 3, 4, 5, 6].filter((d) => isWon(s.days[shiftK(mon, d)])).length };
});

// How often each weekday was won, Monday first. Today counts once it's won. pct null: that weekday hasn't come yet
export function weekdays(s: State, today: string) {
  const out = [0, 1, 2, 3, 4, 5, 6].map(() => ({ won: 0, of: 0, pct: null as number | null })), first = firstUsedKey(s);
  if (first) for (let k = first > start(today) ? first : start(today); k <= today; k = shiftK(k, 1)) {
    const w = isWon(s.days[k]), d = out[dow(k)]; if (k === today && !w) continue;
    d.of++; if (w) d.won++; d.pct = Math.round((100 * d.won) / d.of);
  }
  return out;
}
// The highest one, or -1 when there is nothing yet
export const bestOf = (l: (number | null)[]) => { const m = Math.max(...l.map((x) => x || 0)); return m > 0 ? l.indexOf(m) : -1; };

// Done when planned, in %. Today counts once it's done; a habit started midweek owes only its part of that week. null: nothing was planned yet
export function habitShare(h: Habit, today: string): number | null {
  let got = 0, due = 0;
  for (let mon = start(today); mon <= today; mon = shiftK(mon, 7)) {
    const from = mon > h.createdAt ? mon : h.createdAt, end = shiftK(mon, 6), to = end < today ? end : today;
    if (from > to) continue;
    if (isWeekly(h)) {
      const n = Math.min(h.freq.n, 7), d = Math.min(n, weekDone(h, mon)), open = to === today && hLvl(h, today) < 1 ? 1 : 0;
      got += d; due += Math.max(d, Math.round((n * (daysBetween(from, to) + 1 - open)) / 7)); continue;
    }
    for (let k = from; k <= to; k = shiftK(k, 1)) { const l = hLvl(h, k); if (!hDue(h, k) || (k === today && l < 1)) continue; got += l; due++; }
  }
  return due ? Math.round((100 * got) / due) : null;
}

/* ───────── Everything finished ───────── */
export type Did = { t: string; tag: string };
export type DidDay = { key: string; items: Did[] };
const NTH = ['First', 'Second', 'Third'];
const plain = (t: string) => t.replace(/\s+/g, ' ').trim().toLowerCase();
// By day, newest first: the day's three, then projects, then the Backlog
export function finished(s: State): DidDay[] {
  const goals = s.settings.goals && s.projects.items.some((p) => p.goal?.on), words = (t: string) => (goals ? parseTask(t).text : t).trim(); // "+10" is for the dots
  const out: DidDay[] = [];
  for (const key of Object.keys(s.days).sort().reverse()) {
    const d = s.days[key], three = d.items.map((x, i) => ({ ...x, tag: NTH[i] })).filter((x) => x.d && x.t.trim()), own = new Set(three.map((x) => plain(x.t)));
    const items = [
      ...three.map((x) => ({ t: words(x.t), tag: x.tag })),
      // a borrowed task is in both lists once its day is over: it counts as one
      ...Object.values(d.done || {}).filter((x) => !own.has(plain(x[0]))).map((x) => ({ t: words(x[0]), tag: s.projects.items.find((p) => p.id === x[2])?.name || x[1] })),
      ...(d.bonus || []).filter((x) => x.d && x.t.trim()).map((x) => ({ t: words(x.t), tag: 'Backlog' })),
    ];
    if (items.length) out.push({ key, items });
  }
  return out;
}
export const countOf = (l: DidDay[]) => l.reduce((n, d) => n + d.items.length, 0);
export function search(l: DidDay[], q: string): DidDay[] {
  const want = plain(q); if (!want) return l;
  return l.map((d) => ({ ...d, items: d.items.filter((x) => plain(x.t).includes(want) || plain(x.tag).includes(want)) })).filter((d) => d.items.length);
}
