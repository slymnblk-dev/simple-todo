// Desktop: Time blocks. A day (what's on now and the day's list, or big cards) or the whole week.
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { blocksOf, clean, keepFrom, minLeft, nowView } from '../blockLogic';
import { fmtDayShort, fmtLong, fmtShort, monOf, shiftK, type BlockView } from '../logic';
import { update, useGrow } from '../store';
import { plan, setNav, useNav } from '../nav';
import { focusBlock } from '../projects';
import { useMinutes } from '../screens/Blocks';
import { C, F, ICON } from '../theme';
import { AddBtn, Head, IconBtn, k, Pills } from './kit';
import Week from './Week';
import { Cards, Day } from './DayView';

const AHEAD = 26; // weeks you can look ahead
const VIEWS: [BlockView, string, string][] = [['day', 'Day', ICON.dayView], ['cards', 'Cards', ICON.cardsView], ['week', 'Week', ICON.weekView]];
export default function BlocksWide({ height }: { height: number }) {
  const { s, today } = useGrow(), { tabVisit } = useNav(), now = useMinutes(), { width } = useWindowDimensions();
  const [day, setDay] = useState(today);
  useEffect(() => { setDay(today); }, [today, tabVisit]);
  const view = s.settings.blockView, week = view === 'week', mon = monOf(day), end = shiftK(mon, 6), here = week ? mon === monOf(today) : day === today, tight = width < 1280;
  const low = keepFrom(today), high = shiftK(monOf(today), 7 * AHEAD + 6);
  const go = (n: number) => { const to = shiftK(day, n); setDay(to < low ? low : to > high ? high : to); };
  const v = nowView(clean(s, blocksOf(s, today)), now), cur = v.cur, left = cur ? minLeft(v.until!, now) : 0, on = { now, cur: cur?.id, left };
  plan.day = here ? undefined : week ? (mon > today ? mon : today) : day > today ? day : today;
  useEffect(() => () => { plan.day = undefined; }, []);
  const add = () => setNav({ block: { id: null, ...plan } });
  const date = week ? `${fmtShort(mon)} – ${tight && mon.slice(0, 7) === end.slice(0, 7) ? +end.slice(8) : fmtShort(end)}` : tight ? fmtDayShort(day) : fmtLong(day);
  return (
    <View style={{ flexGrow: 1 }}>
      <Head title="Time blocks" sub={<><Pills value={view} options={VIEWS} tight={tight} onChange={(x) => update((st) => { st.settings.blockView = x; })} /><Text style={[k.sub, { marginLeft: tight ? 8 : 14, marginTop: -7 }]} numberOfLines={1}>{date}</Text></>}>
        {/* the day views say what's on now themselves */}
        {week && here && cur && width >= 1400 ? <Pressable style={b.now} onPress={() => focusBlock(cur.id, left)} accessibilityRole="button" accessibilityLabel={`Focus on ${cur.t}`}><Text style={b.nowT} numberOfLines={1}>{cur.t}</Text><Text style={[b.link, { flexShrink: 0 }]} numberOfLines={1}>{`${left} min left · Focus`}</Text></Pressable> : null}
        {here ? null : <Pressable style={b.back} onPress={() => setDay(today)} accessibilityRole="button" accessibilityLabel={week ? 'This week' : 'Back to today'}><Text style={b.link} numberOfLines={1}>{week && !tight ? 'This week' : 'Today'}</Text></Pressable>}
        <IconBtn d={ICON.left} label={week ? 'Previous week' : 'Previous day'} off={week ? mon <= monOf(low) : day <= low} onPress={() => go(week ? -7 : -1)} />
        <IconBtn d={ICON.right} label={week ? 'Next week' : 'Next day'} off={week ? mon >= monOf(high) : day >= high} onPress={() => go(week ? 7 : 1)} />
        <AddBtn label="Add a block" short={tight} onPress={add} />
      </Head>
      {week ? <Week height={height} mon={mon} on={on} /> : view === 'cards' ? <Cards key={day} height={height} day={day} on={on} /> : <Day key={day} day={day} now={now} />}
    </View>
  );
}

const b = StyleSheet.create({
  now: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 40, paddingHorizontal: 14, marginRight: 6, borderRadius: 12, backgroundColor: C.card, flexShrink: 1, minWidth: 0, maxWidth: 420 },
  nowT: { flexShrink: 1, fontFamily: F.semi, fontSize: 15, color: C.ink },
  link: { fontFamily: F.semi, fontSize: 15, color: C.green },
  back: { flexShrink: 0, height: 40, paddingHorizontal: 12, justifyContent: 'center' },
});
