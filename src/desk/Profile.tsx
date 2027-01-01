// Desktop: Profile with every setting on one page, and the Backlog as a page of its own
import React, { useRef } from 'react';
import { Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View, type TextInputInstance } from 'react-native';
import { backlogWaiting, firstUsedKey, fmtShort, nextMilestone, stats } from '../logic';
import { addBacklog, BACKLOG_MAX, tidyAllBacklog } from '../backlog';
import { slotOf } from '../moves';
import { TASK_MAX } from '../projectLogic';
import { useGrow } from '../store';
import { setNav } from '../nav';
import { again, Bar, Check, once, oneLine, Switch, useDraft, WRAP } from '../ui';
import { C, F } from '../theme';
import { useHover } from '../wide';
import { AccountRows } from '../screens/Account';
import { Face, Name, useSettings } from '../screens/Profile';
import { AddBtn, Card, Head, k, Num } from './kit';

export function ProfileWide() {
  const { width, height } = useWindowDimensions(), narrow = width < 1250;
  const { s, today } = useGrow(), { st: on, flip, hide, clearToday, clearText, version } = useSettings();
  const st = stats(s, today), first = firstUsedKey(s), next = nextMilestone(st), week = Math.min(st.week, 5), big = Math.max(st.cur, st.best, st.total) > 999 ? (narrow ? 32 : 44) : narrow ? 48 : 60;
  const row = (name: string, label: string, v: boolean, go: () => void, sub?: boolean) => (
    <View style={[p.row, sub && p.sub]}><Text style={[p.name, sub && p.subT]}>{name}</Text><Switch on={v} onPress={go} label={label} /></View>
  );
  return (
    <View style={{ flexGrow: 1 }}>
      <View style={p.who}>
        <Pressable onPress={() => setNav({ photo: true })} accessibilityRole="button" accessibilityLabel="Change your photo"><Face size={68} /></Pressable>
        <View style={{ flex: 1, minWidth: 0 }}><Name big /><Text style={k.sub}>{first ? `Growing since ${fmtShort(first)}` : `${st.total} ${st.total === 1 ? 'day' : 'days'} won`}</Text></View>
      </View>
      <View style={[p.cols, height > 860 && { flexGrow: 0 }]}>
        <Card style={[p.left, narrow && { paddingHorizontal: 22 }]}>
          <View style={p.nums}><Num n={st.cur} label="day streak" size={big} /><Num n={st.best} label="best streak" size={big} /><Num n={st.total} label="days won" size={big} /></View>
          <View>
            <View style={p.line}><Text style={p.lineT}>This week</Text><Text style={p.value}>{`${week} of 5 days`}</Text></View>
            <View style={p.days}>{[0, 1, 2, 3, 4].map((i) => <View key={i} style={[p.day, i < week && p.dayOn]}>{i < week ? <Check size={20} color={C.pastTick} /> : null}</View>)}</View>
          </View>
          {next ? <View><View style={p.line}><Text style={p.lineT}>{next.left}</Text><Text style={p.value}>{next.right}</Text></View><Bar pct={next.pct} h={8} color={C.amber} track={C.pot} /></View> : null}
        </Card>
        <View style={p.right}>
          <Card>
            <Text style={p.group}>Show in the app</Text>
            <View style={[p.two, narrow && { gap: 30 }]}>
              <View style={{ flex: 1 }}>
                {row('Time blocks', 'Time blocks tab', on.blocks, () => flip('blocks'))}
                {row('Projects', 'Projects tab', on.projects, () => flip('projects'))}
                {on.projects ? <>{row('This week list', 'This week list', on.week, () => flip('week'), true)}{row('Weekly goals', 'Weekly goals', on.goals, () => flip('goals'), true)}</> : null}
              </View>
              <View style={{ flex: 1 }}>
                {row('Habits', 'Habits tab', on.habits, () => flip('habits'))}
                {row('Progress', 'Progress tab', on.garden, () => flip('garden'))}
                {row('Backlog', 'Backlog', on.backlog, () => flip('backlog'))}
                {row('Hide the menu', 'Hide the menu', on.hideMenu, hide)}
                {on.hideMenu ? <Text style={k.small}>Move the mouse to the left edge to open it.</Text> : null}
              </View>
            </View>
          </Card>
          <Card style={{ flexGrow: 1 }}>
            <Text style={p.group}>Account</Text>
            <AccountRows />
            {/* a closed browser can't send reminders */}
            <View style={p.row}><Text style={p.name}>Reminders</Text><Text style={p.value}>Set on your phone</Text></View>
            <View style={p.foot}>
              <Pressable style={{ minHeight: 44, justifyContent: 'center' }} onPress={clearToday} accessibilityRole="button"><Text style={p.danger}>{clearText}</Text></Pressable>
              <Text style={[k.small, { flexShrink: 1, textAlign: 'right' }]}>{version}</Text>
            </View>
          </Card>
        </View>
      </View>
    </View>
  );
}

// Up to 5 tasks for later; they show on Today once the three are done
export function BacklogWide() {
  const { s, today } = useGrow(), [draft, setDraft] = useDraft((v) => { addBacklog(v); tidyAllBacklog(); });
  const ref = useRef<TextInputInstance>(null), waiting = backlogWaiting(s), full = waiting >= BACKLOG_MAX;
  const submit = () => { if (addBacklog(draft)) setDraft(''); };
  return (
    <View>
      <Head title="Backlog" sub={`${waiting} of ${BACKLOG_MAX}`}>{full ? <Text style={k.sub}>Full · finish one to add another</Text> : <AddBtn label="Add a task" onPress={() => ref.current?.focus()} />}</Head>
      <Text style={p.why}>Tasks for later. They show up on Today once your three are done, and each one you finish grows a golden fruit.</Text>
      <View style={p.list}>
        {s.backlog.map((x) => <Later key={x.id} id={x.id} t={x.t} done={x.doneOn === today} note={x.doneOn === today ? 'Done' : slotOf(s, today, x.id) >= 0 ? 'Today' : ''} />)}
        {full ? null : (
          <View style={p.add}>
            <TextInput ref={ref} value={draft} onChangeText={(v) => setDraft(oneLine(v))} onSubmitEditing={once(() => { submit(); again(ref, draft); })} onBlur={() => { if (draft.trim()) once(submit)(); }} {...WRAP} submitBehavior="submit"
              maxLength={TASK_MAX} placeholder={s.backlog.length ? 'Add another' : 'Something for later'} placeholderTextColor={C.placeholder} style={p.input} accessibilityLabel="Add a backlog task" />
          </View>
        )}
      </View>
    </View>
  );
}
function Later({ id, t, note, done }: { id: string; t: string; note: string; done: boolean }) {
  const [hover, hoverProps] = useHover();
  return (
    <Pressable {...hoverProps} style={[p.later, hover && { backgroundColor: C.cardOn }]} onPress={() => setNav({ task: { id } })} accessibilityRole="button" accessibilityLabel={`Edit: ${t}`} accessibilityHint={note || undefined}>
      <Text style={[p.laterT, done && { color: C.mut }]}>{t}</Text>
      {note ? <Text style={p.note}>{note}</Text> : null}
    </Pressable>
  );
}

const p = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  cols: { flexGrow: 1, flexDirection: 'row', gap: 18, marginTop: 28 },
  left: { width: '37%', justifyContent: 'space-between', gap: 36, paddingVertical: 34, paddingHorizontal: 30 },
  right: { flex: 1, minWidth: 0, gap: 18 },
  nums: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  line: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 12 },
  lineT: { flexShrink: 1, fontFamily: F.semi, fontSize: 17, color: C.ink },
  days: { flexDirection: 'row', gap: 10 },
  day: { flex: 1, height: 58, borderRadius: 14, borderWidth: 1.5, borderColor: C.segOn, alignItems: 'center', justifyContent: 'center' },
  dayOn: { borderColor: C.past, backgroundColor: C.past },
  group: { fontFamily: F.body, fontSize: 14, color: C.mut, marginBottom: 8 },
  two: { flexDirection: 'row', gap: 56 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, minHeight: 52 },
  sub: { minHeight: 44, paddingLeft: 18 },
  subT: { fontFamily: F.body, fontSize: 16, color: C.soft },
  name: { fontFamily: F.medium, fontSize: 17, color: C.ink },
  value: { fontFamily: F.body, fontSize: 15, color: C.mut },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 20 },
  danger: { fontFamily: F.medium, fontSize: 15, color: C.danger },
  why: { marginTop: 14, fontFamily: F.body, fontSize: 16, lineHeight: 23, color: C.mut },
  list: { gap: 12, marginTop: 26 },
  later: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 91, borderRadius: 20, backgroundColor: C.card, paddingHorizontal: 32, paddingVertical: 16 },
  laterT: { flex: 1, minWidth: 0, fontFamily: F.semi, fontSize: 25, lineHeight: 32, letterSpacing: -0.3, color: C.ink },
  note: { fontFamily: F.semi, fontSize: 15, color: C.green },
  add: { minHeight: 91, borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.line, justifyContent: 'center', paddingHorizontal: 31 },
  input: { fontFamily: F.body, fontSize: 25, lineHeight: 32, letterSpacing: -0.3, color: C.ink, padding: 0, margin: 0 },
});
