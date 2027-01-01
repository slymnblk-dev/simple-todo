// Desktop: the same app in a wide browser window. A small window, and every phone, keeps the phone layout.
import { useEffect, useRef, useState } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

export const WEB = Platform.OS === 'web';
export const SIDEBAR = 232, EDGE = 14, PAD = 44; // the named menu, the gap around the page's panel, and the room inside it
export function useWide() { const { width } = useWindowDimensions(); return WEB && width >= 1080; }
// A window too small for the desktop layout but bigger than a phone: phone layout in a centred column, sheets as small windows
export function useRoomy() { const { width } = useWindowDimensions(); return WEB && width >= 640; }

// Mouse over something: [hovered, props for the View]
export function useHover(): [boolean, object] {
  const [on, set] = useState(false);
  return [on, WEB ? { onMouseEnter: () => set(true), onMouseLeave: () => set(false) } : {}];
}

// Web: while a window is open, the Tab key and screen readers stay out of what lies behind it. Afterwards the focus goes back to where it was
export function useBehind(ids: string[], on: boolean) {
  useEffect(() => {
    if (!WEB || !on) return;
    const doc = (globalThis as any).document, was = doc.activeElement, els = ids.map((id) => doc.getElementById(id)).filter(Boolean);
    els.forEach((x) => { x.inert = true; });
    return () => { els.forEach((x) => { x.inert = false; }); if (was !== doc.body && was?.isConnected && !els.some((x) => x.contains(doc.activeElement))) was.focus({ preventScroll: true }); };
  }, [on]);
}

// Keyboard shortcuts (web only). Return true when the key was used. Typing in a field only passes Escape on.
// Listens before the page does: text fields keep their key presses to themselves.
type Key = { key: string; target: any; metaKey: boolean; ctrlKey: boolean; altKey: boolean; repeat: boolean; defaultPrevented: boolean; preventDefault: () => void };
// The screen opened last gets the key first; when it has no use for it, the one below does.
const stack: { current: (key: string) => boolean | void }[] = [];
if (WEB) (globalThis as any).document?.addEventListener('keydown', (e: Key) => {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  const tag = e.target?.tagName, field = tag === 'INPUT' || tag === 'TEXTAREA', button = e.target?.getAttribute?.('role') || tag === 'BUTTON';
  // the browser only knows Space on real buttons
  if (e.key === ' ' && /^(checkbox|switch|radio|tab)$/.test(String(button))) { e.preventDefault(); e.target.click(); return; }
  if (e.key !== 'Escape' && (field || (button && (e.key === 'Enter' || e.key === ' ')))) return;
  for (const f of stack.slice().reverse()) if (f.current(e.key)) { e.preventDefault(); return; }
}, true);
export function useKeys(fn: (key: string) => boolean | void, on = true) {
  const f = useRef(fn); f.current = fn;
  useEffect(() => {
    if (!WEB || !on) return;
    stack.push(f);
    return () => { stack.splice(stack.indexOf(f), 1); };
  }, [on]);
}
