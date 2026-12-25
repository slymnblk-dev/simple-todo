import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View, type TextInputInstance } from 'react-native';
import { backlogToday, blankDay, bonusDone, daysBetween, doneCount, firstUsedKey, fmtShort, fmtWeekday, isWon, PH, statusText } from '../logic';
import { addBacklog, canAddBacklog, setBacklogText, tidyAllBacklog, tidyBacklog, toggleBacklog } from '../backlog';
import { getState, getToday, update, useGrow } from '../store';
import { setNav, useNav } from '../nav';
import { play, tap, type Sound } from '../feedback';
import { Plant, type FruitState } from '../Plant';
import { Check, hideToast, Ico, once, oneLine, toast, useDraft, WRAP } from '../ui';
import { C, F, ICON } from '../theme';
import { useWide } from '../wide';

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
  const winT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const first = firstUsedKey(s) || today, wide = useWide(), narrow = useWindowDimensions().width < 350;

  // spacing shrinks on shorter screens
  const gapTop = clamp(4, (height - 700) / 3, 32), rowPad = clamp(13, (height - 560) / 13, 21);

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
  function setText(i: number, t: string) { update((st) => { const it = ensure(st).items[i]; it.t = t; if (!t.trim()) it.d = false; }); }
  function tidy(i: number) { update((st) => { const d = st.days[today]; if (d) d.items[i].t = d.items[i].t.replace(/\s+/g, ' ').trim(); }); }
  function next(i: number) {
    const items = (getState().days[today] || blankDay()).items;
    for (let k = i + 1; k < 3; k++) if (!items[k].t.trim()) { refs.current[k]?.focus(); return; }
    refs.current[i]?.blur();
  }
  function toggle(i: number) {
    const d = ensure(), x = d.items[i];
    if (!x.t.trim()) return;
    update(() => { x.d = !x.d; });
    const m = doneCount(getState().days[today]);
    clearTimeout(winT.current);
    if (x.d) {
      play(`leaf${m}` as Sound); tap(m === 3 ? 'win' : 'light');
      if (m < 3) toast(m === 1 ? 'First leaf grown' : `Leaf grown · ${m} of 3`, () => update((st) => { ensure(st).items[i].d = false; })); // only the tick: text typed since stays
      else { hideToast(); winT.current = setTimeout(() => { if (isWon(getState().days[getToday()])) setNav({ win: true }); }, 1000); }
    } else { tap('tick'); hideToast(); }
  }

  const fruits: FruitState[] = [0, 1, 2, 3, 4].map((i) => (active && i < b ? 'on' : 'none'));

  const head = (
    <View style={{ gap: 6 }}>
    <Text style={t.title}>{fmtWeekday(today)}</Text>
    <Text style={t.sub}>{`${fmtShort(today)} · Day ${daysBetween(first, today) + 1}`}</Text>
  </View>
  );
  const score = (
    <View style={[t.plantRow, wide && { gap: 44, paddingTop: 0 }]}>
    <Plant leaves={n} fruits={fruits} width={wide ? 230 : active || narrow ? 122 : 140} />
    <View style={[t.scoreCol, wide && { flex: 0, flexBasis: 'auto', width: 190 }]}>
      <Animated.View style={{ flexDirection: 'row', alignItems: 'baseline', opacity: bump, transform: [{ translateY: bump.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>
        <Text style={[t.count, narrow && { fontSize: 66 }]} numberOfLines={1}>{n}</Text>
        <Text style={[t.of, narrow && { fontSize: 26 }]} numberOfLines={1}>of 3</Text>
      </Animated.View>
      {active && b > 0 ? <View style={t.chip}><Text style={t.chipText}>{`+${b} backlog`}</Text></View> : null}
      <Text style={t.status}>{statusText(day, active ? list.length : 0)}</Text>
    </View>
  </View>
  );
  const tasks = (
    <>
      {active ? (
        <Pressable style={t.summary} onPress={() => setShowThree((v) => !v)} accessibilityState={{ expanded: showThree }}>
          <View style={t.dsCheck}><Check size={14} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={t.dsTitle}>Your three · all done</Text>
          </View>
          <View style={{ transform: [{ rotate: showThree ? '180deg' : '0deg' }] }}><Ico d={ICON.down} size={16} color={C.mut} w={2.2} /></View>
        </Pressable>
      ) : null}

      {!active || showThree ? (
        <View style={{ marginTop: active ? 8 : wide ? 0 : gapTop }}>
          {day.items.map((x, i) => {
            const empty = !x.t.trim(), done = x.d && !empty, isNext = i === nextIdx;
            return (
              <View key={i} style={[t.row, { paddingVertical: wide ? 22 : rowPad }, i > 0 && t.sep]}>
                <Pressable onPress={() => toggle(i)} disabled={empty} hitSlop={4} style={t.check}
                  accessibilityRole="checkbox" accessibilityState={{ checked: done, disabled: empty }} accessibilityLabel={(done ? 'Mark not done: ' : 'Mark done: ') + (x.t || 'empty priority')}>
                  <View style={[t.ring, isNext && t.ringNext, done && t.ringDone]}>{done ? <Check size={17} /> : null}</View>
                </Pressable>
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Text style={t.label}>{LABEL[i] + (isNext ? ' · up next' : '')}</Text>
                  <TextInput ref={(r) => { refs.current[i] = r; }} value={x.t} onChangeText={(v) => setText(i, oneLine(v))} onBlur={() => tidy(i)}
                    {...WRAP} onSubmitEditing={() => next(i)} submitBehavior="submit" maxLength={60} placeholder={PH[i]} placeholderTextColor={C.placeholder}
                    style={[t.input, wide && { fontSize: 20 }, done && { color: C.mut }]} accessibilityLabel={`Priority ${i + 1}`} />
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      {active ? (
        <View style={{ gap: 6, marginTop: 4 }}>
          <View style={t.bonusHead}>
            <Text style={t.bonusTitle}>Backlog</Text>
            {list.length ? <Text style={t.bonusCount}>{`${b} of ${list.length} · optional`}</Text> : null}
          </View>
          <View>
            {list.map((x) => {
              const done = !!x.doneOn;
              return (
                <View key={x.id} style={t.bRow}>
                  <Pressable onPress={() => toggleBacklog(x.id)} style={t.bCheck}
                    accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={(done ? 'Mark backlog not done: ' : 'Mark backlog done: ') + x.t}>
                    <View style={[t.bRing, done && t.ringDone]}>{done ? <Check size={15} /> : null}</View>
                  </Pressable>
                  <TextInput value={x.t} onChangeText={(v) => setBacklogText(x.id, oneLine(v))} onBlur={() => tidyBacklog(x.id)} {...WRAP} maxLength={60}
                    style={[t.bInput, done && { color: C.mut }]} accessibilityLabel={`Backlog task: ${x.t}`} />
                </View>
              );
            })}
            {canAdd ? (
              <View style={t.bRow}>
                <View style={t.bCheck}><View style={[t.bRing, { borderStyle: 'solid', opacity: 0.6 }]} /></View>
                <TextInput ref={addRef} value={draft} onChangeText={(v) => setDraft(oneLine(v))} onSubmitEditing={once(submitDraft)} onBlur={() => { if (draft.trim()) once(submitDraft)(); }}
                  {...WRAP} submitBehavior="submit" maxLength={60} placeholder={list.length ? 'Add another' : 'Add a task for your backlog'} placeholderTextColor={C.placeholder}
                  style={t.bInput} accessibilityLabel="Add a backlog task" />
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
    </>
  );
  // desktop: the plant on one side, your three on the other
  if (wide) return (
    <View style={{ flex: 1 }}>
      {head}
      <View style={t.wide}>
        {score}
        <View style={{ flex: 1, maxWidth: 430, gap: 14 }}>{tasks}</View>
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
  wide: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 90, paddingBottom: 30 },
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
