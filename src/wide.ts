// Desktop: the same app in a wide browser window. A small window, and every phone, keeps the phone layout.
import { useEffect, useState } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

export const WEB = Platform.OS === 'web';
export const RAIL = 88, SIDE = 40, END = 88; // icon rail, and the room left and right of a page
export function useWide() { const { width } = useWindowDimensions(); return WEB && width >= 1080; }
// A window too small for the desktop layout but bigger than a phone: phone layout in a centred column, sheets as small windows
export function useRoomy() { const { width } = useWindowDimensions(); return WEB && width >= 640; }

// Mouse over something: [hovered, props for the View]
export function useHover(): [boolean, object] {
  const [on, set] = useState(false);
  return [on, WEB ? { onMouseEnter: () => set(true), onMouseLeave: () => set(false) } : {}];
}

// Keyboard shortcuts (web only). Return true when the key was used. Typing in a field only passes Escape on.
// Listens before the page does: text fields keep their key presses to themselves.
type Key = { key: string; target: any; metaKey: boolean; ctrlKey: boolean; altKey: boolean; repeat: boolean; defaultPrevented: boolean; preventDefault: () => void };
export function useKeys(fn: (key: string) => boolean | void, on = true) {
  useEffect(() => {
    if (!WEB || !on) return;
    const doc = (globalThis as any).document;
    const h = (e: Key) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const tag = e.target?.tagName, field = tag === 'INPUT' || tag === 'TEXTAREA', button = e.target?.getAttribute?.('role') || tag === 'BUTTON';
      if (e.key !== 'Escape' && (field || (button && (e.key === 'Enter' || e.key === ' ')))) return;
      if (fn(e.key)) e.preventDefault();
    };
    doc.addEventListener('keydown', h, true);
    return () => doc.removeEventListener('keydown', h, true);
  });
}
