import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { daySummary, dow, firstOfMonth, fmtMonthYear, gardenInfo, monthGrid, stepMonth, WD } from '../logic';
import { useGrow } from '../store';
import { useNav } from '../nav';
import { Check, Hero, Line, Step, toast, Weeks } from '../ui';
import { C, F } from '../theme';

const clamp = (lo: number, v: number, hi: number) => Math.max(lo, Math.min(hi, v));

export default function Garden({ height }: { height: number }) {
  const { s, today } = useGrow();
  const { tabVisit } = useNav();
  const [month, setMonth] = useState(firstOfMonth(today));
  useEffect(() => { setMonth(firstOfMonth(today)); }, [today, tabVisit]);
  const { width } = useWindowDimensions();
  const g = gardenInfo(s, today), m = monthGrid(s, month, today);
  const cell = Math.min(42, Math.floor((width - 36) / 7) - 2), isNow = month === firstOfMonth(today);
  const rowGap = clamp(7, (height - 760) / 6, 18);
  const inRow = `${g.cur === 1 ? 'day' : 'days'} in a row`, won = `${g.total} ${g.total === 1 ? 'day' : 'days'} won`;
  const next = g.next ? <Line {...g.next} pct={g.bar} /> : null;

  const calendar = (
    <>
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
    </>
  );
  return (
    <View>
      <Text style={g_.title}>Garden</Text>
      <View style={{ marginTop: 30, marginBottom: 16 }}><Hero n={g.cur} title={inRow} sub={won} /></View>
      {calendar}
      <View style={{ marginTop: 26 }}>{next}</View>
    </View>
  );
}

const g_ = StyleSheet.create({
  title: { fontFamily: F.display, fontSize: 34, lineHeight: 38, letterSpacing: -1.2, color: C.ink },
  week: { flexDirection: 'row', marginHorizontal: -6, marginTop: 4, marginBottom: 8 },
  wd: { flex: 1, textAlign: 'center', fontFamily: F.body, fontSize: 12, color: C.mut },
  now: { fontFamily: F.bold, color: C.ink },
  day: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  today: { borderWidth: 2, borderColor: C.ink },
  dayT: { fontFamily: F.body, fontSize: 15, color: C.mut },
  fruit: { position: 'absolute', top: 1, right: 1, width: 9, height: 9, borderRadius: 5, backgroundColor: C.amber },
});
