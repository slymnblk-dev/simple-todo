import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import {
  BADGES, WBADGES, dow, fmtLong, habitsToday, hStats, hTarget, monOf, nextLog, shiftK, shouldRecap,
  WD, weekCell, weekLabel, weekScore, type CellKind, type Habit,
} from '../logic';
import { getState, getToday, update, useGrow } from '../store';
import { setNav, useNav } from '../nav';
import { play, tap } from '../feedback';
import { Check, DashRing, Ico, toast } from '../ui';
import { C, F, ICON } from '../theme';
import { useHover, useWide } from '../wide';
import { HabitPage } from './HabitOverlays';

// Log a habit for a day: count habits step +1 today, others toggle. Shared with the detail sheet.
export function logHabit(id: string, k: string) {
  const s = getState(), h = s.habits.items.find((x) => x.id === id); if (!h) return;
  const today = getToday();
  const before = hStats(h, today), t = hTarget(h), c = h.log[k] || 0, n = nextLog(h, k, today);
  update(() => { if (n) h.log[k] = n; else delete h.log[k]; });
  const after = hStats(h, today), list = after.weekly ? WBADGES : BADGES;
  if (n >= t && c < t) {
    if (after.cur > before.cur && list.includes(after.cur) && after.cur > before.best) {
      play('badge'); tap('win');
      toast(`🏅 ${after.cur}-${after.weekly ? 'week' : 'day'} badge · ${h.name}`);
    } else { play('habit'); tap('light'); }
  } else if (n > c) { play('step'); tap('tick'); }
  else if (c >= t && !n) toast(`Cleared · ${h.name}`, () => update(() => { h.log[k] = c; }));
}

// One circle of the week strip
export function Dot({ kind, lvl = 0, size, count, onPress, label }: { kind: CellKind; lvl?: number; size: number; count?: boolean; onPress?: () => void; label?: string }) {
  let body: React.ReactNode;
  const r = size / 2;
  if (kind === 'nd') body = <View style={{ width: 8, height: 1.5, backgroundColor: C.line }} />;
  else if (kind === 'fut') body = <View style={{ width: size, height: size }}><DashRing size={size} color={C.line} /></View>;
  else if (kind === 'done') body = <View style={{ width: size, height: size, borderRadius: r, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' }}><Check size={size > 30 ? 19 : 15} /></View>;
  else if (count) body = <Pie size={size} lvl={lvl} ring={4} inner={<Ico d={ICON.plusSm} size={16} w={2.2} />} />;
  else if (kind === 'part') body = <Pie size={size} lvl={lvl} ring={0} />;
  else body = <View style={{ width: size, height: size, borderRadius: r, borderWidth: kind === 'today' ? 2 : 1.5, borderColor: kind === 'today' ? C.ink : C.faint }} />;
  if (!onPress) return <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>{body}</View>;
  return <Pressable onPress={onPress} accessibilityLabel={label} style={({ pressed }) => [{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }, pressed && { transform: [{ scale: 0.88 }] }]}>{body}</Pressable>;
}
// Progress as a pie (partial days) or a ring with a + inside (count habits, today)
function Pie({ size, lvl, ring, inner }: { size: number; lvl: number; ring: number; inner?: React.ReactNode }) {
  const r = size / 2, a = Math.min(0.9999, lvl) * 2 * Math.PI, x = r + r * Math.sin(a), y = r - r * Math.cos(a);
  const wedge = lvl > 0 ? `M${r} ${r} L${r} 0 A${r} ${r} 0 ${a > Math.PI ? 1 : 0} 1 ${x} ${y} Z` : '';
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        {ring ? <Circle cx={r} cy={r} r={r} fill={C.line} /> : <Circle cx={r} cy={r} r={r - 1} fill="none" stroke={C.green} strokeWidth={2} />}
        {wedge ? <Path d={wedge} fill={C.green} /> : null}
        {ring ? <Circle cx={r} cy={r} r={r - ring} fill={C.bg} /> : null}
      </Svg>
      {inner ? <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>{inner}</View> : null}
    </View>
  );
}

// "This week · 58%" with a bar that grows from where it was (from 0 on each visit), with a soft glow when it goes up
function WeekBar({ pct, label, value }: { pct: number; label: string; value: string }) {
  const { tabVisit } = useNav();
  const w = useRef(new Animated.Value(0)).current, glow = useRef(new Animated.Value(0)).current, last = useRef(0);
  useEffect(() => { w.setValue(0); last.current = 0; }, [tabVisit]);
  useEffect(() => {
    const up = pct > last.current + 0.5; last.current = pct;
    const t = setTimeout(() => {
      Animated.timing(w, { toValue: pct, duration: 900, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: false }).start();
      if (up) { glow.setValue(0); Animated.sequence([Animated.timing(glow, { toValue: 1, duration: 380, useNativeDriver: false }), Animated.timing(glow, { toValue: 0, duration: 720, useNativeDriver: false })]).start(); }
    }, 30);
    return () => clearTimeout(t);
  }, [pct, tabVisit]);
  return (
    <View>
      <View style={h.wk}><Text style={h.wkLabel}>{label}</Text><Text style={h.wkVal}>{value}</Text></View>
      <View style={h.wkTrack}>
        <Animated.View style={[h.wkFill, { width: w.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }), opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 0.75] }), shadowOpacity: glow }]} />
      </View>
    </View>
  );
}

export default function Habits() {
  const { s, today } = useGrow(), { detail } = useNav(), wide = useWide();
  const items = s.habits.items;
  const [week, setWeek] = useState(monOf(today));
  useEffect(() => { setWeek(monOf(today)); }, [today]);

  // weekly recap: once a week, Sunday evening or the first visit after
  useEffect(() => {
    const mon = shouldRecap(getState(), today, new Date().getHours());
    if (mon) { update((st) => { st.ui.recapSeen = mon; }); const t = setTimeout(() => setNav({ recap: mon }), 350); return () => clearTimeout(t); }
  }, []);

  const head = (
    <View style={h.head}>
      <Text style={h.title}>Habits</Text>
      <View style={h.headBtns}>
        {items.length ? <WeekNav week={week} setWeek={setWeek} items={items} today={today} /> : null}
        <Pressable style={h.add} onPress={() => setNav({ sheet: { id: null } })} accessibilityLabel="Add a habit"><Ico d={ICON.plus} size={20} w={2.2} /></Pressable>
      </View>
    </View>
  );
  if (wide && detail && items.some((x) => x.id === detail)) return <HabitPage />;
  if (!items.length) return (
    <View style={{ gap: 18 }}>
      {head}
      <View style={h.empty}>
        <View style={{ flexDirection: 'row', gap: 6, marginBottom: 6 }}>{[1, 1, 0, 1, 0, 0, 0].map((on, i) => <View key={i} style={[h.emptyDot, on ? { backgroundColor: C.green, borderColor: C.green } : null]} />)}</View>
        <Text style={h.emptyTitle}>Build a habit</Text>
        <Text style={h.emptyText}>Small things you repeat: water, reading, a run three times a week. Tick them off and watch the circles fill in.</Text>
        <Pressable style={h.emptyBtn} onPress={() => setNav({ sheet: { id: null } })}><Text style={h.emptyBtnText}>Add your first habit</Text></Pressable>
      </View>
    </View>
  );

  const isNow = week === monOf(today), sc = weekScore(items, week, shiftK(week, 6), today, true), ht = habitsToday(items, today);
  const open = (x: Habit) => setNav({ detail: x.id });
  return (
    <View style={{ gap: 18 }}>
      <View>
        {head}
        <Text style={h.sub}>{isNow ? `${fmtLong(today)} · ${ht.done} of ${ht.due} today` : weekLabel(week, today)}</Text>
      </View>
      <View>
        <WeekBar pct={Math.max(sc.pct, 1.5)} label={isNow ? 'This week' : 'That week'} value={sc.due ? `${sc.pct}%` : '–'} />
        {wide ? (
          <View style={{ marginTop: 44 }}>
            <View style={h.wHead}>{[0, 1, 2, 3, 4, 5, 6].map((d) => { const isT = shiftK(week, d) === today; return <Text key={d} style={[h.wDay, isT && h.dayNow]}>{isT ? 'Today' : WD[d]}</Text>; })}</View>
            {items.map((x, i) => <WideRow key={x.id} x={x} sep={i > 0} week={week} today={today} open={() => open(x)} />)}
          </View>
        ) : items.length < 5 ? (
          // 1–4 habits: roomy rows, today's circle is the button
          <View style={{ marginTop: 32 }}>
            {items.map((x, i) => (
              <View key={x.id} style={[h.roomy, i > 0 && h.roomySep]}>
                <Pressable onPress={() => open(x)} accessibilityRole="button">
                  <Text style={h.name}>{x.name}</Text>
                </Pressable>
                <View style={h.strip}>
                  {[0, 1, 2, 3, 4, 5, 6].map((d) => {
                    const k = shiftK(week, d), isT = k === today, c = weekCell(x, k, today, true), count = isT && hTarget(x) > 1 && c.lvl < 1;
                    return (
                      <View key={d} style={h.col}>
                        <Text style={[h.dayL, isT && h.dayNow]}>{isT ? 'Today' : WD[d]}</Text>
                        <Dot kind={c.kind} lvl={c.lvl} size={isT ? 38 : 28} count={count} onPress={c.tap ? () => logHabit(x.id, k) : undefined} label={`${x.name}, ${isT ? 'today' : k}`} />
                      </View>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        ) : (
          // 5+ habits: compact list
          <View>
            <View style={h.cHead}>{WD.map((d, i) => <Text key={i} style={[h.cDay, isNow && i === dow(today) && h.dayNow]}>{d}</Text>)}</View>
            {items.map((x, i) => (
              <View key={x.id} style={[h.cRow, i > 0 && h.cSep]}>
                <Pressable onPress={() => open(x)} style={{ flex: 1, minWidth: 0 }}>
                  <Text style={h.cName} numberOfLines={2}>{x.name}</Text>
                </Pressable>
                <View style={{ flexDirection: 'row' }}>
                  {[0, 1, 2, 3, 4, 5, 6].map((d) => {
                    const k = shiftK(week, d), c = weekCell(x, k, today, false);
                    const body = c.kind === 'fut' ? <View style={h.futDot} /> : c.kind === 'nd' ? null
                      : c.kind === 'done' ? <View style={[h.cDot, { backgroundColor: C.green }]} />
                      : c.kind === 'part' ? <Pie size={18} lvl={c.lvl} ring={0} />
                      : <View style={[h.cDot, { borderWidth: c.kind === 'today' ? 2 : 1.5, borderColor: c.kind === 'today' ? C.ink : C.faint }]} />;
                    return c.tap
                      ? <Pressable key={d} style={h.cCell} onPress={() => logHabit(x.id, k)}>{body}</Pressable>
                      : <View key={d} style={h.cCell}>{body}</View>;
                  })}
                </View>
              </View>
            ))}
            <Text style={h.hint}>Tap a circle to log · tap a habit for month and year</Text>
          </View>
        )}
      </View>
    </View>
  );
}

// Desktop: one line per habit, with the whole week next to its name
function WideRow({ x, sep, week, today, open }: { x: Habit; sep: boolean; week: string; today: string; open: () => void }) {
  const [hover, hoverProps] = useHover();
  return (
    <View style={[h.wRow, sep && { borderTopWidth: 1, borderTopColor: C.line }]}>
      <View {...hoverProps} style={{ flex: 1, minWidth: 0 }}>
        <Pressable onPress={open} accessibilityRole="button" style={{ minHeight: 56, justifyContent: 'center' }}><Text style={[h.name, { fontSize: 21, lineHeight: 27 }, hover && { color: C.green }]}>{x.name}</Text></Pressable>
      </View>
      {[0, 1, 2, 3, 4, 5, 6].map((d) => {
        const k = shiftK(week, d), isT = k === today, c = weekCell(x, k, today, true), count = isT && hTarget(x) > 1 && c.lvl < 1;
        return <View key={d} style={h.wCell}><Dot kind={c.kind} lvl={c.lvl} size={isT ? 44 : 34} count={count} onPress={c.tap ? () => logHabit(x.id, k) : undefined} label={`${x.name}, ${isT ? 'today' : k}`} /></View>;
      })}
    </View>
  );
}

function WeekNav({ week, setWeek, items, today }: { week: string; setWeek: (k: string) => void; items: Habit[]; today: string }) {
  const minK = items.reduce((m, x) => (x.createdAt < m ? x.createdAt : m), today);
  const prevOff = week <= monOf(minK), nextOff = week === monOf(today);
  return (
    <>
      <Pressable style={[h.wkBtn, prevOff && { opacity: 0.3 }]} disabled={prevOff} onPress={() => setWeek(shiftK(week, -7))} accessibilityLabel="Previous week"><Ico d={ICON.left} size={16} color={C.mut} w={2.2} /></Pressable>
      <Pressable style={[h.wkBtn, nextOff && { opacity: 0.3 }]} disabled={nextOff} onPress={() => setWeek(shiftK(week, 7))} accessibilityLabel="Next week"><Ico d={ICON.right} size={16} color={C.mut} w={2.2} /></Pressable>
    </>
  );
}

const h = StyleSheet.create({
  wHead: { flexDirection: 'row', justifyContent: 'flex-end', height: 34 },
  wDay: { width: 80, textAlign: 'center', fontFamily: F.body, fontSize: 14, color: C.mut },
  wRow: { flexDirection: 'row', alignItems: 'center', minHeight: 96 },
  wCell: { width: 80, alignItems: 'center' },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontFamily: F.display, fontSize: 34, lineHeight: 38, letterSpacing: -1.2, color: C.ink },
  headBtns: { flexDirection: 'row', alignItems: 'center', marginRight: -8 },
  wkBtn: { width: 34, height: 40, alignItems: 'center', justifyContent: 'center' },
  add: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginLeft: 4 },
  sub: { fontFamily: F.body, fontSize: 14, color: C.mut, marginTop: 8 },
  wk: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  wkLabel: { fontFamily: F.body, fontSize: 14, color: C.mut },
  wkVal: { fontFamily: F.bold, fontSize: 14, color: C.ink },
  wkTrack: { height: 6, borderRadius: 9, backgroundColor: C.line, marginTop: 19, overflow: 'visible' },
  wkFill: { height: '100%', borderRadius: 9, backgroundColor: C.green, shadowColor: C.green, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } },
  roomy: { paddingTop: 14, paddingBottom: 22 },
  roomySep: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 22 },
  name: { fontFamily: F.semi, fontSize: 19, lineHeight: 23, color: C.ink },
  strip: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16, marginHorizontal: -5 },
  col: { width: 40, alignItems: 'center', gap: 8 },
  dayL: { fontFamily: F.body, fontSize: 12, color: C.mut },
  dayNow: { fontFamily: F.bold, color: C.ink },
  cHead: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 45, paddingBottom: 8 },
  cDay: { width: 30, textAlign: 'center', fontFamily: F.body, fontSize: 12, color: C.mut },
  cRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 11 },
  cSep: { borderTopWidth: 1, borderTopColor: C.line },
  cName: { fontFamily: F.semi, fontSize: 15.5, lineHeight: 19, color: C.ink },
  cCell: { width: 30, height: 40, alignItems: 'center', justifyContent: 'center' },
  cDot: { width: 18, height: 18, borderRadius: 9 },
  futDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: C.faint },
  hint: { marginTop: 16, fontFamily: F.body, fontSize: 13, color: C.mut },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 40, paddingHorizontal: 12 },
  emptyDot: { width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, borderColor: C.faint },
  emptyTitle: { fontFamily: F.display, fontSize: 22, color: C.ink },
  emptyText: { fontFamily: F.body, fontSize: 14, lineHeight: 20, color: C.mut, textAlign: 'center', maxWidth: 290 },
  emptyBtn: { marginTop: 8, height: 48, paddingHorizontal: 20, borderRadius: 14, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  emptyBtnText: { fontFamily: F.bold, fontSize: 15, color: C.on },
});
