import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshState, shiftK, type Habit, type State } from './logic.ts';
import { bestOf, countOf, finished, habitShare, search, weekdays, weeksWon } from './progressLogic.ts';

const T = '2026-12-25'; // a Friday
const win = { items: ['a', 'b', 'c'].map((t) => ({ t, d: true })) }, lost = { items: [{ t: 'a', d: true }, { t: 'b', d: false }, { t: '', d: false }] };
const withDays = (won: string[], not: string[] = []): State => { const s = freshState(); won.forEach((k) => { s.days[k] = win; }); not.forEach((k) => { s.days[k] = lost; }); return s; };
const H = (o: Partial<Habit>): Habit => ({ id: 'h', name: 'Read', freq: { type: 'daily', n: 3, days: [] }, target: 1, createdAt: '2026-12-14', log: {}, ...o });

test('Days won each week: twelve weeks, this one last', () => {
  const w = weeksWon(withDays(['2026-12-21', '2026-12-25', '2026-12-20', '2026-10-05', '2026-10-04'], ['2026-12-22']), T);
  assert.equal(w.length, 12); assert.equal(w[11].mon, '2026-12-21'); assert.equal(w[0].mon, '2026-10-05');
  assert.deepEqual(w.map((x) => x.n), [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2]);
  assert.equal(bestOf(w.map((x) => x.n)), 11); assert.equal(bestOf([0, null]), -1); assert.equal(weeksWon(freshState(), T)[11].n, 0);
});
test('Your weekdays: from the first day on, today only once it is won', () => {
  const s = withDays(['2026-12-17', '2026-12-18', '2026-12-21'], ['2026-12-22', T]);
  const d = weekdays(s, T); // Thu 17 to Fri 25
  assert.deepEqual(d.map((x) => x.pct), [100, 0, 0, 50, 100, 0, 0]); assert.deepEqual(d.map((x) => x.of), [1, 1, 1, 2, 1, 1, 1]);
  s.days[T] = win; assert.equal(weekdays(s, T)[4].of, 2);
  assert.deepEqual(weekdays(withDays([], [T]), T).map((x) => x.pct), [null, null, null, null, null, null, null]);
  assert.equal(weekdays(withDays(['2025-01-01']), T)[0].of, 12, 'never further back than twelve weeks');
});
test('Habits: done when planned', () => {
  const log = (...k: string[]) => Object.fromEntries(k.map((x) => [x, 1]));
  assert.equal(habitShare(H({ createdAt: '2026-12-21', log: log('2026-12-21', '2026-12-22', '2026-12-23') }), T), 75, 'today is still open');
  assert.equal(habitShare(H({ createdAt: '2026-12-21', log: log('2026-12-21', '2026-12-22', '2026-12-23', T) }), T), 80);
  assert.equal(habitShare(H({ freq: { type: 'days', n: 3, days: [0, 2] }, log: log('2026-12-14', '2026-12-16', '2026-12-21', '2026-12-22') }), T), 75, 'other days do not count');
  assert.equal(habitShare(H({ target: 4, createdAt: '2026-12-24', log: { '2026-12-24': 1 } }), T), 25, 'a part counts as a part');
  assert.equal(habitShare(H({ createdAt: T }), T), null);
  const w = (o: Partial<Habit>) => habitShare(H({ freq: { type: 'weekly', n: 3, days: [] }, ...o }), T);
  assert.equal(w({ log: log('2026-12-14', '2026-12-15', '2026-12-16', '2026-12-21', '2026-12-22') }), 100);
  assert.equal(w({ log: log('2026-12-14') }), 20); // 1 of 3, then 0 of 2 by Thursday
  assert.equal(w({ createdAt: '2026-12-20', log: log('2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24') }), 100, 'started on a Sunday');
  assert.equal(w({ createdAt: '2025-01-01' }), 0);
});
test('Finished: by day, newest first, a borrowed task once, and search', () => {
  const s = freshState(), y = shiftK(T, -1); s.projects.items = [{ id: 'p', name: 'Site 2', tasks: [], goal: { on: true, n: 25 }, log: { a: [y, 10] } }];
  s.days[y] = { items: [{ t: 'Walk', d: true }, { t: 'Open', d: false }, { t: 'Email people +10', d: true }], bonus: [{ t: 'Passport', d: true }], done: { a: ['Email people +10', 'Site', 'p'], b: ['Logo', 'Site', 'p'], c: ['Flyer', 'Old shop', 'gone'] } };
  s.days[T] = lost; s.days['2026-12-01'] = { items: [{ t: 'x', d: false }, { t: '', d: false }, { t: '', d: false }] };
  const l = finished(s); assert.deepEqual(l.map((d) => d.key), [T, y]); assert.equal(countOf(l), 6);
  assert.deepEqual(l[1].items.map((x) => `${x.t} · ${x.tag}`), ['Walk · First', 'Email people · Third', 'Logo · Site 2', 'Flyer · Old shop', 'Passport · Backlog']);
  assert.deepEqual(search(l, ' site ').map((d) => d.items.length), [1]); assert.equal(countOf(search(l, 'PASS')), 1); assert.equal(search(l, ''), l); assert.deepEqual(search(l, 'zzz'), []);
  s.days[y].items[1] = { t: 'Pushups +20', d: true }; s.days[y].bonus![0].t = 'Save +10'; s.days[y].done!.b[0] = 'Logo +10';
  assert.deepEqual(finished(s)[1].items.map((x) => x.t), ['Walk', 'Pushups +20', 'Email people', 'Logo +10', 'Flyer', 'Save +10'], 'only what gave dots loses its number');
  s.settings.goals = false; assert.equal(finished(s)[1].items[2].t, 'Email people +10');
  assert.deepEqual(finished(freshState()), []);
});
