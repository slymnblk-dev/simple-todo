// Desktop: Time blocks, one day. Timeline: the hours, and next to them what's on now. Cards: one big card for each block.
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { blocksOf, clean, doneLine, fmtMin, fmtTime, type Block } from '../blockLogic';
import { fmtShort, fmtWeekday } from '../logic';
import { useGrow } from '../store';
import { setNav } from '../nav';
import { toggleBlock } from '../blocks';
import { focusBlock } from '../projects';
import { MarkDone, nextLine, nowText, tick, useNowBlock } from '../screens/Blocks';
import { FillName } from '../screens/Projects';
import { focusSize } from '../screens/ProjectOverlays';
import { Check, Ico } from '../ui';
import { C, F, ICON } from '../theme';
import { EDGE, PAD, SIDEBAR, useHover } from '../wide';
import { Card, HoverBtn } from './kit';
import { Hours, type Now } from './Week';

type Props = { height: number; day: string; on: Now };
const TOP = 173, GAP = 44, TEXT = 76; // what's above and below the page, between the two halves, and the biggest letters
const edit = (b: Block) => setNav({ block: { id: b.id } });
const times = (b: Block) => `${fmtTime(b.at)} – ${fmtTime(Math.min(1440, b.at + b.min))}`;
const useDay = (day: string) => { const { s, today } = useGrow(); return { s, today, past: day < today, l: clean(s, blocksOf(s, day)).sort((a, b) => a.at - b.at) }; };

/* ───────── Timeline ───────── */
export function Timeline({ height, day, on }: Props) {
  const { s, today, l } = useDay(day), { width } = useWindowDimensions(), high = Math.max(528, height - TOP);
  const room = ((Math.min(1800, width - (s.settings.hideMenu ? EDGE : SIDEBAR) - EDGE) - 2 * PAD - GAP) * 0.45) - 80;
  return (
    <View style={d.split}>
      <View style={{ flex: 55, minWidth: 0 }}><Hours high={high} days={[day]} blocks={l} on={on} /></View>
      <Card style={[d.panel, { minHeight: high }]}>{day === today ? <NowPanel l={l} now={on.now} room={room} /> : <DayPanel l={l} day={day} room={room} />}</Card>
    </View>
  );
}
function NowPanel({ l, now, room }: { l: Block[]; now: number; room: number }) {
  const { v, b, left, done, finish, share } = useNowBlock(l, now), text = nowText(v);
  const head = b ? `${fmtMin(left)} left · until ${fmtTime(v.until!)}` : v.next ? `Now · until ${fmtTime(v.next.at)}` : v.kind === 'free' ? 'Now' : 'Today';
  const name = <FillName text={text} share={share} quick={done} size={focusSize(text, TEXT, room, 250)} />;
  // the timeline shows them all: here only what comes next, and what still waits for a tick
  const rest = v.kind === 'done' ? [] : [...v.missed.map((x) => <Row key={x.id} b={x} tickable note={`Planned for ${fmtTime(x.at)}`} />), ...v.later.slice(0, 3).map((x, i) => <Row key={x.id} b={x} strong={!i} />)];
  return (
    <>
      <Text style={d.head}>{head}</Text>
      {b ? <Pressable style={d.hero} onPress={() => { if (!done) edit(b); }} accessibilityRole="button" accessibilityLabel={`Edit: ${b.t}`}>{name}</Pressable> : <View style={d.hero}>{name}</View>}
      <View style={d.under}>
        {b ? <><MarkDone t={b.t} done={done} onPress={finish} />{done ? null : <Pressable style={d.focus} onPress={() => focusBlock(b.id, left)} accessibilityRole="button" accessibilityLabel={`Focus on ${b.t}`}><Text style={d.focusT}>Focus</Text></Pressable>}</>
          : v.kind === 'empty' ? <AddFirst /> : <Text style={d.line}>{v.kind === 'done' ? doneLine(l) : nextLine(v, now)}</Text>}
      </View>
      {rest.length ? <View style={d.rest}>{rest}</View> : null}
    </>
  );
}
// Another day: what's planned, or what came of it
function DayPanel({ l, day, room }: { l: Block[]; day: string; room: number }) {
  const { past } = useDay(day), n = l.filter((b) => b.d).length;
  const text = l.length ? (past ? `${n} of ${l.length}\ndone` : fmtWeekday(day)) : past ? 'Nothing\nplanned' : 'What’s\nfirst?';
  return (
    <>
      <Text style={d.head}>{past || !l.length ? `${fmtWeekday(day)}, ${fmtShort(day)}` : `${l.length} ${l.length === 1 ? 'block' : 'blocks'} planned`}</Text>
      <View style={d.hero}><FillName text={text} share={!l.length ? 0 : past && n === l.length ? 1 : null} size={focusSize(text, TEXT, room, 250)} /></View>
      {l.length || past ? null : <View style={d.under}><AddFirst day={day} /></View>}
      {l.length ? <View style={d.rest}>{l.map((b) => <Row key={b.id} b={b} tickable={past} note={past ? fmtTime(b.at) : undefined} />)}</View> : null}
    </>
  );
}
const AddFirst = ({ day }: { day?: string }) => <Pressable style={d.add} onPress={() => setNav({ block: { id: null, ...(day ? { day } : {}) } })} accessibilityRole="button"><Text style={d.addT}>Add a block</Text></Pressable>;
function Row({ b, tickable, note, strong }: { b: Block; tickable?: boolean; note?: string; strong?: boolean }) {
  return (
    <View style={d.row}>
      {tickable ? <Pressable style={d.col} onPress={() => toggleBlock(b.id)} accessibilityRole="checkbox" accessibilityState={{ checked: b.d }} accessibilityLabel={(b.d ? 'Mark not done: ' : 'Mark done: ') + b.t}><View style={[d.small, b.d && d.smallOn]}>{b.d ? <Check size={14} color={C.pastTick} w={2.2} /> : null}</View></Pressable>
        : <Text style={[d.col, d.at]} numberOfLines={1}>{fmtTime(b.at)}</Text>}
      <Pressable style={d.name} onPress={() => edit(b)} accessibilityRole="button" accessibilityLabel={`Edit: ${b.t}`}>
        <Text style={[d.nameT, strong && { fontFamily: F.semi, color: C.ink }]} numberOfLines={2}>{b.t}</Text>
        {note ? <Text style={d.note}>{note}</Text> : null}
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
  if (!l.length) return <View style={{ marginTop: 44, alignItems: 'flex-start' }}><Text style={d.big} accessibilityRole="header">{past ? 'Nothing planned' : 'What’s first?'}</Text>{past ? null : <View style={{ marginTop: 28 }}><AddFirst day={isT ? undefined : day} /></View>}</View>;
  return (
    <View style={{ marginTop: 30, gap: 14 }}>
      {fold ? (
        <View style={d.fold}>
          <Pressable style={d.foldHead} onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }}>
            <View style={d.foldTick}><Check size={15} /></View><Text style={d.foldT}>{`${did.length} done`}</Text>
            <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}><Ico d={ICON.down} size={16} color={C.mut} w={2.2} /></View>
          </Pressable>
          {open ? <View style={{ paddingBottom: 14 }}>{did.map((b) => <Row key={b.id} b={b} tickable note={times(b)} />)}</View> : null}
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
      <Pressable style={d.check} onPress={() => (isT && !b.d ? tick(b) : toggleBlock(b.id))} accessibilityRole="checkbox" accessibilityState={{ checked: b.d }} accessibilityLabel={(b.d ? 'Mark not done: ' : 'Mark done: ') + b.t}>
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
  split: { flexDirection: 'row', gap: GAP, marginTop: 30 },
  panel: { flex: 45, minWidth: 0, alignSelf: 'flex-start', position: 'sticky' as any, top: 24, paddingVertical: 36, paddingHorizontal: 40 },
  head: { fontFamily: F.body, fontSize: 17, lineHeight: 24, color: C.mut },
  hero: { marginTop: 16 },
  under: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, marginTop: 28 },
  add: { alignSelf: 'flex-start', height: 50, paddingHorizontal: 24, borderRadius: 15, justifyContent: 'center', backgroundColor: C.ink },
  addT: { fontFamily: F.bold, fontSize: 16, color: C.on },
  line: { fontFamily: F.medium, fontSize: 18, lineHeight: 25, color: C.ink },
  focus: { height: 52, paddingHorizontal: 14, justifyContent: 'center' },
  focusT: { fontFamily: F.semi, fontSize: 16, color: C.green },
  rest: { marginTop: 'auto', paddingTop: 28 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  col: { width: 68, minHeight: 32, justifyContent: 'center' },
  at: { minHeight: 0, fontFamily: F.body, fontSize: 16, color: C.mut, fontVariant: ['tabular-nums'] },
  small: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: C.faint, alignItems: 'center', justifyContent: 'center' },
  smallOn: { borderWidth: 0, backgroundColor: C.past },
  name: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center', paddingVertical: 5 },
  nameT: { fontFamily: F.body, fontSize: 17, lineHeight: 23, color: C.soft },
  note: { fontFamily: F.body, fontSize: 13.5, lineHeight: 18, color: C.mut },
  big: { fontFamily: F.display, fontSize: TEXT, lineHeight: TEXT * 1.1, letterSpacing: -TEXT * 0.04, color: C.ink },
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
