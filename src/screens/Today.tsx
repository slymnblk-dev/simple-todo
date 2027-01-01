import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View, type TextInputInstance } from 'react-native';
import { backlogToday, blankDay, bonusDone, daysBetween, doneCount, firstUsedKey, fmtShort, fmtWeekday, PH, statusText } from '../logic';
import { addBacklog, canAddBacklog, setBacklogText, tidyAllBacklog, tidyBacklog, toggleBacklog } from '../backlog';
import { BACKLOG, findTask, leaveSlot, tickSlot } from '../moves';
import { cheerDay, wonToday } from '../tasks';
import { TASK_MAX, tidyText } from '../projectLogic';
import { retext, tagged } from '../goalLogic';
import { getState, getToday, update, useGrow } from '../store';
import { goTab, setNav, useNav } from '../nav';
import { play, tap, type Sound } from '../feedback';
import { Plant, PLANT, type FruitState } from '../Plant';
import { again, Check, hideToast, Ico, once, oneLine, useDraft, WRAP } from '../ui';
import { C, F, ICON } from '../theme';
import { EDGE, PAD, SIDEBAR, useWide } from '../wide';
import { Face } from './Profile';
import { Head } from '../desk/kit';

const clamp = (lo: number, v: number, hi: number) => Math.max(lo, Math.min(hi, v));
const LABEL = ['First', 'Second', 'Third'];

export default function Today({ height }: { height: number }) {
  const { s, today } = useGrow();
  const { bonusFocus } = useNav();
  const day = s.days[today] || blankDay();
  const n = doneCount(day);
  const nextIdx = day.items.findIndex((x) => !x.d && x.t.trim());
  // Backlog: hidden until the three are done, then it's the round of golden fruits
  const active = s.settings.backlog && n === 3;
  const list = backlogToday(s, today), b = bonusDone(day), canAdd = canAddBacklog();
  const [draft, setDraft] = useDraft((v) => { addBacklog(v); tidyAllBacklog(); });
  const [showThree, setShowThree] = useState(false);
  const refs = useRef<(TextInputInstance | null)[]>([]);
  const addRef = useRef<TextInputInstance | null>(null);
  const first = firstUsedKey(s) || today, wide = useWide(), { width } = useWindowDimensions(), narrow = width < 350;

  // spacing shrinks on shorter screens
  const gapTop = clamp(4, (height - 700) / 3, 32), rowPad = clamp(13, (height - 560) / 13, 21);

  // desktop: three cards fill the page. The plant with its words is exactly as high as they are: its tip level with the first card's top, the last line with the third one's bottom
  const col = (Math.min(1800, width - (s.settings.hideMenu ? EDGE : SIDEBAR) - EDGE) - 2 * PAD) * 0.3, status = statusText(day, active ? list.length : 0);
  const words = 62 + (status.length * 7.4 > col ? 21 : 0), perHigh = PLANT.w / (PLANT.bottom - PLANT.top);
  const card = clamp(112, (height - 290) / 3, Math.min(240, (col / perHigh + words - 28) / 3)), three = card * 3 + 28, plant = (three - words) * perHigh;

  // the score number slides up when it changes
  const bump = useRef(new Animated.Value(1)).current, lastN = useRef(n);
  useEffect(() => { if (lastN.current !== n) { bump.setValue(0); Animated.spring(bump, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 14 }).start(); } lastN.current = n; }, [n]);

  // win screen → "Add backlog tasks": focus the add row
  useEffect(() => {
    if (!bonusFocus) return;
    setNav({ bonusFocus: 0 });
    setTimeout(() => addRef.current?.focus(), 150);
  }, [bonusFocus]);
  function submitDraft() {
    if (addBacklog(draft)) { setDraft(''); if (!canAddBacklog()) addRef.current?.blur(); }
    else addRef.current?.blur();
  }

  const ensure = (st = getState()) => (st.days[today] ||= blankDay());
  // emptied: a borrowed task stays as it was in its own place, and this spot is free again
  function setText(i: number, t: string) { update((st) => { const l = ensure(st).items; if (t.trim()) l[i].t = t; else l[i] = { t, d: false }; }); }
  function tidy(i: number) {
    update((st) => {
      const it = st.days[today]?.items[i]; if (!it) return;
      it.t = tidyText(it.t);
      if (!it.t && today === getToday()) leaveSlot(st, today, i); // the page can stay open past midnight; that day is history by then
      const h = findTask(st, it.from); if (h && it.t && h.x.t !== it.t) retext(st, h.x, it.t); // reworded here: reworded there
    });
  }
  useEffect(() => () => [0, 1, 2].forEach(tidy), []); // leaving the page mid-edit
  function next(i: number) {
    const items = (getState().days[today] || blankDay()).items;
    for (let k = i + 1; k < 3; k++) if (!items[k].t.trim()) { refs.current[k]?.focus(); return; }
    refs.current[i]?.blur();
  }
  function toggle(i: number) {
    const d = ensure(), x = d.items[i];
    if (!x.t.trim()) return;
    const won = wonToday();
    update((st) => tickSlot(st, today, i, !x.d));
    const m = doneCount(getState().days[today]);
    if (x.d) {
      play(`leaf${m}` as Sound); tap(m === 3 ? 'win' : 'light');
    } else tap('tick');
    hideToast(); // no message here: it would cover the next circle, and a second tap undoes the tick
    cheerDay(won);
  }

  // Hold a priority to choose where it lives (only once there is a place for it)
  const places = s.settings.backlog || (s.settings.projects && s.projects.items.length > 0);
  const move = (i: number) => { refs.current.forEach((r) => r?.blur()); tidy(i); setNav({ task: { id: (getState().days[today] || blankDay()).items[i].from || null, slot: i } }); };
  const hold = (i: number) => { tap('light'); update((st) => { st.ui.held = true; }); move(i); };
  const [typing, setTyping] = useState(-1);

  const fruits: FruitState[] = [0, 1, 2, 3, 4].map((i) => (active && i < b ? 'on' : 'none'));

  const head = (
    <View style={t.head}>
      <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
        <Text style={t.title}>{fmtWeekday(today)}</Text>
        <Text style={t.sub}>{`${fmtShort(today)} · Day ${daysBetween(first, today) + 1}`}</Text>
      </View>
      <Pressable style={t.me} onPress={() => goTab('profile')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Profile"><Face size={40} /></Pressable>
    </View>
  );
  const score = (
    <View style={t.plantRow}>
    <Plant leaves={n} fruits={fruits} width={active || narrow ? 122 : 140} />
    <View style={t.scoreCol}>
      <Animated.View style={{ flexDirection: 'row', alignItems: 'baseline', opacity: bump, transform: [{ translateY: bump.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>
        <Text style={[t.count, narrow && { fontSize: 66 }]} numberOfLines={1}>{n}</Text>
        <Text style={[t.of, narrow && { fontSize: 26 }]} numberOfLines={1}>of 3</Text>
      </Animated.View>
      {active && b > 0 ? <View style={t.chip}><Text style={t.chipText}>{`+${b} backlog`}</Text></View> : null}
      <Text style={t.status}>{status}</Text>
    </View>
  </View>
  );
  const tasks = (
    <>
      {active ? (
        <Pressable accessibilityRole="button" style={[t.summary, wide && t.sumWide]} onPress={() => setShowThree((v) => !v)} aria-expanded={showThree}>
          <View style={t.dsCheck}><Check size={14} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={t.dsTitle}>Your three · all done</Text>
          </View>
          <View style={{ transform: [{ rotate: showThree ? '180deg' : '0deg' }] }}><Ico d={ICON.down} size={16} color={C.mut} w={2.2} /></View>
        </Pressable>
      ) : null}

      {!active || showThree ? (
        <View style={[{ marginTop: active ? 8 : wide ? 0 : gapTop }, wide && { gap: 14 }]}>
          {day.items.map((x, i) => {
            const empty = !x.t.trim(), done = x.d && !empty, isNext = i === nextIdx, can = places && !empty;
            const { text, pts } = tagged(s, x.from, x.t), h = findTask(s, x.from), from = h && (h.home === BACKLOG ? s.settings.backlog : s.settings.projects) ? h.name : '';
            return (
              <View key={i} style={wide ? [t.card, { minHeight: active ? 92 : card }, isNext && { backgroundColor: C.cardOn }] : [t.row, { paddingVertical: rowPad }, i > 0 && t.sep]}>
                <Pressable onPress={() => toggle(i)} onLongPress={can ? () => hold(i) : undefined} disabled={empty}
                  accessibilityActions={can ? [{ name: 'move', label: 'Move' }] : []} onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'move') hold(i); }} hitSlop={4} style={[t.check, wide && { width: 50, height: 50, marginLeft: 0 }]}
                  accessibilityRole="checkbox" aria-checked={done} aria-disabled={empty} accessibilityLabel={(done ? 'Mark not done: ' : 'Mark done: ') + (text || 'empty priority')}>
                  <View style={[t.ring, wide && t.ringWide, isNext && t.ringNext, done && t.ringDone]}>{done ? <Check size={wide ? 20 : 17} /> : null}</View>
                </Pressable>
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Text style={[t.label, wide && { fontSize: 14 }]} numberOfLines={1}>{LABEL[i]}{from ? <> · <Text style={t.from}>{from}</Text></> : isNext ? ' · up next' : ''}</Text>
                  <TextInput ref={(r) => { refs.current[i] = r; }} value={typing === i ? x.t : text} onChangeText={(v) => setText(i, oneLine(v))} onFocus={() => setTyping(i)} onBlur={() => { setTyping((v) => (v === i ? -1 : v)); tidy(i); }}
                    {...WRAP} onSubmitEditing={() => next(i)} submitBehavior="submit" maxLength={TASK_MAX} placeholder={PH[i]} placeholderTextColor={C.placeholder}
                    style={[t.input, wide && [t.inputWide, (active || width < 1250 || text.length > 70) && { fontSize: 22, lineHeight: 28 }], done && { color: C.mut }]} accessibilityLabel={`Priority ${i + 1}`} />
                  {/* a text field would answer a hold with "select text": until you type in it, this takes the touch */}
                  {can && !wide && typing !== i ? <Pressable style={t.touch} onPress={() => refs.current[i]?.focus()} onLongPress={() => hold(i)} accessible={false} focusable={false} importantForAccessibility="no" aria-hidden /> : null}
                </View>
                {pts && typing !== i ? <Text style={[t.pts, done && { color: C.mut }]}>{`+${pts}`}</Text> : null}
              </View>
            );
          })}
          {places && !wide && !s.ui.held && !active && day.items.some((x) => x.t.trim()) ? <Text style={t.hint}>Hold a task to move it</Text> : null}
        </View>
      ) : null}

      {active ? (
        <View style={{ gap: 6, marginTop: 4 }}>
          <View style={[t.bonusHead, wide && { marginTop: 14, marginBottom: 4 }]}>
            <Text style={t.bonusTitle}>Backlog</Text>
            {list.length ? <Text style={t.bonusCount}>{`${b} of ${list.length} · optional`}</Text> : null}
          </View>
          <View style={wide && { gap: 10 }}>
            {list.map((x) => {
              const done = !!x.doneOn;
              return (
                <View key={x.id} style={[t.bRow, wide && t.bCard]}>
                  <Pressable onPress={() => toggleBacklog(x.id)} style={t.bCheck}
                    accessibilityRole="checkbox" aria-checked={done} accessibilityLabel={(done ? 'Mark backlog not done: ' : 'Mark backlog done: ') + x.t}>
                    <View style={[t.bRing, done && t.ringDone]}>{done ? <Check size={15} /> : null}</View>
                  </Pressable>
                  <TextInput value={x.t} onChangeText={(v) => setBacklogText(x.id, oneLine(v))} onBlur={() => tidyBacklog(x.id)} {...WRAP} maxLength={TASK_MAX}
                    style={[t.bInput, done && { color: C.mut }]} accessibilityLabel={`Backlog task: ${x.t}`} />
                </View>
              );
            })}
            {canAdd ? (
              <View style={[t.bRow, wide && t.bCard]}>
                <View style={t.bCheck}><View style={[t.bRing, { borderStyle: 'solid', opacity: 0.6 }]} /></View>
                <TextInput ref={addRef} value={draft} onChangeText={(v) => setDraft(oneLine(v))} onSubmitEditing={once(() => { submitDraft(); again(addRef, draft); })} onBlur={() => { if (draft.trim()) once(submitDraft)(); }}
                  {...WRAP} submitBehavior="submit" maxLength={TASK_MAX} placeholder={list.length ? 'Add another' : 'Add a task for your backlog'} placeholderTextColor={C.placeholder}
                  style={t.bInput} accessibilityLabel="Add a backlog task" />
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
    </>
  );
  // desktop: your three as big cards, and the plant next to them
  if (wide) return (
    <View style={{ flexGrow: 1 }}>
      <Head title={fmtWeekday(today)} sub={`${fmtShort(today)} · Day ${daysBetween(first, today) + 1}`} />
      <View style={t.wide}>
        <View style={{ flex: 1, minWidth: 0 }}>{tasks}</View>
        <View style={[t.plantBox, { width: col }, active ? { height: three } : { minHeight: three }]}>
          <View style={{ height: three - words }}><View style={{ marginTop: (-PLANT.top / PLANT.w) * plant }}><Plant leaves={n} fruits={fruits} width={plant} /></View></View>
          <View style={{ marginBottom: -4 }}>
            <Text style={t.ofWide}>{`${n} of 3${active && b > 0 ? ` · +${b} backlog` : ''}`}</Text>
            <Text style={[t.status, { textAlign: 'center' }]}>{status}</Text>
          </View>
        </View>
      </View>
    </View>
  );
  return (
    <View style={{ gap: 18 }}>
      {head}
      {score}
      {tasks}
    </View>
  );
}

const t = StyleSheet.create({
  from: { fontFamily: F.medium, color: C.pastTick },
  pts: { fontFamily: F.bold, fontSize: 15, color: C.gold, marginLeft: 10 },
  touch: { position: 'absolute', left: 0, right: 0, top: -10, bottom: -10 },
  hint: { marginTop: 8, fontFamily: F.body, fontSize: 13, color: C.mut },
  wide: { flexDirection: 'row', gap: 40, marginTop: 28 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 22, borderRadius: 20, backgroundColor: C.card, paddingVertical: 18, paddingLeft: 28, paddingRight: 18 },
  sumWide: { minHeight: 72, marginTop: 0, borderRadius: 20, backgroundColor: C.card, paddingHorizontal: 28 },
  bCard: { minHeight: 64, borderRadius: 16, backgroundColor: C.card, paddingLeft: 28, paddingRight: 22, paddingVertical: 8 },
  ringWide: { width: 48, height: 48, borderRadius: 24 },
  inputWide: { fontFamily: F.semi, fontSize: 29, lineHeight: 36, letterSpacing: -0.4 },
  plantBox: { alignItems: 'center', justifyContent: 'space-between' },
  ofWide: { fontFamily: F.bold, fontSize: 18, lineHeight: 26, color: C.ink, textAlign: 'center' },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  me: { marginTop: 3 },
  title: { fontFamily: F.display, fontSize: 34, lineHeight: 36, letterSpacing: -1.2, color: C.ink },
  sub: { fontFamily: F.body, fontSize: 14, color: C.mut },
  plantRow: { flexDirection: 'row', alignItems: 'center', gap: 20, paddingTop: 8, paddingBottom: 4 },
  scoreCol: { flex: 1, minWidth: 0, gap: 8 },
  count: { fontFamily: F.display, fontSize: 78, lineHeight: 80, marginVertical: -3, letterSpacing: -3.1, color: C.ink },
  of: { marginLeft: 8, fontFamily: F.display, fontSize: 32, letterSpacing: -0.6, color: C.mut },
  chip: { alignSelf: 'flex-start', paddingVertical: 4, paddingHorizontal: 8, borderRadius: 8, backgroundColor: C.amber },
  chipText: { fontFamily: F.body, fontSize: 13, color: '#17261D' },
  status: { fontFamily: F.body, fontSize: 15, lineHeight: 21, color: C.mut },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sep: { borderTopWidth: 1, borderTopColor: C.line },
  check: { width: 46, height: 46, marginLeft: -3, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderColor: C.faint, alignItems: 'center', justifyContent: 'center' },
  ringNext: { borderWidth: 2, borderColor: C.amber },
  ringDone: { backgroundColor: C.green, borderColor: C.green },
  label: { fontFamily: F.body, fontSize: 12.5, color: C.mut },
  input: { fontFamily: F.body, fontSize: 17.5, color: C.ink, padding: 0, margin: 0 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, marginTop: 4 },
  dsCheck: { width: 26, height: 26, borderRadius: 13, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
  dsTitle: { fontFamily: F.medium, fontSize: 17, color: C.ink },
  bonusHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  bonusTitle: { fontFamily: F.display, fontSize: 20, letterSpacing: -0.4, color: C.ink },
  bonusCount: { fontFamily: F.body, fontSize: 13, color: C.mut },
  bRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  bCheck: { width: 44, height: 44, marginLeft: -9, alignItems: 'center', justifyContent: 'center' },
  bRing: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: C.faint, alignItems: 'center', justifyContent: 'center' },
  bInput: { flex: 1, fontFamily: F.body, fontSize: 17, color: C.ink, padding: 0, margin: 0 },
});
