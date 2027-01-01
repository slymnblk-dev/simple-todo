// Desktop: a card for each habit, and one habit with its month and its last twelve months
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { BADGES, dow, firstOfMonth, fmtLong, fmtMonthYear, freqText, habitsToday, hDue, hLvl, hStats, hTarget, monOf, monthKeys, shiftK, stepMonth, WBADGES, WD, weekCell, type Habit } from '../logic';
import { useGrow } from '../store';
import { setNav, useNav } from '../nav';
import { Line } from '../ui';
import { C, F, ICON } from '../theme';
import { useHover } from '../wide';
import { Dot, logHabit, useRecap } from '../screens/Habits';
import { DayCell } from '../screens/HabitOverlays';
import { AddBtn, Card, Empty, Head, IconBtn, k, Month, Num } from './kit';

const add = () => setNav({ sheet: { id: null } });
export default function HabitCards() {
  const { s, today } = useGrow(), { detail } = useNav(), { width } = useWindowDimensions(), items = s.habits.items;
  useRecap(today);
  const one = items.find((x) => x.id === detail); if (one) return <OneHabit key={one.id} h={one} today={today} />;
  if (!items.length) return <View><Head title="Habits" /><Empty over="Small things you repeat" text={'Build\na habit'} btn="Add your first habit" onPress={add} /></View>;
  const cols = width >= 1680 && items.length !== 4 ? 3 : 2, t = habitsToday(items, today);
  const rows = Array.from({ length: Math.ceil(items.length / cols) }, (_, r) => items.slice(r * cols, (r + 1) * cols));
  return (
    <View>
      <Head title="Habits" sub={`${fmtLong(today)} · ${t.done} of ${t.due} today`}><AddBtn label="Add a habit" onPress={add} /></Head>
      <View style={{ gap: 18, marginTop: 28 }}>{rows.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', gap: 18 }}>{row.map((x) => <View key={x.id} style={{ flex: 1, minWidth: 0 }}><HabitCard x={x} today={today} /></View>)}{Array.from({ length: cols - row.length }, (_, i) => <View key={i} style={{ flex: 1 }} />)}</View>
      ))}</View>
    </View>
  );
}

const WEEKS = 5;
function HabitCard({ x, today }: { x: Habit; today: string }) {
  const [hover, hoverProps] = useHover(), st = hStats(x, today), c = weekCell(x, today, today, true), first = shiftK(monOf(today), -7 * (WEEKS - 1));
  const unit = st.weekly ? 'week' : 'day', small = useWindowDimensions().width < 1250, col = small && { width: 26 };
  return (
    <Card style={{ flexGrow: 1, minHeight: 256 }}>
      <View style={h.top}>
        <Pressable {...hoverProps} style={{ flex: 1, minWidth: 0 }} onPress={() => setNav({ detail: x.id })} accessibilityRole="button" accessibilityLabel={x.name}>
          <Text style={[h.name, hover && { color: C.green }]} numberOfLines={2}>{x.name}</Text>
        </Pressable>
        <Dot kind={c.kind} lvl={c.lvl} size={42} now count={hTarget(x) > 1 && c.lvl < 1 && c.tap} onPress={c.tap ? () => logHabit(x.id, today) : undefined} label={`${x.name}, today`} />
      </View>
      <View style={h.foot}>
        <View style={{ flex: 1 }}><Num n={st.cur} label={`${unit} streak`} size={!small ? 72 : st.cur > 99 ? 44 : 56} /></View>
        <View>
          <View style={h.row}>{WD.map((d, i) => <Text key={i} style={[h.day, col, i === dow(today) && { color: C.ink, fontFamily: F.bold }]}>{d}</Text>)}</View>
          {Array.from({ length: WEEKS }, (_, r) => <View key={r} style={h.row}>{WD.map((_d, i) => {
            const day = shiftK(first, r * 7 + i), v = weekCell(x, day, today, false), fill = v.kind === 'done' ? (r === WEEKS - 1 ? C.green : '#3F6D4E') : v.kind === 'part' ? '#2F4B39' : v.kind === 'nd' ? C.card : C.pot;
            const dot = <View style={[h.dot, { backgroundColor: fill }, v.kind === 'nd' && h.off, day === today && v.kind !== 'done' && v.kind !== 'nd' && h.now]} />;
            return v.tap ? <Pressable key={i} style={[h.cell, col]} onPress={() => logHabit(x.id, day)} focusable={false} accessibilityLabel={`${x.name}, ${day}`}>{dot}</Pressable> : <View key={i} style={[h.cell, col]}>{dot}</View>;
          })}</View>)}
        </View>
      </View>
    </Card>
  );
}

function OneHabit({ h: x, today }: { h: Habit; today: string }) {
  const [month, setMonth] = useState(firstOfMonth(today)), st = hStats(x, today), unit = st.weekly ? 'week' : 'day', next = (st.weekly ? WBADGES : BADGES).find((b) => b > st.best);
  useEffect(() => { setMonth(firstOfMonth(today)); }, [today]);
  const isNow = month === firstOfMonth(today);
  return (
    <View>
      <Head title={<View style={h.title}><IconBtn d={ICON.left} size={24} label="Back to Habits" onPress={() => setNav({ detail: null })} /><Text style={[k.title, { flexShrink: 1 }]} numberOfLines={1} accessibilityRole="header">{x.name}</Text></View>} sub={freqText(x)}>
        <Pressable style={h.edit} onPress={() => setNav({ sheet: { id: x.id } })} accessibilityRole="button" accessibilityLabel="Edit habit"><Text style={h.editT}>Edit</Text></Pressable>
      </Head>
      <View style={{ flexDirection: 'row', gap: 18, marginTop: 28 }}>
        <Card style={{ flex: 1, minWidth: 0 }}>
          <Text allowFontScaling={false} style={h.huge}>{st.cur}</Text>
          <Text style={h.inRow}>{`${st.cur === 1 ? unit : unit + 's'} in a row`}</Text>
          <Text style={k.small}>{st.cur > 2 && st.cur === st.best ? 'New personal best ✦' : `Best: ${st.best}`}</Text>
          <View style={{ marginTop: 'auto', paddingTop: 24 }}>{next ? <Line strong left={`Next badge at ${next} ${unit}s`} right={`${next - st.cur} to go`} pct={Math.min(100, Math.round((st.cur / next) * 100))} color={C.amber} /> : null}</View>
        </Card>
        <Month name={fmtMonthYear(month)} now={isNow ? dow(today) : null} cells={monthKeys(month).map((d) => (d ? <DayCell h={x} k={d} sx={st} today={today} /> : null))} right={
          <><IconBtn d={ICON.left} size={17} label="Previous month" off={month <= firstOfMonth(x.createdAt)} onPress={() => setMonth(stepMonth(month, -1))} /><IconBtn d={ICON.right} size={17} label="Next month" off={isNow} onPress={() => setMonth(stepMonth(month, 1))} /></>
        } />
      </View>
      <LastYear x={x} today={today} frozen={st.frozen} />
    </View>
  );
}

function LastYear({ x, today, frozen }: { x: Habit; today: string; frozen: Set<string> }) {
  const [room, setRoom] = useState(0), first = shiftK(monOf(today), -7 * 52), step = room / 53, box = Math.max(4, Math.min(16, step - 5));
  const keys = Array.from({ length: 53 * 7 }, (_, i) => shiftK(first, i)).filter((d) => d <= today), times = keys.filter((d) => hDue(x, d) && hLvl(x, d) >= 1).length;
  return (
    <Card style={{ marginTop: 18 }}>
      <View style={k.monthHead}><Text style={k.cardT}>Last 12 months</Text><Text style={k.small}>{times === 1 ? 'once' : `${times} times`}</Text></View>
      <View onLayout={(e) => setRoom(e.nativeEvent.layout.width)} accessibilityLabel={`Done ${times} times in the last 12 months`}>
        {room ? <Svg width={room} height={(box + 5) * 7 - 5}>{keys.map((d, i) => { const l = hDue(x, d) ? hLvl(x, d) : 0; return <Rect key={d} x={Math.floor(i / 7) * step} y={(i % 7) * (box + 5)} width={box} height={box} rx={box * 0.32} fill={frozen.has(d) ? '#3F6F8A' : l >= 1 ? (d >= monOf(today) ? C.green : '#3F6D4E') : l > 0 ? '#2F4B39' : d < x.createdAt ? '#1D2B22' : C.pot} />; })}</Svg> : null}
      </View>
    </Card>
  );
}

const h = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
  name: { fontFamily: F.semi, fontSize: 21, lineHeight: 28, color: C.ink, paddingVertical: 6 },
  foot: { flexDirection: 'row', alignItems: 'flex-end', gap: 16, marginTop: 'auto', paddingTop: 12 },
  row: { flexDirection: 'row' },
  day: { width: 30, textAlign: 'center', fontFamily: F.body, fontSize: 12, lineHeight: 22, color: C.mut },
  cell: { width: 30, height: 28, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 20, height: 20, borderRadius: 10 },
  off: { width: 6, height: 1.5, backgroundColor: C.faint, borderRadius: 1 },
  now: { backgroundColor: 'transparent', borderWidth: 2, borderColor: C.ink },
  title: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: -10, flexShrink: 1, minWidth: 0 },
  edit: { height: 44, paddingHorizontal: 12, justifyContent: 'center' },
  editT: { fontFamily: F.semi, fontSize: 16, color: C.mut },
  huge: { fontFamily: F.display, fontSize: 150, lineHeight: 150, letterSpacing: -7, color: C.ink },
  inRow: { fontFamily: F.semi, fontSize: 21, lineHeight: 28, color: C.ink, marginTop: 8 },
});
