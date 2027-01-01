import React, { useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque/800ExtraBold';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { checkDay, loadState, update, useGrow } from './src/store';
import { back, closeAll, getNav, goTab, setNav, useNav, type Tab, plan } from './src/nav';
import { st as ui, ToastHost, useKeyboard, useReveal } from './src/ui';
import { C, F } from './src/theme';
import { EDGE, PAD, SIDEBAR, useBehind, useKeys, useRoomy, useWide } from './src/wide';
import Menu, { type OnScroll } from './src/Menu';
import Sidebar from './src/desk/Sidebar';
import BlocksWide from './src/desk/Blocks';
import Board from './src/desk/Board';
import HabitCards from './src/desk/Habits';
import ProgressWide from './src/desk/Progress';
import { BacklogWide, ProfileWide } from './src/desk/Profile';
import Today from './src/screens/Today';
import Win from './src/screens/Win';
import Projects from './src/screens/Projects';
import { OutreachSheet } from './src/screens/Goal';
import Blocks, { BlockSheet } from './src/screens/Blocks';
import { clean, focusOf } from './src/blockLogic';
import { setBlockAlerts, setFocusAlert } from './src/reminders';
import { FocusScreen, ProjectSheet, TaskSheet } from './src/screens/ProjectOverlays';
import Habits from './src/screens/Habits';
import Progress from './src/screens/Progress';
import Profile, { PhotoSheet } from './src/screens/Profile';
import { AccountAsk, Hello, seenHello } from './src/screens/Account';
import { startSync, useSync } from './src/sync';
import { HabitDetail, HabitSheet, Recap } from './src/screens/HabitOverlays';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function App() {
  const [fontsIn, fontsFailed] = useFonts({ BricolageGrotesque_800ExtraBold, DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, DMSans_700Bold });
  const fonts = fontsIn || !!fontsFailed; // without its fonts the app still opens
  const [loaded, setLoaded] = useState(false);
  const [hello, setHello] = useState(false); // desktop, the very first time
  const [stuck, setStuck] = useState(false), [tries, setTries] = useState(0); // the phone didn't hand over the saved tasks
  useEffect(() => {
    (async () => {
      const found = await loadState();
      setStuck(found === 'failed'); if (found === 'failed') return;
      await startSync(found).catch(() => {});
      if (!found && !(await seenHello())) setHello(true);
      setLoaded(true);
    })();
  }, [tries]);
  useEffect(() => { if (fonts && (loaded || stuck)) SplashScreen.hideAsync().catch(() => {}); }, [fonts, loaded, stuck]);
  if (fonts && stuck) return (
    <View style={a.failed}>
      <StatusBar style="light" />
      <Text style={a.failedT}>Grow couldn’t open your tasks.</Text>
      <Text style={[a.failedS, { textAlign: 'center' }]}>They are still saved on this device. If this stays, restart it.</Text>
      <View style={{ flexDirection: 'row', maxWidth: 260 }}><Pressable style={ui.main} onPress={() => setTries(tries + 1)} accessibilityRole="button"><Text style={ui.mainT}>Try again</Text></Pressable></View>
    </View>
  );
  if (!fonts || !loaded) return null;
  return (
    <SafeAreaProvider style={{ backgroundColor: C.bg }}>
      <StatusBar style="light" />
      <Safe>{hello ? <First done={() => setHello(false)} /> : <Main />}</Safe>
    </SafeAreaProvider>
  );
}

function First({ done }: { done: () => void }) {
  const wide = useWide(), sync = useSync(), skip = !wide || sync.on;
  useEffect(() => { if (skip) done(); }, [skip]);
  return skip ? null : <Hello done={done} />;
}

// If a screen ever fails, offer a way back instead of a blank app
class Safe extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={a.failed}>
        <Text style={a.failedT}>Something went wrong.</Text>
        <Text style={a.failedS}>Your data is safe on this device.</Text>
        <Pressable style={ui.main} onPress={() => { closeAll(); this.setState({ failed: false }); }} accessibilityRole="button"><Text style={[ui.mainT, { paddingHorizontal: 40 }]}>Back to Today</Text></Pressable>
      </View>
    );
  }
}

function Main() {
  const ins = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { s } = useGrow();
  const nav = useNav();
  const kb = useKeyboard();
  const scroll = useRef<ScrollViewInstance>(null), onScroll = useReveal(scroll, kb);
  const menu: OnScroll = useRef(null), seen = useRef({ y: 0, all: 0, box: 0 }); // tells the menu how far the page is scrolled
  const tell = (x: Partial<typeof seen.current>) => { Object.assign(seen.current, x); menu.current?.(seen.current.y, seen.current.all - seen.current.box); };
  const sheet = !!(nav.sheet || nav.task || nav.project || nav.block || nav.outreach || nav.photo || nav.ask), covered = sheet || !!nav.detail; // a sheet is on top: screen readers skip what's behind
  const typing = kb > 0 && !covered;
  const wide = useWide(), roomy = useRoomy();
  useBehind(['page', 'menu'], (wide ? sheet : covered) || nav.win || !!nav.recap || !!focusOf(s)); // on desktop a habit is a page, not a window
  useKeys((k) => {
    if (nav.win || focusOf(s)) return; // those screens have their own keys
    if (k === 'Escape') return back();
    if (k.toLowerCase() !== 'n' || covered || nav.recap) return;
    if (nav.tab === 'projects' && s.projects.items.length) { setNav(getNav().picker ? { project: { id: null } } : { ...(wide ? { plist: 'today' } : null), task: { id: null } }); return true; }
    if (nav.tab === 'blocks') { setNav({ block: { id: null, ...(wide ? plan : null) } }); return true; }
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
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [nav.tabVisit, nav.settings, nav.picker, nav.backlog, nav.pview, wide && nav.detail, s.settings.blockView]);
  // a tab switched off while on it
  const hidden = nav.tab !== 'today' && nav.tab !== 'profile' && !s.settings[nav.tab];
  useEffect(() => { if (hidden) goTab('today'); }, [hidden]);
  // the Backlog has its own page on desktop, and is part of Profile in a small window
  const moved = wide ? nav.tab === 'profile' && nav.backlog : nav.tab === 'backlog';
  useEffect(() => { if (moved) { goTab(wide ? 'backlog' : 'profile'); if (!wide) setNav({ backlog: true }); } }, [moved]);
  // Focus ended some other way (its tab switched off, its task deleted elsewhere): let go of it, and its alert
  const focusing = !!focusOf(s), left = !focusing && !!s.projects.focus;
  useEffect(() => { if (left) update((x) => { x.projects.focus = null; }); }, [left]);
  useEffect(() => { if (!focusing) setFocusAlert(null); }, [focusing]);
  // phone: "Tell me when one starts"
  const alerts = JSON.stringify(s.settings.blocks && s.settings.blockAlert ? clean(s, s.blocks.filter((b) => !b.d)) : []);
  useEffect(() => { setBlockAlerts(JSON.parse(alerts)); }, [alerts]);

  const tabs = (['today', 'blocks', 'projects', 'habits', 'garden', 'backlog', 'profile'] as Tab[]).filter((t) => (t === 'today' ? true : t === 'profile' ? wide : s.settings[t] && (wide || t !== 'backlog'))); // on the phone, Profile opens from Today's corner
  const bar = wide || tabs.length > 1; // with only Today there's nowhere to go
  const navH = wide || !bar ? 24 + (wide ? 0 : ins.bottom) : 80 + ins.bottom;
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* ends above the keyboard; the bottom bar hides while you type */}
      <ScrollView nativeID="page" ref={scroll} onScroll={(e) => { onScroll(e); tell({ y: e.nativeEvent.contentOffset.y }); }} onContentSizeChange={(_w, all) => tell({ all })} onLayout={(e) => tell({ box: e.nativeEvent.layout.height })} scrollEventThrottle={16} style={[{ flex: 1, marginBottom: typing ? kb : 0 }, wide && [a.panel, s.settings.hideMenu && { marginLeft: EDGE }]]} importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}
        contentContainerStyle={wide ? a.page : { ...(roomy ? a.column : null), paddingTop: 30 + ins.top, paddingHorizontal: 24, paddingBottom: 32 + (typing ? 0 : navH) }}>
        {nav.tab === 'today' && <Today height={height} />}
        {nav.tab === 'blocks' && (wide ? <BlocksWide height={height} /> : <Blocks height={height} />)}
        {nav.tab === 'projects' && (wide ? <Board height={height} /> : <Projects height={height} />)}
        {nav.tab === 'habits' && (wide ? <HabitCards /> : <Habits />)}
        {nav.tab === 'garden' && (wide ? <ProgressWide height={height} /> : <Progress height={height} />)}
        {nav.tab === 'backlog' && wide && <BacklogWide />}
        {nav.tab === 'profile' && (wide ? <ProfileWide /> : <Profile />)}
      </ScrollView>

      {/* what scrolls up stays out of the clock and battery icons */}
      <View pointerEvents="none" style={[a.top, { height: ins.top }]} />

      {wide ? <Sidebar tabs={tabs} covered={covered} /> : !typing && bar && <Menu tabs={tabs} covered={covered} scroll={menu} />}

      <ToastHost bottom={(kb || navH) + 14} />
      <Win open={nav.win} />
      <HabitDetail />
      <HabitSheet />
      <Recap />
      <TaskSheet />
      <ProjectSheet />
      <BlockSheet />
      <OutreachSheet />
      <FocusScreen />
      <PhotoSheet />
      <AccountAsk />
    </View>
  );
}

const a = StyleSheet.create({
  column: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  // desktop: the page on a panel next to the menu
  panel: { backgroundColor: C.panel, borderRadius: 22, marginLeft: SIDEBAR, marginTop: EDGE, marginRight: EDGE, marginBottom: EDGE },
  page: { flexGrow: 1, width: '100%', alignSelf: 'center', maxWidth: 1800, paddingTop: 34, paddingBottom: 40, paddingHorizontal: PAD },
  failed: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, backgroundColor: C.bg },
  failedT: { fontFamily: F.display, fontSize: 28, letterSpacing: -0.8, color: C.ink },
  failedS: { fontFamily: F.body, fontSize: 15, color: C.mut, marginTop: 8, marginBottom: 28 },
  top: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: C.bg },
});

if (Platform.OS === 'web') {
  // web preview only: dark page behind the app
  (globalThis as any).document?.documentElement?.style?.setProperty('background', C.bg);
}
