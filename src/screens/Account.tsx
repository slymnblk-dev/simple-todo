// Account: the rows in Settings, the questions before signing out or deleting, and the first screen on a computer
import React, { useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { deleteAccount, signIn, signOut, useSync, warmUp } from '../sync';
import { setNav, useNav } from '../nav';
import { Plant } from '../Plant';
import { Confirm, st as ui, ToastHost } from '../ui';
import { C, F } from '../theme';
import { EDGE, WEB } from '../wide';

const HERE = WEB ? 'computer' : 'phone', THERE = WEB ? 'phone' : 'computer';
const SAY = { synced: 'Just now', syncing: 'Syncing…', offline: 'Waiting for internet', trouble: 'Trying again soon' };

export function AccountRows() {
  const v = useSync();
  useEffect(() => { if (!v.on && WEB) warmUp(); }, [v.on]);
  if (!v.on) return (
    <View style={a.row}>
      <Text style={a.name}>{`Sync with your ${THERE}`}</Text>
      <Pressable style={a.in} onPress={signIn} disabled={v.busy} accessibilityRole="button" accessibilityLabel="Sign in with Google"><Text style={[a.inT, v.busy && { color: C.mut }]}>{v.busy ? 'One moment…' : 'Sign in'}</Text></Pressable>
    </View>
  );
  return (
    <View>
      <View style={a.row}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={a.name}>{`Synced with your ${THERE}`}</Text>
          {v.email ? <Text style={a.mail} numberOfLines={1} ellipsizeMode="middle">{v.email}</Text> : null}
        </View>
        <Text style={a.say} accessibilityLiveRegion="polite">{SAY[v.state]}</Text>
      </View>
      <View style={a.links}>
        <Pressable style={a.link} disabled={v.busy} onPress={() => setNav({ ask: 'out' })} accessibilityRole="button"><Text style={a.out}>{v.busy ? 'One moment…' : 'Sign out'}</Text></Pressable>
        <Pressable style={a.link} disabled={v.busy} onPress={() => setNav({ ask: 'delete' })} accessibilityRole="button"><Text style={a.del}>Delete account</Text></Pressable>
      </View>
    </View>
  );
}

export function AccountAsk() {
  const { ask } = useNav(), v = useSync(), close = () => setNav({ ask: null });
  const go = (fn: () => void) => () => { close(); fn(); };
  if (!ask) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 30 }]} accessibilityViewIsModal>
      {ask === 'delete'
        ? <Confirm open title="Delete your account?" body={`Your synced tasks are deleted for good and syncing stops everywhere. What’s on this ${HERE} stays on it.`} ok="Delete" onOk={go(deleteAccount)} onCancel={close} />
        : WEB
          ? <Confirm open title="Sign out" body={`Remove your tasks from this computer too? They stay in your account.${v.waiting ? ' Your last changes haven’t been sent yet and would be lost.' : ''}`} ok="Remove" onOk={go(() => signOut(true))} no={{ label: 'Keep them', onPress: go(() => signOut(false)) }} onCancel={close} />
          : <Confirm open calm title="Sign out?" body="Your tasks stay on this phone. New changes stop syncing." ok="Sign out" onOk={go(() => signOut(false))} onCancel={close} />}
    </View>
  );
}

const SEEN = 'grow.hello';
export const seenHello = async () => { try { return !!(await AsyncStorage.getItem(SEEN)); } catch (e) { return true; } };
export function Hello({ done }: { done: () => void }) {
  const v = useSync();
  useEffect(warmUp, []);
  const skip = () => { AsyncStorage.setItem(SEEN, '1').catch(() => {}); done(); };
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}><View style={a.hello}>
      <Plant leaves={1} fruits={[]} width={220} />
      <View style={{ width: 430 }}>
        <Text style={a.grow} accessibilityRole="header">Grow</Text>
        <Text style={a.why}>Sign in to see the same tasks on your phone and your computer.</Text>
        <Pressable style={[ui.main, a.google]} onPress={signIn} disabled={v.busy} accessibilityRole="button"><Text style={ui.mainT}>{v.busy ? 'One moment…' : 'Continue with Google'}</Text></Pressable>
        <Pressable style={a.skip} onPress={skip} accessibilityRole="button"><Text style={a.skipT}>Use without an account</Text></Pressable>
      </View>
      <ToastHost bottom={38} />
    </View></View>
  );
}

const a = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, minHeight: 54, paddingVertical: 8 },
  name: { fontFamily: F.medium, fontSize: 17, color: C.ink },
  mail: { fontFamily: F.body, fontSize: 14, color: C.mut },
  say: { fontFamily: F.body, fontSize: 15, color: C.mut },
  in: { height: 44, paddingLeft: 14, justifyContent: 'center' },
  inT: { fontFamily: F.semi, fontSize: 15, color: C.green },
  links: { flexDirection: 'row', gap: 26 },
  link: { minHeight: 48, justifyContent: 'center' },
  out: { fontFamily: F.medium, fontSize: 15, color: C.mut },
  del: { fontFamily: F.medium, fontSize: 15, color: C.danger },
  hello: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 130, margin: EDGE, borderRadius: 22, backgroundColor: C.panel },
  grow: { fontFamily: F.display, fontSize: 96, lineHeight: 104, letterSpacing: -4.4, color: C.ink },
  why: { fontFamily: F.body, fontSize: 21, lineHeight: 30, color: C.mut, marginTop: 22, marginBottom: 40 },
  google: { flexGrow: 0, width: '100%', height: 58, maxHeight: 58 },
  skip: { height: 48, marginTop: 10, alignItems: 'center', justifyContent: 'center' },
  skipT: { fontFamily: F.medium, fontSize: 15.5, color: C.mut },
});
