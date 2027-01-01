// Which tab is showing and which overlays are open. Kept apart from the saved data.
import { useSyncExternalStore } from 'react';
import type { PList } from './projectLogic';
import type { Fresh } from './goals';

export type Tab = 'today' | 'blocks' | 'projects' | 'habits' | 'garden' | 'backlog' | 'profile'; // garden: the Progress page (its old name, which synced settings still use). backlog: only desktop, the phone has it under Profile
export const NAMES: Record<Tab, string> = { today: 'Today', blocks: 'Time blocks', projects: 'Projects', habits: 'Habits', garden: 'Progress', backlog: 'Backlog', profile: 'Profile' };
export type PView = 'overview' | 'calendar' | 'finished';
export type Nav = {
  tab: Tab;
  win: boolean;
  recap: string | null;      // Monday of the week to recap
  detail: string | null;     // habit id
  sheet: { id: string | null } | null; // null id = new habit
  settings: boolean;         // Profile › Settings page
  backlog: boolean;          // Profile › Backlog page
  picker: boolean;           // Projects › all projects
  plist: PList;              // Projects: which list is showing
  pview: PView;              // Progress: which view is showing
  task: { id: string | null; slot?: number } | null; // task window: null id = new; slot = opened from Today's three
  project: { id: string | null } | null; // project sheet, null id = new
  block: { id: string | null; day?: string; at?: number } | null; // time block window: null id = new, at this day and time
  outreach: boolean;         // window to add outreach to a weekly goal
  fresh: Fresh | null;       // weekly goal: what was added since the page opened
  photo: boolean;            // window to change your photo
  ask: 'out' | 'delete' | null; // account: the question on screen
  bonusFocus: number;        // bumps to focus the first empty bonus row
  tabVisit: number;          // bumps on every tab change (scroll to top, replay the week bar)
};
const START: Nav = { tab: 'today', win: false, recap: null, detail: null, sheet: null, settings: false, backlog: false, picker: false, plist: 'today', pview: 'overview', task: null, project: null, block: null, outreach: false, fresh: null, photo: false, ask: null, bonusFocus: 0, tabVisit: 0 };
export const plan: { day?: string } = {}; // desktop, Time blocks: the day a new block goes to when it isn't today
let nav = START;
const ls = new Set<() => void>();
export function setNav(p: Partial<Nav>) { nav = { ...nav, ...p }; ls.forEach((l) => l()); }
export function goTab(tab: Tab) { setNav({ tab, settings: false, backlog: false, picker: false, plist: 'today', pview: 'overview', ask: null, tabVisit: nav.tabVisit + 1 }); }
export function closeAll() { setNav({ ...START, tabVisit: nav.tabVisit + 1 }); }
export const getNav = () => nav;
export function useNav() { return useSyncExternalStore((l) => { ls.add(l); return () => ls.delete(l); }, () => nav); }

// Android back: close the top overlay, then Settings, then go to Today; false = let the app exit
export function back() {
  if (nav.ask) { setNav({ ask: null }); return true; }
  if (nav.recap) { setNav({ recap: null }); return true; }
  if (nav.sheet) { setNav({ sheet: null }); return true; }
  if (nav.detail) { setNav({ detail: null }); return true; }
  if (nav.win) { setNav({ win: false }); return true; }
  if (nav.task) { setNav({ task: null }); return true; }
  if (nav.project) { setNav({ project: null }); return true; }
  if (nav.block) { setNav({ block: null }); return true; }
  if (nav.outreach) { setNav({ outreach: false }); return true; }
  if (nav.photo) { setNav({ photo: false }); return true; }
  if (nav.picker) { setNav({ picker: false }); return true; }
  if (nav.settings) { setNav({ settings: false }); return true; }
  if (nav.backlog) { setNav({ backlog: false }); return true; }
  if (nav.tab !== 'today') { goTab('today'); return true; }
  return false;
}
