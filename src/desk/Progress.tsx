// Progress on desktop: Overview, Calendar (three months next to each other) or Finished
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { daySummary, dow, firstOfMonth, fmtMonthYear, gardenInfo, monthGrid, stepMonth } from '../logic';
import { useGrow } from '../store';
import { useNav } from '../nav';
import { Check, Line, toast } from '../ui';
import { C, F, ICON } from '../theme';
import { Find, Finished, HabitsChart, useCharts, Views, WeekdaysChart, WeeksChart } from '../Charts';
import { Card, Head, Hero, IconBtn, Month, Num, Split } from './kit';

export default function Progress({ height }: { height: number }) {
  const { s, today } = useGrow(), { pview, tabVisit } = useNav(), [q, setQ] = useState('');
  const [last, setLast] = useState(firstOfMonth(today)); // Calendar: the month on the right
  useEffect(() => { setLast(firstOfMonth(today)); }, [today, pview, tabVisit]);
  useEffect(() => { setQ(''); }, [pview, tabVisit]);
  return (
    <View style={{ flexGrow: 1 }}>
      <Head title="Progress" sub={<Views />}>
        {pview === 'calendar' ? <>
          <IconBtn d={ICON.left} label="Previous months" off={monthGrid(s, stepMonth(last, -2), today).prevOff} onPress={() => setLast(stepMonth(last, -1))} />
          <IconBtn d={ICON.right} label="Next months" off={last >= firstOfMonth(today)} onPress={() => setLast(stepMonth(last, 1))} />
        </> : pview === 'finished' ? <View style={{ width: 260 }}><Find q={q} setQ={setQ} /></View> : null}
      </Head>
      {pview === 'overview' ? <Overview height={height} /> : pview === 'calendar' ? <Calendar last={last} /> : <Finished q={q} />}
    </View>
  );
}

function Overview({ height }: { height: number }) {
  const { s, today } = useGrow(), { won, habits } = useCharts(), g = gardenInfo(s, today), tight = useWindowDimensions().width < 1300;
  const high = Math.max(330, Math.min(640, height - 325)), card = [g_.card, { minHeight: high }, tight && { paddingHorizontal: 20 }]; // the cards fill the window
  if (!won) return ( // no day won yet: nothing to draw, so the first streak stands big on the left
    <Split right={habits.length ? <><Text style={[g_.part, { marginBottom: 26 }]}>Habits</Text><HabitsChart items={habits} gap={habits.length > 9 ? 20 : 30} /></> : null}>
      <View style={g_.zero}><Text allowFontScaling={false} style={g_.zeroN}>{g.cur}</Text><Text style={g_.zeroT}>{'days in\na row'}</Text></View>
      <Text style={g_.first}>Win today to start your first streak.</Text>
    </Split>
  );
  const roomy = habits.length * 62 + 78 <= high; // big numbers while they fit
  return (
    <View style={{ marginTop: 30, gap: 34 }}>
      <View style={g_.nums}><Num n={g.cur} label={`${g.cur === 1 ? 'day' : 'days'} in a row`} size={84} /><Num n={g.best} label="best streak" size={84} /><Num n={g.total} label={`${g.total === 1 ? 'day' : 'days'} won`} size={84} /></View>
      <View style={[g_.cards, habits.length * 46 + 86 > high && { alignItems: 'flex-start' }]}>
        <Card style={[card, { flex: 1.25 }]}><Text style={g_.part}>Days won each week</Text><WeeksChart h={high - 146} gap={tight ? 5 : 9} /></Card>
        <Card style={card}><Text style={g_.part}>Your weekdays</Text><WeekdaysChart h={high - 146} gap={tight ? 8 : 12} /></Card>
        {habits.length ? <Card style={[card, { justifyContent: 'flex-start' }, roomy && { gap: 14 }]}><Text style={g_.part}>Habits</Text><HabitsChart items={habits} big={roomy} gap={!roomy ? Math.max(10, Math.min(16, (high - 96 - habits.length * 36) / (habits.length - 1))) : Math.min(64, (high - 86 - habits.length * 46) / Math.max(1, habits.length - 1))} /></Card> : null}
      </View>
    </View>
  );
}

function Calendar({ last }: { last: string }) {
  const { s, today } = useGrow(), g = gardenInfo(s, today), three = [-2, -1, 0].map((n) => stepMonth(last, n));
  const { width, height } = useWindowDimensions(), across = ((Math.min(width, 2046) - 370) / 3 - 36) / 7 - 3; // as big as the window allows
  const size = Math.floor(Math.max(24, Math.min(60, across, Math.max(36, (height - 420) / 6 - 5)))), round = { width: size, height: size, borderRadius: size / 2 }, big = size > 46;
  return (
    <View style={{ marginTop: 30, gap: 30 }}>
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
      {g.next ? <Line strong {...g.next} pct={g.bar} /> : null}
    </View>
  );
}

const g_ = StyleSheet.create({
  nums: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 76, rowGap: 24 },
  cards: { flexDirection: 'row', gap: 18 },
  card: { flex: 1, minWidth: 0, justifyContent: 'space-between', gap: 24 },
  part: { fontFamily: F.bold, fontSize: 17, lineHeight: 24, color: C.ink },
  zero: { flexDirection: 'row', alignItems: 'flex-end', gap: 30 },
  zeroN: { fontFamily: F.display, fontSize: 250, lineHeight: 232, letterSpacing: -10, color: C.ink, marginLeft: -8 },
  zeroT: { fontFamily: F.body, fontSize: 24, lineHeight: 33, color: C.soft, marginBottom: 24 },
  first: { fontFamily: F.body, fontSize: 20, lineHeight: 28, color: C.mut, marginTop: 40 },
  months: { flexDirection: 'row', gap: 18 },
  day: { alignItems: 'center', justifyContent: 'center' },
  today: { borderWidth: 2, borderColor: C.ink },
  dayT: { fontFamily: F.body, fontSize: 14, color: C.mut },
  fruit: { position: 'absolute', top: 0, right: 0, width: 9, height: 9, borderRadius: 5, backgroundColor: C.amber },
});
