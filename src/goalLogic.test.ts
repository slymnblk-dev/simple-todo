import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshState, readState, type State } from './logic.ts';
import { pruneProjects, readProjects } from './projectLogic.ts';
import { choices, clean, focusOf } from './blockLogic.ts';
import { BACKLOG, NONE, place, remove, settle, tickBlock, tickSlot } from './moves.ts';
import { addOutreach, dots, forget, layout, parseTask, retext, sum, tagged, tickTask, weekCounts } from './goalLogic.ts';

const MON = '2026-12-21', THU = '2026-12-24', SAT = '2026-12-26'; // one week
const seed = (on = true): State => ({ ...freshState(), settings: { ...freshState().settings, projects: true, backlog: true, blocks: true }, projects: { cur: 'p', focus: null, items: [
  { id: 'p', name: 'Langobear', goal: { on, n: 100 }, tasks: [{ id: 'a', t: 'Send emails +10', list: 'today', min: 25 }, { id: 'b', t: 'Test', list: 'today', min: 25 }] },
  { id: 'q', name: 'Other', tasks: [{ id: 'c', t: 'Call +5', list: 'today', min: 25 }] }] } });
const P = (s: State, i = 0) => s.projects.items[i], T = (s: State, i = 0, k = 0) => P(s, i).tasks[k];
const total = (s: State, day = THU, i = 0) => sum(weekCounts(P(s, i), day));

test('Reading "+10": only at the very end, after a space, 1 to 100', () => {
  const yes: [string, string, number][] = [['Send emails +10', 'Send emails', 10], ['Call +1', 'Call', 1], ['All +100', 'All', 100], ['Two +3 +4', 'Two +3', 4], [' Call  +7 ', 'Call', 7]];
  for (const [t, text, pts] of yes) assert.deepEqual(parseTask(t), { text, pts }, t);
  for (const t of ['Plan +10 ideas', 'Send +1000', 'Send +101', 'Send +0', 'Send +007', 'Send+10', '+10', 'Send + 10', 'Send +10.', 'Send -10', 'Send', '']) assert.deepEqual(parseTask(t), { text: t, pts: 0 }, t);
});
test('Ticking adds its dots once, unticking takes them away from the day they were added', () => {
  const s = seed();
  tickTask(s, T(s), MON); tickTask(s, T(s), MON); assert.equal(total(s), 10); assert.deepEqual(weekCounts(P(s), THU), [10, 0, 0, 0, 0, 0, 0]);
  tickTask(s, T(s, 0, 1), THU); assert.equal(total(s), 10, 'no number, no dots');
  addOutreach(P(s), 'm', THU, 5); tickTask(s, T(s), undefined); assert.deepEqual(weekCounts(P(s), THU), [0, 0, 0, 5, 0, 0, 0]);
  tickTask(s, T(s, 1), THU); assert.equal(P(s, 1).log, undefined, 'that project has no goal'); assert.equal(tagged(s, 'c', 'Call +5').text, 'Call +5');
});
test('The same from Today, from a time block, and in what they show', () => {
  const s = seed(); s.days[THU] = { items: [{ t: 'Send emails +10', d: false, from: 'a' }, { t: 'Just today +5', d: false }, { t: '', d: false }] };
  s.blocks = [{ id: 'B', day: THU, t: 'Send emails +10', d: false, at: 600, min: 30, from: 'a' }];
  tickSlot(s, THU, 0, true); settle(s, THU); assert.equal(total(s), 10); tickBlock(s, THU, 'B', true); assert.equal(total(s), 10); tickBlock(s, THU, 'B', false); assert.equal(total(s), 0);
  tickSlot(s, THU, 1, true); assert.equal(total(s), 0, 'a task without a project');
  assert.equal(clean(s, s.blocks)[0].t, 'Send emails'); assert.equal(s.blocks[0].t, 'Send emails +10');
  s.projects.focus = { pid: 'p', tid: 'a', start: 1, ms: 0 }; assert.equal(focusOf(s)!.t, 'Send emails');
  s.blocks = []; assert.ok(choices(s, THU).some((c) => c.t === 'Send emails') && choices(s, THU).some((c) => c.t === 'Call +5'));
});
test('Other words for a ticked task: the dots follow the number, on the same day', () => {
  const s = seed(); tickTask(s, T(s), MON);
  retext(s, T(s), 'Send emails +7'); assert.deepEqual(weekCounts(P(s), THU).slice(0, 4), [7, 0, 0, 0]);
  retext(s, T(s), 'Send all emails +7'); assert.equal(total(s), 7); retext(s, T(s), 'Send emails'); assert.equal(total(s), 0); retext(s, T(s), 'Send emails +3'); assert.equal(weekCounts(P(s), THU)[0], 3);
  assert.ok(place(s, MON, 'a', -1, { t: 'Send emails +9', home: 'p', list: 'later', min: 45, on: false })); assert.equal(total(s), 9); assert.equal(T(s).list, 'later');
  retext(s, T(s, 0, 1), 'Test +4'); assert.equal(total(s), 9, 'not ticked yet');
});
test('Deleting or clearing keeps the dots; Undo and ticking again never double them', () => {
  const s = seed(); tickTask(s, T(s), THU); const undo = remove(s, THU, 'a', -1);
  assert.equal(total(s), 10); undo(s); assert.equal(total(s), 10); tickTask(s, T(s), undefined); assert.equal(total(s), 0);
  tickTask(s, T(s), MON); T(s).doneOn = undefined; assert.equal(total(s), 10, 'Clear today'); tickTask(s, T(s), THU); assert.deepEqual(weekCounts(P(s), THU).slice(0, 4), [0, 0, 0, 10]);
  pruneProjects(s.projects, SAT); assert.equal(P(s).tasks.length, 1); assert.equal(total(s), 10, 'finished tasks leave, dots stay');
});
test('A ticked task moved to another project', () => {
  const s = seed(); P(s, 1).goal = { on: true, n: 25 }; tickTask(s, T(s), THU);
  const v = { t: 'Send emails +10', list: 'today' as const, min: 25, on: false };
  place(s, THU, 'a', -1, { ...v, home: 'q' }); assert.equal(total(s), 0); assert.equal(total(s, THU, 1), 10);
  place(s, THU, 'a', -1, { ...v, home: BACKLOG }); assert.equal(total(s, THU, 1), 10, 'no goal there: it stays counted');
  s.days[THU] = { items: [{ t: 'Mail +2', d: true }, { t: '', d: false }, { t: '', d: false }] };
  place(s, THU, 'n', 0, { ...v, t: 'Mail +2', home: 'p', on: true }); assert.equal(total(s), 2); assert.equal(NONE, '-');
});
test('Added on the grid, and taken back', () => {
  const s = seed(); addOutreach(P(s), 'm', THU, 10); addOutreach(P(s), 'm', THU, 5); assert.equal(total(s), 15);
  addOutreach(P(s), 'm', THU, -5); assert.equal(total(s), 10); forget(P(s), 'm'); assert.equal(P(s).log, undefined);
});
test('Off: "+10" is plain text and adds nothing; numbers are kept', () => {
  for (const off of [(s: State) => { P(s).goal!.on = false; }, (s: State) => { s.settings.goals = false; }]) {
    const s = seed(); addOutreach(P(s), 'm', MON, 20); tickTask(s, T(s, 0, 0), MON); off(s);
    assert.equal(tagged(s, 'a', T(s).t).text, 'Send emails +10');
    P(s).tasks.push({ id: 'z', t: 'New +5', list: 'today', min: 25 }); tickTask(s, T(s, 0, 2), THU); retext(s, T(s), 'Send emails +1');
    s.settings.goals = true; P(s).goal!.on = true; assert.equal(total(s), 30); assert.equal(P(s).goal!.n, 100);
    retext(s, T(s, 0, 2), 'Newer +5'); assert.equal(total(s), 30, 'ticked while off: other words add nothing');
    s.settings.goals = false; tickTask(s, T(s), undefined); assert.equal(total(s), 20, 'unticked while hidden: taken away');
  }
});
test('More than a row: the earliest gaps first, then later rows; weekends too; over the goal it stays full', () => {
  assert.deepEqual(layout([20, 16, 20, 8, 0, 0, 0], 100), [20, 16, 20, 8, 0]);
  assert.deepEqual(layout([20, 16, 30, 0, 0, 0, 0], 100), [20, 20, 20, 6, 0]);
  assert.deepEqual(layout([10, 0, 0, 0, 0, 15, 0], 100), [20, 5, 0, 0, 0]);
  assert.deepEqual(layout([0, 0, 0, 0, 0, 0, 112], 100), [20, 20, 20, 20, 20]); assert.deepEqual(layout([3, 0, 9, 0, 0, 0, 0], 25), [5, 2, 5, 0, 0]);
  for (let i = 0; i < 500; i++) { const c = Array.from({ length: 7 }, () => Math.floor(Math.random() * 45)), g = [25, 50, 75, 100][i % 4]; assert.equal(sum(layout(c, g)), Math.min(sum(c), g)); }
});
test('Colours: past, today, new, and one ring on the next dot', () => {
  const c = [20, 16, 20, 8, 0, 0, 0], d = dots(c, 100, 3); assert.deepEqual(d.map((r) => r.length), [20, 20, 20, 20, 20]);
  assert.equal(d[1][15], 'past'); assert.equal(d[1][16], 'empty'); assert.equal(d[3][7], 'today'); assert.equal(d[3][8], 'next'); assert.equal(d.flat().filter((x) => x === 'next').length, 1);
  const n = dots([20, 16, 20, 18, 0, 0, 0], 100, 3, c); assert.equal(n.flat().filter((x) => x === 'new').length, 10); assert.equal(n[3][8], 'new'); assert.equal(n[3][18], 'next');
  assert.equal(dots(c, 100, 5)[1][16], 'next', 'Saturday: the first gap'); assert.ok(dots([100, 0, 0, 0, 0, 0, 0], 100, 0).flat().every((x) => x === 'today')); assert.equal(dots([0, 0, 0, 0, 0, 0, 0], 50, 0)[0][0], 'next');
});
test('A new week starts empty on Monday, old weeks stay, another goal loses nothing', () => {
  const s = seed(); addOutreach(P(s), 'x', '2026-12-27', 12); addOutreach(P(s), 'm', MON, 100);
  assert.equal(total(s, '2026-12-27'), 112); assert.equal(total(s, '2026-12-28'), 0); assert.equal(total(s, MON), 112);
  P(s).goal!.n = 25; assert.equal(total(s), 112); addOutreach(P(s), 'n', '2027-01-01', 4); assert.deepEqual(weekCounts(P(s), '2026-12-30'), [0, 0, 0, 0, 4, 0, 0], 'over New Year');
});
test('Old saves load unchanged; broken numbers are skipped; a restart keeps everything', () => {
  const old = { items: [{ id: 'p', name: 'X', tasks: [{ id: 'a', t: 'Send +10', list: 'today', min: 25 }] }], cur: 'p', focus: null };
  assert.deepEqual(readProjects(old), old); const v = readState({ days: {}, settings: { projects: true }, projects: old }, THU)!;
  assert.equal(v.settings.goals, true); assert.equal(tagged(v, 'a', 'Send +10').text, 'Send +10');
  const p = readProjects({ items: [{ id: 'p', name: 'X', tasks: [], goal: { on: 'yes', n: 7 }, log: { a: [MON, 5], b: 3, c: ['no', 5], d: [MON, -1], e: [MON, 'x'], f: null } }] }).items[0];
  assert.deepEqual(p.goal, { on: false, n: 100 }); assert.deepEqual(p.log, { a: [MON, 5] });
  const s = seed(); tickTask(s, T(s), THU); addOutreach(P(s), 'm', MON, 3); const r = readState(JSON.parse(JSON.stringify(s)), THU)!; assert.deepEqual(r.projects, JSON.parse(JSON.stringify(s.projects)));
});
