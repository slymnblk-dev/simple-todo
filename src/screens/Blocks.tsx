import React, { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { blockShare, blocksOf, choices, clean, doneLine, fmtMin, fmtTime, freeAt, LENGTHS, minLeft, minutesNow, nowView, overlap, type Block, type NowView } from '../blockLogic';
import { fmtDayShort, fmtShort, fmtWeekday, monOf, shiftK } from '../logic';
import { TASK_MAX } from '../projectLogic';
import { checkDay, getState, useGrow } from '../store';
import { setNav, useNav } from '../nav';
import { addBlock, removeBlock, saveBlock, toggleBlock } from '../blocks';
import { focusBlock } from '../projects';
import { Check, Ico, once, oneLine, Pick, Sheet, st, Switch, toast, useKept, WRAP } from '../ui';
import { FillName, FocusRow, SwipeFocus } from './Projects';
import { focusSize } from './ProjectOverlays';
import { C, F, ICON } from '../theme';
import { useWide } from '../wide';

const add = () => setNav({ block: { id: null } });
const edit = (b: Block) => setNav({ block: { id: b.id } });
// A finished one leaves the screen, so a slip can be undone
export function tick(b: Block) {
  toggleBlock(b.id);
  if (getState().blocks.find((x) => x.id === b.id)?.d) toast('Ticked off', () => { if (getState().blocks.find((x) => x.id === b.id)?.d) toggleBlock(b.id); });
}
// Short names stand one word on a line
const stack = (t: string) => { const w = t.split(' '); return w.length <= 3 ? w.join('\n') : t; };

export function useMinutes() {
  const [now, set] = useState(() => minutesNow(Date.now()));
  useEffect(() => {
    const go = () => { checkDay(); set(minutesNow(Date.now())); }, iv = setInterval(go, 2000), sub = AppState.addEventListener('change', go);
    return () => { clearInterval(iv); sub.remove(); };
  }, []);
  return now;
}

/* ───────── One thing at a time, in letters as big as fits ───────── */
const HOLD = 1200; // a finished one stays this long, all green, before the page moves on
// What's on now. Once finished it stays a moment, all green
export function useNowBlock(l: Block[], now: number) {
  const [held, setHeld] = useState<{ v: NowView; now: number } | null>(null), holdT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(holdT.current), []);
  const done = !!held && !!l.find((x) => x.id === held.v.cur!.id)?.d; // not after Undo
  const v = done ? held!.v : nowView(l, now), at = done ? held!.now : now;
  const b = v.cur, left = b ? minLeft(v.until!, at) : 0;
  const finish = () => {
    if (done || !b) return;
    setHeld({ v, now }); clearTimeout(holdT.current); holdT.current = setTimeout(() => setHeld(null), HOLD);
    tick(b);
  };
  return { v, b, left, done, finish, share: done || v.kind === 'done' ? 1 : b ? blockShare(b, v.until!, at) : 0 };
}
export const nowText = (v: NowView) => stack(v.cur ? v.cur.t : v.kind === 'empty' ? 'What’s first?' : v.kind === 'done' ? 'All done' : 'Free time');
const nextLine = (v: NowView, now: number) => (v.next ? `${fmtMin(Math.max(1, Math.ceil(v.next.at - now)))} until the next one` : `${v.missed.length} left for today`);
export function MarkDone({ t, done, filled, onPress }: { t: string; done: boolean; filled?: boolean; onPress: () => void }) {
  return (
    <Pressable style={({ pressed }) => [k.finish, filled && k.filled, done && k.finished, pressed && !done && !filled && { backgroundColor: C.sheet }]} onPress={onPress} accessibilityRole="button" accessibilityLabel={done ? `Done: ${t}` : `Mark done: ${t}`}>
      {done ? <Check size={18} /> : null}<Text style={[k.finishT, filled && k.filledT, done && { color: C.on }]}>{done ? 'Done' : 'Mark as done'}</Text>
    </Pressable>
  );
}
export default function Blocks({ height }: { height: number }) {
  const { s, today } = useGrow(), now = useMinutes(), l = clean(s, blocksOf(s, today));
  const { width } = useWindowDimensions(), ins = useSafeAreaInsets();
  const { v, b, left, done, finish, share } = useNowBlock(l, now);
  const head = b ? `${fmtMin(left)} left · until ${fmtTime(v.until!)}` : v.next ? `Now · until ${fmtTime(v.next.at)}` : v.kind === 'free' ? 'Now' : fmtWeekday(today);
  const text = nowText(v);
  // up to three words: as big as the screen. More: smaller, so it stays a name and not a wall of text
  const box = text.includes(' ') ? 176 : height < 700 ? 230 : 300;
  const name = <FillName text={text} share={share} quick={done} size={focusSize(text, 82, width - 48, box)} />;
  const focus = (x: Block) => focusBlock(x.id, x === b ? left : x.min);
  const main = b ? (
    <SwipeFocus key={b.id} done={done} onFocus={() => focus(b)}>{(press) => (
      <>
        <Pressable style={k.hero} onPress={press(() => { if (!done) edit(b); })} accessibilityRole="button" accessibilityLabel={`Edit: ${b.t}`}
          accessibilityActions={[{ name: 'focus', label: 'Focus' }]} onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'focus') focus(b); }}>{name}</Pressable>
        <View style={k.under}>
          <MarkDone t={b.t} done={done} onPress={press(finish)} />
        </View>
      </>
    )}</SwipeFocus>
  ) : (
    <>
      <View style={k.hero}>{name}</View>
      {v.kind === 'empty' ? <View style={k.under}><Pressable style={st.main} onPress={add} accessibilityRole="button"><Text style={st.mainT}>Add a block</Text></Pressable></View>
        : <View style={k.under}><Text style={k.left}>{v.kind === 'done' ? doneLine(l) : nextLine(v, now)}</Text></View>}
    </>
  );
  const rest = v.kind === 'done'
    ? [...l].sort((x, y) => x.at - y.at).map((x) => <FocusRow key={x.id} small t={x.t} done next={false} onToggle={() => toggleBlock(x.id)} onEdit={() => edit(x)} onFocus={() => {}} />)
    : [...v.later, ...v.missed].map((x, i) => <RestRow key={x.id} b={x} missed={v.missed.includes(x)} first={!i} onFocus={() => focus(x)} />);
  // phone: what's now at the top, what's next at the bottom, near the thumb
  return (
    <View style={{ minHeight: height - ins.top - ins.bottom - 134 }}>
      <View style={k.top}><Text style={k.sub}>{head}</Text><Pressable style={k.plus} onPress={add} accessibilityRole="button" accessibilityLabel="Add a block"><Ico d={ICON.plus} size={24} /></Pressable></View>
      {main}
      <View style={[{ marginTop: 28 }, v.kind !== 'done' && { marginTop: 'auto', paddingTop: 32 }]}>
        {rest}
        {!s.ui.swiped && l.some((x) => !x.d) ? <Text style={k.hint}>Swipe a task right to focus</Text> : null}
      </View>
    </View>
  );
}
// What comes later has its time in front; what was missed has a circle, and its time below
function RestRow({ b, missed, first, onFocus }: { b: Block; missed: boolean; first: boolean; onFocus: () => void }) {
  return (
    <SwipeFocus done={false} onFocus={onFocus}>{(press) => (
      <View style={k.row}>
        {missed
          ? <Pressable style={[k.col, k.colTick]} onPress={press(() => tick(b))} accessibilityRole="checkbox" aria-checked={false} accessibilityLabel={`Mark done: ${b.t}`}><View style={k.small} /></Pressable>
          : <Text style={[k.col, k.at]} maxFontSizeMultiplier={1.1} numberOfLines={1}>{fmtTime(b.at)}</Text>}
        <Pressable style={k.name} onPress={press(() => edit(b))} accessibilityRole="button" accessibilityLabel={`Edit: ${b.t}`} accessibilityHint={missed ? `Planned for ${fmtTime(b.at)}` : fmtTime(b.at)}
          accessibilityActions={[{ name: 'focus', label: 'Focus' }]} onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'focus') onFocus(); }}>
          <Text style={[k.nameT, first && k.nameNext]}>{b.t}</Text>
          {missed ? <Text style={k.was}>{`Planned for ${fmtTime(b.at)}`}</Text> : null}
        </Pressable>
      </View>
    )}</SwipeFocus>
  );
}

/* ───────── New block, or change one ───────── */
export function BlockSheet() {
  const { block: open } = useNav(), kept = useKept(open), { s, today } = useGrow(), wide = useWide();
  const b = kept?.id ? s.blocks.find((x) => x.id === kept.id) : undefined, isNew = !kept?.id;
  const [t, setT] = useState('');
  const [from, setFrom] = useState<string | null>(null); // a task you already have; null: type something else
  const [day, setDay] = useState(today), [days, setDays] = useState<string[]>([]); // desktop plans other days too
  const [at, setAt] = useState(0);
  const [min, setMin] = useState(30);
  const [done, setDone] = useState(false);
  const [all, setAll] = useState(false);
  const [err, setErr] = useState('');
  const ref = useRef<TextInputInstance>(null), words = useRef(''); // of the chosen task: they stay when it can't be chosen any more
  const first = open?.day || b?.day || today; // where it starts out
  const list = open && isNew ? choices(s, days.length ? day : first, today) : [], last = useKept(list.length ? list : null), shown = open ? list : last || []; // stays while the window closes
  useEffect(() => {
    if (!open) return;
    const c = isNew ? choices(s, first, today) : [], from = monOf(first) > today ? monOf(first) : today;
    setDay(first); setDays([...(first < today ? [first] : []), ...[0, 1, 2, 3, 4, 5, 6].map((i) => shiftK(from, i))]);
    setErr(''); setAll(false); setT(b?.t || ''); setFrom(c[0]?.from ?? null); words.current = c[0]?.t || ''; setMin(b?.min || 30); setDone(!!b?.d);
    setAt(b ? b.at : open.at ?? freeAt(blocksOf(s, first), first === today ? minutesNow(Date.now()) : 9 * 60));
    if (!isNew || c.length) return;
    const h = setTimeout(() => ref.current?.focus(), 400);
    return () => clearTimeout(h);
  }, [open]);
  const close = () => setNav({ block: null }), few = wide ? 3 : 5;
  function save(then?: () => void) {
    const x = from === null ? undefined : shown.find((c) => c.from === from);
    const v = { t: x ? x.t : t, day, at, min };
    const e = isNew ? addBlock({ ...v, ...(x ? { from: x.from } : {}) }) : saveBlock(kept!.id!, v);
    if (e) { setErr(e); ref.current?.focus(); return; }
    if (b && done !== b.d) toggleBlock(b.id);
    close(); then?.();
  }
  const other = () => { setFrom(null); setTimeout(() => ref.current?.focus(), 50); };
  // another day offers other tasks. One of today's three stays chosen, as words
  const pickDay = (v: string) => {
    setDay(v); if (!isNew || from === null) return;
    if (!choices(s, v, today).some((y) => y.from === from)) { setFrom(null); setT(words.current); }
  };
  useEffect(() => { if (open && isNew && day < today) { setDays((l) => l.filter((d) => d >= today)); pickDay(today); } }, [today]); // open over midnight
  const step = (d: number) => setAt((v) => Math.max(0, Math.min(1425, d > 0 ? (Math.floor(v / 15) + 1) * 15 : (Math.ceil(v / 15) - 1) * 15)));
  const clash = overlap(clean(s, blocksOf(s, day)), at, min, kept?.id || undefined);
  const field = <TextInput ref={ref} value={t} onChangeText={(v) => { setT(oneLine(v)); setErr(''); }} {...WRAP} submitBehavior="submit" onSubmitEditing={once(() => save())} maxLength={TASK_MAX}
    placeholder="What will you do?" placeholderTextColor={C.placeholder} style={isNew && shown.length ? k.other : st.bigIn} accessibilityLabel="Task" />;
  return (
    <Sheet open={!!open} onClose={close} onDelete={isNew ? undefined : () => { close(); removeBlock(kept!.id!); }}
      footer={<Pressable style={st.main} onPress={once(() => save())} accessibilityRole="button"><Text style={st.mainT}>{isNew ? 'Add' : 'Save'}</Text></Pressable>}>
      {isNew ? <Text style={k.title}>New block</Text> : null}
      {isNew && shown.length ? (
        <View style={{ marginTop: 14 }} accessibilityRole="radiogroup">
          {(all ? shown : shown.slice(0, few)).map((c) => {
            const on = c.from === from;
            return (
              <Pressable key={c.from} style={[k.choice, wide && [k.plate, on && { backgroundColor: C.segOn }]]} onPress={() => { setFrom(c.from); words.current = c.t; setErr(''); }} accessibilityRole="radio" aria-checked={on} accessibilityLabel={`${c.t}, ${c.note}`}>
                <Text style={[k.choiceT, on && k.choiceOn]} numberOfLines={2}>{c.t}</Text>
                <Text style={[k.note, on && { color: C.pastTick }]} numberOfLines={1}>{c.note}</Text>
              </Pressable>
            );
          })}
          {!all && shown.length > few ? <Pressable style={k.choice} onPress={() => setAll(true)} accessibilityRole="button"><Text style={[k.choiceT, { color: C.placeholder }]}>{shown.length - few} more</Text></Pressable> : null}
          {from === null ? field : <Pressable style={k.choice} onPress={other} accessibilityRole="button"><Text style={[k.choiceT, { color: C.placeholder }]}>Something else</Text></Pressable>}
        </View>
      ) : <View style={isNew && { marginTop: 14 }}>{field}</View>}
      {err ? <Text style={st.err}>{err}</Text> : null}
      <View style={[st.group, { marginTop: 18, gap: 16 }]}>
        {wide ? <View><Text style={st.label}>{day === today ? 'Day' : `Day · ${fmtDayShort(day)}`}</Text><Pick size={16} value={day} onChange={pickDay} options={days.map((d) => [d, d === today ? 'Today' : d < today ? fmtShort(d) : fmtWeekday(d).slice(0, 3)] as [string, string])} /></View> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={st.label} numberOfLines={1}>{clash ? `Starts · same time as ${clash.t}` : 'Starts'}</Text>
            <Text style={k.time} allowFontScaling={false} numberOfLines={1} accessibilityLiveRegion="polite">{fmtTime(at)}</Text>
          </View>
          <Round d={ICON.minus} label="15 minutes earlier" onStep={() => step(-1)} />
          <Round d={ICON.plusSm} label="15 minutes later" onStep={() => step(1)} />
        </View>
        <View><Text style={st.label}>Minutes</Text><Pick value={min} onChange={setMin} options={LENGTHS.map((n) => [n, String(n)] as [number, string])} gap={22} /></View>
        {isNew ? null : <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}><Text style={[k.choiceT, { color: C.ink }]}>Done</Text><Switch on={done} onPress={() => setDone(!done)} label="Done" /></View>}
        {wide && b && day === today && !done ? <Pressable style={k.focus} onPress={once(() => save(() => focusBlock(b.id, min)))} accessibilityRole="button" accessibilityLabel={`Focus on ${b.t}`}><Text style={k.focusT}>Focus on it now</Text></Pressable> : null}
      </View>
    </Sheet>
  );
}
// Keeps going while you hold it
function Round({ d, label, onStep }: { d: string; label: string; onStep: () => void }) {
  const iv = useRef<ReturnType<typeof setInterval> | undefined>(undefined), stop = () => clearInterval(iv.current);
  useEffect(() => stop, []);
  return <Pressable style={k.round} onPress={onStep} delayLongPress={350} onLongPress={() => { stop(); iv.current = setInterval(onStep, 110); }} onPressOut={stop} accessibilityRole="button" accessibilityLabel={label}><Ico d={d} size={20} w={2} /></Pressable>;
}

const k = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 44, marginTop: -8, marginRight: -10 },
  sub: { fontFamily: F.body, fontSize: 14, color: C.mut },
  plus: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  hero: { marginTop: 22 },
  under: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, marginTop: 30 },
  finish: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minWidth: 172, minHeight: 52, paddingHorizontal: 22, borderRadius: 16, borderWidth: 1.5, borderColor: C.faint },
  filled: { minHeight: 54, paddingHorizontal: 26, backgroundColor: C.ink, borderColor: C.ink }, // desktop
  filledT: { fontFamily: F.bold, fontSize: 17, color: C.on },
  finished: { backgroundColor: C.green, borderColor: C.green },
  finishT: { fontFamily: F.semi, fontSize: 16, color: C.ink },
  left: { fontFamily: F.medium, fontSize: 17, lineHeight: 24, color: C.ink },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 46 },
  col: { width: 70 },
  colTick: { height: 44, justifyContent: 'center' },
  at: { fontFamily: F.body, fontSize: 16, color: C.mut, fontVariant: ['tabular-nums'] },
  small: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: C.faint },
  name: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center', paddingVertical: 6 },
  nameT: { fontFamily: F.body, fontSize: 17, lineHeight: 23, color: C.soft },
  was: { fontFamily: F.body, fontSize: 13, lineHeight: 18, color: C.placeholder, marginTop: 1 },
  nameNext: { fontFamily: F.medium, color: C.ink },
  hint: { marginTop: 14, fontFamily: F.body, fontSize: 13, color: C.mut },
  title: { fontFamily: F.display, fontSize: 27, lineHeight: 34, letterSpacing: -0.8, color: C.ink },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 44, paddingVertical: 4 },
  plate: { borderRadius: 12, paddingHorizontal: 12, marginHorizontal: -12 },
  focus: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  focusT: { fontFamily: F.semi, fontSize: 16, color: C.green },
  choiceT: { flex: 1, fontFamily: F.body, fontSize: 17, lineHeight: 23, color: C.mut },
  choiceOn: { fontFamily: F.semi, color: C.ink },
  note: { maxWidth: '40%', fontFamily: F.body, fontSize: 14, color: C.mut },
  other: { minHeight: 44, padding: 0, paddingVertical: 10, margin: 0, fontFamily: F.semi, fontSize: 17, lineHeight: 23, color: C.ink },
  time: { fontFamily: F.display, fontSize: 40, lineHeight: 48, letterSpacing: -1.6, color: C.ink, includeFontPadding: false },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.segOn, alignItems: 'center', justifyContent: 'center' },
});
