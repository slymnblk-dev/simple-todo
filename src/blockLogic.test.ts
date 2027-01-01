import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshState, readState, type State } from './logic.ts';
import { blockShare, blocksOf, choices, doneLine, focusOf, fmtMin, fmtTime, freeAt, lanes, minLeft, nowView, pruneBlocks, weekHours, type Block } from './blockLogic.ts';
import { BACKLOG, keepLinks, leaveSlot, NONE, place, remove, settle, tickBlock, tickSlot } from './moves.ts';

const T = '2026-12-26', H = 60;
const B = (id: string, at: number, min = 30, o: Partial<Block> = {}): Block => ({ id, day: T, t: id, d: false, at, min, ...o });
const S = (blocks: Block[] = []): State => ({ ...freshState(), settings: { ...freshState().settings, projects: true, backlog: true, blocks: true }, blocks,
  days: { [T]: { items: [{ t: 'Walk', d: false }, { t: 'Call', d: false, from: 'b' }, { t: '', d: false }] } }, backlog: [{ id: 'b', t: 'Call' }, { id: 'c', t: 'Bike' }],
  projects: { cur: 'p', focus: null, items: [{ id: 'p', name: 'Site', tasks: [{ id: 't', t: 'Text', list: 'today', min: 25 }, { id: 'u', t: 'Logo', list: 'later', min: 25 }] }] } });
const rest = (v: ReturnType<typeof nowView>) => [v.later.map((x) => x.id), v.missed.map((x) => x.id)];

test('Now: the block you are in, what comes next, and what is left over', () => {
  const l = [B('eve', 18 * H), B('b', 11.5 * H), B('a', 10 * H, 90), B('old', 8 * H), B('older', 7 * H)];
  const v = nowView(l, 10 * H + 50); assert.equal(v.kind, 'timed'); assert.equal(v.cur!.id, 'a'); assert.equal(minLeft(v.until!, 10 * H + 50), 40); assert.ok(Math.abs(blockShare(v.cur!, v.until!, 650) - 5 / 9) < 1e-9);
  assert.deepEqual(rest(v), [['b', 'eve'], ['older', 'old']]);
  assert.equal(nowView(l, 11.5 * H).cur!.id, 'b', 'at its time the next one takes over');
  const gap = nowView([B('a', 9 * H), B('c', 13.5 * H)], 13 * H); assert.equal(gap.kind, 'free'); assert.equal(gap.next!.id, 'c'); assert.deepEqual(rest(gap), [['c'], ['a']]);
  assert.equal(nowView([], 5).kind, 'empty'); assert.equal(nowView([B('a', 0, 30, { d: true })], 5).kind, 'done');
  assert.equal(nowView([B('a', 600, 60), B('z', 630, 60)], 640).cur!.id, 'z', 'overlapping: the later one');
  const cut = nowView([B('a', 1200, 45), B('z', 1215, 30)], 1202); assert.equal(cut.cur!.id, 'a'); assert.equal(cut.until, 1215, 'until the next one starts'); assert.equal(minLeft(cut.until!, 1202), 13);
  assert.equal(nowView([B('a', 1200, 45), B('z', 1215, 30, { d: true })], 1202).until, 1245, 'one that is done doesn’t count');
  assert.equal(nowView([B('a', 600, 60, { d: true }), B('z', 700)], 640).kind, 'free', 'ticked early');
});
test('Times in words, and the first free moment', () => {
  assert.equal(fmtTime(545), '09:05'); assert.equal(fmtTime(1440), '00:00'); assert.equal(fmtMin(40), '40 min'); assert.equal(fmtMin(90), '1 h 30 min'); assert.equal(fmtMin(120), '2 h');
  assert.equal(doneLine([B('a', 0, 60), B('b', 60, 90)]), '2 tasks, 2 hours 30 min'); assert.equal(doneLine([B('c', 0, 60)]), '1 task, 1 hour');
  assert.equal(freeAt([], 10 * H + 7), 600); assert.equal(freeAt([], 10 * H + 8), 615); assert.equal(freeAt([B('a', 600, 90), B('b', 690, 20)], 610), 720);
  assert.equal(freeAt([B('a', 630, 30)], 600, 60), 660, 'not into the next one'); assert.equal(freeAt([], 1439), 1425); assert.equal(freeAt([B('z', 1380, 120)], 1400), 1425);
});
test('Tasks to pick from: each one once, and not those already in a block', () => {
  const s = S(); assert.deepEqual(choices(s, T).map((c) => [c.from, c.t, c.note]), [['#0', 'Walk', 'First'], ['b', 'Call', 'Second'], ['t', 'Text', 'Site'], ['c', 'Bike', 'Backlog']]);
  s.blocks = [B('1', 0, 30, { from: 'b' }), B('2', 0, 30, { from: '#0' })]; assert.deepEqual(choices(s, T).map((c) => c.from), ['t', 'c']);
});
test('One tick everywhere, whichever place it is made', () => {
  const s = S([B('1', 600, 30, { t: 'Call', from: 'b' }), B('2', 700, 30, { t: 'Walk', from: '#0' }), B('3', 800, 30, { t: 'Text', from: 't' }), B('4', 900)]);
  tickBlock(s, T, '1', true); assert.equal(s.backlog[0].doneOn, T); assert.equal(s.days[T].items[1].d, true);
  tickBlock(s, T, '2', true); assert.equal(s.days[T].items[0].d, true); tickBlock(s, T, '3', true); assert.equal(s.projects.items[0].tasks[0].doneOn, T); tickBlock(s, T, '4', true); assert.ok(s.blocks.every((b) => b.d));
  tickSlot(s, T, 1, false); settle(s, T); assert.equal(s.blocks[0].d, false); tickBlock(s, T, '3', false); assert.equal(s.projects.items[0].tasks[0].doneOn, undefined);
});
test('A block follows its task: renamed, moved, deleted and undone', () => {
  const s = S([B('1', 600, 30, { t: 'Walk', from: '#0' }), B('2', 700, 30, { t: 'Call', from: 'b' })]);
  s.days[T].items[0].t = 'Walk far'; settle(s, T); assert.equal(s.blocks[0].t, 'Walk far');
  assert.ok(place(s, T, 'new', 0, { t: 'Walk home', home: 'p', list: 'today', min: 25, on: true })); settle(s, T); assert.equal(s.blocks[0].from, 'new'); assert.equal(s.blocks[0].t, 'Walk home');
  assert.ok(place(s, T, 'b', 1, { t: 'Call', home: NONE, list: 'today', min: 25, on: true })); settle(s, T); assert.equal(s.blocks[1].from, '#1');
  assert.ok(place(s, T, 'b2', 1, { t: 'Call', home: BACKLOG, list: 'today', min: 25, on: false })); settle(s, T); assert.equal(s.blocks[1].from, 'b2'); assert.equal(s.blocks.length, 2);
  const undo = remove(s, T, 'new', -1); assert.equal(s.blocks.length, 1); undo(s); settle(s, T); assert.equal(s.blocks.find((b) => b.id === '1')!.from, 'new');
  const back = keepLinks(s, T), p = s.projects.items.pop()!; settle(s, T); assert.equal(s.blocks.length, 1); s.projects.items.push(p); back(s); assert.equal(s.blocks.length, 2);
});
test('One of today’s three emptied or deleted takes its open block along; a finished one stays', () => {
  const s = S([B('1', 600, 30, { t: 'Walk', from: '#0' })]);
  s.days[T].items[0].t = ''; settle(s, T); assert.equal(s.blocks.length, 1, 'still typing'); leaveSlot(s, T, 0); assert.equal(s.blocks.length, 0);
  const z = S([B('1', 600, 30, { t: 'Walk', from: '#0' })]), undo = remove(z, T, null, 0); assert.equal(z.blocks.length, 0); undo(z); assert.equal(z.blocks[0].from, '#0');
  const d = S([B('1', 600, 30, { t: 'Walk', from: '#0' })]); tickBlock(d, T, '1', true); remove(d, T, null, 0); assert.equal(d.blocks[0].d, true); assert.equal(d.blocks[0].from, undefined);
});
test('Focus on a block ends with it, and a new day starts empty', () => {
  const s = S([B('1', 600)]); s.projects.focus = { pid: '#', tid: '1', start: 1, ms: 0, min: 40 };
  assert.equal(focusOf(s)!.min, 40); assert.equal(readState(JSON.parse(JSON.stringify(s)), T)!.projects.focus!.min, 40);
  s.settings.blocks = false; assert.equal(focusOf(s), null); s.settings.blocks = true;
  s.projects.focus = null; pruneBlocks(s, '2026-12-27'); assert.equal(blocksOf(s, '2026-12-27').length, 0);
});
test('Loading: broken blocks are skipped or put right', () => {
  const v = readState({ days: {}, settings: { blockView: 'parts', blocks: true }, blocks: [null, { id: 1 }, { id: 'a', t: 'x', day: T, at: 5000, min: -1, part: 'night' }, { id: 'b', t: 'y', day: 'no' }] }, T)!;
  assert.deepEqual(v.blocks, [{ id: 'a', day: T, t: 'x', d: false, at: 540, min: 30 }]); assert.equal(v.settings.blockView, 'timeline'); assert.deepEqual(readState({ days: {} }, T)!.blocks, []);
});
test('Focus on a block runs on past midnight, and finishing it leaves the new day alone', () => {
  const N = '2026-12-27', s = S([B('1', 1430, 30, { t: 'Walk', from: '#0' }), B('2', 600)]); s.projects.focus = { pid: '#', tid: '1', start: 1, ms: 0, min: 30 };
  pruneBlocks(s, N); s.days[N] = { items: [{ t: 'New', d: false }, { t: '', d: false }, { t: '', d: false }] }; settle(s, N);
  assert.equal(s.blocks[0].from, undefined); assert.ok(focusOf(s)); assert.equal(blocksOf(s, N).length, 0);
  tickBlock(s, N, '1', true); assert.equal(focusOf(s)!.done, true); assert.equal(s.days[N].items[0].d, false);
  s.projects.focus = null; pruneBlocks(s, '2027-02-15'); assert.equal(s.blocks.length, 0);
});
test('Past blocks stay for five weeks as history: later changes to the task leave them alone', () => {
  const s = S([B('1', 600, 30, { t: 'Text', from: 't' }), B('2', 700, 30, { t: 'Call', from: 'b' })]), N = '2026-12-27';
  pruneBlocks(s, N); s.projects.items[0].tasks[0].t = 'Other'; remove(s, N, 'b', -1); settle(s, N);
  assert.deepEqual(s.blocks.map((b) => [b.t, b.d, b.from]), [['Text', false, undefined], ['Call', false, undefined]]);
  pruneBlocks(s, '2027-01-30'); assert.equal(s.blocks.length, 2); pruneBlocks(s, '2027-01-31'); assert.equal(s.blocks.length, 0);
  const f = S([B('1', 1430, 30, { t: 'Text', from: 't' })]); f.projects.focus = { pid: '#', tid: '1', start: 1, ms: 0, min: 30 };
  pruneBlocks(f, N); tickBlock(f, N, '1', true); assert.equal(f.projects.items[0].tasks[0].doneOn, N, 'the one in Focus still finishes its task');
});
test('Planning another day: also what is for later, never one of today’s three, and a finished task is ticked there too', () => {
  const s = S(), N = '2026-12-29'; assert.deepEqual(choices(s, N, T).map((c) => c.from), ['t', 'u', 'b', 'c']);
  s.blocks = [B('1', 600, 30, { t: 'Text', from: 't', day: N })]; assert.deepEqual(choices(s, N, T).map((c) => c.from), ['u', 'b', 'c']); assert.equal(choices(s, T).some((c) => c.from === 't'), true, 'free on other days');
  tickBlock(s, T, '1', true); assert.equal(s.projects.items[0].tasks[0].doneOn, T); pruneBlocks(s, '2026-12-27'); s.projects.items[0].tasks.shift(); settle(s, '2026-12-27'); assert.equal(s.blocks[0].d, true);
  remove(s, T, 'u', -1); const z = S([B('1', 600, 30, { t: 'Logo', from: 'u', day: N })]); remove(z, T, 'u', -1); assert.equal(z.blocks.length, 0, 'deleted: its open plans go too');
});
test('The week: the hours it shows, and blocks that share a time', () => {
  assert.deepEqual(weekHours([]), [8, 20]); assert.deepEqual(weekHours([B('a', 6 * H + 30), B('b', 1400, 60)]), [6, 24]);
  const l = lanes([B('c', 660, 30), B('a', 600, 60), B('b', 630, 60), B('d', 700, 30), B('e', 645, 15)]);
  assert.deepEqual(l.map((x) => [x.b.id, x.col, x.cols]), [['a', 0, 3], ['b', 1, 3], ['e', 2, 3], ['c', 0, 3], ['d', 0, 1]]);
  assert.deepEqual(lanes([B('a', 600, 5), B('b', 605, 5)], 20).map((x) => x.cols), [2, 2]);
});
