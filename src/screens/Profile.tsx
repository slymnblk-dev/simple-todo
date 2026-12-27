import React, { useEffect, useRef, useState } from 'react';
import { Image, Keyboard, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import Constants from 'expo-constants';
import { backlogWaiting, firstUsedKey, fmtShort, nextMilestone, stats } from '../logic';
import { addBacklog, BACKLOG_MAX, tidyAllBacklog } from '../backlog';
import { slotOf } from '../moves';
import { TASK_MAX } from '../projectLogic';
import { getState, getToday, update, useGrow } from '../store';
import { pickPhoto, usePicked } from '../photo';
import { goTab, setNav, useNav } from '../nav';
import { mayNotify, syncReminders } from '../reminders';
import { Ico, Line, once, oneLine, Pick, Sheet, st, Switch, toast, useDraft, WRAP } from '../ui';
import { C, F, ICON } from '../theme';
import { useWide, WEB } from '../wide';
import { useSync } from '../sync';
import { AccountRows } from './Account';

// Your photo, or the first letter of your name
export function Face({ size }: { size: number }) {
  const { s } = useGrow(), first = [...s.name.trim()][0] || '', letter = /[\p{L}\p{N}]/u.test(first) ? first.toUpperCase().slice(0, 1) : '';
  return (
    <View style={[p.face, { width: size, height: size, borderRadius: size / 2 }]}>
      {s.photo ? <Image source={{ uri: `data:image/jpeg;base64,${s.photo}` }} style={{ width: size, height: size }} resizeMode="cover" />
        : letter ? <Text allowFontScaling={false} style={[p.letter, { fontSize: size * 0.48, lineHeight: size * 0.72 }]}>{letter}</Text>
          : <Ico d={ICON.profile} size={size * 0.52} color={C.mut} w={1.8} />}
    </View>
  );
}

export function PhotoSheet() {
  const { s } = useGrow(), { photo: open } = useNav();
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), turn = useRef(0);
  useEffect(() => { if (open) setErr(''); else { turn.current++; setBusy(false); } }, [open]); // closed: a photo still being picked no longer counts
  const close = () => setNav({ photo: false });
  const choose = async () => {
    const mine = ++turn.current; setErr('');
    try {
      const x = await pickPhoto(); if (!x || mine !== turn.current) return;
      setBusy(true); await usePicked(x);
      if (mine === turn.current) close();
    } catch (e) { if (mine === turn.current) { setBusy(false); setErr('That photo couldn’t be opened · try another one'); } }
  };
  const remove = () => { const was = s.photo; close(); update((x) => { x.photo = ''; }); toast('Photo removed', () => update((x) => { x.photo = was; })); };
  return (
    <Sheet open={open} onClose={close}>
      <View style={p.photo}>
        <Face size={112} />
        {err ? <Text style={st.err}>{err}</Text> : null}
      </View>
      <Pressable style={[st.main, { flexGrow: 0 }]} onPress={once(choose)} disabled={busy} accessibilityRole="button"><Text style={st.mainT}>{busy ? 'One moment…' : s.photo ? 'Choose another photo' : 'Choose a photo'}</Text></Pressable>
      {s.photo ? <Pressable style={p.photoDel} onPress={once(remove)} disabled={busy} accessibilityRole="button"><Text style={st.quietDelT}>Remove photo</Text></Pressable> : null}
    </Sheet>
  );
}

export default function Profile() {
  const { settings, backlog } = useNav();
  const wide = useWide();
  if (wide) return backlog ? <View style={{ width: '100%', maxWidth: 620 }}><BacklogPage /></View> : (
    <View style={p.wide}><View style={{ flex: 1.25 }}><Main /></View><View style={{ flex: 1, paddingTop: 6 }}><Settings /></View></View>
  );
  return settings ? <Settings /> : backlog ? <BacklogPage /> : <Main />;
}

function Main() {
  const { s, today } = useGrow(), wide = useWide();
  const st = stats(s, today), first = firstUsedKey(s);
  const next = nextMilestone(st), { width } = useWindowDimensions();
  const digits = String(Math.max(st.cur, st.best, st.total)).length, num = Math.min(52, Math.floor(((width - 48) / 3 - 8) / (digits * 0.64))); // always on one line
  return (
    <View>
      {wide ? null : <Pressable style={p.back} onPress={() => goTab('today')} accessibilityRole="button"><Ico d={ICON.left} size={20} color={C.mut} w={2} /><Text style={p.backT}>Today</Text></Pressable>}
      <View style={[p.who, !wide && { marginTop: 14 }]}>
        <Pressable onPress={() => setNav({ photo: true })} hitSlop={6} accessibilityRole="button" accessibilityLabel="Change your photo"><Face size={60} /></Pressable>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <TextInput {...WRAP} value={s.name} onChangeText={(v) => update((x) => { x.name = oneLine(v); })} onBlur={() => update((x) => { x.name = x.name.replace(/\s+/g, ' ').trim(); })}
            maxLength={24} placeholder="Your name" placeholderTextColor={C.placeholder} style={p.name} accessibilityLabel="Your name" />
          <Text style={p.whoSub}>{first ? `Growing since ${fmtShort(first)}` : `${st.total} ${st.total === 1 ? 'day' : 'days'} won`}</Text>
        </View>
        {wide ? null : <Pressable style={p.gear} onPress={() => setNav({ settings: true })} accessibilityLabel="Settings"><Ico d={ICON.gear} size={23} color={C.mut} w={1.7} /></Pressable>}
      </View>

      <View style={p.stats}>
        {[[st.cur, 'day streak'], [st.best, 'best streak'], [st.total, 'days won']].map(([n, l]) => (
          <View key={String(l)} style={{ flex: 1, gap: 6 }}><Text allowFontScaling={false} numberOfLines={1} style={[p.statN, { fontSize: num }, wide && { fontSize: 64, lineHeight: 70, letterSpacing: -2.6 }]}>{n}</Text><Text style={p.statL}>{l}</Text></View>
        ))}
      </View>

      <View style={{ gap: 38 }}>
        <Line strong left="Weekly goal" right={`${Math.min(st.week, 5)} of 5 days`} pct={Math.min(st.week, 5) * 20} />
        {next ? <Line strong {...next} color={C.amber} /> : null}
        {s.settings.backlog ? (
          <Pressable style={p.listRow} onPress={() => setNav({ backlog: true })} accessibilityRole="button">
            <Text style={p.listT}>Backlog</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={p.value}>{backlogWaiting(s) ? `${backlogWaiting(s)} waiting` : 'Empty'}</Text>
              <Ico d={ICON.right} size={16} color={C.mut} w={2} />
            </View>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const TIMES = ['07:00', '08:00', '09:00', '10:00'];
function Settings() {
  const { s } = useGrow();
  const st = s.settings, wide = useWide(), sync = useSync();
  const [armed, setArmed] = useState(false);
  const armT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  async function reminders() {
    const ok = await syncReminders(getState().settings);
    if (!ok) { update((x) => { x.settings.morning = x.settings.evening = false; }); toast('Notifications are off for Grow · allow them in Android settings'); }
  }
  const flip = (k: 'morning' | 'evening' | 'projects' | 'week' | 'goals' | 'habits' | 'garden' | 'backlog' | 'blocks') => {
    update((x) => { x.settings[k] = !x.settings[k]; });
    const on = getState().settings[k];
    if (k === 'blocks') toast(on ? 'Time blocks tab added' : 'Time blocks tab hidden');
    if (k === 'projects') toast(on ? 'Projects tab added' : 'Projects tab hidden · your projects are kept');
    if (k === 'week') toast(on ? '“This week” list added to Projects' : '“This week” hidden · its tasks are under Later');
    if (k === 'goals') toast(on ? 'Weekly goals on · hold a project in the list to set one' : 'Weekly goals hidden · your numbers are kept');
    if (k === 'habits') toast(on ? 'Habits tab added' : 'Habits tab hidden · your habits are kept');
    if (k === 'garden') toast(on ? 'Garden tab added' : 'Garden tab hidden · your history is kept');
    if (k === 'backlog') toast(on ? 'Backlog on · add tasks from Profile' : 'Backlog off · your tasks are kept');
    if (k === 'morning' || k === 'evening') reminders();
  };
  async function flipAlert() {
    const on = !st.blockAlert;
    if (on && !(await mayNotify())) return toast('Notifications are off for Grow · allow them in Android settings');
    update((x) => { x.settings.blockAlert = on; });
  }
  function clearToday() {
    if (!armed) { setArmed(true); clearTimeout(armT.current); armT.current = setTimeout(() => setArmed(false), 3000); return; }
    setArmed(false);
    update((x) => {
      const k = getToday(), mine = new Set([...(x.days[k]?.items || []), ...x.blocks.filter((b) => b.day === k)].map((y) => y.from));
      delete x.days[k]; x.blocks = x.blocks.filter((b) => b.day !== k);
      x.backlog.forEach((b) => { if (b.doneOn === k) b.doneOn = undefined; });
      x.projects.items.forEach((p) => p.tasks.forEach((t) => { if (t.doneOn === k && mine.has(t.id)) t.doneOn = undefined; })); // only what today borrowed
    });
    goTab('today'); toast('Today cleared');
  }

  const row = (name: string, right: React.ReactNode) => (
    <View style={p.setRow}><Text style={p.setName}>{name}</Text>{right}</View>
  );
  return (
    <View style={{ gap: 0 }}>
      {wide ? null : (
        <>
          <Pressable style={p.back} onPress={() => setNav({ settings: false })} accessibilityRole="button"><Ico d={ICON.left} size={20} color={C.mut} w={2} /><Text style={p.backT}>Profile</Text></Pressable>
          <Text style={p.title}>Settings</Text>
    
          <Text style={[p.group, { marginTop: 22 }]}>Reminders</Text>
          <View>
            {row('Morning plan', <Switch on={st.morning} onPress={() => flip('morning')} label="Morning plan" />)}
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
        </>
      )}

      <Text style={[p.group, wide && { marginTop: 0 }]}>Show in the app</Text>
      <View>
        {row('Time blocks', <Switch on={st.blocks} onPress={() => flip('blocks')} label="Time blocks tab" />)}
        {st.blocks ? (
          <>
            {WEB ? null : <View style={p.setSub}><Text style={[p.setSubT, { flex: 1 }]}>Tell me when one starts</Text><Switch on={st.blockAlert} onPress={flipAlert} label="Tell me when one starts" /></View>}
          </>
        ) : null}
        {row('Projects', <Switch on={st.projects} onPress={() => flip('projects')} label="Projects tab" />)}
        {st.projects ? (
          <>
            <View style={p.setSub}><Text style={p.setSubT}>This week list</Text><Switch on={st.week} onPress={() => flip('week')} label="This week list" /></View>
            <View style={p.setSub}><Text style={p.setSubT}>Weekly goals</Text><Switch on={st.goals} onPress={() => flip('goals')} label="Weekly goals" /></View>
          </>
        ) : null}
        {row('Habits', <Switch on={st.habits} onPress={() => flip('habits')} label="Habits tab" />)}
        {row('Garden', <Switch on={st.garden} onPress={() => flip('garden')} label="Garden tab" />)}
        {row('Backlog', <Switch on={st.backlog} onPress={() => flip('backlog')} label="Backlog" />)}
        {wide || st.blocks || st.projects || st.habits || st.garden ? ( // with only Today there is no menu
          <>
            {row('Hide the menu', <Switch on={st.hideMenu} onPress={() => update((x) => { x.settings.hideMenu = !x.settings.hideMenu; })} label="Hide the menu" />)}
            {st.hideMenu ? (
              <View style={{ paddingLeft: 18, marginTop: -6, paddingBottom: 8 }}>
                <Pick size={16} value={st.menuHow} onChange={(v) => update((x) => { x.settings.menuHow = v; })} options={[['line', 'Line'], ['scroll', 'Scroll']]} />
                <Text style={p.whoSub}>{st.menuHow === 'line' ? `Shrinks to a small line after 2 seconds. ${wide ? 'Move the mouse there' : 'Tap it'} to open.` : 'Hides as you scroll down, comes back as you scroll up.'}</Text>
              </View>
            ) : null}
          </>
        ) : null}
      </View>

      <Text style={p.group}>Account</Text>
      <AccountRows />
      {/* a closed browser can't send reminders */}
      {wide ? <View style={p.setRow}><Text style={p.setName}>Reminders</Text><Text style={p.value}>Set on your phone</Text></View> : null}
      <Pressable style={[p.link, { marginTop: wide ? 0 : 10 }]} onPress={clearToday}><Text style={p.danger}>{armed ? 'Tap again to clear today' : 'Clear today'}</Text></Pressable>
      <Text style={[p.foot, wide && { textAlign: 'left' }]}>{`Version ${Constants.expoConfig?.version ?? '–'} · ${sync.on ? 'your tasks are also in your account' : `your data stays on this ${wide ? 'computer' : 'device'}`}`}</Text>
    </View>
  );
}

// Profile › Backlog: up to 5 tasks for later; they show on Today once the three are done
function BacklogPage() {
  const { s, today } = useGrow();
  const [draft, setDraft] = useDraft((v) => { addBacklog(v); tidyAllBacklog(); });
  const waiting = backlogWaiting(s), full = waiting >= BACKLOG_MAX;
  const submit = () => { if (addBacklog(draft)) setDraft(''); };
  return (
    <View style={{ gap: 0 }}>
      <Pressable style={p.back} onPress={() => setNav({ backlog: false })} accessibilityRole="button"><Ico d={ICON.left} size={20} color={C.mut} w={2} /><Text style={p.backT}>Profile</Text></Pressable>
      <Text style={p.title}>Backlog</Text>
      <Text style={p.note}>{s.backlog.length ? 'Up to 5 tasks for later. Tap one to give it a place.' : 'Up to 5 tasks for later. They show up on Today once your three are done, and each one you finish grows a golden fruit.'}</Text>
      <View style={{ marginTop: 14 }}>
        {s.backlog.map((x) => {
          const note = x.doneOn === today ? 'Done' : slotOf(s, today, x.id) >= 0 ? 'Today' : '';
          return (
            <Pressable key={x.id} style={({ pressed }) => [p.blRow, pressed && { opacity: 0.6 }]} onPress={() => { Keyboard.dismiss(); setNav({ task: { id: x.id } }); }} accessibilityRole="button" accessibilityLabel={`Edit: ${x.t}`} accessibilityHint={note || undefined}>
              <Text style={[p.blT, x.doneOn === today && { color: C.mut }]}>{x.t}</Text>
              {note ? <Text style={p.blNote}>{note}</Text> : null}
            </Pressable>
          );
        })}
        {!full ? (
          <View style={p.blRow}>
            <TextInput value={draft} onChangeText={(v) => setDraft(oneLine(v))} onSubmitEditing={once(submit)} onBlur={() => { if (draft.trim()) once(submit)(); }} {...WRAP} submitBehavior="submit"
              maxLength={TASK_MAX} placeholder={s.backlog.length ? 'Add another' : 'Something for later'} placeholderTextColor={C.placeholder} style={p.blInput} accessibilityLabel="Add a backlog task" />
          </View>
        ) : null}
      </View>
      <Text style={p.foot}>{full ? 'Your backlog is full · finish one to add another' : `${waiting} of ${BACKLOG_MAX}`}</Text>
    </View>
  );
}

const p = StyleSheet.create({
  wide: { flexDirection: 'row', gap: 120 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  face: { overflow: 'hidden', backgroundColor: C.field, alignItems: 'center', justifyContent: 'center' },
  letter: { fontFamily: F.display, color: C.mut, textAlign: 'center', letterSpacing: 0 },
  photo: { alignItems: 'center', gap: 6, paddingTop: 14, paddingBottom: 24 },
  photoDel: { height: 52, marginTop: 6, marginBottom: -10, alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: F.display, fontSize: 24, letterSpacing: -0.5, color: C.ink, padding: 0, margin: 0 },
  whoSub: { fontFamily: F.body, fontSize: 14, color: C.mut },
  gear: { width: 44, height: 44, marginRight: -10, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', marginTop: 58, marginBottom: 58 },
  statN: { fontFamily: F.display, fontSize: 52, lineHeight: 58, letterSpacing: -2, color: C.ink },
  statL: { fontFamily: F.body, fontSize: 14, color: C.mut },
  // settings
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 40, alignSelf: 'flex-start', marginTop: -10, marginLeft: -8, paddingRight: 10 },
  backT: { fontFamily: F.body, fontSize: 15, color: C.mut },
  title: { fontFamily: F.display, fontSize: 34, lineHeight: 36, letterSpacing: -1.2, color: C.ink, marginTop: 4 },
  group: { marginTop: 24, marginBottom: 6, fontFamily: F.body, fontSize: 13, color: C.mut },
  setRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 54 },
  setSub: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, minHeight: 46, paddingLeft: 18 },
  setSubT: { fontFamily: F.body, fontSize: 16, color: C.soft },
  setName: { fontFamily: F.medium, fontSize: 17, color: C.ink },
  times: { flexDirection: 'row', gap: 6, paddingBottom: 14 },
  time: { flex: 1, height: 40, borderRadius: 12, borderWidth: 1, borderColor: C.fieldLine, backgroundColor: C.field, alignItems: 'center', justifyContent: 'center' },
  timeT: { fontFamily: F.medium, fontSize: 13, color: C.ink },
  value: { fontFamily: F.body, fontSize: 15, color: C.mut },
  link: { minHeight: 48, justifyContent: 'center' },
  listRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 48, marginTop: -14 },
  listT: { fontFamily: F.medium, fontSize: 15, color: C.ink },
  note: { marginTop: 10, fontFamily: F.body, fontSize: 14, lineHeight: 20, color: C.mut },
  blRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58 },
  blT: { flex: 1, fontFamily: F.body, fontSize: 17, lineHeight: 23, color: C.ink, paddingVertical: 8 },
  blNote: { fontFamily: F.body, fontSize: 14, color: C.pastTick },
  blInput: { flex: 1, fontFamily: F.body, fontSize: 17, color: C.ink, padding: 0, margin: 0 },
  danger: { fontFamily: F.medium, fontSize: 15, color: C.danger },
  foot: { marginTop: 22, textAlign: 'center', fontFamily: F.body, fontSize: 12.5, color: C.mut },
});
