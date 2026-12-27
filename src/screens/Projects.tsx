import React, { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { countLetters, current, cutAfter, filledLetters, headLine, progress, tasksIn, twoLines, type PList, type Project, type PTask } from '../projectLogic';
import { slotOf } from '../moves';
import { goalOn, tagged } from '../goalLogic';
import { GoalGrid, GoalLine, isStill } from './Goal';
import { useGrow } from '../store';
import { setNav, useNav } from '../nav';
import { openProject, saveProject, startFocus, toggleTask } from '../projects';
import { tap } from '../feedback';
import { Check, Ico, once, oneLine, WRAP } from '../ui';
import { C, F, ICON } from '../theme';
import { END, RAIL, SIDE, useHover, useWide, WEB } from '../wide';

/* A name whose letters turn green one after another. share = null: plain. */
export function FillName({ text, share, size, lines, start, quick }: { quick?: boolean; text: string; share: number | null; size: number; lines?: number; start?: number }) {
  const goal = share === null ? 0 : filledLetters(share, countLetters(text));
  const [n, setN] = useState(start ?? goal);
  const lastText = useRef(text);
  useEffect(() => {
    if (lastText.current !== text) { lastText.current = text; setN(goal); return; } // another name: no replay
    if (n === goal) return;
    const t = setTimeout(() => setN(quick ? Math.min(goal, n + Math.ceil(countLetters(text) / 18)) : n + Math.sign(goal - n)), 35); // quick: any name within 0.7 s
    return () => clearTimeout(t);
  }, [n, goal, text]);
  const [head, rest] = cutAfter(text, n);
  // room below for letters like g and p, so Android never cuts them
  const box = { fontSize: size, lineHeight: Math.round(size * 1.08), letterSpacing: -size * 0.04, paddingBottom: Math.round(size * 0.16), marginBottom: -Math.round(size * 0.16), ...(WEB ? { paddingRight: Math.round(size * 0.05) } : null) }; // web: the tight spacing would clip the last letter
  return (
    <Text allowFontScaling={false} numberOfLines={lines} style={[j.fill, box, share !== null && { color: C.unfilled }]}>
      {share === null ? text : <><Text style={{ color: C.green }}>{head}</Text><Text style={{ color: C.unfilled }}>{rest}</Text></>}
    </Text>
  );
}

// The project's name as big as fits on one line; long names go smaller, on two lines
function BigName({ text, share }: { text: string; share: number | null }) {
  const { width } = useWindowDimensions(), wide = useWide();
  const words = text.split(' '), [w, setW] = useState(0), [ws, setWs] = useState<number[]>([]); // one name each: the parent gives another name another key
  const BIG = wide ? 236 : 84, SMALL = wide ? 96 : 46;
  const room = wide ? Math.min(width - RAIL, 1500) - SIDE - END - 8 : width - 48 - 2;
  const ready = w > 0 && words.every((_, i) => ws[i] > 0), edge = wide ? BIG * 0.05 : 0;
  const fit = ready ? Math.floor(Math.min(BIG, (BIG * room) / (w + 2 + edge))) : 0, two = ready ? Math.min(SMALL, Math.floor((BIG * room * 0.98) / (twoLines(ws, w) + edge))) : 0;
  const size = fit >= SMALL ? fit : two >= 28 ? two : Math.max(28, Math.min(SMALL, Math.floor((2.6 * room * BIG) / Math.max(1, w)))); // no good place to break: three lines at most
  return (
    <View style={{ flexShrink: 1, minWidth: 0 }}>
      <View style={j.measure} pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
        <Text allowFontScaling={false} numberOfLines={1} onLayout={(e) => setW(e.nativeEvent.layout.width)} style={[j.fill, { fontSize: BIG, letterSpacing: -BIG * 0.04, alignSelf: 'flex-start' }]}>{text}</Text>
        {words.map((x, i) => <Text key={i} allowFontScaling={false} numberOfLines={1} onLayout={(e) => { const n = e.nativeEvent.layout.width; setWs((a) => { const b = [...a]; b[i] = n; return b; }); }} style={[j.fill, { fontSize: BIG, letterSpacing: -BIG * 0.04, alignSelf: 'flex-start' }]}>{x}</Text>)}
      </View>
      {ready ? <FillName text={text} share={share} size={size} lines={fit < SMALL ? 3 : 1} /> : null}
    </View>
  );
}

export default function Projects({ height }: { height: number }) {
  const { s, today } = useGrow();
  const { picker, plist } = useNav(), wide = useWide();
  const p = current(s.projects), week = s.settings.week, goal = goalOn(s, p);
  if (!p) return <FirstProject height={height} />;
  if (picker) return <Picker />;

  const list: PList = plist === 'week' && !week ? 'today' : plist;
  const tasks = tasksIn(p, list, week), { done, total } = progress(p);
  const tabs: [PList, string][] = [['today', 'Today'], ...(week ? [['week', 'This week'] as [PList, string]] : []), ['later', 'Later']];
  return (
    <View>
      <View style={j.top}>
        {goal ? <GoalLine key={p.id} p={p} today={today} /> : <Text style={j.sub}>{headLine(p, list, week)}</Text>}
        <Pressable style={j.icon} onPress={() => setNav({ task: { id: null } })} accessibilityLabel="Add a task"><Ico d={ICON.plus} size={24} /></Pressable>
      </View>
      {goal ? <GoalGrid key={p.id} p={p} today={today} /> : null}
      <View style={goal ? j.nameGoal : [j.nameBox, { minHeight: height < 700 ? 120 : 150 }, wide && { minHeight: 0, marginTop: 20, marginBottom: 30 }]}>
        <Pressable style={j.nameRow} onPress={() => setNav({ picker: true })} accessibilityRole="button" accessibilityLabel={`${p.name}, ${headLine(p, 'today', week)}. Switch project`}>
          <BigName key={p.id + p.name} text={p.name} share={list === 'today' ? (total ? done / total : 0) : null} />
        </Pressable>
      </View>
      <View style={j.tabs} accessibilityRole="tablist">
        {tabs.map(([k, label]) => (
          <Pressable key={k} style={j.tab} onPress={() => setNav({ plist: k })} accessibilityState={{ selected: k === list }} accessibilityRole="button">
            <Text style={[j.tabT, k === list && j.tabOn]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <Tasks key={`${p.id} ${list}`} p={p} tasks={tasks} list={list} />
      {!wide && !s.ui.swiped && tasks.some((t) => !t.doneOn) ? <Text style={[j.hint, { marginTop: 14 }]}>Swipe a task right to focus</Text> : null}
      {!tasks.length ? (
        <Pressable style={j.empty} onPress={() => setNav({ task: { id: null } })} accessibilityRole="button">
          <View style={j.ring} />
          <Text style={[j.task, { color: C.placeholder }]}>{list === 'today' ? 'Add a task for today' : list === 'week' ? 'Add a task for this week' : 'Add a task for later'}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// What's left to do, then one row for everything finished. That row is closed each time the page opens.
// A task you tick stays where it is for a moment, so a wrong tap is easy to take back. They all leave together after the last tick, never while you are ticking.
export const HOLD = 5000;
function Tasks({ p, tasks, list }: { p: Project; tasks: PTask[]; list: PList }) {
  const { s, today } = useGrow(), wide = useWide();
  const [open, setOpen] = useState(false), [held, setHeld] = useState<string[]>([]), [away, setAway] = useState(false);
  const tick = (t: PTask) => { const was = !!t.doneOn; toggleTask(t.id); setAway(false); setHeld((h) => [...h.filter((x) => x !== t.id), ...(was ? [] : [t.id])]); };
  useEffect(() => {
    if (!held.length) return;
    const t = setTimeout(() => { if (away || isStill()) { setHeld([]); setAway(false); } else setAway(true); }, away ? LEAVE : HOLD);
    return () => clearTimeout(t);
  }, [held, away]);
  const stays = (t: PTask) => !t.doneOn || held.includes(t.id), done = tasks.filter((t) => t.doneOn && (away || !stays(t)));
  const next = list === 'today' ? tasks.find((t) => !t.doneOn) : undefined;
  const row = (t: PTask) => <TaskRow t={t} next={t === next} {...tagged(s, t.id, t.t)} note={NTH[slotOf(s, today, t.id)]} onToggle={() => tick(t)} onFocus={() => startFocus(p.id, t.id)} />;
  return (
    <View style={wide && { maxWidth: 620 }}>
      {tasks.filter(stays).map((t) => <Leaving key={t.id} on={away && !!t.doneOn}>{row(t)}</Leaving>)}
      {done.length ? (
        <Pressable style={({ pressed }) => [j.row, pressed && { opacity: 0.6 }]} onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${done.length} done`} accessibilityHint={open ? 'Hides them' : 'Shows them'}>
          <View style={j.check}><View style={[j.ring, j.ringDone]}><Check size={15} /></View></View>
          <Text style={[j.task, { flex: 1, color: C.mut }]}>{`${done.length} done`}</Text>
          <View style={open && { transform: [{ rotate: '180deg' }] }}><Ico d={ICON.down} size={20} color={C.mut} /></View>
        </Pressable>
      ) : null}
      {open ? done.filter((t) => !stays(t)).map((t) => <View key={t.id} style={{ paddingLeft: 20 }}>{row(t)}</View>) : null}
    </View>
  );
}
const LEAVE = 240;
function Leaving({ on, children }: { on: boolean; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(1)).current, h = useRef(0);
  useEffect(() => { v.setValue(1); if (on) Animated.timing(v, { toValue: 0, duration: LEAVE - 20, useNativeDriver: false }).start(); return () => v.stopAnimation(); }, [on]);
  return <Animated.View onLayout={(e) => { if (!on) h.current = e.nativeEvent.layout.height; }} style={on && { height: v.interpolate({ inputRange: [0, 1], outputRange: [0, h.current] }), opacity: v, overflow: 'hidden' }}>{children}</Animated.View>;
}

// Swipe something open to the right: "Focus" shows behind it and turns green once letting go will start it.
// Desktop has no swipe: children learn when the mouse is over them and show a button instead.
const PULL = 84;
type Press = (fn: () => void) => () => void;
export function SwipeFocus({ done, onFocus, style, children }: { done: boolean; onFocus: () => void; style?: (hover: boolean) => StyleProp<ViewStyle>; children: (press: Press, hover: boolean) => React.ReactNode }) {
  const wide = useWide(), [hover, hoverProps] = useHover();
  const x = useRef(new Animated.Value(0)).current, [armed, setArmed] = useState(false);
  const now = useRef({ done, onFocus, armed: false }); now.current.done = done; now.current.onFocus = onFocus;
  const dragged = useRef(false), press: Press = (fn) => () => { if (!dragged.current) fn(); }; // a swipe is never also a tap
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_e, g) => g.dx > 10 && g.dx > Math.abs(g.dy) * 1.5,
    onPanResponderTerminationRequest: () => false, // the page doesn't scroll away with it
    onPanResponderGrant: () => { dragged.current = true; },
    onPanResponderMove: (_e, g) => {
      if (now.current.done) return; // finished tasks stay put
      const d = Math.max(0, g.dx), on = d >= PULL;
      x.setValue(on ? PULL + (d - PULL) * 0.25 : d);
      if (on !== now.current.armed) { now.current.armed = on; setArmed(on); if (on) tap('tick'); }
    },
    onPanResponderRelease: () => {
      setTimeout(() => { dragged.current = false; }, 60);
      const go = now.current.armed; now.current.armed = false; setArmed(false);
      Animated.spring(x, { toValue: 0, bounciness: 0, speed: 20, useNativeDriver: false }).start();
      if (go) now.current.onFocus();
    },
    onPanResponderTerminate: () => { dragged.current = false; now.current.armed = false; setArmed(false); Animated.spring(x, { toValue: 0, bounciness: 0, useNativeDriver: false }).start(); },
  })).current;
  return (
    <View {...(wide ? hoverProps : pan.panHandlers)} style={style?.(hover)}>
      <Animated.View style={[j.behind, { opacity: x.interpolate({ inputRange: [48, PULL], outputRange: [0, 1], extrapolate: 'clamp' }) }]} pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
        <Text style={[j.focusT, armed && { color: C.green }]}>Focus</Text>
      </Animated.View>
      <Animated.View style={{ transform: [{ translateX: x }] }}>{children(press, hover)}</Animated.View>
    </View>
  );
}

// One task: its circle, its words (tap to edit), and a small word on the right
export function FocusRow({ t, done, next, note, pts, onToggle, onEdit, onFocus, hint, small }: { small?: boolean; t: string; done: boolean; next: boolean; note?: string; pts?: number; hint?: string; onToggle: () => void; onEdit: () => void; onFocus: () => void }) {
  const wide = useWide();
  return (
    <SwipeFocus done={done} onFocus={onFocus} style={(hover) => wide && [j.wRow, hover && { backgroundColor: C.sheet }]}>{(press, hover) => (
      <View style={[j.row, small && { minHeight: 48, gap: 5 }]}>
        <Pressable style={[j.check, small && { marginLeft: -9 }]} onPress={press(onToggle)} accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={(done ? 'Mark not done: ' : 'Mark done: ') + t}>
          <View style={[j.ring, small && j.ringSmall, next && j.ringNext, done && j.ringDone]}>{done ? <Check size={small ? 13 : 15} /> : null}</View>
        </Pressable>
        <Pressable style={j.taskBtn} onPress={press(onEdit)} accessibilityRole="button" accessibilityLabel={`Edit: ${t}`} accessibilityHint={hint}
          accessibilityActions={done ? [] : [{ name: 'focus', label: 'Focus' }]} onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'focus') onFocus(); }}>
          <Text style={[j.task, done && { color: C.mut }]}>{t}</Text>
        </Pressable>
        {note ? <Text style={j.note}>{note}</Text> : null}
        {wide && !done ? <HoverBtn shown={hover} label="Focus" name={`Focus on ${t}`} onPress={onFocus} color={C.green} /> : null}
        {pts && !done ? <Text style={j.pts}>{`+${pts}`}</Text> : null}
      </View>
    )}</SwipeFocus>
  );
}
const NTH = ['First', 'Second', 'Third']; // borrowed as one of today's three
function TaskRow({ t, text, pts, next, note, onToggle, onFocus }: { t: PTask; text: string; pts: number; next: boolean; note?: string; onToggle: () => void; onFocus: () => void }) {
  return <FocusRow t={text} pts={pts} done={!!t.doneOn} next={next} note={note} hint={[note && `${note} of today’s three`, pts && `Adds ${pts} outreach`].filter(Boolean).join('. ') || undefined} onToggle={onToggle} onEdit={() => setNav({ task: { id: t.id } })} onFocus={onFocus} />;
}

// Shows while the mouse is over its row, or when reached with the Tab key
export function HoverBtn({ shown, label, name, onPress, color }: { shown: boolean; label: string; name: string; onPress: () => void; color: string }) {
  const [foc, setFoc] = useState(false);
  return (
    <Pressable onPress={onPress} onFocus={() => setFoc(true)} onBlur={() => setFoc(false)} accessibilityRole="button" accessibilityLabel={name} style={[j.hoverBtn, { opacity: shown || foc ? 1 : 0 }]}>
      <Text style={[j.focusT, { color }]}>{label}</Text>
    </Pressable>
  );
}

// Tap the name to get here
function Picker() {
  const { s } = useGrow(), wide = useWide();
  return (
    <View>
      <View style={[j.top, { marginTop: 0 }]}>
        <Text style={j.title}>Projects</Text>
        <Pressable style={j.icon} onPress={() => setNav({ project: { id: null } })} accessibilityLabel="New project"><Ico d={ICON.plus} size={24} /></Pressable>
      </View>
      <View style={{ marginTop: 30 }}>
        {wide ? s.projects.items.map((p) => <WideProject key={p.id} p={p} />) : s.projects.items.map((p) => {
          const { done, total } = progress(p);
          return (
            <Pressable key={p.id} style={({ pressed }) => [j.pRow, pressed && { opacity: 0.6 }]} onPress={() => openProject(p.id)} onLongPress={() => setNav({ project: { id: p.id } })}
              accessibilityRole="button" accessibilityLabel={`${p.name}, ${total ? `${done} of ${total}` : 'nothing today'}`} accessibilityHint="Hold to edit">
              <View style={{ flex: 1, minWidth: 0 }}><FillName text={p.name} share={total ? done / total : 0} size={34} /></View>
              <Text style={j.sub}>{total ? `${done} of ${total}` : 'Nothing today'}</Text>
            </Pressable>
          );
        })}
      </View>
      {wide ? null : <Text style={j.hint}>{s.settings.goals ? 'Hold a project to rename it, set a weekly goal or delete it' : 'Hold a project to rename or delete it'}</Text>}
    </View>
  );
}

function WideProject({ p }: { p: Project }) {
  const { done, total } = progress(p), [hover, hoverProps] = useHover();
  return (
    <View {...hoverProps} style={[j.wProject, hover && { backgroundColor: C.sheet }]}>
      <Pressable style={j.wOpen} onPress={() => openProject(p.id)} accessibilityRole="button" accessibilityLabel={`${p.name}, ${total ? `${done} of ${total}` : 'nothing today'}`}>
        <View style={{ flex: 1, minWidth: 0 }}><FillName text={p.name} share={total ? done / total : 0} size={76} /></View>
      </Pressable>
      <HoverBtn shown={hover} label="Edit" name={`Edit project ${p.name}`} onPress={() => setNav({ project: { id: p.id } })} color={C.ink} />
      <Text style={[j.sub, { fontSize: 16 }]}>{total ? `${done} of ${total}` : 'Nothing today'}</Text>
    </View>
  );
}

function FirstProject({ height }: { height: number }) {
  const [name, setName] = useState('');
  const [err, setErr] = useState(''), wide = useWide();
  const save = () => setErr(saveProject(null, name) || '');
  return (
    <View style={[{ paddingTop: Math.max(40, height * 0.22) }, wide && { width: 520, alignSelf: 'center' }]}>
      <Text style={[j.sub, { fontSize: 15 }]}>What are you working on?</Text>
      <TextInput value={name} onChangeText={(v) => { setName(oneLine(v)); setErr(''); }} {...WRAP} submitBehavior="submit" onSubmitEditing={once(save)} maxLength={40}
        placeholder="Name it" placeholderTextColor={C.unfilled} style={j.first} accessibilityLabel="Project name" />
      <Text style={j.explain}>The name turns green, letter by letter, as you finish today’s tasks.</Text>
      {err ? <Text style={j.err}>{err}</Text> : null}
      <Pressable style={j.main} onPress={once(save)} accessibilityRole="button"><Text style={j.mainT}>Create project</Text></Pressable>
    </View>
  );
}

const j = StyleSheet.create({
  fill: { fontFamily: F.display, color: C.ink, includeFontPadding: false },
  measure: { position: 'absolute', width: 4000, height: 1, overflow: 'hidden', opacity: 0 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 44, marginTop: -8, marginRight: -10 },
  title: { fontFamily: F.display, fontSize: 34, lineHeight: 40, letterSpacing: -1.2, color: C.ink },
  sub: { fontFamily: F.body, fontSize: 14, color: C.mut },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  nameBox: { justifyContent: 'flex-end', marginBottom: 24 },
  nameGoal: { marginTop: 8, marginBottom: 18 },
  nameRow: { alignSelf: 'flex-start', maxWidth: '100%' },
  tabs: { flexDirection: 'row', gap: 22, marginBottom: 8 },
  tab: { height: 44, justifyContent: 'center' },
  tabT: { fontFamily: F.body, fontSize: 16, color: C.mut },
  tabOn: { fontFamily: F.semi, color: C.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 60 },
  check: { width: 44, height: 44, marginLeft: -6, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, borderColor: C.faint, alignItems: 'center', justifyContent: 'center' },
  ringSmall: { width: 26, height: 26, borderRadius: 13 },
  ringNext: { borderWidth: 2, borderColor: C.amber },
  ringDone: { borderColor: C.green, backgroundColor: C.green },
  taskBtn: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center', paddingVertical: 6 },
  task: { fontFamily: F.body, fontSize: 17.5, lineHeight: 23, color: C.ink },
  note: { fontFamily: F.body, fontSize: 14, color: C.pastTick },
  pts: { fontFamily: F.bold, fontSize: 15, color: C.gold, marginLeft: 6 },
  behind: { ...StyleSheet.absoluteFill, justifyContent: 'center' },
  focusT: { fontFamily: F.semi, fontSize: 16, color: C.mut },
  wRow: { borderRadius: 16, marginHorizontal: -14, paddingHorizontal: 14 },
  hoverBtn: { height: 44, paddingHorizontal: 12, justifyContent: 'center' },
  wProject: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 116, borderRadius: 24, marginHorizontal: -24, paddingHorizontal: 24, paddingVertical: 10 },
  wOpen: { flex: 1, minWidth: 0, minHeight: 96, flexDirection: 'row', alignItems: 'center' },
  empty: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60 },
  pRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, minHeight: 74, paddingVertical: 10 },
  hint: { marginTop: 26, fontFamily: F.body, fontSize: 13, color: C.mut },
  first: { fontFamily: F.display, fontSize: 56, lineHeight: 64, letterSpacing: -2.2, color: C.ink, padding: 0, margin: 0, marginTop: 10 },
  explain: { marginTop: 12, marginBottom: 30, fontFamily: F.body, fontSize: 15, lineHeight: 22, color: C.mut },
  err: { fontFamily: F.body, fontSize: 14, color: C.danger, marginTop: -16, marginBottom: 14 },
  main: { height: 54, borderRadius: 16, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  mainT: { fontFamily: F.bold, fontSize: 16, color: C.on },
});
