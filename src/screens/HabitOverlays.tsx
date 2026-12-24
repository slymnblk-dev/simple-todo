import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputInstance } from 'react-native';
import {
  BADGES, WBADGES, MON3, WD, firstOfMonth, fmtMonthYear, fmtMonYear, freqText, fromKey, hDue, hLvl, hStats, hTarget, lastOfMonth,
  monOf, monthKeys, pl, rangePct, recap, retarget, shiftK, stepMonth, weekLabel, type Freq, type Habit, type HStats,
} from '../logic';
import { update, useGrow } from '../store';
import { setNav, useNav } from '../nav';
import { play } from '../feedback';
import { Bar, Check, Confirm, DashRing, Ico, once, oneLine, Seg, Sheet, SheetHead, st as ui, toast, WRAP } from '../ui';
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
  if (!shownH) return <Sheet open={false} onClose={close}>{null}</Sheet>;
  return <DetailBody h={shownH} open={!!h} close={close} today={today} view={view} setView={setView} month={month} setMonth={setMonth} week={week} setWeek={setWeek} year={year} setYear={setYear} />;
}

function DetailBody({ h, open, close, today, view, setView, month, setMonth, week, setWeek, year, setYear }: {
  h: Habit; open: boolean; close: () => void; today: string; view: View3; setView: (v: View3) => void;
  month: string; setMonth: (m: string) => void; week: string; setWeek: (w: string) => void; year: number; setYear: (y: number) => void;
}) {

  const wide = useWide();
  const sx = hStats(h, today), unit = sx.weekly ? 'week' : 'day', list = sx.weekly ? WBADGES : BADGES;
  const next = list.find((b) => b > sx.best), got = list.filter((b) => b <= sx.best).length;
  const pb = sx.cur > 2 && sx.cur === sx.best;
  const mFirst = view === 'month' ? month : firstOfMonth(today), mp = rangePct(h, mFirst, lastOfMonth(mFirst), today);
  const mLabel = mFirst === firstOfMonth(today) ? 'This month' : fmtMonYear(mFirst);

  let grid: React.ReactNode;
  if (view === 'year') {
    const yNow = fromKey(today).getFullYear();
    grid = (
      <>
        <NavRow label={String(year)} prevOff={year <= +h.createdAt.slice(0, 4)} nextOff={year >= yNow} onStep={(v) => setYear(year + v)} what="year" />
        <YearRows h={h} y={year} sx={sx} today={today} onOpen={(m) => { setMonth(m); setView('month'); }} />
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
        <NavRow label={label} prevOff={prevOff} nextOff={nextOff} what={view} onStep={(v) => (view === 'week' ? setWeek(shiftK(week, 7 * v)) : setMonth(stepMonth(month, v)))} />
        <View style={d.days}>{WD.map((x, i) => <Text key={i} style={[d.dayL, isNow && i === (fromKey(today).getDay() + 6) % 7 && d.dayNow]}>{x}</Text>)}</View>
        <View style={d.cal}>{keys.map((k, i) => <View key={i} style={d.calCell}>{k ? <DayCell h={h} k={k} sx={sx} today={today} /> : null}</View>)}</View>
      </>
    );
  }

  const badge = (b: number) => {
    const state = b <= sx.best ? 'got' : b === next ? 'next' : 'lock';
    return (
      <View key={b} style={d.badge}>
        <View style={[d.bCircle, state === 'got' && { backgroundColor: C.amber }, state === 'next' && d.bNext]}>
          {state === 'next' ? <DashRing size={50} color={C.amber} w={2} dash="4 4" /> : null}
          {state === 'lock' ? <Ico d={ICON.lock} size={18} color={C.mut} w={2} /> : <Text style={[d.bNum, state === 'next' && { color: C.amber }]}>{b}</Text>}
        </View>
        <Text style={d.bLabel}>{state === 'next' ? `${b - sx.cur} to go` : b === 66 && !sx.weekly ? 'Habit!' : pl(b, unit)}</Text>
      </View>
    );
  };

  // desktop: the streak next to the calendar
  if (wide) return (
    <View style={{ flex: 1 }}>
      <View style={[d.head, { minHeight: 44, marginLeft: -8 }]}>
        <Pressable style={d.navBtn} onPress={close} accessibilityLabel="Back to Habits"><Ico d={ICON.left} size={24} color={C.mut} w={2} /></Pressable>
        <Text style={[d.title, { fontSize: 38, lineHeight: 44, letterSpacing: -1.4 }]}>{h.name}</Text>
        <Pressable style={d.edit} onPress={() => setNav({ sheet: { id: h.id } })} accessibilityLabel="Edit habit"><Text style={d.editT}>Edit</Text></Pressable>
      </View>
      <View style={d.wide}>
        <View style={{ width: 350, gap: 26 }}>
          <View>
            <Text style={d.huge}>{sx.cur}</Text>
            <Text style={[d.heroT, { fontSize: 24, marginTop: 22 }]}>{`${sx.cur === 1 ? unit : unit + 's'} in a row`}</Text>
            <Text style={[d.heroS, { fontSize: 16, marginTop: 4 }]}>{pb ? 'New personal best ✦' : freqText(h)[0] + freqText(h).slice(1).toLowerCase()}</Text>
          </View>
          <View style={{ flexDirection: 'row' }}>
            {[[String(sx.best), 'Best streak'], [mp == null ? '–' : Math.round(mp * 100) + '%', mLabel], [String(sx.total), 'All time']].map(([n, l]) => (
              <View key={l} style={d.stat}><Text style={[d.statN, { fontSize: 32, lineHeight: 36 }]}>{n}</Text><Text style={[d.statL, { fontSize: 14 }]}>{l}</Text></View>
            ))}
          </View>
          {next ? (
            <View style={{ gap: 12 }}>
              <View style={d.nextRow}><Text style={[d.nextT, { fontSize: 15 }]}>{`Next: ${next}-${unit} badge`}</Text><Text style={[d.nextS, { fontSize: 15 }]}>{`${next - sx.cur} to go`}</Text></View>
              <Bar pct={Math.min(100, Math.round((sx.cur / next) * 100))} h={7} color={C.amber} />
            </View>
          ) : null}
        </View>
        <View style={{ flex: 1, maxWidth: 560, gap: 14 }}>
          <Seg wide value={view} onChange={setView} options={[['week', 'Week'], ['month', 'Month'], ['year', 'Year']]} />
          {grid}
        </View>
      </View>
    </View>
  );
  return (
    <Sheet open={open} onClose={close} tall>
      <View style={d.head}>
        <Pressable style={ui.sheetX} onPress={close} accessibilityLabel="Back"><Ico d={ICON.left} size={18} w={2} /></Pressable>
        <Text style={d.title}>{h.name}</Text>
        <Pressable style={ui.sheetX} onPress={() => setNav({ sheet: { id: h.id } })} accessibilityLabel="Edit habit"><Ico d={ICON.edit} size={18} w={2} /></Pressable>
      </View>
      <View style={d.hero}>
        <Text style={d.heroN}>{sx.cur}</Text>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={d.heroT}>{`${sx.cur === 1 ? unit : unit + 's'} in a row`}</Text>
          <Text style={d.heroS}>{pb ? 'New personal best ✦' : `Best ${sx.best} · ${freqText(h)[0] + freqText(h).slice(1).toLowerCase()}`}</Text>
        </View>
      </View>
      <Seg wide value={view} onChange={setView} options={[['week', 'Week'], ['month', 'Month'], ['year', 'Year']]} />
      <View style={{ gap: 8, marginTop: 4 }}>{grid}</View>
      <View style={d.stats}>
        <View style={d.stat}><Text style={d.statN}>{sx.best}</Text><Text style={d.statL}>Best streak</Text></View>
        <View style={d.stat}><Text style={d.statN}>{mp == null ? '–' : Math.round(mp * 100) + '%'}</Text><Text style={d.statL}>{mLabel}</Text></View>
        <View style={d.stat}><Text style={d.statN}>{sx.total}</Text><Text style={d.statL}>All time</Text></View>
      </View>
      {next ? (
        <View style={{ gap: 9 }}>
          <View style={d.nextRow}><Text style={d.nextT}>{`Next: ${next}-${unit} badge`}</Text><Text style={d.nextS}>{`${next - sx.cur} to go`}</Text></View>
          <Bar pct={Math.min(100, Math.round((sx.cur / next) * 100))} h={6} color={C.amber} />
        </View>
      ) : null}
      <View style={{ gap: 14, marginTop: 8 }}>
        <View style={d.nextRow}><Text style={d.nextS}>Streak badges</Text><Text style={[d.nextS, { color: C.amber }]}>{`${got} of ${list.length}`}</Text></View>
        <View style={d.ladder}>{list.map(badge)}</View>
      </View>
      {sx.weekly ? null : (
        <View style={d.freeze}>
          <Text style={{ fontSize: 20, color: C.frostText }}>❄</Text>
          <Text style={d.freezeT}>
            <Text style={{ fontFamily: F.bold }}>{sx.freezes ? pl(sx.freezes, 'streak freeze') + ' left.' : sx.frozen.size ? 'No freezes left right now.' : 'No streak freezes yet.'}</Text>
            {` You earn one every 2 weeks (hold up to 2). A freeze covers a missed day so the streak lives on.${sx.frozen.size ? ` ${pl(sx.frozen.size, 'day')} saved so far.` : ''}`}
          </Text>
        </View>
      )}
    </Sheet>
  );
}

function NavRow({ label, prevOff, nextOff, onStep, what }: { label: string; prevOff: boolean; nextOff: boolean; onStep: (v: number) => void; what: string }) {
  return (
    <View style={d.nav}>
      <Pressable style={[d.navBtn, prevOff && { opacity: 0.3 }]} disabled={prevOff} onPress={() => onStep(-1)} accessibilityLabel={`Previous ${what}`}><Ico d={ICON.left} size={16} color={C.mut} w={2.2} /></Pressable>
      <Text style={d.navT}>{label}</Text>
      <Pressable style={[d.navBtn, nextOff && { opacity: 0.3 }]} disabled={nextOff} onPress={() => onStep(1)} accessibilityLabel={`Next ${what}`}><Ico d={ICON.right} size={16} color={C.mut} w={2.2} /></Pressable>
    </View>
  );
}

// One day in the detail calendar: number in a circle; done = green tick; partial = green ring part-filled; ❄ = frozen
function DayCell({ h, k, sx, today }: { h: Habit; k: string; sx: HStats; today: string }) {
  const wide = useWide();
  const fut = k > today, due = hDue(h, k), l = hLvl(h, k), n = h.log[k] || 0, isT = k === today, pre = k < h.createdAt;
  const num = fromKey(k).getDate();
  let body: React.ReactNode, style: object = {};
  if (pre) { body = <Text style={[d.num, { opacity: 0.35 }]}>{num}</Text>; }
  else if (sx.frozen.has(k)) { style = { backgroundColor: C.frost }; body = <Text style={{ color: C.frostText, fontSize: 15 }}>❄</Text>; }
  else if (!due) { body = <><DashRing size={wide ? 54 : 40} color={C.line} /><Text style={[d.num, { opacity: 0.6 }]}>{num}</Text></>; }
  else if (l >= 1) { style = { backgroundColor: C.green }; body = <Check size={17} />; }
  else if (l > 0) { style = { borderWidth: 2, borderColor: C.green, backgroundColor: 'rgba(98,182,127,0.18)' }; body = <Text style={[d.num, { color: C.ink, fontFamily: F.bold }]}>{isT ? `${n}/${hTarget(h)}` : num}</Text>; }
  else if (fut) { body = <Text style={[d.num, { opacity: 0.45 }]}>{num}</Text>; }
  else { style = { borderWidth: isT ? 2 : 1.5, borderColor: isT ? C.ink : C.faint }; body = <Text style={[d.num, isT && { color: C.ink, fontFamily: F.bold }]}>{num}</Text>; }
  const inner = <View style={[d.cell, wide && d.cellWide, style]}>{body}</View>;
  if (pre || !due || fut) return inner;
  return <Pressable onPress={() => logHabit(h.id, k)} accessibilityLabel={`${h.name}, ${k}`} style={({ pressed }) => pressed && { transform: [{ scale: 0.9 }] }}>{inner}</Pressable>;
}

function YearRows({ h, y, sx, today, onOpen }: { h: Habit; y: number; sx: HStats; today: string; onOpen: (first: string) => void }) {
  const rows: React.ReactNode[] = [];
  for (let m = 0; m < 12; m++) {
    const first = `${y}-${String(m + 1).padStart(2, '0')}-01`, last = lastOfMonth(first), nd = fromKey(last).getDate();
    if (last < h.createdAt) continue;
    const now = first === firstOfMonth(today), fut = first > today;
    const cells = [];
    for (let dd = 1; dd <= 31; dd++) {
      const k = `${first.slice(0, 8)}${String(dd).padStart(2, '0')}`;
      let bg = C.line, extra: object = {};
      if (dd > nd || k < h.createdAt) bg = 'transparent';
      else if (sx.frozen.has(k)) bg = '#3F6F8A';
      else if (!hDue(h, k)) { bg = 'transparent'; extra = { borderWidth: 1, borderColor: C.line }; }
      else if (hLvl(h, k) >= 1) bg = C.green;
      else if (hLvl(h, k) > 0) bg = 'rgba(98,182,127,0.5)';
      if (k > today) extra = { ...extra, opacity: 0.35 };
      if (k === today) extra = { ...extra, borderWidth: 1.5, borderColor: C.ink };
      cells.push(<View key={dd} style={[d.yc, { backgroundColor: bg }, extra]} />);
    }
    rows.push(
      <Pressable key={m} disabled={fut} onPress={() => onOpen(first)} style={d.yr} accessibilityLabel={`Open ${fmtMonthYear(first)}`}>
        <Text style={[d.yrL, now && d.dayNow]}>{MON3[m]}</Text>
        <View style={d.yrCells}>{cells}</View>
      </Pressable>,
    );
  }
  return rows.length ? <View style={{ gap: 1.5 }}>{rows}</View> : <Text style={d.nextS}>{`Started ${fmtMonthYear(h.createdAt)}.`}</Text>;
}

/* ───────── Add / edit habit ───────── */
export function HabitSheet() {
  const { sheet, detail } = useNav();
  const { s, today } = useGrow();
  const editing = sheet?.id ? s.habits.items.find((x) => x.id === sheet.id) : undefined;
  const [name, setName] = useState('');
  const [freq, setFreq] = useState<Freq>({ type: 'daily', n: 5, days: [0, 2, 4] });
  const [target, setTarget] = useState('');
  const [err, setErr] = useState('');
  const [ask, setAsk] = useState(false);
  const nameRef = useRef<TextInputInstance>(null);
  useEffect(() => {
    if (!sheet) return;
    const h = editing;
    setName(h ? h.name : '');
    setFreq(h ? { type: h.freq.type, n: h.freq.n || 5, days: h.freq.days.length ? h.freq.days.slice() : [0, 2, 4] } : { type: 'daily', n: 5, days: [0, 2, 4] });
    setTarget(h && hTarget(h) > 1 ? String(hTarget(h)) : '');
    setErr('');
    const t = setTimeout(() => nameRef.current?.focus(), 400);
    return () => clearTimeout(t);
  }, [sheet]);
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

  const label = (t: string) => <Text style={e.label}>{t}</Text>;
  return (
    <>
      <Sheet open={!!sheet} asking={ask} onClose={ask ? () => setAsk(false) : close} overlay={<Confirm open={ask} title="Delete this habit?" body="Its history goes with it. This can’t be undone." ok="Delete" onOk={remove} onCancel={() => setAsk(false)} />} footer={
        <>
          {editing ? <Pressable style={e.delete} onPress={() => setAsk(true)}><Text style={e.deleteT}>Delete</Text></Pressable> : null}
          <Pressable style={e.save} onPress={once(saveHabit)}><Text style={e.saveT}>{editing ? 'Save changes' : 'Add habit'}</Text></Pressable>
        </>
      }>
        <SheetHead title={editing ? 'Edit habit' : 'New habit'} onClose={close} />
        <View style={e.field}>
          {label('Habit')}
          <TextInput ref={nameRef} value={name} onChangeText={(v) => setName(oneLine(v))} maxLength={40} placeholder="Read 20 min" placeholderTextColor={C.placeholder}
            style={e.input} {...WRAP} submitBehavior="submit" onSubmitEditing={once(saveHabit)} />
        </View>
        <View style={e.field}>
          {label('How often')}
          <Seg wide value={freq.type} onChange={(type) => setFreq({ ...freq, type })} options={[['daily', 'Every day'], ['weekly', 'Times a week'], ['days', 'Set days']]} style={{ backgroundColor: C.field }} />
          {freq.type === 'weekly' ? (
            <View style={e.step}>
              <Pressable style={e.stepBtn} onPress={() => setFreq({ ...freq, n: Math.max(1, freq.n - 1) })} accessibilityLabel="Fewer"><Text style={e.stepT}>−</Text></Pressable>
              <Text style={e.stepN}>{freq.n}</Text>
              <Pressable style={[e.stepBtn, { backgroundColor: C.ink, borderColor: C.ink }]} onPress={() => setFreq({ ...freq, n: Math.min(6, freq.n + 1) })} accessibilityLabel="More"><Text style={[e.stepT, { color: C.on }]}>+</Text></Pressable>
              <Text style={e.stepL}>times a week</Text>
            </View>
          ) : null}
          {freq.type === 'days' ? (
            <View style={e.days}>
              {WD.map((x, i) => {
                const on = freq.days.includes(i);
                return (
                  <Pressable key={i} style={[e.dayBtn, on && { backgroundColor: C.ink, borderColor: C.ink }]} accessibilityState={{ selected: on }}
                    onPress={() => setFreq({ ...freq, days: on ? freq.days.filter((z) => z !== i) : [...freq.days, i].sort((a, b) => a - b) })}>
                    <Text style={[e.dayT, on && { color: C.on }]}>{x}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
        <View style={e.field}>
          {label('Count per day (optional)')}
          <TextInput value={target} onChangeText={(v) => setTarget(v.replace(/[^0-9]/g, '').slice(0, 2))} keyboardType="number-pad" placeholder="Like 8 glasses · empty for a simple tick"
            placeholderTextColor={C.placeholder} style={e.input} />
        </View>
        {err ? <Text style={e.err}>{err}</Text> : null}
      </Sheet>
    </>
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
  edit: { height: 44, justifyContent: 'center', paddingHorizontal: 10, marginRight: -10 },
  editT: { fontFamily: F.medium, fontSize: 16, color: C.mut },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, minWidth: 0, fontFamily: F.display, fontSize: 22, color: C.ink, letterSpacing: -0.3 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  heroN: { fontFamily: F.display, fontSize: 56, lineHeight: 58, letterSpacing: -2, color: C.ink },
  heroT: { fontFamily: F.semi, fontSize: 16, color: C.ink },
  heroS: { fontFamily: F.body, fontSize: 13.5, color: C.mut },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  navT: { fontFamily: F.bold, fontSize: 17, color: C.ink },
  days: { flexDirection: 'row' },
  dayL: { flex: 1, textAlign: 'center', fontFamily: F.body, fontSize: 12, color: C.mut },
  dayNow: { fontFamily: F.bold, color: C.ink },
  cal: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
  calCell: { width: `${100 / 7}%`, alignItems: 'center' },
  cell: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  cellWide: { width: 54, height: 54, borderRadius: 27 },
  num: { fontFamily: F.body, fontSize: 13, color: C.mut },
  yr: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 1 },
  yrL: { width: 28, fontFamily: F.body, fontSize: 10, color: C.mut },
  yrCells: { flex: 1, flexDirection: 'row', gap: 1.5 },
  yc: { flex: 1, aspectRatio: 1, borderRadius: 2 },
  stats: { flexDirection: 'row', paddingVertical: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line, marginTop: 6 },
  stat: { flex: 1, gap: 4 },
  statN: { fontFamily: F.display, fontSize: 24, lineHeight: 26, color: C.ink },
  statL: { fontFamily: F.body, fontSize: 12.5, color: C.mut },
  nextRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  nextT: { fontFamily: F.semi, fontSize: 14, color: C.ink },
  nextS: { fontFamily: F.body, fontSize: 13, color: C.mut },
  ladder: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
  badge: { width: '25%', alignItems: 'center', gap: 6 },
  bCircle: { width: 50, height: 50, borderRadius: 25, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' },
  bNext: { backgroundColor: 'transparent' },
  bNum: { fontFamily: F.display, fontSize: 17, color: '#17261D' },
  bLabel: { fontFamily: F.body, fontSize: 11.5, color: C.mut },
  freeze: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', padding: 14, borderRadius: 18, backgroundColor: C.frostNote, marginTop: 8 },
  freezeT: { flex: 1, fontFamily: F.body, fontSize: 13.5, lineHeight: 20, color: C.frostNoteText },
});
const e = StyleSheet.create({
  field: { gap: 8 },
  label: { fontFamily: F.body, fontSize: 13, color: C.mut },
  input: { minHeight: 48, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: C.fieldLine, backgroundColor: C.field, fontFamily: F.body, fontSize: 16, color: C.ink },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  stepBtn: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, borderColor: C.fieldLine, backgroundColor: C.field, alignItems: 'center', justifyContent: 'center' },
  stepT: { fontSize: 18, color: C.ink, fontFamily: F.medium },
  stepN: { fontFamily: F.display, fontSize: 22, minWidth: 18, textAlign: 'center', color: C.ink },
  stepL: { fontFamily: F.body, fontSize: 15, color: C.mut },
  days: { flexDirection: 'row', gap: 6, marginTop: 4 },
  dayBtn: { flex: 1, height: 40, borderRadius: 12, borderWidth: 1, borderColor: C.fieldLine, backgroundColor: C.field, alignItems: 'center', justifyContent: 'center' },
  dayT: { fontFamily: F.bold, fontSize: 15, color: C.soft },
  err: { fontFamily: F.body, fontSize: 13, color: C.danger },
  delete: { height: 52, paddingHorizontal: 18, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,143,117,0.35)', alignItems: 'center', justifyContent: 'center' },
  deleteT: { fontFamily: F.semi, fontSize: 15, color: C.danger },
  save: { flex: 1, height: 52, borderRadius: 16, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  saveT: { fontFamily: F.bold, fontSize: 16, color: C.on },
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
