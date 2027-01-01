import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { backlogWaiting, fmtLong, stats } from '../logic';
import { useGrow } from '../store';
import { goTab, setNav } from '../nav';
import { play } from '../feedback';
import { C, F } from '../theme';
import { useKeys, useWide } from '../wide';

// "Day won." — full screen, the sun rises, the lines follow one by one
export default function Win({ open }: { open: boolean }) {
  const { s, today } = useGrow(), wide = useWide();
  useKeys((k) => { if (k === 'Enter' || k === 'Escape') { setNav({ win: false }); return true; } }, open);
  const anims = useRef([0, 1, 2, 3, 4].map(() => new Animated.Value(0))).current;
  useEffect(() => {
    if (!open) return;
    anims.forEach((a) => a.setValue(0));
    Animated.stagger(80, anims.map((a) => Animated.timing(a, { toValue: 1, duration: 600, easing: Easing.bezier(0.2, 1.2, 0.3, 1), useNativeDriver: true }))).start();
    play('win');
  }, [open]);
  if (!open) return null;
  const st = stats(s, today), bonusMode = s.settings.backlog, waiting = backlogWaiting(s);
  const rise = (i: number) => ({ opacity: anims[i], transform: [{ translateY: anims[i].interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] });
  const close = (then?: () => void) => { setNav({ win: false }); then && setTimeout(then, 50); };

  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={() => close()}>
      <View style={w.wrap}>
        <View style={StyleSheet.absoluteFill}><Svg width="100%" height="100%">
          <Defs>
            <RadialGradient id="g" cx="50%" cy="28%" rx="110%" ry="60%" fx="50%" fy="28%">
              <Stop offset="0" stopColor="#2D5A3C" />
              <Stop offset="0.55" stopColor="#13261A" />
              <Stop offset="1" stopColor="#0A130E" />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#g)" />
        </Svg></View>
        <Animated.View style={rise(0)}>
          <Svg width={wide ? 230 : 170} height={wide ? 230 : 170} viewBox="0 0 100 100">
            <Circle cx={50} cy={50} r={46} fill="#E9A23B" opacity={0.12} />
            <Circle cx={50} cy={50} r={36} fill="#E9A23B" opacity={0.22} />
            <Circle cx={50} cy={50} r={24} fill="#E9A23B" />
          </Svg>
        </Animated.View>
        <Animated.Text style={[w.date, rise(1)]}>{`${fmtLong(today)} · 3 of 3`}</Animated.Text>
        <Animated.Text style={[w.title, wide && { fontSize: 128, lineHeight: 134, letterSpacing: -5 }, rise(2)]}>Day won.</Animated.Text>
        <Animated.Text style={[w.sub, wide && { fontSize: 20, lineHeight: 28, maxWidth: 640 }, rise(3)]}>{st.cur > 1 ? `Your plant reached the sun. That’s ${st.cur} days in a row.` : 'Your plant reached the sun. First day of a new streak.'}</Animated.Text>
        <Animated.View style={[rise(4), { alignItems: 'center', gap: 14, alignSelf: 'stretch' }, wide && { alignSelf: 'center', width: 320, marginTop: 20 }]}>
          {bonusMode ? (
            <>
              <Pressable accessibilityRole="button" style={w.btn} onPress={() => close()}><Text style={w.btnText}>Done for today</Text></Pressable>
              <Pressable accessibilityRole="button" style={{ padding: 10 }} onPress={() => close(() => { goTab('today'); if (!waiting) setNav({ bonusFocus: Date.now() }); })}>
                <Text style={w.back}>{waiting ? `See your backlog · ${waiting} waiting` : 'Add to your backlog'}</Text>
              </Pressable>
            </>
          ) : (
            <>
              {s.settings.garden ? (
                <>
                  <Pressable accessibilityRole="button" style={w.btn} onPress={() => close(() => goTab('garden'))}><Text style={w.btnText}>See it in your garden</Text></Pressable>
                  <Pressable accessibilityRole="button" onPress={() => close()} style={{ padding: 10 }}><Text style={w.back}>Back to today</Text></Pressable>
                </>
              ) : <Pressable accessibilityRole="button" style={w.btn} onPress={() => close()}><Text style={w.btnText}>Back to today</Text></Pressable>}
            </>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

const w = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 32, backgroundColor: '#0A130E' },
  date: { fontFamily: F.medium, fontSize: 13, color: '#B9C7BC', marginTop: 4 },
  title: { fontFamily: F.display, fontSize: 68, lineHeight: 70, marginVertical: -3, letterSpacing: -2.7, color: '#F3F5EF', textAlign: 'center' },
  sub: { fontFamily: F.body, fontSize: 16, lineHeight: 22, color: '#D6E0D0', maxWidth: 270, textAlign: 'center' },
  btn: { marginTop: 34, height: 54, alignSelf: 'stretch', borderRadius: 16, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontFamily: F.bold, fontSize: 16, color: '#17261D' },
  back: { fontFamily: F.body, fontSize: 15, color: '#B9C7BC' },
});
