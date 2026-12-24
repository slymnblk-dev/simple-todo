import React, { useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { C, F, ICON } from './theme';
import { useRoomy } from './wide';

/* ───────── Icons ───────── */
export function Ico({ d, size = 22, color = C.ink, w = 1.8, box = 24 }: { d: string; size?: number; color?: string; w?: number; box?: number }) {
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${box} ${box}`} fill="none">
      <Path d={d} stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
// A dashed circle outline (SVG, so it looks the same on every Android version)
export function DashRing({ size, color, w = 1.5, dash = '3 3.5' }: { size: number; color: string; w?: number; dash?: string }) {
  return (
    <Svg width={size} height={size} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Circle cx={size / 2} cy={size / 2} r={size / 2 - w / 2} fill="none" stroke={color} strokeWidth={w} strokeDasharray={dash} />
    </Svg>
  );
}
// Text fields wrap onto more lines instead of scrolling sideways; Return still means "done" (no line breaks)
export const WRAP = {
  multiline: true, scrollEnabled: false, submitBehavior: 'blurAndSubmit' as const, returnKeyType: 'done' as const, textAlignVertical: 'top' as const,
  ...(Platform.OS === 'web' ? { blurOnSubmit: true } : {}), // the web preview only knows the older prop
};
export const oneLine = (v: string) => v.replace(/\n/g, ' ');
export const Check = ({ size = 16, color = C.on, w = 2.4 }: { size?: number; color?: string; w?: number }) => <Ico d={ICON.check} size={size} color={color} w={w} box={16} />;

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
  const a = useRef(new Animated.Value(0)).current, wide = useRoomy();
  useEffect(() => { toastSet = setT; return () => { toastSet = null; }; }, []);
  useEffect(() => { if (t) { a.setValue(0); Animated.spring(a, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 8 }).start(); } }, [t?.id]);
  if (!t) return null;
  return (
    <Animated.View pointerEvents="box-none" style={[st.toast, wide && st.toastWide, { bottom, opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }, !t.undo && st.toastPlain]}>
      <Text style={st.toastText} numberOfLines={3}>{t.msg}</Text>
      {t.undo ? <Pressable style={st.toastBtn} onPress={() => { const f = t.undo; hideToast(); f && f(); }}><Text style={st.toastBtnText}>Undo</Text></Pressable> : null}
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
export function Sheet({ open, onClose, children, tall, footer, overlay, asking }: { open: boolean; onClose: () => void; children: React.ReactNode; tall?: boolean; footer?: React.ReactNode; overlay?: React.ReactNode; asking?: boolean }) {
  const ins = useSafeAreaInsets(), kb = useKeyboard(), wide = useRoomy();
  const y = useRef(new Animated.Value(600)).current, fade = useRef(new Animated.Value(0)).current, lift = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(open);
  const scroll = useRef<ScrollViewInstance>(null), onScroll = useReveal(scroll, shown ? kb : 0);
  const closeRef = useRef(onClose); closeRef.current = onClose;
  useEffect(() => {
    if (open) {
      setShown(true); y.setValue(wide ? 24 : 600);
      Animated.timing(y, { toValue: 0, duration: 380, easing: Easing.bezier(0.2, 0.9, 0.2, 1), useNativeDriver: true }).start();
      Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    } else if (shown) {
      Keyboard.dismiss();
      Animated.timing(fade, { toValue: 0, duration: 220, useNativeDriver: true }).start();
      Animated.timing(y, { toValue: wide ? 24 : 700, duration: 220, useNativeDriver: true }).start(({ finished }) => { if (finished) setShown(false); });
    }
  }, [open]);
  useEffect(() => { Animated.timing(lift, { toValue: kb, duration: 140, useNativeDriver: false }).start(); }, [kb]);
  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { closeRef.current(); return true; });
    return () => sub.remove();
  }, [open]);
  if (!shown) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 20 }]} pointerEvents={open ? 'auto' : 'none'} accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}><Pressable style={[st.scrim, wide && { backgroundColor: 'rgba(8,14,10,0.72)' }]} onPress={onClose} accessibilityLabel="Close" /></Animated.View>
      <Animated.View style={[st.sheetRoom, wide && st.dialogRoom, { paddingTop: ins.top + 12, paddingBottom: lift }]} pointerEvents="box-none" importantForAccessibility={asking ? 'no-hide-descendants' : 'auto'}>
        <Animated.View style={[st.sheet, tall && { flex: 1 }, wide && [st.dialog, { opacity: fade }], { transform: [{ translateY: y }] }]}>
          {wide ? null : <View style={st.grip} />}
          <ScrollView ref={scroll} onScroll={onScroll} scrollEventThrottle={16} style={{ flexGrow: tall ? 1 : 0, flexShrink: 1 }} contentContainerStyle={{ gap: 12, paddingBottom: footer ? 12 : 24 + ins.bottom }}
            keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{children}</ScrollView>
          {footer ? <View style={[st.footer, wide && { borderTopWidth: 0, marginHorizontal: -28, paddingHorizontal: 28, paddingTop: 10 }, { paddingBottom: (wide ? 26 : 14) + (kb ? 0 : ins.bottom) }]}>{footer}</View> : null}
        </Animated.View>
      </Animated.View>
      {overlay}
    </View>
  );
}
export function SheetHead({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <View style={st.sheetHead}>
      <Text style={st.sheetTitle}>{title}</Text>
      <Pressable style={st.sheetX} onPress={onClose} accessibilityLabel="Close"><Ico d={ICON.close} size={16} w={2} /></Pressable>
    </View>
  );
}

/* ───────── Confirm ───────── */
export function Confirm({ open, title, body, ok, onOk, onCancel }: { open: boolean; title: string; body: string; ok: string; onOk: () => void; onCancel: () => void }) {
  useEffect(() => { if (open) Keyboard.dismiss(); }, [open]);
  if (!open) return null;
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={[st.scrim, st.center]} onPress={onCancel}>
        <Pressable style={st.confirm} onPress={() => {}}>
          <Text style={[st.sheetTitle, { fontSize: 21 }]}>{title}</Text>
          <Text style={st.confirmBody}>{body}</Text>
          <View style={st.cfRow}>
            <Pressable style={[st.cfBtn, st.cfCancel]} onPress={onCancel}><Text style={st.cfCancelText}>Cancel</Text></Pressable>
            <Pressable style={[st.cfBtn, { backgroundColor: C.danger }]} onPress={onOk}><Text style={st.cfOkText}>{ok}</Text></Pressable>
          </View>
        </Pressable>
      </Pressable>
    </View>
  );
}

/* ───────── Controls ───────── */
export function Switch({ on, onPress, label }: { on: boolean; onPress: () => void; label: string }) {
  const x = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => { Animated.spring(x, { toValue: on ? 1 : 0, useNativeDriver: false, speed: 16, bounciness: 9 }).start(); }, [on]);
  return (
    <Pressable onPress={onPress} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={label}
      style={[st.switch, { backgroundColor: on ? C.green : C.switchOff }]}>
      <Animated.View style={[st.knob, { transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) }] }]} />
    </Pressable>
  );
}
export function Seg<T extends string | number>({ value, options, onChange, wide, style }: { value: T; options: [T, string][]; onChange: (v: T) => void; wide?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[st.seg, style]} accessibilityRole="radiogroup">
      {options.map(([v, label]) => {
        const on = v === value;
        return (
          <Pressable key={String(v)} onPress={() => onChange(v)} accessibilityRole="radio" accessibilityState={{ checked: on }}
            style={[st.segBtn, wide && { flex: 1, height: 40, paddingHorizontal: 4 }, on && st.segOn]}>
            <Text style={[st.segText, on && st.segTextOn]}>{label}</Text>
          </Pressable>
        );
      })}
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
  toastWide: { left: undefined, right: undefined, alignSelf: 'center', minWidth: 300, maxWidth: 460 },
  toastPlain: { paddingVertical: 14, paddingHorizontal: 16 },
  toastText: { flex: 1, fontFamily: F.body, fontSize: 14, color: C.toastText },
  toastBtn: { height: 40, paddingHorizontal: 14, borderRadius: 12, backgroundColor: C.toastBtn, justifyContent: 'center' },
  toastBtnText: { fontFamily: F.bold, fontSize: 14, color: C.toastBtnText },
  // sheets
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(8,14,10,0.5)' },
  center: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  sheetRoom: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end' },
  dialogRoom: { justifyContent: 'center', alignItems: 'center' },
  dialog: { width: 500, borderRadius: 28, paddingTop: 26, paddingHorizontal: 28, overflow: 'hidden' },
  sheet: { flexShrink: 1, minHeight: 0, backgroundColor: C.sheet, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 10, paddingHorizontal: 20 },
  grip: { width: 40, height: 4, borderRadius: 99, backgroundColor: C.fieldLine, alignSelf: 'center', marginBottom: 12 },
  footer: { flexDirection: 'row', gap: 10, marginHorizontal: -20, paddingHorizontal: 20, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.fieldLine, backgroundColor: C.sheet },
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sheetTitle: { fontFamily: F.display, fontSize: 24, color: C.ink, letterSpacing: -0.3 },
  sheetX: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, borderColor: C.fieldLine, backgroundColor: C.field, alignItems: 'center', justifyContent: 'center' },
  // confirm
  confirm: { width: '100%', maxWidth: 340, backgroundColor: C.sheet, borderRadius: 24, padding: 20, gap: 8 },
  confirmBody: { fontFamily: F.body, fontSize: 14.5, lineHeight: 21, color: C.soft, marginBottom: 8 },
  cfRow: { flexDirection: 'row', gap: 10 },
  cfBtn: { flex: 1, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cfCancel: { borderWidth: 1, borderColor: C.fieldLine, backgroundColor: C.field },
  cfCancelText: { fontFamily: F.semi, fontSize: 15, color: C.ink },
  cfOkText: { fontFamily: F.bold, fontSize: 15, color: '#2A0F08' },
  // switch + segments
  switch: { width: 50, height: 30, borderRadius: 99, padding: 3 },
  knob: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff', elevation: 2, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 2.5, shadowOffset: { width: 0, height: 2 } },
  seg: { flexDirection: 'row', padding: 3, borderRadius: 12, backgroundColor: C.chip, gap: 2 },
  segBtn: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.segOn },
  segText: { fontFamily: F.medium, fontSize: 13, color: C.soft },
  segTextOn: { fontFamily: F.bold, color: C.ink },
});
