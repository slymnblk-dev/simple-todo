/* One JSON blob in AsyncStorage, kept in memory. Screens read it with useGrow() and change it
   with update(); every change saves and re-renders. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { pruneProjects } from './projectLogic';
import { settle, unlinkPast } from './moves';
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
  pruneBacklog(s, todayKey); pruneProjects(s.projects, todayKey); unlinkPast(s, todayKey); settle(s, todayKey); state = s;
  return true;
}
export async function loadState() {
  let raw: string | null = null;
  for (let i = 0; i < 3; i++) { try { raw = await AsyncStorage.getItem(KEY); break; } catch (e) { await new Promise((r) => setTimeout(r, 200)); } }
  // a save that can't be read is put aside, never written over
  if (!open(raw) && raw) await AsyncStorage.setItem(KEY + '.damaged', raw).catch(() => {});
  emit();
}

let saveT: ReturnType<typeof setTimeout> | undefined;
// Saves right away what is still waiting (the app goes to the background or closes)
export function saveNow() {
  if (!saveT) return;
  clearTimeout(saveT); saveT = undefined;
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
}
const save = () => { clearTimeout(saveT); saveT = setTimeout(saveNow, 150); };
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
  todayKey = k; pruneBacklog(state, k); pruneProjects(state.projects, k); unlinkPast(state, k); save(); emit(); return true;
}

const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
export function useGrow() {
  useSyncExternalStore(subscribe, () => version);
  return { s: state, today: todayKey };
}
