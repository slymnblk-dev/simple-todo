// Weekly goal: a grid of dots above the project's name, and the window to add outreach
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { dots, sum, weekCounts, type Dot as Kind } from '../goalLogic';
import { addDots, undoDots } from '../goals';
import { dow, monOf } from '../logic';
import type { Project } from '../projectLogic';
import { getNav, setNav, useNav } from '../nav';
import { once, Sheet, st } from '../ui';
import { C, F } from '../theme';
import { useWide } from '../wide';

const FILL: Record<Kind, object> = { past: { backgroundColor: C.dotPast }, today: { backgroundColor: C.dotToday }, new: { backgroundColor: C.gold }, empty: { backgroundColor: C.dotEmpty }, next: { borderWidth: 1.5, borderColor: C.gold } };
let still = false; // the phone asks for less motion
const look = () => { AccessibilityInfo.isReduceMotionEnabled().then((v) => { still = v; }).catch(() => {}); };
look();

function Dot({ kind, size }: { kind: Kind; size: number }) {
  const z = useRef(new Animated.Value(1)).current, was = useRef(kind);
  useEffect(() => {
    if (kind === 'new' && was.current !== 'new' && !still) { z.setValue(0.4); Animated.timing(z, { toValue: 1, duration: 300, useNativeDriver: true }).start(); }
    was.current = kind;
  }, [kind]);
  return <Animated.View style={[{ width: size, height: size, borderRadius: size / 2 }, FILL[kind], { transform: [{ scale: z }] }]} />;
}

export function GoalGrid({ p, today }: { p: Project; today: string }) {
  const { fresh } = useNav(), wide = useWide(), size = wide ? 15 : 11.2;
  const f = fresh && fresh.pid === p.id && fresh.mon === monOf(today) ? fresh : null, counts = weekCounts(p, today), goal = p.goal!.n;
  useEffect(() => { look(); return () => { if (getNav().fresh) setNav({ fresh: null }); }; }, []); // next time they are green
  return (
    <Pressable style={({ pressed }) => [g.grid, wide && g.wide, pressed && { opacity: 0.7 }]} hitSlop={{ top: 16, bottom: 4 }} onPress={() => setNav({ outreach: true })} accessibilityRole="button" accessibilityLabel={`${sum(counts)} of ${goal} outreach this week. Add outreach`}>
      {dots(counts, goal, dow(today), f?.before).map((row, r) => (
        <View key={r} style={g.row} importantForAccessibility="no-hide-descendants" aria-hidden>{row.map((kind, k) => <Dot key={k} kind={kind} size={size} />)}</View>
      ))}
    </Pressable>
  );
}

export function GoalLine({ p, today }: { p: Project; today: string }) {
  const { fresh } = useNav(), wide = useWide(), total = sum(weekCounts(p, today)), goal = p.goal!.n;
  const l = fresh?.pid === p.id ? fresh.last : null, undo = l && p.log?.[l.id]?.[1] === l.sum ? l : null; // changed since: nothing to undo here
  return (
    <View style={[g.line, wide && g.wide]}>
      <Text style={[g.t, { flexShrink: 1 }]}><Text style={g.n}>{total}</Text>{` of ${goal} outreach`}</Text>
      {undo ? <Pressable style={g.undo} hitSlop={{ left: 16, right: 16 }} onPress={once(undoDots)} accessibilityRole="button" accessibilityLabel={`Added ${undo.n}. Undo`}><Text style={[g.t, { color: C.gold }]}>{`+${undo.n} · Undo`}</Text></Pressable>
        : <Text style={[g.t, total >= goal && { color: C.gold }]}>{total >= goal ? 'Week done' : `${goal - total} to go`}</Text>}
    </View>
  );
}

export function OutreachSheet() {
  const { outreach } = useNav(), close = () => setNav({ outreach: false });
  return (
    <Sheet open={outreach} onClose={close}>
      <Text style={g.title}>Add outreach</Text>
      <View style={g.three}>
        {[1, 5, 10].map((n) => <Pressable key={n} style={({ pressed }) => [g.big, pressed && { backgroundColor: C.segOn }]} onPress={once(() => { close(); addDots(n); })} accessibilityRole="button" accessibilityLabel={`Add ${n} outreach`}><Text style={g.bigT}>{`+${n}`}</Text></Pressable>)}
      </View>
    </Sheet>
  );
}

// Under the words while you type a task
export function GoalHint({ pts }: { pts: number }) {
  return <Text style={g.hint}>{pts ? <>Ticking it adds <Text style={g.pts}>{`${pts} ${pts > 1 ? 'dots' : 'dot'}`}</Text></> : 'Outreach? End with +10. Otherwise leave it.'}</Text>;
}

const g = StyleSheet.create({
  grid: { marginTop: 47, gap: 6.2 },
  wide: { width: '100%', maxWidth: 620 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 8, minHeight: 20 },
  t: { fontFamily: F.body, fontSize: 15, lineHeight: 20, color: C.mut },
  n: { fontFamily: F.bold, color: C.ink },
  undo: { height: 44, marginVertical: -12, justifyContent: 'center' },
  title: st.sheetTitle,
  three: { flexDirection: 'row', gap: 12, marginTop: 20 },
  big: { flex: 1, height: 64, borderRadius: 18, backgroundColor: C.field, alignItems: 'center', justifyContent: 'center' },
  bigT: { fontFamily: F.bold, fontSize: 19, color: C.ink },
  hint: { fontFamily: F.body, fontSize: 14, lineHeight: 20, color: C.mut, marginTop: 10 },
  pts: { fontFamily: F.bold, color: C.gold },
});
