// Desktop: a project as a board. What is for today, for later, and what you finished today.
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { current, headLine, progress, tasksIn, type PList, type Project, type PTask } from '../projectLogic';
import { goalOn, tagged } from '../goalLogic';
import { slotOf } from '../moves';
import { useGrow } from '../store';
import { setNav, useNav } from '../nav';
import { openProject, saveProject, startFocus, toggleTask } from '../projects';
import { Check, Ico, once, oneLine, WRAP } from '../ui';
import { C, F, ICON } from '../theme';
import { PAD, useHover } from '../wide';
import { FillName } from '../screens/Projects';
import { GoalGrid, GoalLine } from '../screens/Goal';
import { AddBtn, fit, Head, HoverBtn, IconBtn, k as kit, MainBtn, Split, useRoom } from './kit';

const add = (plist: PList) => setNav({ plist, task: { id: null } });
// No project yet: type its name right into the page
function First() {
  const [name, setName] = useState(''), [err, setErr] = useState(''), { page, high } = useRoom(), size = fit(name || 'Name it', 150, page, high - 220);
  const save = once(() => setErr(saveProject(null, name) || ''));
  return (
    <View>
      <Head title="Projects" />
      <Split>
        <Text style={kit.over}>What are you working on?</Text>
        <TextInput value={name} onChangeText={(v) => { setName(oneLine(v)); setErr(''); }} {...WRAP} submitBehavior="submit" onSubmitEditing={save} maxLength={40} placeholder="Name it" placeholderTextColor={C.unfilled}
          style={[b.first, { fontSize: size, lineHeight: Math.round(size * 1.2), letterSpacing: -size * 0.04 }]} accessibilityLabel="Project name" />
        <Text style={b.why}>The name turns green, letter by letter, as you finish today’s tasks.</Text>
        {err ? <Text style={b.err}>{err}</Text> : null}
        <View style={{ flexDirection: 'row', marginTop: 30 }}><MainBtn label="Create project" onPress={save} /></View>
      </Split>
    </View>
  );
}
export default function Board() {
  const { s, today } = useGrow(), { picker } = useNav(), [hover, hoverProps] = useHover(), narrow = useWindowDimensions().width < 1250;
  const p = current(s.projects), week = s.settings.week;
  if (!p) return <First />;
  const goal = goalOn(s, p), { done, total } = progress(p), finished = p.tasks.filter((t) => t.doneOn);
  const lists: [PList, string][] = [['today', 'Today'], ...(week ? [['week', 'This week'] as [PList, string]] : []), ['later', 'Later']];
  const next = tasksIn(p, 'today', week).find((t) => !t.doneOn);
  return (
    <View style={{ flexGrow: 1 }}>
      <Head title={
        <Pressable {...hoverProps} style={[b.name, hover && { backgroundColor: C.card }]} onPress={() => setNav({ picker: !picker })} accessibilityRole="button" aria-expanded={picker} accessibilityLabel={`${p.name}, ${headLine(p, 'today', week)}. Switch project`}>
          <FillName key={p.id} text={p.name} share={total ? done / total : 0} size={32} lines={1} rest={C.ink} />
        </Pressable>
      } sub={goal ? <GoalLine key={p.id} p={p} today={today} /> : headLine(p, 'today', week)}>
        <AddBtn label="Add a task" onPress={() => add('today')} />
      </Head>
      {goal ? <GoalGrid key={p.id} p={p} today={today} wide /> : null}
      <View style={[b.cols, narrow && { gap: 12 }]}>
        {lists.map(([k, label]) => {
          const l = tasksIn(p, k, week).filter((t) => !t.doneOn);
          return (
            <View key={k} style={b.col}>
              <View style={b.colHead}><Text style={b.colT}>{label}</Text><Text style={b.n}>{l.length || ''}</Text><View style={{ flex: 1 }} /><IconBtn d={ICON.plus} size={18} label={`Add a task to ${label}`} onPress={() => add(k)} /></View>
              {l.map((t) => <Task key={t.id} p={p} t={t} next={t === next} />)}
              {l.length ? null : <Pressable style={b.empty} onPress={() => add(k)} accessibilityRole="button"><Text style={b.emptyT}>{k === 'today' ? 'Add a task for today' : k === 'week' ? 'Add a task for this week' : 'Add a task for later'}</Text></Pressable>}
            </View>
          );
        })}
        <View style={b.col}>
          <View style={b.colHead}><Text style={b.colT}>Done</Text><Text style={b.n}>{finished.length || ''}</Text></View>
          {finished.map((t) => <Task key={t.id} p={p} t={t} />)}
          {finished.length ? null : <View style={b.empty}><Text style={b.emptyT}>What you finish today</Text></View>}
        </View>
      </View>
      {picker ? <Projects cur={p} /> : null}
    </View>
  );
}

const NTH = ['First', 'Second', 'Third']; // borrowed as one of today's three
function Task({ p, t, next }: { p: Project; t: PTask; next?: boolean }) {
  const { s, today } = useGrow(), [hover, hoverProps] = useHover(), { text, pts } = tagged(s, t.id, t.t), done = !!t.doneOn, note = NTH[slotOf(s, today, t.id)];
  return (
    <View {...hoverProps} style={[b.task, hover && { backgroundColor: C.cardOn }]}>
      <Pressable style={b.check} onPress={() => toggleTask(t.id)} accessibilityRole="checkbox" aria-checked={done} accessibilityLabel={(done ? 'Mark not done: ' : 'Mark done: ') + text}>
        <View style={[b.ring, next && { borderWidth: 2, borderColor: C.amber }, done && { backgroundColor: C.green, borderColor: C.green }]}>{done ? <Check size={14} /> : null}</View>
      </Pressable>
      <Pressable style={b.open} onPress={() => setNav({ task: { id: t.id } })} accessibilityRole="button" accessibilityLabel={`Edit: ${text}`}>
        <Text style={[b.t, done && { color: C.mut }]}>{text}</Text>
        {note ? <Text style={b.note}>{`${note} today`}</Text> : null}
      </Pressable>
      {pts && !done ? <Text style={[b.pts, hover && { display: 'none' }]}>{`+${pts}`}</Text> : null}
      {done ? null : <View style={!hover && b.over}><HoverBtn shown={hover} label="Focus" name={`Focus on ${text}`} onPress={() => startFocus(p.id, t.id)} color={C.green} /></View>}
    </View>
  );
}

// Click the name: all projects, in a small list under it
function Projects({ cur }: { cur: Project }) {
  const { s } = useGrow();
  return (
    <View style={b.layer}>
      <Pressable style={b.away} onPress={() => setNav({ picker: false })} focusable={false} accessibilityLabel="Close the list" />
      <View style={b.menu}>
        {s.projects.items.map((p) => <Choice key={p.id} p={p} on={p === cur} />)}
        <Pressable style={b.new} onPress={() => setNav({ project: { id: null } })} accessibilityRole="button" accessibilityLabel="New project"><Ico d={ICON.plus} size={18} color={C.mut} w={2} /><Text style={b.newT}>New project</Text></Pressable>
      </View>
    </View>
  );
}
function Choice({ p, on }: { p: Project; on: boolean }) {
  const { done, total } = progress(p), [hover, hoverProps] = useHover();
  return (
    <View {...hoverProps} style={[b.choice, (on || hover) && { backgroundColor: C.segOn }]}>
      <Pressable style={b.choiceIn} onPress={() => openProject(p.id)} accessibilityRole="button" accessibilityLabel={`${p.name}, ${total ? `${done} of ${total}` : 'nothing today'}`}>
        <Text style={[b.choiceT, on && { fontFamily: F.bold, color: C.ink }]} numberOfLines={2}>{p.name}</Text>
        {total ? <Text style={b.n}>{`${done} of ${total}`}</Text> : null}
      </Pressable>
      <HoverBtn shown={hover || on} label="Edit" name={`Edit project ${p.name}`} onPress={() => setNav({ project: { id: p.id } })} color={C.mut} />
    </View>
  );
}

const b = StyleSheet.create({
  first: { fontFamily: F.display, color: C.ink, padding: 0, margin: 0, marginTop: 12 },
  why: { marginTop: 20, fontFamily: F.body, fontSize: 18, lineHeight: 26, color: C.mut },
  err: { marginTop: 14, fontFamily: F.medium, fontSize: 16, color: C.danger },
  name: { flexShrink: 1, minWidth: 0, marginLeft: -12, paddingHorizontal: 12, paddingVertical: 2, borderRadius: 12, marginRight: -12 },
  cols: { flexDirection: 'row', gap: 20, marginTop: 30 },
  col: { flex: 1, minWidth: 0, gap: 10 },
  colHead: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 40, paddingLeft: 4 },
  colT: { fontFamily: F.bold, fontSize: 16, color: C.ink },
  n: { fontFamily: F.body, fontSize: 15, color: C.mut },
  task: { flexDirection: 'row', alignItems: 'center', minHeight: 72, borderRadius: 16, backgroundColor: C.card, paddingLeft: 10, paddingRight: 8 },
  check: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, borderColor: C.faint, alignItems: 'center', justifyContent: 'center' },
  open: { flex: 1, minWidth: 0, minHeight: 56, justifyContent: 'center', paddingVertical: 10, paddingLeft: 6, paddingRight: 8 },
  t: { fontFamily: F.body, fontSize: 17, lineHeight: 23, color: C.ink },
  note: { fontFamily: F.body, fontSize: 13, lineHeight: 18, color: C.pastTick },
  pts: { fontFamily: F.bold, fontSize: 15, color: C.gold, paddingRight: 10 },
  over: { position: 'absolute', right: 8 }, // takes no room until it shows
  empty: { minHeight: 72, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.line, justifyContent: 'center', paddingHorizontal: 20 },
  emptyT: { fontFamily: F.body, fontSize: 16, color: C.navOff },
  layer: { ...StyleSheet.absoluteFill, zIndex: 5 },
  away: { position: 'absolute', left: -PAD, right: -PAD, top: -34, bottom: -40, cursor: 'auto' } as object, // the whole panel
  menu: { position: 'absolute', left: -12, top: 54, width: 360, padding: 10, borderRadius: 18, backgroundColor: '#25362B', shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 50, shadowOffset: { width: 0, height: 18 } },
  choice: { flexDirection: 'row', alignItems: 'center', borderRadius: 12 },
  choiceIn: { flex: 1, minWidth: 0, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 16, paddingVertical: 8 },
  choiceT: { flex: 1, minWidth: 0, fontFamily: F.body, fontSize: 17, lineHeight: 22, color: C.soft },
  new: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, paddingHorizontal: 14 },
  newT: { fontFamily: F.body, fontSize: 17, color: C.mut },
});
