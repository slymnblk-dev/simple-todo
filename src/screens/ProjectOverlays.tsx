import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { focusOf } from '../blockLogic';
import { current, focusShare, MINUTES, minutesLeft, nextOpen, shownList, TASK_MAX, type PList, type PTask } from '../projectLogic';
import { BACKLOG, backlogFull, findTask, freeSlot, NONE, slotOf } from '../moves';
import { GOALS, goalOn, parseTask } from '../goalLogic';
import { GoalHint } from './Goal';
import { useGrow } from '../store';
import { setNav, useNav } from '../nav';
import { addTask, deleteProject, finishFocusTask, nextFocus, pauseFocus, saveProject, stopFocus } from '../projects';
import { removeTask, saveMove } from '../tasks';
import { Bar, Confirm, Ico, once, oneLine, Pick, Sheet, st, Switch, useKept, WRAP } from '../ui';
import { FillName } from './Projects';
import { C, F, ICON } from '../theme';
import { EDGE, useKeys, useWide, WEB } from '../wide';

/* ───────── Add a task, or edit one and choose where it lives ───────── */
const NTH = ['first', 'second', 'third'];
export function TaskSheet() {
  const { task: now, plist } = useNav(), task = useKept(now);
  const { s, today } = useGrow();
  const week = s.settings.week, isNew = !task?.id && task?.slot === undefined;
  const was = findTask(s, task?.id), slot = task?.slot ?? slotOf(s, today, task?.id); // where it is now
  const [t, setT] = useState('');
  const [home, setHome] = useState(NONE);
  const [list, setList] = useState<PList>('today');
  const [min, setMin] = useState(25);
  const [on, setOn] = useState(false);
  const [err, setErr] = useState('');
  const ref = useRef<TextInputInstance>(null);
  useEffect(() => {
    if (!now) return;
    const x = was?.p ? (was.x as PTask) : null;
    setT(was?.x.t || (now.slot === undefined ? '' : s.days[today]?.items[now.slot]?.t) || ''); setHome(was?.home || NONE); setOn(slot >= 0); setErr('');
    setList(x ? shownList(x, week) : isNew ? (plist === 'week' && !week ? 'today' : plist) : 'later'); setMin(x?.min || 25);
    if (!isNew) return;
    const h = setTimeout(() => ref.current?.focus(), 400); // a new task: start typing right away
    return () => clearTimeout(h);
  }, [now]);
  const close = () => setNav({ task: null });
  const inProject = isNew || (home !== NONE && home !== BACKLOG), spot = slot >= 0 ? slot : freeSlot(s, today);
  function save() {
    // a "This week" task shown under Later keeps its place unless you move it
    const old = was?.p ? (was.x as PTask) : null, l = old && list === shownList(old, week) ? old.list : list;
    const e = isNew ? addTask({ t, list, min }) : saveMove(task?.id || null, slot, { t, home, list: l, min, on });
    if (e) { setErr(e); ref.current?.focus(); } else close();
  }
  // One of today's three is also on its project's Today list; moving it to a later list takes it off
  const pickHome = (v: string) => { setHome(v); if (v === NONE) setOn(true); else if (v !== BACKLOG && !inProject) setList(on ? 'today' : 'later'); };
  const pickList = (v: PList) => { setList(v); if (v !== 'today') setOn(false); };
  const flip = () => { if (!on) setList('today'); setOn(!on); };
  const lists: [PList, string][] = [['today', 'Today'], ...(week ? [['week', 'This week'] as [PList, string]] : []), ['later', 'Later']];
  const homes: [string, string][] = [
    ...(task?.slot !== undefined ? [[NONE, 'Just today'] as [string, string]] : []),
    ...(s.settings.backlog || was?.home === BACKLOG ? [[BACKLOG, 'Backlog'] as [string, string]] : []),
    ...s.projects.items.filter((p) => s.settings.projects || p.id === was?.home).map((p) => [p.id, p.name] as [string, string]),
  ];
  const stuck = home === NONE || spot < 0;
  const counts = goalOn(s, isNew ? current(s.projects) : s.projects.items.find((p) => p.id === home)); // its project has a weekly goal
  return (
    <Sheet open={!!now} onClose={close} onDelete={isNew ? undefined : () => { const x = task!; close(); removeTask(x.id, x.slot); }}
      footer={<Pressable style={st.main} onPress={once(save)} accessibilityRole="button"><Text style={st.mainT}>{isNew ? 'Add task' : 'Save'}</Text></Pressable>}>
      <View>
        <TextInput ref={ref} value={t} onChangeText={(v) => { setT(oneLine(v)); setErr(''); }} {...WRAP} submitBehavior="submit" onSubmitEditing={once(save)} maxLength={TASK_MAX}
          placeholder="What needs doing?" placeholderTextColor={C.placeholder} style={st.bigIn} accessibilityLabel="Task" />
        {counts ? <GoalHint pts={parseTask(t).pts} /> : null}
        {err ? <Text style={st.err}>{err}</Text> : null}
      </View>
      <View style={st.group}>
        {!isNew && homes.length > 1 ? <View><Text style={st.label}>Belongs to</Text><Pick value={home} onChange={pickHome} options={homes} off={was?.home !== BACKLOG && backlogFull(s) ? { [BACKLOG]: 'Full' } : undefined} /></View> : null}
        {inProject ? (
          <>
            <View><Text style={st.label}>When</Text><Pick value={list} onChange={pickList} options={lists} /></View>
            <View><Text style={st.label}>Focus minutes</Text><Pick value={min} onChange={setMin} options={MINUTES.map((m) => [m, String(m)] as [number, string])} /></View>
          </>
        ) : null}
        {isNew ? null : (
          <View style={o.three}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[o.threeT, stuck && { color: C.mut }]}>One of today’s three</Text>
              <Text style={st.label}>{home === NONE ? 'Pick where it belongs to take it off' : spot < 0 ? 'Today is full' : on ? `It’s your ${NTH[spot]}` : `Your ${NTH[spot]} spot is free`}</Text>
            </View>
            <View style={stuck && { opacity: 0.45 }}><Switch on={on} off={stuck} onPress={flip} label="One of today’s three" /></View>
          </View>
        )}
      </View>
    </Sheet>
  );
}

/* ───────── New / rename a project ───────── */
export function ProjectSheet() {
  const { project: now } = useNav(), project = useKept(now);
  const { s } = useGrow();
  const editing = project?.id ? s.projects.items.find((p) => p.id === project.id) : undefined;
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [ask, setAsk] = useState(false);
  const [on, setOn] = useState(false), [goal, setGoal] = useState(100), all = s.settings.goals;
  const ref = useRef<TextInputInstance>(null);
  useEffect(() => {
    if (!now) return;
    setName(editing?.name || ''); setErr(''); setAsk(false); setOn(!!editing?.goal?.on); setGoal(editing?.goal?.n || 100);
    if (now.id) return;
    const h = setTimeout(() => ref.current?.focus(), 400);
    return () => clearTimeout(h);
  }, [now]);
  const close = () => setNav({ project: null });
  const save = () => { const e = saveProject(project?.id || null, name, project?.id ? { on, n: goal } : undefined); if (e) setErr(e); else close(); };
  const n = editing?.tasks.length || 0;
  return (
    <Sheet open={!!now} asking={ask} onClose={ask ? () => setAsk(false) : close} overlay={
      <Confirm open={ask} title="Delete this project?" body={n ? `Its ${n === 1 ? 'task goes' : `${n} tasks go`} with it.` : 'It has no tasks.'} ok="Delete" onCancel={() => setAsk(false)}
        onOk={() => { const id = project?.id; setAsk(false); close(); if (id) deleteProject(id); }} />
    } onDelete={project?.id ? () => setAsk(true) : undefined} footer={<Pressable style={st.main} onPress={once(save)} accessibilityRole="button"><Text style={st.mainT}>{project?.id ? 'Save' : 'Create project'}</Text></Pressable>}>
      <View>
        <TextInput ref={ref} value={name} onChangeText={(v) => { setName(oneLine(v)); setErr(''); }} {...WRAP} submitBehavior="submit" onSubmitEditing={once(save)} maxLength={40}
          placeholder="Name your project" placeholderTextColor={C.placeholder} style={st.bigIn} accessibilityLabel="Project name" />
        {err ? <Text style={st.err}>{err}</Text> : null}
      </View>
      {project?.id ? (
        <View style={st.group}>
          <View style={[o.three, { marginTop: 0 }]}>
            <View style={{ flex: 1, gap: 2 }}><Text style={[o.threeT, !all && { color: C.mut }]}>Weekly goal</Text><Text style={st.label}>{all ? 'Dots for your outreach, above the name' : 'Switched off in Settings'}</Text></View>
            <View style={!all && { opacity: 0.45 }}><Switch on={on && all} off={!all} onPress={() => setOn(!on)} label="Weekly goal" /></View>
          </View>
          {on && all ? <View><Text style={st.label}>{`Outreach per week · ${goal / 5} a day, Monday to Friday`}</Text><Pick value={goal} onChange={setGoal} options={GOALS.map((n) => [n, String(n)] as [number, string])} /></View> : null}
        </View>
      ) : null}
    </Sheet>
  );
}

/* ───────── Focus: one task, a real timer, a thin line that fills as time passes ───────── */
export function FocusScreen() {
  const { s } = useGrow();
  const x = focusOf(s); if (!x) return null;
  return (
    <Modal visible statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={stopFocus}>
      <View style={{ flex: 1, backgroundColor: C.bg }}><FocusBody key={x.id} /></View>
    </Modal>
  );
}
// As big as fits, so the line and the minutes always stay on the screen under a long name
export function focusSize(text: string, big: number, w: number, h: number) {
  const longest = Math.max(...text.split(/\s/).map((x) => x.length));
  for (let z = big; z > 24; z -= 2) {
    const perLine = Math.floor(w / (z * 0.53)), lines = text.split('\n').reduce((n, x) => n + Math.max(1, Math.ceil((x.length * (x.includes(' ') ? 1.15 : 1)) / perLine)), 0);
    if (longest <= perLine && lines * z * 1.08 <= h && (lines <= 3 || z <= big * 0.76)) return z;
  }
  return 24;
}
function FocusBody() {
  const ins = useSafeAreaInsets(), wide = useWide(), { width, height } = useWindowDimensions();
  const { s } = useGrow();
  const x = focusOf(s)!, { f, p } = x;
  const [now, setNow] = useState(Date.now());
  const done = x.done;
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 1000);
    const sub = AppState.addEventListener('change', () => setNow(Date.now()));
    return () => { clearInterval(iv); sub.remove(); };
  }, []);
  // done: every letter fills, a short pause, then the next one (also after a restart in between)
  useEffect(() => { if (!done) return; const h = setTimeout(nextFocus, 1600); return () => clearTimeout(h); }, [done]);
  const at = Math.max(now, f.start || 0), left = minutesLeft(f, x.min, at), share = focusShare(f, x.min, at), paused = f.start === null;
  const size = focusSize(x.t, wide ? 220 : 58, width - (wide ? 2 * EDGE + 128 : 48), height - ins.top - ins.bottom - 310);
  // three seconds in, everything but the name, the line and the minutes fades; a tap brings it back
  const running = !paused && share < 1 && !done;
  const [shown, setShown] = useState(true), [touch, setTouch] = useState(0), [reader, setReader] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;
  useEffect(() => { if (!WEB) AccessibilityInfo.isScreenReaderEnabled().then(setReader).catch(() => {}); }, []); // with TalkBack the buttons stay
  useEffect(() => {
    if (!running || reader) { setShown(true); return; }
    if (!shown) return;
    const h = setTimeout(() => setShown(false), 3000);
    return () => clearTimeout(h);
  }, [running, reader, shown, touch]);
  useEffect(() => { Animated.timing(fade, { toValue: shown ? 1 : 0, duration: shown ? 180 : 700, useNativeDriver: true }).start(); }, [shown]);
  // web: the keyboard starts on the screen itself, not on ×, so Space pauses instead of leaving
  const root = useRef<any>(null);
  useEffect(() => { if (!WEB) return; const go = () => root.current?.focus({ preventScroll: true }); go(); const h = setTimeout(go, 80); return () => clearTimeout(h); }, []);
  const wake = () => { setShown(true); setTouch((n) => n + 1); };
  useKeys((k) => {
    if (k === 'Escape') { stopFocus(); return true; }
    if (done) return;
    if (k === ' ' && share < 1) { pauseFocus(); return true; }
    if (k === 'Enter') { finishFocusTask(); return true; }
    wake();
  });
  const pct = Math.floor(share * (wide ? 1200 : 400)) / (wide ? 12 : 4); // about a pixel at a time
  const time = done ? 'Done' : share >= 1 ? 'Time’s up. Finish when you’re ready.' : `${left} min left${paused ? ' · paused' : ''}`;
  const pause = share < 1 ? <Pressable style={[o.quiet, wide && o.quietWide]} onPress={pauseFocus} accessibilityRole="button"><Text style={o.quietT}>{paused ? 'Resume' : 'Pause'}</Text></Pressable> : null;
  const skip = p && nextOpen(p, x.id, s.settings.week) ? <Pressable style={[o.quiet, wide && o.quietWide]} onPress={nextFocus} accessibilityRole="button"><Text style={o.quietT}>Skip</Text></Pressable> : null;
  const finish = <Pressable style={[o.big, wide && { width: 180, height: 50, marginLeft: 6 }]} onPress={finishFocusTask} accessibilityRole="button"><Text style={st.mainT}>Done</Text></Pressable>;
  return (
    <View ref={root} {...(WEB ? { tabIndex: -1 as const } : null)} style={[o.focus, WEB && ({ outlineStyle: 'none' } as object), { paddingTop: 22 + ins.top, paddingBottom: 26 + ins.bottom }, wide && o.focusWide]} onStartShouldSetResponderCapture={() => { if (shown) setTouch((n) => n + 1); return false; }}>
      <Animated.View style={[o.fTop, { opacity: fade }]}>
        <Text style={[st.label, { fontSize: 15, flex: 1 }]} numberOfLines={1}>{x.label}</Text>
        <Pressable style={o.x} onPress={stopFocus} accessibilityLabel="Leave Focus"><Ico d={ICON.close} size={20} color={C.mut} w={2} /></Pressable>
      </Animated.View>
      <ScrollView contentContainerStyle={o.fMid} showsVerticalScrollIndicator={false}>
        <FillName text={x.t} share={null} size={size} />
        <View style={{ marginTop: wide ? 44 : 30, marginBottom: 16 }}>
          {done ? <Bar pct={100} from={pct} h={3} /> : <View style={o.track}><View style={[o.line, { width: `${pct}%` }]} /></View>}
        </View>
        {wide ? null : <Text style={o.left}>{time}</Text>}
      </ScrollView>
      {wide ? (
        <View style={o.wFoot}>
          <Text style={o.wLeft}>{time}</Text>
          <Animated.View style={[o.wKeys, { opacity: done ? 0 : fade }]} pointerEvents={done ? 'none' : 'auto'}>
            <Text style={[st.label, { fontSize: 15, marginRight: 12 }]}>{share < 1 ? `Space to ${paused ? 'resume' : 'pause'} · Enter when done` : 'Enter when done'}</Text>
            {skip}{pause}{finish}
          </Animated.View>
        </View>
      ) : (
        <Animated.View style={{ opacity: fade }}>
          <View style={{ gap: 6, opacity: done ? 0 : 1 }} pointerEvents={done ? 'none' : 'auto'}>
            {finish}
            <View style={{ flexDirection: 'row' }}>{pause}{skip}</View>
          </View>
        </Animated.View>
      )}
      {/* while faded, the first tap only brings the buttons back */}
      {shown ? null : <Pressable style={StyleSheet.absoluteFill} onPress={wake} accessibilityLabel="Show the buttons" />}
    </View>
  );
}

const o = StyleSheet.create({
  three: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 48, marginTop: 8 },
  threeT: { fontFamily: F.medium, fontSize: 17, color: C.ink },
  big: { height: 54, borderRadius: 16, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  focus: { flex: 1, backgroundColor: C.bg, paddingHorizontal: 24 },
  focusWide: { margin: EDGE, borderRadius: 22, backgroundColor: C.panel, paddingTop: 30, paddingBottom: 44, paddingHorizontal: 64 },
  wFoot: { flexDirection: 'row', alignItems: 'center', gap: 24, minHeight: 50 },
  wLeft: { flex: 1, fontFamily: F.semi, fontSize: 26, lineHeight: 34, color: C.ink },
  wKeys: { flexDirection: 'row', alignItems: 'center' },
  fTop: { flexDirection: 'row', alignItems: 'center', height: 44, marginRight: -10 },
  x: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  fMid: { flexGrow: 1, justifyContent: 'center', paddingVertical: 20 },
  track: { height: 3, borderRadius: 9, backgroundColor: C.line, overflow: 'hidden' },
  line: { height: 3, borderRadius: 9, backgroundColor: C.green },
  left: { fontFamily: F.body, fontSize: 17, lineHeight: 24, color: C.mut },
  quiet: { flex: 1, height: 48, alignItems: 'center', justifyContent: 'center' },
  quietWide: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', paddingHorizontal: 16 },
  quietT: { fontFamily: F.semi, fontSize: 15, color: C.mut },
});
