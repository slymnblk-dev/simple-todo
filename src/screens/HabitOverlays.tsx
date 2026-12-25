import React, { useEffect, useRef, useState } from 'react';
import Svg, { Circle } from 'react-native-svg';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type TextInputInstance } from 'react-native';
import {
  BADGES, WBADGES, MON3, WD, WDN, firstOfMonth, fmtMonthYear, freqText, fromKey, hDue, hLvl, hStats, hTarget,
  monOf, monthKeys, recap, retarget, shiftK, stepMonth, weekLabel, type Freq, type Habit, type HStats,
} from '../logic';
import { update, useGrow } from '../store';
import { setNav, useNav } from '../nav';
import { play } from '../feedback';
import { Check, Confirm, Hero, Ico, Line, once, oneLine, Pick, Sheet, st as ui, Step, toast, useKept, WRAP } from '../ui';
import { logHabit } from './Habits';
import { C, F, ICON } from '../theme';
import { useWide } from '../wide';

/* ───────── Habit detail ───────── */
type View3 = 'week' | 'month' | 'year';
export function HabitDetail() { return useWide() ? null : <HabitPage />; } // desktop: Habits shows it as a page
export function HabitPage() {
  const { detail } = useNav();
  const { s, today } = useGrow();
  const h = s.habits.items.find((x) => x.id === detail);
  const [view, setView] = useState<View3>('month');
  const [month, setMonth] = useState(firstOfMonth(today));
  const [week, setWeek] = useState(monOf(today));
  const [year, setYear] = useState(fromKey(today).getFullYear());
  useEffect(() => { if (detail) { setMonth(firstOfMonth(today)); setWeek(monOf(today)); setYear(fromKey(today).getFullYear()); } }, [detail, today]);
  const close = () => setNav({ detail: null });
  const lastId = useRef<string | null>(null);
  if (detail) lastId.current = detail;
  const shownH = h || s.habits.items.find((x) => x.id === lastId.current);
  if (!shownH) return <Sheet page open={false} onClose={close}>{null}</Sheet>;
  return <DetailBody h={shownH} open={!!h} close={close} today={today} view={view} setView={setView} month={month} setMonth={setMonth} week={week} setWeek={setWeek} year={year} setYear={setYear} />;
}

function DetailBody({ h, open, close, today, view, setView, month, setMonth, week, setWeek, year, setYear }: {
  h: Habit; open: boolean; close: () => void; today: string; view: View3; setView: (v: View3) => void;
  month: string; setMonth: (m: string) => void; week: string; setWeek: (w: string) => void; year: number; setYear: (y: number) => void;
}) {
  const wide = useWide();
  const sx = hStats(h, today), unit = sx.weekly ? 'week' : 'day', list = sx.weekly ? WBADGES : BADGES;
  const next = list.find((b) => b > sx.best);
  const pb = sx.cur > 2 && sx.cur === sx.best;

  let grid: React.ReactNode;
  if (view === 'year') {
    const yNow = fromKey(today).getFullYear(), times = Object.keys(h.log).filter((k) => k.startsWith(`${year}-`) && k <= today && hLvl(h, k) >= 1).length;
    grid = (
      <>
        <Step label={`${year} · ${times === 1 ? 'once' : `${times} times`}`} prevOff={year <= +h.createdAt.slice(0, 4)} nextOff={year >= yNow} onStep={(v) => setYear(year + v)} what="year" />
        <Year h={h} y={year} sx={sx} today={today} onOpen={(m) => { setMonth(m); setView('month'); }} />
      </>
    );
  } else {
    const keys = view === 'week' ? [0, 1, 2, 3, 4, 5, 6].map((d) => shiftK(week, d)) : monthKeys(month);
    const label = view === 'week' ? weekLabel(week, today) : fmtMonthYear(month);
    const prevOff = view === 'week' ? week <= monOf(h.createdAt) : month <= firstOfMonth(h.createdAt);
    const nextOff = view === 'week' ? week >= monOf(today) : month >= firstOfMonth(today);
    const isNow = view === 'week' ? week === monOf(today) : month === firstOfMonth(today);
    grid = (
      <>
        <Step label={label} prevOff={prevOff} nextOff={nextOff} what={view} onStep={(v) => (view === 'week' ? setWeek(shiftK(week, 7 * v)) : setMonth(stepMonth(month, v)))} />
        <View style={d.days}>{WD.map((x, i) => <Text key={i} style={[d.dayL, isNow && i === (fromKey(today).getDay() + 6) % 7 && d.dayNow]}>{x}</Text>)}</View>
        <View style={d.cal}>{keys.map((k, i) => <View key={i} style={d.calCell}>{k ? <DayCell h={h} k={k} sx={sx} today={today} /> : null}</View>)}</View>
        {keys.some((k) => k && sx.frozen.has(k)) ? <Text style={d.frozen}>❄ Missed, but your streak was saved</Text> : null}
      </>
    );
  }

  const inRow = `${sx.cur === 1 ? unit : unit + 's'} in a row`, sub = pb ? 'New personal best ✦' : freqText(h);
  const tabs = <Pick size={16} gap={22} value={view} onChange={setView} options={[['week', 'Week'], ['month', 'Month'], ['year', 'Year']]} />;
  const badge = next ? <Line left={`Next badge at ${next} ${unit}s`} right={`${next - sx.cur} to go`} pct={Math.min(100, Math.round((sx.cur / next) * 100))} color={C.amber} /> : null;
  const edit = () => setNav({ sheet: { id: h.id } });

  // desktop: the streak next to the calendar
  if (wide) return (
    <View style={{ flex: 1 }}>
      <View style={[d.head, { marginRight: 0 }]}>
        <Pressable style={d.icon} onPress={close} accessibilityLabel="Back to Habits"><Ico d={ICON.left} size={24} color={C.mut} w={2} /></Pressable>
        <Text style={[d.title, { fontSize: 22, lineHeight: 28 }]}>{h.name}</Text>
        <Pressable style={d.edit} onPress={edit} accessibilityLabel="Edit habit"><Text style={d.editT}>Edit</Text></Pressable>
      </View>
      <View style={d.wide}>
        <View style={{ width: 350, gap: 40 }}>
          <View>
            <Text style={d.huge}>{sx.cur}</Text>
            <Text style={d.wideT}>{inRow}</Text>
            <Text style={d.wideS}>{sub}</Text>
          </View>
          {badge}
        </View>
        <View style={{ flex: 1, maxWidth: 560 }}>{tabs}{grid}</View>
      </View>
    </View>
  );
  return (
    <Sheet page open={open} onClose={close}>
      <View style={d.head}>
        <Pressable style={d.icon} onPress={close} accessibilityLabel="Back"><Ico d={ICON.left} size={22} color={C.mut} w={2} /></Pressable>
        <Text style={d.title}>{h.name}</Text>
        <Pressable style={d.icon} onPress={edit} accessibilityLabel="Edit habit"><Ico d={ICON.edit} size={20} color={C.mut} /></Pressable>
      </View>
      <View style={{ marginTop: 26, marginBottom: 20 }}><Hero n={sx.cur} title={inRow} sub={sub} /></View>
      {tabs}
      {grid}
      <View style={{ marginTop: 'auto', paddingTop: 30, paddingBottom: 10 }}>{badge}</View>
    </Sheet>
  );
}

// One day in the calendar: a soft tick when done, bright for today, just the number otherwise; ❄ = saved by a freeze
function DayCell({ h, k, sx, today }: { h: Habit; k: string; sx: HStats; today: string }) {
  const wide = useWide(), { width } = useWindowDimensions(), size = Math.min(40, Math.floor((width - 36) / 7) - 2);
  const fut = k > today, due = hDue(h, k), l = hLvl(h, k), isT = k === today, off = fut || !due;
  const n = (t: string | number, style?: object) => <Text style={[d.num, wide && { fontSize: 17 }, style]}>{t}</Text>, num = fromKey(k).getDate();
  let body: React.ReactNode, style: object = {};
  if (sx.frozen.has(k)) { style = { backgroundColor: C.frost }; body = <Text style={{ color: C.frostText, fontSize: 15 }}>❄</Text>; }
  else if (due && l >= 1) { style = { backgroundColor: isT ? C.green : C.past }; body = <Check size={wide ? 22 : 17} color={isT ? C.on : C.pastTick} w={isT ? 2.4 : 2} />; }
  else if (isT && due) { style = { borderWidth: 2, borderColor: C.ink }; body = n(l > 0 ? `${h.log[k]}/${hTarget(h)}` : num, { color: C.ink, fontFamily: F.bold }); }
  else if (due && l > 0) { style = { borderWidth: 1.5, borderColor: C.past }; body = n(num, { color: C.pastTick }); }
  else body = n(num, off ? { color: C.faint } : undefined);
  const inner = <View style={[d.cell, { width: size, height: size }, wide && d.cellWide, style]}>{body}</View>;
  if (off) return inner;
  return <Pressable onPress={() => logHabit(h.id, k)} accessibilityLabel={`${h.name}, ${k}`} style={({ pressed }) => pressed && { transform: [{ scale: 0.9 }] }}>{inner}</Pressable>;
}

// Twelve small months; tap one to open it
function Year({ h, y, sx, today, onOpen }: { h: Habit; y: number; sx: HStats; today: string; onOpen: (first: string) => void }) {
  const wide = useWide(), dot = wide ? 12 : 8, step = wide ? 17 : 11.5, w = step * 6 + dot;
  const [room, setRoom] = useState(0), cols = room >= w * 4 + 48 ? 4 : 3; // three or four next to each other, never squeezed
  const rows = Array.from({ length: 12 / cols }, (_, r) => MON3.map((name, m) => ({ name, m })).slice(r * cols, (r + 1) * cols));
  return (
    <View onLayout={(e) => setRoom(e.nativeEvent.layout.width)} style={[d.year, wide && { gap: 28 }]}>
      {rows.map((row, r) => <View key={r} style={d.yearRow}>{row.map(({ name, m }) => {
        const first = `${y}-${String(m + 1).padStart(2, '0')}-01`, keys = monthKeys(first), now = first === firstOfMonth(today);
        const off = first > today || first < firstOfMonth(h.createdAt);
        return (
          <Pressable key={m} disabled={off} onPress={() => onOpen(first)} style={{ width: w, opacity: now ? 1 : off ? 0.45 : 0.8 }} accessibilityLabel={`Open ${fmtMonthYear(first)}`}>
            <Text style={[d.yearT, wide && { fontSize: 14, lineHeight: 18 }, now && d.dayNow]}>{name}</Text>
            <Svg width={w} height={step * 5 + dot}>
              {keys.map((k, i) => {
                if (!k) return null;
                const l = hDue(h, k) && k <= today ? hLvl(h, k) : 0, isT = k === today && l < 1;
                return <Circle key={k} cx={(i % 7) * step + dot / 2} cy={Math.floor(i / 7) * step + dot / 2} r={isT ? dot / 2 - 0.75 : dot / 2} stroke={isT ? C.ink : 'none'} strokeWidth={isT ? 1.5 : 0}
                  fill={sx.frozen.has(k) ? '#3F6F8A' : l >= 1 ? C.green : l > 0 ? '#33593F' : isT ? 'none' : C.line} />;
              })}
            </Svg>
          </Pressable>
        );
      })}</View>)}
    </View>
  );
}

/* ───────── Add / edit habit ───────── */
export function HabitSheet() {
  const { sheet: now, detail } = useNav(), sheet = useKept(now), isEdit = !!sheet?.id;
  const { s, today } = useGrow();
  const editing = sheet?.id ? s.habits.items.find((x) => x.id === sheet.id) : undefined;
  const [name, setName] = useState('');
  const [freq, setFreq] = useState<Freq>({ type: 'daily', n: 5, days: [0, 2, 4] });
  const [target, setTarget] = useState('');
  const [err, setErr] = useState('');
  const [ask, setAsk] = useState(false);
  const nameRef = useRef<TextInputInstance>(null);
  useEffect(() => {
    if (!now) return;
    setAsk(false);
    const h = editing;
    setName(h ? h.name : '');
    setFreq(h ? { type: h.freq.type, n: h.freq.n || 5, days: h.freq.days.length ? h.freq.days.slice() : [0, 2, 4] } : { type: 'daily', n: 5, days: [0, 2, 4] });
    setTarget(h && hTarget(h) > 1 ? String(hTarget(h)) : '');
    setErr('');
    const t = setTimeout(() => nameRef.current?.focus(), 400);
    return () => clearTimeout(t);
  }, [now]);
  const close = () => setNav({ sheet: null });

  function saveHabit() {
    const nm = name.replace(/\s+/g, ' ').trim();
    if (!nm) { setErr('Give your habit a name.'); nameRef.current?.focus(); return; }
    if (freq.type === 'days' && !freq.days.length) { setErr('Pick at least one day.'); return; }
    const tg = Math.max(1, Math.min(99, parseInt(target, 10) || 1));
    const f: Freq = { type: freq.type, n: freq.n, days: freq.type === 'days' ? freq.days : [] };
    update((st) => {
      const h = editing ? st.habits.items.find((x) => x.id === editing.id) : undefined;
      if (h) { h.log = retarget(h.log, hTarget(h), tg); Object.assign(h, { name: nm, freq: f, target: tg }); }
      else st.habits.items.push({ id: Date.now().toString(36), name: nm, freq: f, target: tg, createdAt: today, log: {} });
    });
    close();
    toast(editing ? 'Habit saved' : 'Habit added · tap today’s circle to log it');
  }
  function remove() {
    const id = editing?.id; setAsk(false);
    update((st) => { st.habits.items = st.habits.items.filter((x) => x.id !== id); });
    setNav({ sheet: null, detail: detail === id ? null : detail });
    toast('Habit deleted');
  }

  return (
    <Sheet open={!!now} asking={ask} onClose={ask ? () => setAsk(false) : close} overlay={<Confirm open={ask} title="Delete this habit?" body="Its history goes with it. This can’t be undone." ok="Delete" onOk={remove} onCancel={() => setAsk(false)} />} footer={
      <>
        {isEdit ? <Pressable style={ui.quietDel} onPress={() => setAsk(true)}><Text style={ui.quietDelT}>Delete</Text></Pressable> : null}
        <Pressable style={ui.main} onPress={once(saveHabit)}><Text style={ui.mainT}>{isEdit ? 'Save changes' : 'Add habit'}</Text></Pressable>
      </>
    }>
      <TextInput ref={nameRef} value={name} onChangeText={(v) => { setName(oneLine(v)); setErr(''); }} maxLength={40} placeholder="Name your habit" placeholderTextColor={C.placeholder}
        style={ui.bigIn} accessibilityLabel="Habit name" {...WRAP} submitBehavior="submit" onSubmitEditing={once(saveHabit)} />
      {err ? <Text style={ui.err}>{err}</Text> : null}
      <View style={ui.group}>
        <View>
          <Text style={ui.label}>How often</Text>
          <Pick value={freq.type} onChange={(type) => { setFreq({ ...freq, type }); setErr(''); }} options={[['daily', 'Every day'], ['weekly', 'Times a week'], ['days', 'Set days']]} gap={22} />
          {freq.type === 'weekly' ? (
            <View style={e.step}>
              <Pressable style={[e.stepBtn, freq.n <= 1 && { opacity: 0.3 }]} onPress={() => setFreq({ ...freq, n: Math.max(1, freq.n - 1) })} accessibilityLabel="Fewer"><Text style={e.stepT}>−</Text></Pressable>
              <Text style={e.stepN}>{freq.n}</Text>
              <Pressable style={[e.stepBtn, freq.n >= 6 && { opacity: 0.3 }]} onPress={() => setFreq({ ...freq, n: Math.min(6, freq.n + 1) })} accessibilityLabel="More"><Text style={e.stepT}>+</Text></Pressable>
            </View>
          ) : null}
          {freq.type === 'days' ? (
            <View style={e.days}>
              {WD.map((x, i) => {
                const on = freq.days.includes(i);
                return (
                  <Pressable key={i} style={[e.dayBtn, on && { backgroundColor: C.segOn }]} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={WDN[i]}
                    onPress={() => { setFreq({ ...freq, days: on ? freq.days.filter((z) => z !== i) : [...freq.days, i].sort((a, b) => a - b) }); setErr(''); }}>
                    <Text style={[e.dayT, on && { fontFamily: F.semi, color: C.ink }]}>{x}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
        <View>
          <Text style={ui.label}>Count per day</Text>
          <TextInput value={target} onChangeText={(v) => setTarget(v.replace(/[^0-9]/g, '').slice(0, 2))} keyboardType="number-pad" placeholder="Just once, or a number like 8"
            placeholderTextColor={C.placeholder} style={e.count} accessibilityLabel="Count per day" />
        </View>
      </View>
    </Sheet>
  );
}

/* ───────── Weekly recap ───────── */
export function Recap() {
  const { recap: mon } = useNav();
  const { s, today } = useGrow();
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => { if (mon) { a.setValue(0); Animated.timing(a, { toValue: 1, duration: 450, easing: Easing.bezier(0.2, 0.9, 0.2, 1), useNativeDriver: true }).start(); play('recap'); } }, [mon]);
  if (!mon) return null;
  const r = recap(s, mon, today, new Date().getHours());
  const close = () => setNav({ recap: null });
  return (
    <Modal transparent visible statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={close}>
      <Pressable style={[ui.scrim, { alignItems: 'center', justifyContent: 'center', padding: 16 }]} onPress={close}>
        <Animated.View style={[r_.card, { opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }] }]}>
          <Pressable onPress={() => {}} style={{ gap: 14 }}>
            <Text style={r_.kicker}>{r.kicker}</Text>
            <Text style={r_.title}>{r.title}</Text>
            <View style={[r_.row, { marginTop: 6 }]}>
              <View style={{ width: 104 }} />
              <View style={r_.rowCells}>{WD.map((x, i) => <Text key={i} style={r_.day}>{x}</Text>)}</View>
            </View>
            <ScrollView style={{ flexGrow: 0, maxHeight: 300, marginTop: -8 }} contentContainerStyle={{ gap: 10 }} showsVerticalScrollIndicator={false}>
              {s.habits.items.map((h) => (
                <View key={h.id} style={r_.row}>
                  <Text style={r_.rowName}>{h.name}</Text>
                  <View style={r_.rowCells}>
                    {[0, 1, 2, 3, 4, 5, 6].map((i) => {
                      const k = shiftK(mon, i), l = hLvl(h, k), due = hDue(h, k);
                      return <View key={i} style={[r_.sq, !due && r_.sqNd, l > 0 && { backgroundColor: C.green, opacity: l >= 1 ? 1 : 0.55 }, k > today && { opacity: 0.4 }]} />;
                    })}
                  </View>
                </View>
              ))}
            </ScrollView>
            <Text style={r_.sum}>{r.sum}</Text>
            <Pressable style={r_.btn} onPress={close}><Text style={r_.btnT}>{r.isNow ? 'Back to habits' : 'Start next week'}</Text></Pressable>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const d = StyleSheet.create({
  wide: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 80, paddingTop: 24 },
  huge: { fontFamily: F.display, fontSize: 200, lineHeight: 184, letterSpacing: -10, color: C.ink },
  wideT: { fontFamily: F.semi, fontSize: 24, color: C.ink, marginTop: 22 },
  wideS: { fontFamily: F.body, fontSize: 16, color: C.mut, marginTop: 4 },
  edit: { height: 44, justifyContent: 'center', paddingHorizontal: 10, marginRight: -10 },
  editT: { fontFamily: F.medium, fontSize: 16, color: C.mut },
  head: { flexDirection: 'row', alignItems: 'center', minHeight: 44, marginLeft: -12, marginRight: -10 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, minWidth: 0, fontFamily: F.semi, fontSize: 17, lineHeight: 22, color: C.ink },
  days: { flexDirection: 'row', marginHorizontal: -6, marginTop: 4, marginBottom: 8 },
  dayL: { flex: 1, textAlign: 'center', fontFamily: F.body, fontSize: 12, color: C.mut },
  dayNow: { fontFamily: F.bold, color: C.ink },
  cal: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6, marginHorizontal: -6 },
  calCell: { width: `${100 / 7}%`, alignItems: 'center' },
  cell: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  cellWide: { width: 54, height: 54, borderRadius: 27 },
  num: { fontFamily: F.body, fontSize: 14, color: C.mut },
  frozen: { marginTop: 14, fontFamily: F.body, fontSize: 13, color: C.mut },
  year: { gap: 12, marginTop: 2 },
  yearRow: { flexDirection: 'row', justifyContent: 'space-between' },
  yearT: { fontFamily: F.body, fontSize: 12, lineHeight: 16, color: C.mut, marginBottom: 5 },
});
const e = StyleSheet.create({
  step: { flexDirection: 'row', alignItems: 'center', marginLeft: -14 },
  stepBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  stepT: { fontSize: 24, lineHeight: 30, color: C.ink, fontFamily: F.body },
  stepN: { fontFamily: F.display, fontSize: 24, minWidth: 28, textAlign: 'center', color: C.ink },
  days: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: -6 },
  dayBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  dayT: { fontFamily: F.body, fontSize: 16, color: C.mut },
  count: { minHeight: 44, padding: 0, margin: 0, fontFamily: F.body, fontSize: 17, color: C.ink },
});
const r_ = StyleSheet.create({
  card: { width: '100%', maxWidth: 400, borderRadius: 30, backgroundColor: C.sheet, paddingVertical: 26, paddingHorizontal: 22 },
  kicker: { fontFamily: F.semi, fontSize: 13, color: C.mut },
  title: { fontFamily: F.display, fontSize: 32, lineHeight: 34, letterSpacing: -0.6, color: '#F3F5EF' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowName: { width: 104, fontFamily: F.body, fontSize: 14, lineHeight: 18, color: '#C9D3C6' },
  rowCells: { flex: 1, flexDirection: 'row', gap: 5 },
  sq: { flex: 1, aspectRatio: 1, borderRadius: 99, backgroundColor: '#2C3B31' },
  sqNd: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: '#2C3B31' },
  day: { flex: 1, textAlign: 'center', fontFamily: F.body, fontSize: 12, color: C.mut },
  sum: { fontFamily: F.body, fontSize: 15, color: C.mut, marginTop: 2 },
  btn: { height: 52, borderRadius: 16, marginTop: 4, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  btnT: { fontFamily: F.bold, fontSize: 15, color: '#17261D' },
});
