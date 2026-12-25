import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { daySummary, dow, firstOfMonth, fmtMonthYear, gardenInfo, monthGrid, stepMonth, WD } from '../logic';
import { useGrow } from '../store';
import { useNav } from '../nav';
import { Check, Hero, Line, Step, toast } from '../ui';
import { C, F } from '../theme';
import { useWide } from '../wide';

const clamp = (lo: number, v: number, hi: number) => Math.max(lo, Math.min(hi, v));

export default function Garden({ height }: { height: number }) {
  const { s, today } = useGrow();
  const { tabVisit } = useNav();
  const [month, setMonth] = useState(firstOfMonth(today));
  useEffect(() => { setMonth(firstOfMonth(today)); }, [today, tabVisit]);
  const { width } = useWindowDimensions();
  const g = gardenInfo(s, today), m = monthGrid(s, month, today);
  const wide = useWide(), cell = Math.min(42, Math.floor((width - 36) / 7) - 2), isNow = month === firstOfMonth(today);
  const rowGap = wide ? 12 : clamp(7, (height - 760) / 6, 18);
  const inRow = `${g.cur === 1 ? 'day' : 'days'} in a row`, won = `${g.total} ${g.total === 1 ? 'day' : 'days'} won`;
  const next = g.next ? <Line {...g.next} pct={g.bar} /> : null;

  const calendar = (
    <>
      <Step label={fmtMonthYear(month)} what="month" prevOff={m.prevOff} nextOff={m.nextOff} onStep={(v) => setMonth(stepMonth(month, v))} />
      <View style={g_.week}>{WD.map((d, i) => <Text key={i} style={[g_.wd, isNow && i === dow(today) && g_.now]}>{d}</Text>)}</View>
      <View style={[g_.grid, { rowGap }]}>
        {m.cells.map((c, i) => {
          const w = c?.n === 3;
          return (
            <View key={i} style={g_.cellBox}>
              {c ? (
                <Pressable disabled={c.kind === 'future'} onPress={() => toast(daySummary(s, c.key, today))} accessibilityLabel={`${c.key}: ${w ? 'day won' : c.n + ' of 3'}`}
                  style={({ pressed }) => [g_.day, { width: cell, height: cell }, wide && g_.dayWide, w ? { backgroundColor: c.today ? C.green : C.past } : c.today && g_.today, pressed && { transform: [{ scale: 0.9 }] }]}>
                  {w ? <Check size={wide ? 24 : 18} color={c.today ? C.on : C.pastTick} w={c.today ? 2.4 : 2} />
                    : <Text style={[g_.dayT, wide && { fontSize: 18 }, (c.kind === 'future' || c.before) && { color: C.faint }, c.today && g_.now]}>{c.date}</Text>}
                  {c.bonus ? <View style={[g_.fruit, wide && { top: 3, right: 3 }]} /> : null}
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </View>
    </>
  );
  // desktop: a big streak next to the month
  if (wide) return (
    <View style={{ flex: 1 }}>
      <Text style={g_.title}>Garden</Text>
      <View style={g_.wide}>
        <View style={{ width: 350 }}>
          <Text style={g_.huge}>{g.cur}</Text>
          <Text style={g_.wideT}>{inRow}</Text>
          <Text style={g_.wideS}>{won}</Text>
          {next}
        </View>
        <View style={{ flex: 1, maxWidth: 580 }}>{calendar}</View>
      </View>
    </View>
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
  wide: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 80, paddingTop: 24 },
  huge: { fontFamily: F.display, fontSize: 200, lineHeight: 184, letterSpacing: -10, color: C.ink },
  wideT: { fontFamily: F.semi, fontSize: 24, color: C.ink, marginTop: 22 },
  wideS: { fontFamily: F.body, fontSize: 16, color: C.mut, marginTop: 4, marginBottom: 40 },
  title: { fontFamily: F.display, fontSize: 34, lineHeight: 38, letterSpacing: -1.2, color: C.ink },
  week: { flexDirection: 'row', marginHorizontal: -6, marginTop: 4, marginBottom: 8 },
  wd: { flex: 1, textAlign: 'center', fontFamily: F.body, fontSize: 12, color: C.mut },
  now: { fontFamily: F.bold, color: C.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  cellBox: { width: `${100 / 7}%`, alignItems: 'center' },
  day: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  dayWide: { width: 60, height: 60, borderRadius: 30 },
  today: { borderWidth: 2, borderColor: C.ink },
  dayT: { fontFamily: F.body, fontSize: 15, color: C.mut },
  fruit: { position: 'absolute', top: 1, right: 1, width: 9, height: 9, borderRadius: 5, backgroundColor: C.amber },
});
