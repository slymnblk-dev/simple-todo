import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countLetters, cutAfter, elapsed, endsAt, filledLetters, freshProjects, headLine, letters, minutesLeft, nameTaken, nextOpen, progress, pruneProjects, readProjects, tasksIn, twoLines, type Project } from './projectLogic.ts';

const proj = (): Project => ({ id: 'p', name: 'Website', tasks: [
  { id: 'a', t: 'A', list: 'today', min: 25, doneOn: '2026-12-24' }, { id: 'b', t: 'B', list: 'today', min: 25 },
  { id: 'c', t: 'C', list: 'week', min: 25 }, { id: 'd', t: 'D', list: 'later', min: 25 }, { id: 'e', t: 'E', list: 'today', min: 25 }] });

test('letters fill whole, never all before everything is done', () => {
  assert.equal(filledLetters(0, 7), 0);
  assert.equal(filledLetters(0.01, 7), 1);
  assert.equal(filledLetters(0.5, 7), 4);
  assert.equal(filledLetters(0.99, 7), 6);
  assert.equal(filledLetters(1, 7), 7);
  assert.equal(filledLetters(0.5, 1), 0); // one letter waits until everything is done
});
test('accents, emoji and flags are one letter; spaces do not count', () => {
  assert.equal(countLetters('Müşteri işi'), 10);
  assert.equal(letters('e\u0301a').length, 2);
  assert.equal(letters('👩‍💻🇨🇭🇩🇪👍🏽').length, 4);
  assert.deepEqual(cutAfter('Move house', 5), ['Move h', 'ouse']);
  assert.deepEqual(cutAfter('Website', 0), ['', 'Website']);
  assert.deepEqual(cutAfter('Website', 7), ['Website', '']);
});
test('This week off: its tasks show under Later, and come back when on', () => {
  const p = proj();
  assert.deepEqual(tasksIn(p, 'later', false).map((t) => t.id), ['c', 'd']);
  assert.deepEqual(tasksIn(p, 'week', true).map((t) => t.id), ['c']);
  assert.deepEqual(tasksIn(p, 'later', true).map((t) => t.id), ['d']);
});
test('progress and head line', () => {
  const p = proj();
  assert.deepEqual(progress(p), { done: 1, total: 3 });
  assert.equal(headLine(p, 'today', false), '1 of 3 today');
  assert.equal(headLine(p, 'later', false), '2 for later');
  assert.equal(headLine(p, 'week', true), '1 this week');
  p.tasks.forEach((t) => { t.doneOn = '2026-12-24'; });
  assert.equal(headLine(p, 'today', false), '3 of 3 · done for today');
  p.tasks = [];
  assert.equal(headLine(p, 'today', false), 'Nothing for today');
});
test('a new day: done tasks leave, open ones stay', () => {
  const s = { ...freshProjects(), items: [proj()], focus: { pid: 'p', tid: 'a', start: 0, ms: 0 } };
  pruneProjects(s, '2026-12-24');
  assert.equal(s.items[0].tasks.length, 5);
  pruneProjects(s, '2026-12-25');
  assert.deepEqual(s.items[0].tasks.map((t) => t.id), ['b', 'c', 'd', 'e']);
  assert.equal(s.focus, null);
});
test('focus time comes from saved times', () => {
  const f = { pid: 'p', tid: 'b', start: 1000, ms: 5 * 60e3 };
  assert.equal(elapsed(f, 1000 + 60e3), 6 * 60e3);
  assert.equal(minutesLeft(f, 25, 1000 + 60e3), 19);
  assert.equal(endsAt(f, 25, 1000), 1000 + 20 * 60e3);
  assert.equal(endsAt(f, 25, 1000 + 30 * 60e3), null);
  assert.equal(endsAt({ ...f, start: null }, 25, 1000), null);
  assert.equal(minutesLeft({ ...f, start: null }, 25, 9e9), 20);
});
test('next open task stays in the list and wraps around', () => {
  const p = proj();
  assert.equal(nextOpen(p, 'b', false)?.id, 'e');
  assert.equal(nextOpen(p, 'e', false)?.id, 'b');
  assert.equal(nextOpen(p, 'c', true), null);
  assert.equal(nextOpen(p, 'c', false)?.id, 'd');
});
test('names must be unique; damaged saves load safely', () => {
  const s = { ...freshProjects(), items: [proj()] };
  assert.equal(nameTaken(s, ' website '), true);
  assert.equal(nameTaken(s, 'website', 'p'), false);
  assert.deepEqual(readProjects(undefined), freshProjects());
  const r = readProjects({ items: [null, { id: 'x', name: 'X', tasks: [{ id: 1, t: 'ok', list: 'nope', min: 7 }, { t: 3 }] }], focus: { pid: 'x' } });
  assert.deepEqual(r.items, [{ id: 'x', name: 'X', tasks: [{ id: '1', t: 'ok', list: 'today', min: 25 }] }]);
  assert.equal(r.focus, null);
});

test('a long name breaks where both lines are shortest', () => {
  assert.equal(twoLines([90, 40, 60, 30], 250), 140); // gaps of 10: "90 40" and "60 30"
  assert.equal(twoLines([200], 200), 200);
  assert.equal(twoLines([10, 200], 220), 200);
});
