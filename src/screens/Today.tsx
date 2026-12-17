import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, TextInput, View, type TextInputInstance } from 'react-native';
import { blankDay, bonusDone, bonusRows, BPH, daysBetween, doneCount, firstUsedKey, fmtShort, fmtWeekday, padBonus, PH, statusText, type Item } from '../logic';
import { getState, update, useGrow } from '../store';
import { setNav, useNav } from '../nav';
import { play, tap, type Sound } from '../feedback';
import { Plant, type FruitState } from '../Plant';
import { Check, hideToast, Ico, toast } from '../ui';
import { C, F, ICON } from '../theme';

const clamp = (lo: number, v: number, hi: number) => Math.max(lo, Math.min(hi, v));
const LABEL = ['First', 'Second', 'Third'];

export default function Today({ height }: { height: number }) {
  const { s, today } = useGrow();
  const { bonusFocus } = useNav();
  const day = s.days[today] || blankDay();
  const n = doneCount(day);
  const nextIdx = day.items.findIndex((x) => !x.d && x.t.trim());
  const bonusOn = s.settings.bonus, bN = s.settings.bonusN;
  const active = bonusOn && n === 3;
  const bonus = padBonus(day.bonus), rows = bonusRows(bonus, bN), b = bonusDone(day);
  const [showThree, setShowThree] = useState(false);
  const refs = useRef<(TextInputInstance | null)[]>([]);
  const bRefs = useRef<(TextInputInstance | null)[]>([]);
  const winT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const first = firstUsedKey(s) || today;

  // spacing shrinks on shorter screens (same rules as the web app)
  const gapTop = clamp(4, (height - 700) / 3, 32), rowPad = clamp(13, (height - 560) / 13, 21);

  // the score number slides up when it changes
  const bump = useRef(new Animated.Value(1)).current, lastN = useRef(n);
  useEffect(() => { if (lastN.current !== n) { bump.setValue(0); Animated.spring(bump, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 14 }).start(); } lastN.current = n; }, [n]);

  // win screen → "Add bonus tasks": focus the first empty bonus row
  useEffect(() => {
    if (!bonusFocus) return;
    const k = bonus.slice(0, rows).findIndex((x) => !x.t.trim());
    setNav({ bonusFocus: 0 });
    setTimeout(() => bRefs.current[k >= 0 ? k : 0]?.focus(), 150);
  }, [bonusFocus]);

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
    const before: Item[] = JSON.parse(JSON.stringify(d.items));
    update(() => { x.d = !x.d; });
    const m = doneCount(getState().days[today]);
    clearTimeout(winT.current);
    if (x.d) {
      play(`leaf${m}` as Sound); tap(m === 3 ? 'win' : 'light');
      if (m < 3) toast(m === 1 ? 'First leaf grown' : `Leaf grown · ${m} of 3`, () => update((st) => { ensure(st).items = before; }));
      else { hideToast(); winT.current = setTimeout(() => setNav({ win: true }), 1000); }
    } else { tap('tick'); hideToast(); }
  }

  function setBonus(i: number, t: string) { update((st) => { const d = ensure(st); d.bonus = padBonus(d.bonus); d.bonus[i].t = t; if (!t.trim()) d.bonus[i].d = false; }); }
  function tidyBonus(i: number) { update((st) => { const d = st.days[today]; if (d?.bonus) d.bonus[i].t = d.bonus[i].t.replace(/\s+/g, ' ').trim(); }); }
  function nextBonus(i: number) {
    const bb = padBonus((getState().days[today] || blankDay()).bonus);
    for (let k = i + 1; k < bonusRows(bb, bN); k++) if (!bb[k].t.trim()) { bRefs.current[k]?.focus(); return; }
    bRefs.current[i]?.blur();
  }
  function toggleBonus(i: number) {
    const d = ensure(); d.bonus = padBonus(d.bonus);
    const x = d.bonus[i]; if (!x.t.trim()) return;
    const before: Item[] = JSON.parse(JSON.stringify(d.bonus));
    update(() => { x.d = !x.d; });
    const got = bonusDone(getState().days[today]);
    if (x.d) {
      const full = got >= bN;
      play(`bonus${Math.min(got, 3)}` as Sound); tap(full ? 'win' : 'light');
      toast(full ? `Full harvest · ${got} golden fruits` : 'Golden fruit grown', () => update((st) => { ensure(st).bonus = before; }));
    } else { tap('tick'); hideToast(); }
  }

  const fruits: FruitState[] = bonus.map((x, i) => (!active ? 'none' : x.d && x.t.trim() ? 'on' : i < rows ? 'slot' : 'none'));

  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 6 }}>
        <Text style={t.title}>{fmtWeekday(today)}</Text>
        <Text style={t.sub}>{`${fmtShort(today)} · Day ${daysBetween(first, today) + 1}`}</Text>
      </View>

      <View style={t.plantRow}>
        <Plant leaves={n} fruits={fruits} width={140} />
        <View style={t.scoreCol}>
          <Animated.View style={{ flexDirection: 'row', alignItems: 'baseline', opacity: bump, transform: [{ translateY: bump.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>
            <Text style={t.count}>{n}</Text>
            <Text style={t.of}> of 3</Text>
          </Animated.View>
          {active && b > 0 ? <View style={t.chip}><Text style={t.chipText}>{`+${b} bonus`}</Text></View> : null}
          <Text style={t.status}>{statusText(day, bonusOn, bN)}</Text>
        </View>
      </View>

      {active ? (
        <Pressable style={t.summary} onPress={() => setShowThree((v) => !v)} accessibilityState={{ expanded: showThree }}>
          <View style={t.dsCheck}><Check size={14} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={t.dsTitle}>Your three · all done</Text>
            <Text style={t.dsSub} numberOfLines={1}>{day.items.map((x) => x.t).join(', ')}</Text>
          </View>
          <View style={{ transform: [{ rotate: showThree ? '180deg' : '0deg' }] }}><Ico d={ICON.down} size={16} color={C.mut} w={2.2} /></View>
        </Pressable>
      ) : null}

      {!active || showThree ? (
        <View style={{ marginTop: active ? 8 : gapTop }}>
          {day.items.map((x, i) => {
            const empty = !x.t.trim(), done = x.d && !empty, isNext = i === nextIdx;
            return (
              <View key={i} style={[t.row, { paddingVertical: rowPad }, i > 0 && t.sep]}>
                <Pressable onPress={() => toggle(i)} disabled={empty} hitSlop={4} style={t.check}
                  accessibilityRole="checkbox" accessibilityState={{ checked: done, disabled: empty }} accessibilityLabel={(done ? 'Mark not done: ' : 'Mark done: ') + (x.t || 'empty priority')}>
                  <View style={[t.ring, isNext && t.ringNext, done && t.ringDone]}>{done ? <Check size={17} /> : null}</View>
                </Pressable>
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Text style={t.label}>{LABEL[i] + (isNext ? ' · up next' : '')}</Text>
                  <TextInput ref={(r) => { refs.current[i] = r; }} value={x.t} onChangeText={(v) => setText(i, v)} onBlur={() => tidy(i)}
                    onSubmitEditing={() => next(i)} submitBehavior="submit" returnKeyType="done" maxLength={60} placeholder={PH[i]} placeholderTextColor={C.placeholder}
                    style={[t.input, done && { color: C.mut }]} accessibilityLabel={`Priority ${i + 1}`} />
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      {active ? (
        <View style={{ gap: 10, marginTop: 8 }}>
          <View style={t.bonusHead}>
            <Text style={t.bonusTitle}>Bonus round</Text>
            <Text style={t.bonusCount}>{`${b} of ${rows} · optional`}</Text>
          </View>
          <View>
            {bonus.slice(0, rows).map((x, i) => {
              const empty = !x.t.trim(), done = x.d && !empty;
              return (
                <View key={i} style={t.bRow}>
                  <Pressable onPress={() => toggleBonus(i)} disabled={empty} style={t.bCheck}
                    accessibilityRole="checkbox" accessibilityState={{ checked: done, disabled: empty }} accessibilityLabel={(done ? 'Mark bonus not done: ' : 'Mark bonus done: ') + (x.t || 'empty bonus')}>
                    <View style={[t.bRing, done && t.ringDone]}>{done ? <Check size={15} /> : null}</View>
                  </Pressable>
                  <TextInput ref={(r) => { bRefs.current[i] = r; }} value={x.t} onChangeText={(v) => setBonus(i, v)} onBlur={() => tidyBonus(i)}
                    onSubmitEditing={() => nextBonus(i)} submitBehavior="submit" returnKeyType="done" maxLength={60} placeholder={BPH[i]} placeholderTextColor={C.placeholder}
                    style={[t.bInput, done && { color: C.mut }]} accessibilityLabel={`Bonus ${i + 1}`} />
                </View>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const t = StyleSheet.create({
  title: { fontFamily: F.display, fontSize: 34, lineHeight: 36, letterSpacing: -1.2, color: C.ink },
  sub: { fontFamily: F.body, fontSize: 14, color: C.mut },
  plantRow: { flexDirection: 'row', alignItems: 'center', gap: 20, paddingTop: 8, paddingBottom: 4 },
  scoreCol: { flex: 1, minWidth: 0, gap: 8 },
  count: { fontFamily: F.display, fontSize: 78, lineHeight: 80, marginVertical: -3, letterSpacing: -3.1, color: C.ink },
  of: { fontFamily: F.display, fontSize: 32, letterSpacing: -0.6, color: C.mut },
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
  summary: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line },
  dsCheck: { width: 26, height: 26, borderRadius: 13, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
  dsTitle: { fontFamily: F.bold, fontSize: 15, color: C.ink },
  dsSub: { fontFamily: F.body, fontSize: 12.5, color: C.mut },
  bonusHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  bonusTitle: { fontFamily: F.display, fontSize: 20, letterSpacing: -0.4, color: C.ink },
  bonusCount: { fontFamily: F.body, fontSize: 13, color: C.mut },
  bRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  bCheck: { width: 44, height: 44, marginLeft: -9, alignItems: 'center', justifyContent: 'center' },
  bRing: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: C.faint, alignItems: 'center', justifyContent: 'center' },
  bInput: { flex: 1, fontFamily: F.body, fontSize: 17, color: C.ink, padding: 0, margin: 0 },
});
