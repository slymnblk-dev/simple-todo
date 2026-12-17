/* One JSON blob in AsyncStorage, kept in memory. Screens read it with useGrow() and change it
   with update(); every change saves and re-renders. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { freshState, keyOf, DEFAULT_SETTINGS, type State } from './logic';

const KEY = 'grow.v1';
let state: State = freshState();
let todayKey = keyOf(new Date());
let version = 0;
const listeners = new Set<() => void>();
const emit = () => { version++; listeners.forEach((l) => l()); };

export async function loadState() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const s = raw ? JSON.parse(raw) : null;
    if (s && s.days) {
      state = { ...freshState(), ...s, settings: { ...DEFAULT_SETTINGS, ...s.settings }, habits: { items: s.habits?.items || [] }, ui: s.ui || {} };
    }
  } catch (e) {}
  emit();
}

let saveT: ReturnType<typeof setTimeout> | undefined;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {}); }, 150); };

export function update(fn: (s: State) => void) { fn(state); save(); emit(); }
export const getState = () => state;
export const getToday = () => todayKey;

// Day rollover: returns true when the date changed
export function checkDay() {
  const k = keyOf(new Date());
  if (k === todayKey) return false;
  todayKey = k; emit(); return true;
}

const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
export function useGrow() {
  useSyncExternalStore(subscribe, () => version);
  return { s: state, today: todayKey };
}
