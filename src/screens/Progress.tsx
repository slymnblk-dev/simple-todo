// Progress on the phone: Overview, Calendar or Finished
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { daySummary, dow, firstOfMonth, fmtMonthYear, gardenInfo, monthGrid, stepMonth, WD } from '../logic';
import { useGrow } from '../store';
import { useNav } from '../nav';
import { Num } from '../desk/kit';
import { FIRST, Find, Finished, HabitsChart, useCharts, Views, WeekdaysChart, WeeksChart } from '../Charts';
import { Check, Ico, Line, Step, toast, Weeks } from '../ui';
import { C, F, ICON } from '../theme';

const clamp = (lo: number, v: number, hi: number) => Math.max(lo, Math.min(hi, v));

export default function Progress({ height }: { height: number }) {
  const { pview, tabVisit } = useNav(), [q, setQ] = useState(''), [find, setFind] = useState(false);
  useEffect(() => { setFind(false); setQ(''); }, [pview, tabVisit]);
  return (
    <View>
      <View style={g_.head}>
        <Text style={g_.title} accessibilityRole="header">Progress</Text>
        {pview === 'finished' ? <Pressable style={g_.icon} onPress={() => { setFind(!find); setQ(''); }} accessibilityRole="button" accessibilityLabel={find ? 'Close search' : 'Search'}><Ico d={find ? ICON.close : ICON.search} color={C.mut} size={24} /></Pressable> : null}
      </View>
      <Views />
      {pview === 'overview' ? <Overview height={height} /> : pview === 'calendar' ? <Calendar height={height} /> : <>{find ? <View style={{ marginTop: 12 }}><Find q={q} setQ={setQ} auto /></View> : null}<Finished q={q} /></>}
    </View>
  );
}

function Overview({ height }: { height: number }) {
  const { s, today } = useGrow(), { won, habits } = useCharts(), g = gardenInfo(s, today), h = clamp(96, (height - 560) / 2, 170);
  const n = [g.cur, g.best, g.total], size = Math.min(56, Math.floor((useWindowDimensions().width - 76) / Math.max(4.4, n.join('').length * 0.66)));
  return (
    <View style={{ marginTop: 20, gap: 40 }}>
      <View style={g_.nums}>{[g.cur === 1 ? 'day in a row' : 'days in a row', 'best streak', g.total === 1 ? 'day won' : 'days won'].map((l, i) => <View key={i} style={{ flexShrink: 1, minWidth: String(n[i]).length * size * 0.66 }}><Num n={n[i]} label={l} size={size} /></View>)}</View>
      {won ? <>
        <View style={{ gap: 10 }}><Text style={g_.part}>Days won each week</Text><WeeksChart h={h} gap={7} /></View>
        <View style={{ gap: 10 }}><Text style={g_.part}>Your weekdays</Text><WeekdaysChart h={h * 0.8} gap={12} /></View>
      </> : <Text style={g_.first}>{FIRST}</Text>}
      {habits.length ? <View style={{ gap: 18 }}><Text style={g_.part}>Habits</Text><HabitsChart items={habits} gap={20} /></View> : null}
    </View>
  );
}

function Calendar({ height }: { height: number }) {
  const { s, today } = useGrow();
  const [month, setMonth] = useState(firstOfMonth(today));
  useEffect(() => { setMonth(firstOfMonth(today)); }, [today]);
  const { width } = useWindowDimensions();
  const g = gardenInfo(s, today), m = monthGrid(s, month, today);
  const cell = Math.min(42, Math.floor((width - 36) / 7) - 2), isNow = month === firstOfMonth(today);
  const rowGap = clamp(7, (height - 760) / 6, 18);
  return (
    <View style={{ marginTop: 16 }}>
      <Step label={fmtMonthYear(month)} what="month" prevOff={m.prevOff} nextOff={m.nextOff} onStep={(v) => setMonth(stepMonth(month, v))} />
      <View style={g_.week}>{WD.map((d, i) => <Text key={i} style={[g_.wd, isNow && i === dow(today) && g_.now]}>{d}</Text>)}</View>
      <Weeks gap={rowGap} cells={m.cells.map((c) => {
          const w = c?.n === 3;
          return c ? (
                <Pressable disabled={c.kind === 'future'} onPress={() => toast(daySummary(s, c.key, today))} accessibilityLabel={`${c.key}: ${w ? 'day won' : c.n + ' of 3'}`}
                  style={({ pressed }) => [g_.day, { width: cell, height: cell }, w ? { backgroundColor: c.today ? C.green : C.past } : c.today && g_.today, pressed && { transform: [{ scale: 0.9 }] }]}>
                  {w ? <Check size={18} color={c.today ? C.on : C.pastTick} w={c.today ? 2.4 : 2} />
                    : <Text style={[g_.dayT, (c.kind === 'future' || c.before) && { color: C.faint }, c.today && g_.now]}>{c.date}</Text>}
                  {c.bonus ? <View style={g_.fruit} /> : null}
                </Pressable>
              ) : null;
        })} />
      {g.next ? <View style={{ marginTop: 26 }}><Line {...g.next} pct={g.bar} /></View> : null}
    </View>
  );
}

const g_ = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  icon: { width: 44, height: 44, marginRight: -10, alignItems: 'center', justifyContent: 'center' },
  nums: { flexDirection: 'row', justifyContent: 'space-between', gap: 14 },
  part: { fontFamily: F.semi, fontSize: 17, lineHeight: 24, color: C.ink },
  first: { fontFamily: F.body, fontSize: 16, lineHeight: 23, color: C.mut },
  title: { fontFamily: F.display, fontSize: 34, lineHeight: 38, letterSpacing: -1.2, color: C.ink },
  week: { flexDirection: 'row', marginHorizontal: -6, marginTop: 4, marginBottom: 8 },
  wd: { flex: 1, textAlign: 'center', fontFamily: F.body, fontSize: 12, color: C.mut },
  now: { fontFamily: F.bold, color: C.ink },
  day: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  today: { borderWidth: 2, borderColor: C.ink },
  dayT: { fontFamily: F.body, fontSize: 15, color: C.mut },
  fruit: { position: 'absolute', top: 1, right: 1, width: 9, height: 9, borderRadius: 5, backgroundColor: C.amber },
});
