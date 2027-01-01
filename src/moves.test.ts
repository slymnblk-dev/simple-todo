import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backlogToday, bonusDone, doneCount, freshState, readState, type State } from './logic.ts';
import { BACKLOG, findTask, freeSlot, keepLinks, newDay, NONE, place, remove, settle, slotOf, tickSlot, unlinkPast, type Draft } from './moves.ts';

const T = '2026-12-25';
const D = (o: Partial<Draft>): Draft => ({ t: 'Call', home: BACKLOG, list: 'today', min: 25, on: false, ...o });
const seed = (): State => {
  const s = freshState();
  s.backlog = [{ id: 'b', t: 'Call' }, { id: 'c', t: 'Photos' }];
  s.projects.items = [{ id: 'p', name: 'Langobear', tasks: [{ id: 't', t: 'Intro', list: 'later', min: 45 }] }, { id: 'q', name: 'Website', tasks: [] }];
  s.days[T] = { items: [{ t: 'Walk', d: false }, { t: '', d: false }, { t: '', d: false }] };
  return s;
};

test('Today borrows: the task keeps its home and takes the first free spot', () => {
  const s = seed();
  assert.ok(place(s, T, 'b', -1, D({ on: true })));
  assert.deepEqual(s.days[T].items[1], { t: 'Call', d: false, from: 'b' });
  assert.equal(s.backlog.length, 2);
  assert.equal(slotOf(s, T, 'b'), 1);
  assert.equal(findTask(s, 'b')!.name, 'Backlog');
});
test('one tick counts in both places, from either side', () => {
  const s = seed();
  place(s, T, 't', -1, D({ t: 'Intro', home: 'p', on: true }));
  tickSlot(s, T, 1, true);
  assert.equal(s.projects.items[0].tasks[0].doneOn, T);
  s.projects.items[0].tasks[0].doneOn = undefined; settle(s, T);
  assert.equal(s.days[T].items[1].d, false);
});
test('a borrowed backlog task grows a leaf, not a fruit', () => {
  const s = seed();
  place(s, T, 'b', -1, D({ on: true })); tickSlot(s, T, 1, true);
  assert.equal(doneCount(s.days[T]), 1);
  assert.equal(bonusDone(s.days[T]), 0);
  assert.deepEqual(backlogToday(s, T).map((x) => x.id), ['c']);
});
test('moving between homes keeps the task, its tick and its spot on Today', () => {
  const s = seed();
  place(s, T, 'b', -1, D({ on: true })); tickSlot(s, T, 1, true);
  assert.ok(place(s, T, 'b', -1, D({ t: 'Call back', home: 'q', list: 'today', min: 60, on: true })));
  assert.deepEqual(s.backlog.map((x) => x.id), ['c']);
  assert.deepEqual(s.projects.items[1].tasks, [{ id: 'b', t: 'Call back', list: 'today', min: 60, doneOn: T }]);
  assert.deepEqual(s.days[T].items[1], { t: 'Call back', d: true, from: 'b' });
});
test('a priority without a home gets one, and can go back to just today', () => {
  const s = seed();
  assert.ok(place(s, T, 'n', 0, D({ t: 'Walk', home: 'p', on: true })));
  assert.equal(s.days[T].items[0].from, 'n');
  assert.ok(place(s, T, 'n', 0, D({ t: 'Walk', home: NONE, on: true })));
  assert.equal(findTask(s, 'n'), null);
  assert.deepEqual(s.days[T].items[0], { t: 'Walk', d: false });
  assert.equal(place(s, T, 'n', 0, D({ home: NONE, on: false })), false); // it would be nowhere
});
test('taken off Today it stays in its home', () => {
  const s = seed();
  place(s, T, 'b', -1, D({ on: true })); place(s, T, 'b', -1, D({ on: false }));
  assert.equal(freeSlot(s, T), 1);
  assert.equal(s.backlog[0].t, 'Call');
});
test('full places refuse, and nothing is lost', () => {
  const s = seed();
  s.days[T].items = ['A', 'B', 'C'].map((t) => ({ t, d: false }));
  const was = JSON.stringify(s);
  assert.equal(place(s, T, 'b', -1, D({ on: true })), false);
  s.backlog.push(...['1', '2', '3'].map((id) => ({ id, t: id })));
  assert.equal(place(s, T, 't', -1, D({ t: 'Intro', home: BACKLOG })), false);
  assert.equal(place(s, T, 't', -1, D({ t: 'Intro', home: 'gone' })), false);
  s.backlog.length = 2; assert.equal(JSON.stringify(s), was);
  assert.ok(place(s, T, 'b', -1, D({ t: 'Renamed' }))); // already there
});
test('delete and undo, wherever it is', () => {
  for (const [id, home] of [['b', BACKLOG], ['t', 'p']]) {
    const s = seed(); place(s, T, id, -1, D({ t: 'X', home, on: true }));
    const was = JSON.stringify([s.days[T].items, s.backlog, s.projects]);
    const undo = remove(s, T, id, -1);
    assert.equal(findTask(s, id), null); assert.equal(s.days[T].items[1].t, '');
    undo(s); assert.equal(JSON.stringify([s.days[T].items, s.backlog, s.projects]), was);
  }
  const s = seed(), undo = remove(s, T, null, 0);
  assert.equal(s.days[T].items[0].t, ''); undo(s); assert.equal(s.days[T].items[0].t, 'Walk');
});
test('a deleted project: open tasks leave Today, finished ones stay won, Undo links them again', () => {
  const s = seed(); place(s, T, 't', -1, D({ t: 'Intro', home: 'p', on: true }));
  const gone = s.projects.items[0], back = keepLinks(s, T);
  s.projects.items.shift(); settle(s, T); assert.equal(s.days[T].items[1].t, '');
  s.projects.items.unshift(gone); back(s); assert.equal(s.days[T].items[1].from, 't');
  tickSlot(s, T, 1, true); s.projects.items.shift(); settle(s, T);
  assert.deepEqual(s.days[T].items[1], { t: 'Intro', d: true });
});
test('undo never writes over something typed since', () => {
  const s = seed(); place(s, T, 'b', -1, D({ on: true }));
  const undo = remove(s, T, 'b', -1); s.days[T].items[1] = { t: 'New', d: false }; undo(s);
  assert.equal(s.days[T].items[1].t, 'New'); assert.ok(findTask(s, 'b'));
});
test('links survive a restart; past days keep only the words', () => {
  const s = seed(); place(s, T, 'b', -1, D({ on: true })); s.ui.held = true;
  const r = readState(JSON.parse(JSON.stringify(s)), T)!;
  assert.equal(r.days[T].items[1].from, 'b'); assert.equal(r.ui.held, true);
  unlinkPast(r, '2026-12-26'); assert.deepEqual(r.days[T].items[1], { t: 'Call', d: false });
  assert.equal(r.backlog[0].t, 'Call');
});
test('Undo after another device already brought the task back: it’s there once', () => {
  const s = readState({ days: {}, backlog: [{ id: 'a', t: 'A' }] }, '2026-12-25')!, undo = remove(s, '2026-12-25', 'a', -1);
  s.backlog.push({ id: 'a', t: 'A' }); undo(s); assert.equal(s.backlog.length, 1);
});

test('A day keeps its finished project tasks: unticked or deleted today they go, later they stay', () => {
  const s = seed(), done = (k = T) => Object.values(s.days[k]?.done || {}).map((x) => `${x[0]} · ${x[1]}`), go = (f: () => void) => { f(); settle(s, T); };
  const x = s.projects.items[0].tasks[0];
  go(() => { x.doneOn = T; }); assert.deepEqual(done(), ['Intro · Langobear']);
  go(() => { x.t = 'Opening'; s.projects.items[0].name = 'Bear'; }); assert.deepEqual(done(), ['Opening · Bear']);
  go(() => { x.doneOn = undefined; }); assert.equal(s.days[T].done, undefined);
  go(() => { x.doneOn = T; }); const undo = remove(s, T, 't', -1); assert.deepEqual(done(), []);
  go(() => undo(s)); assert.equal(done().length, 1);
  go(() => { s.days[T].items[1] = { t: 'Opening', d: true, from: 't' }; }); assert.deepEqual(done(), [], 'one of the three already');
  go(() => { s.days[T].items[1] = { t: '', d: false }; }); assert.equal(done().length, 1);
  go(() => { s.projects.items.shift(); }); assert.equal(done().length, 1, 'a finished project leaves its history');
  newDay(s, '2026-12-26'); assert.equal(done().length, 1); assert.deepEqual(readState(JSON.parse(JSON.stringify(s)), '2026-12-26')!.days[T].done, s.days[T].done);
});
test('Closed overnight: what an older version left ticked still gets into its day', () => {
  const s = seed(); s.projects.items[0].tasks[0].doneOn = T; newDay(s, '2026-12-28');
  assert.deepEqual(s.days[T].done, { t: ['Intro', 'Langobear', 'p'] }); assert.equal(s.projects.items[0].tasks.length, 0); assert.equal(s.days['2026-12-28'], undefined);
});
test('Finished history: flying west (the date goes back a day) keeps it, and a task deleted that day still leaves', () => {
  const s = seed(), N = '2026-12-26', a = s.projects.items[0].tasks[0], b = { ...a, id: 'bb', t: 'Second', doneOn: undefined as string | undefined }; s.projects.items[0].tasks.push(b); a.doneOn = T; settle(s, T); assert.ok(s.days[T].done![a.id]);
  newDay(s, N); assert.ok(!findTask(s, a.id)); newDay(s, T); assert.ok(s.days[T].done![a.id], 'still there');
  b.doneOn = T; settle(s, T); assert.ok(s.days[T].done![b.id]);
  const undo = remove(s, T, b.id, -1); settle(s, T); assert.ok(!s.days[T].done![b.id] && s.days[T].done![a.id]);
  undo(s); settle(s, T); assert.ok(s.days[T].done![b.id]);
});
