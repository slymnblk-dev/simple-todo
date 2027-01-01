// Desktop: the pieces every page is made of
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { WD } from '../logic';
import { useGrow } from '../store';
import { Ico, Weeks } from '../ui';
import { FillName } from '../screens/Projects';
import { focusSize } from '../screens/ProjectOverlays';
import { C, F, ICON } from '../theme';
import { EDGE, PAD, SIDEBAR, useHover } from '../wide';

// The top of every page: its name, a few words next to it, and what you can do on the right
export function Head({ title, sub, children }: { title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <View style={k.head}>
      {typeof title === 'string' ? <Text style={[k.title, { flexShrink: 0 }]} numberOfLines={1} accessibilityRole="header">{title}</Text> : title}
      <View style={[k.subBox, typeof sub === 'object' && { flexShrink: 0, flexBasis: 'auto' }]}>{typeof sub === 'string' ? <Text style={k.sub} numberOfLines={1}>{sub}</Text> : sub}</View>
      <View style={[k.right, typeof sub === 'object' && { flexShrink: 0 }]}>{children}</View>
    </View>
  );
}
// short: only the plus, where the window is narrow
export function AddBtn({ label, short, onPress }: { label: string; short?: boolean; onPress: () => void }) {
  const [hover, hoverProps] = useHover();
  return (
    <Pressable {...hoverProps} style={[k.add, short && k.addShort, hover && { backgroundColor: '#fff' }]} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <Ico d={ICON.plus} size={19} color={C.on} w={2.2} />{short ? null : <Text style={k.addT}>{label}</Text>}
    </Pressable>
  );
}
export function IconBtn({ d, label, off, onPress, size = 20 }: { d: string; label: string; off?: boolean; onPress: () => void; size?: number }) {
  const [hover, hoverProps] = useHover();
  return <Pressable {...hoverProps} style={[k.icon, hover && !off && { backgroundColor: C.cardOn }, off && { opacity: 0.3 }]} disabled={off} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}><Ico d={d} size={size} color={C.soft} w={2} /></Pressable>;
}
// A few views of one page, next to its name. With icons, only the chosen one is written out; the others say their name under the mouse
export function Pills<T extends string>({ value, options, tight, onChange }: { value: T; options: [T, string, string?][]; tight?: boolean; onChange: (v: T) => void }) {
  return <View style={k.pills} accessibilityRole="tablist">{options.map(([v, label, icon]) => <Pill key={v} on={v === value} label={label} icon={icon} tight={tight} onPress={() => onChange(v)} />)}</View>;
}
function Pill({ on, label, icon, tight, onPress }: { on: boolean; label: string; icon?: string; tight?: boolean; onPress: () => void }) {
  const [hover, hoverProps] = useHover();
  return <Pressable {...hoverProps} style={[k.pill, tight && { paddingHorizontal: 10 }, on ? { backgroundColor: C.cardOn } : hover && { backgroundColor: C.card }]} onPress={onPress} accessibilityRole="tab" aria-selected={on} accessibilityLabel={label}>
    {icon ? <Ico d={icon} size={18} color={on ? C.ink : hover ? C.soft : C.mut} /> : null}
    {on || !icon ? <Text style={[k.pillT, on && { fontFamily: F.semi, color: C.ink }]}>{label}</Text> : hover ? <View pointerEvents="none" style={k.tip}><Text style={k.tipT}>{label}</Text></View> : null}
  </Pressable>;
}
// A page in two halves: something big on the left, which stays while you scroll, and a list on the right
export function useRoom() {
  const { s } = useGrow(), { width, height } = useWindowDimensions(), tight = width < 1280;
  const page = Math.min(1800, width - (s.settings.hideMenu ? EDGE : SIDEBAR) - EDGE) - 2 * PAD, gap = tight ? 36 : 70, side = Math.round(Math.min(640, page * 0.42));
  return { page, gap, side, left: page - side - gap, high: Math.max(420, height - 164) };
}
export function Split({ children, right, top }: { children: React.ReactNode; right?: React.ReactNode; top?: boolean }) {
  const { gap, side, high } = useRoom();
  return (
    <View style={{ flexDirection: 'row', gap }}>
      <View style={[k.half, { minHeight: high }]}>{children}</View>
      {right ? <View style={{ width: side, minHeight: high, justifyContent: top ? 'flex-start' : 'center' }}>{right}</View> : null}
    </View>
  );
}
// Letters as big as fits, measured, so a word never breaks in two
let pen: { font: string; measureText: (t: string) => { width: number } } | null | undefined;
export function fit(text: string, big: number, w: number, h: number) {
  const z = focusSize(text, big, w, h);
  if (pen === undefined) pen = (globalThis as any).document?.createElement('canvas').getContext('2d') || null;
  if (!pen) return z;
  pen.font = `100px ${F.display}`;
  const widest = Math.max(...text.split(/\s/).map((x) => pen!.measureText(x).width / 100 - x.length * 0.04)) + 0.1; // in letters' heights, with the room FillName leaves at the end
  return Math.max(24, Math.min(z, Math.floor(w / widest)));
}
// The big words, as big as fits. alone: nothing stands next to them
export function Hero({ over, text, big = 150, share = null, quick, rest, alone, open, label, children }: { over?: string; text: string; big?: number; share?: number | null; quick?: boolean; rest?: string; alone?: boolean; open?: () => void; label?: string; children?: React.ReactNode }) {
  const { page, left, high } = useRoom(), name = <FillName text={text} share={share} quick={quick} rest={rest} size={fit(text, big, alone ? page : left, high - 170)} />;
  return (
    <>
      {over ? <Text style={k.over}>{over}</Text> : null}
      {open ? <Pressable style={k.hero} onPress={open} accessibilityRole="button" accessibilityLabel={label}>{name}</Pressable> : <View style={k.hero} accessibilityRole="header">{name}</View>}
      {children ? <View style={k.under}>{children}</View> : null}
    </>
  );
}
// A page with nothing in it yet
export const Empty = ({ over, text, btn, onPress }: { over: string; text: string; btn?: string; onPress?: () => void }) => <Split><Hero alone over={over} text={text}>{btn ? <MainBtn label={btn} onPress={onPress!} /> : null}</Hero></Split>;
export function MainBtn({ label, onPress }: { label: string; onPress: () => void }) {
  const [hover, hoverProps] = useHover();
  return <Pressable {...hoverProps} style={[k.main, hover && { backgroundColor: '#fff' }]} onPress={onPress} accessibilityRole="button"><Text style={k.mainT}>{label}</Text></Pressable>;
}
export const Card = ({ style, children }: { style?: StyleProp<ViewStyle>; children: React.ReactNode }) => <View style={[k.card, style]}>{children}</View>;
export const Num = ({ n, label, size = 64 }: { n: number; label: string; size?: number }) => (
  <View><Text allowFontScaling={false} numberOfLines={1} style={[k.num, { fontSize: size, lineHeight: size * 1.08, letterSpacing: -size * 0.04 }]}>{n}</Text><Text style={k.small}>{label}</Text></View>
);
// A month: its name, the letters of the days, and a cell for each day
export function Month({ name, cells, now, right }: { name: string; cells: React.ReactNode[]; now: number | null; right?: React.ReactNode }) {
  return (
    <Card style={k.month}>
      <View style={k.monthHead}><Text style={k.cardT}>{name}</Text>{right}</View>
      <View style={k.week}>{WD.map((d, i) => <Text key={i} style={[k.wd, i === now && { fontFamily: F.bold, color: C.ink }]}>{d}</Text>)}</View>
      <Weeks gap={5} cells={cells} />
    </Card>
  );
}
// Shows while the mouse is over its row, or when reached with the Tab key
export function HoverBtn({ shown, label, name, onPress, color }: { shown: boolean; label: string; name: string; onPress: () => void; color: string }) {
  const [foc, setFoc] = useState(false);
  return (
    <Pressable onPress={onPress} onFocus={() => setFoc(true)} onBlur={() => setFoc(false)} accessibilityRole="button" accessibilityLabel={name} style={[k.hoverBtn, { opacity: shown || foc ? 1 : 0 }]}>
      <Text style={[k.hoverT, { color }]}>{label}</Text>
    </Pressable>
  );
}

export const k = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', minHeight: 44, zIndex: 2 },
  title: { fontFamily: F.display, fontSize: 32, lineHeight: 40, letterSpacing: -1.1, color: C.ink },
  subBox: { flex: 1, minWidth: 0, marginLeft: 16, paddingTop: 7, flexDirection: 'row', alignItems: 'center' },
  sub: { fontFamily: F.body, fontSize: 16, lineHeight: 22, color: C.mut },
  right: { flexShrink: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 16 },
  add: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 8, height: 42, paddingLeft: 13, paddingRight: 18, borderRadius: 13, backgroundColor: C.ink, marginLeft: 8 },
  addShort: { width: 42, paddingLeft: 0, paddingRight: 0, justifyContent: 'center' },
  addT: { fontFamily: F.bold, fontSize: 15, color: C.on },
  pills: { flexShrink: 0, flexDirection: 'row', gap: 4, marginTop: -7 },
  pill: { flexDirection: 'row', gap: 8, height: 40, paddingHorizontal: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tip: { position: 'absolute', top: 44, left: '50%', transform: [{ translateX: '-50%' }], paddingHorizontal: 10, paddingVertical: 5, borderRadius: 9, backgroundColor: C.segOn, zIndex: 5 },
  tipT: { fontFamily: F.medium, fontSize: 13.5, lineHeight: 18, color: C.ink },
  half: { flex: 1, minWidth: 0, justifyContent: 'center', alignSelf: 'flex-start', position: 'sticky' as any, top: 0 },
  over: { fontFamily: F.body, fontSize: 20, lineHeight: 28, color: C.mut },
  hero: { marginTop: 16, alignSelf: 'flex-start', maxWidth: '100%' },
  under: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, marginTop: 36 },
  main: { height: 54, paddingHorizontal: 26, borderRadius: 16, justifyContent: 'center', backgroundColor: C.ink },
  mainT: { fontFamily: F.bold, fontSize: 17, color: C.on },
  pillT: { fontFamily: F.body, fontSize: 16, color: C.mut },
  icon: { flexShrink: 0, width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: C.card, borderRadius: 20, paddingVertical: 24, paddingHorizontal: 28 },
  cardT: { flex: 1, fontFamily: F.bold, fontSize: 17, lineHeight: 24, color: C.ink },
  num: { fontFamily: F.display, color: C.ink },
  small: { fontFamily: F.body, fontSize: 14, lineHeight: 20, color: C.mut },
  month: { flex: 1, minWidth: 0, paddingVertical: 20, paddingHorizontal: 24 },
  monthHead: { flexDirection: 'row', alignItems: 'center', minHeight: 40, marginBottom: 4 },
  week: { flexDirection: 'row', marginHorizontal: -6, marginBottom: 6 },
  wd: { flex: 1, textAlign: 'center', fontFamily: F.body, fontSize: 13, color: C.mut },
  hoverBtn: { height: 44, paddingHorizontal: 12, justifyContent: 'center' },
  hoverT: { fontFamily: F.semi, fontSize: 16, color: C.mut },
});
