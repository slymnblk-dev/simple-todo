// Which tab is showing and which overlays are open. Kept apart from the saved data.
import { useSyncExternalStore } from 'react';

export type Tab = 'today' | 'habits' | 'garden' | 'profile';
export type Nav = {
  tab: Tab;
  win: boolean;
  recap: string | null;      // Monday of the week to recap
  detail: string | null;     // habit id
  sheet: { id: string | null } | null; // null id = new habit
  settings: boolean;         // Profile › Settings page
  backlog: boolean;          // Profile › Backlog page
  bonusFocus: number;        // bumps to focus the first empty bonus row
  tabVisit: number;          // bumps on every tab change (scroll to top, replay the week bar)
};
let nav: Nav = { tab: 'today', win: false, recap: null, detail: null, sheet: null, settings: false, backlog: false, bonusFocus: 0, tabVisit: 0 };
const ls = new Set<() => void>();
export function setNav(p: Partial<Nav>) { nav = { ...nav, ...p }; ls.forEach((l) => l()); }
export function goTab(tab: Tab) { setNav({ tab, settings: false, backlog: false, tabVisit: nav.tabVisit + 1 }); }
export const getNav = () => nav;
export function useNav() { return useSyncExternalStore((l) => { ls.add(l); return () => ls.delete(l); }, () => nav); }

// Android back: close the top overlay, then Settings, then go to Today; false = let the app exit
export function back() {
  if (nav.recap) { setNav({ recap: null }); return true; }
  if (nav.sheet) { setNav({ sheet: null }); return true; }
  if (nav.detail) { setNav({ detail: null }); return true; }
  if (nav.win) { setNav({ win: false }); return true; }
  if (nav.settings) { setNav({ settings: false }); return true; }
  if (nav.backlog) { setNav({ backlog: false }); return true; }
  if (nav.tab !== 'today') { goTab('today'); return true; }
  return false;
}
