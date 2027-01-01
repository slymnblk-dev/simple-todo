// Desktop: the menu with names. Settings › Hide the menu: the page takes the whole window, and the menu slides over it
// while the mouse is at the left edge (or when the small line there is clicked, or reached with the Tab key).
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { goTab, useNav, type Tab } from '../nav';
import { useGrow } from '../store';
import { Ico } from '../ui';
import { C, F, ICON } from '../theme';
import { SIDEBAR, useHover } from '../wide';
import { Face } from '../screens/Profile';

const NAMES: Record<Tab, string> = { today: 'Today', blocks: 'Time blocks', projects: 'Projects', habits: 'Habits', garden: 'Garden', backlog: 'Backlog', profile: 'Profile' };
const LEFT = 350, TAPPED = 2000; // how long it stays after the mouse left, and after a click or the Tab key

export default function Sidebar({ tabs, covered }: { tabs: Tab[]; covered: boolean }) {
  const { s } = useGrow(), hide = s.settings.hideMenu;
  const [open, setOpen] = useState(false), x = useRef(new Animated.Value(hide ? 1 : 0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), over = useRef(false), still = useRef(false);
  const show = () => { if (!hide) return; clearTimeout(timer.current); setOpen(true); if (!over.current) leave(TAPPED); };
  const leave = (ms: number) => { clearTimeout(timer.current); timer.current = setTimeout(() => setOpen(false), ms); };
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then((v) => { still.current = v; }).catch(() => {}); return () => clearTimeout(timer.current); }, []);
  useEffect(() => { if (!hide) { clearTimeout(timer.current); setOpen(false); } }, [hide]);
  useEffect(() => {
    const go = Animated.timing(x, { toValue: hide && !open ? 1 : 0, duration: still.current ? 0 : open ? 180 : 240, easing: Easing.out(Easing.quad), useNativeDriver: false });
    go.start(); return () => go.stop();
  }, [hide, open]);
  const hover = { onMouseEnter: () => { over.current = true; show(); }, onMouseLeave: () => { over.current = false; if (hide) leave(LEFT); } };
  return (
    <View {...hover} style={[b.box, hide && !open && { width: 22 }]} importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}>
      {hide ? <Pressable style={b.wake} onPress={show} focusable={false} accessibilityRole="button" accessibilityLabel="Show the menu"><View style={b.line} /></Pressable> : null}
      <Animated.View style={[b.bar, hide && b.floating, { transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, -SIDEBAR - 40] }) }] }]} accessibilityRole="tablist">
        <Text style={b.grow}>Grow</Text>
        {tabs.map((t) => <Item key={t} t={t} onFocus={show} onPress={() => { goTab(t); show(); }} />)}
      </Animated.View>
    </View>
  );
}
function Item({ t, onPress, onFocus }: { t: Tab; onPress: () => void; onFocus: () => void }) {
  const { tab } = useNav(), { s } = useGrow(), [hover, hoverProps] = useHover(), on = tab === t, me = t === 'profile', color = on ? C.ink : hover ? C.soft : C.mut;
  return (
    <Pressable {...hoverProps} style={[b.item, me && { marginTop: 'auto', paddingLeft: 7 }, on ? { backgroundColor: C.cardOn } : hover && { backgroundColor: C.panel }]} onPress={onPress} onFocus={onFocus} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={NAMES[t]}>
      {me ? <Face size={36} /> : <Ico d={ICON[t]} size={23} color={color} w={1.7} />}
      <Text style={[b.name, { color }, on && { fontFamily: F.semi }]} numberOfLines={1}>{me ? s.name.trim() || 'Profile' : NAMES[t]}</Text>
    </Pressable>
  );
}

const b = StyleSheet.create({
  box: { position: 'absolute', left: 0, top: 0, bottom: 0, width: SIDEBAR, zIndex: 10 },
  bar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: SIDEBAR, paddingTop: 30, paddingBottom: 22, paddingHorizontal: 20, gap: 4 },
  floating: { backgroundColor: C.bg, shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 30, shadowOffset: { width: 8, height: 0 } },
  grow: { fontFamily: F.display, fontSize: 25, lineHeight: 32, letterSpacing: -0.8, color: C.ink, marginBottom: 14, marginLeft: 14 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, height: 46, paddingHorizontal: 14, borderRadius: 12 },
  name: { flex: 1, fontFamily: F.body, fontSize: 16 },
  wake: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 22, alignItems: 'center', justifyContent: 'center' },
  line: { width: 4, height: 52, borderRadius: 2, backgroundColor: C.faint },
});
