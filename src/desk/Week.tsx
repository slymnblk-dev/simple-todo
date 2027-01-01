// Desktop: Time blocks as a whole week, and the day column it is made of. Click an empty spot to plan something there.
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { clean, fmtTime, lanes, weekHours, type Block } from '../blockLogic';
import { fmtDayShort, fromKey, shiftK, WDN } from '../logic';
import { useGrow } from '../store';
import { setNav } from '../nav';
import { toggleBlock } from '../blocks';
import { Check } from '../ui';
import { C, F } from '../theme';
import { useHover } from '../wide';

const LOW = 20, COL = 52; // the lowest a block gets (less than half an hour, so half hours fit below each other), room for the hours
export type Now = { now: number; cur?: string; left: number }; // the time, the block that's on, and its minutes left
export default function Week({ height, mon, on }: { height: number; mon: string; on: Now }) {
  const { s, today } = useGrow(), days = [0, 1, 2, 3, 4, 5, 6].map((i) => shiftK(mon, i));
  return (
    <View>
      <View style={w.names}>
        <View style={{ width: COL }} />
        {days.map((k, i) => <Text key={k} style={[w.name, k === today && w.nameOn]} numberOfLines={1}>{`${k === today ? 'Today' : WDN[i]} ${fromKey(k).getDate()}`}</Text>)}
      </View>
      <Hours high={height - 212} days={days} blocks={clean(s, s.blocks.filter((b) => b.day >= mon && b.day <= days[6]))} on={on} />
    </View>
  );
}

// The hours, with a column for each day. One day alone is wide: a block's time then stands on the right
export function Hours({ high, days, blocks, on }: { high: number; days: string[]; blocks: Block[]; on: Now }) {
  const { today } = useGrow(), [from, to] = weekHours(blocks), hour = Math.max(44, high / (to - from)), y = (min: number) => ((min - from * 60) / 60) * hour;
  const hours = Array.from({ length: to - from }, (_, i) => from + i), step = hour < 50 ? 2 : 1;
  return (
    <View style={{ flexDirection: 'row', height: hour * (to - from) }}>
      <View style={{ width: COL }}>{hours.filter((h) => (h - from) % step === 0).map((h) => <Text key={h} style={[w.hour, { top: y(h * 60) - (h === from ? 2 : 9) }]}>{fmtTime(h * 60)}</Text>)}</View>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { left: COL }]}>{hours.map((h) => <View key={h} style={[w.rule, { top: y(h * 60) }]} />)}</View>
      {days.map((k) => <Day key={k} k={k} alone={days.length === 1} today={today} blocks={blocks.filter((b) => b.day === k)} hour={hour} from={from} to={to} y={y} on={on} />)}
    </View>
  );
}

function Day({ k, alone, today, blocks, hour, from, to, y, on: { now, cur, left } }: { k: string; alone: boolean; today: string; blocks: Block[]; hour: number; from: number; to: number; y: (min: number) => number; on: Now }) {
  const past = k < today, isT = k === today, [at, setAt] = useState<number | null>(null);
  const spot = (e: any) => Math.max(0, Math.min(1425, Math.floor((from * 60 + ((e.nativeEvent.offsetY ?? 0) / hour) * 60) / 30) * 30));
  const inside = (e: any) => e.target === e.currentTarget; // not over the "+ 14:30" itself
  const mouse = past ? {} : { onMouseMove: (e: any) => { if (inside(e)) setAt(spot(e)); }, onMouseLeave: () => setAt(null) };
  return (
    <View style={[w.day, isT && !alone && { backgroundColor: C.card }]} {...(past ? {} : { onMouseLeave: () => setAt(null) } as object)}>
      {/* a click with the keyboard has no place: the window then finds a free time itself */}
      {past ? null : <Pressable {...mouse} style={StyleSheet.absoluteFill} onPress={(e: any) => setNav({ block: { id: null, day: k, ...(e.nativeEvent.detail === 0 || !(e.nativeEvent.offsetY >= 0) ? {} : { at: spot(e) }) } })} accessibilityRole="button" accessibilityLabel={`Plan ${isT ? 'today' : fmtDayShort(k)}`} />}
      {at !== null ? <View pointerEvents="none" style={[w.ghost, { top: y(at), height: hour / 2 - 2 }]}><Text style={w.ghostT}>{`+ ${fmtTime(at)}`}</Text></View> : null}
      {lanes(blocks, Math.ceil((LOW / hour) * 60)).map(({ b, col, cols }) => (
        <Item key={b.id} b={b} alone={alone} on={isT && b.id === cur} left={left} past={past || (isT && b.at + b.min <= now)} top={y(b.at)} high={Math.max(LOW, (Math.min(1440 - b.at, b.min) / 60) * hour - 2)} col={col} cols={cols} />
      ))}
      {isT && now >= from * 60 && now <= to * 60 ? <View pointerEvents="none" style={[w.dot, { top: y(now) - 5 }]} /> : null}
    </View>
  );
}

function Item({ b, alone, on, left, past, top, high, col, cols }: { b: Block; alone: boolean; on: boolean; left: number; past: boolean; top: number; high: number; col: number; cols: number }) {
  const [hover, hoverProps] = useHover(), [foc, setFoc] = useState(false);
  const color = on && !b.d ? C.on : b.d || past ? C.mut : C.ink, tall = high >= 50 && !alone, lines = Math.max(1, Math.floor((high - (tall ? 34 : 6)) / (alone ? 20 : 18)));
  const time = on && !b.d ? `${left} min left` : alone ? `${fmtTime(b.at)} – ${fmtTime(Math.min(1440, b.at + b.min))}` : fmtTime(b.at);
  // the circle takes no room until it shows, and never in a narrow column
  const shows = b.d || on, room = shows && cols === 1, bg = on && !b.d ? C.green : hover && !on ? C.switchOff : past && !b.d ? C.field : b.d || past ? C.past : C.segOn;
  return (
    <View {...hoverProps} style={[w.item, { top, height: high, left: `${(col / cols) * 100}%`, width: `${100 / cols}%` }]}>
      <View style={[w.fill, { backgroundColor: bg }]}>
        <Pressable style={[w.open, cols > 1 && { paddingLeft: 6 }, { paddingRight: room ? 26 : 6 }, !tall && { justifyContent: 'center', paddingVertical: 0 }, alone && w.openAlone, alone && cols > 1 && { paddingLeft: 32, paddingRight: 8 }]} onPress={() => setNav({ block: { id: b.id } })} accessibilityRole="button" accessibilityLabel={`Edit: ${b.t}, ${fmtTime(b.at)}`}>
          <Text style={[w.t, alone && w.tAlone, { color }, on && { fontFamily: F.bold }]} numberOfLines={lines}>{b.t}</Text>
          {tall || (alone && cols < 3) ? <Text style={[w.time, alone && w.timeAlone, { color: on && !b.d ? C.on : C.mut }]} numberOfLines={1}>{time}</Text> : null}
        </Pressable>
        {/* next to others in a narrow column it would cover the name: there you tick it in its window */}
        {cols > 1 && !alone ? null : <Pressable style={[w.tick, tall && { paddingTop: 8 }, !tall && { justifyContent: 'center' }, alone && w.tickAlone, alone && cols > 1 && { width: 32 }, { backgroundColor: bg, opacity: shows || hover || foc || alone ? 1 : 0 }]} onPress={() => toggleBlock(b.id)} onFocus={() => setFoc(true)} onBlur={() => setFoc(false)}
          accessibilityRole="checkbox" aria-checked={b.d} accessibilityLabel={(b.d ? 'Mark not done: ' : 'Mark done: ') + b.t}>
          {b.d ? <Check size={13} color={C.pastTick} w={2.2} /> : <View style={[w.ring, { borderColor: on ? C.on : alone && !hover ? C.faint : C.soft }]} />}
        </Pressable>}
      </View>
    </View>
  );
}

const w = StyleSheet.create({
  names: { flexDirection: 'row', alignItems: 'center', height: 40, marginTop: 16, marginBottom: 8 },
  name: { flex: 1, paddingLeft: 12, fontFamily: F.body, fontSize: 15, color: C.mut },
  nameOn: { fontFamily: F.bold, color: C.ink },
  hour: { position: 'absolute', left: 0, fontFamily: F.body, fontSize: 13, lineHeight: 18, color: C.navOff, fontVariant: ['tabular-nums'] },
  rule: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: '#18231C' },
  day: { flex: 1, minWidth: 0, borderRadius: 14, paddingHorizontal: 4 },
  ghost: { position: 'absolute', left: 5, right: 5, borderRadius: 8, borderWidth: 1.5, borderColor: C.faint, borderStyle: 'dashed', justifyContent: 'center', paddingHorizontal: 9 },
  ghostT: { fontFamily: F.body, fontSize: 13, color: C.mut },
  dot: { position: 'absolute', left: -5, width: 10, height: 10, borderRadius: 5, backgroundColor: C.amber },
  item: { position: 'absolute', paddingHorizontal: 3 },
  fill: { flex: 1, flexDirection: 'row', borderRadius: 8, overflow: 'hidden' },
  open: { flex: 1, minWidth: 0, paddingLeft: 10, paddingVertical: 8 },
  t: { fontFamily: F.medium, fontSize: 14, lineHeight: 18 },
  time: { fontFamily: F.body, fontSize: 12.5, lineHeight: 17, marginTop: 1 },
  tick: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 28, alignItems: 'center' },
  openAlone: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 42, paddingRight: 16 },
  tAlone: { flex: 1, minWidth: 0, fontSize: 15, lineHeight: 20 },
  timeAlone: { fontSize: 13.5, lineHeight: 18, marginTop: 0, fontVariant: ['tabular-nums'] },
  tickAlone: { right: 'auto', left: 0, width: 42 },
  ring: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5 },
});
