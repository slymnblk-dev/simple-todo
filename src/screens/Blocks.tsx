import React, { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { blockShare, blocksOf, choices, doneLine, fmtMin, fmtTime, freeAt, inPart, LENGTHS, minLeft, minutesNow, nowView, overlap, partAt, partOf, PARTS, partName, upNext, type Block, type NowView, type Part, type Rest } from '../blockLogic';
import { fmtWeekday } from '../logic';
import { TASK_MAX } from '../projectLogic';
import { getState, useGrow } from '../store';
import { setNav, useNav } from '../nav';
import { addBlock, removeBlock, saveBlock, toggleBlock } from '../blocks';
import { focusBlock } from '../projects';
import { Check, Ico, once, oneLine, Pick, Sheet, st, Switch, toast, useKept, WRAP } from '../ui';
import { FillName, FocusRow, HoverBtn, SwipeFocus } from './Projects';
import { focusSize } from './ProjectOverlays';
import { C, F, ICON } from '../theme';
import { useWide } from '../wide';

const add = (part?: Part) => setNav({ block: { id: null, part } });
const edit = (b: Block) => setNav({ block: { id: b.id } });
// In Now a finished one leaves the screen, so a slip can be undone
function tick(b: Block) {
  toggleBlock(b.id);
  if (getState().blocks.find((x) => x.id === b.id)?.d) toast('Ticked off', () => { if (getState().blocks.find((x) => x.id === b.id)?.d) toggleBlock(b.id); });
}
// Short names stand one word on a line
const stack = (t: string) => { const w = t.split(' '); return w.length <= 3 ? w.join('\n') : t; };

function useMinutes() {
  const [now, set] = useState(() => minutesNow(Date.now()));
  useEffect(() => {
    const go = () => set(minutesNow(Date.now())), iv = setInterval(go, 2000), sub = AppState.addEventListener('change', go);
    return () => { clearInterval(iv); sub.remove(); };
  }, []);
  return now;
}

export default function Blocks({ height }: { height: number }) {
  const { s, today } = useGrow(), now = useMinutes(), l = blocksOf(s, today);
  return s.settings.blockView === 'parts' ? <Parts l={l} now={now} today={today} hint={!s.ui.swiped} /> : <Now l={l} now={now} today={today} hint={!s.ui.swiped} height={height} />;
}
type Props = { l: Block[]; now: number; today: string; hint: boolean };
const Plus = ({ wide }: { wide?: boolean }) => <Pressable style={[k.plus, wide && k.plusWide]} onPress={() => add()} accessibilityRole="button" accessibilityLabel="Add a block"><Ico d={ICON.plus} size={wide ? 26 : 24} /></Pressable>;

/* ───────── Now: one thing, in letters as big as fits ───────── */
const HOLD = 1200; // a finished one stays this long, all green, before the page moves on
function Now({ l, now, today, hint, height }: Props & { height: number }) {
  const wide = useWide(), { width } = useWindowDimensions(), ins = useSafeAreaInsets();
  const [held, setHeld] = useState<{ v: NowView; now: number } | null>(null), holdT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(holdT.current), []);
  const done = !!held && !!l.find((x) => x.id === held.v.cur!.id)?.d; // not after Undo
  const v = done ? held!.v : nowView(l, now), at = done ? held!.now : now;
  const b = v.cur, timed = v.kind === 'timed', left = timed ? minLeft(v.until!, at) : 0;
  const finish = () => {
    if (done || !b) return;
    setHeld({ v, now }); clearTimeout(holdT.current); holdT.current = setTimeout(() => setHeld(null), HOLD);
    tick(b);
  };
  const head = b ? (timed ? `${fmtMin(left)} left · until ${fmtTime(v.until!)}` : `Any time this ${b.part}`) : v.next ? `Now · until ${fmtTime(v.next.at!)}` : v.kind === 'free' ? 'Now' : fmtWeekday(today);
  const text = stack(b ? b.t : v.kind === 'empty' ? 'What’s first?' : v.kind === 'done' ? 'All done' : 'Free time');
  const share = done || v.kind === 'done' ? 1 : timed ? blockShare(b!, v.until!, at) : 0;
  // up to three words: as big as the screen. More: smaller, so it stays a name and not a wall of text
  const room = wide ? Math.min(width - 88, 1500) - 128 - 400 : width - 48, short = !text.includes(' ');
  const box = wide ? Math.min(short ? 9999 : 330, Math.max(260, height - 330)) : short ? (height < 700 ? 230 : 300) : 176;
  const name = <FillName text={text} share={share} quick={done} size={focusSize(text, wide ? 148 : 82, room, box)} />;
  const focus = (x: Block) => focusBlock(x.id, x === b && timed ? left : x.min);
  const main = b ? (
    <SwipeFocus key={b.id} done={done} onFocus={() => focus(b)}>{(press, hover) => (
      <>
        <Pressable style={k.hero} onPress={press(() => { if (!done) edit(b); })} accessibilityRole="button" accessibilityLabel={`Edit: ${b.t}`}
          accessibilityActions={[{ name: 'focus', label: 'Focus' }]} onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'focus') focus(b); }}>{name}</Pressable>
        <View style={k.under}>
          <Pressable style={({ pressed }) => [k.finish, done && k.finished, pressed && !done && { backgroundColor: C.sheet }]} onPress={press(finish)} accessibilityRole="button" accessibilityLabel={done ? `Done: ${b.t}` : `Mark done: ${b.t}`}>
            {done ? <Check size={18} /> : null}<Text style={[k.finishT, done && { color: C.on }]}>{done ? 'Done' : 'Mark as done'}</Text>
          </Pressable>
          {wide && !done ? <HoverBtn shown={hover} label="Focus" name={`Focus on ${b.t}`} onPress={() => focus(b)} color={C.green} /> : null}
        </View>
      </>
    )}</SwipeFocus>
  ) : (
    <>
      <View style={k.hero}>{name}</View>
      {v.kind === 'empty' ? <View style={[k.under, { maxWidth: wide ? 260 : undefined }]}><Pressable style={st.main} onPress={() => add()} accessibilityRole="button"><Text style={st.mainT}>Add a block</Text></Pressable></View>
        : <View style={k.under}><Text style={[k.left, wide && { fontSize: 20, lineHeight: 28 }]}>{v.kind === 'done' ? doneLine(l) : v.next ? `${fmtMin(Math.max(1, Math.ceil(v.next.at! - now)))} until the next one` : `${v.rest.length} left for today`}</Text></View>}
    </>
  );
  const rest = v.kind === 'done'
    ? PARTS.flatMap(([p]) => inPart(l, p)).map((x) => <FocusRow key={x.id} small t={x.t} done next={false} onToggle={() => toggleBlock(x.id)} onEdit={() => edit(x)} onFocus={() => {}} />)
    : v.rest.map((x, i) => <RestRow key={x.b.id} x={x} first={!i} onFocus={() => focus(x.b)} />);
  if (wide) return (
    <View style={k.wide}>
      <View style={{ flex: 1, minWidth: 0, justifyContent: 'center' }}><Text style={[k.sub, k.subWide]}>{head}</Text>{main}</View>
      {rest.length ? <View style={{ width: 360, justifyContent: 'center' }}>{rest}</View> : null}
      <Plus wide />
    </View>
  );
  // phone: what's now at the top, what's next at the bottom, near the thumb
  return (
    <View style={{ minHeight: height - ins.top - ins.bottom - 134 }}>
      <View style={k.top}><Text style={k.sub}>{head}</Text><Plus /></View>
      {main}
      <View style={[{ marginTop: 28 }, v.kind !== 'done' && { marginTop: 'auto', paddingTop: 32 }]}>
        {rest}
        {hint && l.some((x) => !x.d) ? <Text style={k.hint}>Swipe a task right to focus</Text> : null}
      </View>
    </View>
  );
}
// What comes later has its time in front; what can be done whenever has a circle
function RestRow({ x: { b, label, was }, first, onFocus }: { x: Rest; first: boolean; onFocus: () => void }) {
  const wide = useWide();
  return (
    <SwipeFocus done={false} onFocus={onFocus}>{(press, hover) => (
      <View style={[k.row, wide && { minHeight: 68 }]}>
        {label === null
          ? <Pressable style={[k.col, wide && k.colWide, k.colTick]} onPress={press(() => tick(b))} accessibilityRole="checkbox" accessibilityState={{ checked: false }} accessibilityLabel={`Mark done: ${b.t}`}><View style={k.small} /></Pressable>
          : <Text style={[k.col, k.at, wide && [k.colWide, { fontSize: 18 }]]} maxFontSizeMultiplier={1.1} numberOfLines={1}>{label}</Text>}
        <Pressable style={k.name} onPress={press(() => edit(b))} accessibilityRole="button" accessibilityLabel={`Edit: ${b.t}`} accessibilityHint={label || (was && `Planned for ${was}`) || undefined}
          accessibilityActions={[{ name: 'focus', label: 'Focus' }]} onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'focus') onFocus(); }}>
          <Text style={[k.nameT, first && k.nameNext, wide && { fontSize: 19, lineHeight: 25 }]}>{b.t}</Text>
          {was ? <Text style={k.was}>Planned for {was}</Text> : null}
        </Pressable>
        {wide ? <HoverBtn shown={hover} label="Focus" name={`Focus on ${b.t}`} onPress={onFocus} color={C.green} /> : null}
      </View>
    )}</SwipeFocus>
  );
}

/* ───────── Parts of the day: morning, afternoon, evening ───────── */
function Parts({ l, now, today, hint }: Props) {
  const wide = useWide(), { width } = useWindowDimensions(), next = upNext(l, now), done = l.filter((b) => b.d).length;
  const size = wide ? Math.min(68, Math.floor(((Math.min(width - 88, 1500) - 128 - 80) / 3) * 0.2)) : Math.min(68, Math.floor((width - 48) * 0.198));
  const head = fmtWeekday(today) + (l.length ? ` · ${done} of ${l.length} done` : '');
  const parts = PARTS.map(([p, label]) => {
    const has = inPart(l, p), n = has.filter((b) => b.d).length;
    return (
      <View key={p} style={wide ? { flex: 1, minWidth: 0 } : { marginBottom: 32 }}>
        <Pressable style={{ alignSelf: 'flex-start', marginBottom: 8 }} onPress={() => add(p)} accessibilityRole="button" accessibilityLabel={`${label}, ${n} of ${has.length} done. Add a task`}><FillName text={label} share={has.length ? n / has.length : 0} size={size} lines={1} /></Pressable>
        {has.map((b) => <FocusRow key={b.id} small t={b.t} done={b.d} next={b === next} hint={b.at === null ? undefined : fmtTime(b.at)} onToggle={() => toggleBlock(b.id)} onEdit={() => edit(b)} onFocus={() => focusBlock(b.id, b.min)} />)}
      </View>
    );
  });
  if (wide) return <View style={{ flex: 1 }}><Text style={[k.sub, k.subWide]}>{head}</Text><View style={{ flexDirection: 'row', gap: 40, paddingTop: 140 }}>{parts}</View><Plus wide /></View>;
  return (
    <View>
      <View style={[k.top, { marginBottom: 18 }]}><Text style={k.sub}>{head}</Text><Plus /></View>
      {parts}
      {hint && done < l.length ? <Text style={[k.hint, { marginTop: 0 }]}>Swipe a task right to focus</Text> : null}
    </View>
  );
}

/* ───────── New block, or change one ───────── */
const FEW = 5;
export function BlockSheet() {
  const { block: open } = useNav(), kept = useKept(open), { s, today } = useGrow();
  const b = kept?.id ? s.blocks.find((x) => x.id === kept.id) : undefined, isNew = !kept?.id, clock = s.settings.blockView === 'now';
  const [t, setT] = useState('');
  const [from, setFrom] = useState<string | null>(null); // a task you already have; null: type something else
  const [at, setAt] = useState<number | null>(null);
  const [min, setMin] = useState(30);
  const [part, setPart] = useState<Part>('morning');
  const [done, setDone] = useState(false);
  const [all, setAll] = useState(false);
  const [err, setErr] = useState('');
  const ref = useRef<TextInputInstance>(null);
  const list = open && isNew ? choices(s, today) : [], last = useKept(list.length ? list : null), shown = open ? list : last || []; // stays while the window closes
  useEffect(() => {
    if (!open) return;
    const now = minutesNow(Date.now()), l = blocksOf(s, today);
    setErr(''); setAll(false); setT(b?.t || ''); setFrom(isNew ? list[0]?.from ?? null : null); setMin(b?.min || 30); setDone(!!b?.d);
    setAt(b ? b.at : clock ? freeAt(l, now) : null); setPart(b ? partOf(b) : open.part || partAt(now));
    if (!isNew || list.length) return;
    const h = setTimeout(() => ref.current?.focus(), 400);
    return () => clearTimeout(h);
  }, [open]);
  const close = () => setNav({ block: null });
  function save() {
    const x = from === null ? undefined : shown.find((c) => c.from === from);
    const v = { t: x ? x.t : t, at, min, part: at === null ? part : partAt(at) };
    const e = isNew ? addBlock({ ...v, ...(x ? { from: x.from } : {}) }) : saveBlock(kept!.id!, v);
    if (e) { setErr(e); ref.current?.focus(); return; }
    if (b && done !== b.d) toggleBlock(b.id);
    close();
  }
  const other = () => { setFrom(null); setTimeout(() => ref.current?.focus(), 50); };
  // the first press gives a task without a time one
  const step = (d: number) => setAt((v) => (v === null ? freeAt(blocksOf(getState(), today).filter((x) => x.id !== kept?.id), minutesNow(Date.now())) : Math.max(0, Math.min(1425, d > 0 ? (Math.floor(v / 15) + 1) * 15 : (Math.ceil(v / 15) - 1) * 15))));
  const clash = at === null ? undefined : overlap(blocksOf(s, today), at, min, kept?.id || undefined);
  const field = <TextInput ref={ref} value={t} onChangeText={(v) => { setT(oneLine(v)); setErr(''); }} {...WRAP} submitBehavior="submit" onSubmitEditing={once(save)} maxLength={TASK_MAX}
    placeholder="What will you do?" placeholderTextColor={C.placeholder} style={isNew && shown.length ? k.other : st.bigIn} accessibilityLabel="Task" />;
  return (
    <Sheet open={!!open} onClose={close} footer={
      <>
        {isNew ? null : <Pressable style={st.quietDel} onPress={() => { close(); removeBlock(kept!.id!); }}><Text style={st.quietDelT}>Delete</Text></Pressable>}
        <Pressable style={st.main} onPress={once(save)} accessibilityRole="button"><Text style={st.mainT}>{isNew ? 'Add' : 'Save'}</Text></Pressable>
      </>
    }>
      {isNew ? <Text style={k.title}>New block</Text> : null}
      {isNew && shown.length ? (
        <View style={{ marginTop: 14 }} accessibilityRole="radiogroup">
          {(all ? shown : shown.slice(0, FEW)).map((c) => {
            const on = c.from === from;
            return (
              <Pressable key={c.from} style={k.choice} onPress={() => { setFrom(c.from); setErr(''); }} accessibilityRole="radio" aria-checked={on} accessibilityState={{ checked: on }} accessibilityLabel={`${c.t}, ${c.note}`}>
                <Text style={[k.choiceT, on && k.choiceOn]} numberOfLines={2}>{c.t}</Text>
                <Text style={[k.note, on && { color: C.pastTick }]} numberOfLines={1}>{c.note}</Text>
              </Pressable>
            );
          })}
          {!all && shown.length > FEW ? <Pressable style={k.choice} onPress={() => setAll(true)} accessibilityRole="button"><Text style={[k.choiceT, { color: C.placeholder }]}>{shown.length - FEW} more</Text></Pressable> : null}
          {from === null ? field : <Pressable style={k.choice} onPress={other} accessibilityRole="button"><Text style={[k.choiceT, { color: C.placeholder }]}>Something else</Text></Pressable>}
        </View>
      ) : <View style={isNew && { marginTop: 14 }}>{field}</View>}
      {err ? <Text style={st.err}>{err}</Text> : null}
      <View style={[st.group, { marginTop: 18, gap: 16 }]}>
        {clock ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={st.label} numberOfLines={1}>{clash ? `Starts · same time as ${clash.t}` : 'Starts'}</Text>
                <Text style={k.time} allowFontScaling={false} numberOfLines={1} accessibilityLiveRegion="polite">{at === null ? partName(part) : fmtTime(at)}</Text>
              </View>
              <Round d={ICON.minus} label="15 minutes earlier" onStep={() => step(-1)} />
              <Round d={ICON.plusSm} label="15 minutes later" onStep={() => step(1)} />
            </View>
            {at === null ? null : <View><Text style={st.label}>Minutes</Text><Pick value={min} onChange={setMin} options={LENGTHS.map((n) => [n, String(n)] as [number, string])} gap={22} /></View>}
          </>
        ) : (
          <View><Text style={st.label}>When</Text><Pick value={part} onChange={(v) => { if (v !== part) setAt(null); setPart(v); }} options={PARTS} /></View>
        )}
        {isNew ? null : <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}><Text style={[k.choiceT, { color: C.ink }]}>Done</Text><Switch on={done} onPress={() => setDone(!done)} label="Done" /></View>}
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
  subWide: { fontSize: 17, lineHeight: 24 },
  plus: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  plusWide: { position: 'absolute', right: -50, top: -12, width: 48, height: 48 },
  wide: { flex: 1, flexDirection: 'row', gap: 40 },
  hero: { marginTop: 22 },
  under: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, marginTop: 30 },
  finish: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minWidth: 172, minHeight: 52, paddingHorizontal: 22, borderRadius: 16, borderWidth: 1.5, borderColor: C.faint },
  finished: { backgroundColor: C.green, borderColor: C.green },
  finishT: { fontFamily: F.semi, fontSize: 16, color: C.ink },
  left: { fontFamily: F.medium, fontSize: 17, lineHeight: 24, color: C.ink },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 46 },
  col: { width: 70 },
  colWide: { width: 88 },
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
  choiceT: { flex: 1, fontFamily: F.body, fontSize: 17, lineHeight: 23, color: C.mut },
  choiceOn: { fontFamily: F.semi, color: C.ink },
  note: { maxWidth: '40%', fontFamily: F.body, fontSize: 14, color: C.mut },
  other: { minHeight: 44, padding: 0, paddingVertical: 10, margin: 0, fontFamily: F.semi, fontSize: 17, lineHeight: 23, color: C.ink },
  time: { fontFamily: F.display, fontSize: 40, lineHeight: 48, letterSpacing: -1.6, color: C.ink, includeFontPadding: false },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.segOn, alignItems: 'center', justifyContent: 'center' },
});
