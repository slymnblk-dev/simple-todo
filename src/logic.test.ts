import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  freshState, readState, shiftK, monOf, dow, stats, gardenInfo, nextMilestone, hStats, weekScore, weekCell, nextLog, retarget,
  statusText, backlogToday, backlogWaiting, pruneBacklog, syncDayBacklog, monthGrid, daySummary, habitsToday, recap, shouldRecap, monthKeys, fmtLong, fmtShort, weekLabel,
  type Habit, type State,
} from './logic.ts';

const T = '2026-12-17'; // a Thursday
const won = (t = 'x') => ({ items: [0, 1, 2].map(() => ({ t, d: true })) });
const habit = (over: Partial<Habit> = {}): Habit => ({ id: 'h', name: 'Read', freq: { type: 'daily', n: 5, days: [] }, target: 1, createdAt: '2026-11-01', log: {}, ...over });
const withDays = (keys: string[]): State => { const s = freshState(); keys.forEach((k) => (s.days[k] = won())); return s; };

test('dates', () => {
  assert.equal(dow(T), 3);
  assert.equal(monOf(T), '2026-12-14');
  assert.equal(shiftK('2026-12-31', 1), '2027-01-01');
  assert.equal(fmtLong(T), 'Thursday, Dec 17');
  assert.equal(fmtShort('2026-12-07'), 'Dec 7');
  assert.equal(weekLabel('2026-12-07', T), 'Dec 7 – Dec 13');
  assert.equal(weekLabel('2026-12-14', T), 'This week');
});

test('day streak counts back from yesterday until today is won', () => {
  const s = withDays(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-10']);
  let st = stats(s, T);
  assert.deepEqual([st.cur, st.best, st.total, st.week], [3, 3, 4, 3]);
  s.days[T] = won();
  st = stats(s, T);
  assert.deepEqual([st.cur, st.week], [4, 4]);
});

test('garden stage line', () => {
  const g = gardenInfo(withDays(['2026-12-15', '2026-12-16']), T);
  assert.deepEqual(g.next, { left: 'Next: sapling', right: '5 days to go' });
});

test('the next milestone', () => {
  const at = (keys: string[]) => nextMilestone(stats(withDays(keys), T));
  assert.equal(nextMilestone(stats(freshState(), T))?.left, 'Next: first leaf');
  assert.deepEqual(at(['2026-12-15', '2026-12-16']), { left: 'Next: 7-day streak', right: '5 to go', pct: 29 });
  const row = (n: number) => Array.from({ length: n }, (_, i) => shiftK(T, -1 - i));
  assert.deepEqual(at(row(10)), { left: 'Next: 30 days won', right: '20 to go', pct: 33 });
  assert.equal(at(row(30))?.left, 'Next: 100 days won');
  assert.equal(at(row(100)), null);
});

test('status line', () => {
  const d = { items: [{ t: 'a', d: true }, { t: 'b', d: false }, { t: '', d: false }] };
  assert.equal(statusText(d, 0), 'First leaf. Keep going.');
  assert.equal(statusText({ items: [{ t: '', d: false }, { t: '', d: false }, { t: '', d: false }] }, 0), 'Name your three to plant today’s seed.');
  const w = { ...won(), bonus: [{ t: 'x', d: true }, { t: 'y', d: true }, { t: 'z', d: true }] };
  assert.equal(statusText(w, 3), 'Sunlit, with a full harvest.');
  assert.equal(statusText(w, 5), 'Sunlit. 3 golden fruits.');
  assert.equal(statusText(won(), 0), 'Sunlit. Day won.');
});

test('backlog carries over until done, then leaves the next day', () => {
  const s = freshState();
  s.backlog = [{ id: 'a', t: 'Plan trip' }, { id: 'b', t: 'Fix bike', doneOn: '2026-12-16' }, { id: 'c', t: 'Read', doneOn: T }, { id: 'd', t: '  ' }];
  pruneBacklog(s, T);
  assert.deepEqual(s.backlog.map((x) => x.id), ['a', 'c']);
  assert.deepEqual(backlogToday(s, T).map((x) => x.id), ['a', 'c']);
  assert.equal(backlogWaiting(s), 1);
  syncDayBacklog(s, T);
  assert.deepEqual(s.days[T].bonus, [{ t: 'Read', d: true }]);
  s.backlog[1].doneOn = undefined; syncDayBacklog(s, T);
  assert.equal(s.days[T].bonus, undefined);
});

test('month grid and day summary', () => {
  const s = withDays(['2026-12-01', '2026-12-02']);
  s.days['2026-12-03'] = { items: [{ t: 'a', d: true }, { t: 'b', d: false }, { t: 'c', d: false }] };
  const g = monthGrid(s, '2026-12-01', T);
  assert.equal(g.cells.filter((c) => c === null).length, 1); // Dec 1 2026 is a Tuesday
  assert.ok(g.prevOff && g.nextOff);
  assert.equal(daySummary(s, '2026-12-03', T), 'Thu, Dec 3 · 1 of 3');
  assert.equal(daySummary(s, '2026-12-16', T), 'Yesterday · nothing planted');
});

test('habit streak uses a freeze for a missed day', () => {
  const log: Record<string, number> = {};
  for (let k = '2026-11-01'; k < T; k = shiftK(k, 1)) if (k !== '2026-12-10') log[k] = 1;
  const s = hStats(habit({ log }), T);
  assert.ok(s.frozen.has('2026-12-10'));
  assert.equal(s.cur, 45);
});

test('weekly habit streak counts weeks', () => {
  const log: Record<string, number> = {};
  for (const mon of ['2026-11-30', '2026-12-07']) for (let i = 0; i < 3; i++) log[shiftK(mon, i)] = 1;
  const h = habit({ freq: { type: 'weekly', n: 3, days: [] }, createdAt: '2026-11-30', log });
  assert.equal(hStats(h, T).cur, 2);
});

test('week score and head line', () => {
  const water = habit({ name: 'Water', target: 8, createdAt: '2026-12-14', log: { '2026-12-14': 8, '2026-12-15': 4, [T]: 2 } });
  assert.equal(weekScore([water], '2026-12-14', '2026-12-20', T, true).pct, 25); // (1 + .5 + .25) / 7
  assert.deepEqual(habitsToday([water], T), { done: 0, due: 1 });
});

test('week cells and tapping', () => {
  const h = habit({ target: 3, createdAt: '2026-12-14', log: { '2026-12-14': 3, '2026-12-15': 1 } });
  assert.equal(weekCell(h, '2026-12-14', T, true).kind, 'done');
  assert.equal(weekCell(h, '2026-12-15', T, true).kind, 'part');
  assert.equal(weekCell(h, '2026-12-16', T, true).kind, 'miss');
  assert.equal(weekCell(h, T, T, true).kind, 'today');
  assert.equal(weekCell(h, '2026-12-18', T, true).kind, 'fut');
  assert.equal(nextLog(h, T, T), 1);           // count habits step up today
  assert.equal(nextLog(h, '2026-12-16', T), 3); // past days fill in one tap
  assert.equal(nextLog(h, '2026-12-14', T), 0); // full clears
  const days = habit({ freq: { type: 'days', n: 5, days: [0, 2, 4] }, createdAt: '2026-12-14' });
  assert.equal(weekCell(days, '2026-12-15', T, true).kind, 'nd');
});

test('changing the daily count keeps done days done', () => {
  assert.deepEqual(retarget({ a: 8, b: 4, c: 1 }, 8, 4), { a: 4, b: 2, c: 1 });
  assert.deepEqual(retarget({ a: 8, b: 4 }, 8, 1), { a: 1 });
});

test('weekly recap', () => {
  const s = freshState();
  s.habits.items = [habit({ createdAt: '2026-12-01', log: { '2026-12-07': 1, '2026-12-08': 1 } })];
  assert.equal(shouldRecap(s, '2026-12-14', 10), '2026-12-07');
  s.ui.recapSeen = '2026-12-07';
  assert.equal(shouldRecap(s, '2026-12-14', 10), null);
  const r = recap(s, '2026-12-07', '2026-12-14', 10);
  assert.equal(r.kicker, 'Your week · Dec 7 – Dec 13');
  assert.equal(r.sc.pct, 29);
  assert.equal(r.sum, '2 check-ins · 29% done');
});

test('detail month keys', () => {
  const k = monthKeys('2026-12-01');
  assert.equal(k.length, 35);
  assert.equal(k[0], null);
  assert.equal(k[1], '2026-12-01');
});

test('a damaged save still opens', () => {
  assert.equal(readState(null, T), null); assert.equal(readState('x', T), null); assert.equal(readState({}, T), null);
  const s = readState({ days: { '2026-12-10': null, '2026-12-11': { items: [{ t: 'a', d: true }] }, junk: {} }, name: 5, settings: { habits: true, time: null }, habits: { items: [null, { id: 1, name: 'Read' }] }, backlog: 'x' }, T)!;
  assert.deepEqual(Object.keys(s.days), ['2026-12-11']); assert.equal(s.days['2026-12-11'].items.length, 3);
  assert.deepEqual([s.name, s.settings.habits, s.settings.time, s.backlog.length], ['', true, '08:00', 0]);
  assert.deepEqual(s.habits.items, [{ id: '1', name: 'Read', target: 1, log: {}, createdAt: T, freq: { type: 'daily', n: 3, days: [] } }]);
});
test('a good save opens unchanged', () => {
  const s = withDays(['2026-12-15']); s.days['2026-12-15'].bonus = [{ t: 'b', d: true }]; s.name = 'A'; s.habits.items = [habit({ log: { '2026-12-01': 2 }, target: 3, freq: { type: 'days', n: 2, days: [0, 3] } })];
  s.backlog = [{ id: 'x', t: 'later', doneOn: T }]; s.ui = { recapSeen: '2026-12-07', swiped: true }; s.projects = { cur: 'p', focus: null, items: [{ id: 'p', name: 'P', tasks: [] }] };
  assert.deepEqual(readState(JSON.parse(JSON.stringify(s)), T), s);
});

test('hiding the menu: off for everyone until chosen, and only the two known ways', () => {
  const of = (settings: object) => { const x = readState({ days: {}, settings }, T)!.settings; return [x.hideMenu, x.menuHow]; };
  assert.deepEqual(of({}), [false, 'line']);
  assert.deepEqual(of({ hideMenu: true, menuHow: 'scroll' }), [true, 'scroll']);
  assert.deepEqual(of({ hideMenu: true, menuHow: 'other' }), [true, 'line']);
});

test('Time blocks on desktop: opens on the timeline until another view is chosen', () => {
  const of = (settings: object) => readState({ days: {}, settings }, T)!.settings.blockView;
  assert.deepEqual([of({}), of({ blocks: true, menuHow: 'line' }), of({ blockView: 'cards' }), of({ blockView: 'week' }), of({ blockView: 'month' }), of({ blockView: 3 })], ['timeline', 'timeline', 'cards', 'week', 'timeline', 'timeline']);
});
