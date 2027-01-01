/* Sync: keeps this device and the account the same. Off until someone signs in.
   Your tasks are always saved on the device first (store.ts); this watches what changed, sends it, and takes in what
   other devices changed. What can't be sent yet is remembered, also after closing the app. The rules are in syncLogic.ts. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import * as cloud from './cloud';
import { freshState } from './logic';
import { getState, getToday, replaceState, saveNow, subscribe, update } from './store';
import { build, combine, lateBlocks, lateDone, lateGoals, latePhoto, lateTasks, merge, outbox, resend, sent, track, unsent, type Recs } from './syncLogic';
import { newId } from './tasks';
import { toast } from './ui';

const WEB = Platform.OS === 'web', KEY = 'grow.sync';
// joined: this device's tasks and the account's have been put together once
type Meta = { uid: string; email: string; on: boolean; joined: boolean; until: number };
const NOBODY: Meta = { uid: '', email: '', on: false, joined: false, until: 0 };
let meta = NOBODY, recs: Recs = {};

/* ───────── What the screens show ───────── */
export type SyncView = { on: boolean; email: string; busy: boolean; state: 'synced' | 'syncing' | 'offline' | 'trouble'; waiting: boolean };
let live = false, busy = false, trouble = false, view: SyncView = { on: false, email: '', busy: false, state: 'offline', waiting: false };
const ls = new Set<() => void>();
function show() {
  const waiting = meta.on && unsent(recs);
  const v: SyncView = { on: meta.on, email: meta.email, busy, waiting, state: trouble ? 'trouble' : !live ? 'offline' : !meta.joined || waiting ? 'syncing' : 'synced' };
  if (JSON.stringify(v) === JSON.stringify(view)) return;
  view = v; ls.forEach((l) => l());
}
export const useSync = () => useSyncExternalStore((l) => { ls.add(l); return () => { ls.delete(l); }; }, () => view);

/* ───────── Kept on the device ───────── */
// In a few parts (one per year of days), because a phone can't read very long pieces back
const part = (doc: string) => (doc.startsWith('d_') ? doc.slice(0, 6) : doc.slice(0, 2));
const parts = new Map<string, string>(); // what is saved now
let writing: Promise<unknown> = Promise.resolve(), keepT: ReturnType<typeof setTimeout> | undefined;
function keep() {
  const by: Record<string, Recs> = {};
  for (const d in recs) (by[part(d)] ||= {})[d] = recs[d];
  const put: [string, string][] = [], drop: string[] = [];
  for (const k in by) { const j = JSON.stringify(by[k]); if (parts.get(k) !== j) { parts.set(k, j); put.push([`${KEY}.${k}`, j]); } }
  for (const k of [...parts.keys()]) if (!by[k]) { parts.delete(k); drop.push(`${KEY}.${k}`); }
  put.push([KEY, JSON.stringify({ ...meta, parts: [...parts.keys()] })]);
  const saved = saveNow(); // your tasks first: the other way round, closing the app in between could undo what just came in
  writing = writing.then(() => saved).then((ok) => { if (!ok) throw new Error('not saved'); return AsyncStorage.multiSet(put); }).then(() => (drop.length ? AsyncStorage.multiRemove(drop) : undefined)).catch(() => {
    // storage is full: the records may not get ahead of the tasks, or what's missing would count as deleted. Try both again later.
    [...put.map(([k]) => k), ...drop].forEach((k) => { if (k !== KEY) parts.set(k.slice(KEY.length + 1), ''); });
    clearTimeout(keepT); keepT = setTimeout(() => { if (lead) keep(); }, 6000);
  });
  show();
  return writing;
}
async function read() {
  meta = NOBODY; recs = {}; parts.clear(); clearTimeout(keepT);
  try {
    const m = JSON.parse((await AsyncStorage.getItem(KEY)) || 'null'); if (!m?.uid) return;
    meta = { uid: String(m.uid), email: String(m.email || ''), on: !!m.on, joined: !!m.joined, until: +m.until || 0 };
    try {
      for (const [k, j] of await AsyncStorage.multiGet((m.parts as string[]).map((k) => `${KEY}.${k}`))) { if (!j) throw new Error('missing'); Object.assign(recs, JSON.parse(j)); parts.set(k.slice(KEY.length + 1), j); }
    } catch (e) { meta = { ...meta, joined: false, until: 0 }; recs = {}; } // unreadable: put both together again from the start
  } catch (e) {}
}

/* ───────── Noticing changes and sending them ───────── */
let lead = !WEB; // with Grow open in two tabs, only the one used last syncs
let noteT: ReturnType<typeof setTimeout> | undefined, sendT: ReturnType<typeof setTimeout> | undefined, sending = 0, tries = 0, waitMs = 1000;
function note() {
  clearTimeout(noteT); noteT = undefined;
  if (!lead || !meta.uid || !meta.joined) return;
  if (lateTasks(getState(), recs, getToday())) { update(() => {}); clearTimeout(noteT); noteT = undefined; }
  if (track(getState(), recs, getToday(), Date.now())) { keep(); sendSoon(); }
}
const sendSoon = (ms = 900) => { clearTimeout(sendT); sendT = setTimeout(push, ms); };
async function push() {
  clearTimeout(sendT); sendT = undefined;
  if (sending || !lead || !meta.on || !meta.joined || !live) return; // offline: goes out once connected
  const l = outbox(recs), uid = meta.uid; if (!l.length) { show(); return; }
  const me = (sending = ++tries);
  const stamp = () => { mineAt.clear(); l.forEach((x) => mineAt.set(x.doc, Date.now())); };
  stamp();
  try { await cloud.send(uid, l); stamp(); trouble = false; waitMs = 1000; if (uid === meta.uid && lead && me === sending) { sent(recs, l); keep(); } }
  catch (e) { trouble = true; waitMs = Math.min(waitMs * 2, 300e3); }
  if (me !== sending) return; // signed out or started over meanwhile
  sending = 0; show();
  if (uid === meta.uid && unsent(recs)) sendSoon(trouble ? waitMs : 200);
}

/* ───────── Listening ───────── */
let stop: (() => void) | undefined, turn = 0;
function hush() { turn++; stop?.(); stop = undefined; live = false; sending = 0; clearTimeout(sendT); show(); }
async function hear() {
  hush();
  if (!meta.on || !lead) return;
  const mine = turn, again = () => { if (mine === turn) { trouble = true; hush(); setTimeout(() => { if (!stop && turn === mine + 1) hear(); }, 30e3); } };
  try {
    // two minutes of overlap: two devices can save at the very same moment
    const off = await cloud.listen(meta.uid, Math.max(0, meta.until - 120e3), (x) => { if (mine === turn) take(x); }, again);
    if (mine === turn) stop = off; else off();
  } catch (e) { again(); }
}
let checked = '';
const mineAt = new Map<string, number>(); // when this device last sent a record
const GONE = 'This account was deleted · your tasks are still here';
function take(x: cloud.Incoming) {
  // Only "Delete account" removes records. (Firebase also says it for a moment about what this device just sent.)
  if (x.removed.some((d) => !(Date.now() - (mineAt.get(d) || 0) < 30e3))) { // the account was just deleted on another device? Ask, and send nothing until that's clear
    hush(); const uid = meta.uid, t = turn;
    setTimeout(() => cloud.stillThere().then((yes) => { if (uid !== meta.uid || t !== turn) return; if (yes) hear(); else leave(GONE); }), 4000);
    return;
  }
  note(); // what was typed here a moment ago counts as newer
  let changed = false;
  for (const { doc, f } of x.docs) changed = merge(recs, doc, f) || changed;
  if (x.live) meta = { ...meta, until: Math.max(meta.until, x.until) };
  const was = live; live = x.live;
  if (live) trouble = false;
  if (!meta.joined) {
    if (!live) { show(); return; }
    const { s, moved } = combine(getState(), recs, getToday(), !WEB, newId);
    replaceState(s); meta = { ...meta, joined: true };
    if (moved) toast(`${moved} ${moved === 1 ? 'task' : 'tasks'} from today moved to your Backlog`);
    note();
  } else if (changed) replaceState(build(recs, getState(), getToday()));
  if (changed || x.docs.length || live !== was) keep();
  show();
  if (!live) return;
  if (checked === meta.uid) { if (unsent(recs)) sendSoon(200); return; }
  const uid = meta.uid;
  cloud.stillThere().then((yes) => { if (uid !== meta.uid || !meta.on) return; if (!yes) return leave(GONE); checked = uid; push(); });
}
// The account ended somewhere else: your tasks stay, sync stops
function leave(msg: string) { hush(); recs = {}; meta = NOBODY; checked = ''; keep(); toast(msg); cloud.signOut().catch(() => {}); }

/* ───────── Two tabs ───────── */
let asked = false;
function takeLead() {
  const locks = (globalThis as any).navigator?.locks;
  if (lead || asked) return Promise.resolve();
  if (!locks) { lead = true; return Promise.resolve(); }
  asked = true;
  return new Promise<void>((go) => {
    locks.request('grow-sync', { steal: true }, () => { asked = false; lead = true; go(); return new Promise(() => {}); }).catch(() => { asked = false; lead = false; hush(); go(); });
  });
}
async function comeBack() {
  if (lead) return;
  await takeLead(); if (!lead) return;
  await read(); show(); note(); watch();
}

/* ───────── Signing in and out ───────── */
let watched = false;
// Follows the account: signed out by Google or deleted elsewhere → sync stops, tasks stay
async function watch() {
  if (!meta.on) return;
  hear();
  if (watched) return; watched = true;
  try { await cloud.onPerson((p) => { if (meta.on && !busy && lead && p?.uid !== meta.uid) { meta = { ...meta, on: false }; hush(); keep(); toast('You were signed out · your tasks are still here'); } }); } catch (e) { watched = false; }
}
export const warmUp = () => { cloud.load().catch(() => {}); }; // so Google's window opens right at the tap
export async function signIn(): Promise<boolean> {
  if (busy) return false;
  busy = true; show();
  try {
    const p = await cloud.signIn(); if (!p) return false;
    await takeLead();
    if (p.uid !== meta.uid) { recs = {}; meta = { ...NOBODY }; checked = ''; }
    meta = { ...meta, uid: p.uid, email: p.email, on: true };
    trouble = false; note(); await keep(); watch();
    return true;
  } catch (e: any) {
    const c = String(e?.code || e?.message || '');
    toast(/network|offline|timeout/i.test(c) ? 'No internet · try again in a moment' : /popup-blocked/.test(c) ? 'Your browser blocked Google’s window · allow pop-ups for Grow' : `Google couldn’t sign you in · try again${c ? ` (${c.replace('auth/', '').slice(0, 40)})` : ''}`);
    return false;
  } finally { busy = false; show(); }
}
// clear: also take the tasks off this device
export async function signOut(clear: boolean) {
  if (busy) return;
  busy = true; note(); show();
  if (live) await Promise.race([push(), new Promise((r) => setTimeout(r, 3000))]);
  hush(); checked = '';
  try { await cloud.signOut(); } catch (e) {}
  // kept tasks remember the account: signing in again just goes on where it stopped
  if (clear) { meta = NOBODY; recs = {}; replaceState(freshState()); } else meta = { ...meta, on: false };
  await keep(); busy = false; show();
  toast(clear ? 'Signed out · this computer is empty' : 'Signed out · your tasks are still here');
}
export async function deleteAccount() {
  if (busy) return;
  const uid = meta.uid;
  busy = true; hush(); show();
  let done = false;
  // from here on what's online may be gone: if it stops halfway, everything goes back up
  const starting = () => { resend(recs); checked = ''; return keep(); };
  try { done = await cloud.deleteAccount(uid, starting); }
  catch (e: any) { toast(e?.code === 'auth/user-mismatch' ? `That’s another account · choose ${meta.email} to delete it` : 'Couldn’t delete your account · check your internet and try again'); }
  if (done) { meta = NOBODY; recs = {}; checked = ''; await keep(); toast('Account deleted · your tasks are still on this device'); }
  busy = false; show();
  if (!done) hear();
}

/* ───────── Start ───────── */
// Runs once, right after the saved tasks are loaded. found: there was a readable save.
export async function startSync(found: boolean) {
  await read();
  // the save on this device was lost or damaged: the synced copy fills it again (and nothing counts as deleted)
  if (!found && meta.joined && Object.keys(recs).length) replaceState(build(recs, getState(), getToday()));
  const photo = latePhoto(getState(), recs); if (photo) update((s) => { s.photo = photo; });
  if (lateGoals(getState(), recs)) update(() => {});
  if (lateBlocks(getState(), recs, getToday())) update(() => {});
  if (Object.keys(recs).length && lateDone(getState(), recs, getToday())) update(() => {});
  subscribe(() => { if (!noteT) noteT = setTimeout(note, 300); });
  if (WEB) {
    const w = globalThis as any;
    w.addEventListener?.('focus', comeBack);
    w.addEventListener?.('pagehide', () => { if (noteT) note(); });
    w.addEventListener?.('storage', (e: { key: string | null }) => { if (e.key === KEY && !lead) read().then(show); });
    await Promise.race([takeLead(), new Promise((r) => setTimeout(r, 500))]);
  }
  AppState.addEventListener('change', (v) => {
    if (v !== 'active') { if (noteT) note(); if (unsent(recs)) push(); return; }
    if (WEB) comeBack(); else if (meta.on && !live) cloud.retry().catch(() => {});
  });
  if (!WEB) setInterval(() => { if (AppState.currentState === 'active' && meta.on && !live && stop) cloud.retry().catch(() => {}); }, 15e3);
  note(); show(); watch();
}
