import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { current, focusShare, focusTask, MINUTES, minutesLeft, nextOpen, shownList, type PList } from '../projectLogic';
import { useGrow } from '../store';
import { setNav, useNav } from '../nav';
import { deleteProject, deleteTask, finishFocusTask, nextFocus, pauseFocus, saveProject, saveTask, stopFocus } from '../projects';
import { Bar, Confirm, Ico, once, oneLine, Pick, Sheet, st, useKept, WRAP } from '../ui';
import { FillName } from './Projects';
import { C, F, ICON } from '../theme';
import { useKeys, useWide, WEB } from '../wide';

/* ───────── Add / edit a task ───────── */
export function TaskSheet() {
  const { task: now, plist } = useNav(), task = useKept(now);
  const { s } = useGrow();
  const week = s.settings.week, editing = task?.id ? current(s.projects)?.tasks.find((t) => t.id === task.id) : undefined;
  const [t, setT] = useState('');
  const [list, setList] = useState<PList>('today');
  const [min, setMin] = useState(25);
  const [err, setErr] = useState('');
  const ref = useRef<TextInputInstance>(null);
  useEffect(() => {
    if (!now) return;
    setT(editing?.t || ''); setList(editing ? shownList(editing, week) : plist === 'week' && !week ? 'today' : plist); setMin(editing?.min || 25); setErr('');
    if (editing) return;
    const h = setTimeout(() => ref.current?.focus(), 400); // a new task: start typing right away
    return () => clearTimeout(h);
  }, [now]);
  const close = () => setNav({ task: null });
  const isEdit = !!task?.id;
  function save() {
    // a "This week" task shown under Later keeps its place unless you move it
    const e = saveTask(task?.id || null, { t, list: editing && list === shownList(editing, week) ? editing.list : list, min });
    if (e) { setErr(e); ref.current?.focus(); } else close();
  }
  const lists: [PList, string][] = [['today', 'Today'], ...(week ? [['week', 'This week'] as [PList, string]] : []), ['later', 'Later']];
  return (
    <Sheet open={!!now} onClose={close} footer={
      <>
        {isEdit ? <Pressable style={st.quietDel} onPress={() => { const id = task!.id!; close(); deleteTask(id); }}><Text style={st.quietDelT}>Delete</Text></Pressable> : null}
        <Pressable style={st.main} onPress={once(save)}><Text style={st.mainT}>{isEdit ? 'Save' : 'Add task'}</Text></Pressable>
      </>
    }>
      <View>
        <TextInput ref={ref} value={t} onChangeText={(v) => { setT(oneLine(v)); setErr(''); }} {...WRAP} submitBehavior="submit" onSubmitEditing={once(save)} maxLength={80}
          placeholder="What needs doing?" placeholderTextColor={C.placeholder} style={st.bigIn} accessibilityLabel="Task" />
        {err ? <Text style={st.err}>{err}</Text> : null}
      </View>
      <View style={st.group}>
        <View><Text style={st.label}>When</Text><Pick value={list} onChange={setList} options={lists} /></View>
        <View><Text style={st.label}>Focus minutes</Text><Pick value={min} onChange={setMin} options={MINUTES.map((m) => [m, String(m)] as [number, string])} /></View>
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
  const ref = useRef<TextInputInstance>(null);
  useEffect(() => {
    if (!now) return;
    setName(editing?.name || ''); setErr(''); setAsk(false);
    const h = setTimeout(() => ref.current?.focus(), 400);
    return () => clearTimeout(h);
  }, [now]);
  const close = () => setNav({ project: null });
  const save = () => { const e = saveProject(project?.id || null, name); if (e) setErr(e); else close(); };
  const n = editing?.tasks.length || 0;
  return (
    <Sheet open={!!now} asking={ask} onClose={ask ? () => setAsk(false) : close} overlay={
      <Confirm open={ask} title="Delete this project?" body={n ? `Its ${n === 1 ? 'task goes' : `${n} tasks go`} with it.` : 'It has no tasks.'} ok="Delete" onCancel={() => setAsk(false)}
        onOk={() => { const id = project?.id; setAsk(false); close(); if (id) deleteProject(id); }} />
    } footer={
      <>
        {project?.id ? <Pressable style={st.quietDel} onPress={() => setAsk(true)}><Text style={st.quietDelT}>Delete</Text></Pressable> : null}
        <Pressable style={st.main} onPress={once(save)}><Text style={st.mainT}>{project?.id ? 'Save' : 'Create project'}</Text></Pressable>
      </>
    }>
      <View>
        <TextInput ref={ref} value={name} onChangeText={(v) => { setName(oneLine(v)); setErr(''); }} {...WRAP} submitBehavior="submit" onSubmitEditing={once(save)} maxLength={40}
          placeholder="Name your project" placeholderTextColor={C.placeholder} style={st.bigIn} accessibilityLabel="Project name" />
        {err ? <Text style={st.err}>{err}</Text> : null}
      </View>
    </Sheet>
  );
}

/* ───────── Focus: one task, a real timer, a thin line that fills as time passes ───────── */
export function FocusScreen() {
  const { s } = useGrow();
  const x = s.settings.projects ? focusTask(s.projects) : null;
  if (!x || !s.projects.focus) return null;
  return (
    <Modal visible statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={stopFocus}>
      <FocusBody key={x.t.id} />
    </Modal>
  );
}
// As big as fits, so the line and the minutes always stay on the screen under a long name
function focusSize(text: string, big: number, w: number, h: number) {
  const longest = Math.max(...text.split(' ').map((x) => x.length));
  for (let z = big; z > 24; z -= 2) {
    const perLine = Math.floor(w / (z * 0.53)), lines = Math.ceil((text.length * 1.15) / perLine);
    if (longest <= perLine && lines * z * 1.08 <= h && (lines <= 3 || z <= big * 0.76)) return z;
  }
  return 24;
}
function FocusBody() {
  const ins = useSafeAreaInsets(), wide = useWide(), { width, height } = useWindowDimensions();
  const { s } = useGrow();
  const f = s.projects.focus!, { p, t } = focusTask(s.projects)!;
  const [now, setNow] = useState(Date.now());
  const done = !!t.doneOn;
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 1000);
    const sub = AppState.addEventListener('change', () => setNow(Date.now()));
    return () => { clearInterval(iv); sub.remove(); };
  }, []);
  // done: every letter fills, a short pause, then the next one (also after a restart in between)
  useEffect(() => { if (!done) return; const h = setTimeout(nextFocus, 1600); return () => clearTimeout(h); }, [done]);
  const at = Math.max(now, f.start || 0), left = minutesLeft(f, t.min, at), share = focusShare(f, t.min, at), paused = f.start === null;
  const size = focusSize(t.t, wide ? 128 : 58, width - (wide ? 144 : 48), height - ins.top - ins.bottom - 310);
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
  return (
    <View ref={root} {...(WEB ? { tabIndex: -1 as const } : null)} style={[o.focus, WEB && ({ outlineStyle: 'none' } as object), { paddingTop: 22 + ins.top, paddingBottom: 26 + ins.bottom }, wide && o.focusWide]} onStartShouldSetResponderCapture={() => { if (shown) setTouch((n) => n + 1); return false; }}>
      <Animated.View style={[o.fTop, { opacity: fade }]}>
        <Text style={[st.label, { fontSize: 15, flex: 1 }]} numberOfLines={1}>{p.name}</Text>
        <Pressable style={o.x} onPress={stopFocus} accessibilityLabel="Leave Focus"><Ico d={ICON.close} size={20} color={C.mut} w={2} /></Pressable>
      </Animated.View>
      <ScrollView contentContainerStyle={o.fMid} showsVerticalScrollIndicator={false}>
        <FillName text={t.t} share={null} size={size} />
        <View style={{ marginTop: wide ? 44 : 30, marginBottom: 16 }}>
          {done ? <Bar pct={100} from={pct} h={3} /> : <View style={o.track}><View style={[o.line, { width: `${pct}%` }]} /></View>}
        </View>
        <Text style={[o.left, wide && { fontSize: 22, lineHeight: 30 }]}>{done ? 'Done' : share >= 1 ? 'Time’s up. Finish when you’re ready.' : `${left} min left${paused ? ' · paused' : ''}`}</Text>
      </ScrollView>
      <Animated.View style={{ opacity: fade }}>
        <View style={[{ gap: 6, opacity: done ? 0 : 1 }, wide && { flexDirection: 'row', alignItems: 'center', gap: 12 }]} pointerEvents={done ? 'none' : 'auto'}>
          <Pressable style={[o.big, wide && { width: 220 }]} onPress={finishFocusTask} accessibilityRole="button"><Text style={st.mainT}>Done</Text></Pressable>
          <View style={[{ flexDirection: 'row' }, wide && { width: 220 }]}>
            {share < 1 ? <Pressable style={o.quiet} onPress={pauseFocus} accessibilityRole="button"><Text style={o.quietT}>{paused ? 'Resume' : 'Pause'}</Text></Pressable> : null}
            {nextOpen(p, t.id, s.settings.week) ? <Pressable style={o.quiet} onPress={nextFocus} accessibilityRole="button"><Text style={o.quietT}>Skip</Text></Pressable> : null}
          </View>
          {wide ? <Text style={[st.label, { fontSize: 15, marginLeft: 'auto' }]}>{share < 1 ? `Space to ${paused ? 'resume' : 'pause'} · Enter when done` : 'Enter when done'}</Text> : null}
        </View>
      </Animated.View>
      {/* while faded, the first tap only brings the buttons back */}
      {shown ? null : <Pressable style={StyleSheet.absoluteFill} onPress={wake} accessibilityLabel="Show the buttons" />}
    </View>
  );
}

const o = StyleSheet.create({
  big: { height: 54, borderRadius: 16, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  focus: { flex: 1, backgroundColor: C.bg, paddingHorizontal: 24 },
  focusWide: { paddingTop: 40, paddingBottom: 48, paddingHorizontal: 72 },
  fTop: { flexDirection: 'row', alignItems: 'center', height: 44, marginRight: -10 },
  x: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  fMid: { flexGrow: 1, justifyContent: 'center', paddingVertical: 20 },
  track: { height: 3, borderRadius: 9, backgroundColor: C.line, overflow: 'hidden' },
  line: { height: 3, borderRadius: 9, backgroundColor: C.green },
  left: { fontFamily: F.body, fontSize: 17, lineHeight: 24, color: C.mut },
  quiet: { flex: 1, height: 48, alignItems: 'center', justifyContent: 'center' },
  quietT: { fontFamily: F.semi, fontSize: 15, color: C.mut },
});
