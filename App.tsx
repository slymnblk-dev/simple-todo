import React, { useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque/800ExtraBold';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import Svg, { Path } from 'react-native-svg';
import { checkDay, loadState, useGrow } from './src/store';
import { back, getNav, goTab, setNav, useNav, type Tab } from './src/nav';
import { ToastHost, useKeyboard, useReveal } from './src/ui';
import { C, ICON } from './src/theme';
import { END, RAIL, SIDE, useKeys, useRoomy, useWide } from './src/wide';
import Today from './src/screens/Today';
import Win from './src/screens/Win';
import Projects from './src/screens/Projects';
import { FocusScreen, ProjectSheet, TaskSheet } from './src/screens/ProjectOverlays';
import Habits from './src/screens/Habits';
import Garden from './src/screens/Garden';
import Profile from './src/screens/Profile';
import { HabitDetail, HabitSheet, Recap } from './src/screens/HabitOverlays';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function App() {
  const [fonts] = useFonts({ BricolageGrotesque_800ExtraBold, DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, DMSans_700Bold });
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { loadState().then(() => setLoaded(true)); }, []);
  useEffect(() => { if (fonts && loaded) SplashScreen.hideAsync().catch(() => {}); }, [fonts, loaded]);
  if (!fonts || !loaded) return null;
  return (
    <SafeAreaProvider style={{ backgroundColor: C.bg }}>
      <StatusBar style="light" />
      <Main />
    </SafeAreaProvider>
  );
}

function Main() {
  const ins = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { s } = useGrow();
  const nav = useNav();
  const kb = useKeyboard();
  const scroll = useRef<ScrollViewInstance>(null), onScroll = useReveal(scroll, kb);
  const covered = !!(nav.sheet || nav.detail || nav.task || nav.project); // a sheet is on top: screen readers skip what's behind
  const typing = kb > 0 && !covered;
  const wide = useWide(), roomy = useRoomy();
  useKeys((k) => {
    if (nav.win || (s.settings.projects && s.projects.focus)) return; // those screens have their own keys
    if (k === 'Escape') return back();
    if (k.toLowerCase() !== 'n' || covered || nav.recap) return;
    if (nav.tab === 'projects' && s.projects.items.length) { setNav(getNav().picker ? { project: { id: null } } : { task: { id: null } }); return true; }
    if (nav.tab === 'habits') { setNav({ sheet: { id: null } }); return true; }
  });

  // Android back button
  useEffect(() => { const sub = BackHandler.addEventListener('hardwareBackPress', back); return () => sub.remove(); }, []);
  // new day at midnight, or when the app comes back
  useEffect(() => {
    const sub = AppState.addEventListener('change', (v) => { if (v === 'active') checkDay(); });
    const iv = setInterval(checkDay, 30e3);
    return () => { sub.remove(); clearInterval(iv); };
  }, []);
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [nav.tabVisit, nav.settings, nav.picker, nav.backlog, wide && nav.detail]);
  // a tab switched off while on it
  useEffect(() => { if ((!s.settings.habits && nav.tab === 'habits') || (!s.settings.garden && nav.tab === 'garden') || (!s.settings.projects && nav.tab === 'projects')) goTab('today'); }, [s.settings.habits, s.settings.garden, s.settings.projects]);

  const tabs = (['today', 'projects', 'habits', 'garden', 'profile'] as Tab[]).filter((t) => (t === 'today' || t === 'profile' ? true : s.settings[t]));
  const navH = wide ? 24 : 72 + ins.bottom;
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* ends above the keyboard; the bottom bar hides while you type */}
      <ScrollView ref={scroll} onScroll={onScroll} scrollEventThrottle={16} style={{ flex: 1, marginBottom: typing ? kb : 0, marginLeft: wide ? RAIL : 0 }} importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}
        contentContainerStyle={wide ? a.page : { ...(roomy ? a.column : null), paddingTop: 30 + ins.top, paddingHorizontal: 24, paddingBottom: 32 + (typing ? 0 : navH) }}>
        {nav.tab === 'today' && <Today height={height} />}
        {nav.tab === 'projects' && <Projects height={height} />}
        {nav.tab === 'habits' && <Habits />}
        {nav.tab === 'garden' && <Garden height={height} />}
        {nav.tab === 'profile' && <Profile />}
      </ScrollView>

      {/* what scrolls up stays out of the clock and battery icons */}
      <View pointerEvents="none" style={[a.top, { height: ins.top }]} />

      {!typing && (
        <View importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'} style={wide ? a.rail : [a.nav, roomy && a.navRoomy, { paddingBottom: 10 + ins.bottom }]}>
          {tabs.map((t) => {
            const on = nav.tab === t;
            return (
              <Pressable key={t} style={wide ? [a.railBtn, t === 'profile' && { marginTop: 'auto' }] : a.navBtn} onPress={() => goTab(t)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t[0].toUpperCase() + t.slice(1)}>
                <Svg width={wide ? 24 : 22} height={wide ? 24 : 22} viewBox="0 0 24 24" fill="none">
                  <Path d={ICON[t]} stroke={on ? C.ink : C.mut} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
                <View style={[a.dot, on && { backgroundColor: C.ink }]} />
              </Pressable>
            );
          })}
        </View>
      )}

      <ToastHost bottom={(kb || navH) + 14} />
      <Win open={nav.win} />
      <HabitDetail />
      <HabitSheet />
      <Recap />
      <TaskSheet />
      <ProjectSheet />
      <FocusScreen />
    </View>
  );
}

const a = StyleSheet.create({
  // desktop: a slim row of icons on the left, one roomy page next to it
  column: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  navRoomy: { justifyContent: 'center', paddingHorizontal: '25%' },
  page: { flexGrow: 1, width: '100%', alignSelf: 'center', maxWidth: 1500, paddingTop: 40, paddingBottom: 56, paddingLeft: SIDE, paddingRight: END },
  rail: { position: 'absolute', left: 0, top: 0, bottom: 0, width: RAIL, paddingVertical: 28, alignItems: 'center', gap: 14 },
  railBtn: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center', gap: 6 },
  top: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: C.bg },
  nav: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-around', paddingTop: 8, paddingHorizontal: 10, backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.line },
  navBtn: { flex: 1, height: 54, alignItems: 'center', justifyContent: 'center', gap: 7 },
  dot: { width: 5, height: 5, borderRadius: 99, backgroundColor: 'transparent' },
});

if (Platform.OS === 'web') {
  // web preview only: dark page behind the app
  (globalThis as any).document?.documentElement?.style?.setProperty('background', C.bg);
}
