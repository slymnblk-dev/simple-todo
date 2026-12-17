// Morning plan and evening review: two daily local notifications.
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { Settings } from './logic';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

// Returns false when the phone blocks notifications (the caller then turns the switches off)
export async function syncReminders(st: Settings): Promise<boolean> {
  if (Platform.OS === 'web') return true;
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
