// Progress: what the phone and the desktop page share. The three views' names, the charts, and the list of everything finished
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { daysBetween, dow, fmtLong, fmtShort, isWon, shiftK, WD, WDN, weekLabel, type Habit } from './logic';
import { bestOf, countOf, finished, habitShare, search, weekdays, weeksWon, type DidDay } from './progressLogic';
import { useGrow } from './store';
import { setNav, useNav, type PView } from './nav';
import { Bar, Check, Ico } from './ui';
import { C, F, ICON } from './theme';
import { useHover, useWide, WEB } from './wide';

const VIEWS: [PView, string][] = [['overview', 'Overview'], ['calendar', 'Calendar'], ['finished', 'Finished']];
export function Views() {
  const { pview } = useNav(), wide = useWide();
  return <View style={wide ? c.pills : c.tabs} accessibilityRole="tablist">{VIEWS.map(([k, label]) => <ViewTab key={k} on={k === pview} label={label} wide={wide} onPress={() => setNav({ pview: k })} />)}</View>;
}
function ViewTab({ on, label, wide, onPress }: { on: boolean; label: string; wide: boolean; onPress: () => void }) {
  const [hover, hoverProps] = useHover();
  return (
    <Pressable {...hoverProps} style={wide ? [c.pill, on ? { backgroundColor: C.cardOn } : hover && { backgroundColor: C.card }] : c.tab} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <Text style={[c.tabT, on && c.tabOn]}>{label}</Text>
    </Pressable>
  );
}

/* ───────── Bars ───────── */
// share: 0 to 1. top: the number above it. Point at a bar (or tap it) and its number shows too
type Col = { share: number; top: string; shown?: boolean; bright?: boolean; say: string; under?: string; strong?: boolean };
function Bars({ cols, h, gap, most, at, setAt }: { cols: Col[]; h: number; gap: number; most?: number; at: number; setAt: (i: number) => void }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      {cols.map((x, i) => (
        <Pressable key={i} {...(WEB ? { onMouseEnter: () => setAt(i), onMouseLeave: () => setAt(-1) } : null)} onPress={() => setAt(at === i && !WEB ? -1 : i)} style={{ flex: 1, paddingHorizontal: gap / 2, alignItems: 'center' }} accessibilityRole="button" accessibilityLabel={x.say}>
          <View style={{ height: h + 22, width: '100%', maxWidth: most, justifyContent: 'flex-end' }}>
            <Text allowFontScaling={false} numberOfLines={1} style={[c.top, !x.shown && at !== i && { opacity: 0 }]}>{x.top}</Text>
            <View style={{ height: Math.max(3, Math.round(h * x.share)), borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: !x.share ? C.fieldLine : x.bright ? C.green : C.bar }} />
          </View>
          {x.under ? <Text allowFontScaling={false} style={[c.axis, { marginTop: 8 }, x.strong && c.strong]}>{x.under}</Text> : null}
        </Pressable>
      ))}
    </View>
  );
}
// This week is bright; its number and the best week's always show
export function WeeksChart({ h, gap }: { h: number; gap: number }) {
  const { s, today } = useGrow(), [at, setAt] = useState(-1), l = weeksWon(s, today), last = l.length - 1, best = bestOf(l.map((x) => x.n)), full = Math.max(4, l[best]?.n || 0); // the best week fills the height
  const say = (i: number) => weekLabel(l[i].mon, today);
  return (
    <View>
      <Bars h={h} gap={gap} most={26 + gap} at={at} setAt={setAt} cols={l.map((x, i) => ({ share: x.n / full, top: String(x.n), shown: i === last || i === best, bright: i === last, say: `${say(i)}: ${x.n} of 7 days won` }))} />
      <View style={c.foot}><Text allowFontScaling={false} style={c.axis} numberOfLines={1}>{at >= 0 && at < last ? say(at) : fmtShort(l[0].mon)}</Text><Text allowFontScaling={false} style={[c.axis, c.strong]}>This week</Text></View>
    </View>
  );
}
// The best day is bright; today's letter is bold
export function WeekdaysChart({ h, gap }: { h: number; gap: number }) {
  const { s, today } = useGrow(), [at, setAt] = useState(-1), l = weekdays(s, today), best = bestOf(l.map((x) => x.pct)), full = Math.max(50, l[best]?.pct || 0);
  return <Bars h={h} gap={gap} at={at} setAt={setAt} cols={l.map((x, i) => ({ share: (x.pct || 0) / full, top: x.pct === null ? '–' : `${x.pct}%`, shown: i === best, bright: i === best, under: WD[i], strong: i === dow(today), say: `${WDN[i]}: ${x.won} of ${x.of} won` }))} />;
}
export function HabitsChart({ items, gap }: { items: Habit[]; gap: number }) {
  const { today } = useGrow();
  return (
    <View style={{ gap }}>
      {items.map((x) => { const n = habitShare(x, today); return (
        <View key={x.id} style={{ gap: 8 }} accessible accessibilityLabel={`${x.name}: ${n === null ? 'nothing planned yet' : `done ${n}% of the time`}`}>
          <View style={c.habit}><Text style={c.habitT} numberOfLines={1}>{x.name}</Text><Text style={c.habitN}>{n === null ? '–' : `${n}%`}</Text></View>
          <Bar pct={n || 0} h={6} color={C.bar} track={C.fieldLine} />
        </View>
      ); })}
    </View>
  );
}
// Without a won day the first two charts have nothing to say
export function useCharts() {
  const { s } = useGrow();
  return { won: Object.values(s.days).some(isWon), habits: s.settings.habits ? s.habits.items : [] };
}
export const FIRST = 'Win your first day and your charts start here.';

/* ───────── Finished ───────── */
const PAGE = 30; // days
const dayName = (k: string, today: string) => (k === today ? 'Today · ' : k === shiftK(today, -1) ? 'Yesterday · ' : '') + fmtLong(k) + yearOf(k, today);
const yearOf = (k: string, today: string) => (daysBetween(k, today) > 300 ? `, ${k.slice(0, 4)}` : ''); // only where it could be another year's day
// auto: opened with a button, which also closes it
export function Find({ q, setQ, auto }: { q: string; setQ: (v: string) => void; auto?: boolean }) {
  return (
    <View style={c.find}>
      <Ico d={ICON.search} size={19} color={C.mut} />
      <TextInput value={q} onChangeText={setQ} autoFocus={auto} placeholder="Find something" placeholderTextColor={C.placeholder} returnKeyType="search" maxLength={80} style={c.findT} accessibilityLabel="Find something you finished" />
      {q && !auto ? <Pressable onPress={() => setQ('')} hitSlop={12} accessibilityRole="button" accessibilityLabel="Clear"><Ico d={ICON.close} size={17} color={C.mut} w={2} /></Pressable> : null}
    </View>
  );
}
export function Finished({ q }: { q: string }) {
  const { s, today } = useGrow(), wide = useWide(), [days, setDays] = useState(PAGE);
  const all = finished(s), l = search(all, q), n = countOf(l), finding = !!q.trim();
  if (!all.length) return <Text style={c.none}>What you finish shows up here.</Text>;
  const first = all[all.length - 1].key, things = n === 1 ? 'thing' : 'things';
  return (
    <View style={wide && { maxWidth: 760 }}>
      <View style={c.count} accessible>
        <Text allowFontScaling={false} style={[c.countN, wide && { fontSize: 72, lineHeight: 80, letterSpacing: -2.9 }]}>{n}</Text>
        <Text style={[c.countT, wide && { fontSize: 18 }]}>{finding ? `${things} found` : `${things} ${wide ? 'finished ' : ''}since ${fmtShort(first)}${yearOf(first, today)}`}</Text>
      </View>
      {l.slice(0, days).map((d) => <Day key={d.key} d={d} today={today} />)}
      {l.length > days ? <Pressable style={c.more} onPress={() => setDays(days + PAGE)} accessibilityRole="button"><Text style={c.moreT}>Show more</Text></Pressable> : null}
    </View>
  );
}
function Day({ d, today }: { d: DidDay; today: string }) {
  return (
    <View style={{ marginTop: 22 }}>
      <Text style={c.day}>{dayName(d.key, today)}</Text>
      {d.items.map((x, i) => (
        <View key={i} style={c.did} accessible>
          <Check size={17} color={C.pastTick} w={2} />
          <Text style={c.didT}>{x.t}</Text>
          <Text style={c.tag} numberOfLines={1}>{x.tag}</Text>
        </View>
      ))}
    </View>
  );
}

const c = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 22, marginTop: 10 },
  tab: { height: 44, justifyContent: 'center' },
  pills: { flexDirection: 'row', gap: 4, marginTop: -7 },
  pill: { height: 40, paddingHorizontal: 14, borderRadius: 12, justifyContent: 'center' },
  tabT: { fontFamily: F.body, fontSize: 16, color: C.mut },
  tabOn: { fontFamily: F.semi, color: C.ink },
  top: { alignSelf: 'center', minWidth: 48, height: 20, fontFamily: F.semi, fontSize: 13, lineHeight: 18, textAlign: 'center', color: C.ink },
  axis: { fontFamily: F.body, fontSize: 13, lineHeight: 18, color: C.mut },
  strong: { fontFamily: F.bold, color: C.ink },
  foot: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 8 },
  habit: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  habitT: { flex: 1, minWidth: 0, fontFamily: F.body, fontSize: 16, lineHeight: 22, color: C.ink },
  habitN: { fontFamily: F.body, fontSize: 15, color: C.mut },
  find: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 44, borderRadius: 13, paddingHorizontal: 14, backgroundColor: C.card },
  findT: { flex: 1, minWidth: 0, fontFamily: F.body, fontSize: 16, color: C.ink, padding: 0, margin: 0 },
  none: { fontFamily: F.body, fontSize: 16, lineHeight: 23, color: C.mut, marginTop: 28 },
  count: { flexDirection: 'row', alignItems: 'baseline', gap: 12, marginTop: 22 },
  countN: { fontFamily: F.display, fontSize: 60, lineHeight: 68, letterSpacing: -2.4, color: C.ink },
  countT: { flexShrink: 1, fontFamily: F.body, fontSize: 16, color: C.mut },
  day: { fontFamily: F.body, fontSize: 14.5, lineHeight: 20, color: C.mut, marginBottom: 4 },
  did: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 40, paddingVertical: 6 },
  didT: { flex: 1, minWidth: 0, fontFamily: F.body, fontSize: 17, lineHeight: 23, color: C.ink },
  tag: { maxWidth: '38%', fontFamily: F.body, fontSize: 14, color: C.mut },
  more: { minHeight: 48, marginTop: 18, alignSelf: 'flex-start', justifyContent: 'center' },
  moreT: { fontFamily: F.semi, fontSize: 16, color: C.mut },
});
