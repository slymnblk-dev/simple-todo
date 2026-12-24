import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { daySummary, firstOfMonth, fmtMonthYear, gardenInfo, monthGrid, stepMonth, WD } from '../logic';
import { useGrow } from '../store';
import { useNav } from '../nav';
import { Bar, Ico, toast } from '../ui';
import { C, F, ICON } from '../theme';
import { useWide } from '../wide';

const clamp = (lo: number, v: number, hi: number) => Math.max(lo, Math.min(hi, v));

export default function Garden({ height }: { height: number }) {
  const { s, today } = useGrow();
  const { tabVisit } = useNav();
  const [month, setMonth] = useState(firstOfMonth(today));
  const [sel, setSel] = useState(today);
  useEffect(() => { setMonth(firstOfMonth(today)); setSel(today); }, [today, tabVisit]);
  const g = gardenInfo(s, today), m = monthGrid(s, month, today);
  const wide = useWide();
  const rowGap = wide ? 14 : clamp(10, (height - 700) / 5, 26);

  const head = (
    <View style={{ gap: 6 }}>
        <Text style={g_.title}>Garden</Text>
        <Text style={g_.sub}>{g.sub}</Text>
      </View>
  );
  const calendar = (
    <View style={wide ? { flex: 1, maxWidth: 620 } : { marginTop: 14 }}>
        <View style={g_.mHead}>
          <Text style={g_.mName}>{fmtMonthYear(month)}</Text>
          <Text style={g_.mStat}>{m.stat}</Text>
          <Pressable style={[g_.mNav, m.prevOff && { opacity: 0.35 }]} disabled={m.prevOff} onPress={() => setMonth(stepMonth(month, -1))} accessibilityLabel="Previous month"><Ico d={ICON.left} size={16} color={C.mut} w={2.2} /></Pressable>
          <Pressable style={[g_.mNav, m.nextOff && { opacity: 0.35 }]} disabled={m.nextOff} onPress={() => setMonth(stepMonth(month, 1))} accessibilityLabel="Next month"><Ico d={ICON.right} size={16} color={C.mut} w={2.2} /></Pressable>
        </View>
        <View style={g_.week}>{WD.map((d, i) => <Text key={i} style={g_.wd}>{d}</Text>)}</View>
        <View style={[g_.grid, { rowGap }]}>
          {m.cells.map((c, i) => (
            <View key={i} style={g_.cellBox}>
              {c ? (
                <Pressable disabled={c.kind === 'future'} onPress={() => { setSel(c.key); toast(daySummary(s, c.key, today)); }}
                  accessibilityLabel={`${c.key}: ${c.n === 3 ? 'day won' : c.n + ' of 3'}`}
                  style={[g_.day, wide && g_.dayWide, c.n === 3 && g_.won, (c.n === 1 || c.n === 2) && g_.part, c.kind !== 'future' && !c.n && !c.before && !c.today && g_.miss, c.before && { opacity: 0.5 }, c.key === sel && g_.sel]}>
                  <Text style={[g_.dayT, wide && { fontSize: 18 }, c.kind === 'future' && { color: C.faint }, (c.n === 1 || c.n === 2) && { color: C.ink }, c.today && g_.todayT, c.n === 3 && g_.wonT]}>{c.date}</Text>
                  {c.bonus ? <View style={g_.bb}><Text style={g_.bbT}>{c.bonus}</Text></View> : null}
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      </View>
  );
  // desktop: a big streak next to the month
  if (wide) return (
    <View style={{ flex: 1 }}>
      {head}
      <View style={g_.wide}>
        <View style={{ width: 320 }}>
          <Text style={g_.huge}>{g.cur}</Text>
          <Text style={[g_.unit, { fontFamily: F.semi, fontSize: 24, marginTop: 26 }]}>day streak</Text>
          <Text style={[g_.streakSub, { fontSize: 16, marginTop: 6, marginBottom: 26 }]}>{g.streakSub}</Text>
          <Bar pct={g.bar} h={7} />
        </View>
        {calendar}
      </View>
    </View>
  );
  return (
    <View style={{ gap: 18 }}>
      {head}
      <View style={{ gap: 18, marginTop: 6 }}>
        <View style={g_.streakRow}>
          <Text style={g_.big}>{g.cur}</Text>
          <View style={{ gap: 3, paddingBottom: 2, flex: 1 }}>
            <Text style={g_.unit}>day streak</Text>
            <Text style={g_.streakSub}>{g.streakSub}</Text>
          </View>
        </View>
        <Bar pct={g.bar} />
      </View>
      {calendar}
    </View>
  );
}

const g_ = StyleSheet.create({
  wide: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 80, paddingTop: 24 },
  huge: { fontFamily: F.display, fontSize: 220, lineHeight: 200, letterSpacing: -11, color: C.ink },
  dayWide: { width: 60, height: 60, borderRadius: 30 },
  title: { fontFamily: F.display, fontSize: 34, lineHeight: 36, letterSpacing: -1.2, color: C.ink },
  sub: { fontFamily: F.body, fontSize: 14, color: C.mut },
  streakRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 14 },
  big: { fontFamily: F.display, fontSize: 88, lineHeight: 90, marginTop: -10, marginBottom: -10, letterSpacing: -4.4, color: C.ink },
  unit: { fontFamily: F.bold, fontSize: 16, color: C.ink },
  streakSub: { fontFamily: F.body, fontSize: 13.5, color: C.mut },
  mHead: { flexDirection: 'row', alignItems: 'center', gap: 2, marginBottom: 12 },
  mName: { flex: 1, fontFamily: F.bold, fontSize: 17, color: C.ink },
  mStat: { fontFamily: F.body, fontSize: 13, color: C.mut, marginRight: 6 },
  mNav: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row', marginBottom: 12 },
  wd: { flex: 1, textAlign: 'center', fontFamily: F.body, fontSize: 13, color: C.mut },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cellBox: { width: `${100 / 7}%`, alignItems: 'center' },
  day: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  won: { backgroundColor: C.green },
  miss: { borderWidth: 1.5, borderColor: C.pot },
  part: { borderWidth: 1.5, borderColor: C.green },
  sel: { outlineWidth: 2, outlineColor: C.ink, outlineOffset: 2, outlineStyle: 'solid' },
  dayT: { fontFamily: F.body, fontSize: 15, color: C.mut },
  todayT: { fontFamily: F.bold, color: C.ink },
  wonT: { fontFamily: F.bold, color: C.on },
  bb: { position: 'absolute', top: -3, right: -3, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: C.amber, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  bbT: { fontFamily: F.bold, fontSize: 10, color: '#17261D' },
});
