// Local notifications: morning plan, evening review, and "time's up" for Focus.
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { Settings } from './logic';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

// Returns false when the phone blocks notifications (the caller then turns the switches off)
let queue: Promise<unknown> = Promise.resolve(); // one change at a time: quick switching would schedule a reminder twice
export function syncReminders(st: Settings): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(true);
  const run = queue.then(() => schedule(st));
  queue = run;
  return run;
}
async function schedule(st: Settings): Promise<boolean> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!st.morning && !st.evening) return true;
    await Notifications.setNotificationChannelAsync('reminders', { name: 'Reminders', importance: Notifications.AndroidImportance.DEFAULT });
    const perm = await Notifications.requestPermissionsAsync();
    if (!perm.granted) return false;
    const daily = (hour: number, minute: number) => ({ type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: 'reminders' } as const);
    if (st.morning) {
      const [h, m] = st.time.split(':').map(Number);
      await Notifications.scheduleNotificationAsync({ content: { title: 'Name your three', body: 'What would make today a win?' }, trigger: daily(h, m) });
    }
    if (st.evening) await Notifications.scheduleNotificationAsync({ content: { title: 'How did your three go?', body: 'Tick off what you finished.' }, trigger: daily(20, 30) });
    return true;
  } catch (e) {
    return true;
  }
}

// "Time's up" uses Android's alarm clock, because phones delay normal alerts to save battery.
// Asks for permission the first time only; after a no, Focus simply works without the alert.
const FOCUS = 'grow-focus';
export function setFocusAlert(alert: { at: number; title: string } | null) {
  if (Platform.OS === 'web') return;
  queue = queue.then(async () => {
    await Notifications.cancelScheduledNotificationAsync(FOCUS);
    if (!alert) { await Notifications.dismissNotificationAsync(FOCUS); return; }
    await Notifications.setNotificationChannelAsync(FOCUS, { name: 'Focus timer', importance: Notifications.AndroidImportance.HIGH });
    let perm = await Notifications.getPermissionsAsync();
    if (!perm.granted && perm.status === 'undetermined') perm = await Notifications.requestPermissionsAsync();
    if (!perm.granted || alert.at <= Date.now()) return;
    await Notifications.scheduleNotificationAsync({
      identifier: FOCUS, content: { title: alert.title, body: 'Time’s up. Finish when you’re ready.', sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: alert.at, channelId: FOCUS, delivery: 'alarmClock' },
    });
  }).catch(() => {});
}
