// Chimes and taps. Sound and haptics are always on.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const SOURCES = {
  leaf1: require('../assets/sounds/leaf1.wav'),
  leaf2: require('../assets/sounds/leaf2.wav'),
  leaf3: require('../assets/sounds/leaf3.wav'),
  win: require('../assets/sounds/win.wav'),
  bonus1: require('../assets/sounds/bonus1.wav'),
  bonus2: require('../assets/sounds/bonus2.wav'),
  bonus3: require('../assets/sounds/bonus3.wav'),
  badge: require('../assets/sounds/badge.wav'),
  habit: require('../assets/sounds/habit.wav'),
  step: require('../assets/sounds/step.wav'),
  recap: require('../assets/sounds/recap.wav'),
};
export type Sound = keyof typeof SOURCES;

const players: Partial<Record<Sound, AudioPlayer>> = {};
let ready = false;
function init() {
  if (ready) return; ready = true;
  // mix with other audio and respect the phone's silent switch
  setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
}

export function play(name: Sound) {
  try {
    init();
    let p = players[name];
    if (!p) { p = createAudioPlayer(SOURCES[name]); players[name] = p; }
    p.seekTo(0).catch?.(() => {});
    p.play();
  } catch (e) {}
}

export function tap(kind: 'light' | 'tick' | 'win') {
  if (Platform.OS === 'web') return;
  try {
    const p = kind === 'win' ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : kind === 'tick' ? Haptics.selectionAsync() : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    p.catch(() => {});
  } catch (e) {}
}
