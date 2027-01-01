// Desktop: Time blocks, one day. Day: what's on now in big letters, and next to it the whole day as a list. Cards: one big card for each block.
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { blocksOf, clean, doneLine, fmtMin, fmtTime, type Block } from '../blockLogic';
import { fmtWeekday } from '../logic';
import { useGrow } from '../store';
import { setNav } from '../nav';
import { toggleBlock } from '../blocks';
import { focusBlock } from '../projects';
import { MarkDone, nowText, tick, useNowBlock } from '../screens/Blocks';
import { Check, Ico } from '../ui';
import { C, F, ICON } from '../theme';
import { useHover } from '../wide';
import { Empty, Hero, HoverBtn, Split, useRoom } from './kit';
import type { Now } from './Week';

type Props = { height: number; day: string; on: Now };
const TOP = 173; // what's above and below the cards
const edit = (b: Block) => setNav({ block: { id: b.id } });
const times = (b: Block) => `${fmtTime(b.at)} – ${fmtTime(Math.min(1440, b.at + b.min))}`;
const useDay = (day: string) => { const { s, today } = useGrow(); return { s, today, past: day < today, l: clean(s, blocksOf(s, day)).sort((a, b) => a.at - b.at) }; };

/* ───────── Day ───────── */
export function Day({ day, now }: { day: string; now: number }) {
  const { today, past, l } = useDay(day);
  if (!l.length) return past ? <Empty over={fmtWeekday(day)} text={'Nothing\nplanned'} /> : <First day={day} today={today} />;
  return day === today ? <Today l={l} now={now} /> : <Other l={l} day={day} past={past} />;
}
const First = ({ day, today }: { day: string; today: string }) => <Empty over={day === today ? 'Today' : fmtWeekday(day)} text={'What’s\nfirst?'} btn="Add a block" onPress={() => setNav({ block: { id: null, ...(day === today ? {} : { day }) } })} />;
function Today({ l, now }: { l: Block[]; now: number }) {
  const { v, b, left, done, finish, share } = useNowBlock(l, now), on = b && !done ? b : undefined;
  const over = b ? `${fmtMin(left)} left · until ${fmtTime(v.until!)}` : v.next ? `Now · until ${fmtTime(v.next.at)}` : v.kind === 'free' ? 'Now' : 'Today';
  return (
    <Split right={<List l={l} now={now} on={on?.id} left={left} finish={finish} />}>
      <Hero over={over} text={nowText(v)} share={share} quick={done} open={b ? () => { if (!done) edit(b); } : undefined} label={b ? `Edit: ${b.t}` : undefined}>
        {b ? <><MarkDone filled t={b.t} done={done} onPress={finish} />{done ? null : <Pressable style={d.focus} onPress={() => focusBlock(b.id, left)} accessibilityRole="button" accessibilityLabel={`Focus on ${b.t}`}><Text style={d.focusT}>Focus</Text></Pressable>}</>
          : <Text style={d.line}>{v.kind === 'done' ? doneLine(l) : v.next ? <>{`${fmtMin(Math.max(1, Math.ceil(v.next.at - now)))} until `}<Text style={{ fontFamily: F.semi }}>{v.next.t}</Text></> : `${v.missed.length} left for today`}</Text>}
      </Hero>
    </Split>
  );
}
// Another day: what's planned, or what came of it
function Other({ l, day, past }: { l: Block[]; day: string; past: boolean }) {
  const n = l.filter((b) => b.d).length;
  return (
    <Split right={<List l={l} now={past ? 1441 : -1} />}>
      <Hero over={past ? fmtWeekday(day) : `${l.length} ${l.length === 1 ? 'block' : 'blocks'} planned`} text={past ? `${n} of ${l.length}\ndone` : fmtWeekday(day)} share={past && n === l.length ? 1 : null} />
    </Split>
  );
}
// The whole day, in order. Everything can be ticked, and opens with a click
function List({ l, now, on, left = 0, finish }: { l: Block[]; now: number; on?: string; left?: number; finish?: () => void }) {
  const { high } = useRoom(), low = l.length * 70 > high; // a full day: closer together
  return <View style={{ gap: low ? 2 : 6 }}>{l.map((b) => <Line key={b.id} b={b} low={low} on={b.id === on} gone={b.at + b.min <= now} time={b.id === on ? `${fmtMin(left)} left` : times(b)} onTick={b.id === on ? finish! : () => (finish && !b.d ? tick(b) : toggleBlock(b.id))} />)}</View>;
}
function Line({ b, low, on, gone, time, onTick }: { b: Block; low: boolean; on: boolean; gone: boolean; time: string; onTick: () => void }) {
  const [hover, hoverProps] = useHover(), quiet = b.d || gone, under = useRoom().side < 400 && b.t.length > 24; // narrow: a long name gets the whole width, its time goes below
  return (
    <View {...hoverProps} style={[d.li, low && { minHeight: 52 }, on ? { backgroundColor: C.cardOn } : hover && { backgroundColor: C.card }]}>
      <Pressable style={d.liTick} onPress={onTick} accessibilityRole="checkbox" aria-checked={b.d} accessibilityLabel={(b.d ? 'Mark not done: ' : 'Mark done: ') + b.t}><View style={[d.small, on && d.smallNow, b.d && d.smallOn]}>{b.d ? <Check size={14} color={C.pastTick} w={2.2} /> : null}</View></Pressable>
      <Pressable style={[d.liOpen, under && d.liUnder]} onPress={() => edit(b)} accessibilityRole="button" accessibilityLabel={`Edit: ${b.t}, ${fmtTime(b.at)}`}>
        <Text style={[d.liT, under && { flex: 0, flexBasis: 'auto' }, quiet && { color: C.mut }, on && { fontFamily: F.semi }]}>{b.t}</Text>
        <Text style={[d.liAt, on && { fontFamily: F.semi, color: C.soft }]} numberOfLines={1}>{time}</Text>
      </Pressable>
    </View>
  );
}
// A finished one among the cards
function Row({ b }: { b: Block }) {
  return (
    <View style={d.row}>
      <Pressable style={d.col} onPress={() => toggleBlock(b.id)} accessibilityRole="checkbox" aria-checked={b.d} accessibilityLabel={`Mark not done: ${b.t}`}><View style={[d.small, d.smallOn]}><Check size={14} color={C.pastTick} w={2.2} /></View></Pressable>
      <Pressable style={d.name} onPress={() => edit(b)} accessibilityRole="button" accessibilityLabel={`Edit: ${b.t}`}>
        <Text style={d.nameT} numberOfLines={2}>{b.t}</Text>
        <Text style={d.note}>{times(b)}</Text>
      </Pressable>
    </View>
  );
}

/* ───────── Cards ───────── */
export function Cards({ height, day, on }: Props) {
  const { today, past, l } = useDay(day), isT = day === today, [open, setOpen] = useState(false);
  const left = l.filter((b) => !b.d), did = l.filter((b) => b.d), fold = isT && left.length > 0 && did.length > 0; // today, what's finished makes room
  const late = (b: Block) => isT && !b.d && b.id !== on.cur && b.at <= on.now, next = isT ? left.find((b) => b.at > on.now) : undefined, free = isT && !on.cur && next;
  // what's on first, then what's next; what was missed comes last, as on the phone
  const list = fold || isT ? [...left.filter((b) => !late(b)), ...left.filter(late), ...(fold ? [] : did)] : l;
  const size = Math.max(96, Math.min(134, (height - TOP + 14 - (fold ? 86 : 0) - (free ? 44 : 0)) / Math.max(1, list.length) - 14));
  if (!l.length) return past ? <Empty over={fmtWeekday(day)} text={'Nothing\nplanned'} /> : <First day={day} today={today} />;
  return (
    <View style={{ marginTop: 30, gap: 14 }}>
      {fold ? (
        <View style={d.fold}>
          <Pressable style={d.foldHead} onPress={() => setOpen(!open)} accessibilityRole="button" aria-expanded={open}>
            <View style={d.foldTick}><Check size={15} /></View><Text style={d.foldT}>{`${did.length} done`}</Text>
            <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}><Ico d={ICON.down} size={16} color={C.mut} w={2.2} /></View>
          </Pressable>
          {open ? <View style={{ paddingBottom: 14 }}>{did.map((b) => <Row key={b.id} b={b} />)}</View> : null}
        </View>
      ) : null}
      {isT && !left.length ? <Text style={d.all}>{`All done · ${doneLine(l)}`}</Text> : null}
      {free ? <View style={d.free}><View style={d.dot} /><Text style={d.head}>{`Free until ${fmtTime(next.at)}`}</Text></View> : null}
      {list.map((b) => <BlockCard key={b.id} b={b} size={size} isT={isT} now={b.id === on.cur && !b.d} next={b === next && !on.cur} late={late(b)} left={on.left} />)}
    </View>
  );
}
function BlockCard({ b, size, isT, now, next, late, left }: { b: Block; size: number; isT: boolean; now: boolean; next: boolean; late: boolean; left: number }) {
  const [hover, hoverProps] = useHover(), first = now || next, low = size < 120;
  const sub = now ? `${fmtMin(left)} left · ${times(b)}` : late ? `Planned for ${fmtTime(b.at)}` : times(b) + (next ? ' · up next' : '');
  return (
    <View {...hoverProps} style={[d.card, { minHeight: size }, first && { backgroundColor: C.cardOn }]}>
      <Pressable style={d.check} onPress={() => (isT && !b.d ? tick(b) : toggleBlock(b.id))} accessibilityRole="checkbox" aria-checked={b.d} accessibilityLabel={(b.d ? 'Mark not done: ' : 'Mark done: ') + b.t}>
        <View style={[d.ring, first && { borderWidth: 2, borderColor: C.amber }, b.d && { borderWidth: 0, backgroundColor: isT ? C.green : C.past }]}>{b.d ? <Check size={20} color={isT ? C.on : C.pastTick} /> : null}</View>
      </Pressable>
      <Pressable style={d.cardOpen} onPress={() => edit(b)} accessibilityRole="button" accessibilityLabel={`Edit: ${b.t}, ${fmtTime(b.at)}`}>
        <Text style={d.sub}>{sub}</Text>
        <Text style={[d.cardT, (low || b.t.length > 60) && { fontSize: 23, lineHeight: 30 }, b.d && { color: C.mut }]}>{b.t}</Text>
      </Pressable>
      {isT && !b.d ? <HoverBtn shown={now || hover} label="Focus" name={`Focus on ${b.t}`} color={C.green} onPress={() => focusBlock(b.id, now ? left : b.min)} /> : null}
    </View>
  );
}

const d = StyleSheet.create({
  head: { fontFamily: F.body, fontSize: 17, lineHeight: 24, color: C.mut },
  line: { flexShrink: 1, fontFamily: F.body, fontSize: 20, lineHeight: 28, color: C.ink },
  focus: { height: 54, paddingHorizontal: 14, justifyContent: 'center' },
  focusT: { fontFamily: F.semi, fontSize: 17, color: C.green },
  li: { flexDirection: 'row', alignItems: 'center', minHeight: 64, borderRadius: 16, marginHorizontal: -18 },
  liTick: { width: 64, alignSelf: 'stretch', paddingLeft: 18, justifyContent: 'center' },
  liOpen: { flex: 1, minWidth: 0, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 16, paddingRight: 18, paddingVertical: 8 },
  liUnder: { flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', gap: 2 },
  liT: { flex: 1, minWidth: 0, fontFamily: F.body, fontSize: 19, lineHeight: 25, color: C.ink },
  liAt: { flexShrink: 0, fontFamily: F.body, fontSize: 16, color: C.mut, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  col: { width: 68, minHeight: 32, justifyContent: 'center' },
  small: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: C.faint, alignItems: 'center', justifyContent: 'center' },
  smallNow: { borderWidth: 2, borderColor: C.amber },
  smallOn: { borderWidth: 0, backgroundColor: C.past },
  name: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center', paddingVertical: 5 },
  nameT: { fontFamily: F.body, fontSize: 17, lineHeight: 23, color: C.soft },
  note: { fontFamily: F.body, fontSize: 13.5, lineHeight: 18, color: C.mut },
  fold: { borderRadius: 20, backgroundColor: C.card, paddingHorizontal: 28 },
  foldHead: { flexDirection: 'row', alignItems: 'center', gap: 16, height: 72 },
  foldTick: { width: 26, height: 26, borderRadius: 13, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
  foldT: { flex: 1, fontFamily: F.semi, fontSize: 17, color: C.ink },
  free: { flexDirection: 'row', alignItems: 'center', gap: 34, height: 30, paddingLeft: 46 },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: C.amber },
  all: { fontFamily: F.semi, fontSize: 18, lineHeight: 25, color: C.green },
  card: { flexDirection: 'row', alignItems: 'center', gap: 22, borderRadius: 20, backgroundColor: C.card, paddingVertical: 16, paddingHorizontal: 28 },
  check: { width: 50, height: 50, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 48, height: 48, borderRadius: 24, borderWidth: 1.5, borderColor: C.faint, alignItems: 'center', justifyContent: 'center' },
  cardOpen: { flex: 1, minWidth: 0, alignSelf: 'stretch', justifyContent: 'center' },
  sub: { fontFamily: F.body, fontSize: 14, lineHeight: 20, color: C.mut, fontVariant: ['tabular-nums'] },
  cardT: { fontFamily: F.semi, fontSize: 29, lineHeight: 36, letterSpacing: -0.4, color: C.ink, marginTop: 2 },
});
