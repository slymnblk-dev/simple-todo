import React, { useEffect, useRef, useState } from 'react';
import { AppState, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { current, focusShare, focusTask, MINUTES, minutesLeft, nextOpen, shownList, type PList } from '../projectLogic';
import { useGrow } from '../store';
import { setNav, useNav } from '../nav';
import { deleteProject, deleteTask, finishFocusTask, nextFocus, pauseFocus, saveProject, saveTask, stopFocus } from '../projects';
import { Confirm, Ico, once, oneLine, Seg, Sheet, SheetHead, WRAP } from '../ui';
import { FillName } from './Projects';
import { C, F, ICON } from '../theme';
import { useKeys, useWide } from '../wide';

/* ───────── Add / edit a task ───────── */
export function TaskSheet() {
  const { task, plist } = useNav();
  const { s } = useGrow();
  const week = s.settings.week, editing = task?.id ? current(s.projects)?.tasks.find((t) => t.id === task.id) : undefined;
  const [t, setT] = useState('');
  const [list, setList] = useState<PList>('today');
  const [min, setMin] = useState(25);
  const [err, setErr] = useState('');
  const ref = useRef<TextInputInstance>(null);
  useEffect(() => {
    if (!task) return;
    setT(editing?.t || ''); setList(editing ? shownList(editing, week) : plist === 'week' && !week ? 'today' : plist); setMin(editing?.min || 25); setErr('');
    if (editing) return;
    const h = setTimeout(() => ref.current?.focus(), 400); // a new task: start typing right away
    return () => clearTimeout(h);
  }, [task]);
  const close = () => setNav({ task: null });
  const isEdit = !!task?.id;
  function save() {
    // a "This week" task shown under Later keeps its place unless you move it
    const e = saveTask(task?.id || null, { t, list: editing && list === shownList(editing, week) ? editing.list : list, min });
    if (e) { setErr(e); ref.current?.focus(); } else close();
  }
  const lists: [PList, string][] = [['today', 'Today'], ...(week ? [['week', 'This week'] as [PList, string]] : []), ['later', 'Later']];
  return (
    <Sheet open={!!task} onClose={close} footer={
      <>
        {isEdit ? <Pressable style={o.delete} onPress={() => { const id = task!.id!; close(); deleteTask(id); }}><Text style={o.deleteT}>Delete</Text></Pressable> : null}
        <Pressable style={o.save} onPress={once(save)}><Text style={o.saveT}>{isEdit ? 'Save' : 'Add task'}</Text></Pressable>
      </>
    }>
      <SheetHead title={isEdit ? 'Edit task' : 'New task'} onClose={close} />
      <View style={o.field}>
        <Text style={o.label}>Task</Text>
        <TextInput ref={ref} value={t} onChangeText={(v) => { setT(oneLine(v)); setErr(''); }} {...WRAP} submitBehavior="submit" onSubmitEditing={once(save)} maxLength={80}
          placeholder="What needs doing?" placeholderTextColor={C.placeholder} style={o.input} accessibilityLabel="Task" />
        {err ? <Text style={o.err}>{err}</Text> : null}
      </View>
      <View style={o.field}><Text style={o.label}>When</Text><Seg wide value={list} onChange={setList} options={lists} style={{ backgroundColor: C.field }} /></View>
      <View style={o.field}><Text style={o.label}>Focus minutes</Text><Seg wide value={min} onChange={setMin} options={MINUTES.map((m) => [m, String(m)] as [number, string])} style={{ backgroundColor: C.field }} /></View>
    </Sheet>
  );
}

/* ───────── New / rename a project ───────── */
export function ProjectSheet() {
  const { project } = useNav();
  const { s } = useGrow();
  const editing = project?.id ? s.projects.items.find((p) => p.id === project.id) : undefined;
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [ask, setAsk] = useState(false);
  const ref = useRef<TextInputInstance>(null);
  useEffect(() => {
    if (!project) return;
    setName(editing?.name || ''); setErr(''); setAsk(false);
    const h = setTimeout(() => ref.current?.focus(), 400);
    return () => clearTimeout(h);
  }, [project]);
  const close = () => setNav({ project: null });
  const save = () => { const e = saveProject(project?.id || null, name); if (e) setErr(e); else close(); };
  const n = editing?.tasks.length || 0;
  return (
    <Sheet open={!!project} asking={ask} onClose={ask ? () => setAsk(false) : close} overlay={
      <Confirm open={ask} title="Delete this project?" body={n ? `Its ${n === 1 ? 'task goes' : `${n} tasks go`} with it.` : 'It has no tasks.'} ok="Delete" onCancel={() => setAsk(false)}
        onOk={() => { const id = project?.id; setAsk(false); close(); if (id) deleteProject(id); }} />
    } footer={
      <>
        {project?.id ? <Pressable style={o.delete} onPress={() => setAsk(true)}><Text style={o.deleteT}>Delete</Text></Pressable> : null}
        <Pressable style={o.save} onPress={once(save)}><Text style={o.saveT}>{project?.id ? 'Save' : 'Create project'}</Text></Pressable>
      </>
    }>
      <SheetHead title={project?.id ? 'Edit project' : 'New project'} onClose={close} />
      <View style={o.field}>
        <Text style={o.label}>Name</Text>
        <TextInput ref={ref} value={name} onChangeText={(v) => { setName(oneLine(v)); setErr(''); }} {...WRAP} submitBehavior="submit" onSubmitEditing={once(save)} maxLength={40}
          placeholder="Website" placeholderTextColor={C.placeholder} style={o.input} accessibilityLabel="Project name" />
        {err ? <Text style={o.err}>{err}</Text> : null}
      </View>
    </Sheet>
  );
}

/* ───────── Focus: one task, a real timer, letters that fill as time passes ───────── */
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
function FocusBody() {
  const ins = useSafeAreaInsets(), wide = useWide();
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
  const size = wide ? (t.t.length > 34 ? 96 : 128) : t.t.length > 34 ? 44 : 58;
  useKeys((k) => {
    if (k === 'Escape') { stopFocus(); return true; }
    if (done) return;
    if (k === ' ' && share < 1) { pauseFocus(); return true; }
    if (k === 'Enter') { finishFocusTask(); return true; }
  });
  return (
    <View style={[o.focus, { paddingTop: 22 + ins.top, paddingBottom: 26 + ins.bottom }, wide && o.focusWide]}>
      <View style={o.fTop}>
        <Text style={[o.label, { fontSize: 14, flex: 1 }]} numberOfLines={1}>{p.name}</Text>
        <Pressable style={o.x} onPress={stopFocus} accessibilityLabel="Leave Focus"><Ico d={ICON.close} size={20} color={C.mut} w={2} /></Pressable>
      </View>
      <ScrollView contentContainerStyle={o.fMid} showsVerticalScrollIndicator={false}>
        <FillName text={t.t} share={done ? 1 : Math.min(share, 0.999)} size={size} />
        <Text style={[o.left, wide && { fontSize: 26, lineHeight: 34 }]}>{done ? 'Done' : share >= 1 ? 'Time’s up. Finish when you’re ready.' : `${left} min left${paused ? ' · paused' : ''}`}</Text>
      </ScrollView>
      <View style={[{ gap: 6, opacity: done ? 0 : 1 }, wide && { flexDirection: 'row', alignItems: 'center', gap: 12 }]} pointerEvents={done ? 'none' : 'auto'}>
        <Pressable style={[o.big, wide && { width: 220 }]} onPress={finishFocusTask} accessibilityRole="button"><Text style={o.saveT}>Done</Text></Pressable>
        <View style={[{ flexDirection: 'row' }, wide && { width: 220 }]}>
          {share < 1 ? <Pressable style={o.quiet} onPress={pauseFocus} accessibilityRole="button"><Text style={o.quietT}>{paused ? 'Resume' : 'Pause'}</Text></Pressable> : null}
          {nextOpen(p, t.id, s.settings.week) ? <Pressable style={o.quiet} onPress={nextFocus} accessibilityRole="button"><Text style={o.quietT}>Skip</Text></Pressable> : null}
        </View>
        {wide ? <Text style={[o.label, { fontSize: 15, marginLeft: 'auto' }]}>{share < 1 ? `Space to ${paused ? 'resume' : 'pause'} · Enter when done` : 'Enter when done'}</Text> : null}
      </View>
    </View>
  );
}

const o = StyleSheet.create({
  field: { gap: 8 },
  label: { fontFamily: F.body, fontSize: 13, color: C.mut },
  input: { minHeight: 48, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: C.fieldLine, backgroundColor: C.field, fontFamily: F.body, fontSize: 16, color: C.ink },
  err: { fontFamily: F.body, fontSize: 13, color: C.danger },
  delete: { height: 52, paddingHorizontal: 18, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,143,117,0.35)', alignItems: 'center', justifyContent: 'center' },
  deleteT: { fontFamily: F.semi, fontSize: 15, color: C.danger },
  save: { flex: 1, height: 52, borderRadius: 16, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  big: { height: 54, borderRadius: 16, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  saveT: { fontFamily: F.bold, fontSize: 16, color: C.on },
  focus: { flex: 1, backgroundColor: C.bg, paddingHorizontal: 24 },
  focusWide: { paddingTop: 40, paddingBottom: 48, paddingHorizontal: 72 },
  fTop: { flexDirection: 'row', alignItems: 'center', height: 44, marginRight: -10 },
  x: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  fMid: { flexGrow: 1, justifyContent: 'center', gap: 22, paddingVertical: 20 },
  left: { fontFamily: F.body, fontSize: 20, lineHeight: 27, color: C.mut },
  quiet: { flex: 1, height: 52, alignItems: 'center', justifyContent: 'center' },
  quietT: { fontFamily: F.bold, fontSize: 16, color: C.mut },
});
