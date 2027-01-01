import React, { useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, Keyboard, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type ScrollViewInstance, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { C, F, ICON } from './theme';
import { SIDEBAR, useKeys, useRoomy, useWide } from './wide';

/* ───────── Icons ───────── */
export function Ico({ d, size = 22, color = C.ink, w = 1.8, box = 24 }: { d: string; size?: number; color?: string; w?: number; box?: number }) {
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${box} ${box}`} fill="none">
      <Path d={d} stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
// Text fields wrap onto more lines instead of scrolling sideways; Return still means "done" (no line breaks)
export const WRAP = {
  multiline: true, scrollEnabled: false, submitBehavior: 'blurAndSubmit' as const, returnKeyType: 'done' as const, textAlignVertical: 'top' as const,
  ...(Platform.OS === 'web' ? { blurOnSubmit: true } : {}), // the web preview only knows the older prop
};
// Adding one after another: on the web, Return leaves the field, so go back to it
export const again = (ref: React.RefObject<TextInputInstance | null>, added: string) => { if (Platform.OS === 'web' && added.trim()) setTimeout(() => ref.current?.focus(), 30); };
export const oneLine = (v: string) => v.replace(/\n/g, ' ');
export const Check = ({ size = 16, color = C.on, w = 2.4 }: { size?: number; color?: string; w?: number }) => <Ico d={ICON.check} size={size} color={color} w={w} box={16} />;

// While a window slides away it keeps showing what it was opened with
export function useKept<T>(v: T | null): T | null { const last = useRef(v); if (v) last.current = v; return v || last.current; }
// Text being typed that is kept (handed to `leave`) when the page goes away before the field was left
export function useDraft(leave: (v: string) => void): [string, (v: string) => void] {
  const [v, set] = useState(''), now = useRef(''), fn = useRef(leave); fn.current = leave;
  useEffect(() => () => { const t = now.current; now.current = ''; fn.current(t); }, []);
  return [v, (t) => { now.current = t; set(t); }];
}

// Saves once: Return can arrive twice on Android, and people double-tap
let savedAt = 0;
export const once = (fn: () => void) => () => { const now = Date.now(); if (now - savedAt < 400) return; savedAt = now; fn(); };

/* ───────── Toast (one at a time, optional Undo) ───────── */
type ToastMsg = { id: number; msg: string; undo?: () => void };
let toastSet: ((t: ToastMsg | null) => void) | null = null;
let toastT: ReturnType<typeof setTimeout> | undefined;
export function toast(msg: string, undo?: () => void) {
  clearTimeout(toastT);
  toastSet?.({ id: Date.now(), msg, undo });
  toastT = setTimeout(() => toastSet?.(null), undo ? 6000 : 2200);
}
export function hideToast() { clearTimeout(toastT); toastSet?.(null); }
export function ToastHost({ bottom }: { bottom: number }) {
  const [t, setT] = useState<ToastMsg | null>(null);
  const a = useRef(new Animated.Value(0)).current, wide = useRoomy(), desk = useWide();
  useEffect(() => { toastSet = setT; return () => { toastSet = null; }; }, []);
  useEffect(() => { if (t) { a.setValue(0); Animated.spring(a, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 8 }).start(); } }, [t?.id]);
  if (!t) return null;
  return (
    <Animated.View pointerEvents="box-none" accessibilityLiveRegion="polite" style={[st.toast, wide && st.toastWide, desk && { marginLeft: SIDEBAR }, { bottom, opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }, !t.undo && st.toastPlain]}>
      <Text style={st.toastText} numberOfLines={3}>{t.msg}</Text>
      {t.undo ? <Pressable accessibilityRole="button" style={st.toastBtn} onPress={() => { const f = t.undo; hideToast(); f && f(); }}><Text style={st.toastBtnText}>Undo</Text></Pressable> : null}
    </Animated.View>
  );
}

/* ───────── Keyboard ───────── */
// How much of the screen's bottom the keyboard covers (0 = closed). The app draws edge to edge, so Android
// doesn't move anything by itself: whatever holds a text field has to end above this.
export function useKeyboard() {
  const ins = useSafeAreaInsets();
  const [h, setH] = useState(0);
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', (e) => setH(e.endCoordinates.height)), b = Keyboard.addListener('keyboardDidHide', () => setH(0));
    return () => { a.remove(); b.remove(); };
  }, []);
  return h ? h + ins.bottom : 0; // the reported height leaves out the navigation bar
}
// Keeps the field you type in visible once the keyboard has taken its place
export function useReveal(ref: React.RefObject<ScrollViewInstance | null>, kb: number) {
  const y = useRef(0);
  useEffect(() => {
    if (!kb) return;
    let last = ''; // the field and its height: only a new field, or one that grew a line, moves the page
    const look = () => {
      const field = TextInput.State.currentlyFocusedInput(), box = ref.current?.getNativeScrollRef();
      if (!field || !box) return;
      field.measureInWindow((_x, fy, _w, fh) => box.measureInWindow((_bx, by, _bw, bh) => {
        const id = `${String((field as { __nativeTag?: number }).__nativeTag)}:${Math.round(fh)}`;
        if (id === last) return;
        last = id;
        const over = fy + fh + 20 - (by + bh);
        if (over > 0) ref.current?.scrollTo({ y: y.current + over, animated: true });
      }));
    };
    const t = setInterval(look, 200);
    return () => clearInterval(t);
  }, [kb]);
  return (e: { nativeEvent: { contentOffset: { y: number } } }) => { y.current = e.nativeEvent.contentOffset.y; };
}

/* ───────── Bottom sheet ───────── */
// Drawn inside the app's own window (not a Modal), so it can rise above the keyboard. Render it at the root, after the screens.
// page: fills the whole screen instead
// footer: the main button. onDelete: a red word in front of it
export function Sheet({ open, onClose, children, page, footer, onDelete, overlay, asking }: { open: boolean; onClose: () => void; children: React.ReactNode; page?: boolean; footer?: React.ReactNode; onDelete?: () => void; overlay?: React.ReactNode; asking?: boolean }) {
  const ins = useSafeAreaInsets(), kb = useKeyboard(), roomy = useRoomy(), wide = roomy && !page, { height } = useWindowDimensions();
  const y = useRef(new Animated.Value(600)).current, fade = useRef(new Animated.Value(0)).current, lift = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(open);
  const scroll = useRef<ScrollViewInstance>(null), onScroll = useReveal(scroll, shown ? kb : 0);
  const closeRef = useRef(onClose); closeRef.current = onClose;
  useEffect(() => {
    if (open) {
      setShown(true); y.setValue(wide ? 24 : page ? height : 600);
      Animated.timing(y, { toValue: 0, duration: 380, easing: Easing.bezier(0.2, 0.9, 0.2, 1), useNativeDriver: true }).start();
      Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    } else if (shown) {
      Keyboard.dismiss();
      Animated.timing(fade, { toValue: 0, duration: 220, useNativeDriver: true }).start();
      Animated.timing(y, { toValue: wide ? 24 : Math.max(700, height), duration: 220, useNativeDriver: true }).start(({ finished }) => { if (finished) setShown(false); });
    }
  }, [open]);
  useEffect(() => { Animated.timing(lift, { toValue: kb, duration: 140, useNativeDriver: false }).start(); }, [kb]);
  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { closeRef.current(); return true; });
    return () => sub.remove();
  }, [open]);
  // pull a window down to close it (not while its list is scrolled, and not on desktop)
  const at = useRef(0), can = useRef(false); can.current = open && !wide && !page && !asking;
  const back0 = () => Animated.spring(y, { toValue: 0, bounciness: 0, speed: 20, useNativeDriver: true }).start();
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_e, g) => can.current && at.current <= 0 && g.dy > 10 && g.dy > Math.abs(g.dx) * 1.5,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_e, g) => y.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_e, g) => { if (g.dy > 90 || (g.dy > 20 && g.vy > 0.8)) closeRef.current(); else back0(); },
    onPanResponderTerminate: back0,
  })).current;
  if (!shown) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 20 }]} pointerEvents={open ? 'auto' : 'none'} accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}><Pressable style={[st.scrim, wide && { backgroundColor: 'rgba(6,10,8,0.68)' }]} onPress={onClose} accessibilityLabel="Close" /></Animated.View>
      <Animated.View style={[st.sheetRoom, wide && st.dialogRoom, { paddingTop: page ? 0 : ins.top + 12, paddingBottom: lift }]} pointerEvents="box-none" importantForAccessibility={asking ? 'no-hide-descendants' : 'auto'}>
        <Animated.View {...pan.panHandlers} style={[st.sheet, page && [st.page, { paddingTop: ins.top }], wide && [st.dialog, { opacity: fade }], { transform: [{ translateY: y }] }]}>
          <ScrollView ref={scroll} onScroll={(e) => { at.current = e.nativeEvent.contentOffset.y; onScroll(e); }} scrollEventThrottle={16} style={{ flexGrow: page ? 1 : 0, flexShrink: 1, marginHorizontal: wide ? -32 : -24 }} contentContainerStyle={[{ paddingHorizontal: wide ? 32 : 24, paddingBottom: footer ? 14 : 28 + ins.bottom }, page && st.pageIn]}
            keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{children}</ScrollView>
          {footer ? (
            <View style={[st.footer, { paddingBottom: (wide ? 30 : 20) + (kb ? 0 : ins.bottom) }]}>
              {onDelete ? <Pressable accessibilityRole="button" style={st.quietDel} onPress={onDelete}><Text style={st.quietDelT}>Delete</Text></Pressable> : null}
              {wide ? <><Pressable style={st.cancel} onPress={onClose} accessibilityRole="button"><Text style={st.cancelT}>Cancel</Text></Pressable><View style={st.mainBox}>{footer}</View></> : footer}
            </View>
          ) : null}
        </Animated.View>
      </Animated.View>
      {overlay}
    </View>
  );
}
/* ───────── Confirm ───────── */
// no: a second answer in place of Cancel (tapping outside still cancels). calm: nothing gets lost, so no red
export function Confirm({ open, title, body, ok, onOk, onCancel, no, calm }: { open: boolean; title: string; body: string; ok: string; onOk: () => void; onCancel: () => void; no?: { label: string; onPress: () => void }; calm?: boolean }) {
  const wide = useRoomy();
  useEffect(() => { if (open) Keyboard.dismiss(); }, [open]);
  useKeys((k) => { if (k === 'Escape') { onCancel(); return true; } }, open); // only the question, not the window behind it
  if (!open) return null;
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={[st.scrim, st.center]} onPress={onCancel}>
        <Pressable style={[st.confirm, wide && st.confirmWide]} onPress={() => {}}>
          <Text style={[st.sheetTitle, { fontSize: 21 }]}>{title}</Text>
          <Text style={st.confirmBody}>{body}</Text>
          <View style={st.cfRow}>
            <Pressable style={[st.cfBtn, st.cfCancel]} onPress={no ? no.onPress : onCancel} accessibilityRole="button"><Text style={st.cfCancelText}>{no?.label || 'Cancel'}</Text></Pressable>
            <Pressable style={[st.cfBtn, { backgroundColor: calm ? C.ink : C.danger }]} onPress={onOk} accessibilityRole="button"><Text style={[st.cfOkText, calm && { color: C.on }]}>{ok}</Text></Pressable>
          </View>
        </Pressable>
      </Pressable>
    </View>
  );
}

/* ───────── Controls ───────── */
export function Switch({ on, onPress, label, off }: { on: boolean; onPress: () => void; label: string; off?: boolean }) {
  const x = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => { Animated.spring(x, { toValue: on ? 1 : 0, useNativeDriver: false, speed: 16, bounciness: 9 }).start(); }, [on]);
  return (
    <Pressable onPress={onPress} disabled={off} accessibilityRole="switch" aria-checked={on} aria-disabled={!!off} accessibilityLabel={label}
      style={[st.switch, { backgroundColor: on ? C.green : C.switchOff }]}>
      <Animated.View style={[st.knob, { transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) }] }]} />
    </Pressable>
  );
}
// Plain text choices: the chosen one is white and bolder
export function Pick<T extends string | number>({ value, options, onChange, size = 17, gap = 24, off = {} }: { value: T; options: [T, string][]; off?: Record<string, string>; onChange: (v: T) => void; size?: number; gap?: number }) {
  const chips = useRoomy(); // in a big window the chosen one also lies on a soft plate
  return (
    <View style={chips ? st.chips : { flexDirection: 'row', flexWrap: 'wrap', columnGap: gap }} accessibilityRole="radiogroup">
      {options.map(([v, label]) => { const why = off[String(v)]; return ( // off: choices that can't be picked now, and why
        <Pressable key={String(v)} onPress={() => onChange(v)} disabled={!!why} accessibilityRole="radio" aria-checked={v === value} aria-disabled={!!why} hitSlop={chips ? undefined : { left: gap / 2, right: gap / 2 }} style={[st.pick, chips && [st.chip, v === value && { backgroundColor: C.segOn }]]}>
          <Text numberOfLines={1} style={[st.pickT, { fontSize: size }, v === value && st.pickOn, !!why && { color: C.faint }]}>{why ? `${label} · ${why}` : label}</Text>
        </Pressable>
      ); })}
    </View>
  );
}
// Seven columns, week by week. Real rows: a percentage width can round up on a phone and push Sunday to the next line
export function Weeks({ cells, gap }: { cells: React.ReactNode[]; gap: number }) {
  return (
    <View style={{ gap, marginHorizontal: -6 }}>
      {Array.from({ length: Math.ceil(cells.length / 7) }, (_, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>{[0, 1, 2, 3, 4, 5, 6].map((i) => <View key={i} style={{ flex: 1, alignItems: 'center' }}>{cells[r * 7 + i]}</View>)}</View>
      ))}
    </View>
  );
}
// Month or year on the left, earlier and later on the right
export function Step({ label, what, prevOff, nextOff, onStep }: { label: string; what: string; prevOff: boolean; nextOff: boolean; onStep: (v: number) => void }) {
  return (
    <View style={st.step}>
      <Text style={st.stepT}>{label}</Text>
      <Pressable accessibilityRole="button" style={[st.stepBtn, prevOff && { opacity: 0.3 }]} disabled={prevOff} onPress={() => onStep(-1)} accessibilityLabel={`Previous ${what}`}><Ico d={ICON.left} size={16} color={C.mut} w={2.2} /></Pressable>
      <Pressable accessibilityRole="button" style={[st.stepBtn, nextOff && { opacity: 0.3 }]} disabled={nextOff} onPress={() => onStep(1)} accessibilityLabel={`Next ${what}`}><Ico d={ICON.right} size={16} color={C.mut} w={2.2} /></Pressable>
    </View>
  );
}
// The big streak number with two lines next to it (phone)
export function Hero({ n, title, sub }: { n: number; title: string; sub: string }) {
  return (
    <View style={st.hero}>
      <Text allowFontScaling={false} style={st.heroN}>{n}</Text>
      <View style={{ flex: 1, gap: 2 }}><Text style={st.heroT}>{title}</Text><Text style={st.heroS}>{sub}</Text></View>
    </View>
  );
}
// Two short texts above a thin line
export function Line({ left, right, pct, color, strong }: { left: string; right: string; pct: number; color?: string; strong?: boolean }) {
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
        <Text style={[st.lineT, strong && { fontFamily: F.medium, fontSize: 15, color: C.ink }]}>{left}</Text><Text style={[st.lineT, strong && { fontSize: 15 }]}>{right}</Text>
      </View>
      <Bar pct={pct} h={3} color={color} />
    </View>
  );
}

// Thin progress line (animates when its value changes)
export function Bar({ pct, h = 4, color = C.green, track = C.line, from, duration = 500 }: { pct: number; h?: number; color?: string; track?: string; from?: number; duration?: number }) {
  const w = useRef(new Animated.Value(from ?? pct)).current;
  useEffect(() => { Animated.timing(w, { toValue: pct, duration, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: false }).start(); }, [pct]);
  return (
    <View style={{ height: h, borderRadius: 9, backgroundColor: track, overflow: 'hidden' }}>
      <Animated.View style={{ height: '100%', borderRadius: 9, backgroundColor: color, width: w.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }} />
    </View>
  );
}

export const st = StyleSheet.create({
  // toast
  toast: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingVertical: 6, paddingRight: 6, paddingLeft: 16, borderRadius: 16, backgroundColor: C.toastBg, zIndex: 50, elevation: 12, shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 15, shadowOffset: { width: 0, height: 12 } },
  toastWide: { left: 'auto', right: 'auto', alignSelf: 'center', minWidth: 300, maxWidth: 460 },
  toastPlain: { paddingVertical: 14, paddingHorizontal: 16 },
  toastText: { flex: 1, fontFamily: F.body, fontSize: 14, color: C.toastText },
  toastBtn: { height: 40, paddingHorizontal: 14, borderRadius: 12, backgroundColor: C.toastBtn, justifyContent: 'center' },
  toastBtnText: { fontFamily: F.bold, fontSize: 14, color: C.toastBtnText },
  // sheets
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(6,10,8,0.62)' },
  center: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  sheetRoom: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end' },
  dialogRoom: { justifyContent: 'center', alignItems: 'center' },
  dialog: { width: 480, backgroundColor: C.dialog, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderRadius: 24, paddingTop: 30, paddingHorizontal: 32, overflow: 'hidden' },
  cancel: { height: 50, paddingHorizontal: 18, marginLeft: 'auto', alignItems: 'center', justifyContent: 'center' },
  cancelT: { fontFamily: F.semi, fontSize: 16, color: C.mut },
  mainBox: { flexDirection: 'row', width: 170 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -12 },
  chip: { minHeight: 38, paddingHorizontal: 12, borderRadius: 12, marginVertical: 3 },
  sheet: { flexShrink: 1, minHeight: 0, backgroundColor: C.sheet, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 26, paddingHorizontal: 24 },
  page: { flex: 1, backgroundColor: C.bg, borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  pageIn: { flexGrow: 1, width: '100%', maxWidth: 520, alignSelf: 'center', paddingTop: 12 },
  footer: { flexDirection: 'row', gap: 10, paddingTop: 10 },
  sheetTitle: { fontFamily: F.display, fontSize: 24, color: C.ink, letterSpacing: -0.3 },
  // confirm
  confirm: { width: '100%', maxWidth: 340, backgroundColor: C.sheet, borderRadius: 24, padding: 20, gap: 8 },
  confirmWide: { maxWidth: 400, backgroundColor: C.dialog, paddingVertical: 28, paddingHorizontal: 30 },
  confirmBody: { fontFamily: F.body, fontSize: 14.5, lineHeight: 21, color: C.soft, marginBottom: 8 },
  cfRow: { flexDirection: 'row', gap: 10 },
  cfBtn: { flex: 1, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cfCancel: { borderWidth: 1, borderColor: C.fieldLine, backgroundColor: C.field },
  cfCancelText: { fontFamily: F.semi, fontSize: 15, color: C.ink },
  cfOkText: { fontFamily: F.bold, fontSize: 15, color: '#2A0F08' },
  // switch + segments
  switch: { width: 50, height: 30, borderRadius: 99, padding: 3 },
  knob: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff', elevation: 2, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 2.5, shadowOffset: { width: 0, height: 2 } },
  // plain choices, month steps, the big number, lines
  pick: { maxWidth: '100%', minHeight: 44, justifyContent: 'center' },
  pickT: { fontFamily: F.body, color: C.mut },
  pickOn: { fontFamily: F.semi, color: C.ink },
  step: { flexDirection: 'row', alignItems: 'center', marginRight: -10 },
  stepT: { flex: 1, fontFamily: F.body, fontSize: 15, color: C.mut },
  stepBtn: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  hero: { flexDirection: 'row', alignItems: 'flex-end', gap: 16 },
  heroN: { fontFamily: F.display, fontSize: 112, lineHeight: 120, letterSpacing: -5.6, marginTop: -20, marginBottom: -20, paddingRight: 6, color: C.ink, includeFontPadding: false },
  heroT: { fontFamily: F.semi, fontSize: 20, lineHeight: 26, color: C.ink },
  heroS: { fontFamily: F.body, fontSize: 15, lineHeight: 20, color: C.mut },
  lineT: { fontFamily: F.body, fontSize: 14, color: C.mut, flexShrink: 1 },
  // add and edit windows: big text to type in, no boxes
  bigIn: { fontFamily: F.display, fontSize: 27, lineHeight: 34, letterSpacing: -0.8, minHeight: 40, padding: 0, margin: 0, color: C.ink },
  group: { marginTop: 26, gap: 12 },
  label: { fontFamily: F.body, fontSize: 13, color: C.mut },
  err: { fontFamily: F.body, fontSize: 14, color: C.danger, marginTop: 8 },
  main: { flexGrow: 1, flexShrink: 1, height: 54, maxHeight: 54, borderRadius: 16, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  mainT: { fontFamily: F.bold, fontSize: 16, color: C.on },
  quietDel: { height: 54, paddingRight: 18, paddingLeft: 4, alignItems: 'center', justifyContent: 'center' },
  quietDelT: { fontFamily: F.semi, fontSize: 16, color: C.danger },
});
