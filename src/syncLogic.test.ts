import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankDay, freshState, PHOTO_MAX, readState, shiftK, syncDayBacklog, type State } from './logic.ts';
import { BACKLOG, findTask, leaveSlot, newDay, NONE, place, remove, settle, tickBlock, tickSlot } from './moves.ts';
import { choices } from './blockLogic.ts';
import { addOutreach, forget, tickTask, weekCounts } from './goalLogic.ts';
import { build, combine, lateBlocks, lateDone, lateGoals, latePhoto, lateTasks, merge, outbox, resend, sent, track, unsent, type Recs } from './syncLogic.ts';

const T = '2026-12-25';
const clone = <X,>(v: X): X => JSON.parse(JSON.stringify(v));
// what must be equal on every device
const shared = (s: State) => { const { morning, time, evening, blockAlert, ...tabs } = s.settings; return { days: Object.fromEntries(Object.entries(s.days).filter(([, d]) => d.bonus || d.done || d.items.some((x) => x.t || x.d)).sort()), name: s.name, photo: s.photo || '', tabs, habits: s.habits.items.map((h) => ({ ...h, log: Object.fromEntries(Object.entries(h.log).filter(([, n]) => n > 0).sort()) })), backlog: s.backlog, projects: s.projects.items, blocks: s.blocks }; };
const same = (a: State, b: State, m?: string) => assert.deepEqual(clone(shared(a)), clone(shared(b)), m);

class Server { docs: Record<string, Record<string, string>> = {}; }
class Dev {
  s: State = freshState(); recs: Recs = {}; today = T; skew = 0; server: Server;
  constructor(server: Server) { this.server = server; }
  now = 0;
  do(now: number, f: (s: State) => void) { this.now = now + this.skew; f(this.s); settle(this.s, this.today); track(this.s, this.recs, this.today, this.now); }
  pull() { let c = false; for (const d in this.server.docs) c = merge(this.recs, d, this.server.docs[d]) || c; if (c) { this.s = build(this.recs, this.s, this.today); track(this.s, this.recs, this.today, this.now); } }
  push() { const l = outbox(this.recs); for (const { doc, f } of l) Object.assign((this.server.docs[doc] ||= {}), f); sent(this.recs, l); }
  sync() { this.pull(); this.push(); }
  roll(k: string) { this.today = k; newDay(this.s, k); track(this.s, this.recs, k, this.now); }
}
const full = (): State => { const s = raw(); settle(s, T); return s; }; // as the app has it after opening
const raw = (): State => readState({
  days: { '2026-12-20': { items: [{ t: 'a', d: true }, { t: 'b', d: true }, { t: 'c', d: true }], bonus: [{ t: 'z', d: true }] }, [T]: { items: [{ t: 'Call', d: false, from: 'b' }, { t: 'Walk', d: true }, { t: '', d: false }] } },
  name: 'Me', settings: { projects: true, backlog: true, morning: true }, ui: { swiped: true },
  habits: { items: [{ id: 'h', name: 'Read', freq: { type: 'days', n: 3, days: [0, 2] }, target: 2, createdAt: '2026-12-01', log: { '2026-12-02': 2, '2026-12-03': 1 } }] },
  backlog: [{ id: 'b', t: 'Call' }, { id: 'c', t: 'Photos' }], projects: { cur: 'p', items: [{ id: 'p', name: 'Site', tasks: [{ id: 't', t: 'Intro', list: 'later', min: 45 }, { id: 'u', t: 'Logo', list: 'today', min: 15, doneOn: T }] }] },
  blocks: [{ id: 'B', day: T, t: 'Call', d: false, at: 600, min: 45, from: 'b' }, { id: 'C', day: T, t: 'Walk', d: true, at: 1080, min: 30, from: '#1' }, { id: 'D', day: T, t: 'Lunch', d: false, at: 720, min: 60 }],
}, T)!;

test('Cut into records and put together again: nothing changes, nothing more to send', () => {
  const s = full(), recs: Recs = {};
  assert.ok(track(s, recs, T, 1000) > 0);
  const b = build(recs, freshState(), T);
  same(b, s); assert.equal(b.settings.morning, false); // reminders stay with their device
  assert.equal(track(b, recs, T, 2000), 0);
  sent(recs, outbox(recs)); assert.equal(unsent(recs), false);
});
test('Different things changed offline on two devices: both survive', () => {
  const v = new Server(), a = new Dev(v), b = new Dev(v);
  a.do(1, (s) => Object.assign(s, full())); a.sync(); b.sync(); same(a.s, b.s);
  a.do(10, (s) => { tickSlot(s, T, 0, true); }); // ticks "Call" on Today: its backlog task follows
  b.do(11, (s) => { s.days[T].items[2] = { t: 'Shop', d: false }; s.habits.items[0].log[T] = 2; s.projects.items[0].tasks[0].t = 'Introduction'; });
  a.sync(); b.sync(); a.sync(); same(a.s, b.s);
  assert.deepEqual(a.s.days[T].items.map((x) => [x.t, x.d]), [['Call', true], ['Walk', true], ['Shop', false]]);
  assert.equal(a.s.backlog[0].doneOn, T); assert.equal(a.s.projects.items[0].tasks[0].t, 'Introduction'); assert.equal(a.s.habits.items[0].log[T], 2);
});
test('The same task changed on both: the newest wins, whoever connects last', () => {
  const v = new Server(), a = new Dev(v), b = new Dev(v);
  a.do(1, (s) => Object.assign(s, full())); a.sync(); b.sync();
  a.do(20, (s) => { s.backlog[1].t = 'new'; }); b.do(10, (s) => { s.backlog[1].t = 'old'; });
  a.push(); b.push(); b.pull(); a.pull(); a.push(); b.pull(); // b writes over a's newer one: a puts it right
  same(a.s, b.s); assert.equal(b.s.backlog[1].t, 'new');
});
test('Deleting, undoing, and a clock that runs behind', () => {
  const v = new Server(), a = new Dev(v), b = new Dev(v); b.skew = -1e6;
  a.do(1e7, (s) => Object.assign(s, full())); a.sync(); b.sync();
  b.do(1e7 + 1, (s) => { s.backlog = s.backlog.filter((x) => x.id !== 'c'); }); b.sync(); a.sync(); assert.equal(a.s.backlog.length, 1);
  let undo = (_: State) => {};
  a.do(1e7 + 2, (s) => { undo = remove(s, T, 'b', -1); }); a.sync(); b.sync(); assert.equal(b.s.backlog.length, 0); assert.equal(b.s.days[T].items[0].t, '');
  a.do(1e7 + 3, (s) => undo(s)); a.sync(); b.sync(); same(a.s, b.s); assert.equal(b.s.days[T].items[0].from, 'b');
});
test('Finished tasks leave the next day without anything being sent, and an untick from elsewhere brings one back', () => {
  const v = new Server(), a = new Dev(v), b = new Dev(v);
  a.do(1, (s) => Object.assign(s, full())); a.sync(); b.sync();
  b.do(5, (s) => { s.projects.items[0].tasks[1].doneOn = undefined; });
  a.roll(shiftK(T, 1)); assert.equal(findTask(a.s, 'u'), null); assert.ok(!outbox(a.recs).some((x) => x.doc === 't_u'));
  b.sync(); a.sync(); assert.ok(findTask(a.s, 'u'));
});
test('First sign-in: the phone’s three stay, the others go to the Backlog, same names become one', () => {
  const v = new Server(), pc = new Dev(v), phone = full(); let n = 0;
  pc.do(1, (s) => { s.days[T] = { items: ['One', 'Two', 'Walk'].map((t) => ({ t, d: false })) }; s.projects.items = [{ id: 'P', name: 'site', tasks: [{ id: 'x', t: 'Intro', list: 'today', min: 25 }, { id: 'y', t: 'Text', list: 'today', min: 25 }] }]; s.habits.items = [{ ...phone.habits.items[0], id: 'H', name: 'read ', log: { [T]: 1 } }]; for (let i = 0; i < 4; i++) s.backlog.push({ id: 'k' + i, t: 'k' + i }); });
  pc.sync();
  const recs: Recs = {}; for (const d in v.docs) merge(recs, d, v.docs[d]);
  for (const isPhone of [true, false]) {
    const { s, moved } = combine(phone, clone(recs), T, isPhone, () => 'n' + n++), today = s.days[T].items;
    if (isPhone) assert.deepEqual(today.map((x) => [x.t, x.d]), [['Call', false], ['Walk', true], ['One', false]]);
    else assert.deepEqual(today.map((x) => x.t), ['One', 'Two', 'Walk']);
    assert.equal(moved, isPhone ? 1 : 0); // "Call" already lives in the Backlog
    assert.equal(s.backlog.length, isPhone ? 7 : 6);
    assert.equal(s.projects.items.length, 1); assert.deepEqual(s.projects.items[0].tasks.map((x) => x.t).sort(), ['Intro', 'Logo', 'Text']);
    assert.equal(s.habits.items.length, 1); assert.deepEqual(Object.keys(s.habits.items[0].log).length, 3);
    assert.ok(s.settings.backlog && s.settings.projects && s.settings.morning); assert.equal(s.name, 'Me');
    assert.deepEqual(s.blocks.map((b) => [b.t, b.from]), [['Call', 'b'], ['Walk', isPhone ? '#1' : '#2'], ['Lunch', undefined]], 'blocks find their task again');
    const r = clone(recs); track(s, r, T, 50); same(build(r, s, T), s);
  }
});
test('First sign-in on a new, empty device takes everything over', () => {
  const recs: Recs = {}; track(full(), recs, T, 1);
  const { s, moved } = combine(freshState(), recs, T, false, () => 'n'); same(s, full()); assert.equal(moved, 0);
  assert.equal(track(s, recs, T, 9), 0);
});
test('Deleting the account stopped halfway: everything goes back up', () => {
  const v = new Server(), a = new Dev(v), b = new Dev(v);
  a.do(1, (s) => Object.assign(s, full())); a.sync(); assert.equal(unsent(a.recs), false);
  v.docs = {}; resend(a.recs); a.push(); b.sync(); same(a.s, b.s); assert.equal(unsent(a.recs), false);
});
test('A block in Focus outlives midnight when another device changes something', () => {
  const s = full(), recs: Recs = {}; s.projects.focus = { pid: '#', tid: 'D', start: 1, ms: 0, min: 60 }; track(s, recs, T, 1);
  const n = build(recs, s, shiftK(T, 40)); assert.deepEqual(n.blocks.map((b) => b.id), ['D']); assert.ok(n.projects.focus);
});
test('Your photo: comes along, can be taken away, and survives a version that didn’t know photos', () => {
  const v = new Server(), a = new Dev(v), b = new Dev(v);
  a.do(1000, (s) => { s.photo = 'AbC+/9=='; }); a.sync(); b.sync(); assert.equal(b.s.photo, 'AbC+/9==');
  // the older version saves without the photo, but keeps the record
  delete b.s.photo; b.do(2000, (s) => { s.name = 'B'; }); b.sync(); a.sync(); assert.equal(a.s.photo, 'AbC+/9=='); assert.equal(a.s.name, 'B');
  assert.equal(latePhoto(b.s, b.recs), 'AbC+/9=='); assert.equal(latePhoto(a.s, a.recs), undefined);
  b.do(3000, (s) => { s.photo = ''; }); b.sync(); a.sync(); assert.equal(a.s.photo, ''); assert.equal(latePhoto(a.s, a.recs), undefined);
  // first sign-in: the account's photo wins, else this device's
  const mine = { ...freshState(), photo: 'Mine' }; assert.equal(combine(mine, a.recs, T, true, () => 'n').s.photo, 'Mine');
  a.do(4000, (s) => { s.photo = 'Acct'; }); assert.equal(combine(mine, a.recs, T, true, () => 'n').s.photo, 'Acct');
  // anything that isn't a small photo is left out
  for (const bad of ['"><script>', 'A'.repeat(PHOTO_MAX + 1), 5, null, {}]) assert.equal(readState({ days: {}, photo: bad }, T)!.photo, undefined);
  merge(a.recs, 'me', { photo: '9000|{"a":1}' }); assert.equal(build(a.recs, a.s, T).photo, undefined);
});
test('A planned week: past blocks can be deleted for good, and a phone with an older version harms nothing', () => {
  const v = new Server(), a = new Dev(v), b = new Dev(v), P = shiftK(T, -3), N = shiftK(T, 2), bl = (id: string, day: string, from?: string) => ({ id, day, t: id, d: false, at: 600, min: 30, ...(from ? { from } : {}) });
  a.do(1, (s) => { Object.assign(s, full()); s.blocks.push(bl('old', P), bl('past', P), bl('soon', N, 'c')); }); a.sync(); b.sync(); same(a.s, b.s);
  a.do(5, (s) => { s.blocks = s.blocks.filter((x) => x.id !== 'past'); }); a.sync(); b.sync(); same(a.s, b.s); assert.ok(!b.s.blocks.some((x) => x.id === 'past')); assert.ok(b.s.blocks.some((x) => x.id === 'old'));
  // 2.12 keeps only today and later on the device, and didn't count that as deleting: then it gets this version
  b.s.blocks = b.s.blocks.filter((x) => x.day >= T); const recs = clone(b.recs);
  assert.equal(lateBlocks(b.s, b.recs, T), true); assert.deepEqual(b.s.blocks.map((x) => x.id).sort(), a.s.blocks.map((x) => x.id).sort()); assert.equal(lateBlocks(b.s, b.recs, T), false);
  track(b.s, b.recs, T, 9); b.sync(); a.sync(); same(a.s, b.s); assert.ok(a.s.blocks.some((x) => x.id === 'old')); assert.ok(recs);
  // moved to another day on one device, ticked on the other
  a.do(20, (s) => { s.blocks.find((x) => x.id === 'D')!.day = N; }); b.do(21, (s) => { tickBlock(s, T, 'D', true); }); a.sync(); b.sync(); a.sync(); same(a.s, b.s);
  const d = a.s.blocks.find((x) => x.id === 'D')!; assert.deepEqual([d.day, d.d], [N, true]);
  const far = shiftK(T, 40); a.roll(far); b.roll(far); a.sync(); b.sync(); a.sync(); same(a.s, b.s); assert.ok(!a.s.blocks.length); assert.ok(v.docs.b_old.x !== '1', 'left by itself, not deleted');
});
test('A block without a time, from an older version, gets one and the same everywhere', () => {
  const v = new Server(), a = new Dev(v), b = new Dev(v); a.do(1000, (s) => { s.name = 'A'; }); a.sync();
  v.docs.b_o = Object.fromEntries(Object.entries({ day: T, t: 'Old', d: false, at: null, min: 30, part: 'afternoon', from: null, ord: 5, x: 0 }).map(([k, x]) => [k, '900|' + JSON.stringify(x)]));
  a.sync(); b.sync(); a.sync(); assert.equal(a.s.blocks[0].at, 780); same(a.s, b.s); assert.equal(unsent(a.recs), false); assert.equal(unsent(b.recs), false);
});
test('Weekly goal: both devices’ outreach adds up, a task counts once, and an older version loses nothing', () => {
  const v = new Server(), a = new Dev(v), b = new Dev(v), P = (d: Dev) => d.s.projects.items[0], sum = (d: Dev) => weekCounts(P(d), T).reduce((x, y) => x + y, 0);
  a.do(1000, (s) => { Object.assign(s, full()); s.projects.items[0].goal = { on: true, n: 50 }; s.projects.items[0].tasks[0].t = 'Mail +10'; }); a.sync(); b.sync(); assert.deepEqual(P(b).goal, { on: true, n: 50 });
  a.do(2000, (s) => { tickTask(s, P(a).tasks[0], T); addOutreach(P(a), 'mA', T, 5); }); b.do(2001, (s) => { tickTask(s, P(b).tasks[0], T); addOutreach(P(b), 'mB', T, 1); });
  a.sync(); b.sync(); a.sync(); same(a.s, b.s); assert.equal(sum(a), 16);
  b.do(3000, (s) => { tickTask(s, P(b).tasks[0], undefined); addOutreach(P(b), 'mB', T, -1); }); b.sync(); a.sync(); assert.equal(sum(a), 5); assert.equal(sum(b), 5);
  // an update from a version that saved the project without its goal, but kept the records
  delete P(b).goal; delete P(b).log; assert.equal(lateGoals(b.s, b.recs), true); same(a.s, b.s); assert.equal(track(b.s, b.recs, T, 4000), 0); assert.equal(lateGoals(b.s, b.recs), false);
  // first sign-in: the same project on both, each with its own outreach
  const mine = full(), p = mine.projects.items[0]; p.id = 'other'; p.goal = { on: true, n: 25 }; addOutreach(p, 'mC', T, 7); mine.settings.goals = false;
  const { s } = combine(mine, a.recs, T, true, () => 'n'); assert.equal(weekCounts(s.projects.items[0], T).reduce((x, y) => x + y, 0), 12); assert.equal(s.projects.items[0].goal!.n, 50); assert.equal(s.settings.goals, false);
});
test('Broken pieces from the internet never stop the app', () => {
  const recs: Recs = {}; track(full(), recs, T, 1);
  merge(recs, 'd_' + T, { 0: '5|{oops', 1: 5, 2: 'x|1', b: '9|7' } as any); merge(recs, 't_b', { t: '9|null' }); merge(recs, 'h_h', { freq: '9|"no"', name: '9|3' }); merge(recs, 'p_p', { goal: '9|5', 'g:x': '9|"no"', 'g:y': '9|[1,2]' }); merge(recs, 'zzz', { a: '1|1' }); merge(recs, 't_%E0%A4', { t: '1|"x"' });
  const s = build(recs, freshState(), T); assert.ok(s.days['2026-12-20']); track(s, recs, T, 20); build(recs, s, T);
});

test('Random use on three devices, offline and online, wrong clocks and new days: always the same in the end', () => {
  for (let seed = 1; seed <= 250; seed++) {
    let x = seed * 7919; const rnd = (n: number) => { x = (x * 1103515245 + 12345) % 2147483648; return Math.floor((x / 2147483648) * n); };
    const v = new Server(), devs = [0, 1, 2].map(() => new Dev(v)); devs[1].skew = -5000; devs[2].skew = 3000;
    let now = 1e6, id = 0; const undos: ((s: State) => void)[][] = [[], [], []];
    devs[0].do(now, (s) => Object.assign(s, full())); devs.forEach((d) => d.sync());
    for (let i = 0; i < 60; i++) {
      now += rnd(900); const w = rnd(3), d = devs[w], k = d.today, all = (s: State) => [...s.backlog, ...s.projects.items.flatMap((p) => p.tasks)];
      const op = rnd(21);
      if (op === 0) d.sync(); else if (op === 1) d.push(); else if (op === 2) d.pull();
      else if (op === 3 && rnd(4) === 0) { const nk = shiftK(k, rnd(12) ? 1 : 20); devs.forEach((e) => e.roll(nk)); undos.forEach((u) => { u.length = 0; }); }
      else d.do(now, (s) => {
        const l = all(s), t = l[rnd(l.length || 1)], homes = [NONE, BACKLOG, ...s.projects.items.map((p) => p.id)];
        if (op === 4) s.backlog.push({ id: 'n' + id++, t: 'task' + id });
        else if (op === 5) place(s, k, t && rnd(3) ? t.id : 'n' + id++, -1, { t: 'move' + i + (rnd(2) ? ' +' + (1 + rnd(20)) : ''), home: homes[rnd(homes.length)], list: 'later', min: 25, on: !!rnd(2) });
        else if (op === 6 && t) undos[w].push(remove(s, k, t.id, -1));
        else if (op === 7) undos[w].pop()?.(s);
        else if (op === 8) { s.days[k] ||= blankDay(); const n = rnd(3); if (s.days[k].items[n].t) tickSlot(s, k, n, !!rnd(2)); else s.days[k].items[n] = { t: 'typed' + i, d: false }; }
        else if (op === 9 && t) { tickTask(s, t, t.doneOn ? undefined : k); syncDayBacklog(s, k); }
        else if (op === 10) { const h = s.habits.items[0]; if (h) { if (rnd(2)) h.log[k] = 1 + rnd(2); else delete h.log[k]; } }
        else if (op === 11) { if (rnd(3)) s.projects.items.push({ id: 'n' + id++, name: 'P' + id, tasks: [] }); else s.projects.items.splice(rnd(4), 1); }
        else if (op === 12) { if (rnd(4)) s.habits.items.push({ id: 'n' + id++, name: 'H' + id, freq: { type: 'daily', n: 3, days: [] }, target: 1, createdAt: k, log: {} }); else s.habits.items.splice(rnd(3), 1); }
        else if (op === 14) { const on = shiftK(k, rnd(2) ? rnd(4) : 0), c = choices(s, on, k), x = c[rnd(c.length + 1)], at = rnd(96) * 15; s.blocks.push({ id: 'n' + id++, day: on, t: x?.t || 'block' + id, d: false, at, min: 30, ...(x ? { from: x.from } : {}) }); }
        else if (op === 15) { const b = s.blocks[rnd(s.blocks.length || 1)]; if (b) { if (rnd(3)) tickBlock(s, k, b.id, !b.d); else if (rnd(2)) s.blocks = s.blocks.filter((y) => y !== b); else if (rnd(2)) b.at = rnd(96) * 15; else { b.day = shiftK(k, rnd(5) - 2); if (b.day < k || b.from?.[0] === '#') delete b.from; } } }
        else if (op === 16) { s.days[k] ||= blankDay(); const n = rnd(3); if (rnd(2)) { if (!s.days[k].items[n].from) { s.days[k].items[n].t = 'again' + i; } } else { s.days[k].items[n] = { t: '', d: false }; leaveSlot(s, k, n); } }
        else if (op === 18) { const p = s.projects.items[rnd(s.projects.items.length || 1)]; if (p) p.goal = { on: rnd(4) > 0, n: [25, 100][rnd(2)] }; }
        else if (op >= 19) { const p = s.projects.items[rnd(s.projects.items.length || 1)], m = `m${w}-${k}`; if (p) { if (rnd(4)) addOutreach(p, m, k, 1 + rnd(9)); else if (rnd(4)) forget(p, m); else s.settings.goals = !s.settings.goals; } }
        else if (op === 17) s.photo = rnd(3) ? 'AAA' + (i % 10) : '';
        else if (op === 13) { s.settings.garden = !s.settings.garden; s.name = 'N' + i; }
      });
      if (!unsent(d.recs)) same(build(d.recs, d.s, d.today), d.s, `seed ${seed} step ${i}: records and app agree`);
    }
    for (let r = 0; r < 5; r++) devs.forEach((d) => d.sync());
    same(devs[0].s, devs[1].s, `seed ${seed}`); same(devs[0].s, devs[2].s, `seed ${seed}`);
    devs.forEach((d) => assert.equal(unsent(d.recs), false, `seed ${seed}: quiet at the end`));
  }
});

/* ───────── Finished project tasks stay in the history ───────── */
const N = '2026-12-26', old = (v: Server) => { for (const d in v.docs) for (const f in v.docs[d]) if (f.startsWith('f:')) delete v.docs[d][f]; };
const doneOf = (s: State, k: string) => Object.entries(s.days[k]?.done || {}).map(([id, x]) => `${id} ${x[0]} ${x[1]}`).sort();
const tick = (id: string, on = true) => (s: State) => tickTask(s, findTask(s, id)!.x, on ? T : undefined);
test('Two devices offline finish different tasks: the day keeps both, also when they meet the next day', () => {
  const v = new Server(), a = new Dev(v), b = new Dev(v);
  a.do(1, (s) => { s.projects.items = [{ id: 'p', name: 'Site', tasks: ['t', 'u', 'w'].map((id) => ({ id, t: id.toUpperCase(), list: 'today', min: 25 })) }]; }); a.sync(); b.sync();
  a.do(10, tick('t')); b.do(11, tick('u')); b.do(12, tick('w'));
  a.sync(); b.do(13, tick('w', false)); // unticked again the same day
  a.roll(N); b.roll(N); b.sync(); a.sync(); b.sync(); same(a.s, b.s);
  assert.deepEqual(doneOf(a.s, T), ['t T Site', 'u U Site']); assert.deepEqual(a.s.projects.items[0].tasks.map((x) => x.id), ['w']);
  assert.equal(unsent(a.recs) || unsent(b.recs), false);
});
test('Unticked on the other device the same day: gone on both', () => {
  const v = new Server(), a = new Dev(v), b = new Dev(v);
  a.do(1, (s) => Object.assign(s, full())); a.sync(); b.sync(); assert.deepEqual(doneOf(b.s, T), ['u Logo Site']);
  b.do(5, tick('u', false)); b.sync(); a.sync(); assert.deepEqual(doneOf(a.s, T), []); same(a.s, b.s);
  a.roll(N); a.sync(); assert.deepEqual(doneOf(a.s, T), []);
});
test('Old finished tasks come back once, also those of a device that stays on an older version', () => {
  const v = new Server(), a = new Dev(v), b = new Dev(v);
  a.do(1, (s) => Object.assign(s, full())); a.do(2, tick('t')); a.sync(); old(v); // what 2.13 leaves online
  b.today = N; for (const d in v.docs) merge(b.recs, d, v.docs[d]);
  b.s = build(b.recs, freshState(), N); for (const k in b.s.days) delete b.s.days[k].done; // the save as 2.13 made it
  assert.equal(lateDone(b.s, b.recs, N), true); assert.deepEqual(doneOf(b.s, T), ['t Intro Site', 'u Logo Site']); assert.equal(lateDone(b.s, b.recs, N), false);
  track(b.s, b.recs, N, 50); b.push(); const c = new Dev(v); c.today = N; c.sync(); assert.deepEqual(doneOf(c.s, T), doneOf(b.s, T)); assert.equal(unsent(c.recs), false);
  b.do(60, (s) => { s.projects.items = []; }); b.sync(); c.sync(); assert.equal(doneOf(c.s, T).length, 2, 'the project is deleted later: its history stays'); same(b.s, c.s);
});
test('First sign-in: the history of both is put together, the same task once', () => {
  const v = new Server(), a = new Dev(v); a.do(1, (s) => Object.assign(s, full())); a.sync(); a.roll(N); a.sync();
  const mine = raw(); mine.projects.items = [{ id: 'P2', name: 'site', tasks: [{ id: 'x1', t: 'logo', list: 'today', min: 25, doneOn: T }, { id: 'x2', t: 'Font', list: 'today', min: 25, doneOn: T }] }]; newDay(mine, N);
  const recs: Recs = {}; for (const d in v.docs) merge(recs, d, v.docs[d]);
  const { s } = combine(mine, recs, N, true, () => 'z'); assert.deepEqual(doneOf(s, T).map((x) => x.slice(0, 2)), ['u ', 'x2']);
});

// two devices that share the same start
const pair = (f?: (s: State) => void) => { const sv: Server = new Server(), a = new Dev(sv), b = new Dev(sv); a.do(1000, (s) => { Object.assign(s, full()); f?.(s); }); a.push(); b.pull(); b.push(); return { a, b }; };

test('Ticked on the phone in the evening: a laptop that wakes up the next day keeps the day as it was', () => {
  const { a: lap, b: ph } = pair((s) => { s.days[T].items[2] = { t: 'Intro', d: false, from: 't' }; });
  ph.do(2000, (s) => { tickSlot(s, T, 0, true); tickSlot(s, T, 2, true); }); ph.push();
  lap.now = 9000; lap.roll(N); lap.sync(); ph.now = 9500; ph.roll(N); ph.sync(); lap.sync();
  for (const d of [lap, ph]) { assert.ok(d.s.days[T].items.every((x) => x.d)); assert.ok(!d.s.days[T].done?.t); assert.ok(d.s.days[T].items.every((x) => !x.from)); }
  same(lap.s, ph.s);
});
test('One device is already past midnight: the other keeps its links', () => {
  const { a, b } = pair(); a.now = 5000; a.roll(N); a.sync(); b.sync();
  assert.equal(b.s.days[T].items[0].from, 'b'); assert.equal(b.s.blocks.find((x) => x.id === 'B')!.from, 'b');
  b.do(6000, (s) => { s.blocks.find((x) => x.id === 'B')!.day = N; }); b.sync(); a.sync();
  assert.equal(a.s.blocks.find((x) => x.id === 'B')!.from, 'b');
});
test('A fresh day, written on two devices: every priority stays', () => {
  const { a, b } = pair(); for (const d of [a, b]) { d.now = 3000; d.roll(N); d.sync(); }
  const put = (d: Dev, now: number, i: number, t: string) => d.do(now, (s) => { (s.days[N] ||= blankDay()).items[i] = { t, d: false }; });
  put(a, 4000, 0, 'One'); put(a, 4100, 1, 'Two'); put(b, 5000, 2, 'Three'); b.sync(); a.sync(); b.sync();
  assert.deepEqual(a.s.days[N].items.map((x) => x.t), ['One', 'Two', 'Three']); same(a.s, b.s);
  a.do(6000, (s) => { s.days[N].items[0] = { t: '', d: false }; }); a.sync(); b.sync(); assert.equal(b.s.days[N].items[0].t, ''); // emptied is a change
});
test('Two devices finish different Backlog tasks and meet the next day: the day has both', () => {
  const { a, b } = pair((s) => { s.backlog.push({ id: 'e', t: 'Bike' }); });
  const tick = (d: Dev, now: number, id: string) => d.do(now, (s) => { tickTask(s, findTask(s, id)!.x, T); syncDayBacklog(s, T); });
  tick(a, 2000, 'c'); tick(b, 2100, 'e');
  for (const d of [a, b]) { d.now = 9000; d.roll(N); } a.sync(); b.sync(); a.sync();
  assert.deepEqual(a.s.days[T].bonus!.map((x) => x.t).sort(), ['Bike', 'Photos']); same(a.s, b.s);
  assert.equal(track(a.s, a.recs, N, 9999), 0);
});
test('Undo of a deleted project keeps what another device added to it meanwhile', () => {
  const { a, b } = pair(), old = clone(a.s.projects.items[0]);
  a.do(2000, (s) => { s.projects.items = []; }); b.do(2100, (s) => { s.projects.items[0].tasks.push({ id: 'new', t: 'Fonts', list: 'today', min: 25 }); });
  b.sync(); a.sync(); b.sync(); assert.equal(a.s.projects.items.length, 0);
  a.s.projects.items.push(old); assert.ok(lateTasks(a.s, a.recs, T)); a.do(3000, () => {}); a.sync(); b.sync();
  assert.ok(findTask(a.s, 'new') && findTask(a.s, 't')); same(a.s, b.s); assert.ok(!lateTasks(a.s, a.recs, T));
});
test('Deleted here, later given another place there: it stays. Deleted last: it goes, even with a wrong clock', () => {
  const { a, b } = pair(); a.do(2000, (s) => { remove(s, T, 'c', -1); });
  b.do(3000, (s) => { place(s, T, 'c', -1, { t: 'Photos', home: 'p', list: 'today', min: 25, on: false }); }); b.sync(); a.sync(); b.sync();
  assert.equal(findTask(a.s, 'c')?.home, 'p'); same(a.s, b.s);
  b.skew = 1e6; b.do(4000, (s) => { place(s, T, 'c', -1, { t: 'Photos', home: BACKLOG, list: 'today', min: 25, on: false }); }); b.sync(); a.sync();
  a.do(5000, (s) => { remove(s, T, 'c', -1); }); a.sync(); b.sync(); assert.ok(!findTask(a.s, 'c') && !findTask(b.s, 'c')); same(a.s, b.s);
});
