// Desktop: your streak, and three months next to each other
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { daySummary, dow, firstOfMonth, firstUsedKey, fmtMonthYear, fmtShort, gardenInfo, monthGrid, stepMonth } from '../logic';
import { useGrow } from '../store';
import { useNav } from '../nav';
import { Check, Line, toast } from '../ui';
import { C, F, ICON } from '../theme';
import { Head, IconBtn, Month, Num } from './kit';

export default function Garden() {
  const { s, today } = useGrow(), { tabVisit } = useNav(), g = gardenInfo(s, today), first = firstUsedKey(s);
  const [last, setLast] = useState(firstOfMonth(today)); // the month on the right
  useEffect(() => { setLast(firstOfMonth(today)); }, [today, tabVisit]);
  const { width, height } = useWindowDimensions(), across = ((Math.min(width, 2046) - 370) / 3 - 36) / 7 - 3; // as big as the window allows
  const size = Math.floor(Math.max(24, Math.min(60, across, Math.max(36, (height - 480) / 6 - 5)))), round = { width: size, height: size, borderRadius: size / 2 }, big = size > 46;
  const three = [-2, -1, 0].map((n) => stepMonth(last, n));
  return (
    <View style={{ flexGrow: 1 }}>
      <Head title="Garden" sub={first ? `Growing since ${fmtShort(first)}` : ''}>
        <IconBtn d={ICON.left} label="Previous months" off={monthGrid(s, three[0], today).prevOff} onPress={() => setLast(stepMonth(last, -1))} />
        <IconBtn d={ICON.right} label="Next months" off={last >= firstOfMonth(today)} onPress={() => setLast(stepMonth(last, 1))} />
      </Head>
      <View style={g_.nums}>
        <Num n={g.cur} label={`${g.cur === 1 ? 'day' : 'days'} in a row`} size={84} /><Num n={g.best} label="best streak" size={84} /><Num n={g.total} label={`${g.total === 1 ? 'day' : 'days'} won`} size={84} />
        <View style={g_.next}>{g.next ? <Line strong {...g.next} pct={g.bar} /> : null}</View>
      </View>
      <View style={g_.months}>{three.map((m) => (
        <Month key={m} name={fmtMonthYear(m)} now={m === firstOfMonth(today) ? dow(today) : null} cells={monthGrid(s, m, today).cells.map((c) => {
          const w = c?.n === 3;
          return c ? (
            <Pressable disabled={c.kind === 'future'} onPress={() => toast(daySummary(s, c.key, today))} accessibilityLabel={`${c.key}: ${w ? 'day won' : c.n + ' of 3'}`} style={[g_.day, round, w ? { backgroundColor: c.today ? C.green : C.past } : c.today && g_.today]}>
              {w ? <Check size={big ? 22 : size < 30 ? 14 : 17} color={c.today ? C.on : C.pastTick} w={c.today ? 2.4 : 2} /> : <Text style={[g_.dayT, big && { fontSize: 17 }, (c.kind === 'future' || c.before) && { color: C.faint }, c.today && { fontFamily: F.bold, color: C.ink }]}>{c.date}</Text>}
              {c.bonus ? <View style={g_.fruit} /> : null}
            </Pressable>
          ) : null;
        })} />
      ))}</View>
    </View>
  );
}

const g_ = StyleSheet.create({
  nums: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 76, rowGap: 24, marginTop: 30, marginBottom: 34 },
  next: { flexGrow: 1, flexBasis: 260, maxWidth: 400, marginLeft: 'auto' },
  months: { flexDirection: 'row', gap: 18 },
  day: { alignItems: 'center', justifyContent: 'center' },
  today: { borderWidth: 2, borderColor: C.ink },
  dayT: { fontFamily: F.body, fontSize: 14, color: C.mut },
  fruit: { position: 'absolute', top: 0, right: 0, width: 9, height: 9, borderRadius: 5, backgroundColor: C.amber },
});
