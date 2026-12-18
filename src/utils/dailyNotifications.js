// Lokale Erinnerungen für das Blink-Board.
// Plant für die nächsten Tage "Noch offen"-Erinnerungen (alle 2 Std. ab Blink-Zeit)
// und eine "Du kannst aufhören"-Nachricht für laufende Timer. Bei jeder Änderung
// wird alles neu geplant – erledigte Aufgaben erinnern also nicht mehr.
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { addDays, dayKey, getEntry, isActiveOn, nagMinutes, startOfDay } from './daily';

const CHANNEL_ID = 'daily-reminders';
const DAYS_AHEAD = 4;
const MAX_SCHEDULED = 48; // iOS erlaubt höchstens 64 geplante Benachrichtigungen

const supported = Platform.OS === 'ios' || Platform.OS === 'android';

if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

export async function ensureNotificationPermission(channelName) {
  if (!supported) return false;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: channelName,
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#D97B4F',
      });
    }
    const current = await Notifications.getPermissionsAsync();
    if (current.status === 'granted') return true;
    if (!current.canAskAgain) return false;
    const asked = await Notifications.requestPermissionsAsync();
    return asked.status === 'granted';
  } catch (e) {
    return false;
  }
}

// timerEnds: [{ task, endsAt }] – laufende Timer-Sitzungen.
export async function syncDailyNotifications({ tasks, log, now, d, openToday, timerEnds }) {
  if (!supported) return;
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();

    // Sammelt pro Zeitpunkt alle Aufgaben, die dann noch offen sind.
    const slots = new Map();
    for (let offset = 0; offset < DAYS_AHEAD; offset++) {
      const dayTs = addDays(startOfDay(now), offset);
      const key = dayKey(dayTs);
      tasks.forEach((task) => {
        if (!isActiveOn(task, dayTs)) return;
        if (offset === 0 && getEntry(log, key, task.id).done) return;
        nagMinutes(task).forEach((min, idx) => {
          const at = dayTs + min * 60 * 1000;
          if (at <= now + 5000) return;
          const slot = slots.get(at) || { at, tasks: [], first: [] };
          slot.tasks.push(task);
          if (idx === 0) slot.first.push(task);
          slots.set(at, slot);
        });
      });
    }

    const requests = [];
    timerEnds.forEach(({ task, endsAt }) => {
      if (endsAt <= now) return;
      requests.push({
        content: {
          title: d.notifTimerDone(`${task.emoji} ${task.title}`),
          body: d.notifTimerDoneBody,
          data: { screen: 'Heute', taskId: task.id },
          sound: 'default',
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: endsAt, channelId: CHANNEL_ID },
      });
    });

    [...slots.values()]
      .sort((a, b) => a.at - b.at)
      .slice(0, MAX_SCHEDULED - requests.length)
      .forEach((slot) => {
        const names = slot.tasks.map((t) => `${t.emoji} ${t.title}`).join(' · ');
        const isFresh = slot.first.length === slot.tasks.length;
        requests.push({
          content: {
            title: isFresh ? d.notifStartTitle(slot.tasks.length) : d.notifTitle(slot.tasks.length),
            body: names,
            data: { screen: 'Heute' },
            badge: slot.tasks.length,
            sound: 'default',
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: slot.at, channelId: CHANNEL_ID },
        });
      });

    for (const req of requests) {
      await Notifications.scheduleNotificationAsync(req);
    }

    // App-Symbol zeigt die Zahl offener Aufgaben – wie ein kleines Widget.
    await Notifications.setBadgeCountAsync(openToday);
  } catch (e) {
    // Benachrichtigungen sind ein Extra – Fehler dürfen das Board nicht blockieren.
  }
}

export function addOpenFromNotificationListener(onOpen) {
  if (!supported) return () => {};
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response?.notification?.request?.content?.data || {};
    onOpen(data);
  });
  const last = Notifications.getLastNotificationResponse();
  if (last) onOpen(last.notification?.request?.content?.data || {});
  return () => sub.remove();
}
