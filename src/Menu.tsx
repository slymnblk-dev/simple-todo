// The menu: a bar at the bottom of the phone, a row of icons on the left of a desktop window.
// Settings › Hide the menu. Line: after 2 seconds only a small line is left, a tap opens it. Scroll: it leaves as you scroll down and comes back as you scroll up.
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { goTab, useNav, type Tab } from './nav';
import { useGrow } from './store';
import { C, ICON } from './theme';
import { RAIL, useRoomy, useWide, WEB } from './wide';

const SECONDS = 2;
const MOUSE = WEB && !!(globalThis as any).matchMedia?.('(hover: hover)').matches; // a finger also sends "mouse over", just before its tap
// The page reports every scroll here. room: how far it can scroll at all
export type OnScroll = React.RefObject<((y: number, room: number) => void) | null>;

function useReader() { // with TalkBack on, the menu always stays
  const [on, set] = useState(false);
  useEffect(() => {
    if (WEB) return; // a browser can't tell; there the hidden buttons can still be reached and come back when they are
    AccessibilityInfo.isScreenReaderEnabled().then(set).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', set);
    return () => sub.remove();
  }, []);
  return on;
}

export default function Menu({ tabs, covered, scroll }: { tabs: Tab[]; covered: boolean; scroll: OnScroll }) {
  const nav = useNav(), { s } = useGrow(), ins = useSafeAreaInsets(), wide = useWide(), roomy = useRoomy(), reader = useReader();
  const how = s.settings.hideMenu && !reader ? s.settings.menuHow : null;
  const [away, setAway] = useState(false), line = useRef(new Animated.Value(0)).current, slid = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), over = useRef(false), last = useRef(0), still = useRef(false);
  const show = () => {
    clearTimeout(timer.current); setAway(false);
    if (how === 'line' && !over.current) timer.current = setTimeout(() => setAway(true), SECONDS * 1000);
  };
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then((x) => { still.current = x; }).catch(() => {}); }, []);
  // another page, another choice, or back in the app: it shows first
  useEffect(() => { last.current = 0; show(); return () => clearTimeout(timer.current); }, [how, wide, nav.tabVisit, nav.settings, nav.picker, nav.backlog]);
  useEffect(() => { const sub = AppState.addEventListener('change', (x) => { if (x === 'active') show(); }); return () => sub.remove(); }, [how]);
  // Both ways stay connected to the views all the time. Android keeps the last look of a view that is let go, so switching ways would leave the icons invisible.
  useEffect(() => {
    const go = (x: Animated.Value, to: number, duration: number) => Animated.timing(x, { toValue: to, duration: still.current ? 0 : duration, easing: Easing.out(Easing.quad), useNativeDriver: !WEB });
    const move = Animated.parallel([go(line, how === 'line' && away ? 1 : 0, away ? 400 : 180), go(slid, how === 'scroll' && away ? 1 : 0, 240)]);
    move.start(); return () => move.stop();
  }, [away, how]);
  useEffect(() => {
    scroll.current = how !== 'scroll' ? null : (y, room) => {
      if (y <= 10 || room <= 40) { last.current = Math.max(0, y); setAway(false); return; } // at the top, or nothing left to scroll: never leave it hidden
      const at = Math.min(y, room); // a bounce at the end is not scrolling up
      if (Math.abs(at - last.current) < 8) return;
      if (!over.current) setAway(at > last.current);
      last.current = at;
    };
    return () => { scroll.current = null; };
  });

  const size = 79 + ins.bottom, gone = { opacity: line.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) };
  const slide = { transform: [wide ? { translateX: slid.interpolate({ inputRange: [0, 1], outputRange: [0, -RAIL] }) } : { translateY: slid.interpolate({ inputRange: [0, 1], outputRange: [0, size + 4] }) }] };
  const hover = wide && MOUSE && how ? { onMouseEnter: () => { over.current = true; show(); }, onMouseLeave: () => { over.current = false; show(); } } : null;
  return (
    <View {...hover} pointerEvents={wide ? 'auto' : 'box-none'} importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'} style={wide ? m.railBox : m.box}>
      <Animated.View pointerEvents={away ? 'none' : 'auto'} style={[wide ? m.rail : [m.nav, roomy && m.roomy, { paddingBottom: 10 + ins.bottom }], slide]}>
        {wide ? null : <Animated.View style={[m.edge, gone]} />}
        {tabs.map((t) => {
          const on = nav.tab === t || (t === 'today' && !wide && nav.tab === 'profile');
          return (
            <Animated.View key={t} style={[wide ? t === 'profile' && { marginTop: 'auto' } : { flex: 1 }, gone]}>
              <Pressable style={wide ? m.railBtn : m.btn} onPress={() => { goTab(t); show(); }} onFocus={how ? show : undefined} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t === 'blocks' ? 'Time blocks' : t[0].toUpperCase() + t.slice(1)}>
                <Svg width={30} height={30} viewBox="0 0 24 24" fill="none">
                  <Path d={ICON[t]} stroke={on ? C.ink : C.navOff} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
              </Pressable>
            </Animated.View>
          );
        })}
      </Animated.View>
      {how === 'line' && away ? ( // on top of the hidden icons: the first tap only opens the menu
        <Pressable style={wide ? m.wakeRail : [m.wake, { height: size }]} onPress={show} accessibilityRole="button" accessibilityLabel="Show the menu">
          <Animated.View style={[wide ? m.lineRail : m.line, { opacity: line }]} />
        </Pressable>
      ) : null}
    </View>
  );
}

const m = StyleSheet.create({
  box: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  nav: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: 9, paddingHorizontal: 10, backgroundColor: C.bg },
  roomy: { justifyContent: 'center', paddingHorizontal: '25%' },
  edge: { position: 'absolute', left: 0, right: 0, top: 0, height: 1, backgroundColor: C.line },
  btn: { height: 60, alignItems: 'center', justifyContent: 'center' },
  wake: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingTop: 37 },
  line: { width: 44, height: 3, borderRadius: 2, backgroundColor: C.navOff },
  // desktop
  railBox: { position: 'absolute', left: 0, top: 0, bottom: 0, width: RAIL },
  rail: { flex: 1, paddingVertical: 28, alignItems: 'center', gap: 14 },
  railBtn: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  wakeRail: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  lineRail: { width: 3, height: 44, borderRadius: 2, backgroundColor: C.navOff },
});
