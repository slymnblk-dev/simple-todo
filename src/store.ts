/* One JSON blob in AsyncStorage, kept in memory. Screens read it with useGrow() and change it
   with update(); every change saves and re-renders. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { pruneProjects } from './projectLogic';
import { settle, unlinkPast } from './moves';
import { pruneBlocks } from './blockLogic';
import { freshState, keyOf, pruneBacklog, readState, type State } from './logic';

const KEY = 'grow.v1';
let state: State = freshState();
let todayKey = keyOf(new Date());
let version = 0;
const listeners = new Set<() => void>();
const emit = () => { version++; listeners.forEach((l) => l()); };

function open(raw: string | null) {
  let s: State | null = null;
  try { s = readState(JSON.parse(raw || 'null'), todayKey); } catch (e) {}
  if (!s) return false;
  pruneBacklog(s, todayKey); pruneProjects(s.projects, todayKey); unlinkPast(s, todayKey); pruneBlocks(s, todayKey); settle(s, todayKey); state = s;
  return true;
}
// False when there was nothing (readable) to load. 'failed' when the phone didn't answer: then nothing may be written, the save is still there
export async function loadState(): Promise<boolean | 'failed'> {
  let raw: string | null | undefined;
  for (let i = 0; i < 3; i++) { try { raw = await AsyncStorage.getItem(KEY); break; } catch (e) { await new Promise((r) => setTimeout(r, 200)); } }
  if (raw === undefined) return 'failed';
  // a save that can't be understood is put aside, never written over
  const found = open(raw);
  if (!found && raw) { try { await AsyncStorage.setItem(KEY + '.damaged', raw); } catch (e) { return 'failed'; } }
  emit();
  return found;
}

let saveT: ReturnType<typeof setTimeout> | undefined, dirty = false;
// Saves right away what is still waiting (the app goes to the background or closes)
// False when it didn't work (storage full): tried again every few seconds
let saving: Promise<boolean> = Promise.resolve(true);
export function saveNow(): Promise<boolean> {
  clearTimeout(saveT);
  if (dirty) {
    dirty = false;
    saving = AsyncStorage.setItem(KEY, JSON.stringify(state)).then(() => true, () => { if (!dirty) { dirty = true; saveT = setTimeout(saveNow, 5000); } return false; });
  }
  return saving;
}
const save = () => { dirty = true; clearTimeout(saveT); saveT = setTimeout(saveNow, 150); };
// What another device changed (sync.ts), or a clean start after signing out
export function replaceState(s: State) { state = s; save(); emit(); }
AppState.addEventListener('change', (v) => { if (v !== 'active') saveNow(); });
if (Platform.OS === 'web') {
  const win = globalThis as any;
  win.addEventListener?.('pagehide', saveNow);
  // Grow open in two tabs: what one saves, the other shows
  win.addEventListener?.('storage', (e: { key: string | null; newValue: string | null }) => { if (e.key === KEY && open(e.newValue)) emit(); });
}

export function update(fn: (s: State) => void) { fn(state); settle(state, todayKey); save(); emit(); }
export const getState = () => state;
export const getToday = () => todayKey;

// Day rollover: returns true when the date changed
export function checkDay() {
  const k = keyOf(new Date());
  if (k === todayKey) return false;
  todayKey = k; pruneBacklog(state, k); pruneProjects(state.projects, k); unlinkPast(state, k); pruneBlocks(state, k); save(); emit(); return true;
}

export const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
export function useGrow() {
  useSyncExternalStore(subscribe, () => version);
  return { s: state, today: todayKey };
}
