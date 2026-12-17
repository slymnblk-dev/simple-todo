import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import Constants from 'expo-constants';
import { BADGE_LIST, backlogWaiting, firstUsedKey, fmtShort, stats } from '../logic';
import { addBacklog, BACKLOG_MAX, removeBacklog, setBacklogText, tidyBacklog } from '../backlog';
import { getState, getToday, update, useGrow } from '../store';
import { goTab, setNav, useNav } from '../nav';
import { syncReminders } from '../reminders';
import { Check, Ico, oneLine, Switch, toast, WRAP } from '../ui';
import { C, F, ICON } from '../theme';

const BADGE_ICON: Record<string, string> = {
  leaf: 'M8 13 C4 11 3 7 4 3 C8 4 11 7 8 13Z',
  sun: 'M8 4.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z',
  flame: 'M8 1.5c1 2.5 4 4 4 7.5a4 4 0 0 1-8 0c0-1.6.8-2.7 1.8-3.6C6 7 7 7.5 7.5 6 7.8 4.6 7.6 3 8 1.5z',
};

function Sunny() {
  return (
    <Svg width={46} height={46} viewBox="0 0 48 48">
      <Circle cx={24} cy={21} r={16} fill="#FFE3A3" opacity={0.45} />
      <Circle cx={24} cy={21} r={12} fill="#F2A93B" stroke="#C9781C" strokeWidth={1.4} />
      <Path d="M0 48 V42 C10 33 38 33 48 42 V48Z" fill="#4C9363" />
      <Circle cx={20} cy={20} r={1.5} fill="#5A3A08" /><Circle cx={28} cy={20} r={1.5} fill="#5A3A08" />
      <Path d="M20.6 24.4 q3.4 3 6.8 0" fill="none" stroke="#5A3A08" strokeWidth={1.5} strokeLinecap="round" />
      <Circle cx={17.6} cy={23.4} r={1.6} fill="#F29A8E" opacity={0.8} /><Circle cx={30.4} cy={23.4} r={1.6} fill="#F29A8E" opacity={0.8} />
    </Svg>
  );
}

export default function Profile() {
  const { settings, backlog } = useNav();
  return settings ? <Settings /> : backlog ? <BacklogPage /> : <Main />;
}

function Main() {
  const { s, today } = useGrow();
  const st = stats(s, today), first = firstUsedKey(s);
  const badges = BADGE_LIST(st);
  return (
    <View style={{ gap: 18 }}>
      <View style={p.who}>
        <View style={p.avatar}><Sunny /></View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <TextInput {...WRAP} value={s.name} onChangeText={(v) => update((x) => { x.name = oneLine(v); })} onBlur={() => update((x) => { x.name = x.name.replace(/\s+/g, ' ').trim(); })}
            maxLength={24} placeholder="Your name" placeholderTextColor={C.placeholder} style={p.name} accessibilityLabel="Your name" />
          <Text style={p.whoSub}>{first ? `Growing since ${fmtShort(first)}` : `${st.total} ${st.total === 1 ? 'day' : 'days'} won`}</Text>
        </View>
        <Pressable style={p.gear} onPress={() => setNav({ settings: true })} accessibilityLabel="Settings"><Ico d={ICON.gear} size={22} w={1.7} /></Pressable>
      </View>

      <View style={p.stats}>
        {[[st.cur, 'day streak'], [st.best, 'best streak'], [st.total, 'days won']].map(([n, l]) => (
          <View key={String(l)} style={{ flex: 1, gap: 4 }}><Text style={p.statN}>{n}</Text><Text style={p.statL}>{l}</Text></View>
        ))}
      </View>

      <View style={{ marginTop: 6 }}>
        <View style={p.rowHead}><Text style={p.muted}>Weekly goal</Text><Text style={p.strong}>{`${Math.min(st.week, 5)} of 5 days`}</Text></View>
        <View style={p.week}>{[0, 1, 2, 3, 4].map((k) => <View key={k} style={[p.weekBar, k < st.week && { backgroundColor: C.green }]} />)}</View>
      </View>

      {s.settings.backlog ? (
        <Pressable style={p.listRow} onPress={() => setNav({ backlog: true })} accessibilityRole="button">
          <Text style={p.setName}>Backlog</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={p.value}>{backlogWaiting(s) ? `${backlogWaiting(s)} waiting` : 'Empty'}</Text>
            <Ico d={ICON.right} size={16} color={C.mut} w={2} />
          </View>
        </Pressable>
      ) : null}

      <View style={p.badges}>
        <View style={p.rowHead}><Text style={p.badgesTitle}>Milestones</Text><Text style={p.small}>{`${badges.filter((b) => b.got).length} of ${badges.length}`}</Text></View>
        <View style={p.grid}>
          {badges.map((b) => (
            <View key={b.name} style={p.badge}>
              <View style={[p.bCircle, b.got && { backgroundColor: C.chip, borderColor: C.chip }]}>
                <Svg width={22} height={22} viewBox="0 0 16 16"><Path d={BADGE_ICON[b.icon]} fill={b.got ? C.amber : C.faint} /></Svg>
              </View>
              <Text style={[p.bName, b.got && { color: C.ink, fontFamily: F.medium }]}>{b.name}</Text>
              {!b.got && b.prog ? <Text style={p.bProg}>{b.prog}</Text> : null}
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const TIMES = ['07:00', '08:00', '09:00', '10:00'];
function Settings() {
  const { s } = useGrow();
  const st = s.settings;
  const [armed, setArmed] = useState(false);
  const armT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  async function reminders() {
    const ok = await syncReminders(getState().settings);
    if (!ok) { update((x) => { x.settings.morning = x.settings.evening = false; }); toast('Notifications are off for Grow · allow them in Android settings'); }
  }
  const flip = (k: 'morning' | 'evening' | 'habits' | 'garden' | 'backlog') => {
    update((x) => { x.settings[k] = !x.settings[k]; });
    const on = getState().settings[k];
    if (k === 'habits') toast(on ? 'Habits tab added' : 'Habits tab hidden · your habits are kept');
    if (k === 'garden') toast(on ? 'Garden tab added' : 'Garden tab hidden · your history is kept');
    if (k === 'backlog') toast(on ? 'Backlog on · add tasks from Profile' : 'Backlog off · your tasks are kept');
    if (k === 'morning' || k === 'evening') reminders();
  };
  function clearToday() {
    if (!armed) { setArmed(true); clearTimeout(armT.current); armT.current = setTimeout(() => setArmed(false), 3000); return; }
    setArmed(false);
    update((x) => { const k = getToday(); delete x.days[k]; x.backlog.forEach((b) => { if (b.doneOn === k) b.doneOn = undefined; }); });
    goTab('today'); toast('Today cleared');
  }

  const row = (name: string, right: React.ReactNode, first = false) => (
    <View style={[p.setRow, !first && p.setSep]}><Text style={p.setName}>{name}</Text>{right}</View>
  );
  return (
    <View style={{ gap: 0 }}>
      <Pressable style={p.back} onPress={() => setNav({ settings: false })} accessibilityRole="button"><Ico d={ICON.left} size={20} color={C.mut} w={2} /><Text style={p.backT}>Profile</Text></Pressable>
      <Text style={p.title}>Settings</Text>

      <Text style={[p.group, { marginTop: 22 }]}>Reminders</Text>
      <View style={p.panel}>
        {row('Morning plan', <Switch on={st.morning} onPress={() => flip('morning')} label="Morning plan" />, true)}
        {st.morning ? (
          <View style={p.times}>
            {TIMES.map((t) => (
              <Pressable key={t} style={[p.time, st.time === t && { backgroundColor: C.ink, borderColor: C.ink }]} onPress={() => { update((x) => { x.settings.time = t; }); reminders(); }}>
                <Text style={[p.timeT, st.time === t && { color: C.on }]}>{t}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {row('Evening review', <Switch on={st.evening} onPress={() => flip('evening')} label="Evening review" />)}
      </View>

      <Text style={p.group}>Tabs</Text>
      <View style={p.panel}>
        {row('Habits tab', <Switch on={st.habits} onPress={() => flip('habits')} label="Habits tab" />, true)}
        {row('Garden tab', <Switch on={st.garden} onPress={() => flip('garden')} label="Garden tab" />)}
      </View>

      <Text style={p.group}>Daily goal</Text>
      <View style={p.panel}>
        {row('Backlog', <Switch on={st.backlog} onPress={() => flip('backlog')} label="Backlog" />, true)}
      </View>

      <Text style={p.group}>Data</Text>
      <View style={p.panel}>
        <Pressable style={p.link} onPress={clearToday}><Text style={p.danger}>{armed ? 'Tap again to clear today' : 'Clear today'}</Text></Pressable>
      </View>
      <Text style={p.group}>About</Text>
      <View style={p.panel}>
        <View style={p.setRow}><Text style={p.setName}>Version</Text><Text style={p.value}>{Constants.expoConfig?.version ?? '–'}</Text></View>
      </View>
      <Text style={p.foot}>Grow · your data stays on this device</Text>
    </View>
  );
}

// Profile › Backlog: up to 5 tasks for later; they show on Today once the three are done
function BacklogPage() {
  const { s, today } = useGrow();
  const [draft, setDraft] = useState('');
  const full = s.backlog.length >= BACKLOG_MAX;
  const submit = () => { if (addBacklog(draft)) setDraft(''); };
  return (
    <View style={{ gap: 0 }}>
      <Pressable style={p.back} onPress={() => setNav({ backlog: false })} accessibilityRole="button"><Ico d={ICON.left} size={20} color={C.mut} w={2} /><Text style={p.backT}>Profile</Text></Pressable>
      <Text style={p.title}>Backlog</Text>
      <Text style={p.note}>Up to 5 tasks for later. They show up on Today once your three are done, and each one you finish grows a golden fruit.</Text>
      <View style={[p.panel, { marginTop: 22 }]}>
        {s.backlog.map((x, i) => {
          const done = x.doneOn === today;
          return (
            <View key={x.id} style={[p.blRow, i > 0 && p.setSep]}>
              <View style={[p.blRing, done && { backgroundColor: C.green, borderColor: C.green }]}>{done ? <Check size={13} /> : null}</View>
              <TextInput value={x.t} onChangeText={(v) => setBacklogText(x.id, oneLine(v))} onBlur={() => tidyBacklog(x.id)} maxLength={60} {...WRAP}
                style={[p.blInput, done && { color: C.mut }]} accessibilityLabel={`Backlog task: ${x.t}`} />
              <Pressable onPress={() => removeBacklog(x.id)} hitSlop={8} style={p.blX} accessibilityLabel={`Remove ${x.t}`}><Ico d={ICON.close} size={14} color={C.mut} w={2} /></Pressable>
            </View>
          );
        })}
        {!full ? (
          <View style={[p.blRow, s.backlog.length > 0 && p.setSep]}>
            <View style={[p.blRing, { opacity: 0.6 }]} />
            <TextInput value={draft} onChangeText={(v) => setDraft(oneLine(v))} onSubmitEditing={submit} onBlur={() => { if (draft.trim()) submit(); }} {...WRAP} submitBehavior="submit"
              maxLength={60} placeholder={s.backlog.length ? 'Add another' : 'Something for later'} placeholderTextColor={C.placeholder} style={p.blInput} accessibilityLabel="Add a backlog task" />
          </View>
        ) : null}
      </View>
      <Text style={p.foot}>{full ? 'Your backlog is full · finish one to add another' : `${s.backlog.length} of ${BACKLOG_MAX}`}</Text>
    </View>
  );
}

const p = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 52, height: 52, borderRadius: 26, overflow: 'hidden', backgroundColor: '#F0B14A', alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: F.display, fontSize: 24, letterSpacing: -0.5, color: C.ink, padding: 0, margin: 0 },
  whoSub: { fontFamily: F.body, fontSize: 14, color: C.mut },
  gear: { width: 44, height: 44, marginRight: -10, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', marginTop: 8, paddingVertical: 20, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line },
  statN: { fontFamily: F.display, fontSize: 40, lineHeight: 42, letterSpacing: -1.2, color: C.ink },
  statL: { fontFamily: F.body, fontSize: 13, color: C.mut },
  rowHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  muted: { fontFamily: F.body, fontSize: 14, color: C.mut },
  strong: { fontFamily: F.bold, fontSize: 14, color: C.ink },
  small: { fontFamily: F.body, fontSize: 13, color: C.mut },
  week: { flexDirection: 'row', gap: 5, marginTop: 9 },
  weekBar: { flex: 1, height: 4, borderRadius: 99, backgroundColor: C.line },
  badges: { marginTop: 10, paddingTop: 16, borderTopWidth: 1, borderTopColor: C.line },
  badgesTitle: { fontFamily: F.bold, fontSize: 15, color: C.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12, marginTop: 12 },
  badge: { width: '33.33%', alignItems: 'center', gap: 6, paddingHorizontal: 4 },
  bCircle: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  bName: { fontFamily: F.body, fontSize: 12, lineHeight: 15, color: C.mut, textAlign: 'center' },
  bProg: { fontFamily: F.body, fontSize: 11, color: C.mut, marginTop: -3 },
  // settings
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 40, alignSelf: 'flex-start', marginTop: -10, marginLeft: -8, paddingRight: 10 },
  backT: { fontFamily: F.body, fontSize: 15, color: C.mut },
  title: { fontFamily: F.display, fontSize: 34, lineHeight: 36, letterSpacing: -1.2, color: C.ink, marginTop: 4 },
  group: { marginTop: 30, marginBottom: 8, fontFamily: F.body, fontSize: 13, color: C.mut },
  panel: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line },
  setRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingVertical: 14, minHeight: 58 },
  setSep: { borderTopWidth: 1, borderTopColor: C.line },
  setName: { fontFamily: F.medium, fontSize: 15, color: C.ink },
  times: { flexDirection: 'row', gap: 6, paddingBottom: 14 },
  time: { flex: 1, height: 40, borderRadius: 12, borderWidth: 1, borderColor: C.fieldLine, backgroundColor: C.field, alignItems: 'center', justifyContent: 'center' },
  timeT: { fontFamily: F.medium, fontSize: 13, color: C.ink },
  value: { fontFamily: F.body, fontSize: 15, color: C.mut },
  link: { minHeight: 48, justifyContent: 'center' },
  listRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 56, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line, marginTop: 6 },
  note: { marginTop: 10, fontFamily: F.body, fontSize: 14, lineHeight: 20, color: C.mut },
  blRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58 },
  blRing: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: C.faint, alignItems: 'center', justifyContent: 'center' },
  blInput: { flex: 1, fontFamily: F.body, fontSize: 16, color: C.ink, padding: 0, margin: 0 },
  blX: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', marginRight: -6 },
  danger: { fontFamily: F.medium, fontSize: 15, color: C.danger },
  foot: { marginTop: 22, textAlign: 'center', fontFamily: F.body, fontSize: 12.5, color: C.mut },
});
