import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Die Notiz wird als dauerhafte Benachrichtigung angezeigt. So ist sie in der
// Benachrichtigungsleiste und auf dem Sperrbildschirm sichtbar, egal welche
// App gerade offen ist.

const STORAGE_KEY = 'sticky_note_v1';
const NOTIFICATION_ID = 'sticky-note';
const CHANNEL_ID = 'sticky-note';

// Auch wenn die App offen ist, soll die Notiz in der Leiste erscheinen.
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: false,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

export async function loadNote() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { text: parsed.text || '', pinned: !!parsed.pinned };
    }
  } catch (e) {
    // Nichts gespeichert oder beschädigt: leere Notiz.
  }
  return { text: '', pinned: false };
}

export async function saveNote(note) {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(note));
}

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Notizzettel',
    description: 'Deine angeheftete Notiz',
    // LOW: sichtbar in Leiste und Statusleiste, aber ohne Ton/Vibration.
    importance: Notifications.AndroidImportance.LOW,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    showBadge: false,
    enableVibrate: false,
    sound: null,
  });
}

export async function ensurePermission() {
  // Auf Android 13+ muss ein Kanal existieren, bevor gefragt werden kann.
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const next = await Notifications.requestPermissionsAsync();
  return next.granted;
}

export async function pinNote(text, title) {
  const granted = await ensurePermission();
  if (!granted) return false;
  // Gleiche ID: eine bestehende Notiz wird ersetzt statt verdoppelt.
  await Notifications.scheduleNotificationAsync({
    identifier: NOTIFICATION_ID,
    content: {
      title,
      body: text,
      sticky: true, // Android: nicht wegwischbar (bis Android 13)
      autoDismiss: false, // Android: bleibt nach Antippen bestehen
      data: { screen: 'Notiz' },
    },
    trigger: Platform.OS === 'android' ? { channelId: CHANNEL_ID } : null,
  });
  return true;
}

export async function unpinNote() {
  try {
    await Notifications.dismissNotificationAsync(NOTIFICATION_ID);
  } catch (e) {
    // War nicht (mehr) sichtbar.
  }
}

// Nach einem Neustart des Handys ist die Benachrichtigung weg. Beim Öffnen der
// App wird sie deshalb neu angeheftet, falls sie angeheftet sein soll.
export async function restorePinnedNote(title) {
  const note = await loadNote();
  if (!note.pinned || !note.text.trim()) return;
  const { granted } = await Notifications.getPermissionsAsync();
  if (granted) {
    await ensureChannel();
    await pinNote(note.text, title);
  }
}
