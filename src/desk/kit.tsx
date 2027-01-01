// Desktop: the pieces every page is made of
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { WD } from '../logic';
import { Ico, Weeks } from '../ui';
import { C, F, ICON } from '../theme';
import { useHover } from '../wide';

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
// A few views of one page, next to its name
export function Pills<T extends string>({ value, options, tight, onChange }: { value: T; options: [T, string][]; tight?: boolean; onChange: (v: T) => void }) {
  return <View style={k.pills} accessibilityRole="tablist">{options.map(([v, label]) => <Pill key={v} on={v === value} label={label} tight={tight} onPress={() => onChange(v)} />)}</View>;
}
function Pill({ on, label, tight, onPress }: { on: boolean; label: string; tight?: boolean; onPress: () => void }) {
  const [hover, hoverProps] = useHover();
  return <Pressable {...hoverProps} style={[k.pill, tight && { paddingHorizontal: 10 }, on ? { backgroundColor: C.cardOn } : hover && { backgroundColor: C.card }]} onPress={onPress} accessibilityRole="tab" aria-selected={on}><Text style={[k.pillT, on && { fontFamily: F.semi, color: C.ink }]}>{label}</Text></Pressable>;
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
  head: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  title: { fontFamily: F.display, fontSize: 32, lineHeight: 40, letterSpacing: -1.1, color: C.ink },
  subBox: { flex: 1, minWidth: 0, marginLeft: 16, paddingTop: 7, flexDirection: 'row', alignItems: 'center' },
  sub: { fontFamily: F.body, fontSize: 16, lineHeight: 22, color: C.mut },
  right: { flexShrink: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 16 },
  add: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 8, height: 42, paddingLeft: 13, paddingRight: 18, borderRadius: 13, backgroundColor: C.ink, marginLeft: 8 },
  addShort: { width: 42, paddingLeft: 0, paddingRight: 0, justifyContent: 'center' },
  addT: { fontFamily: F.bold, fontSize: 15, color: C.on },
  pills: { flexShrink: 0, flexDirection: 'row', gap: 4, marginTop: -7 },
  pill: { height: 40, paddingHorizontal: 14, borderRadius: 12, justifyContent: 'center' },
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
